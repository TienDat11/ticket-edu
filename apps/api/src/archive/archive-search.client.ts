import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { APP_ENV } from '#src/config/config.module';
import type { Env } from '#src/config/env';

/**
 * Client gọi dịch vụ AI `/archive/search` (T8/T11). Chỉ mạng lỗi hoặc 5xx mới thành
 * service_unavailable; hình dạng đáp án cũng vậy — người dùng không thấy lỗi thô của AI.
 */

const REQUEST_TIMEOUT_MS = 30_000;
const AI_SERVICE = 'ai';

const HitSchema = z.object({
  archive_id: z.number(),
  chunk_id: z.string(),
  title: z.string(),
  course_code: z.string(),
  term: z.string(),
  score: z.number(),
  text: z.string(),
});

const SearchResponseSchema = z.object({
  index_sha256: z.string(),
  hits: z.array(HitSchema),
});

export type ArchiveHit = z.infer<typeof HitSchema>;
export type ArchiveSearchResult = z.infer<typeof SearchResponseSchema>;

@Injectable()
export class ArchiveSearchClient {
  constructor(@Inject(APP_ENV) private readonly env: Env) {}

  async search(query: string, departmentIds: number[], k: number): Promise<ArchiveSearchResult> {
    let payload: unknown;
    try {
      const res = await fetch(`${this.env.AI_BASE_URL}/archive/search`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-token': this.env.AI_INTERNAL_TOKEN,
        },
        body: JSON.stringify({ query, department_ids: departmentIds, mode: 'hybrid', k }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new AppError(ErrorCode.SERVICE_UNAVAILABLE, { service: AI_SERVICE });
      }
      payload = await res.json();
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(ErrorCode.SERVICE_UNAVAILABLE, { service: AI_SERVICE });
    }

    const parsed = SearchResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError(ErrorCode.SERVICE_UNAVAILABLE, { service: AI_SERVICE });
    }
    return parsed.data;
  }
}
