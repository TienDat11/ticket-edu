# Phương pháp đo chất lượng tìm kiếm (RAGScore)

## Bộ dữ liệu cố định
- `services/ai/eval/fixtures/archive.jsonl`: 16 bài học liệu hư cấu đã ẩn danh (8 bài Khoa CNTT `department_id = 1`, 8 bài Khoa Kinh tế `department_id = 2`).
- `services/ai/eval/fixtures/questions.jsonl`: 32 câu truy vấn chia thành 3 nhóm:
  - `factoid` (16 câu): hỏi thông số hoặc chi tiết cụ thể trong bài.
  - `paraphrase` (8 câu): diễn đạt lại bằng từ đồng nghĩa/cấu trúc khác.
  - `no_accent` (8 câu): truy vấn tiếng Việt gõ không dấu.
- `services/ai/eval/fixtures/access_probes.jsonl`: 8 câu thử rò rỉ quyền truy cập giữa các khoa (gồm truy vấn sang khoa khác và `scope = []`).

## Tiêu chí đúng/sai & lọc quyền trước xếp hạng
- **Lọc khoa trước khi xếp hạng**: `ArchiveIndex.search` lọc danh sách đoạn (`chunk`) theo `department_ids` trước khi chạy BM25 hoặc nhân vô hướng vector. Nếu `department_ids` rỗng thì trả về `[]` ngay.
- **Khớp đoạn liên quan**: dùng hàm `first_relevant_rank` trong `eval/metrics.py` (chép nguyên từ P4 RAGScore, đổi `doc_id` thành `archive_id`).
- **Luật cứng chống rò rỉ**: `leak_count` đếm mọi kết quả thuộc khoa không nằm trong `scope`. Cổng `eval/gate.py` thất bại ngay nếu `leak_count > 0`, `dataset_sha256` đổi hoặc `embedder` đổi.

## Kết quả đo (`embedder = hash-384`, dataset `ff3aa88bee74`)

| Chế độ | Recall@5 | MRR@10 | p50 (ms) | p95 (ms) | Leak count |
|---|---:|---:|---:|---:|---:|
| `bm25` | 0.9688 | 0.9740 | 2.0 | 2.8 | 0 |
| `vector` | 0.8125 | 0.7053 | 0.4 | 0.6 | 0 |
| `hybrid` (RRF k=60) | **1.0000** | 0.8203 | 2.1 | 3.0 | 0 |

## Giới hạn đã biết
- Bộ 32 câu và 16 bài là dữ liệu hư cấu tự viết để kiểm chứng hồi quy thuật toán và ranh giới phân quyền trong CI (`hash-384` tất định, không tải model mạng).
- Khi chạy với dữ liệu học liệu thực tế hoặc đổi sang `fastembed` (`paraphrase-multilingual-MiniLM-L12-v2`), cần đo lại trên tập câu hỏi gán nhãn độc lập trước khi cập nhật `eval/baseline.json`.
