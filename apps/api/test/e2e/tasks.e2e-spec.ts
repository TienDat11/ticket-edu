import { beforeAll, describe, expect, it } from 'vitest';
import { as, freshGroup, USERS } from './helpers';

// T5: bảng việc của nhóm. Mỗi ca dựng một nhóm mới nên không ca nào phụ thuộc thứ tự chạy.
let groupId: number;
let leaderId: number;

beforeAll(async () => {
  const group = await freshGroup();
  groupId = group.id;
  const me = await as(USERS.an, '/me');
  if (me.status !== 200) {
    throw new Error(`GET /me: expected 200, got ${me.status}`);
  }
  leaderId = me.body.id;
});

describe('tasks', () => {
  it('leader creates a task, member cannot (403 not_group_leader)', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Viết đặc tả use case', size: 2 },
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ title: 'Viết đặc tả use case', size: 2, status: 'TODO' });
    // Người đặt độ lớn được ghi lại (T3 dùng cờ self_sized).
    expect(created.body.sizeSetById).toBe(leaderId);

    const denied = await as(USERS.binh, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Việc của thành viên' },
    });
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('not_group_leader');
  });

  it('assignee moves own task, other member cannot (403 not_task_owner)', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Vẽ biểu đồ lớp', assigneeId: leaderId },
    });
    expect(created.status).toBe(201);
    const taskId = created.body.id;

    const other = await as(USERS.chi, `/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'if-match': String(created.body.version) },
      json: { status: 'IN_PROGRESS' },
    });
    expect(other.status).toBe(403);
    expect(other.body.code).toBe('not_task_owner');

    const own = await as(USERS.an, `/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'if-match': String(created.body.version) },
      json: { status: 'IN_PROGRESS' },
    });
    expect(own.status).toBe(200);
    expect(own.body.status).toBe('IN_PROGRESS');
    expect(own.body.version).toBe((created.body.version as number) + 1);
  });

  it('missing If-Match is 428', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Chuẩn bị slide' },
    });
    const res = await as(USERS.an, `/tasks/${created.body.id}`, {
      method: 'PATCH',
      json: { status: 'IN_PROGRESS' },
    });
    expect(res.status).toBe(428);
    expect(res.body.code).toBe('precondition_required');
  });

  it('concurrent updates: exactly one wins', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Kiểm thử chức năng', assigneeId: leaderId },
    });
    const taskId = created.body.id;
    const version = created.body.version as number;
    const headers = { 'if-match': String(version) };

    const [a, b] = await Promise.all([
      as(USERS.an, `/tasks/${taskId}`, {
        method: 'PATCH',
        headers,
        json: { status: 'IN_PROGRESS' },
      }),
      as(USERS.an, `/tasks/${taskId}`, { method: 'PATCH', headers, json: { size: 3 } }),
    ]);

    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body.code).toBe('version_conflict');
    expect(loser.body.details.currentVersion).toBe(version + 1);
  });

  it('TODO to DONE is 422 invalid_transition', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Viết báo cáo' },
    });
    const res = await as(USERS.an, `/tasks/${created.body.id}`, {
      method: 'PATCH',
      headers: { 'if-match': String(created.body.version) },
      json: { status: 'DONE' },
    });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('invalid_transition');
    expect(res.body.details).toEqual({ from: 'TODO', to: 'DONE' });
  });
});
