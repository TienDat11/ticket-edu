import { test as base, expect, type APIRequestContext } from '@playwright/test';
import { z } from 'zod';

// playwright.config.ts đã nạp .env gốc vào process.env; tiến trình chạy test thừa hưởng.
const env = z.object({ API_BASE: z.url(), WEB_BASE: z.url() }).parse(process.env);

// Chép từ apps/web/src/lib/constants.ts (e2e không import từ src).
const SESSION_COOKIE = 'tfe_token';

/** Người dùng do seed tạo (T4). Lớp INT3110/2026-1 của gv.lan có an, binh, chi đăng ký. */
export const USERS = {
  lan: 'gv.lan@uni.test',
  an: 'sv.an@uni.test',
  binh: 'sv.binh@uni.test',
  chi: 'sv.chi@uni.test',
} as const;

const COURSE_PATH = '/courses/INT3110/2026-1';
const DUE_IN_MS = 7 * 24 * 60 * 60 * 1000;
const RUBRIC = [
  {
    key: 'dung_yeu_cau',
    title: 'Đúng yêu cầu',
    description: 'Trả lời đủ các câu hỏi của đề',
    max_points: 10,
    scope: 'individual',
  },
];

export type AssignmentKind = 'INDIVIDUAL' | 'GROUP';
export type CreatedAssignment = { id: number; code: string };
export type Versioned = { id: number; version: number };
type SignedIn = { token: string; displayName: string };

/**
 * Tạo dữ liệu qua API (nhanh, chắc chắn); test chỉ thao tác giao diện ở bước đang kiểm.
 * Mỗi test tạo bài tập riêng, nên 2 project desktop/mobile chạy song song không giẫm lên nhau.
 */
export class EduApi {
  private readonly sessions = new Map<string, SignedIn>();

  constructor(private readonly request: APIRequestContext) {}

  async signIn(email: string): Promise<SignedIn> {
    const cached = this.sessions.get(email);
    if (cached !== undefined) {
      return cached;
    }
    const res = await this.request.post('/auth/dev-login', { data: { email } });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { token: string; user: { displayName: string } };
    const session = { token: body.token, displayName: body.user.displayName };
    this.sessions.set(email, session);
    return session;
  }

  async createAssignment(kind: AssignmentKind): Promise<CreatedAssignment> {
    const code = uniqueCode('E2E');
    const res = await this.request.post(`${COURSE_PATH}/assignments`, {
      headers: await this.auth(USERS.lan),
      data: {
        code,
        title: `Bài thử ${code}`,
        kind,
        dueAt: new Date(Date.now() + DUE_IN_MS).toISOString(),
        rubric: RUBRIC,
      },
    });
    expect(res.status()).toBe(201);
    const body = (await res.json()) as { id: number };
    return { id: body.id, code };
  }

  /** Nhóm của bài nhóm: an là nhóm trưởng, binh và chi là thành viên. */
  async createGroup(assignment: CreatedAssignment): Promise<Versioned> {
    const res = await this.request.post(`${COURSE_PATH}/assignments/${assignment.code}/groups`, {
      headers: await this.auth(USERS.lan),
      data: {
        name: uniqueCode('G'),
        topic: 'Hệ thống quản lý thư viện',
        leaderEmail: USERS.an,
        memberEmails: [USERS.an, USERS.binh, USERS.chi],
      },
    });
    expect(res.status()).toBe(201);
    return (await res.json()) as Versioned;
  }

  /** Nộp lần đầu khi không có version; nộp lại thì gửi If-Match. */
  async submit(
    email: string,
    assignmentId: number,
    text: string,
    version?: number,
  ): Promise<Versioned> {
    const ifMatch: Record<string, string> =
      version === undefined ? {} : { 'if-match': String(version) };
    const res = await this.request.post(`/assignments/${assignmentId}/submissions`, {
      headers: { ...(await this.auth(email)), ...ifMatch },
      data: { text },
    });
    expect([200, 201]).toContain(res.status());
    return (await res.json()) as Versioned;
  }

  async addEvidence(email: string, groupId: number, body: string): Promise<void> {
    const res = await this.request.post(`/groups/${groupId}/evidence`, {
      headers: await this.auth(email),
      data: { kind: 'NOTE', body },
    });
    expect(res.status()).toBe(201);
  }

  private async auth(email: string): Promise<Record<string, string>> {
    return { authorization: `Bearer ${(await this.signIn(email)).token}` };
  }
}

type Fixtures = { api: EduApi; signInAs: (email: string) => Promise<SignedIn> };

export const test = base.extend<Fixtures>({
  // Tham số thứ hai đặt tên provide (không phải use) để luật react-hooks không nhầm là hook.
  api: async ({ playwright }, provide) => {
    const request = await playwright.request.newContext({ baseURL: env.API_BASE });
    await provide(new EduApi(request));
    await request.dispose();
  },
  // Đăng nhập bằng cookie phiên (đường đăng nhập qua form có test riêng ở journeys.spec.ts).
  signInAs: async ({ api, context }, provide) => {
    await provide(async (email) => {
      const session = await api.signIn(email);
      await context.addCookies([{ name: SESSION_COOKIE, value: session.token, url: env.WEB_BASE }]);
      return session;
    });
  },
});

export { expect };

/** Mã không trùng giữa các lần chạy và giữa 2 project; ≤ 20 ký tự như cột assignments.code. */
export function uniqueCode(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

/** Bài làm đủ 200 ký tự tối thiểu, mỗi lần gọi một nội dung khác (nộp lại phải khác bản cũ). */
export function essay(topic: string): string {
  const sentence = `Bài làm về ${topic}, phân tích yêu cầu và giải thích lựa chọn thiết kế. `;
  return `${sentence.repeat(5)}Mã lần nộp ${uniqueCode('V')}.`;
}
