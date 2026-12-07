import React, { useMemo, useState } from 'react';
import {
  FileText,
  BookOpen,
  Upload,
  Plus,
  Edit3,
  Trash2,
  Eye,
  Copy,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FlaskConical,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FolderPlus,
  PenTool,
  Layers,
} from 'lucide-react';
import {
  getEffectiveMataPelajaran,
  DAFTAR_MATA_PELAJARAN_SMA,
  SOSIOLOGI_EXAM_CATEGORIES,
  generateExamToken,
} from '../../utils/cbtLogic';
import { saveExamCbt } from '../../lib/cbtFirestoreService';
import { QuestionEquationAndImageHelper } from '../QuestionEquationAndImageHelper';
import { MathAndTableRenderer } from '../MathAndTableRenderer';
import { useAdminDashboard } from '../../context/AdminDashboardContext';
import { GarudaCbtDocxImportWidget } from './GarudaCbtDocxImportModal';

type BankSoalDedicatedSubMenu =
  | 'buat_paket_baru'
  | 'upload_file_soal'
  | 'input_soal_manual'
  | 'daftar_bank_soal';

export const AdminBankSoalTab: React.FC = () => {
  const {
    exams,
    activeBankQuestions,
    currentExam,
    currentExamQuestions,
    filteredExamQuestions,
    selectedExamId,
    setSelectedExamId,
    availableMataPelajaran,
    bankSoalMapelFilter,
    setBankSoalMapelFilter,
    bankSoalTingkatFilter,
    setBankSoalTingkatFilter,
    isBankSoalDetailOpen,
    setIsBankSoalDetailOpen,
    setShowUploadPanel,
    bankSoalDeleteModal,
    setBankSoalDeleteModal,
    isDeletingBankSoal,
    isClearingExamQuestions,
    bankSoalDetailRef,
    bankSoalFeedback,
    setBankSoalFeedback,
    setQuestionInputMode,
    manualTipe,
    setManualTipe,
    manualWacana,
    setManualWacana,
    manualTeksSoal,
    setManualTeksSoal,
    manualOpsiA,
    setManualOpsiA,
    manualOpsiB,
    setManualOpsiB,
    manualOpsiC,
    setManualOpsiC,
    manualOpsiD,
    setManualOpsiD,
    manualOpsiE,
    setManualOpsiE,
    manualKunci,
    manualBobot,
    setManualBobot,
    manualPembahasan,
    setManualPembahasan,
    editingQuestionId,
    isSavingQuestion,
    filterQuestionType,
    setFilterQuestionType,
    searchQuestionQuery,
    setSearchQuestionQuery,
    copyTargetExamId,
    setCopyTargetExamId,
    isCopyingQuestions,
    questionViewMode,
    setQuestionViewMode,
    expandedQuestionIds,
    toggleExpandQuestion,
    focusedQuestionIdx,
    setFocusedQuestionIdx,
    questionPage,
    setQuestionPage,
    questionsPerPage,
    setQuestionsPerPage,
    csvText,
    setCsvText,
    replaceExistingQuestions,
    setReplaceExistingQuestions,
    questionUploadMode,
    setQuestionUploadMode,
    quickExamTitle,
    setQuickExamTitle,
    quickExamTingkat,
    setQuickExamTingkat,
    uploadStatus,
    isUploadingCsv,
    formatDistribusiLabel,
    setDryRunExam,
    onRefreshData,
    handleClearBankSoalOnly,
    handleDeleteFullBankSoal,
    handleToggleManualKunci,
    handleStartEditQuestion,
    handleCancelEditQuestion,
    handleAddManualQuestion,
    handleDeleteQuestion,
    handleClearExamQuestions,
    handleCopyQuestionsToExam,
    handleFileChange,
    handleUploadCsvSubmit,
    handleDownloadSampleCsv,
    handleDownloadQuestionTemplateExcel,
    handleDownloadWordTemplateTable,
    handleDownloadWordTemplateNumbered,
    handleDownloadEnrichmentExcel,
    handleDownloadEnrichmentWord,
    handleDownloadEnrichmentCsv,
    handleExportQuestionsWord,
    handleInsertSnippetToManualField,
    handleRemoveImagesFromManualField,
    handlePasteClipboardImage,
    handleExportQuestionsExcel,
    handleExportQuestionsCsv,
  } = useAdminDashboard();

  // Dedicated 4-Tab Sub-Menu state for creating & managing Bank Soal
  const [activeSubMenu, setActiveSubMenu] = useState<BankSoalDedicatedSubMenu>(
    exams.length === 0 ? 'buat_paket_baru' : 'buat_paket_baru'
  );

  // Local state for dedicated "+ Buat Bank Soal Baru (Wadah / Paket Soal)" form
  const [newBankTitle, setNewBankTitle] = useState('');
  const [newBankMapel, setNewBankMapel] = useState('Sosiologi');
  const [newBankKodePaket, setNewBankKodePaket] = useState('PAKET-A');
  const [newBankTingkat, setNewBankTingkat] = useState('10');
  const [newBankKategori, setNewBankKategori] = useState<string>(
    SOSIOLOGI_EXAM_CATEGORIES[0] || 'Penilaian Harian (PH / Kuis)'
  );
  const [newBankDurasi, setNewBankDurasi] = useState('60');
  const [newBankStatus, setNewBankStatus] = useState<'DRAF' | 'AKTIF'>('DRAF');
  const [nextStepAfterCreate, setNextStepAfterCreate] = useState<
    'upload_file_soal' | 'input_soal_manual'
  >('upload_file_soal');
  const [isCreatingBankPackage, setIsCreatingBankPackage] = useState(false);

  const handleCreateDedicatedBankSoalPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBankTitle.trim()) {
      setBankSoalFeedback({
        type: 'error',
        message: 'Mohon isi Nama / Judul Bank Soal terlebih dahulu.',
      });
      return;
    }

    setIsCreatingBankPackage(true);
    setBankSoalFeedback(null);
    try {
      const savedExam = await saveExamCbt(
        {
          judul_ujian: newBankTitle.trim(),
          mata_pelajaran: newBankMapel.trim() || 'Sosiologi',
          kode_paket: newBankKodePaket.trim().toUpperCase() || 'PAKET-A',
          target_tingkat: newBankTingkat,
          target_kelas: 'SEMUA',
          kategori_ujian: newBankKategori,
          durasi_menit: Number(newBankDurasi) || 60,
          status_ujian: newBankStatus,
          target_rombel: [],
          acak_soal: true,
          acak_opsi: true,
          mode_multi_paket: false,
          jumlah_paket: 1,
          token_sesi: generateExamToken(),
          tampilkan_nilai: true,
          pengumuman: '',
          distribusi_paket_mode: 'OTOMATIS_GANJIL_GENAP',
          mode_rilis_pembahasan: 'TUNGGU_UJIAN_SELESAI',
          rilis_pembahasan: false,
        },
        null
      );

      await onRefreshData();
      setSelectedExamId(savedExam.id);
      setIsBankSoalDetailOpen(true);
      setShowUploadPanel(true);

      setBankSoalFeedback({
        type: 'success',
        message: `Bank Soal "${savedExam.judul_ujian}" (${savedExam.mata_pelajaran} · Kode: ${savedExam.kode_paket}) berhasil dibuat! Silakan langsung unggah file soal Word/Excel atau ketik butir soal di bawah.`,
      });

      setNewBankTitle('');
      if (nextStepAfterCreate === 'input_soal_manual') {
        setQuestionInputMode('manual');
        setActiveSubMenu('input_soal_manual');
      } else {
        setQuestionInputMode('csv');
        setActiveSubMenu('upload_file_soal');
      }
    } catch (err: any) {
      setBankSoalFeedback({
        type: 'error',
        message: err.message || 'Gagal membuat paket Bank Soal baru.',
      });
    } finally {
      setIsCreatingBankPackage(false);
    }
  };

  const filteredBankPackages = useMemo(() => {
    return exams.filter((ex) => {
      const matchMapel =
        bankSoalMapelFilter === 'SEMUA' ||
        getEffectiveMataPelajaran(ex).toUpperCase() ===
          bankSoalMapelFilter.toUpperCase();
      const matchTingkat =
        bankSoalTingkatFilter === 'SEMUA' ||
        ex.target_tingkat === bankSoalTingkatFilter ||
        ex.target_tingkat === 'SEMUA';
      return matchMapel && matchTingkat;
    });
  }, [exams, bankSoalMapelFilter, bankSoalTingkatFilter]);

  const effectivePerPage =
    questionViewMode === 'lengkap'
      ? Math.max(questionsPerPage, 999)
      : questionsPerPage;
  const totalPages = Math.max(
    1,
    Math.ceil(filteredExamQuestions.length / Math.max(1, effectivePerPage))
  );
  const safePage = Math.min(questionPage, totalPages);
  const paginatedQuestions = useMemo(() => {
    const start = (safePage - 1) * effectivePerPage;
    return filteredExamQuestions.slice(start, start + effectivePerPage);
  }, [filteredExamQuestions, safePage, effectivePerPage]);

  const focusedQuestion =
    filteredExamQuestions[focusedQuestionIdx] ||
    filteredExamQuestions[0] ||
    null;

  const currentExamPembahasanCount = useMemo(() => {
    return currentExamQuestions.filter((q) =>
      Boolean(q.data_opsi?.pembahasan?.trim())
    ).length;
  }, [currentExamQuestions]);

  const openPackageDetail = (examId: number) => {
    setSelectedExamId(examId);
    setIsBankSoalDetailOpen(true);
    window.setTimeout(() => {
      bankSoalDetailRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
  };

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* PUSAT MENU KHUSUS BUAT & KELOLA BANK SOAL (4 SUB-MENU TERPADU)        */}
      {/* ===================================================================== */}
      <div className="bg-white border-2 border-amber-300 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-amber-500 via-orange-600 to-indigo-800 px-5 py-4 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/20 text-amber-100 text-[11px] font-extrabold uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Menu Khusus Buat &amp; Kelola Bank Soal Terpadu</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Pusat Pembuatan Bank Soal, Upload Word/Excel &amp; Input Pembahasan
            </h2>
            <p className="text-xs text-amber-100/95">
              Pilih salah satu dari <strong>4 Menu Khusus Bank Soal</strong> di bawah untuk membuat wadah Bank Soal baru, mengunggah file Word/Excel/CSV, atau mengetik soal manual per nomor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <GarudaCbtDocxImportWidget
              variant="header-button"
              exams={exams}
              activeBankQuestions={activeBankQuestions}
              selectedExamId={selectedExamId}
              setSelectedExamId={setSelectedExamId}
              quickExamTitle={quickExamTitle}
              quickExamTingkat={quickExamTingkat}
              onRefreshData={onRefreshData}
              onFeedback={(fb) => setBankSoalFeedback(fb)}
            />
            <button
              type="button"
              onClick={() => handleExportQuestionsExcel(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-xl cursor-pointer shadow-2xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor Semua Bank Soal (.xls)</span>
            </button>
          </div>
        </div>

        {/* 4 TOMBOL SUB-MENU KHUSUS BANK SOAL */}
        <div className="p-3.5 bg-amber-50/60 border-b border-amber-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSubMenu('buat_paket_baru')}
            className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
              activeSubMenu === 'buat_paket_baru'
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-600 shadow-xs ring-2 ring-amber-300'
                : 'bg-white hover:bg-amber-50/70 text-slate-800 border-amber-200'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubMenu === 'buat_paket_baru'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              <FolderPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-snug">
                1. + Buat Bank Soal Baru
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  activeSubMenu === 'buat_paket_baru'
                    ? 'text-amber-100'
                    : 'text-slate-500'
                }`}
              >
                Buat wadah/paket Bank Soal baru per Mapel &amp; Kelas
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuestionInputMode('csv');
              setShowUploadPanel(true);
              setActiveSubMenu('upload_file_soal');
            }}
            className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
              activeSubMenu === 'upload_file_soal'
                ? 'bg-gradient-to-r from-indigo-600 to-blue-700 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-300'
                : 'bg-white hover:bg-indigo-50/70 text-slate-800 border-indigo-200'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubMenu === 'upload_file_soal'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              <Upload className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-snug">
                2. Upload Word / Excel / CSV
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  activeSubMenu === 'upload_file_soal'
                    ? 'text-indigo-100'
                    : 'text-slate-500'
                }`}
              >
                Impor soal massal &amp; unduh template pembahasan
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuestionInputMode('manual');
              setShowUploadPanel(true);
              setActiveSubMenu('input_soal_manual');
            }}
            className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
              activeSubMenu === 'input_soal_manual'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-300'
                : 'bg-white hover:bg-emerald-50/70 text-slate-800 border-emerald-200'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubMenu === 'input_soal_manual'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <PenTool className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-snug">
                3. Ketik Soal &amp; Pembahasan Manual
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  activeSubMenu === 'input_soal_manual'
                    ? 'text-emerald-100'
                    : 'text-slate-500'
                }`}
              >
                Input butir soal, gambar, rumus &amp; kunci per nomor
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubMenu('daftar_bank_soal')}
            className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
              activeSubMenu === 'daftar_bank_soal'
                ? 'bg-gradient-to-r from-slate-800 to-slate-900 text-white border-slate-800 shadow-xs ring-2 ring-slate-300'
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeSubMenu === 'daftar_bank_soal'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-snug">
                4. Daftar Bank Soal ({exams.length} Paket)
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  activeSubMenu === 'daftar_bank_soal'
                    ? 'text-slate-300'
                    : 'text-slate-500'
                }`}
              >
                Kelola {activeBankQuestions.length} butir soal aktif &amp; coba ujian
              </div>
            </div>
          </button>
        </div>

        {/* PANEL UTAMA IMPORT WORD (.DOCX) TEMPLATE GARUDA CBT + DRAG & DROP + MODAL PREVIEW */}
        <div className="px-5 pt-4">
          <GarudaCbtDocxImportWidget
            variant="dropzone-panel"
            exams={exams}
            activeBankQuestions={activeBankQuestions}
            selectedExamId={selectedExamId}
            setSelectedExamId={setSelectedExamId}
            quickExamTitle={quickExamTitle}
            quickExamTingkat={quickExamTingkat}
            onRefreshData={onRefreshData}
            onFeedback={(fb) => setBankSoalFeedback(fb)}
          />
        </div>

        {/* NOTIFIKASI STATUS / FEEDBACK */}
        {(bankSoalFeedback || uploadStatus) && (
          <div className="px-5 pt-4">
            <div
              role="status"
              className={`rounded-xl p-3.5 text-xs font-semibold flex items-start justify-between gap-3 border ${
                (bankSoalFeedback || uploadStatus)?.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {(bankSoalFeedback || uploadStatus)?.type === 'error' ? (
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <span>{(bankSoalFeedback || uploadStatus)?.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setBankSoalFeedback(null)}
                className="text-[11px] font-bold underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* SUB-MENU 1: FORM KHUSUS BUAT BANK SOAL / PAKET BARU                 */}
        {/* =================================================================== */}
        {activeSubMenu === 'buat_paket_baru' && (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                  LANGKAH 1 · BUAT WADAH / PAKET BANK SOAL BARU
                </span>
                <h3 className="text-base font-extrabold text-slate-900 mt-1">
                  Form Khusus Buat Bank Soal Baru
                </h3>
                <p className="text-xs text-slate-600">
                  Isi nama Bank Soal, mata pelajaran, dan tingkat kelas di bawah ini. Setelah klik <strong>Buat Bank Soal Baru</strong>, Anda langsung diarahkan untuk mengisi/mengunggah butir soalnya.
                </p>
              </div>
              {exams.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuestionInputMode('csv');
                      setShowUploadPanel(true);
                      setActiveSubMenu('upload_file_soal');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
                  >
                    Sudah Punya Paket? Langsung Upload Soal →
                  </button>
                </div>
              )}
            </div>

            <form
              onSubmit={handleCreateDedicatedBankSoalPackage}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Nama / Judul Bank Soal Baru <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newBankTitle}
                    onChange={(e) => setNewBankTitle(e.target.value)}
                    placeholder="Contoh: Bank Soal Sosiologi Kelas X - Bab Interaksi Sosial (PTS Ganjil)"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-amber-300 focus:border-amber-500 rounded-xl font-semibold text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Mata Pelajaran
                  </label>
                  <select
                    value={newBankMapel}
                    onChange={(e) => setNewBankMapel(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  >
                    {DAFTAR_MATA_PELAJARAN_SMA.map((mp) => (
                      <option key={mp} value={mp}>
                        {mp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Kode Paket Bank Soal
                  </label>
                  <input
                    type="text"
                    value={newBankKodePaket}
                    onChange={(e) =>
                      setNewBankKodePaket(e.target.value.toUpperCase())
                    }
                    placeholder="PAKET-A / SOS-X-01"
                    className="w-full px-3.5 py-2.5 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Target Tingkatan Kelas
                  </label>
                  <select
                    value={newBankTingkat}
                    onChange={(e) => setNewBankTingkat(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  >
                    <option value="10">Tingkat 1 — Kelas X (10)</option>
                    <option value="11">Tingkat 2 — Kelas XI (11)</option>
                    <option value="12">Tingkat 3 — Kelas XII (12)</option>
                    <option value="SEMUA">Semua Tingkatan (X, XI, XII)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Kategori Evaluasi / Ujian
                  </label>
                  <select
                    value={newBankKategori}
                    onChange={(e) => setNewBankKategori(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  >
                    {SOSIOLOGI_EXAM_CATEGORIES.map((kat) => (
                      <option key={kat} value={kat}>
                        {kat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Durasi Ujian Default (Menit)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    value={newBankDurasi}
                    onChange={(e) => setNewBankDurasi(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Status Awal Paket
                  </label>
                  <select
                    value={newBankStatus}
                    onChange={(e) =>
                      setNewBankStatus(e.target.value as 'DRAF' | 'AKTIF')
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  >
                    <option value="DRAF">
                      DRAF — Simpan di Bank Soal Dulu (Aman Sebelum Ujian)
                    </option>
                    <option value="AKTIF">
                      AKTIF — Langsung Aktifkan untuk Sesi Ujian Siswa
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Setelah Bank Soal Dibuat, Lanjut Ke:
                  </label>
                  <select
                    value={nextStepAfterCreate}
                    onChange={(e) =>
                      setNextStepAfterCreate(
                        e.target.value as
                          | 'upload_file_soal'
                          | 'input_soal_manual'
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-amber-50 border border-amber-300 rounded-xl font-extrabold text-amber-950"
                  >
                    <option value="upload_file_soal">
                      Upload File Soal Word (.docx) / Excel / CSV
                    </option>
                    <option value="input_soal_manual">
                      Ketik Butir Soal &amp; Pembahasan Manual Per Nomor
                    </option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  Token sesi ujian &amp; struktur bank soal akan dibuat otomatis dan langsung terpilih.
                </span>
                <button
                  type="submit"
                  disabled={isCreatingBankPackage}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold text-xs sm:text-sm shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {isCreatingBankPackage
                      ? 'Membuat Bank Soal...'
                      : '+ Simpan & Buat Bank Soal Baru (Lanjut Isi Soal)'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* =================================================================== */}
        {/* SUB-MENU 2 & 3: UPLOAD WORD/EXCEL/CSV ATAU KETIK SOAL MANUAL        */}
        {/* =================================================================== */}
        {(activeSubMenu === 'upload_file_soal' ||
          activeSubMenu === 'input_soal_manual') && (
          <div className="p-5 sm:p-6 space-y-5">
            {/* PILIH PAKET BANK SOAL TUJUAN */}
            <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-indigo-950">
                  Pilih Paket Bank Soal Tujuan (Tempat Menyimpan Butir Soal):
                </label>
                <p className="text-[11px] text-indigo-800">
                  Soal yang Anda unggah atau ketik di bawah akan disimpan ke dalam paket Bank Soal yang dipilih ini.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {exams.length > 0 ? (
                  <select
                    value={currentExam?.id || ''}
                    onChange={(e) => setSelectedExamId(Number(e.target.value))}
                    className="px-3.5 py-2 text-xs font-extrabold bg-white border-2 border-indigo-400 rounded-xl text-slate-900 min-w-[260px]"
                  >
                    {exams.map((ex) => {
                      const qCount = activeBankQuestions.filter(
                        (q) => Number(q.exam_id) === Number(ex.id)
                      ).length;
                      return (
                        <option key={ex.id} value={ex.id}>
                          [{ex.kode_paket || 'PAKET-A'}] {ex.judul_ujian} (
                          {getEffectiveMataPelajaran(ex)} · {qCount} Soal)
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <span className="text-xs font-bold text-amber-900 bg-amber-100 px-3 py-1.5 rounded-lg">
                    Belum ada paket (otomatis dibuat dari Judul Paket Cepat di bawah)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setActiveSubMenu('buat_paket_baru')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Buat Paket Bank Soal Baru</span>
                </button>
              </div>
            </div>

            {!currentExam && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
                <div>
                  <label className="block text-[11px] font-bold text-amber-900 mb-1">
                    Judul Paket Cepat (otomatis dibuat saat simpan soal)
                  </label>
                  <input
                    type="text"
                    value={quickExamTitle}
                    onChange={(e) => setQuickExamTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-amber-900 mb-1">
                    Tingkatan Target
                  </label>
                  <select
                    value={quickExamTingkat}
                    onChange={(e) => setQuickExamTingkat(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
                  >
                    <option value="SEMUA">Semua Tingkatan</option>
                    <option value="10">Tingkat 1 (X)</option>
                    <option value="11">Tingkat 2 (XI)</option>
                    <option value="12">Tingkat 3 (XII)</option>
                  </select>
                </div>
              </div>
            )}

            {activeSubMenu === 'upload_file_soal' ? (
              <form onSubmit={handleUploadCsvSubmit} className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Box 1: Template Gabungan (Soal Baru + Pembahasan) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">
                        1. Template Baru (Soal + Pembahasan Bergabung)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                        Upload Soal Baru
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Gunakan template ini saat mengunggah paket soal baru yang sudah dilengkapi kolom/baris <strong>Pembahasan</strong>.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadWordTemplateTable}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template Word Tabel (.doc)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadWordTemplateNumbered}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template Word Bernomor (.doc)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadQuestionTemplateExcel}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template Excel 12 Kolom (.xls)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSampleCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template CSV</span>
                      </button>
                    </div>
                  </div>

                  {/* Box 2: Template Pelengkap Soal yang Sudah Ada / Sedang Berjalan */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-950">
                        2. Template Melengkapi Pembahasan Soal yang Sudah Ada
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                        Aman untuk Ujian Berjalan ({currentExamQuestions.length} Soal)
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-900">
                      Unduh template yang <strong>sudah berisi {currentExamQuestions.length} soal dari paket &quot;{currentExam?.judul_ujian || 'Aktif'}&quot;</strong>. Anda cukup mengisi kolom <strong>Pembahasan</strong> lalu upload kembali — ID soal &amp; nilai siswa dijamin tidak berubah.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadEnrichmentWord}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template Pelengkap Word (.doc)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadEnrichmentExcel}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template Pelengkap Excel (.xls)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadEnrichmentCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Template Pelengkap CSV (.csv)</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pilihan Mode Upload / Sinkronisasi Pembahasan */}
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
                  <label className="block text-xs font-extrabold text-slate-900">
                    Mode Impor &amp; Sinkronisasi Soal / Pembahasan:
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {[
                      {
                        id: 'smart_merge' as const,
                        title: 'Gabung & Lengkapi Otomatis (Rekomendasi)',
                        desc: 'Soal yang sudah ada dilengkapi pembahasannya; soal baru otomatis ditambahkan.',
                      },
                      {
                        id: 'enrich_only' as const,
                        title: 'Khusus Lengkapi Soal yang Sudah Ada',
                        desc: 'Hanya memperbarui pembahasan pada soal yang sudah ada di paket ini.',
                      },
                      {
                        id: 'replace' as const,
                        title: 'Ganti / Timpa Seluruh Soal Paket Ini',
                        desc: 'Menghapus semua soal lama di paket ini dan menggantinya dengan soal baru.',
                      },
                    ].map((modeOpt) => {
                      const activeMode = replaceExistingQuestions
                        ? 'replace'
                        : questionUploadMode;
                      const isSelected = activeMode === modeOpt.id;
                      return (
                        <button
                          key={modeOpt.id}
                          type="button"
                          onClick={() => {
                            setQuestionUploadMode(modeOpt.id);
                            setReplaceExistingQuestions(modeOpt.id === 'replace');
                          }}
                          className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : 'bg-white text-slate-800 border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          <div className="text-xs font-extrabold">
                            {modeOpt.title}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              isSelected ? 'text-indigo-100' : 'text-slate-500'
                            }`}
                          >
                            {modeOpt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50 rounded-xl p-6 text-center cursor-pointer transition-colors">
                    <Upload className="w-7 h-7 text-indigo-600 mb-2" />
                    <span className="text-xs font-extrabold text-slate-900">
                      Klik untuk Pilih File Soal Word / Excel / CSV (.docx, .doc, .xlsx, .xls, .csv)
                    </span>
                    <span className="text-[11px] text-slate-500 mt-1">
                      Langsung memproses soal, gambar, tabel, rumus &amp; pembahasan ke paket &quot;{currentExam?.judul_ujian || quickExamTitle}&quot;
                    </span>
                    <input
                      type="file"
                      accept=".docx,.doc,.xlsx,.xls,.csv,.txt"
                      onChange={handleFileChange}
                      disabled={isUploadingCsv}
                      className="hidden"
                    />
                  </label>

                  <div className="space-y-2">
                    <textarea
                      rows={5}
                      value={csvText}
                      onChange={(e) => setCsvText(e.target.value)}
                      placeholder="Atau tempelkan data CSV soal + pembahasan (pemisah titik koma ;) di sini..."
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Paket Tujuan:{' '}
                        <strong className="text-indigo-700">
                          {currentExam?.judul_ujian || quickExamTitle}
                        </strong>
                      </span>
                      <button
                        type="submit"
                        disabled={isUploadingCsv}
                        className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl cursor-pointer"
                      >
                        {isUploadingCsv
                          ? 'Memproses Soal & Pembahasan...'
                          : 'Proses Soal & Pembahasan Sekarang'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddManualQuestion} className="space-y-4">
                <QuestionEquationAndImageHelper
                  wacana={manualWacana}
                  teksSoal={manualTeksSoal}
                  opsiA={manualOpsiA}
                  opsiB={manualOpsiB}
                  opsiC={manualOpsiC}
                  opsiD={manualOpsiD}
                  opsiE={manualOpsiE}
                  pembahasan={manualPembahasan}
                  onInsertToField={handleInsertSnippetToManualField}
                  onRemoveImagesFromField={handleRemoveImagesFromManualField}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tipe Soal
                    </label>
                    <select
                      value={manualTipe}
                      onChange={(e) =>
                        setManualTipe(e.target.value as 'PG' | 'Kompleks')
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                    >
                      <option value="PG">PG Biasa (1 Jawaban Benar)</option>
                      <option value="Kompleks">
                        PG Kompleks (Multi-Jawaban Humanis)
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Bobot Poin
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={manualBobot}
                      onChange={(e) => setManualBobot(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Kunci Jawaban
                    </label>
                    <div className="flex items-center gap-1.5 pt-1">
                      {(['A', 'B', 'C', 'D', 'E'] as const).map((letter) => {
                        const active = manualKunci.includes(letter);
                        return (
                          <button
                            key={letter}
                            type="button"
                            onClick={() => handleToggleManualKunci(letter)}
                            className={`w-8 h-8 rounded-lg text-xs font-extrabold border cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {letter}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Wacana / Stimulus Panjang / Gambar (Opsional — mendukung paste gambar Ctrl+V)
                  </label>
                  <textarea
                    rows={3}
                    value={manualWacana}
                    onChange={(e) => setManualWacana(e.target.value)}
                    onPaste={(e) => handlePasteClipboardImage(e, 'wacana')}
                    placeholder="Tulis teks wacana, tabel HTML, atau paste gambar stimulus di sini..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Teks Pertanyaan Utama (Wajib)
                  </label>
                  <textarea
                    rows={3}
                    value={manualTeksSoal}
                    onChange={(e) => setManualTeksSoal(e.target.value)}
                    onPaste={(e) => handlePasteClipboardImage(e, 'teks_soal')}
                    placeholder="Tulis pertanyaan soal..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      key: 'opsi_a' as const,
                      label: 'Opsi A',
                      val: manualOpsiA,
                      set: setManualOpsiA,
                    },
                    {
                      key: 'opsi_b' as const,
                      label: 'Opsi B',
                      val: manualOpsiB,
                      set: setManualOpsiB,
                    },
                    {
                      key: 'opsi_c' as const,
                      label: 'Opsi C',
                      val: manualOpsiC,
                      set: setManualOpsiC,
                    },
                    {
                      key: 'opsi_d' as const,
                      label: 'Opsi D',
                      val: manualOpsiD,
                      set: setManualOpsiD,
                    },
                    {
                      key: 'opsi_e' as const,
                      label: 'Opsi E',
                      val: manualOpsiE,
                      set: setManualOpsiE,
                    },
                  ].map((opt) => (
                    <div key={opt.key}>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        {opt.label}
                      </label>
                      <input
                        type="text"
                        value={opt.val}
                        onChange={(e) => opt.set(e.target.value)}
                        onPaste={(e) => handlePasteClipboardImage(e, opt.key)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-emerald-950">
                    Pembahasan &amp; Rasional Jawaban (Opsional — Mendukung Rumus{' '}
                    <code className="font-mono">$...$</code>, Kimia{' '}
                    <code className="font-mono">\ce&#123;...&#125;</code> &amp; Paste Gambar Ctrl+V)
                  </label>
                  <textarea
                    rows={3}
                    value={manualPembahasan}
                    onChange={(e) => setManualPembahasan(e.target.value)}
                    onPaste={(e) => handlePasteClipboardImage(e, 'pembahasan')}
                    placeholder="Tuliskan penjelasan / langkah penyelesaian mengapa kunci jawaban tersebut benar..."
                    className="w-full px-3 py-2 text-xs bg-white border border-emerald-300 rounded-xl"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={isSavingQuestion}
                    className="px-5 py-2.5 text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl cursor-pointer shadow-2xs"
                  >
                    {isSavingQuestion
                      ? 'Menyimpan...'
                      : editingQuestionId
                        ? 'Simpan Perubahan Soal & Pembahasan'
                        : '+ Simpan Butir Soal & Pembahasan ke Bank Soal'}
                  </button>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={handleCancelEditQuestion}
                      className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* DAFTAR PAKET BANK SOAL TERDAFTAR & FILTER                             */}
      {/* ===================================================================== */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-900">
              Daftar Paket Bank Soal Terdaftar ({exams.length} Paket ·{' '}
              {activeBankQuestions.length} Butir Soal Aktif)
            </h3>
            <p className="text-xs text-slate-600">
              Klik <strong>Kelola / Detail</strong> untuk melihat daftar soal di bawah, atau klik <strong>+ Isi / Upload Soal</strong> pada kartu paket yang diinginkan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSubMenu('buat_paket_baru')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-white bg-amber-500 hover:bg-amber-600 rounded-xl shadow-2xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Buat Bank Soal Baru</span>
            </button>
            <select
              value={bankSoalMapelFilter}
              onChange={(e) => setBankSoalMapelFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
            >
              <option value="SEMUA">Semua Mata Pelajaran</option>
              {availableMataPelajaran.map((m) => (
                <option key={m} value={m}>
                  Mapel: {m}
                </option>
              ))}
            </select>
            <select
              value={bankSoalTingkatFilter}
              onChange={(e) => setBankSoalTingkatFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
            >
              <option value="SEMUA">Semua Tingkatan (X / XI / XII)</option>
              <option value="10">Tingkat 1 (Kelas X)</option>
              <option value="11">Tingkat 2 (Kelas XI)</option>
              <option value="12">Tingkat 3 (Kelas XII)</option>
            </select>
          </div>
        </div>

        {/* Daftar Kartu Paket Soal */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBankPackages.map((ex) => {
            const pkgQuestions = activeBankQuestions.filter(
              (q) => Number(q.exam_id) === Number(ex.id)
            );
            const count = pkgQuestions.length;
            const pembahasanFilledCount = pkgQuestions.filter((q) =>
              Boolean(q.data_opsi?.pembahasan?.trim())
            ).length;
            const isSelected = currentExam?.id === ex.id;
            return (
              <div
                key={ex.id}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/40 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                        {ex.kode_paket || 'PAKET-A'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ex.status_ujian === 'AKTIF'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ex.status_ujian === 'SELESAI'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ex.status_ujian || 'DRAF'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                        {getEffectiveMataPelajaran(ex)}
                      </span>
                      {count > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            pembahasanFilledCount === count
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : pembahasanFilledCount > 0
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Pembahasan: {pembahasanFilledCount}/{count}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 truncate">
                      {ex.judul_ujian}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatDistribusiLabel(
                        ex.target_tingkat,
                        ex.target_kelas
                      )}{' '}
                      · {ex.durasi_menit} Menit
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-mono text-xs font-extrabold shrink-0">
                    {count} Soal
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openPackageDetail(ex.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Kelola / Detail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExamId(ex.id);
                      setQuestionInputMode('csv');
                      setQuestionUploadMode('smart_merge');
                      setReplaceExistingQuestions(false);
                      setShowUploadPanel(true);
                      setActiveSubMenu('upload_file_soal');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Word/Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExamId(ex.id);
                      setQuestionInputMode('manual');
                      setShowUploadPanel(true);
                      setActiveSubMenu('input_soal_manual');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Ketik Soal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDryRunExam(ex)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 cursor-pointer"
                    title="Simulasi / Coba Ujian (Dry-Run) sebelum publikasi"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    <span>Coba Ujian</span>
                  </button>
                  <button
                    type="button"
                    disabled={count === 0 || isClearingExamQuestions}
                    onClick={() =>
                      handleClearBankSoalOnly(ex.id, ex.judul_ujian)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                    title="Kosongkan butir soal saja, paket ujian tetap tersimpan"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBankSoalDeleteModal({
                        examId: ex.id,
                        title: ex.judul_ujian,
                        questionCount: count,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 cursor-pointer"
                    title="Hapus Paket & Bank Soal"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detail Lengkap Soal pada Paket Terpilih */}
      {currentExam && (
        <div
          ref={bankSoalDetailRef}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-2xs"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono text-xs font-extrabold">
                  {currentExam.kode_paket || 'PAKET-A'}
                </span>
                <span className="text-xs font-bold text-slate-500">
                  {currentExamQuestions.length} Butir Soal Aktif
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                    currentExamQuestions.length > 0 &&
                    currentExamPembahasanCount === currentExamQuestions.length
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {currentExamPembahasanCount}/{currentExamQuestions.length} Soal Ada Pembahasan
                </span>
                <button
                  type="button"
                  onClick={() => setIsBankSoalDetailOpen((p) => !p)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  {isBankSoalDetailOpen ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Ringkas Panel</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Buka Detail Soal</span>
                    </>
                  )}
                </button>
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Detail Bank Soal &amp; Pembahasan: {currentExam.judul_ujian}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setQuestionInputMode('manual');
                  setShowUploadPanel(true);
                  setActiveSubMenu('input_soal_manual');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Tambah Soal ke Paket Ini</span>
              </button>
              {currentExamQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuestionInputMode('csv');
                    setQuestionUploadMode('enrich_only');
                    setReplaceExistingQuestions(false);
                    setShowUploadPanel(true);
                    setActiveSubMenu('upload_file_soal');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 cursor-pointer"
                  title="Download template soal yang sudah ada lalu upload kembali dengan pembahasan"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Lengkapi Pembahasan Massal</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDryRunExam(currentExam)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Coba Ujian (Dry-Run)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportQuestionsExcel(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportQuestionsWord}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word</span>
              </button>
              <button
                type="button"
                onClick={handleExportQuestionsCsv}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={
                  currentExamQuestions.length === 0 || isClearingExamQuestions
                }
                onClick={handleClearExamQuestions}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 disabled:opacity-40 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Kosongkan Soal Paket Ini</span>
              </button>
            </div>
          </div>

          {/* Salin Soal ke Paket Lain & Filter Tampilan */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuestionQuery}
                  onChange={(e) => setSearchQuestionQuery(e.target.value)}
                  placeholder="Cari teks / wacana soal..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={filterQuestionType}
                onChange={(e) =>
                  setFilterQuestionType(
                    e.target.value as 'SEMUA' | 'PG' | 'Kompleks'
                  )
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-semibold"
              >
                <option value="SEMUA">Semua Tipe</option>
                <option value="PG">PG Biasa</option>
                <option value="Kompleks">PG Kompleks</option>
              </select>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                {(
                  [
                    { id: 'lengkap', label: 'Detail Memanjang' },
                    { id: 'ringkas', label: 'Ringkas' },
                    { id: 'per_soal', label: 'Per Soal' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setQuestionViewMode(mode.id);
                      setIsBankSoalDetailOpen(true);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      questionViewMode === mode.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {exams.length > 1 && currentExamQuestions.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  value={copyTargetExamId ?? ''}
                  onChange={(e) =>
                    setCopyTargetExamId(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg max-w-[200px]"
                >
                  <option value="">Salin ke Paket Lain...</option>
                  {exams
                    .filter((e) => e.id !== currentExam.id)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.judul_ujian}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!copyTargetExamId || isCopyingQuestions}
                  onClick={handleCopyQuestionsToExam}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{isCopyingQuestions ? 'Menyalin...' : 'Salin'}</span>
                </button>
              </div>
            )}
          </div>

          {filteredExamQuestions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">
                Belum ada butir soal aktif pada paket &quot;{currentExam.judul_ujian}&quot;.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuestionInputMode('csv');
                    setActiveSubMenu('upload_file_soal');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload File Soal Word / Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuestionInputMode('manual');
                    setActiveSubMenu('input_soal_manual');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  <PenTool className="w-4 h-4" />
                  <span>+ Ketik Soal &amp; Pembahasan Manual</span>
                </button>
              </div>
            </div>
          ) : questionViewMode === 'per_soal' && focusedQuestion ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">
                  Menampilkan Soal {focusedQuestionIdx + 1} dari{' '}
                  {filteredExamQuestions.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={focusedQuestionIdx <= 0}
                    onClick={() =>
                      setFocusedQuestionIdx((i) => Math.max(0, i - 1))
                    }
                    className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      focusedQuestionIdx >= filteredExamQuestions.length - 1
                    }
                    onClick={() =>
                      setFocusedQuestionIdx((i) =>
                        Math.min(filteredExamQuestions.length - 1, i + 1)
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <QuestionDetailCard
                q={focusedQuestion}
                index={focusedQuestionIdx}
                isExpanded
                onEdit={() => {
                  handleStartEditQuestion(focusedQuestion);
                  setActiveSubMenu('input_soal_manual');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onDelete={() => handleDeleteQuestion(focusedQuestion.id)}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedQuestions.map((q, idx) => {
                const absIdx = (safePage - 1) * effectivePerPage + idx;
                const isExpanded =
                  questionViewMode === 'lengkap' ||
                  isBankSoalDetailOpen ||
                  expandedQuestionIds.includes(q.id);
                return (
                  <QuestionDetailCard
                    key={q.id}
                    q={q}
                    index={absIdx}
                    isExpanded={isExpanded}
                    onToggleExpand={
                      questionViewMode === 'ringkas'
                        ? () => toggleExpandQuestion(q.id)
                        : undefined
                    }
                    onEdit={() => {
                      handleStartEditQuestion(q);
                      setActiveSubMenu('input_soal_manual');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onDelete={() => handleDeleteQuestion(q.id)}
                  />
                );
              })}

              {totalPages > 1 && questionViewMode !== 'lengkap' && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">
                    Halaman {safePage} / {totalPages} (
                    {filteredExamQuestions.length} soal)
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={questionsPerPage}
                      onChange={(e) => {
                        setQuestionsPerPage(Number(e.target.value));
                        setQuestionPage(1);
                      }}
                      className="px-2 py-1 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value={10}>10 / hal</option>
                      <option value={25}>25 / hal</option>
                      <option value={50}>50 / hal</option>
                      <option value={999}>Semua</option>
                    </select>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setQuestionPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 border border-slate-200 rounded-lg disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setQuestionPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="px-2.5 py-1 border border-slate-200 rounded-lg disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Konfirmasi Hapus Paket / Kosongkan Soal */}
      {bankSoalDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-red-600 shrink-0" />
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-slate-900">
                  Kelola Penghapusan Paket Bank Soal
                </h4>
                <p className="text-xs text-slate-600">
                  Paket <strong>{bankSoalDeleteModal.title}</strong> memiliki{' '}
                  <strong>{bankSoalDeleteModal.questionCount} butir soal</strong>
                  . Anda dapat mengosongkan soal saja agar paket tetap ada, atau menghapus permanen (tersimpan di Arsip 30 Hari).
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBankSoalDeleteModal(null)}
                className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isClearingExamQuestions}
                onClick={() =>
                  handleClearBankSoalOnly(
                    bankSoalDeleteModal.examId,
                    bankSoalDeleteModal.title
                  )
                }
                className="px-3.5 py-2 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-xl cursor-pointer"
              >
                Kosongkan Soal Saja
              </button>
              <button
                type="button"
                disabled={isDeletingBankSoal}
                onClick={() =>
                  handleDeleteFullBankSoal(
                    bankSoalDeleteModal.examId,
                    bankSoalDeleteModal.title
                  )
                }
                className="px-3.5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                {isDeletingBankSoal
                  ? 'Menghapus...'
                  : 'Hapus Paket (Arsip 30 Hari)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface QuestionDetailCardProps {
  q: ReturnType<typeof useAdminDashboard>['activeBankQuestions'][number];
  index: number;
  isExpanded: boolean;
  onToggleExpand?: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const QuestionDetailCard: React.FC<QuestionDetailCardProps> = ({
  q,
  index,
  isExpanded,
  onToggleExpand,
  onEdit,
  onDelete,
}) => {
  const isKompleks =
    q.tipe_soal === 'Kompleks' || (q.kunci_jawaban?.length || 0) > 1;
  const hasPembahasan = Boolean(q.data_opsi?.pembahasan?.trim());
  return (
    <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-white space-y-3 hover:border-indigo-300 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-xs font-extrabold">
            No. {index + 1}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
            {q.data_opsi?.id_soal_csv || `Q-${q.id}`}
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
              isKompleks
                ? 'bg-violet-100 text-violet-800'
                : 'bg-blue-100 text-blue-800'
            }`}
          >
            {isKompleks ? 'PG Kompleks' : 'PG Biasa'} · Bobot{' '}
            {q.bobot || (isKompleks ? 3 : 2)}
          </span>
          {(q.version || 1) > 1 && (
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono text-[11px] font-extrabold">
              {q.version_label || `soal_v${q.version}`}
            </span>
          )}
          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[11px] font-bold">
            Kunci: {q.kunci_jawaban?.join(', ') || '-'}
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
              hasPembahasan
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {hasPembahasan ? '✓ Ada Pembahasan' : 'Belum Ada Pembahasan'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              {isExpanded ? 'Tutup' : 'Detail'}
            </button>
          )}
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>
              {hasPembahasan ? 'Edit Soal / Pembahasan' : '+ Isi Pembahasan'}
            </span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="text-sm font-semibold text-slate-900">
        <MathAndTableRenderer content={q.teks_soal} />
      </div>

      {isExpanded && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          {q.data_opsi?.wacana && (
            <div className="rounded-lg bg-indigo-50/50 border border-indigo-200 p-3 text-xs text-slate-800">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-800 mb-1">
                Wacana / Stimulus
              </div>
              <MathAndTableRenderer content={q.data_opsi.wacana} />
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {(['A', 'B', 'C', 'D', 'E'] as const).map((optKey) => {
              const val = q.data_opsi?.opsi?.[optKey];
              if (!val) return null;
              const isKunci = q.kunci_jawaban?.includes(optKey);
              return (
                <div
                  key={optKey}
                  className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                    isKunci
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded font-mono font-extrabold flex items-center justify-center shrink-0 ${
                      isKunci
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    {optKey}
                  </span>
                  <div className="flex-1 pt-0.5">
                    <MathAndTableRenderer content={val} inline />
                  </div>
                </div>
              );
            })}
          </div>

          {hasPembahasan ? (
            <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3.5 text-xs text-slate-800 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-900">
                  Pembahasan &amp; Rasional Jawaban (Kunci:{' '}
                  {q.kunci_jawaban?.join(', ') || '-'})
                </span>
                <button
                  type="button"
                  onClick={onEdit}
                  className="text-[11px] font-bold text-emerald-800 hover:underline cursor-pointer"
                >
                  Ubah Pembahasan
                </button>
              </div>
              <div className="text-slate-800 leading-relaxed">
                <MathAndTableRenderer
                  content={q.data_opsi?.pembahasan || ''}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50/60 border border-dashed border-amber-300 p-3 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-900 font-medium">
                Soal ini belum memiliki pembahasan tertulis.
              </span>
              <button
                type="button"
                onClick={onEdit}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
              >
                + Tambah Pembahasan
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminBankSoalTab;
