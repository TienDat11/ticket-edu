import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, homeFor, navFor } from '@/lib/nav';

describe('nav theo vai trò', () => {
  it('student sees only student items', () => {
    const items = navFor('STUDENT');
    expect(items.map((item) => item.href)).toEqual(['/']);
    expect(items.map((item) => item.label)).toEqual(['Bài của tôi']);
  });

  it('teacher home is /giang-vien', () => {
    expect(homeFor('TEACHER')).toBe('/giang-vien');
    expect(homeFor('SENIOR_TEACHER')).toBe('/giang-vien');
    expect(homeFor('STUDENT')).toBe('/');
    expect(homeFor('ADMIN')).toBe('/nhat-ky');
  });

  it('every nav href is unique', () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
