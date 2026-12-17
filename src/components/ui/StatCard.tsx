import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  note?: string;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  icon?: React.ReactNode;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'text-slate-900',
  accent: 'text-blue-700',
  success: 'text-emerald-700',
  warning: 'text-amber-700',
  danger: 'text-red-600',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  note,
  tone = 'default',
  icon,
  className = '',
}) => {
  return (
    <div
      className={`bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3 ${className}`}
    >
      <div className="min-w-0 space-y-1">
        <div className="text-sm font-medium text-slate-600">{label}</div>
        <div
          className={`text-2xl font-semibold font-mono tabular-nums tracking-tight ${VALUE_TONE_CLASSES[tone]}`}
        >
          {value}
        </div>
        {note && <div className="text-xs font-medium text-slate-500">{note}</div>}
      </div>
      {icon && (
        <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
    </div>
  );
};
