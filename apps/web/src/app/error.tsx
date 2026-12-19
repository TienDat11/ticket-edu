'use client';

import Link from 'next/link';
import { Button } from '@/ui';

/** Boundary lỗi toàn khung: luôn cho người dùng thử lại thay vì thấy trang trắng. */
export default function ErrorPage({
  error: _error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <header className="topbar">
        <div className="topbarInner">
          <Link href="/" className="brand">
            TicketFlow Edu
          </Link>
        </div>
      </header>
      <main className="authMain">
        <section className="card">
          <h1>Có lỗi khi tải trang.</h1>
          <p className="muted">Thử lại một lần nữa; nếu vẫn lỗi, đăng xuất rồi đăng nhập lại.</p>
          <div className="inlineActions">
            <Button type="button" variant="primary" onClick={reset}>
              Thử lại
            </Button>
            <Link href="/dang-nhap" className="actionLink">
              Về trang đăng nhập
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
