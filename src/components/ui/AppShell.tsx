import React, { useState } from 'react';
import { GraduationCap, Menu, X } from 'lucide-react';

export interface AppNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  liveCount?: number;
}

export interface AppNavGroup {
  title?: string;
  items: AppNavItem[];
}

interface AppShellProps {
  brandName?: string;
  brandHref?: string;
  onBrandClick?: () => void;
  breadcrumbLabel?: string;
  userName?: string;
  userSubtitle?: string;
  topBarActions?: React.ReactNode;
  navGroups: AppNavGroup[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  brandName = 'EduAssess CBT',
  onBrandClick,
  breadcrumbLabel,
  userName,
  topBarActions,
  navGroups,
  activeNavId,
  onSelectNav,
  sidebarFooter,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = (userName || 'GR')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'GR';

  const renderNavList = (onItemClick?: () => void) => (
    <nav aria-label="Menu Utama" className="space-y-5">
      {navGroups.map((group, gIdx) => (
        <div key={group.title || `group-${gIdx}`} className="space-y-1">
          {group.title && (
            <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-300/80">
              {group.title}
            </div>
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeNavId;
              const showLive =
                typeof item.liveCount === 'number' && item.liveCount > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectNav(item.id);
                    onItemClick?.();
                  }}
                  className={`w-full min-h-[40px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-200 font-medium hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-slate-300'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {showLive && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-xs font-mono tabular-nums font-semibold shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                      {item.liveCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const renderSidebarBrand = (onClose?: () => void) => (
    <div className="flex items-center justify-between pb-4 border-b border-white/15">
      <button
        type="button"
        onClick={() => {
          onBrandClick?.();
          onClose?.();
        }}
        className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
      >
        <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
          <GraduationCap className="w-4 h-4" />
        </div>
        <span className="text-base font-semibold text-white tracking-tight truncate">
          {brandName}
        </span>
      </button>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex">
      {/* Desktop Sticky Navy Sidebar (256px) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-[#0F2A52] text-white flex-col justify-between p-4 sticky top-0 h-screen overflow-y-auto">
        <div className="space-y-5">
          {renderSidebarBrand()}
          {renderNavList()}
        </div>
        {sidebarFooter && (
          <div className="pt-4 mt-4 border-t border-white/15">
            {sidebarFooter}
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-[#0F2A52] text-white h-full flex flex-col justify-between p-4 overflow-y-auto z-10">
            <div className="space-y-5">
              {renderSidebarBrand(() => setMobileMenuOpen(false))}
              {renderNavList(() => setMobileMenuOpen(false))}
            </div>
            {sidebarFooter && (
              <div className="pt-4 mt-4 border-t border-white/15">
                {sidebarFooter}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Right Column: Top Bar (56px) + Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 sticky top-0 z-30 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 lg:hidden truncate">
                {brandName}
              </span>
              {breadcrumbLabel && (
                <span className="hidden lg:inline-flex items-center gap-2 text-slate-600">
                  <span>Konsol Guru</span>
                  <span aria-hidden="true" className="text-slate-300">/</span>
                  <span className="font-semibold text-slate-900">
                    {breadcrumbLabel}
                  </span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {topBarActions}
            <div
              title={userName || 'Guru'}
              className="w-8 h-8 rounded-full bg-[#0F2A52] text-white text-xs font-semibold flex items-center justify-center shrink-0"
            >
              {initials}
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6">
          <div className="max-w-7xl mx-auto space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
};
