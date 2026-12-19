'use client';

import { Children, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Button as AstryxButton } from '@astryxdesign/core/Button';

type Variant = 'primary' | 'secondary' | 'danger';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  variant?: Variant;
  /** Đang gửi: khoá nút và đổi chữ để người dùng không bấm hai lần. */
  busy?: boolean;
  busyLabel?: string;
  children?: ReactNode;
};

const VARIANT: Record<Variant, 'primary' | 'secondary' | 'destructive'> = {
  primary: 'primary',
  secondary: 'secondary',
  danger: 'destructive',
};

/** Chữ của nút, gộp các mảnh chuỗi và bỏ khoảng trắng thừa của JSX. */
function textOf(node: ReactNode): string | null {
  const text = Children.toArray(node)
    .filter((child) => typeof child === 'string' || typeof child === 'number')
    .join('')
    .replace(/\s+/gu, ' ')
    .trim();
  return text === '' ? null : text;
}

/**
 * Nút của ứng dụng. Bọc Button của astryx (đã có vòng focus, trạng thái bận và
 * bề mặt theo token) nhưng giữ nguyên hợp đồng cũ: `variant`, `busy`, `busyLabel`,
 * `type`, `disabled` — các trang nghiệp vụ không phải sửa.
 *
 * Chữ trên nút chính là tên tiếp cận của nút. Nút chỉ có hình thì truyền
 * `aria-label`; không có cả hai thì tên dự phòng là "Thao tác".
 */
export function Button({
  variant = 'secondary',
  busy = false,
  busyLabel = 'Đang xử lý…',
  children,
  disabled,
  type = 'submit',
  ...rest
}: Props) {
  const visible = busy ? busyLabel : children;
  const label = textOf(visible) ?? rest['aria-label'] ?? (busy ? busyLabel : 'Thao tác');

  return (
    <AstryxButton
      {...rest}
      type={type}
      label={label}
      variant={VARIANT[variant]}
      isDisabled={disabled === true}
      isLoading={busy}
    />
  );
}
