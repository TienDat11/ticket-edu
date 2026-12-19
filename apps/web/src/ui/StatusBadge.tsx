'use client';

import { Badge } from '@astryxdesign/core/Badge';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

/**
 * Trạng thái luôn có CHỮ, màu chỉ là phụ (người mù màu vẫn đọc được).
 * Trang mới truyền `tone`; các lời gọi cũ còn truyền chuỗi màu CSS thì được
 * ánh xạ sang sắc thái tương ứng, giá trị lạ rơi về neutral.
 */
const VARIANT: Record<string, BadgeTone> = {
  'var(--danger)': 'error',
  'var(--danger-deep)': 'error',
  'var(--success)': 'success',
  'var(--success-deep)': 'success',
  'var(--accent)': 'info',
  'var(--teal)': 'info',
  'var(--ochre)': 'warning',
  'var(--text-muted)': 'neutral',
  'var(--ink-muted)': 'neutral',
  'var(--ink-soft)': 'neutral',
};

export function StatusBadge({
  label,
  color,
  tone,
}: {
  label: string;
  color?: string;
  tone?: BadgeTone;
}) {
  const variant = tone ?? (color === undefined ? 'neutral' : (VARIANT[color] ?? 'neutral'));
  return <Badge label={label} variant={variant} />;
}
