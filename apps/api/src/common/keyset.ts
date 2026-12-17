import { z } from 'zod';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';

/**
 * Phân trang keyset dùng chung (không OFFSET): con trỏ là vị trí của dòng cuối trang trước
 * theo đúng thứ tự sắp xếp của câu truy vấn. Client chỉ nhận chuỗi mờ và gửi lại, không tự ghép.
 */
export type KeysetCursor = { at: Date; id: number };
export type Page<T> = { items: T[]; nextCursor: string | null };

export const LIST_LIMIT_DEFAULT = 20;
export const LIST_LIMIT_MAX = 50;
const CURSOR_MAX_LENGTH = 200;
const ID_CURSOR_PATTERN = /^[1-9]\d{0,18}$/u;
const INVALID_CURSOR = { fields: { cursor: 'Đường dẫn trang không hợp lệ.' } };

/** Query string `?limit=&cursor=` của mọi route danh sách. Sai dạng → 400 validation_error. */
export const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(LIST_LIMIT_MAX).default(LIST_LIMIT_DEFAULT),
  cursor: z.string().min(1).max(CURSOR_MAX_LENGTH).optional(),
});
export type ListQuery = z.infer<typeof ListQuerySchema>;

function invalidCursor(): AppError {
  return new AppError(ErrorCode.VALIDATION_ERROR, INVALID_CURSOR);
}

export function encodeCursor(cursor: KeysetCursor): string {
  return Buffer.from(JSON.stringify([cursor.at.toISOString(), cursor.id])).toString('base64url');
}

export function decodeCursor(raw: string): KeysetCursor {
  if (raw.length === 0 || raw.length > CURSOR_MAX_LENGTH) {
    throw invalidCursor();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw invalidCursor();
  }
  if (!Array.isArray(parsed) || parsed.length !== 2) {
    throw invalidCursor();
  }
  const [iso, id] = parsed as [unknown, unknown];
  const at = typeof iso === 'string' ? new Date(iso) : new Date(Number.NaN);
  if (Number.isNaN(at.getTime()) || !Number.isSafeInteger(id) || (id as number) < 1) {
    throw invalidCursor();
  }
  return { at, id: id as number };
}

/** Con trỏ chỉ theo id (bảng chỉ thêm như audit_log, id là BigInt): chuỗi số thập phân. */
export function decodeIdCursor(raw: string): bigint {
  if (!ID_CURSOR_PATTERN.test(raw)) {
    throw invalidCursor();
  }
  return BigInt(raw);
}

/** Câu truy vấn lấy dư 1 dòng (take = limit + 1); hàm này cắt dòng dư và tạo con trỏ trang sau. */
export function pageOf<T>(
  rows: readonly T[],
  limit: number,
  positionOf: (row: T) => KeysetCursor,
): Page<T> {
  if (rows.length <= limit) {
    return { items: [...rows], nextCursor: null };
  }
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: last === undefined ? null : encodeCursor(positionOf(last)) };
}

/** Như pageOf nhưng con trỏ là id (thứ tự id giảm dần). */
export function pageById<T extends { id: bigint }>(rows: readonly T[], limit: number): Page<T> {
  if (rows.length <= limit) {
    return { items: [...rows], nextCursor: null };
  }
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: last === undefined ? null : last.id.toString() };
}
