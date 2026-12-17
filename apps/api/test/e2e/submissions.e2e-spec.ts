import { beforeAll, describe, expect, it } from 'vitest';
import { as, freshGroup, uniq, USERS } from './helpers';

// T7: nộp bài cá nhân/nhóm, trang "Bài của tôi", chi tiết đề và báo cáo đóng góp.
// BT1 của INT3110 là bài cá nhân; BTL là bài nhóm (freshGroup dựng nhóm cho BTL).
// Các ca dưới đây chạy được trên DB đã có dữ liệu từ lần trước: mọi kỳ vọng về phiên bản
// đều tính từ trạng thái ĐỌC ĐƯỢC, không giả định DB trắng.
const LONG_TEXT = (tag: string): string =>
  `Phân tích yêu cầu hệ thống quản lý thư viện. ${tag}. `.repeat(20); // > 200 ký tự
const IMPOSSIBLE_VERSION = '9999';

let bt1Id: number;
let btlId: number;
let groupId: number;

/** Nộp bài (tạo nếu chưa có), trả về body bài nộp sau khi nộp. */
async function ensureSubmitted(
  assignmentId: number,
  tag: string,
): Promise<{ id: number; version: number }> {
  const first = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
    method: 'POST',
    json: { text: LONG_TEXT(tag) },
  });
  if (first.status === 201) {
    return first.body;
  }
  // Đã có bài từ lần chạy trước: nộp lại kèm phiên bản hiện tại (nộp lại trả 200).
  const mine = await as(USERS.an, `/assignments/${assignmentId}/submissions/me`);
  if (mine.status !== 200) {
    throw new Error(`GET submissions/me: expected 200, got ${mine.status}`);
  }
  const again = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
    method: 'POST',
    headers: { 'if-match': String(mine.body.version) },
    json: { text: LONG_TEXT(tag) },
  });
  if (again.status !== 200) {
    throw new Error(`resubmit: expected 200, got ${again.status}`);
  }
  return again.body;
}

beforeAll(async () => {
  const list = await as(USERS.an, '/me/assignments?limit=50');
  if (list.status !== 200) {
    throw new Error(`GET /me/assignments: expected 200, got ${list.status}`);
  }
  const bt1 = list.body.items.find((item: { code: string }) => item.code === 'BT1');
  const btl = list.body.items.find((item: { code: string }) => item.code === 'BTL');
  if (bt1 === undefined || btl === undefined) {
    throw new Error('seed data missing: BT1/BTL not found');
  }
  bt1Id = bt1.id;
  btlId = btl.id;

  const group = await freshGroup();
  groupId = group.id;
});

describe('submissions', () => {
  it('student submits individual work, resubmits with If-Match, stale If-Match is 409', async () => {
    const submitted = await ensureSubmitted(bt1Id, uniq('bản cá nhân'));
    expect(submitted.version).toBeGreaterThanOrEqual(1);

    const next = await as(USERS.an, `/assignments/${bt1Id}/submissions`, {
      method: 'POST',
      headers: { 'if-match': String(submitted.version) },
      json: { text: LONG_TEXT(uniq('bản sửa')) },
    });
    expect(next.status).toBe(200);
    expect(next.body.version).toBe(submitted.version + 1);

    const stale = await as(USERS.an, `/assignments/${bt1Id}/submissions`, {
      method: 'POST',
      headers: { 'if-match': IMPOSSIBLE_VERSION },
      json: { text: LONG_TEXT('bản cũ') },
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('version_conflict');
    expect(stale.body.details.currentVersion).toBe(next.body.version);

    const mine = await as(USERS.an, `/assignments/${bt1Id}/submissions/me`);
    expect(mine.status).toBe(200);
    expect(mine.body.version).toBe(next.body.version);
  });

  it('not enrolled student gets 403 not_enrolled', async () => {
    // sv.em học lớp Marketing, không có tên trong INT3110.
    const res = await as(USERS.em, `/assignments/${bt1Id}/submissions`, {
      method: 'POST',
      json: { text: LONG_TEXT('ngoài lớp') },
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('not_enrolled');
  });

  it('group work: member 403 not_group_leader, leader submits and the group locks evidence (403 group_locked)', async () => {
    const member = await as(USERS.binh, `/assignments/${btlId}/submissions`, {
      method: 'POST',
      json: { text: LONG_TEXT('thành viên nộp') },
    });
    expect(member.status).toBe(403);
    expect(member.body.code).toBe('not_group_leader');

    const leader = await as(USERS.an, `/assignments/${btlId}/submissions`, {
      method: 'POST',
      json: { text: LONG_TEXT(uniq('nhóm trưởng nộp')) },
    });
    expect(leader.status).toBe(201);

    // Nhóm đã nộp: luật của T2 khoá minh chứng và việc.
    const locked = await as(USERS.chi, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: 'Minh chứng thêm sau khi nhóm đã nộp bài.' },
    });
    expect(locked.status).toBe(403);
    expect(locked.body.code).toBe('group_locked');
  });

  it('my assignments lists both kinds with my submission status, and the detail route returns the rubric', async () => {
    const list = await as(USERS.an, '/me/assignments?limit=50');
    expect(list.status).toBe(200);
    const bt1 = list.body.items.find((item: { code: string }) => item.code === 'BT1');
    const btl = list.body.items.find((item: { code: string }) => item.code === 'BTL');
    expect(bt1.mySubmission).toMatchObject({ status: 'SUBMITTED' });
    expect(btl.myGroupId).toBe(groupId);
    expect(btl.mySubmission).toMatchObject({ status: 'SUBMITTED' });

    const detail = await as(USERS.an, `/assignments/${btlId}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      code: 'BTL',
      kind: 'GROUP',
      myGroupId: groupId,
      iAmLeader: true,
    });
    expect(detail.body.rubric).toHaveLength(3);
    expect(detail.body.rubric[0]).toMatchObject({
      key: 'phan_tich',
      max_points: 3,
      scope: 'group',
    });

    // Sinh viên ngoài lớp không đọc được đề.
    const outsider = await as(USERS.em, `/assignments/${btlId}`);
    expect(outsider.status).toBe(403);
    expect(outsider.body.code).toBe('not_enrolled');
  });

  it('student sees only own contribution row', async () => {
    const res = await as(USERS.binh, `/groups/${groupId}/contribution`);
    expect(res.status).toBe(200);
    expect(res.body.scope).toBe('me');
    expect(res.body.me.userId).toBeTypeOf('number');
    expect(res.body).not.toHaveProperty('members');

    const teacher = await as(USERS.lan, `/groups/${groupId}/contribution`);
    expect(teacher.status).toBe(200);
    expect(teacher.body.scope).toBe('all');
    expect(teacher.body.members).toHaveLength(3);

    const outsider = await as(USERS.dung, `/groups/${groupId}/contribution`);
    expect(outsider.status).toBe(403);
    expect(outsider.body.code).toBe('not_group_member');
  });

  it('same text again keeps the version and writes no audit row', async () => {
    const before = await as(USERS.an, `/assignments/${bt1Id}/submissions/me`);
    expect(before.status).toBe(200);
    const countUpdated = async (): Promise<number> => {
      const audit = await as(USERS.senior, '/audit?limit=50');
      expect(audit.status).toBe(200);
      return audit.body.items.filter(
        (row: { action: string; entityId: number | null }) =>
          row.action === 'submission.updated' && row.entityId === before.body.id,
      ).length;
    };
    const auditsBefore = await countUpdated();

    const again = await as(USERS.an, `/assignments/${bt1Id}/submissions`, {
      method: 'POST',
      headers: { 'if-match': String(before.body.version) },
      json: { text: before.body.text },
    });
    expect(again.status).toBe(200);
    expect(again.body.version).toBe(before.body.version);
    expect(await countUpdated()).toBe(auditsBefore);
  });

  it('my assignments pages with nextCursor and a bad cursor is 400', async () => {
    // Ba bài tập mới cho lớp INT3110 (tạo bằng tài khoản giảng viên lan).
    for (const n of [1, 2, 3]) {
      const created = await as(USERS.lan, '/courses/INT3110/2026-1/assignments', {
        method: 'POST',
        json: {
          code: uniq(`T7P${n}`).slice(0, 20),
          title: `Bài phân trang ${n}`,
          kind: 'INDIVIDUAL',
          dueAt: new Date(Date.now() + n * 86_400_000).toISOString(),
          rubric: [],
        },
      });
      expect(created.status).toBe(201);
    }

    const first = await as(USERS.an, '/me/assignments?limit=2');
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextCursor).toBeTypeOf('string');

    const second = await as(USERS.an, `/me/assignments?limit=2&cursor=${first.body.nextCursor}`);
    expect(second.status).toBe(200);
    expect(second.body.items.length).toBeGreaterThan(0);
    // Không trùng mục giữa hai trang.
    const firstIds = first.body.items.map((item: { id: number }) => item.id);
    const secondIds = second.body.items.map((item: { id: number }) => item.id);
    expect(firstIds.some((id: number) => secondIds.includes(id))).toBe(false);

    const bad = await as(USERS.an, '/me/assignments?cursor=abc');
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('validation_error');
    expect(bad.body.details.fields.cursor).toBeDefined();
  });
});
