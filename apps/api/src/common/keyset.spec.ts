import { describe, expect, it } from 'vitest';
import { AppError } from '#src/common/app-error';
import {
  decodeCursor,
  decodeIdCursor,
  encodeCursor,
  LIST_LIMIT_DEFAULT,
  ListQuerySchema,
  pageById,
  pageOf,
} from '#src/common/keyset';

const SAMPLE = { at: new Date('2026-12-15T03:04:05.678Z'), id: 42 };

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (err) {
    return err instanceof AppError ? err.code : 'not_app_error';
  }
  return 'no_error';
}

describe('keyset cursor', () => {
  it('round-trips the timestamp to the millisecond and the id', () => {
    expect(decodeCursor(encodeCursor(SAMPLE))).toEqual(SAMPLE);
  });

  it('is url safe', () => {
    expect(encodeCursor(SAMPLE)).toMatch(/^[A-Za-z0-9_-]+$/u);
  });

  it.each([
    ['empty', ''],
    ['not base64 json', 'khong-phai-con-tro'],
    ['wrong shape', Buffer.from('{"a":1}').toString('base64url')],
    ['bad date', Buffer.from('["hom qua",1]').toString('base64url')],
    ['id not positive', Buffer.from('["2026-12-15T00:00:00.000Z",0]').toString('base64url')],
    ['too long', 'a'.repeat(201)],
  ])('rejects %s with validation_error', (_name, raw) => {
    expect(codeOf(() => decodeCursor(raw))).toBe('validation_error');
  });

  it('accepts a decimal id cursor and rejects anything else', () => {
    expect(decodeIdCursor('9007199254740993')).toBe(9_007_199_254_740_993n);
    expect(codeOf(() => decodeIdCursor('0'))).toBe('validation_error');
    expect(codeOf(() => decodeIdCursor('12abc'))).toBe('validation_error');
  });
});

describe('pageOf and pageById', () => {
  const rows = [1, 2, 3].map((id) => ({ id, at: new Date(Date.UTC(2026, 11, id)) }));

  it('returns no next cursor when the extra row is absent', () => {
    expect(pageOf(rows, 3, (row) => row)).toEqual({ items: rows, nextCursor: null });
  });

  it('drops the extra row and points the cursor at the last kept row', () => {
    const page = pageOf(rows, 2, (row) => row);
    expect(page.items.map((row) => row.id)).toEqual([1, 2]);
    expect(page.nextCursor).toBe(encodeCursor({ at: new Date(Date.UTC(2026, 11, 2)), id: 2 }));
  });

  it('uses the last kept id as the id cursor', () => {
    const page = pageById([{ id: 30n }, { id: 20n }, { id: 10n }], 2);
    expect(page.nextCursor).toBe('20');
  });
});

describe('ListQuerySchema', () => {
  it('defaults the limit and coerces numbers from the query string', () => {
    expect(ListQuerySchema.parse({})).toEqual({ limit: LIST_LIMIT_DEFAULT });
    expect(ListQuerySchema.parse({ limit: '5' }).limit).toBe(5);
  });

  it('rejects a limit above the maximum', () => {
    expect(ListQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
  });
});
