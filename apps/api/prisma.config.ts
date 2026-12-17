import { defineConfig } from 'prisma/config';

// Prisma 7: URL kết nối nằm ở đây, không còn trong schema.prisma, và Prisma không tự đọc .env.
// Dùng process.env (không dùng env() của prisma/config) để `prisma generate` chạy được khi chưa có DB
// (Docker build, job CI check); migrate thì compose truyền DATABASE_URL, chạy từ host thì export trước.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
