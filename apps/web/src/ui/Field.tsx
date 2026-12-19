'use client';

import { useId, type InputHTMLAttributes } from 'react';
import { Field as AstryxField } from '@astryxdesign/core/Field';
import s from '@/ui/ui.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

/**
 * Ô nhập một dòng. Khung nhãn/gợi ý/lỗi dùng Field của astryx (nhãn gắn đúng ô,
 * lỗi được đọc lên và có aria-describedby), còn thẻ input là input thật để form
 * server action nhận được name/value như trước.
 */
export function Field({ label, hint, error, id, className, ...rest }: Props) {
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
      <input
        {...rest}
        id={inputId}
        className={[s.control, className].filter(Boolean).join(' ')}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={describedBy}
      />
    </AstryxField>
  );
}
