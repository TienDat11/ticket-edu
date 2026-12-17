import { describe, expect, it } from 'vitest';
import { evidenceHash } from './content-hash';

describe('evidenceHash', () => {
  it('ignores case, accents form, and whitespace runs but keeps the kind', () => {
    const a = evidenceHash('NOTE', 'Đã viết  phần\nĐặc tả use case');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(evidenceHash('NOTE', ' đã viết phần đặc tả USE CASE ')).toBe(a);
    expect(evidenceHash('NOTE', 'Đã viết phần Đặc tả use case'.normalize('NFD'))).toBe(a);
    expect(evidenceHash('FILE', 'Đã viết phần Đặc tả use case')).not.toBe(a);
  });

  it('keeps diacritics meaningful', () => {
    expect(evidenceHash('NOTE', 'bàn')).not.toBe(evidenceHash('NOTE', 'bán'));
  });

  it('hashes a LINK by its normalized URL', () => {
    expect(evidenceHash('LINK', 'https://Docs.Example.com/d/abc/?utm_source=x#h')).toBe(
      evidenceHash('LINK', 'https://docs.example.com/d/abc'),
    );
  });
});
