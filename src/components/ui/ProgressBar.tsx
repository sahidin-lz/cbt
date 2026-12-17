import React from 'react';

interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
  label?: string;
}

const BAR_CLASSES: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  primary: 'bg-blue-700',
  success: 'bg-emerald-700',
  warning: 'bg-amber-500',
  danger: 'bg-red-600',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  tone = 'primary',
  className = '',
  label,
}) => {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  return (
    <div
      role="progressbar"
      aria-label={label || 'Progres pengerjaan'}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full h-1.5 bg-slate-200 rounded-full overflow-hidden ${className}`}
    >
      <div
        className={`h-full transition-all duration-200 ${BAR_CLASSES[tone]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};
