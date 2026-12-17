import { redirect } from 'next/navigation';
import { homeFor } from '@/lib/nav';
import { requireUser } from '@/lib/session';
import { EmptyState } from '@/ui';

/** Trang chủ: mỗi vai trò về trang đầu của mình; sinh viên ở lại '/' xem "Bài của tôi". */
export default async function HomePage() {
  const me = await requireUser();
  const home = homeFor(me.role);
  if (home !== '/') {
    redirect(home);
  }
  return <EmptyState title="Bài của tôi — danh sách bài tập sẽ hiển thị ở đây" />;
}
