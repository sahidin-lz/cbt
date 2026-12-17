import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, UserCheck, Loader2 } from 'lucide-react';
import { StudentExamPortal } from './components/StudentExamPortal';
import { ExamItem, QuestionItem, StudentItem, ResultItem } from './types/cbt';
import { subscribeToCbtSyncPulse, CbtSyncPulseData } from './lib/firebase';
import {
  loadLocalCbtSnapshotCache,
  saveLocalCbtSnapshotCache,
  loadUnifiedDashboardData,
  reconcileFinishedStudentsWithResults,
  syncDeltaFromPulseOnce,
  stripQuestionKeysForStudent,
} from './lib/cbtFirestoreService';
import { canStudentAccessExamPembahasan } from './utils/cbtLogic';
import { CBT_DASHBOARD_QUERY_KEY } from './lib/queryClient';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

interface CbtSnapshotData {
  exams: ExamItem[];
  questions: QuestionItem[];
  students: StudentItem[];
  results: ResultItem[];
}

function getInitialDashboardSnapshot(): CbtSnapshotData {
  const initialCache = loadLocalCbtSnapshotCache();
  return {
    exams: initialCache?.exams || [],
    questions: initialCache?.questions || [],
    students: initialCache?.students || [],
    results: initialCache?.results || [],
  };
}

export function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const portalView: 'student' | 'teacher' = location.pathname.startsWith('/admin')
    ? 'teacher'
    : 'student';

  const [isStudentInExam, setIsStudentInExam] = useState<boolean>(false);

  const { data: dashboardData } = useQuery<CbtSnapshotData>({
    queryKey: CBT_DASHBOARD_QUERY_KEY,
    queryFn: async () => loadUnifiedDashboardData(),
    initialData: getInitialDashboardSnapshot,
    staleTime: 60_000,
    gcTime: 1000 * 60 * 30,
  });

  const exams = dashboardData?.exams || [];
  const questions = dashboardData?.questions || [];
  const students = dashboardData?.students || [];
  const results = dashboardData?.results || [];

  const snapshotRef = useRef<CbtSnapshotData>({
    exams,
    questions,
    students,
    results,
  });
  snapshotRef.current = { exams, questions, students, results };

  const setDashboardSnapshot = useCallback(
    (updater: CbtSnapshotData | ((prev: CbtSnapshotData) => CbtSnapshotData)) => {
      queryClient.setQueryData<CbtSnapshotData>(CBT_DASHBOARD_QUERY_KEY, (prev) => {
        const current = prev || getInitialDashboardSnapshot();
        return typeof updater === 'function' ? updater(current) : updater;
      });
    },
    [queryClient]
  );

  // One-time Firebase sync state & light pulse
  const [isSyncingFirebase, setIsSyncingFirebase] = useState<boolean>(false);
  const [syncPulse, setSyncPulse] = useState<CbtSyncPulseData | null>(null);
  const lastSeenPulseAtRef = useRef<string>('');

  // Keep active student exam session bound to student portal
  useEffect(() => {
    try {
      const activeStudentRaw = localStorage.getItem('cbt_active_student_session');
      if (activeStudentRaw) {
        const parsed = JSON.parse(activeStudentRaw);
        if (parsed?.student && parsed?.exam) {
          if (location.pathname.startsWith('/admin')) {
            navigate('/', { replace: true });
          }
        }
      }
    } catch {}
  }, [location.pathname, navigate]);

  // Reconcile any finished students missing result records using local answer backup
  const applyData = useCallback(
    (data: CbtSnapshotData) => {
      const safeExams = data.exams || [];
      const safeQuestions = data.questions || [];
      const safeStudents = data.students || [];
      const reconciledResults = reconcileFinishedStudentsWithResults({
        students: safeStudents,
        exams: safeExams,
        questions: safeQuestions,
        results: data.results || [],
      });
      const next: CbtSnapshotData = {
        exams: safeExams,
        questions: safeQuestions,
        students: safeStudents,
        results: reconciledResults,
      };
      setDashboardSnapshot(next);
      saveLocalCbtSnapshotCache(next);
    },
    [setDashboardSnapshot]
  );

  // Synchronous Instant Hydration from Local Cache (0 Firestore reads on instant UI mutations)
  const syncDashboardFromLocalCache = useCallback(() => {
    const cached = loadLocalCbtSnapshotCache();
    if (cached) {
      applyData(cached);
    }
  }, [applyData]);

  // Full background pull (only used at initial login/load or explicit Manual Sync button)
  const loadDataFromFirestore = useCallback(
    async (silent: boolean = false) => {
      if (!silent) {
        setIsSyncingFirebase(true);
      }
      try {
        const remote = await loadUnifiedDashboardData({
          checkPulseFirst: silent,
        });
        applyData(remote);
      } catch (err) {
        console.error('Failed to sync CBT data from Firestore:', err);
      } finally {
        if (!silent) {
          setIsSyncingFirebase(false);
        }
      }
    },
    [applyData]
  );

  // Initial startup load: display cached data immediately & silently reconcile delta
  useEffect(() => {
    const hasLocal =
      exams.length > 0 || students.length > 0 || questions.length > 0;
    loadDataFromFirestore(hasLocal);
  }, []);

  // Ultra-lightweight 1-document real-time pulse listener with DELTA-ONLY sync:
  // Saves 99% daily Firestore reads for hundreds of concurrent students:
  // - Active exam students DO NOT listen to global pulse (0 reads while working; blocked students use targeted unblock listener).
  // - Student dashboard only reacts to exam/token/question changes or their OWN student ID.
  // - Teacher console receives full real-time delta sync (1-2 reads/event).
  useEffect(() => {
    if (portalView === 'student' && isStudentInExam) {
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToCbtSyncPulse((pulse) => {
      setSyncPulse(pulse);
      if (pulse.lastSyncedAt && pulse.lastSyncedAt !== lastSeenPulseAtRef.current) {
        const prevSeenAt = lastSeenPulseAtRef.current;
        lastSeenPulseAtRef.current = pulse.lastSyncedAt;

        if (!prevSeenAt) return;

        // On Student Portal (outside active exam), ignore other students' [STU:x] / [RES:...] events to save 99% quota
        if (portalView === 'student') {
          const ev = String(pulse.lastEvent || '');
          let loggedInStudentId = 0;
          try {
            const rawAcc = localStorage.getItem('cbt_logged_in_student_account');
            if (rawAcc) loggedInStudentId = Number(JSON.parse(rawAcc)?.id || 0);
          } catch {}
          const isExamOrTokenOrQuestionEvent =
            ev.includes('[EXM:') ||
            ev.includes('[BULK_EXM]') ||
            ev.includes('[Q_EXM:') ||
            ev.includes('[BULK_STU]');
          const isMyOwnStudentEvent =
            loggedInStudentId > 0 && ev.includes(`[STU:${loggedInStudentId}]`);
          if (!isExamOrTokenOrQuestionEvent && !isMyOwnStudentEvent) {
            return;
          }
        }

        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const snap = snapshotRef.current;
          syncDeltaFromPulseOnce({
            currentExams: snap.exams,
            currentStudents: snap.students,
            currentQuestions: snap.questions,
            currentResults: snap.results,
            lastSeenPulseAt: prevSeenAt,
            preloadedPulse: pulse,
          })
            .then((deltaResult) => {
              if (!deltaResult.changed) return;
              applyData({
                exams: deltaResult.exams,
                questions: deltaResult.questions,
                students: deltaResult.students,
                results: deltaResult.results,
              });
            })
            .catch(() => {
              syncDashboardFromLocalCache();
            });
        }, 450);
      }
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [portalView, isStudentInExam, applyData, syncDashboardFromLocalCache]);

  // Expose ONLY active (non-archived) questions for new student exams; keep full `questions` for Admin reports & historical review
  const activeQuestions = questions.filter((q) => !q.is_archived_version);
  // Strict Server-Side & Multi-Session Security: never expose `kunci_jawaban` or `pembahasan` to client React tree on Student Portal unless student completed the exam AND the exam's release mode permits it
  const studentPortalQuestions = (() => {
    if (isStudentInExam) {
      return stripQuestionKeysForStudent(activeQuestions);
    }
    let loggedInId = 0;
    try {
      const rawAcc = localStorage.getItem('cbt_logged_in_student_account');
      if (rawAcc) loggedInId = Number(JSON.parse(rawAcc)?.id || 0);
    } catch {}
    if (!loggedInId) {
      return stripQuestionKeysForStudent(activeQuestions);
    }
    const completedExamIds = new Set<number>(
      results
        .filter((r) => Number(r.student_id) === loggedInId)
        .map((r) => Number(r.exam_id))
    );
    const examById = new Map<number, ExamItem>();
    for (const ex of exams) {
      examById.set(Number(ex.id), ex);
    }
    return activeQuestions.map((q) => {
      const examId = Number(q.exam_id);
      const hasCompleted = completedExamIds.has(examId);
      const examObj = examById.get(examId);
      const allowKeyAndPembahasan = canStudentAccessExamPembahasan(
        examObj,
        hasCompleted
      );
      return allowKeyAndPembahasan
        ? q
        : {
            ...q,
            kunci_jawaban: [],
            data_opsi: q.data_opsi
              ? { ...q.data_opsi, pembahasan: undefined }
              : q.data_opsi,
          };
    });
  })();

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {portalView === 'student' && !isStudentInExam && (
        <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#0F2A52] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <span className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                EduAssess CBT
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Login Guru</span>
            </button>
          </div>
        </header>
      )}

      {/* Main View Content via React Router */}
      <main className="flex-1">
        <Routes>
          <Route
            path="/admin/*"
            element={
              <Suspense
                fallback={
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-3 text-slate-600">
                    <Loader2 className="w-7 h-7 text-blue-700 animate-spin" />
                    <span className="text-xs font-semibold">
                      Membuka Konsol Guru &amp; Pengawas CBT...
                    </span>
                  </div>
                }
              >
                <AdminDashboard
                  exams={exams}
                  questions={questions}
                  students={students}
                  results={results}
                  onRefreshData={async () => {
                    syncDashboardFromLocalCache();
                  }}
                  syncPulse={syncPulse}
                  isSyncingFirebase={isSyncingFirebase}
                  onManualFirebaseSync={() => loadDataFromFirestore(false)}
                />
              </Suspense>
            }
          />
          <Route
            path="*"
            element={
              <StudentExamPortal
                exams={exams}
                questions={studentPortalQuestions}
                students={students}
                results={results}
                onExamCompleted={() => {
                  syncDashboardFromLocalCache();
                }}
                onRefreshData={() => {
                  syncDashboardFromLocalCache();
                }}
                onExamStateChange={setIsStudentInExam}
              />
            }
          />
        </Routes>
      </main>
    </div>
  );
}

export default App;
