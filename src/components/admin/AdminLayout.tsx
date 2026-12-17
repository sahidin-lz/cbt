import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import {
  Home,
  BookOpen,
  ClipboardList,
  KeyRound,
  Radio,
  BarChart3,
  Presentation,
  RefreshCw,
  LogOut,
  Lock,
  LogIn,
  Award,
  GraduationCap,
} from 'lucide-react';
import {
  useAdminDashboard,
  AdminTabId,
} from '../../context/AdminDashboardContext';
import { AppShell, AppNavGroup } from '../ui/AppShell';
import { ExamDryRunModal } from './ExamDryRunModal';

export const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const {
    questions,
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
    activeStudentsCount,
    isSyncingFirebase,
    onManualFirebaseSync,
    selectedAiModal,
    setSelectedAiModal,
    dryRunExam,
    setDryRunExam,
  } = useAdminDashboard();

  // Separate Clean Teacher Login Page
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0F2A52] flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 text-base font-bold text-slate-900 tracking-tight cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#0F2A52] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
            <span>EduAssess CBT</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[40px] px-3 text-sm font-medium text-slate-600 hover:text-blue-700 cursor-pointer"
          >
            Kembali ke Portal Siswa
          </button>
        </header>

        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-200 pb-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
                <Lock className="w-3.5 h-3.5" />
                <span>Konsol Guru</span>
              </div>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                Masuk sebagai Guru
              </h1>
              <p className="text-sm text-slate-600">
                Kelola bank soal, jadwal ujian, pemantauan peserta, dan laporan hasil belajar.
              </p>
            </div>

            <form onSubmit={handleTeacherFormLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="teacher-username-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email Guru
                </label>
                <input
                  id="teacher-username-input"
                  type="email"
                  value={teacherUsername}
                  onChange={(e) => setTeacherUsername(e.target.value)}
                  placeholder="nama@sekolah.sch.id"
                  className="w-full min-h-[40px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-password-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  PIN Akses (6 Digit)
                </label>
                <input
                  id="teacher-password-input"
                  type="password"
                  value={teacherPassword}
                  onChange={(e) => setTeacherPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full min-h-[40px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm font-medium text-red-700"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 px-5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
              >
                Masuk ke Konsol Guru
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleGoogleTeacherSignIn}
                className="w-full min-h-[40px] py-2.5 px-4 text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-blue-700" />
                <span>Masuk dengan Akun Google</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Beranda + 6 Menu dalam 3 Fase Alur Ujian dengan aksen warna elegan per domain
  const navGroups: AppNavGroup[] = [
    {
      items: [{ id: 'beranda', label: 'Beranda', icon: Home, accent: 'sky' }],
    },
    {
      title: 'Persiapan',
      items: [
        { id: 'soal', label: 'Bank Soal', icon: BookOpen, accent: 'indigo' },
        {
          id: 'ujian',
          label: 'Paket & Jadwal',
          icon: ClipboardList,
          accent: 'violet',
        },
      ],
    },
    {
      title: 'Ujian berlangsung',
      items: [
        {
          id: 'status_siswa',
          label: 'Siswa & Token',
          icon: KeyRound,
          accent: 'amber',
        },
        {
          id: 'manajemen',
          label: 'Pantau Live',
          icon: Radio,
          accent: 'emerald',
          liveCount: activeStudentsCount > 0 ? activeStudentsCount : undefined,
        },
      ],
    },
    {
      title: 'Setelah ujian',
      items: [
        {
          id: 'laporan',
          label: 'Nilai & Laporan',
          icon: BarChart3,
          accent: 'teal',
        },
        {
          id: 'kontrol_rilis',
          label: 'Pembahasan & Rilis',
          icon: Presentation,
          accent: 'rose',
        },
      ],
    },
  ];

  const handleLogout = () => {
    setIsAuthenticated(false);
    try {
      localStorage.removeItem('cbt_teacher_auth');
    } catch {}
    navigate('/');
  };

  const breadcrumbMap: Record<AdminTabId, string> = {
    beranda: 'Beranda',
    soal: 'Bank Soal',
    ujian: 'Paket & Jadwal',
    status_siswa: 'Siswa & Token',
    token_distribusi: 'Siswa & Token',
    manajemen: 'Pantau Live',
    laporan: 'Nilai & Laporan',
    profil_kelas: 'Profil Kelas & KKM',
    anbuso: 'Analisis Butir Soal',
    kontrol_rilis: 'Pembahasan & Rilis',
    presentasi_pembahasan: 'Presentasi Pembahasan',
  };

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  return (
    <>
      <AppShell
        brandName="EduAssess CBT"
        onBrandClick={() => setActiveTab('beranda')}
        breadcrumbLabel={breadcrumbMap[activeTab] || 'Beranda'}
        userName={teacherProfile.name}
        topBarActions={
          <>
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700">
              {isSyncingFirebase ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-blue-700 animate-spin" />
                  <span>Menyinkronkan</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-700" />
                  <span>Tersinkron</span>
                </>
              )}
            </span>
            {onManualFirebaseSync && (
              <button
                type="button"
                onClick={onManualFirebaseSync}
                disabled={isSyncingFirebase}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 text-slate-600 ${
                    isSyncingFirebase ? 'animate-spin text-blue-700' : ''
                  }`}
                />
                <span className="hidden sm:inline">Sinkronkan</span>
              </button>
            )}
            <span className="hidden xl:inline-block text-xs font-mono text-slate-500 px-1">
              {todayFormatted}
            </span>
          </>
        }
        sidebarFooter={
          <div className="space-y-2.5">
            <div className="px-2">
              <div className="text-sm font-semibold text-white truncate">
                {teacherProfile.name}
              </div>
              <div className="text-xs text-slate-300 truncate">
                {teacherProfile.email}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white bg-white/10 hover:bg-rose-500/25 border border-white/10 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4 text-rose-300" />
              <span>Keluar</span>
            </button>
          </div>
        }
        collapsedSidebarFooter={
          <button
            type="button"
            onClick={handleLogout}
            title={`Keluar (${teacherProfile.name})`}
            aria-label="Keluar"
            className="w-11 h-11 mx-auto flex items-center justify-center rounded-xl text-rose-300 hover:text-white bg-white/10 hover:bg-rose-500/25 border border-white/10 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        }
        navGroups={navGroups}
        activeNavId={activeTab}
        onSelectNav={(id) => setActiveTab(id as AdminTabId)}
      >
        <Outlet />
      </AppShell>

      {/* Modal Detail Evaluasi Capaian Kognitif */}
      {selectedAiModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-start gap-2.5">
                <Award className="w-5 h-5 text-indigo-600 mt-1 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-indigo-600">
                    Laporan Evaluasi Kognitif · LOTS vs HOTS
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                    {selectedAiModal.analysis.nama_siswa} (
                    {selectedAiModal.studentClass})
                  </h3>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold font-mono tabular-nums text-indigo-600">
                  {selectedAiModal.analysis.skor_akhir}/100
                </div>
                <div className="text-xs text-slate-600">
                  {selectedAiModal.analysis.kategori_nilai}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Evaluasi Penalaran HOTS
                </h4>
                <p className="text-sm text-slate-800 mt-1 leading-relaxed">
                  {selectedAiModal.analysis.evaluasi_hots}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                  <h5 className="text-xs font-semibold text-emerald-800">
                    Kekuatan Kompetensi
                  </h5>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700 list-disc list-inside">
                    {selectedAiModal.analysis.analisis_kompetensi.kekuatan.map(
                      (k, idx) => (
                        <li key={idx}>{k}</li>
                      )
                    )}
                  </ul>
                </div>

                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                  <h5 className="text-xs font-semibold text-amber-800">
                    Perlu Penguatan
                  </h5>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700 list-disc list-inside">
                    {selectedAiModal.analysis.analisis_kompetensi.kelemahan.map(
                      (w, idx) => (
                        <li key={idx}>{w}</li>
                      )
                    )}
                  </ul>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-indigo-50 border border-indigo-200">
                <h5 className="text-xs font-semibold text-indigo-800">
                  Rekomendasi Belajar
                </h5>
                <ol className="mt-2 space-y-1.5 text-sm text-slate-800 list-decimal list-inside">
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
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dry-Run Pra-Publikasi */}
      <ExamDryRunModal
        exam={dryRunExam}
        questions={questions}
        onClose={() => setDryRunExam(null)}
      />
    </>
  );
};
