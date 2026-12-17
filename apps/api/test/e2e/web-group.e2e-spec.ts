import { describe, expect, it } from 'vitest';
import { USERS, as, page, uniq } from './helpers';

const COURSE_PATH = '/courses/INT3110/2026-1';
const DAY_MS = 24 * 60 * 60 * 1000;

const GROUP_RUBRIC = [
  {
    key: 'kien_truc',
    title: 'Kiến trúc hệ thống',
    description: 'Thiết kế rõ ràng, phân tách trách nhiệm hợp lý',
    max_points: 10,
    scope: 'group',
  },
];

function groupEssay(topic: string): string {
  const sentence = `Báo cáo nhóm về ${topic}, nêu rõ thiết kế cơ sở dữ liệu, kiểm thử và phân công thực hiện. `;
  return `${sentence.repeat(4)}Mã ${uniq('GS')}.`;
}

async function setupFreshGroup(): Promise<{ assignmentId: number; groupId: number }> {
  const code =
    `GP${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 4)}`.toUpperCase();
  const created = await as(USERS.lan, `${COURSE_PATH}/assignments`, {
    method: 'POST',
    json: {
      code,
      title: `Đồ án nhóm ${code}`,
      kind: 'GROUP',
      dueAt: new Date(Date.now() + 10 * DAY_MS).toISOString(),
      rubric: GROUP_RUBRIC,
    },
  });
  expect(created.status).toBe(201);
  const assignmentId = (created.body as { id: number }).id;

  const groupRes = await as(USERS.lan, `${COURSE_PATH}/assignments/${code}/groups`, {
    method: 'POST',
    json: {
      name: uniq('G-WG'),
      topic: 'Hệ thống quản lý đồ án khoa CNTT',
      leaderEmail: USERS.an,
      memberEmails: [USERS.an, USERS.binh, USERS.chi],
    },
  });
  expect(groupRes.status).toBe(201);
  return { assignmentId, groupId: (groupRes.body as { id: number }).id };
}

function extractContributionSection(html: string): string {
  const marker = 'aria-label="Đóng góp"';
  const start = html.indexOf(marker);
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf('</section>', start);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end);
}

describe('trang nhóm: bảng việc, minh chứng và đóng góp (T15)', () => {
  it('member sees tasks, evidence and own contribution only', async () => {
    const { groupId } = await setupFreshGroup();

    const taskRes = await as(USERS.an, `/groups/${groupId}/tasks`, {
      method: 'POST',
      json: { title: 'Thiết kế lược đồ bảng Postgres', size: 2 },
    });
    expect(taskRes.status).toBe(201);

    const evRes = await as(USERS.an, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: 'Đã hoàn thành sơ đồ ERD bản đầu tiên cho nhóm xem xét.' },
    });
    expect(evRes.status).toBe(201);

    const res = await page(USERS.binh, `/nhom/${groupId}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Thiết kế lược đồ bảng Postgres');
    expect(res.html).toContain('Đã hoàn thành sơ đồ ERD bản đầu tiên cho nhóm xem xét.');

    const contributionHtml = extractContributionSection(res.html);
    expect(contributionHtml).toContain('Đỗ Thị Bình');
    expect(contributionHtml).not.toContain('Lê Văn An');
    expect(contributionHtml).not.toContain('Vũ Minh Chi');
  });

  it('teacher sees every member in the contribution table', async () => {
    const { groupId } = await setupFreshGroup();

    const res = await page(USERS.lan, `/nhom/${groupId}`);
    expect(res.status).toBe(200);
    const contributionHtml = extractContributionSection(res.html);
    expect(contributionHtml).toContain('Lê Văn An');
    expect(contributionHtml).toContain('Đỗ Thị Bình');
    expect(contributionHtml).toContain('Vũ Minh Chi');
  });

  it('duplicate evidence message names the first author', async () => {
    const { groupId } = await setupFreshGroup();
    const first = await as(USERS.an, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: 'Biên bản họp thống nhất kiến trúc tuần 1' },
    });
    expect(first.status).toBe(201);

    const dup = await as(USERS.binh, `/groups/${groupId}/evidence`, {
      method: 'POST',
      json: { kind: 'NOTE', body: '  biên bản HỌP   thống nhất kiến trúc tuần 1  ' },
    });
    expect(dup.status).toBe(409);
    const existingId = (dup.body as { details: { existingId: number } }).details.existingId;
    expect(typeof existingId).toBe('number');

    const res = await page(USERS.binh, `/nhom/${groupId}?dup=${existingId}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Minh chứng này đã có, do Lê Văn An ghi lúc');
  });

  it('locked group hides the forms', async () => {
    const { assignmentId, groupId } = await setupFreshGroup();
    const sub = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      json: { text: groupEssay('hệ thống đăng ký tín chỉ') },
    });
    expect(sub.status).toBe(201);

    const res = await page(USERS.an, `/nhom/${groupId}`);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Nhóm đã nộp bài nên không sửa được nữa');
    expect(res.html).not.toContain('Tên việc');
    expect(res.html).not.toContain('Nội dung minh chứng');
  });
});
