# Kiến trúc hệ thống TicketFlow Edu

Tài liệu này mô tả kiến trúc tổng thể của **TicketFlow Edu** — hệ thống quản lý bài tập đại học (từ bài tập cá nhân đầu kỳ tới đồ án nhóm cuối kỳ), theo dõi đóng góp qua minh chứng xác nhận chéo, hỗ trợ giảng viên chấm nháp bằng AI có trích dẫn kèm hàng chờ duyệt tay, và vận hành kho học liệu ẩn danh giữa các khoá học.

Toàn bộ mô tả dưới đây bám sát mã nguồn thực tế trong `apps/web`, `apps/api`, `services/ai`, `infra/postgres` và `docker-compose.yml`.

---

## 1. Tổng quan các thành phần

Hệ thống gồm 3 dịch vụ ứng dụng, 1 hệ quản trị cơ sở dữ liệu trung tâm và 2 tác vụ phụ trợ chạy theo ngữ cảnh trong mạng Docker Compose (`ticketflow-edu`):

| Thành phần | Công nghệ thực tế | Cổng nội bộ / Host | Trách nhiệm cốt lõi |
| --- | --- | --- | --- |
| **`apps/web`** | Next.js 16.5, React 19.2, TypeScript 6, Zod 4, **astryx 0.7.29** (`@astryxdesign/core`, `@astryxdesign/theme-neutral`, `@astryxdesign/cli`) + `@stylexjs/stylex` 0.19.2, Theme provider `husc` + i18n `vi-VN` (`src/theme`), CSS Modules cho ô nhập | `3000` / `127.0.0.1:3015` | Giao diện tiếng Việt kết xuất phía máy chủ (SSR Server Components) kết hợp Server Actions; quản lý phiên qua cookie `httpOnly` (`tfe_token`); không chứa logic phân quyền nguồn và không bao giờ gọi thẳng `services/ai`. |
| **`apps/api`** | NestJS 12.6 (Express), Prisma 7.10 (`@prisma/adapter-pg`), Node 24, TypeScript 6, Zod 4 | `3000` / `127.0.0.1:3115` | Cổng nghiệp vụ không trạng thái (stateless); xác thực token HMAC tự ký; thực thi phân quyền tập trung qua hàm thuần `can()`; điều phối giao dịch ghi dữ liệu kèm `audit_log`; ẩn danh dữ liệu trước khi gọi `services/ai`. |
| **`services/ai`** | FastAPI, Python 3.13, `bm25s` 0.3, NumPy 2, `psycopg` 3, `httpx`, Pydantic 2 | `8000` / `127.0.0.1:8115` | Dịch vụ nội bộ chỉ nhận yêu cầu có `x-internal-token` từ `apps/api`. Cung cấp 2 năng lực: (1) tìm kiếm kho bài ẩn danh bằng BM25 + Vector (`HashEmbedder` 384 chiều hoặc `FastEmbedder`) + RRF có lọc khoa trước xếp hạng; (2) sinh bản chấm nháp có trích dẫn minh chứng và tính độ tin cậy theo luật tất định. |
| **`postgres`** | PostgreSQL 18 (`postgres:18-alpine`) | `5432` / `127.0.0.1:55445` | Kho lưu trữ giao dịch duy nhất trong MVP. Bảo vệ tính bất biến của bảng `audit_log` bằng trigger tầng DB và cô lập quyền đọc của AI bằng role `ai_reader`. |
| **`migrate`** | Image `apps/api` (chạy một lần khi khởi động) | — | Chạy `npm run migrate:deploy` (`prisma migrate deploy`) và `node dist/seed.js` (nạp dữ liệu mẫu idempotent) trước khi `api` và `ai` nhận lưu lượng. |
| **`k6`** | `grafana/k6:2.4.0` (`--profile load`) | — | Chạy kịch bản kiểm thử tải đêm hạn nộp (`load/k6/deadline-night.js`) nhắm vào `http://api:3000` trong mạng nội bộ. |

### Chi tiết thiết kế từng dịch vụ

1. **Giao diện Web (`apps/web`)**:
   - Mọi trang nghiệp vụ dưới `src/app/(app)/**` là React Server Components, đọc dữ liệu từ `apps/api` qua `authedFetch()` (`src/lib/session.ts`). Khi chạy trên máy chủ (SSR/Server Actions), hàm `apiBase()` (`src/lib/env.ts`) ưu tiên `API_INTERNAL_URL` (`http://api:3000` trong mạng Docker) và rơi về `NEXT_PUBLIC_API_URL` khi chạy ngoài container.
   - Mọi thao tác ghi từ trình duyệt đi qua Next.js Server Actions (`actions.ts` tại từng tuyến) kết hợp hook `useActionState`, giúp giữ nguyên dữ liệu biểu mẫu khi có lỗi và làm mới trang qua `revalidatePath()`.
   - Toàn bộ thành phần giao diện cơ sở được gói gọn trong `apps/web/src/ui/` và xuất qua `@/ui`: điều khiển bọc astryx (`Alert`, `Button`, `EmptyState`, `Field`, `Select`, `StatusBadge`, `TextArea`), cùng bố cục nghiệp vụ React thuần (`PageHeader`, `Card`, `Section`, `Stat`). `FieldFrame` đã bỏ; `Alert` bọc `Banner` của astryx và giữ `role="alert"`. Theme `husc` (`src/theme/husc.ts`, CSS dựng sẵn `husc.css`) được cung cấp qua `Providers.tsx` với `Theme` + `InternationalizationProvider` (`vi-VN`). Chi tiết: [docs/ui.md](ui.md).

2. **API Nghiệp vụ không trạng thái (`apps/api`)**:
   - **Không lưu phiên phía máy chủ**: Token xác thực do `src/auth/token.ts` ký bằng HMAC-SHA256 trên `AUTH_SECRET` (tối thiểu 32 ký tự) theo định dạng `v1.<userId>.<expEpochSec>.<sigBase64Url>`, thời hạn `TOKEN_TTL_S = 28800` giây (8 giờ). Việc đối chiếu chữ ký sử dụng `crypto.timingSafeEqual` để chống tấn công đo thời gian phản hồi. Nhờ kiến trúc không trạng thái, `apps/api` có thể nhân bản ngang (horizontal scaling) sau reverse proxy mà không cần kho session chia sẻ.
   - **Kết nối cơ sở dữ liệu có kiểm soát**: `PrismaService` khởi tạo `PrismaPg` với giới hạn `DB_POOL_MAX = 10` kết nối mỗi tiến trình Node và `DB_STATEMENT_TIMEOUT_MS = 5000` (PostgreSQL tự huỷ truy vấn chạy quá 5 giây để chống nghẽn pool).
   - **Kiểm soát đầu vào & chuẩn hoá lỗi**: Dữ liệu từ HTTP request được xác thực bằng schema Zod 4; mọi lỗi nghiệp vụ (`AppError`), lỗi cú pháp (`ZodError`), lỗi không tìm thấy bản ghi Prisma (`P2025`) hay ngoại lệ HTTP đều đi qua bộ lọc toàn cục `ErrorsFilter` để trả về duy nhất một cấu trúc JSON `{ code, message, details? }` mà không bao giờ lộ stack trace hay tên bảng DB.

3. **Dịch vụ AI & Tìm kiếm học liệu (`services/ai`)**:
   - **Kết nối DB chỉ-đọc**: Sử dụng `psycopg` 3 kết nối bằng chuỗi `READER_DATABASE_URL` dưới quyền role `ai_reader`. Dịch vụ không có bất kỳ câu lệnh `INSERT`, `UPDATE` hay `DELETE` nào.
   - **Chỉ mục kho bài trong bộ nhớ (`ArchiveIndex`)**: Đọc các dòng `archive_entries` đang hoạt động (`unpublished_at IS NULL`), cắt đoạn văn bản theo đoạn văn có gối đầu (`chunk_text` với `size = 800`, `overlap = 120`), nhúng vector bằng `HashEmbedder` (`hash-384` tất định dựa trên `blake2b` của token bỏ dấu và bigram, chuẩn hoá L2) hoặc `FastEmbedder` (`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` khi cấu hình `EMBEDDER=fastembed`). `Container` trong `ai/container.py` kiểm tra chữ ký trạng thái bảng `archive_signature()` (`count(*), max(id), max(published_at), max(unpublished_at)`) ở mỗi lần gọi để tự động dựng lại chỉ mục ngay khi có bài mới công bố hoặc vừa bị gỡ.
   - **Nháp chấm theo tiêu chí (`build_draft`)**: Hỗ trợ `StubProvider` (mặc định, tất định theo độ phủ token bỏ dấu để chạy CI không tốn chi phí) và `OllamaProvider` (gọi `/api/chat` với `temperature = 0`, `seed = attempt`, ép đầu ra theo JSON Schema). Điểm độ tin cậy (`confidence`) không bao giờ hỏi LLM mà do mô-đun tất định `ai/assess/confidence.py` tính toán.

---

## 2. Sơ đồ kiến trúc và luồng dữ liệu

### Sơ đồ tổng thể (Mermaid)

```mermaid
flowchart TB
    Browser["Trình duyệt người dùng<br/>(Sinh viên / Giảng viên / Trưởng khoa / Quản trị)"]

    subgraph Docker["Mạng nội bộ Docker Compose (ticketflow-edu)"]
        Web["apps/web (Next.js 16)<br/>SSR + Server Actions<br/>Cookie httpOnly: tfe_token<br/>:3000 (host :3015)"]
        Api["apps/api (NestJS 12 + Prisma 7)<br/>Stateless HMAC Bearer Token<br/>Lõi thuần: can() · contributionReport() · anonymize()<br/>:3000 (host :3115)"]
        Ai["services/ai (FastAPI · Python 3.13)<br/>ArchiveIndex (BM25 + Hash-384 + RRF)<br/>Assess Draft (2-pass + Rule Confidence)<br/>:8000 (host :8115)"]
        Pg[("PostgreSQL 18<br/>Trigger: audit_log append-only<br/>:5432 (host :55445)")]
        Migrate["migrate (one-shot)<br/>prisma migrate deploy + seed.js"]
    end

    Ollama["Ollama cục bộ (Tuỳ chọn)<br/>host.docker.internal:11434"]

    Browser -->|"HTTP (Form / SSR)"| Web
    Web -->|"HTTP + Authorization: Bearer"| Api
    Api -->|"Đọc / Ghi giao dịch + audit_log<br/>(role: app)"| Pg
    Api -->|"HTTP nội bộ + x-internal-token<br/>(Chỉ gửi SV1..SVn & văn bản đã ẩn danh)"| Ai
    Ai -->|"SELECT archive_entries<br/>(role chỉ-đọc: ai_reader)"| Pg
    Ai -.->|"HTTP /api/chat (khi LLM_PROVIDER=ollama)"| Ollama
    Migrate -->|"Khởi tạo schema & dữ liệu mẫu"| Pg
```

### Sơ đồ luồng một chiều (ASCII)

```text
 Trình duyệt ──HTTP──► web (Next.js 16) :3000 (host 3015)
                          │ fetch (API_INTERNAL_URL), Authorization: Bearer <v1.uid.exp.sig>
                          ▼
                     api (NestJS 12) :3000 (host 3115) ── can() ── contributionReport() ── anonymize()
                          │ PrismaPg (role app, pool<=10)    │ HTTP + header x-internal-token
                          ▼                                  ▼
                     postgres 18 :5432 ◄── SELECT ──── ai (FastAPI) :8000 (host 8115)
                     (host 55445)      (role ai_reader,      │  /archive/search: lọc khoa -> BM25 + Vector + RRF
                     audit_log chỉ-thêm chỉ archive_entries) │  /assess/draft:   2 lượt propose + luật confidence
                          ▲                                  ▼
                     migrate (one-shot)               Ollama trên máy (tuỳ chọn, mặc định: stub)
```

Dữ liệu luôn đi theo hướng kiểm soát rõ ràng: `Trình duyệt → apps/web → apps/api → (PostgreSQL | services/ai)`. Dịch vụ `services/ai` không bao giờ ghi xuống cơ sở dữ liệu; mọi kết quả nháp do AI sinh ra đều trả về `apps/api` để kiểm tra, hậu xử lý ẩn danh và ghi cùng nhật ký `audit_log` trong một giao dịch.

---

## 3. Năm luồng dữ liệu nghiệp vụ cốt lõi

### Luồng 1: Làm việc nhóm, nộp minh chứng và xác nhận chéo

1. Nhóm trưởng (hoặc giảng viên phụ trách lớp) tạo việc qua `POST /groups/:id/tasks`; thành viên hoặc nhóm trưởng cập nhật tiến độ/độ lớn qua `PATCH /tasks/:id` kèm header `If-Match: <version>`. Nếu người nhận tự đặt độ lớn, `size_set_by_id` lưu lại ID người đặt để phục vụ phát hiện cờ `self_sized`.
2. Thành viên nhóm nộp minh chứng (`NOTE`, `LINK`, `FILE`, `MEETING`) qua `POST /groups/:id/evidence`. Hệ thống chuẩn hoá nội dung và băm SHA-256 (`evidenceHash`) để chặn trùng lặp trong phạm vi nhóm (`@@unique([groupId, contentHash])`).
3. Bạn cùng nhóm (khác tác giả minh chứng) gửi xác nhận (`CONFIRM`) hoặc phản đối (`DISPUTE`) qua `POST /evidence/:id/ack`.
4. **Dữ liệu ghi vào `audit_log`**: Mọi thao tác thành công đều ghi nhật ký trong cùng `prisma.$transaction`: `task.created`, `task.updated` (kèm `changes`), `evidence.created`, `evidence.acked` (kèm `verdict`). Riêng khi nộp trùng minh chứng, lỗi vi phạm khoá duy nhất `P2002` được bắt bên ngoài transaction tạo để mở một transaction độc lập ghi dòng `evidence.duplicate_attempt` (kèm `existingId`) trước khi trả mã lỗi `409 duplicate_evidence`.
5. Khi nhóm trưởng nộp bài nhóm lần đầu (`POST /assignments/:id/submissions`), trạng thái nhóm tự động chuyển từ `ACTIVE` sang `SUBMITTED` trong cùng transaction, khoá toàn bộ thao tác sửa bảng việc và thêm/xác nhận minh chứng (`403 group_locked`).

### Luồng 2: Giảng viên tạo bản chấm nháp bằng AI

1. Giảng viên dạy lớp gọi `POST /submissions/:id/assessments`.
2. **Dữ liệu rời `apps/api` sang `services/ai` (`POST /assess/draft`)**:
   - **Tên thật và định danh cá nhân KHÔNG BAO GIỜ rời `apps/api`**.
   - Thành viên được sắp xếp theo `userId` tăng dần và ánh xạ thành bí danh `SV1`, `SV2`, ..., `SVn` (`draft-request.ts`), chỉ gửi kèm tỷ trọng đóng góp đã xác minh (`verified_share`) và danh sách cờ cảnh báo (`flags`) lấy từ hàm `contributionReport()`. Với bài cá nhân, mảng `members` chỉ có một phần tử `SV1`.
   - Văn bản bài nộp được chạy qua hàm thuần `anonymize(text, people)` để thay họ tên đầy đủ và tên gọi bằng `SV1..SVn`, đồng thời xoá email (`[email]`), mã sinh viên (`[mã SV]`) và số điện thoại (`[số điện thoại]`). Sau đó bài nộp được cắt thành các đoạn tối đa `4.000` ký tự; đoạn thứ `i` mang **ID âm** `-(i + 1)` với `kind = 'SUBMISSION'` để phân biệt hoàn toàn với ID dương của minh chứng nhóm.
   - Từng minh chứng nhóm cũng được chạy qua `anonymize()` trước khi gửi sang `services/ai`.
3. Tại `services/ai`, với mỗi tiêu chí trong rubric (và mỗi thành viên nếu `scope == 'individual'`), provider được gọi **2 lượt** (`attempt = 0` và `attempt = 1`). Mô-đun `confidence.py` kiểm tra trích dẫn hợp lệ, biên điểm, độ lệch giữa hai lượt và cờ thành viên để tính `confidence` và gắn `needs_human_review`.
4. Khi kết quả trở về `apps/api`, hàm `mapDraftItems()` lọc bỏ mọi tiêu chí/bí danh lạ, chạy `anonymize()` thêm một lần nữa trên trường `rationale` (phòng trường hợp LLM lặp lại tên còn sót), ánh xạ `SVk` ngược về `memberId` thật, rồi lưu `Assessment` (`status = 'DRAFT'`) cùng các `AssessmentItem` và dòng audit `assessment.drafted` trong một transaction.

### Luồng 3: Hàng chờ duyệt mục và chốt điểm

1. Giảng viên mở `GET /review-queue`: truy vấn trả về các mục `decision = 'PENDING'` thuộc các lớp giảng viên đó dạy, sắp xếp theo `needsReview DESC`, `confidence ASC`, `id ASC` — đẩy những mục AI ít chắc chắn nhất hoặc có tranh chấp minh chứng lên đầu hàng chờ.
2. Giảng viên quyết định từng mục qua `PATCH /assessment-items/:id` với một trong ba lựa chọn: `ACCEPTED` (nhận điểm nháp nếu có, nếu trống trả `422 nothing_to_accept`), `EDITED` hoặc `MANUAL` (nhập `finalPoints` trong đoạn `[0, max_points]`), ghi audit `assessment.item_decided`.
3. Khi bấm chốt điểm (`POST /assessments/:id/finalize`):
   - Nếu còn bất kỳ mục nào ở trạng thái `PENDING`, API từ chối với `422 items_pending` (kèm `details.pending`).
   - Chỉ khi **tất cả** các mục đã được duyệt, một transaction duy nhất sẽ cập nhật `Assessment.status = 'FINAL'` (kèm `finalizedAt`), chuyển `Submission.status = 'GRADED'`, đồng thời nếu bài nộp là bài nhóm (`submission.groupId !== null`) thì chuyển luôn **`Group.status = 'GRADED'`**, và ghi audit `grade.finalized`.

### Luồng 4: Xem trước ẩn danh và công bố vào kho bài

1. Sau khi bài nộp đạt trạng thái `GRADED`, từng tác giả (chính sinh viên với bài cá nhân, hoặc **mọi** thành viên nhóm với bài nhóm) gửi quyết định đồng ý qua `POST /submissions/:id/archive-consent` (`{ consent: true }`).
2. Để công bố bài vào kho (`POST /submissions/:id/archive/publish`), **4 điều kiện bắt buộc phải đúng cùng lúc**:
   - Người gọi là giảng viên trực tiếp dạy lớp học phần đó (`can(actor, 'archive.publish', ctx)` kiểm vai trò và `courseTeacherId === actor.id`).
   - Bài nộp đã chấm xong (`status` là `GRADED` hoặc `ARCHIVED`).
   - Toàn bộ tác giả của bài nộp đều đang giữ trạng thái đồng ý (`allConsented === true`; thiếu dù chỉ 1 thành viên sẽ bị chặn với `403 consent_missing`).
   - Dấu vân tay `previewSha256` giảng viên gửi lên phải khớp chính xác với mã băm SHA-256 của văn bản ẩn danh hiện tại (buộc giảng viên phải xem trước qua `POST /submissions/:id/archive/preview`; nếu bài nộp vừa thay đổi làm lệch mã băm sẽ bị chặn với `409 preview_stale`).
3. Khi thoả mãn đủ điều kiện, hệ thống ghi bản ghi vào `archive_entries` (chỉ lưu mức xếp loại `GIOI` / `KHA` / `TB`, không lưu điểm số chi tiết), chuyển `Submission` (và `Group` nếu có) sang `ARCHIVED`, kèm audit `archive.published`.

### Luồng 5: Tìm kiếm kho bài khoá trước

1. Chỉ `TEACHER` và `SENIOR_TEACHER` mới vượt qua kiểm tra `can(actor, 'archive.search')` (sinh viên và quản trị viên đều nhận `403 forbidden_role`).
2. **Lọc khoa ở đâu, trước hay sau xếp hạng, và vì sao?**
   - Việc lọc theo khoa được thực thi **ở cả 2 tầng** (phòng thủ chiều sâu) và đặt **TRƯỚC khi xếp hạng**:
     1. Tại `apps/api`: hàm thuần `searchScope(actor)` chỉ trích xuất duy nhất `[actor.departmentId]` của chính người tìm để truyền vào trường `department_ids` khi gọi `services/ai`. Client không có tham số nào để tự truyền mã khoa khác.
     2. Tại `services/ai`: ngay dòng đầu tiên của `ArchiveIndex.search()`, danh sách các đoạn văn (`chunks`) được lọc cứng `candidates = [c for c in self.chunks if c["department_id"] in allowed]` **trước khi** dựng chỉ mục BM25 tạm thời hoặc nhân vô hướng ma trận vector và hợp nhất RRF.
   - **Lý do bắt buộc lọc trước khi xếp hạng**: Nếu xếp hạng toàn cục rồi mới cắt `top-k` và lọc khoa ở bước cuối, có hai rủi ro nghiêm trọng: (a) các đoạn khớp cao ở khoa khác chiếm hết `TOP_N` ứng viên khiến giảng viên khoa hiện tại nhận rỗng dù khoa mình có bài phù hợp (suy giảm Recall); (b) thống kê tần số từ IDF của BM25 bị nhiễu hoặc rò rỉ gián tiếp sự tồn tại của tài liệu khoa khác, thậm chí sơ suất ở bước hậu lọc sẽ làm lộ nội dung chéo khoa (`leak_count > 0`).
3. Mọi lần tìm kiếm thành công đều ghi dòng `archive.searched` vào `audit_log` (chỉ lưu `{ k, hitIds }`, không lưu lại nội dung văn bản kết quả).

---

## 4. Phân tách miền thuần (Pure Domain Core) khỏi hạ tầng

Hệ thống tuân thủ chặt chẽ nguyên tắc tách lõi nghiệp vụ thuần khỏi framework, cơ sở dữ liệu và giao tiếp mạng, được kiểm soát tự động ngay trong CI bởi ESLint và `import-linter`.

### Phía TypeScript (`apps/api` và `apps/web`)

Mảng `PURE_FILES` trong `eslint.config.mjs` cấm tuyệt đối các file miền thuần import `@nestjs/*`, `@prisma/*`, `express`, `next/*`, `react` hoặc đọc biến môi trường `process.env`. Đồng thời quy tắc `NO_PARENT_IMPORT` cấm mọi đường dẫn tương đối leo thư mục `../` (bắt buộc dùng bí danh `#src/*` ở `api` và `@/*` ở `web`):

- **`apps/api/src/access/permissions.ts`**: Hàm thuần duy nhất `can(actor, action, ctx)` quyết định toàn bộ 18 hành động phân quyền trong hệ thống, trả về `{ ok: true }` hoặc `{ ok: false, reason: DenyReason }` theo đúng thứ tự ưu tiên luật. Đi kèm `searchScope(actor)` và `isTeacher(actor)`.
- **`apps/api/src/contribution/contribution.ts`**: Hàm thuần `contributionReport(input)` tính số việc hoàn thành, số việc đã xác minh (trạng thái `DONE` và có minh chứng không phải buổi họp của chính người nhận được đồng đội `CONFIRM` mà không có `DISPUTE`), tỷ trọng `verifiedShare`, điểm họp `meetingsAttended`, hệ số đồng đội `peerFactor` (kiểu Buddycheck, loại tự chấm) và gắn các cờ tín hiệu cá nhân (`has_disputes`, `no_verified_work`, `last_minute`, `thin_evidence`, `self_sized`, `peer_outlier`) cùng cờ cấp nhóm (`dominant_member`, `unverified_majority`).
- **`apps/api/src/archive/anonymize.ts`**: Hàm thuần `anonymize(text, people)` chuẩn hoá Unicode NFC, thay thế họ tên đầy đủ trước rồi mới thay tên gọi bằng bí danh `SV1..SVn` theo ranh giới từ Unicode, và che email, mã sinh viên (có nhãn `MSSV/MSV/mã SV` hoặc chuỗi 8–10 chữ số rời), số điện thoại Việt Nam.
- **`apps/api/src/evidence/content-hash.ts`**: Hàm thuần `normalizeEvidence()` và `evidenceHash()` tính dấu vân tay SHA-256 bất biến với hoa/thường, dạng tổ hợp/dựng sẵn Unicode, khoảng trắng thừa và tham số theo dõi `utm_*` trong URL.
- **`apps/api/src/tasks/transitions.ts`**: Bảng trạng thái `TASK_TRANSITIONS` và hàm `checkTaskTransition()` kiểm soát đồ thị chuyển trạng thái việc nhóm (`TODO ↔ IN_PROGRESS ↔ IN_REVIEW ↔ DONE`) và bắt buộc có `assigneeId` trước khi sang `IN_PROGRESS`.
- **`apps/api/src/auth/token.ts`**, **`common/error-codes.ts`**, **`common/app-error.ts`**, **`common/keyset.ts`**: Ký/xác thực token HMAC, từ điển mã lỗi tiếng Việt duy nhất, lớp lỗi miền và bộ mã hoá con trỏ phân trang keyset.
- **`apps/web/src/lib/constants.ts`**, **`lib/format.ts`**, **`lib/nav.ts`**: Từ điển nhãn giao diện tiếng Việt, hàm định dạng số/điểm/thời hạn và hàm ánh xạ thanh điều hướng theo vai trò `navFor(role)`, `homeFor(role)`.
- **Tách biệt truy vấn dữ liệu (`*-queries.ts`)**: ESLint cấm viết truy vấn `findMany` trực tiếp trong controller/service; toàn bộ câu đọc danh sách được gom về các module `*-queries.ts` có `orderBy` và `take` tường minh để bộ kiểm thử `sql-plan.e2e-spec.ts` chạy `EXPLAIN` xác thực chỉ mục.

### Phía Python (`services/ai`)

Ba hợp đồng kiến trúc trong `services/ai/pyproject.toml` (`[tool.importlinter]`) được kiểm tự động bằng `lint-imports`:

1. **Lõi thuần không biết Web, DB hay mạng**: Các gói `ai.textnorm`, `ai.errors`, `ai.retrieval`, `ai.assess.schemas` và `eval` bị cấm import `fastapi`, `starlette`, `psycopg`, `httpx` cũng như các lớp hạ tầng `ai.infra`, `ai.routes`, `ai.container`, `ai.security`.
2. **Hạ tầng không gọi ngược lên tầng giao vận**: `ai.infra` (`db.py`, `archive_store.py`) không được phép phụ thuộc vào `ai.main`, `ai.routes`, `ai.deps` hay `ai.security`.
3. **Route không tự mở kết nối DB**: `ai.routes` (`archive.py`, `assess.py`) bị cấm import `ai.infra` và `psycopg`; mọi phụ thuộc đi qua `ContainerDep` được gắn ở composition root `ai/main.py`. Ngoài ra `ruff` chặn cứng `os.environ`, `os.getenv` và thư viện `requests` (bắt buộc đọc cấu hình qua `ai.config.Settings` và gọi HTTP có timeout qua `httpx`).

---

## 5. Ranh giới tin cậy và bảo mật

### Ranh giới theo vai trò và khoa

Hệ thống phân định 4 vai trò trong enum `Role` gắn với cột `department_id` (`NULL` đối với `ADMIN` toàn trường):

| Vai trò | Phạm vi dữ liệu học tập & chấm điểm | Kho bài ẩn danh (`archive_entries`) | Nhật ký kiểm toán (`audit_log`) |
| --- | --- | --- | --- |
| **`STUDENT`** | Chỉ xem đề bài lớp đã đăng ký (`enrollments`), nộp bài của mình/nhóm mình, thao tác việc & minh chứng trong nhóm mình khi `ACTIVE`. Chỉ thấy dòng đóng góp và mục điểm cá nhân của **chính mình**; tuyệt đối không thấy bản nháp AI (`403 forbidden_role`). | Chỉ xem trạng thái đồng ý và bật/rút đồng ý trên bài nộp mà mình là tác giả. Không tìm kiếm, không liệt kê kho. | Không có quyền xem (`403 forbidden_role`). |
| **`TEACHER`** | Quản lý bài tập, nhóm, chạy nháp AI, xem báo cáo đóng góp toàn nhóm, duyệt mục chấm và chốt điểm cho **các lớp mình trực tiếp giảng dạy** (`courses.teacher_id = actor.id`). | Xem trước bản ẩn danh và công bố bài của lớp mình dạy (khi đã chấm và đủ đồng ý); tìm kiếm và liệt kê bài kho **chỉ trong khoa của mình**. | Không có quyền xem (`403 forbidden_role`). |
| **`SENIOR_TEACHER`** (Trưởng khoa) | Xem lớp, bài tập, bài nộp, nhóm, báo cáo đóng góp và chi tiết bản chấm trong **toàn bộ khoa của mình** (`department_id`); chỉ chạy chấm/chốt điểm trên lớp mình trực tiếp dạy. | Tìm kiếm, liệt kê và gỡ bài khẩn cấp (`DELETE /archive/:id`) trong **phạm vi khoa của mình**. | Xem nhật ký thao tác được lọc cứng theo `department_id` của khoa mình. |
| **`ADMIN`** | Tài khoản vận hành hệ thống; không tham gia nộp bài hay chấm bài. | Được gỡ bài khẩn cấp (`DELETE /archive/:id`) trên toàn trường nhưng **không được gọi API tìm kiếm nội dung kho bài** (`can(admin, 'archive.search')` trả `forbidden_role`). | Xem nhật ký thao tác toàn trường. |

### Ranh giới dịch vụ nội bộ và cơ sở dữ liệu

- **Ai được gọi `services/ai`?**
  Chỉ `apps/api` được phép gọi `POST /archive/search` và `POST /assess/draft` thông qua mạng nội bộ Docker kèm header `x-internal-token` khớp với `AI_INTERNAL_TOKEN` (kiểm tra thời gian hằng bằng `hmac.compare_digest` tại `ai/security.py`). Trình duyệt người dùng không bao giờ giao tiếp trực tiếp với `services/ai`; yêu cầu thiếu hoặc sai mã nội bộ lập tức bị từ chối với `401 unauthenticated` (trừ endpoint công khai `GET /health` dùng cho Docker healthcheck).

- **`services/ai` đọc được bảng nào và bị chặn bảng nào?**
  Khi khởi tạo volume PostgreSQL, script `infra/postgres/10-ai-reader.sh` tạo role `ai_reader` với chế độ `ALTER ROLE ai_reader SET default_transaction_read_only = on`. Sau đó migration `0002_audit_guard/migration.sql` chỉ cấp đúng hai quyền tối thiểu:
  `GRANT USAGE ON SCHEMA public TO ai_reader` và `GRANT SELECT ON "archive_entries" TO ai_reader`.
  Role `ai_reader` **không có quyền đọc** `users`, `submissions`, `evidence`, `assessments`, `groups`, `audit_log` hay bất kỳ bảng nào khác, đồng thời không thể thực hiện thao tác ghi ngay cả trên `archive_entries`.

- **Cách kiểm chứng trực tiếp bằng `psql`**:
  Có thể chứng minh ranh giới phân quyền cấp PostgreSQL của `ai_reader` và trigger chỉ-thêm của `audit_log` bằng các lệnh `psql` sau:

  ```bash
  # 1. Chứng minh ai_reader đọc được archive_entries nhưng bị từ chối ở bảng users và submissions:
  psql "postgresql://ai_reader:${AI_READER_PASSWORD}@127.0.0.1:55445/app" \
    -c "SELECT count(*) FROM archive_entries;"
  # -> Thành công (trả về số bài trong kho)

  psql "postgresql://ai_reader:${AI_READER_PASSWORD}@127.0.0.1:55445/app" \
    -c "SELECT count(*) FROM users;"
  # -> ERROR:  permission denied for table users

  psql "postgresql://ai_reader:${AI_READER_PASSWORD}@127.0.0.1:55445/app" \
    -c "SELECT count(*) FROM submissions;"
  # -> ERROR:  permission denied for table submissions

  # 2. Chứng minh ngay cả role chủ sở hữu (app) cũng không thể sửa hoặc xoá audit_log:
  psql "postgresql://app:app@127.0.0.1:55445/app" \
    -c "DELETE FROM audit_log;"
  # -> ERROR:  audit_log is append-only (SQLSTATE 42501 / insufficient_privilege)
  ```
