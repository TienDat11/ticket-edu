# Hướng dẫn giao diện và kiểm thử tay (`apps/web`)

Tài liệu này hướng dẫn cách mở ứng dụng web TicketFlow Edu trên máy local, danh sách tài khoản dùng thử theo vai trò và danh mục kiểm thử bấm tay cho từng ticket giao diện (T13–T17).

## 1. Cách khởi động và mở trang

```bash
cp .env.example .env
docker compose up -d --build --wait
docker compose run --rm migrate node dist/seed.js
```

Mở trình duyệt tại `http://localhost:3015` (cổng đọc từ `WEB_PORT` trong `.env`).

## 2. Bảng email dùng thử theo vai trò (`DEV_LOGIN=1`)

Mọi tài khoản dưới đây là dữ liệu hư cấu do `seed.ts` tạo, chỉ đăng nhập được khi biến môi trường `DEV_LOGIN=1`:

| Email | Tên hiển thị | Vai trò | Khoa | Ghi chú nghiệp vụ |
|---|---|---|---|---|
| `sv.an@uni.test` | Lê Văn An | Sinh viên | CNTT | Nhóm trưởng nhóm G1 lớp `INT3110` (`2026-1`) |
| `sv.binh@uni.test` | Trần Thị Bình | Sinh viên | CNTT | Thành viên nhóm G1 lớp `INT3110` |
| `sv.chi@uni.test` | Nguyễn Minh Chi | Sinh viên | CNTT | Thành viên nhóm G1 lớp `INT3110` |
| `sv.dung@uni.test` | Phạm Quốc Dũng | Sinh viên | CNTT | Cùng khoa CNTT nhưng không thuộc nhóm G1 |
| `sv.em@uni.test` | Hoàng Thu Em | Sinh viên | Kinh tế | Sinh viên khoa Kinh tế |
| `gv.lan@uni.test` | TS. Nguyễn Thị Lan | Giảng viên | CNTT | Giảng viên phụ trách lớp `INT3110` (`2026-1`) |
| `gv.hung@uni.test` | ThS. Võ Văn Hùng | Giảng viên | Kinh tế | Giảng viên khoa Kinh tế |
| `truongkhoa.cntt@uni.test` | PGS. Trần Quốc Bảo | Trưởng khoa | CNTT | Xem được mọi lớp/nhật ký thuộc khoa CNTT |
| `admin@uni.test` | Quản trị hệ thống | Quản trị | Toàn trường | Xem nhật ký thao tác toàn trường |

## 3. Checklist kiểm thử tay theo từng ticket

### T13 — Khung giao diện, đăng nhập thử, phiên và điều hướng
- [ ] Mở `http://localhost:3015` ở cửa sổ ẩn danh: trình duyệt tự chuyển hướng sang `/dang-nhap`.
- [ ] Nhập email không có trong hệ thống (`khong.co.ai@uni.test`) và bấm **Đăng nhập**: lỗi xuất hiện ngay dưới ô **Email trường**, ô có viền đỏ (`aria-invalid="true"`).
- [ ] Đăng nhập bằng `sv.an@uni.test`: thanh trên cùng hiển thị **TicketFlow Edu**, tên **Lê Văn An**, nhãn vai trò **Sinh viên** và nút **Đăng xuất**; thanh điều hướng chỉ có **Bài của tôi** (không có **Hàng chờ chấm** hay **Nhật ký**).
- [ ] Đăng nhập bằng `gv.lan@uni.test`: tự chuyển về `/giang-vien`, thanh điều hướng có **Lớp của tôi**, **Hàng chờ chấm**, **Kho bài khoá trước**.
- [ ] Đăng nhập bằng `admin@uni.test`: tự chuyển về `/nhat-ky`, thanh điều hướng chỉ có **Nhật ký**.
- [ ] Thu nhỏ cửa sổ xuống dưới `640px` (hoặc chế độ Pixel 7 trong DevTools): cột điều hướng chuyển thành hàng ngang trên đầu, không có thanh cuộn ngang toàn trang.
- [ ] Mở đường dẫn không tồn tại `/trang-la`: hiện trang 404 tiếng Việt **Không tìm thấy trang này.** kèm nút **Về trang chính**.
- [ ] Bấm **Đăng xuất**: cookie phiên `httpOnly` bị xoá, quay về `/dang-nhap`.
