# Quyền riêng tư và phân quyền truy cập — Kho bài ẩn danh (T11)

Tài liệu này mô tả ai thấy được gì trong hệ thống, cơ chế đồng ý của tác giả trước khi bài
được đưa vào kho dùng chung, cách ẩn danh văn bản và giới hạn đã biết của nó, cùng vai trò
`ai_reader` của dịch vụ AI. Viết cho cả giảng viên, sinh viên và người vận hành hệ thống.

## 1. Bảng: ai thấy gì

| Vai trò | Bài nộp | Kho bài (archive) | Tìm kiếm kho | Nhật ký audit |
| --- | --- | --- | --- | --- |
| Sinh viên (STUDENT) | Bài của mình / nhóm mình; không thấy bài người khác | Chỉ bài của nhóm mình, và chỉ khi đang xem bài nộp đó (`GET /submissions/:id/archive-consent`) | Không (403 `forbidden_role`) | Không |
| Giảng viên (TEACHER) | Bài của các lớp mình dạy | Bài đã công bố của khóa mình; được preview + công bố khi đủ điều kiện | Trong khoa của mình (`searchScope` trả đúng một khoa) | Không |
| Trưởng khoa (SENIOR_TEACHER) | Bài trong khoa mình | Bài đã công bố trong khoa mình | Trong khoa của mình | Nhật ký trong khoa mình |
| Quản trị (ADMIN) | Tất cả (vận hành) | Tất cả; được gỡ bài khỏi kho (`DELETE /archive/:id`) | Không qua API tìm kiếm (luật chỉ cho giảng viên) | Toàn bộ |
| Dịch vụ AI | Không đọc bài nộp | Chỉ đọc `archive_entries` bằng role `ai_reader` (chỉ SELECT) | Nhận truy vấn do api gửi, không tự truy vấn nguồn khác | Không |

Nguyên tắc chung: mọi quyết định "ai được làm gì" nằm trong một hàm duy nhất
`apps/api/src/access/permissions.ts` (`can(actor, action, ctx)`); các endpoint chỉ gọi và
ném lý do từ chối thành mã lỗi 403. Không có endpoint nào tự chế luật riêng.

## 2. Đồng ý và rút đồng ý (consent)

- Bài chỉ được đưa vào kho khi **mọi tác giả** đồng ý: sinh viên nộp cá nhân đồng ý cho chính
  mình; bài nhóm cần **từng thành viên** đồng ý (`POST /submissions/:id/archive-consent`
  `{ consent: true }`, upsert theo cặp `submissionId_userId`).
- Giảng viên xem bản ẩn danh qua `POST /submissions/:id/archive/preview` và công bố qua
  `POST /submissions/:id/archive/publish`. Publish yêu cầu lại dấu vân tay SHA-256 của bản
  xem trước (`previewSha256`); văn bản đã đổi mà vân tay cũ → 409 `preview_stale`, buộc xem
  lại trước khi chốt.
- **Rút đồng ý:** một tác giả gửi `consent: false` thì hệ thống ngay lập tức:
  1. đặt `unpublished_at` cho dòng kho đang còn ở kho (nếu có) — bài biến mất khỏi tìm kiếm;
  2. trả bài nộp về `GRADED` (và trạng thái nhóm về `GRADED` nếu là bài nhóm);
  3. ghi audit `archive.consent_changed` với `{ consent }`.
- Trạng thái đồng ý xem được tại `GET /submissions/:id/archive-consent`
  (`myConsent`, `consentedCount/requiredCount`, `allConsented`, dòng kho kèm ngày gỡ).
- Mọi hành động kho (đồng ý, công bố, gỡ, tìm kiếm) đều ghi vào `audit_log` trong cùng
  transaction với thay đổi dữ liệu; nhật ký tìm kiếm **không** lưu văn bản kết quả, chỉ lưu
  `k` và danh sách id bài trúng (`hitIds`).

## 3. Ẩn danh: làm gì và giới hạn

Trước khi vào kho, văn bản bài nộp chạy qua hàm thuần `anonymize(text, people)`:

- Thay **tên đầy đủ** trước rồi mới đến **tên gọi** (từ cuối trong họ tên), không phân biệt
  hoa thường, chỉ khớp nguyên từ, có chuẩn hoá Unicode (NFD → NFC) trước khi so sánh. Bí danh
  là `SV1..SVn` gán theo thứ tự id người tăng dần trong danh sách tác giả.
- Thay email → `[email]`; chuỗi mã sinh viên có nhãn (`MSSV/MSV/mã SV` + 6–12 ký tự) và chuỗi
  **8–10 chữ số viết rời** → `[mã SV]`; số điện thoại Việt Nam (`0`/`+84` + 9 chữ số, cho phép
  cách bằng khoảng trắng/chấm/gạch) → `[số điện thoại]`.
- Bộ đếm `replaced` chỉ đếm số lần thay **tên**; email/mã SV/điện thoại được thay im lặng.

**Giới hạn đã biết (giảng viên phải xem preview trước khi công bố):**

- Tên riêng trùng địa danh hoặc từ thông dụng vẫn bị thay ("Bình Dương" → "SV2 Dương" khi "Bình"
  là tên gọi trong danh sách) — đây là lỗi về có, không phải mất dữ liệu.
- Người viết tên mình cách điệu, viết tắt khác chuẩn, hoặc tên nằm trong danh sách không đầy đủ
  thì có thể sót. Văn bản tự do không guaranteed ẩn danh 100% bằng regex.
- Vì vậy bước preview + chốt bằng vân tay (`previewSha256`) là bắt buộc về quy trình: giảng
  viên đọc bản ẩn danh trước khi công bố, và rút đồng ý luôn gỡ được bài khỏi kho.

## 4. Role `ai_reader` của dịch vụ AI

- Dịch vụ AI (`services/ai`) kết nối PostgreSQL bằng role riêng `ai_reader`, chỉ được
  **SELECT** trên `archive_entries` (phân quyền đặt ở migration 0002). Role này không đọc
  được `submissions`, `users` hay bảng khác.
- api gọi AI qua `POST {AI_BASE_URL}/archive/search` với header `x-internal-token`
  (`AI_INTERNAL_TOKEN`), body `{ query, department_ids, mode: 'hybrid', k }`, timeout 30s.
  Việc lọc theo khoa diễn ra ở cả hai tầng: api chỉ gửi id khoa của người tìm
  (`searchScope(actor)`), bộ chỉ mục AI cũng lọc theo `department_id` trước khi xếp hạng.
- Lỗi mạng/lỗi 5xx phía AI được api đổi thành 503 `service_unavailable`
  (`details.service = "ai"`), không để lộ lỗi thô ra người dùng.

## 5. Cơ sở pháp lý (cần người có chuyên môn rà lại)

- Hệ thống lưu và công bố bài nộp có chứa thông tin cá nhân (tên, mã sinh viên, liên lạc).
  Việc đồng ý từng tác giả, quyền rút đồng ý và gỡ ngay khỏi kho, cùng nhật ký truy cập là
  các biện pháp kỹ thuật tham chiếu theo **Luật 91/2025/QH15** và **Nghị định 356/2025**
  về bảo vệ dữ liệu cá nhân.
- **Lưu ý trung thực:** tài liệu này *chưa đọc toàn văn, cần người có chuyên môn xem lại
  trước khi chạy thật* — các dẫn chiếu luật ở trên chưa được đối chiếu điều-khoản; cần
  pháp chế kiểm tra trước khi vận hành thực tế cho người dùng thật.

## 6. Vận hành

- Seed kho mẫu: 16 bài hư cấu trong `apps/api/fixtures/archive-seed.jsonl` được nhập với
  `legacy_key = import:<archive_id>`, `submission_id = NULL`, người công bố là quản trị viên.
  Id khoa trong file (1 = CNTT, 2 = KT) được ánh xạ sang id thật của bảng `departments` lúc
  seed nên FK luôn hợp lệ.
- Gỡ bài khẩn cấp: `DELETE /archive/:id` (quản trị hoặc trưởng khoa đúng khoa) đặt
  `unpublished_at` và ghi audit `archive.unpublished`; bộ chỉ mục AI tự dựng lại khi chữ ký
  bảng `archive_entries` đổi.
