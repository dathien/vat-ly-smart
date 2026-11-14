/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useState } from 'react';
import { AssessmentSuite } from './components/assessment/AssessmentSuite';
import { CurriculumPage } from './components/CurriculumPage';
import { HomePage } from './components/HomePage';
import { LabHubPage } from './components/lab/LabHubPage';
import { Footer } from './components/layout/Footer';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { LearningHubViews } from './components/learning/LearningHubViews';
import { ManagementSuite } from './components/management/ManagementSuite';
import { DrawingStudio } from './components/materials/DrawingStudio';
import { MaterialToolsViews } from './components/materials/MaterialToolsViews';
import { Space3DPage } from './components/space3d/Space3DPage';
import { CircuitStudio } from './components/studios/CircuitStudio';
import { ElectricFieldLab } from './components/studios/ElectricFieldLab';
import { MeasurementLab } from './components/studios/MeasurementLab';
import { OpticalBenchStudio } from './components/studios/OpticalBenchStudio';
import {
  DEMO_ACCOUNTS,
  INITIAL_ASSIGNMENTS,
  INITIAL_CLASSES,
  INITIAL_EXAM_PAPERS,
  INITIAL_RESULTS,
  INITIAL_STUDENTS,
  QUESTION_BANK_DATA,
} from './data/knowledgeAndBank';
import {
  AssignmentTask,
  ClassGroup,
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

const PARENT_ALLOWED: NavSectionId[] = ['home', 'results', 'account'];
const TEACHER_ONLY: NavSectionId[] = [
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
  'classes',
  'students',
  'reports',
];

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserAccount>(() =>
    loadStored('pls2026_user', DEMO_ACCOUNTS[0])
  );
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [pendingExpId, setPendingExpId] = useState<string | null>(null);
  const [pendingSim3dId, setPendingSim3dId] = useState<string | null>(null);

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

    // Preserve ALL teacher-created exams. Replace only untouched legacy 4-question default seeds if new seeds are missing.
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
  const [classes, setClasses] = useState<ClassGroup[]>(() =>
    loadStored('pls2026_classes', INITIAL_CLASSES)
  );
  const [students, setStudents] = useState<StudentRecord[]>(() =>
    loadStored('pls2026_students', INITIAL_STUDENTS)
  );
  const [assignments, setAssignments] = useState<AssignmentTask[]>(() =>
    loadStored('pls2026_assignments', INITIAL_ASSIGNMENTS)
  );
  const [snapshots, setSnapshots] = useState<SavedLabSnapshot[]>(() =>
    loadStored('pls2026_snapshots', [])
  );

  useEffect(() => {
    localStorage.setItem('pls2026_user', JSON.stringify(currentUser));
  }, [currentUser]);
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
    localStorage.setItem('pls2026_classes', JSON.stringify(classes));
  }, [classes]);
  useEffect(() => {
    localStorage.setItem('pls2026_students', JSON.stringify(students));
  }, [students]);
  useEffect(() => {
    localStorage.setItem('pls2026_assignments', JSON.stringify(assignments));
  }, [assignments]);
  useEffect(() => {
    localStorage.setItem('pls2026_snapshots', JSON.stringify(snapshots));
  }, [snapshots]);

  const safeNavigate = (target: NavSectionId) => {
    if (currentUser.role === 'parent' && !PARENT_ALLOWED.includes(target)) {
      setActiveSection('results');
      return;
    }
    if (currentUser.role === 'student' && TEACHER_ONLY.includes(target)) {
      setActiveSection('home');
      return;
    }
    if (target !== 'lab-hub') setPendingExpId(null);
    if (target !== 'space-3d') setPendingSim3dId(null);
    setActiveSection(target);
  };

  const handleSwitchAccount = (acc: UserAccount) => {
    setCurrentUser(acc);
    if (acc.role === 'parent' && !PARENT_ALLOWED.includes(activeSection)) {
      setActiveSection('results');
    } else if (acc.role === 'student' && TEACHER_ONLY.includes(activeSection)) {
      setActiveSection('home');
    }
  };

  const handleOpenExperiment = (expId: string) => {
    if (currentUser.role === 'parent') return;
    setPendingExpId(expId);
    setActiveSection('lab-hub');
  };

  const handleOpenSim3D = (simId: string) => {
    if (currentUser.role === 'parent') return;
    setPendingSim3dId(simId);
    setActiveSection('space-3d');
  };

  const handleMarkLabCompleted = (expId: string) => {
    const stuId = currentUser.linkedStudentId || 'stu-01';
    setStudents((prev) =>
      prev.map((s) =>
        s.id === stuId && !s.completedLabIds.includes(expId)
          ? { ...s, completedLabIds: [...s.completedLabIds, expId] }
          : s
      )
    );
  };

  const activeStudent = students.find((s) => s.id === (currentUser.linkedStudentId || 'stu-01'));

  const renderSection = () => {
    switch (activeSection) {
      case 'home':
        return (
          <HomePage
            currentUser={currentUser}
            accounts={DEMO_ACCOUNTS}
            onSwitchAccount={handleSwitchAccount}
            onNavigate={safeNavigate}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'grade-10':
        return (
          <CurriculumPage
            grade={10}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'grade-11':
        return (
          <CurriculumPage
            grade={11}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'grade-12':
        return (
          <CurriculumPage
            grade={12}
            onOpenExperiment={handleOpenExperiment}
            onOpenSim3D={handleOpenSim3D}
          />
        );
      case 'lab-hub':
        return (
          <LabHubPage
            role={currentUser.role}
            initialExperimentId={pendingExpId}
            onClearInitial={() => setPendingExpId(null)}
            onSaveSnapshot={(snap) => setSnapshots((prev) => [snap, ...prev.slice(0, 29)])}
            onMarkCompleted={handleMarkLabCompleted}
            completedIds={activeStudent?.completedLabIds || []}
          />
        );
      case 'space-3d':
        return <Space3DPage initialSimId={pendingSim3dId} />;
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
      case 'question-bank':
      case 'exam-matrix':
      case 'exam-specs':
      case 'exam-builder':
      case 'exam-repo':
      case 'exam-shuffle':
      case 'answer-sheet':
      case 'results':
        return (
          <AssessmentSuite
            section={activeSection}
            currentUser={currentUser}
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
            students={students}
          />
        );
      case 'classes':
      case 'students':
      case 'assignments':
      case 'reports':
      case 'account':
        return (
          <ManagementSuite
            section={activeSection}
            currentUser={currentUser}
            accounts={DEMO_ACCOUNTS}
            onSwitchAccount={handleSwitchAccount}
            classes={classes}
            onAddClass={(c) => setClasses((p) => [...p, c])}
            students={students}
            onUpdateStudentComment={(sid, comment) =>
              setStudents((p) => p.map((s) => (s.id === sid ? { ...s, teacherComment: comment } : s)))
            }
            assignments={assignments}
            onAddAssignment={(task) => setAssignments((p) => [task, ...p])}
            onMarkSubmitted={(taskId, studentId) =>
              setAssignments((p) =>
                p.map((t) =>
                  t.id === taskId && !t.submittedStudentIds.includes(studentId)
                    ? { ...t, submittedStudentIds: [...t.submittedStudentIds, studentId] }
                    : t
                )
              )
            }
            onOpenExperiment={handleOpenExperiment}
            results={results}
          />
        );
      default:
        return null;
    }
  };

  // Expose saved snapshots count subtly in document title if needed; keep UI free of clutter
  void snapshots;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={activeSection}
        role={currentUser.role}
        onNavigate={safeNavigate}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopHeader
          currentUser={currentUser}
          accounts={DEMO_ACCOUNTS}
          onSwitchAccount={handleSwitchAccount}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenExperiment={handleOpenExperiment}
          onOpenSim3D={handleOpenSim3D}
        />

        <main className="flex-1 px-4 sm:px-6 py-5 max-w-[1440px] w-full mx-auto flex flex-col justify-between print:hidden">
          <div className="flex-1">{renderSection()}</div>
          <Footer />
        </main>
      </div>
    </div>
  );
}
