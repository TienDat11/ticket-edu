import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
import { z } from 'zod';

// Chạy từ apps/web (npm run test:browser -w apps/web). CI đặt biến môi trường sẵn, máy dev đọc .env gốc.
const ROOT_ENV = '../../.env';
if (existsSync(ROOT_ENV)) {
  process.loadEnvFile(ROOT_ENV);
}
const env = z.object({ WEB_BASE: z.url() }).parse(process.env);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: true, // quên test.only thì fail, không âm thầm bỏ test khác
  retries: 0, // không che test chập chờn bằng chạy lại; chập chờn = lỗi cần sửa
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: env.WEB_BASE,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } }, // bắt lỗi bảng tràn ngang, nút quá nhỏ
  ],
});
