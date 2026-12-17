import React from 'react';

interface CardProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({
  title,
  description,
  action,
  children,
  className = '',
  noPadding = false,
}) => {
  return (
    <section
      className={`bg-white border border-slate-200 rounded-xl ${
        noPadding ? '' : 'p-5'
      } ${className}`}
    >
      {(title || description || action) && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            noPadding ? 'px-5 pt-5 pb-4 border-b border-slate-200' : 'pb-4 mb-4 border-b border-slate-100'
          }`}
        >
          <div className="min-w-0">
            {title && (
              <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            )}
            {description && (
              <p className="text-sm text-slate-600 mt-0.5">{description}</p>
            )}
          </div>
          {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
};
