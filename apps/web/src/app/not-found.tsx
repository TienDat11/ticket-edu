import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <>
      <header className="topbar">
        <span className="brand">TicketFlow Edu</span>
      </header>
      <main className="authMain">
        <section className="card">
          <h1>Không tìm thấy trang này.</h1>
          <p className="muted">Đường dẫn có thể đã đổi hoặc không tồn tại.</p>
          <Link href="/" className="actionLink actionLinkPrimary">
            Về trang chính
          </Link>
        </section>
      </main>
    </>
  );
}
