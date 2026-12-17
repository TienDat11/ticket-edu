import { describe, expect, it } from 'vitest';
import { api, as, USERS } from './helpers';

describe('auth', () => {
  it('dev-login returns a token for a seeded user', async () => {
    const res = await api('/auth/dev-login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: USERS.an }),
    });
    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^v1\.\d+\.\d+\.[A-Za-z0-9_-]{43}$/u);
    expect(res.body.user).toMatchObject({ email: USERS.an, role: 'STUDENT' });
  });

  it('unknown email is 401', async () => {
    const res = await api('/auth/dev-login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'khong.ton.tai@uni.test' }),
    });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('unauthenticated');
  });

  it('missing or tampered token is 401', async () => {
    const none = await api('/me');
    expect(none.status).toBe(401);
    expect(none.body.code).toBe('unauthenticated');

    const login = await api('/auth/dev-login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: USERS.an }),
    });
    const token = String(login.body.token);
    // Đổi hẳn ký tự cuối sang ký tự khác để chữ ký chắc chắn sai (không dựa vào may mắn).
    const last = token.slice(-1);
    const tampered = `${token.slice(0, -1)}${last === 'A' ? 'B' : 'A'}`;
    const bad = await api('/me', { headers: { authorization: `Bearer ${tampered}` } });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('unauthenticated');

    const me = await as(USERS.an, '/me');
    expect(me.status).toBe(200);
    expect(me.body.email).toBe(USERS.an);
  });

  it('student cannot create a group (403 forbidden_role)', async () => {
    const res = await as(USERS.an, '/courses/INT3110/2026-1/assignments/BTL/groups', {
      method: 'POST',
      json: {
        name: 'Nhóm tự lập',
        topic: 'Tự chọn',
        leaderEmail: USERS.an,
        memberEmails: [USERS.an, USERS.binh],
      },
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('forbidden_role');
  });

  it('me/courses lists taught courses for a teacher', async () => {
    const res = await as(USERS.lan, '/me/courses');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    const course = res.body[0];
    expect(course).toMatchObject({ code: 'INT3110', term: '2026-1' });
    expect(course.assignments.map((item: { code: string }) => item.code)).toEqual(
      expect.arrayContaining(['BT1', 'BTL']),
    );
    expect(typeof course.assignments[0].toGrade).toBe('number');

    const student = await as(USERS.an, '/me/courses');
    expect(student.status).toBe(403);
    expect(student.body.code).toBe('forbidden_role');
  });
});
