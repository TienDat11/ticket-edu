# Chiến lược Chống ghi đè, Chống trùng lặp và Nhất quán giao dịch

Trong môi trường học đường — đặc biệt vào khung giờ cao điểm sát hạn nộp bài hoặc khi các nhóm sinh viên cùng cập nhật bảng việc và nộp minh chứng song song — hệ thống thường xuyên đối mặt với các tình huống: sinh viên nhấp đúp nút nộp khi mạng chậm, hai thành viên sửa cùng một thẻ việc trên hai trình duyệt, thành viên sao chép lại minh chứng của đồng đội, hoặc giảng viên bấm công bố kho học liệu khi dữ liệu nền vừa thay đổi.

Tài liệu này mô tả 4 cơ chế kỹ thuật thực tế trong `apps/api` và PostgreSQL 18 giúp **TicketFlow Edu** ngăn chặn mất dữ liệu cập nhật (lost updates), đảm bảo tính lũy đẳng theo nội dung (content-based idempotency) và giữ tính nguyên tử tuyệt đối giữa trạng thái nghiệp vụ với nhật ký kiểm toán `audit_log`.

---

## 1. Khoá lạc quan (`version` + header `If-Match`) trên `submissions` và `tasks`

Thay vì giữ khoá bi quan (`SELECT ... FOR UPDATE`) làm nghẽn kết nối cơ sở dữ liệu khi có hàng trăm yêu cầu đồng thời, TicketFlow Edu áp dụng **kiểm soát đồng thời lạc quan (Optimistic Concurrency Control — OCC)** thông qua cột số nguyên `version` (khởi tạo bằng `1`) và header chuẩn HTTP `If-Match`.

### 1.1. Phân tích và cưỡng chế header `If-Match`

Mô-đun `apps/api/src/tasks/if-match.ts` và `SubmissionsController` chuẩn hoá việc đọc phiên bản từ client:

- Chấp nhận số nguyên dương trực tiếp (`If-Match: 2`) hoặc định dạng ETag chuẩn HTTP có dấu nháy kép hay tiền tố yếu (`If-Match: "2"`, `If-Match: W/"2"`).
- **Thiếu header `If-Match`** trên thao tác cập nhật việc (`PATCH /tasks/:id`) hoặc nộp lại bài đã tồn tại (`POST /assignments/:id/submissions` từ lần thứ hai) → từ chối ngay với **`428 precondition_required`** (`precondition_required`), buộc client đọc bản hiện tại trước khi ghi.
- **Sai định dạng** (âm, bằng 0, không phải số nguyên an toàn) → trả **`400 validation_error`** trên trường `details.fields["If-Match"]`.
- **Gửi `If-Match` khi chưa hề có bài nộp** (`existing === null` nhưng `ifMatch !== null`) → trả **`409 version_conflict`** với `details: { "currentVersion": null }` vì trạng thái phía client đã lệch thực tế.

### 1.2. Cập nhật nguyên tử Compare-And-Swap (CAS) trong giao dịch

Trên cả `SubmissionsService.resubmit()` và `TasksService.writeUpdate()`, việc kiểm tra và tăng phiên bản diễn ra trong **một câu lệnh SQL nguyên tử duy nhất** thông qua `updateMany` có điều kiện `WHERE id = $1 AND version = $2`:

```ts
const result = await tx.submission.updateMany({
  where: { id: existing.id, version: ifMatch },
  data: {
    text,
    textChars: text.length,
    contentHash,
    late: Date.now() > assignment.dueAt.getTime(),
    submittedAt: new Date(),
    version: { increment: 1 },
  },
});

if (result.count === 0) {
  const current = await tx.submission.findUnique({
    where: { id: existing.id },
    select: { version: true },
  });
  throw new AppError(ErrorCode.VERSION_CONFLICT, {
    currentVersion: current?.version ?? null,
  });
}
```

**Vì sao cách này loại bỏ hoàn toàn lỗi ghi đè (Lost Update)?**
- Khi hai yêu cầu song song A và B cùng đọc `version = 1` và cùng gửi `If-Match: 1`, PostgreSQL khoá cấp dòng (row-level lock) khi thực thi câu `UPDATE` đầu tiên (giả sử A) và nâng `version` lên `2`.
- Ngay khi A commit, câu `UPDATE` của B được đánh giá lại điều kiện `WHERE id = ... AND version = 1`, không khớp dòng nào (`result.count === 0`). Giao dịch B tự đọc `currentVersion` hiện hành (`2`), huỷ toàn bộ thay đổi (kể cả việc ghi `audit_log`) và trả về **`409 version_conflict`** kèm `{ "currentVersion": 2 }`.
- Phía giao diện `apps/web` (`SubmissionForm` và `TaskBoard`), biểu mẫu luôn đính kèm `<input type="hidden" name="version" value={current.version} />`. Khi Server Action nhận mã `409 version_conflict`, action gọi `revalidatePath()` để nạp lại bản mới nhất từ máy chủ và hiển thị cảnh báo rõ ràng (*"Bài đã được sửa ở nơi khác. Tải lại để xem bản mới nhất."* / *"Việc này vừa được cập nhật ở nơi khác. Đã tải lại bản mới nhất."*).

---

## 2. Lũy đẳng và chống trùng theo `contentHash` (SHA-256 văn bản chuẩn hoá)

### 2.1. Quy tắc chuẩn hoá văn bản thuần (`normalizeEvidence` & `evidenceHash`)

Tệp miền thuần `apps/api/src/evidence/content-hash.ts` tính dấu vân tay SHA-256 (`CHAR(64)`) sao cho hai nội dung giống nhau về bản chất nhưng khác cách gõ/dán vẫn cho ra đúng một mã băm, trong khi vẫn bảo toàn trọn vẹn ngữ nghĩa dấu tiếng Việt:

1. **Đối với văn bản (`NOTE`, `FILE`, `MEETING` và bài nộp `submissions`)**:
   - Chuẩn hoá bảng mã Unicode về dạng dựng sẵn **`NFC`** (`body.normalize('NFC')`) — đảm bảo ký tự tiếng Việt gõ kiểu tổ hợp hay dựng sẵn đều đồng nhất, đồng thời **giữ nguyên dấu tiếng Việt** (`"bàn"` và `"bán"` tạo ra hai mã băm hoàn toàn khác nhau).
   - Hạ chữ thường (`toLowerCase()`), gom mọi chuỗi khoảng trắng/xuống dòng liên tiếp (`/\s+/gu`) thành một dấu cách đơn và cắt khoảng trắng hai đầu (`trim()`).
2. **Đối với đường dẫn tài liệu (`LINK`)**:
   - Phân tích cú pháp bằng chuẩn `new URL(body.trim())`, chỉ chấp nhận giao thức `http:` hoặc `https:`.
   - Loại bỏ toàn bộ tham số theo dõi bắt đầu bằng `utm_*` (không phân biệt hoa thường), bỏ phần neo `#fragment`, hạ chữ thường `hostname` và xoá dấu gạch chéo `/` dư ở cuối `pathname`. Nhờ đó cùng một liên kết Google Docs hay GitHub PR dù dán từ thanh địa chỉ hay qua link chia sẻ có gắn `utm_source` vẫn hội tụ về một định danh duy nhất.
3. **Công thức băm**:
   ```text
   contentHash = SHA-256( "<KIND>\n<normalizedText>" )
   ```
   Ghép tiền tố `<KIND>\n` vào đầu chuỗi băm giúp tách biệt không gian băm giữa các loại minh chứng khác nhau.

### 2.2. Lũy đẳng khi nộp lại bài tập trùng nội dung (`SubmissionsService.resubmit`)

Bảng `submissions` có hai ràng buộc duy nhất cấp cơ sở dữ liệu: `UNIQUE (assignment_id, student_id)` cho bài cá nhân và `UNIQUE (group_id)` cho bài nhóm — đảm bảo mỗi cá nhân hoặc mỗi nhóm không bao giờ sinh ra hai dòng bài nộp rời rạc cho cùng một đề bài.

Khi sinh viên nộp lại bài (có gửi `If-Match` hợp lệ và bài chưa chốt điểm `GRADED`), hệ thống tính `contentHash = evidenceHash('NOTE', text)` và đối chiếu ngay với bản đang lưu:

```ts
const contentHash = evidenceHash('NOTE', text);
// Nội dung không đổi: trả bản đang lưu, không tăng version, không ghi audit.
if (existing.contentHash === contentHash) {
  return { submission: toOut(existing), created: false };
}
```

**Tác dụng thực tế**: Nếu sinh viên bấm nút nộp lại nhiều lần trên cùng nội dung (hoặc sửa khoảng trắng thừa rồi bấm lưu), API trả về `200 OK` cùng bản ghi hiện hành một cách lũy đẳng: **không tăng `version`**, **không làm trôi mốc thời gian `submittedAt` sang trạng thái nộp muộn (`late`)**, và **không làm nhiễu `audit_log` bằng các sự kiện cập nhật rỗng**.

### 2.3. Chống trùng minh chứng nhóm & Kỹ thuật bắt `P2002` ngoài transaction để giữ vết kiểm toán

Trên bảng `evidence`, ràng buộc duy nhất kép `@@unique([groupId, contentHash])` (`evidence_group_id_content_hash_key`) ngăn hai thành viên trong cùng một nhóm (hoặc một thành viên bấm hai lần) ghi hai minh chứng có cùng nội dung chuẩn hoá. Tuy nhiên, nếu một sinh viên cố tình lấy lại đường dẫn hoặc ghi chú minh chứng mà đồng đội đã nộp trước đó để khai khống đóng góp, giảng viên và trưởng khoa **cần thấy được nỗ lực nộp trùng này trong `audit_log`**.

Trong PostgreSQL, khi một câu lệnh `INSERT` vi phạm ràng buộc `UNIQUE` (mã lỗi Prisma `P2002`), toàn bộ giao dịch SQL hiện hành bị đánh dấu `aborted` — mọi câu lệnh ghi `audit_log` nằm chung trong giao dịch đó sẽ bị rollback sạch. Do đó, `EvidenceService.create()` (`apps/api/src/evidence/evidence.service.ts`) tách xử lý thành 2 pha giao dịch rõ ràng:

```mermaid
sequenceDiagram
    participant C as Sinh viên
    participant API as EvidenceService
    participant PG as PostgreSQL 18

    C->>API: POST /groups/:id/evidence (kind, body)
    API->>API: contentHash = evidenceHash(kind, body)
    API->>PG: Tx #1: INSERT evidence + INSERT audit_log ('evidence.created')
    alt Chưa từng có trong nhóm
        PG-->>API: Commit Tx #1 thành công
        API-->>C: 201 Created (EvidenceOut)
    else Trùng (group_id, content_hash) -> Prisma P2002
        PG-->>API: Rollback Tx #1 (ném lỗi P2002 ra ngoài khối try/catch)
        API->>PG: SELECT id, author_id FROM evidence WHERE group_id = ... AND content_hash = ...
        API->>PG: Tx #2 (mới): INSERT audit_log ('evidence.duplicate_attempt', meta: { existingId })
        PG-->>API: Commit Tx #2 thành công
        API-->>C: 409 duplicate_evidence { details: { existingId, authorId } }
    end
```

Nhờ bắt `P2002` **ở ngoài** `prisma.$transaction` đầu tiên rồi mở một giao dịch mới độc lập trong `recordDuplicate()`, hệ thống đạt đồng thời hai mục tiêu:
1. Bảng `evidence` tuyệt đối không có bản ghi trùng, trả về `409 duplicate_evidence` kèm `details: { existingId, authorId }` chỉ rõ minh chứng gốc và người đã ghi trước.
2. Bảng chỉ-thêm `audit_log` vẫn lưu bền vững sự kiện `evidence.duplicate_attempt` để phục vụ hậu kiểm học thuật.

### 2.4. Các điểm lũy đẳng bổ trợ khác trong lược đồ

- **Xác nhận chéo minh chứng (`evidence_acks`)**: Dùng khoá chính kép `(evidence_id, user_id)` kết hợp `tx.evidenceAck.upsert(...)`. Một đồng đội bấm xác nhận nhiều lần hoặc đổi ý từ `CONFIRM` sang `DISPUTE` khi nhóm còn `ACTIVE` luôn cập nhật đúng một dòng duy nhất của người đó.
- **Phiếu đồng ý kho bài (`archive_consents`)**: Dùng khoá chính kép `(submission_id, user_id)` kết hợp `tx.archiveConsent.upsert(...)`.
- **Công bố kho bài (`archive_entries`)**: Dùng ràng buộc `@unique` trên `submission_id` kết hợp `tx.archiveEntry.upsert(...)` — nếu một bài từng được công bố, sau đó bị gỡ và sau này đủ đồng ý công bố lại, hệ thống tái kích hoạt đúng bản ghi kho của `submission_id` đó (`unpublishedAt = null`) thay vì nhân bản bài trong kho.

---

## 3. Chống công bố kho trên bản xem trước đã cũ (`previewSha256` → `409 preview_stale`)

Khi đưa bài làm của sinh viên vào kho học liệu tham khảo cho khoá sau, quy tắc cốt tử của hệ thống là **giảng viên phải tận mắt xem bản văn bản đã xoá định danh trước khi chốt công bố** (giao thức *"Xem rồi mới công bố"* — Time-of-Check to Time-of-Use safety).

Quy trình trong `ArchiveService` (`apps/api/src/archive/archive.service.ts`) được thiết kế không trạng thái bằng dấu vân tay mật mã `previewSha256`:

1. **Bước 1 — Xem trước (`POST /submissions/:id/archive/preview`)**:
   - Kiểm tra quyền giảng viên lớp, trạng thái đã chấm và đủ 100% tác giả đồng ý.
   - Chạy hàm thuần `anonymize(submission.text, people)` và băm kết quả: `previewSha256 = SHA-256(anonymized.text)`.
   - Trả về `{ text, previewSha256, replaced }` cho giao diện giảng viên hiển thị, **không ghi bất kỳ dữ liệu nào xuống DB**.
2. **Bước 2 — Chốt công bố (`POST /submissions/:id/archive/publish`)**:
   - Client gửi lại `previewSha256` nhận được từ Bước 1 cùng mức xếp loại `gradeBand`.
   - Máy chủ tải lại bài nộp và danh sách họ tên tác giả mới nhất từ PostgreSQL, chạy lại `anonymize()` và tính lại mã băm SHA-256 ngay tại thời điểm ghi:
     ```ts
     const anonymized = await this.anonymizedPreview(context);
     if (sha256Hex(anonymized.text) !== previewSha256) {
       throw new AppError(ErrorCode.PREVIEW_STALE);
     }
     ```
   - Nếu văn bản bài nộp hoặc tên hiển thị của tác giả vừa thay đổi sau thời điểm giảng viên mở bản xem trước, hai mã băm sẽ lệch nhau và API lập tức chặn thao tác với **`409 preview_stale`** (*"Bản xem trước đã cũ vì dữ liệu vừa đổi. Hãy xem lại rồi chốt."*). Giao diện `ArchivePublishCell` tự xoá khung xem trước cũ và yêu cầu giảng viên bấm xem lại bản ẩn danh mới.

---

## 4. Ghi `audit_log` nguyên tử trong cùng giao dịch nghiệp vụ

Để nhật ký kiểm toán phản ánh trung thực 100% lịch sử hệ thống — **không bao giờ có thay đổi nghiệp vụ mà thiếu vết audit, và không bao giờ có vết audit mồ côi cho một thao tác đã rollback** — `AuditService.record()` được thiết kế chỉ chấp nhận đối tượng giao dịch `Prisma.TransactionClient`:

```ts
async record(tx: Prisma.TransactionClient, rec: AuditRecord): Promise<void>
```

Mọi thao tác ghi trạng thái trong `apps/api` đều mở `this.prisma.$transaction(async (tx) => { ... })` để gói toàn bộ thay đổi trên các bảng liên quan cùng lời gọi `this.audit.record(tx, ...)` vào một đơn vị commit duy nhất:

| Nghiệp vụ | Các bảng ghi trong cùng `prisma.$transaction` | Sự kiện `audit_log.action` |
| --- | --- | --- |
| Tạo bài tập / Tạo nhóm | `assignments` (hoặc `groups` + `group_members`) + `audit_log` | `assignment.created` / `group.created` |
| Tạo việc / Cập nhật việc (CAS) | `tasks` + `audit_log` | `task.created` / `task.updated` |
| Ghi minh chứng / Xác nhận chéo | `evidence` (hoặc `evidence_acks`) + `audit_log` | `evidence.created` / `evidence.acked` |
| Thử ghi minh chứng trùng (`P2002`) | Giao dịch riêng ghi `audit_log` sau khi Tx tạo rollback | `evidence.duplicate_attempt` |
| Nộp bài lần đầu (cá nhân / nhóm) | `submissions` + `groups` *(chuyển sang `SUBMITTED` để khoá nhóm)* + `audit_log` | `submission.created` |
| Nộp lại bài mới (CAS `If-Match`) | `submissions` *(tăng `version`)* + `audit_log` | `submission.updated` |
| Tạo bản chấm nháp (AI hoặc tay) | `assessments` + `assessment_items` + `audit_log` | `assessment.drafted` |
| Duyệt từng mục tiêu chí | `assessment_items` + `audit_log` | `assessment.item_decided` |
| Chốt điểm chính thức | `assessments` (`FINAL`) + `submissions` (`GRADED`) + `groups` (`GRADED`) + `audit_log` | `grade.finalized` |
| Đồng ý / Rút đồng ý kho bài | `archive_consents` + *(nếu rút: gỡ `archive_entries`, trả `submissions` & `groups` về `GRADED`)* + `audit_log` | `archive.consent_changed` |
| Công bố / Gỡ khẩn cấp kho bài | `archive_entries` + *(khi công bố: chuyển `submissions` & `groups` sang `ARCHIVED`)* + `audit_log` | `archive.published` / `archive.unpublished` |
| Tìm kiếm kho bài khoá trước | `audit_log` *(ghi `k` và danh sách `hitIds` sau khi nhận kết quả tìm)* | `archive.searched` |
