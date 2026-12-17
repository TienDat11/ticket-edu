import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_ENV } from '#src/config/config.module';
import type { Env } from '#src/config/env';
import { PrismaClient } from '#src/generated/prisma/client';

// Một tiến trình Node giữ tối đa 10 kết nối (công thức ở 00 §10: số tiến trình × 10 + migrate ≤ max_connections − 10).
const DB_POOL_MAX = 10;
// Postgres tự huỷ câu chạy quá 5 giây để một câu chậm không giữ kết nối làm nghẽn cả pool.
const DB_STATEMENT_TIMEOUT_MS = 5000;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(APP_ENV) env: Env) {
    // Prisma 7 bắt buộc driver adapter; node-postgres (pg) là driver chạy thật.
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        max: DB_POOL_MAX,
        statement_timeout: DB_STATEMENT_TIMEOUT_MS,
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
