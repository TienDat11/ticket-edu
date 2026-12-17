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
