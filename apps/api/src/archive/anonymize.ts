/**
 * Ẩn danh văn bản trước khi đưa bài vào kho dùng chung. Hàm thuần.
 *
 * Thay tên đầy đủ và tên gọi của từng người bằng bí danh; xoá email, mã sinh viên, số điện thoại.
 * Giới hạn đã biết: tên riêng trùng địa danh ("Bình Dương") vẫn bị thay, nên công bố luôn qua
 * bước xem trước của giảng viên (T11).
 */

export type Person = { name: string; alias: string };

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu;
// Chỉ thay phần số, giữ nhãn người viết đã gõ: "MSSV 2051234567" → "MSSV [mã SV]".
const STUDENT_CODE = /(\b(?:MSSV|MSV|mã SV)\s*[:.]?\s*)([A-Za-z0-9]{6,12})\b/gu;
// Mã sinh viên viết rời, 8–10 chữ số, không nằm trong số dài hơn (vd không cắt "20512345671").
const BARE_STUDENT_CODE = /(?<!\d)\d{8,10}(?!\d)/gu;
const PHONE = /(?:\+84|0)\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/gu;
const GIVEN_LAST_WORD = /\s+/u;

const EMAIL_TOKEN = '[email]';
const STUDENT_CODE_TOKEN = '[mã SV]';
const PHONE_TOKEN = '[số điện thoại]';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Ranh giới từ theo Unicode để "Bình" không thay vào giữa "Bình Dương"... trừ khi đứng riêng. */
function namePattern(name: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'giu');
}

function givenName(name: string): string | null {
  const parts = name.trim().split(GIVEN_LAST_WORD);
  const last = parts.at(-1);
  return last === undefined || last === name.trim() ? null : last;
}

export function anonymize(
  text: string,
  people: readonly Person[],
): { text: string; replaced: number } {
  // NFD → NFC để tên trong văn bản khớp tên trong danh sách dù người viết gõ kiểu nào.
  let out = text.normalize('NFC');
  let replaced = 0;

  for (const person of people) {
    // Tên đầy đủ trước, tên gọi sau: nếu làm ngược, "Nguyễn Văn An" sẽ bị cắt thành "Nguyễn Văn SV1".
    for (const candidate of [person.name, givenName(person.name)]) {
      if (candidate === null) {
        continue;
      }
      out = out.replace(namePattern(candidate), () => {
        replaced += 1;
        return person.alias;
      });
    }
  }

  out = out.replace(EMAIL, EMAIL_TOKEN);
  out = out.replace(STUDENT_CODE, `$1${STUDENT_CODE_TOKEN}`);
  out = out.replace(PHONE, PHONE_TOKEN);
  // Số rời chạy sau số điện thoại để số điện thoại 10 chữ số không bị hiểu thành mã sinh viên.
  out = out.replace(BARE_STUDENT_CODE, STUDENT_CODE_TOKEN);
  return { text: out, replaced };
}
