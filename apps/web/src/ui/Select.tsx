'use client';

import { useId, type SelectHTMLAttributes } from 'react';
import { Field as AstryxField } from '@astryxdesign/core/Field';
import s from '@/ui/ui.module.css';

export type SelectOption = { value: string; label: string };

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: readonly SelectOption[];
  hint?: string;
  error?: string;
};

/**
 * Danh sách chọn có nhãn. Vẫn là <select> thật: bàn phím, trình đọc màn hình và
 * bài kiểm e2e chọn theo nhãn hiển thị đều chạy như trước.
 */
export function Select({ label, options, hint, error, id, className, ...rest }: Props) {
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
      <span className={s.selectWrap}>
        <select
          {...rest}
          id={inputId}
          className={[s.control, s.select, className].filter(Boolean).join(' ')}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </span>
    </AstryxField>
  );
}
