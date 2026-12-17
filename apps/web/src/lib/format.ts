// Định dạng hiển thị dùng chung. Không tự ghép chuỗi ngày/số ở component.
export const APP_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const LOCALE = 'vi-VN';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const dateTime = new Intl.DateTimeFormat(LOCALE, {
  timeZone: APP_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "14/12/2026 23:30" (giờ Việt Nam). Ghép từ từng phần vì Intl vi-VN đặt giờ trước ngày. */
export function formatDateTime(iso: string): string {
  const part = Object.fromEntries(
    dateTime.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${part.day}/${part.month}/${part.year} ${part.hour}:${part.minute}`;
}

export function formatNumber(n: number, fractionDigits?: number): string {
  const options =
    fractionDigits === undefined
      ? undefined
      : { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits };
  return new Intl.NumberFormat(LOCALE, options).format(n);
}

/** "7,5/10". Điểm làm tròn 2 chữ số, dấu phẩy thập phân kiểu Việt. */
export function formatPoints(points: number, max: number): string {
  const fmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
  return `${fmt.format(points)}/${fmt.format(max)}`;
}

export type DueTone = 'ok' | 'soon' | 'late';

/** Hạn nộp nói bằng lời: "Còn 3 ngày", "Còn 5 giờ" (dưới 24 giờ là `soon`), "Quá hạn 2 giờ". */
export function dueLabel(dueIso: string, now: Date): { text: string; tone: DueTone } {
  const diff = new Date(dueIso).getTime() - now.getTime();
  const abs = Math.abs(diff);
  const amount =
    abs >= DAY_MS
      ? `${Math.floor(abs / DAY_MS)} ngày`
      : `${Math.max(1, Math.floor(abs / HOUR_MS))} giờ`;
  if (diff < 0) {
    return { text: `Quá hạn ${amount}`, tone: 'late' };
  }
  return { text: `Còn ${amount}`, tone: diff < DAY_MS ? 'soon' : 'ok' };
}
