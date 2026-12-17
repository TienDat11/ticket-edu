---
name: lam-ticket
description: Dùng khi bắt đầu làm một ticket T<n> trong plan của dự án này, từ đọc ticket tới commit.
---

# Làm một ticket

1. Đọc ticket: Goal, Done =, Allow paths, NonGoal, Verify, Dependency. Ticket phụ thuộc chưa xong thì dừng và báo.
2. Đọc các khối code và câu SQL mà ticket nhắc tới, trong plan và trong `00-chuan-chung.md`. Dùng đúng tên hàm, tên biến, câu SQL đã viết sẵn; không tự đặt tên khác.
3. Viết test trước (unit, integration hoặc e2e đúng như ticket ghi). Khối test plan ghi `(đỏ tới khi xong T<n>)` với đúng số ticket này thì chép nguyên văn từ plan. Chạy, thấy đỏ với đúng lỗi ticket nêu. Mọi commit đều phải qua cổng commit: không commit test đang đỏ.
4. Viết code tối thiểu cho test xanh. Hook sẽ chạy lint sau mỗi lần sửa file: đọc lỗi và sửa ngay.
5. Chạy lệnh `Verify` của ticket. Tất cả phải xanh.
6. Commit đúng câu `Commit` của ticket. Hook commit chạy lại lint, typecheck, unit test.
7. Bug tìm thấy trong lúc làm: viết test hồi quy `test_regression_<yyyymmdd>_<mo_ta>` có `@pytest.mark.regression` (TS: `describe('hồi quy <yyyy-mm-dd>: ...')`), đỏ trước rồi mới sửa.
