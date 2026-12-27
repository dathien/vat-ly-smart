import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Box,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Send,
  Sigma,
} from 'lucide-react';
import { CURRICULUM_DATA } from '../data/curriculum';
import { ALL_EXPERIMENTS } from '../data/experiments';
import { FORMULAS_DATA, QUESTION_BANK_DATA } from '../data/knowledgeAndBank';
import { SIMULATIONS_3D } from '../data/simulations3d';
import { lmsApi } from '../services/lmsApi';
import { AuthUserProfile } from '../types/lms';
import { CurriculumLesson, GradeLevel, KnowledgeType, QuestionItem } from '../types/physics';
import { getLessonMapping } from '../utils/curriculumMapping';
import { renderLatexToHtml, renderRichContentToHtml } from '../utils/mathUtils';
import { exportLessonAsScorm12Zip } from '../utils/scormExport';

export interface LessonReturnContext {
  grade: GradeLevel;
  lessonId: string;
  lessonTitle: string;
}

interface CurriculumPageProps {
  grade: GradeLevel;
  initialLessonId?: string | null;
  currentAuthUser?: AuthUserProfile | null;
  questions?: QuestionItem[];
  onOpenExperiment: (expId: string, context?: LessonReturnContext) => void;
  onOpenSim3D: (simId: string, context?: LessonReturnContext) => void;
}

const KNOWLEDGE_LABEL: Record<KnowledgeType, string> = {
  'chinh-khoa': 'Kiến thức chính khóa',
  'chuyen-de': 'Chuyên đề học tập',
  'on-tap': 'Ôn tập nền tảng',
  'mo-rong': 'Khám phá mở rộng',
};

type LessonTabId =
  | 'knowledge'
  | 'lab2d'
  | 'sim3d'
  | 'formulas'
  | 'practice'
  | 'quiz'
  | 'lab-report';

const LESSON_TABS: { id: LessonTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'knowledge', label: '1. Kiến thức trọng tâm', icon: BookOpen },
  { id: 'lab2d', label: '2. Thí nghiệm 2D', icon: FlaskConical },
  { id: 'sim3d', label: '3. Mô phỏng 3D', icon: Box },
  { id: 'formulas', label: '4. Công thức cần nhớ', icon: Sigma },
  { id: 'practice', label: '5. Bài tập vận dụng', icon: FileText },
  { id: 'quiz', label: '6. Kiểm tra kiến thức', icon: HelpCircle },
  { id: 'lab-report', label: '7. Báo cáo thực hành', icon: ClipboardList },
];

export const CurriculumPage: React.FC<CurriculumPageProps> = ({
  grade,
  initialLessonId,
  currentAuthUser,
  questions,
  onOpenExperiment,
  onOpenSim3D,
}) => {
  const [semesterFilter, setSemesterFilter] = useState<'all' | 1 | 2 | 'Chuyên đề'>('all');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(initialLessonId || null);
  const [activeTab, setActiveTab] = useState<LessonTabId>('knowledge');

  React.useEffect(() => {
    if (initialLessonId) {
      setSelectedLessonId(initialLessonId);
    }
  }, [initialLessonId]);

  const curriculum = CURRICULUM_DATA.find((c) => c.grade === grade) || CURRICULUM_DATA[0];
  const allQuestions = questions && questions.length > 0 ? questions : QUESTION_BANK_DATA;

  const chapters = curriculum.chapters.filter(
    (ch) => semesterFilter === 'all' || ch.semester === semesterFilter
  );

  const allLessonsFlat = useMemo(
    () => chapters.flatMap((ch) => ch.lessons.map((l) => ({ chapter: ch, lesson: l }))),
    [chapters]
  );

  const currentPair =
    allLessonsFlat.find((x) => x.lesson.id === selectedLessonId) || allLessonsFlat[0];
  const activeLesson: CurriculumLesson | undefined = currentPair?.lesson;
  const activeChapter = currentPair?.chapter;

  // Quick Quiz state inside Tab 6
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Lab Report state inside Tab 7 (Student writes their own hypothesis, trials, analysis, conclusion)
  const [reportHypothesis, setReportHypothesis] = useState('');
  const [reportTrials, setReportTrials] = useState<{ index: number; x: number; y: number; note: string }[]>([
    { index: 1, x: 0, y: 0, note: '' },
  ]);
  const [reportAnalysis, setReportAnalysis] = useState('');
  const [reportConclusion, setReportConclusion] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportMsg, setReportMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeMapping = useMemo(
    () => getLessonMapping(activeLesson?.id),
    [activeLesson]
  );

  const lessonExperiments = activeMapping?.experiments2D || [];
  const lessonSims = activeMapping?.sims3D || [];

  const visibleTabs = useMemo(
    () =>
      LESSON_TABS.filter((t) => {
        if (t.id === 'lab2d') return lessonExperiments.length > 0;
        if (t.id === 'sim3d') return lessonSims.length > 0;
        return true;
      }),
    [lessonExperiments.length, lessonSims.length]
  );

  React.useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab('knowledge');
    }
  }, [visibleTabs, activeTab]);

  const lessonReturnContext: LessonReturnContext | undefined = activeLesson
    ? {
        grade,
        lessonId: activeLesson.id,
        lessonTitle: `${activeLesson.lessonNumber ? `${activeLesson.lessonNumber}: ` : ''}${activeLesson.title}`,
      }
    : undefined;

  const lessonFormulas = useMemo(() => {
    if (!activeLesson) return [];
    if (activeLesson.formulaIds?.length) {
      return FORMULAS_DATA.filter((f) => activeLesson.formulaIds!.includes(f.id));
    }
    return FORMULAS_DATA.filter((f) => f.grade === grade);
  }, [activeLesson, grade]);

  const lessonQuestions = useMemo(() => {
    const byGrade = allQuestions.filter((q) => q.grade === grade);
    const mcOnly = byGrade.filter((q) => q.format === 'trac-nghiem');
    return (mcOnly.length >= 3 ? mcOnly : byGrade).slice(0, 6);
  }, [allQuestions, grade]);

  const handleSubmitLabReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportMsg(null);
    if (!currentAuthUser) {
      setReportMsg({
        type: 'err',
        text: 'Vui lòng đăng nhập tài khoản Học sinh hoặc Giáo viên ở Trang chủ để nộp báo cáo thực hành.',
      });
      return;
    }
    if (!reportConclusion.trim() || !reportHypothesis.trim()) {
      setReportMsg({
        type: 'err',
        text: 'Bạn cần tự nhập Giả thuyết và Kết luận khoa học của riêng mình trước khi nộp.',
      });
      return;
    }
    const primaryExp = lessonExperiments[0];
    setReportSubmitting(true);
    try {
      await lmsApi.submitLabReport({
        grade,
        lessonTitle: activeLesson?.title || '',
        experimentId: primaryExp?.id || activeLesson?.id || 'custom-lab',
        experimentCode: primaryExp?.code || activeLesson?.lessonNumber || 'LAB',
        experimentTitle: primaryExp?.title || activeLesson?.title || 'Báo cáo thực hành',
        goal: activeLesson?.labGoal || activeLesson?.objectives[0] || '',
        hypothesis: reportHypothesis.trim(),
        params: {},
        trials: reportTrials,
        analysisAnswer: reportAnalysis.trim(),
        conclusion: reportConclusion.trim(),
      });
      setReportMsg({
        type: 'ok',
        text: 'Đã nộp Báo cáo thực hành lên hệ thống thành công! Giáo viên có thể xem và chấm rubric.',
      });
    } catch (err: unknown) {
      setReportMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể nộp báo cáo thực hành.',
      });
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Semester Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-sky-700 uppercase tracking-wider">
            Chương trình GDPT 2018 · {curriculum.bookSeries}
          </div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2 mt-1">
            <GraduationCap className="w-6 h-6 text-sky-600" />
            Vật lí Lớp {grade} — Hệ thống Bài học 7 phân hệ
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 1, 2, 'Chuyên đề'] as const).map((sem) => (
            <button
              key={String(sem)}
              onClick={() => {
                setSemesterFilter(sem);
                setSelectedLessonId(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                semesterFilter === sem
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {sem === 'all' ? 'Tất cả' : sem === 'Chuyên đề' ? 'Chuyên đề & Mở rộng' : `Học kỳ ${sem}`}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Chapter/Lesson Explorer + 7-Tab Lesson Study Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Navigation: Chapters & Lessons */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-3 space-y-3 max-h-[760px] overflow-y-auto">
          {chapters.map((ch) => (
            <div key={ch.id} className="space-y-1.5">
              <div className="px-2 py-1.5 rounded-lg bg-slate-100">
                <div className="text-[11px] font-semibold text-sky-700 uppercase">
                  {ch.semester === 'Chuyên đề' ? KNOWLEDGE_LABEL[ch.knowledgeType] : `Học kỳ ${ch.semester}`}
                </div>
                <div className="text-xs font-bold text-slate-900">{ch.title}</div>
              </div>
              <div className="space-y-1 pl-1">
                {ch.lessons.map((lesson) => {
                  const selected = activeLesson?.id === lesson.id;
                  return (
                    <button
                      key={lesson.id}
                      onClick={() => {
                        setSelectedLessonId(lesson.id);
                        setQuizSubmitted(false);
                        setQuizAnswers({});
                        setReportMsg(null);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors border ${
                        selected
                          ? 'bg-sky-50 border-sky-400 text-sky-900 font-semibold'
                          : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {lesson.lessonNumber ? `${lesson.lessonNumber}: ` : ''}
                          {lesson.title}
                        </span>
                        {lesson.isPracticalLab && (
                          <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            Thực hành
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Right Detail Workspace: 7 Integrated Lesson Tabs */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {activeLesson ? (
            <>
              <div className="p-5 border-b border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-sky-700">
                    {activeChapter?.title} · {KNOWLEDGE_LABEL[activeLesson.knowledgeType]}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {lessonExperiments.length > 0 && <span>{lessonExperiments.length} thí nghiệm 2D</span>}
                    {lessonExperiments.length > 0 && lessonSims.length > 0 && <span>·</span>}
                    {lessonSims.length > 0 && <span>{lessonSims.length} mô phỏng 3D</span>}
                    {lessonExperiments.length === 0 && lessonSims.length === 0 && (
                      <span>Bài học lý thuyết / trực quan</span>
                    )}
                    {activeChapter && (
                      <button
                        type="button"
                        onClick={() =>
                          void exportLessonAsScorm12Zip({
                            grade,
                            chapter: activeChapter,
                            lesson: activeLesson,
                            bookSeries: curriculum.bookSeries,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-700 font-semibold text-[11px] ml-1"
                        title="Xuất gói bài học chuẩn SCORM 1.2 (imsmanifest.xml + LMS API)"
                      >
                        <Download className="w-3 h-3" /> Xuất SCORM 1.2
                      </button>
                    )}
                  </div>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {activeLesson.lessonNumber ? `${activeLesson.lessonNumber}: ` : ''}
                  {activeLesson.title}
                </h2>
              </div>

              {/* Adaptive Lesson Tabs (hide empty 2D/3D tabs) */}
              <div className="flex flex-wrap gap-1 px-4 py-2.5 border-b border-slate-200 bg-white">
                {visibleTabs.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-5 space-y-4">
                {activeTab === 'knowledge' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 mb-2">Mục tiêu cần đạt (GDPT 2018)</h3>
                      <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700">
                        {activeLesson.objectives.map((o, idx) => (
                          <li key={idx}>{o}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
                      <h3 className="text-sm font-bold text-sky-950">Tóm tắt kiến thức trọng tâm</h3>
                      {activeLesson.knowledgeSummary && activeLesson.knowledgeSummary.length > 0 ? (
                        <ul className="list-disc pl-5 space-y-1.5 text-sm text-sky-900">
                          {activeLesson.knowledgeSummary.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-sky-900">
                          Nội dung tóm tắt chi tiết mục phụ đang được tổng hợp chuẩn hóa từ SGK Kết nối tri thức; học sinh có thể chuyển sang tab Thí nghiệm 2D, Công thức và Bài tập để thực hành ngay các kiến thức cốt lõi của bài.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'lab2d' && (
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-slate-900">
                      Thí nghiệm ảo 2D gắn với bài học ({lessonExperiments.length})
                    </div>
                    {lessonExperiments.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        Bài học lý thuyết/tổng hợp này chưa gắn thí nghiệm 2D riêng; hãy chuyển sang mục <strong>Phòng Lab</strong> để mở kho {ALL_EXPERIMENTS.length} thí nghiệm tương tác.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {lessonExperiments.map((exp) => (
                          <div key={exp.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                            <div className="text-xs font-mono font-bold text-sky-700">[{exp.code}]</div>
                            <div className="text-sm font-bold text-slate-900">{exp.title}</div>
                            <p className="text-xs text-slate-600 leading-relaxed">{exp.summary}</p>
                            <button
                              onClick={() => onOpenExperiment(exp.id, lessonReturnContext)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                            >
                              <FlaskConical className="w-3.5 h-3.5" /> Mở phòng Thí nghiệm 2D
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'sim3d' && (
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-slate-900">
                      Mô phỏng 3D WebGL liên quan ({lessonSims.length})
                    </div>
                    {lessonSims.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        Chủ đề này chưa gán mô hình 3D chuyên biệt; bạn vẫn có thể khám phá {SIMULATIONS_3D.length} mô hình không gian tại mục <strong>Mô phỏng 3D</strong>.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {lessonSims.map((sim) => (
                          <div key={sim.id} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2.5">
                            <div className="text-xs font-mono font-bold text-indigo-700">3D #{sim.index}</div>
                            <div className="text-sm font-bold text-slate-900">{sim.title}</div>
                            <p className="text-xs text-slate-600 leading-relaxed">{sim.description}</p>
                            <button
                              onClick={() => onOpenSim3D(sim.id, lessonReturnContext)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                            >
                              <Box className="w-3.5 h-3.5" /> Mở không gian 3D
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'formulas' && (
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-slate-900">Công thức Vật lí cần nhớ</div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {lessonFormulas.map((f) => (
                        <div key={f.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                          <div className="text-xs font-bold text-sky-700">{f.topic}</div>
                          <div className="text-sm font-bold text-slate-900">{f.title}</div>
                          <div
                            className="p-2.5 rounded-lg bg-white border border-slate-200 text-sm overflow-x-auto"
                            dangerouslySetInnerHTML={{
                              __html: renderLatexToHtml(f.latexExpression || f.expression, true),
                            }}
                          />
                          <div className="text-[11px] text-slate-600">{f.condition}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'practice' && (
                  <div className="space-y-3">
                    <div className="text-sm font-bold text-slate-900">Bài tập vận dụng & Lời giải mẫu (Lớp {grade})</div>
                    <div className="space-y-3">
                      {lessonQuestions.slice(0, 4).map((q, idx) => (
                        <div key={q.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                          <div className="text-xs font-bold text-sky-700">
                            Câu {idx + 1} · {q.chapter}
                          </div>
                          <div
                            className="text-sm text-slate-900 pls-rich-content"
                            dangerouslySetInnerHTML={{ __html: renderRichContentToHtml(q.prompt) }}
                          />
                          {q.solution && (
                            <details className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                              <summary className="font-semibold cursor-pointer">Xem hướng dẫn giải chi tiết</summary>
                              <div
                                className="mt-2 pls-rich-content"
                                dangerouslySetInnerHTML={{ __html: renderRichContentToHtml(q.solution) }}
                              />
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'quiz' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold text-slate-900">Kiểm tra nhanh kiến thức (Lớp {grade})</div>
                      {quizSubmitted && (
                        <span className="text-xs font-bold px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Đúng:{' '}
                          {
                            lessonQuestions.filter(
                              (q) => q.format === 'trac-nghiem' && quizAnswers[q.id] === q.correctIndex
                            ).length
                          }
                          /{lessonQuestions.filter((q) => q.format === 'trac-nghiem').length} câu
                        </span>
                      )}
                    </div>
                    <div className="space-y-3">
                      {lessonQuestions
                        .filter((q) => q.format === 'trac-nghiem' && q.options)
                        .map((q, idx) => (
                          <div key={q.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                            <div
                              className="text-sm font-medium text-slate-900 pls-rich-content"
                              dangerouslySetInnerHTML={{ __html: `<strong>Câu ${idx + 1}:</strong> ${renderRichContentToHtml(q.prompt)}` }}
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options!.map((opt, optIdx) => {
                                const chosen = quizAnswers[q.id] === optIdx;
                                const isRight = quizSubmitted && q.correctIndex === optIdx;
                                const isWrong = quizSubmitted && chosen && q.correctIndex !== optIdx;
                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    disabled={quizSubmitted}
                                    onClick={() => setQuizAnswers((p) => ({ ...p, [q.id]: optIdx }))}
                                    className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                                      isRight
                                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                                        : isWrong
                                        ? 'bg-rose-50 border-rose-400 text-rose-900'
                                        : chosen
                                        ? 'bg-sky-50 border-sky-500 text-sky-900 font-semibold'
                                        : 'bg-white border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    <span dangerouslySetInnerHTML={{ __html: renderRichContentToHtml(opt) }} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setQuizSubmitted(true)}
                        className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Chấm bài kiểm tra nhanh
                      </button>
                      {quizSubmitted && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuizSubmitted(false);
                            setQuizAnswers({});
                          }}
                          className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Làm lại
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'lab-report' && (
                  <form onSubmit={handleSubmitLabReport} className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 space-y-1">
                      <div className="font-bold">Mục tiêu thực hành:</div>
                      <div>{activeLesson.labGoal || activeLesson.objectives[0]}</div>
                    </div>

                    {reportMsg && (
                      <div
                        className={`p-3 rounded-lg border text-xs font-medium ${
                          reportMsg.type === 'ok'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {reportMsg.text}
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-800">
                        1. Giả thuyết khoa học (Học sinh tự đề xuất trước khi đo) *
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={reportHypothesis}
                        onChange={(e) => setReportHypothesis(e.target.value)}
                        placeholder="Ví dụ: Khi tăng góc nghiêng hoặc thay đổi tham số X thì đại lượng Y sẽ biến thiên theo quy luật..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-800">
                          2. Bảng số liệu đo được từ thí nghiệm 2D/3D
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTrials((p) => [
                              ...p,
                              { index: p.length + 1, x: 0, y: 0, note: '' },
                            ])
                          }
                          className="px-2.5 py-1 rounded border border-slate-200 text-xs font-semibold text-sky-700 hover:bg-sky-50"
                        >
                          + Thêm dòng đo
                        </button>
                      </div>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600">
                            <tr>
                              <th className="px-2 py-1.5 text-left">Lần đo</th>
                              <th className="px-2 py-1.5 text-left">Tham số X</th>
                              <th className="px-2 py-1.5 text-left">Kết quả đo Y</th>
                              <th className="px-2 py-1.5 text-left">Ghi chú / Sai số</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {reportTrials.map((tr, idx) => (
                              <tr key={idx}>
                                <td className="px-2 py-1.5 font-mono">#{tr.index}</td>
                                <td className="px-2 py-1">
                                  <input
                                    type="number"
                                    step="any"
                                    value={tr.x}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setReportTrials((p) =>
                                        p.map((item, i) => (i === idx ? { ...item, x: val } : item))
                                      );
                                    }}
                                    className="w-24 px-2 py-1 rounded border border-slate-200 font-mono"
                                  />
                                </td>
                                <td className="px-2 py-1">
                                  <input
                                    type="number"
                                    step="any"
                                    value={tr.y}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setReportTrials((p) =>
                                        p.map((item, i) => (i === idx ? { ...item, y: val } : item))
                                      );
                                    }}
                                    className="w-24 px-2 py-1 rounded border border-slate-200 font-mono"
                                  />
                                </td>
                                <td className="px-2 py-1">
                                  <input
                                    value={tr.note}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setReportTrials((p) =>
                                        p.map((item, i) => (i === idx ? { ...item, note: val } : item))
                                      );
                                    }}
                                    placeholder="Nhận xét sai số..."
                                    className="w-full px-2 py-1 rounded border border-slate-200"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-800">
                        3. Phân tích đồ thị & Nguyên nhân sai số
                      </label>
                      <textarea
                        rows={2}
                        value={reportAnalysis}
                        onChange={(e) => setReportAnalysis(e.target.value)}
                        placeholder="Giải thích dạng đồ thị thu được và đánh giá sai số dụng cụ / ngẫu nhiên..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-800">
                        4. Kết luận của học sinh (Tự viết — Hệ thống không tự điền sẵn) *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={reportConclusion}
                        onChange={(e) => setReportConclusion(e.target.value)}
                        placeholder="Từ số liệu đo được, rút ra kết luận đối chiếu với giả thuyết ban đầu..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={reportSubmitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {reportSubmitting ? 'Đang gửi báo cáo...' : 'Nộp Báo cáo thực hành'}
                    </button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              Chọn một bài học bên trái để xem nội dung chi tiết.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
