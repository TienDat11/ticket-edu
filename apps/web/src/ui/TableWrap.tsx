import type { ReactNode } from 'react';

type Props = {
  /** Tên bảng cho trình đọc màn hình; vùng cuộn nhận role="region" + aria-label. */
  label: string;
  children: ReactNode;
};

/**
 * Khung cuộn ngang cho bảng rộng: giữ nguyên mọi cột, chỉ riêng khung này cuộn.
 * tabIndex=0 để bàn phím cuộn được bằng phím mũi tên; dưới 640px hiện gợi ý
 * "Cuộn ngang để xem thêm" vì cột bị cắt ở màn hẹp.
 */
export function TableWrap({ label, children }: Props) {
  return (
    <div className="tableWrapShell">
      <div className="tableWrap" role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <p className="tableHint">Cuộn ngang để xem thêm</p>
    </div>
  );
}
