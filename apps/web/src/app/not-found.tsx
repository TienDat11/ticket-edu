import Link from 'next/link';

export default function NotFoundPage() {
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
        <section className="noticeMain">
          <h1>Không tìm thấy trang này.</h1>
          <p className="muted">Đường dẫn có thể đã đổi hoặc không tồn tại.</p>
          <div className="inlineActions">
            <Link href="/" className="actionLink actionLinkPrimary">
              Về trang chính
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
