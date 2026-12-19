import { defineTheme, type DefinedTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

/**
 * HUSC — bản sắc "hồ sơ học phần": giấy ấm, mực xanh rêu, nhấn teal sâu và một
 * tia thổ hoàng. Kế thừa neutral của astryx rồi thay token màu, chữ và bo góc.
 *
 * CSS của theme được biên dịch sẵn vào `husc.css` (cùng thư mục) nên Theme không
 * phải chèn style lúc chạy — trang có đúng token ngay từ lần vẽ đầu. Sau khi sửa
 * file này, chạy lại:
 *
 *   npx astryx theme build src/theme/husc.ts -o src/theme/husc.css
 *   rm src/theme/husc.js src/theme/husc.d.ts src/theme/husc.variants.d.ts
 *
 * (hai file .js/.d.ts do CLI sinh ra không dùng tới: astryx theme build coi mọi
 * theme là theme biên dịch sẵn, còn ở đây ta khai báo `__built` ngay bên dưới.)
 */
export const huscTheme: DefinedTheme = {
  ...defineTheme({
    name: 'husc',
    extends: neutralTheme,
    typography: {
      scale: { base: 16, ratio: 1.25 },
      body: {
        family: 'var(--font-be-vietnam)',
        fallbacks: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        weight: 'normal',
      },
      heading: {
        family: 'var(--font-literata)',
        fallbacks: 'Georgia, "Times New Roman", serif',
        weight: 'semibold',
        weights: { 1: 'semibold', 2: 'semibold', 3: 'semibold', 4: 'semibold' },
      },
      code: {
        family: 'ui-monospace',
        fallbacks: '"SF Mono", Consolas, "Liberation Mono", monospace',
      },
    },
    tokens: {
      // Bề mặt
      '--color-background-body': '#F2EFE6',
      '--color-background-surface': '#FAF8F2',
      '--color-background-card': '#FAF8F2',
      '--color-background-popover': '#FAF8F2',
      '--color-background-muted': '#EAE4D8',
      '--color-background-inverted': '#0B211E',
      '--color-background-error-inverted': '#A32B21',
      '--color-neutral': '#E3DCCC',
      '--color-overlay': '#0B211EB8',
      '--color-overlay-hover': '#0E5B5514',
      '--color-overlay-pressed': '#0E5B5526',
      // Màu nhấn
      '--color-accent': '#0E5B55',
      '--color-on-accent': '#FAF7EF',
      '--color-accent-muted': '#DCE9E5',
      // Chữ và biểu tượng
      '--color-text-primary': '#14221F',
      '--color-text-secondary': '#3D4B46',
      '--color-text-disabled': '#6B756E',
      '--color-text-accent': '#0E5B55',
      '--color-on-dark': '#FAF7EF',
      '--color-on-light': '#14221F',
      '--color-icon-accent': '#0E5B55',
      '--color-icon-primary': '#14221F',
      '--color-icon-secondary': '#52605A',
      // Cùng sắc với --color-text-disabled (bản cũ #8A948E quá nhạt trên nền giấy).
      '--color-icon-disabled': '#6B756E',
      // Trạng thái
      '--color-error': '#A32B21',
      '--color-error-muted': '#F6E0DA',
      '--color-on-error': '#FAF7EF',
      '--color-on-error-muted': '#7A1E17',
      '--color-text-error': '#8F241C',
      '--color-success': '#24633D',
      '--color-success-muted': '#DFEBE1',
      '--color-on-success': '#FAF7EF',
      '--color-on-success-muted': '#173F26',
      '--color-text-success': '#24633D',
      '--color-warning': '#8A5A12',
      '--color-warning-muted': '#F1E4C8',
      '--color-on-warning': '#FAF7EF',
      '--color-on-warning-muted': '#57380A',
      '--color-text-warning': '#7A4F0E',
      '--color-info': '#0E5B55',
      '--color-info-muted': '#DCE9E5',
      '--color-on-info': '#FAF7EF',
      '--color-on-info-muted': '#0A3B37',
      '--color-text-info': '#0A433F',
      // Viền và bóng
      '--color-border': '#D5CCBC',
      '--color-border-emphasized': '#B3A78F',
      '--color-border-control': '#8A7F69',
      '--color-track': '#C9C0AE',
      '--color-skeleton': '#E3DCCC',
      '--color-shadow': '#14221F14',
      '--shadow-low': '0 1px 2px rgba(20, 34, 31, 0.06), 0 4px 12px rgba(20, 34, 31, 0.04)',
      '--shadow-med': '0 2px 4px rgba(20, 34, 31, 0.07), 0 8px 24px rgba(20, 34, 31, 0.06)',
      '--shadow-high': '0 4px 8px rgba(20, 34, 31, 0.08), 0 16px 40px rgba(20, 34, 31, 0.1)',
      '--shadow-inset-hover': 'inset 0 0 0 2px rgba(138, 127, 105, 0.18)',
      '--shadow-inset-selected': 'inset 0 0 0 2px rgba(14, 91, 85, 0.35)',
      '--shadow-inset-success': 'inset 0 0 0 2px rgba(36, 99, 61, 0.22)',
      '--shadow-inset-warning': 'inset 0 0 0 2px rgba(138, 90, 18, 0.24)',
      '--shadow-inset-error': 'inset 0 0 0 2px rgba(163, 43, 33, 0.24)',
      // Điều khiển, focus, bo góc
      '--border-width': '1px',
      '--size-element-sm': '2.25rem',
      '--size-element-md': '2.75rem',
      '--size-element-lg': '3rem',
      '--focus-outline-width': '2px',
      '--focus-outline-style': 'solid',
      '--focus-outline-color': '#0E5B55',
      '--focus-outline-offset': '2px',
      '--radius-inner': '2px',
      '--radius-element': '4px',
      '--radius-container': '6px',
      '--radius-page': '14px',
    },
    components: {
      button: {
        base: {
          fontWeight: '600',
          paddingInline: '1.25rem',
          letterSpacing: '0',
        },
        'variant:secondary': {
          backgroundColor: 'var(--color-background-surface)',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: 'var(--color-border-control)',
          color: 'var(--color-text-primary)',
        },
        'variant:destructive': {
          backgroundColor: 'var(--color-error-muted)',
          color: 'var(--color-on-error-muted)',
        },
      },
      badge: {
        base: {
          height: '1.5rem',
          paddingInline: '0.5rem',
          borderRadius: '0.25rem',
          fontSize: '0.8125rem',
          fontWeight: '600',
        },
        'variant:neutral': {
          backgroundColor: 'var(--color-neutral)',
          color: 'var(--color-text-primary)',
        },
        'variant:info': {
          backgroundColor: 'var(--color-info-muted)',
          color: 'var(--color-on-info-muted)',
        },
        'variant:success': {
          backgroundColor: 'var(--color-success-muted)',
          color: 'var(--color-on-success-muted)',
        },
        'variant:warning': {
          backgroundColor: 'var(--color-warning-muted)',
          color: 'var(--color-on-warning-muted)',
        },
        'variant:error': {
          backgroundColor: 'var(--color-error-muted)',
          color: 'var(--color-on-error-muted)',
        },
      },
      'field-status': {
        base: {
          fontSize: '0.875rem',
          lineHeight: '1.45',
        },
        'variant:detached': {
          marginTop: '0.375rem',
          paddingBlock: '0.5rem',
          paddingInline: '0.75rem',
        },
      },
      'empty-state': {
        base: {
          paddingBlock: '1.5rem',
          paddingInline: '1rem',
        },
      },
      'empty-state-title': {
        base: {
          fontFamily: 'var(--font-family-heading)',
          fontWeight: '600',
        },
      },
    },
  }),
  // CSS của theme đã nằm trong husc.css: bảo Theme đừng chèn style lúc chạy.
  __built: true,
};
