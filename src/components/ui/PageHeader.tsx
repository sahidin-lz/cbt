import React from 'react';

export interface PageTabItem {
  id: string;
  label: string;
  count?: number;
}

export type PageHeaderAccent =
  | 'blue'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'emerald'
  | 'teal'
  | 'rose';

interface PageHeaderProps {
  title: string;
  description?: string;
  accent?: PageHeaderAccent;
  icon?: React.ReactNode;
  primaryAction?: React.ReactNode;
  secondaryActions?: React.ReactNode;
  tabs?: PageTabItem[];
  activeTabId?: string;
  onTabChange?: (tabId: string) => void;
}

const ACCENT_STYLES: Record<
  PageHeaderAccent,
  {
    topBar: string;
    iconBox: string;
    activeTab: string;
    activeCount: string;
  }
> = {
  blue: {
    topBar: 'border-t-blue-700',
    iconBox: 'bg-blue-50 border-blue-200 text-blue-700',
    activeTab: 'bg-blue-700 text-white',
    activeCount: 'bg-blue-800 text-white',
  },
  sky: {
    topBar: 'border-t-sky-600',
    iconBox: 'bg-sky-50 border-sky-200 text-sky-700',
    activeTab: 'bg-sky-700 text-white',
    activeCount: 'bg-sky-800 text-white',
  },
  indigo: {
    topBar: 'border-t-indigo-600',
    iconBox: 'bg-indigo-50 border-indigo-200 text-indigo-700',
    activeTab: 'bg-indigo-700 text-white',
    activeCount: 'bg-indigo-800 text-white',
  },
  violet: {
    topBar: 'border-t-violet-600',
    iconBox: 'bg-violet-50 border-violet-200 text-violet-700',
    activeTab: 'bg-violet-700 text-white',
    activeCount: 'bg-violet-800 text-white',
  },
  amber: {
    topBar: 'border-t-amber-500',
    iconBox: 'bg-amber-50 border-amber-200 text-amber-800',
    activeTab: 'bg-amber-500 text-slate-950',
    activeCount: 'bg-amber-600 text-slate-950',
  },
  emerald: {
    topBar: 'border-t-emerald-600',
    iconBox: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    activeTab: 'bg-emerald-700 text-white',
    activeCount: 'bg-emerald-800 text-white',
  },
  teal: {
    topBar: 'border-t-teal-600',
    iconBox: 'bg-teal-50 border-teal-200 text-teal-700',
    activeTab: 'bg-teal-700 text-white',
    activeCount: 'bg-teal-800 text-white',
  },
  rose: {
    topBar: 'border-t-rose-600',
    iconBox: 'bg-rose-50 border-rose-200 text-rose-700',
    activeTab: 'bg-rose-700 text-white',
    activeCount: 'bg-rose-800 text-white',
  },
};

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  accent = 'blue',
  icon,
  primaryAction,
  secondaryActions,
  tabs,
  activeTabId,
  onTabChange,
}) => {
  const styles = ACCENT_STYLES[accent];

  return (
    <div
      className={`bg-white border border-slate-200 border-t-2 ${styles.topBar} rounded-xl px-5 py-4 space-y-4`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {icon && (
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconBox}`}
            >
              {icon}
            </div>
          )}
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              {title}
            </h1>
            {description && (
              <p className="text-sm text-slate-600 leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>
        {(secondaryActions || primaryAction) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {secondaryActions}
            {primaryAction}
          </div>
        )}
      </div>

      {tabs && tabs.length > 0 && onTabChange && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-3">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? styles.activeTab
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-xs font-mono tabular-nums font-semibold ${
                      isActive
                        ? styles.activeCount
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
