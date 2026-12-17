import type { Metadata } from 'next';
import { LoginForm } from '@/app/dang-nhap/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập — TicketFlow Edu' };

export default function LoginPage() {
  return (
    <>
      <header className="topbar">
        <span className="brand">TicketFlow Edu</span>
      </header>
      <main className="authMain">
        <section className="card">
          <h1>Đăng nhập</h1>
          <p className="muted">Dùng email trường đã cấp để vào hệ thống học tập.</p>
          <LoginForm />
        </section>
      </main>
    </>
  );
}
