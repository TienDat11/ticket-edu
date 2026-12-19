# TicketFlow Edu

Quản lý mọi bài tập của học phần, từ bài cá nhân đầu tiên tới bài nhóm cuối kỳ: ai làm phần nào, minh chứng có xác nhận chéo, AI nháp chấm có giảng viên duyệt từng mục, kho bài khoá trước ẩn danh chỉ giảng viên tìm được.

## Chạy trong một lệnh

```bash
cp .env.example .env      # bước bắt buộc; sửa cổng nếu trùng
docker compose up --build --wait
```

web http://localhost:3015 · api http://localhost:3115 · ai http://localhost:8115 · postgres localhost:55445

## Giao diện

Mở http://localhost:3015, gõ một email thử rồi bấm "Đăng nhập" (chỉ chạy khi `DEV_LOGIN=1`):

| Email | Vai trò | Thử gì |
|---|---|---|
| `sv.an@uni.test` | Sinh viên CNTT (nhóm trưởng sau khi GV tạo nhóm cho bài BTL) | Nộp bài cá nhân, chia việc, ghi minh chứng |
| `sv.binh@uni.test` | Sinh viên CNTT (cùng nhóm với An) | Xác nhận hoặc phản đối minh chứng của An |
| `gv.lan@uni.test` | Giảng viên CNTT | Chạy nháp AI, duyệt từng mục, chốt điểm |
| `truongkhoa.cntt@uni.test` | Trưởng bộ môn | Tìm kho bài, xem nhật ký |

Lưu ý: `seed.ts` chỉ tạo tài khoản, khoa, lớp học phần, bài tập và kho bài mẫu — **chưa tạo nhóm nào**. Muốn thử trang nhóm, giảng viên tạo nhóm bằng lệnh trong [docs/ui.md](docs/ui.md) (hoặc để e2e/Playwright tự tạo qua API).

Web dùng hệ thiết kế **astryx 0.7.29** (`@astryxdesign/core`, theme `husc`, i18n `vi-VN`) làm phần hiện thực bên trong `src/ui`, kết hợp Next.js 16.5, React 19.2, TypeScript 6 và Zod 4. Danh sách màn, trạng thái trống/lỗi và cách thử tay: [docs/ui.md](docs/ui.md).

## Vấn đề

Giảng viên chấm bài tập nhóm không biết ai thật sự làm phần nào vì việc chia trên giấy còn minh chứng nộp lên không có xác nhận chéo, cũng không có gì đối chiếu giữa các thành viên. Chấm từng nhóm vì thế tốn thời gian và thiếu nhất quán giữa các nhóm, trong khi sinh viên không biết đóng góp của mình so với nhóm ra sao. Hệ quả là dễ có người gánh hết việc, làm hộ ngoài hệ thống hoặc dồn minh chứng vào đêm cuối mà giảng viên không thấy tín hiệu nào để hỏi lại.

## Kiến trúc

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

Dữ liệu chỉ đi theo hướng `Trình duyệt → apps/web → apps/api → (PostgreSQL | services/ai)`: mọi thao tác ghi đều qua `apps/api`, còn `services/ai` chỉ đọc bảng `archive_entries` bằng role `ai_reader` (chỉ `SELECT`). Chi tiết từng thành phần và 5 luồng nghiệp vụ: [docs/architecture.md](docs/architecture.md).

## Quyết định chính

| Quyết định | Vì sao | Đánh đổi |
|---|---|---|
| AI chỉ nháp, giảng viên quyết từng mục | Nghiên cứu trên bài tự luận đại học cho thấy LLM chấm lệch người thật (arXiv:2508.02442: QWK −0,04..0,02); EU AI Act xếp đánh giá kết quả học tập vào rủi ro cao nên con người phải duyệt | Mỗi mục gọi provider 2 lượt (chậm hơn) và giảng viên phải duyệt từng mục trước khi chốt điểm |
| Độ tin cậy theo luật, không hỏi model | `confidence.py` tất định (2 lượt lệch, trích dẫn, cờ) nên tái lập được và không tốn thêm lượt gọi model | Luật thủ công, không hiệu chỉnh xác suất; giảng viên vẫn là người quyết cuối |
| Lọc khoa trước khi xếp hạng | Chặn rò rỉ chéo khoa và không pha trộn IDF; `leak_count = 0` trên 24 truy vấn thử (8 probe × 3 mode) | Chỉ mục trong RAM, dựng lại theo `archive_signature()`; chuyển sang `pgvector` khi vượt ~50.000 đoạn (trade-offs §3) |
| Role DB chỉ-đọc cho ai | `ai_reader` chỉ được `SELECT` trên `archive_entries`; AI không ghi DB, mọi ghi đi qua `apps/api` | Thêm 1 hop HTTP + token nội bộ; AI phụ thuộc `apps/api` để có dữ liệu mới |
| audit_log chỉ thêm, DB chặn sửa | Trigger `audit_log_append_only` cấm `UPDATE`/`DELETE`/`TRUNCATE`; ghi cùng transaction với thay đổi nghiệp vụ | Bảng tăng nhanh (partition Đợt 2); không sửa/xoá được dòng cũ |

## Kết quả đo (từ `services/ai/eval/results/latest.json`)

| Mode | recall@5 | MRR@10 | p95 (ms) |
|---|---|---|---|
| bm25 | 0.9688 | 0.9740 | 1.14 |
| vector | 1.0000 | 0.9792 | 0.12 |
| hybrid | 1.0000 | 0.9844 | 1.34 |

Rò rỉ giữa khoa: 0 kết quả sai khoa trên 24 truy vấn thử (8 probe × 3 mode). Embedder: `hash-384`. Dữ liệu: 16 bài hư cấu, 32 câu hỏi.

## Đo tải đêm hạn nộp (từ `load/results/latest.json`)

Dữ liệu giả lập: 6.000 sinh viên, 1.152.000 bài nộp lịch sử (4 năm / 8 học kỳ), DB 1.07 GB (1094 MB). Máy đo: AMD Ryzen 7 4800H 8C/16T, 23.42 GiB RAM, Windows 11 native (PostgreSQL 18.2 + 1 tiến trình Node.js v24.22.2). Tải: 378.88 req/s (118.50 lượt/s thực đạt ở kịch bản `PEAK_RPS=200`) trong 4.5 phút.

| Request | p50 (ms) | p95 (ms) | p99 (ms) | Mục tiêu p95 |
|---|---|---|---|---|
| list | 6346.21 | 6476.20 | 6507.94 | 300 |
| mine | 3165.75 | 3264.63 | 3294.93 | 300 |
| submit | 5308.26 | 5432.61 | 5460.96 | 800 |

Lỗi: 0.01% (`11/102.299`, `checks` đạt 99.99%; với `-e SLO=1` chưa đạt mục tiêu p95 do nghẽn CPU V8 + pool 10 kết nối trên 1 tiến trình API đơn lẻ, xem [docs/capacity.md](docs/capacity.md)). Mục tiêu là mục tiêu, không phải kết quả; đạt hay không ghi đúng như đo.

## Giới hạn đã biết

- **Thông đồng xác nhận chéo:** P5b không phát hiện được; hệ thống chỉ biến hành vi đáng ngờ thành tín hiệu cho giảng viên (các cờ `has_disputes`, `no_verified_work`, `last_minute`, `thin_evidence`, `self_sized`, `peer_outlier`, `dominant_member`, `unverified_majority` trong `contribution.ts`; chặn trùng nội dung theo hash trả `409 duplicate_evidence` kèm tác giả trước + audit `evidence.duplicate_attempt`; giảng viên kết luận).
- **Ẩn danh theo họ tên** có thể thay nhầm địa danh hoặc tên gọi trùng.
- **Minh chứng `FILE`** chỉ nhận mô tả/văn bản dán vào, chưa upload nhị phân (Đợt 2).
- **Chưa có SSO trường:** dùng token HMAC + `dev-login` (`DEV_LOGIN=1`), token 8 giờ chưa thu hồi trước hạn.
- **Chưa có rate limiter** (429 chỉ là mã dự phòng, chưa phát sinh); chưa Redis/hàng đợi; 1 tiến trình API chưa đạt SLO p95 ở 200 req/s đêm hạn nộp (xem [docs/capacity.md](docs/capacity.md)).
- **Kho bài giữ trong RAM** (vài nghìn bài), chưa dùng `pgvector`.

## Docs

- [Kiến trúc](docs/architecture.md)
- [Thiết kế cơ sở dữ liệu](docs/db-design.md)
- [Tham chiếu HTTP API](docs/api-reference.md)
- [Chống ghi đè, chống trùng lặp và nhất quán giao dịch](docs/exactly-once-strategy.md)
- [Chiến lược chịu lỗi](docs/failure-handling.md)
- [Kết quả kiểm chứng](docs/verification-results.md)
- [Các đánh đổi kỹ thuật](docs/trade-offs.md)
- [Chính sách chấm nháp bằng AI](docs/ai-assessment-policy.md)
- [Quyền riêng tư và phân quyền truy cập](docs/privacy-and-access.md)
- [Phương pháp đo chất lượng tìm kiếm](docs/eval-method.md)
- [Năng lực và số đo tải](docs/capacity.md)
- [Hướng dẫn giao diện và kiểm thử tay](docs/ui.md)
