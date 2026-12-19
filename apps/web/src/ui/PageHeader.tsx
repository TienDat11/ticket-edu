import type { ReactNode } from 'react';

type Props = {
  title: ReactNode;
  lede?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
};

/**
 * Đầu trang nghiệp vụ: tiêu đề serif lớn, một câu dẫn ngắn, hàng trạng thái và
 * cụm hành động chính. Dùng chung để mọi màn hình mở đầu cùng một nhịp.
 */
export function PageHeader({ title, lede, meta, actions }: Props) {
  return (
    <div className="pageHead">
      <div className="pageHeadText">
        <h1 className="pageTitle">{title}</h1>
        {lede !== undefined && <p className="pageLede">{lede}</p>}
        {meta !== undefined && <div className="pageMeta">{meta}</div>}
      </div>
      {actions !== undefined && <div className="pageActions">{actions}</div>}
    </div>
  );
}
