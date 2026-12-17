import React from 'react';

export type StatCardTone =
  | 'default'
  | 'accent'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'teal'
  | 'success'
  | 'warning'
  | 'danger';

interface StatCardProps {
  label: string;
  value: string | number;
  note?: string;
  tone?: StatCardTone;
  icon?: React.ReactNode;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'text-slate-900',
  accent: 'text-blue-700',
  sky: 'text-sky-700',
  indigo: 'text-indigo-700',
  violet: 'text-violet-700',
  teal: 'text-teal-700',
  success: 'text-emerald-700',
  warning: 'text-amber-700',
  danger: 'text-red-600',
};

const ICON_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'bg-slate-50 border-slate-200 text-slate-600',
  accent: 'bg-blue-50 border-blue-200 text-blue-700',
  sky: 'bg-sky-50 border-sky-200 text-sky-700',
  indigo: 'bg-indigo-50 border-indigo-200 text-indigo-700',
  violet: 'bg-violet-50 border-violet-200 text-violet-700',
  teal: 'bg-teal-50 border-teal-200 text-teal-700',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  danger: 'bg-rose-50 border-rose-200 text-rose-700',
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
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${ICON_TONE_CLASSES[tone]}`}
        >
          {icon}
        </div>
      )}
    </div>
  );
};
