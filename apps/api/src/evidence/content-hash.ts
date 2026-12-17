import { createHash } from 'node:crypto';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';

/**
 * Dấu vân tay nội dung minh chứng, để hai người không ghi trùng một việc đã ghi.
 * Hàm thuần: cùng nội dung (khác hoa thường, khác dạng Unicode, khác khoảng trắng thừa) → cùng hash.
 * Giữ dấu tiếng Việt: "bàn" và "bán" là hai nội dung khác nhau.
 */

export type EvidenceKindValue = 'NOTE' | 'LINK' | 'FILE' | 'MEETING';

const HASH_ALGORITHM = 'sha256';
const WHITESPACE_RUN = /\s+/gu;
const TRAILING_SLASHES = /\/+$/u;
const UTM_PREFIX = 'utm_';
const HTTP_PROTOCOLS = new Set(['http:', 'https:']);

/** Tham số theo dõi không làm đổi nội dung người dùng đã dán. */
function dropTrackingParams(url: URL): void {
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith(UTM_PREFIX)) {
      url.searchParams.delete(key);
    }
  }
}

/**
 * LINK: chỉ tính phần định danh tài liệu — bỏ #hash, bỏ tham số utm_*, host chữ thường,
 * bỏ "/" cuối path. Nhờ vậy cùng một tài liệu dán hai kiểu vẫn là một minh chứng.
 */
export function normalizeEvidence(kind: EvidenceKindValue, body: string): string {
  if (kind !== 'LINK') {
    return body.normalize('NFC').toLowerCase().replace(WHITESPACE_RUN, ' ').trim();
  }

  let url: URL;
  try {
    url = new URL(body.trim());
  } catch {
    throw new AppError(ErrorCode.VALIDATION_ERROR, {
      fields: { body: 'Đường dẫn chưa hợp lệ.' },
    });
  }
  if (!HTTP_PROTOCOLS.has(url.protocol)) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, {
      fields: { body: 'Đường dẫn phải bắt đầu bằng http:// hoặc https://.' },
    });
  }

  dropTrackingParams(url);
  const path = url.pathname.replace(TRAILING_SLASHES, '') || '/';
  return `${url.protocol}//${url.hostname.toLowerCase()}${path}${url.search}`;
}

export function evidenceHash(kind: EvidenceKindValue, body: string): string {
  return createHash(HASH_ALGORITHM)
    .update(`${kind}\n${normalizeEvidence(kind, body)}`, 'utf8')
    .digest('hex');
}
