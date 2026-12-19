# Hướng dẫn giao diện và kiểm thử tay (`apps/web`)

Tài liệu này hướng dẫn cách mở ứng dụng web TicketFlow Edu trên máy local, danh sách tài khoản dùng thử theo vai trò và danh mục kiểm thử bấm tay cho từng ticket giao diện (T13–T17).

## 1. Cách khởi động và mở trang

```bash
cp .env.example .env
docker compose up -d --build --wait
docker compose run --rm migrate node dist/seed.js
```

Mở trình duyệt tại `http://localhost:3015`. Cổng này khai báo trong `docker-compose.yml` (`web.ports: 127.0.0.1:3015:3000`); biến môi trường thật trong `.env.example` là `WEB_BASE` (dùng cho e2e/Playwright) và `CORS_ORIGIN` (API cho phép origin web), không có biến `WEB_PORT`.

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
- [ ] Thu nhỏ cửa sổ xuống còn `860px` trở xuống (hoặc chế độ Pixel 7 trong DevTools): cột điều hướng chuyển thành hàng ngang trên đầu, không có thanh cuộn ngang toàn trang. Mốc `640px` không đổi bố cục điều hướng; nó chỉ chỉnh padding/chữ nhỏ, đưa form và bảng việc về một cột, và hiện gợi ý cuộn bảng.
- [ ] Mở đường dẫn không tồn tại `/trang-la`: hiện trang 404 tiếng Việt **Không tìm thấy trang này.** kèm nút **Về trang chính**.
- [ ] Bấm **Đăng xuất**: cookie phiên `httpOnly` bị xoá, quay về `/dang-nhap`.

### T14 — Trang sinh viên: Bài của tôi, xem đề và nộp bài
- [ ] Đăng nhập bằng `sv.an@uni.test`: trang chủ `/` hiển thị bảng **Bài của tôi** gồm cột **Bài**, **Học phần**, **Hạn nộp** (câu bằng lời như *Còn 7 ngày* kèm ngày giờ `dd/MM/yyyy HH:mm`), **Trạng thái** và nút **Làm bài** (chỉ bài **chưa nộp đầu tiên** mang nút chính `primary`; các bài còn lại là nút phụ `secondary`).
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

## 4. Hệ thiết kế giao diện hiện tại (astryx + theme HUSC)

`apps/web` dùng **Meta astryx 0.7.29** làm lớp hiện thực bên trong của `src/ui`, trên nền **Next.js 16.5 + React 19.2 + TypeScript 6**:

- `@astryxdesign/core` (component không StyleX runtime), `@astryxdesign/theme-neutral` (theme gốc), `@stylexjs/stylex` 0.19.2 (peer), CLI `@astryxdesign/cli` 0.7.29.
- `apps/web/src/theme/Providers.tsx`: bọc `InternationalizationProvider` (locale `vi-VN`, chuỗi dịch lấy từ `@astryxdesign/core/locales/vi-VN.generated.js`) và `<Theme theme={huscTheme} mode="light">`.
- `apps/web/src/theme/husc.ts` định nghĩa `huscTheme` bằng `defineTheme({ extends: neutralTheme, ... })`: giấy ấm `#F2EFE6`, mực xanh rêu `#14221F`, nhấn teal `#0E5B55`, thổ hoàng `--color-text-warning` `#7A4F0E` (cùng sắc `--ochre` trong `globals.css`; bản cũ `#8F5E16` chỉ 4.41:1 trên `#F1E4C8`); font tiêu đề **Literata**, thân bài/nhãn **Be Vietnam Pro** (nạp qua `next/font/google` ở `src/app/layout.tsx`).
- CSS dựng sẵn: `src/theme/husc.css` do `astryx theme build src/theme/husc.ts --out src/theme/husc.css` sinh (không cần StyleX compiler trong `next build`). Thứ tự nạp thật: `src/app/layout.tsx` import `@/theme/husc.css` trước rồi `@/app/globals.css`; `globals.css` có `@import '@astryxdesign/core/reset.css'` và `@import '@astryxdesign/core/astryx.css'` ở đầu file; `husc.css` tự khai báo `@layer reset, astryx-base, astryx-theme`.
- `apps/web/src/app/globals.css` là nơi khai báo token màu/chữ của ứng dụng (giấy, mực, teal, thổ hoàng, trạng thái, focus, bo góc) và layout dùng chung; mọi màu trong CSS phải lấy từ token `:root`.
- Hai hình nền SVG trong `apps/web/public/`: `nen-giay.svg` (giấy kẻ ô mờ, `body`) và `hoa-tiet-luu-tru.svg` (họa tiết lưu trữ trên bìa trái trang đăng nhập).

### Thư viện `apps/web/src/ui`

Điểm neo duy nhất `@/ui` (`apps/web/src/ui/index.ts`) xuất:

| Nhóm | Thành phần | Hiện thực |
|---|---|---|
| Điều khiển | `Alert`, `Button`, `Field`, `Select`, `StatusBadge`, `TextArea` | Bọc `Banner`, `Button`, `Field`, `Badge` của astryx; `Button` giữ hợp đồng `variant`/`busy`/`busyLabel`/`disabled`; `Alert` giữ `role="alert"` |
| Trang trí | `EmptyState` | Bọc `EmptyState` của astryx kèm biểu tượng lưu trữ nét mảnh |
| Bố cục nghiệp vụ | `PageHeader`, `Card`, `Section`, `Stat` | React thuần + token CSS dùng chung |

`FieldFrame` đã bỏ (thay bằng `Field` bọc astryx, nhãn/lỗi/gợi ý đi qua `Field` và `aria-describedby`).

### Màn hình

- **Đăng nhập** `/dang-nhap`: split-hero hai cột — bìa trái xanh đêm `#0B211E` với họa tiết lưu trữ và 3 luận điểm, bìa phải là form một ô **Email trường** + nút **Đăng nhập**. `.authSplit` khai báo `grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr)`; theo `@media (max-width: 860px)` (cùng mốc với sidenav) nó về một cột nên hero và form xếp dọc, từ `861px` trở lên vẫn hai cột.
- **Khung ứng dụng**: topbar xanh đêm có tên **TicketFlow Edu**, tên người dùng, nhãn vai trò, nút **Đăng xuất**; sidenav trái gom theo vai trò (`Bài của tôi`; `Lớp của tôi` / `Hàng chờ chấm` / `Kho bài khoá trước`; `Nhật ký`). Dưới `860px` sidenav thành hàng ngang phía trên. Viền ngăn giữa sidenav và nội dung nằm trên `.mainContent` (`border-left`) nên kéo hết chiều cao khung thay vì dừng ở cuối danh sách nav; dưới `860px` viền này tắt.
- **Trang chủ sinh viên** `/`: `PageHeader` + stats row (Tổng bài / Chưa nộp / Chờ chấm / Đã có điểm), bảng **Bài của tôi** 5 cột bọc trong thẻ, các bảng rộng cuộn ngang trong `TableWrap` (`apps/web/src/ui/TableWrap.tsx`: `.tableWrap` có `role="region"`, `aria-label` tên bảng, `tabIndex=0`; cột giữ nguyên không ẩn, dưới `640px` hiện dòng **Cuộn ngang để xem thêm**).
- **Trang nhóm** `/nhom/[id]`: stats row, bảng việc 4 cột (**Chưa làm**, **Đang làm**, **Chờ nhóm xem**, **Xong**), form **Thêm việc**/**Thêm minh chứng** gọn trong thẻ, bảng **Đóng góp**.
- **Trang giảng viên** `/giang-vien`: mỗi lớp một thẻ với stats và bảng bài tập; **Hàng chờ chấm** có stats + bảng; **Chấm bài** gồm các thẻ tiêu chí và thanh **Chốt điểm**.
- **Kho bài** `/kho-bai` và **Nhật ký** `/nhat-ky`: form tìm kiếm gọn, thẻ kết quả có badge học phần/xếp loại, bảng nhật ký có nút **Xem thêm**.
- **Responsive** theo đúng các ngưỡng thật trong `globals.css` (không có media `768`): `@media (max-width: 1080px) and (min-width: 861px)` thu sidenav còn `12rem`; `@media (max-width: 860px)` chuyển app shell một cột + sidenav thành hàng ngang + login xếp dọc + tắt viền trái `.mainContent`; `@media (max-width: 960px)` chia bảng việc nhóm còn 2 cột; `@media (max-width: 640px)` đổi padding topbar/mainContent/auth, form lưới một cột, bảng việc một cột và hiện gợi ý cuộn ngang `.tableHint`. Đã kiểm ở `1440`, `1024`, `768`, `390` px: không có `overflow-x` toàn trang; `768`/`390` các bảng rộng cuộn trong `TableWrap`, `390` hiện **Cuộn ngang để xem thêm**. `:focus-visible` (viền teal 2px) và `@media (prefers-reduced-motion: reduce)` vẫn có trong `globals.css` và `ui.module.css`.

### Bảo trì

- Sau khi sửa `apps/web/src/theme/husc.ts`, chạy lại `npx astryx theme build src/theme/husc.ts -o src/theme/husc.css` rồi xóa các file `.js`/`.d.ts` CLI sinh kèm (xem ghi chú đầu `husc.ts`).
- `npm run test:e2e` (API) và `npm run test:browser` (web) tạo thêm bài tập/nhóm/bài nộp trong lớp `INT3110` học kỳ `2026-1` (e2e API ~30 bài mỗi lần). Trước khi demo hoặc trước khi chạy lại e2e từ trạng thái sạch, dọn các dòng test trong lớp này (giữ `BT1`/`BTL`, xóa `groups`, các row con và bài test) hoặc dùng lại DB sạch; seed không tạo nhóm nào. Script dọn an toàn đã dùng: `_work\u3-cleanup-final.sql` (giữ `BT1`/`BTL`, giữ `archive_entries` gốc, không đụng `audit_log`).
- astryx (v0.7.29) là nền cho **điều khiển và theme**: `Button`, `Banner`, `Badge`, `Field`, `EmptyState` bọc astryx; `Alert`, `Button`, `Field`, `Select`, `StatusBadge`, `TextArea`, `EmptyState` giữ nhãn/hiện thực từ astryx; token theme `husc` (giấy ấm, mực xanh rêu, teal, thổ hoàng) + `InternationalizationProvider` (i18n `vi-VN`) của astryx. Phần bố cục/màn hình (`PageHeader`, `Card`, `Section`, `Stat`, `TableWrap`, shell `.appShell`/`.topbar`/`.sidenav`) là CSS/React tự viết trên token theme, không phải component astryx.

### Bằng chứng quy trình thiết kế

- Đã nạp 3 skill thiết kế trước khi sửa CSS: `design-taste-frontend` (tasteskill 2.5.1), `hallmark`, `impeccable`.
- `sloplint` (Hallmark) quét bộ file UI `apps/web/src/app/**`, `src/ui/**`, `src/components/**` (trừ `husc.css` do CLI astryx sinh): `0 FAIL, 0 REFLEX, 0 WARN` trên 41 file sau khi thêm `TableWrap.tsx` (`_work/logs/u4-sloplint.log`).
- Stamp Hallmark nằm ở đầu `apps/web/src/app/globals.css` và `apps/web/src/ui/ui.module.css`.
- Các minor sau rà soát đã xử lý: bỏ token không dùng `--ink-faint` (`#8A948E`, tương phản 2.95:1 trên giấy nổi); đổi `--ochre` `#8F5E16` → `#7A4F0E` (5.65:1 trên `--ochre-wash` `#F1E4C8`); đồng bộ `--color-icon-disabled` trong `husc.ts` từ `#8A948E` → `#6B756E` rồi regenerate `husc.css` bằng CLI `@astryxdesign/cli@0.7.29`; viền shell chuyển sang `.mainContent` để kéo hết chiều cao; thêm `TableWrap` (role region + tabIndex=0 + gợi ý cuộn dưới 640px); đồng bộ ngưỡng responsive trong tài liệu; thêm ca dương tính nút **Chốt điểm** trong `apps/api/test/e2e/web-teacher.e2e-spec.ts`.

## 5. Kiểm thử E2E trình duyệt tự động (Playwright — T18)

Chạy toàn bộ 10 hành trình chính của sinh viên và nhóm cùng 2 bài smoke trên trình duyệt Chromium thật ở cả hai kích thước màn hình (`desktop` — Desktop Chrome và `mobile` — Pixel 7):

```bash
docker compose up -d --build --wait
npx playwright install chromium
npm run test:browser
```

- Tổng số bài kiểm thử: **24 test** (`12 × 2` thiết bị), dữ liệu tạo mới độc lập qua API fixture cho từng bài test.
- Nếu có bài thất bại, mở báo cáo kèm ảnh chụp và trace tại `apps/web/playwright-report/index.html`.
