# TicketFlow Edu

Quản lý mọi bài tập của học phần, từ bài cá nhân đầu tiên tới bài nhóm cuối kỳ: ai làm phần nào, minh chứng có xác nhận chéo, AI nháp chấm có giảng viên duyệt từng mục, kho bài khoá trước ẩn danh chỉ giảng viên tìm được.

## Chạy trong một lệnh

```bash
cp .env.example .env      # bước bắt buộc; sửa cổng nếu trùng
docker compose up --build --wait
```

web http://localhost:3015 · api http://localhost:3115 · ai http://localhost:8115 · postgres localhost:55445

## Giao diện

Mở http://localhost:3015, gõ một email thử rồi bấm "Vào hệ thống" (chỉ chạy khi `DEV_LOGIN=1`):

| Email | Vai trò | Thử gì |
|---|---|---|
| `sv.an@uni.test` | Sinh viên, nhóm trưởng G1 | Nộp bài cá nhân, chia việc, ghi minh chứng |
| `sv.binh@uni.test` | Sinh viên G1 | Xác nhận hoặc phản đối minh chứng của An |
| `gv.lan@uni.test` | Giảng viên CNTT | Chạy nháp AI, duyệt từng mục, chốt điểm |
| `truongkhoa.cntt@uni.test` | Trưởng bộ môn | Tìm kho bài, xem nhật ký |

Danh sách màn, trạng thái trống/lỗi và cách thử tay: [docs/ui.md](docs/ui.md).

## Vấn đề

<!-- 3 câu: nỗi đau của giảng viên và sinh viên trong bài nhóm. Không nói "đã dùng ở trường X" nếu chưa có. -->

## Kiến trúc

<!-- Dán sơ đồ mục 2, link docs/architecture.md -->

## Quyết định chính

| Quyết định | Vì sao | Đánh đổi |
|---|---|---|
| AI chỉ nháp, giảng viên quyết từng mục | <!-- dẫn nguồn đo LLM lệch người chấm --> | <!-- --> |
| Độ tin cậy theo luật, không hỏi model | | |
| Lọc khoa trước khi xếp hạng | | |
| Role DB chỉ-đọc cho ai | | |
| audit_log chỉ thêm, DB chặn sửa | | |

## Kết quả đo (từ `services/ai/eval/results/latest.json`)

| Mode | recall@5 | MRR@10 | p95 (ms) |
|---|---|---|---|
| bm25 | [X] | [X] | [X] |
| vector | [X] | [X] | [X] |
| hybrid | [X] | [X] | [X] |

Rò rỉ giữa khoa: [X] kết quả sai khoa trên [X] truy vấn thử. Embedder: `hash-384`. Dữ liệu: 16 bài hư cấu, 32 câu hỏi.

## Đo tải đêm hạn nộp (từ `load/results/latest.json`)

Dữ liệu giả lập: [X] sinh viên, [X] bài nộp lịch sử, DB [X] GB. Máy đo: [X] (CPU, RAM). Tải: [X] req/s trong [X] phút.

| Request | p50 (ms) | p95 (ms) | p99 (ms) | Mục tiêu p95 |
|---|---|---|---|---|
| list | [X] | [X] | [X] | 300 |
| mine | [X] | [X] | [X] | 300 |
| submit | [X] | [X] | [X] | 800 |

Lỗi: [X]%. Mục tiêu là mục tiêu, không phải kết quả; đạt hay không ghi đúng như đo.

## Giới hạn đã biết

<!-- Thông đồng xác nhận chéo; ẩn danh theo tên có thể thay nhầm địa danh; FILE chỉ nhận văn bản; chưa SSO. -->

## Docs

architecture · db-design · api-reference · exactly-once-strategy · failure-handling · verification-results · trade-offs · ai-assessment-policy · privacy-and-access · eval-method · capacity
