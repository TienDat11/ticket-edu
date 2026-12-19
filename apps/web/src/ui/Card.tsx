import type { ReactNode } from 'react';

type Props = {
  title?: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
  headingLevel?: 2 | 3;
  as?: 'section' | 'article' | 'div';
  ariaLabel?: string;
  className?: string;
  id?: string;
  children: ReactNode;
};

/** Thẻ nội dung viền hairline trên nền giấy: một khối liền, không lồng thẻ khác. */
export function Card({
  title,
  lede,
  actions,
  headingLevel = 2,
  as = 'section',
  ariaLabel,
  className,
  id,
  children,
}: Props) {
  const Tag = as;
  const HeadingTag = headingLevel === 2 ? 'h2' : 'h3';
  const hasHead = title !== undefined || lede !== undefined || actions !== undefined;
  return (
    <Tag id={id} className={['card', className].filter(Boolean).join(' ')} aria-label={ariaLabel}>
      {hasHead && (
        <div className="cardHead">
          <div className="cardHeadText">
            {title !== undefined && <HeadingTag className="cardTitle">{title}</HeadingTag>}
            {lede !== undefined && <p className="cardLede">{lede}</p>}
          </div>
          {actions !== undefined && <div className="cardActions">{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}
