import { z } from 'zod';

// Mọi giá trị cấu hình đi qua đây. Code khác KHÔNG đọc process.env trực tiếp.
const EnvSchema = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().positive(),
  CORS_ORIGIN: z
    .string()
    .min(1)
    .transform((v) => v.split(',').map((s) => s.trim())),
  AUTH_SECRET: z.string().min(32),
  AI_BASE_URL: z.url(),
  AI_INTERNAL_TOKEN: z.string().min(16),
  DEV_LOGIN: z.enum(['0', '1']).transform((v) => v === '1'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Cấu hình thiếu hoặc sai: ${fields}. Xem .env.example.`);
  }
  return parsed.data;
}
