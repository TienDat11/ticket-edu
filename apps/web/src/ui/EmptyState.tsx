'use client';

import type { ReactNode } from 'react';
import { EmptyState as AstryxEmptyState } from '@astryxdesign/core/EmptyState';

/** Màn trống luôn nói "chưa có gì" VÀ việc tiếp theo nên làm. */
export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return <AstryxEmptyState title={title} actions={action} headingLevel={2} />;
}
