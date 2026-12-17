---
name: viet-sql
description: Dùng khi viết hoặc sửa câu SQL, migration, index hay phân trang trong dự án này.
---

# Viết SQL

1. Ưu tiên câu SQL đã viết sẵn trong mục "SQL viết sẵn" của plan. Chép nguyên văn, chỉ đổi khi ticket ghi rõ.
2. Mỗi câu là hằng `Final[str]` trong module repo, tham số `%s` (Prisma: `$queryRaw` dạng template, không `$queryRawUnsafe`). Không ghép chuỗi.
3. Liệt kê cột, không `SELECT *`.
4. Danh sách lớn dần: keyset `WHERE <lọc> AND (created_at, id) < (%s, %s) ORDER BY created_at DESC, id DESC LIMIT %s`, con trỏ là `Cursor` ở `app/core/pagination.py`. Offset chỉ cho bảng nhỏ (dưới 10 trang).
5. Index khớp câu truy vấn: cột lọc bằng `=` đứng trước, cột sắp xếp theo đúng thứ tự và chiều của `ORDER BY`.
6. Không bọc cột có index trong hàm ở `WHERE` (vd `lower(email)`), trừ khi có index biểu thức đúng hàm đó.
7. Không N+1: lấy dữ liệu liên quan bằng `JOIN` hoặc một câu `WHERE id = ANY(%s)`.
8. Tăng/giảm số đếm bằng một câu nguyên tử `UPDATE ... SET n = n + 1 WHERE ... AND n < cap RETURNING ...`, không đọc rồi ghi.
9. Ghi nhiều dòng một lần (`executemany` hoặc `COPY`), không commit từng dòng trong vòng lặp.
10. Mỗi câu SQL đọc danh sách hoặc tìm theo khoá có test EXPLAIN dùng `assert_uses_index` (`tests/integration/sql_plan.py`).
11. Migration chỉ thêm, không sửa file migration đã commit. Index trên bảng đã có dữ liệu thật: `CREATE INDEX CONCURRENTLY` trong migration riêng.
