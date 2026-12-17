import s from '@/ui/ui.module.css';

/** Trạng thái luôn có CHỮ, màu chỉ là phụ (người mù màu vẫn đọc được). */
export function StatusBadge({ label, color }: { label: string; color: string }) {
  return (
    <span className={s.badge} style={{ color }}>
      {label}
    </span>
  );
}
