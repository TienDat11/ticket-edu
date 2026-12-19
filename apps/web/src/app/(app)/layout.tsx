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
        <div className="topbarInner">
          <Link href={navFor(me.role)[0]?.href ?? '/'} className="brand">
            TicketFlow Edu
          </Link>
          <div className="topbarMeta">
            <span className="topbarUser">{me.displayName}</span>
            <span className="roleChip">{ROLE_LABEL[me.role]}</span>
            <form action={logoutAction}>
              <Button type="submit" variant="secondary">
                Đăng xuất
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="appShell">
        <nav aria-label="Điều hướng chính" className="sidenav">
          <p className="sidenavLabel">Học phần của bạn</p>
          <ul>
            {navFor(me.role).map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="navLink">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main className="mainContent">{children}</main>
      </div>
    </>
  );
}
