# Các Đánh đổi Kỹ thuật trong MVP và Lộ trình Đợt 2

Mọi quyết định kiến trúc trong **TicketFlow Edu** đều tuân theo nguyên tắc *"đo trước, thêm thành phần sau; mỗi thành phần hạ tầng thêm vào là một bề mặt lỗi phải vận hành"*. Tài liệu này ghi lại lý do kỹ thuật đằng sau 5 đánh đổi có chủ đích ở giai đoạn MVP, ngưỡng chuyển đổi cụ thể sang lộ trình Đợt 2, và giới hạn phát hiện thông đồng xác nhận chéo ở mục 6.

---

## 1. Chỉ dùng một PostgreSQL 18 ở MVP — chưa thêm Redis, BullMQ hay S3

### Quyết định ở MVP
Toàn bộ trạng thái giao dịch, văn bản bài nộp (`200..100.000` ký tự), minh chứng nhóm, kho học liệu ẩn danh và nhật ký kiểm toán `audit_log` đều lưu trong **duy nhất một PostgreSQL 18**, chưa đưa Redis, hàng đợi BullMQ hay kho đối tượng S3/MinIO vào ngăn xếp triển khai.

### Lý do chọn đánh đổi này
- **Đủ sức chứa cho quy mô mục tiêu 4.000–6.000 sinh viên trong 4 năm**: Với ước lượng khoảng `1,15 triệu` bài nộp văn bản, `1 triệu` việc nhóm, `2 triệu` minh chứng và vài chục triệu dòng `audit_log`, tổng dung lượng văn bản và chỉ mục chỉ ở mức vài chục GB — hoàn toàn nằm trong vùng vận hành tối ưu của một máy chủ PostgreSQL 18 khi được đánh chỉ mục đúng (`submissions(assignment_id, submitted_at, id)`, `enrollments(user_id)`, `audit_log(department_id, id)`) và dùng phân trang con trỏ keyset thay cho `OFFSET`.
- **Đảm bảo tính nguyên tử ACID tuyệt đối**: Việc ghi dữ liệu nghiệp vụ kèm `audit_log` trong cùng `prisma.$transaction`, kết hợp khoá lạc quan `version` + `If-Match`, không gặp bài toán đồng bộ hai pha (dual-write) giữa DB với cache hay message broker.
- **Tối giản chi phí vận hành thử nghiệm ở trường**: Phòng CNTT hoặc nhóm giảng viên chạy thử chỉ cần quản trị và sao lưu (`pg_dump`) đúng một nguồn dữ liệu duy nhất.

### Giới hạn và lộ trình Đợt 2
- **Tệp đính kèm nhị phân (Đợt 2 — B9)**: Minh chứng kiểu `FILE` ở MVP chỉ lưu mô tả/trích đoạn văn bản. Nếu cho phép tải tệp trung bình `2 MB/bài`, dung lượng 4 năm sẽ lên tới `~2 TB` — không phù hợp để nhồi vào PostgreSQL. Ở B9, hệ thống bổ sung kho tương thích S3 tự host (**MinIO**), tải lên trực tiếp bằng URL ký sẵn (presigned URL), giới hạn dung lượng và trích xuất văn bản `docx/pdf` phục vụ tìm kiếm.
- **Cache và hàng đợi nháp AI (Đợt 2 — B10)**: Chỉ thêm **Redis** (đệm danh sách bài tập đêm hạn nộp) hoặc **BullMQ trên Redis** (xếp hàng yêu cầu nháp AI khi cả lớp được bấm chấm đồng loạt) **sau khi** số đo tải thực tế từ kịch bản k6 `deadline-night.js` cho thấy `p95` vượt mục tiêu (`list < 300 ms`, `submit < 800 ms` ở `200 req/s`).
- **Vận hành dài hạn 4 năm (Đợt 2 — B14)**: Thiết lập phân vùng bảng `audit_log` theo năm (table partitioning) khi vượt ngưỡng vài chục triệu dòng và quy trình tự động kiểm thử khôi phục bản sao lưu hằng tháng.

---

## 2. AI chỉ tạo bản nháp có trích dẫn — tuyệt đối không tự chấm điểm

### Quyết định ở MVP
Mô hình ngôn ngữ (`StubProvider` hoặc `OllamaProvider`) chỉ sinh bản nháp `Assessment` ở trạng thái `DRAFT` trên dữ liệu đã ẩn danh thành bí danh `SV1..SVn`. Không có bất kỳ đường tắt nào biến `suggested_points` thành điểm chính thức: giảng viên bắt buộc quyết định từng mục (`ACCEPTED`, `EDITED`, `MANUAL`) trước khi `POST /assessments/:id/finalize` cho phép chốt điểm.

### Căn cứ khoa học và pháp lý tham chiếu
1. **Độ lệch lớn giữa LLM và người chấm thực tế (QWK)**:
   - Nghiên cứu thực nghiệm trên bài tự luận đại học (*arXiv:2508.02442*) chỉ ra rằng điểm do LLM tự chấm lệch rất xa giảng viên, với hệ số đồng thuận **Quadratic Weighted Kappa (QWK) chỉ đạt từ `−0,04` đến `0,02`** và độ đồng thuận giữa các mô hình với nhau **Kendall's $W \le 0,42$**, dẫn tới kết luận bắt buộc phải có sự giám sát của con người (*"Human oversight remains critical"*).
   - Các khảo sát nền tảng về *LLM-as-a-Judge* (Zheng et al., *MT-Bench*, arXiv:2306.05685; Gu et al., arXiv:2411.16594) cũng ghi nhận trần đồng thuận khoảng `~80%` ngay cả ở tác vụ thuận lợi, đi kèm thiên vị độ dài (*verbosity bias*), thiên vị vị trí (*position bias*) và dao động điểm giữa các lần chạy.
2. **Phân loại rủi ro cao theo chuẩn EU AI Act**:
   - Phụ lục III mục 3(b) của **EU AI Act** xếp các hệ thống AI dùng để *"đánh giá kết quả học tập trong các cơ sở giáo dục"* vào nhóm **Rủi ro cao (High-Risk AI Systems)**, đòi hỏi khả năng giải thích, nhật ký truy vết bất biến và quyền quyết định cuối cùng thuộc về con người. Dù trường đại học tại Việt Nam không chịu sự điều chỉnh trực tiếp của luật EU, đây là chuẩn kỹ thuật tham chiếu vững chắc nhất để thiết kế hàng rào an toàn ngay từ đầu.

### Đánh đổi chấp nhận và lộ trình Đợt 2
- **Đánh đổi**: Mỗi tiêu chí phải gọi provider **2 lượt** (`attempt = 0, 1`) để mô-đun tất định `confidence.py` phạt điểm tin cậy khi hai lượt lệch nhau (`unstable`), phạt trích dẫn đơn (`single_citation`), ép `confidence = 0.0` khi thiếu/sai trích dẫn và đẩy mọi mục `< 0.7` hoặc có cờ tranh chấp (`has_disputes`, `no_verified_work`) lên đầu hàng chờ `GET /review-queue`. Thời gian tạo nháp chậm hơn gấp đôi so với gọi 1 lượt, đổi lại giảng viên biết chính xác mục nào cần đọc kỹ.
- **Lộ trình Đợt 2 (B12)**: Xây dựng kịch bản đo trực tiếp chỉ số **QWK** giữa điểm nháp AI (`suggested_points`) và điểm chốt thực tế của giảng viên (`final_points`) trên tập bài nộp đã chấm có sự đồng ý nghiên cứu, dùng số đo thật để tinh chỉnh rubric và ngưỡng `REVIEW_THRESHOLD`.

---

## 3. Lọc khoa trước khi xếp hạng BM25 + RRF trong RAM và ngưỡng chuyển sang `pgvector`

### Quyết định ở MVP
`services/ai` nạp các bản ghi `archive_entries` đang hoạt động (`unpublished_at IS NULL`) vào chỉ mục trong bộ nhớ `ArchiveIndex` (cắt đoạn `800` ký tự, gối `120`, nhúng bằng `HashEmbedder` `hash-384` không cần tải model nặng khi chạy CI, kết hợp `bm25s` và hợp nhất thứ hạng bằng **Reciprocal Rank Fusion — RRF** với `K_RRF = 60`). Khi tìm kiếm, danh sách đoạn văn được **lọc cứng theo `department_id` của người tìm trước khi chạy BM25 và tích vô hướng vector**.

### Lý do chọn đánh đổi này
- **Không thể rò rỉ dữ liệu chéo khoa và không mất Recall**: Nếu xếp hạng trên toàn trường rồi mới cắt `TOP_N = 50` và lọc khoa ở bước cuối (post-filtering), một khoa có nhiều bài trùng từ khoá sẽ chiếm hết 50 vị trí đầu khiến giảng viên khoa khác nhận kết quả rỗng, đồng thời thống kê tần số từ IDF bị pha trộn giữa các khoa và bất kỳ thiếu sót nào ở tầng hậu lọc đều gây rò rỉ học liệu (`leak_count > 0`). Lọc trước khi xếp hạng (pre-filtering) triệt tiêu hoàn toàn nguy cơ này.
- **Tốc độ và sự đơn giản trong MVP**: Kho bài chỉ chứa các bài **đã chấm xong và được 100% tác giả đồng ý**, nên kích thước thực tế nhỏ hơn nhiều lần so với tổng số bài nộp. Với vài nghìn bài trong kho (vài chục nghìn đoạn), ma trận `float32` `N × 384` chỉ tốn vài chục MB RAM và nhân vô hướng bằng NumPy hoàn tất trong vài mili-giây mà không cần cài thêm extension C trên PostgreSQL. Cơ chế kiểm tra chữ ký `archive_signature()` giúp tự động làm mới chỉ mục khi có bài công bố hoặc rút đồng ý.

### Giới hạn và lộ trình Đợt 2
- **Ngưỡng chuyển sang `pgvector`**: Khi kho bài tích luỹ vượt ngưỡng khoảng **`50.000` đoạn văn (chunks)**, thời gian dựng lại chỉ mục trong RAM mỗi khi `archive_signature()` thay đổi và lượng bộ nhớ tiêu thụ khi chạy nhiều worker `services/ai` sẽ trở thành điểm nghẽn. Lúc đó, tầng lưu trữ vector sẽ chuyển sang extension **`pgvector`** ngay trên PostgreSQL 18 (kết hợp chỉ mục HNSW và điều kiện `WHERE department_id = $1`), giữ nguyên hợp đồng `Container` và bộ kiểm định chất lượng RAGScore (`recall@5`, `MRR@10`, `leak_count == 0`).
- **Mở rộng học liệu khoá sau (Đợt 2 — B5, B6, B13)**: Thay vì mở kho bài thô cho sinh viên (dễ dẫn tới sao chép), B5 xây dựng **gói bài mẫu có chú thích theo rubric** chỉ mở sau khi nhóm nộp đề cương kèm dấu chìm chỉ-đọc; B6 bổ sung kiểm tra độ trùng **5-gram Jaccard** với kho bài trong khoa (`≥ 0.3` gắn cờ `high_overlap` riêng cho giảng viên); B13 nâng ô tìm kiếm của giảng viên thành câu trả lời tổng hợp có trích dẫn được kiểm chứng độ trung thực (faithfulness).

---

## 4. Tự viết lớp bọc giao diện `src/ui` ở MVP để sẵn sàng thay bằng Meta `astryx` ở Đợt 2 (B1)

### Quyết định ở MVP
Toàn bộ 5 nhóm màn hình tiếng Việt của `apps/web` chỉ được phép import các thành phần giao diện cơ sở (`Alert`, `Button`, `EmptyState`, `Field`, `Select`, `StatusBadge`, `TextArea`, cùng bố cục `PageHeader`, `Card`, `Section`, `Stat`) từ điểm neo duy nhất `@/ui` (`apps/web/src/ui/`). Ở MVP ban đầu, lớp này được hiện thực bằng React 19 thuần và CSS Modules (`ui.module.css`) không phụ thuộc thư viện ngoài (`FieldFrame` sau đó đã bỏ khi tích hợp astryx).

### Lý do chọn đánh đổi này
- **Tránh đặt cược đường găng MVP vào thư viện đang ở giai đoạn Beta**: Hệ thiết kế mã nguồn mở **`meta/astryx`** (MIT, React 19 + StyleX) rất phù hợp về định hướng dài hạn nhưng vẫn đang gắn nhãn *"Currently in Beta"*; việc tích hợp trình biên dịch build-time StyleX với chế độ SSR/Server Actions của Next.js 16 tiềm ẩn rủi ro tương thích chưa được kiểm chứng hết.
- **Định luật cô lập thay đổi (Adapter Boundary)**: Nhờ khoá chặt quy ước *"trang nghiệp vụ chỉ gọi `@/ui`, không tự viết thẻ điều khiển rời"*, hệ thống có ngay giao diện ổn định, chuẩn ARIA (`role="alert"`, `aria-invalid`, `aria-describedby`), đạt kiểm thử trình duyệt thực tế mà vẫn giữ nguyên đường nâng cấp sạch sẽ.

### Lộ trình Đợt 2 (B1)
- **Trạng thái (cập nhật 2026-12-20):** astryx **B1 đã được tích hợp sớm** theo yêu cầu người dùng trong đợt nâng cấp giao diện, thay vì chờ Đợt 2. Cụ thể: ghim phiên bản **`@astryxdesign/core` 0.7.29** (cùng `@astryxdesign/theme-neutral` 0.7.29, `@astryxdesign/cli` 0.7.29, peer `@stylexjs/stylex` 0.19.2); đi theo **đường Plain CSS** với stylesheet dựng sẵn `src/theme/husc.css` (không cần StyleX compiler trong `next build`); bọc `<Theme theme={huscTheme} mode="light">` và `InternationalizationProvider` locale `vi-VN` trong `src/theme/Providers.tsx`; theme **`husc`** (`src/theme/husc.ts`) kế thừa neutral và đổi token giấy/mực/teal/thổ hoàng với font Literata + Be Vietnam Pro. Lý do ban đầu vẫn giữ nguyên cho giai đoạn MVP; rủi ro Beta được chấp nhận có chủ đích và kiểm chứng lại bằng toàn bộ Tan ladder (xem [docs/verification-results.md](verification-results.md)).

---

## 5. Token HMAC không trạng thái + `dev-login` so với SSO của trường

### Quyết định ở MVP
`apps/api` tự phát hành và xác thực Bearer token không trạng thái định dạng `v1.<userId>.<exp>.<sig>` ký bằng HMAC-SHA256 (`AUTH_SECRET ≥ 32` ký tự, thời hạn `8 giờ`), kết hợp cookie `httpOnly` (`tfe_token`) phía `apps/web` và cổng đăng nhập thử `POST /auth/dev-login` chỉ mở khi `DEV_LOGIN=1`.

### Lý do chọn đánh đổi này
- **Chặt chẽ hơn header giả lập nhưng không kéo phức tạp OAuth/OIDC vào MVP**: So với việc truyền header định danh thô không ký, token HMAC buộc mọi request đi qua `AuthGuard` thật, kiểm tra chữ ký thời gian hằng (`timingSafeEqual`) và bảo vệ phiên trên trình duyệt khỏi XSS nhờ cookie `httpOnly`, đồng thời giữ cho `apps/api` hoàn toàn stateless để nhân bản ngang dễ dàng khi đo tải k6.
- **Độc lập với hạ tầng CNTT của trường trong giai đoạn demo**: Việc tích hợp SSO thực tế đòi hỏi đăng ký client với IdP của phòng CNTT nhà trường — điều không thể có ở giai đoạn phát triển độc lập và kiểm thử CI. Khi đặt `DEV_LOGIN=0`, cổng đăng nhập thử tự động đóng hoàn toàn (`404 not_found`).

### Giới hạn và lộ trình Đợt 2 (B8, B11)
- **Thu hồi phiên tức thời**: Token không trạng thái không thể thu hồi đơn lẻ trước hạn `8 giờ` nếu không tra bảng phụ (hiện tại nếu tài khoản bị xoá khỏi bảng `users`, `AuthGuard` vẫn chặn được ngay vì luôn đối chiếu `userId` trong DB).
- **Tích hợp vận hành thực tế tại trường**: Ở **B11**, hệ thống thay luồng `dev-login` bằng **SSO chuẩn của trường** (OIDC / SAML / CAS tuỳ hạ tầng phòng CNTT cấp) và tắt cứng `DEV_LOGIN=0` trên môi trường production; song song với **B8** cho phép nhập danh sách lớp học phần (`enrollments`) và đề bài trực tiếp từ tệp CSV xuất ra từ phần mềm quản lý đào tạo.

---

## 6. Thông đồng xác nhận chéo: hệ thống phát hiện được gì và không được gì

### Câu hỏi bắt buộc (plan P5b, dòng 51)

> Minh chứng có thể bị "làm đẹp": hai bạn thân xác nhận chéo cho nhau, hoặc dồn minh chứng vào đêm cuối. P5b không chống được thông đồng; nó chỉ biến hành vi đáng ngờ thành tín hiệu cho giảng viên. Giảng viên vẫn là người kết luận.

### Hệ thống phát hiện được (tín hiệu, không phải kết luận)

- **Trùng nội dung minh chứng trong cùng nhóm**: `POST /groups/:id/evidence` chuẩn hoá nội dung (hoa/thường, Unicode, khoảng trắng thừa, tham số `utm_*` với `LINK`), băm SHA-256 và ràng buộc `UNIQUE (group_id, content_hash)`. Nộp trùng trả `409 duplicate_evidence` kèm `details: { existingId, authorId }` (tác giả ghi trước), ghi audit `evidence.duplicate_attempt` trong transaction riêng.
- **Cờ hành vi tính từ dữ liệu** (`apps/api/src/contribution/contribution.ts`), không suy đoán ngoài hệ thống:
  - Cờ cá nhân: `has_disputes` (có minh chứng bị đồng đội `DISPUTE`), `no_verified_work` (không có việc `DONE` nào được xác minh), `last_minute` (>50% minh chứng của mình ghi trong 24 giờ cuối trước hạn và có ít nhất 2 minh chứng), `thin_evidence` (quá nửa minh chứng không phải buổi họp, dưới 200 ký tự và chưa được `CONFIRM`), `self_sized` (có việc đã được xác minh `size = 3` do chính mình đặt kích thước), `peer_outlier` (`peerFactor < 0.8` hoặc `> 1.2` — hiện bảng `peer_ratings` chưa có endpoint ghi nên cờ này chưa phát sinh ở MVP).
  - Cờ cấp nhóm: `dominant_member` (nhóm từ 3 người và có người `verifiedShare > 0.6`), `unverified_majority` (chưa quá nửa số việc `DONE` được xác minh).
- **Không ai tự xác nhận minh chứng của mình**: `POST /evidence/:id/ack` trả `403 own_evidence` nếu người gọi là tác giả; bước tính báo cáo cũng lọc bỏ mọi ack của chính tác giả.
- **Audit đầy đủ**: mọi ack ghi `evidence.acked` (meta `{ verdict }`) trong cùng transaction; duyệt mục chấm và chốt điểm ghi `assessment.item_decided`/`grade.finalized`.
- **Hàng chờ ưu tiên chỗ đáng ngờ**: mục có cờ `has_disputes`/`no_verified_work` bị trừ 0.3 độ tin cậy và luôn `needsReview = true`; `GET /review-queue` xếp `needsReview DESC, confidence ASC` để giảng viên xem chỗ rủi ro trước.

### Hệ thống KHÔNG phát hiện được (giới hạn trung thực)

- **Thông đồng**: hai bạn thân xác nhận khống cho nhau (kể cả `CONFIRM` hàng loạt), làm hộ ngoài hệ thống, hoặc thống nhất xoá dấu vết không đi qua hệ thống.
- **Dồn việc/minh chứng đêm cuối**: chỉ có cờ `last_minute` dựa trên `created_at`; không phân tích thiết bị, IP, hay thời gian gõ.
- **Nội dung minh chứng không phải bằng chứng thật**: hệ thống tin nội dung đã ghi, chỉ đối chiếu xác nhận chéo và độ dài; không xác minh ai là người thực sự viết.
- **Trùng lặp giữa các nhóm hoặc giữa các kỳ**: ràng buộc trùng chỉ trong `(group_id, content_hash)`; kiểm tra trùng 5-gram Jaccard với kho bài trong khoa là việc của **B6 (Đợt 2)**, chưa có ở MVP.
- **Danh tính người ghi**: token HMAC + `dev-login` xác nhận tài khoản đăng nhập, không xác minh danh tính sinh viên thật hay người đang ngồi trước máy.

### Kết luận

P5b **không chống được thông đồng xác nhận chéo**; nó chỉ biến hành vi đáng ngờ thành tín hiệu để giảng viên hỏi lại, đối chiếu với bản nháp AI (đã ẩn danh) và chốt điểm. **Giảng viên là người kết luận** — không có cờ nào tự trừ điểm hay tự kết luận sinh viên gian lận.
