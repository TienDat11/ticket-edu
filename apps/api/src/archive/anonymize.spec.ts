import { describe, expect, it } from 'vitest';
import { anonymize } from './anonymize';

const PEOPLE = [
  { name: 'Nguyễn Văn An', alias: 'SV1' },
  { name: 'Trần Thị Bình', alias: 'SV2' },
];

describe('anonymize', () => {
  it('replaces full names, given names and case variants with aliases', () => {
    const out = anonymize(
      'Nguyễn Văn An viết phần 1, NGUYỄN VĂN AN sửa lỗi; Bình làm slide.',
      PEOPLE,
    );
    expect(out.text).toBe('SV1 viết phần 1, SV1 sửa lỗi; SV2 làm slide.');
    expect(out.replaced).toBe(3);
  });

  it('does not touch a given name inside a longer word', () => {
    expect(anonymize('Bình Dương và Anh văn', PEOPLE).text).toBe('SV2 Dương và Anh văn');
  });

  it('removes emails, student codes and phone numbers', () => {
    const out = anonymize('Liên hệ an.nv@uni.edu.vn, MSSV 2051234567, sđt 0912 345 678.', PEOPLE);
    expect(out.text).toBe('Liên hệ [email], MSSV [mã SV], sđt [số điện thoại].');
  });

  it('works on NFD input', () => {
    expect(anonymize('Trần Thị Bình'.normalize('NFD'), PEOPLE).text).toBe('SV2');
  });
});
