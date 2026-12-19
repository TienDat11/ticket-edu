# Kết quả kiểm chứng

## E2E trình duyệt bằng Playwright (T18)

- **Ngày chạy:** 2026-12-17
- **Lệnh kiểm chứng:** `npm run test:browser` (`playwright test` trong `apps/web`)
- **Môi trường:** Stack Docker Compose thật (`postgres`, `api`, `ai`, `web`), Chromium headless trên 2 project `desktop` (Desktop Chrome) và `mobile` (Pixel 7)
- **Kết quả:** `24 passed` (10 hành trình nghiệp vụ sinh viên & nhóm trong `apps/web/e2e/journeys.spec.ts` + 2 bài smoke khung ứng dụng trong `apps/web/e2e/smoke.spec.ts`, nhân 2 cấu hình màn hình)

```text
> test:browser
> npm run test:browser -w apps/web

> @ticketflow-edu/web@0.1.0 test:browser
> playwright test

Running 24 tests using 8 workers
  24 passed (10.3s)
```

## Đo tải đêm hạn nộp k6 với dữ liệu giả lập cỡ HUSC (T12)

- **Ngày chạy:** 2026-12-19 (`21:19:05+07:00` → `21:23:36+07:00`)
- **Môi trường:** Windows 11 native (`10.0.26200` x64), AMD Ryzen 7 4800H (8 nhân / 16 luồng), RAM 23.42 GiB, PostgreSQL 18.2 (`127.0.0.1:55445`), 1 tiến trình Node.js `v24.22.2` (`127.0.0.1:3115`, `DB_POOL_MAX=10`), Grafana `k6.exe v2.4.0` (chi tiết tại `load/results/env.txt`).
- **Lệnh nạp dữ liệu & kiểm chứng idempotent:**
  - `node --env-file=.env apps/api/dist/seed-bulk.js` (chạy 2 lần): tạo `6.000` sinh viên, `100` giảng viên, `5.400` lớp học phần (9 học kỳ), `16.800` bài tập, `36.000` lượt đăng ký lớp kỳ `2026-1` và **`1.152.000` bài nộp lịch sử** (`2.000` ký tự/bài, 8 học kỳ `2022-1` … `2025-2`); lần chạy thứ 2 thêm `+0` dòng trong `241.1s`. Dung lượng DB `pg_database_size('app') = 1094 MB` (`1,146,984,127 B`).
- **Lệnh đo tải k6 chính thức (sau lượt warm-up `4m30s`):**
  - `k6.exe run --summary-export load/results/latest.json -e API_URL=http://127.0.0.1:3115 -e STUDENTS=6000 -e PEAK_RPS=200 -e SLO=1 load/k6/deadline-night.js`
- **Kết quả đo (`load/results/latest.json`):**
  - Thời lượng đủ `4m30s` (`270.00s`), tổng `102,299` HTTP requests (**`378.88 req/s`**), `31,995` iterations (`118.50 lượt/s`).
  - `http_req_failed = 0.0108%` (`11 / 102,299` < ngưỡng `1%`) — **ĐẠT**.
  - `checks = 99.99%` (`102,288 / 102,299` > ngưỡng `99%`) — **ĐẠT**.
  - Độ trễ theo tag:
    - `login`: `p50 = 1054.53 ms`, `p95 = 1113.94 ms`, `p99 = 1136.74 ms`
    - `list`: `p50 = 6346.21 ms`, `p95 = 6476.20 ms`, `p99 = 6507.94 ms` (mục tiêu `SLO=1`: `300 ms`)
    - `mine`: `p50 = 3165.75 ms`, `p95 = 3264.63 ms`, `p99 = 3294.93 ms` (mục tiêu `SLO=1`: `300 ms`)
    - `submit`: `p50 = 5308.26 ms`, `p95 = 5432.61 ms`, `p99 = 5460.96 ms` (mục tiêu `SLO=1`: `800 ms`)
  - Với `-e SLO=1`, `k6` kết thúc với mã `99` do vượt ngưỡng độ trễ p95 khi dồn tải vào 1 tiến trình Node.js đơn lẻ (`EXPLAIN (ANALYZE, BUFFERS)` xác nhận mọi câu SQL tại PostgreSQL đều đi qua B-tree index trong `0.026 – 0.692 ms`; phân tích nút thắt V8/pool và lộ trình mở rộng ngang Đợt 2 ghi tại `docs/capacity.md`).
- **Kiểm chứng hồi quy E2E bài nộp trên DB 1,152 triệu dòng:**
  - `npm run test:e2e -w apps/api -- submissions` → **`7 passed` (`544ms`)**.
