import React, { useState } from 'react';
import {
  GraduationCap,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';

export type NavAccent =
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'emerald'
  | 'teal'
  | 'rose';

export interface AppNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  liveCount?: number;
  accent?: NavAccent;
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
  collapsedSidebarFooter?: React.ReactNode;
  storageKey?: string;
  children: React.ReactNode;
}

const NAV_ACCENT_STYLES: Record<
  NavAccent,
  {
    idleIcon: string;
    idleTile: string;
    activeTile: string;
    activeRow: string;
    dot: string;
  }
> = {
  sky: {
    idleIcon: 'text-sky-300',
    idleTile: 'bg-sky-400/15',
    activeTile: 'bg-sky-500 text-white',
    activeRow: 'bg-white/12 text-white border border-sky-400/40 font-semibold',
    dot: 'bg-sky-500',
  },
  indigo: {
    idleIcon: 'text-indigo-300',
    idleTile: 'bg-indigo-400/15',
    activeTile: 'bg-indigo-500 text-white',
    activeRow: 'bg-white/12 text-white border border-indigo-400/40 font-semibold',
    dot: 'bg-indigo-600',
  },
  violet: {
    idleIcon: 'text-violet-300',
    idleTile: 'bg-violet-400/15',
    activeTile: 'bg-violet-500 text-white',
    activeRow: 'bg-white/12 text-white border border-violet-400/40 font-semibold',
    dot: 'bg-violet-600',
  },
  amber: {
    idleIcon: 'text-amber-300',
    idleTile: 'bg-amber-400/15',
    activeTile: 'bg-amber-500 text-slate-950',
    activeRow: 'bg-white/12 text-white border border-amber-400/40 font-semibold',
    dot: 'bg-amber-500',
  },
  emerald: {
    idleIcon: 'text-emerald-300',
    idleTile: 'bg-emerald-400/15',
    activeTile: 'bg-emerald-600 text-white',
    activeRow: 'bg-white/12 text-white border border-emerald-400/40 font-semibold',
    dot: 'bg-emerald-600',
  },
  teal: {
    idleIcon: 'text-teal-300',
    idleTile: 'bg-teal-400/15',
    activeTile: 'bg-teal-500 text-white',
    activeRow: 'bg-white/12 text-white border border-teal-400/40 font-semibold',
    dot: 'bg-teal-600',
  },
  rose: {
    idleIcon: 'text-rose-300',
    idleTile: 'bg-rose-400/15',
    activeTile: 'bg-rose-500 text-white',
    activeRow: 'bg-white/12 text-white border border-rose-400/40 font-semibold',
    dot: 'bg-rose-600',
  },
};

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
  collapsedSidebarFooter,
  storageKey = 'cbt_admin_sidebar_collapsed',
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storageKey, String(next));
      } catch {}
      return next;
    });
  };

  const initials =
    (userName || 'GR')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'GR';

  const activeItem = navGroups
    .flatMap((g) => g.items)
    .find((item) => item.id === activeNavId);
  const activeAccentStyle =
    NAV_ACCENT_STYLES[activeItem?.accent || 'indigo'];

  const renderNavList = (collapsed: boolean, onItemClick?: () => void) => (
    <nav aria-label="Menu Utama" className="space-y-4">
      {navGroups.map((group, gIdx) => (
        <div key={group.title || `group-${gIdx}`} className="space-y-1">
          {group.title && !collapsed && (
            <div className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-300/75">
              {group.title}
            </div>
          )}
          {group.title && collapsed && (
            <div
              className="w-8 mx-auto border-t border-white/15 my-2"
              aria-hidden="true"
            />
          )}
          <div className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeNavId;
              const accent = NAV_ACCENT_STYLES[item.accent || 'indigo'];
              const showLive =
                typeof item.liveCount === 'number' && item.liveCount > 0;

              if (collapsed) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={
                      showLive
                        ? `${item.label} (${item.liveCount} aktif)`
                        : item.label
                    }
                    aria-label={item.label}
                    onClick={() => {
                      onSelectNav(item.id);
                      onItemClick?.();
                    }}
                    className={`relative w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                      isActive
                        ? accent.activeRow
                        : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        isActive ? accent.activeTile : accent.idleTile
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? '' : accent.idleIcon
                        }`}
                      />
                    </span>
                    {showLive && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-xs font-mono tabular-nums font-bold flex items-center justify-center border border-[#0F2A52]">
                        {item.liveCount}
                      </span>
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectNav(item.id);
                    onItemClick?.();
                  }}
                  className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
                    isActive
                      ? accent.activeRow
                      : 'text-slate-200 font-medium hover:bg-white/10 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isActive ? accent.activeTile : accent.idleTile
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? '' : accent.idleIcon
                        }`}
                      />
                    </span>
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

  const renderSidebarBrand = (collapsed: boolean, onClose?: () => void) => (
    <div
      className={`flex items-center pb-4 border-b border-white/15 ${
        collapsed ? 'justify-center' : 'justify-between gap-2'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          onBrandClick?.();
          onClose?.();
        }}
        title={collapsed ? brandName : undefined}
        className={`flex items-center gap-2.5 text-left cursor-pointer min-w-0 ${
          collapsed ? 'justify-center' : ''
        }`}
      >
        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 border border-blue-400/30">
          <GraduationCap className="w-5 h-5" />
        </div>
        {!collapsed && (
          <span className="text-base font-semibold text-white tracking-tight truncate">
            {brandName}
          </span>
        )}
      </button>

      {!collapsed && !onClose && (
        <button
          type="button"
          onClick={toggleCollapsed}
          title="Perkecil menu"
          aria-label="Perkecil menu"
          aria-expanded={true}
          className="hidden lg:inline-flex w-8 h-8 items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/12 cursor-pointer transition-colors shrink-0"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      )}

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
      {/* Desktop Sticky Navy Sidebar (256px expanded / 76px minimized) */}
      <aside
        className={`hidden lg:flex shrink-0 bg-[#0F2A52] border-r border-[#16376B] text-white flex-col justify-between sticky top-0 h-screen overflow-y-auto transition-[width] duration-200 ease-out ${
          isCollapsed ? 'w-[76px] p-3' : 'w-64 p-4'
        }`}
      >
        <div className="space-y-4">
          {renderSidebarBrand(isCollapsed)}
          {renderNavList(isCollapsed)}
        </div>
        {(isCollapsed ? collapsedSidebarFooter : sidebarFooter) && (
          <div className="pt-4 mt-4 border-t border-white/15">
            {isCollapsed ? collapsedSidebarFooter : sidebarFooter}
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
              {renderSidebarBrand(false, () => setMobileMenuOpen(false))}
              {renderNavList(false, () => setMobileMenuOpen(false))}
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
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleCollapsed}
              title={isCollapsed ? 'Perluas menu samping' : 'Perkecil menu samping'}
              aria-label={isCollapsed ? 'Perluas menu' : 'Perkecil menu'}
              aria-expanded={!isCollapsed}
              className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors shrink-0"
            >
              {isCollapsed ? (
                <>
                  <PanelLeftOpen className="w-4 h-4 text-blue-700" />
                  <span>Perluas Menu</span>
                </>
              ) : (
                <PanelLeftClose className="w-4 h-4 text-slate-600" />
              )}
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 lg:hidden truncate">
                {brandName}
              </span>
              {breadcrumbLabel && (
                <span className="hidden lg:inline-flex items-center gap-2 text-slate-600">
                  <span>Konsol Guru</span>
                  <span aria-hidden="true" className="text-slate-300">
                    /
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <span
                      className={`w-2 h-2 rounded-full ${activeAccentStyle.dot}`}
                      aria-hidden="true"
                    />
                    <span>{breadcrumbLabel}</span>
                  </span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {topBarActions}
            <div
              title={userName || 'Guru'}
              className="w-8 h-8 rounded-full bg-[#0F2A52] text-white text-xs font-semibold flex items-center justify-center shrink-0 border border-indigo-200"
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
