import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '#src/generated/prisma/client';
import { e2eEnv } from './env';
import { as, freshGroup, uniq, USERS } from './helpers';

// T11: kho bài ẩn danh — đồng ý từng tác giả, xem trước/vân tay, tìm theo khoa, audit.
// Chưa có endpoint chấm điểm trong scope này nên trạng thái GRADED do test đặt thẳng xuống DB
// (cùng cách audit.e2e-spec dùng PrismaClient trực tiếp).
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: e2eEnv.DATABASE_URL }) });

const AUTHORS = [USERS.an, USERS.binh, USERS.chi];
const LONG_TEXT = (tag: string): string => `${tag}. `.repeat(30);

let btlId: number;

/** Nhóm mới cho BTL + bài nộp của nhóm, ép về GRADED để được phép đưa vào kho. */
async function makeGradedSubmission(tag: string): Promise<number> {
  const group = await freshGroup();
  const submitted = await as(USERS.an, `/assignments/${btlId}/submissions`, {
    method: 'POST',
    json: { text: LONG_TEXT(tag) },
  });
  expect(submitted.status).toBe(201);
  await db.submission.update({
    where: { id: submitted.body.id },
    data: { status: 'GRADED' },
  });
  await db.group.update({ where: { id: group.id }, data: { status: 'GRADED' } });
  return submitted.body.id;
}

async function consentAll(submissionId: number, emails: string[] = AUTHORS): Promise<void> {
  for (const email of emails) {
    const res = await as(email, `/submissions/${submissionId}/archive-consent`, {
      method: 'POST',
      json: { consent: true },
    });
    expect(res.status).toBe(200);
  }
}

async function publishWithPreview(submissionId: number): Promise<void> {
  const preview = await as(USERS.lan, `/submissions/${submissionId}/archive/preview`, {
    method: 'POST',
  });
  expect(preview.status).toBe(200);
  const published = await as(USERS.lan, `/submissions/${submissionId}/archive/publish`, {
    method: 'POST',
    json: { previewSha256: preview.body.previewSha256, gradeBand: 'GIOI' },
  });
  expect(published.status).toBe(201);
}

beforeAll(async () => {
  const list = await as(USERS.an, '/me/assignments?limit=50');
  if (list.status !== 200) {
    throw new Error(`GET /me/assignments: expected 200, got ${list.status}`);
  }
  const btl = list.body.items.find((item: { code: string }) => item.code === 'BTL');
  if (btl === undefined) {
    throw new Error('seed data missing: BTL not found');
  }
  btlId = btl.id;
});

afterAll(async () => {
  await db.$disconnect();
});

describe('archive', () => {
  it('publish needs every author consent (403 consent_missing)', async () => {
    const submissionId = await makeGradedSubmission('ba thanh vien dong y du yet kien');
    // Chỉ hai người đầu đồng ý: thiếu một phiếu là chưa đủ.
    await consentAll(submissionId, AUTHORS.slice(0, 2));

    const preview = await as(USERS.lan, `/submissions/${submissionId}/archive/preview`, {
      method: 'POST',
    });
    expect(preview.status).toBe(403);
    expect(preview.body.code).toBe('consent_missing');

    const publish = await as(USERS.lan, `/submissions/${submissionId}/archive/publish`, {
      method: 'POST',
      json: { previewSha256: '0'.repeat(64), gradeBand: 'KHA' },
    });
    expect(publish.status).toBe(403);
    expect(publish.body.code).toBe('consent_missing');

    const status = await as(USERS.lan, `/submissions/${submissionId}/archive-consent`);
    expect(status.status).toBe(200);
    expect(status.body.allConsented).toBe(false);
    expect(status.body.consentedCount).toBe(2);
    expect(status.body.requiredCount).toBe(3);
  });

  it('preview hides names and student codes, publish with stale sha is 409', async () => {
    const tag = uniq('dong y');
    const text =
      `Nhóm ${tag} gồm Lê Văn An và Đỗ Thị Bình thực hiện. Liên hệ an.nv@uni.edu.vn ` +
      `hoặc MSSV 2051234567, sđt 0912 345 678. Nội dung bổ sung để đủ dài: ` +
      'hệ thống quản lý thư viện với mã QR ở gáy sách, hạn trả 14 ngày, nhắc quá hạn qua email. ' +
      'Vũ Minh Chi làm phần kiểm thử và báo cáo kết quả đo hiệu năng hệ thống khi tải cao điểm.';
    const group = await freshGroup();
    const submitted = await as(USERS.an, `/assignments/${btlId}/submissions`, {
      method: 'POST',
      json: { text },
    });
    expect(submitted.status).toBe(201);
    await db.submission.update({
      where: { id: submitted.body.id },
      data: { status: 'GRADED' },
    });
    await db.group.update({ where: { id: group.id }, data: { status: 'GRADED' } });
    const submissionId: number = submitted.body.id;
    await consentAll(submissionId);

    const preview = await as(USERS.lan, `/submissions/${submissionId}/archive/preview`, {
      method: 'POST',
    });
    expect(preview.status).toBe(200);
    expect(preview.body.text).not.toContain('Lê Văn An');
    expect(preview.body.text).not.toContain('Đỗ Thị Bình');
    expect(preview.body.text).not.toContain('Vũ Minh Chi');
    expect(preview.body.text).not.toContain('an.nv@uni.edu.vn');
    expect(preview.body.text).not.toMatch(/2051234567/u);
    expect(preview.body.text).not.toMatch(/0912\s?345\s?678/u);
    expect(preview.body.replaced).toBeGreaterThanOrEqual(3);

    // Văn bản đã đổi mà vẫn gửi vân tay cũ (hoặc vân tay bịa) → 409.
    const stale = await as(USERS.lan, `/submissions/${submissionId}/archive/publish`, {
      method: 'POST',
      json: { previewSha256: 'a'.repeat(64), gradeBand: 'GIOI' },
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('preview_stale');

    const published = await as(USERS.lan, `/submissions/${submissionId}/archive/publish`, {
      method: 'POST',
      json: { previewSha256: preview.body.previewSha256, gradeBand: 'KHA' },
    });
    expect(published.status).toBe(201);

    const entry = await db.archiveEntry.findUnique({
      where: { submissionId },
    });
    expect(entry).not.toBeNull();
    expect(entry?.unpublishedAt).toBeNull();
    expect(entry?.gradeBand).toBe('KHA');

    const submission = await db.submission.findUnique({ where: { id: submissionId } });
    expect(submission?.status).toBe('ARCHIVED');
  });

  it('KT teacher searching a CNTT topic gets no CNTT hit', async () => {
    const res = await as(USERS.hung, '/archive/search', {
      method: 'POST',
      json: { query: 'Hệ thống mượn trả sách thư viện bằng mã QR', k: 10 },
    });
    expect(res.status).toBe(200);
    expect(typeof res.body.indexSha256).toBe('string');

    const kt = await db.department.findUniqueOrThrow({
      where: { code: 'KT' },
      select: { id: true },
    });
    const hitIds = (res.body.hits as { archive_id: number }[]).map((hit) => hit.archive_id);
    const entries = await db.archiveEntry.findMany({
      where: { id: { in: hitIds } },
      select: { id: true, departmentId: true },
    });
    expect(entries).toHaveLength(hitIds.length);
    for (const entry of entries) {
      expect(entry.departmentId).toBe(kt.id);
    }
  });

  it('student and admin get 403 on search', async () => {
    const student = await as(USERS.an, '/archive/search', {
      method: 'POST',
      json: { query: 'thư viện' },
    });
    expect(student.status).toBe(403);
    expect(student.body.code).toBe('forbidden_role');

    const admin = await as(USERS.admin, '/archive/search', {
      method: 'POST',
      json: { query: 'thư viện' },
    });
    expect(admin.status).toBe(403);
    expect(admin.body.code).toBe('forbidden_role');
  });

  it('withdrawing consent removes the entry from search', async () => {
    const token = uniq('QT').replace(/[^A-Za-z0-9]/gu, '');
    const submissionId = await makeGradedSubmission(
      `Bài chứa từ khóa riêng ${token} để kiểm tra tìm kiếm trong kho bài đã công bố. ` +
        'Nội dung bổ sung mô tả hệ thống mượn trả sách, hạn trả và phí phạt quá hạn theo ngày.',
    );
    await consentAll(submissionId);
    await publishWithPreview(submissionId);

    const entry = await db.archiveEntry.findUnique({ where: { submissionId } });
    expect(entry).not.toBeNull();

    const before = await as(USERS.lan, '/archive/search', {
      method: 'POST',
      json: { query: token, k: 10 },
    });
    expect(before.status).toBe(200);
    const hitIds = (before.body.hits as { archive_id: number }[]).map((hit) => hit.archive_id);
    expect(hitIds).toContain(entry?.id);

    // Một tác giả rút đồng ý → bài được gỡ khỏi kho ngay lập tức, bài về lại GRADED.
    const withdrawn = await as(USERS.an, `/submissions/${submissionId}/archive-consent`, {
      method: 'POST',
      json: { consent: false },
    });
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.allConsented).toBe(false);

    const after = await as(USERS.lan, '/archive/search', {
      method: 'POST',
      json: { query: token, k: 10 },
    });
    expect(after.status).toBe(200);
    const afterIds = (after.body.hits as { archive_id: number }[]).map((hit) => hit.archive_id);
    expect(afterIds).not.toContain(entry?.id);

    const removed = await db.archiveEntry.findUnique({ where: { submissionId } });
    expect(removed?.unpublishedAt).not.toBeNull();
    const submission = await db.submission.findUnique({ where: { id: submissionId } });
    expect(submission?.status).toBe('GRADED');
  });
});
