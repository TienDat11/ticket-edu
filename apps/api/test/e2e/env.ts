import { z } from 'zod';

// Đọc từ .env ở gốc repo (vitest.e2e.config.ts nạp sẵn). Thiếu là fail ngay, không đoán.
// DATABASE_URL (cổng Postgres mở ra host) chỉ dùng cho test EXPLAIN ở sql-plan.ts.
export const e2eEnv = z
  .object({ API_BASE: z.url(), WEB_BASE: z.url(), DATABASE_URL: z.url() })
  .parse(process.env);
