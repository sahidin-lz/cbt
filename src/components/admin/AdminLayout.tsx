import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Users,
  FileSpreadsheet,
  Sparkles,
  RefreshCw,
  Lock,
  LogIn,
  ClipboardList,
  LogOut,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  BarChart3,
  KeyRound,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  SlidersHorizontal,
  Presentation,
} from 'lucide-react';
import {
  useAdminDashboard,
  ADMIN_TAB_ROUTES,
} from '../../context/AdminDashboardContext';
import { ExamDryRunModal } from './ExamDryRunModal';

export const AdminLayout: React.FC = () => {
  const {
    exams,
    questions,
    students,
    results,
    activeBankQuestions,
    isAuthenticated,
    setIsAuthenticated,
    teacherUsername,
    setTeacherUsername,
    teacherPassword,
    setTeacherPassword,
    authError,
    teacherProfile,
    handleTeacherFormLogin,
    handleGoogleTeacherSignIn,
    activeTab,
    setActiveTab,
    isSidebarMinimized,
    setIsSidebarMinimized,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    isTopMetricsMinimized,
    setIsTopMetricsMinimized,
    setIsBankSoalDetailOpen,
    availableMataPelajaran,
    countTingkat10,
    countTingkat11,
    countTingkat12,
    activeStudentsCount,
    onRefreshData,
    syncPulse,
    isSyncingFirebase,
    onManualFirebaseSync,
    selectedAiModal,
    setSelectedAiModal,
    dryRunExam,
    setDryRunExam,
    uniqueClasses,
  } = useAdminDashboard();

  // Separate Teacher Login Page
  if (!isAuthenticated) {
    return (
      <div className="max-w-7xl mx-auto w-full py-6 px-4 sm:px-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xs">
          <div className="border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>Otorisasi Pengawas &amp; Guru CBT</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1.5 tracking-tight">
              Portal Manajemen Ujian
            </h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Masuk untuk mengelola jadwal ujian, distribusi paket soal, pemantauan peserta, serta analisis evaluasi kognitif.
            </p>
          </div>

          <form onSubmit={handleTeacherFormLogin} className="space-y-4">
            <div>
              <label
                htmlFor="teacher-username-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Pengawas / Guru
              </label>
              <input
                id="teacher-username-input"
                type="email"
                value={teacherUsername}
                onChange={(e) => setTeacherUsername(e.target.value)}
                placeholder="nama@sekolah.sch.id"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="teacher-password-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                PIN Otorisasi (6 Digit)
              </label>
              <input
                id="teacher-password-input"
                type="password"
                value={teacherPassword}
                onChange={(e) => setTeacherPassword(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              Masuk ke Konsol Guru
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleGoogleTeacherSignIn}
              className="w-full py-2.5 px-4 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600" />
              <span>Masuk dengan Akun Google Institusi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const teacherSidebarMenus = [
    // =========================================================================
    // TAHAP 1: PERSIAPAN SOAL, JADWAL & TOKEN
    // =========================================================================
    {
      id: 'soal' as const,
      to: ADMIN_TAB_ROUTES.soal,
      matchIds: ['soal'],
      group: 'TAHAP 1 · PERSIAPAN UJIAN',
      num: '01',
      title: 'Bank Soal & Upload Word',
      subtitle: 'Input Soal, Kunci & Pembahasan',
      badge: `${activeBankQuestions.length}`,
      icon: FileSpreadsheet,
      activeClass:
        'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-500 shadow-xs ring-2 ring-amber-300/60',
      iconBoxActive: 'bg-white/20 text-white',
      iconBoxIdle: 'bg-amber-50 text-amber-600 border border-amber-200/70',
      badgeActive: 'bg-white/20 text-white',
      badgeIdle: 'bg-amber-50 text-amber-800 border border-amber-200/70',
    },
    {
      id: 'ujian' as const,
      to: ADMIN_TAB_ROUTES.ujian,
      matchIds: ['ujian'],
      group: 'TAHAP 1 · PERSIAPAN UJIAN',
      num: '02',
      title: 'Jadwal & Paket Ujian',
      subtitle: 'Atur Paket, Mapel & Kelas',
      badge: `${exams.length} PKT`,
      icon: ClipboardList,
      activeClass:
        'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-500 shadow-xs ring-2 ring-blue-300/60',
      iconBoxActive: 'bg-white/20 text-amber-300',
      iconBoxIdle: 'bg-blue-50 text-blue-600 border border-blue-200/70',
      badgeActive: 'bg-white/20 text-white',
      badgeIdle: 'bg-blue-50 text-blue-700 border border-blue-200/70',
    },
    {
      id: 'status_siswa' as const,
      to: ADMIN_TAB_ROUTES.status_siswa,
      matchIds: ['status_siswa', 'token_distribusi'],
      group: 'TAHAP 2 · TOKEN & KONTROL SISWA',
      num: '03',
      title: 'Token & Kontrol Siswa',
      subtitle: 'Token Ujian/Siswa · Buka · Reset · Selesai · Blokir',
      badge: 'TOKEN & AKSI',
      icon: KeyRound,
      activeClass:
        'bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white border-emerald-500 shadow-xs ring-2 ring-amber-300/80',
      iconBoxActive: 'bg-white/20 text-amber-200',
      iconBoxIdle: 'bg-emerald-50 text-emerald-700 border border-emerald-300',
      badgeActive: 'bg-amber-300 text-slate-950',
      badgeIdle: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
    },
    {
      id: 'manajemen' as const,
      to: ADMIN_TAB_ROUTES.manajemen,
      matchIds: ['manajemen'],
      group: 'TAHAP 2 · TOKEN & KONTROL SISWA',
      num: '04',
      title: 'Live Monitor & Anti-Cheat',
      subtitle: 'Radar Ujian Berlangsung Real-Time',
      badge: activeStudentsCount > 0 ? `${activeStudentsCount} LIVE` : 'RADAR',
      icon: Layers,
      activeClass:
        'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-indigo-500 shadow-xs ring-2 ring-indigo-300/60',
      iconBoxActive: 'bg-white/20 text-emerald-300',
      iconBoxIdle: 'bg-indigo-50 text-indigo-600 border border-indigo-200/70',
      badgeActive: 'bg-white/20 text-white',
      badgeIdle:
        activeStudentsCount > 0
          ? 'bg-emerald-600 text-white animate-pulse'
          : 'bg-indigo-600 text-white',
    },

    // =========================================================================
    // TAHAP 3: KONTROL RILIS NILAI, SOAL & PRESENTASI PEMBAHASAN
    // =========================================================================
    {
      id: 'kontrol_rilis' as const,
      to: ADMIN_TAB_ROUTES.kontrol_rilis,
      matchIds: ['kontrol_rilis'],
      group: 'TAHAP 3 · RILIS & PEMBAHASAN',
      num: '05',
      title: 'Kontrol Rilis & Download',
      subtitle: 'Atur Keluar Semua atau Hanya Nilai',
      badge: 'OUTPUT',
      icon: SlidersHorizontal,
      activeClass:
        'bg-gradient-to-r from-blue-700 via-indigo-700 to-emerald-700 text-white border-indigo-500 shadow-xs ring-2 ring-emerald-300/70',
      iconBoxActive: 'bg-white/20 text-amber-300',
      iconBoxIdle: 'bg-amber-50 text-amber-700 border border-amber-300',
      badgeActive: 'bg-amber-300 text-slate-950',
      badgeIdle: 'bg-amber-100 text-amber-900 border border-amber-300',
    },
    {
      id: 'presentasi_pembahasan' as const,
      to: ADMIN_TAB_ROUTES.presentasi_pembahasan,
      matchIds: ['presentasi_pembahasan'],
      group: 'TAHAP 3 · RILIS & PEMBAHASAN',
      num: '06',
      title: 'Presentasi Pembahasan',
      subtitle: 'Slide Pembahasan Per Nomor di Kelas',
      badge: 'SLIDE',
      icon: Presentation,
      activeClass:
        'bg-gradient-to-r from-amber-500 via-orange-600 to-indigo-700 text-white border-amber-500 shadow-xs ring-2 ring-amber-300/70',
      iconBoxActive: 'bg-white/20 text-amber-200',
      iconBoxIdle: 'bg-indigo-50 text-indigo-700 border border-indigo-300',
      badgeActive: 'bg-amber-300 text-slate-950',
      badgeIdle: 'bg-indigo-100 text-indigo-900 border border-indigo-300',
    },

    // =========================================================================
    // TAHAP 4: REKAP KELAS, LAPORAN NILAI & ANALISIS
    // =========================================================================
    {
      id: 'profil_kelas' as const,
      to: ADMIN_TAB_ROUTES.profil_kelas,
      matchIds: ['profil_kelas'],
      group: 'TAHAP 4 · HASIL & ANALISIS',
      num: '07',
      title: 'Profil Kelas & KKM',
      subtitle: 'Rekap Kelas, Grafik & Standar KKM',
      badge: `${uniqueClasses.length} KLS`,
      icon: BookOpen,
      activeClass:
        'bg-gradient-to-r from-teal-600 to-cyan-700 text-white border-teal-500 shadow-xs ring-2 ring-teal-300/60',
      iconBoxActive: 'bg-white/20 text-amber-300',
      iconBoxIdle: 'bg-teal-50 text-teal-700 border border-teal-200/70',
      badgeActive: 'bg-white/20 text-white',
      badgeIdle: 'bg-teal-50 text-teal-800 border border-teal-200/70',
    },
    {
      id: 'laporan' as const,
      to: ADMIN_TAB_ROUTES.laporan,
      matchIds: ['laporan'],
      group: 'TAHAP 4 · HASIL & ANALISIS',
      num: '08',
      title: 'Laporan & Rekap Nilai',
      subtitle: 'Rekap Nilai, LOTS/HOTS & Export',
      badge: `${results.length}`,
      icon: Sparkles,
      activeClass:
        'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-500 shadow-xs ring-2 ring-purple-300/60',
      iconBoxActive: 'bg-white/20 text-amber-300',
      iconBoxIdle: 'bg-purple-50 text-purple-600 border border-purple-200/70',
      badgeActive: 'bg-white/20 text-white',
      badgeIdle: 'bg-purple-50 text-purple-800 border border-purple-200/70',
    },
    {
      id: 'anbuso' as const,
      to: ADMIN_TAB_ROUTES.anbuso,
      matchIds: ['anbuso'],
      group: 'TAHAP 4 · HASIL & ANALISIS',
      num: '09',
      title: 'Analisis Butir Soal (AnBuso)',
      subtitle: 'Daya Beda, Pengecoh & Remedial',
      badge: 'ANBUSO',
      icon: BarChart3,
      activeClass:
        'bg-gradient-to-r from-cyan-600 to-blue-700 text-white border-cyan-500 shadow-xs ring-2 ring-cyan-300/60',
      iconBoxActive: 'bg-white/20 text-amber-300',
      iconBoxIdle: 'bg-cyan-50 text-cyan-600 border border-cyan-200/70',
      badgeActive: 'bg-white/20 text-white',
      badgeIdle: 'bg-cyan-50 text-cyan-800 border border-cyan-200/70',
    },
  ];

  const activeMenuObj =
    teacherSidebarMenus.find((m) => m.matchIds.includes(activeTab)) ||
    teacherSidebarMenus[0];

  // Kontrol Minimize Mengambang (Floating Dock & Floating Capsule) 4 Arah (Atas, Bawah, Kiri, Kanan)
  const [menuDockPosition, setMenuDockPosition] = React.useState<
    'left' | 'right' | 'top' | 'bottom'
  >('left');
  const [isFloatingMinimizeMode, setIsFloatingMinimizeMode] =
    React.useState<boolean>(false);
  const [isFloatingPillOnly, setIsFloatingPillOnly] =
    React.useState<boolean>(false);
  const [isMenuVerticalCollapsed, setIsMenuVerticalCollapsed] =
    React.useState<boolean>(false);
  const [collapsedGroups, setCollapsedGroups] = React.useState<
    Record<string, boolean>
  >({});
  // Kontrol Minimize 4 Arah pada Konten Menu Utama yang sedang aktif (Menu 01 s/d 09)
  const [isHeaderBannerMinimizedUp, setIsHeaderBannerMinimizedUp] =
    React.useState<boolean>(false);
  const [isActiveMenuContentMinimizedDown, setIsActiveMenuContentMinimizedDown] =
    React.useState<boolean>(false);
  const [activeContentHorizontalAlign, setActiveContentHorizontalAlign] =
    React.useState<'full' | 'left' | 'right'>('full');

  const toggleGroupCollapse = (groupName: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const isHorizontalDock =
    menuDockPosition === 'top' || menuDockPosition === 'bottom';

  const triggerFloatingMinimize = (pos: 'left' | 'right' | 'top' | 'bottom') => {
    setMenuDockPosition(pos);
    setIsFloatingMinimizeMode(true);
    setIsFloatingPillOnly(false);
  };

  const restoreFullDockedMenu = () => {
    setIsFloatingMinimizeMode(false);
    setIsFloatingPillOnly(false);
    setIsSidebarMinimized(false);
    setIsMenuVerticalCollapsed(false);
  };

  return (
    <div className="max-w-[1440px] mx-auto py-4 px-3 sm:px-6 relative">
      {/* ===================================================================== */}
      {/* FLOATING MINIMIZED MAIN MENU DOCK / CAPSULE (MENGAMBANG 4 ARAH)       */}
      {/* ===================================================================== */}
      {isFloatingMinimizeMode && (
        <div
          aria-label="Menu Utama Mengambang (Floating Dock 4 Arah)"
          className={`fixed z-50 transition-all duration-300 ${
            menuDockPosition === 'left'
              ? 'left-2.5 top-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto'
              : menuDockPosition === 'right'
                ? 'right-2.5 top-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto'
                : menuDockPosition === 'top'
                  ? 'top-16 left-1/2 -translate-x-1/2 max-w-[96vw] overflow-x-auto'
                  : 'bottom-3.5 left-1/2 -translate-x-1/2 max-w-[96vw] overflow-x-auto'
          }`}
        >
          {isFloatingPillOnly ? (
            /* Mode Kapsul Mini Mengambang */
            <div className="bg-slate-900/95 text-white border-2 border-amber-400/80 rounded-full px-3.5 py-2 shadow-2xl backdrop-blur-md flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[11px]">
                Menu {activeMenuObj.num}
              </span>
              <span className="font-bold text-white truncate max-w-[160px] hidden sm:inline">
                {activeMenuObj.title}
              </span>
              <button
                type="button"
                onClick={() => setIsFloatingPillOnly(false)}
                className="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-[11px] cursor-pointer"
              >
                Buka Dock
              </button>
              <button
                type="button"
                onClick={restoreFullDockedMenu}
                className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] cursor-pointer"
              >
                Buka Penuh
              </button>
            </div>
          ) : (
            /* Mode Floating Icon Dock Mengambang (Bisa di Kiri, Kanan, Atas, Bawah) */
            <div
              className={`bg-slate-900/95 text-white border border-indigo-400/50 rounded-2xl p-2 shadow-2xl backdrop-blur-md flex ${
                isHorizontalDock
                  ? 'flex-row items-center gap-1.5 flex-wrap sm:flex-nowrap'
                  : 'flex-col items-center gap-1.5'
              }`}
            >
              {/* Label & Kontrol Pindah Posisi Mengambang 4 Arah */}
              <div
                className={`flex items-center gap-1 ${
                  isHorizontalDock
                    ? 'pr-2 border-r border-white/15'
                    : 'pb-1.5 border-b border-white/15 flex-col'
                }`}
              >
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300 px-1">
                  FL-MENU
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setMenuDockPosition('left')}
                    title="Pindahkan Menu Mengambang ke Kiri"
                    className={`p-1 rounded-md cursor-pointer ${
                      menuDockPosition === 'left'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    <PanelLeftClose className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuDockPosition('top')}
                    title="Pindahkan Menu Mengambang ke Atas"
                    className={`p-1 rounded-md cursor-pointer ${
                      menuDockPosition === 'top'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuDockPosition('bottom')}
                    title="Pindahkan Menu Mengambang ke Bawah"
                    className={`p-1 rounded-md cursor-pointer ${
                      menuDockPosition === 'bottom'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuDockPosition('right')}
                    title="Pindahkan Menu Mengambang ke Kanan"
                    className={`p-1 rounded-md cursor-pointer ${
                      menuDockPosition === 'right'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    <PanelLeftOpen className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* 9 Tombol Menu Utama Mengambang */}
              <div
                className={`flex ${
                  isHorizontalDock
                    ? 'flex-row items-center gap-1'
                    : 'flex-col items-center gap-1'
                }`}
              >
                {teacherSidebarMenus.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.matchIds.includes(activeTab);
                  return (
                    <NavLink
                      key={item.id}
                      to={item.to}
                      title={`${item.num}. ${item.title} — ${item.subtitle}`}
                      onClick={() => {
                        if (item.id === 'soal') {
                          setIsBankSoalDetailOpen(false);
                        }
                      }}
                      className={`group relative rounded-xl transition-all cursor-pointer flex items-center justify-center ${
                        isHorizontalDock ? 'px-2.5 py-1.5 gap-1.5' : 'w-11 h-11 flex-col'
                      } ${
                        isActive
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold shadow-md ring-2 ring-white'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-[10px] font-mono font-extrabold leading-none">
                        {item.num}
                      </span>
                    </NavLink>
                  );
                })}
              </div>

              {/* Aksi Kecilkan Kapsul atau Buka Penuh Sidebar */}
              <div
                className={`flex items-center gap-1 ${
                  isHorizontalDock
                    ? 'pl-2 border-l border-white/15'
                    : 'pt-1.5 border-t border-white/15 flex-col'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsFloatingPillOnly(true)}
                  title="Kecilkan Menjadi Kapsul Mini Mengambang"
                  className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-amber-300 text-[10px] font-extrabold cursor-pointer"
                >
                  Kapsul
                </button>
                <button
                  type="button"
                  onClick={restoreFullDockedMenu}
                  title="Buka Kembali Menu Utama Penuh"
                  className="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-extrabold cursor-pointer"
                >
                  Buka
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* BAR KONTROL MINIMIZE MENGAMBANG 4 ARAH (ATAS, BAWAH, KIRI, KANAN) */}
      <div className="mb-3 bg-white border border-indigo-200/90 rounded-xl px-3.5 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-950 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
            <span>Menu Mengambang 4 Arah</span>
          </span>

          {/* Minimize Mengambang Kiri */}
          <button
            type="button"
            onClick={() => {
              if (isFloatingMinimizeMode && menuDockPosition === 'left') {
                restoreFullDockedMenu();
              } else {
                triggerFloatingMinimize('left');
              }
            }}
            title="Minimize Menu Utama Mengambang di Sisi Kiri Layar"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition-all border ${
              isFloatingMinimizeMode && menuDockPosition === 'left'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
            <span>
              {isFloatingMinimizeMode && menuDockPosition === 'left'
                ? 'Buka dari Kiri'
                : 'Mengambang Kiri'}
            </span>
          </button>

          {/* Minimize Mengambang Kanan */}
          <button
            type="button"
            onClick={() => {
              if (isFloatingMinimizeMode && menuDockPosition === 'right') {
                restoreFullDockedMenu();
              } else {
                triggerFloatingMinimize('right');
              }
            }}
            title="Minimize Menu Utama Mengambang di Sisi Kanan Layar"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition-all border ${
              isFloatingMinimizeMode && menuDockPosition === 'right'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
            <span>
              {isFloatingMinimizeMode && menuDockPosition === 'right'
                ? 'Buka dari Kanan'
                : 'Mengambang Kanan'}
            </span>
          </button>

          {/* Minimize Mengambang Atas */}
          <button
            type="button"
            onClick={() => {
              if (isFloatingMinimizeMode && menuDockPosition === 'top') {
                restoreFullDockedMenu();
              } else {
                triggerFloatingMinimize('top');
              }
            }}
            title="Minimize Menu Utama Mengambang di Atas Layar"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition-all border ${
              isFloatingMinimizeMode && menuDockPosition === 'top'
                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ChevronUp className="w-3.5 h-3.5" />
            <span>
              {isFloatingMinimizeMode && menuDockPosition === 'top'
                ? 'Buka dari Atas'
                : 'Mengambang Atas'}
            </span>
          </button>

          {/* Minimize Mengambang Bawah */}
          <button
            type="button"
            onClick={() => {
              if (isFloatingMinimizeMode && menuDockPosition === 'bottom') {
                restoreFullDockedMenu();
              } else {
                triggerFloatingMinimize('bottom');
              }
            }}
            title="Minimize Menu Utama Mengambang di Bawah Layar"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition-all border ${
              isFloatingMinimizeMode && menuDockPosition === 'bottom'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>
              {isFloatingMinimizeMode && menuDockPosition === 'bottom'
                ? 'Buka dari Bawah'
                : 'Mengambang Bawah'}
            </span>
          </button>
        </div>

        {/* Kontrol Minimize 4 Arah untuk Panel Konten Menu Aktif */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-600">
            Panel Menu {activeMenuObj.num}:
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !isHeaderBannerMinimizedUp;
              setIsHeaderBannerMinimizedUp(next);
              setIsTopMetricsMinimized(next);
            }}
            title="Lipat / Buka Header Atas Menu"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              isHeaderBannerMinimizedUp
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ChevronUp className="w-3 h-3" />
            <span>{isHeaderBannerMinimizedUp ? 'Buka Atas' : 'Lipat Atas'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setIsActiveMenuContentMinimizedDown((prev) => !prev)
            }
            title="Lipat / Buka Isi Konten Menu ke Bawah"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              isActiveMenuContentMinimizedDown
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ChevronDown className="w-3 h-3" />
            <span>
              {isActiveMenuContentMinimizedDown ? 'Buka Isi Bawah' : 'Lipat Bawah'}
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveContentHorizontalAlign((prev) =>
                prev === 'left' ? 'full' : 'left'
              )
            }
            title="Kecilkan Panel Konten ke Sisi Kiri"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              activeContentHorizontalAlign === 'left'
                ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <PanelLeftClose className="w-3 h-3" />
            <span>
              {activeContentHorizontalAlign === 'left' ? 'Penuh' : 'Rapat Kiri'}
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveContentHorizontalAlign((prev) =>
                prev === 'right' ? 'full' : 'right'
              )
            }
            title="Kecilkan Panel Konten ke Sisi Kanan"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              activeContentHorizontalAlign === 'right'
                ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <PanelLeftOpen className="w-3 h-3" />
            <span>
              {activeContentHorizontalAlign === 'right' ? 'Penuh' : 'Rapat Kanan'}
            </span>
          </button>
          {(isFloatingMinimizeMode ||
            isHeaderBannerMinimizedUp ||
            isActiveMenuContentMinimizedDown ||
            activeContentHorizontalAlign !== 'full' ||
            isSidebarMinimized ||
            isMenuVerticalCollapsed) && (
            <button
              type="button"
              onClick={() => {
                restoreFullDockedMenu();
                setIsHeaderBannerMinimizedUp(false);
                setIsTopMetricsMinimized(false);
                setIsActiveMenuContentMinimizedDown(false);
                setActiveContentHorizontalAlign('full');
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
            >
              Reset Buka Semua
            </button>
          )}
        </div>
      </div>

      <div
        className={`flex items-start gap-5 ${
          menuDockPosition === 'right'
            ? 'flex-col lg:flex-row-reverse'
            : menuDockPosition === 'top'
              ? 'flex-col'
              : menuDockPosition === 'bottom'
                ? 'flex-col-reverse'
                : 'flex-col lg:flex-row'
        }`}
      >
        {/* COLLAPSIBLE 4-DIRECTION MAIN MENU NAVIGATION (HIDDEN WHEN FLOATING MINIMIZED) */}
        {!isFloatingMinimizeMode && (
        <aside
          aria-label="Menu Utama Konsol Guru (Bisa Minimize Mengambang Atas Bawah Kanan Kiri)"
          className={`w-full shrink-0 transition-all duration-300 ease-in-out ${
            isHorizontalDock
              ? 'w-full'
              : `lg:sticky lg:top-20 ${isSidebarMinimized ? 'lg:w-20' : 'lg:w-72'}`
          }`}
        >
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-3 border-b border-indigo-900 flex flex-wrap items-center justify-between gap-2">
              {(!isSidebarMinimized || isHorizontalDock) && (
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    Konsol Guru · Menu Utama
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    9 Menu (Minimize Mengambang)
                  </div>
                </div>
              )}

              {/* Tombol Minimize Mengambang 4 Arah Langsung di Header Menu Utama */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => triggerFloatingMinimize('left')}
                  title="Minimize Mengambang ke Kiri"
                  className="hidden lg:inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white font-bold text-[10px] px-1.5 py-1 cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5 text-amber-300" />
                  {!isSidebarMinimized && <span>Kiri</span>}
                </button>
                <button
                  type="button"
                  onClick={() => triggerFloatingMinimize('top')}
                  title="Minimize Mengambang ke Atas"
                  className="hidden lg:inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-amber-300 font-bold text-[10px] px-1.5 py-1 cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  {!isSidebarMinimized && <span>Atas</span>}
                </button>
                <button
                  type="button"
                  onClick={() => triggerFloatingMinimize('bottom')}
                  title="Minimize Mengambang ke Bawah"
                  className="hidden lg:inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-emerald-300 font-bold text-[10px] px-1.5 py-1 cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  {!isSidebarMinimized && <span>Bawah</span>}
                </button>
                <button
                  type="button"
                  onClick={() => triggerFloatingMinimize('right')}
                  title="Minimize Mengambang ke Kanan"
                  className="hidden lg:inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-cyan-300 font-bold text-[10px] px-1.5 py-1 cursor-pointer"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                  {!isSidebarMinimized && <span>Kanan</span>}
                </button>

                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                >
                  {isMobileSidebarOpen ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      <span>Minimize Menu</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      <span>Buka Menu ({activeMenuObj.title})</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {!isMenuVerticalCollapsed && (
              <nav
                aria-label="Navigasi Modul Konsol Guru"
                className={`${
                  isMobileSidebarOpen ? 'block' : 'hidden lg:block'
                } p-2.5 bg-gradient-to-b from-slate-50/70 to-white ${
                  isHorizontalDock
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2'
                    : 'space-y-1.5'
                }`}
              >
                {teacherSidebarMenus.map((item, idx) => {
                  const Icon = item.icon;
                  const prevGroup =
                    idx > 0 ? teacherSidebarMenus[idx - 1].group : null;
                  const showGroupHeader =
                    !isHorizontalDock && item.group !== prevGroup;
                  const isGroupCollapsed = Boolean(collapsedGroups[item.group]);

                  return (
                    <React.Fragment key={item.id}>
                      {showGroupHeader && !isSidebarMinimized && (
                        <button
                          type="button"
                          onClick={() => toggleGroupCollapse(item.group)}
                          title="Klik untuk Minimize / Buka Tahap Ini (Atas/Bawah)"
                          className={`w-full px-2 pt-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-indigo-900/80 flex items-center justify-between hover:text-indigo-700 cursor-pointer ${
                            idx > 0 ? 'border-t border-slate-200/80 mt-2' : ''
                          }`}
                        >
                          <span>{item.group}</span>
                          {isGroupCollapsed ? (
                            <ChevronDown className="w-3 h-3 text-slate-500" />
                          ) : (
                            <ChevronUp className="w-3 h-3 text-slate-500" />
                          )}
                        </button>
                      )}
                      {!isGroupCollapsed && (
                        <NavLink
                          to={item.to}
                          title={`${item.num}. ${item.title} — ${item.subtitle} (${item.badge})`}
                          onClick={() => {
                            if (item.id === 'soal') {
                              setIsBankSoalDetailOpen(false);
                            }
                            setIsMobileSidebarOpen(false);
                          }}
                          className={({ isActive }) =>
                            `w-full rounded-xl border transition-all cursor-pointer flex items-center ${
                              isSidebarMinimized && !isHorizontalDock
                                ? 'lg:justify-center lg:p-2.5 p-3 justify-between'
                                : 'p-2.5 justify-between gap-2.5'
                            } ${
                              isActive
                                ? item.activeClass
                                : 'bg-white hover:bg-slate-100/80 text-slate-800 border-slate-200/90 hover:border-blue-300'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <div
                                className={`flex items-center ${
                                  isSidebarMinimized && !isHorizontalDock
                                    ? 'lg:flex-col lg:gap-1 gap-2.5'
                                    : 'gap-2.5 min-w-0'
                                }`}
                              >
                                <div
                                  className={`p-2 rounded-xl shrink-0 relative ${
                                    isActive
                                      ? item.iconBoxActive
                                      : item.iconBoxIdle
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>

                                {isSidebarMinimized && !isHorizontalDock ? (
                                  <span
                                    className={`hidden lg:block text-[10px] font-mono font-extrabold leading-none ${
                                      isActive ? 'text-white' : 'text-slate-600'
                                    }`}
                                  >
                                    {item.num}
                                  </span>
                                ) : null}

                                <div
                                  className={`text-left min-w-0 ${
                                    isSidebarMinimized && !isHorizontalDock
                                      ? 'lg:hidden block'
                                      : 'block'
                                  }`}
                                >
                                  <div className="text-xs font-extrabold leading-snug">
                                    {item.num}. {item.title}
                                  </div>
                                  <div
                                    className={`text-[11px] leading-tight mt-0.5 ${
                                      isActive
                                        ? 'text-white/85'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {item.subtitle}
                                  </div>
                                </div>
                              </div>

                              <span
                                className={`px-2 py-0.5 text-[10px] font-mono tabular-nums rounded-md font-extrabold shrink-0 ${
                                  isSidebarMinimized && !isHorizontalDock
                                    ? 'lg:hidden inline-block'
                                    : 'inline-block'
                                } ${
                                  isActive ? item.badgeActive : item.badgeIdle
                                }`}
                              >
                                {item.badge}
                              </span>
                            </>
                          )}
                        </NavLink>
                      )}
                    </React.Fragment>
                  );
                })}

                <div
                  className={`${
                    isHorizontalDock
                      ? 'col-span-full flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200'
                      : 'pt-2.5 mt-2 border-t border-slate-200 space-y-1.5'
                  }`}
                >
                  {onManualFirebaseSync && (
                    <button
                      type="button"
                      onClick={onManualFirebaseSync}
                      disabled={isSyncingFirebase}
                      title="Sinkronkan Database ke Cloud"
                      className={`rounded-xl border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-900 font-bold text-xs transition-colors cursor-pointer flex items-center ${
                        isHorizontalDock
                          ? 'px-3 py-2 gap-2'
                          : isSidebarMinimized
                            ? 'w-full lg:justify-center lg:p-2.5 px-3 py-2 gap-2'
                            : 'w-full px-3 py-2 gap-2'
                      }`}
                    >
                      <RefreshCw
                        className={`w-4 h-4 text-indigo-600 shrink-0 ${
                          isSyncingFirebase ? 'animate-spin' : ''
                        }`}
                      />
                      <span
                        className={
                          isSidebarMinimized && !isHorizontalDock
                            ? 'lg:hidden'
                            : ''
                        }
                      >
                        {isSyncingFirebase
                          ? 'Menyinkronkan...'
                          : 'Sinkronkan Data'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsAuthenticated(false);
                      try {
                        localStorage.removeItem('cbt_teacher_auth');
                        localStorage.removeItem('cbt_teacher_active_tab');
                      } catch {}
                    }}
                    title="Keluar dari Konsol Guru"
                    className={`rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition-colors cursor-pointer flex items-center ${
                      isHorizontalDock
                        ? 'px-3 py-2 gap-2'
                        : isSidebarMinimized
                          ? 'w-full lg:justify-center lg:p-2.5 px-3 py-2 gap-2'
                          : 'w-full px-3 py-2 gap-2'
                    }`}
                  >
                    <LogOut className="w-4 h-4 text-rose-600 shrink-0" />
                    <span
                      className={
                        isSidebarMinimized && !isHorizontalDock
                          ? 'lg:hidden'
                          : ''
                      }
                    >
                      Keluar Konsol Guru
                    </span>
                  </button>
                </div>
              </nav>
            )}
          </div>
        </aside>
        )}

        {/* RIGHT / MAIN WORKSPACE AREA WITH 4-DIRECTION MINIMIZE SUPPORT */}
        <div
          className={`min-w-0 space-y-5 transition-all duration-300 ${
            activeContentHorizontalAlign === 'left'
              ? 'w-full lg:w-3/4 mr-auto'
              : activeContentHorizontalAlign === 'right'
                ? 'w-full lg:w-3/4 ml-auto'
                : 'flex-1 w-full'
          }`}
        >
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-emerald-400 via-cyan-400 to-indigo-500" />
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white px-5 py-3.5 border-b border-indigo-900/80">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (isFloatingMinimizeMode) {
                        restoreFullDockedMenu();
                      } else {
                        triggerFloatingMinimize(menuDockPosition);
                      }
                    }}
                    title={
                      isFloatingMinimizeMode
                        ? 'Buka Kembali Menu Utama Penuh'
                        : 'Minimize Menu Utama Mengambang'
                    }
                    className="inline-flex items-center justify-center p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-300 transition-colors cursor-pointer shrink-0 mt-0.5"
                  >
                    {isFloatingMinimizeMode ? (
                      <PanelLeftOpen className="w-4 h-4" />
                    ) : (
                      <PanelLeftClose className="w-4 h-4" />
                    )}
                  </button>

                  <div className="min-w-0 space-y-1">
                    {/* Breadcrumb Navigation */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-extrabold uppercase tracking-wider shadow-2xs">
                        <span>{activeMenuObj.group}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-cyan-300/80 shrink-0" />
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-cyan-200 font-bold">
                        <span>
                          Menu {activeMenuObj.num}: {activeMenuObj.title}
                        </span>
                      </span>
                      <span className="text-blue-200/90 hidden sm:inline">
                        · Pengawas:{' '}
                        <strong className="text-white font-semibold">
                          {teacherProfile.name}
                        </strong>
                      </span>
                    </div>

                    {!isHeaderBannerMinimizedUp && (
                      <h1 className="text-base sm:text-lg font-extrabold text-white tracking-tight leading-snug">
                        {activeMenuObj.num}. {activeMenuObj.title}{' '}
                        <span className="font-normal text-blue-200/90 text-xs sm:text-sm">
                          — {activeMenuObj.subtitle}
                        </span>
                      </h1>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activeTab !== 'soal' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('soal')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-xs transition-colors cursor-pointer shadow-2xs ring-2 ring-white/30"
                      title="Buka Menu 01: Buat Bank Soal Manual, Upload Word (.docx), atau Lengkapi Pembahasan"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>+ Buat / Upload Bank Soal</span>
                    </button>
                  )}
                  {activeTab !== 'status_siswa' &&
                    activeTab !== 'token_distribusi' && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('status_siswa')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 font-extrabold text-xs transition-colors cursor-pointer shadow-2xs"
                        title="Buka Menu Terpadu: Token Ujian, Token Login Siswa, Buka Blokir, Reset, Selesai & Blokir Siswa"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Token &amp; Buka/Reset/Blokir Siswa</span>
                      </button>
                    )}
                  {activeTab !== 'presentasi_pembahasan' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('presentasi_pembahasan')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs transition-colors cursor-pointer shadow-2xs"
                      title="Buka Mode Presentasi Pembahasan Soal Per Nomor (Mode Proyektor Kelas)"
                    >
                      <Presentation className="w-3.5 h-3.5" />
                      <span>Presentasi Pembahasan</span>
                    </button>
                  )}
                  {activeTab !== 'kontrol_rilis' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('kontrol_rilis')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-amber-300 font-extrabold text-xs transition-colors cursor-pointer shadow-2xs"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Atur Rilis &amp; Download</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRefreshData}
                    title="Muat ulang data ujian, status peserta, dan nilai terbaru dari server (Hemat Kuota)"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-bold text-xs transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Refresh</span>
                  </button>
                  {activeTab !== 'manajemen' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('manajemen')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold text-xs transition-colors cursor-pointer"
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      <span>Pantau ({activeStudentsCount})</span>
                    </button>
                  )}

                  {/* Tombol Minimize Atas & Bawah langsung pada Header Menu Utama */}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isHeaderBannerMinimizedUp;
                      setIsHeaderBannerMinimizedUp(next);
                      setIsTopMetricsMinimized(next);
                    }}
                    title="Minimize / Buka Header Atas"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-amber-300 cursor-pointer transition-colors"
                  >
                    {isHeaderBannerMinimizedUp ? (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>Buka Atas</span>
                      </>
                    ) : (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>Minimize Atas</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setIsActiveMenuContentMinimizedDown((prev) => !prev)
                    }
                    title="Minimize / Buka Isi Menu Utama ke Bawah"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-cyan-200 cursor-pointer transition-colors"
                  >
                    {isActiveMenuContentMinimizedDown ? (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>Buka Isi</span>
                      </>
                    ) : (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>Minimize Bawah</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* BARIS NAVIGASI CEPAT AGAR MENU TERSTRUKTUR & MUDAH DIPAHAMI */}
            {!isHeaderBannerMinimizedUp && (
              <div className="px-4 py-2.5 bg-indigo-50/70 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-extrabold text-indigo-950 mr-1">
                    Alur Cepat CBT:
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('soal')}
                    className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition-colors ${
                      activeTab === 'soal'
                        ? 'bg-amber-600 text-white ring-2 ring-amber-300'
                        : 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200'
                    }`}
                  >
                    1. Buat / Upload Bank Soal
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('ujian')}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                      activeTab === 'ujian'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    2. Jadwal &amp; Paket
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('status_siswa')}
                    className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition-colors ${
                      activeTab === 'status_siswa' ||
                      activeTab === 'token_distribusi'
                        ? 'bg-emerald-700 text-white ring-2 ring-amber-300'
                        : 'bg-emerald-100 text-emerald-950 border border-emerald-300 hover:bg-emerald-200'
                    }`}
                  >
                    3. Token Siswa/Ujian · Buka · Reset · Selesai · Blokir
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('manajemen')}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                      activeTab === 'manajemen'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    4. Radar Live
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('kontrol_rilis')}
                    className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition-colors ${
                      activeTab === 'kontrol_rilis'
                        ? 'bg-indigo-700 text-white ring-2 ring-amber-300'
                        : 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200'
                    }`}
                  >
                    5. Kontrol Rilis &amp; Download
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('presentasi_pembahasan')}
                    className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition-colors ${
                      activeTab === 'presentasi_pembahasan'
                        ? 'bg-amber-500 text-slate-950 ring-2 ring-indigo-500'
                        : 'bg-indigo-100 text-indigo-950 border border-indigo-300 hover:bg-indigo-200'
                    }`}
                  >
                    6. Presentasi Pembahasan
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('laporan')}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                      activeTab === 'laporan' ||
                      activeTab === 'profil_kelas' ||
                      activeTab === 'anbuso'
                        ? 'bg-purple-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    7. Rekap Nilai &amp; Analisis
                  </button>
                </div>
              </div>
            )}

            {!isTopMetricsMinimized && !isHeaderBannerMinimizedUp && (
              <div className="p-3.5 bg-slate-50/60 grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('ujian')}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-white hover:bg-blue-50/40 border border-blue-200/90 shadow-2xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                      Paket Ujian Aktif (Klik Buka)
                    </div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                      {exams.length}{' '}
                      <span className="text-[11px] font-semibold font-sans text-slate-500">
                        paket ({availableMataPelajaran.length} mapel)
                      </span>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center shrink-0">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('status_siswa')}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-white hover:bg-violet-50/40 border border-violet-200/90 shadow-2xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-[10px] font-bold text-violet-700 uppercase tracking-wider">
                      Sebaran 3 Tingkatan (Klik Buka)
                    </div>
                    <div className="text-xs font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                      X: {countTingkat10} <span className="text-slate-300">|</span> XI:{' '}
                      {countTingkat11} <span className="text-slate-300">|</span> XII:{' '}
                      {countTingkat12}
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-violet-50 border border-violet-200/80 text-violet-600 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('soal')}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-100/70 border-2 border-amber-300 shadow-2xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-[10px] font-extrabold text-amber-800 uppercase tracking-wider">
                      Total Bank Soal (+ Klik Buat Soal)
                    </div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeBankQuestions.length}{' '}
                      <span className="text-[11px] font-semibold font-sans text-slate-600">
                        butir soal
                      </span>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('laporan')}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50/40 border border-emerald-200/90 shadow-2xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                      Hasil Ujian Masuk (Klik Buka)
                    </div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                      {results.length}{' '}
                      <span className="text-[11px] font-semibold font-sans text-slate-500">
                        selesai
                      </span>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Active Lazy Route Content (Supports Minimize Bawah / Collapse) */}
          {isActiveMenuContentMinimizedDown ? (
            <div className="bg-white border border-indigo-200 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-900 text-xs font-extrabold">
                  Menu {activeMenuObj.num} Diminimize
                </span>
                <span className="text-xs font-bold text-slate-700">
                  {activeMenuObj.title} — {activeMenuObj.subtitle}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsActiveMenuContentMinimizedDown(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Buka Kembali Isi Menu {activeMenuObj.num}</span>
              </button>
            </div>
          ) : (
            <Outlet />
          )}

          {/* Modal Detail Evaluasi Capaian Kognitif */}
          {selectedAiModal && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            >
              <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-semibold text-blue-700">
                      Laporan Evaluasi Kognitif Sosiologi · LOTS vs HOTS
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">
                      {selectedAiModal.analysis.nama_siswa} ({selectedAiModal.studentClass})
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold font-mono tabular-nums text-blue-700">
                      {selectedAiModal.analysis.skor_akhir}/100
                    </div>
                    <div className="text-xs text-slate-600">
                      {selectedAiModal.analysis.kategori_nilai}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500">
                      Evaluasi Penalaran HOTS (Higher Order Thinking Skills)
                    </h4>
                    <p className="text-sm text-slate-800 mt-1 leading-relaxed">
                      {selectedAiModal.analysis.evaluasi_hots}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <h5 className="text-xs font-bold text-emerald-700">
                        Kekuatan Kompetensi Siswa
                      </h5>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700 list-disc list-inside">
                        {selectedAiModal.analysis.analisis_kompetensi.kekuatan.map((k, idx) => (
                          <li key={idx}>{k}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <h5 className="text-xs font-bold text-amber-700">
                        Kelemahan Kognitif Siswa
                      </h5>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700 list-disc list-inside">
                        {selectedAiModal.analysis.analisis_kompetensi.kelemahan.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-blue-50/50 border border-blue-200">
                    <h5 className="text-xs font-bold text-blue-800">
                      3 Rekomendasi Belajar Terarah
                    </h5>
                    <ol className="mt-2 space-y-1.5 text-xs text-slate-800 list-decimal list-inside">
                      {selectedAiModal.analysis.rekomendasi_belajar.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedAiModal(null)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Tutup Laporan Evaluasi
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Modal Dry-Run Pra-Publikasi ("Coba Ujian") */}
          <ExamDryRunModal
            exam={dryRunExam}
            questions={questions}
            onClose={() => setDryRunExam(null)}
          />
        </div>
      </div>
    </div>
  );
};
