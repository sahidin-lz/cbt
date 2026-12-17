import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Home,
  Calendar,
  Award,
  History,
  User,
  LogOut,
  Play,
  KeyRound,
  CheckCircle2,
  Clock,
  BookOpen,
  Download,
  Sparkles,
  AlertTriangle,
  Lock,
  Shuffle,
  ShieldCheck,
  Bell,
  Save,
  Eye,
  EyeOff,
  BarChart3,
  Target,
  TrendingUp,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  ExamItem,
  QuestionItem,
  StudentItem,
  ResultItem,
  AnalisisAI,
} from '../types/cbt';
import {
  calculateExamScore,
  calculateStudentLotsVsHots,
  canStudentAccessExamPembahasan,
  extractTingkatFromKelas,
  getEffectiveMataPelajaran,
  getStudentAbsenInfoInClass,
  getStudentPembahasanLockInfo,
  isExamMatchedForStudentClass,
  resolveProportionalStudentExamPackage,
  resolveStudentExamPackagesBySubject,
  resolveSyncedStudentAnswersForExam,
  verifyExamSessionToken,
} from '../utils/cbtLogic';
import {
  updateStudentProfileAndPasswordCbt,
  generateAiAnalysisCbt,
  fetchSingleStudentStatusOnce,
  clearLocalStudentBlockCacheCbt,
} from '../lib/cbtFirestoreService';
import {
  downloadSingleStudentResultPdf,
  downloadStudentTokenCardsPdf,
  formatExamAttemptTimeShort,
  formatExamAttemptTimeFull,
} from '../utils/cbtPdfGenerator';
import { MathAndTableRenderer } from './MathAndTableRenderer';
import { StatusChip, Stepper } from './ui';

export type StudentDashboardMenu =
  | 'beranda'
  | 'jadwal'
  | 'kemampuan'
  | 'hasil'
  | 'riwayat'
  | 'profil';

interface StudentAccountDashboardProps {
  student: StudentItem;
  allStudents: StudentItem[];
  exams: ExamItem[];
  questions: QuestionItem[];
  results: ResultItem[];
  initialMenu?: StudentDashboardMenu;
  hasSavedProgressForExam: (examId: number) => {
    hasProgress: boolean;
    answeredCount: number;
  };
  onStartExamWithSessionToken: (exam: ExamItem) => Promise<void>;
  onStudentUpdated: (updated: StudentItem) => void;
  onRefreshData: () => void;
  onLogout: () => void;
}

export const StudentAccountDashboard: React.FC<StudentAccountDashboardProps> = ({
  student,
  allStudents,
  exams,
  questions,
  results,
  initialMenu = 'beranda',
  hasSavedProgressForExam,
  onStartExamWithSessionToken,
  onStudentUpdated,
  onRefreshData,
  onLogout,
}) => {
  const [activeMenu, setActiveMenu] = useState<StudentDashboardMenu>(initialMenu);
  const [studentMapelFilter, setStudentMapelFilter] = useState<string>('SEMUA');

  // Modal state for entering Teacher's Exam Session Token when clicking "Mulai Ujian"
  const [tokenModalExam, setTokenModalExam] = useState<ExamItem | null>(null);
  const liveTokenModalExam = useMemo(() => {
    if (!tokenModalExam) return null;
    return (
      exams.find((e) => Number(e.id) === Number(tokenModalExam.id)) ||
      tokenModalExam
    );
  }, [tokenModalExam, exams]);
  const [sessionTokenInput, setSessionTokenInput] = useState('');
  const [sessionTokenError, setSessionTokenError] = useState<string | null>(null);
  const [isParticipantConfirmed, setIsParticipantConfirmed] = useState(false);
  const [isStartingExam, setIsStartingExam] = useState(false);

  // Profile & Change Login Password/Token state
  const [nisnInput, setNisnInput] = useState(student.nisn || '');
  const [newPasswordInput, setNewPasswordInput] = useState(
    student.password_login || student.token_ujian || ''
  );
  const [confirmPasswordInput, setConfirmPasswordInput] = useState(
    student.password_login || student.token_ujian || ''
  );
  const [syncSystemTokenCard, setSyncSystemTokenCard] = useState(true);
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // AI evaluation loading state per result ID in Hasil Ujian tab
  const [generatingAiResultId, setGeneratingAiResultId] = useState<number | null>(
    null
  );
  const [localAiOverrides, setLocalAiOverrides] = useState<
    Record<number, AnalisisAI>
  >({});
  const [expandedPembahasanResultIds, setExpandedPembahasanResultIds] = useState<
    number[]
  >([]);

  const toggleExpandPembahasanResult = (resultId: number) => {
    setExpandedPembahasanResultIds((prev) =>
      prev.includes(resultId)
        ? prev.filter((id) => id !== resultId)
        : [...prev, resultId]
    );
  };

  const studentTingkat = useMemo(
    () => extractTingkatFromKelas(student.kelas),
    [student.kelas]
  );

  const absenInfo = useMemo(
    () => getStudentAbsenInfoInClass(student, allStudents),
    [student, allStudents]
  );

  // Proportional package allocation for this student
  const proportionalAlloc = useMemo(() => {
    if (exams.length === 0) return null;
    return resolveProportionalStudentExamPackage({
      student,
      allStudents,
      exams,
      questions,
    });
  }, [student, allStudents, exams, questions]);

  // Subject-by-subject assigned packages (Active exams: each subject resolves the student's exact Ganjil/Genap or assigned package)
  const activeSubjectAllocations = useMemo(() => {
    return resolveStudentExamPackagesBySubject({
      student,
      allStudents,
      exams,
      questions,
      requireActive: true,
    });
  }, [student, allStudents, exams, questions]);

  // Subject-by-subject assigned packages (All statuses for Jadwal Ujian)
  const allSubjectAllocations = useMemo(() => {
    return resolveStudentExamPackagesBySubject({
      student,
      allStudents,
      exams,
      questions,
      requireActive: false,
    });
  }, [student, allStudents, exams, questions]);

  // All submitted results belonging to this student
  const studentResults = useMemo(() => {
    return results
      .filter((r) => Number(r.student_id) === Number(student.id))
      .sort((a, b) => Number(b.id) - Number(a.id));
  }, [results, student.id]);

  // All exams distributed to this student's class/grade (includes assigned package first + all sibling packages in the class pool so every package can immediately run during Ujian Susulan / Ujian Ulang)
  const classMatchedExams = useMemo(() => {
    const byId = new Map<number, ExamItem>();

    allSubjectAllocations.forEach((a) => {
      if (a.assignedExam) {
        byId.set(Number(a.assignedExam.id), a.assignedExam);
      }
      a.allPackagesInSubject.forEach((poolEx) => {
        if (!byId.has(Number(poolEx.id))) {
          byId.set(Number(poolEx.id), poolEx);
        }
      });
    });

    exams
      .filter((ex) =>
        isExamMatchedForStudentClass(ex, student.kelas, {
          requireActive: false,
        })
      )
      .forEach((ex) => {
        if (!byId.has(Number(ex.id))) {
          byId.set(Number(ex.id), ex);
        }
      });

    studentResults.forEach((r) => {
      const completedExam = exams.find(
        (e) => Number(e.id) === Number(r.exam_id)
      );
      if (completedExam && !byId.has(Number(completedExam.id))) {
        byId.set(Number(completedExam.id), completedExam);
      }
    });

    return Array.from(byId.values());
  }, [allSubjectAllocations, exams, student.kelas, studentResults]);

  // Active exams available right now for this student's class (per subject), with fallback to allSubjectAllocations so Ujian Susulan / Ujian Ulang packages are always immediately runnable
  const activeClassExams = useMemo(() => {
    if (activeSubjectAllocations.length > 0) {
      return activeSubjectAllocations.map((a) => a.assignedExam);
    }
    if (allSubjectAllocations.length > 0) {
      return allSubjectAllocations.map((a) => a.assignedExam);
    }
    const activeMatched = exams.filter((ex) =>
      isExamMatchedForStudentClass(ex, student.kelas, { requireActive: true })
    );
    if (activeMatched.length > 0) return activeMatched;
    return exams.filter((ex) =>
      isExamMatchedForStudentClass(ex, student.kelas, { requireActive: false })
    );
  }, [activeSubjectAllocations, allSubjectAllocations, exams, student.kelas]);

  const studentAvailableMapels = useMemo(() => {
    const set = new Set<string>();
    classMatchedExams.forEach((ex) => {
      const m = getEffectiveMataPelajaran(ex);
      if (m) set.add(m);
    });
    exams.forEach((ex) => {
      const m = getEffectiveMataPelajaran(ex);
      if (m) set.add(m);
    });
    if (set.size === 0) set.add('Sosiologi');
    return Array.from(set);
  }, [classMatchedExams, exams]);

  const filteredClassMatchedExams = useMemo(() => {
    if (studentMapelFilter === 'SEMUA') return classMatchedExams;
    return classMatchedExams.filter(
      (ex) =>
        getEffectiveMataPelajaran(ex).toUpperCase() ===
        studentMapelFilter.toUpperCase()
    );
  }, [classMatchedExams, studentMapelFilter]);

  const filteredStudentResults = useMemo(() => {
    if (studentMapelFilter === 'SEMUA') return studentResults;
    return studentResults.filter((r) => {
      const ex = exams.find((e) => Number(e.id) === Number(r.exam_id));
      return (
        getEffectiveMataPelajaran(ex).toUpperCase() ===
        studentMapelFilter.toUpperCase()
      );
    });
  }, [studentResults, studentMapelFilter, exams]);

  const completedExamIds = useMemo(() => {
    return new Set(studentResults.map((r) => Number(r.exam_id)));
  }, [studentResults]);

  const averageScore = useMemo(() => {
    if (studentResults.length === 0) return null;
    const sum = studentResults.reduce(
      (acc, r) => acc + (Number(r.skor_angka) || 0),
      0
    );
    return Math.round((sum / studentResults.length) * 10) / 10;
  }, [studentResults]);

  const assignedPackageBadge =
    student.kode_soal ||
    proportionalAlloc?.packageCode ||
    student.variasi_paket ||
    'PAKET-A';

  // Helper to resolve question list for a result/exam even if question package IDs were updated
  const resolveQuestionsForExamOrResult = useCallback(
    (examId: number, resItem?: ResultItem | null): QuestionItem[] => {
      const directQs = questions.filter(
        (q) => Number(q.exam_id) === Number(examId)
      );
      if (directQs.length > 0) return directQs;

      if (resItem) {
        const resQs = questions.filter(
          (q) => Number(q.exam_id) === Number(resItem.exam_id)
        );
        if (resQs.length > 0) return resQs;

        const ansKeys = Object.keys(resItem.jawaban_siswa || {});
        if (ansKeys.length > 0) {
          const byId = new Map<string, QuestionItem>();
          questions.forEach((q) => byId.set(String(q.id), q));
          const matchedAnsQs = ansKeys
            .map((k) => byId.get(String(k)))
            .filter((q): q is QuestionItem => Boolean(q));
          if (matchedAnsQs.length > 0) return matchedAnsQs;
        }
      }

      const fallbackExam = exams.find((ex) =>
        isExamMatchedForStudentClass(ex, student.kelas, {
          requireActive: false,
        })
      );
      if (fallbackExam) {
        return questions.filter(
          (q) => Number(q.exam_id) === Number(fallbackExam.id)
        );
      }
      return [];
    },
    [questions, exams, student.kelas]
  );

  // Comprehensive Student Progress & Competency Profile Analytics
  const studentCompetencyProfile = useMemo(() => {
    const totalAssigned = Math.max(1, classMatchedExams.length);
    const completedCount = studentResults.length;
    const completionPercent = Math.min(
      100,
      Math.round((completedCount / totalAssigned) * 100)
    );

    let inProgressCount = 0;
    classMatchedExams.forEach((ex) => {
      if (!completedExamIds.has(Number(ex.id))) {
        const prog = hasSavedProgressForExam(ex.id);
        if (prog.hasProgress) inProgressCount += 1;
      }
    });

    const scores = studentResults.map((r) => Number(r.skor_angka) || 0);
    const avg =
      scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) /
          10
        : 0;
    const highest = scores.length > 0 ? Math.max(...scores) : 0;
    const lowest = scores.length > 0 ? Math.min(...scores) : 0;
    const passKkmCount = scores.filter((s) => s >= 70).length;
    const passKkmRate =
      scores.length > 0 ? Math.round((passKkmCount / scores.length) * 100) : 0;

    let totalLotsSum = 0;
    let totalHotsSum = 0;
    let totalPgTunggalSum = 0;
    let totalPgTunggalCount = 0;
    let totalPgKompleksSum = 0;
    let totalPgKompleksCount = 0;

    const subjectRows = classMatchedExams.map((ex) => {
      const mapel = getEffectiveMataPelajaran(ex);
      const resItem =
        studentResults.find((r) => Number(r.exam_id) === Number(ex.id)) ||
        studentResults.find((r) => {
          const rEx = exams.find((e) => Number(e.id) === Number(r.exam_id));
          return (
            getEffectiveMataPelajaran(rEx).toUpperCase() === mapel.toUpperCase()
          );
        }) ||
        null;
      const examQs = resolveQuestionsForExamOrResult(ex.id, resItem);
      const prog = hasSavedProgressForExam(ex.id);

      let lotsScore = 0;
      let hotsScore = 0;
      let pgScore = 0;
      let pgkScore = 0;

      if (resItem) {
        const syncedAns = resolveSyncedStudentAnswersForExam({
          questions: examQs,
          jawabanSiswa: resItem.jawaban_siswa || {},
          student,
          exam: ex,
          recordedScore: resItem.skor_angka,
        });

        const lh = calculateStudentLotsVsHots(
          examQs,
          syncedAns,
          resItem.skor_angka,
          localAiOverrides[resItem.id] || resItem.analisis_ai
        );
        lotsScore = lh.lotsScore;
        hotsScore = lh.hotsScore;

        const pgQs = examQs.filter((q) => q.tipe_soal !== 'Kompleks');
        const pgkQs = examQs.filter((q) => q.tipe_soal === 'Kompleks');
        const hasAnswerKeys = examQs.some(
          (q) => Array.isArray(q.kunci_jawaban) && q.kunci_jawaban.length > 0
        );

        if (hasAnswerKeys && pgQs.length > 0 && Object.keys(syncedAns).length > 0) {
          pgScore = calculateExamScore(pgQs, syncedAns).normalizedScore;
        } else {
          pgScore = lotsScore;
        }

        if (hasAnswerKeys && pgkQs.length > 0 && Object.keys(syncedAns).length > 0) {
          pgkScore = calculateExamScore(pgkQs, syncedAns).normalizedScore;
        } else {
          pgkScore = hotsScore;
        }

        totalLotsSum += lotsScore;
        totalHotsSum += hotsScore;
        totalPgTunggalSum += pgScore;
        totalPgTunggalCount += 1;
        totalPgKompleksSum += pgkScore;
        totalPgKompleksCount += 1;
      }

      const scoreVal = resItem ? Number(resItem.skor_angka) || 0 : null;
      let predikat = 'Belum Ujian';
      let predikatTone = 'bg-slate-100 text-slate-700 border-slate-200';
      if (scoreVal !== null) {
        if (scoreVal >= 85) {
          predikat = 'Sangat Baik (A)';
          predikatTone = 'bg-emerald-100 text-emerald-800 border-emerald-300';
        } else if (scoreVal >= 70) {
          predikat = 'Baik / Tuntas (B)';
          predikatTone = 'bg-blue-100 text-blue-800 border-blue-300';
        } else if (scoreVal >= 55) {
          predikat = 'Cukup (C)';
          predikatTone = 'bg-amber-100 text-amber-800 border-amber-300';
        } else {
          predikat = 'Perlu Penguatan (D)';
          predikatTone = 'bg-rose-100 text-rose-800 border-rose-300';
        }
      }

      return {
        exam: ex,
        mapel,
        packageCode: ex.kode_paket || assignedPackageBadge,
        questionCount: examQs.length,
        resItem,
        scoreVal,
        lotsScore: Math.round(lotsScore * 10) / 10,
        hotsScore: Math.round(hotsScore * 10) / 10,
        pgScore: Math.round(pgScore * 10) / 10,
        pgkScore: Math.round(pgkScore * 10) / 10,
        isPassedKkm: scoreVal !== null && scoreVal >= 70,
        inProgress: !resItem && prog.hasProgress,
        answeredDraftCount: prog.answeredCount,
        predikat,
        predikatTone,
      };
    });

    const overallLots =
      completedCount > 0
        ? Math.round((totalLotsSum / completedCount) * 10) / 10
        : 0;
    const overallHots =
      completedCount > 0
        ? Math.round((totalHotsSum / completedCount) * 10) / 10
        : 0;
    const overallPg =
      totalPgTunggalCount > 0
        ? Math.round((totalPgTunggalSum / totalPgTunggalCount) * 10) / 10
        : 0;
    const overallPgk =
      totalPgKompleksCount > 0
        ? Math.round((totalPgKompleksSum / totalPgKompleksCount) * 10) / 10
        : 0;

    let competencyTitle = 'Siap Memulai Evaluasi Kemampuan';
    let competencyBadge = 'Belum Ada Skor';
    let competencyTone = 'bg-slate-100 text-slate-700 border-slate-200';
    let narrative =
      'Selesaikan minimal satu paket ujian aktif pada menu Jadwal & Riwayat Ujian untuk melihat peta kemampuan kognitif LOTS, HOTS, serta profil kekuatan akademik Anda secara otomatis.';
    const strengths: string[] = [];
    const recommendations: string[] = [];

    if (completedCount > 0) {
      if (avg >= 85 && overallHots >= 80) {
        competencyTitle = 'Kompetensi Analitis & Penalaran Kritis Unggul';
        competencyBadge = 'Predikat A · Sangat Kompeten';
        competencyTone = 'bg-emerald-50 text-emerald-800 border-emerald-200';
        narrative = `Capaian rata-rata akademik Anda (${avg}/100) menunjukkan penguasaan konsep dasar (${overallLots}%) dan daya analisis kasus tingkat tinggi HOTS (${overallHots}%) yang sangat matang dan konsisten.`;
        strengths.push(
          `Penguasaan konsep dasar (LOTS ${overallLots}%) sangat kokoh dan presisi.`,
          `Kemampuan menelaah wacana & studi kasus kritis (HOTS ${overallHots}%) berada di atas rata-rata standar ketuntasan.`,
          `Ketepatan menjawab soal Pilihan Ganda Kompleks mencapai ${overallPgk}%.`
        );
        recommendations.push(
          'Pertahankan ketelitian membaca stimulus wacana panjang pada soal-soal HOTS lintas mata pelajaran.',
          'Jadikan rangkuman pembahasan PDF sebagai referensi pengayaan materi tingkat lanjut.'
        );
      } else if (avg >= 70) {
        competencyTitle = 'Kompetensi Konsep Dasar Kuat & Tuntas KKM';
        competencyBadge = 'Predikat B · Kompeten / Tuntas';
        competencyTone = 'bg-indigo-50 text-indigo-800 border-indigo-200';
        narrative = `Anda telah mencapai ketuntasan akademik (${avg}/100) dengan pemahaman konsep dasar LOTS sebesar ${overallLots}% dan penalaran analitis HOTS sebesar ${overallHots}%.`;
        strengths.push(
          `Pemahaman definisi, fakta, dan konsep dasar materi (${overallLots}%) sudah tuntas di atas KKM.`,
          `Ketepatan menjawab Pilihan Ganda Tunggal mencapai ${overallPg}%.`
        );
        if (overallHots < overallLots - 5) {
          recommendations.push(
            `Tingkatkan latihan menganalisis soal studi kasus (HOTS saat ini ${overallHots}%) agar seimbang dengan pemahaman konsep dasar Anda.`,
            `Perhatikan soal Pilihan Ganda Kompleks (${overallPgk}%) yang membutuhkan lebih dari satu jawaban benar.`
          );
        } else {
          recommendations.push(
            'Perkuat kembali topik-topik spesifik yang masih bernilai di bawah 85 melalui pembahasan PDF.'
          );
        }
      } else if (avg >= 55) {
        competencyTitle = 'Kompetensi Berkembang — Perlu Penguatan Analitis';
        competencyBadge = 'Predikat C · Cukup / Berkembang';
        competencyTone = 'bg-amber-50 text-amber-800 border-amber-200';
        narrative = `Skor rata-rata Anda (${avg}/100) menunjukkan fondasi konsep dasar sudah mulai terbentuk (${overallLots}%), namun masih memerlukan penguatan pada soal analisis wacana HOTS (${overallHots}%).`;
        strengths.push(
          `Sudah menyelesaikan ${completedCount} dari ${totalAssigned} paket ujian (${completionPercent}% progres).`,
          `Mampu menjawab sebagian soal konsep dasar (LOTS ${overallLots}%) dengan benar.`
        );
        recommendations.push(
          'Pelajari kembali konsep kunci pada setiap mata pelajaran sebelum memilih opsi jawaban.',
          'Pada soal PG Kompleks, hindari mencentang seluruh opsi sekaligus; pilih 2–3 pernyataan yang paling relevan dengan wacana.'
        );
      } else {
        competencyTitle = 'Perlu Pendampingan & Penguatan Konsep Dasar';
        competencyBadge = 'Predikat D · Perlu Remedial';
        competencyTone = 'bg-rose-50 text-rose-800 border-rose-200';
        narrative = `Capaian rata-rata saat ini (${avg}/100) masih berada di bawah batas KKM (70). Fokuskan belajar pada penguasaan konsep dasar (LOTS ${overallLots}%) dan latihan membaca soal bertahap.`;
        strengths.push(
          `Partisipasi aktif menyelesaikan ${completedCount} paket evaluasi CBT.`
        );
        recommendations.push(
          'Unduh PDF Pembahasan Soal pada menu Hasil & Peta Kemampuan untuk mempelajari kunci jawaban yang tepat.',
          'Diskusikan butir soal yang terasa sulit bersama Guru mata pelajaran untuk program remedial.'
        );
      }
    }

    return {
      totalAssigned,
      completedCount,
      completionPercent,
      inProgressCount,
      avg,
      highest,
      lowest,
      passKkmCount,
      passKkmRate,
      overallLots,
      overallHots,
      overallPg,
      overallPgk,
      subjectRows,
      competencyTitle,
      competencyBadge,
      competencyTone,
      narrative,
      strengths,
      recommendations,
    };
  }, [
    classMatchedExams,
    studentResults,
    completedExamIds,
    hasSavedProgressForExam,
    resolveQuestionsForExamOrResult,
    exams,
    student,
    localAiOverrides,
    assignedPackageBadge,
  ]);

  // Announcements from active exams or default school announcement
  const announcements = useMemo(() => {
    const customList = classMatchedExams
      .filter((ex) => ex.pengumuman && ex.pengumuman.trim().length > 0)
      .map((ex) => ({
        examId: ex.id,
        title: ex.judul_ujian,
        kategori: ex.kategori_ujian || 'Pengumuman Ujian',
        content: ex.pengumuman!.trim(),
        status: ex.status_ujian || 'AKTIF',
      }));
    return customList;
  }, [classMatchedExams]);

  const handleOpenStartExamModal = (exam: ExamItem) => {
    setSessionTokenError(null);
    setSessionTokenInput('');
    setIsParticipantConfirmed(false);
    setTokenModalExam(exam);
  };

  const [isSyncingUnblockStatus, setIsSyncingUnblockStatus] = useState(false);
  const [unblockBannerFeedback, setUnblockBannerFeedback] = useState<string | null>(null);

  const handleSyncUnblockFromDashboard = useCallback(async () => {
    setIsSyncingUnblockStatus(true);
    setUnblockBannerFeedback(null);
    try {
      const serverStatus = await fetchSingleStudentStatusOnce(student.id);
      if (serverStatus && serverStatus !== 'Diblokir') {
        clearLocalStudentBlockCacheCbt(
          student.id,
          student.token_ujian,
          undefined,
          serverStatus
        );
        const updatedStudent: StudentItem = {
          ...student,
          status_ujian: serverStatus,
          live_telemetry: student.live_telemetry
            ? {
                ...student.live_telemetry,
                tab_violations: 0,
                inspect_attempts: 0,
                devtools_open: false,
              }
            : undefined,
        };
        onStudentUpdated(updatedStudent);
        onRefreshData();
      } else {
        setUnblockBannerFeedback(
          `Dicek pukul ${new Date().toLocaleTimeString('id-ID')}: Status di server masih "Diblokir". Pastikan Guru Pengawas sudah mengklik tombol [Buka Kunci] pada menu Live Monitor / Database Siswa.`
        );
      }
    } finally {
      setIsSyncingUnblockStatus(false);
    }
  }, [student, onStudentUpdated, onRefreshData]);

  const handleConfirmSessionTokenAndStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTokenModalExam) return;
    setSessionTokenError(null);

    if (student.status_ujian === 'Diblokir') {
      setIsStartingExam(true);
      const latestServerStatus = await fetchSingleStudentStatusOnce(student.id);
      setIsStartingExam(false);

      if (latestServerStatus && latestServerStatus !== 'Diblokir') {
        clearLocalStudentBlockCacheCbt(
          student.id,
          student.token_ujian,
          liveTokenModalExam.id,
          latestServerStatus
        );
        onStudentUpdated({
          ...student,
          status_ujian: latestServerStatus,
          live_telemetry: student.live_telemetry
            ? {
                ...student.live_telemetry,
                tab_violations: 0,
                inspect_attempts: 0,
                devtools_open: false,
              }
            : undefined,
        });
      } else {
        setSessionTokenError(
          'Akun ujian Anda masih tercatat DIBLOKIR di server. Silakan minta Guru Pengawas klik [Buka Kunci] pada Konsol Guru, lalu coba kembali.'
        );
        return;
      }
    }

    const check = verifyExamSessionToken({
      exam: liveTokenModalExam,
      student,
      inputToken: sessionTokenInput,
      allExams: exams,
    });

    if (!check.ok) {
      setSessionTokenError(check.error);
      return;
    }

    setIsStartingExam(true);
    try {
      await onStartExamWithSessionToken(liveTokenModalExam);
      setTokenModalExam(null);
    } catch (err: any) {
      setSessionTokenError(
        err?.message || 'Gagal memulai sesi ujian. Silakan coba lagi.'
      );
    } finally {
      setIsStartingExam(false);
    }
  };

  const handleSaveProfileAndPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);

    const cleanPass = newPasswordInput.trim();
    const cleanConfirm = confirmPasswordInput.trim();

    if (cleanPass.length < 4 || cleanPass.length > 32) {
      setProfileFeedback({
        type: 'error',
        message:
          'Password / Token Login baru harus terdiri dari 4 hingga 32 karakter.',
      });
      return;
    }

    if (cleanPass !== cleanConfirm) {
      setProfileFeedback({
        type: 'error',
        message:
          'Konfirmasi Password / Token Login tidak cocok. Pastikan kedua kolom berisi kode yang sama.',
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const updated = await updateStudentProfileAndPasswordCbt(student, {
        nisn: nisnInput.trim(),
        password_login: cleanPass,
        syncSystemToken: syncSystemTokenCard,
      });
      onStudentUpdated(updated);
      onRefreshData();
      setProfileFeedback({
        type: 'success',
        message: `Berhasil! Profil dan Password / Token Login Akun Anda telah diperbarui menjadi "${cleanPass}". Gunakan kode ini saat login berikutnya.`,
      });
    } catch (err: any) {
      setProfileFeedback({
        type: 'error',
        message:
          err?.message || 'Gagal menyimpan perubahan profil dan password.',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleRequestAiForResult = async (resItem: ResultItem) => {
    const examObj =
      exams.find((e) => Number(e.id) === Number(resItem.exam_id)) ||
      classMatchedExams[0] ||
      null;
    const examQs = resolveQuestionsForExamOrResult(resItem.exam_id, resItem);
    if (examQs.length === 0) return;

    setGeneratingAiResultId(resItem.id);
    try {
      const aiData = await generateAiAnalysisCbt({
        resultId: resItem.id,
        nama_siswa: student.nama,
        questions: examQs,
        jawaban_siswa: resItem.jawaban_siswa || {},
        existingResult: resItem,
        student,
        exam: examObj,
      });
      setLocalAiOverrides((prev) => ({ ...prev, [resItem.id]: aiData }));
      onRefreshData();
    } catch (err) {
      console.error('Error generating AI analysis for student result:', err);
    } finally {
      setGeneratingAiResultId(null);
    }
  };

  const handleDownloadResultPdf = (resItem: ResultItem) => {
    const examObj =
      exams.find((e) => Number(e.id) === Number(resItem.exam_id)) ||
      classMatchedExams[0] ||
      null;
    const examQs = resolveQuestionsForExamOrResult(resItem.exam_id, resItem);
    const syncedAns = resolveSyncedStudentAnswersForExam({
      questions: examQs,
      jawabanSiswa: resItem.jawaban_siswa || {},
      student,
      exam: examObj,
      recordedScore: resItem.skor_angka,
    });
    const answeredCount = Object.keys(syncedAns).filter(
      (k) => Array.isArray(syncedAns[k]) && syncedAns[k].length > 0
    ).length;

    let kategori = 'Perlu Bimbingan (D)';
    if (resItem.skor_angka >= 85) kategori = 'Sangat Baik (A)';
    else if (resItem.skor_angka >= 70) kategori = 'Baik (B)';
    else if (resItem.skor_angka >= 55) kategori = 'Cukup (C)';

    const isPembahasanReleased = canStudentAccessExamPembahasan(examObj, true);

    downloadSingleStudentResultPdf({
      student,
      exam: examObj,
      score: resItem.skor_angka,
      kategori,
      answeredCount,
      totalQuestions: examQs.length || 40,
      tabViolations: resItem.pelanggaran_tab || 0,
      submittedAt: resItem.created_at,
      aiAnalysis: localAiOverrides[resItem.id] || resItem.analisis_ai || null,
      questions: isPembahasanReleased ? examQs : [],
      studentAnswers: syncedAns,
      includeQuestionDetails: isPembahasanReleased,
      allStudents,
      exams,
    });
  };

  const studentSidebarMenus = [
    {
      id: 'beranda' as const,
      matchIds: ['beranda'] as StudentDashboardMenu[],
      title: 'Beranda',
      count: `${activeClassExams.length}`,
      icon: Home,
      activeBorder: 'border-sky-600 text-sky-800',
      activeIcon: 'text-sky-600',
      activeCount: 'bg-sky-100 text-sky-800',
      mobileActive: 'text-sky-800 font-semibold bg-sky-50',
    },
    {
      id: 'jadwal' as const,
      matchIds: ['jadwal', 'riwayat'] as StudentDashboardMenu[],
      title: 'Ujian Saya',
      count: `${classMatchedExams.length}`,
      icon: Calendar,
      activeBorder: 'border-indigo-600 text-indigo-800',
      activeIcon: 'text-indigo-600',
      activeCount: 'bg-indigo-100 text-indigo-800',
      mobileActive: 'text-indigo-800 font-semibold bg-indigo-50',
    },
    {
      id: 'hasil' as const,
      matchIds: ['hasil', 'kemampuan'] as StudentDashboardMenu[],
      title: 'Nilai Saya',
      count: `${studentResults.length}`,
      icon: Award,
      activeBorder: 'border-emerald-700 text-emerald-800',
      activeIcon: 'text-emerald-700',
      activeCount: 'bg-emerald-100 text-emerald-800',
      mobileActive: 'text-emerald-800 font-semibold bg-emerald-50',
    },
    {
      id: 'profil' as const,
      matchIds: ['profil'] as StudentDashboardMenu[],
      title: 'Akun',
      count: null as string | null,
      icon: User,
      activeBorder: 'border-violet-600 text-violet-800',
      activeIcon: 'text-violet-600',
      activeCount: 'bg-violet-100 text-violet-800',
      mobileActive: 'text-violet-800 font-semibold bg-violet-50',
    },
  ];

  const activeStudentMenuObj =
    studentSidebarMenus.find((m) => m.matchIds.includes(activeMenu)) ||
    studentSidebarMenus[0];

  const activeMenuPageTitle =
    activeMenu === 'beranda'
      ? 'Beranda & Pengumuman'
      : activeMenu === 'jadwal'
        ? 'Jadwal Ujian Aktif'
        : activeMenu === 'riwayat'
          ? 'Riwayat Sesi Ujian'
          : activeMenu === 'hasil'
            ? 'Rapor & Pembahasan Ujian'
            : activeMenu === 'kemampuan'
              ? 'Peta Kemampuan Siswa'
              : 'Profil & Kartu Akun';

  const modalResolvedQuestionsCount = useMemo(() => {
    if (!liveTokenModalExam) return 0;
    const matched = resolveQuestionsForExamOrResult(liveTokenModalExam.id);
    if (matched.length > 0) return matched.length;
    return questions.length > 0 ? questions.length : 40;
  }, [liveTokenModalExam, resolveQuestionsForExamOrResult, questions.length]);

  return (
    <div className="max-w-7xl mx-auto w-full py-4 sm:py-6 pb-24 lg:pb-8 px-4 sm:px-6 space-y-5">
      {/* Thin Navy Student Identity Header */}
      <div className="bg-[#0F2A52] text-white rounded-xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="w-9 h-9 rounded-lg bg-blue-700 text-white font-semibold text-sm flex items-center justify-center shrink-0">
            {student.nama
              .split(' ')
              .slice(0, 2)
              .map((p) => p[0] || '')
              .join('')
              .toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-semibold text-white truncate">
              {student.nama}
            </div>
            <div className="text-xs text-slate-300 tabular-nums truncate">
              Kelas {student.kelas} · Absen #{absenInfo.noAbsen} ·{' '}
              <span className="font-mono text-white">{assignedPackageBadge}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadStudentTokenCardsPdf([student], {
                kelasLabel: `Kartu Akun & Nilai - ${student.nama}`,
                exams,
                questions,
                results,
                allStudents,
                includeSummaryPage: false,
              })
            }
            className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Kartu Akun</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white text-[#0F2A52] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Desktop 4-Tab Horizontal Navigation */}
      <nav
        aria-label="Navigasi Portal Akun Siswa"
        className="hidden lg:flex items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-4"
      >
        <div className="flex items-center gap-2">
          {studentSidebarMenus.map((item) => {
            const Icon = item.icon;
            const isSelected = item.matchIds.includes(activeMenu);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveMenu(item.id)}
                className={`min-h-[48px] px-3.5 py-3 text-sm inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? `${item.activeBorder} font-semibold`
                    : 'border-transparent text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? item.activeIcon : 'text-slate-500'
                  }`}
                />
                <span>{item.title}</span>
                {item.count !== null && (
                  <span
                    className={`px-1.5 py-0.5 text-xs font-mono tabular-nums rounded ${
                      isSelected
                        ? item.activeCount
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="text-xs text-slate-500 flex items-center gap-2 shrink-0">
          <span>{activeStudentMenuObj.title}:</span>
          <span className="font-semibold text-slate-800">{activeMenuPageTitle}</span>
        </div>
      </nav>

      {/* Main Workspace Area */}
      <div className="w-full space-y-6">

          {/* Warning if student is currently blocked by Anti-Cheat */}
          {student.status_ujian === 'Diblokir' && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm text-red-950">
                    Status Sesi Ujian Anda Sedang Diblokir Sementara
                  </div>
                  <p className="mt-0.5 leading-relaxed">
                    Sistem mendeteksi perpindahan tab/jendela saat ujian berlangsung.
                    Jika Guru Pengawas sudah membuka blokir Anda, klik tombol di samping untuk membersihkan cache blokir browser dan melanjutkan ujian.
                  </p>
                  {unblockBannerFeedback && (
                    <p className="mt-1.5 font-semibold text-slate-950 bg-amber-100 border border-amber-300 rounded px-2.5 py-1">
                      {unblockBannerFeedback}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={isSyncingUnblockStatus}
                onClick={handleSyncUnblockFromDashboard}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw
                  className={`w-3.5 h-3.5 ${isSyncingUnblockStatus ? 'animate-spin' : ''}`}
                />
                <span>
                  {isSyncingUnblockStatus
                    ? 'Menyinkronkan Server...'
                    : 'Buka Kunci & Bersihkan Cache Blokir'}
                </span>
              </button>
            </div>
          )}

          {/* MENU 1: BERANDA & UJIAN AKTIF */}
          {activeMenu === 'beranda' && (
            <div className="space-y-6">
              {/* 4 Clean Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>Ujian Aktif Hari Ini</span>
                    <span className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center">
                      <Calendar className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-sky-700 mt-2">
                    {activeClassExams.length}{' '}
                    <span className="text-xs font-sans font-medium text-slate-500">
                      sesi dibuka
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Kelas {student.kelas} (Tingkat {studentTingkat})
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>Progres Penyelesaian</span>
                    <span className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-2">
                    {studentCompetencyProfile.completedCount}/
                    {studentCompetencyProfile.totalAssigned}{' '}
                    <span className="text-xs font-sans font-medium text-emerald-700">
                      ({studentCompetencyProfile.completionPercent}%)
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {studentCompetencyProfile.passKkmCount} paket lulus KKM (&ge; 70)
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>Rata-Rata Nilai</span>
                    <span className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
                      <Award className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-indigo-700 mt-2">
                    {averageScore !== null ? `${averageScore}` : '-'}{' '}
                    <span className="text-xs font-sans font-medium text-slate-500">
                      / 100
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    LOTS: {studentCompetencyProfile.overallLots}% · HOTS:{' '}
                    {studentCompetencyProfile.overallHots}%
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>Paket Distribusi Soal</span>
                    <span className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center">
                      <Shuffle className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="text-xl font-semibold font-mono text-amber-800 mt-2">
                    {assignedPackageBadge}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Absen #{absenInfo.noAbsen} ({absenInfo.ganjilGenapLabel})
                  </p>
                </div>
              </div>

              {/* Ringkasan Progres Belajar & Peta Kemampuan */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
                      <TrendingUp className="w-4 h-4" />
                      <span>Ringkasan Progres Belajar &amp; Peta Kemampuan</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                      {studentCompetencyProfile.competencyTitle}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${studentCompetencyProfile.competencyTone}`}
                    >
                      {studentCompetencyProfile.competencyBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveMenu('kemampuan')}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Buka Peta Kemampuan
                    </button>
                  </div>
                </div>

                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-5 space-y-3">
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {studentCompetencyProfile.narrative}
                    </p>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>Progres Paket Ujian</span>
                        <span className="font-mono tabular-nums text-indigo-700">
                          {studentCompetencyProfile.completedCount} /{' '}
                          {studentCompetencyProfile.totalAssigned} (
                          {studentCompetencyProfile.completionPercent}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-md transition-all duration-500"
                          style={{
                            width: `${Math.max(
                              4,
                              studentCompetencyProfile.completionPercent
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>Konsep Dasar (LOTS)</span>
                        <span className="font-mono tabular-nums text-indigo-700">
                          {studentCompetencyProfile.overallLots}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-md"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallLots)
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="text-xs text-slate-500">
                        Penguasaan definisi &amp; konsep esensial
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>Penalaran Kritis (HOTS)</span>
                        <span className="font-mono tabular-nums text-indigo-700">
                          {studentCompetencyProfile.overallHots}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-md"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallHots)
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="text-xs text-slate-500">
                        Evaluasi studi kasus &amp; wacana
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>Pilihan Ganda Tunggal</span>
                        <span className="font-mono tabular-nums text-emerald-700">
                          {studentCompetencyProfile.overallPg}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-emerald-700 rounded-md"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallPg)
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="text-xs text-slate-500">
                        Akurasi soal 1 kunci jawaban
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>PG Kompleks (Multi-Opsi)</span>
                        <span className="font-mono tabular-nums text-amber-700">
                          {studentCompetencyProfile.overallPgk}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-amber-500 rounded-md"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallPgk)
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="text-xs text-slate-500">
                        Akurasi kombinasi pernyataan benar
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Pengumuman Sekolah & Guru */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-indigo-600" />
                      <h2 className="text-sm font-bold text-slate-900">
                        Pengumuman &amp; Tata Tertib
                      </h2>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      Info Ujian
                    </span>
                  </div>

                  <div className="p-5 space-y-3 text-xs">
                    {announcements.length > 0 &&
                      announcements.map((item) => (
                        <div
                          key={item.examId}
                          className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-200 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {item.title}
                            </span>
                            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-indigo-600 text-white">
                              {item.kategori}
                            </span>
                          </div>
                          <p className="text-slate-700 leading-relaxed">
                            {item.content}
                          </p>
                        </div>
                      ))}

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-slate-700">
                      <div className="font-bold flex items-center gap-1.5 text-slate-900">
                        <KeyRound className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Sistem 2-Token (Password Akun &amp; Token Sesi)</span>
                      </div>
                      <p className="leading-relaxed">
                        1. <strong>Password Login Akun</strong> digunakan untuk masuk ke portal ini dan dapat diubah di menu <strong>Profil &amp; Kartu Akun</strong>.
                      </p>
                      <p className="leading-relaxed">
                        2. <strong>Token Sesi Ujian</strong> diberikan oleh Guru Pengawas saat akan memulai ujian.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1 text-amber-950">
                      <div className="font-bold text-amber-900">
                        Tata Tertib Keamanan Ujian (Anti-Cheat)
                      </div>
                      <p className="text-amber-800 leading-relaxed">
                        Selama mengerjakan soal, jangan berpindah tab browser atau keluar dari mode layar penuh. Jawaban Anda tersimpan otomatis setiap detik.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right Column: Rangkuman Ujian Hari Ini */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Daftar Ujian Aktif Kelas {student.kelas}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Pilih sesi aktif untuk mulai mengerjakan
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveMenu('jadwal')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      Lihat Semua Jadwal
                    </button>
                  </div>

                  <div className="p-5 space-y-3">
                    {activeClassExams.length === 0 ? (
                      <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
                        <p className="text-sm font-semibold text-slate-700">
                          Belum Ada Sesi Ujian yang Sedang Dibuka Saat Ini
                        </p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Silakan tunggu Guru mengaktifkan paket ujian untuk kelas {student.kelas}, atau periksa nilai ujian Anda sebelumnya di menu <strong>Hasil &amp; Kemampuan</strong>.
                        </p>
                      </div>
                    ) : (
                      activeClassExams.map((ex) => {
                        const resolvedQs = resolveQuestionsForExamOrResult(ex.id);
                        const qCount =
                          resolvedQs.length > 0
                            ? resolvedQs.length
                            : questions.length > 0
                              ? questions.length
                              : 40;
                        const isDone = completedExamIds.has(Number(ex.id));
                        const progressInfo = hasSavedProgressForExam(ex.id);
                        const matchingResult = studentResults.find(
                          (r) => Number(r.exam_id) === Number(ex.id)
                        );

                        return (
                          <div
                            key={ex.id}
                            className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                <StatusChip variant="info">
                                  {getEffectiveMataPelajaran(ex)}
                                </StatusChip>
                                {isDone && student.status_ujian !== 'Belum Mulai' ? (
                                  <StatusChip
                                    variant="success"
                                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                                  >
                                    Selesai
                                  </StatusChip>
                                ) : progressInfo.hasProgress ? (
                                  <StatusChip variant="warning">
                                    Berlangsung
                                  </StatusChip>
                                ) : (
                                  <StatusChip variant="success">
                                    Aktif
                                  </StatusChip>
                                )}
                                <span className="font-mono font-medium text-slate-700">
                                  {ex.kode_paket || assignedPackageBadge}
                                </span>
                              </div>
                              <h3 className="text-base font-semibold text-slate-900">
                                {ex.judul_ujian}
                              </h3>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{ex.durasi_menit} Menit</span>
                                </span>
                                <span className="flex items-center gap-1">
                                  <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{qCount} Soal</span>
                                </span>
                                {isDone &&
                                  student.status_ujian !== 'Belum Mulai' &&
                                  matchingResult &&
                                  ex.tampilkan_nilai !== false && (
                                    <span className="font-mono font-semibold text-emerald-700">
                                      Nilai: {matchingResult.skor_angka}/100
                                    </span>
                                  )}
                              </div>
                            </div>

                            <div className="flex items-center shrink-0">
                              {isDone && student.status_ujian !== 'Belum Mulai' ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveMenu('hasil')}
                                  className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Lihat Nilai
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenStartExamModal(ex)}
                                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>
                                    {isDone && student.status_ujian === 'Belum Mulai'
                                      ? 'Mulai Ujian Ulang'
                                      : progressInfo.hasProgress
                                        ? 'Lanjutkan'
                                        : 'Mulai'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Segmented Sub-Tabs for Jadwal & Riwayat */}
          {(activeMenu === 'jadwal' || activeMenu === 'riwayat') && (
            <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveMenu('jadwal')}
                  className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeMenu === 'jadwal'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Jadwal Ujian ({classMatchedExams.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMenu('riwayat')}
                  className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeMenu === 'riwayat'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>
                    Riwayat Sesi ({studentCompetencyProfile.completedCount}/
                    {studentCompetencyProfile.totalAssigned})
                  </span>
                </button>
              </div>
              <span className="px-2 text-xs text-slate-500 hidden sm:inline">
                Minimal pengerjaan 25 menit · Maks 3x pelanggaran
              </span>
            </div>
          )}

      {activeMenu === 'jadwal' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Daftar Ujian Tersedia ({classMatchedExams.length} Paket)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Klik tombol <strong>Mulai Ujian</strong> pada ujian berstatus aktif, lalu masukkan <strong>Token Sesi Ujian</strong> dari Guru Pengawas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter Mata Pelajaran Jadwal"
                value={studentMapelFilter}
                onChange={(e) => setStudentMapelFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-medium border border-slate-300 cursor-pointer"
              >
                <option value="SEMUA">Semua Mata Pelajaran ({studentAvailableMapels.length} Mapel)</option>
                {studentAvailableMapels.map((mp) => (
                  <option key={mp} value={mp}>
                    Mapel: {mp}
                  </option>
                ))}
              </select>
              <span className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono font-semibold text-indigo-700">
                Paket: {assignedPackageBadge}
              </span>
            </div>
          </div>

          <div className="p-5">
            {filteredClassMatchedExams.length === 0 ? (
              <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
                <p className="text-sm font-semibold text-slate-700">
                  Belum Ada Jadwal Ujian untuk Kelas {student.kelas} pada Filter Mapel Ini
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Jadwal ujian akan otomatis muncul di halaman ini segera setelah ditambahkan oleh Guru.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredClassMatchedExams.map((ex) => {
                  const isAktif = (ex.status_ujian || 'AKTIF') === 'AKTIF';
                  const isSelesaiStatus = ex.status_ujian === 'SELESAI';
                  const resolvedQs = resolveQuestionsForExamOrResult(ex.id);
                  const qCount =
                    resolvedQs.length > 0
                      ? resolvedQs.length
                      : questions.length > 0
                        ? questions.length
                        : 40;
                  const studentHasSubmitted = completedExamIds.has(
                    Number(ex.id)
                  );
                  const progressInfo = hasSavedProgressForExam(ex.id);
                  const isAssignedPrimaryPkg =
                    String(ex.kode_paket || '')
                      .trim()
                      .toUpperCase() ===
                    String(assignedPackageBadge || '')
                      .trim()
                      .toUpperCase();

                  return (
                    <div
                      key={ex.id}
                      className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                        isAktif
                          ? isAssignedPrimaryPkg
                            ? 'bg-white border-blue-300'
                            : 'bg-white border-slate-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusChip variant="info">
                              {getEffectiveMataPelajaran(ex)}
                            </StatusChip>
                            <span className="font-mono font-semibold text-slate-700">
                              {ex.kode_paket || assignedPackageBadge}
                            </span>
                          </div>

                          {studentHasSubmitted &&
                          student.status_ujian !== 'Belum Mulai' ? (
                            <StatusChip
                              variant="success"
                              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Selesai
                            </StatusChip>
                          ) : isAktif ? (
                            <StatusChip variant="success">
                              Aktif
                            </StatusChip>
                          ) : isSelesaiStatus ? (
                            <StatusChip variant="warning">
                              Ujian Ulang
                            </StatusChip>
                          ) : (
                            <StatusChip variant="warning">
                              Susulan
                            </StatusChip>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-slate-900">
                          {ex.judul_ujian}
                        </h3>

                        {ex.pengumuman && (
                          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-slate-900">
                            <strong>Catatan Guru:</strong> {ex.pengumuman}
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                            <div className="text-slate-500">Durasi</div>
                            <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                              {ex.durasi_menit} Menit
                            </div>
                          </div>
                          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                            <div className="text-slate-500">Jumlah Soal</div>
                            <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                              {qCount} Butir
                            </div>
                          </div>
                          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                            <div className="text-slate-500">Kode Paket</div>
                            <div className="font-mono font-semibold text-blue-700 mt-0.5">
                              {ex.kode_paket || assignedPackageBadge}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                        <div className="text-xs">
                          {studentHasSubmitted &&
                          student.status_ujian !== 'Belum Mulai' ? (
                            <span className="font-semibold text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Sudah Selesai</span>
                            </span>
                          ) : studentHasSubmitted &&
                            student.status_ujian === 'Belum Mulai' ? (
                            <span className="font-semibold text-amber-800">
                              Dijadwalkan Ujian Ulang
                            </span>
                          ) : progressInfo.hasProgress ? (
                            <span className="font-semibold text-blue-700 tabular-nums">
                              Progres ({progressInfo.answeredCount} dijawab)
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              Siap dikerjakan
                            </span>
                          )}
                        </div>

                        {studentHasSubmitted &&
                        student.status_ujian !== 'Belum Mulai' ? (
                          <button
                            type="button"
                            onClick={() => setActiveMenu('hasil')}
                            className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer whitespace-nowrap"
                          >
                            Lihat Nilai
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenStartExamModal(ex)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>
                              {studentHasSubmitted &&
                              student.status_ujian === 'Belum Mulai'
                                ? 'Mulai Ujian Ulang'
                                : progressInfo.hasProgress
                                  ? 'Lanjutkan'
                                  : isAktif
                                    ? 'Mulai'
                                    : 'Mulai Susulan'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Segmented Sub-Tabs for Hasil & Peta Kemampuan */}
      {(activeMenu === 'hasil' || activeMenu === 'kemampuan') && (
        <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveMenu('hasil')}
              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeMenu === 'hasil'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Hasil &amp; Pembahasan ({studentResults.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMenu('kemampuan')}
              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeMenu === 'kemampuan'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Peta Kemampuan (LOTS &amp; HOTS)</span>
            </button>
          </div>
          <span className="px-2 text-xs text-slate-500 hidden sm:inline">
            Kelas {student.kelas} · KKM 70
          </span>
        </div>
      )}

      {activeMenu === 'kemampuan' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  Peta Kemampuan Kognitif &amp; Progres — {student.nama}
                </h2>
                <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
                  Perkembangan kemampuan akademik berdasarkan hasil ujian yang telah diselesaikan: konsep dasar (LOTS), penalaran analisis kritis (HOTS), dan ketepatan per tipe soal.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Filter Mata Pelajaran Laporan Kemampuan"
                  value={studentMapelFilter}
                  onChange={(e) => setStudentMapelFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-medium border border-slate-300 cursor-pointer"
                >
                  <option value="SEMUA">
                    Semua Mata Pelajaran ({studentAvailableMapels.length} Mapel)
                  </option>
                  {studentAvailableMapels.map((mp) => (
                    <option key={mp} value={mp}>
                      Mapel: {mp}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    downloadStudentTokenCardsPdf([student], {
                      kelasLabel: `Rapor Kemampuan & Kartu Nilai - ${student.nama}`,
                      exams,
                      questions,
                      results,
                      allStudents,
                      includeSummaryPage: false,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Rapor (.PDF)</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-6">
              {/* 4 Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-medium text-slate-600">
                    Progres Penyelesaian Ujian
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {studentCompetencyProfile.completionPercent}%
                    <span className="text-xs font-sans font-medium text-slate-500 ml-1.5">
                      ({studentCompetencyProfile.completedCount}/
                      {studentCompetencyProfile.totalAssigned})
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden mt-2.5">
                    <div
                      className="h-full bg-indigo-600 rounded-md"
                      style={{
                        width: `${Math.max(
                          5,
                          studentCompetencyProfile.completionPercent
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-medium text-slate-600">
                    Rata-Rata Nilai &amp; Ketuntasan
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {studentCompetencyProfile.completedCount > 0
                      ? studentCompetencyProfile.avg
                      : '-'}
                    <span className="text-xs font-sans font-medium text-slate-500 ml-1">
                      / 100
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-2 tabular-nums">
                    Lulus KKM (&ge;70):{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {studentCompetencyProfile.passKkmCount}/
                      {studentCompetencyProfile.completedCount || 0} (
                      {studentCompetencyProfile.passKkmRate}%)
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-medium text-slate-600">
                    Konsep Dasar (LOTS)
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-indigo-700 mt-1">
                    {studentCompetencyProfile.overallLots}%
                  </div>
                  <div className="text-xs text-slate-500 mt-2">
                    Pemahaman fakta &amp; konsep (C1–C3)
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-medium text-slate-600">
                    Penalaran Kritis (HOTS)
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-indigo-700 mt-1">
                    {studentCompetencyProfile.overallHots}%
                  </div>
                  <div className="text-xs text-slate-500 mt-2">
                    Analisis studi kasus &amp; sintesis (C4–C6)
                  </div>
                </div>
              </div>

              {/* Profil Predikat & Dimensi Kognitif */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
                        <Target className="w-4 h-4" />
                        <span>Profil Kemampuan</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold border ${studentCompetencyProfile.competencyTone}`}
                      >
                        {studentCompetencyProfile.competencyBadge}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {studentCompetencyProfile.competencyTitle}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {studentCompetencyProfile.narrative}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Skor Tertinggi</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                        {studentCompetencyProfile.completedCount > 0
                          ? `${studentCompetencyProfile.highest}/100`
                          : '-'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Skor Terendah</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                        {studentCompetencyProfile.completedCount > 0
                          ? `${studentCompetencyProfile.lowest}/100`
                          : '-'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: 4 Mastery Bars */}
                <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Peta Penguasaan Dimensi Kognitif &amp; Tipe Soal
                      </h3>
                      <p className="text-xs text-slate-500">
                        Ketepatan jawaban berdasarkan tingkat berpikir dan jenis soal
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-white border border-slate-200 text-slate-700">
                      KKM: 70%
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          1. Konsep Dasar &amp; Aplikasi (LOTS C1–C3)
                        </span>
                        <span className="font-mono tabular-nums font-bold text-indigo-700">
                          {studentCompetencyProfile.overallLots}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-md transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallLots)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          2. Penalaran Kritis &amp; Evaluasi (HOTS C4–C6)
                        </span>
                        <span className="font-mono tabular-nums font-bold text-indigo-700">
                          {studentCompetencyProfile.overallHots}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-md transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallHots)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          3. Pilihan Ganda Tunggal (1 Kunci Jawaban)
                        </span>
                        <span className="font-mono tabular-nums font-bold text-emerald-700">
                          {studentCompetencyProfile.overallPg}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-md transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallPg)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          4. Pilihan Ganda Kompleks (Multi-Jawaban)
                        </span>
                        <span className="font-mono tabular-nums font-bold text-amber-700">
                          {studentCompetencyProfile.overallPgk}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-200 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-amber-600 rounded-md transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, studentCompetencyProfile.overallPgk)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {studentCompetencyProfile.completedCount > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Indikator Kekuatan Kemampuan Anda</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-emerald-950 list-disc list-inside leading-relaxed">
                      {studentCompetencyProfile.strengths.map((str, idx) => (
                        <li key={idx}>{str}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>Fokus Penguatan &amp; Rekomendasi Belajar</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-amber-950 list-disc list-inside leading-relaxed">
                      {studentCompetencyProfile.recommendations.map(
                        (rec, idx) => (
                          <li key={idx}>{rec}</li>
                        )
                      )}
                    </ul>
                  </div>
                </div>
              )}

              {/* Rincian Capaian per Mata Pelajaran */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Rincian Progres per Mata Pelajaran
                  </h3>
                  <p className="text-xs text-slate-500">
                    Perbandingan skor terhadap batas KKM (70) untuk kelas {student.kelas}
                  </p>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                        <th className="py-3 px-4">Mata Pelajaran &amp; Paket</th>
                        <th className="py-3 px-4">Kode Paket</th>
                        <th className="py-3 px-4">Progres &amp; Visualisasi</th>
                        <th className="py-3 px-4 text-right">LOTS / HOTS</th>
                        <th className="py-3 px-4 text-right">Skor Akhir</th>
                        <th className="py-3 px-4">Predikat</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {studentCompetencyProfile.subjectRows
                        .filter((row) =>
                          studentMapelFilter === 'SEMUA'
                            ? true
                            : row.mapel.toUpperCase() ===
                              studentMapelFilter.toUpperCase()
                        )
                        .map((row) => {
                          const isScoreShown =
                            row.exam.tampilkan_nilai !== false;
                          return (
                            <tr
                              key={row.exam.id}
                              className="hover:bg-slate-50 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="px-2 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {row.mapel}
                                  </span>
                                  <span className="text-slate-500 tabular-nums">
                                    {row.questionCount} Soal
                                  </span>
                                </div>
                                <div className="font-semibold text-slate-900 text-sm mt-1">
                                  {row.exam.judul_ujian}
                                </div>
                              </td>

                              <td className="py-3 px-4">
                                <span className="px-2 py-0.5 rounded font-mono font-semibold bg-slate-100 text-slate-700">
                                  {row.packageCode}
                                </span>
                              </td>

                              <td className="py-3 px-4 min-w-[180px]">
                                {row.resItem && isScoreShown ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                      <span
                                        className={`font-semibold ${
                                          row.isPassedKkm
                                            ? 'text-emerald-700'
                                            : 'text-amber-700'
                                        }`}
                                      >
                                        {row.isPassedKkm
                                          ? 'Tuntas KKM'
                                          : 'Di Bawah KKM'}
                                      </span>
                                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                                        {row.scoreVal}/100
                                      </span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-200 rounded-md overflow-hidden">
                                      <div
                                        className={`h-full rounded-md ${
                                          (row.scoreVal || 0) >= 85
                                            ? 'bg-emerald-600'
                                            : (row.scoreVal || 0) >= 70
                                              ? 'bg-indigo-600'
                                              : (row.scoreVal || 0) >= 55
                                                ? 'bg-amber-600'
                                                : 'bg-rose-600'
                                        }`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            Math.max(4, row.scoreVal || 0)
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ) : row.inProgress ? (
                                  <span className="text-indigo-700 font-medium tabular-nums">
                                    Sedang dikerjakan ({row.answeredDraftCount} dijawab)
                                  </span>
                                ) : (
                                  <span className="text-slate-400">
                                    Menunggu pengerjaan
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {row.resItem && isScoreShown ? (
                                  <div className="space-y-0.5">
                                    <div className="text-indigo-700 font-semibold">
                                      LOTS: {row.lotsScore}%
                                    </div>
                                    <div className="text-slate-700 font-semibold">
                                      HOTS: {row.hotsScore}%
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-base">
                                {row.resItem ? (
                                  isScoreShown ? (
                                    <span className="text-slate-900">
                                      {row.scoreVal}
                                      <span className="text-xs font-normal text-slate-400">
                                        /100
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-xs text-amber-700">
                                      Diverifikasi
                                    </span>
                                  )
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>

                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold border ${row.predikatTone}`}
                                >
                                  {row.predikat}
                                </span>
                              </td>

                              <td className="py-3 px-4 text-right">
                                {row.resItem && isScoreShown ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadResultPdf(row.resItem!)
                                    }
                                    className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>PDF</span>
                                  </button>
                                ) : (row.exam.status_ujian || 'AKTIF') ===
                                  'AKTIF' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenStartExamModal(row.exam)
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
                                  >
                                    <Play className="w-3 h-3 fill-current" />
                                    <span>Kerjakan</span>
                                  </button>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MENU: HASIL UJIAN & PEMBAHASAN */}
      {activeMenu === 'hasil' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Hasil Ujian &amp; Pembahasan Soal ({studentResults.length} Hasil)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Lihat skor akhir, analisis LOTS &amp; HOTS, serta unduh rapor nilai dan pembahasan dalam format PDF.
              </p>
            </div>
            <select
              aria-label="Filter Mata Pelajaran Hasil"
              value={studentMapelFilter}
              onChange={(e) => setStudentMapelFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-medium border border-slate-300 cursor-pointer"
            >
              <option value="SEMUA">Semua Mata Pelajaran ({studentAvailableMapels.length} Mapel)</option>
              {studentAvailableMapels.map((mp) => (
                <option key={mp} value={mp}>
                  Mapel: {mp}
                </option>
              ))}
            </select>
          </div>

          <div className="p-6 space-y-5">
            {filteredStudentResults.length === 0 ? (
              <div className="py-12 text-center space-y-3 border border-dashed border-slate-200 rounded-xl">
                <Award className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-700">
                  Belum Ada Hasil Nilai Ujian pada Filter Mata Pelajaran Ini
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Setelah Anda menyelesaikan ujian di menu{' '}
                  <strong>Jadwal &amp; Daftar Ujian</strong>, nilai akhir dan
                  pembahasan lengkap akan langsung tampil di halaman ini.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveMenu('jadwal')}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                >
                  Buka Jadwal Ujian
                </button>
              </div>
            ) : (
              filteredStudentResults.map((resItem) => {
                const examObj =
                  exams.find(
                    (e) => Number(e.id) === Number(resItem.exam_id)
                  ) ||
                  classMatchedExams[0] ||
                  undefined;
                const isScoreVisible = examObj?.tampilkan_nilai !== false;
                const examQs = resolveQuestionsForExamOrResult(
                  resItem.exam_id,
                  resItem
                );
                const aiData =
                  localAiOverrides[resItem.id] || resItem.analisis_ai || null;

                const sameExamAttempts = studentResults
                  .filter((r) => Number(r.exam_id) === Number(resItem.exam_id))
                  .sort((a, b) => {
                    const tA = a.created_at ? Date.parse(a.created_at) : 0;
                    const tB = b.created_at ? Date.parse(b.created_at) : 0;
                    if (tA !== tB) return tA - tB;
                    return Number(a.id) - Number(b.id);
                  });
                const hasMultipleAttempts = sameExamAttempts.length > 1;
                const attemptIdx = sameExamAttempts.findIndex(
                  (r) => Number(r.id) === Number(resItem.id)
                );
                const firstAttempt = sameExamAttempts[0] || null;
                const latestAttempt =
                  sameExamAttempts.length > 1
                    ? sameExamAttempts[sameExamAttempts.length - 1]
                    : null;
                const isRetakeResult = hasMultipleAttempts && attemptIdx > 0;

                let predikat = 'Perlu Bimbingan (D)';
                let badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
                if (resItem.skor_angka >= 85) {
                  predikat = 'Sangat Baik (A)';
                  badgeColor =
                    'bg-emerald-100 text-emerald-800 border-emerald-300';
                } else if (resItem.skor_angka >= 70) {
                  predikat = 'Baik (B)';
                  badgeColor = 'bg-blue-100 text-blue-800 border-blue-300';
                } else if (resItem.skor_angka >= 55) {
                  predikat = 'Cukup (C)';
                  badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
                }

                const isPembahasanReleased = canStudentAccessExamPembahasan(
                  examObj,
                  true
                );
                const lockInfo = getStudentPembahasanLockInfo(examObj);
                const hasRealAnswerKeys = examQs.some(
                  (q) =>
                    Array.isArray(q.kunci_jawaban) && q.kunci_jawaban.length > 0
                );
                const syncedAnsSummary = resolveSyncedStudentAnswersForExam({
                  questions: examQs,
                  jawabanSiswa: resItem.jawaban_siswa || {},
                  student,
                  exam: examObj,
                  recordedScore: resItem.skor_angka,
                });
                const evalBreakdown =
                  isPembahasanReleased && hasRealAnswerKeys && examQs.length > 0
                    ? calculateExamScore(examQs, syncedAnsSummary)
                    : null;
                const totalQCount = examQs.length || 40;
                const answeredQCount = Object.keys(syncedAnsSummary).filter(
                  (k) =>
                    Array.isArray(syncedAnsSummary[k]) &&
                    syncedAnsSummary[k].length > 0
                ).length;
                const estBenarCount = evalBreakdown
                  ? evalBreakdown.breakdown.filter(
                      (b) =>
                        b.status === 'Benar Penuh' ||
                        b.status === 'Benar Sebagian'
                    ).length
                  : Math.round(
                      (Math.max(0, Math.min(100, resItem.skor_angka)) / 100) *
                        totalQCount
                    );
                const estSalahCount = evalBreakdown
                  ? evalBreakdown.breakdown.filter((b) => b.status === 'Salah')
                      .length
                  : Math.max(0, totalQCount - estBenarCount);
                const tingkatKelas = extractTingkatFromKelas(student.kelas);
                const kkmStandar =
                  tingkatKelas === '12' ? 78 : tingkatKelas === '11' ? 76 : 75;
                const isLulusKkm = resItem.skor_angka >= kkmStandar;

                return (
                  <div
                    key={resItem.id}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {examObj?.kategori_ujian || 'Ujian Sosiologi'}
                          </span>
                          <span className="px-2 py-0.5 rounded font-mono font-semibold bg-white text-slate-700 border border-slate-200">
                            {resItem.kode_soal || assignedPackageBadge}
                          </span>
                          {hasMultipleAttempts && (
                            <span
                              className={`px-2 py-0.5 rounded font-semibold border ${
                                isRetakeResult
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              }`}
                            >
                              {isRetakeResult
                                ? `Nilai Sesudah (Ujian Ulang #${attemptIdx})`
                                : 'Nilai Sebelum (Ujian Awal)'}
                            </span>
                          )}
                          <span className="text-slate-600 font-mono">
                            {formatExamAttemptTimeFull(resItem.created_at)}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {examObj?.judul_ujian ||
                            `Paket Ujian #${resItem.exam_id}`}
                        </h3>
                        <p className="text-xs text-slate-600">
                          Peserta: <strong>{student.nama}</strong> ({student.kelas}) · {totalQCount} Butir Soal
                        </p>

                        {isScoreVisible && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border ${
                                isLulusKkm
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {isLulusKkm
                                  ? `Tuntas KKM (${kkmStandar})`
                                  : `Belum Tuntas KKM (${kkmStandar})`}
                              </span>
                            </span>
                            <span className="text-emerald-700 font-mono tabular-nums font-medium">
                              Benar: {evalBreakdown ? '' : '~'}{estBenarCount}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-rose-700 font-mono tabular-nums font-medium">
                              Salah/Kosong: {evalBreakdown ? '' : '~'}{estSalahCount}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-slate-600 font-mono tabular-nums">
                              Dijawab: {answeredQCount}/{totalQCount}
                            </span>
                          </div>
                        )}
                      </div>

                      {isScoreVisible ? (
                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          <div className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-right">
                            <div className="text-xs font-medium text-slate-500">
                              {hasMultipleAttempts
                                ? isRetakeResult
                                  ? 'Nilai Sesudah (Ujian Ulang)'
                                  : 'Nilai Sebelum (Ujian Awal)'
                                : 'Nilai Akhir'}
                            </div>
                            <div className="text-3xl font-bold font-mono tabular-nums text-indigo-700">
                              {resItem.skor_angka}
                              <span className="text-sm font-normal text-slate-400">
                                /100
                              </span>
                            </div>
                            <span
                              className={`inline-block mt-0.5 px-2 py-0.5 rounded text-xs font-semibold border ${badgeColor}`}
                            >
                              {predikat}
                            </span>
                            {hasMultipleAttempts &&
                              firstAttempt &&
                              latestAttempt && (
                                <div className="mt-1.5 pt-1.5 border-t border-slate-200 text-xs font-mono tabular-nums text-slate-700">
                                  <div>
                                    Sebelum ({formatExamAttemptTimeShort(firstAttempt.created_at)}):{' '}
                                    <strong>{firstAttempt.skor_angka}/100</strong>
                                  </div>
                                  <div className="text-emerald-700">
                                    Sesudah ({formatExamAttemptTimeShort(latestAttempt.created_at)}):{' '}
                                    <strong>{latestAttempt.skor_angka}/100</strong>
                                  </div>
                                </div>
                              )}
                          </div>

                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => handleDownloadResultPdf(resItem)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {isPembahasanReleased && hasRealAnswerKeys
                                  ? 'Download PDF Nilai & Pembahasan'
                                  : 'Download PDF Ringkasan Nilai'}
                              </span>
                            </button>

                            {isPembahasanReleased &&
                              hasRealAnswerKeys &&
                              examQs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleExpandPembahasanResult(resItem.id)
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer whitespace-nowrap"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>
                                    {expandedPembahasanResultIds.includes(
                                      resItem.id
                                    )
                                      ? 'Tutup Pembahasan Soal'
                                      : `Lihat Pembahasan (${examQs.length} Soal)`}
                                  </span>
                                </button>
                              )}

                            {!aiData && resItem.skor_angka > 0 && (
                              <button
                                type="button"
                                disabled={generatingAiResultId === resItem.id}
                                onClick={() => handleRequestAiForResult(resItem)}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                                <span>
                                  {generatingAiResultId === resItem.id
                                    ? 'Menyusun Evaluasi...'
                                    : 'Tampilkan Evaluasi LOTS & HOTS'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 max-w-xs">
                          <div className="font-semibold flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-700" />
                            <span>Nilai Sedang Diverifikasi Guru</span>
                          </div>
                          <p className="mt-0.5 text-xs text-amber-800">
                            Jawaban Anda telah tercatat aman. Rincian skor akan muncul setelah tampilkan nilai diaktifkan oleh Guru.
                          </p>
                        </div>
                      )}
                    </div>

                    {isScoreVisible && !isPembahasanReleased && (
                      <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-950">
                        <div className="flex items-start gap-2.5">
                          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-amber-900">
                              {lockInfo.headline}
                            </div>
                            <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                              {lockInfo.description}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-amber-900 border border-amber-300 shrink-0 self-start sm:self-center">
                          <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                          <span>{lockInfo.badgeLabel}</span>
                        </span>
                      </div>
                    )}

                    {isScoreVisible && aiData && (
                      <div className="p-5 sm:p-6 space-y-4 bg-white text-xs">
                        <div>
                          <div className="font-bold uppercase tracking-wider text-indigo-700">
                            Evaluasi Penalaran Kognitif (LOTS &amp; HOTS)
                          </div>
                          <p className="text-slate-700 mt-1 leading-relaxed text-sm">
                            {aiData.evaluasi_hots}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                            <div className="font-bold text-emerald-900 mb-1.5">
                              Kekuatan Penguasaan Materi
                            </div>
                            <ul className="list-disc list-inside space-y-1 text-slate-700">
                              {aiData.analisis_kompetensi.kekuatan.map(
                                (k, idx) => (
                                  <li key={idx}>{k}</li>
                                )
                              )}
                            </ul>
                          </div>

                          <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200">
                            <div className="font-bold text-amber-900 mb-1.5">
                              Konsep yang Perlu Diperkuat
                            </div>
                            <ul className="list-disc list-inside space-y-1 text-slate-700">
                              {aiData.analisis_kompetensi.kelemahan.map(
                                (w, idx) => (
                                  <li key={idx}>{w}</li>
                                )
                              )}
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}

                    {isScoreVisible &&
                      isPembahasanReleased &&
                      hasRealAnswerKeys &&
                      expandedPembahasanResultIds.includes(resItem.id) &&
                      examQs.length > 0 && (() => {
                        const syncedAns = syncedAnsSummary;
                        const scoreEval = calculateExamScore(examQs, syncedAns);
                        return (
                          <div className="p-5 sm:p-6 bg-slate-50/80 border-t border-slate-200 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h4 className="text-sm font-extrabold text-slate-900">
                                  Rincian Jawaban Siswa, Kunci &amp; Pembahasan Setiap Soal ({examQs.length} Butir)
                                </h4>
                                <p className="text-xs text-slate-600">
                                  Pelajari pembahasan setiap butir soal di bawah ini sebagai bahan evaluasi mandiri.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleExpandPembahasanResult(resItem.id)
                                }
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                              >
                                Tutup Pembahasan
                              </button>
                            </div>

                            <div className="space-y-3">
                              {examQs.map((q, qIdx) => {
                                const qBreakdown =
                                  scoreEval.breakdown.find(
                                    (b) => Number(b.questionId) === Number(q.id)
                                  );
                                const chosen = (
                                  syncedAns[String(q.id)] || []
                                ).map((c: string) => c.toUpperCase().trim());
                                const keys = (q.kunci_jawaban || []).map((k) =>
                                  k.toUpperCase().trim()
                                );
                                const status = qBreakdown?.status || 'Salah';
                                const earned = qBreakdown?.earnedPoints ?? 0;
                                const maxPts =
                                  qBreakdown?.maxPoints ??
                                  (q.tipe_soal === 'Kompleks' ? 3 : 2);

                                return (
                                  <div
                                    key={q.id}
                                    className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-mono font-extrabold">
                                          Soal #{qIdx + 1}
                                        </span>
                                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                                          {q.tipe_soal === 'Kompleks'
                                            ? 'PG Kompleks'
                                            : 'Pilihan Ganda'}
                                        </span>
                                        <span className="font-mono font-bold text-slate-700">
                                          Jawaban Anda:{' '}
                                          <strong>
                                            {chosen.length > 0
                                              ? chosen.join(', ')
                                              : 'Kosong'}
                                          </strong>
                                        </span>
                                        <span className="font-mono font-bold text-emerald-800">
                                          Kunci: <strong>{keys.join(', ')}</strong>
                                        </span>
                                      </div>
                                      <span
                                        className={`px-2.5 py-0.5 rounded-md font-bold ${
                                          status === 'Benar Penuh'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : status === 'Benar Sebagian'
                                              ? 'bg-amber-100 text-amber-800'
                                              : 'bg-rose-100 text-rose-800'
                                        }`}
                                      >
                                        {status} (+{earned}/{maxPts} Poin)
                                      </span>
                                    </div>

                                    {q.data_opsi?.wacana && (
                                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                                        <MathAndTableRenderer
                                          content={q.data_opsi.wacana}
                                        />
                                      </div>
                                    )}

                                    <div className="text-sm font-semibold text-slate-900">
                                      <MathAndTableRenderer
                                        content={q.teks_soal}
                                      />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                      {(
                                        ['A', 'B', 'C', 'D', 'E'] as const
                                      ).map((optKey) => {
                                        const optVal =
                                          q.data_opsi?.opsi?.[optKey];
                                        if (!optVal) return null;
                                        const isKey = keys.includes(optKey);
                                        const isChosen =
                                          chosen.includes(optKey);
                                        return (
                                          <div
                                            key={optKey}
                                            className={`p-2 rounded-lg border flex items-start gap-2 ${
                                              isKey
                                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                                                : isChosen
                                                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                                            }`}
                                          >
                                            <span className="font-mono font-extrabold">
                                              {optKey}.
                                            </span>
                                            <div className="flex-1">
                                              <MathAndTableRenderer
                                                content={optVal}
                                                inline
                                              />
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>

                                    {q.data_opsi?.pembahasan?.trim() && (
                                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-slate-800 space-y-1">
                                        <div className="text-xs font-bold text-emerald-900">
                                          Pembahasan Soal #{qIdx + 1}:
                                        </div>
                                        <div className="leading-relaxed">
                                          <MathAndTableRenderer
                                            content={q.data_opsi.pembahasan}
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MENU: RIWAYAT UJIAN */}
      {activeMenu === 'riwayat' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Riwayat Sesi Ujian
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Daftar paket ujian kelas {student.kelas} yang sudah selesai maupun belum dikerjakan
              </p>
            </div>
            <select
              aria-label="Filter Mata Pelajaran Riwayat"
              value={studentMapelFilter}
              onChange={(e) => setStudentMapelFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-medium border border-slate-300 cursor-pointer"
            >
              <option value="SEMUA">Semua Mata Pelajaran ({studentAvailableMapels.length} Mapel)</option>
              {studentAvailableMapels.map((mp) => (
                <option key={mp} value={mp}>
                  Mapel: {mp}
                </option>
              ))}
            </select>
          </div>

          <div className="p-5">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <th className="py-3 px-4">No</th>
                    <th className="py-3 px-4">Judul &amp; Kategori Ujian</th>
                    <th className="py-3 px-4">Kode Paket</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Waktu Selesai</th>
                    <th className="py-3 px-4 text-right">Nilai Akhir</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredClassMatchedExams.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-8 text-center text-slate-500"
                      >
                        Belum ada riwayat ujian pada kelas {student.kelas}.
                      </td>
                    </tr>
                  ) : (
                    filteredClassMatchedExams.map((ex, idx) => {
                      const resItem = studentResults.find(
                        (r) => Number(r.exam_id) === Number(ex.id)
                      );
                      const progressInfo = hasSavedProgressForExam(ex.id);
                      const isDone = Boolean(
                        resItem && student.status_ujian !== 'Belum Mulai'
                      );
                      const isAktif = (ex.status_ujian || 'AKTIF') === 'AKTIF';

                      return (
                        <tr key={ex.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 text-sm">
                              {ex.judul_ujian}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {ex.kategori_ujian || 'Ujian Sosiologi'} · Durasi{' '}
                              {ex.durasi_menit} Menit
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded font-mono font-semibold bg-slate-100 text-slate-700">
                              {resItem?.kode_soal || assignedPackageBadge}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Selesai</span>
                              </span>
                            ) : progressInfo.hasProgress ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <span>
                                  Sedang Dikerjakan ({progressInfo.answeredCount} Soal)
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                <span>Belum Dikerjakan</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 font-mono tabular-nums">
                            {resItem?.created_at
                              ? new Date(resItem.created_at).toLocaleString(
                                  'id-ID'
                                )
                              : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-sm">
                            {resItem ? (
                              ex.tampilkan_nilai !== false ? (
                                <span className="text-indigo-700">
                                  {resItem.skor_angka}/100
                                </span>
                              ) : (
                                <span className="text-xs text-amber-700">
                                  Diverifikasi
                                </span>
                              )
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {resItem && ex.tampilkan_nilai !== false ? (
                              <button
                                type="button"
                                onClick={() => handleDownloadResultPdf(resItem)}
                                className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>PDF</span>
                              </button>
                            ) : isAktif && !isDone ? (
                              <button
                                type="button"
                                onClick={() => handleOpenStartExamModal(ex)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Mulai</span>
                              </button>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MENU: PROFIL & KARTU AKUN */}
      {activeMenu === 'profil' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                Profil Akun Siswa
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Identitas peserta &amp; kredensial resmi ujian
              </p>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <div className="text-slate-500">Nama Lengkap</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {student.nama}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <div className="text-slate-500">NISN</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {student.nisn || 'Belum diisi'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Kelas / Rombel</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {student.kelas} (Tingkat {studentTingkat})
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <div className="text-slate-500">Token Bawaan Sistem</div>
                    <div className="font-mono font-bold text-indigo-700 text-sm mt-0.5">
                      {student.token_ujian}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Password Login Aktif</div>
                    <div className="font-mono font-bold text-emerald-700 text-sm mt-0.5">
                      {student.password_login || student.token_ujian}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Kode Paket Soal:</span>
                  <span className="px-2 py-0.5 rounded font-mono font-semibold bg-indigo-600 text-white">
                    {assignedPackageBadge}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadStudentTokenCardsPdf([student], {
                    kelasLabel: `Kartu Akun CBT - ${student.nama}`,
                    exams,
                    results,
                    includeSummaryPage: false,
                  })
                }
                className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Kartu Akun &amp; Nilai (.PDF)</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                Ubah Password / Token Login Akun
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Token bawaan sistem (<strong className="font-mono">{student.token_ujian}</strong>) tetap aktif sebagai cadangan jika Anda mengubah password login.
              </p>
            </div>

            <form
              onSubmit={handleSaveProfileAndPassword}
              className="p-5 space-y-4 text-xs"
            >
              <div>
                <label
                  htmlFor="student-profile-nisn"
                  className="block font-semibold text-slate-800 mb-1"
                >
                  Nomor Induk Siswa Nasional (NISN)
                </label>
                <input
                  id="student-profile-nisn"
                  type="text"
                  maxLength={32}
                  value={nisnInput}
                  onChange={(e) => setNisnInput(e.target.value)}
                  placeholder="Masukkan NISN Anda (contoh: 0078123456)"
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="student-new-password"
                    className="block font-semibold text-slate-800 mb-1"
                  >
                    Password Baru (4–32 Karakter)
                  </label>
                  <div className="relative">
                    <input
                      id="student-new-password"
                      type={showPasswordText ? 'text' : 'password'}
                      maxLength={32}
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Buat password/token baru"
                      className="w-full px-3.5 py-2 pr-10 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordText((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPasswordText ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="student-confirm-password"
                    className="block font-semibold text-slate-800 mb-1"
                  >
                    Ulangi Password Baru
                  </label>
                  <input
                    id="student-confirm-password"
                    type={showPasswordText ? 'text' : 'password'}
                    maxLength={32}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Ketik ulang password baru"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncSystemTokenCard}
                  onChange={(e) => setSyncSystemTokenCard(e.target.checked)}
                  className="mt-0.5 h-4 w-4 text-indigo-600 rounded border-slate-300"
                />
                <div className="text-slate-700">
                  <span className="font-semibold text-slate-900">
                    Sinkronkan ke 6 Karakter Token Kartu (Jika 6 Karakter Huruf/Angka)
                  </span>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Token bawaan sistem (<strong>{student.token_ujian}</strong>) tetap berlaku sebagai cadangan.
                  </p>
                </div>
              </label>

              {profileFeedback && (
                <div
                  className={`p-3.5 rounded-lg font-medium flex items-start gap-2 ${
                    profileFeedback.type === 'success'
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border border-rose-200 text-rose-700'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{profileFeedback.message}</span>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setNewPasswordInput(student.token_ujian);
                    setConfirmPasswordInput(student.token_ujian);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Kembalikan ke Token Sistem ({student.token_ujian})
                </button>

                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {isSavingProfile
                      ? 'Menyimpan...'
                      : 'Simpan Profil & Password'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LAYAR KONFIRMASI PESERTA & VERIFIKASI TOKEN SESI UJIAN */}
      {liveTokenModalExam && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-sm max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Stepper
                  currentStepIndex={1}
                  steps={[
                    { id: 'masuk', label: 'Masuk' },
                    { id: 'konfirmasi', label: 'Konfirmasi' },
                    { id: 'ujian', label: 'Ujian' },
                  ]}
                />
                <h3 className="text-lg font-semibold text-slate-900">
                  Konfirmasi Peserta &amp; Tata Tertib Ujian
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTokenModalExam(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Tutup dialog konfirmasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmSessionTokenAndStart}
              className="p-5 space-y-5"
            >
              {/* Kartu Ringkasan Data Peserta & Ujian */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Nama Peserta</div>
                  <div className="font-semibold text-slate-900">{student.nama}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Kelas &amp; Paket</div>
                  <div className="font-semibold text-slate-900">
                    {student.kelas} ·{' '}
                    <span className="font-mono text-blue-700">
                      {liveTokenModalExam.kode_paket || assignedPackageBadge}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Ujian</div>
                  <div className="font-semibold text-slate-900">
                    {liveTokenModalExam.judul_ujian}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Mata Pelajaran</div>
                  <div className="font-semibold text-slate-900">
                    {getEffectiveMataPelajaran(liveTokenModalExam)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Durasi Pengerjaan</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    {liveTokenModalExam.durasi_menit} Menit
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Jumlah Soal</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    {modalResolvedQuestionsCount} Butir Soal
                  </div>
                </div>
              </div>

              {/* Tata Tertib Bernomor (Memakai teks aturan & anti-cheat dari kode) */}
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5 text-sm text-slate-700">
                <div className="font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Tata Tertib Keamanan Ujian (Anti-Cheat)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <li>
                    Saat ujian dimulai, sistem mengunci layar penuh dan memblokir akses ke tab maupun aplikasi lain.
                  </li>
                  <li>
                    Selama mengerjakan soal, jangan berpindah tab browser atau keluar dari mode layar penuh (maksimal 3x pelanggaran sebelum akun otomatis diblokir).
                  </li>
                  <li>
                    Jawaban Anda tersimpan otomatis setiap detik dan minimal pengerjaan sebelum dikumpulkan adalah 25 menit.
                  </li>
                </ol>
              </div>

              {/* Input Token Sesi Ujian */}
              <div>
                <label
                  htmlFor="modal-session-token-input"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  Token Sesi Ujian (dari Guru Pengawas)
                </label>
                <input
                  id="modal-session-token-input"
                  type="text"
                  autoFocus
                  maxLength={12}
                  value={sessionTokenInput}
                  onChange={(e) =>
                    setSessionTokenInput(e.target.value.toUpperCase())
                  }
                  placeholder="MASUKKAN TOKEN SESI"
                  className="w-full min-h-[44px] px-4 py-2.5 text-lg font-mono font-semibold tracking-widest uppercase text-center bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              {/* Kotak Centang Konfirmasi Peserta */}
              <label className="min-h-[44px] flex items-center gap-3 p-3 rounded-lg bg-blue-50 border border-blue-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isParticipantConfirmed}
                  onChange={(e) => setIsParticipantConfirmed(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 shrink-0 cursor-pointer"
                />
                <span className="text-sm font-medium text-slate-900">
                  Data sudah benar dan saya siap mengikuti ujian sesuai tata tertib.
                </span>
              </label>

              {sessionTokenError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{sessionTokenError}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setTokenModalExam(null)}
                  className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    isStartingExam ||
                    !isParticipantConfirmed ||
                    sessionTokenInput.trim().length < 4
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isStartingExam ? 'Membuka Soal...' : 'Mulai Ujian'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {/* Mobile Bottom Tab Bar (4 Main Menus) */}
      <nav
        aria-label="Navigasi Bawah Siswa"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-4"
      >
        {studentSidebarMenus.map((item) => {
          const Icon = item.icon;
          const isSelected = item.matchIds.includes(activeMenu);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveMenu(item.id)}
              className={`min-h-[56px] px-1 py-2 flex flex-col items-center justify-center gap-1 text-xs font-medium cursor-pointer transition-colors ${
                isSelected
                  ? item.mobileActive
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isSelected ? item.activeIcon : ''
                }`}
              />
              <span className="truncate max-w-full">{item.title}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
