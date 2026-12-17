# Chính sách chấm nháp bằng AI (T10)

Tài liệu này mô tả cam kết sản phẩm và các hàng rào kỹ thuật của luồng nháp chấm
`POST /submissions/:id/assessments` → duyệt mục → chốt điểm. Đối tượng đọc: giảng viên,
người vận hành và người đánh giá độc lập.

## 1. AI chỉ đề xuất, không quyết điểm

- Đầu ra của AI là **bản nháp** (`Assessment` trạng thái `DRAFT`): mỗi mục có
  `suggested_points` (điểm đề xuất), `confidence` (độ tin cậy), `needs_review` và `reasons`.
- Không có cơ chế nào tự biến điểm đề xuất thành điểm cuối. Điểm cuối (`final_points`) chỉ
  hình thành khi giảng viên quyết từng mục qua `PATCH /assessment-items/:id`:
  - `ACCEPTED`: nhận nguyên điểm AI đã đề xuất (mục không có điểm đề xuất → 422 `nothing_to_accept`);
  - `EDITED` / `MANUAL`: giảng viên tự cho điểm, bắt buộc nằm trong `[0, max_points]` của tiêu chí.
- `POST /assessments/:id/finalize` từ chối (422 `items_pending`, kèm `details.pending`) khi còn
  bất kỳ mục nào ở trạng thái `PENDING`. Chỉ khi mọi mục đã được quyết, bản chấm mới chuyển
  `FINAL`, bài nộp chuyển `GRADED` (bài nhóm: nhóm cũng `GRADED`).
- Mỗi quyết định mục và mỗi lần chốt đều ghi audit (`assessment.item_decided`, `grade.finalized`)
  trong cùng transaction với thay đổi dữ liệu; audit chỉ thêm (bảng `audit_log` bị trigger chặn
  UPDATE/DELETE).

## 2. Dữ liệu gửi sang service AI

Lời mời `POST /assess/draft` (schema ở `services/ai/ai/assess/schemas.py`) chỉ chứa:

- `group_ref`: mã tham chiếu bài nộp (`sub-<id>`), không chứa tên người.
- `rubric`: các tiêu chí của bài tập (khoá, tiêu đề, mô tả, điểm tối đa, phạm vi nhóm/cá nhân).
- `members`: danh sách thành viên **chỉ bằng bí danh** `SV1..SVn` (thứ tự theo `userId` tăng dần),
  kèm `verified_share` và `flags` từ báo cáo đóng góp (`contributionReport`). Bài cá nhân: một
  tác giả `SV1`.
- `evidence`: minh chứng đã **ẩn danh** (`anonymize` của T11 — thay tên đầy đủ/tên gọi bằng bí
  danh, xoá email, mã sinh viên, số điện thoại):
  - chính bài nộp, cắt thành các đoạn tối đa 4.000 ký tự; đoạn thứ i mang **id âm** `-(i+1)` để
    không trùng id minh chứng thật. Giảng viên thấy trích dẫn id âm dưới dạng "bài nộp, đoạn i+1";
  - minh chứng của nhóm (ghi chú, liên kết, tệp, biên bản họp) kèm id thật và tiêu đề việc đã ẩn danh.
- Không gửi: tên thật, email, mã sinh viên, số điện thoại, id người dùng thật. `rationale` nhận về
  cũng chạy qua `anonymize` lần nữa trước khi lưu, phòng khi model nhắc lại tên thật.
- Nhóm không có minh chứng vẫn chạy được nháp; AI sẽ không trích dẫn được gì và các mục liên quan
  xuống độ tin cậy (mục 3), bắt giảng viên xem kỹ.

## 3. Độ tin cậy (`confidence`) được tính thế nào

`confidence` **không lấy từ model** mà do luật tất định phía service AI tính
(`services/ai/ai/assess/confidence.py`):

1. **Lỗi cứng → 0.0**: không trích dẫn nào, trích dẫn ngoài danh sách minh chứng hợp lệ, hoặc điểm
   đề xuất ngoài `[0, max_points]`. Lý do: `no_citation`, `invalid_citation`, `invalid_points`.
2. **Chạy hai lượt đối chiếu**: mỗi tiêu chí được propose hai lần (`attempt = 0, 1`).
   - Hai lượt lệch nhau quá 20% điểm tối đa, hoặc một lượt không có điểm → trừ 0.4, lý do `unstable`;
   - Hai lượt khác nhau nhỏ → trừ 0.1, lý do `minor_variance`;
   - Hai lượt trùng hoàn toàn → không trừ.
3. **Trừ theo bằng chứng trích dẫn**: chỉ trích dẫn đúng một minh chứng → trừ 0.2 (`single_citation`).
4. **Trừ theo cờ thành viên**: thành viên mang cờ `has_disputes` hoặc `no_verified_work` → mỗi cờ
   trừ 0.3, lý do `flag:<tên-cờ>`.
5. Kết quả kẹp trong `[0, 1]`, làm tròn 2 chữ số. Mục `needs_review = true` khi `confidence < 0.7`
   hoặc có bất kỳ lý do `flag:` nào. Hàng chờ duyệt (`GET /review-queue`) ưu tiên mục cần duyệt
   trước, rồi độ tin cậy thấp trước — tức là chỗ AI không chắc luôn lên đầu.

Provider mặc định của môi trường kiểm thử là `stub` (tất định, không cần mạng): xếp minh chứng theo
độ trùng token bỏ dấu với tiêu chí. Độ tin cậy vẫn do luật ở trên quyết, không do stub "tự tin".

## 4. Chấm tay khi AI không phục vụ được

AI hỏng (mạng, timeout 60 giây, non-2xx) → API trả 503 `service_unavailable` và không ghi gì.
Giảng viên vẫn chấm được hoàn toàn không cần AI:

```
POST /submissions/:id/assessments?manual=1
```

tạo bản chấm `provider = manual`, `model = manual`, mọi mục `confidence = 0`, `needs_review = true`,
chưa có điểm đề xuất; quy trình duyệt mục và chốt điểm y hệt bản AI.

## 5. Điểm cuối hiển thị cho sinh viên

`GET /submissions/:id/grade` chỉ có hiệu lực sau khi bài `GRADED`/`ARCHIVED` (trước đó 422
`grade_not_ready`). Sinh viên thấy:

- điểm cuối (`final_points`) của các **tiêu chí nhóm** và **tiêu chí cá nhân của chính mình**, kèm
  `rationale` (đã ẩn danh) và `teacherNote`;
- **không** bao giờ thấy mục cá nhân của thành viên khác, `suggested_points`, `confidence` hay
  trạng thái `needs_review` của AI.

Giảng viên (người dạy lớp / trưởng khoa cùng khoa) thấy toàn bộ mục kèm điểm AI đề xuất để đối chiếu.

## 6. Nguồn đo: LLM chấm lệch người chấm ra sao

Các đo lường độc lập cho thấy "người chấm là LLM" có những lệch hệ thống mà luật ở mục 3 phải đối
phó:

- Zheng et al., *Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena* (arXiv:2306.05685, 2023):
  kể cả người chấm LLM mạnh nhất cũng chỉ đạt độ đồng thuận với chuyên gia khoảng **80%** ở các
  nhiệm vụ thích hợp, và lộ ra các lệch hệ thống — **thiên vị vị trí** (preferred position bias),
  **thiên vị dài dòng** (verbosity bias: thích đáp án dài hơn), **tự thiên vị** (self-enhancement
  bias: chấm cao bài chính mình viết) và lệch theo phong cách diễn đạt hơn là chất lượng.
- Gu et al., *A Survey on LLM-as-a-Judge* (arXiv:2411.16594, 2024): tổng hợp kết quả từ nhiều
  nghiên cứu — điểm số do LLM cho cùng một đầu vào có thể dao động giữa các lần chạy (độ tin cậy
  thấp), và độ đồng thuận với người giảm rõ khi tiêu chí đòi hỏi suy luận chuyên sâu hoặc bằng
  chứng gián tiếp.

Hệ quả áp dụng vào sản phẩm: (1) không cho một lượt gọi quyết điểm — chạy hai lượt và phạt khi
lệch (`unstable`); (2) không tin trích dẫn ít — phạt trích dẫn đơn (`single_citation`); (3) không
tin điểm khi thiếu bằng chứng — lỗi cứng về 0; (4) mọi mục mang cờ đóng góp nghi vấn đều bắt người
duyệt; (5) điểm cuối luôn do người quyết và có audit đầy đủ để kiểm toán ngược.

## 7. Những gì chưa làm (NonGoal)

- Không tự quy đổi điểm đồng đội vào điểm cuối: giảng viên tự quyết khi sửa mục (NonGoal của T10).
- Không lưu văn bản gốc của sinh viên kèm bản chấm: mọi văn bản trong `AssessmentItem.rationale`
  và lời mời AI đều qua `anonymize`.
- Không gọi AI theo hàng loạt: mỗi lần nháp là một yêu cầu từ giảng viên, có audit `assessment.drafted`
  (meta chỉ chứa số đếm và provider/model, không chứa tên hay email sinh viên).
