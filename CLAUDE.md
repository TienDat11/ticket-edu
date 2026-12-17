# Quy tắc cho agent làm dự án này

Phần lớn luật nằm trong lint, typecheck và test, chạy tự động sau mỗi lần sửa file và lúc commit. File này chỉ giữ những điều máy không tự chặn được.

1. Làm đúng một ticket. Chỉ sửa file có trong "Allow paths" của ticket.
2. TDD: viết test đỏ, chạy thấy đỏ đúng lý do ghi trong ticket, viết code, chạy xanh, rồi commit. Khối test plan ghi `(đỏ tới khi xong Tn)` chỉ tạo ở ticket Tn, không tạo trước.
3. Lint báo lỗi thì sửa code. Không tắt luật, không sửa file cấu hình lint/test/hook, không `--no-verify`, không xoá hay skip test.
4. Viết hoặc sửa SQL, migration, index: dùng skill `viet-sql`.
5. Không bịa số đo. Chưa chạy thì ghi `[X]`.
6. Bí mật chỉ nằm ở `.env`. Chỉ commit `.env.example`.
7. Không chắc thì dừng và ghi câu hỏi vào cuối ticket, không đoán.
