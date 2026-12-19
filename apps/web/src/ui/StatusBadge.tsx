'use client';

import { Badge } from '@astryxdesign/core/Badge';

/**
 * Trạng thái luôn có CHỮ, màu chỉ là phụ (người mù màu vẫn đọc được).
 * Các trang nghiệp vụ truyền màu dạng var(--danger)/var(--success)/… nên ánh xạ
 * sang sắc thái có sẵn của Badge; giá trị lạ rơi về neutral.
 */
const VARIANT: Record<string, 'neutral' | 'info' | 'success' | 'warning' | 'error'> = {
  'var(--danger)': 'error',
  'var(--danger-deep)': 'error',
  'var(--success)': 'success',
  'var(--success-deep)': 'success',
  'var(--accent)': 'info',
  'var(--teal)': 'info',
  'var(--ochre)': 'warning',
  'var(--text-muted)': 'neutral',
  'var(--ink-muted)': 'neutral',
};

export function StatusBadge({ label, color }: { label: string; color?: string }) {
  const variant = color === undefined ? 'neutral' : (VARIANT[color] ?? 'neutral');
  return <Badge label={label} variant={variant} />;
}
