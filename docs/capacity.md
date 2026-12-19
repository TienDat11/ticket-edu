# Năng lực và số đo tải (T12)

Tài liệu này ghi nhận quy mô dữ liệu giả lập cỡ trường đại học (6.000 sinh viên, 4 năm lịch sử bài nộp) và số đo tải thực tế của kịch bản đêm hạn nộp (`load/k6/deadline-night.js`) chạy trực tiếp trên máy đơn Windows native. Mọi con số dưới đây trích trực tiếp từ lượt chạy thật (`load/results/latest.json` và `load/results/env.txt`).

## 1. Môi trường đo (`load/results/env.txt`)

| Thành phần | Thông số thực tế |
| --- | --- |
| **Thời điểm đo chính thức** | `2026-12-19 21:19:05+07:00` → `21:23:36+07:00` (`270.0s` / `4m30s`) |
| **Commit cơ sở khi đo** | `7a25218e3475cc32b6ac722b69f57cef8b2d3f55` (`main`) |
| **CPU** | AMD Ryzen 7 4800H with Radeon Graphics (8 nhân vật lý, 16 luồng logic, xung cơ sở 2901 MHz) |
| **RAM** | 23.42 GiB (`25,148,112,896` bytes) |
| **Hệ điều hành** | Microsoft Windows 11 Home Single Language `10.0.26200` (Build 26200, 64-bit, chạy native không qua Docker/WSL) |
| **Cơ sở dữ liệu** | PostgreSQL 18.2 (`x86_64-windows`, MSVC 19.44, cổng `127.0.0.1:55445`) |
| **API Server** | 1 tiến trình Node.js `v24.22.2` (`apps/api/dist/main.js`, cổng `127.0.0.1:3115`, `DB_POOL_MAX = 10`, `statement_timeout = 5000ms`) |
| **Công cụ tạo tải** | Grafana `k6.exe v2.4.0` (`commit/dd9395906d`, `go1.26.11`, `windows/amd64`) |

## 2. Dữ liệu giả lập cỡ HUSC (`apps/api/src/seed-bulk.ts`)

### Cấu hình nạp mặc định
- `SCALE_STUDENTS = 6000` sinh viên (`sv00001@bulk.test` … `sv06000@bulk.test`, chia đều 2 khoa `CNTT` và `KT`) + `100` giảng viên (`gv001@bulk.test` … `gv100@bulk.test`).
- **Kỳ hiện tại `2026-1`:** `600` lớp học phần (`BULK-001` … `BULK-600`), mỗi lớp đúng `60` sinh viên cùng khoa, mỗi sinh viên đăng ký đúng `6` lớp (`36.000` dòng `enrollments`). Mỗi lớp có `3` bài tập `INDIVIDUAL` (hạn `+7`, `+14`, `+21` ngày) và `1` bài tập `GROUP` (hạn `+30` ngày) → `2.400` bài tập kỳ hiện tại.
- **Lịch sử 4 năm (`HISTORY_TERMS = 8`, từ `2022-1` đến `2025-2`):** mỗi kỳ `600` lớp × `3` bài `INDIVIDUAL` (`14.400` bài tập lịch sử) và `6.000 × 24 = 144.000` bài nộp `GRADED` dài `TEXT_CHARS = 2000` ký tự tiếng Việt sinh tất định kèm SHA-256 `content_hash` (`BATCH = 5000`). Tổng cộng **`1.152.000` bài nộp lịch sử**.
- **Thời gian chạy & tính idempotent:**
  - Nạp mới toàn bộ `1.152.000` bài nộp hoàn tất trong **~325.7 giây** (~5.4 phút; đợt đầu 45.000 dòng trong 19.8s + đợt chạy tiếp 1.107.000 dòng trong `305.9s`).
  - Chạy lại `seed-bulk.js` lần 2 trên DB đã đầy để kiểm chứng idempotent (`createMany({ skipDuplicates: true })` theo khoá tự nhiên): mất **`241.1 giây`**, số dòng chèn thêm ở mọi kỳ = **`+0`**, tổng số dòng giữ nguyên tuyệt đối.

### Dung lượng cơ sở dữ liệu sau khi seed (`pg_database_size('app') = 1094 MB`)

Tổng dung lượng DB `app`: **`1094 MB`** (`1,146,984,127` bytes ≈ **`1.07 GiB`** / `1.15 GB`).

| Bảng | Số dòng | Tổng dung lượng (`pg_total_relation_size`) | Dữ liệu (`pg_relation_size`) | Chỉ mục (`pg_indexes_size`) |
| --- | ---: | ---: | ---: | ---: |
| `submissions` | 1,152,000 | 1076 MB | 818 MB | 257 MB |
| `enrollments` | 36,000 | 3200 kB | 1560 kB | 1616 kB |
| `assignments` | 16,800 | 2784 kB | 1880 kB | 864 kB |
| `users` | 6,100 | 1344 kB | 656 kB | 664 kB |
| `courses` | 5,400 | 1016 kB | 536 kB | 448 kB |
| `departments` | 2 | 40 kB | 8192 bytes | 32 kB |
| `archive_entries` | 0 | 40 kB | 0 bytes | 32 kB |
| `audit_log` | 0 | 40 kB | 0 bytes | 32 kB |
| Các bảng nhóm/chấm khác (`groups`, `tasks`, `evidence`, `assessments`, ...) | 0 | 8–32 kB / bảng | 0 bytes | 8–24 kB / bảng |

> **Lưu ý cận dưới dung lượng:** `seed-bulk.ts` chỉ dựng trạng thái bài nộp lịch sử mà **không ghi `audit_log`** cho 1,152 triệu thao tác nộp/chấm trong quá khứ (và chưa tính phiên bản nộp lại hay nháp chấm AI). Vì vậy mức `1094 MB` (`~1.07 GiB`) đo được là **cận dưới** dung lượng lưu trữ của 4 năm vận hành.

## 3. Kết quả đo tải k6 đêm hạn nộp (`load/results/latest.json`)

### Quy trình đo
1. **Chạy `ANALYZE` & Lượt 1 (warm-up `4m30s`):** chạy kịch bản `deadline-night.js` ở `PEAK_RPS = 200`, `STUDENTS = 6000` (xuất tạm ra ngoài repo tại `_work\logs\t12-warmup.json`) để làm ấm shared buffers của PostgreSQL và phát hiện lỗi đua ghi nếu có, sau đó đưa bảng kỳ `2026-1` về trạng thái sạch `1.152.000` dòng `GRADED`.
2. **Lượt 2 (chính thức `4m30s`, bật `-e SLO=1`):** xuất trực tiếp ra `load/results/latest.json`. Kịch bản `ramping-arrival-rate` tăng từ `10 → 200` lượt/giây trong `1m`, giữ `200` lượt/giây trong `3m`, giảm về `0` trong `30s` (`preAllocatedVUs = 200`, `maxVUs = 1500`, `SUBMIT_RATIO = 0.2`).

### Tổng hợp kết quả Lượt 2 chính thức
- **Thời lượng kịch bản:** `270.00 giây` (`4m30s` = `4.50` phút)
- **Tổng số HTTP requests:** `102,299` (**`378.88 req/s`** trung bình toàn bài đo)
- **Tổng số lượt sinh viên hoàn tất (`iterations`):** `31,995` (**`118.50 lượt/s`**; `dropped_iterations = 13,304` khi chạm trần `1500` VU)
- **Tỉ lệ lỗi HTTP thực (`http_req_failed`):** **`0.0108%`** (`11 / 102,299` request) — **ĐẠT** ngưỡng `< 1%` (`rate<0.01`)
- **Tỉ lệ kiểm tra nghiệp vụ (`checks`):** **`99.99%`** (`102,288 / 102,299` pass) — **ĐẠT** ngưỡng `> 99%` (`rate>0.99`):
  - `list 200`: `31,995 / 31,995` (`100.00%`)
  - `mine 200 or 404`: `31,995 / 31,995` (`100.00%`)
  - `login 200`: `31,939 / 31,940` (`99.997%`)
  - `submit 200/201/409`: `6,361 / 6,371` (`99.843%`)

### Bảng độ trễ theo từng loại request (`load/results/latest.json`)

| Tag request | Endpoint | Số lượng (`req/s` trung bình) | avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) | Mục tiêu `SLO=1` | Kết quả `SLO=1` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `login` | `POST /auth/dev-login` | 31,940 (`118.30/s`) | 855.33 | 1054.53 | 1113.94 | 1136.74 | 1170.98 | Không chặn (`max>=0`) | Đạt |
| `list` | `GET /me/assignments?limit=20` | 31,995 (`118.50/s`) | 5115.35 | 6346.21 | 6476.20 | 6507.94 | 6556.27 | `p95 < 300 ms` | **Chưa đạt** (vượt trên 1 replica) |
| `mine` | `GET /assignments/:id/submissions/me` | 31,995 (`118.50/s`) | 2560.66 | 3165.75 | 3264.63 | 3294.93 | 3333.69 | `p95 < 300 ms` | **Chưa đạt** (vượt trên 1 replica) |
| `submit` | `POST /assignments/:id/submissions` | 6,369 (`23.59/s`) | 4255.90 | 5308.26 | 5432.61 | 5460.96 | 6410.77 | `p95 < 800 ms` | **Chưa đạt** (vượt trên 1 replica) |
| **Tổng hợp** | `http_req_duration` (mọi request) | 102,299 (`378.88/s`) | 2930.13 | 3132.48 | 6434.25 | 6483.99 | 6556.27 | `http_req_failed < 1%`, `checks > 99%` | **Đạt độ tin cậy** (`k6` exit `99` do ngưỡng p95 `SLO=1`) |

*(Lưu ý: ở chế độ chạy không truyền `SLO=1`, kịch bản chỉ chặn `http_req_failed < 1%` và `checks > 99%` nên cả hai ngưỡng này đều xanh `✓`; khi bật `-e SLO=1`, `k6` thoát với mã `99` để báo vượt ngưỡng p95 `list`/`mine`/`submit`, đúng nguyên tắc không hạ mục tiêu SLO).*

## 4. Phân tích `EXPLAIN (ANALYZE, BUFFERS)`, tối ưu đã thực hiện và hướng mở rộng Đợt 2

### Kiểm chứng kế hoạch truy vấn trên 1.152.000 dòng
Chạy `EXPLAIN (ANALYZE, BUFFERS)` trực tiếp trên PostgreSQL 18.2 sau khi nạp 1,152 triệu dòng cho thấy **100% câu SQL trên đường nóng đã đi qua B-tree index**, không có câu nào rơi về `Seq Scan`:

| Truy vấn | Chỉ mục sử dụng | Thời gian thực thi trong Postgres | Buffer hits |
| --- | --- | ---: | ---: |
| `POST /auth/dev-login` (`users` theo `email`) | `users_email_key` | `0.143 ms` | 3 |
| `AuthGuard` (`users` theo `id`) | `users_pkey` | `0.031 ms` | 3 |
| `list` câu 1 (`enrollments` theo `user_id`) | `enrollments_user_id_idx` | `0.035 ms` | 3 |
| `list` câu 2 (`groups` của sinh viên) | `group_members_user_id_idx` | `0.043 ms` | 2 |
| `list` câu 3 (`assignments` JOIN `courses`, `ORDER BY due_at, id LIMIT 21`) | `assignments_course_id_code_key` + `courses_pkey` | `0.692 ms` | 46 |
| `list` câu 4 (`submissions` của 20 bài trong trang) | `submissions_assignment_id_student_id_key` | `0.036 – 0.205 ms` | 3–4 |
| `mine` / `submit` (`submissions` theo `(assignment_id, student_id)`) | `submissions_assignment_id_student_id_key` | `0.026 ms` | 3 |

Vì mọi truy vấn đọc/ghi đều thực thi dưới `0.7 ms` tại tầng DB, lược đồ hiện tại **không thiếu index** (không cần tạo migration `0003_*`).

### Sửa lỗi đua ghi và rút gọn truy vấn trong `SubmissionsService`
Qua lượt warm-up đầu tiên (xuất hiện 4 lỗi `500` trên 7.887 lượt nộp do hai VU cùng nộp lần đầu vào một cặp `(assignmentId, studentId)` khi chưa có dòng nào), `apps/api/src/submissions/submissions.service.ts` đã được tối ưu:
1. Bắt lỗi khoá duy nhất `P2002` của Prisma trong `create()` để trả về đúng `409 version_conflict` thay vì `500`, phù hợp hoàn toàn với hợp đồng khoá lạc quan.
2. Bỏ truy vấn `groupOf` không cần thiết khi bài tập có `kind === 'INDIVIDUAL'` và chạy song song (`Promise.all`) các bước đọc kiểm tra độc lập trong `mine()` và `submit()`.

### Nguyên nhân p95 vượt ngưỡng `SLO=1` ở `PEAK_RPS = 200` và đề xuất Đợt 2
- Trong 55 giây đầu của pha ramp (tải tăng đến ~180 lượt/s, số VU đồng thời nhỏ), độ trễ mỗi request chỉ ở mức `5–20 ms` (như đo ở smoke test `p95 list = 9.65 ms`, `mine = 6.24 ms`, `submit = 17.27 ms`).
- Khi giữ đỉnh `200 lượt/s`: do trong k6 biến `tokens = {}` nằm riêng trong từng VU, khi số VU mở rộng lên `200 → 1.500` hầu hết lượt lặp đều gọi thêm `POST /auth/dev-login` (tổng tải tương đương `~640 HTTP req/s` mục tiêu và `~1.500–2.000 câu SQL/s`). Một tiến trình Node.js đơn lẻ (1 luồng V8 + chi phí tuần tự hoá qua `@prisma/adapter-pg` trên pool `DB_POOL_MAX = 10` kết nối) bão hoà CPU V8 ở ngưỡng thông lượng thực đạt **`~379–470 HTTP req/s`**. Khi tốc độ đến vượt ngưỡng phục vụ của 1 tiến trình đơn, hàng đợi 1.500 VU tích tụ theo định luật Little làm độ trễ chờ tăng lên `3.2s – 6.4s` dù PostgreSQL gần như nhàn rỗi (`< 0.7 ms/câu`).
- **Bước tiếp theo cho Đợt 2 (giữ nguyên mục tiêu `p95 < 300 ms / 800 ms`):**
  1. **Mở rộng ngang tầng API (3–4 bản sao `api` stateless sau Nginx/Caddy):** mỗi tiến trình giữ `DB_POOL_MAX = 10` (4 bản sao = 40 kết nối, nằm gọn dưới `max_connections = 100` của PostgreSQL), nâng trần phục vụ V8 lên `> 1.200 HTTP req/s` để triệt tiêu hàng đợi ở mức `PEAK_RPS = 200`.
  2. **Giảm vòng hỏi `AuthGuard` & cache ngắn cho `/me/assignments`:** nhúng `role` + `departmentId` vào token đã ký (hoặc cache `user` theo `id` 30–60 giây trên Redis) giúp cắt bỏ 1 truy vấn SQL trên mọi HTTP request có xác thực.

## 5. Lệnh tái lập phép đo trên Windows native (PowerShell)

```powershell
# 1. Build API (sinh dist/main.js và dist/seed-bulk.js)
Set-Location D:\personal-project\ticket-edu
npm.cmd run build -w apps/api

# 2. Đảm bảo PostgreSQL 18 đang chạy trên cổng 55445 và nạp dữ liệu lớn (idempotent)
D:\tools\pg18\pgsql\bin\pg_isready.exe -h 127.0.0.1 -p 55445
$env:DATABASE_URL = "postgresql://app:app@127.0.0.1:55445/app"
node.exe --env-file=.env apps/api/dist/seed-bulk.js

# 3. Khởi động API trên cổng 3115 (trong cửa sổ riêng hoặc chạy nền)
$env:PORT = "3115"
$env:CORS_ORIGIN = "http://localhost:3015"
$env:AI_BASE_URL = "http://localhost:8115"
$env:DEV_LOGIN = "1"
node.exe --env-file=.env apps/api/dist/main.js

# 4. Chạy k6 lần 1 (warm-up) rồi lần 2 (chính thức, xuất load/results/latest.json)
D:\personal-project\_work\tools\k6\k6.exe run `
  --summary-export D:\personal-project\_work\logs\t12-warmup.json `
  -e API_URL=http://127.0.0.1:3115 -e STUDENTS=6000 -e PEAK_RPS=200 `
  D:\personal-project\ticket-edu\load\k6\deadline-night.js

D:\personal-project\_work\tools\k6\k6.exe run `
  --summary-export D:\personal-project\ticket-edu\load\results\latest.json `
  -e API_URL=http://127.0.0.1:3115 -e STUDENTS=6000 -e PEAK_RPS=200 -e SLO=1 `
  D:\personal-project\ticket-edu\load\k6\deadline-night.js

# 5. Kiểm chứng tự động kết quả
node.exe -e "const d=require('./load/results/latest.json'),m=d.metrics; if(!(m.http_req_failed.value<0.01 && m.checks.value>=0.99 && m['http_req_duration{name:submit}']['p(95)']>0)) process.exit(1); console.log('OK', m.http_reqs.rate.toFixed(2), 'req/s');"
```
