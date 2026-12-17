import { describe, expect, it } from 'vitest';
import { signToken, verifyToken } from './token';

const SECRET = 'x'.repeat(32);
const NOW = 1_800_000_000;

describe('HMAC dev token', () => {
  it('round-trips the user id before expiry', () => {
    const t = signToken(42, SECRET, NOW + 3600);
    expect(t).toMatch(/^v1\.42\.\d+\.[A-Za-z0-9_-]{43}$/);
    expect(verifyToken(t, SECRET, NOW)).toEqual({ ok: true, userId: 42 });
  });

  it('rejects expired, tampered, wrong-secret and malformed tokens', () => {
    const t = signToken(42, SECRET, NOW + 10);
    expect(verifyToken(t, SECRET, NOW + 10)).toEqual({
      ok: false,
      reason: 'expired',
    });
    expect(verifyToken(t.replace('v1.42.', 'v1.43.'), SECRET, NOW)).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
    expect(verifyToken(t, 'y'.repeat(32), NOW)).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
    for (const bad of ['', 'v1.42', 'v2.42.1.abc', 'v1.x.1.abc']) {
      expect(verifyToken(bad, SECRET, NOW)).toEqual({
        ok: false,
        reason: 'malformed',
      });
    }
  });

  it('refuses a short secret', () => {
    expect(() => signToken(1, 'short', NOW)).toThrow('AUTH_SECRET must be at least 32 chars');
  });
});
