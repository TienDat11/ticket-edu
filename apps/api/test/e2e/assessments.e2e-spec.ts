import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { e2eEnv } from './env';
import { uniq, USERS } from './helpers';

// helpers.ts kiểm tra login == 200 nhưng dev-login trả 201 (mặc định của POST), nên
// spec này tự quản lý token + gọi API thay cho `as`/`freshGroup` của helpers.
const tokens = new Map<string, string>();

async function login(email: string): Promise<string> {
  const cached = tokens.get(email);
  if (cached) {
    return cached;
  }
  const res = await fetch(`${e2eEnv.API_BASE}/auth/dev-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`login ${email}: ${res.status}`);
  }
  const body = (await res.json()) as { token: string };
  tokens.set(email, body.token);
  return body.token;
}

async function as(
  email: string,
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<{ status: number; body: any }> {
  const { json, headers, ...rest } = init;
  const h: Record<string, string> = {
    authorization: `Bearer ${await login(email)}`,
    ...(headers as Record<string, string>),
  };
  if (json !== undefined) {
    h['content-type'] = 'application/json';
  }
  const res = await fetch(`${e2eEnv.API_BASE}${path}`, {
    ...rest,
    method: rest.method ?? (json === undefined ? 'GET' : 'POST'),
    headers: h,
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body };
}

/** Bài tập nhóm mới cho riêng lượt chạy này (mỗi sinh viên một nhóm một bài). */
const GROUP_RUBRIC = [
  {
    key: 'phan_tich',
    title: 'Phân tích',
    description: 'Phân tích yêu cầu và thiết kế tổng thể hệ thống',
    max_points: 3,
    scope: 'group',
  },
  {
    key: 'thiet_ke',
    title: 'Thiết kế',
    description: 'Thiết kế CSDL và nghiệp vụ',
    max_points: 3,
    scope: 'group',
  },
  {
    key: 'dong_gop',
    title: 'Đóng góp cá nhân',
    description: 'Khối lượng và chất lượng công việc đã làm',
    max_points: 4,
    scope: 'individual',
  },
];

async function createGroupAssignment(): Promise<{ id: number; code: string }> {
  const code = `AG${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const res = await as(USERS.lan, '/courses/INT3110/2026-1/assignments', {
    method: 'POST',
    json: {
      code,
      title: 'Bài assess nhóm e2e',
      kind: 'GROUP',
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
      rubric: GROUP_RUBRIC,
    },
  });
  expect(res.status).toBe(201);
  return { id: res.body.id as number, code };
}

/** Nhóm mới của lượt chạy này: an (trưởng), binh, chi — đăng ký vào bài tập vừa tạo. */
async function freshGroupFor(acode: string): Promise<void> {
  const res = await as(USERS.lan, `/courses/INT3110/2026-1/assignments/${acode}/groups`, {
    method: 'POST',
    json: {
      name: uniq('G'),
      topic: 'Hệ thống quản lý thư viện',
      leaderEmail: USERS.an,
      memberEmails: [USERS.an, USERS.binh, USERS.chi],
    },
  });
  expect(res.status).toBe(201);
}

// T10: nháp AI (bí danh SV1..n), hàng chờ duyệt, quyết mục, chốt điểm, chấm tay khi AI hỏng.
// Stack chạy bằng docker compose: test 5 dừng ai bằng `docker compose stop ai` rồi start lại.
// vitest chạy trong apps/api (npm -w apps/api) → gốc repo là ../..
const REPO_ROOT = resolve(process.cwd(), '../..');
const AI_HEALTH = 'http://localhost:8115/health';

const LONG_TEXT = (tag: string): string =>
  `Phân tích yêu cầu hệ thống quản lý thư viện. ${tag}. `.repeat(20); // > 200 ký tự

const INDIVIDUAL_RUBRIC = [
  {
    key: 'dung_yeu_cau',
    title: 'Đúng yêu cầu',
    description: 'Trả lời đủ các câu hỏi của đề, có ví dụ minh hoạ',
    max_points: 6,
    scope: 'individual',
  },
  {
    key: 'trinh_bay',
    title: 'Trình bày',
    description: 'Bố cục rõ, dẫn nguồn đầy đủ',
    max_points: 4,
    scope: 'individual',
  },
];

// Trạng thái dùng chung giữa các ca (vitest chạy tuần tự trong một file).
let groupSubmissionId = 0;
let memberIds: number[] = [];

/**
 * Stack chạy bằng docker trong WSL; vitest chạy trên node Windows nên gọi docker
 * qua wsl.exe. Chạy thẳng docker khi không ở Windows.
 */
function stopAiService(): void {
  if (process.platform === 'win32') {
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '$conn = Get-NetTCPConnection -LocalPort 8115 -State Listen -ErrorAction SilentlyContinue; if ($conn) { Stop-Process -Id $conn.OwningProcess -Force }',
      ],
      { cwd: REPO_ROOT, stdio: 'pipe' },
    );
    return;
  }
  execFileSync('docker', ['compose', 'stop', 'ai'], { cwd: REPO_ROOT, stdio: 'pipe' });
}

function startAiService(): void {
  if (process.platform === 'win32') {
    const repo = 'D:/personal-project/ticket-edu';
    const uvicorn = `${repo}/services/ai/.venv/Scripts/uvicorn.exe`;
    const cmd =
      `Invoke-CimMethod -ClassName Win32_Process -MethodName Create ` +
      `-Arguments @{ CommandLine = '"${uvicorn}" ai.main:app --app-dir services/ai ` +
      `--host 127.0.0.1 --port 8115'; CurrentDirectory = '${repo}' } | Out-Null`;
    execFileSync('powershell.exe', ['-NoProfile', '-Command', cmd], {
      cwd: REPO_ROOT,
      stdio: 'pipe',
    });
    return;
  }
  execFileSync('docker', ['compose', 'up', '-d', '--no-deps', 'ai'], {
    cwd: REPO_ROOT,
    stdio: 'pipe',
  });
}

const sleep = (ms: number): Promise<void> =>
  new Promise((done) => {
    setTimeout(done, ms);
  });

/**
 * Chờ ai dậy lại sau khi start (tối đa ~10 giây). Chỉ cần server phản hồi
 * (kể cả 503 vì reader DB trống) là coi như đã sống lại.
 */
async function waitForAiUp(): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await fetch(AI_HEALTH);
      return;
    } catch {
      // ai còn đang khởi động
    }
    await sleep(500);
  }
  throw new Error('ai không chạy lại sau docker compose start');
}

/** Bài tập cá nhân mới hoàn toàn cho mỗi lần chạy test (mã duy nhất, rubric 2 tiêu chí cá nhân). */
async function createIndividualAssignment(): Promise<number> {
  const code = `AS${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const res = await as(USERS.lan, '/courses/INT3110/2026-1/assignments', {
    method: 'POST',
    json: {
      code,
      title: 'Bài assess e2e',
      kind: 'INDIVIDUAL',
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
      rubric: INDIVIDUAL_RUBRIC,
    },
  });
  expect(res.status).toBe(201);
  return res.body.id as number;
}

async function submitIndividual(assignmentId: number, tag: string): Promise<number> {
  const res = await as(USERS.an, `/assignments/${assignmentId}/submissions`, {
    method: 'POST',
    json: { text: LONG_TEXT(tag) },
  });
  expect(res.status).toBe(201);
  return res.body.id as number;
}

/** giảng viên duyệt hết các mục bằng EDITED = điểm tối đa; trả tổng điểm cuối. */
async function decideAll(assessmentId: number): Promise<number> {
  const detail = await as(USERS.lan, `/assessments/${assessmentId}`);
  expect(detail.status).toBe(200);
  let total = 0;
  for (const item of detail.body.items as { id: number; maxPoints: number }[]) {
    const patch = await as(USERS.lan, `/assessment-items/${item.id}`, {
      method: 'PATCH',
      json: { decision: 'EDITED', finalPoints: item.maxPoints, teacherNote: 'duyệt tay' },
    });
    expect(patch.status).toBe(200);
    total += item.maxPoints;
  }
  return total;
}

async function finalize(assessmentId: number): Promise<unknown> {
  const res = await as(USERS.lan, `/assessments/${assessmentId}/finalize`, { method: 'POST' });
  expect(res.status).toBe(200);
  return res.body;
}

afterAll(() => {
  try {
    startAiService();
  } catch {
    // ai vốn không do docker quản lý (hoặc đang chạy): bỏ qua
  }
});

describe('assessments', () => {
  it('teacher drafts an individual submission, reviews every item and finalizes', async () => {
    const assignmentId = await createIndividualAssignment();
    const submissionId = await submitIndividual(assignmentId, uniq('ca nhan'));

    const draft = await as(USERS.lan, `/submissions/${submissionId}/assessments`, {
      method: 'POST',
    });
    expect(draft.status).toBe(201);
    expect(draft.body.status).toBe('DRAFT');
    expect(draft.body.itemCount).toBe(2);

    const latest = await as(USERS.lan, `/submissions/${submissionId}/assessment`);
    expect(latest.status).toBe(200);
    expect(latest.body).toMatchObject({ id: draft.body.id, status: 'DRAFT' });

    const detail = await as(USERS.lan, `/assessments/${draft.body.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.items).toHaveLength(2);
    expect(detail.body.items[0].member).toMatchObject({ ref: 'SV1' });

    const expectedTotal = await decideAll(draft.body.id);
    const final = await finalize(draft.body.id);
    expect(final).toMatchObject({ status: 'FINAL' });

    const grade = await as(USERS.an, `/submissions/${submissionId}/grade`);
    expect(grade.status).toBe(200);
    expect(grade.body.items).toHaveLength(2);
    expect(grade.body.totalPoints).toBe(expectedTotal);

    // Bài đã chốt: chạy nháp lại bị chặn.
    const again = await as(USERS.lan, `/submissions/${submissionId}/assessments`, {
      method: 'POST',
    });
    expect(again.status).toBe(422);
    expect(again.body.code).toBe('already_graded');
  });

  it('group submission drafts one item per member for individual criteria', async () => {
    const assignment = await createGroupAssignment();
    await freshGroupFor(assignment.code);

    const submit = await as(USERS.an, `/assignments/${assignment.id}/submissions`, {
      method: 'POST',
      json: { text: LONG_TEXT(uniq('nhom')) },
    });
    expect(submit.status).toBe(201);
    groupSubmissionId = submit.body.id as number;

    const draft = await as(USERS.lan, `/submissions/${groupSubmissionId}/assessments`, {
      method: 'POST',
    });
    expect(draft.status).toBe(201);

    const detail = await as(USERS.lan, `/assessments/${draft.body.id}`);
    expect(detail.status).toBe(200);
    const items = detail.body.items as {
      memberId: number | null;
      member: { userId: number; ref: string } | null;
    }[];
    const groupItems = items.filter((item) => item.memberId === null);
    const memberItems = items.filter((item) => item.memberId !== null);
    // phan_tich + thiet_ke là tiêu chí nhóm; dong_gop cá nhân cho 3 thành viên.
    expect(groupItems).toHaveLength(2);
    expect(memberItems).toHaveLength(3);
    memberIds = [...new Set(memberItems.map((item) => item.memberId!))].sort((a, b) => a - b);
    expect(memberIds).toHaveLength(3);
    expect(memberItems.map((item) => item.member?.userId)).toEqual(memberIds);

    await decideAll(draft.body.id);
    const final = await finalize(draft.body.id);
    expect(final).toMatchObject({ status: 'FINAL' });
  });

  it('finalize with pending items is 422 items_pending', async () => {
    const assignmentId = await createIndividualAssignment();
    const submissionId = await submitIndividual(assignmentId, uniq('cho duyet'));
    const manual = await as(USERS.lan, `/submissions/${submissionId}/assessments?manual=1`, {
      method: 'POST',
    });
    expect(manual.status).toBe(201);
    expect(manual.body.provider).toBe('manual');
    expect(manual.body.model).toBe('manual');
    expect(manual.body.itemCount).toBe(2);
    expect(manual.body.needsReviewCount).toBe(2);

    const blocked = await as(USERS.lan, `/assessments/${manual.body.id}/finalize`, {
      method: 'POST',
    });
    expect(blocked.status).toBe(422);
    expect(blocked.body.code).toBe('items_pending');
    expect(blocked.body.details.pending).toBe(2);

    await decideAll(manual.body.id);
    const final = await finalize(manual.body.id);
    expect(final).toMatchObject({ status: 'FINAL' });
  });

  it('student gets 403 on draft and sees only own grade', async () => {
    const draft = await as(USERS.an, `/submissions/${groupSubmissionId}/assessments`, {
      method: 'POST',
    });
    expect(draft.status).toBe(403);
    expect(draft.body.code).toBe('forbidden_role');

    const [anId, binhId, chiId] = memberIds;
    const binhs = await as(USERS.binh, `/submissions/${groupSubmissionId}/grade`);
    expect(binhs.status).toBe(200);
    const binhItemIds = binhs.body.items.map((item: { memberId: number | null }) => item.memberId);
    expect(binhItemIds).toContain(binhId);
    expect(binhItemIds).not.toContain(anId);
    expect(binhItemIds).not.toContain(chiId);
    for (const item of binhs.body.items) {
      // Sinh viên không bao giờ thấy điểm AI đề xuất hay độ tin cậy.
      expect(item).not.toHaveProperty('suggestedPoints');
      expect(item).not.toHaveProperty('confidence');
    }

    const chis = await as(USERS.chi, `/submissions/${groupSubmissionId}/grade`);
    expect(chis.status).toBe(200);
    const chiItemIds = chis.body.items.map((item: { memberId: number | null }) => item.memberId);
    expect(chiItemIds).toContain(chiId);
    expect(chiItemIds).not.toContain(binhId);

    // Giảng viên thấy đủ 5 mục (2 nhóm + 3 cá nhân).
    const teacher = await as(USERS.lan, `/submissions/${groupSubmissionId}/grade`);
    expect(teacher.status).toBe(200);
    expect(teacher.body.items).toHaveLength(5);
  });

  it('ai down is 503 service_unavailable and manual grading still works', async () => {
    stopAiService();
    try {
      const assignmentId = await createIndividualAssignment();
      const submissionId = await submitIndividual(assignmentId, uniq('ai hong'));

      const down = await as(USERS.lan, `/submissions/${submissionId}/assessments`, {
        method: 'POST',
      });
      expect(down.status).toBe(503);
      expect(down.body.code).toBe('service_unavailable');

      const manual = await as(USERS.lan, `/submissions/${submissionId}/assessments?manual=1`, {
        method: 'POST',
      });
      expect(manual.status).toBe(201);
      expect(manual.body.provider).toBe('manual');

      await decideAll(manual.body.id);
      const final = await finalize(manual.body.id);
      expect(final).toMatchObject({ status: 'FINAL' });
    } finally {
      // --no-deps: các service khác (postgres/migrate) có thể không có container.
      startAiService();
      await waitForAiUp();
    }
  });

  it('draft payload has no real names', async () => {
    const assignmentId = await createIndividualAssignment();
    const submissionId = await submitIndividual(
      assignmentId,
      'tác giả Lê Văn An liên hệ sv.an@uni.test, MSSV SV00123456',
    );
    const draft = await as(USERS.lan, `/submissions/${submissionId}/assessments`, {
      method: 'POST',
    });
    expect(draft.status).toBe(201);

    const detail = await as(USERS.lan, `/assessments/${draft.body.id}`);
    expect(detail.status).toBe(200);
    const rationales = (detail.body.items as { rationale: string }[])
      .map((item) => item.rationale)
      .join('\n');
    for (const leak of ['Lê Văn An', 'sv.an@uni.test', 'an@uni.test', 'SV00123456']) {
      expect(rationales).not.toContain(leak);
    }

    const audit = await as(USERS.admin, '/audit?limit=50');
    expect(audit.status).toBe(200);
    const drafted = (audit.body.items as { action: string; meta: unknown }[]).filter(
      (row) => row.action === 'assessment.drafted',
    );
    expect(drafted.length).toBeGreaterThan(0);
    const meta = JSON.stringify(drafted.map((row) => row.meta));
    expect(meta).not.toContain('sv.');
    expect(meta).not.toContain('Lê Văn An');
  });
});
