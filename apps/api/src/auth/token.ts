import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Token HMAC dùng cho đăng nhập thử ở máy dev. Hàm thuần: không Nest, không DB, không network.
 * Dạng: `v1.<userId>.<expEpochSec>.<sigBase64Url>`
 * `sig = base64url(HMAC-SHA256(secret, "v1.<userId>.<expEpochSec>"))`
 */

export const TOKEN_TTL_S = 8 * 3600;

const MIN_SECRET_CHARS = 32;
const SIG_ALGORITHM = 'sha256';
const PREFIX = 'v1';
const PARTS = 4;

export type VerifyReason = 'malformed' | 'bad_signature' | 'expired';
export type VerifyResult = { ok: true; userId: number } | { ok: false; reason: VerifyReason };

function sign(payload: string, secret: string): string {
  return createHmac(SIG_ALGORITHM, secret).update(payload).digest('base64url');
}

function assertSecret(secret: string): void {
  if (secret.length < MIN_SECRET_CHARS) {
    throw new Error(`AUTH_SECRET must be at least ${MIN_SECRET_CHARS} chars`);
  }
}

/** So chữ ký theo thời gian hằng để không lộ thông tin qua thời gian phản hồi. */
function signatureMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  // timingSafeEqual ném lỗi khi hai buffer khác độ dài, nên so độ dài trước.
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signToken(userId: number, secret: string, expEpochSec: number): string {
  assertSecret(secret);
  const payload = `${PREFIX}.${userId}.${expEpochSec}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** Tách token thành các phần và kiểm tra hình dạng; sai định dạng v1.<userId>.<exp>.<sig> thì null. */
function parseToken(token: string): { rawId: string; rawExp: string; signature: string } | null {
  const parts = token.split('.');
  if (parts.length !== PARTS || parts[0] !== PREFIX) {
    return null;
  }
  const rawId = parts[1] ?? '';
  const rawExp = parts[2] ?? '';
  const signature = parts[3] ?? '';
  if (rawId === '' || rawExp === '' || signature === '') {
    return null;
  }
  return { rawId, rawExp, signature };
}

export function verifyToken(token: string, secret: string, nowEpochSec: number): VerifyResult {
  assertSecret(secret);
  const parsed = parseToken(token);
  if (parsed === null) {
    return { ok: false, reason: 'malformed' };
  }
  const { rawId, rawExp, signature } = parsed;

  const userId = Number(rawId);
  const exp = Number(rawExp);
  if (!Number.isSafeInteger(userId) || userId < 1 || !Number.isSafeInteger(exp)) {
    return { ok: false, reason: 'malformed' };
  }

  const expected = sign(`${PREFIX}.${rawId}.${rawExp}`, secret);
  if (!signatureMatches(signature, expected)) {
    return { ok: false, reason: 'bad_signature' };
  }
  if (exp <= nowEpochSec) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, userId };
}
