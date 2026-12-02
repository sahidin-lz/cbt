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
  BookOpen,
  BarChart3,
  Maximize2,
  Minimize2,
  Edit3,
  Save,
  X,
  Sparkles,
  Layers,
  Users,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  HelpCircle,
} from 'lucide-react';
import { useAdminDashboard } from '../../context/AdminDashboardContext';
import { MathAndTableRenderer } from '../MathAndTableRenderer';
import { getEffectiveMataPelajaran } from '../../utils/cbtLogic';
import { updateManualQuestionCbt } from '../../lib/cbtFirestoreService';
import { QuestionItem } from '../../types/cbt';

function resolveCognitiveLabel(q: QuestionItem): 'HOTS' | 'LOTS' {
  return q.tipe_soal === 'Kompleks' || Number(q.bobot || 0) >= 3 ? 'HOTS' : 'LOTS';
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

  // Sinkronkan default exam jika exams baru termuat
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

  // Filter Varian Paket Soal (SEMUA, A, B, dst.) & Filter Kelas untuk Statistik Jawaban
  const [selectedVariantFilter, setSelectedVariantFilter] = useState<string>('SEMUA');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('SEMUA');

  // Index nomor soal yang sedang dipresentasikan (0-based)
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  // Mode Presentasi Interaktif: Apakah Kunci & Pembahasan disembunyikan dulu saat pindah nomor (mode kuis interaktif kelas)
  const [autoHideOnNextSlide, setAutoHideOnNextSlide] = useState<boolean>(false);
  const [isKeyRevealed, setIsKeyRevealed] = useState<boolean>(true);
  const [isPembahasanRevealed, setIsPembahasanRevealed] = useState<boolean>(true);
  const [isStatsRevealed, setIsStatsRevealed] = useState<boolean>(true);

  // Mode Proyektor / Fullscreen & Ukuran Font
  const [isProjectorFullscreen, setIsProjectorFullscreen] = useState<boolean>(false);
  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xlarge'>('large');

  // Kontrol Minimize 4 Arah di dalam Modul Presentasi
  const [isTopToolbarMinimized, setIsTopToolbarMinimized] = useState<boolean>(false);
  const [isNumberGridMinimized, setIsNumberGridMinimized] = useState<boolean>(false);
  const [slideLayoutAlign, setSlideLayoutAlign] = useState<'full' | 'left' | 'right'>('full');

  // State Edit Cepat Pembahasan langsung di Slide Presentasi
  const [isEditingPembahasan, setIsEditingPembahasan] = useState<boolean>(false);
  const [draftPembahasan, setDraftPembahasan] = useState<string>('');
  const [isSavingPembahasan, setIsSavingPembahasan] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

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

  // Daftar varian paket yang tersedia di ujian ini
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

  // Reset nomor ke 0 saat ganti paket ujian atau filter varian
  useEffect(() => {
    setCurrentIndex(0);
    setIsEditingPembahasan(false);
    setSaveFeedback(null);
  }, [selectedExamId, selectedVariantFilter]);

  const currentQuestion = examQuestions[currentIndex] || null;

  // Navigasi Pindah Nomor Soal
  const goToSlide = useCallback(
    (nextIdx: number) => {
      if (examQuestions.length === 0) return;
      const clamped = Math.max(0, Math.min(examQuestions.length - 1, nextIdx));
      setCurrentIndex(clamped);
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

  // Hitung Statistik Jawaban Siswa per Nomor Soal (0 Extra Firestore Reads — dari state lokal results)
  const questionStatsMap = useMemo(() => {
    const map = new Map<
      number,
      {
        totalAnswered: number;
        correctCount: number;
        correctPercent: number;
        optionCounts: Record<string, number>;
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

      map.set(Number(q.id), {
        totalAnswered,
        correctCount,
        correctPercent,
        optionCounts,
      });
    });

    return map;
  }, [selectedExam, results, students, selectedClassFilter, examQuestions]);

  const currentStats = currentQuestion
    ? questionStatsMap.get(Number(currentQuestion.id))
    : undefined;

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
      setSaveFeedback('Pembahasan soal berhasil disimpan.');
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

  return (
    <div
      className={`${
        isProjectorFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950/95 overflow-y-auto p-3 sm:p-6'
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
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider">
                  <Presentation className="w-3.5 h-3.5" />
                  <span>Mode Proyektor &amp; Diskusi Kelas</span>
                </span>
                {selectedExam && (
                  <span className="px-2.5 py-0.5 rounded-md bg-white/15 border border-white/20 text-cyan-200 text-[11px] font-bold">
                    {getEffectiveMataPelajaran(selectedExam)} · {examQuestions.length} Soal ({countWithPembahasan} Berpembahasan)
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Presentasi Pembahasan Soal Per Nomor
              </h2>
              <p className="text-xs text-blue-200/90">
                Tampilkan soal satu per satu di layar proyektor kelas, buka kunci jawaban &amp; pembahasan secara bertahap, serta pantau statistik jawaban siswa per nomor.
              </p>
            </div>

            {/* Tombol Kontrol Minimize 4 Arah & Layar Penuh */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsTopToolbarMinimized((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-amber-300 cursor-pointer"
                title="Minimize / Buka Filter & Kontrol Atas"
              >
                {isTopToolbarMinimized ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka Filter Atas</span>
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
                onClick={() => setIsNumberGridMinimized((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-cyan-200 cursor-pointer"
                title="Minimize / Buka Daftar Nomor Soal"
              >
                {isNumberGridMinimized ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka Nomor</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Minimize Nomor</span>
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
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors shadow-2xs ${
                  isProjectorFullscreen
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                }`}
              >
                {isProjectorFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Keluar Mode Proyektor</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Layar Penuh Proyektor</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* TOOLBAR PEMILIH PAKET UJIAN, FILTER KELAS & PENGATURAN SLIDE */}
          {!isTopToolbarMinimized && (
            <div className="p-4 bg-slate-50/80 border-b border-slate-200/80 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {/* Pilih Paket Ujian */}
                <div className="md:col-span-2">
                  <label
                    htmlFor="presentasi-select-exam"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1"
                  >
                    Pilih Paket Ujian untuk Dipresentasikan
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
                          {ex.judul_ujian} — {getEffectiveMataPelajaran(ex)} ({qCount} Soal · Status: {ex.status_ujian || 'AKTIF'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Filter Varian Paket */}
                <div>
                  <label
                    htmlFor="presentasi-select-variant"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1"
                  >
                    Filter Varian Paket Soal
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

                {/* Filter Kelas untuk Statistik Jawaban Siswa */}
                <div>
                  <label
                    htmlFor="presentasi-select-class"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1"
                  >
                    Statistik Jawaban Kelas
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

              {/* Bar Pengaturan Interaktif Guru (Ukuran Huruf, Sembunyikan Kunci saat Ganti Nomor, Pintasan) */}
              <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold text-slate-600">
                    Mode Diskusi Kelas:
                  </span>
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
                    title="Jika aktif, setiap pindah ke nomor berikutnya kunci jawaban & pembahasan otomatis disembunyikan dulu agar siswa bisa menebak/menjawab lebih dulu"
                  >
                    {autoHideOnNextSlide ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-amber-700" />
                        <span>Mode Tanya Siswa Dulu (Kunci Tertutup Saat Pindah Nomor)</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Langsung Tampilkan Kunci &amp; Pembahasan</span>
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
                      {isStatsRevealed ? 'Statistik Jawaban: ON' : 'Statistik Jawaban: OFF'}
                    </span>
                  </button>
                </div>

                {/* Pengaturan Ukuran Teks Proyektor */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600">
                    Ukuran Teks Proyektor:
                  </span>
                  {(
                    [
                      { id: 'normal', label: 'A (Standar)' },
                      { id: 'large', label: 'A+ (Proyektor)' },
                      { id: 'xlarge', label: 'A++ (Aula Besar)' },
                    ] as const
                  ).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setFontScale(sz.id)}
                      className={`px-2.5 py-1 rounded-lg font-extrabold text-xs cursor-pointer border ${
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs cursor-pointer ml-1"
                    title="Atur apakah pembahasan ini juga dibuka di HP/Laptop Siswa"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700" />
                    <span>Atur Rilis ke Siswa</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PALET NAVIGASI NOMOR SOAL (1 s/d N) */}
          {!isNumberGridMinimized && examQuestions.length > 0 && (
            <div className="p-3.5 bg-white">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Pilih Nomor Soal untuk Dipresentasikan (Klik Nomor atau Gunakan Panah Keyboard ⬅️ ➡️)
                </span>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
                    <span>Sedang Dibuka</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-400 inline-block" />
                    <span>Sudah Ada Pembahasan</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-400 inline-block" />
                    <span>Belum Ada Pembahasan</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 max-h-40 overflow-y-auto p-1">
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
                      className={`min-w-10 h-10 px-2 rounded-xl font-mono text-xs font-extrabold transition-all cursor-pointer flex flex-col items-center justify-center border ${
                        isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-700 ring-2 ring-indigo-300 shadow-sm scale-105'
                          : hasPembahasan
                            ? 'bg-emerald-50/90 hover:bg-emerald-100 text-emerald-950 border-emerald-300'
                            : 'bg-amber-50/80 hover:bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      <span>{idx + 1}</span>
                      {qStat && qStat.totalAnswered > 0 && (
                        <span
                          className={`text-[9px] leading-none ${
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
        {/* SLIDE PRESENTASI UTAMA PER NOMOR                                  */}
        {/* ================================================================= */}
        {!currentQuestion ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <HelpCircle className="w-10 h-10 text-slate-400 mx-auto" />
            <div className="text-base font-extrabold text-slate-800">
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
          <div className="bg-white border-2 border-indigo-200/90 rounded-2xl overflow-hidden shadow-md">
            {/* Bar Navigasi Atas Slide (Nomor X dari N + Tombol Prev/Next + Buka Kunci/Pembahasan) */}
            <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-indigo-900">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => goToSlide(currentIndex - 1)}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:pointer-events-none text-white font-extrabold text-xs cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>

                <div className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm sm:text-base tracking-tight shadow-2xs">
                  SOAL NOMOR {currentIndex + 1}{' '}
                  <span className="text-xs font-bold opacity-80">
                    / {examQuestions.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => goToSlide(currentIndex + 1)}
                  disabled={currentIndex >= examQuestions.length - 1}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:pointer-events-none text-white font-extrabold text-xs cursor-pointer transition-colors"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                {/* Badge Metadata Soal */}
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold uppercase ${
                    resolveCognitiveLabel(currentQuestion) === 'HOTS'
                      ? 'bg-rose-500/30 text-rose-200 border border-rose-400/40'
                      : 'bg-cyan-500/30 text-cyan-200 border border-cyan-400/40'
                  }`}
                >
                  {resolveCognitiveLabel(currentQuestion)}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-blue-200">
                  {currentQuestion.tipe_soal} (Bobot: {currentQuestion.bobot || 2})
                </span>
                {currentQuestion.data_opsi?.variasi_paket && (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/30 border border-indigo-400/40 text-xs font-mono font-bold text-amber-300">
                    Varian {currentQuestion.data_opsi.variasi_paket}
                  </span>
                )}
              </div>

              {/* Tombol Reveal Kunci Jawaban & Pembahasan di Slide */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsKeyRevealed((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold text-xs cursor-pointer transition-all ${
                    isKeyRevealed
                      ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-xs'
                      : 'bg-white/15 hover:bg-white/25 text-amber-300 border border-amber-400/50'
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
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold text-xs cursor-pointer transition-all ${
                    isPembahasanRevealed
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-xs'
                      : 'bg-white/15 hover:bg-white/25 text-cyan-200 border border-cyan-400/50'
                  }`}
                >
                  {isPembahasanRevealed ? (
                    <>
                      <EyeOff className="w-4 h-4" />
                      <span>Sembunyikan Pembahasan</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Buka Pembahasan Nomor {currentIndex + 1}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* ISI UTAMA SLIDE SOAL */}
            <div className="p-5 sm:p-8 space-y-6">
              {/* Wacana / Stimulus jika ada */}
              {currentQuestion.data_opsi?.wacana &&
                currentQuestion.data_opsi.wacana.trim().length > 0 && (
                  <div className="p-5 rounded-2xl bg-slate-50 border-l-4 border-indigo-600 border border-slate-200/90 space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>Wacana / Stimulus Soal Nomor {currentIndex + 1}</span>
                    </div>
                    <div className={`${textSizeClasses.question} text-slate-800`}>
                      <MathAndTableRenderer
                        content={currentQuestion.data_opsi.wacana}
                      />
                    </div>
                  </div>
                )}

              {/* Pertanyaan / Pokok Soal */}
              <div className="space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Pertanyaan Nomor {currentIndex + 1}:
                </div>
                <div
                  className={`${textSizeClasses.question} font-semibold text-slate-900 bg-white`}
                >
                  <MathAndTableRenderer content={currentQuestion.teks_soal} />
                </div>
              </div>

              {/* OPSI JAWABAN A, B, C, D, E BESERTA HIGHLIGHT KUNCI & STATISTIK PEMILIH */}
              {currentQuestion.data_opsi?.opsi && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Pilihan Jawaban:
                    </span>
                    {currentStats && currentStats.totalAnswered > 0 && isStatsRevealed && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-extrabold">
                        <Users className="w-3.5 h-3.5 text-indigo-600" />
                        <span>
                          Dijawab Benar oleh {currentStats.correctCount} dari{' '}
                          {currentStats.totalAnswered} Siswa ({currentStats.correctPercent}%)
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {(['A', 'B', 'C', 'D', 'E'] as const).map((letter) => {
                      const optionText =
                        currentQuestion.data_opsi?.opsi?.[letter] || '';
                      if (!optionText && letter === 'E') return null;

                      const normalizedKeys = (
                        currentQuestion.kunci_jawaban || []
                      ).map((k) => String(k).trim().toUpperCase());
                      const isCorrectOption = normalizedKeys.includes(letter);

                      const pickedCount =
                        currentStats?.optionCounts?.[letter] || 0;
                      const pickedPercent =
                        currentStats && currentStats.totalAnswered > 0
                          ? Math.round(
                              (pickedCount / currentStats.totalAnswered) * 100
                            )
                          : 0;

                      return (
                        <div
                          key={letter}
                          className={`p-4 rounded-2xl border-2 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isKeyRevealed && isCorrectOption
                              ? 'bg-emerald-50/90 border-emerald-500 shadow-sm ring-2 ring-emerald-200'
                              : 'bg-slate-50/70 border-slate-200/90 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-xl font-mono font-extrabold text-base flex items-center justify-center shrink-0 border ${
                                isKeyRevealed && isCorrectOption
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : 'bg-white text-slate-800 border-slate-300'
                              }`}
                            >
                              {letter}
                            </span>
                            <div
                              className={`${textSizeClasses.option} ${
                                isKeyRevealed && isCorrectOption
                                  ? 'font-extrabold text-emerald-950'
                                  : 'font-medium text-slate-800'
                              } pt-1 min-w-0 flex-1`}
                            >
                              <MathAndTableRenderer content={optionText || '-'} />
                            </div>
                          </div>

                          {/* Indikator Kunci Benar & Bar Statistik Siswa yang Memilih Opsi Ini */}
                          <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                            {isKeyRevealed && isCorrectOption && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-2xs">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>KUNCI JAWABAN</span>
                              </span>
                            )}

                            {isStatsRevealed &&
                              currentStats &&
                              currentStats.totalAnswered > 0 && (
                                <div
                                  className="px-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold text-slate-700 flex items-center gap-2"
                                  title={`${pickedCount} siswa memilih opsi ${letter}`}
                                >
                                  <div className="w-14 h-2 rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        isKeyRevealed && isCorrectOption
                                          ? 'bg-emerald-500'
                                          : 'bg-indigo-500'
                                      }`}
                                      style={{ width: `${pickedPercent}%` }}
                                    />
                                  </div>
                                  <span>
                                    {pickedCount} siswa ({pickedPercent}%)
                                  </span>
                                </div>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ============================================================= */}
              {/* PANEL PEMBAHASAN SOAL PER NOMOR (DENGAN FITUR EDIT LANGSUNG)   */}
              {/* ============================================================= */}
              {isPembahasanRevealed ? (
                <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-amber-50/80 border-2 border-amber-300/90 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-200/80">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-xs uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Pembahasan Soal Nomor {currentIndex + 1}</span>
                      </span>
                      {isKeyRevealed && (
                        <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white font-mono font-extrabold text-xs">
                          Kunci: {(currentQuestion.kunci_jawaban || []).join(', ')}
                        </span>
                      )}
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-extrabold cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                        <span>
                          {(currentQuestion.data_opsi?.pembahasan || '').trim()
                            ? 'Edit Pembahasan Nomor Ini'
                            : '+ Tulis Pembahasan Nomor Ini'}
                        </span>
                      </button>
                    )}
                  </div>

                  {saveFeedback && (
                    <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-xs font-bold text-emerald-900">
                      {saveFeedback}
                    </div>
                  )}

                  {isEditingPembahasan ? (
                    <div className="space-y-3">
                      <label
                        htmlFor="inline-pembahasan-textarea"
                        className="block text-xs font-extrabold text-amber-950"
                      >
                        Ketik / Perbarui Pembahasan untuk Soal Nomor {currentIndex + 1}:
                      </label>
                      <textarea
                        id="inline-pembahasan-textarea"
                        rows={4}
                        value={draftPembahasan}
                        onChange={(e) => setDraftPembahasan(e.target.value)}
                        placeholder="Tuliskan penjelasan konsep, rumus, atau alasan mengapa opsi kunci jawaban tersebut benar..."
                        className="w-full p-3.5 text-sm bg-white border-2 border-amber-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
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
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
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
                  ) : (currentQuestion.data_opsi?.pembahasan || '').trim().length >
                    0 ? (
                    <div
                      className={`${textSizeClasses.pembahasan} text-slate-900 font-medium`}
                    >
                      <MathAndTableRenderer
                        content={currentQuestion.data_opsi?.pembahasan || ''}
                      />
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-white/80 border border-dashed border-amber-300 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="font-extrabold block">
                          Soal Nomor {currentIndex + 1} belum memiliki teks pembahasan.
                        </span>
                        <span className="text-slate-600">
                          Anda dapat langsung menulis pembahasan di sini atau mengunggah file Word/Excel pelengkap pembahasan di menu Bank Soal.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftPembahasan('');
                          setIsEditingPembahasan(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Tulis Pembahasan Sekarang</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <span>
                      Pembahasan Soal Nomor {currentIndex + 1} sedang disembunyikan (Mode Diskusi Kelas).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsKeyRevealed(true);
                      setIsPembahasanRevealed(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Buka Kunci &amp; Pembahasan Sekarang</span>
                  </button>
                </div>
              )}
            </div>

            {/* FOOTER NAVIGASI CEPAT BAWAH SLIDE */}
            <div className="bg-slate-50 border-t border-slate-200/90 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToSlide(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none border border-slate-300 text-slate-800 font-extrabold text-xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Soal Sebelumnya (No. {Math.max(1, currentIndex)})</span>
              </button>

              <div className="text-xs font-bold text-slate-600">
                Menampilkan Nomor{' '}
                <strong className="text-indigo-700 font-extrabold">
                  {currentIndex + 1}
                </strong>{' '}
                dari{' '}
                <strong className="text-slate-900 font-extrabold">
                  {examQuestions.length}
                </strong>{' '}
                Butir Soal
              </div>

              <button
                type="button"
                onClick={() => goToSlide(currentIndex + 1)}
                disabled={currentIndex >= examQuestions.length - 1}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:pointer-events-none text-white font-extrabold text-xs cursor-pointer shadow-2xs"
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
