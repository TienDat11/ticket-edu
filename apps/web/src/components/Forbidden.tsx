import Link from 'next/link';
import { Alert } from '@/ui';
import { homeFor, type Role } from '@/lib/nav';

/** Trang tồn tại nhưng vai trò không được vào: nói rõ lý do và đường về trang của mình. */
export function Forbidden({ role }: { role: Role }) {
  return (
    <section>
      <Alert tone="error">Trang này không dành cho vai trò của bạn.</Alert>
      <Link href={homeFor(role)}>Về trang của bạn</Link>
    </section>
  );
}
