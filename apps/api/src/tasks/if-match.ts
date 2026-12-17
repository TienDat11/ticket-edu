import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';

/**
 * `If-Match: <version>` là cách client nói "tôi đang sửa bản số N".
 * Thiếu header → 428 (client phải đọc lại trước); sai dạng → 400.
 * Việc so version thật với DB do service làm, vì chỉ ở đó mới biết bản hiện tại.
 */
export function requireIfMatch(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    throw new AppError(ErrorCode.PRECONDITION_REQUIRED);
  }
  // Chấp nhận cả dạng có nháy của ETag mạnh: `"3"`.
  const cleaned = raw.trim().replace(/^W\//u, '').replaceAll('"', '');
  const version = Number(cleaned);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, {
      fields: { 'If-Match': 'If-Match phải là số phiên bản nguyên dương.' },
    });
  }
  return version;
}
