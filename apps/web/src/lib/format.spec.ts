import { describe, expect, it } from 'vitest';
import { dueLabel, formatDateTime, formatNumber, formatPoints } from '@/lib/format';

const now = new Date('2026-12-14T03:00:00Z'); // 10:00 giờ Việt Nam

describe('format', () => {
  it('shows date and time in Vietnam time as dd/mm/yyyy HH:mm', () => {
    expect(formatDateTime('2026-12-14T16:30:00Z')).toBe('14/12/2026 23:30');
  });

  it('shows points with a Vietnamese decimal comma', () => {
    expect(formatPoints(7.5, 10)).toBe('7,5/10');
    expect(formatPoints(8, 10)).toBe('8/10');
    expect(formatNumber(0.4, 2)).toBe('0,40');
  });

  it('says how long is left or how late it is', () => {
    expect(dueLabel('2026-12-17T03:00:00Z', now)).toEqual({ text: 'Còn 3 ngày', tone: 'ok' });
    expect(dueLabel('2026-12-14T08:30:00Z', now)).toEqual({ text: 'Còn 5 giờ', tone: 'soon' });
    expect(dueLabel('2026-12-14T02:59:00Z', now)).toEqual({ text: 'Quá hạn 1 giờ', tone: 'late' });
    expect(dueLabel('2026-12-12T01:00:00Z', now)).toEqual({ text: 'Quá hạn 2 ngày', tone: 'late' });
  });
});
