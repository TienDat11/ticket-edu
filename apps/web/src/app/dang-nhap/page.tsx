import type { Metadata } from 'next';
import { LoginForm } from '@/app/dang-nhap/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập — TicketFlow Edu' };

export default function LoginPage() {
  return (
    <section>
      <h1>Đăng nhập</h1>
      <LoginForm />
    </section>
  );
}
