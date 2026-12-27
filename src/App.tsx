/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CloudUpload, RefreshCw, X } from 'lucide-react';
import { AssessmentSuite } from './components/assessment/AssessmentSuite';
import { OnlineExamRoom } from './components/assessment/OnlineExamRoom';
import { CurriculumPage, LessonReturnContext } from './components/CurriculumPage';
import { HomePage } from './components/HomePage';
import { LabHubPage } from './components/lab/LabHubPage';
import { Footer } from './components/layout/Footer';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { LearningHubViews } from './components/learning/LearningHubViews';
import { ManagementSectionId, ManagementSuite } from './components/management/ManagementSuite';
import { DrawingStudio } from './components/materials/DrawingStudio';
import { MaterialToolsViews } from './components/materials/MaterialToolsViews';
import { OfflineManagerPage } from './components/pwa/OfflineManagerPage';
import { UserGuidePage } from './components/pwa/UserGuidePage';
import { CircuitStudio } from './components/studios/CircuitStudio';
import { ElectricFieldLab } from './components/studios/ElectricFieldLab';
import { MeasurementLab } from './components/studios/MeasurementLab';
import { OpticalBenchStudio } from './components/studios/OpticalBenchStudio';
import { PowerGridStudio } from './components/studios/PowerGridStudio';
import { ABCDCardScannerPage } from './components/teaching/ABCDCardScannerPage';
import { PhysicsGamesHub } from './components/teaching/PhysicsGamesHub';
import { OscilloscopeAudioLab } from './components/tools/OscilloscopeAudioLab';
import { PhysicsBenchmarkPage } from './components/tools/PhysicsBenchmarkPage';
import { SensorLabPage } from './components/tools/SensorLabPage';
import { VideoMotionTracker } from './components/tools/VideoMotionTracker';
import {
  INITIAL_EXAM_PAPERS,
  INITIAL_RESULTS,
  INITIAL_STUDENTS,
  QUESTION_BANK_DATA,
} from './data/knowledgeAndBank';
import {
  signOutFirebase,
  subscribeFirebaseAuth,
  testFirestoreConnection,
} from './firebase';
import { useConnectivity } from './hooks/useConnectivity';
import { usePWAUpdate } from './hooks/usePWAUpdate';

const Space3DPage = React.lazy(() =>
  import('./components/space3d/Space3DPage').then((m) => ({ default: m.Space3DPage }))
);
import {
  clearOfflineStudentSnapshot,
  examPapersToVariants,
  lmsApi,
  loadOfflineStudentSnapshot,
  saveOfflineStudentSnapshot,
  StudentDashboardData,
  TeacherBootstrapData,
} from './services/lmsApi';
import { syncOfflinePracticesToCloud } from './services/offlinePackManager';
import { AuthUserProfile } from './types/lms';
import {
  ExamPaper,
  ExamResult,
  ExamSet,
  NavSectionId,
  QuestionItem,
  SavedLabSnapshot,
  StudentRecord,
  UserAccount,
} from './types/physics';
import { validateExamCompleteness } from './utils/examSync';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const TEACHER_ONLY_SECTIONS: NavSectionId[] = [
  'drawing-studio',
  'formula-editor',
  'whiteboard',
  'worksheets',
  'lab-sheets',
  'question-bank',
  'exam-matrix',
  'exam-specs',
  'exam-builder',
  'exam-shuffle',
  'teacher-overview',
  'classes',
  'students',
  'assignments',
  'assign-homework',
  'assign-test',
  'online-exam-admin',
  'assign-lab',
  'monitoring',
  'grading',
  'reports',
];

const STUDENT_ONLY_SECTIONS: NavSectionId[] = [
  'student-overview',
  'student-tasks',
  'student-exam-room',
  'student-lab-reports',
  'student-notifications',
];

const WORKSPACE_SECTIONS: NavSectionId[] = [
  'space-3d',
  'lab-hub',
  'circuit-studio',
  'electric-field',
  'optical-bench',
  'power-grid',
  'measurement-lab',
  'oscilloscope',
  'sensor-lab',
  'video-tracker',
];

export default function App() {
  const {
    isOnline,
    status: connectivityStatus,
    pendingCount: pendingSyncCount,
    verifyConnection,
    setSyncResult,
  } = useConnectivity();
  const {
    phase: pwaPhase,
    updating,
    errorMessage: pwaErrorMessage,
    checking,
    applyUpdate,
    retryUpdate,
    checkForUpdates,
    deferUpdate,
    dismissSuccess,
  } = usePWAUpdate();
  const [dismissedPendingToast, setDismissedPendingToast] = useState(false);

  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [teacherData, setTeacherData] = useState<TeacherBootstrapData | null>(null);
  const [studentData, setStudentData] = useState<StudentDashboardData | null>(null);

  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadStored<boolean>('pls_sidebar_collapsed', false)
  );

  useEffect(() => {
    try {
      localStorage.setItem('pls_sidebar_collapsed', JSON.stringify(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  const [pendingExpId, setPendingExpId] = useState<string | null>(null);
  const [pendingSim3dId, setPendingSim3dId] = useState<string | null>(null);
  const [returnLessonCtx, setReturnLessonCtx] = useState<LessonReturnContext | null>(null);
  const [pendingLessonId, setPendingLessonId] = useState<string | null>(null);
  const [activeExamAssignmentId, setActiveExamAssignmentId] = useState<string | null>(null);
  const [activeReviewAttemptId, setActiveReviewAttemptId] = useState<string | null>(null);

  const [questions, setQuestions] = useState<QuestionItem[]>(() => {
    const stored = loadStored<QuestionItem[]>('pls2026_questions', QUESTION_BANK_DATA);
    const byId = new Map<string, QuestionItem>();
    stored.forEach((q) => byId.set(q.id, q));
    QUESTION_BANK_DATA.forEach((defQ) => {
      const existing = byId.get(defQ.id);
      if (!existing) {
        byId.set(defQ.id, defQ);
      } else {
        byId.set(defQ.id, {
          ...defQ,
          ...existing,
          semester: existing.semester ?? defQ.semester,
          lesson: existing.lesson ?? defQ.lesson,
          requirement: existing.requirement ?? defQ.requirement,
        });
      }
    });
    return Array.from(byId.values());
  });

  const [exams, setExams] = useState<ExamPaper[]>(() => {
    const loaded = loadStored<ExamPaper[]>('pls2026_exams', INITIAL_EXAM_PAPERS);
    const currentBank = loadStored<QuestionItem[]>('pls2026_questions', QUESTION_BANK_DATA);
    const mergedBankMap = new Map<string, QuestionItem>();
    QUESTION_BANK_DATA.forEach((q) => mergedBankMap.set(q.id, q));
    currentBank.forEach((q) => mergedBankMap.set(q.id, q));
    const fullBank = Array.from(mergedBankMap.values());

    const legacyDefaultIds = new Set(['exam-11-hk1', 'exam-12-hk1']);
    const keptCustom = loaded.filter(
      (ex) => !(legacyDefaultIds.has(ex.id) && ex.questionIds.length <= 4)
    );
    const existingIds = new Set(keptCustom.map((ex) => ex.id));
    const missingInitials = INITIAL_EXAM_PAPERS.filter((init) => !existingIds.has(init.id));
    const combined = [...keptCustom, ...missingInitials];

    return combined.map((ex) => {
      const snaps: Record<string, QuestionItem> = ex.questionSnapshots
        ? { ...ex.questionSnapshots }
        : {};
      if (Object.keys(snaps).length === 0) {
        ex.questionIds.forEach((qid) => {
          const q = mergedBankMap.get(qid);
          if (q) snaps[qid] = { ...q };
        });
      }
      const defaultMeta = INITIAL_EXAM_PAPERS.find((init) => init.id === ex.id);
      const hydrated: ExamPaper = {
        ...defaultMeta,
        ...ex,
        published: ex.published ?? defaultMeta?.published ?? true,
        questionSnapshots: snaps,
      };
      const report = validateExamCompleteness(hydrated, fullBank);
      return {
        ...hydrated,
        isComplete: hydrated.isComplete ?? report.isComplete,
      };
    });
  });

  const [examSets, setExamSets] = useState<ExamSet[]>(() =>
    loadStored<ExamSet[]>('pls2026_exam_sets', [])
  );
  const [results, setResults] = useState<ExamResult[]>(() =>
    loadStored('pls2026_results', INITIAL_RESULTS)
  );
  const [snapshots, setSnapshots] = useState<SavedLabSnapshot[]>(() =>
    loadStored('pls2026_snapshots', [])
  );

  useEffect(() => {
    localStorage.setItem('pls2026_questions', JSON.stringify(questions));
  }, [questions]);
  useEffect(() => {
    localStorage.setItem('pls2026_exams', JSON.stringify(exams));
  }, [exams]);
  useEffect(() => {
    localStorage.setItem('pls2026_exam_sets', JSON.stringify(examSets));
  }, [examSets]);
  useEffect(() => {
    localStorage.setItem('pls2026_results', JSON.stringify(results));
  }, [results]);
  useEffect(() => {
    localStorage.setItem('pls2026_snapshots', JSON.stringify(snapshots));
  }, [snapshots]);

  const refreshLmsData = useCallback(async (user: AuthUserProfile | null) => {
    if (!user) {
      setTeacherData(null);
      setStudentData(null);
      return;
    }
    try {
      if ((user.role === 'teacher' || user.role === 'admin') && user.status === 'active') {
        const tData = await lmsApi.getTeacherBootstrap();
        setTeacherData(tData);
        setStudentData(null);
      } else {
        const sData = await lmsApi.getStudentDashboard();
        setStudentData(sData);
        setTeacherData(null);
        saveOfflineStudentSnapshot(user, sData);
      }
    } catch {
      // Handle quietly if token expired or offline
    }
  }, []);

  // Restore real session from server & initialize Firebase Auth / Firestore connection check
  useEffect(() => {
    let mounted = true;

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void testFirestoreConnection()
        .then((diag) => {
          if (!mounted) return;
          console.info(
            `[Firebase SDK] projectId=${diag.projectId} sdk=${diag.sdkInitialized} firestore=${diag.firestoreStatus} — ${diag.detail}`
          );
        })
        .catch(() => {});

      lmsApi
        .getMe()
        .then((res) => {
          if (!mounted || !res.user) return;
          setAuthUser(res.user);
          setMustChangePassword(Boolean(res.mustChangePassword));
          void refreshLmsData(res.user);
        })
        .catch(() => {
          // Not logged in on LMS yet
        });
    } else {
      // Offline continuation ONLY for an already-authenticated student session snapshot (never simulates a new login)
      const cached = loadOfflineStudentSnapshot();
      if (mounted && cached) {
        setAuthUser(cached.user);
        setStudentData(cached.dashboard);
        setMustChangePassword(false);
      }
    }

    const unsubFirebase = subscribeFirebaseAuth((fbUser) => {
      if (!mounted || !fbUser) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      // Chỉ đồng bộ phiên Firebase cho Cổng Giáo viên (học sinh không dùng Firebase/Google Auth)
      lmsApi.getMe().catch(async () => {
        try {
          const idToken = await fbUser.getIdToken();
          const res = await lmsApi.loginFirebaseTeacher({ idToken });
          if (mounted && res.user) {
            setAuthUser(res.user);
            void refreshLmsData(res.user);
          }
        } catch {
          // Bỏ qua nếu tài khoản đang pending_teacher hoặc không phải giáo viên
        }
      });
    });

    return () => {
      mounted = false;
      unsubFirebase();
    };
  }, [refreshLmsData]);

  // Auto-sync queued offline lab reports when transitioning back online while authenticated
  useEffect(() => {
    if (!isOnline || !authUser) return;
    let cancelled = false;
    void syncOfflinePracticesToCloud(authUser)
      .then((res) => {
        if (cancelled) return;
        if (res.attempted > 0) {
          setSyncResult(res.failed === 0 ? 'success' : 'error');
          void refreshLmsData(authUser);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOnline, authUser, refreshLmsData, setSyncResult]);

  // Auto-sync teacher exam variants to server whenever teacher is active or exams update (chỉ khi đang trực tuyến)
  useEffect(() => {
    if (!isOnline) return;
    if (!authUser || (authUser.role !== 'teacher' && authUser.role !== 'admin') || authUser.status !== 'active') {
      return;
    }
    const variants = examPapersToVariants(exams, questions);
    if (variants.length > 0) {
      void lmsApi.syncExamVariants(variants).catch(() => {});
    }
  }, [authUser, exams, questions, isOnline]);

  const compatUserAccount: UserAccount = useMemo(() => {
    if (!authUser) {
      return {
        id: 'visitor',
        name: 'Khách tham quan',
        role: 'student',
        email: '',
        title: 'Chưa đăng nhập',
      };
    }
    return {
      id: authUser.uid,
      name: authUser.displayName,
      role: authUser.role === 'student' ? 'student' : 'teacher',
      email: authUser.email,
      classId: authUser.classIds[0],
      linkedStudentId: authUser.uid,
      title: authUser.role === 'student' ? 'Học sinh' : 'Giáo viên',
    };
  }, [authUser]);

  const compatStudents: StudentRecord[] = useMemo(() => {
    if (teacherData?.students?.length) {
      return teacherData.students.map((s) => ({
        id: s.id,
        name: s.fullName,
        code: s.studentCode,
        classId: s.classId,
        parentName: '',
        completedLabIds: s.completedLabIds,
        averageScore: 0,
        teacherComment: s.teacherComment,
      }));
    }
    return INITIAL_STUDENTS;
  }, [teacherData]);

  const safeNavigate = (target: NavSectionId) => {
    const isTeacher =
      authUser && (authUser.role === 'teacher' || authUser.role === 'admin') && authUser.status === 'active';

    if (TEACHER_ONLY_SECTIONS.includes(target) && !isTeacher) {
      setActiveSection('account');
      return;
    }
    if (STUDENT_ONLY_SECTIONS.includes(target) && !authUser) {
      setActiveSection('account');
      return;
    }
    if (target !== 'lab-hub') setPendingExpId(null);
    if (target !== 'space-3d') setPendingSim3dId(null);
    if (target !== 'lab-hub' && target !== 'space-3d') setReturnLessonCtx(null);
    if (target !== 'grade-10' && target !== 'grade-11' && target !== 'grade-12') {
      setPendingLessonId(null);
    }
    if (target !== 'student-exam-room') {
      setActiveExamAssignmentId(null);
      setActiveReviewAttemptId(null);
    }
    if (WORKSPACE_SECTIONS.includes(target)) {
      setSidebarCollapsed(true);
    }
    setActiveSection(target);
  };

  const handleAuthenticated = (user: AuthUserProfile, mustChange?: boolean) => {
    setAuthUser(user);
    setMustChangePassword(Boolean(mustChange));
    void refreshLmsData(user);
    if (user.role === 'teacher' || user.role === 'admin') {
      if (activeSection === 'account' || STUDENT_ONLY_SECTIONS.includes(activeSection)) {
        setActiveSection('teacher-overview');
      }
    } else {
      if (activeSection === 'account' || TEACHER_ONLY_SECTIONS.includes(activeSection)) {
        setActiveSection('student-overview');
      }
    }
  };

  const handleLoggedOut = () => {
    void signOutFirebase();
    clearOfflineStudentSnapshot();
    setAuthUser(null);
    setMustChangePassword(false);
    setTeacherData(null);
    setStudentData(null);
    setActiveExamAssignmentId(null);
    setActiveReviewAttemptId(null);
    setActiveSection('home');
  };

  const handleOpenExperiment = (expId: string, context?: LessonReturnContext) => {
    setPendingExpId(expId);
    setReturnLessonCtx(context ?? null);
    setSidebarCollapsed(true);
    setActiveSection('lab-hub');
  };

  const handleOpenSim3D = (simId: string, context?: LessonReturnContext) => {
    setPendingSim3dId(simId);
    setReturnLessonCtx(context ?? null);
    setSidebarCollapsed(true);
    setActiveSection('space-3d');
  };

  const handleReturnToLesson = (ctx: LessonReturnContext) => {
    setPendingLessonId(ctx.lessonId);
    setReturnLessonCtx(null);
    setPendingExpId(null);
    setPendingSim3dId(null);
    const target: NavSectionId =
      ctx.grade === 10 ? 'grade-10' : ctx.grade === 11 ? 'grade-11' : 'grade-12';
    setActiveSection(target);
  };

  const handleEnterExamRoom = (assignmentId: string, reviewAttemptId?: string) => {
    setActiveExamAssignmentId(assignmentId);
    setActiveReviewAttemptId(reviewAttemptId || null);
    setActiveSection('student-exam-room');
  };

  const unreadNotifCount = useMemo(() => {
    if (!authUser || !studentData) return 0;
    return studentData.notifications.filter((n) => !n.readByUids.includes(authUser.uid)).length;
  }, [authUser, studentData]);

  const completedLabIds = useMemo(() => {
    if (!studentData) return [];
    return Array.from(new Set(studentData.labReports.map((r) => r.experimentId)));
  }, [studentData]);

  const renderSection = () => {
    switch (activeSection) {
      case 'home':
        return (
          <HomePage
            authUser={authUser}
            mustChangePassword={mustChangePassword}
            onAuthenticated={handleAuthenticated}
            onLoggedOut={handleLoggedOut}
            onNavigate={safeNavigate}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'grade-10':
        return (
          <CurriculumPage
            grade={10}
            initialLessonId={pendingLessonId}
            currentAuthUser={authUser}
            questions={questions}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'grade-11':
        return (
          <CurriculumPage
            grade={11}
            initialLessonId={pendingLessonId}
            currentAuthUser={authUser}
            questions={questions}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'grade-12':
        return (
          <CurriculumPage
            grade={12}
            initialLessonId={pendingLessonId}
            currentAuthUser={authUser}
            questions={questions}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'lab-hub':
        return (
          <LabHubPage
            role={compatUserAccount.role}
            initialExperimentId={pendingExpId}
            onClearInitial={() => setPendingExpId(null)}
            returnLesson={returnLessonCtx}
            onReturnToLesson={handleReturnToLesson}
            onSaveSnapshot={(snap) => setSnapshots((prev) => [snap, ...prev.slice(0, 29)])}
            completedIds={completedLabIds}
          />
        );
      case 'space-3d':
        return (
          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
                Đang tải mô phỏng Vật lý 3D WebGL...
              </div>
            }
          >
            <Space3DPage
              initialSimId={pendingSim3dId}
              returnLesson={returnLessonCtx}
              onReturnToLesson={handleReturnToLesson}
              onOpen2DFallback={() => setActiveSection('lab-hub')}
              onToggleMainSidebar={setSidebarCollapsed}
            />
          </Suspense>
        );
      case 'circuit-studio':
        return <CircuitStudio />;
      case 'electric-field':
        return <ElectricFieldLab />;
      case 'optical-bench':
        return <OpticalBenchStudio />;
      case 'measurement-lab':
        return <MeasurementLab />;
      case 'encyclopedia':
      case 'formulas':
      case 'solver':
      case 'unit-converter':
      case 'practice':
        return (
          <LearningHubViews
            section={activeSection}
            questions={questions}
            onOpenExperiment={handleOpenExperiment}
            onNavigate={safeNavigate}
          />
        );
      case 'drawing-studio':
        return <DrawingStudio />;
      case 'formula-editor':
      case 'whiteboard':
      case 'worksheets':
      case 'lab-sheets':
        return <MaterialToolsViews section={activeSection} questions={questions} />;
      case 'student-exam-room':
        return (
          <OnlineExamRoom
            assignmentId={activeExamAssignmentId}
            reviewAttemptId={activeReviewAttemptId}
            availableAssignments={studentData?.assignments || []}
            onBackToTasks={() => safeNavigate('student-tasks')}
            onFinished={() => void refreshLmsData(authUser)}
          />
        );
      case 'question-bank':
      case 'exam-matrix':
      case 'exam-specs':
      case 'exam-builder':
      case 'exam-repo':
      case 'exam-shuffle':
      case 'answer-sheet':
        return (
          <AssessmentSuite
            section={activeSection}
            currentUser={compatUserAccount}
            questions={questions}
            onAddQuestion={(q) => setQuestions((p) => [q, ...p])}
            onUpdateQuestion={(updated) =>
              setQuestions((p) => p.map((item) => (item.id === updated.id ? updated : item)))
            }
            onDeleteQuestion={(id) =>
              setQuestions((p) => p.filter((item) => item.id !== id))
            }
            exams={exams}
            examSets={examSets}
            onAddExam={(ex) => setExams((p) => [ex, ...p])}
            onAddExamBatch={(newExams, newSet) => {
              setExams((p) => [...newExams, ...p]);
              if (newSet) {
                setExamSets((s) => [newSet, ...s]);
              }
            }}
            onAppendToExamSet={(setId, newExams) => {
              setExams((p) => [...newExams, ...p]);
              setExamSets((s) =>
                s.map((item) => {
                  if (item.id !== setId) return item;
                  const extraIds = newExams.map((e) => e.id);
                  const extraCodes = newExams.map((e) => e.examCode || '');
                  return {
                    ...item,
                    examIds: [...item.examIds, ...extraIds],
                    codes: [...item.codes, ...extraCodes],
                    updatedAt: new Date().toISOString().slice(0, 10),
                  };
                })
              );
            }}
            onUpdateExam={(updated) =>
              setExams((p) => p.map((ex) => (ex.id === updated.id ? updated : ex)))
            }
            onUpdateExamSet={(updatedSet) =>
              setExamSets((s) => s.map((item) => (item.id === updatedSet.id ? updatedSet : item)))
            }
            onDeleteExam={(id) => {
              setExams((p) => p.filter((e) => e.id !== id));
              setExamSets((s) =>
                s
                  .map((setItem) => {
                    const idx = setItem.examIds.indexOf(id);
                    if (idx === -1) return setItem;
                    const nextIds = setItem.examIds.filter((eid) => eid !== id);
                    const nextCodes = setItem.codes.filter((_, ci) => ci !== idx);
                    return { ...setItem, examIds: nextIds, codes: nextCodes };
                  })
                  .filter((setItem) => setItem.examIds.length > 0)
              );
            }}
            onDeleteExamsBatch={(ids, removeSetId) => {
              const idSet = new Set(ids);
              setExams((p) => p.filter((e) => !idSet.has(e.id)));
              setExamSets((s) =>
                s
                  .filter((setItem) => setItem.id !== removeSetId)
                  .map((setItem) => {
                    const pairs = setItem.examIds
                      .map((eid, idx) => ({ eid, code: setItem.codes[idx] || '' }))
                      .filter((pair) => !idSet.has(pair.eid));
                    return {
                      ...setItem,
                      examIds: pairs.map((p) => p.eid),
                      codes: pairs.map((p) => p.code),
                    };
                  })
                  .filter((setItem) => setItem.examIds.length > 0)
              );
            }}
            results={results}
            onAddResult={(r) => setResults((p) => [r, ...p])}
            students={compatStudents}
          />
        );
      case 'results':
      case 'teacher-overview':
      case 'classes':
      case 'students':
      case 'assignments':
      case 'assign-homework':
      case 'assign-test':
      case 'online-exam-admin':
      case 'assign-lab':
      case 'monitoring':
      case 'grading':
      case 'reports':
      case 'student-overview':
      case 'student-tasks':
      case 'student-lab-reports':
      case 'student-notifications':
      case 'account':
        return (
          <ManagementSuite
            section={activeSection as ManagementSectionId}
            authUser={authUser}
            mustChangePassword={mustChangePassword}
            teacherData={teacherData}
            studentData={studentData}
            exams={exams}
            examSets={examSets}
            questions={questions}
            onAuthenticated={handleAuthenticated}
            onLoggedOut={handleLoggedOut}
            onRefreshData={() => void refreshLmsData(authUser)}
            onOpenExperiment={handleOpenExperiment}
            onEnterExamRoom={handleEnterExamRoom}
            onNavigate={safeNavigate}
          />
        );
      case 'offline-manager':
        return (
          <OfflineManagerPage
            authUser={authUser}
            isOnline={isOnline}
            onVerifyConnection={verifyConnection}
            onSyncPhaseChange={setSyncResult}
            onAfterSyncSuccess={() => void refreshLmsData(authUser)}
            onCheckUpdate={checkForUpdates}
            checkingUpdate={checking}
          />
        );
      case 'user-guide':
        return <UserGuidePage onNavigate={safeNavigate} />;
      case 'oscilloscope':
        return <OscilloscopeAudioLab />;
      case 'sensor-lab':
        return <SensorLabPage />;
      case 'video-tracker':
        return <VideoMotionTracker />;
      case 'power-grid':
        return <PowerGridStudio />;
      case 'physics-games':
        return <PhysicsGamesHub questions={questions} />;
      case 'abcd-cards':
        return <ABCDCardScannerPage />;
      case 'physics-benchmark':
        return <PhysicsBenchmarkPage />;
      default:
        return null;
    }
  };

  void snapshots;

  const isWideWorkspace = WORKSPACE_SECTIONS.includes(activeSection);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={activeSection}
        role={authUser ? authUser.role : 'visitor'}
        unreadNotificationCount={unreadNotifCount}
        pendingSyncCount={pendingSyncCount}
        onNavigate={safeNavigate}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopHeader
          authUser={authUser}
          connectivityStatus={connectivityStatus}
          pendingSyncCount={pendingSyncCount}
          onNavigate={safeNavigate}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenExperiment={handleOpenExperiment}
          onOpenSim3D={handleOpenSim3D}
        />

        <main
          className={`flex-1 px-4 sm:px-6 py-4 w-full mx-auto flex flex-col justify-between print:hidden ${
            isWideWorkspace ? 'max-w-[1680px]' : 'max-w-[1440px]'
          }`}
        >
          <div className="flex-1">{renderSection()}</div>
          <Footer />
        </main>
      </div>

      {/* Thông báo cập nhật PWA thống nhất (không che khuất vùng thực hành, không chồng lấp popup) */}
      {(pwaPhase === 'available' ||
        pwaPhase === 'saving' ||
        pwaPhase === 'activating' ||
        pwaPhase === 'reloading' ||
        pwaPhase === 'success' ||
        pwaPhase === 'offline' ||
        pwaPhase === 'error') && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-[70] pointer-events-auto max-w-sm bg-white border rounded-2xl shadow-xl p-4 space-y-2.5 print:hidden ${
            pwaPhase === 'error'
              ? 'border-rose-300'
              : pwaPhase === 'offline'
              ? 'border-amber-300'
              : pwaPhase === 'success'
              ? 'border-emerald-300'
              : 'border-sky-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              {pwaPhase === 'available' && 'Có phiên bản mới'}
              {(pwaPhase === 'saving' || pwaPhase === 'activating' || pwaPhase === 'reloading') &&
                'Đang cập nhật'}
              {pwaPhase === 'success' && 'Cập nhật thành công'}
              {(pwaPhase === 'offline' || pwaPhase === 'error') && 'Chưa thể cập nhật'}
            </div>
            {!updating && (
              <button
                type="button"
                onClick={pwaPhase === 'success' ? dismissSuccess : deferUpdate}
                className="p-0.5 text-slate-400 hover:text-slate-700"
                aria-label="Đóng thông báo cập nhật"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p
            className={`text-xs leading-relaxed ${
              pwaPhase === 'error'
                ? 'text-rose-700'
                : pwaPhase === 'offline'
                ? 'text-amber-800'
                : pwaPhase === 'success'
                ? 'text-emerald-800'
                : 'text-slate-600'
            }`}
          >
            {pwaPhase === 'available' &&
              'Phiên bản mới đã sẵn sàng. Cập nhật không làm mất dữ liệu đã lưu.'}
            {(pwaPhase === 'saving' || pwaPhase === 'activating' || pwaPhase === 'reloading') &&
              'Đang lưu dữ liệu và kích hoạt phiên bản mới. Vui lòng chờ.'}
            {pwaPhase === 'success' && 'Ứng dụng đã được cập nhật lên phiên bản mới.'}
            {pwaPhase === 'offline' &&
              (pwaErrorMessage ||
                'Không thể cập nhật do mất kết nối mạng. Phiên bản hiện tại vẫn có thể sử dụng.')}
            {pwaPhase === 'error' &&
              (pwaErrorMessage ||
                'Không thể hoàn tất cập nhật. Phiên bản hiện tại vẫn có thể sử dụng.')}
          </p>

          {(pwaPhase === 'available' || pwaPhase === 'offline' || pwaPhase === 'error') && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={updating}
                onClick={() =>
                  void (pwaPhase === 'available' ? applyUpdate() : retryUpdate())
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
                {pwaPhase === 'available' ? 'Cập nhật ngay' : 'Thử lại'}
              </button>
              <button
                type="button"
                onClick={deferUpdate}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium"
              >
                Để sau
              </button>
            </div>
          )}
        </div>
      )}

      {/* Nhắc nhẹ khi có mạng trở lại và còn dữ liệu thực hành chưa đồng bộ */}
      {(pwaPhase === 'idle' || pwaPhase === 'deferred' || pwaPhase === 'checking') &&
        isOnline &&
        pendingSyncCount > 0 &&
        !dismissedPendingToast &&
        activeSection !== 'offline-manager' && (
          <div className="fixed bottom-4 right-4 z-40 max-w-sm bg-white border border-emerald-200 rounded-2xl shadow-lg p-3.5 flex items-center gap-3 print:hidden">
            <CloudUpload className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900">
                Có {pendingSyncCount} bài thực hành chưa đồng bộ
              </div>
              <div className="text-[11px] text-slate-600">
                Mở Quản lý dữ liệu ngoại tuyến để đồng bộ vào tài khoản của bạn.
              </div>
            </div>
            <button
              type="button"
              onClick={() => safeNavigate('offline-manager')}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
            >
              Đồng bộ
            </button>
            <button
              type="button"
              onClick={() => setDismissedPendingToast(true)}
              className="p-0.5 text-slate-400 hover:text-slate-700"
              aria-label="Ẩn thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
    </div>
  );
}
