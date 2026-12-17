'use client';

import type { SelectHTMLAttributes } from 'react';
import { FieldFrame } from '@/ui/FieldFrame';
import s from '@/ui/ui.module.css';

export type SelectOption = { value: string; label: string };

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: readonly SelectOption[];
  hint?: string;
  error?: string;
};

/** Danh sách chọn có nhãn; mỗi lựa chọn hiện chữ tiếng Việt, giá trị gửi đi là mã. */
export function Select({ label, options, hint, error, id, ...rest }: Props) {
  return (
    <FieldFrame label={label} hint={hint} error={error} id={id}>
      {(a11y) => (
        <select {...rest} {...a11y} className={s.input}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldFrame>
  );
}
