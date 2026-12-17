import { apiBase } from '@/lib/env';

export type ErrorBody = { code: string; message: string; details?: Record<string, unknown> };

/** Lỗi đã chuẩn hoá: component chỉ đọc `message` (tiếng Việt) và `fields` (lỗi theo ô). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const NETWORK_MESSAGE = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';

// init.headers có thể là Headers, mảng cặp hoặc object: gom qua Headers, không spread.
function withJsonHeaders(init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return headers;
}

function toApiError(status: number, body: unknown): ApiError {
  const err = (body ?? {}) as Partial<ErrorBody>;
  const details = err.details ?? {};
  const fields = (details.fields ?? {}) as Record<string, string>;
  return new ApiError(
    status,
    err.code ?? 'internal_error',
    err.message ?? 'Có lỗi xảy ra.',
    fields,
    details,
  );
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, { ...init, headers: withJsonHeaders(init) });
  } catch {
    throw new ApiError(0, 'network_error', NETWORK_MESSAGE);
  }
  const text = await res.text();
  const body: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw toApiError(res.status, body);
  }
  return body as T;
}
