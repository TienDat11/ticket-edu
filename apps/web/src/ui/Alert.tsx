'use client';

import type { ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';

type Props = { tone: 'error' | 'success' | 'info'; title?: string; children: ReactNode };

/**
 * Thông báo trong nội dung chính. Dùng Banner của astryx: nền theo trạng thái lấy
 * từ token, có biểu tượng, và role="alert" đặt đúng phần chữ để trình đọc màn
 * hình đọc ngay khi thông báo xuất hiện.
 */
export function Alert({ tone, title, children }: Props) {
  return (
    <Banner
      status={tone}
      title={title ?? children}
      description={title === undefined ? undefined : children}
      role="alert"
    />
  );
}
