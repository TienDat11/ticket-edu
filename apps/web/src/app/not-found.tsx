import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <section>
      <h1>Không tìm thấy trang này.</h1>
      <Link href="/">Về trang chính</Link>
    </section>
  );
}
