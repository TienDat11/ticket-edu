import { describe, expect, it } from 'vitest';
import { loadEnv } from '#src/config/env';

const valid = {
  DATABASE_URL: 'postgresql://u:p@db:5432/app',
  PORT: '3000',
  CORS_ORIGIN: 'a,b',
  AUTH_SECRET: 's'.repeat(32),
  AI_BASE_URL: 'http://ai:8000',
  AI_INTERNAL_TOKEN: 't'.repeat(16),
  DEV_LOGIN: '1',
};

describe('loadEnv', () => {
  it('parses numbers, lists and the DEV_LOGIN switch', () => {
    const env = loadEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.CORS_ORIGIN).toEqual(['a', 'b']);
    expect(env.DEV_LOGIN).toBe(true);
    expect(loadEnv({ ...valid, DEV_LOGIN: '0' }).DEV_LOGIN).toBe(false);
  });

  it('names every missing field', () => {
    expect(() => loadEnv({})).toThrow(
      'DATABASE_URL, PORT, CORS_ORIGIN, AUTH_SECRET, AI_BASE_URL, AI_INTERNAL_TOKEN, DEV_LOGIN',
    );
  });

  it('rejects a short AUTH_SECRET and a DEV_LOGIN that is not 0 or 1', () => {
    expect(() => loadEnv({ ...valid, AUTH_SECRET: 'short' })).toThrow('AUTH_SECRET');
    expect(() => loadEnv({ ...valid, DEV_LOGIN: 'yes' })).toThrow('DEV_LOGIN');
  });
});
