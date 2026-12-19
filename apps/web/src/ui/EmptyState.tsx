'use client';

import type { ReactNode } from 'react';
import { EmptyState as AstryxEmptyState } from '@astryxdesign/core/EmptyState';
import s from '@/ui/ui.module.css';

/** Dấu lưu trữ nét mảnh, chỉ để trang trí cho màn trống. */
function ArchiveGlyph() {
  return (
    <svg
      className={s.emptyGlyph}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7.5h16v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-11Z" />
      <path d="M3 4.5h18v3H3z" />
      <path d="M9.5 11.75h5" />
    </svg>
  );
}

/** Màn trống luôn nói "chưa có gì" VÀ việc tiếp theo nên làm. */
export function EmptyState({
  title,
  description,
  action,
  headingLevel = 2,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  headingLevel?: 2 | 3;
}) {
  return (
    <AstryxEmptyState
      title={title}
      description={description}
      icon={<ArchiveGlyph />}
      actions={action}
      headingLevel={headingLevel}
    />
  );
}
