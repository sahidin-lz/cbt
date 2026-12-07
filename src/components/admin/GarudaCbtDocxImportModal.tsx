import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  X,
  Download,
  Loader2,
  Sparkles,
  Image as ImageIcon,
  Sigma,
  Languages,
  Save,
  RefreshCw,
  FolderPlus,
} from 'lucide-react';
import {
  GarudaDocxParseResult,
  parseGarudaCbtDocxFile,
  downloadSampleGarudaCbtDocxTemplate,
} from '../../utils/garudaCbtDocxParser';
import {
  saveExamCbt,
  uploadQuestionsCsvCbt,
} from '../../lib/cbtFirestoreService';
import {
  getEffectiveMataPelajaran,
  generateExamToken,
  SOSIOLOGI_EXAM_CATEGORIES,
} from '../../utils/cbtLogic';
import { ExamItem, QuestionItem } from '../../types/cbt';
import { MathAndTableRenderer } from '../MathAndTableRenderer';

interface GarudaCbtDocxImportProps {
  exams: ExamItem[];
  activeBankQuestions: QuestionItem[];
  selectedExamId: number | null;
  setSelectedExamId: (id: number) => void;
  quickExamTitle: string;
  quickExamTingkat: string;
  onRefreshData: () => Promise<void>;
  onFeedback: (feedback: { type: 'success' | 'error'; message: string }) => void;
  variant?: 'header-button' | 'dropzone-panel';
}

export const GarudaCbtDocxImportWidget: React.FC<GarudaCbtDocxImportProps> = ({
  exams,
  activeBankQuestions,
  selectedExamId,
  setSelectedExamId,
  quickExamTitle,
  quickExamTingkat,
  onRefreshData,
  onFeedback,
  variant = 'dropzone-panel',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] =
    useState<GarudaDocxParseResult | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Target exam & mode inside preview modal
  const [targetExamId, setTargetExamId] = useState<number | 'NEW'>(
    selectedExamId || (exams[0]?.id ?? 'NEW')
  );
  const [newPackageTitle, setNewPackageTitle] = useState(
    quickExamTitle || 'Bank Soal Import Garuda CBT'
  );
  const [newPackageMapel, setNewPackageMapel] = useState('Sosiologi');
  const [newPackageKode, setNewPackageKode] = useState('GARUDA-01');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [isSavingToBank, setIsSavingToBank] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [filterJenis, setFilterJenis] = useState<number | 'ALL'>('ALL');

  const syncDefaultTargetExam = () => {
    if (selectedExamId && exams.some((e) => Number(e.id) === Number(selectedExamId))) {
      setTargetExamId(selectedExamId);
    } else if (exams.length > 0) {
      setTargetExamId(exams[0].id);
    } else {
      setTargetExamId('NEW');
    }
  };

  const processDocxFile = async (file: File) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'docx') {
      const msg = `File "${file.name}" bukan format .docx. Harap pilih file Microsoft Word (.docx) berformat tabel Garuda CBT.`;
      setParseError(msg);
      onFeedback({ type: 'error', message: msg });
      return;
    }

    setIsParsing(true);
    setParseError(null);
    try {
      const parsed = await parseGarudaCbtDocxFile(file);
      syncDefaultTargetExam();
      setPreviewResult(parsed);
      setFilterJenis('ALL');
      setIsModalOpen(true);

      if (parsed.questions.length === 0 && parsed.warnings.length > 0) {
        setParseError(parsed.warnings[0]);
      }
    } catch (err: any) {
      const errMsg =
        err?.message ||
        'Gagal mengekstrak file Word (.docx) Garuda CBT. Pastikan file tidak rusak.';
      setParseError(errMsg);
      onFeedback({ type: 'error', message: errMsg });
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      await processDocxFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      await processDocxFile(droppedFile);
    }
  };

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await downloadSampleGarudaCbtDocxTemplate();
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleSaveToBankSoal = async () => {
    if (!previewResult || previewResult.questions.length === 0) return;

    setIsSavingToBank(true);
    try {
      let finalExamId: number;
      let finalExamTitle = '';

      if (targetExamId === 'NEW' || exams.length === 0) {
        const titleToUse =
          newPackageTitle.trim() ||
          `Bank Soal Garuda CBT (${previewResult.fileName.replace(/\.docx$/i, '')})`;
        const createdExam = await saveExamCbt(
          {
            judul_ujian: titleToUse,
            mata_pelajaran: newPackageMapel.trim() || 'Sosiologi',
            kode_paket: newPackageKode.trim().toUpperCase() || 'GARUDA-01',
            target_tingkat: quickExamTingkat || 'SEMUA',
            target_kelas: 'SEMUA',
            kategori_ujian:
              SOSIOLOGI_EXAM_CATEGORIES[0] || 'Penilaian Harian (PH / Kuis)',
            durasi_menit: 60,
            status_ujian: 'DRAF',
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
        finalExamId = createdExam.id;
        finalExamTitle = createdExam.judul_ujian;
      } else {
        finalExamId = Number(targetExamId);
        const found = exams.find((e) => Number(e.id) === finalExamId);
        finalExamTitle = found?.judul_ujian || `Paket #${finalExamId}`;
      }

      const existingQuestionsForTarget = activeBankQuestions.filter(
        (q) => Number(q.exam_id) === Number(finalExamId)
      );

      const uploadOutcome = await uploadQuestionsCsvCbt(
        finalExamId,
        previewResult.csvRepresentation,
        replaceExisting,
        existingQuestionsForTarget,
        { mode: replaceExisting ? 'replace' : 'smart_merge' }
      );

      await onRefreshData();
      setSelectedExamId(finalExamId);
      setIsModalOpen(false);
      setPreviewResult(null);

      onFeedback({
        type: 'success',
        message: `Berhasil menyimpan ${uploadOutcome.insertedCount || previewResult.questions.length} soal dari "${previewResult.fileName}" (Format Garuda CBT .docx) ke Bank Soal "${finalExamTitle}"!`,
      });
    } catch (err: any) {
      onFeedback({
        type: 'error',
        message:
          err?.message ||
          'Terjadi kesalahan saat menyimpan hasil import Garuda CBT ke Bank Soal.',
      });
    } finally {
      setIsSavingToBank(false);
    }
  };

  const filteredQuestions =
    previewResult?.questions.filter((q) =>
      filterJenis === 'ALL' ? true : q.jenisCode === filterJenis
    ) || [];

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {variant === 'header-button' ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isParsing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 rounded-xl cursor-pointer shadow-xs border border-emerald-300/60 disabled:opacity-60"
        >
          {isParsing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileText className="w-4 h-4" />
          )}
          <span>
            {isParsing
              ? 'Membaca Word Garuda CBT...'
              : 'Import Word (Garuda CBT)'}
          </span>
        </button>
      ) : (
        <div className="rounded-2xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-50/90 via-white to-emerald-50/70 p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-[11px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Parser Khusus Word (.docx) Template Garuda CBT</span>
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                Import Soal dari Word (.docx) Template Garuda CBT (JSZip + DOMParser Native)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mendukung tabel multi-baris standar Garuda CBT (<code className="px-1 py-0.5 rounded bg-slate-100 font-mono font-bold text-indigo-800">NO</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 font-mono font-bold text-indigo-800">SOAL</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 font-mono font-bold text-indigo-800">JENIS</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 font-mono font-bold text-indigo-800">OPSI</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 font-mono font-bold text-indigo-800">JAWABAN</code>), ekstraksi gambar otomatis (kompresi Canvas ≤ 800px), rumus <strong>Word Equation (OMML → MathML)</strong>, serta <strong>Bahasa Arab &amp; Harakat RTL</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={isDownloadingTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-300 cursor-pointer shadow-2xs disabled:opacity-50"
              >
                {isDownloadingTemplate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Unduh Contoh Template .docx Garuda CBT</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isParsing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {isParsing
                    ? 'Mengekstrak XML & Media...'
                    : 'Import Word (Garuda CBT)'}
                </span>
              </button>
            </div>
          </div>

          {/* DRAG & DROP AREA .DOCX GARUDA CBT */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !isParsing && fileInputRef.current?.click()}
            className={`relative rounded-xl border-2 border-dashed p-6 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/90 ring-4 ring-emerald-200/70'
                : 'border-indigo-300 bg-white/90 hover:bg-indigo-50/50 hover:border-indigo-500'
            }`}
          >
            <div className="flex flex-col items-center justify-center space-y-2">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                  isDragging
                    ? 'bg-emerald-600 text-white'
                    : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                {isParsing ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-900">
                {isParsing
                  ? 'Sedang Membaca word/document.xml, Media Gambar & Equation OMML...'
                  : 'Tarik & Lepaskan (Drag & Drop) File Word (.docx) Template Garuda CBT di Sini'}
              </div>
              <p className="text-[11px] text-slate-500 max-w-2xl">
                Atau klik area ini untuk memilih file <strong className="text-indigo-700">.docx</strong> dari komputer Anda. Setelah file dipilih, <strong>Modal Preview</strong> akan terbuka otomatis sebelum disimpan ke Bank Soal.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Gambar &lt;a:blip&gt; Auto-Compress</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                  <Sigma className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Equation &lt;m:oMath&gt; → MathML</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                  <Languages className="w-3.5 h-3.5 text-amber-600" />
                  <span>Arab &amp; Harakat RTL (Amiri / Noto Naskh)</span>
                </span>
              </div>
            </div>
          </div>

          {parseError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL PREVIEW HASIL PARSING WORD (.DOCX) GARUDA CBT                   */}
      {/* ===================================================================== */}
      {isModalOpen && previewResult && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="garuda-cbt-preview-modal-title"
        >
          <div className="bg-white border-2 border-indigo-300 rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* HEADER MODAL */}
            <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-emerald-800 px-5 py-4 text-white flex items-center justify-between gap-4 shrink-0">
              <div className="space-y-0.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/15 text-emerald-200 text-[11px] font-extrabold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Preview Import Word (.docx) Template Garuda CBT</span>
                </div>
                <h2
                  id="garuda-cbt-preview-modal-title"
                  className="text-base sm:text-lg font-extrabold truncate"
                >
                  File: {previewResult.fileName} —{' '}
                  {previewResult.stats.totalQuestions} Butir Soal Terbaca
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isParsing || isSavingToBank}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ganti File .docx</span>
                </button>
                <button
                  type="button"
                  onClick={() => !isSavingToBank && setIsModalOpen(false)}
                  disabled={isSavingToBank}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Tutup Preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* RINGKASAN STATISTIK & PENGATURAN TUJUAN SIMPAN */}
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-4 shrink-0">
              {/* Baris Ringkasan Jumlah Soal & Media */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                <div className="p-2.5 rounded-xl bg-indigo-600 text-white">
                  <div className="text-[10px] font-bold uppercase text-indigo-100">
                    Total Soal
                  </div>
                  <div className="text-lg font-extrabold">
                    {previewResult.stats.totalQuestions}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">
                    1 · PG Biasa
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {previewResult.stats.pgCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">
                    2 · PG Kompleks
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {previewResult.stats.pgKompleksCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">
                    3 · Menjodohkan
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {previewResult.stats.menjodohkanCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">
                    4/5 · Isian &amp; Esai
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {previewResult.stats.isianCount +
                      previewResult.stats.uraianCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[10px] font-bold text-blue-700">
                    Gambar Terkompresi
                  </div>
                  <div className="text-base font-extrabold text-blue-900">
                    {previewResult.stats.imagesExtracted}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-700">
                    Rumus MathML
                  </div>
                  <div className="text-base font-extrabold text-emerald-900">
                    {previewResult.stats.equationsConverted}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-800">
                    Teks Arab RTL
                  </div>
                  <div className="text-base font-extrabold text-amber-950">
                    {previewResult.stats.arabicBlocksDetected}
                  </div>
                </div>
              </div>

              {/* Pilihan Paket Bank Soal Tujuan & Mode Simpan */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end bg-white p-3.5 rounded-xl border border-indigo-200">
                <div className="lg:col-span-6 space-y-1">
                  <label className="block text-xs font-extrabold text-slate-800">
                    Simpan ke Paket Bank Soal Tujuan:
                  </label>
                  <select
                    value={targetExamId}
                    onChange={(e) =>
                      setTargetExamId(
                        e.target.value === 'NEW' ? 'NEW' : Number(e.target.value)
                      )
                    }
                    className="w-full px-3 py-2 text-xs font-extrabold bg-indigo-50/70 border border-indigo-300 rounded-xl text-slate-900"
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
                    <option value="NEW">
                      + Buat Paket Bank Soal Baru untuk Hasil Import Ini
                    </option>
                  </select>
                </div>

                {targetExamId === 'NEW' ? (
                  <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Nama Paket Bank Soal Baru
                      </label>
                      <input
                        type="text"
                        value={newPackageTitle}
                        onChange={(e) => setNewPackageTitle(e.target.value)}
                        placeholder="Contoh: Bank Soal Garuda CBT"
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-amber-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Kode Paket
                      </label>
                      <input
                        type="text"
                        value={newPackageKode}
                        onChange={(e) =>
                          setNewPackageKode(e.target.value.toUpperCase())
                        }
                        className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-amber-300 rounded-xl"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="lg:col-span-6 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReplaceExisting(false)}
                      className={`flex-1 px-3 py-2 rounded-xl text-xs font-extrabold border text-left cursor-pointer ${
                        !replaceExisting
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <div>Gabung / Tambahkan Soal</div>
                      <div
                        className={`text-[10px] font-normal ${
                          !replaceExisting ? 'text-indigo-100' : 'text-slate-500'
                        }`}
                      >
                        Tambahkan ke soal yang sudah ada
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplaceExisting(true)}
                      className={`flex-1 px-3 py-2 rounded-xl text-xs font-extrabold border text-left cursor-pointer ${
                        replaceExisting
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <div>Ganti / Timpa Semua Soal</div>
                      <div
                        className={`text-[10px] font-normal ${
                          replaceExisting ? 'text-amber-100' : 'text-slate-500'
                        }`}
                      >
                        Hapus soal lama di paket ini
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* Filter Jenis Soal di Preview */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600 mr-1">
                    Filter Jenis Soal:
                  </span>
                  {[
                    { id: 'ALL' as const, label: `Semua (${previewResult.questions.length})` },
                    { id: 1 as const, label: `1=PG (${previewResult.stats.pgCount})` },
                    {
                      id: 2 as const,
                      label: `2=PG Kompleks (${previewResult.stats.pgKompleksCount})`,
                    },
                    {
                      id: 3 as const,
                      label: `3=Menjodohkan (${previewResult.stats.menjodohkanCount})`,
                    },
                    {
                      id: 4 as const,
                      label: `4=Isian (${previewResult.stats.isianCount})`,
                    },
                    {
                      id: 5 as const,
                      label: `5=Uraian/Esai (${previewResult.stats.uraianCount})`,
                    },
                  ].map((tab) => (
                    <button
                      key={String(tab.id)}
                      type="button"
                      onClick={() => setFilterJenis(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                        filterJenis === tab.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] text-slate-500">
                  Periksa gambar, teks Arab RTL, rumus MTK &amp; highlight kunci jawaban di bawah sebelum klik <strong>Simpan ke Bank Soal</strong>.
                </span>
              </div>
            </div>

            {/* DAFTAR SOAL HASIL PARSING (SCROLLABLE PREVIEW) */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 bg-slate-100/70">
              {previewResult.warnings.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Catatan Pembacaan File:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5">
                    {previewResult.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {filteredQuestions.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-sm font-extrabold text-slate-800">
                    Tidak ada butir soal untuk filter ini.
                  </div>
                </div>
              ) : (
                filteredQuestions.map((q, idx) => (
                  <div
                    key={`${q.id_soal}-${idx}`}
                    className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden"
                  >
                    {/* Header Kartu Soal */}
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-extrabold">
                          NO. {q.no}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-900 border border-indigo-200 text-xs font-extrabold">
                          JENIS {q.jenisCode} · {q.jenisLabel}
                        </span>
                        {q.hasImage && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                            <ImageIcon className="w-3 h-3" />
                            <span>Gambar</span>
                          </span>
                        )}
                        {q.hasMath && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                            <Sigma className="w-3 h-3" />
                            <span>Rumus MathML</span>
                          </span>
                        )}
                        {q.hasArabic && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold">
                            <Languages className="w-3 h-3" />
                            <span>Arab RTL</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-xs font-extrabold">
                          Kunci:{' '}
                          {q.kunciJawaban.length > 0
                            ? q.kunciJawaban.join(', ')
                            : q.jawabanText || '-'}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          Bobot: {q.bobot}
                        </span>
                      </div>
                    </div>

                    {/* Isi Teks Soal (Render Gambar, Arab RTL, MathML, Tabel) */}
                    <div className="p-4 sm:p-5 space-y-4">
                      <div className="text-sm text-slate-900 leading-relaxed">
                        <MathAndTableRenderer content={q.soalHtml} />
                      </div>

                      {/* Daftar Opsi Jawaban dengan Highlight Kunci Jawaban */}
                      {q.options.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2 pt-1">
                          {q.options.map((opt) => (
                            <div
                              key={opt.letter}
                              className={`p-3 rounded-xl border-2 flex items-start justify-between gap-3 transition-colors ${
                                opt.isCorrect
                                  ? 'bg-emerald-50/90 border-emerald-500 text-emerald-950 shadow-2xs'
                                  : 'bg-slate-50/70 border-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <span
                                  className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                                    opt.isCorrect
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-white border border-slate-300 text-slate-700'
                                  }`}
                                >
                                  {opt.letter}
                                </span>
                                <div className="text-xs sm:text-sm flex-1 min-w-0">
                                  <MathAndTableRenderer
                                    content={opt.htmlContent}
                                  />
                                </div>
                              </div>

                              {opt.isCorrect && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold shrink-0">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>KUNCI JAWABAN</span>
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        q.jawabanText && (
                          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 flex items-center justify-between gap-2">
                            <div>
                              <span className="font-extrabold">
                                Kunci Jawaban / Referensi Jawaban ({q.jenisLabel}):
                              </span>{' '}
                              <span className="font-semibold">
                                {q.jawabanText}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>KUNCI</span>
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* FOOTER MODAL PREVIEW: TOMBOL BATAL & SIMPAN KE BANK SOAL */}
            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-600">
                Total <strong>{previewResult.questions.length} soal</strong> siap disimpan ke{' '}
                <strong className="text-indigo-700">
                  {targetExamId === 'NEW'
                    ? `Paket Baru "${newPackageTitle}"`
                    : exams.find((e) => Number(e.id) === Number(targetExamId))
                        ?.judul_ujian || 'Bank Soal'}
                </strong>
                .
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSavingToBank}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={handleSaveToBankSoal}
                  disabled={
                    isSavingToBank || previewResult.questions.length === 0
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs sm:text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isSavingToBank ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan ke Bank Soal...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>
                        Simpan ke Bank Soal ({previewResult.questions.length}{' '}
                        Soal)
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
