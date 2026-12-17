import { describe, expect, it } from 'vitest';
import { USERS, as, page, uniq } from './helpers';

const COURSE_PATH = '/courses/INT3110/2026-1';
const DAY_MS = 24 * 60 * 60 * 1000;

const RUBRIC = [
  {
    key: 'dung_yeu_cau',
    title: 'Đúng yêu cầu',
    description: 'Trả lời đủ các câu hỏi của đề, có ví dụ minh hoạ',
    max_points: 10,
    scope: 'individual',
  },
];

function essayText(topic: string): string {
  const line = `Phân tích bài toán ${topic}, trình bày mô hình dữ liệu và giải thích lựa chọn kiến trúc. `;
  return `${line.repeat(4)}Mã kiểm thử ${uniq('S')}.`;
}

async function createIndividualAssignment(): Promise<{ id: number; code: string }> {
  const code = `WS${Date.now().toString(36).slice(-6)}`.toUpperCase();
  const res = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
    method: 'POST',
    json: {
      code,
      title: `Bài cá nhân ${code}`,
      kind: 'INDIVIDUAL',
      dueAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
      rubric: RUBRIC,
    },
  });
  expect(res.status).toBe(201);
  return res.body as { id: number; code: string };
}

async function createGroupAssignmentWithGroup(): Promise<{ assignmentId: number }> {
  const code = `WG${Date.now().toString(36).slice(-6)}`.toUpperCase();
  const created = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
    method: 'POST',
    json: {
      code,
      title: `Bài nhóm ${code}`,
      kind: 'GROUP',
      dueAt: new Date(Date.now() + 14 * DAY_MS).toISOString(),
      rubric: RUBRIC,
    },
  });
  expect(created.status).toBe(201);

  const groupRes = await as(USERS.lan, `${COURSE_PATH}/assignments/${code}/groups`, {
    method: 'POST',
    json: {
      name: uniq('G-WS'),
      topic: 'Quản lý đồ án môn học',
      leaderEmail: USERS.an,
      memberEmails: [USERS.an, USERS.binh, USERS.chi],
    },
  });
  expect(groupRes.status).toBe(201);
  return { assignmentId: (created.body as { id: number }).id };
}

describe('trang sinh viên: bài của tôi và nộp bài (T14)', () => {
  it('student home lists assignments with due date and status', async () => {
    const res = await page(USERS.an, '/');
    expect(res.status).toBe(200);
    expect(res.html).toContain('Bài của tôi');
    expect(res.html).toContain('BT1');
    expect(res.html).toContain('BTL');
    expect(res.html).toContain('Hạn nộp');
    expect(res.html).toContain('Trạng thái');
  });

  it('assignment page shows rubric and the submit form', async () => {
    const assignment = await createIndividualAssignment();
    const res = await page(USERS.an, `/bai-tap/${assignment.id}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Đúng yêu cầu');
    expect(res.html).toContain('Bài làm');
    expect(res.html).toContain('Nộp bài');
  });

  it('group member who is not leader sees no submit form', async () => {
    const { assignmentId } = await createGroupAssignmentWithGroup();
    const res = await page(USERS.binh, `/bai-tap/${assignmentId}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Nhóm trưởng nộp bài cho cả nhóm');
    expect(res.html).toContain('Mở trang nhóm');
    expect(res.html).not.toContain('name="text"');
  });

  it('after submitting through the api the page shows submitted status', async () => {
    const assignment = await createIndividualAssignment();
    const submitRes = await as(USERS.an, `/assignments/${assignment.id}/submissions`, {
      method: 'POST',
      json: { text: essayText('quản lý thư viện số') },
    });
    expect(submitRes.status).toBe(201);

    const res = await page(USERS.an, `/bai-tap/${assignment.id}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Đã nộp');
    expect(res.html).toContain('Nộp lại');
  });
});
