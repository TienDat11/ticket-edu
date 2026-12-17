import { z } from 'zod';

// Biến NEXT_PUBLIC_* được Next nhúng lúc build, nên phải viết tên đầy đủ (không dùng process.env[key]).
// API_INTERNAL_URL chỉ có ở server (trong docker là http://api:3000); trình duyệt luôn dùng URL public.
export const webEnv = z
  .object({ NEXT_PUBLIC_API_URL: z.url(), API_INTERNAL_URL: z.url().optional() })
  .parse({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    API_INTERNAL_URL: process.env.API_INTERNAL_URL || undefined,
  });

/** Gốc URL api đúng cho nơi code đang chạy (server component hay trình duyệt). */
export function apiBase(): string {
  const onServer = typeof window === 'undefined';
  return onServer
    ? (webEnv.API_INTERNAL_URL ?? webEnv.NEXT_PUBLIC_API_URL)
    : webEnv.NEXT_PUBLIC_API_URL;
}
