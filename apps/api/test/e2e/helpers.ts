import { e2eEnv } from './env';

export const API = e2eEnv.API_BASE;

export type ApiResponse = { status: number; headers: Headers; body: any };

// Người dùng do seed tạo (T4). Mọi email là hư cấu, chỉ dùng được khi DEV_LOGIN=1.
export const USERS = {
  admin: 'admin@uni.test',
  senior: 'truongkhoa.cntt@uni.test',
  lan: 'gv.lan@uni.test', // giảng viên CNTT, dạy lớp của nhóm G1
  hung: 'gv.hung@uni.test', // giảng viên Kinh tế
  an: 'sv.an@uni.test', // nhóm trưởng G1
  binh: 'sv.binh@uni.test',
  chi: 'sv.chi@uni.test',
  dung: 'sv.dung@uni.test', // CNTT, không thuộc G1
  em: 'sv.em@uni.test', // Kinh tế
} as const;

const tokens = new Map<string, string>();

export async function api(path: string, init: RequestInit = {}): Promise<ApiResponse> {
  const res = await fetch(`${API}${path}`, init);
  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, headers: res.headers, body };
}

export async function login(email: string): Promise<string> {
  const cached = tokens.get(email);
  if (cached) {
    return cached;
  }
  const res = await api('/auth/dev-login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (res.status !== 200) {
    throw new Error(`login ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  tokens.set(email, res.body.token);
  return res.body.token;
}

export async function as(
  email: string,
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<ApiResponse> {
  const { json, headers, ...rest } = init;
  const h: Record<string, string> = {
    authorization: `Bearer ${await login(email)}`,
    ...(headers as Record<string, string>),
  };
  if (json !== undefined) {
    h['content-type'] = 'application/json';
  }
  return api(path, {
    ...rest,
    headers: h,
    body: json === undefined ? rest.body : JSON.stringify(json),
  });
}

export function uniq(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Tạo nhóm mới cho bài nhóm BTL (lớp INT3110 của gv.lan): an (trưởng), binh, chi. */
export async function freshGroup(): Promise<{ id: number; version: number }> {
  const res = await as(USERS.lan, '/courses/INT3110/2026-1/assignments/BTL/groups', {
    method: 'POST',
    json: {
      name: uniq('G'),
      topic: 'Hệ thống quản lý thư viện',
      leaderEmail: USERS.an,
      memberEmails: [USERS.an, USERS.binh, USERS.chi],
    },
  });
  if (res.status !== 201) {
    throw new Error(`group: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

// --- web (T13–T16): đọc HTML như người dùng đã đăng nhập ---
export const WEB = e2eEnv.WEB_BASE;
const SESSION_COOKIE = 'tfe_token'; // chép từ apps/web/src/lib/constants.ts (không import chéo)

export type WebPage = { status: number; html: string; location: string | null };

/** GET một trang web. `email = null` là khách chưa đăng nhập. Không tự đi theo chuyển hướng. */
export async function page(email: string | null, path: string): Promise<WebPage> {
  const headers: Record<string, string> = {};
  if (email) {
    headers.cookie = `${SESSION_COOKIE}=${await login(email)}`;
  }
  const res = await fetch(`${WEB}${path}`, { headers, redirect: 'manual' });
  return { status: res.status, html: await res.text(), location: res.headers.get('location') };
}
