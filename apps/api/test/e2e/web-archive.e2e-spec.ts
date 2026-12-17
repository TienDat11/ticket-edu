import { describe, expect, it } from 'vitest';
import { USERS, as, page, uniq } from './helpers';

const COURSE_PATH = '/courses/INT3110/2026-1';
const DAY_MS = 24 * 60 * 60 * 1000;

function essayText(topic: string): string {
  const line = `Báo cáo chuyên đề ${topic}, phân tích thiết kế dữ liệu, quy trình nghiệp vụ và kiểm thử tự động. `;
  return `${line.repeat(5)}Mã kiểm thử ${uniq('WA')}.`;
}

async function createGradedIndividualSubmission(): Promise<{
  assignmentId: number;
  submissionId: number;
}> {
  const code = `WA${Date.now().toString(36).slice(-5)}`.toUpperCase();
  const created = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
    method: 'POST',
    json: {
      code,
      title: `Bài cá nhân chấm điểm ${code}`,
      kind: 'INDIVIDUAL',
      dueAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
      rubric: [
        {
          key: 'thiet_ke',
          title: 'Thiết kế hệ thống',
          description: 'Trình bày rõ kiến trúc và mô hình dữ liệu',
          max_points: 10,
          scope: 'individual',
        },
      ],
    },
  });
  expect(created.status).toBe(201);
  const assignmentId = (created.body as { id: number }).id;

  const submitted = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
    method: 'POST',
    json: { text: essayText('quản lý kho học liệu số') },
  });
  expect(submitted.status).toBe(201);
  const submissionId = (submitted.body as { id: number }).id;

  const draft = await as(USERS.lan, `/submissions/${submissionId}/assessments?manual=1`, {
    method: 'POST',
  });
  expect(draft.status).toBe(201);
  const assessmentId = (draft.body as { id: number }).id;

  const detail = await as(USERS.lan, `/assessments/${assessmentId}`);
  expect(detail.status).toBe(200);
  const items = (detail.body as { items: { id: number }[] }).items;
  for (const item of items) {
    const decided = await as(USERS.lan, `/assessment-items/${item.id}`, {
      method: 'PATCH',
      json: {
        decision: 'MANUAL',
        finalPoints: 8.5,
        teacherNote: 'Phân tích mạch lạc, nêu rõ lược đồ bảng.',
      },
    });
    expect(decided.status).toBe(200);
  }

  const finalized = await as(USERS.lan, `/assessments/${assessmentId}/finalize`, {
    method: 'POST',
  });
  expect(finalized.status).toBe(200);

  return { assignmentId, submissionId };
}

describe('điểm sinh viên, đồng ý kho, tìm kho và nhật ký (T17)', () => {
  it('graded student sees own grade and the consent box', async () => {
    const { assignmentId } = await createGradedIndividualSubmission();

    const res = await page(USERS.an, `/bai-tap/${assignmentId}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Điểm của bạn');
    expect(res.html).toContain('Thiết kế hệ thống');
    expect(res.html).toContain('8,5/10');
    expect(res.html).toContain('Phân tích mạch lạc, nêu rõ lược đồ bảng.');
    expect(res.html).toContain('Đồng ý đưa bài (đã ẩn tên) vào kho cho khoá sau tham khảo');
  });

  it('teacher search page shows only own department hits', async () => {
    const query = encodeURIComponent('Hệ thống mượn trả sách thư viện bằng mã QR');
    const res = await page(USERS.hung, `/kho-bai?q=${query}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Kho bài khoá trước');
    expect(res.html).toContain('Lần tìm này được ghi nhật ký');
    expect(res.html).not.toContain('INT3110');
  });

  it('admin sees the audit log with Vietnamese action names', async () => {
    await createGradedIndividualSubmission();

    const res = await page(USERS.admin, '/nhat-ky');
    expect(res.status).toBe(200);
    expect(res.html).toContain('Nhật ký');
    expect(res.html).toContain('Nộp bài');
  });

  it('student opening /kho-bai gets the friendly forbidden message', async () => {
    const res = await page(USERS.an, '/kho-bai');
    expect(res.status).toBe(200);
    expect(res.html).toContain('Trang này không dành cho vai trò của bạn.');
  });
});
