'use client';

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
        <span className="brand">TicketFlow Edu</span>
      </header>
      <main className="authMain">
        <section className="card">
          <h1>Có lỗi khi tải trang.</h1>
          <Button variant="primary" onClick={reset}>
            Thử lại
          </Button>
        </section>
      </main>
    </>
  );
}
