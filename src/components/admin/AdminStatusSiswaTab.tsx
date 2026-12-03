import React, { useState, useMemo } from 'react';
import {
  Users,
  Unlock,
  Ban,
  RotateCcw,
  KeyRound,
  Trash2,
  Plus,
  Upload,
  Download,
  FileSpreadsheet,
  ShieldAlert,
  Edit3,
  Activity,
  X,
  Search,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  Zap,
  FolderCog,
  Copy,
  Check,
  RefreshCw,
  Printer,
  Layers,
} from 'lucide-react';
import {
  resolveStudentPrecisionRecord,
  downloadStudentTokenCardsPdf,
} from '../../utils/cbtPdfGenerator';
import {
  generateExamToken,
  getEffectiveExamSessionToken,
  getEffectiveMataPelajaran,
  extractTingkatFromKelas,
} from '../../utils/cbtLogic';
import {
  updateExamSessionTokenCbt,
  saveExamCbt,
  toggleExamStatusCbt,
  batchAssignPackageVariantsCbt,
} from '../../lib/cbtFirestoreService';
import { useAdminDashboard } from '../../context/AdminDashboardContext';
import { TokenAndDistributionTab } from '../TokenAndDistributionTab';
import { ExamItem } from '../../types/cbt';

export const AdminStatusSiswaTab: React.FC<{
  defaultOpenDistPanel?: boolean;
}> = ({ defaultOpenDistPanel = false }) => {
  const {
    exams,
    questions,
    results,
    students,
    filteredStudents,
    uniqueClasses,
    filterStudentTingkat,
    setFilterStudentTingkat,
    filterKelas,
    setFilterKelas,
    filterStudentStatus,
    setFilterStudentStatus,
    countStatusBelumMulai,
    countStatusSedangUjian,
    countStatusSelesai,
    countStatusDiblokir,
    studentInputMode,
    setStudentInputMode,
    studentNameInput,
    setStudentNameInput,
    studentNisnInput,
    setStudentNisnInput,
    studentClassInput,
    setStudentClassInput,
    editingStudentId,
    setEditingStudentId,
    studentCsvText,
    setStudentCsvText,
    replaceExistingStudents,
    setReplaceExistingStudents,
    isUploadingStudentsCsv,
    isSavingStudent,
    studentFeedback,
    newClassNameInput,
    setNewClassNameInput,
    renamingClassTarget,
    setRenamingClassTarget,
    renameClassValue,
    setRenameClassValue,
    handleAddNewClass,
    handleRenameClassSubmit,
    handleDeleteClass,
    handleDownloadClassStudentsExcel,
    handleExportStudentsExcel,
    handleBulkUpdateStudentStatus,
    handleSaveStudent,
    handleStudentCsvFileChange,
    handleUploadStudentCsvSubmit,
    handleDownloadSampleStudentCsv,
    handleDownloadStudentTemplateExcel,
    handleUpdateStudentStatus,
    handleRegenerateToken,
    handleDeleteStudent,
    onRefreshData,
  } = useAdminDashboard();

  const [selectedStudentForLog, setSelectedStudentForLog] = useState<
    (typeof students)[number] | null
  >(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isStudentFormOpen, setIsStudentFormOpen] = useState(false);
  const [isClassManagerOpen, setIsClassManagerOpen] = useState(false);
  const [showAdvancedDistPanel, setShowAdvancedDistPanel] = useState(
    defaultOpenDistPanel
  );
  const [lockingDistExamId, setLockingDistExamId] = useState<number | null>(
    null
  );

  // State untuk manajemen cepat Token Sesi Ujian langsung di halaman ini
  const [updatingTokenExamId, setUpdatingTokenExamId] = useState<number | null>(null);
  const [editingTokenExamId, setEditingTokenExamId] = useState<number | null>(null);
  const [customTokenDraft, setCustomTokenDraft] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [quickActionBanner, setQuickActionBanner] = useState<string | null>(null);
  const [isProcessingBulkStatus, setIsProcessingBulkStatus] = useState<boolean>(false);

  const visibleStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredStudents;
    return filteredStudents.filter(
      (st) =>
        st.nama.toLowerCase().includes(q) ||
        st.kelas.toLowerCase().includes(q) ||
        (st.nisn || '').toLowerCase().includes(q) ||
        (st.token_ujian || '').toLowerCase().includes(q) ||
        (st.password_login || '').toLowerCase().includes(q)
    );
  }, [filteredStudents, searchQuery]);

  const blockedStudentsInScope = useMemo(
    () => visibleStudents.filter((s) => s.status_ujian === 'Diblokir'),
    [visibleStudents]
  );

  const activeExamStudentsInScope = useMemo(
    () => visibleStudents.filter((s) => s.status_ujian === 'Sedang Ujian'),
    [visibleStudents]
  );

  const finishedStudentsInScope = useMemo(
    () => visibleStudents.filter((s) => s.status_ujian === 'Selesai'),
    [visibleStudents]
  );

  const handleCopyText = (text: string, keyId: string) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text);
      setCopiedKey(keyId);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === keyId ? null : prev));
      }, 1800);
    } catch {}
  };

  // Acak Token Sesi Ujian 1-Klik langsung dari Pusat Kontrol
  const handleQuickRandomizeExamToken = async (exam: ExamItem) => {
    setUpdatingTokenExamId(exam.id);
    setQuickActionBanner(null);
    try {
      const nextToken = generateExamToken();
      await updateExamSessionTokenCbt(exam, nextToken);
      await onRefreshData();
      setQuickActionBanner(
        `Token Sesi Ujian "${exam.judul_ujian}" berhasil diganti menjadi: ${nextToken}`
      );
    } finally {
      setUpdatingTokenExamId(null);
    }
  };

  // Simpan Token Sesi Ujian Manual 1-Klik
  const handleQuickSaveCustomExamToken = async (exam: ExamItem) => {
    const clean = customTokenDraft.trim().toUpperCase();
    if (clean.length < 4) return;
    setUpdatingTokenExamId(exam.id);
    setQuickActionBanner(null);
    try {
      await updateExamSessionTokenCbt(exam, clean);
      setEditingTokenExamId(null);
      setCustomTokenDraft('');
      await onRefreshData();
      setQuickActionBanner(
        `Token Sesi Ujian "${exam.judul_ujian}" berhasil disimpan menjadi: ${clean}`
      );
    } finally {
      setUpdatingTokenExamId(null);
    }
  };

  // 1-Klik: Kunci & Distribusikan HANYA Paket Ujian Ini Saja (Tanpa Diacak ke Paket Lain)
  const handleQuickDistributeOnlySingleExam = async (chosenExam: ExamItem) => {
    setLockingDistExamId(chosenExam.id);
    setQuickActionBanner(null);
    try {
      const chosenMapel = getEffectiveMataPelajaran(chosenExam);
      const chosenKode = (chosenExam.kode_paket || 'PAKET-A').toUpperCase();
      const chosenLetter = (chosenKode.slice(-1) as 'A' | 'B' | 'C' | 'D') || 'A';
      const targetStudents = students.filter((st) => {
        if (
          chosenExam.target_tingkat &&
          chosenExam.target_tingkat !== 'SEMUA'
        ) {
          return (
            extractTingkatFromKelas(st.kelas) === chosenExam.target_tingkat
          );
        }
        return true;
      });

      for (const ex of exams) {
        if (Number(ex.id) === Number(chosenExam.id)) continue;
        const sameMapel =
          getEffectiveMataPelajaran(ex).toUpperCase() ===
          chosenMapel.toUpperCase();
        const sameTingkat =
          ex.target_tingkat === chosenExam.target_tingkat ||
          ex.target_tingkat === 'SEMUA' ||
          chosenExam.target_tingkat === 'SEMUA';
        if (sameMapel && sameTingkat && (ex.status_ujian || 'AKTIF') === 'AKTIF') {
          await toggleExamStatusCbt(ex, 'DRAF');
        }
      }

      await saveExamCbt(
        {
          judul_ujian: chosenExam.judul_ujian,
          durasi_menit: chosenExam.durasi_menit,
          target_tingkat: chosenExam.target_tingkat || '10',
          target_kelas: chosenExam.target_kelas || 'SEMUA',
          kategori_ujian: chosenExam.kategori_ujian,
          status_ujian: 'AKTIF',
          target_rombel: Array.isArray(chosenExam.target_rombel)
            ? chosenExam.target_rombel
            : [],
          acak_soal: chosenExam.acak_soal,
          acak_opsi: chosenExam.acak_opsi,
          kode_paket: chosenKode,
          mode_multi_paket: false,
          jumlah_paket: 1,
          token_sesi:
            chosenExam.token_sesi || getEffectiveExamSessionToken(chosenExam),
          tampilkan_nilai: chosenExam.tampilkan_nilai !== false,
          pengumuman: chosenExam.pengumuman || '',
          mata_pelajaran: chosenMapel,
          distribusi_paket_mode: 'TUNGGAL_PAKET_INI',
          target_siswa_ids: targetStudents.map((s) => Number(s.id)),
          mode_rilis_pembahasan:
            chosenExam.mode_rilis_pembahasan || 'TUNGGU_UJIAN_SELESAI',
          rilis_pembahasan: Boolean(chosenExam.rilis_pembahasan),
        },
        chosenExam.id
      );

      if (targetStudents.length > 0) {
        await batchAssignPackageVariantsCbt(
          targetStudents.map((st) => ({
            ...st,
            kode_soal: chosenKode,
            variasi_paket: chosenLetter,
          }))
        );
      }

      await onRefreshData();
      setQuickActionBanner(
        `BERHASIL DIKUNCI: 100% siswa target (${targetStudents.length} siswa) sekarang HANYA menerima paket "${chosenExam.judul_ujian}" (${chosenKode} · Token: ${getEffectiveExamSessionToken(chosenExam)}) tanpa diacak ke paket lain.`
      );
    } finally {
      setLockingDistExamId(null);
    }
  };

  // Aksi Massal 1: Buka Blokir Semua Siswa yang Terblokir
  const handleBulkUnblockAll = async () => {
    const targets =
      blockedStudentsInScope.length > 0
        ? blockedStudentsInScope
        : students.filter((s) => s.status_ujian === 'Diblokir');
    if (targets.length === 0) return;
    setIsProcessingBulkStatus(true);
    try {
      for (const st of targets) {
        await handleUpdateStudentStatus(st, 'Sedang Ujian');
      }
      setQuickActionBanner(
        `Berhasil membuka blokir ${targets.length} siswa. Siswa dapat langsung melanjutkan ujian.`
      );
    } finally {
      setIsProcessingBulkStatus(false);
    }
  };

  // Aksi Massal 2: Set Selesai Semua Siswa yang Sedang Ujian pada Filter Ini
  const handleBulkMarkFinished = async () => {
    if (activeExamStudentsInScope.length === 0) return;
    setIsProcessingBulkStatus(true);
    try {
      for (const st of activeExamStudentsInScope) {
        await handleUpdateStudentStatus(st, 'Selesai');
      }
      setQuickActionBanner(
        `Berhasil mengubah status ${activeExamStudentsInScope.length} siswa menjadi Selesai.`
      );
    } finally {
      setIsProcessingBulkStatus(false);
    }
  };

  // Aksi Massal 3: Reset Ujian Ulang Semua Siswa pada Filter Ini ke "Belum Mulai"
  const handleBulkResetToBelumMulai = async () => {
    await handleBulkUpdateStudentStatus('Belum Mulai');
    setQuickActionBanner(
      `Status siswa pada filter ini telah di-reset ke "Belum Mulai" (Siap Ujian / Ujian Ulang).`
    );
  };

  return (
    <div className="space-y-5">
      {/* =================================================================== */}
      {/* PANEL 1: PUSAT TOKEN UJIAN, TOKEN SISWA & KONTROL STATUS TERPADU    */}
      {/* =================================================================== */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-slate-900 text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Pusat Token &amp; Kontrol Status Siswa Terpadu</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Semua pengaturan Token Ujian, Token Login Siswa, Buka Blokir, Reset &amp; Selesai dalam 1 menu
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Token Ujian, Buka Blokir, Reset &amp; Selesai Siswa ({students.length} Peserta)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadStudentTokenCardsPdf(
                  visibleStudents.length > 0 ? visibleStudents : students,
                  {
                    kelasLabel:
                      filterKelas !== 'SEMUA'
                        ? `Kelas ${filterKelas}`
                        : 'Semua Kelas',
                    exams,
                    questions,
                    results,
                    allStudents: students,
                    includeSummaryPage: true,
                  }
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
              title="Cetak Kartu Token Login & Token Ujian Siswa (.PDF)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                Cetak Kartu Token PDF ({filterKelas !== 'SEMUA' ? filterKelas : 'Semua'})
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleExportStudentsExcel()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              <span>Unduh Excel Token &amp; Nilai</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdvancedDistPanel((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl border cursor-pointer transition-colors ${
                showAdvancedDistPanel
                  ? 'bg-emerald-600 text-white border-emerald-500 ring-2 ring-amber-300'
                  : 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white border-amber-400 shadow-2xs'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {showAdvancedDistPanel
                  ? 'Tutup Menu Distribusi Paket Pilihan'
                  : 'Menu Distribusi HANYA Paket Ujian Pilihan Saya'}
              </span>
            </button>
          </div>
        </div>

        {/* BARIS TOKEN SESI UJIAN AKTIF (BISA SALIN / ACAK / UBAH LANGSUNG DI SINI) */}
        <div className="p-4 bg-slate-50 border-b border-slate-200/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
              <span>
                Daftar Token Sesi Ujian &amp; Distribusi Paket Pilihan (Klik &ldquo;Distribusikan HANYA Paket Ini&rdquo; agar Tidak Diacak ke Paket Lain):
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Klik <strong>Distribusikan HANYA Paket Ini</strong> untuk mengunci semua siswa ke 1 paket pilihan Anda
            </span>
          </div>

          {exams.length === 0 ? (
            <div className="text-xs text-slate-500">
              Belum ada paket ujian. Silakan buat paket ujian di menu Jadwal &amp; Paket Ujian.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {exams.map((ex) => {
                const sessionToken = getEffectiveExamSessionToken(ex);
                const isEditingThis = editingTokenExamId === ex.id;
                const isUpdatingThis = updatingTokenExamId === ex.id;
                const isLockingThis = lockingDistExamId === ex.id;
                const copyId = `exam-token-${ex.id}`;

                return (
                  <div
                    key={ex.id}
                    className={`p-3 rounded-xl bg-white border flex flex-col justify-between gap-2.5 shadow-2xs ${
                      ex.distribusi_paket_mode === 'TUNGGAL_PAKET_INI' &&
                      (ex.status_ujian || 'AKTIF') === 'AKTIF'
                        ? 'border-amber-400 ring-2 ring-amber-200'
                        : 'border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1 mb-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px] font-extrabold">
                            {ex.kode_paket || 'PAKET-A'}
                          </span>
                          {ex.distribusi_paket_mode === 'TUNGGAL_PAKET_INI' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                              HANYA PAKET INI (100% SISWA)
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {ex.judul_ujian}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {getEffectiveMataPelajaran(ex)} · Kelas {ex.target_tingkat} ·{' '}
                          <span className="font-semibold text-slate-700">
                            {ex.status_ujian || 'AKTIF'}
                          </span>
                        </div>
                      </div>

                      <div className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 font-mono tabular-nums font-extrabold text-sm text-indigo-900 shrink-0">
                        {sessionToken}
                      </div>
                    </div>

                    {isEditingThis ? (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={customTokenDraft}
                          onChange={(e) =>
                            setCustomTokenDraft(e.target.value.toUpperCase())
                          }
                          placeholder="KETIK TOKEN"
                          maxLength={12}
                          className="flex-1 px-2.5 py-1 text-xs font-mono font-bold bg-slate-50 border border-indigo-400 rounded-lg uppercase"
                        />
                        <button
                          type="button"
                          disabled={isUpdatingThis}
                          onClick={() => handleQuickSaveCustomExamToken(ex)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTokenExamId(null)}
                          className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={isLockingThis}
                          onClick={() => handleQuickDistributeOnlySingleExam(ex)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-[11px] font-extrabold cursor-pointer shadow-2xs disabled:opacity-50"
                          title="Kunci & distribusikan HANYA paket ujian ini saja tanpa diacak ke paket lain"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>
                            {isLockingThis
                              ? 'Mengunci...'
                              : 'Distribusikan HANYA Paket Ini'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyText(sessionToken, copyId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                        >
                          {copiedKey === copyId ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin Token</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isUpdatingThis}
                          onClick={() => handleQuickRandomizeExamToken(ex)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${isUpdatingThis ? 'animate-spin' : ''}`}
                          />
                          <span>Acak Token</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingTokenExamId(ex.id);
                            setCustomTokenDraft(sessionToken);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Ubah</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* PANEL 2: 4 KARTU FILTER STATUS + TOMBOL BUKA BLOKIR / RESET / SELESAI */}
        {/* ================================================================= */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Kartu 1: DIBLOKIR (Prioritas Utama Pengawas) */}
            <div
              className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                filterStudentStatus === 'Diblokir'
                  ? 'bg-red-100/90 border-red-500 ring-2 ring-red-300'
                  : 'bg-red-50/70 border-red-200'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setFilterStudentStatus(
                    filterStudentStatus === 'Diblokir' ? 'SEMUA' : 'Diblokir'
                  )
                }
                className="w-full text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-red-800">
                    1. Siswa Diblokir
                  </div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-red-950 mt-0.5">
                    {countStatusDiblokir}{' '}
                    <span className="text-xs font-sans font-semibold text-red-700">
                      siswa
                    </span>
                  </div>
                </div>
                <div className="w-9 h-9 rounded-xl bg-red-200/80 text-red-800 flex items-center justify-center shrink-0">
                  <Ban className="w-4 h-4" />
                </div>
              </button>

              <button
                type="button"
                disabled={countStatusDiblokir === 0 || isProcessingBulkStatus}
                onClick={handleBulkUnblockAll}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Buka Semua Blokir ({countStatusDiblokir})</span>
              </button>
            </div>

            {/* Kartu 2: SEDANG UJIAN */}
            <div
              className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                filterStudentStatus === 'Sedang Ujian'
                  ? 'bg-blue-100/90 border-blue-500 ring-2 ring-blue-300'
                  : 'bg-blue-50/70 border-blue-200'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setFilterStudentStatus(
                    filterStudentStatus === 'Sedang Ujian' ? 'SEMUA' : 'Sedang Ujian'
                  )
                }
                className="w-full text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-blue-800">
                    2. Sedang Ujian
                  </div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-blue-950 mt-0.5">
                    {countStatusSedangUjian}{' '}
                    <span className="text-xs font-sans font-semibold text-blue-700">
                      siswa
                    </span>
                  </div>
                </div>
                <div className="w-9 h-9 rounded-xl bg-blue-200/80 text-blue-800 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
              </button>

              <button
                type="button"
                disabled={activeExamStudentsInScope.length === 0 || isProcessingBulkStatus}
                onClick={handleBulkMarkFinished}
                className="w-full py-1.5 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Set Selesai ({activeExamStudentsInScope.length})</span>
              </button>
            </div>

            {/* Kartu 3: SELESAI UJIAN */}
            <div
              className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                filterStudentStatus === 'Selesai'
                  ? 'bg-emerald-100/90 border-emerald-500 ring-2 ring-emerald-300'
                  : 'bg-emerald-50/70 border-emerald-200'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setFilterStudentStatus(
                    filterStudentStatus === 'Selesai' ? 'SEMUA' : 'Selesai'
                  )
                }
                className="w-full text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-emerald-800">
                    3. Selesai Ujian
                  </div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-950 mt-0.5">
                    {countStatusSelesai}{' '}
                    <span className="text-xs font-sans font-semibold text-emerald-700">
                      siswa
                    </span>
                  </div>
                </div>
                <div className="w-9 h-9 rounded-xl bg-emerald-200/80 text-emerald-800 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </button>

              <button
                type="button"
                disabled={finishedStudentsInScope.length === 0 || isProcessingBulkStatus}
                onClick={handleBulkResetToBelumMulai}
                className="w-full py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset / Ujian Ulang Filter Ini</span>
              </button>
            </div>

            {/* Kartu 4: BELUM MULAI */}
            <div
              className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                filterStudentStatus === 'Belum Mulai'
                  ? 'bg-slate-200/90 border-slate-500 ring-2 ring-slate-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setFilterStudentStatus(
                    filterStudentStatus === 'Belum Mulai' ? 'SEMUA' : 'Belum Mulai'
                  )
                }
                className="w-full text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-slate-700">
                    4. Belum Mulai
                  </div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                    {countStatusBelumMulai}{' '}
                    <span className="text-xs font-sans font-semibold text-slate-500">
                      siswa
                    </span>
                  </div>
                </div>
                <div className="w-9 h-9 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFilterStudentStatus('SEMUA')}
                className="w-full py-1.5 px-3 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs cursor-pointer"
              >
                Tampilkan Semua ({students.length})
              </button>
            </div>
          </div>

          {/* Bar Pencarian Cepat, Filter Kelas & Tombol Tambah Siswa / Rombel */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa / kelas / token..."
                  className="pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl w-56 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <select
                value={filterStudentTingkat}
                onChange={(e) => setFilterStudentTingkat(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="SEMUA">Semua Tingkatan</option>
                <option value="10">Kelas X (10)</option>
                <option value="11">Kelas XI (11)</option>
                <option value="12">Kelas XII (12)</option>
              </select>

              <select
                value={filterKelas}
                onChange={(e) => setFilterKelas(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="SEMUA">Semua Kelas / Rombel</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>

              <select
                value={filterStudentStatus}
                onChange={(e) => setFilterStudentStatus(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="SEMUA">Semua Status ({students.length})</option>
                <option value="Diblokir">Diblokir ({countStatusDiblokir})</option>
                <option value="Sedang Ujian">Sedang Ujian ({countStatusSedangUjian})</option>
                <option value="Selesai">Selesai ({countStatusSelesai})</option>
                <option value="Belum Mulai">Belum Mulai ({countStatusBelumMulai})</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsStudentFormOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isStudentFormOpen ? 'Tutup Form Siswa' : 'Tambah / Impor Siswa'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsClassManagerOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer"
              >
                <FolderCog className="w-3.5 h-3.5" />
                <span>Kelola Kelas ({uniqueClasses.length})</span>
              </button>
            </div>
          </div>

          {(quickActionBanner || studentFeedback) && (
            <div
              role="status"
              className={`rounded-xl p-3 text-xs font-semibold border flex items-center justify-between gap-2 ${
                studentFeedback?.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <span>{quickActionBanner || studentFeedback?.message}</span>
              {quickActionBanner && (
                <button
                  type="button"
                  onClick={() => setQuickActionBanner(null)}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* PANEL DISTRIBUSI PAKET SOAL GANJIL/GENAP LENGKAP (JIKA DIBUKA) */}
      {showAdvancedDistPanel && (
        <div className="space-y-3">
          <div className="flex items-center justify-between bg-indigo-950 text-white px-4 py-2.5 rounded-xl text-xs">
            <span className="font-bold">
              Pengaturan Detail Distribusi Paket Soal (Ganjil/Genap &amp; Cetak Kartu Per Mapel)
            </span>
            <button
              type="button"
              onClick={() => setShowAdvancedDistPanel(false)}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-bold cursor-pointer"
            >
              Tutup Panel Distribusi
            </button>
          </div>
          <TokenAndDistributionTab
            exams={exams}
            questions={questions}
            students={students}
            results={results}
            onRefreshData={onRefreshData}
          />
        </div>
      )}

      {/* Collapsible Kelola Rombel / Kelas */}
      {isClassManagerOpen && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FolderCog className="w-4 h-4 text-emerald-600" />
              <span>Kelola Daftar Rombel / Kelas ({uniqueClasses.length} Kelas)</span>
            </h3>
            <button
              type="button"
              onClick={() => setIsClassManagerOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>

          <form onSubmit={handleAddNewClass} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newClassNameInput}
              onChange={(e) => setNewClassNameInput(e.target.value)}
              placeholder="Tambah nama kelas baru (contoh: X-4 atau XI Soshum 2)"
              className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
            >
              + Tambah Kelas
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {uniqueClasses.map((cls) => (
              <div
                key={cls}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              >
                {renamingClassTarget === cls ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRenameClassSubmit(cls);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={renameClassValue}
                      onChange={(e) => setRenameClassValue(e.target.value)}
                      className="px-2 py-0.5 text-xs bg-white border border-blue-400 rounded w-28"
                    />
                    <button
                      type="submit"
                      className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingClassTarget(null)}
                      className="text-[10px] text-slate-500 cursor-pointer"
                    >
                      Batal
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="font-bold text-slate-800">{cls}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingClassTarget(cls);
                        setRenameClassValue(cls);
                      }}
                      className="p-0.5 text-slate-500 hover:text-blue-700 cursor-pointer"
                      title="Ganti nama kelas"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClass(cls)}
                      className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      title="Hapus kelas & semua siswanya"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Form Tambah / Edit / Upload Siswa */}
      {(isStudentFormOpen || Boolean(editingStudentId)) && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">
              {editingStudentId
                ? 'Edit Data Peserta Didik'
                : 'Tambah / Impor Siswa & Rombel Baru'}
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStudentInputMode('manual')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  studentInputMode === 'manual'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Input Manual
              </button>
              <button
                type="button"
                onClick={() => setStudentInputMode('csv')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  studentInputMode === 'csv'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Upload Excel / CSV Siswa
              </button>
            </div>
          </div>

          {studentInputMode === 'manual' ? (
            <form
              onSubmit={handleSaveStudent}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Lengkap Siswa
                </label>
                <input
                  type="text"
                  required
                  value={studentNameInput}
                  onChange={(e) => setStudentNameInput(e.target.value)}
                  placeholder="Contoh: Sitti Aisyah"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  NISN / No Induk
                </label>
                <input
                  type="text"
                  value={studentNisnInput}
                  onChange={(e) => setStudentNisnInput(e.target.value)}
                  placeholder="Nomor Induk Siswa"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kelas / Rombel
                </label>
                <input
                  type="text"
                  required
                  value={studentClassInput}
                  onChange={(e) => setStudentClassInput(e.target.value)}
                  placeholder="Contoh: XI Soshum 1"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  disabled={isSavingStudent}
                  className="flex-1 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {isSavingStudent
                    ? 'Menyimpan...'
                    : editingStudentId
                      ? 'Simpan Perubahan'
                      : 'Tambah Siswa'}
                </button>
                {editingStudentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudentId(null);
                      setStudentNameInput('');
                      setStudentNisnInput('');
                    }}
                    className="px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleUploadStudentCsvSubmit} className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadStudentTemplateExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template Excel (.xls)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSampleStudentCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template CSV</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-emerald-300 bg-emerald-50/30 hover:bg-emerald-50 rounded-xl p-5 text-center cursor-pointer">
                  <Upload className="w-6 h-6 text-emerald-600 mb-2" />
                  <span className="text-xs font-bold text-slate-900">
                    Pilih File Data Siswa (.xlsx, .xls, .csv)
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
                    onChange={handleStudentCsvFileChange}
                    disabled={isUploadingStudentsCsv}
                    className="hidden"
                  />
                </label>

                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={studentCsvText}
                    onChange={(e) => setStudentCsvText(e.target.value)}
                    placeholder="Atau tempelkan baris CSV siswa di sini..."
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replaceExistingStudents}
                        onChange={(e) => setReplaceExistingStudents(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Ganti / timpa database siswa lama</span>
                    </label>
                    <button
                      type="submit"
                      disabled={isUploadingStudentsCsv}
                      className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      {isUploadingStudentsCsv ? 'Mengimpor...' : 'Impor Siswa'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* PANEL 3: TABEL TERPADU TOKEN SISWA & TOMBOL AKSI 1-KLIK             */}
      {/* (Buka Blokir · Reset Ujian · Set Selesai · Blokir · Token Login)    */}
      {/* =================================================================== */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>
                Tabel Token Siswa &amp; Kontrol Status Ujian ({visibleStudents.length} Peserta)
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Setiap baris menampilkan <strong>Token Login Akun</strong>, <strong>Token Sesi Ujian</strong>, dan tombol 1-klik untuk <strong>Buka Blokir</strong>, <strong>Reset / Ujian Ulang</strong>, <strong>Set Selesai</strong>, atau <strong>Blokir</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadClassStudentsExcel(filterKelas)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Excel Filter Ini</span>
            </button>
          </div>
        </div>

        {visibleStudents.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl text-slate-500 text-xs">
            Tidak ada siswa yang sesuai dengan filter pencarian saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <th className="p-3">No / Absen</th>
                  <th className="p-3">Nama Siswa &amp; Kelas</th>
                  <th className="p-3">1. Token Login Akun Siswa</th>
                  <th className="p-3">2. Token Ujian &amp; Paket Soal</th>
                  <th className="p-3">Status &amp; Nilai</th>
                  <th className="p-3 text-right">
                    Kontrol Status 1-Klik (Buka Blokir · Reset · Selesai · Blokir)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleStudents.map((st, idx) => {
                  const rec = resolveStudentPrecisionRecord({
                    student: st,
                    allStudents: students,
                    exams,
                    questions,
                    results,
                  });
                  const isBlocked = st.status_ujian === 'Diblokir';
                  const isActiveExam = st.status_ujian === 'Sedang Ujian';
                  const isFinished = st.status_ujian === 'Selesai';
                  const isNotStarted = st.status_ujian === 'Belum Mulai';

                  const tabViolations = st.live_telemetry?.tab_violations || 0;
                  const inspectAttempts = st.live_telemetry?.inspect_attempts || 0;
                  const hasLog =
                    tabViolations > 0 ||
                    inspectAttempts > 0 ||
                    Boolean(st.live_telemetry?.last_action);

                  const loginTokenVal = st.password_login || st.token_ujian || '-';
                  const copyLoginKey = `stu-login-${st.id}`;
                  const copyExamKey = `stu-exam-${st.id}`;

                  return (
                    <tr
                      key={st.id}
                      className={`hover:bg-slate-50/90 transition-colors ${
                        isBlocked ? 'bg-red-50/50' : ''
                      }`}
                    >
                      {/* No & Absen */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-mono tabular-nums font-bold text-slate-900">
                          {idx + 1}.{' '}
                          <span className="text-indigo-700">Absen #{rec.noAbsen}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.ganjilGenapLabel}
                        </div>
                      </td>

                      {/* Nama & Kelas */}
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{st.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          Kelas <strong className="text-slate-700">{st.kelas}</strong> ·{' '}
                          <span className="font-mono">{st.nisn || `ID-${st.id}`}</span>
                        </div>
                      </td>

                      {/* 1. Token Login Akun Siswa */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-mono tabular-nums font-bold text-blue-900">
                            {loginTokenVal}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(loginTokenVal, copyLoginKey)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Salin Token Login Akun Siswa"
                          >
                            {copiedKey === copyLoginKey ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRegenerateToken(st.id, st.nama)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] cursor-pointer"
                            title="Buat Token Login Baru untuk Siswa Ini"
                          >
                            Reset Token
                          </button>
                        </div>
                      </td>

                      {/* 2. Token Sesi Ujian & Paket Soal */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-mono tabular-nums font-bold text-amber-950">
                            {rec.tokenUjianHariIni}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(rec.tokenUjianHariIni, copyExamKey)
                            }
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Salin Token Sesi Ujian"
                          >
                            {copiedKey === copyExamKey ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className="font-mono text-[11px] font-bold text-indigo-800">
                            {rec.kodePaket}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[190px] mt-0.5">
                          {rec.namaPaketSoal}
                        </div>
                      </td>

                      {/* Status Ujian & Nilai */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-lg font-bold text-[11px] border ${
                              isBlocked
                                ? 'bg-red-100 text-red-900 border-red-300'
                                : isActiveExam
                                  ? 'bg-blue-100 text-blue-900 border-blue-200'
                                  : isFinished
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {st.status_ujian}
                          </span>
                          {rec.score !== null && (
                            <span className="font-mono tabular-nums font-extrabold text-slate-900">
                              Nilai: {rec.score}
                            </span>
                          )}
                        </div>
                        {(tabViolations > 0 || inspectAttempts > 0) && (
                          <div className="text-[10px] font-mono text-rose-700 font-semibold mt-0.5">
                            Pelanggaran Tab: {tabViolations}x · Inspect: {inspectAttempts}x
                          </div>
                        )}
                      </td>

                      {/* Kontrol Status 1-Klik Lengkap */}
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {/* 1. TOMBOL BUKA BLOKIR / LANJUT UJIAN */}
                          <button
                            type="button"
                            onClick={() => handleUpdateStudentStatus(st, 'Sedang Ujian')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer transition-colors ${
                              isBlocked
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs ring-2 ring-emerald-300'
                                : isActiveExam
                                  ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                  : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
                            }`}
                            title="Buka Blokir / Set Status menjadi Sedang Ujian (jawaban siswa tetap tersimpan)"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>{isBlocked ? 'Buka Blokir' : 'Lanjut Ujian'}</span>
                          </button>

                          {/* 2. TOMBOL RESET / UJIAN ULANG (Ke Belum Mulai) */}
                          <button
                            type="button"
                            disabled={isNotStarted}
                            onClick={() => handleUpdateStudentStatus(st, 'Belum Mulai')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 disabled:opacity-40 disabled:pointer-events-none text-amber-900 border border-amber-300 font-bold text-[11px] cursor-pointer"
                            title="Reset status siswa ke Belum Mulai (untuk Ujian Ulang & otomatis rotasi paket A ↔ B)"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset / Ulang</span>
                          </button>

                          {/* 3. TOMBOL SET SELESAI */}
                          <button
                            type="button"
                            disabled={isFinished}
                            onClick={() => handleUpdateStudentStatus(st, 'Selesai')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 disabled:pointer-events-none text-emerald-900 border border-emerald-300 font-bold text-[11px] cursor-pointer"
                            title="Tandai status ujian siswa ini menjadi Selesai"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Selesai</span>
                          </button>

                          {/* 4. TOMBOL BLOKIR */}
                          <button
                            type="button"
                            disabled={isBlocked}
                            onClick={() => handleUpdateStudentStatus(st, 'Diblokir')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 disabled:opacity-40 disabled:pointer-events-none text-red-700 border border-red-200 font-bold text-[11px] cursor-pointer"
                            title="Blokir sementara akses ujian siswa ini"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Blokir</span>
                          </button>

                          {/* Log Anti-Cheat, Edit & Hapus */}
                          {hasLog && (
                            <button
                              type="button"
                              onClick={() => setSelectedStudentForLog(st)}
                              className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                              title="Lihat Detail Log Pelanggaran Anti-Cheat"
                            >
                              <Activity className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudentId(st.id);
                              setStudentNameInput(st.nama);
                              setStudentNisnInput(st.nisn || '');
                              setStudentClassInput(st.kelas);
                              setStudentInputMode('manual');
                              setIsStudentFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Edit Nama / Kelas Siswa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteStudent(st.id, st.nama)}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                            title="Hapus Siswa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Detail Log Pelanggaran Anti-Cheat */}
      {selectedStudentForLog && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs font-bold text-rose-700">
                  Rekam Jejak Keamanan &amp; Anti-Cheat Siswa
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {selectedStudentForLog.nama} ({selectedStudentForLog.kelas})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentForLog(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-xs font-bold text-amber-800">Pindah Tab / Blur</div>
                <div className="text-lg font-mono tabular-nums font-extrabold text-amber-950 mt-0.5">
                  {selectedStudentForLog.live_telemetry?.tab_violations || 0}x
                </div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <div className="text-xs font-bold text-rose-800">Inspect / Shortcut</div>
                <div className="text-lg font-mono tabular-nums font-extrabold text-rose-950 mt-0.5">
                  {selectedStudentForLog.live_telemetry?.inspect_attempts || 0}x
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-bold text-slate-600">Status Saat Ini</div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  {selectedStudentForLog.status_ujian}
                </div>
              </div>
            </div>

            {selectedStudentForLog.live_telemetry?.last_action && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="text-xs font-bold text-slate-500 mb-1">
                  Aktivitas Terakhir Tercatat
                </div>
                <div className="font-semibold text-slate-900">
                  {selectedStudentForLog.live_telemetry.last_action}
                </div>
                {selectedStudentForLog.live_telemetry.device_info && (
                  <div className="text-[11px] text-slate-500 font-mono mt-1">
                    Perangkat: {selectedStudentForLog.live_telemetry.device_info}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Kronologi Log Aktivitas ({selectedStudentForLog.live_telemetry?.recent_logs?.length || 0} entri)
              </div>
              {(selectedStudentForLog.live_telemetry?.recent_logs || []).length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Belum ada rincian log kronologi tambahan.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {(selectedStudentForLog.live_telemetry?.recent_logs || []).map((log, i) => (
                    <div
                      key={i}
                      className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                        log.action === 'violation' || log.action === 'blocked'
                          ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-slate-500 shrink-0 mt-0.5">
                        {log.timestamp}
                      </span>
                      <span className="leading-snug">{log.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={async () => {
                  await handleUpdateStudentStatus(selectedStudentForLog, 'Sedang Ujian');
                  setSelectedStudentForLog(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Buka Blokir / Lanjut Ujian</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleUpdateStudentStatus(selectedStudentForLog, 'Belum Mulai');
                  setSelectedStudentForLog(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset / Ujian Ulang</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedStudentForLog(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminStatusSiswaTab;
