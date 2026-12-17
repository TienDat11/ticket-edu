'use client';

import type { InputHTMLAttributes } from 'react';
import { FieldFrame } from '@/ui/FieldFrame';
import s from '@/ui/ui.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

/** Ô nhập một dòng. Không dùng placeholder thay nhãn. */
export function Field({ label, hint, error, id, ...rest }: Props) {
  return (
    <FieldFrame label={label} hint={hint} error={error} id={id}>
      {(a11y) => <input {...rest} {...a11y} className={s.input} />}
    </FieldFrame>
  );
}
