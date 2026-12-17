import { beforeAll, describe, expect, it } from 'vitest';
import { as, freshGroup, uniq, USERS } from './helpers';

// T6: minh chứng của nhóm, chống trùng theo nội dung và xác nhận chéo.
let groupId: number;

beforeAll(async () => {
  const group = await freshGroup();
  groupId = group.id;
});

describe('evidence', () => {
  it('member adds evidence and a teammate confirms it', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: `Đã viết xong phần đặc tả use case ${uniq('a')}` },
    });
    expect(created.status).toBe(201);
    const evidenceId = created.body.id;
    expect(created.body.acks).toEqual([]);

    const acked = await as(USERS.binh, `/evidence/${evidenceId}/ack`, {
      method: 'POST',
      json: { verdict: 'CONFIRM', note: 'Đúng là An viết phần này.' },
    });
    expect(acked.status).toBe(201);
    expect(acked.body.acks).toEqual([
      { userId: expect.any(Number), verdict: 'CONFIRM', note: 'Đúng là An viết phần này.' },
    ]);

    const list = await as(USERS.chi, `/groups/${groupId}/evidence`);
    expect(list.status).toBe(200);
    const row = list.body.find((item: { id: number }) => item.id === evidenceId);
    expect(row).toMatchObject({ kind: 'NOTE', authorId: expect.any(Number) });
    expect(row.acks).toHaveLength(1);
  });

  it('author cannot ack own evidence (403 own_evidence)', async () => {
    const created = await as(USERS.an, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: `Biên bản họp nhóm ${uniq('b')}` },
    });
    expect(created.status).toBe(201);

    const res = await as(USERS.an, `/evidence/${created.body.id}/ack`, {
      method: 'POST',
      json: { verdict: 'CONFIRM' },
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('own_evidence');
  });

  it('same content twice is 409 and audited', async () => {
    // Câu gốc: giữ dấu, viết hoa đầu câu, khoảng trắng đơn.
    const first = await as(USERS.an, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: 'Sinh viên An đã hoàn thành phần khảo sát yêu cầu.' },
    });
    expect(first.status).toBe(201);

    // Lần hai: thêm khoảng trắng thừa và dạng Unicode NFD — vẫn là cùng một nội dung.
    const noisy = '  sinh viên   An đã hoàn thành phần khảo sát yêu cầu.  '.normalize('NFD');
    const second = await as(USERS.binh, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: noisy },
    });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('duplicate_evidence');
    expect(second.body.details.existingId).toBe(first.body.id);
    expect(second.body.details.authorId).toBeTypeOf('number');

    const audit = await as(USERS.senior, '/audit?limit=50');
    expect(audit.status).toBe(200);
    const actions = audit.body.items.map((row: { action: string }) => row.action);
    expect(actions).toContain('evidence.duplicate_attempt');
  });

  it('teacher cannot add evidence (403 forbidden_role)', async () => {
    const res = await as(USERS.lan, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: 'Giảng viên thử thêm minh chứng.' },
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('forbidden_role');
  });

  it('bad LINK is 400', async () => {
    const res = await as(USERS.an, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'LINK', body: 'khong-phai-duong-dan' },
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('validation_error');
  });
});
