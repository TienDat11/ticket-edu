'use client';

import { useId, type TextareaHTMLAttributes } from 'react';
import { Field as AstryxField } from '@astryxdesign/core/Field';
import s from '@/ui/ui.module.css';

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: string;
  error?: string;
};

/** Ô nhập nhiều dòng (mô tả, minh chứng, bài làm). */
export function TextArea({ label, hint, error, id, rows = 4, className, ...rest }: Props) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descriptionId = hint === undefined ? undefined : `${inputId}-hint`;
  const statusId = error === undefined ? undefined : `${inputId}-status`;
  const describedBy = [descriptionId, statusId].filter(Boolean).join(' ') || undefined;

  return (
    <AstryxField
      label={label}
      inputID={inputId}
      description={hint}
      descriptionID={descriptionId}
      status={
        error === undefined ? undefined : { type: 'error', message: error, messageID: statusId }
      }
    >
      <textarea
        {...rest}
        id={inputId}
        rows={rows}
        className={[s.control, className].filter(Boolean).join(' ')}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={describedBy}
      />
    </AstryxField>
  );
}
