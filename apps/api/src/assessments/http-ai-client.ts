import { Inject, Injectable } from '@nestjs/common';
import { APP_ENV } from '#src/config/config.module';
import type { Env } from '#src/config/env';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import {
  AI_TIMEOUT_MS,
  type AiClient,
  type DraftRequest,
  type DraftResponse,
} from '#src/assessments/ai-client';

/**
 * Gọi service ai qua HTTP nội bộ: token do env cấp, timeout AI_TIMEOUT_MS.
 * Mọi lỗi mạng / timeout / non-2xx đều thành service_unavailable — giảng viên còn đường chấm tay.
 */
@Injectable()
export class HttpAiClient implements AiClient {
  constructor(@Inject(APP_ENV) private readonly env: Env) {}

  async draft(body: DraftRequest): Promise<DraftResponse> {
    try {
      const res = await fetch(`${this.env.AI_BASE_URL}/assess/draft`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-internal-token': this.env.AI_INTERNAL_TOKEN,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new AppError(ErrorCode.SERVICE_UNAVAILABLE, { service: 'ai' });
      }
      return (await res.json()) as DraftResponse;
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      // Lỗi mạng, timeout, JSON hỏng: đều coi như AI đang không phục vụ được.
      throw new AppError(ErrorCode.SERVICE_UNAVAILABLE, { service: 'ai' });
    }
  }
}
