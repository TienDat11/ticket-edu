import type { ReactNode } from 'react';
import '@/app/globals.css';

export const metadata = { title: 'TicketFlow Edu' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <header className="topbar">TicketFlow Edu</header>
        <main>{children}</main>
      </body>
    </html>
  );
}
