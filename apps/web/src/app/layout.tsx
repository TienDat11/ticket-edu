import type { ReactNode } from 'react';
import { Be_Vietnam_Pro, Literata } from 'next/font/google';
import '@/theme/husc.css';
import '@/app/globals.css';
import { Providers } from '@/theme/Providers';

// Literata: mặt chữ serif có bộ dấu tiếng Việt đầy đủ, dùng cho tiêu đề.
const literata = Literata({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-literata',
  display: 'swap',
});

// Be Vietnam Pro: mặt chữ sans do người Việt thiết kế, dùng cho thân bài và nhãn.
const beVietnam = Be_Vietnam_Pro({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam',
  display: 'swap',
});

export const metadata = {
  title: 'TicketFlow Edu',
  description:
    'Quản lý bài tập học phần: chia việc nhóm, minh chứng xác nhận chéo, chấm và kho bài.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" data-theme="light" className={`${literata.variable} ${beVietnam.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
