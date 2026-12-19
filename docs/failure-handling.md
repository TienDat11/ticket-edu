# Chiến lược Chịu lỗi và Suy giảm nhẹ nhàng (Graceful Degradation)

Nguyên tắc thiết kế cốt lõi của **TicketFlow Edu** là: **dịch vụ AI và kho tìm kiếm chỉ là công cụ hỗ trợ — chúng không bao giờ được phép chặn đứng luồng chấm điểm, nộp bài hay bảo vệ quyền riêng tư của sinh viên.** Khi `services/ai`, mô hình ngôn ngữ (Ollama) hoặc kết nối phụ trợ gặp sự cố, hệ thống chủ động cô lập lỗi, đánh dấu cần con người kiểm tra (`needsReview = true`) hoặc chuyển sang chế độ thủ công mà không làm sập trang hay kẹt quy trình nghiệp vụ.

---

## 1. Khi AI chấm nháp thiếu tin cậy, lỗi trích dẫn hoặc lệch điểm

Dịch vụ `services/ai` không bao giờ tin vào điểm "tự tin" do mô hình ngôn ngữ tự khai báo. Thay vào đó, `build_draft()` (`services/ai/ai/assess/draft.py`) và mô-đun tất định `score_item()` / `needs_review()` (`services/ai/ai/assess/confidence.py`) áp dụng cơ chế kiểm soát 2 tầng:

### 1.1. Chạy 2 lượt đối chiếu (`attempt = 0` và `attempt = 1`)

Với mỗi cặp `(tiêu chí, thành viên)`, provider được gọi **2 lần** độc lập (với `OllamaProvider`, `temperature = 0` và `seed = attempt`). Hệ thống so sánh `first.suggested_points` với `second.suggested_points` để đo độ ổn định của đề xuất.

### 1.2. Luật chấm độ tin cậy tất định (`confidence` ∈ `[0.0, 1.0]`)

Ngưỡng tự động đẩy vào hàng chờ duyệt tay là **`REVIEW_THRESHOLD = 0.7`**:

1. **Lỗi cứng (đưa thẳng `confidence = 0.0` và `needs_human_review = true`)**:
   - `no_citation`: mô hình không trích dẫn bất kỳ minh chứng hay đoạn bài nộp nào.
   - `invalid_citation`: có ít nhất một ID trích dẫn không tồn tại trong tập `valid_evidence_ids` đã gửi lên.
   - `invalid_points`: điểm đề xuất bị `null`, nhỏ hơn `0` hoặc vượt quá `max_points` của tiêu chí.
2. **Hình phạt trừ điểm tin cậy (khởi điểm `1.0`)**:
   - `unstable` (`-0.4`): một trong hai lượt không ra điểm, hoặc độ lệch `|p1 - p2| > 20% × max_points`.
   - `minor_variance` (`-0.1`): hai lượt lệch nhau nhẹ (`0 < |p1 - p2| ≤ 20% × max_points`).
   - `single_citation` (`-0.2`): mục chấm chỉ dựa trên duy nhất 1 nguồn trích dẫn khác nhau.
   - `flag:has_disputes` / `flag:no_verified_work` (`-0.3` mỗi cờ): thành viên có minh chứng đang bị đồng đội phản đối hoặc chưa có việc xác minh. Mọi mục mang cờ `flag:*` **luôn bị ép `needs_human_review = true`** bất kể điểm `confidence`.

### 1.3. Hậu kiểm phía `apps/api` và hàng chờ duyệt tay

Khi nhận kết quả từ `services/ai`:
- `mapDraftItems()` bỏ qua mọi `criterion_key` hoặc `member_ref` lạ không thuộc rubric/nhóm thực tế, chạy lại `anonymize()` trên `rationale` để ngăn rò rỉ tên còn sót, và ánh xạ `SVk` ngược về `memberId` thật.
- Tất cả các mục đều lưu với `decision = 'PENDING'`. Truy vấn `GET /review-queue` sắp xếp theo `needsReview DESC, confidence ASC, id ASC`, đảm bảo những mục AI thiếu chắc chắn, thiếu trích dẫn hoặc có tranh chấp luôn nổi lên đầu hàng chờ của giảng viên.
- Mọi mục `suggestedPoints === null` không thể bấm `ACCEPTED` (bị chặn bằng `422 nothing_to_accept`), buộc giảng viên nhập điểm thủ công qua `EDITED` hoặc `MANUAL`.

---

## 2. Khi `services/ai` hoặc LLM lỗi mạng, timeout hoặc trả JSON sai schema

Cả hai tầng kết nối HTTP đều có giới hạn thời gian tường minh (không bao giờ treo vô hạn) và chuẩn hoá mọi lỗi kỹ thuật thành **`503 service_unavailable`**:

| Đường gọi | Thời gian chờ (Timeout) | Các lỗi được bắt và chuẩn hoá | Đầu ra chuẩn |
| --- | --- | --- | --- |
| `services/ai` → Ollama (`/api/chat`) | `llm_timeout_s` (mặc định `60s`) | Mọi ngoại lệ `httpx.HTTPError` (lỗi mạng, timeout, mã 4xx/5xx từ Ollama). | `503 service_unavailable` kèm `details: { "service": "llm" }` |
| `apps/api` → `services/ai` (`/assess/draft`) | `AI_TIMEOUT_MS = 60_000 ms` | Lỗi mạng, `AbortSignal.timeout`, HTTP non-2xx, hoặc thân JSON hỏng. | `503 service_unavailable` kèm `details: { "service": "ai" }` |
| `apps/api` → `services/ai` (`/archive/search`) | `REQUEST_TIMEOUT_MS = 30_000 ms` | Lỗi mạng, timeout, HTTP non-2xx, hoặc đáp án sai schema Zod (`SearchResponseSchema.safeParse`). | `503 service_unavailable` kèm `details: { "service": "ai" }` |

### Đường lui chấm tay không bị kẹt (`?manual=1`)

Khi `services/ai` sập hoàn toàn hoặc Ollama quá tải:
1. Endpoint `POST /submissions/:id/assessments?manual=1` (hoặc `?manual=true`) bỏ qua hoàn toàn lời gọi mạng tới `services/ai` và tạo phiếu chấm thủ công ngay trên PostgreSQL (`provider = 'manual'`, `model = 'manual'`, mỗi mục có `suggestedPoints = null`, `confidence = 0`, `needsReview = true`, `decision = 'PENDING'`).
2. Phía giao diện giảng viên (`SubmissionAssessCell` và `giang-vien/bai-tap/[id]/actions.ts`), khi action chạy nháp AI bắt được mã `503`, giao diện:
   - Hiển thị thông báo tiếng Việt thân thiện: **"Chưa chạy được chấm nháp, bạn vẫn chấm tay được"**.
   - Tự động nâng nút **"Chấm tay"** lên làm hành động chính (`variant="primary"`) để giảng viên tiếp tục tạo phiếu chấm, nhập điểm từng mục (`MANUAL`) và chốt điểm chính thức (`POST /assessments/:id/finalize`) bình thường.

---

## 3. Khi tìm kiếm kho bài gặp lỗi `503`

Trang `/kho-bai` (`apps/web/src/app/(app)/kho-bai/page.tsx`) gọi song song `POST /archive/search` và `GET /archive?limit=50` (để ánh xạ nhãn xếp loại `gradeBand`):

- Nếu `GET /archive` lỗi phụ, hàm `loadGradeBands()` tự bắt lỗi và trả `new Map()` rỗng — không làm hỏng kết quả tìm kiếm chính; nhãn xếp loại hiển thị tạm *"Xếp loại: Kho khoá trước"*.
- Nếu `POST /archive/search` trả `503` (do `services/ai` đang bảo trì, khởi động lại hoặc mất kết nối `ai_reader`), hàm `runArchiveSearch()` **không ném ngoại lệ ra error boundary** mà trả `{ ok: false, message: "Chưa tìm được lúc này, thử lại sau ít phút" }`.
- Trang vẫn giữ nguyên thanh tìm kiếm và hiển thị `<Alert tone="error">` ngay dưới form để người dùng thử lại sau, thay vì sập thành màn hình lỗi trắng.

---

## 4. Rút đồng ý kho bài tức thời (`consent = false`)

Quyền rút lại sự đồng ý chia sẻ học liệu của sinh viên được ưu tiên cao nhất và xử lý nguyên tử trong cùng một giao dịch (`ArchiveService.setConsent()` → `withdrawFromArchive()`):

- Chỉ cần **1 tác giả** (sinh viên của bài cá nhân hoặc bất kỳ thành viên nào trong nhóm) gửi `POST /submissions/:id/archive-consent` với `{ "consent": false }`:
  1. Cập nhật `archive_consents.consent = false`.
  2. Nếu tồn tại dòng `archive_entries` đang hoạt động (`unpublished_at IS NULL`), đặt ngay `unpublished_at = now()`.
  3. Trả `submissions.status` (và `groups.status` nếu là bài nhóm) từ `ARCHIVED` về lại `GRADED`.
  4. Ghi dòng `audit_log` với `action = 'archive.consent_changed'` và `meta: { consent: false }`.
- Ngay ở lần tìm kiếm tiếp theo, hàm `archive_signature()` của `services/ai` (vốn theo dõi cả `max(unpublished_at)`) phát hiện chữ ký bảng đã đổi và **tự động dựng lại chỉ mục `ArchiveIndex`**, loại bỏ vĩnh viễn bài đã rút khỏi kết quả tìm kiếm mà không cần khởi động lại dịch vụ.
- Trường hợp khẩn cấp không chờ sinh viên rút (ví dụ phát hiện còn sót thông tin cá nhân), `SENIOR_TEACHER` cùng khoa hoặc `ADMIN` gọi `DELETE /archive/:id` để đặt `unpublished_at` tức thời và ghi audit `archive.unpublished`.

---

## 5. Xử lý lỗi phía giao diện (`apps/web`)

Mọi lớp lỗi ở trình duyệt và SSR đều có đường thoát rõ ràng, nhất quán về ngôn ngữ tiếng Việt và chuẩn tiếp cận (accessibility):

| Tệp / Thành phần | Tình huống kích hoạt | Hành vi hiển thị |
| --- | --- | --- |
| **`src/app/error.tsx`** | Ngoại lệ không bắt được trong quá trình kết xuất trang (`'use client'`). | Hiển thị tiêu đề *"Có lỗi khi tải trang."* kèm nút **"Thử lại"** (`reset()`) thay vì trang trắng; không lộ thông báo lỗi kỹ thuật thô. |
| **`src/app/not-found.tsx`** | Route không tồn tại hoặc Server Component gọi `notFound()` khi API trả `404`. | Hiển thị *"Không tìm thấy trang này."* cùng liên kết **"Về trang chính"** (`/`). |
| **`src/components/Forbidden.tsx`** | `requireRole()` từ chối vai trò truy cập tuyến. | Hiển thị banner `<Alert tone="error">Trang này không dành cho vai trò của bạn.</Alert>` và liên kết quay về trang chủ đúng vai trò (`homeFor(role)`). |
| **`src/ui/Alert.tsx`** | Thông báo lỗi xác thực, xung đột `409`, quyền `403`, hoặc `503` AI trong trang và Server Action. | Bọc `Banner` của astryx nhưng giữ thuộc tính **`role="alert"`** chuẩn ARIA để trình đọc màn hình (screen reader) thông báo ngay lập tức; 3 sắc thái `error`, `success`, `info`. |
| **`src/lib/session.ts` (`authedFetch`)** | Thiếu cookie `tfe_token` hoặc `apps/api` trả `401`. | Tự động `redirect('/dang-nhap')` để người dùng đăng nhập lại an toàn. |
| **`AssignmentDetailPage` / `GroupPage`** | API trả `404` hoặc `403`. | Chuyển `404` sang `notFound()`; chuyển `403` sang `<Alert tone="error">` ngay trong khung trang để giữ thanh điều hướng. |
