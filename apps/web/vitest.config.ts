import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Chỉ test file logic thuần trong src/lib. Trang và component kiểm bằng e2e HTML + checklist tay.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.spec.ts'], environment: 'node' },
});
