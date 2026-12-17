import { afterAll, describe, expect, it } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '#src/generated/prisma/client';
import { e2eEnv } from './env';
import { as, freshGroup, uniq, USERS } from './helpers';

// Bảng audit_log bị chặn ở tầng DB; test này cố sửa/xoá bằng SQL thô để chứng minh điều đó.
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: e2eEnv.DATABASE_URL }) });

afterAll(async () => {
  await db.$disconnect();
});

/** Tạo một dòng audit ở khoa CNTT (nhóm mới) — dùng lại helper của các ticket sau. */
async function seedCnttAuditRow(): Promise<void> {
  await freshGroup();
}

/** Tạo một dòng audit ở khoa KT bằng cách cho gv.hung tạo bài tập mới. */
async function seedKtAuditRow(): Promise<void> {
  const res = await as(USERS.hung, '/courses/MKT2101/2026-1/assignments', {
    method: 'POST',
    json: {
      code: uniq('KT').slice(0, 20),
      title: 'Bài tập kiểm tra audit',
      kind: 'INDIVIDUAL',
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
      rubric: [],
    },
  });
  expect(res.status).toBe(201);
}

describe('audit', () => {
  it('senior sees own department only', async () => {
    await seedCnttAuditRow();
    await seedKtAuditRow();

    const cntt = await as(USERS.senior, '/audit?limit=50');
    expect(cntt.status).toBe(200);
    expect(cntt.body.items.length).toBeGreaterThan(0);
    for (const row of cntt.body.items) {
      expect(row.departmentId).toBe(1);
    }

    const admin = await as(USERS.admin, '/audit?limit=50');
    expect(admin.status).toBe(200);
    const departments = new Set(
      admin.body.items.map((row: { departmentId: number }) => row.departmentId),
    );
    expect(departments.has(1)).toBe(true);
    expect(departments.has(2)).toBe(true);
  });

  it('teacher gets 403', async () => {
    const res = await as(USERS.lan, '/audit');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('forbidden_role');

    const student = await as(USERS.an, '/audit');
    expect(student.status).toBe(403);
    expect(student.body.code).toBe('forbidden_role');
  });

  it('audit_log rejects update and delete', async () => {
    await seedCnttAuditRow();
    await expect(db.$executeRawUnsafe('DELETE FROM "audit_log"')).rejects.toThrow(/append-only/u);
    await expect(
      db.$executeRawUnsafe(`UPDATE "audit_log" SET action = 'x' WHERE id > 0`),
    ).rejects.toThrow(/append-only/u);
    await expect(db.$executeRawUnsafe('TRUNCATE "audit_log"')).rejects.toThrow(/append-only/u);
  });
});
