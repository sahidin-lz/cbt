import React from 'react';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'neutral' | 'accent';

interface StatusBadgeProps {
  tone?: SemanticTone;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<SemanticTone, string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  accent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
};
