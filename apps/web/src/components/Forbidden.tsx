import Link from 'next/link';
import { Alert, PageHeader } from '@/ui';
import { homeFor, type Role } from '@/lib/nav';

/** Trang tồn tại nhưng vai trò không được vào: nói rõ lý do và đường về trang của mình. */
export function Forbidden({ role }: { role: Role }) {
  return (
    <div className="pageStack">
      <PageHeader title="Không đủ quyền truy cập" />
      <Alert tone="error">Trang này không dành cho vai trò của bạn.</Alert>
      <div className="inlineActions">
        <Link href={homeFor(role)} className="actionLink actionLinkPrimary">
          Về trang của bạn
        </Link>
      </div>
    </div>
  );
}
