import type { ReactNode } from 'react';
import s from '@/ui/ui.module.css';

/** Màn trống luôn nói "chưa có gì" VÀ việc tiếp theo nên làm. */
export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <p>{title}</p>
      {action}
    </div>
  );
}
