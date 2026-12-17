'use client';

import type { TextareaHTMLAttributes } from 'react';
import { FieldFrame } from '@/ui/FieldFrame';
import s from '@/ui/ui.module.css';

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: string;
  error?: string;
};

/** Ô nhập nhiều dòng (mô tả, bình luận). */
export function TextArea({ label, hint, error, id, rows = 4, ...rest }: Props) {
  return (
    <FieldFrame label={label} hint={hint} error={error} id={id}>
      {(a11y) => <textarea {...rest} {...a11y} rows={rows} className={s.input} />}
    </FieldFrame>
  );
}
