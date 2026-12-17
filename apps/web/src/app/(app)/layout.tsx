import type { ReactNode } from 'react';
import Link from 'next/link';
import { ROLE_LABEL } from '@/lib/constants';
import { navFor } from '@/lib/nav';
import { requireUser } from '@/lib/session';
import { logoutAction } from '@/app/(app)/actions';
import { Button } from '@/ui';

/** Khung ứng dụng đã đăng nhập: thanh tiêu đề có tên + vai trò + đăng xuất, và nav theo vai trò. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireUser();
  return (
    <>
      <header className="topbar">
        <span>TicketFlow Edu</span>
        <span>{me.displayName}</span>
        <span>{ROLE_LABEL[me.role]}</span>
        <form action={logoutAction}>
          <Button type="submit">Đăng xuất</Button>
        </form>
      </header>
      <nav aria-label="Điều hướng chính">
        <ul>
          {navFor(me.role).map((item) => (
            <li key={item.href}>
              <Link href={item.href}>{item.label}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </>
  );
}
