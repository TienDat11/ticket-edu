# Hướng dẫn giao diện và kiểm thử tay (`apps/web`)

Tài liệu này hướng dẫn cách mở ứng dụng web TicketFlow Edu trên máy local, danh sách tài khoản dùng thử theo vai trò và danh mục kiểm thử bấm tay cho từng ticket giao diện (T13–T17).

## 1. Cách khởi động và mở trang

```bash
cp .env.example .env
docker compose up -d --build --wait
docker compose run --rm migrate node dist/seed.js
```

Mở trình duyệt tại `http://localhost:3015` (cổng đọc từ `WEB_PORT` trong `.env`).

Seed (`seed.ts`) **không tạo nhóm nào sẵn**. Trước khi thử trang nhóm T15/T16, giảng viên (hoặc dùng `gv.lan@uni.test`, chỉ chạy khi `DEV_LOGIN=1`) tạo nhóm cho bài `BTL` qua API trên Windows native:

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://localhost:3115/auth/dev-login `
  -ContentType 'application/json' -Body '{"email":"gv.lan@uni.test"}'
$body = @{
  name = 'G1'
  topic = 'Hệ thống quản lý mượn trả thư viện'
  leaderEmail = 'sv.an@uni.test'
  memberEmails = @('sv.binh@uni.test', 'sv.chi@uni.test')
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://localhost:3115/courses/INT3110/2026-1/assignments/BTL/groups' `
  -Headers @{ Authorization = "Bearer $($login.token)" } -ContentType 'application/json' -Body $body
```

Lệnh trả về `{ "id": <id>, "version": 1 }`; mở `/nhom/<id>` để thử trang nhóm. Nếu cần tạo lại từ đầu, chạy lại seed trên DB sạch.

## 2. Bảng email dùng thử theo vai trò (`DEV_LOGIN=1`)

Mọi tài khoản dưới đây là dữ liệu hư cấu do `seed.ts` tạo, chỉ đăng nhập được khi biến môi trường `DEV_LOGIN=1`:

| Email | Tên hiển thị | Vai trò | Khoa | Ghi chú nghiệp vụ |
|---|---|---|---|---|
| `sv.an@uni.test` | Lê Văn An | Sinh viên | CNTT | Sinh viên CNTT (trưởng nhóm sau khi được xếp vào nhóm bài BTL) |
| `sv.binh@uni.test` | Đỗ Thị Bình | Sinh viên | CNTT | Sinh viên CNTT (cùng nhóm với An khi nhóm được tạo) |
| `sv.chi@uni.test` | Vũ Minh Chi | Sinh viên | CNTT | Sinh viên CNTT (cùng nhóm với An khi nhóm được tạo) |
| `sv.dung@uni.test` | Hoàng Tiến Dũng | Sinh viên | CNTT | Sinh viên CNTT, không thuộc nhóm |
| `sv.em@uni.test` | Bùi Khánh Em | Sinh viên | Kinh tế | Sinh viên khoa Kinh tế |
| `gv.lan@uni.test` | Nguyễn Thị Lan | Giảng viên | CNTT | Giảng viên phụ trách lớp `INT3110` (`2026-1`) |
| `gv.hung@uni.test` | Phạm Văn Hùng | Giảng viên | Kinh tế | Giảng viên khoa Kinh tế |
| `truongkhoa.cntt@uni.test` | Trần Thị Trưởng khoa | Trưởng khoa | CNTT | Xem được mọi lớp/nhật ký thuộc khoa CNTT |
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

### T14 — Trang sinh viên: Bài của tôi, xem đề và nộp bài
- [ ] Đăng nhập bằng `sv.an@uni.test`: trang chủ `/` hiển thị bảng **Bài của tôi** gồm cột **Bài**, **Học phần**, **Hạn nộp** (câu bằng lời như *Còn 7 ngày* kèm ngày giờ `dd/MM/yyyy HH:mm`), **Trạng thái** và nút **Làm bài** (`primary` ở bài đầu tiên).
- [ ] Bấm **Làm bài** vào bài cá nhân `BT1`: thấy hạn nộp, bảng **Tiêu chí chấm (Rubric)** (tiêu chí, mô tả, điểm tối đa, phạm vi **Cá nhân**/**Nhóm**), ô **Bài làm** và dòng đếm **Đã viết n/200 ký tự tối thiểu**.
- [ ] Nhập dưới 200 ký tự rồi bấm **Nộp bài**: hiện lỗi ngay dưới ô **Bài làm**, nội dung vừa gõ được giữ nguyên.
- [ ] Nhập đủ từ 200 ký tự trở lên và bấm **Nộp bài**: hiện thông báo xanh **Đã nộp lúc …**, trạng thái chuyển sang **Đã nộp, chờ chấm** và nút đổi thành **Nộp lại**.
- [ ] Mở cùng bài ở hai tab, nộp lại ở tab 1 rồi bấm **Nộp lại** ở tab 2 (bản cũ): hiện cảnh báo **Bài đã được sửa ở nơi khác. Tải lại để xem bản mới nhất.** kèm nút **Tải lại**.
- [ ] Đăng nhập bằng `sv.binh@uni.test` (thành viên không phải nhóm trưởng) và mở bài nhóm `BTL`: không có form nộp bài, hiển thị thông báo **Nhóm trưởng nộp bài cho cả nhóm** và nút **Mở trang nhóm**.

### T15 — Trang nhóm: chia việc, minh chứng, xác nhận chéo, đóng góp
- [ ] Đăng nhập bằng `sv.an@uni.test` (nhóm trưởng) và mở trang nhóm `/nhom/<id>`: thấy 4 cột việc (**Chưa làm**, **Đang làm**, **Chờ nhóm xem**, **Xong**), form **Thêm việc** và form **Thêm minh chứng**.
- [ ] Thêm việc mới bằng form **Thêm việc**: thẻ việc xuất hiện ngay trong cột **Chưa làm**; ô chọn **Chuyển sang** chỉ liệt kê trạng thái hợp lệ kế tiếp.
- [ ] Đăng nhập bằng `sv.binh@uni.test` (thành viên): bảng **Đóng góp** chỉ hiển thị dòng của chính **Đỗ Thị Bình**, không lộ số liệu đóng góp của bạn cùng nhóm; đăng nhập bằng `gv.lan@uni.test` thì thấy đủ mọi thành viên trong bảng **Đóng góp**.
- [ ] Nhập lại một minh chứng trùng nội dung (kể cả khác hoa/thường hoặc khoảng trắng thừa): hiện cảnh báo **Minh chứng này đã có, do {tên} ghi lúc {giờ}**.
- [ ] Trên minh chứng của bạn cùng nhóm: bấm **Xác nhận** hoặc **Phản đối** (có hộp thoại xác nhận và ô **Lý do phản đối**).
- [ ] Sau khi nhóm trưởng nộp bài nhóm: quay lại `/nhom/<id>` thấy hộp thông báo **Nhóm đã nộp bài nên không sửa được nữa** và toàn bộ biểu mẫu thêm/sửa đều ẩn.

### T16 — Trang giảng viên: lớp, bài nộp, hàng chờ, chấm và chốt điểm
- [ ] Đăng nhập bằng `gv.lan@uni.test`: trang `/giang-vien` liệt kê mỗi lớp học phần trong một thẻ kèm cột **Chưa chấm** cho từng bài tập.
- [ ] Bấm **Chấm bài** vào một bài tập (`/giang-vien/bai-tap/<id>`): thấy danh sách bài nộp kèm cột **Nộp muộn**, **Trạng thái**, nút **Tạo bản chấm nháp** và **Chấm tay** (hoặc **Mở bản chấm** nếu đã tạo nháp).
- [ ] Khi dịch vụ AI tắt (503): bấm **Tạo bản chấm nháp** hiển thị cảnh báo **Chưa chạy được chấm nháp, bạn vẫn chấm tay được** và nút **Chấm tay** chuyển sang nút chính (`primary`).
- [ ] Mở **Hàng chờ chấm** (`/giang-vien/hang-cho`): các mục `needsReview` và độ tin cậy thấp đứng đầu, hiển thị độ tin cậy hai chữ số thập phân (ví dụ `0,40`), lý do tiếng Việt và nút **Duyệt**.
- [ ] Mở trang chấm `/giang-vien/cham/<id>`: khi còn mục chưa duyệt, nút **Chốt điểm** bị khoá kèm dòng **Còn n mục chưa duyệt**; sau khi duyệt đủ từng mục (**Giữ điểm nháp** / **Sửa điểm** / **Chấm tay**), bấm **Chốt điểm** hiện hộp thoại xác nhận **Sau khi chốt, sinh viên sẽ thấy điểm và bạn không sửa được nữa**.
- [ ] Đăng nhập bằng `sv.an@uni.test` rồi mở `/giang-vien/hang-cho`: thấy thông báo **Trang này không dành cho vai trò của bạn.**.

### T17 — Điểm và đồng ý của sinh viên, kho bài khoá trước, nhật ký thao tác
- [ ] Đăng nhập bằng `sv.an@uni.test` và mở bài tập đã được chốt điểm (`/bai-tap/<id>`): thấy khối **Điểm của bạn** (tiêu chí, điểm định dạng `x,y/max`, nhận xét của giảng viên) và ô tick **Đồng ý đưa bài (đã ẩn tên) vào kho cho khoá sau tham khảo**; khi bài đã ở kho mà bỏ tick thì có hộp thoại xác nhận **Bài sẽ bị gỡ khỏi kho ngay**.
- [ ] Đăng nhập bằng `gv.lan@uni.test` và mở `/giang-vien/bai-tap/<id>`: ở bài đã chấm bấm **Xem bản ẩn danh** sẽ hiện văn bản đã ẩn tên/email/mã SV/số điện thoại trong khung chữ đơn cách kèm số vị trí tên đã thay, ô chọn **Xếp loại bài kho** (**Giỏi**, **Khá**, **Trung bình**) và nút **Công bố vào kho** (nếu thiếu đồng ý báo lỗi 403 từ API; nếu bản xem trước cũ báo 409 kèm nút **Xem lại**).
- [ ] Mở **Kho bài khoá trước** (`/kho-bai`) bằng `gv.hung@uni.test` (khoa Kinh tế) và tìm từ khoá đề tài CNTT: chỉ nhận kết quả thuộc học phần khoa Kinh tế, có dòng **Lần tìm này được ghi nhật ký**; nếu không khớp hiện **Không có bài nào khớp trong khoa của bạn.**; nếu AI tắt (503) hiện **Chưa tìm được lúc này, thử lại sau ít phút**.
- [ ] Đăng nhập bằng `admin@uni.test` hoặc `truongkhoa.cntt@uni.test` và mở **Nhật ký** (`/nhat-ky`): bảng hiển thị cột **Lúc**, **Người**, **Việc** (nhãn tiếng Việt như **Nộp bài**, **Chốt điểm**, **Tìm trong kho bài**), **Đối tượng** và nút **Xem thêm** khi còn trang kế tiếp.
- [ ] Đăng nhập bằng `sv.an@uni.test` và mở `/kho-bai` hoặc `/nhat-ky`: thấy thông báo thân thiện **Trang này không dành cho vai trò của bạn.**.

## 4. Kiểm thử E2E trình duyệt tự động (Playwright — T18)

Chạy toàn bộ 10 hành trình chính của sinh viên và nhóm cùng 2 bài smoke trên trình duyệt Chromium thật ở cả hai kích thước màn hình (`desktop` — Desktop Chrome và `mobile` — Pixel 7):

```bash
docker compose up -d --build --wait
npx playwright install chromium
npm run test:browser
```

- Tổng số bài kiểm thử: **24 test** (`12 × 2` thiết bị), dữ liệu tạo mới độc lập qua API fixture cho từng bài test.
- Nếu có bài thất bại, mở báo cáo kèm ảnh chụp và trace tại `apps/web/playwright-report/index.html`.
