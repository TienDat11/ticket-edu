import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// .env nằm ở gốc repo (copy từ .env.example). Nạp hết biến, không lọc tiền tố.
const repoRoot = resolve(__dirname, '../..');

export default defineConfig(({ mode }) => ({
  ssr: { resolve: { conditions: ['source'], externalConditions: ['source'] } },
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    environment: 'node',
    testTimeout: 30_000,
    fileParallelism: false,
    env: loadEnv(mode, repoRoot, ''),
  },
}));
