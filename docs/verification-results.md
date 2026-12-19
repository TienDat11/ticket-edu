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

## Tổng kiểm cuối P5b (2026-12-19, Windows native)

- **Môi trường thực thi:**
  - Hệ điều hành: Windows 11 native (`10.0.26200` x64, chạy trực tiếp qua PowerShell, không qua Docker/WSL container).
  - Cơ sở dữ liệu: PostgreSQL `18.2` tại `127.0.0.1:55445` (giữ nguyên dữ liệu bulk T12 + seed demo trên DB `app`: `6.109` users gồm `9` tài khoản `@uni.test`, `16` mục `archive_entries`, `1.158.187` dòng `submissions`).
  - Runtime: Node.js `v24.22.2`, Python `3.13.2` (`services/ai/.venv/Scripts/python.exe`), Playwright `1.66.0` (Chromium `v1259` / Chrome for Testing `160.0.8195.19`).
  - Các dịch vụ đang chạy & health check `200 OK`:
    - API NestJS: `http://127.0.0.1:3115` (`GET /health` → `200`)
    - AI FastAPI/Uvicorn: `http://127.0.0.1:8115` (`GET /health` → `200`, `LLM_PROVIDER=stub`, `EMBEDDER=hash`)
    - Web Next.js: `http://localhost:3015` (`GET /` → `200`, `API_INTERNAL_URL=http://127.0.0.1:3115`)
  - Nhật ký kiểm chứng lưu ngoài repo tại `D:\personal-project\_work\logs\final-*.log`.

| Lệnh | Kết quả (exit code + số pass) | Ghi chú |
| --- | --- | --- |
| `npm run lint` | `exit 0` (pass) | ESLint toàn monorepo (`apps/api`, `apps/web`), 0 lỗi / 0 cảnh báo (`final-lint.log`) |
| `npm run format:check` | `exit 0` (pass) | Prettier kiểm định dạng toàn repo (`final-format-check.log`) |
| `npm run prisma:generate -w apps/api` | `exit 0` (pass) | Sinh Prisma Client cho `apps/api` (`final-prisma-generate.log`) |
| `npm run typecheck` | `exit 0` (pass) | `tsc --noEmit` trên `apps/api` và `apps/web` (`final-typecheck.log`) |
| `npm test` | `exit 0` (`61 passed`, `0 failed`) | Unit test Vitest: `apps/api` `55 passed` (8 file) + `apps/web` `6 passed` (2 file) (`final-test.log`) |
| `npm run build` | `exit 0` (pass) | Build `apps/api` (`dist/`) và Next.js standalone `apps/web` (`.next/`) (`final-build.log`) |
| `npm run test:e2e` | `exit 0` (`70 passed`, `0 failed`) | 14 file `*.e2e-spec.ts` trong `apps/api/test/e2e` chạy trực tiếp trên DB >1,15 triệu dòng + stack API/AI/Web thật (`final-test-e2e.log`) |
| `ruff format --check .` | `exit 0` (`46 files already formatted`) | Chạy tại `services/ai` bằng `.venv\Scripts\ruff.exe` (`final-py-ruff-format.log`) |
| `ruff check .` | `exit 0` (`All checks passed!`) | Kiểm toàn bộ luật lint Python tại `services/ai` (`final-py-ruff-check.log`) |
| `mypy` | `exit 0` (`32 source files`, 0 lỗi) | Kiểm kiểu tĩnh `strict = true` cho `ai`, `eval`, `tools` (`final-py-mypy.log`) |
| `lint-imports` | `exit 0` (`3 kept, 0 broken`) | Giữ toàn vẹn 3 hợp đồng kiến trúc trên 57 file, 115 phụ thuộc (`final-py-lint-imports.log`) |
| `python -m tools.check_hardcode ai eval` | `exit 0` (`check_hardcode: sạch`) | Không có hằng số/bí mật hardcode trong `ai` và `eval` (`final-py-check-hardcode.log`) |
| `python -m eval.fixtures_io` | `exit 0` (`fixtures OK`) | Toàn vẹn bộ dữ liệu eval 16 bài hư cấu, 32 câu hỏi, 8 probe (`final-py-fixtures-io.log`) |
| `pytest tests/unit` | `exit 0` (`56 passed`, `0 failed`) | Unit test Python tại `services/ai` trong `0.98s` (`final-py-pytest-unit.log`) |
| `python -m eval.run_eval` | `exit 0` (`32` câu hỏi, `8` probe × `3` mode, `leak = 0`) | `bm25`: recall@5 `0.9688`, MRR@10 `0.9740`, p95 `1.14 ms`; `vector`: recall@5 `1.0000`, MRR@10 `0.9792`, p95 `0.12 ms`; `hybrid`: recall@5 `1.0000`, MRR@10 `0.9844`, p95 `1.34 ms` (`services/ai/eval/results/latest.json`) |
| `python -m eval.gate --baseline eval/baseline.json --current eval/results/latest.json --no-latency` | `exit 0` (`PASS`) | Đạt cổng hồi quy chất lượng truy xuất và chống rò rỉ liên khoa (`leak_count = 0`) (`final-py-eval-gate.log`) |
| `npm run test:browser` | `exit 0` (`24 passed`, `0 failed`) | Playwright `1.66.0` Chromium headless trên Windows native (`13.8s`, 8 workers): 10 hành trình `journeys.spec.ts` + 2 bài `smoke.spec.ts` × 2 project `desktop` và `mobile` (`final-test-browser.log`) |
| `k6` đêm hạn nộp (`load/results/latest.json`, T12) | `exit 99` khi bật `-e SLO=1` (`102,299` request, `378.88 req/s`, `270s`) | `http_req_failed = 0.01%` (`0.0108%`, `11 / 102,299` < `1%`), `checks = 99.99%` (`102,288 / 102,299` > `99%`), `dropped_iterations = 13,304`; p95 `list` (`6476.20 ms`), `mine` (`3264.63 ms`), `submit` (`5432.61 ms`) chưa đạt mục tiêu SLO trên 1 replica Node.js đơn lẻ — đo tại commit `7a25218e3475cc32b6ac722b69f57cef8b2d3f55` (`load/results/env.txt`) — chi tiết tại [docs/capacity.md](capacity.md) |

## Tổng kiểm cuối sau nâng cấp giao diện astryx (2026-12-20)

- **Môi trường:** Windows 11 native, PostgreSQL 18.2 (`127.0.0.1:55445`, DB `app`), API NestJS (`127.0.0.1:3115`), AI FastAPI (`127.0.0.1:8115`, `LLM_PROVIDER=stub`, `EMBEDDER=hash`), web Next.js (`localhost:3015`), Node.js `v24.22.2`, Python `3.13.2` (`services/ai/.venv`), Playwright `1.66.0` Chromium headless. Log ngoài repo tại `D:\personal-project\_work\logs\final3-*.log`.
- **Code HEAD khi đo:** `3dcad9f` (commit polish UI `style(web): tinh chỉnh CTA trang chủ và responsive sau rà soát`, trên nền `19b9ca5` + `c4b66b0`), cộng sửa đổi kiểm thử `apps/api/test/e2e/web-teacher.e2e-spec.ts` (regex nhận markup `<span>` + `aria-disabled="true"` của astryx, vẫn khẳng định nút **Chốt điểm** bị khoá khi còn mục chưa duyệt) và commit tài liệu này.
- **Dọn dữ liệu test rác trong DB local (một transaction, `BEGIN … COMMIT`):** trước khi dọn lớp `INT3110/2026-1` có `155` assignment (`153` bài rác + `BT1` id `37825`, `BTL` id `37826`), `87` nhóm (toàn bộ là nhóm test do seed không tạo nhóm), `66` bài nộp (chỉ `BT1`/`BTL` còn giữ sau đợt dọn đầu), `18` assessments, `40` assessment_items, `32` evidence, `2` evidence_acks, `36` tasks, `259` group_members, `16` archive_consents, `4` archive_entries gắn bài test. Lần dọn cuối đã xoá `15` nhóm, `17` bài nộp test và row con còn lại sau e2e, cùng `5` assignment audit-test ở `MKT2101` (`12023`); **sau dọn:** `INT3110` còn đúng `2` assignment (`BT1`, `BTL`), `groups = 0`, `submissions_course = 0`, `assessments/assessment_items/evidence/evidence_acks/tasks/group_members/archive_consents = 0`, `archive_entries = 16` (đủ 16 bài seed `legacy_key` gốc), `audit_log` được giữ nguyên theo trigger append-only (`16,656` dòng), `users = 6,109`, `courses = 5,402`, `enrollments = 36,005`, `submissions` toàn DB `1,158,184` (toàn bộ là dữ liệu bulk/seed ngoài lớp test). `0` row mồ côi ở 7 quan hệ kiểm tra.
- **Ghi chú lịch sử đã xử lý:** lần chạy `npm run test:e2e` trước đây từng fail `1 failed / 62 passed / 7 skipped` (tổng 70) do `67` bài tập test rác đẩy `BTL` khỏi trang 1 danh sách `/me/assignments?limit=50` khiến nhóm test `submissions.e2e-spec.ts` bị skip (`seed data missing: BT1/BTL not found`) và `web-student.e2e-spec.ts` không thấy `BTL`; đã dọn bài rác, chạy lại đạt **70 passed, 0 failed, 0 skipped**.
- **Cổng đã chạy lại thật trên trạng thái trên:**

| Cổng | Kết quả | Ghi chú |
| --- | --- | --- |
| `npm run format:check` | `exit 0` | Prettier toàn repo sạch (`final3-format-check.log`) |
| `npm run lint` | `exit 0` | ESLint monorepo, 0 lỗi / 0 cảnh báo (`final3-lint.log`) |
| `npm run typecheck` | `exit 0` | `tsc --noEmit` cho `apps/api` và `apps/web` (`final3-typecheck.log`) |
| `npm test` | `exit 0` (`61 passed`) | Vitest: `apps/api` `55 passed` (8 file) + `apps/web` `6 passed` (2 file) (`final3-test.log`) |
| `npm run build` | `exit 0` | Build API (`dist/`) + Next.js production `apps/web`, env `NEXT_PUBLIC_API_URL=http://localhost:3115` (`final3-build.log`) |
| `npm run test:e2e` | `exit 0` (`70 passed`, `0 failed`, `0 skipped`) | 14 file `*.e2e-spec.ts`, chạy sau khi dọn DB về trạng thái sạch (`70 passed` trong `14.93s`, log `final3-test-e2e.log`); đã dọn lại DB sau lần chạy này |
| `pytest tests/unit` | `exit 0` (`56 passed`, `0 failed`) | `services/ai/.venv`, `1.02s` (`final3-py-pytest-unit.log`) |
| `ruff format --check .` | `exit 0` (`46 files already formatted`) | `services/ai` (`final3-py-ruff-format.log`) |
| `ruff check .` | `exit 0` (`All checks passed!`) | `services/ai` (`final3-py-ruff-check.log`) |
| `mypy` | `exit 0` (`32 source files`, 0 lỗi) | `strict = true` (`final3-py-mypy.log`) |
| `lint-imports` | `exit 0` (`3 kept, 0 broken`) | 57 file / 115 phụ thuộc (`final3-py-lint-imports.log`) |
| `python -m tools.check_hardcode ai eval` | `exit 0` (`check_hardcode: sạch`) | `final3-py-check-hardcode.log` |
| `python -m eval.fixtures_io` | `exit 0` (`fixtures OK`) | `final3-py-fixtures-io.log` |
| `python -m eval.run_eval --out D:\personal-project\_work\logs\eval-u3.json` | `exit 0` (`32` câu, `8` probe × `3` mode, `leak = 0`) | `bm25`: recall@5 `0.9688`, MRR@10 `0.9740`, p95 `1.0819 ms` (p50 `1.0283 ms`); `vector`: recall@5 `1.0000`, MRR@10 `0.9792`, p95 `0.1288 ms` (p50 `0.1023 ms`); `hybrid`: recall@5 `1.0000`, MRR@10 `0.9844`, p95 `1.2362 ms` (p50 `1.1518 ms`) — latency lệch nhẹ so với mục P5b do variance đo trên máy (`final3-py-run-eval.log`, `eval-u3.json`) |
| `python -m eval.gate --baseline eval/baseline.json --current D:\personal-project\_work\logs\eval-u3.json --no-latency` | `exit 0` (`PASS`) | Datasets/embedder khớp, `leak_count = 0` (`final3-py-eval-gate.log`) |
| `npm run test:browser -w apps/web` | `exit 0` (`24 passed`, `0 failed`) | Playwright Chromium headless 2 project `desktop` + `mobile`, `10.7s`, web 3015 dựng từ build mới (`final3-test-browser.log`) |
| `sloplint` (hallmark scripts) | `clean: 0 FAIL, 0 REFLEX, 0 WARN` | Quét 38 file UI `apps/web/src/app/globals.css`, layouts/pages `(app)` + `dang-nhap`, `src/ui/**`, `src/components/**` (trừ `husc.css` do CLI astryx sinh); các lỗi ban đầu đã sửa: 4 dash trong copy, 1 middle-dot meta, 1 transition outline trên `.control`, 1 stamp CSS, 1 disabled opacity-only; lưu ý `husc.css` là generated không đụng và `page.tsx` còn 1 REFLEX khi quét lẻ trước đó (đã sạch khi quét bộ 38 file) |
| Ảnh chụp QA | Đã chụp & xem `1440`, `1024`, `768`, `390` | 28 ảnh `_work\u3-*.png` cho login, home, giang-vien, hang-cho, kho-bai, bai-tap BT1; không có `overflow-x` toàn trang (`0px`), không lỗi console; đã sửa bảng rộng để cuộn ngang trong thẻ ở `1024/768/390` thay vì bóp cột, thu sidenav ở `1024`, và kiểm lại `:focus-visible` + `prefers-reduced-motion` còn trong `globals.css` và `ui.module.css` |

- **Vận hành lưu ý:** mỗi lần chạy `npm run test:e2e` hoặc `npm run test:browser` sẽ tạo thêm khoảng `30` bài test trong lớp `INT3110` học kỳ `2026-1` (và vài assignment audit-test ở `MKT2101`), nên cần dọn các dòng test này hoặc dùng DB sạch giữa các lần trước khi demo/chạy lại e2e. Không xoá/sửa `audit_log` (trigger append-only).
