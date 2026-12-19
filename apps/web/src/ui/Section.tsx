import type { ReactNode } from 'react';

type Props = {
  title?: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
  ariaLabel?: string;
  id?: string;
  className?: string;
  children: ReactNode;
};

/** Nhóm nội dung theo mục: tiêu đề serif vừa và khoảng thở giữa các thẻ con. */
export function Section({ title, lede, actions, ariaLabel, id, className, children }: Props) {
  return (
    <section
      id={id}
      aria-label={ariaLabel}
      className={['sectionBlock', className].filter(Boolean).join(' ')}
    >
      {(title !== undefined || actions !== undefined) && (
        <div className="sectionHead">
          <div className="sectionHeadText">
            {title !== undefined && <h2>{title}</h2>}
            {lede !== undefined && <p className="sectionLede">{lede}</p>}
          </div>
          {actions !== undefined && <div className="pageActions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
