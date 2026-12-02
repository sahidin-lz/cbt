import React, { useState } from 'react';
import {
  Lock,
  Unlock,
  Download,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  ShieldCheck,
  Play,
  Layers,
  Sparkles,
  ChevronUp,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAdminDashboard } from '../../context/AdminDashboardContext';
import {
  canStudentAccessExamPembahasan,
  getEffectiveMataPelajaran,
  getEffectivePembahasanReleaseMode,
  resolveSyncedStudentAnswersForExam,
} from '../../utils/cbtLogic';
import { downloadSingleStudentResultPdf } from '../../utils/cbtPdfGenerator';
import { ExamItem } from '../../types/cbt';

export const AdminKontrolRilisTab: React.FC = () => {
  const {
    exams,
    students,
    results,
    activeBankQuestions,
    availableMataPelajaran,
    filterExamTingkat,
    setFilterExamTingkat,
    filterExamMapel,
    setFilterExamMapel,
    filteredExams,
    examFeedback,
    handleUpdateExamPembahasanRelease,
    formatDistribusiLabel,
    setActiveTab,
  } = useAdminDashboard();

  const [filterOutputState, setFilterOutputState] = useState<
    'SEMUA' | 'SEMUA_KELUAR' | 'HANYA_NILAI'
  >('SEMUA');
  const [isApplyingBulk, setIsApplyingBulk] = useState(false);
  const [localBannerMsg, setLocalBannerMsg] = useState<string | null>(null);
  const [isTopBulkMinimized, setIsTopBulkMinimized] = useState(false);
  const [isBottomListMinimized, setIsBottomListMinimized] = useState(false);
  const [panelWidthMode, setPanelWidthMode] = useState<
    'full' | 'left' | 'right'
  >('full');

  const displayedExams = filteredExams.filter((ex) => {
    const isFullOut =
      ex.tampilkan_nilai !== false && canStudentAccessExamPembahasan(ex, true);
    if (filterOutputState === 'SEMUA_KELUAR') return isFullOut;
    if (filterOutputState === 'HANYA_NILAI') return !isFullOut;
    return true;
  });

  const countFullDownload = exams.filter(
    (ex) =>
      ex.tampilkan_nilai !== false && canStudentAccessExamPembahasan(ex, true)
  ).length;
  const countScoreOnly = exams.filter(
    (ex) =>
      ex.tampilkan_nilai !== false && !canStudentAccessExamPembahasan(ex, true)
  ).length;
  const countHiddenScore = exams.filter(
    (ex) => ex.tampilkan_nilai === false
  ).length;

  const handleBulkApplyMode = async (
    preset:
      | 'HANYA_NILAI_SAJA'
      | 'OTOMATIS_SAAT_SELESAI'
      | 'SEMUA_LANGSUNG_KELUAR'
      | 'TUTUP_SEMUA_SESI_DAN_BUKA'
  ) => {
    if (displayedExams.length === 0) return;
    setIsApplyingBulk(true);
    setLocalBannerMsg(null);
    try {
      for (const ex of displayedExams) {
        if (preset === 'HANYA_NILAI_SAJA') {
          await handleUpdateExamPembahasanRelease(ex, {
            mode_rilis_pembahasan: 'KUNCI_PERMANEN',
            rilis_pembahasan: false,
            tampilkan_nilai: true,
          });
        } else if (preset === 'OTOMATIS_SAAT_SELESAI') {
          await handleUpdateExamPembahasanRelease(ex, {
            mode_rilis_pembahasan: 'TUNGGU_UJIAN_SELESAI',
            rilis_pembahasan: false,
            tampilkan_nilai: true,
          });
        } else if (preset === 'SEMUA_LANGSUNG_KELUAR') {
          await handleUpdateExamPembahasanRelease(ex, {
            mode_rilis_pembahasan: 'LANGSUNG_SETELAH_SUBMIT',
            rilis_pembahasan: true,
            tampilkan_nilai: true,
          });
        } else if (preset === 'TUTUP_SEMUA_SESI_DAN_BUKA') {
          await handleUpdateExamPembahasanRelease(ex, {
            status_ujian: 'SELESAI',
            mode_rilis_pembahasan: 'TUNGGU_UJIAN_SELESAI',
            rilis_pembahasan: true,
            tampilkan_nilai: true,
          });
        }
      }
      const labelMap: Record<typeof preset, string> = {
        HANYA_NILAI_SAJA:
          'HANYA NILAI SAJA (Soal & Kunci Dikunci — PDF Siswa hanya mencetak Kartu Nilai 1 Halaman)',
        OTOMATIS_SAAT_SELESAI:
          'OTOMATIS KELUAR SEMUA SAAT UJIAN SELESAI (Selama sesi Aktif hanya keluar Nilai, saat Selesai semua download keluar)',
        SEMUA_LANGSUNG_KELUAR:
          'SEMUA DOWNLOAD LANGSUNG KELUAR (Nilai + Naskah Soal + Kunci + Pembahasan terbuka untuk siswa yang selesai)',
        TUTUP_SEMUA_SESI_DAN_BUKA:
          'UJIAN SELESAI & SEMUA DOWNLOAD DIBUKA SERENTAK untuk seluruh siswa',
      };
      setLocalBannerMsg(
        `Berhasil menerapkan aturan "${labelMap[preset]}" pada ${displayedExams.length} paket ujian.`
      );
    } finally {
      setIsApplyingBulk(false);
    }
  };

  const handleTestDownloadStudentPdf = (
    ex: ExamItem,
    includeFullQuestions: boolean
  ) => {
    const examQs = activeBankQuestions.filter(
      (q) => Number(q.exam_id) === Number(ex.id)
    );
    const sampleResult =
      results.find((r) => Number(r.exam_id) === Number(ex.id)) || null;
    const sampleStudent =
      (sampleResult &&
        students.find((s) => Number(s.id) === Number(sampleResult.student_id))) ||
      students[0] || {
        id: 1,
        nama: 'Siswa Simulasi CBT',
        kelas: ex.target_tingkat === '12' ? 'XII-1' : ex.target_tingkat === '11' ? 'XI-1' : 'X-1',
        token_ujian: 'SIMULASI',
        status_ujian: 'Selesai',
        kode_soal: ex.kode_paket || 'PAKET-A',
      };

    const scoreVal = sampleResult ? Number(sampleResult.skor_angka) || 85 : 85;
    let kategori = 'Perlu Bimbingan (D)';
    if (scoreVal >= 85) kategori = 'Sangat Baik (A)';
    else if (scoreVal >= 70) kategori = 'Baik (B)';
    else if (scoreVal >= 55) kategori = 'Cukup (C)';

    const syncedAns = resolveSyncedStudentAnswersForExam({
      questions: examQs,
      jawabanSiswa: sampleResult?.jawaban_siswa || {},
      student: sampleStudent,
      exam: ex,
      recordedScore: scoreVal,
    });

    downloadSingleStudentResultPdf({
      student: sampleStudent,
      allStudents: students.length > 0 ? students : [sampleStudent],
      exams,
      exam: ex,
      score: scoreVal,
      kategori,
      answeredCount: examQs.length || 40,
      totalQuestions: examQs.length || 40,
      tabViolations: sampleResult?.pelanggaran_tab || 0,
      submittedAt: sampleResult?.created_at,
      aiAnalysis: sampleResult?.analisis_ai || null,
      questions: includeFullQuestions ? examQs : [],
      studentAnswers: syncedAns,
      includeQuestionDetails: includeFullQuestions,
    });
  };

  return (
    <div
      className={`space-y-6 transition-all ${
        panelWidthMode === 'left'
          ? 'w-full lg:w-3/4 mr-auto'
          : panelWidthMode === 'right'
            ? 'w-full lg:w-3/4 ml-auto'
            : 'w-full'
      }`}
    >
      {/* HEADER & PENJELASAN SINGKAT MENU KHUSUS KONTROL RILIS & DOWNLOAD */}
      <div className="bg-white border border-indigo-200/90 rounded-2xl overflow-hidden shadow-2xs">
        <div className="bg-gradient-to-r from-indigo-950 via-blue-900 to-slate-900 px-6 py-5 text-white">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Menu Khusus Pengaturan Output &amp; Download Siswa</span>
                </div>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsTopBulkMinimized((p) => !p)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-amber-300 cursor-pointer"
                  >
                    {isTopBulkMinimized ? (
                      <>
                        <ChevronDown className="w-3 h-3" />
                        <span>Buka Atas</span>
                      </>
                    ) : (
                      <>
                        <ChevronUp className="w-3 h-3" />
                        <span>Minimize Atas</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBottomListMinimized((p) => !p)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-cyan-200 cursor-pointer"
                  >
                    {isBottomListMinimized ? (
                      <>
                        <ChevronDown className="w-3 h-3" />
                        <span>Buka Bawah</span>
                      </>
                    ) : (
                      <>
                        <ChevronUp className="w-3 h-3" />
                        <span>Minimize Bawah</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPanelWidthMode((p) => (p === 'left' ? 'full' : 'left'))
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white cursor-pointer"
                  >
                    <PanelLeftClose className="w-3 h-3" />
                    <span>{panelWidthMode === 'left' ? 'Penuh' : 'Kiri'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPanelWidthMode((p) =>
                        p === 'right' ? 'full' : 'right'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white cursor-pointer"
                  >
                    <PanelLeftOpen className="w-3 h-3" />
                    <span>{panelWidthMode === 'right' ? 'Penuh' : 'Kanan'}</span>
                  </button>
                </div>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                Kontrol Rilis Nilai, Soal &amp; Mode Download PDF Siswa
              </h2>
              <p className="text-xs text-blue-100/90 max-w-3xl leading-relaxed">
                Atur di satu tempat apakah saat siswa selesai mengerjakan ujian{' '}
                <strong className="text-amber-300">
                  Hanya Nilai Saja yang keluar
                </strong>{' '}
                (Kartu Bukti Selesai 1 halaman tanpa bocor soal/kunci), atau{' '}
                <strong className="text-emerald-300">
                  Semua Download Keluar
                </strong>{' '}
                (Nilai + Naskah Soal Lengkap + Jawaban Siswa + Kunci + Pembahasan).
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  Semua Download Keluar
                </div>
                <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                  {countFullDownload}{' '}
                  <span className="text-xs font-normal text-emerald-200">
                    Paket
                  </span>
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                  Hanya Nilai Saja
                </div>
                <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                  {countScoreOnly}{' '}
                  <span className="text-xs font-normal text-amber-200">
                    Paket
                  </span>
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                  Nilai Disembunyikan
                </div>
                <div className="text-xl font-extrabold font-mono text-white mt-0.5">
                  {countHiddenScore}{' '}
                  <span className="text-xs font-normal text-blue-200">
                    Paket
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* PANEL AKSI SERENTAK (1-KLIK UNTUK SEMUA PAKET UJIAN) */}
        {!isTopBulkMinimized && (
        <div className="p-5 bg-gradient-to-r from-indigo-50/70 via-blue-50/50 to-emerald-50/40 border-b border-indigo-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>
                Pengaturan Cepat 1-Klik untuk Seluruh Paket pada Filter ({displayedExams.length} Paket):
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-600">
              Hemat Kuota · Berlaku Instan ke Seluruh Perangkat Siswa
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            <button
              type="button"
              disabled={isApplyingBulk || displayedExams.length === 0}
              onClick={() => handleBulkApplyMode('HANYA_NILAI_SAJA')}
              className="p-3 rounded-xl bg-white hover:bg-amber-50 border-2 border-amber-300 text-left transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-900">
                  <Lock className="w-3 h-3 text-amber-700" />
                  <span>MODE HANYA NILAI</span>
                </span>
                <span className="text-[10px] font-bold text-amber-800">
                  Terapkan Semua
                </span>
              </div>
              <div className="text-xs font-extrabold text-slate-900 mt-1.5">
                1. Hanya Keluar Nilai Saja
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                Siswa selesai hanya melihat Skor &amp; KKM. Download PDF hanya 1 halaman Kartu Nilai tanpa soal &amp; kunci.
              </p>
            </button>

            <button
              type="button"
              disabled={isApplyingBulk || displayedExams.length === 0}
              onClick={() => handleBulkApplyMode('OTOMATIS_SAAT_SELESAI')}
              className="p-3 rounded-xl bg-white hover:bg-blue-50 border-2 border-blue-300 text-left transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-900">
                  <ShieldCheck className="w-3 h-3 text-blue-700" />
                  <span>OTOMATIS MULTI-SESI</span>
                </span>
                <span className="text-[10px] font-bold text-blue-700">
                  Terapkan Semua
                </span>
              </div>
              <div className="text-xs font-extrabold text-slate-900 mt-1.5">
                2. Tunggu Ujian Selesai Baru Keluar Semua
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                Saat sesi AKTIF hanya keluar Nilai Saja. Saat ujian ditutup (SELESAI), otomatis semua download soal &amp; pembahasan keluar.
              </p>
            </button>

            <button
              type="button"
              disabled={isApplyingBulk || displayedExams.length === 0}
              onClick={() => handleBulkApplyMode('SEMUA_LANGSUNG_KELUAR')}
              className="p-3 rounded-xl bg-white hover:bg-emerald-50 border-2 border-emerald-300 text-left transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-900">
                  <Unlock className="w-3 h-3 text-emerald-700" />
                  <span>LANGSUNG KELUAR SEMUA</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-700">
                  Terapkan Semua
                </span>
              </div>
              <div className="text-xs font-extrabold text-slate-900 mt-1.5">
                3. Semua Download Langsung Keluar
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                Begitu siswa klik Selesai Ujian, langsung keluar Nilai + Naskah Soal + Kunci Jawaban + Pembahasan Lengkap.
              </p>
            </button>

            <button
              type="button"
              disabled={isApplyingBulk || displayedExams.length === 0}
              onClick={() => handleBulkApplyMode('TUTUP_SEMUA_SESI_DAN_BUKA')}
              className="p-3 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-700 hover:from-indigo-700 hover:to-blue-800 text-white text-left transition-all cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-300 text-slate-950">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>1-KLIK SELESAIKAN UJIAN</span>
                </span>
              </div>
              <div className="text-xs font-extrabold text-white mt-1.5">
                4. Nyatakan Ujian Selesai &amp; Buka Semua Download
              </div>
              <p className="text-[11px] text-blue-100 mt-0.5 leading-snug">
                Ubah status ujian menjadi SELESAI dan buka serentak seluruh download PDF Soal + Kunci + Pembahasan ke siswa.
              </p>
            </button>
          </div>

          {(localBannerMsg || examFeedback) && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-950 flex items-center justify-between gap-2">
              <span>{localBannerMsg || examFeedback}</span>
              {localBannerMsg && (
                <button
                  type="button"
                  onClick={() => setLocalBannerMsg(null)}
                  className="text-[11px] underline text-emerald-800 cursor-pointer"
                >
                  Tutup
                </button>
              )}
            </div>
          )}
        </div>
        )}

        {/* FILTER BAR */}
        {!isBottomListMinimized && (
        <>
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-lg border border-slate-200">
            {(
              [
                ['SEMUA', 'Semua Tingkat'],
                ['10', 'Kelas X'],
                ['11', 'Kelas XI'],
                ['12', 'Kelas XII'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilterExamTingkat(val)}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  filterExamTingkat === val
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterExamMapel}
              onChange={(e) => setFilterExamMapel(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg cursor-pointer text-slate-800"
              aria-label="Filter Mata Pelajaran"
            >
              <option value="SEMUA">
                Semua Mata Pelajaran ({availableMataPelajaran.length} Mapel)
              </option>
              {availableMataPelajaran.map((mp) => (
                <option key={mp} value={mp}>
                  Mapel: {mp}
                </option>
              ))}
            </select>

            <select
              value={filterOutputState}
              onChange={(e) =>
                setFilterOutputState(
                  e.target.value as 'SEMUA' | 'SEMUA_KELUAR' | 'HANYA_NILAI'
                )
              }
              className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg cursor-pointer text-slate-800"
              aria-label="Filter Status Output Download"
            >
              <option value="SEMUA">Semua Status Output</option>
              <option value="SEMUA_KELUAR">
                Output: Semua Download Keluar (Nilai + Soal + Pembahasan)
              </option>
              <option value="HANYA_NILAI">
                Output: Hanya Nilai Saja (Soal &amp; Kunci Terkunci)
              </option>
            </select>
          </div>
        </div>

        {/* DAFTAR KARTU PENGATURAN PER PAKET UJIAN */}
        <div className="p-6 space-y-4">
          {displayedExams.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-2xl space-y-2">
              <div className="text-sm font-bold text-slate-700">
                Tidak ada paket ujian pada filter ini
              </div>
              <p className="text-xs text-slate-500">
                Ubah filter tingkatan atau buat paket ujian terlebih dahulu di menu Jadwal &amp; Paket Ujian.
              </p>
            </div>
          ) : (
            displayedExams.map((ex) => {
              const qCount = activeBankQuestions.filter(
                (q) => Number(q.exam_id) === Number(ex.id)
              ).length;
              const finishedCount = results.filter(
                (r) => Number(r.exam_id) === Number(ex.id)
              ).length;
              const releaseMode = getEffectivePembahasanReleaseMode(ex);
              const isFullDownloadOpen = canStudentAccessExamPembahasan(
                ex,
                true
              );
              const isScoreShown = ex.tampilkan_nilai !== false;
              const statusUjian = (ex.status_ujian || 'DRAF').toUpperCase();

              // Tentukan tombol mode mana yang aktif
              const activePreset =
                releaseMode === 'KUNCI_PERMANEN' && !ex.rilis_pembahasan
                  ? 'HANYA_NILAI'
                  : releaseMode === 'LANGSUNG_SETELAH_SUBMIT' ||
                      Boolean(ex.rilis_pembahasan)
                    ? 'SEMUA_LANGSUNG'
                    : 'OTOMATIS_SELESAI';

              return (
                <div
                  key={ex.id}
                  className={`rounded-2xl border-2 p-5 transition-all space-y-4 ${
                    !isScoreShown
                      ? 'border-slate-300 bg-slate-50/70'
                      : isFullDownloadOpen
                        ? 'border-emerald-300 bg-gradient-to-r from-emerald-50/40 via-white to-blue-50/30'
                        : 'border-amber-300 bg-gradient-to-r from-amber-50/40 via-white to-slate-50/40'
                  }`}
                >
                  {/* BARIS ATAS: INFO PAKET & STATUS OUTPUT SAAT INI */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-indigo-600 text-white">
                          {getEffectiveMataPelajaran(ex)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-blue-50 text-blue-800 border border-blue-200">
                          <Layers className="w-3 h-3 text-blue-600" />
                          <span>{ex.kode_paket || 'PAKET-A'}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">
                          {formatDistribusiLabel(
                            ex.target_tingkat,
                            ex.target_kelas
                          )}
                        </span>
                        <span className="text-xs font-mono text-slate-600">
                          {qCount} Soal · {finishedCount} Siswa Selesai
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        {ex.judul_ujian}
                      </h3>
                    </div>

                    {/* INDIKATOR BESAR OUTPUT YANG DITERIMA SISWA SAAT INI */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isScoreShown ? (
                        <div className="px-3.5 py-2 rounded-xl bg-slate-200 border border-slate-300 text-slate-800 flex items-center gap-2">
                          <EyeOff className="w-4 h-4 text-slate-700 shrink-0" />
                          <div className="text-left">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                              Yang Dilihat Siswa Selesai:
                            </div>
                            <div className="text-xs font-extrabold">
                              NILAI &amp; DOWNLOAD DISEMBUNYIKAN
                            </div>
                          </div>
                        </div>
                      ) : isFullDownloadOpen ? (
                        <div className="px-3.5 py-2 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 flex items-center gap-2">
                          <Unlock className="w-4 h-4 text-emerald-700 shrink-0" />
                          <div className="text-left">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                              Output Siswa Selesai Saat Ini:
                            </div>
                            <div className="text-xs font-extrabold text-emerald-950">
                              SEMUA DOWNLOAD KELUAR (NILAI + SOAL + KUNCI + PEMBAHASAN)
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="px-3.5 py-2 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 flex items-center gap-2">
                          <Lock className="w-4 h-4 text-amber-800 shrink-0" />
                          <div className="text-left">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                              Output Siswa Selesai Saat Ini:
                            </div>
                            <div className="text-xs font-extrabold text-amber-950">
                              HANYA NILAI SAJA (SOAL &amp; KUNCI TERKUNCI)
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* BARIS TENGAH: 3 TOMBOL PILIHAN MODE OUTPUT & DOWNLOAD SISWA */}
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-slate-800">
                      Pilih Apa yang Keluar di Layar &amp; Download PDF Siswa Saat Selesai Ujian:
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* PILIHAN 1: HANYA NILAI SAJA */}
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateExamPembahasanRelease(ex, {
                            mode_rilis_pembahasan: 'KUNCI_PERMANEN',
                            rilis_pembahasan: false,
                            tampilkan_nilai: true,
                          })
                        }
                        className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          activePreset === 'HANYA_NILAI'
                            ? 'border-amber-500 bg-amber-50/90 ring-2 ring-amber-300/70'
                            : 'border-slate-200 bg-white hover:border-amber-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-200/80 text-amber-950">
                              <Lock className="w-3 h-3" />
                              <span>PILIHAN 1 · HANYA NILAI SAJA</span>
                            </span>
                            {activePreset === 'HANYA_NILAI' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-600 text-white">
                                AKTIF
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 mt-2">
                            Hanya Keluar Nilai &amp; Kartu Bukti Saja
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                            Siswa hanya dapat melihat Nilai Akhir, KKM, &amp; download PDF <strong>Kartu Nilai 1 Halaman</strong>. Butir soal, kunci jawaban, &amp; pembahasan dikunci penuh.
                          </p>
                        </div>
                      </button>

                      {/* PILIHAN 2: OTOMATIS KELUAR SEMUA SAAT UJIAN SELESAI */}
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateExamPembahasanRelease(ex, {
                            mode_rilis_pembahasan: 'TUNGGU_UJIAN_SELESAI',
                            rilis_pembahasan: false,
                            tampilkan_nilai: true,
                          })
                        }
                        className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          activePreset === 'OTOMATIS_SELESAI'
                            ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-300/70'
                            : 'border-slate-200 bg-white hover:border-blue-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-900">
                              <ShieldCheck className="w-3 h-3" />
                              <span>PILIHAN 2 · OTOMATIS SAAT UJIAN SELESAI</span>
                            </span>
                            {activePreset === 'OTOMATIS_SELESAI' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white">
                                AKTIF
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 mt-2">
                            Selama Ujian Aktif Hanya Nilai, Saat Selesai Keluar Semua
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                            Selama masih ada sesi ujian berjalan (<strong>AKTIF</strong>), siswa hanya bisa download Nilai Saja. Begitu ujian ditutup (<strong>SELESAI</strong>), otomatis semua download soal &amp; pembahasan terbuka.
                          </p>
                        </div>
                      </button>

                      {/* PILIHAN 3: SEMUA DOWNLOAD LANGSUNG KELUAR */}
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateExamPembahasanRelease(ex, {
                            mode_rilis_pembahasan: 'LANGSUNG_SETELAH_SUBMIT',
                            rilis_pembahasan: true,
                            tampilkan_nilai: true,
                          })
                        }
                        className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          activePreset === 'SEMUA_LANGSUNG'
                            ? 'border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-300/70'
                            : 'border-slate-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-900">
                              <Unlock className="w-3 h-3" />
                              <span>PILIHAN 3 · SEMUA DOWNLOAD KELUAR</span>
                            </span>
                            {activePreset === 'SEMUA_LANGSUNG' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                                AKTIF
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 mt-2">
                            Semua Download Langsung Keluar (Nilai + Soal + Kunci)
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                            Siswa yang sudah selesai ujian dapat langsung melihat &amp; mendownload PDF lengkap berisi <strong>Nilai + Naskah Soal + Kunci Jawaban + Pembahasan</strong>.
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* BARIS BAWAH: SAKELAR STATUS UJIAN, VISIBILITAS NILAI & SIMULASI DOWNLOAD PDF */}
                  <div className="pt-3 border-t border-slate-200/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Status Sesi Ujian & Tombol Tandai Ujian Selesai */}
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs">
                        <span className="text-slate-500 font-semibold">
                          Status Sesi:
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-extrabold text-[11px] ${
                            statusUjian === 'AKTIF'
                              ? 'bg-emerald-100 text-emerald-800'
                              : statusUjian === 'SELESAI'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {statusUjian}
                        </span>
                        {statusUjian !== 'SELESAI' ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateExamPembahasanRelease(ex, {
                                status_ujian: 'SELESAI',
                              })
                            }
                            className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Nyatakan Ujian Selesai</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateExamPembahasanRelease(ex, {
                                status_ujian: 'AKTIF',
                              })
                            }
                            className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Buka Kembali Sesi (Aktif)</span>
                          </button>
                        )}
                      </div>

                      {/* Sakelar Tampilkan / Sembunyikan Nilai Angka */}
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateExamPembahasanRelease(ex, {
                            tampilkan_nilai: !isScoreShown,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                          isScoreShown
                            ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            : 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                        }`}
                      >
                        {isScoreShown ? (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Nilai Angka: Ditampilkan (Klik untuk Sembunyikan)</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Nilai Angka Disembunyikan (Klik untuk Tampilkan)</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* TOMBOL SIMULASI / PREVIEW DOWNLOAD PDF SISWA */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">
                        Coba Tes Download PDF Siswa:
                      </span>
                      <button
                        type="button"
                        onClick={() => handleTestDownloadStudentPdf(ex, false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer"
                        title="Coba unduh PDF versi Hanya Nilai Saja (1 Halaman Kartu Bukti tanpa soal)"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-700" />
                        <span>Tes PDF: Hanya Nilai Saja</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTestDownloadStudentPdf(ex, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-2xs"
                        title="Coba unduh PDF versi Semua Lengkap (Nilai + Naskah Soal + Kunci + Pembahasan)"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tes PDF: Semua Lengkap (+Soal &amp; Kunci)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('presentasi_pembahasan')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-2xs"
                        title="Buka tampilan Presentasi Pembahasan Soal Per Nomor untuk paket ujian ini"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        <span>Presentasi Pembahasan Per Nomor</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        </>
        )}
      </div>
    </div>
  );
};

export default AdminKontrolRilisTab;
