import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Users,
  BarChart3,
  Radio,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useAdminDashboard } from '../../context/AdminDashboardContext';
import { PageHeader } from '../ui/PageHeader';
import { Card } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';

export const AdminBerandaTab: React.FC = () => {
  const {
    exams,
    activeBankQuestions,
    students,
    results,
    activeStudentsCount,
    countStatusDiblokir,
    countStatusSelesai,
    setActiveTab,
  } = useAdminDashboard();

  const activeExams = useMemo(
    () => exams.filter((e) => (e.status_ujian || 'DRAF') === 'AKTIF'),
    [exams]
  );

  // Determine the single clearest next step for the teacher
  const nextStep = useMemo(() => {
    if (activeBankQuestions.length === 0) {
      return {
        title: 'Mulai dengan mengisi Bank Soal',
        description:
          'Belum ada butir soal aktif. Unggah soal dari file Word (.docx Garuda CBT), Excel/CSV, atau ketik soal secara manual.',
        ctaLabel: 'Buka Bank Soal',
        targetTab: 'soal' as const,
        statusText: 'Persiapan Soal',
        statusTone: 'warning' as const,
      };
    }

    if (exams.length === 0 || activeExams.length === 0) {
      return {
        title: 'Aktifkan paket ujian untuk siswa',
        description: `Anda memiliki ${activeBankQuestions.length} butir soal di ${exams.length} paket. Atur jadwal dan aktifkan paket yang akan dikerjakan siswa.`,
        ctaLabel: 'Buka Paket & Jadwal',
        targetTab: 'ujian' as const,
        statusText: 'Siap Dijadwalkan',
        statusTone: 'accent' as const,
      };
    }

    if (countStatusDiblokir > 0 || activeStudentsCount > 0) {
      return {
        title:
          countStatusDiblokir > 0
            ? `Ada ${countStatusDiblokir} siswa diblokir saat ujian`
            : `${activeStudentsCount} siswa sedang mengerjakan ujian`,
        description:
          countStatusDiblokir > 0
            ? 'Periksa status siswa untuk membuka blokir, atau pantau sesi ujian yang sedang berlangsung.'
            : 'Bagikan token sesi kepada peserta dan pantau aktivitas pengerjaan secara langsung.',
        ctaLabel:
          countStatusDiblokir > 0 ? 'Kelola Siswa & Token' : 'Buka Pantau Live',
        targetTab:
          countStatusDiblokir > 0
            ? ('status_siswa' as const)
            : ('manajemen' as const),
        statusText:
          countStatusDiblokir > 0 ? 'Perlu Tindakan' : 'Ujian Berlangsung',
        statusTone:
          countStatusDiblokir > 0 ? ('danger' as const) : ('success' as const),
      };
    }

    if (results.length > 0) {
      return {
        title: 'Periksa nilai dan atur rilis pembahasan',
        description: `${results.length} hasil ujian sudah masuk. Tinjau rekap nilai, analisis butir soal, atau buka pembahasan untuk siswa.`,
        ctaLabel: 'Lihat Nilai & Laporan',
        targetTab: 'laporan' as const,
        statusText: 'Evaluasi Hasil',
        statusTone: 'success' as const,
      };
    }

    return {
      title: 'Bagikan token sesi dan siapkan peserta',
      description: `${activeExams.length} paket ujian sedang aktif untuk ${students.length} siswa terdaftar. Pastikan token sesi dan status siswa siap.`,
      ctaLabel: 'Buka Siswa & Token',
      targetTab: 'status_siswa' as const,
      statusText: 'Siap Ujian',
      statusTone: 'success' as const,
    };
  }, [
    activeBankQuestions.length,
    exams.length,
    activeExams.length,
    countStatusDiblokir,
    activeStudentsCount,
    results.length,
    students.length,
  ]);

  const summaryItems = [
    {
      label: 'Bank Soal Aktif',
      value: activeBankQuestions.length,
      detail: `${exams.length} paket tersedia`,
      icon: BookOpen,
      onClick: () => setActiveTab('soal'),
    },
    {
      label: 'Paket Ujian Aktif',
      value: activeExams.length,
      detail: `${exams.length} total paket`,
      icon: ClipboardList,
      onClick: () => setActiveTab('ujian'),
    },
    {
      label: 'Siswa Terdaftar',
      value: students.length,
      detail: `${countStatusSelesai} selesai · ${countStatusDiblokir} diblokir`,
      icon: Users,
      onClick: () => setActiveTab('status_siswa'),
    },
    {
      label: 'Hasil Ujian Masuk',
      value: results.length,
      detail: 'Rekap nilai & analisis',
      icon: BarChart3,
      onClick: () => setActiveTab('laporan'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Beranda"
        description="Ringkasan status bank soal, ujian aktif, dan hasil peserta."
        primaryAction={
          <button
            type="button"
            onClick={() => setActiveTab(nextStep.targetTab)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer transition-colors"
          >
            <span>{nextStep.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        }
      />

      {/* Ringkasan Angka Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-5 text-left transition-colors cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-600">
                  {item.label}
                </span>
                <Icon className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {item.value}
              </div>
              <div className="text-xs text-slate-500">{item.detail}</div>
            </button>
          );
        })}
      </div>

      {/* Satu Kartu Langkah Berikutnya */}
      <Card
        title="Langkah berikutnya"
        action={
          <StatusBadge tone={nextStep.statusTone}>
            {nextStep.statusText}
          </StatusBadge>
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h3 className="text-base font-semibold text-slate-900">
              {nextStep.title}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {nextStep.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab(nextStep.targetTab)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer shrink-0 transition-colors"
          >
            <span>{nextStep.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </Card>

      {/* Status Sesi Berjalan (Ringkas) */}
      {(activeStudentsCount > 0 || countStatusDiblokir > 0 || activeExams.length > 0) && (
        <Card title="Status sesi saat ini">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Radio className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-medium text-slate-700">
                  Sedang mengerjakan
                </span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {activeStudentsCount}
              </span>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span className="text-sm font-medium text-slate-700">
                  Status diblokir
                </span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {countStatusDiblokir}
              </span>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-medium text-slate-700">
                  Sudah selesai
                </span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {countStatusSelesai}
              </span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default AdminBerandaTab;
