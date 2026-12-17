import type { ReactNode } from 'react';
import s from '@/ui/ui.module.css';

type Props = { tone: 'error' | 'success' | 'info'; title?: string; children: ReactNode };

export function Alert({ tone, title, children }: Props) {
  const cls = `${s.alert} ${s[`alert_${tone}`]}`;
  return (
    <div className={cls} role="alert">
      {title && <strong>{title} </strong>}
      {children}
    </div>
  );
}
