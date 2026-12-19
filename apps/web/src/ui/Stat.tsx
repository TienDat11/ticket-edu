import type { ReactNode } from 'react';

type Tone = 'neutral' | 'accent' | 'success' | 'danger';

const TONE_CLASS: Record<Tone, string> = {
  neutral: '',
  accent: 'statAccent',
  success: 'statSuccess',
  danger: 'statDanger',
};

/** Một số liệu ngắn cạnh tiêu đề trang hoặc đầu bảng: nhãn thường, giá trị serif. */
export function Stat({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className={['stat', TONE_CLASS[tone]].filter(Boolean).join(' ')}>
      <span className="statLabel">{label}</span>
      <span className="statValue">{value}</span>
    </div>
  );
}
