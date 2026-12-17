import React from 'react';

export type StatusChipVariant = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

interface StatusChipProps {
  variant?: StatusChipVariant;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const CHIP_CLASSES: Record<StatusChipVariant, string> = {
  success: 'bg-emerald-700 text-white border-emerald-700',
  warning: 'bg-amber-500 text-slate-950 border-amber-500',
  danger: 'bg-red-600 text-white border-red-600',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
};

export const StatusChip: React.FC<StatusChipProps> = ({
  variant = 'neutral',
  icon,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-medium ${CHIP_CLASSES[variant]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
};
