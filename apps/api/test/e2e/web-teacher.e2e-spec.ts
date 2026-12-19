import { describe, expect, it } from 'vitest';
import { USERS, as, page, uniq } from './helpers';

const COURSE_PATH = '/courses/INT3110/2026-1';
const DAY_MS = 24 * 60 * 60 * 1000;

function longText(topic: string): string {
  const line = `Báo cáo phân tích hệ thống ${topic}, mô tả kiến trúc, lược đồ dữ liệu và phương án kiểm thử. `;
  return `${line.repeat(5)}Mã ${uniq('WT')}.`;
}

describe('trang giảng viên: lớp, hàng chờ, chấm và chốt điểm (T16)', () => {
  it('teacher home lists taught courses with ungraded counts', async () => {
    const code = `TC${Date.now().toString(36).slice(-5)}`.toUpperCase();
    const created = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
      method: 'POST',
      json: {
        code,
        title: `Bài kiểm tra ${code}`,
        kind: 'INDIVIDUAL',
        dueAt: new Date(Date.now() + 5 * DAY_MS).toISOString(),
        rubric: [
          {
            key: 'noi_dung',
            title: 'Nội dung',
            description: 'Đúng trọng tâm yêu cầu',
            max_points: 10,
            scope: 'individual',
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    const assignmentId = (created.body as { id: number }).id;

    const sub = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      json: { text: longText('quản lý đào tạo tín chỉ') },
    });
    expect(sub.status).toBe(201);

    const res = await page(USERS.lan, '/giang-vien');
    expect(res.status).toBe(200);
    expect(res.html).toContain('INT3110');
    expect(res.html).toContain('Chưa chấm');
    expect(res.html).toContain(code);
  });

  it('queue puts low confidence first', async () => {
    const code = `TQ${Date.now().toString(36).slice(-5)}`.toUpperCase();
    const uniqueGroupTitle = `Tiêu chí nhóm chuẩn ${uniq('GOK')}`;
    const uniqueMemberTitle = `Tiêu chí cá nhân thiếu bằng chứng ${uniq('MLOW')}`;

    const created = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
      method: 'POST',
      json: {
        code,
        title: `Đồ án hàng chờ ${code}`,
        kind: 'GROUP',
        dueAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        rubric: [
          {
            key: 'phan_nhom',
            title: uniqueGroupTitle,
            description: 'Đánh giá báo cáo chung của cả nhóm',
            max_points: 5,
            scope: 'group',
          },
          {
            key: 'phan_ca_nhan',
            title: uniqueMemberTitle,
            description: 'Đánh giá đóng góp có minh chứng xác nhận của từng người',
            max_points: 5,
            scope: 'individual',
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    const assignmentId = (created.body as { id: number }).id;

    const grp = await as(USERS.lan, `${COURSE_PATH}/assignments/${code}/groups`, {
      method: 'POST',
      json: {
        name: uniq('G-TQ'),
        topic: 'Phân tích thiết kế cổng sinh viên',
        leaderEmail: USERS.an,
        memberEmails: [USERS.an, USERS.binh],
      },
    });
    expect(grp.status).toBe(201);

    // Không ghi minh chứng cá nhân nào -> mục cá nhân sẽ bị gắn cờ flag:no_verified_work (needsReview = true, confidence thấp),
    // còn mục nhóm trích dẫn các đoạn của bài nộp dài nên không needsReview và có confidence cao hơn.
    const sub = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      json: {
        text: `${longText('đoạn mở đầu báo cáo nhóm')}\n\n${longText('đoạn thiết kế chi tiết kiến trúc')}`,
      },
    });
    expect(sub.status).toBe(201);
    const submissionId = (sub.body as { id: number }).id;

    const draft = await as(USERS.lan, `/submissions/${submissionId}/assessments`, {
      method: 'POST',
    });
    expect(draft.status).toBe(201);

    const queueApi = await as(USERS.lan, '/review-queue');
    expect(queueApi.status).toBe(200);
    const items = queueApi.body as {
      title: string;
      needsReview: boolean;
      confidence: number;
    }[];
    const lowItem = items.find((i) => i.title === uniqueMemberTitle);
    const highItem = items.find((i) => i.title === uniqueGroupTitle);
    expect(lowItem?.needsReview).toBe(true);
    expect(highItem?.needsReview).toBe(false);

    const res = await page(USERS.lan, '/giang-vien/hang-cho');
    expect(res.status).toBe(200);
    const lowPos = res.html.indexOf(uniqueMemberTitle);
    const highPos = res.html.indexOf(uniqueGroupTitle);
    expect(lowPos).toBeGreaterThan(-1);
    expect(highPos).toBeGreaterThan(-1);
    expect(lowPos).toBeLessThan(highPos);
  });

  it('grading page disables finalize while items are pending', async () => {
    const code = `TF${Date.now().toString(36).slice(-5)}`.toUpperCase();
    const created = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
      method: 'POST',
      json: {
        code,
        title: `Bài khóa nút chốt ${code}`,
        kind: 'INDIVIDUAL',
        dueAt: new Date(Date.now() + 5 * DAY_MS).toISOString(),
        rubric: [
          {
            key: 'tc1',
            title: 'Phân tích bài toán',
            description: 'Đầy đủ các luồng chính',
            max_points: 6,
            scope: 'individual',
          },
          {
            key: 'tc2',
            title: 'Trình bày tài liệu',
            description: 'Rõ ràng, mạch lạc',
            max_points: 4,
            scope: 'individual',
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    const assignmentId = (created.body as { id: number }).id;

    const sub = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      json: { text: longText('kiểm tra khoá nút chốt điểm khi còn mục chờ') },
    });
    expect(sub.status).toBe(201);
    const submissionId = (sub.body as { id: number }).id;

    const draft = await as(USERS.lan, `/submissions/${submissionId}/assessments?manual=1`, {
      method: 'POST',
    });
    expect(draft.status).toBe(201);
    const assessmentId = (draft.body as { id: number }).id;

    const res = await page(USERS.lan, `/giang-vien/cham/${assessmentId}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Còn 2 mục chưa duyệt');
    expect(res.html).toMatch(
      /<button(?=[^>]*aria-disabled="true")[^>]*>(?:(?!<\/button>).)*<span[^>]*>Chốt điểm<\/span>/u,
    );

    // Dương tính: duyệt hết mục thì nút Chốt điểm mở khoá và câu chờ đổi sang sẵn sàng chốt.
    const detail = await as(USERS.lan, `/assessments/${assessmentId}`);
    expect(detail.status).toBe(200);
    const items = (detail.body as { items: { id: number; maxPoints: number }[] }).items;
    expect(items).toHaveLength(2);
    for (const item of items) {
      const decided = await as(USERS.lan, `/assessment-items/${item.id}`, {
        method: 'PATCH',
        json: { decision: 'MANUAL', finalPoints: item.maxPoints, teacherNote: 'Đạt yêu cầu' },
      });
      expect(decided.status).toBe(200);
    }
    const ready = await page(USERS.lan, `/giang-vien/cham/${assessmentId}`);
    expect(ready.status).toBe(200);
    expect(ready.html).toContain('Tất cả các mục đã được duyệt, sẵn sàng chốt điểm.');
    expect(ready.html).toMatch(
      /<button(?![^>]*aria-disabled="true")[^>]*>(?:(?!<\/button>).)*<span[^>]*>Chốt điểm<\/span>/u,
    );
  });

  it('student opening a teacher page gets the friendly forbidden message', async () => {
    const res = await page(USERS.an, '/giang-vien/hang-cho');
    expect(res.status).toBe(200);
    expect(res.html).toContain('Trang này không dành cho vai trò của bạn.');
  });
});
