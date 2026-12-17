'use client';

import { useId, type ReactNode } from 'react';
import s from '@/ui/ui.module.css';

export type FieldA11y = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string };

type Props = {
  label: string;
  hint?: string;
  error?: string;
  id?: string;
  children: (a11y: FieldA11y) => ReactNode;
};

/** Khung chung của mọi ô nhập: nhãn luôn hiện, gợi ý và lỗi gắn với ô để trình đọc màn hình đọc được. */
export function FieldFrame({ label, hint, error, id, children }: Props) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={inputId}>
        {label}
      </label>
      {hint && (
        <span id={hintId} className={s.hint}>
          {hint}
        </span>
      )}
      {children({
        id: inputId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {error && (
        <span id={errorId} className={s.error}>
          {error}
        </span>
      )}
    </div>
  );
}
