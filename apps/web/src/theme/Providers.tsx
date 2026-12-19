'use client';

import type { ReactNode } from 'react';
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import { Theme } from '@astryxdesign/core/theme';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import { huscTheme } from '@/theme/husc';

/**
 * Gốc giao diện: theme "husc" (kế thừa neutral, đổi token giấy/mực) và bộ chuỗi
 * tiếng Việt của astryx để nhãn nội bộ (Bắt buộc, Đang tải, Xoá …) không rơi về tiếng Anh.
 * Đặt ở client vì Theme giữ icon registry dạng phần tử React.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <InternationalizationProvider locale="vi-VN" messages={{ 'vi-VN': viVN }}>
      <Theme theme={huscTheme} mode="light">
        {children}
      </Theme>
    </InternationalizationProvider>
  );
}
