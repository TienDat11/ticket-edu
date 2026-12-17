import type { ButtonHTMLAttributes } from 'react';
import s from '@/ui/ui.module.css';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger';
  /** Đang gửi: khoá nút và đổi chữ để người dùng không bấm hai lần. */
  busy?: boolean;
  busyLabel?: string;
};

export function Button({
  variant = 'secondary',
  busy = false,
  busyLabel = 'Đang xử lý…',
  children,
  disabled,
  ...rest
}: Props) {
  const cls = [
    s.button,
    variant === 'primary' ? s.primary : '',
    variant === 'danger' ? s.danger : '',
  ].join(' ');
  return (
    <button {...rest} className={cls} disabled={disabled || busy} aria-busy={busy}>
      {busy ? busyLabel : children}
    </button>
  );
}
