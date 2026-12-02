import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Presentation,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  BookOpen,
  BarChart3,
  Maximize2,
  Minimize2,
  Edit3,
  Save,
  X,
  Layers,
  Users,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  HelpCircle,
  Lightbulb,
  Target,
  Award,
  Columns2,
  Rows2,
  Sun,
  Moon,
  RotateCcw,
} from 'lucide-react';
import { useAdminDashboard } from '../../context/AdminDashboardContext';
import { MathAndTableRenderer } from '../MathAndTableRenderer';
import { getEffectiveMataPelajaran } from '../../utils/cbtLogic';
import { updateManualQuestionCbt } from '../../lib/cbtFirestoreService';
import { QuestionItem } from '../../types/cbt';

function resolveCognitiveLabel(q: QuestionItem): 'HOTS' | 'LOTS' {
  return q.tipe_soal === 'Kompleks' || Number(q.bobot || 0) >= 3 ? 'HOTS' : 'LOTS';
}

function resolveDifficultyMeta(correctPercent: number, totalAnswered: number) {
  if (totalAnswered === 0) {
    return {
      label: 'Belum Ada Data',
      tone: 'bg-slate-100 text-slate-700 border-slate-200',
      barColor: 'bg-slate-400',
    };
  }
  if (correctPercent >= 75) {
    return {
      label: 'Mudah (Mayoritas Paham)',
      tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      barColor: 'bg-emerald-500',
    };
  }
  if (correctPercent >= 45) {
    return {
      label: 'Sedang (Perlu Penguatan)',
      tone: 'bg-amber-50 text-amber-800 border-amber-200',
      barColor: 'bg-amber-500',
    };
  }
  return {
    label: 'Sulit / Rawanengecoh (Prioritas Bahas)',
    tone: 'bg-rose-50 text-rose-800 border-rose-200',
    barColor: 'bg-rose-500',
  };
}

/**
 * Memecah teks pembahasan menjadi langkah-langkah atau poin terstruktur
 * agar tampilan pembahasan jauh lebih menarik dan mudah dibaca di proyektor.
 */
function parseStructuredPembahasanSteps(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > 1) return lines;

  // Jika 1 paragraf panjang, pecah per kalimat utama apabila lebih dari 220 karakter
  if (raw.length > 220) {
    const sentences = raw
      .split(/(?<=[.!?])\s+(?=[A-Z0-9])/g)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length > 1) return sentences;
  }
  return [raw.trim()];
}

export const AdminPresentasiPembahasanTab: React.FC = () => {
  const {
    exams,
    questions,
    results,
    students,
    uniqueClasses,
    onRefreshData,
    setActiveTab,
  } = useAdminDashboard();

  // Pilih Paket Ujian yang akan dipresentasikan
  const [selectedExamId, setSelectedExamId] = useState<number>(() => {
    return exams[0]?.id ? Number(exams[0].id) : 0;
  });

  useEffect(() => {
    if (
      exams.length > 0 &&
      (!selectedExamId || !exams.some((e) => Number(e.id) === Number(selectedExamId)))
    ) {
      setSelectedExamId(Number(exams[0].id));
    }
  }, [exams, selectedExamId]);

  const selectedExam = useMemo(
    () => exams.find((e) => Number(e.id) === Number(selectedExamId)) || exams[0] || null,
    [exams, selectedExamId]
  );

  // Filter Varian Paket Soal & Filter Kelas untuk Statistik Jawaban
  const [selectedVariantFilter, setSelectedVariantFilter] = useState<string>('SEMUA');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('SEMUA');

  // Index nomor soal yang sedang dipresentasikan (0-based)
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  // Mode Presentasi Interaktif: Tebakan Kelas (Klik Opsi sebelum buka kunci)
  const [classroomPickedOptions, setClassroomPickedOptions] = useState<string[]>([]);
  const [autoHideOnNextSlide, setAutoHideOnNextSlide] = useState<boolean>(false);
  const [isKeyRevealed, setIsKeyRevealed] = useState<boolean>(true);
  const [isPembahasanRevealed, setIsPembahasanRevealed] = useState<boolean>(true);
  const [isStatsRevealed, setIsStatsRevealed] = useState<boolean>(true);

  // Tata Letak 2 Zona (Split Soal Kiri & Pembahasan Kanan vs Vertikal) & Tema Kanvas Slide
  const [isSplitTwoColumnView, setIsSplitTwoColumnView] = useState<boolean>(true);
  const [canvasTheme, setCanvasTheme] = useState<'light' | 'dark'>('light');

  // Mode Proyektor / Fullscreen & Ukuran Font
  const [isProjectorFullscreen, setIsProjectorFullscreen] = useState<boolean>(false);
  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xlarge'>('large');

  // Kontrol Minimize 4 Arah di dalam Modul Presentasi
  const [isTopToolbarMinimized, setIsTopToolbarMinimized] = useState<boolean>(false);
  const [isNumberGridMinimized, setIsNumberGridMinimized] = useState<boolean>(false);
  const [slideLayoutAlign, setSlideLayoutAlign] = useState<'full' | 'left' | 'right'>('full');

  // State Edit Cepat Pembahasan & Catatan Diskusi Guru per Nomor
  const [isEditingPembahasan, setIsEditingPembahasan] = useState<boolean>(false);
  const [draftPembahasan, setDraftPembahasan] = useState<string>('');
  const [isSavingPembahasan, setIsSavingPembahasan] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [teacherBoardNotes, setTeacherBoardNotes] = useState<Record<number, string>>({});
  const [showBoardNoteInput, setShowBoardNoteInput] = useState<boolean>(false);

  // Daftar soal aktif pada paket ujian yang dipilih
  const examQuestions = useMemo(() => {
    if (!selectedExam) return [];
    return questions
      .filter(
        (q) =>
          Number(q.exam_id) === Number(selectedExam.id) &&
          !q.is_archived_version &&
          (selectedVariantFilter === 'SEMUA' ||
            (q.data_opsi?.variasi_paket || 'SEMUA') === selectedVariantFilter)
      )
      .sort((a, b) => Number(a.id) - Number(b.id));
  }, [questions, selectedExam, selectedVariantFilter]);

  const availableVariants = useMemo(() => {
    if (!selectedExam) return [];
    const setVar = new Set<string>();
    questions
      .filter((q) => Number(q.exam_id) === Number(selectedExam.id) && !q.is_archived_version)
      .forEach((q) => {
        if (q.data_opsi?.variasi_paket) setVar.add(q.data_opsi.variasi_paket);
      });
    return Array.from(setVar);
  }, [questions, selectedExam]);

  useEffect(() => {
    setCurrentIndex(0);
    setClassroomPickedOptions([]);
    setIsEditingPembahasan(false);
    setSaveFeedback(null);
  }, [selectedExamId, selectedVariantFilter]);

  const currentQuestion = examQuestions[currentIndex] || null;

  const goToSlide = useCallback(
    (nextIdx: number) => {
      if (examQuestions.length === 0) return;
      const clamped = Math.max(0, Math.min(examQuestions.length - 1, nextIdx));
      setCurrentIndex(clamped);
      setClassroomPickedOptions([]);
      setIsEditingPembahasan(false);
      setSaveFeedback(null);
      if (autoHideOnNextSlide) {
        setIsKeyRevealed(false);
        setIsPembahasanRevealed(false);
      }
    },
    [examQuestions.length, autoHideOnNextSlide]
  );

  // Keyboard Navigation (Panah Kiri / Kanan untuk pindah nomor)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToSlide(currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToSlide(currentIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, goToSlide]);

  // Hitung Statistik Jawaban Siswa per Nomor Soal + Opsi Pengecoh Tertinggi (0 Extra Firestore Reads)
  const questionStatsMap = useMemo(() => {
    const map = new Map<
      number,
      {
        totalAnswered: number;
        correctCount: number;
        correctPercent: number;
        optionCounts: Record<string, number>;
        topDistractorLetter: string | null;
        topDistractorPercent: number;
      }
    >();
    if (!selectedExam) return map;

    const studentClassById = new Map<number, string>();
    students.forEach((s) => studentClassById.set(Number(s.id), s.kelas || ''));

    const filteredResults = results.filter((r) => {
      if (Number(r.exam_id) !== Number(selectedExam.id)) return false;
      if (selectedClassFilter !== 'SEMUA') {
        const sClass = studentClassById.get(Number(r.student_id)) || '';
        if (sClass !== selectedClassFilter) return false;
      }
      return true;
    });

    examQuestions.forEach((q) => {
      const qIdStr = String(q.id);
      const keys = (q.kunci_jawaban || []).map((k) => String(k).trim().toUpperCase());
      const optionCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
      let totalAnswered = 0;
      let correctCount = 0;

      filteredResults.forEach((res) => {
        const rawAns = res.jawaban_siswa?.[qIdStr];
        const ansArr = Array.isArray(rawAns)
          ? rawAns.map((a) => String(a).trim().toUpperCase()).filter(Boolean)
          : rawAns
            ? [String(rawAns).trim().toUpperCase()]
            : [];

        if (ansArr.length > 0) {
          totalAnswered += 1;
          ansArr.forEach((opt) => {
            optionCounts[opt] = (optionCounts[opt] || 0) + 1;
          });

          const isCorrect =
            keys.length > 0 &&
            ansArr.length === keys.length &&
            keys.every((k) => ansArr.includes(k));
          if (isCorrect) {
            correctCount += 1;
          }
        }
      });

      const correctPercent =
        totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

      let topDistractorLetter: string | null = null;
      let topDistractorCount = 0;
      (['A', 'B', 'C', 'D', 'E'] as const).forEach((ltr) => {
        if (!keys.includes(ltr) && (optionCounts[ltr] || 0) > topDistractorCount) {
          topDistractorCount = optionCounts[ltr] || 0;
          topDistractorLetter = ltr;
        }
      });

      const topDistractorPercent =
        totalAnswered > 0 && topDistractorCount > 0
          ? Math.round((topDistractorCount / totalAnswered) * 100)
          : 0;

      map.set(Number(q.id), {
        totalAnswered,
        correctCount,
        correctPercent,
        optionCounts,
        topDistractorLetter,
        topDistractorPercent,
      });
    });

    return map;
  }, [selectedExam, results, students, selectedClassFilter, examQuestions]);

  const currentStats = currentQuestion
    ? questionStatsMap.get(Number(currentQuestion.id))
    : undefined;

  const toggleClassroomPickOption = (letter: string) => {
    if (!currentQuestion) return;
    const isKompleks =
      currentQuestion.tipe_soal === 'Kompleks' ||
      (currentQuestion.kunci_jawaban || []).length > 1;
    if (isKompleks) {
      setClassroomPickedOptions((prev) =>
        prev.includes(letter) ? prev.filter((x) => x !== letter) : [...prev, letter]
      );
    } else {
      setClassroomPickedOptions((prev) => (prev.includes(letter) ? [] : [letter]));
    }
  };

  // Simpan perubahan pembahasan cepat langsung dari layar presentasi
  const handleSaveInlinePembahasan = async () => {
    if (!currentQuestion) return;
    setIsSavingPembahasan(true);
    setSaveFeedback(null);
    try {
      const isKompleks =
        currentQuestion.tipe_soal === 'Kompleks' ||
        (currentQuestion.kunci_jawaban || []).length > 1;
      await updateManualQuestionCbt({
        questionId: currentQuestion.id,
        examId: currentQuestion.exam_id,
        tipe_soal: isKompleks ? 'Kompleks' : 'PG',
        wacana: currentQuestion.data_opsi?.wacana || '',
        teks_soal: currentQuestion.teks_soal,
        opsi: {
          A: currentQuestion.data_opsi?.opsi?.A || '',
          B: currentQuestion.data_opsi?.opsi?.B || '',
          C: currentQuestion.data_opsi?.opsi?.C || '',
          D: currentQuestion.data_opsi?.opsi?.D || '',
          E: currentQuestion.data_opsi?.opsi?.E || '',
        },
        kunci_jawaban: currentQuestion.kunci_jawaban || ['A'],
        bobot: Number(currentQuestion.bobot) || (isKompleks ? 3 : 2),
        pembahasan: draftPembahasan.trim(),
      });
      if (onRefreshData) {
        await onRefreshData();
      }
      setIsEditingPembahasan(false);
      setIsPembahasanRevealed(true);
      setSaveFeedback('Pembahasan soal berhasil diperbarui.');
    } catch (err) {
      console.error('Gagal menyimpan pembahasan:', err);
      setSaveFeedback('Gagal menyimpan pembahasan soal.');
    } finally {
      setIsSavingPembahasan(false);
    }
  };

  const textSizeClasses = {
    normal: {
      question: 'text-base sm:text-lg leading-relaxed',
      option: 'text-sm sm:text-base',
      pembahasan: 'text-sm sm:text-base leading-relaxed',
    },
    large: {
      question: 'text-lg sm:text-xl leading-relaxed',
      option: 'text-base sm:text-lg',
      pembahasan: 'text-base sm:text-lg leading-relaxed',
    },
    xlarge: {
      question: 'text-xl sm:text-2xl leading-relaxed',
      option: 'text-lg sm:text-xl',
      pembahasan: 'text-lg sm:text-xl leading-relaxed',
    },
  }[fontScale];

  const countWithPembahasan = useMemo(
    () =>
      examQuestions.filter(
        (q) => (q.data_opsi?.pembahasan || '').trim().length > 0
      ).length,
    [examQuestions]
  );

  const slideProgressPercent =
    examQuestions.length > 0
      ? Math.round(((currentIndex + 1) / examQuestions.length) * 100)
      : 0;

  const isDarkCanvas = canvasTheme === 'dark';

  const currentPembahasanText = (currentQuestion?.data_opsi?.pembahasan || '').trim();
  const pembahasanSteps = useMemo(
    () => parseStructuredPembahasanSteps(currentPembahasanText),
    [currentPembahasanText]
  );

  const normalizedCorrectKeys = useMemo(
    () =>
      (currentQuestion?.kunci_jawaban || []).map((k) =>
        String(k).trim().toUpperCase()
      ),
    [currentQuestion]
  );

  const isClassroomGuessCorrect =
    classroomPickedOptions.length > 0 &&
    classroomPickedOptions.length === normalizedCorrectKeys.length &&
    normalizedCorrectKeys.every((k) => classroomPickedOptions.includes(k));

  const difficultyMeta = resolveDifficultyMeta(
    currentStats?.correctPercent || 0,
    currentStats?.totalAnswered || 0
  );

  return (
    <div
      className={`${
        isProjectorFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950 overflow-y-auto p-3 sm:p-6'
          : 'space-y-5'
      }`}
    >
      <div
        className={`mx-auto transition-all duration-300 ${
          isProjectorFullscreen
            ? 'max-w-[1440px]'
            : slideLayoutAlign === 'left'
              ? 'w-full lg:w-3/4 mr-auto'
              : slideLayoutAlign === 'right'
                ? 'w-full lg:w-3/4 ml-auto'
                : 'w-full'
        } space-y-4`}
      >
        {/* ================================================================= */}
        {/* HEADER & KONTROL PRESENTASI PEMBAHASAN PER NOMOR                  */}
        {/* ================================================================= */}
        <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-slate-900 text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <Presentation className="w-3.5 h-3.5" />
                  <span>Studio Presentasi Pembahasan Kelas</span>
                </span>
                {selectedExam && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-cyan-200">
                      {getEffectiveMataPelajaran(selectedExam)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {countWithPembahasan}/{examQuestions.length} Soal Berpembahasan
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Presentasi &amp; Bedah Pembahasan Soal Per Nomor
              </h2>
            </div>

            {/* Tombol Kontrol Tata Letak, Tema Slide, Minimize 4 Arah & Layar Penuh */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {/* Toggle 2 Kolom (Soal Kiri - Pembahasan Kanan) vs 1 Kolom */}
              <button
                type="button"
                onClick={() => setIsSplitTwoColumnView((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  isSplitTwoColumnView
                    ? 'bg-indigo-600 text-white border-indigo-500'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                }`}
                title="Ubah tata letak antara Split 2 Kolom (Soal di Kiri, Pembahasan di Kanan) atau Tumpuk Vertikal"
              >
                {isSplitTwoColumnView ? (
                  <>
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>Layout 2 Kolom</span>
                  </>
                ) : (
                  <>
                    <Rows2 className="w-3.5 h-3.5" />
                    <span>Layout 1 Kolom</span>
                  </>
                )}
              </button>

              {/* Toggle Tema Kanvas Slide (Terang / Gelap Proyektor) */}
              <button
                type="button"
                onClick={() =>
                  setCanvasTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-amber-300 cursor-pointer transition-colors"
                title="Ganti tema tampilan slide antara Terang Akademik dan Gelap Fokus Proyektor"
              >
                {isDarkCanvas ? (
                  <>
                    <Sun className="w-3.5 h-3.5" />
                    <span>Mode Terang</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" />
                    <span>Mode Gelap</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsTopToolbarMinimized((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                title="Minimize / Buka Filter & Kontrol Atas"
              >
                {isTopToolbarMinimized ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka Filter</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Lipat Atas</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsNumberGridMinimized((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-cyan-200 cursor-pointer"
                title="Minimize / Buka Peta Nomor Soal"
              >
                {isNumberGridMinimized ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka Nomor</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Lipat Nomor</span>
                  </>
                )}
              </button>

              {!isProjectorFullscreen && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideLayoutAlign((prev) =>
                        prev === 'left' ? 'full' : 'left'
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      slideLayoutAlign === 'left'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                    }`}
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                    <span>Kiri</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideLayoutAlign((prev) =>
                        prev === 'right' ? 'full' : 'right'
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      slideLayoutAlign === 'right'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                    }`}
                  >
                    <PanelLeftOpen className="w-3.5 h-3.5" />
                    <span>Kanan</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setIsProjectorFullscreen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                  isProjectorFullscreen
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                }`}
              >
                {isProjectorFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Keluar Proyektor</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Layar Penuh</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* TOOLBAR PEMILIH PAKET UJIAN, FILTER KELAS & PENGATURAN SLIDE */}
          {!isTopToolbarMinimized && (
            <div className="p-4 bg-slate-50 border-b border-slate-200/80 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label
                    htmlFor="presentasi-select-exam"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Paket Ujian yang Dipresentasikan
                  </label>
                  <select
                    id="presentasi-select-exam"
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {exams.map((ex) => {
                      const qCount = questions.filter(
                        (q) =>
                          Number(q.exam_id) === Number(ex.id) &&
                          !q.is_archived_version
                      ).length;
                      return (
                        <option key={ex.id} value={ex.id}>
                          {ex.judul_ujian} — {getEffectiveMataPelajaran(ex)} ({qCount} Soal · {ex.status_ujian || 'AKTIF'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="presentasi-select-variant"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Filter Varian Paket
                  </label>
                  <select
                    id="presentasi-select-variant"
                    value={selectedVariantFilter}
                    onChange={(e) => setSelectedVariantFilter(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="SEMUA">Semua Soal Paket Ini</option>
                    {availableVariants.map((v) => (
                      <option key={v} value={v}>
                        Varian {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="presentasi-select-class"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Filter Kelas Statistik Jawaban
                  </label>
                  <select
                    id="presentasi-select-class"
                    value={selectedClassFilter}
                    onChange={(e) => setSelectedClassFilter(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="SEMUA">Semua Kelas Peserta</option>
                    {uniqueClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Bar Pengaturan Interaktif Guru */}
              <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoHideOnNextSlide;
                      setAutoHideOnNextSlide(next);
                      if (next) {
                        setIsKeyRevealed(false);
                        setIsPembahasanRevealed(false);
                      } else {
                        setIsKeyRevealed(true);
                        setIsPembahasanRevealed(true);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer border transition-colors ${
                      autoHideOnNextSlide
                        ? 'bg-amber-100 text-amber-950 border-amber-400'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {autoHideOnNextSlide ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-amber-700" />
                        <span>Mode Kuis Kelas: Kunci Tertutup Saat Pindah Nomor</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Mode Terbuka: Langsung Tampilkan Kunci &amp; Pembahasan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsStatsRevealed((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer border transition-colors ${
                      isStatsRevealed
                        ? 'bg-indigo-50 text-indigo-900 border-indigo-300'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>
                      {isStatsRevealed ? 'Distribusi Jawaban: Tampil' : 'Distribusi Jawaban: Sembunyi'}
                    </span>
                  </button>
                </div>

                {/* Pengaturan Ukuran Teks Proyektor */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    Ukuran Huruf:
                  </span>
                  {(
                    [
                      { id: 'normal', label: 'A (Standar)' },
                      { id: 'large', label: 'A+ (Proyektor)' },
                      { id: 'xlarge', label: 'A++ (Aula)' },
                    ] as const
                  ).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setFontScale(sz.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer border ${
                        fontScale === sz.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setActiveTab('kontrol_rilis')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-xs cursor-pointer ml-1"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Atur Rilis ke Siswa</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PALET NAVIGASI NOMOR SOAL (1 s/d N) */}
          {!isNumberGridMinimized && examQuestions.length > 0 && (
            <div className="p-3.5 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold text-slate-600">
                  Peta Navigasi Nomor Soal (Klik nomor atau tekan tombol panah ⬅️ ➡️ di keyboard)
                </span>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
                    <span>Aktif</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-400 inline-block" />
                    <span>Lengkap Pembahasan</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-400 inline-block" />
                    <span>Belum Ada Pembahasan</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 max-h-36 overflow-y-auto p-1">
                {examQuestions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const hasPembahasan =
                    (q.data_opsi?.pembahasan || '').trim().length > 0;
                  const qStat = questionStatsMap.get(Number(q.id));
                  const cogLabel = resolveCognitiveLabel(q);

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToSlide(idx)}
                      title={`Soal Nomor ${idx + 1} (${cogLabel}) — ${
                        hasPembahasan ? 'Sudah ada pembahasan' : 'Belum ada pembahasan'
                      }${
                        qStat && qStat.totalAnswered > 0
                          ? ` · Dijawab benar oleh ${qStat.correctPercent}% siswa`
                          : ''
                      }`}
                      className={`min-w-11 h-11 px-2 rounded-xl font-mono tabular-nums text-xs font-bold transition-all cursor-pointer flex flex-col items-center justify-center border ${
                        isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-700 ring-2 ring-indigo-300 shadow-xs'
                          : hasPembahasan
                            ? 'bg-emerald-50/80 hover:bg-emerald-100 text-emerald-950 border-emerald-300'
                            : 'bg-amber-50/70 hover:bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      <span>{idx + 1}</span>
                      {qStat && qStat.totalAnswered > 0 && (
                        <span
                          className={`text-[9px] leading-none mt-0.5 ${
                            isCurrent
                              ? 'text-amber-300'
                              : qStat.correctPercent >= 70
                                ? 'text-emerald-700'
                                : qStat.correctPercent >= 40
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                          }`}
                        >
                          {qStat.correctPercent}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* PANGGUNG SLIDE PRESENTASI UTAMA PER NOMOR                         */}
        {/* ================================================================= */}
        {!currentQuestion ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <HelpCircle className="w-10 h-10 text-slate-400 mx-auto" />
            <div className="text-base font-bold text-slate-800">
              Belum Ada Butir Soal pada Paket Ujian Ini
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Silakan pilih paket ujian lain di atas atau tambahkan soal &amp; pembahasan terlebih dahulu melalui menu 01. Bank Soal &amp; Upload Word.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('soal')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Buka Menu 01. Bank Soal</span>
            </button>
          </div>
        ) : (
          <div
            className={`rounded-2xl overflow-hidden border transition-colors ${
              isDarkCanvas
                ? 'bg-slate-900 text-slate-100 border-slate-700'
                : 'bg-white text-slate-900 border-slate-200/90'
            } shadow-sm`}
          >
            {/* PROGRESS BAR VISUAL SLIDE */}
            <div className="h-1.5 w-full bg-slate-200/70 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-200"
                style={{ width: `${slideProgressPercent}%` }}
              />
            </div>

            {/* BAR NAVIGASI ATAS SLIDE */}
            <div
              className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b ${
                isDarkCanvas
                  ? 'bg-slate-950 border-slate-800 text-white'
                  : 'bg-slate-900 border-slate-800 text-white'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => goToSlide(currentIndex - 1)}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>

                <div className="flex items-baseline gap-2 px-3 py-1">
                  <span className="text-xs font-medium text-amber-300">
                    Soal Nomor
                  </span>
                  <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-white">
                    {currentIndex + 1}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    dari {examQuestions.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => goToSlide(currentIndex + 1)}
                  disabled={currentIndex >= examQuestions.length - 1}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                {/* Metadata Unboxed dengan Separator Tipografi */}
                <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300 pl-2 border-l border-white/15">
                  <span className="font-semibold text-amber-300">
                    {resolveCognitiveLabel(currentQuestion)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentQuestion.tipe_soal}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Bobot {currentQuestion.bobot || 2}
                  </span>
                  {currentQuestion.data_opsi?.variasi_paket && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-cyan-300">
                        Paket {currentQuestion.data_opsi.variasi_paket}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Tombol Reveal Kunci Jawaban & Pembahasan di Slide */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsKeyRevealed((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                    isKeyRevealed
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-amber-300 border border-amber-400/40'
                  }`}
                >
                  {isKeyRevealed ? (
                    <>
                      <EyeOff className="w-4 h-4" />
                      <span>Sembunyikan Kunci</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" />
                      <span>Buka Kunci Jawaban</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsPembahasanRevealed((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                    isPembahasanRevealed
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-cyan-200 border border-cyan-400/40'
                  }`}
                >
                  {isPembahasanRevealed ? (
                    <>
                      <EyeOff className="w-4 h-4" />
                      <span>Tutup Pembahasan</span>
                    </>
                  ) : (
                    <>
                      <Lightbulb className="w-4 h-4" />
                      <span>Buka Pembahasan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* ============================================================= */}
            {/* AREA KANVAS 2 ZONA: SOAL & OPSI (KIRI) + PEMBAHASAN (KANAN)   */}
            {/* ============================================================= */}
            <div
              className={`p-5 sm:p-8 ${
                isSplitTwoColumnView
                  ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
                  : 'space-y-6'
              }`}
            >
              {/* ZONA 1: NASKAH SOAL & INTERAKSI OPSI JAWABAN */}
              <div
                className={`${
                  isSplitTwoColumnView ? 'xl:col-span-7' : 'w-full'
                } space-y-6`}
              >
                {/* Wacana / Stimulus jika ada */}
                {currentQuestion.data_opsi?.wacana &&
                  currentQuestion.data_opsi.wacana.trim().length > 0 && (
                    <div
                      className={`p-5 rounded-2xl border space-y-2.5 ${
                        isDarkCanvas
                          ? 'bg-slate-800/80 border-slate-700 text-slate-100'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-indigo-600">
                        <BookOpen className="w-4 h-4" />
                        <span>Wacana / Stimulus Soal Nomor {currentIndex + 1}</span>
                      </div>
                      <div className={textSizeClasses.question}>
                        <MathAndTableRenderer
                          content={currentQuestion.data_opsi.wacana}
                        />
                      </div>
                    </div>
                  )}

                {/* Pokok Pertanyaan */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold ${
                        isDarkCanvas ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Pertanyaan Nomor {currentIndex + 1}
                    </span>
                    {classroomPickedOptions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setClassroomPickedOptions([])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Pilihan Kelas ({classroomPickedOptions.join(', ')})</span>
                      </button>
                    )}
                  </div>

                  <div
                    className={`${textSizeClasses.question} font-semibold ${
                      isDarkCanvas ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    <MathAndTableRenderer content={currentQuestion.teks_soal} />
                  </div>
                </div>

                {/* Daftar Pilihan Jawaban Interaktif (Bisa Diklik untuk Simulasi Tebakan Kelas) */}
                {currentQuestion.data_opsi?.opsi && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          isDarkCanvas ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Klik salah satu opsi di bawah untuk menguji jawaban siswa di kelas:
                      </span>
                      {classroomPickedOptions.length > 0 && (
                        <span
                          className={`font-bold flex items-center gap-1.5 ${
                            isClassroomGuessCorrect
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {isClassroomGuessCorrect ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Tebakan Kelas Tepat! (Opsi {classroomPickedOptions.join(', ')})</span>
                            </>
                          ) : (
                            <>
                              <Target className="w-4 h-4" />
                              <span>Pilihan Kelas: Opsi {classroomPickedOptions.join(', ')}</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      {(['A', 'B', 'C', 'D', 'E'] as const).map((letter) => {
                        const optionText =
                          currentQuestion.data_opsi?.opsi?.[letter] || '';
                        if (!optionText && letter === 'E') return null;

                        const isCorrectOption = normalizedCorrectKeys.includes(letter);
                        const isPickedByClass = classroomPickedOptions.includes(letter);

                        const pickedCount =
                          currentStats?.optionCounts?.[letter] || 0;
                        const pickedPercent =
                          currentStats && currentStats.totalAnswered > 0
                            ? Math.round(
                                (pickedCount / currentStats.totalAnswered) * 100
                              )
                            : 0;

                        const isTopDistractor =
                          !isCorrectOption &&
                          currentStats?.topDistractorLetter === letter &&
                          (currentStats?.topDistractorPercent || 0) >= 20;

                        // Tentukan warna kartu opsi berdasarkan status
                        let optionCardStyle = isDarkCanvas
                          ? 'bg-slate-800/70 border-slate-700 hover:border-slate-500 text-slate-100'
                          : 'bg-slate-50/70 border-slate-200 hover:border-indigo-300 text-slate-800';

                        if (isKeyRevealed && isCorrectOption) {
                          optionCardStyle = isDarkCanvas
                            ? 'bg-emerald-950/70 border-emerald-500 text-emerald-100 ring-2 ring-emerald-500/30'
                            : 'bg-emerald-50/90 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200';
                        } else if (isPickedByClass && isKeyRevealed && !isCorrectOption) {
                          optionCardStyle = isDarkCanvas
                            ? 'bg-rose-950/60 border-rose-500 text-rose-100'
                            : 'bg-rose-50/80 border-rose-400 text-rose-950';
                        } else if (isPickedByClass) {
                          optionCardStyle = isDarkCanvas
                            ? 'bg-indigo-950/80 border-indigo-400 text-white ring-2 ring-indigo-400/30'
                            : 'bg-indigo-50/90 border-indigo-500 text-indigo-950 ring-2 ring-indigo-200';
                        }

                        return (
                          <div
                            key={letter}
                            role="button"
                            tabIndex={0}
                            onClick={() => toggleClassroomPickOption(letter)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleClassroomPickOption(letter);
                              }
                            }}
                            className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${optionCardStyle}`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                <span
                                  className={`w-9 h-9 rounded-xl font-mono font-extrabold text-base flex items-center justify-center shrink-0 border transition-colors ${
                                    isKeyRevealed && isCorrectOption
                                      ? 'bg-emerald-600 text-white border-emerald-700'
                                      : isPickedByClass && isKeyRevealed && !isCorrectOption
                                        ? 'bg-rose-600 text-white border-rose-700'
                                        : isPickedByClass
                                          ? 'bg-indigo-600 text-white border-indigo-700'
                                          : isDarkCanvas
                                            ? 'bg-slate-900 text-slate-200 border-slate-600'
                                            : 'bg-white text-slate-800 border-slate-300'
                                  }`}
                                >
                                  {letter}
                                </span>
                                <div
                                  className={`${textSizeClasses.option} ${
                                    isKeyRevealed && isCorrectOption
                                      ? 'font-bold'
                                      : 'font-medium'
                                  } pt-1 min-w-0 flex-1`}
                                >
                                  <MathAndTableRenderer content={optionText || '-'} />
                                </div>
                              </div>

                              {/* Status Label Opsi (Kunci Jawaban / Tebakan Kelas / Pengecoh) */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                                {isKeyRevealed && isCorrectOption && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Kunci Benar</span>
                                  </span>
                                )}

                                {isPickedByClass && !isKeyRevealed && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold">
                                    <Target className="w-3.5 h-3.5" />
                                    <span>Pilihan Kelas</span>
                                  </span>
                                )}

                                {isPickedByClass && isKeyRevealed && !isCorrectOption && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold">
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Kurang Tepat</span>
                                  </span>
                                )}

                                {isKeyRevealed && isStatsRevealed && isTopDistractor && (
                                  <span
                                    className="text-xs font-semibold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-md"
                                    title="Opsi pengecoh yang paling banyak mengecoh siswa"
                                  >
                                    Pengecoh Utama ({pickedPercent}%)
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Visual Progress Bar Distribusi Jawaban Siswa per Opsi */}
                            {isStatsRevealed &&
                              currentStats &&
                              currentStats.totalAnswered > 0 && (
                                <div className="pt-1 flex items-center gap-3">
                                  <div
                                    className={`flex-1 h-2 rounded-full overflow-hidden ${
                                      isDarkCanvas ? 'bg-slate-700' : 'bg-slate-200/80'
                                    }`}
                                  >
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        isKeyRevealed && isCorrectOption
                                          ? 'bg-emerald-500'
                                          : isTopDistractor
                                            ? 'bg-amber-500'
                                            : 'bg-indigo-500'
                                      }`}
                                      style={{ width: `${pickedPercent}%` }}
                                    />
                                  </div>
                                  <span
                                    className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                                      isDarkCanvas ? 'text-slate-300' : 'text-slate-600'
                                    }`}
                                  >
                                    {pickedCount} siswa ({pickedPercent}%)
                                  </span>
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* =========================================================== */}
              {/* ZONA 2: KARTU BEDAH PEMBAHASAN & ANALISIS JAWABAN KELAS      */}
              {/* =========================================================== */}
              <div
                className={`${
                  isSplitTwoColumnView ? 'xl:col-span-5 xl:sticky xl:top-20' : 'w-full'
                } space-y-4`}
              >
                {/* KARTU 1: RINGKASAN KUNCI & DIAGNOSTIK DAYA SERAP SISWA */}
                <div
                  className={`p-5 rounded-2xl border space-y-4 ${
                    isDarkCanvas
                      ? 'bg-slate-800/90 border-slate-700'
                      : 'bg-slate-50/90 border-slate-200/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div
                        className={`text-xs font-semibold ${
                          isDarkCanvas ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Kunci Jawaban Resmi Nomor {currentIndex + 1}
                      </div>
                      <div className="text-sm font-bold">
                        {isKeyRevealed
                          ? `Opsi Jawaban Benar: ${normalizedCorrectKeys.join(', ')}`
                          : 'Kunci Jawaban Sedang Disembunyikan'}
                      </div>
                    </div>

                    {isKeyRevealed ? (
                      <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white font-mono font-extrabold text-xl flex items-center justify-center shadow-xs shrink-0">
                        {normalizedCorrectKeys.join(',')}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsKeyRevealed(true)}
                        className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        Buka Kunci
                      </button>
                    )}
                  </div>

                  {/* Diagnostik Tingkat Kesukaran & Pengecoh berdasarkan Data Siswa */}
                  {isStatsRevealed && currentStats && (
                    <div
                      className={`pt-3.5 border-t space-y-2.5 text-xs ${
                        isDarkCanvas ? 'border-slate-700' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-medium ${
                            isDarkCanvas ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          Ketuntasan Siswa di Nomor Ini:
                        </span>
                        <span className="font-mono tabular-nums font-bold">
                          {currentStats.correctCount} / {currentStats.totalAnswered} Siswa Benar ({currentStats.correctPercent}%)
                        </span>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${difficultyMeta.barColor}`}
                          style={{ width: `${currentStats.correctPercent}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span
                          className={`px-2.5 py-1 rounded-lg border font-semibold ${difficultyMeta.tone}`}
                        >
                          {difficultyMeta.label}
                        </span>
                        {currentStats.topDistractorLetter &&
                          currentStats.topDistractorPercent > 0 && (
                            <span
                              className={
                                isDarkCanvas ? 'text-amber-300' : 'text-slate-600'
                              }
                            >
                              Pengecoh Terbanyak:{' '}
                              <strong className="font-mono font-bold">
                                Opsi {currentStats.topDistractorLetter} ({currentStats.topDistractorPercent}%)
                              </strong>
                            </span>
                          )}
                      </div>
                    </div>
                  )}
                </div>

                {/* KARTU 2: PANEL BEDAH KONSEP & PEMBAHASAN LANGKAH DEMI LANGKAH */}
                {isPembahasanRevealed ? (
                  <div
                    className={`rounded-2xl border overflow-hidden ${
                      isDarkCanvas
                        ? 'bg-slate-800/90 border-amber-500/40'
                        : 'bg-white border-slate-200/90'
                    }`}
                  >
                    {/* Header Kartu Pembahasan */}
                    <div
                      className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                        isDarkCanvas
                          ? 'bg-slate-950/60 border-slate-700'
                          : 'bg-amber-50/70 border-amber-200/70'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                          <Lightbulb className="w-4 h-4" />
                        </div>
                        <div>
                          <h3
                            className={`text-sm font-bold ${
                              isDarkCanvas ? 'text-amber-300' : 'text-slate-900'
                            }`}
                          >
                            Bedah Konsep &amp; Pembahasan Nomor {currentIndex + 1}
                          </h3>
                        </div>
                      </div>

                      {!isEditingPembahasan && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftPembahasan(
                              currentQuestion.data_opsi?.pembahasan || ''
                            );
                            setIsEditingPembahasan(true);
                            setSaveFeedback(null);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                            isDarkCanvas
                              ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-600'
                              : 'bg-white hover:bg-amber-100/70 text-slate-800 border-amber-300'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-600" />
                          <span>
                            {currentPembahasanText
                              ? 'Edit Pembahasan'
                              : '+ Tulis Pembahasan'}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="p-5 space-y-4">
                      {saveFeedback && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                          {saveFeedback}
                        </div>
                      )}

                      {/* Ringkasan Teks Opsi Kunci Jawaban */}
                      {isKeyRevealed &&
                        normalizedCorrectKeys.length > 0 &&
                        currentQuestion.data_opsi?.opsi && (
                          <div
                            className={`p-3.5 rounded-xl border space-y-1 ${
                              isDarkCanvas
                                ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-100'
                                : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                            }`}
                          >
                            <div className="text-xs font-bold flex items-center gap-1.5 text-emerald-700">
                              <Award className="w-4 h-4" />
                              <span>
                                Ringkasan Jawaban Benar ({normalizedCorrectKeys.join(', ')}):
                              </span>
                            </div>
                            <div className="text-xs sm:text-sm font-semibold space-y-1">
                              {normalizedCorrectKeys.map((k) => {
                                const kKey = k as 'A' | 'B' | 'C' | 'D' | 'E';
                                const txt =
                                  currentQuestion.data_opsi?.opsi?.[kKey] || '';
                                return (
                                  <div key={k} className="flex items-start gap-2">
                                    <span className="font-mono font-bold">{k}.</span>
                                    <div className="flex-1 min-w-0">
                                      <MathAndTableRenderer content={txt || k} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                      {/* Isi Pembahasan Terstruktur / Form Edit */}
                      {isEditingPembahasan ? (
                        <div className="space-y-3">
                          <label
                            htmlFor="inline-pembahasan-textarea"
                            className="block text-xs font-bold text-slate-700"
                          >
                            Tulis / Perbarui Pembahasan Soal Nomor {currentIndex + 1} (pisahkan baris baru untuk membuat poin langkah-demi-langkah):
                          </label>
                          <textarea
                            id="inline-pembahasan-textarea"
                            rows={5}
                            value={draftPembahasan}
                            onChange={(e) => setDraftPembahasan(e.target.value)}
                            placeholder="Tuliskan analisis konsep, kata kunci soal, dan alasan mengapa jawaban tersebut benar..."
                            className="w-full p-3.5 text-sm bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setIsEditingPembahasan(false)}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Batal</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveInlinePembahasan}
                              disabled={isSavingPembahasan}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>
                                {isSavingPembahasan
                                  ? 'Menyimpan...'
                                  : 'Simpan Pembahasan'}
                              </span>
                            </button>
                          </div>
                        </div>
                      ) : pembahasanSteps.length > 1 ? (
                        /* Tampilan Poin Langkah demi Langkah jika Pembahasan memiliki beberapa baris/kalimat */
                        <div className="space-y-2.5">
                          <div
                            className={`text-xs font-semibold ${
                              isDarkCanvas ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            Alur Analisis &amp; Penjelasan Konsep:
                          </div>
                          <ol className="space-y-2.5">
                            {pembahasanSteps.map((step, sIdx) => (
                              <li
                                key={sIdx}
                                className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                                  isDarkCanvas
                                    ? 'bg-slate-900/70 border-slate-700 text-slate-100'
                                    : 'bg-slate-50/80 border-slate-200/80 text-slate-800'
                                }`}
                              >
                                <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-700 border border-amber-400/40 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                                  {sIdx + 1}
                                </span>
                                <div
                                  className={`${textSizeClasses.pembahasan} flex-1 min-w-0`}
                                >
                                  <MathAndTableRenderer content={step} />
                                </div>
                              </li>
                            ))}
                          </ol>
                        </div>
                      ) : currentPembahasanText.length > 0 ? (
                        <div
                          className={`p-4 rounded-xl border ${
                            isDarkCanvas
                              ? 'bg-slate-900/70 border-slate-700 text-slate-100'
                              : 'bg-slate-50/80 border-slate-200/80 text-slate-800'
                          } ${textSizeClasses.pembahasan}`}
                        >
                          <MathAndTableRenderer content={currentPembahasanText} />
                        </div>
                      ) : (
                        <div
                          className={`p-4 rounded-xl border border-dashed text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isDarkCanvas
                              ? 'bg-slate-900/40 border-slate-700 text-slate-300'
                              : 'bg-slate-50 border-slate-300 text-slate-700'
                          }`}
                        >
                          <div>
                            <span className="font-bold block">
                              Soal Nomor {currentIndex + 1} belum memiliki teks pembahasan.
                            </span>
                            <span className="text-slate-500">
                              Klik tombol di samping untuk langsung menambahkan pembahasan pada nomor ini.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftPembahasan('');
                              setIsEditingPembahasan(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Tulis Pembahasan</span>
                          </button>
                        </div>
                      )}

                      {/* Catatan Papan Tulis Guru (Live Classroom Board Note per Nomor) */}
                      <div
                        className={`pt-3 border-t ${
                          isDarkCanvas ? 'border-slate-700' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold ${
                              isDarkCanvas ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            Catatan Diskusi Kelas (Papan Tulis Guru):
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowBoardNoteInput((prev) => !prev)}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-500 cursor-pointer"
                          >
                            {showBoardNoteInput
                              ? 'Tutup Catatan'
                              : teacherBoardNotes[currentQuestion.id]
                                ? 'Edit Catatan Kelas'
                                : '+ Tambah Catatan Diskusi'}
                          </button>
                        </div>

                        {(showBoardNoteInput ||
                          Boolean(teacherBoardNotes[currentQuestion.id])) && (
                          <div className="mt-2">
                            {showBoardNoteInput ? (
                              <textarea
                                rows={2}
                                value={teacherBoardNotes[currentQuestion.id] || ''}
                                onChange={(e) =>
                                  setTeacherBoardNotes((prev) => ({
                                    ...prev,
                                    [currentQuestion.id]: e.target.value,
                                  }))
                                }
                                placeholder="Ketik poin tambahan atau kesimpulan diskusi siswa di kelas untuk nomor ini..."
                                className="w-full p-2.5 text-xs bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                              />
                            ) : (
                              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs font-medium text-indigo-950">
                                {teacherBoardNotes[currentQuestion.id]}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`p-5 rounded-2xl border flex flex-col items-center justify-center text-center gap-3 ${
                      isDarkCanvas
                        ? 'bg-slate-800/60 border-slate-700 text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Layers className="w-7 h-7 text-indigo-500" />
                    <div className="space-y-1">
                      <div className="text-sm font-bold">
                        Pembahasan Soal Nomor {currentIndex + 1} Disembunyikan Sementara
                      </div>
                      <p className="text-xs text-slate-500 max-w-sm">
                        Ajak siswa memilih jawaban di sebelah kiri terlebih dahulu, lalu klik tombol di bawah untuk membedah kunci jawaban dan pembahasannya.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsKeyRevealed(true);
                        setIsPembahasanRevealed(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Buka Kunci &amp; Bedah Pembahasan</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* FOOTER NAVIGASI CEPAT BAWAH SLIDE */}
            <div
              className={`border-t px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                isDarkCanvas
                  ? 'bg-slate-950 border-slate-800 text-slate-300'
                  : 'bg-slate-50 border-slate-200/90 text-slate-600'
              }`}
            >
              <button
                type="button"
                onClick={() => goToSlide(currentIndex - 1)}
                disabled={currentIndex === 0}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-bold text-xs cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
                  isDarkCanvas
                    ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-white'
                    : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Soal Sebelumnya (No. {Math.max(1, currentIndex)})</span>
              </button>

              <div className="text-xs font-medium">
                Slide Nomor{' '}
                <strong className="font-mono tabular-nums font-bold">
                  {currentIndex + 1}
                </strong>{' '}
                dari{' '}
                <strong className="font-mono tabular-nums font-bold">
                  {examQuestions.length}
                </strong>{' '}
                ({slideProgressPercent}%)
              </div>

              <button
                type="button"
                onClick={() => goToSlide(currentIndex + 1)}
                disabled={currentIndex >= examQuestions.length - 1}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-xs cursor-pointer"
              >
                <span>
                  Soal Berikutnya (No.{' '}
                  {Math.min(examQuestions.length, currentIndex + 2)})
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPresentasiPembahasanTab;
