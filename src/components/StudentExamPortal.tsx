import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Send,
  ShieldAlert,
  BookOpen,
  Award,
  RotateCcw,
  Lock,
  Maximize2,
  LogIn,
  Activity,
  Check,
  X,
  Shuffle,
  ShieldCheck,
  Download,
  Flag,
  GraduationCap,
} from 'lucide-react';
import { ExamItem, QuestionItem, StudentItem, ResultItem, AnalisisAI } from '../types/cbt';
import { subscribeToCbtSyncPulse } from '../lib/firebase';
import {
  loginStudentExamCbt,
  submitStudentExamCbt,
  generateAiAnalysisCbt,
  updateStudentStatusCbt,
  syncStudentLiveTelemetryCbt,
  fetchSingleStudentStatusOnce,
  clearLocalStudentBlockCacheCbt,
  getCachedExamQuestionsLocal,
  saveCachedExamQuestionsLocal,
  saveLocalStudentAnswers,
  getLocalStudentAnswers,
  clearLocalStudentAnswers,
  autoSaveStudentAnswersToFirestoreCbt,
  safeApiJson,
  stripQuestionKeysForStudent,
} from '../lib/cbtFirestoreService';
import {
  getStudentLoginClasses,
  getStudentsForClass,
  validateStudentCascadingLogin,
  isExamMatchedForStudentClass,
  calculateExamScore,
  prepareStudentExamQuestions,
  resolveProportionalStudentExamPackage,
  getEffectiveMataPelajaran,
  getStudentAbsenInfoInClass,
  canStudentAccessExamPembahasan,
  getStudentPembahasanLockInfo,
  extractTingkatFromKelas,
} from '../utils/cbtLogic';
import { downloadSingleStudentResultPdf } from '../utils/cbtPdfGenerator';
import { MathAndTableRenderer } from './MathAndTableRenderer';
import {
  StudentAccountDashboard,
  StudentDashboardMenu,
} from './StudentAccountDashboard';
import { ExamTimer, QuestionNumberButton, StatusChip } from './ui';

export interface StudentActivityLog {
  timestamp: string;
  action:
    | 'login'
    | 'answer'
    | 'navigate'
    | 'violation'
    | 'blocked'
    | 'unblocked'
    | 'resume'
    | 'submit';
  detail: string;
}

export interface StudentExamProgress {
  studentId: number;
  nama: string;
  kelas: string;
  token_ujian: string;
  examId: number;
  assignedPackageCode?: string;
  questionOrderIds?: number[];
  preparedQuestions?: QuestionItem[];
  answers: Record<string, string[]>;
  currentIndex: number;
  remainingSeconds: number;
  tabViolations: number;
  inspectAttempts?: number;
  logs: StudentActivityLog[];
  lastSavedAt: string;
}

export interface LocalExamReceipt {
  resultId: number;
  studentId: number;
  studentNama: string;
  studentKelas: string;
  tokenUjian: string;
  examId: number;
  examJudul: string;
  skor: number;
  kategori: string;
  rawEarned: number;
  rawMax: number;
  answeredCount: number;
  totalQuestions: number;
  pelanggaranTab: number;
  jawabanSiswa: Record<string, string[]>;
  logs?: StudentActivityLog[];
  analisisAi?: AnalisisAI | null;
  submittedAt: string;
}

export const MAX_TAB_VIOLATIONS = 3;
export const MIN_EXAM_SUBMIT_MINUTES = 25;

const PROGRESS_KEY_PREFIX = 'cbt_progress_token_';
const HISTORY_KEY_PREFIX = 'cbt_history_student_';

function saveLocalProgress(token: string, data: StudentExamProgress) {
  try {
    const cleanToken = token.toUpperCase().trim();
    const safeData: StudentExamProgress = data.preparedQuestions
      ? {
          ...data,
          preparedQuestions: stripQuestionKeysForStudent(data.preparedQuestions),
        }
      : data;
    const serialized = JSON.stringify(safeData);
    localStorage.setItem(PROGRESS_KEY_PREFIX + cleanToken, serialized);
    if (data.examId) {
      localStorage.setItem(
        `${PROGRESS_KEY_PREFIX}${cleanToken}_exam_${Number(data.examId)}`,
        serialized
      );
    }
    if (data.examId && data.studentId) {
      saveLocalStudentAnswers(data.examId, data.studentId, {
        examId: data.examId,
        studentId: data.studentId,
        nama: data.nama || '',
        kelas: data.kelas || '',
        token_ujian: data.token_ujian || '',
        answers: data.answers || {},
        currentIndex: data.currentIndex || 0,
        remainingSeconds: data.remainingSeconds || 0,
        tabViolations: data.tabViolations || 0,
        inspectAttempts: data.inspectAttempts || 0,
        assignedPackageCode: data.assignedPackageCode,
        questionOrderIds: data.questionOrderIds,
        updatedAt: new Date().toISOString(),
      });
    }
  } catch (e) {
    console.error('Failed to save progress to localStorage', e);
  }
}

function getLocalProgress(
  token: string,
  examId?: number,
  studentId?: number
): StudentExamProgress | null {
  try {
    const cleanToken = token.toUpperCase().trim();
    let baseProgress: StudentExamProgress | null = null;

    if (examId) {
      const examSpecificRaw = localStorage.getItem(
        `${PROGRESS_KEY_PREFIX}${cleanToken}_exam_${Number(examId)}`
      );
      if (examSpecificRaw) {
        const parsedExamSpecific: StudentExamProgress = JSON.parse(examSpecificRaw);
        if (
          !parsedExamSpecific.examId ||
          Number(parsedExamSpecific.examId) === Number(examId)
        ) {
          baseProgress = parsedExamSpecific;
        }
      }
    }

    if (!baseProgress) {
      const raw = localStorage.getItem(PROGRESS_KEY_PREFIX + cleanToken);
      if (raw) {
        const parsed: StudentExamProgress = JSON.parse(raw);
        if (!examId || !parsed.examId || Number(parsed.examId) === Number(examId)) {
          baseProgress = parsed;
        }
      }
    }

    const effectiveExamId = examId || baseProgress?.examId;
    const effectiveStudentId = studentId || baseProgress?.studentId;
    if (effectiveExamId && effectiveStudentId) {
      const localAnswerCache = getLocalStudentAnswers(
        effectiveExamId,
        effectiveStudentId
      );
      if (localAnswerCache) {
        if (baseProgress) {
          const s1 = Number(localAnswerCache.remainingSeconds || 0);
          const s2 = Number(baseProgress.remainingSeconds || 0);
          const bestRemainingSeconds =
            s1 > 0 && s2 > 0 ? Math.min(s1, s2) : s1 > 0 ? s1 : s2;
          return {
            ...baseProgress,
            answers:
              Object.keys(localAnswerCache.answers || {}).length >=
              Object.keys(baseProgress.answers || {}).length
                ? localAnswerCache.answers
                : baseProgress.answers,
            currentIndex:
              typeof localAnswerCache.currentIndex === 'number'
                ? localAnswerCache.currentIndex
                : baseProgress.currentIndex,
            remainingSeconds: bestRemainingSeconds,
            tabViolations: Math.max(
              Number(localAnswerCache.tabViolations || 0),
              Number(baseProgress.tabViolations || 0)
            ),
            inspectAttempts: Math.max(
              Number(localAnswerCache.inspectAttempts || 0),
              Number(baseProgress.inspectAttempts || 0)
            ),
            assignedPackageCode:
              localAnswerCache.assignedPackageCode ||
              baseProgress.assignedPackageCode,
            questionOrderIds:
              localAnswerCache.questionOrderIds || baseProgress.questionOrderIds,
          };
        }
      }
    }

    return baseProgress;
  } catch {
    return null;
  }
}

function clearLocalProgress(token: string, examId?: number, studentId?: number) {
  try {
    const cleanToken = token.toUpperCase().trim();
    localStorage.removeItem(PROGRESS_KEY_PREFIX + cleanToken);
    if (examId) {
      localStorage.removeItem(
        `${PROGRESS_KEY_PREFIX}${cleanToken}_exam_${Number(examId)}`
      );
    }
    if (examId && studentId) {
      clearLocalStudentAnswers(examId, studentId);
    }
  } catch {}
}

function saveLocalReceipt(receipt: LocalExamReceipt) {
  try {
    const key = HISTORY_KEY_PREFIX + String(receipt.studentId);
    const existingRaw = localStorage.getItem(key);
    const existingList: LocalExamReceipt[] = existingRaw
      ? JSON.parse(existingRaw)
      : [];
    const filtered = existingList.filter(
      (item) => item.resultId !== receipt.resultId
    );
    localStorage.setItem(
      key,
      JSON.stringify([receipt, ...filtered].slice(0, 30))
    );
  } catch (e) {
    console.error('Failed to save receipt to localStorage', e);
  }
}

const ACTIVE_STUDENT_SESSION_KEY = 'cbt_active_student_session';

export interface ActiveStudentSessionData {
  student: StudentItem;
  exam: ExamItem;
  questions: QuestionItem[];
}

function saveActiveStudentSession(session: ActiveStudentSessionData) {
  try {
    const safeSession: ActiveStudentSessionData = {
      ...session,
      questions: stripQuestionKeysForStudent(session.questions || []),
    };
    localStorage.setItem(ACTIVE_STUDENT_SESSION_KEY, JSON.stringify(safeSession));
  } catch (e) {
    console.error('Failed to save active student session', e);
  }
}

function getActiveStudentSession(): ActiveStudentSessionData | null {
  try {
    const raw = localStorage.getItem(ACTIVE_STUDENT_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearActiveStudentSession() {
  try {
    localStorage.removeItem(ACTIVE_STUDENT_SESSION_KEY);
  } catch {}
}

const LOGGED_IN_STUDENT_ACCOUNT_KEY = 'cbt_logged_in_student_account';

function saveLoggedInStudentAccount(student: StudentItem) {
  try {
    localStorage.setItem(LOGGED_IN_STUDENT_ACCOUNT_KEY, JSON.stringify(student));
  } catch (e) {
    console.error('Failed to save student account session', e);
  }
}

function getLoggedInStudentAccount(): StudentItem | null {
  try {
    const raw = localStorage.getItem(LOGGED_IN_STUDENT_ACCOUNT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearLoggedInStudentAccount() {
  try {
    localStorage.removeItem(LOGGED_IN_STUDENT_ACCOUNT_KEY);
  } catch {}
}

interface StudentExamPortalProps {
  exams: ExamItem[];
  questions?: QuestionItem[];
  students: StudentItem[];
  results?: ResultItem[];
  onExamCompleted: () => void;
  onRefreshData?: () => void;
  onExamStateChange?: (isActive: boolean) => void;
}

export const StudentExamPortal: React.FC<StudentExamPortalProps> = ({
  exams,
  questions = [],
  students,
  results = [],
  onExamCompleted,
  onRefreshData,
  onExamStateChange,
}) => {
  const navigate = useNavigate();
  const [selectedKelas, setSelectedKelas] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [namaInput, setNamaInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const tokenInputRef = useRef<HTMLInputElement | null>(null);

  // Derived class options and filtered students for cascading login
  const classOptions = useMemo(
    () => getStudentLoginClasses(students),
    [students]
  );

  const studentsInSelectedClass = useMemo(
    () => getStudentsForClass(students, selectedKelas),
    [students, selectedKelas]
  );

  const selectedStudentObj = useMemo(
    () =>
      studentsInSelectedClass.find(
        (s) => String(s.id) === String(selectedStudentId)
      ) || null,
    [studentsInSelectedClass, selectedStudentId]
  );

  const matchedExamsForSelectedClass = useMemo(() => {
    if (!selectedKelas) {
      return exams.filter((ex) => (ex.status_ujian || 'AKTIF') === 'AKTIF');
    }
    return exams.filter((ex) =>
      isExamMatchedForStudentClass(ex, selectedKelas, { requireActive: true })
    );
  }, [exams, selectedKelas]);

  // Proportional & deterministic package allocation per student, class (rombel), and grade (angkatan)
  const studentProportionalAllocation = useMemo(() => {
    if (!selectedStudentObj || exams.length === 0) return null;
    return resolveProportionalStudentExamPackage({
      student: selectedStudentObj,
      allStudents: students,
      exams,
      questions,
    });
  }, [selectedStudentObj, students, exams, questions]);

  // Comfortable font scale for exam stem (15px compact to 22px xlarge, default 17px normal)
  const [fontScale, setFontScale] = useState<'compact' | 'normal' | 'large' | 'xlarge'>('normal');
  // Local-only UI state for flagging "Ragu-ragu" without changing saved answers or server payload
  const [raguRaguIds, setRaguRaguIds] = useState<Record<string, boolean>>({});
  const [isMobileQuestionSheetOpen, setIsMobileQuestionSheetOpen] = useState(false);

  // Attempt to restore active session on mount (so if student reloads, they stay in the exam without logging in again!)
  const initialSession = useMemo(() => {
    return getActiveStudentSession();
  }, []);

  const initialProgress = useMemo(() => {
    if (!initialSession?.student?.token_ujian) return null;
    return getLocalProgress(
      initialSession.student.token_ujian,
      initialSession.exam?.id,
      initialSession.student.id
    );
  }, [initialSession]);

  // Logged-in Student Account State (Portal Akun Siswa)
  const [loggedInAccount, setLoggedInAccount] = useState<StudentItem | null>(() => {
    return initialSession?.student || getLoggedInStudentAccount() || null;
  });
  const [accountDashboardMenu, setAccountDashboardMenu] =
    useState<StudentDashboardMenu>('beranda');

  // Active Exam Session State
  const [activeStudent, setActiveStudent] = useState<StudentItem | null>(() => {
    return initialSession?.student || null;
  });

  // Keep loggedInAccount synced when students list updates from Firestore
  useEffect(() => {
    if (!loggedInAccount || students.length === 0) return;
    const fresh = students.find((s) => Number(s.id) === Number(loggedInAccount.id));
    if (fresh) {
      const merged: StudentItem = {
        ...loggedInAccount,
        ...fresh,
        status_ujian: fresh.status_ujian,
        password_login: fresh.password_login ?? loggedInAccount.password_login,
        nisn: fresh.nisn ?? loggedInAccount.nisn,
      };
      if (JSON.stringify(merged) !== JSON.stringify(loggedInAccount)) {
        setLoggedInAccount(merged);
        saveLoggedInStudentAccount(merged);
      }
      if (fresh.status_ujian === 'Diblokir' && activeStudent && Number(activeStudent.id) === Number(fresh.id)) {
        setIsStudentBlocked(true);
        setShowCheatLockModal(true);
      }
    }
  }, [students, loggedInAccount, activeStudent]);
  const [activeExam, setActiveExam] = useState<ExamItem | null>(() => {
    return initialSession?.exam || null;
  });
  const [examQuestions, setExamQuestions] = useState<QuestionItem[]>(() => {
    if (initialSession?.questions && initialSession.questions.length > 0) {
      return stripQuestionKeysForStudent(
        initialSession.questions.filter((q) => !q.is_archived_version)
      );
    }
    if (initialSession?.exam?.id) {
      return stripQuestionKeysForStudent(
        (getCachedExamQuestionsLocal(initialSession.exam.id) || []).filter(
          (q) => !q.is_archived_version
        )
      );
    }
    return [];
  });
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    return initialProgress?.currentIndex || 0;
  });
  const [answers, setAnswers] = useState<Record<string, string[]>>(() => {
    return initialProgress?.answers || {};
  });
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    if (initialProgress?.remainingSeconds && initialProgress.remainingSeconds > 0) {
      return initialProgress.remainingSeconds;
    }
    return (initialSession?.exam?.durasi_menit || 60) * 60;
  });

  // Strict Anti-Cheat & Security Lockdown State
  const [tabViolations, setTabViolations] = useState<number>(() => {
    return initialProgress?.tabViolations || 0;
  });
  const [inspectAttempts, setInspectAttempts] = useState<number>(() => {
    return initialProgress?.inspectAttempts || 0;
  });
  const [isDevToolsOpen, setIsDevToolsOpen] = useState(false);
  const [showCheatBanner, setShowCheatBanner] = useState(false);
  const [showCheatLockModal, setShowCheatLockModal] = useState<boolean>(() => {
    return initialSession?.student?.status_ujian === 'Diblokir';
  });
  const [isStudentBlocked, setIsStudentBlocked] = useState<boolean>(() => {
    return initialSession?.student?.status_ujian === 'Diblokir';
  });
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const [unlockCheckMessage, setUnlockCheckMessage] = useState<string | null>(null);
  const [lastViolationTime, setLastViolationTime] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lastViolationTimestampRef = useRef<number>(0);
  const lastInspectAttemptRef = useRef<number>(0);
  const unlockGraceUntilRef = useRef<number>(0);
  const isLockingToServerRef = useRef<boolean>(false);
  const lastBlockedTimestampRef = useRef<number>(0);
  const baselineWindowGapRef = useRef<{ wGap: number; hGap: number } | null>(null);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmSubmitModal, setConfirmSubmitModal] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<{
    resultId: number;
    skor: number;
    kategori: string;
    rawEarned: number;
    rawMax: number;
    aiResult: AnalisisAI | null;
  } | null>(null);
  const [isGeneratingStudentAi, setIsGeneratingStudentAi] = useState(false);

  // Student Activity Logs & Recovery State
  const [activityLogs, setActivityLogs] = useState<StudentActivityLog[]>(() => {
    if (initialProgress?.logs && initialProgress.logs.length > 0) {
      return [
        ...initialProgress.logs,
        {
          timestamp: new Date().toLocaleTimeString('id-ID'),
          action: 'resume',
          detail: 'Sesi ujian berhasil dipulihkan otomatis setelah browser di-reload. Siswa langsung melanjutkan pengerjaan.',
        },
      ];
    }
    return [];
  });
  const [resumeNotice, setResumeNotice] = useState<string | null>(() => {
    if (initialSession) {
      const ansCount = Object.keys(initialProgress?.answers || {}).length;
      return ansCount > 0
        ? `Sesi Ujian & Jawaban Anda Berhasil Dipulihkan! (${ansCount} soal tersimpan otomatis, Anda langsung melanjutkan tanpa mulai dari awal).`
        : `Sesi Ujian Berhasil Dipulihkan! Silakan lanjutkan pengerjaan soal.`;
    }
    return null;
  });
  const [showActivityLogModal, setShowActivityLogModal] = useState(false);

  // Notify parent (App.tsx) so the global header locks when student is inside active exam
  useEffect(() => {
    const isRunning = Boolean(activeStudent && !submittedSummary);
    onExamStateChange?.(isRunning);
  }, [activeStudent, submittedSummary, onExamStateChange]);

  // Keep examQuestions bobot synchronized with live Bank Soal weights while preserving student's exact question order & option shuffle
  useEffect(() => {
    if (!activeStudent || !activeExam || questions.length === 0 || examQuestions.length === 0) {
      return;
    }
    const qMap = new Map<number, QuestionItem>();
    for (const q of questions) {
      qMap.set(Number(q.id), q);
    }
    let hasChanged = false;
    const syncedList = examQuestions.map((eq) => {
      const liveQ = qMap.get(Number(eq.id));
      if (!liveQ) return eq;
      const liveBobot =
        Number(liveQ.bobot) > 0
          ? Number(liveQ.bobot)
          : Number(eq.bobot) > 0
          ? Number(eq.bobot)
          : String(liveQ.tipe_soal || eq.tipe_soal || '')
              .toLowerCase()
              .includes('kompleks')
          ? 3
          : 2;
      if (Number(eq.bobot) !== liveBobot) {
        hasChanged = true;
        return {
          ...eq,
          bobot: liveBobot,
        };
      }
      return eq;
    });
    if (hasChanged) {
      setExamQuestions(syncedList);
    }
  }, [questions, activeStudent, activeExam, examQuestions]);

  // Real-time synchronization & autosave to ensure reload/logout/error never loses package, shuffle order, or answers
  useEffect(() => {
    if (!activeStudent || !activeExam || submittedSummary) return;

    saveLocalProgress(activeStudent.token_ujian, {
      studentId: activeStudent.id,
      nama: activeStudent.nama,
      kelas: activeStudent.kelas,
      token_ujian: activeStudent.token_ujian,
      examId: activeExam.id,
      assignedPackageCode:
        activeStudent.kode_soal || activeExam.kode_paket || 'PAKET-A',
      questionOrderIds: examQuestions.map((q) => Number(q.id)),
      preparedQuestions: examQuestions,
      answers,
      currentIndex,
      remainingSeconds,
      tabViolations,
      logs: activityLogs,
      lastSavedAt: new Date().toISOString(),
    });

    saveActiveStudentSession({
      student: activeStudent,
      exam: activeExam,
      questions: examQuestions,
    });
  }, [
    activeStudent,
    activeExam,
    examQuestions,
    answers,
    currentIndex,
    remainingSeconds,
    tabViolations,
    activityLogs,
    submittedSummary,
  ]);

  useEffect(() => {
    if (studentProportionalAllocation?.exam) {
      setSelectedExamId(String(studentProportionalAllocation.exam.id));
    } else if (matchedExamsForSelectedClass.length > 0) {
      setSelectedExamId(String(matchedExamsForSelectedClass[0].id));
    } else if (exams.length > 0 && !selectedExamId) {
      setSelectedExamId(String(exams[0].id));
    }
  }, [exams, matchedExamsForSelectedClass, studentProportionalAllocation, selectedExamId]);

  const tabInstanceIdRef = useRef<string>(
    `tab_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );
  const [isClosedByOtherExamTab, setIsClosedByOtherExamTab] = useState(false);

  const broadcastCloseOtherTabsAndApps = useCallback(
    (studentName?: string, examTitle?: string) => {
      const payload = {
        type: 'CLOSE_OTHER_TABS',
        sourceTabId: tabInstanceIdRef.current,
        studentName: studentName || activeStudent?.nama || loggedInAccount?.nama || 'Siswa',
        examTitle: examTitle || activeExam?.judul_ujian || 'Sesi Ujian CBT',
        timestamp: Date.now(),
      };
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('cbt_exam_kiosk_channel');
          channel.postMessage(payload);
          channel.close();
        }
      } catch {
        // Ignore if BroadcastChannel is not supported
      }
      try {
        localStorage.setItem('cbt_kiosk_close_signal', JSON.stringify(payload));
      } catch {
        // Ignore storage error
      }
    },
    [activeStudent?.nama, loggedInAccount?.nama, activeExam?.judul_ujian]
  );

  // Listen for cross-tab auto-close signal when an exam starts in another tab
  useEffect(() => {
    const handleIncomingSignal = (data: any) => {
      if (!data || data.type !== 'CLOSE_OTHER_TABS') return;
      if (data.sourceTabId && data.sourceTabId !== tabInstanceIdRef.current) {
        setIsClosedByOtherExamTab(true);
        try {
          window.opener = null;
          window.close();
        } catch {
          // If browser blocks script window.close(), the tab stays locked on the closed-tab screen
        }
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('cbt_exam_kiosk_channel');
        channel.onmessage = (event) => handleIncomingSignal(event.data);
      }
    } catch {
      channel = null;
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'cbt_kiosk_close_signal' && e.newValue) {
        try {
          handleIncomingSignal(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      if (channel) {
        try {
          channel.close();
        } catch {}
      }
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const requestExamFullscreen = useCallback(async () => {
    broadcastCloseOtherTabsAndApps();
    const docEl = document.documentElement as HTMLElement & {
      requestFullscreen?: (options?: FullscreenOptions) => Promise<void>;
    };
    try {
      if (!document.fullscreenElement && typeof docEl.requestFullscreen === 'function') {
        await docEl.requestFullscreen({
          navigationUI: 'hide',
        });
      }
      if (
        typeof navigator !== 'undefined' &&
        (navigator as any).keyboard &&
        typeof (navigator as any).keyboard.lock === 'function'
      ) {
        await (navigator as any).keyboard
          .lock(['Escape', 'F11', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'Tab'])
          .catch(() => {});
      }
    } catch {
      try {
        if (!document.fullscreenElement && typeof docEl.requestFullscreen === 'function') {
          await docEl.requestFullscreen();
        }
      } catch {
        // Ignore if browser blocks automatic fullscreen
      }
    }
  }, [broadcastCloseOtherTabsAndApps]);

  useEffect(() => {
    const onFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (!fsActive && typeof navigator !== 'undefined' && (navigator as any).keyboard?.unlock) {
        try {
          (navigator as any).keyboard.unlock();
        } catch {}
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSelectKelas = (kelasVal: string) => {
    setSelectedKelas(kelasVal);
    setSelectedStudentId('');
    setNamaInput('');
    setTokenInput('');
    setLoginError(null);
  };

  const handleSelectStudent = (studentIdVal: string) => {
    setSelectedStudentId(studentIdVal);
    const found = studentsInSelectedClass.find(
      (s) => String(s.id) === String(studentIdVal)
    );
    setNamaInput(found ? found.nama : '');
    setTokenInput('');
    setLoginError(null);
    if (found) {
      setTimeout(() => {
        tokenInputRef.current?.focus();
      }, 60);
    }
  };

  // Login to Student Account Portal (3-Step Login with Custom Password or System Token)
  const handleAccountLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (students.length > 0) {
      const validation = validateStudentCascadingLogin({
        students,
        selectedKelas,
        selectedStudentId,
        tokenInput,
        allowAccountPortalLogin: true,
      });
      if (!validation.ok) {
        setLoginError(validation.error);
        return;
      }

      const matchedStudent = validation.student;
      const proportional = resolveProportionalStudentExamPackage({
        student: matchedStudent,
        allStudents: students,
        exams,
        questions,
      });

      const enrichedStudent: StudentItem = {
        ...matchedStudent,
        kode_soal:
          proportional?.packageCode ||
          matchedStudent.kode_soal ||
          'PAKET-A',
      };

      setLoggedInAccount(enrichedStudent);
      saveLoggedInStudentAccount(enrichedStudent);
      setAccountDashboardMenu('beranda');
      setTokenInput('');
      setLoginError(null);
    } else {
      if (!namaInput.trim()) {
        setLoginError('Silakan pilih atau masukkan Nama Lengkap Siswa terlebih dahulu.');
        return;
      }
      if (!tokenInput.trim() || tokenInput.trim().length < 4) {
        setLoginError('Password / Token Login minimal 4 karakter.');
        return;
      }
    }
  };

  // Start Exam Worksheet from Student Account Dashboard (after Teacher's Exam Session Token is verified)
  const handleStartExamFromDashboard = async (targetExam: ExamItem) => {
    let currentAccount = loggedInAccount || selectedStudentObj;
    if (!currentAccount) {
      throw new Error('Sesi akun siswa tidak ditemukan. Silakan login kembali.');
    }

    if (currentAccount.status_ujian === 'Diblokir') {
      // Jangan langsung menolak dari cache localStorage! Verifikasi ke server Firestore terlebih dahulu.
      const freshServerStatus = await fetchSingleStudentStatusOnce(currentAccount.id);
      if (freshServerStatus && freshServerStatus !== 'Diblokir') {
        clearLocalStudentBlockCacheCbt(
          currentAccount.id,
          currentAccount.token_ujian,
          targetExam.id,
          freshServerStatus
        );
        currentAccount = {
          ...currentAccount,
          status_ujian: freshServerStatus,
          live_telemetry: currentAccount.live_telemetry
            ? {
                ...currentAccount.live_telemetry,
                tab_violations: 0,
                inspect_attempts: 0,
                devtools_open: false,
              }
            : undefined,
        };
        setLoggedInAccount(currentAccount);
        saveLoggedInStudentAccount(currentAccount);
        onExamCompleted();
      } else {
        throw new Error(
          'Akses ujian Anda saat ini masih tercatat DIBLOKIR di server pengawas. Silakan minta Guru Pengawas menekan tombol [Buka Kunci] pada Konsol Guru.'
        );
      }
    }

    unlockGraceUntilRef.current = Date.now() + 8000;
    setIsClosedByOtherExamTab(false);
    broadcastCloseOtherTabsAndApps(currentAccount.nama, targetExam.judul_ujian);
    requestExamFullscreen();
    setIsLoggingIn(true);

    try {
      const cleanSystemToken = String(currentAccount.token_ujian || '')
        .toUpperCase()
        .trim();

      const hasPreviousCompletedAttempt = results.some(
        (r) =>
          Number(r.student_id) === Number(currentAccount.id) &&
          Number(r.exam_id) === Number(targetExam.id)
      );
      const isFreshRescheduledRetake =
        currentAccount.status_ujian === 'Belum Mulai' &&
        (hasPreviousCompletedAttempt ||
          String(currentAccount.live_telemetry?.last_action || '').includes(
            'DIJADWALKAN ULANG'
          ));

      if (isFreshRescheduledRetake) {
        clearLocalProgress(cleanSystemToken, targetExam.id, currentAccount.id);
      }

      const preSavedProgress = isFreshRescheduledRetake
        ? null
        : getLocalProgress(
            cleanSystemToken,
            targetExam.id,
            currentAccount.id
          );
      const preferredExamIdToUse = preSavedProgress?.examId || targetExam.id;

      // Check localStorage question cache (cbt_soal_${ujianId}) first before loginStudentExamCbt
      const preCachedQuestions = getCachedExamQuestionsLocal(preferredExamIdToUse);

      const session = await loginStudentExamCbt(
        currentAccount.nama,
        cleanSystemToken,
        preferredExamIdToUse
      );

      const rawExamQuestions = (
        preCachedQuestions && preCachedQuestions.length > 0
          ? preCachedQuestions
          : session.questions || []
      ).filter((q) => !q.is_archived_version);

      const safeClientQuestions = stripQuestionKeysForStudent(rawExamQuestions);

      if (session.exam?.id && safeClientQuestions.length > 0) {
        saveCachedExamQuestionsLocal(session.exam.id, safeClientQuestions);
      }

      const savedProgress = isFreshRescheduledRetake
        ? null
        : getLocalProgress(cleanSystemToken, session.exam?.id, currentAccount.id) ||
          preSavedProgress;

      const proportional = resolveProportionalStudentExamPackage({
        student: currentAccount,
        allStudents: students,
        exams,
        questions,
        preferredExamId: session.exam?.id || preferredExamIdToUse,
      });

      // Deterministic Priority:
      // 1. Saved package code from previous interrupted attempt on this exam
      // 2. Proportional Ganjil/Genap or Multi-Mapel package allocation
      // 3. Student's assigned kode_soal from login session
      // 4. Exam default kode_paket
      const syncedPackageCode =
        savedProgress?.assignedPackageCode ||
        proportional?.packageCode ||
        session.student.kode_soal ||
        session.exam?.kode_paket ||
        'PAKET-A';

      const prepared = prepareStudentExamQuestions({
        questions: rawExamQuestions,
        student: {
          ...session.student,
          kode_soal: syncedPackageCode,
        },
        exam: session.exam,
        forcedPackageCode: syncedPackageCode,
        lockedQuestionOrderIds: savedProgress?.questionOrderIds,
      });

      const updatedStudent: StudentItem = {
        ...session.student,
        nisn: currentAccount.nisn || session.student.nisn,
        password_login:
          currentAccount.password_login || session.student.password_login,
        kode_soal: prepared.studentPackageCode,
        variasi_paket: prepared.studentPackageCode.replace(/[^A-D]/g, '') || 'A',
      };

      setLoggedInAccount(updatedStudent);
      saveLoggedInStudentAccount(updatedStudent);

      const clientPreparedQuestions = stripQuestionKeysForStudent(prepared.questions);

      setActiveStudent(updatedStudent);
      setActiveExam(session.exam);
      setExamQuestions(clientPreparedQuestions);
      setRaguRaguIds({});
      setIsMobileQuestionSheetOpen(false);

      saveActiveStudentSession({
        student: updatedStudent,
        exam: session.exam,
        questions: clientPreparedQuestions,
      });

      const fullExamDurationSecs = (session.exam?.durasi_menit || 60) * 60;
      const hasExistingSessionProgress =
        savedProgress &&
        Number(savedProgress.examId) === Number(session.exam?.id) &&
        (Object.keys(savedProgress.answers || {}).length > 0 ||
          (savedProgress.tabViolations || 0) > 0 ||
          (savedProgress.remainingSeconds > 0 &&
            savedProgress.remainingSeconds < fullExamDurationSecs));

      const serverViolationsCount = Math.max(
        0,
        Number(session.student.live_telemetry?.tab_violations || 0)
      );
      const serverInspectCount = Math.max(
        0,
        Number(session.student.live_telemetry?.inspect_attempts || 0)
      );
      const wasUnlockedByProctor = String(
        session.student.live_telemetry?.last_action || ''
      ).includes('KUNCI DIBUKA PENGAWAS');

      if (hasExistingSessionProgress && savedProgress) {
        const restoredAnswers = savedProgress.answers || {};
        // Hanya reset hitungan pelanggaran >= 3 apabila pengawas benar-benar telah membuka kunci di server (serverViolationsCount === 0 atau ada penanda KUNCI DIBUKA PENGAWAS)
        const cleanRestoredViolations =
          session.student.status_ujian !== 'Diblokir' &&
          (wasUnlockedByProctor || serverViolationsCount === 0) &&
          (savedProgress.tabViolations || 0) >= MAX_TAB_VIOLATIONS
            ? 0
            : Math.max(savedProgress.tabViolations || 0, serverViolationsCount);
        const cleanRestoredInspect =
          session.student.status_ujian !== 'Diblokir' &&
          (wasUnlockedByProctor || serverViolationsCount === 0) &&
          (savedProgress.tabViolations || 0) >= MAX_TAB_VIOLATIONS
            ? 0
            : Math.max(savedProgress.inspectAttempts || 0, serverInspectCount);

        setAnswers(restoredAnswers);
        setCurrentIndex(savedProgress.currentIndex || 0);
        setRemainingSeconds(
          savedProgress.remainingSeconds && savedProgress.remainingSeconds > 0
            ? savedProgress.remainingSeconds
            : fullExamDurationSecs
        );
        setTabViolations(cleanRestoredViolations);
        setInspectAttempts(cleanRestoredInspect);
        saveLocalProgress(updatedStudent.token_ujian, {
          studentId: updatedStudent.id,
          nama: updatedStudent.nama,
          kelas: updatedStudent.kelas,
          token_ujian: updatedStudent.token_ujian,
          examId: session.exam.id,
          assignedPackageCode: prepared.studentPackageCode,
          questionOrderIds: prepared.questions.map((q) => Number(q.id)),
          preparedQuestions: prepared.questions,
          answers: restoredAnswers,
          currentIndex: savedProgress.currentIndex || 0,
          remainingSeconds:
            savedProgress.remainingSeconds || fullExamDurationSecs,
          tabViolations: cleanRestoredViolations,
          inspectAttempts: cleanRestoredInspect,
          logs: savedProgress.logs || [],
          lastSavedAt: new Date().toISOString(),
        });
        const resumedLogs: StudentActivityLog[] = [
          ...(savedProgress.logs || []),
          {
            timestamp: new Date().toLocaleTimeString('id-ID'),
            action: 'resume',
            detail: `Siswa masuk kembali dan melanjutkan sesi ujian [${prepared.studentPackageCode}] (${Object.keys(restoredAnswers).length} jawaban & sisa waktu dipulihkan dari localStorage dengan urutan soal konsisten).`,
          },
        ];
        setActivityLogs(resumedLogs);
        setResumeNotice(
          `Sesi Ujian Dilanjutkan (${prepared.studentPackageCode})! Urutan soal, paket soal, sisa waktu, dan jawaban Anda sebelumnya (${Object.keys(restoredAnswers).length} soal) berhasil dipulihkan otomatis dari memori lokal.`
        );
      } else {
        setAnswers({});
        setCurrentIndex(0);
        const initialRemSecs =
          Number(session.student.live_telemetry?.remaining_seconds || 0) > 0
            ? Number(session.student.live_telemetry?.remaining_seconds)
            : (session.exam?.durasi_menit || 60) * 60;
        setRemainingSeconds(initialRemSecs);
        setTabViolations(serverViolationsCount);
        setInspectAttempts(serverInspectCount);
        saveLocalStudentAnswers(session.exam.id, updatedStudent.id, {
          examId: session.exam.id,
          studentId: updatedStudent.id,
          nama: updatedStudent.nama,
          kelas: updatedStudent.kelas,
          token_ujian: updatedStudent.token_ujian,
          answers: {},
          currentIndex: 0,
          remainingSeconds: initialRemSecs,
          tabViolations: serverViolationsCount,
          inspectAttempts: serverInspectCount,
          assignedPackageCode: prepared.studentPackageCode,
          questionOrderIds: prepared.questions.map((q) => Number(q.id)),
          updatedAt: new Date().toISOString(),
        });
        const startLogs: StudentActivityLog[] = [
          {
            timestamp: new Date().toLocaleTimeString('id-ID'),
            action: 'login',
            detail: `Siswa memulai sesi ujian "${session.exam?.judul_ujian || targetExam.judul_ujian}" [${prepared.studentPackageCode}] setelah verifikasi Token Sesi Ujian.`,
          },
        ];
        setActivityLogs(startLogs);
        setResumeNotice(null);
      }

      baselineWindowGapRef.current = {
        wGap: Math.max(0, window.outerWidth - window.innerWidth),
        hGap: Math.max(0, window.outerHeight - window.innerHeight),
      };
      setIsDevToolsOpen(false);
      setShowCheatBanner(false);
      setShowCheatLockModal(false);
      setIsStudentBlocked(session.student.status_ujian === 'Diblokir');
      setSecurityNotice(null);
      setSubmittedSummary(null);
      onExamCompleted();
    } catch (err: any) {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      throw err;
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Manual & Automatic one-time status check (bypasses IndexedDB/localStorage cache to verify teacher unlock)
  const [isCheckingUnlockStatus, setIsCheckingUnlockStatus] = useState(false);

  const applyLocalUnblockAndContinue = useCallback(
    (targetStudent: StudentItem, resolvedStatus: string = 'Sedang Ujian') => {
      const nextStatusForActiveExam =
        resolvedStatus === 'Belum Mulai' && Object.keys(answers).length > 0
          ? 'Sedang Ujian'
          : resolvedStatus;

      clearLocalStudentBlockCacheCbt(
        targetStudent.id,
        targetStudent.token_ujian,
        activeExam?.id,
        nextStatusForActiveExam
      );

      unlockGraceUntilRef.current = Date.now() + 8000;
      lastViolationTimestampRef.current = Date.now();
      lastInspectAttemptRef.current = Date.now();
      baselineWindowGapRef.current = {
        wGap: Math.max(0, window.outerWidth - window.innerWidth),
        hGap: Math.max(0, window.outerHeight - window.innerHeight),
      };

      setTabViolations(0);
      setInspectAttempts(0);
      setIsDevToolsOpen(false);
      setIsStudentBlocked(false);
      setShowCheatLockModal(false);
      setShowCheatBanner(false);
      setUnlockCheckMessage(null);
      setSecurityNotice(
        'Kunci ujian telah dibuka oleh Guru Pengawas & cache blokir lokal telah dibersihkan! Silakan lanjutkan ujian dengan tertib.'
      );

      const unblockedLog: StudentActivityLog = {
        timestamp: new Date().toLocaleTimeString('id-ID'),
        action: 'unblocked',
        detail:
          'Kunci ujian dibuka oleh Guru Pengawas. Cache blokir localStorage & hitungan pelanggaran di-reset ke 0 (seluruh jawaban & sisa waktu tetap aman).',
      };
      const nextLogs = [...activityLogs, unblockedLog];
      setActivityLogs(nextLogs);

      const updatedStudentObj: StudentItem = {
        ...targetStudent,
        status_ujian: nextStatusForActiveExam,
        live_telemetry: targetStudent.live_telemetry
          ? {
              ...targetStudent.live_telemetry,
              tab_violations: 0,
              inspect_attempts: 0,
              devtools_open: false,
              last_action: 'KUNCI DIBUKA PENGAWAS (Melanjutkan Ujian)',
              last_active_at: new Date().toISOString(),
            }
          : undefined,
      };

      setActiveStudent((prev) => (prev ? updatedStudentObj : null));
      setLoggedInAccount((prev) =>
        prev && Number(prev.id) === Number(targetStudent.id)
          ? updatedStudentObj
          : prev
      );
      saveLoggedInStudentAccount(updatedStudentObj);

      if (activeExam) {
        saveActiveStudentSession({
          student: updatedStudentObj,
          exam: activeExam,
          questions: examQuestions,
        });
        saveLocalProgress(targetStudent.token_ujian, {
          studentId: targetStudent.id,
          nama: targetStudent.nama,
          kelas: targetStudent.kelas,
          token_ujian: targetStudent.token_ujian,
          examId: activeExam.id,
          assignedPackageCode:
            targetStudent.kode_soal || activeExam.kode_paket || 'PAKET-A',
          questionOrderIds: examQuestions.map((q) => Number(q.id)),
          preparedQuestions: examQuestions,
          answers,
          currentIndex,
          remainingSeconds,
          tabViolations: 0,
          inspectAttempts: 0,
          logs: nextLogs,
          lastSavedAt: new Date().toISOString(),
        });
      }

      onExamCompleted();
    },
    [
      activeExam,
      examQuestions,
      answers,
      currentIndex,
      remainingSeconds,
      activityLogs,
      onExamCompleted,
    ]
  );

  const handleCheckStudentStatusManual = useCallback(async () => {
    const targetStudent = activeStudent || loggedInAccount;
    if (!targetStudent || submittedSummary) return;

    // Cegah race-condition saat proses penguncian pelanggaran ke-3 masih dikirim ke server Firestore
    if (
      isLockingToServerRef.current ||
      Date.now() - lastBlockedTimestampRef.current < 5000
    ) {
      setIsStudentBlocked(true);
      setShowCheatLockModal(true);
      setUnlockCheckMessage(
        'Sesi ujian Anda baru saja dikunci otomatis karena mencapai batas maksimal 3/3 pelanggaran. Silakan lapor kepada Guru Pengawas untuk membuka kunci.'
      );
      return;
    }

    setIsCheckingUnlockStatus(true);
    setUnlockCheckMessage(null);
    try {
      const freshStatus = await fetchSingleStudentStatusOnce(targetStudent.id);
      if (!freshStatus) {
        setUnlockCheckMessage(
          'Gagal menghubungi server untuk memverifikasi status. Pastikan koneksi internet aktif lalu coba lagi.'
        );
        return;
      }
      const newStatus = (
        freshStatus === 'Diblokir' ||
        freshStatus === 'Sedang Ujian' ||
        freshStatus === 'Selesai' ||
        freshStatus === 'Belum Mulai'
          ? freshStatus
          : 'Belum Mulai'
      ) as StudentItem['status_ujian'];

      if (newStatus === 'Diblokir') {
        setIsStudentBlocked(true);
        setShowCheatLockModal(true);
        setUnlockCheckMessage(
          `Dicek pukul ${new Date().toLocaleTimeString('id-ID')}: Status Anda di server masih "Diblokir". Pastikan Guru Pengawas sudah menekan tombol [Buka Kunci] pada menu Live Monitor / Database Siswa, lalu klik tombol ini kembali.`
        );
      } else if (
        newStatus === 'Sedang Ujian' ||
        (newStatus === 'Belum Mulai' &&
          (isStudentBlocked ||
            targetStudent.status_ujian === 'Diblokir' ||
            Object.keys(answers).length > 0))
      ) {
        // Teacher unlocked the student! Clean all local block caches and preserve 100% of answers & remaining time
        applyLocalUnblockAndContinue(targetStudent, 'Sedang Ujian');
        if (newStatus === 'Belum Mulai' && activeStudent) {
          // Sync status back to 'Sedang Ujian' in Firestore so teacher monitor sees the student is active again
          updateStudentStatusCbt(targetStudent, 'Sedang Ujian').catch(() => {});
        }
      } else if (newStatus === 'Belum Mulai') {
        clearLocalProgress(
          targetStudent.token_ujian,
          activeExam?.id,
          targetStudent.id
        );
        clearActiveStudentSession();
        setActiveStudent(null);
        setIsStudentBlocked(false);
        setShowCheatLockModal(false);
        setSubmittedSummary(null);
        onExamCompleted();
      } else {
        applyLocalUnblockAndContinue(targetStudent, newStatus);
      }
    } finally {
      setIsCheckingUnlockStatus(false);
    }
  }, [
    activeStudent,
    loggedInAccount,
    activeExam,
    answers,
    isStudentBlocked,
    submittedSummary,
    applyLocalUnblockAndContinue,
    onExamCompleted,
  ]);

  // Automatically verify with Firestore server on mount/reload (F5), window focus, or instant 1-doc pulse notification ONLY when localStorage says student is 'Diblokir'
  useEffect(() => {
    const targetId = activeStudent?.id || loggedInAccount?.id;
    const isLocallyBlocked =
      isStudentBlocked ||
      activeStudent?.status_ujian === 'Diblokir' ||
      loggedInAccount?.status_ujian === 'Diblokir';
    if (!targetId || !isLocallyBlocked || submittedSummary) return;

    handleCheckStudentStatusManual();

    // Listen to 1-doc `cbt_sync/live_state` so as soon as Pengawas clicks [Buka Kunci] or [Ujian Ulang],
    // the blocked student screen unlocks in real-time (<300ms) without polling collection reads
    const unsubscribePulse = subscribeToCbtSyncPulse((pulseData) => {
      const eventStr = String(pulseData?.lastEvent || '');
      if (
        eventStr.includes(`[STU:${targetId}]`) ||
        eventStr.includes('[BULK_STU]')
      ) {
        handleCheckStudentStatusManual();
      }
    });

    const onWindowFocusWhileBlocked = () => {
      handleCheckStudentStatusManual();
    };
    window.addEventListener('focus', onWindowFocusWhileBlocked);
    return () => {
      unsubscribePulse();
      window.removeEventListener('focus', onWindowFocusWhileBlocked);
    };
  }, [
    isStudentBlocked,
    activeStudent?.id,
    activeStudent?.status_ujian,
    loggedInAccount?.id,
    loggedInAccount?.status_ujian,
    submittedSummary,
    handleCheckStudentStatusManual,
  ]);

  const getBrowserDeviceSummary = useCallback(() => {
    try {
      const ua = navigator.userAgent || '';
      const browser = ua.includes('Edg/')
        ? 'Edge'
        : ua.includes('Chrome/')
          ? 'Chrome'
          : ua.includes('Firefox/')
            ? 'Firefox'
            : ua.includes('Safari/')
              ? 'Safari'
              : 'Browser';
      const os = ua.includes('Windows')
        ? 'Windows'
        : ua.includes('Android')
          ? 'Android'
          : ua.includes('Mac')
            ? 'macOS'
            : ua.includes('Linux')
              ? 'Linux'
              : 'OS';
      return `${browser} · ${os} (${window.innerWidth}x${window.innerHeight})`;
    } catch {
      return 'Web Browser';
    }
  }, []);

  const triggerViolation = useCallback(
    (
      reason = 'Terdeteksi berpindah tab browser atau keluar dari jendela ujian',
      extraInspectCount = 0,
      devToolsDetected = false,
      forceImmediateBlock = false
    ) => {
      if (!activeStudent || submittedSummary || isStudentBlocked) return;

      const now = Date.now();
      // Grace period after teacher unblocks or exam starts so fullscreen/focus transition never re-blocks the student
      if (!forceImmediateBlock && now < unlockGraceUntilRef.current) return;

      // Debounce rapid duplicate events within 450ms
      if (now - lastViolationTimestampRef.current < 450) return;
      lastViolationTimestampRef.current = now;

      const timeStr = new Date().toLocaleTimeString('id-ID');
      const nextCount = tabViolations + 1;
      const nextInspectCount = inspectAttempts + extraInspectCount;
      const shouldLockBlock =
        forceImmediateBlock || nextCount >= MAX_TAB_VIOLATIONS;

      setTabViolations(nextCount);
      if (extraInspectCount > 0) {
        setInspectAttempts(nextInspectCount);
      }
      if (devToolsDetected) {
        setIsDevToolsOpen(true);
      }
      setLastViolationTime(timeStr);
      setSecurityNotice(
        `[Pelanggaran ${nextCount}/${MAX_TAB_VIOLATIONS}] ${reason}`
      );

      const newLogItem: StudentActivityLog = {
        timestamp: timeStr,
        action: 'violation',
        detail: `[PELANGGARAN #${nextCount}/${MAX_TAB_VIOLATIONS} · Soal No. ${
          currentIndex + 1
        }] ${reason}`,
      };

      const updatedLogs: StudentActivityLog[] = shouldLockBlock
        ? [
            ...activityLogs,
            newLogItem,
            {
              timestamp: timeStr,
              action: 'blocked',
              detail: `[BLOKIR OTOMATIS ${nextCount}/${MAX_TAB_VIOLATIONS}] Batas maksimal ${MAX_TAB_VIOLATIONS} kali pelanggaran tercapai (${reason}). Sesi ujian dikunci otomatis dan wajib dibuka oleh Guru Pengawas.`,
            },
          ]
        : [...activityLogs, newLogItem];

      setActivityLogs(updatedLogs);

      const currentAnsCount = Object.keys(answers).filter(
        (k) => answers[k] && answers[k].length > 0
      ).length;

      // Autosave answers & violation log to localStorage so nothing is lost
      saveLocalProgress(activeStudent.token_ujian, {
        studentId: activeStudent.id,
        nama: activeStudent.nama,
        kelas: activeStudent.kelas,
        token_ujian: activeStudent.token_ujian,
        examId: activeExam ? activeExam.id : 0,
        assignedPackageCode:
          activeStudent.kode_soal || activeExam?.kode_paket || 'PAKET-A',
        questionOrderIds: examQuestions.map((q) => Number(q.id)),
        preparedQuestions: examQuestions,
        answers,
        currentIndex,
        remainingSeconds,
        tabViolations: nextCount,
        inspectAttempts: nextInspectCount,
        logs: updatedLogs,
        lastSavedAt: new Date().toISOString(),
      });

      setShowCheatBanner(true);
      setShowCheatLockModal(true);

      const nextStatus: StudentItem['status_ujian'] = shouldLockBlock
        ? 'Diblokir'
        : 'Sedang Ujian';

      if (shouldLockBlock) {
        isLockingToServerRef.current = true;
        lastBlockedTimestampRef.current = Date.now();
        setIsStudentBlocked(true);
      }

      const updatedStudentObj: StudentItem = {
        ...activeStudent,
        status_ujian: nextStatus,
        live_telemetry: {
          exam_id: activeExam?.id || 0,
          judul_ujian: activeExam?.judul_ujian || 'Ujian CBT',
          kode_paket:
            activeStudent.kode_soal || activeExam?.kode_paket || 'PAKET-A',
          current_question_no: currentIndex + 1,
          answered_count: currentAnsCount,
          total_questions: examQuestions.length,
          remaining_seconds: remainingSeconds,
          is_fullscreen: Boolean(document.fullscreenElement),
          is_focused: false,
          devtools_open: devToolsDetected || isDevToolsOpen,
          tab_violations: nextCount,
          inspect_attempts: nextInspectCount,
          last_action: shouldLockBlock
            ? `DIBLOKIR (${nextCount}/${MAX_TAB_VIOLATIONS}): ${reason} [Soal #${
                currentIndex + 1
              }]`
            : `PERINGATAN (${nextCount}/${MAX_TAB_VIOLATIONS}): ${reason} [Soal #${
                currentIndex + 1
              }]`,
          last_active_at: new Date().toISOString(),
          device_info: getBrowserDeviceSummary(),
          recent_logs: updatedLogs.slice(-15),
        },
      };

      if (activeExam) {
        saveActiveStudentSession({
          student: updatedStudentObj,
          exam: activeExam,
          questions: examQuestions,
        });
      }

      if (shouldLockBlock) {
        updateStudentStatusCbt(updatedStudentObj, 'Diblokir')
          .then(() => {
            onExamCompleted();
          })
          .finally(() => {
            isLockingToServerRef.current = false;
          });
      } else {
        syncStudentLiveTelemetryCbt(
          updatedStudentObj,
          updatedStudentObj.live_telemetry!,
          'Sedang Ujian'
        );
      }

      safeApiJson('/api/exam/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId: activeExam?.id || 0,
          judul_ujian: activeExam?.judul_ujian || 'Ujian CBT',
          participant: {
            student_id: activeStudent.id,
            nama: activeStudent.nama,
            kelas: activeStudent.kelas,
            kode_paket:
              activeStudent.kode_soal || activeExam?.kode_paket || 'PAKET-A',
            status_ujian: nextStatus,
            current_question_no: currentIndex + 1,
            answered_count: currentAnsCount,
            total_questions: examQuestions.length,
            remaining_seconds: remainingSeconds,
            is_fullscreen: Boolean(document.fullscreenElement),
            is_focused: false,
            devtools_open: devToolsDetected || isDevToolsOpen,
            tab_violations: nextCount,
            inspect_attempts: nextInspectCount,
            last_action:
              updatedStudentObj.live_telemetry?.last_action ||
              `[${nextCount}/${MAX_TAB_VIOLATIONS}] ${reason}`,
            last_active_at: new Date().toISOString(),
          },
        }),
      });
    },
    [
      activeStudent,
      activeExam,
      examQuestions,
      answers,
      currentIndex,
      remainingSeconds,
      tabViolations,
      inspectAttempts,
      isDevToolsOpen,
      activityLogs,
      submittedSummary,
      isStudentBlocked,
      onExamCompleted,
      getBrowserDeviceSummary,
    ]
  );

  // Strict Anti-Cheat & Anti-Shortcut Lock: Detect window blur, visibilitychange, fullscreen exit, right-click, ALL keyboard shortcuts, docked DevTools, split-screen, copy/paste
  useEffect(() => {
    if (!activeStudent || submittedSummary) return;

    const recordShortcutOrInspectViolation = (
      violationDetail: string,
      isInspectAttempt = false,
      forceBlockNow = false
    ) => {
      const now = Date.now();
      if (now - lastInspectAttemptRef.current < 450) return;
      lastInspectAttemptRef.current = now;

      triggerViolation(
        violationDetail,
        isInspectAttempt ? 1 : 0,
        isInspectAttempt,
        forceBlockNow
      );
    };

    const handleBlur = () => {
      triggerViolation(
        'Terdeteksi keluar dari fokus jendela ujian (Alt+Tab / Pindah Aplikasi / Jendela Eksternal)'
      );
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        triggerViolation(
          'Terdeteksi berpindah tab browser atau meminimalkan layar ujian'
        );
      }
    };

    const handleFullscreenChange = () => {
      const isFs = !!document.fullscreenElement;
      setIsFullscreen(isFs);
      if (!isFs && !isStudentBlocked) {
        triggerViolation(
          'Terdeteksi keluar dari mode Layar Penuh (Fullscreen) saat ujian berlangsung'
        );
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      recordShortcutOrInspectViolation(
        'Mencoba Klik Kanan (Context Menu / Inspect Element) pada lembar soal',
        true,
        false
      );
    };

    const handleClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const clipType = (e.type || 'copy').toUpperCase();
      recordShortcutOrInspectViolation(
        `Mencoba melakukan aksi ${clipType} (Salin/Tempel teks soal)`,
        false,
        false
      );
    };

    const handleSelectStart = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'))
        return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const rawKey = e.key || '';
      const key = rawKey.toUpperCase();
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const isMacAltCmd = e.metaKey && e.altKey;

      const buildShortcutName = () => {
        const parts: string[] = [];
        if (e.ctrlKey) parts.push('Ctrl');
        if (e.metaKey) parts.push('Cmd/Win');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');
        if (!['CONTROL', 'META', 'ALT', 'SHIFT', 'OS'].includes(key)) {
          parts.push(rawKey.length === 1 ? key : rawKey);
        }
        return parts.join('+') || rawKey;
      };

      // 1. Strict Inspect Element, View Source & DevTools Shortcuts -> Recorded & Counted as Violation
      const isInspectDevToolsShortcut =
        rawKey === 'F12' ||
        (isCtrlOrCmd &&
          e.shiftKey &&
          ['I', 'J', 'C', 'K', 'M', 'E'].includes(key)) ||
        (isMacAltCmd && ['I', 'J', 'C', 'K', 'U'].includes(key)) ||
        (isCtrlOrCmd && key === 'U');

      if (isInspectDevToolsShortcut) {
        e.preventDefault();
        e.stopPropagation();
        const comboLabel = buildShortcutName();
        recordShortcutOrInspectViolation(
          `Menekan pintasan terlarang ${comboLabel} (Inspect Element / Developer Tools / View Source)`,
          true,
          false
        );
        return;
      }

      // 2. Comprehensive Student Shortcut & Tampering Traps (Every single one is blocked, logged in writing, and counted toward the 3x limit!)
      let forbiddenReason: string | null = null;

      if (rawKey === 'PrintScreen' || (isCtrlOrCmd && e.shiftKey && ['S', '3', '4', '5'].includes(key)) || (e.metaKey && e.shiftKey && ['S', '3', '4', '5'].includes(key))) {
        forbiddenReason = `Menekan pintasan ${buildShortcutName()} (Mencoba Tangkap Layar / Screenshot Soal)`;
      } else if (isCtrlOrCmd && e.shiftKey && ['N', 'P', 'T'].includes(key)) {
        forbiddenReason = `Menekan pintasan ${buildShortcutName()} (Mencoba Membuka Jendela Samaran / Incognito / Tab Baru)`;
      } else if (isCtrlOrCmd && ['T', 'N', 'W', 'F4'].includes(key)) {
        forbiddenReason = `Menekan pintasan ${buildShortcutName()} (Mencoba Membuka / Menutup Tab atau Jendela Browser)`;
      } else if (isCtrlOrCmd && ['C', 'V', 'X', 'A'].includes(key)) {
        forbiddenReason = `Menekan pintasan ${buildShortcutName()} (Mencoba Copy / Paste / Cut / Blok Teks Soal)`;
      } else if (isCtrlOrCmd && ['F', 'G'].includes(key) || rawKey === 'F3') {
        forbiddenReason = `Menekan pintasan ${buildShortcutName()} (Mencoba Fitur Pencarian Kata / Find in Page)`;
      } else if (isCtrlOrCmd && ['P', 'S', 'O', 'H', 'J', 'L', 'R'].includes(key) || rawKey === 'F5') {
        forbiddenReason = `Menekan pintasan ${buildShortcutName()} (Mencoba Simpan / Cetak / Riwayat / Muat Ulang Browser)`;
      } else if (
        (e.altKey && ['TAB', 'F4', 'ESCAPE', 'SPACE', 'ARROWLEFT', 'ARROWRIGHT', 'HOME', 'D'].includes(key)) ||
        rawKey === 'Meta' ||
        rawKey === 'OS' ||
        rawKey === 'ContextMenu'
      ) {
        forbiddenReason = `Menekan tombol sistem ${buildShortcutName()} (Mencoba Pindah Aplikasi / Menu Sistem OS)`;
      } else if (rawKey === 'Escape' || rawKey === 'F11') {
        forbiddenReason = `Menekan tombol ${buildShortcutName()} (Mencoba Keluar dari Mode Layar Penuh Ujian)`;
      }

      if (forbiddenReason) {
        e.preventDefault();
        e.stopPropagation();
        recordShortcutOrInspectViolation(forbiddenReason, false, false);
      }
    };

    // Sensitive Active Polling: Check sustained window focus loss (4s interval) AND Docked DevTools panel every 1000ms
    const focusCheckInterval = setInterval(() => {
      if (isStudentBlocked) return;

      if (!document.hasFocus() || document.visibilityState === 'hidden') {
        if (Date.now() - lastViolationTimestampRef.current >= 4000) {
          triggerViolation(
            'Terdeteksi tetap berada di luar jendela ujian (Membuka aplikasi lain / Taskbar / Layar ganda)'
          );
        }
        return;
      }

      // Detect if student opened Docked DevTools panel (Inspect Element side/bottom panel)
      const baseGap = baselineWindowGapRef.current || { wGap: 24, hGap: 110 };
      const currentWGap = Math.max(0, window.outerWidth - window.innerWidth);
      const currentHGap = Math.max(0, window.outerHeight - window.innerHeight);
      const dockedSideDevTools = currentWGap - baseGap.wGap > 180;
      const dockedBottomDevTools = currentHGap - baseGap.hGap > 180;

      if (dockedSideDevTools || dockedBottomDevTools) {
        setIsDevToolsOpen(true);
        recordShortcutOrInspectViolation(
          'Membuka Panel Inspect Element / Developer Tools Browser (Docked Panel)',
          true,
          false
        );
      } else if (isDevToolsOpen) {
        setIsDevToolsOpen(false);
      }
    }, 1000);

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Synchronously flush all answers to localStorage before any refresh/tab close
      if (activeStudent && activeExam) {
        try {
          saveLocalProgress(activeStudent.token_ujian, {
            studentId: activeStudent.id,
            nama: activeStudent.nama,
            kelas: activeStudent.kelas,
            token_ujian: activeStudent.token_ujian,
            examId: activeExam.id,
            assignedPackageCode:
              activeStudent.kode_soal || activeExam.kode_paket || 'PAKET-A',
            questionOrderIds: examQuestions.map((q) => Number(q.id)),
            preparedQuestions: examQuestions,
            answers,
            currentIndex,
            remainingSeconds,
            tabViolations,
            inspectAttempts,
            logs: activityLogs,
            lastSavedAt: new Date().toISOString(),
          });
          saveActiveStudentSession({
            student: activeStudent,
            exam: activeExam,
            questions: examQuestions,
          });
        } catch {}
      }
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('selectstart', handleSelectStart);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('copy', handleClipboard);
    document.addEventListener('cut', handleClipboard);
    document.addEventListener('paste', handleClipboard);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(focusCheckInterval);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('selectstart', handleSelectStart);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('copy', handleClipboard);
      document.removeEventListener('cut', handleClipboard);
      document.removeEventListener('paste', handleClipboard);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [
    activeStudent,
    activeExam,
    examQuestions,
    answers,
    currentIndex,
    remainingSeconds,
    tabViolations,
    inspectAttempts,
    isDevToolsOpen,
    activityLogs,
    isStudentBlocked,
    submittedSummary,
    triggerViolation,
    getBrowserDeviceSummary,
  ]);

  // Live Telemetry Heartbeat & Question Navigation Broadcaster (syncs to Admin screen in real time)
  const latestTelemetryStateRef = useRef({
    currentIndex,
    answers,
    remainingSeconds,
    isFullscreen,
    isDevToolsOpen,
    tabViolations,
    inspectAttempts,
    activityLogs,
    isStudentBlocked,
  });

  useEffect(() => {
    latestTelemetryStateRef.current = {
      currentIndex,
      answers,
      remainingSeconds,
      isFullscreen,
      isDevToolsOpen,
      tabViolations,
      inspectAttempts,
      activityLogs,
      isStudentBlocked,
    };
  }, [
    currentIndex,
    answers,
    remainingSeconds,
    isFullscreen,
    isDevToolsOpen,
    tabViolations,
    inspectAttempts,
    activityLogs,
    isStudentBlocked,
  ]);

  // Track whether there are new answer changes since the last 5-minute periodic auto-save
  const hasUnsavedAnswerChangesRef = useRef<boolean>(false);

  // Periodic 5-minute (300,000 ms) auto-save to Firestore as server backup if student switches devices.
  // Only writes to Firestore if there are new answer changes (hasUnsavedAnswerChangesRef.current === true).
  useEffect(() => {
    if (!activeStudent || !activeExam || submittedSummary) return;

    const FIVE_MINUTES_MS = 5 * 60 * 1000;
    const autoSaveInterval = window.setInterval(() => {
      if (!hasUnsavedAnswerChangesRef.current) {
        return;
      }
      const stRef = latestTelemetryStateRef.current;
      hasUnsavedAnswerChangesRef.current = false;

      autoSaveStudentAnswersToFirestoreCbt({
        student: activeStudent,
        exam: activeExam,
        answers: stRef.answers,
        currentIndex: stRef.currentIndex,
        totalQuestions: examQuestions.length,
        remainingSeconds: stRef.remainingSeconds,
        tabViolations: stRef.tabViolations,
        inspectAttempts: stRef.inspectAttempts,
      });
    }, FIVE_MINUTES_MS);

    return () => window.clearInterval(autoSaveInterval);
  }, [activeStudent, activeExam, examQuestions.length, submittedSummary]);

  // Minimum working time calculation (25 minutes minimum before a student is allowed to submit)
  const totalExamSeconds = useMemo(() => {
    return Math.max(1, Number(activeExam?.durasi_menit || 60)) * 60;
  }, [activeExam?.durasi_menit]);

  const minRequiredSubmitSeconds = useMemo(() => {
    return Math.min(MIN_EXAM_SUBMIT_MINUTES * 60, totalExamSeconds);
  }, [totalExamSeconds]);

  const elapsedExamSeconds = useMemo(() => {
    return Math.max(0, totalExamSeconds - remainingSeconds);
  }, [totalExamSeconds, remainingSeconds]);

  const remainingMinSubmitLockSeconds = useMemo(() => {
    return Math.max(0, minRequiredSubmitSeconds - elapsedExamSeconds);
  }, [minRequiredSubmitSeconds, elapsedExamSeconds]);

  const isSubmitLockedByMinDuration =
    remainingSeconds > 1 && remainingMinSubmitLockSeconds > 0;

  const handleRequestOpenSubmitModal = useCallback(() => {
    if (isStudentBlocked) return;
    if (isSubmitLockedByMinDuration) {
      const waitMins = Math.ceil(remainingMinSubmitLockSeconds / 60);
      const elapsedMins = Math.floor(elapsedExamSeconds / 60);
      const msg = `Batas Waktu Minimal Pengerjaan (${MIN_EXAM_SUBMIT_MINUTES} Menit): Anda baru mengerjakan selama ${elapsedMins} menit. Silakan periksa kembali jawaban Anda dan tunggu ${waitMins} menit lagi sebelum mengumpulkan.`;
      setSecurityNotice(msg);
      setActivityLogs((prev) => [
        ...prev,
        {
          timestamp: new Date().toLocaleTimeString('id-ID'),
          action: 'navigate',
          detail: `Mencoba mengumpulkan ujian sebelum batas waktu minimal ${MIN_EXAM_SUBMIT_MINUTES} menit (baru berjalan ${elapsedMins} menit).`,
        },
      ]);
    }
    setConfirmSubmitModal(true);
  }, [
    isStudentBlocked,
    isSubmitLockedByMinDuration,
    remainingMinSubmitLockSeconds,
    elapsedExamSeconds,
  ]);

  const handleSubmitExam = useCallback(
    async (forceByTimeout = false) => {
      if (
        !activeStudent ||
        !activeExam ||
        isSubmitting ||
        (isStudentBlocked && !forceByTimeout)
      )
        return;

      if (!forceByTimeout && remainingSeconds > 1 && remainingMinSubmitLockSeconds > 0) {
        const waitMins = Math.ceil(remainingMinSubmitLockSeconds / 60);
        setSecurityNotice(
          `Pengumpulan Dikunci: Wajib mengerjakan minimal ${MIN_EXAM_SUBMIT_MINUTES} menit (Tersisa ${waitMins} menit lagi sebelum tombol pengumpulan aktif).`
        );
        return;
      }

      // Cek apakah siswa sudah menjawab minimal 1 soal (Cegah submit kosong & data dumi AI kecuali waktu habis otomatis)
      const currentAnsweredCount = Object.keys(answers).filter(
        (k) => answers[k] && answers[k].length > 0
      ).length;

      if (!forceByTimeout && currentAnsweredCount === 0) {
        setSecurityNotice(
          'Peringatan: Anda belum menjawab satu soal pun. Silakan isi jawaban terlebih dahulu sebelum mengumpulkan!'
        );
        setConfirmSubmitModal(false);
        return;
      }

      setIsSubmitting(true);
      setConfirmSubmitModal(false);

      try {
        const outcome = await submitStudentExamCbt({
          student: activeStudent,
          exam: activeExam,
          questions: examQuestions,
          jawabanSiswa: answers,
          pelanggaranTab: tabViolations,
          forceByTimeout,
        });
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }

        // Clear temporary in-progress localStorage data upon final submission
        hasUnsavedAnswerChangesRef.current = false;
        clearLocalProgress(
          activeStudent.token_ujian,
          activeExam.id,
          activeStudent.id
        );
        clearLocalStudentAnswers(activeExam.id, activeStudent.id);
        clearActiveStudentSession();

        const finalLogs: StudentActivityLog[] = [
          ...activityLogs,
          {
            timestamp: new Date().toLocaleTimeString('id-ID'),
            action: 'submit',
            detail: forceByTimeout
              ? `Waktu ujian habis / ditinggalkan — Ujian otomatis diselesaikan sistem dengan skor ${outcome.skor}/100 (Terjawab: ${currentAnsweredCount}/${examQuestions.length}, Durasi: ${Math.floor(
                  elapsedExamSeconds / 60
                )} menit).`
              : `Ujian berhasil dikumpulkan dengan skor ${outcome.skor}/100 (Durasi pengerjaan: ${Math.floor(
                  elapsedExamSeconds / 60
                )} menit, Pelanggaran: ${tabViolations}x).`,
          },
        ];

        // Save complete receipt to student's history (with canonical Bank Soal option keys)
        const finalReceipt: LocalExamReceipt = {
          resultId: outcome.resultId,
          studentId: activeStudent.id,
          studentNama: activeStudent.nama,
          studentKelas: activeStudent.kelas,
          tokenUjian: activeStudent.token_ujian,
          examId: activeExam.id,
          examJudul: activeExam.judul_ujian,
          skor: outcome.skor,
          kategori: outcome.kategori,
          rawEarned: outcome.rawEarned,
          rawMax: outcome.rawMax,
          answeredCount: currentAnsweredCount,
          totalQuestions: examQuestions.length,
          pelanggaranTab: tabViolations,
          jawabanSiswa: outcome.canonicalAnswers || answers,
          analisisAi: outcome.aiAnalysis || undefined,
          logs: finalLogs,
          submittedAt: new Date().toISOString(),
        };
        saveLocalReceipt(finalReceipt);

        const finishedStudentState: StudentItem = {
          ...activeStudent,
          status_ujian: 'Selesai',
        };
        setActiveStudent(finishedStudentState);
        if (loggedInAccount && Number(loggedInAccount.id) === Number(activeStudent.id)) {
          const updatedAccount: StudentItem = {
            ...loggedInAccount,
            status_ujian: 'Selesai',
          };
          setLoggedInAccount(updatedAccount);
          saveLoggedInStudentAccount(updatedAccount);
        }

        onExamCompleted();
        setRaguRaguIds({});
        setIsMobileQuestionSheetOpen(false);
        setSubmittedSummary({
          resultId: outcome.resultId,
          skor: outcome.skor,
          kategori: outcome.kategori,
          rawEarned: outcome.rawEarned,
          rawMax: outcome.rawMax,
          aiResult: outcome.aiAnalysis || null,
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      activeStudent,
      activeExam,
      answers,
      tabViolations,
      activityLogs,
      isSubmitting,
      isStudentBlocked,
      examQuestions,
      onExamCompleted,
      remainingSeconds,
      remainingMinSubmitLockSeconds,
      elapsedExamSeconds,
      loggedInAccount,
    ]
  );

  // Countdown Timer Effect (Berbasis Wall-Clock Date.now() agar tetap akurat & otomatis submit walau tab/komputer ditinggalkan idle)
  useEffect(() => {
    if (!activeStudent || submittedSummary) return;

    let lastTickMs = Date.now();
    let hasTriggeredAutoSubmit = false;

    const tickWallClock = () => {
      const now = Date.now();
      const elapsedSec = Math.max(1, Math.round((now - lastTickMs) / 1000));
      lastTickMs = now;

      setRemainingSeconds((prev) => {
        if (prev <= elapsedSec) {
          if (!hasTriggeredAutoSubmit) {
            hasTriggeredAutoSubmit = true;
            setTimeout(() => {
              handleSubmitExam(true);
            }, 0);
          }
          return 0;
        }
        return prev - elapsedSec;
      });
    };

    const timer = setInterval(tickWallClock, 1000);

    const handleWakeOrVisibility = () => {
      if (Date.now() - lastTickMs >= 1000) {
        tickWallClock();
      }
    };

    window.addEventListener('focus', handleWakeOrVisibility);
    document.addEventListener('visibilitychange', handleWakeOrVisibility);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleWakeOrVisibility);
      document.removeEventListener('visibilitychange', handleWakeOrVisibility);
    };
  }, [activeStudent, submittedSummary, handleSubmitExam]);

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(remSecs).padStart(2, '0')}`;
  };

  // Option selection handler for PG Biasa (Radio) and PG Kompleks (Checkbox) with autosave
  const handleSelectOption = (
    questionId: number,
    optionKey: string,
    tipeSoal: string
  ) => {
    if (isStudentBlocked || !activeStudent || !activeExam) return;
    const qKey = String(questionId);
    const isKompleks = tipeSoal.toLowerCase().includes('kompleks');

    let nextAnswersMap: Record<string, string[]> = {};
    setAnswers((prev) => {
      const currentSelected = prev[qKey] || [];
      let nextSelected: string[];
      if (!isKompleks) {
        nextSelected = [optionKey];
      } else {
        const exists = currentSelected.includes(optionKey);
        nextSelected = exists
          ? currentSelected.filter((k) => k !== optionKey)
          : [...currentSelected, optionKey].sort();
      }
      nextAnswersMap = { ...prev, [qKey]: nextSelected };

      // Immediately autosave progress (Siswa tinggal melanjutkan!)
      saveLocalProgress(activeStudent.token_ujian, {
        studentId: activeStudent.id,
        nama: activeStudent.nama,
        kelas: activeStudent.kelas,
        token_ujian: activeStudent.token_ujian,
        examId: activeExam.id,
        assignedPackageCode:
          activeStudent.kode_soal || activeExam.kode_paket || 'PAKET-A',
        questionOrderIds: examQuestions.map((q) => Number(q.id)),
        preparedQuestions: examQuestions,
        answers: nextAnswersMap,
        currentIndex,
        remainingSeconds,
        tabViolations,
        inspectAttempts,
        logs: activityLogs,
        lastSavedAt: new Date().toISOString(),
      });

      return nextAnswersMap;
    });

    // Save immediately to localStorage (cbt_jawaban_${ujianId}_${userId}) without sending any Firestore request
    hasUnsavedAnswerChangesRef.current = true;
    saveLocalStudentAnswers(activeExam.id, activeStudent.id, {
      examId: activeExam.id,
      studentId: activeStudent.id,
      nama: activeStudent.nama,
      kelas: activeStudent.kelas,
      token_ujian: activeStudent.token_ujian,
      answers: nextAnswersMap,
      currentIndex,
      remainingSeconds,
      tabViolations,
      inspectAttempts,
      assignedPackageCode:
        activeStudent.kode_soal || activeExam.kode_paket || 'PAKET-A',
      questionOrderIds: examQuestions.map((q) => Number(q.id)),
      updatedAt: new Date().toISOString(),
    });

    const timeStr = new Date().toLocaleTimeString('id-ID');
    const newAnswerLog: StudentActivityLog = {
      timestamp: timeStr,
      action: 'answer',
      detail: `Menjawab Soal #${currentIndex + 1} (${optionKey}) — Tersimpan instan di memori lokal`,
    };
    const nextLogs = [...activityLogs.slice(-49), newAnswerLog];
    setActivityLogs(nextLogs);
  };

  const handleRequestInstantAiEvaluation = async () => {
    if (!activeStudent || !submittedSummary || submittedSummary.rawEarned === 0) return;
    const currentAnsweredCount = Object.keys(answers).filter(
      (k) => answers[k] && answers[k].length > 0
    ).length;
    if (currentAnsweredCount === 0) return;

    setIsGeneratingStudentAi(true);
    try {
      const aiData = await generateAiAnalysisCbt({
        resultId: submittedSummary.resultId || undefined,
        nama_siswa: activeStudent.nama,
        questions: examQuestions,
        jawaban_siswa: answers,
        student: activeStudent,
        exam: activeExam || undefined,
      });
      setSubmittedSummary((prev) =>
        prev ? { ...prev, aiResult: aiData } : null
      );
      onExamCompleted();
    } catch (error) {
      console.error('Error requesting AI evaluation:', error);
    } finally {
      setIsGeneratingStudentAi(false);
    }
  };

  // 0. RENDER AUTO-CLOSED DUPLICATE TAB SCREEN (WHEN EXAM STARTS IN PRIMARY TAB)
  if (isClosedByOtherExamTab) {
    return (
      <div className="min-h-[80vh] max-w-3xl mx-auto w-full py-12 px-4 sm:px-6 flex items-center justify-center select-none">
        <div className="bg-slate-900 text-white border-2 border-red-500/80 rounded-2xl p-8 shadow-xl text-center space-y-4 w-full">
          <div className="w-14 h-14 rounded-2xl bg-red-500/20 border border-red-400/40 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7 text-red-400" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-red-500/20 border border-red-400/30 text-red-300 text-xs font-bold uppercase tracking-wider">
            Isolasi Sesi Ujian CBT Aktif · Tab Lain Ditutup Otomatis
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Tab Ini Telah Ditutup Otomatis Karena Anda Sedang Memulai Ujian
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl mx-auto">
            Demi kejujuran akademik dan keamanan ujian, sistem otomatis menutup dan menonaktifkan seluruh tab lain saat lembar soal dibuka. Silakan lanjutkan pengerjaan ujian Anda pada <strong>jendela/tab ujian utama yang sedang berada dalam Mode Layar Penuh (Fullscreen)</strong>.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                try {
                  window.close();
                } catch {}
                setIsClosedByOtherExamTab(false);
              }}
              className="px-5 py-2.5 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
            >
              Tutup Tab Ini / Kembali ke Jendela Aktif
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 1. RENDER COMPLETED EXAM SUMMARY SCREEN
  if (activeStudent && submittedSummary) {
    const completedMapel = getEffectiveMataPelajaran(activeExam);
    const completedPkg =
      activeStudent.kode_soal || activeExam?.kode_paket || 'PAKET-A';
    const isPembahasanReleased = canStudentAccessExamPembahasan(
      activeExam,
      true
    );
    const isNilaiReleased = activeExam?.tampilkan_nilai !== false;
    const lockInfo = getStudentPembahasanLockInfo(activeExam);
    const answeredTotal = Object.keys(answers).filter(
      (k) => answers[k] && answers[k].length > 0
    ).length;

    return (
      <div className="min-h-[calc(100vh-56px)] bg-slate-100 py-8 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3 pb-6 border-b border-slate-200">
              <div className="w-14 h-14 rounded-full bg-emerald-700 text-white flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <StatusChip variant="success" icon={<Check className="w-3.5 h-3.5" />}>
                Ujian selesai
              </StatusChip>
              <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
                Terima kasih telah menyelesaikan ujian
              </h1>
              <p className="text-sm text-slate-600 max-w-lg">
                Jawaban Anda untuk <strong>{activeExam?.judul_ujian}</strong> ({completedMapel} · Paket{' '}
                <span className="font-mono">{completedPkg}</span>) telah tercatat dengan aman.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Peserta</div>
                <div className="font-semibold text-slate-900 mt-1 truncate">
                  {activeStudent.nama}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Kelas {activeStudent.kelas}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Soal Terjawab</div>
                <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {answeredTotal} / {examQuestions.length}
                </div>
                <div className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                  Pelanggaran: {tabViolations} kali
                </div>
              </div>

              {isNilaiReleased ? (
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-xs font-medium text-blue-700">Nilai Akhir</div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {submittedSummary.skor}
                    <span className="text-sm font-normal text-slate-500">/100</span>
                  </div>
                  <div className="text-xs font-medium text-emerald-700 mt-0.5">
                    {submittedSummary.kategori}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Status Nilai</div>
                  <div className="font-semibold text-slate-900 mt-1">
                    Menunggu Rilis Guru
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Akan tampil di menu Nilai Saya
                  </div>
                </div>
              )}
            </div>

            {!isPembahasanReleased && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-slate-900">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">{lockInfo.headline}</div>
                  <p className="text-slate-700 mt-0.5 leading-relaxed">
                    {lockInfo.description}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isNilaiReleased && (
                <button
                  type="button"
                  onClick={() =>
                    downloadSingleStudentResultPdf({
                      student: activeStudent,
                      exam: activeExam,
                      score: submittedSummary.skor,
                      kategori: submittedSummary.kategori,
                      answeredCount: answeredTotal,
                      totalQuestions: examQuestions.length,
                      tabViolations,
                      aiAnalysis: submittedSummary.aiResult,
                      questions: isPembahasanReleased ? examQuestions : [],
                      studentAnswers: answers,
                      includeQuestionDetails: isPembahasanReleased,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {isPembahasanReleased
                      ? 'Unduh Nilai & Pembahasan (.PDF)'
                      : 'Unduh Bukti Selesai (.PDF)'}
                  </span>
                </button>
              )}

              {isNilaiReleased &&
                !submittedSummary.aiResult &&
                submittedSummary.rawEarned > 0 && (
                  <button
                    type="button"
                    onClick={handleRequestInstantAiEvaluation}
                    disabled={isGeneratingStudentAi}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {isGeneratingStudentAi
                      ? 'Menyusun Evaluasi...'
                      : 'Lihat Evaluasi Capaian'}
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  setActiveStudent(null);
                  setSubmittedSummary(null);
                  setAccountDashboardMenu('hasil');
                  setNamaInput('');
                  setTokenInput('');
                }}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Kembali ke Dashboard Siswa</span>
              </button>
            </div>

            {submittedSummary.aiResult && (
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-blue-700" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Evaluasi Kompetensi (LOTS &amp; HOTS)
                  </h2>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {submittedSummary.aiResult.evaluasi_hots}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                      Kekuatan Materi
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700 list-disc list-inside">
                      {submittedSummary.aiResult.analisis_kompetensi.kekuatan.map(
                        (item, i) => (
                          <li key={i}>{item}</li>
                        )
                      )}
                    </ul>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                      Perlu Diperkuat
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700 list-disc list-inside">
                      {submittedSummary.aiResult.analisis_kompetensi.kelemahan.map(
                        (item, i) => (
                          <li key={i}>{item}</li>
                        )
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. RENDER STUDENT ACCOUNT DASHBOARD (IF LOGGED IN TO ACCOUNT & NOT IN ACTIVE EXAM WORKSHEET)
  if (!activeStudent && loggedInAccount) {
    return (
      <StudentAccountDashboard
        student={loggedInAccount}
        allStudents={students}
        exams={exams}
        questions={questions}
        results={results}
        initialMenu={accountDashboardMenu}
        hasSavedProgressForExam={(examId: number) => {
          const saved = getLocalProgress(
            String(loggedInAccount.token_ujian || '').toUpperCase().trim(),
            examId
          );
          const count = Object.keys(saved?.answers || {}).filter(
            (k) => saved?.answers[k] && saved.answers[k].length > 0
          ).length;
          return {
            hasProgress: count > 0,
            answeredCount: count,
          };
        }}
        onStartExamWithSessionToken={handleStartExamFromDashboard}
        onStudentUpdated={(updated) => {
          setLoggedInAccount(updated);
          saveLoggedInStudentAccount(updated);
          onExamCompleted();
        }}
        onRefreshData={onRefreshData || onExamCompleted}
        onLogout={() => {
          clearLoggedInStudentAccount();
          clearActiveStudentSession();
          setLoggedInAccount(null);
          setActiveStudent(null);
          setSubmittedSummary(null);
          setTokenInput('');
          setLoginError(null);
        }}
      />
    );
  }

  // 2B. RENDER DEDICATED STUDENT LOGIN PORTAL (LOGIN AKUN SISWA)
  if (!activeStudent) {
    const step1Done = Boolean(selectedKelas);
    const step2Done = Boolean(selectedKelas && selectedStudentObj);
    const step3Done = Boolean(step2Done && tokenInput.trim().length >= 4);

    // Check if there is saved unsubmitted progress in localStorage for current student
    const activeSavedProgress =
      step2Done && selectedStudentObj
        ? getLocalProgress(
            selectedStudentObj.token_ujian.toUpperCase().trim(),
            selectedExamId ? Number(selectedExamId) : undefined
          )
        : null;

    return (
      <div className="min-h-[calc(100vh-56px)] bg-slate-100 py-8 px-4 sm:px-6 flex items-center justify-center">
        <div className="max-w-5xl w-full bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Navy Panel */}
          <div className="lg:col-span-5 bg-[#0F2A52] text-white p-6 sm:p-8 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <span className="text-lg font-semibold tracking-tight text-white">
                  EduAssess CBT
                </span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                Sistem ujian berbasis komputer dengan penyimpanan jawaban otomatis dan pengawasan sesi.
              </p>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Petunjuk Sebelum Masuk
              </div>
              <ol className="space-y-2.5 text-sm text-slate-100">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-md bg-blue-700 text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>Siapkan kartu token atau kata sandi akun ujian Anda.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-md bg-blue-700 text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>Pastikan baterai perangkat dan koneksi internet stabil.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-md bg-blue-700 text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>Jangan menutup atau berpindah tab selama ujian berlangsung.</span>
                </li>
              </ol>
            </div>
          </div>

          {/* Right White Login Form Card */}
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-slate-900">Masuk Ujian</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Pilih kelas dan nama Anda, lalu masukkan token atau kata sandi login.
                </p>
              </div>

              {activeSavedProgress &&
                Object.keys(activeSavedProgress.answers || {}).length > 0 && (
                  <div className="p-3.5 rounded-lg bg-emerald-700 text-white text-xs flex items-start gap-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Ditemukan{' '}
                      <strong>
                        {Object.keys(activeSavedProgress.answers).length} jawaban tersimpan
                      </strong>{' '}
                      dari sesi sebelumnya. Setelah masuk, Anda dapat langsung melanjutkan.
                    </span>
                  </div>
                )}

              <form onSubmit={handleAccountLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="student-class-select"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Kelas
                  </label>
                  <select
                    id="student-class-select"
                    value={selectedKelas}
                    onChange={(e) => handleSelectKelas(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 cursor-pointer"
                  >
                    <option value="">-- Pilih Kelas Anda --</option>
                    {classOptions.map((cls) => (
                      <option key={cls.kelas} value={cls.kelas}>
                        {cls.kelas} ({cls.studentCount} Siswa)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="student-name-select"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Nama Peserta
                  </label>
                  {students.length > 0 ? (
                    <select
                      id="student-name-select"
                      value={selectedStudentId}
                      disabled={!step1Done}
                      onChange={(e) => handleSelectStudent(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <option value="">
                        {step1Done
                          ? `-- Pilih Nama (${studentsInSelectedClass.length} Siswa) --`
                          : '-- Pilih kelas terlebih dahulu --'}
                      </option>
                      {studentsInSelectedClass.map((st, idx) => {
                        const statusTag =
                          st.status_ujian === 'Selesai'
                            ? ' (Selesai)'
                            : st.status_ujian === 'Diblokir'
                              ? ' (Diblokir)'
                              : st.status_ujian === 'Sedang Ujian'
                                ? ' (Sedang Ujian)'
                                : '';
                        return (
                          <option key={st.id} value={String(st.id)}>
                            {idx + 1}. {st.nama}
                            {statusTag}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <input
                      id="student-name-input"
                      type="text"
                      value={namaInput}
                      onChange={(e) => setNamaInput(e.target.value)}
                      placeholder="Masukkan nama lengkap"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  )}
                </div>

                {selectedStudentObj && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {selectedStudentObj.nama}
                      </span>
                      <span>· {selectedStudentObj.kelas}</span>
                      {studentProportionalAllocation && (
                        <StatusChip variant="info" icon={<Shuffle className="w-3 h-3" />}>
                          {studentProportionalAllocation.packageCode}
                        </StatusChip>
                      )}
                    </div>
                    <StatusChip
                      variant={
                        selectedStudentObj.status_ujian === 'Diblokir'
                          ? 'danger'
                          : selectedStudentObj.status_ujian === 'Selesai'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {selectedStudentObj.status_ujian || 'Belum Mulai'}
                    </StatusChip>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="student-token-input"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Token / Kata Sandi Akun
                  </label>
                  <input
                    ref={tokenInputRef}
                    id="student-token-input"
                    type="text"
                    maxLength={32}
                    disabled={students.length > 0 && !step2Done}
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={
                      students.length > 0 && !step2Done
                        ? 'Pilih kelas dan nama dahulu'
                        : 'MASUKKAN TOKEN ATAU PASSWORD'
                    }
                    className="w-full min-h-[44px] px-4 py-2.5 text-lg font-mono tracking-wider uppercase bg-white border border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:cursor-not-allowed"
                  />
                </div>

                {loginError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                    <div>
                      <div className="font-semibold">Tidak dapat masuk</div>
                      <div className="mt-0.5">{loginError}</div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    isLoggingIn ||
                    (students.length > 0 && (!step1Done || !step2Done || !step3Done))
                  }
                  className="w-full min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isLoggingIn ? 'Memverifikasi...' : 'Masuk'}</span>
                </button>
              </form>
            </div>

            <div className="pt-4 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
              <span>Token sesi ujian diberikan guru saat ujian dimulai.</span>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="min-h-[40px] inline-flex items-center text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline cursor-pointer"
              >
                Masuk sebagai guru →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. RENDER ACTIVE EXAM INTERFACE
  const currentQuestion = examQuestions[currentIndex];
  const currentQId = currentQuestion ? String(currentQuestion.id) : '';
  const selectedOptions = answers[currentQId] || [];
  const isKompleks =
    currentQuestion?.tipe_soal.toLowerCase().includes('kompleks') || false;
  const answeredCount = Object.keys(answers).filter(
    (k) => answers[k] && answers[k].length > 0
  ).length;
  const isCurrentFlagged = Boolean(currentQId && raguRaguIds[currentQId]);
  const flaggedQuestionsList = examQuestions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => Boolean(raguRaguIds[String(q.id)]));
  const unansweredQuestionsList = examQuestions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => {
      const a = answers[String(q.id)];
      return !a || a.length === 0;
    });

  const activeMataPelajaran = getEffectiveMataPelajaran(activeExam);
  const currentWacana = currentQuestion?.data_opsi?.wacana || '';
  const hasRichStimulus = Boolean(
    currentWacana &&
      (currentWacana.length > 120 ||
        /<table|<img|\[IMG:/i.test(currentWacana))
  );

  const stemSizeClass =
    fontScale === 'xlarge'
      ? 'text-[22px] leading-[1.7]'
      : fontScale === 'large'
        ? 'text-[19px] leading-[1.7]'
        : fontScale === 'compact'
          ? 'text-[15px] leading-[1.7]'
          : 'text-[17px] leading-[1.7]';

  const stimulusSizeClass =
    fontScale === 'xlarge'
      ? 'text-lg leading-[1.7]'
      : fontScale === 'large'
        ? 'text-[17px] leading-[1.7]'
        : fontScale === 'compact'
          ? 'text-sm leading-[1.7]'
          : 'text-base leading-[1.7]';

  const optionSizeClass =
    fontScale === 'xlarge'
      ? 'text-lg leading-relaxed'
      : fontScale === 'large'
        ? 'text-[17px] leading-relaxed'
        : fontScale === 'compact'
          ? 'text-[15px] leading-relaxed'
          : 'text-base leading-relaxed';

  const renderQuestionNumberGridContent = (onPick?: () => void) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Nomor Soal</h2>
        <span className="text-xs font-mono tabular-nums text-slate-600">
          {answeredCount}/{examQuestions.length} dijawab
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {examQuestions.map((q, idx) => {
          const qAns = answers[String(q.id)] || [];
          const isAnswered = qAns.length > 0;
          const isFlagged = Boolean(raguRaguIds[String(q.id)]);
          return (
            <QuestionNumberButton
              key={q.id}
              number={idx + 1}
              isCurrent={idx === currentIndex}
              isAnswered={isAnswered}
              isFlagged={isFlagged}
              disabled={isStudentBlocked}
              onClick={() => {
                setCurrentIndex(idx);
                onPick?.();
              }}
            />
          );
        })}
      </div>

      <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs text-slate-700">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <Check className="w-3 h-3" />
          </span>
          <span>Terjawab ({answeredCount})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
            <Flag className="w-3 h-3" />
          </span>
          <span>Ragu-ragu ({flaggedQuestionsList.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded bg-white border border-slate-300 shrink-0" />
          <span>Kosong ({unansweredQuestionsList.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded bg-white border border-slate-400 ring-2 ring-[#0F2A52] shrink-0" />
          <span>Soal aktif</span>
        </div>
      </div>

      <p className="text-xs text-slate-500">Klik nomor untuk lompat langsung ke soal.</p>

      {isSubmitLockedByMinDuration && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-slate-900 space-y-1">
          <div className="font-semibold flex items-center justify-between gap-2">
            <span>Minimal {MIN_EXAM_SUBMIT_MINUTES} Menit</span>
            <span className="font-mono tabular-nums">
              {formatTimer(remainingMinSubmitLockSeconds)}
            </span>
          </div>
          <p className="text-slate-700">
            Tombol kumpulkan aktif setelah minimal {MIN_EXAM_SUBMIT_MINUTES} menit.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="cbt-exam-locked min-h-screen bg-slate-100 flex flex-col select-none">
      {/* Bilah Atas Navy Tetap */}
      <header className="sticky top-0 z-30 bg-[#0F2A52] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-[64px] py-2 flex flex-wrap items-center justify-between gap-3">
          {/* Kiri: Nama Ujian & Mata Pelajaran */}
          <div className="min-w-0 flex-1 sm:flex-initial">
            <div className="text-sm sm:text-base font-semibold text-white truncate">
              {activeExam?.judul_ujian}
            </div>
            <div className="text-xs text-slate-300 truncate">
              {activeMataPelajaran} ·{' '}
              <span className="font-mono">
                {activeStudent.kode_soal || activeExam?.kode_paket || 'PAKET-A'}
              </span>
            </div>
          </div>

          {/* Tengah: Nama Peserta & Kelas */}
          <div className="hidden md:flex flex-col items-center text-center min-w-0 px-2">
            <div className="text-sm font-medium text-white truncate max-w-[260px]">
              {activeStudent.nama}
            </div>
            <div className="text-xs text-slate-300 truncate">
              Kelas {activeStudent.kelas}
            </div>
          </div>

          {/* Kanan: Kontrol Layar, Timer, Tombol Selesai */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowActivityLogModal(true)}
              title="Catatan aktivitas sesi"
              className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Log ({activityLogs.length})</span>
            </button>

            {!isFullscreen && (
              <button
                type="button"
                onClick={requestExamFullscreen}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Layar Penuh</span>
              </button>
            )}

            <ExamTimer
              remainingSeconds={remainingSeconds}
              formattedTime={formatTimer(remainingSeconds)}
            />

            <button
              type="button"
              disabled={isStudentBlocked}
              onClick={handleRequestOpenSubmitModal}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#0F2A52] bg-white hover:bg-slate-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Selesai
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-4 sm:py-6 space-y-4">
        {/* Identitas peserta di HP (karena kolom tengah bilah atas disembunyikan di layar kecil) */}
        <div className="md:hidden bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-700">
          <span className="font-semibold text-slate-900 truncate">
            {activeStudent.nama}
          </span>
          <span className="shrink-0">Kelas {activeStudent.kelas}</span>
        </div>

        {/* Fullscreen Enforcement Banner */}
        {!isFullscreen && !isStudentBlocked && (
          <div className="bg-amber-50 border border-amber-300 text-slate-950 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5">
              <Maximize2 className="w-4 h-4 text-slate-950 shrink-0" />
              <span>
                Mode Layar Penuh diperlukan selama ujian berlangsung untuk mencegah perpindahan tab.
              </span>
            </div>
            <button
              type="button"
              onClick={requestExamFullscreen}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              Aktifkan Layar Penuh
            </button>
          </div>
        )}

        {/* Resume Progress Notice Banner */}
        {resumeNotice && (
          <div
            role="status"
            className="bg-emerald-700 text-white rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{resumeNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setResumeNotice(null)}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Security Notice Banner */}
        {securityNotice && (
          <div
            role="status"
            className="bg-[#0F2A52] text-white rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{securityNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setSecurityNotice(null)}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Anti-Cheat Alert Banner */}
        {showCheatBanner && !isStudentBlocked && (
          <div
            role="alert"
            className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-slate-950 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  Peringatan Perpindahan Tab ({tabViolations}/{MAX_TAB_VIOLATIONS})
                </h2>
                <p className="text-xs text-slate-800 mt-0.5">
                  Tercatat pukul <span className="font-mono">{lastViolationTime}</span>. Batas maksimal {MAX_TAB_VIOLATIONS} kali sebelum akun diblokir otomatis.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCheatBanner(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Saya Mengerti
            </button>
          </div>
        )}

        {/* Main 2-Column Exam Workspace */}
        {currentQuestion ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
            {/* Left Column: Question Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
              {/* Question Header Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">
                    Soal {currentIndex + 1} dari {examQuestions.length} ·{' '}
                    {isKompleks ? 'Pilihan ganda kompleks' : 'Pilihan ganda'}
                  </span>
                  {isCurrentFlagged && (
                    <StatusChip variant="warning" icon={<Flag className="w-3 h-3" />}>
                      Ragu-ragu
                    </StatusChip>
                  )}
                </div>

                {/* Font size adjuster 15px - 22px */}
                <div
                  className="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-1"
                  title="Atur ukuran huruf soal (15–22 px)"
                >
                  {(
                    [
                      { key: 'compact', label: 'A-' },
                      { key: 'normal', label: 'A' },
                      { key: 'large', label: 'A+' },
                      { key: 'xlarge', label: 'A++' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setFontScale(item.key)}
                      className={`min-h-[44px] min-w-[44px] px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        fontScale === item.key
                          ? 'bg-white text-blue-700 border border-slate-300'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Stimulus & Question Body */}
              <div
                className={
                  hasRichStimulus
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                    : 'space-y-5'
                }
              >
                {currentQuestion.data_opsi?.wacana && (
                  <div
                    className={
                      hasRichStimulus
                        ? 'lg:col-span-6 lg:sticky lg:top-24 max-h-[65vh] overflow-y-auto bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2'
                        : 'bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2'
                    }
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
                      <BookOpen className="w-4 h-4 text-blue-700" />
                      <span>Wacana / Stimulus</span>
                    </div>
                    <div className={`text-slate-800 ${stimulusSizeClass}`}>
                      <MathAndTableRenderer content={currentQuestion.data_opsi.wacana} />
                    </div>
                  </div>
                )}

                <div className={hasRichStimulus ? 'lg:col-span-6 space-y-5' : 'space-y-5'}>
                  <div className={`font-normal text-slate-900 ${stemSizeClass}`}>
                    <MathAndTableRenderer content={currentQuestion.teks_soal} />
                  </div>

                  {isKompleks && (
                    <div className="text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                      Pilih lebih dari satu jawaban yang benar.
                    </div>
                  )}

                  {/* Answer Option Cards */}
                  <div className="space-y-3 pt-1">
                    {(['A', 'B', 'C', 'D', 'E'] as const).map((optKey) => {
                      const optText = currentQuestion.data_opsi?.opsi?.[optKey];
                      if (!optText) return null;
                      const isSelected = selectedOptions.includes(optKey);

                      return (
                        <label
                          key={optKey}
                          className={`min-h-[44px] flex items-start gap-3.5 p-4 rounded-xl transition-colors cursor-pointer select-none ${
                            isSelected
                              ? 'bg-blue-50 border-2 border-blue-700 text-slate-900'
                              : 'bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <input
                            type={isKompleks ? 'checkbox' : 'radio'}
                            name={`question-${currentQuestion.id}`}
                            value={optKey}
                            checked={isSelected}
                            disabled={isStudentBlocked}
                            onChange={() =>
                              handleSelectOption(
                                currentQuestion.id,
                                optKey,
                                currentQuestion.tipe_soal
                              )
                            }
                            className="sr-only"
                          />
                          <span
                            className={`w-9 h-9 rounded-lg font-mono text-sm font-semibold flex items-center justify-center shrink-0 border transition-colors ${
                              isSelected
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            {optKey}
                          </span>
                          <div className={`flex-1 font-normal pt-1 ${optionSizeClass}`}>
                            <MathAndTableRenderer content={optText} inline />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Desktop Sticky Question Number Panel (~300px) */}
            <aside
              aria-label="Panel Nomor Soal"
              className="hidden lg:block w-[300px] sticky top-20 bg-white border border-slate-200 rounded-xl p-5"
            >
              {renderQuestionNumberGridContent()}
            </aside>
          </div>
        ) : null}
      </div>

      {/* Fixed Bottom Action Bar */}
      {currentQuestion && (
        <footer className="sticky bottom-0 z-30 bg-white border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-[64px] py-2 flex flex-wrap items-center justify-between gap-2.5">
            {/* Left: Autosave status on desktop + Mobile Nomor Soal button */}
            <div className="flex items-center gap-2">
              <div className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <Check className="w-4 h-4 shrink-0" />
                <span>Tersimpan otomatis</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileQuestionSheetOpen(true)}
                className="lg:hidden min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <span>Nomor Soal</span>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {currentIndex + 1}/{examQuestions.length}
                </span>
              </button>
            </div>

            {/* Center/Right: Sebelumnya, Ragu-ragu, Selanjutnya / Selesai */}
            <div className="flex items-center gap-2 sm:gap-3 ml-auto">
              <button
                type="button"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0 || isStudentBlocked}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Sebelumnya</span>
              </button>

              <button
                type="button"
                disabled={isStudentBlocked || !currentQId}
                onClick={() =>
                  setRaguRaguIds((prev) => ({
                    ...prev,
                    [currentQId]: !prev[currentQId],
                  }))
                }
                className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors cursor-pointer ${
                  isCurrentFlagged
                    ? 'bg-amber-500 border-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-white border-amber-500 text-slate-950 hover:bg-amber-50'
                }`}
              >
                <Flag className="w-4 h-4 shrink-0" />
                <span>Ragu-ragu</span>
              </button>

              {currentIndex < examQuestions.length - 1 ? (
                <button
                  type="button"
                  disabled={isStudentBlocked}
                  onClick={() =>
                    setCurrentIndex((prev) =>
                      Math.min(examQuestions.length - 1, prev + 1)
                    )
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <span>Selanjutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isStudentBlocked}
                  onClick={handleRequestOpenSubmitModal}
                  className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    isSubmitLockedByMinDuration
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }`}
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>Selesai</span>
                </button>
              )}
            </div>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Sheet for Nomor Soal */}
      {isMobileQuestionSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 flex items-end justify-center"
          onClick={() => setIsMobileQuestionSheetOpen(false)}
        >
          <div
            className="bg-white border-t border-slate-200 rounded-t-2xl w-full max-h-[82vh] overflow-y-auto p-5 space-y-4 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <span className="text-sm font-semibold text-slate-900">
                Navigasi Soal
              </span>
              <button
                type="button"
                onClick={() => setIsMobileQuestionSheetOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup panel nomor soal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderQuestionNumberGridContent(() =>
              setIsMobileQuestionSheetOpen(false)
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Anti-Cheat Lock / Auto-Block Overlay Modal */}
      {(showCheatLockModal || isStudentBlocked) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start gap-3.5">
              <div
                className={`p-3 rounded-xl shrink-0 ${
                  isStudentBlocked
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <div
                  className={`text-xs font-bold uppercase tracking-wider ${
                    isStudentBlocked ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  {isStudentBlocked
                    ? `Sesi Ujian Diblokir Otomatis (${tabViolations}/${MAX_TAB_VIOLATIONS} Pelanggaran)`
                    : `Peringatan Keamanan CBT (${tabViolations}/${MAX_TAB_VIOLATIONS} Pelanggaran)`}
                </div>
                <h3 className="text-xl font-bold text-slate-900 mt-1">
                  {isStudentBlocked
                    ? 'Akses Ujian Anda Telah Dikunci (Batas 3x Pelanggaran)'
                    : `Pelanggaran Ke-${tabViolations} dari Maksimal ${MAX_TAB_VIOLATIONS} Kali Tercatat`}
                </h3>
              </div>
            </div>

            {/* Written Audit Trail of Recorded Violations */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>Catatan Tertulis Pelanggaran &amp; Pintasan Terdeteksi:</span>
                <span className="font-mono text-rose-700">
                  {tabViolations} / {MAX_TAB_VIOLATIONS} Maksimal
                </span>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                {activityLogs
                  .filter((l) => l.action === 'violation' || l.action === 'blocked')
                  .slice(-6)
                  .map((vLog, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded bg-white border border-rose-200 text-xs text-rose-950 font-mono leading-snug"
                    >
                      <span className="font-bold text-rose-700">[{vLog.timestamp}]</span>{' '}
                      {vLog.detail}
                    </div>
                  ))}
              </div>
            </div>

            {isStudentBlocked ? (
              <div className="space-y-3.5 text-sm text-slate-700 leading-relaxed">
                <p>
                  Peserta <strong>{activeStudent.nama}</strong> ({activeStudent.kelas}), sesi ujian Anda telah{' '}
                  <strong className="text-red-700 font-bold">DIBLOKIR SISTEM</strong> karena telah mencapai batas maksimal{' '}
                  <strong className="font-mono text-red-700 font-bold">
                    {tabViolations} dari {MAX_TAB_VIOLATIONS} kali pelanggaran
                  </strong>{' '}
                  (keluar jendela ujian, berpindah tab, atau menekan pintasan keyboard terlarang).
                </p>

                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Jawaban &amp; Sisa Waktu Anda Tersimpan Aman (Autosave)</span>
                  </div>
                  <p className="text-emerald-800 leading-relaxed">
                    Semua jawaban yang telah Anda pilih hingga detik ini tersimpan rapi di memori lokal. Begitu akun dibuka kembali oleh Pengawas, Anda dapat langsung <strong>melanjutkan soal berikutnya</strong> tanpa kehilangan data.
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-1.5">
                  <div className="font-bold text-red-950 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                    <span>Prosedur Membuka Blokir:</span>
                  </div>
                  <p>
                    Anda <strong>TIDAK DAPAT MEMBUKA KUNCI SENDIRI</strong> sampai Guru Pengawas mengizinkan. Silakan lapor kepada Guru Pengawas di ruang kelas.
                  </p>
                  <div className="p-2 bg-white/70 rounded border border-red-200 font-mono text-xs text-red-800">
                    Guru membuka via: Konsol Guru → Modul 03 (Live Monitor) atau Modul 04 (Status Siswa &amp; Blokir) → Klik [Buka Blokir]
                  </div>
                </div>

                {unlockCheckMessage && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 font-medium">
                    {unlockCheckMessage}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isCheckingUnlockStatus}
                      onClick={handleCheckStudentStatusManual}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      <RotateCcw
                        className={`w-3.5 h-3.5 ${
                          isCheckingUnlockStatus ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {isCheckingUnlockStatus
                          ? 'Menyinkronkan Server & Membersihkan Cache...'
                          : 'Buka Kunci & Bersihkan Cache Blokir Lokal'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowActivityLogModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5 text-slate-600" />
                      <span>Lihat Semua Rekaman ({activityLogs.length})</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      clearActiveStudentSession();
                      setActiveStudent(null);
                      setIsStudentBlocked(false);
                      setShowCheatLockModal(false);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Keluar ke Dashboard Akun
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
                <p>
                  Sistem keamanan CBT mencatat pelanggaran tertulis pada pukul{' '}
                  <strong className="font-mono">{lastViolationTime}</strong>:{' '}
                  <strong className="text-slate-900">{securityNotice}</strong>.
                </p>
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Ini adalah <strong>Pelanggaran Ke-{tabViolations}</strong> dari batas maksimal{' '}
                  <strong>{MAX_TAB_VIOLATIONS} kali</strong>. Seluruh aktivitas dan pintasan keyboard tercatat di layar Guru Pengawas. Jika mencapai{' '}
                  <strong>{MAX_TAB_VIOLATIONS} kali pelanggaran</strong>, sesi ujian akan{' '}
                  <strong>Diblokir Otomatis</strong>!
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowCheatLockModal(false);
                    requestExamFullscreen();
                  }}
                  className="w-full py-3 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                >
                  Saya Mengerti &amp; Kembali Fokus ke Layar Penuh
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Summary Dialog before Final Submit */}
      {confirmSubmitModal && !isStudentBlocked && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-sm max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Ringkasan Sebelum Selesai
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Periksa jumlah jawaban dan nomor soal yang masih kosong atau ditandai ragu-ragu.
              </p>
            </div>

            {/* 3 Summary Stat Boxes */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-emerald-700 text-white">
                <div className="text-xs font-medium">Terjawab</div>
                <div className="text-xl font-semibold font-mono tabular-nums mt-0.5">
                  {answeredCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-900">
                <div className="text-xs font-medium text-slate-600">Kosong</div>
                <div className="text-xl font-semibold font-mono tabular-nums mt-0.5">
                  {unansweredQuestionsList.length}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500 text-slate-950">
                <div className="text-xs font-medium">Ragu-ragu</div>
                <div className="text-xl font-semibold font-mono tabular-nums mt-0.5">
                  {flaggedQuestionsList.length}
                </div>
              </div>
            </div>

            {/* Clickable Kosong Numbers */}
            {unansweredQuestionsList.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Nomor Belum Dijawab (klik untuk lompat):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unansweredQuestionsList.map(({ q, idx }) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setConfirmSubmitModal(false);
                      }}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-mono font-semibold text-slate-900 cursor-pointer"
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Clickable Ragu-ragu Numbers */}
            {flaggedQuestionsList.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="text-xs font-semibold text-slate-950 flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5 shrink-0" />
                  <span>Nomor Ditandai Ragu-ragu (klik untuk lompat):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {flaggedQuestionsList.map(({ q, idx }) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setConfirmSubmitModal(false);
                      }}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-mono font-semibold text-slate-950 cursor-pointer"
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isSubmitLockedByMinDuration && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-900 space-y-1">
                <div className="font-semibold flex items-center gap-1.5 text-red-800">
                  <Lock className="w-4 h-4 shrink-0 text-red-600" />
                  <span>
                    Batas Waktu Minimal ({MIN_EXAM_SUBMIT_MINUTES} Menit) Belum Terpenuhi
                  </span>
                </div>
                <p className="leading-relaxed">
                  Pengumpulan baru aktif setelah minimal{' '}
                  <strong>{MIN_EXAM_SUBMIT_MINUTES} menit</strong> (tersisa{' '}
                  <strong className="font-mono">
                    {formatTimer(remainingMinSubmitLockSeconds)}
                  </strong>
                  ).
                </p>
              </div>
            )}

            {answeredCount === 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs font-medium text-slate-950 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-slate-950" />
                <span>
                  Anda belum menjawab satu soal pun. Silakan isi jawaban terlebih dahulu sebelum menyelesaikan ujian.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setConfirmSubmitModal(false)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Kembali Periksa
              </button>
              <button
                type="button"
                onClick={() => handleSubmitExam(false)}
                disabled={isSubmitting || isSubmitLockedByMinDuration || answeredCount === 0}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
              >
                {isSubmitting
                  ? 'Mengirim Jawaban...'
                  : isSubmitLockedByMinDuration
                    ? `Terkunci (${formatTimer(remainingMinSubmitLockSeconds)})`
                    : 'Selesaikan Ujian'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Audit Trail: Activity Log Modal */}
      {showActivityLogModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Catatan Aktivitas Siswa (Audit Trail)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowActivityLogModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Riwayat kronologis seluruh aktivitas pengerjaan, autosave jawaban, peringatan layar, dan status sesi ujian.
            </p>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px]">
              {activityLogs.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Belum ada rekaman aktivitas.
                </div>
              ) : (
                [...activityLogs].reverse().map((log, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      log.action === 'violation' || log.action === 'blocked'
                        ? 'bg-rose-50 border-rose-200 text-rose-950'
                        : log.action === 'resume'
                          ? 'bg-blue-50 border-blue-200 text-blue-950'
                          : log.action === 'answer' || log.action === 'submit'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-bold uppercase tracking-wider">
                        [{log.action.replace('_', ' ')}]
                      </span>
                      <span className="text-slate-500">{log.timestamp}</span>
                    </div>
                    <p className="leading-relaxed">{log.detail}</p>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>Total rekaman: {activityLogs.length} kejadian</span>
              <button
                type="button"
                onClick={() => setShowActivityLogModal(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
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

