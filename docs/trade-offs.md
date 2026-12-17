# Đánh đổi

| Chọn | Bỏ | Vì sao | Khi nào đổi |
|---|---|---|---|
| Token HMAC tự ký + dev-login | SSO trường | | |
| Hash embedder 384 chiều | Model embedding | | |
| Độ tin cậy theo luật | Model tự chấm độ tin cậy | | |
| FILE chỉ nhận văn bản dán vào | Upload docx/pdf | | |
| Không FK tới users ở các bảng nhóm | FK đầy đủ | Schema gọn; service kiểm tồn tại | Khi có màn hình quản trị user |
| Chỉ Postgres, chưa Redis hay hàng đợi | Redis cache + BullMQ | Đo k6 trước rồi mới thêm | Khi p95 đêm hạn nộp vượt mục tiêu ở T12 |
| Nháp AI gọi đồng bộ (timeout 60 giây) | Hàng đợi job | Ít thành phần | Khi dùng Ollama thật cho cả lớp 60 người |

Câu hỏi phải trả lời: thông đồng xác nhận chéo thì hệ thống phát hiện được gì và không được gì?
