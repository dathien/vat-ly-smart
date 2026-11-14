import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FilePlus2,
  FileSpreadsheet,
  Info,
  Layers,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  CognitiveLevel,
  ExamPaper,
  ExamSet,
  ExamType,
  GradeLevel,
  QuestionFormat,
  QuestionItem,
  UserAccount,
} from '../../types/physics';
import {
  buildMasterAnswerKeyMatrix,
  buildSequentialExamCodes,
  checkVariantEquivalency,
  formatCodePreviewList,
  generateMultiCodeExamSet,
  sortExamsByCode,
  stripOptionPrefix,
  validateMultiCodeSetup,
} from '../../utils/examShuffleEngine';
import {
  EXAM_TYPE_LABELS,
  cloneQuestionItem,
  computeCognitiveAndFormatStats,
  computeDefaultQuestionScores,
  computeExamTotalScore,
  duplicateExamPaper,
  generateSpecsFromQuestions,
  getQuestionScore,
  recomputeMatrixFromQuestions,
  resolveExamQuestions,
  syncExamOnSave,
  validateExamCompleteness,
} from '../../utils/examSync';
import {
  DocxExportMode,
  exportExamSetDocxZip,
  exportExamSetPackageZip,
  exportExamToDocx,
  exportExamToPdfFile,
  exportMasterAnswerKeyToDocx,
  exportMasterAnswerKeyToPdfFile,
  exportMasterAnswerKeyToXlsx,
  exportMergedExamSetToDocx,
  exportMergedExamSetToPdfFile,
  printExamA4,
  printExamSetA4,
  printMasterAnswerKeyA4,
} from '../../utils/exportUtils';
import { MathFormula, MathText } from '../common/MathText';
import { PhysicsMathEditor } from '../common/PhysicsMathEditor';
import { PhysicsRichEditor } from '../common/PhysicsRichEditor';
import {
  CircuitDiagramEditor,
  GraphDataEditor,
  ImageAttachmentEditor,
  PhysicsCircuitSvg,
  PhysicsGraphSvg,
  PhysicsTableView,
  TableDataEditor,
} from '../common/PhysicsVisuals';

interface ExamRepositorySuiteProps {
  currentUser: UserAccount;
  exams: ExamPaper[];
  examSets?: ExamSet[];
  bankQuestions: QuestionItem[];
  onAddExam: (exam: ExamPaper) => void;
  onAddExamBatch?: (newExams: ExamPaper[], newSet?: ExamSet) => void;
  onAppendToExamSet?: (setId: string, newExams: ExamPaper[]) => void;
  onUpdateExam: (exam: ExamPaper) => void;
  onUpdateExamSet?: (updatedSet: ExamSet) => void;
  onDeleteExam: (id: string) => void;
  onDeleteExamsBatch?: (ids: string[], removeSetId?: string) => void;
}

type ViewTab = 'paper' | 'answers' | 'solutions' | 'matrix' | 'specs' | 'info';
type SetViewTab = 'codes' | 'master-key' | 'add-codes';

const LEVEL_LABELS: Record<CognitiveLevel, string> = {
  'nhan-biet': 'Nhận biết',
  'thong-hieu': 'Thông hiểu',
  'van-dung': 'Vận dụng',
  'van-dung-cao': 'Vận dụng cao',
};

const FORMAT_LABELS: Record<QuestionFormat, string> = {
  'trac-nghiem': 'Nhiều lựa chọn',
  'dung-sai': 'Đúng / Sai (4 ý)',
  'tra-loi-ngan': 'Trả lời ngắn',
};

function createBlankExamQuestion(format: QuestionFormat, grade: GradeLevel): QuestionItem {
  return {
    id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    grade,
    chapter: 'Chủ đề Vật lý',
    topic: '',
    format,
    level: 'thong-hieu',
    prompt: '',
    options: format === 'tra-loi-ngan' ? undefined : ['', '', '', ''],
    correctIndex: format === 'trac-nghiem' ? 0 : undefined,
    trueFalseAnswers: format === 'dung-sai' ? [true, false, true, false] : undefined,
    trueFalseSolutions: format === 'dung-sai' ? ['', '', '', ''] : undefined,
    shortAnswer: format === 'tra-loi-ngan' ? '' : undefined,
    shortUnit: '',
    roundingRule: '',
    tolerance: 0,
    formulaLatex: '',
    imageDataUrl: '',
    circuitSvg: '',
    solution: '',
  };
}

export const ExamRepositorySuite: React.FC<ExamRepositorySuiteProps> = ({
  currentUser,
  exams,
  examSets = [],
  bankQuestions,
  onAddExam,
  onAddExamBatch,
  onAppendToExamSet,
  onUpdateExam,
  onUpdateExamSet,
  onDeleteExam,
  onDeleteExamsBatch,
}) => {
  const isTeacher = currentUser.role === 'teacher';

  // Top-level inline mode (NO popups/modals)
  const [mode, setMode] = useState<'list' | 'set-view' | 'view' | 'edit'>('list');
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeSetId, setActiveSetId] = useState<string | null>(null);
  const [activeSetTab, setActiveSetTab] = useState<SetViewTab>('codes');
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [viewTab, setViewTab] = useState<ViewTab>('paper');
  const [showAnswersInPaper, setShowAnswersInPaper] = useState(false);

  // List search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGrade, setFilterGrade] = useState<GradeLevel | 'all'>('all');
  const [filterType, setFilterType] = useState<ExamType | 'all'>('all');
  const [filterSemester, setFilterSemester] = useState<'all' | '1' | '2' | 'Cả năm'>('all');

  // Inline card panels & notifications (NO popups)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteSetId, setConfirmDeleteSetId] = useState<string | null>(null);
  const [confirmDeleteSelectedInSet, setConfirmDeleteSelectedInSet] = useState(false);
  const [wordMenuExamId, setWordMenuExamId] = useState<string | null>(null);
  const [showViewWordBar, setShowViewWordBar] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<{ text: string; actionExamId?: string } | null>(null);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [masterKeyCodeFilter, setMasterKeyCodeFilter] = useState<string>('');
  const [addCodeCountInput, setAddCodeCountInput] = useState<string>('2');
  const [addCodeStartInput, setAddCodeStartInput] = useState<string>('111');
  const [isAddingCodes, setIsAddingCodes] = useState(false);

  // Exam Editor state
  const [sourceExamForEdit, setSourceExamForEdit] = useState<ExamPaper | null>(null);
  const [creatingVersionFromLocked, setCreatingVersionFromLocked] = useState(false);
  const [draftExam, setDraftExam] = useState<ExamPaper | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<QuestionItem[]>([]);
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [showA4PreviewInEditor, setShowA4PreviewInEditor] = useState(false);
  const [markSpecsFreshOnSave, setMarkSpecsFreshOnSave] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const notify = (text: string, actionExamId?: string) => {
    setInlineNotice({ text, actionExamId });
    setTimeout(() => setInlineNotice(null), 6000);
  };

  // Suppress unused warning when onUpdateExamSet isn't invoked in read-only scenarios
  void onUpdateExamSet;

  const setExamIdLookup = useMemo(() => {
    const map = new Map<string, string>();
    examSets.forEach((s) => s.examIds.forEach((eid) => map.set(eid, s.id)));
    return map;
  }, [examSets]);

  const filteredExamSets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return examSets.filter((s) => {
      if (filterGrade !== 'all' && s.grade !== filterGrade) return false;
      if (filterType !== 'all' && (s.examType || 'on-tap') !== filterType) return false;
      if (filterSemester !== 'all' && String(s.semester ?? '') !== filterSemester) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.codes.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [examSets, searchQuery, filterGrade, filterType, filterSemester]);

  const filteredStandaloneExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((ex) => {
      if (ex.examSetId && setExamIdLookup.has(ex.id)) return false;
      if (filterGrade !== 'all' && ex.grade !== filterGrade) return false;
      if (filterType !== 'all' && (ex.examType || 'on-tap') !== filterType) return false;
      if (filterSemester !== 'all') {
        const semStr = String(ex.semester ?? '');
        if (semStr !== filterSemester) return false;
      }
      if (!q) return true;
      return (
        ex.title.toLowerCase().includes(q) ||
        (ex.examCode || '').toLowerCase().includes(q) ||
        (ex.teacherNote || '').toLowerCase().includes(q)
      );
    });
  }, [exams, setExamIdLookup, searchQuery, filterGrade, filterType, filterSemester]);

  const activeExam = useMemo(
    () => exams.find((e) => e.id === activeExamId) || null,
    [exams, activeExamId]
  );

  const activeSet = useMemo(
    () => examSets.find((s) => s.id === activeSetId) || null,
    [examSets, activeSetId]
  );

  const activeSetVariants = useMemo(() => {
    if (!activeSet) return [];
    const idSet = new Set(activeSet.examIds);
    return sortExamsByCode(exams.filter((e) => idSet.has(e.id) || e.examSetId === activeSet.id));
  }, [activeSet, exams]);

  const openSetView = (setItem: ExamSet, initialTab: SetViewTab = 'codes') => {
    setActiveSetId(setItem.id);
    setActiveSetTab(initialTab);
    setSelectedVariantIds([]);
    setConfirmDeleteSelectedInSet(false);
    setMasterKeyCodeFilter('');
    const numericCodes = setItem.codes
      .filter((c) => /^\d+$/.test(c))
      .map((c) => Number.parseInt(c, 10));
    const maxCode = numericCodes.length > 0 ? Math.max(...numericCodes) : 100;
    const width = setItem.startCode?.length || 3;
    setAddCodeStartInput(String(maxCode + 1).padStart(width, '0'));
    setMode('set-view');
  };

  const openViewExam = (exam: ExamPaper, initialTab: ViewTab = 'paper') => {
    setActiveExamId(exam.id);
    if (exam.examSetId) setActiveSetId(exam.examSetId);
    setViewTab(initialTab);
    setShowAnswersInPaper(false);
    setShowViewWordBar(false);
    setMode('view');
  };

  const openEditExam = (exam: ExamPaper) => {
    const resolved = resolveExamQuestions(exam, bankQuestions);
    const isLocked = Boolean(exam.locked);
    const scores: Record<string, number> = {};
    resolved.forEach((q) => {
      scores[q.id] = getQuestionScore(exam, q.id, 1);
    });

    setSourceExamForEdit(exam);
    setCreatingVersionFromLocked(isLocked);
    setDraftExam({
      ...exam,
      subject: exam.subject || 'Vật lý',
      examType: exam.examType || 'giua-ky',
      semester: exam.semester ?? 1,
      questionScores: scores,
      title: isLocked ? `${exam.title} (Phiên bản chỉnh sửa)` : exam.title,
      locked: isLocked ? false : exam.locked,
      matrixData: exam.matrixData ? exam.matrixData.map((r) => ({ ...r })) : undefined,
      specsData: exam.specsData ? exam.specsData.map((r) => ({ ...r })) : undefined,
      solutionOutdatedIds: exam.solutionOutdatedIds ? [...exam.solutionOutdatedIds] : undefined,
    });
    setDraftQuestions(resolved);
    setExpandedQuestionId(resolved[0]?.id || null);
    setShowBankPicker(false);
    setShowA4PreviewInEditor(false);
    setMarkSpecsFreshOnSave(false);
    setEditorError(null);
    setMode('edit');
  };

  const handleDuplicateExam = (exam: ExamPaper) => {
    const cloned = duplicateExamPaper(exam, bankQuestions);
    onAddExam(cloned);
    notify(`Đã nhân bản đề "${exam.title}" thành đề độc lập mới.`, cloned.id);
  };

  const handleDuplicateExamSet = (setItem: ExamSet) => {
    const idSet = new Set(setItem.examIds);
    const sourceVariants = sortExamsByCode(
      exams.filter((e) => idSet.has(e.id) || e.examSetId === setItem.id)
    );
    if (sourceVariants.length === 0) return;

    const width = setItem.startCode?.length || 3;
    const existingCodeNums = exams
      .map((e) => e.examCode?.trim() || '')
      .concat(examSets.flatMap((s) => s.codes))
      .filter((c) => /^\d+$/.test(c))
      .map((c) => Number.parseInt(c, 10));
    const maxExisting = existingCodeNums.length > 0 ? Math.max(...existingCodeNums) : 100;
    const newStartCode = String(Math.max(101, maxExisting + 1)).padStart(width, '0');
    const newCodes = buildSequentialExamCodes(newStartCode, sourceVariants.length);

    const newSetId = `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowStamp = new Date().toISOString().slice(0, 10);
    const baseSetTitle = setItem.title.includes('(Bản sao)')
      ? setItem.title
      : `${setItem.title} (Bản sao)`;

    const clonedVariants: ExamPaper[] = sourceVariants.map((variant, idx) => {
      const code = newCodes[idx];
      const cloned = duplicateExamPaper(variant, bankQuestions);
      return {
        ...cloned,
        id: `exam-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        title: `${baseSetTitle} - Mã đề ${code}`,
        examCode: code,
        examSetId: newSetId,
        createdAt: nowStamp,
        locked: false,
        shuffleMeta: variant.shuffleMeta
          ? { ...variant.shuffleMeta, examSetId: newSetId }
          : undefined,
      };
    });

    const newSet: ExamSet = {
      ...setItem,
      id: newSetId,
      title: baseSetTitle,
      createdAt: nowStamp,
      startCode: newStartCode,
      codes: newCodes,
      examIds: clonedVariants.map((v) => v.id),
      locked: false,
    };

    if (onAddExamBatch) {
      onAddExamBatch(clonedVariants, newSet);
    } else {
      clonedVariants.forEach((v) => onAddExam(v));
    }
    notify(
      `Đã nhân bản bộ đề "${setItem.title}" thành "${baseSetTitle}" (${newCodes[0]} – ${newCodes[newCodes.length - 1]}).`
    );
  };

  const handleDocxExport = async (exam: ExamPaper, exportMode: DocxExportMode) => {
    setIsExportingDocx(true);
    try {
      const qs = resolveExamQuestions(exam, bankQuestions);
      await exportExamToDocx(exam, qs, exportMode);
      setWordMenuExamId(null);
      setShowViewWordBar(false);
      notify(`Đã xuất file Word (.docx) kèm công thức OMML cho "${exam.title}".`);
    } finally {
      setIsExportingDocx(false);
    }
  };

  // ==================== A4 QUESTION RENDERER (USED IN VIEW & PREVIEW) ====================
  const renderA4ExamSheet = (
    exam: ExamPaper,
    qs: QuestionItem[],
    revealAnswers: boolean
  ) => {
    const totalScore = computeExamTotalScore(qs, exam.questionScores);
    const examTypeText = exam.examType ? EXAM_TYPE_LABELS[exam.examType] : 'Đề kiểm tra Vật lý';

    return (
      <div className="pls-a4-sheet space-y-5 text-slate-900">
        {/* A4 Header (Official school format without app branding) */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pb-4 border-b-2 border-slate-800">
          <div className="sm:col-span-5 text-center space-y-1">
            <div className="text-sm font-bold uppercase tracking-wide text-slate-800">
              TRƯỜNG THPT
            </div>
            <div className="text-sm font-bold uppercase text-slate-800">TỔ VẬT LÝ</div>
            {exam.examCode && (
              <div className="inline-block mt-1 px-3 py-0.5 border border-slate-800 text-sm font-bold font-mono">
                MÃ ĐỀ: {exam.examCode}
              </div>
            )}
          </div>
          <div className="sm:col-span-7 text-center space-y-1">
            <h2 className="pls-exam-title uppercase text-slate-950">{exam.title}</h2>
            <div className="text-[15px] font-semibold text-slate-800">
              Môn: {exam.subject || 'Vật lý'} · Khối {exam.grade} · {examTypeText}
              {exam.semester ? ` · Học kỳ ${exam.semester}` : ''}
            </div>
            <div className="text-[15px] text-slate-700">
              Thời gian làm bài: <strong>{exam.durationMinutes} phút</strong> · Tổng điểm:{' '}
              <strong>{totalScore}</strong> ({qs.length} câu)
            </div>
          </div>
        </div>

        {/* Student Info Line */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-3 border-b border-dashed border-slate-400 text-[15px] text-slate-800">
          <div className="sm:col-span-6">
            Họ và tên học sinh: ........................................................................
          </div>
          <div className="sm:col-span-3">Lớp: ........................</div>
          <div className="sm:col-span-3">Điểm: ......................</div>
        </div>

        {/* Questions */}
        {qs.length === 0 ? (
          <div className="p-6 text-center text-slate-500 border border-dashed border-slate-300 rounded-xl">
            Đề kiểm tra này chưa có câu hỏi nào.
          </div>
        ) : (
          <div className="space-y-6">
            {qs.map((q, idx) => {
              const score = getQuestionScore(exam, q.id, 1);
              return (
                <div key={q.id} className="space-y-2.5 pb-4 border-b border-slate-200 last:border-b-0">
                  <div className="pls-question-text text-slate-950">
                    <span className="font-bold text-sky-900 mr-1.5">
                      Câu {idx + 1} ({score} điểm):
                    </span>
                    <MathText content={q.prompt || 'Chưa có nội dung câu hỏi'} className="inline" />
                  </div>

                  {q.formulaLatex && q.formulaLatex.trim() && (
                    <div className="py-2 px-3 bg-slate-50 rounded-lg border border-slate-200 text-center">
                      <MathFormula tex={q.formulaLatex} displayMode />
                    </div>
                  )}

                  {q.imageDataUrl && (
                    <div className="py-1">
                      <img
                        src={q.imageDataUrl}
                        alt={`Hình minh họa Câu ${idx + 1}`}
                        className="max-h-64 rounded-lg border border-slate-300"
                      />
                    </div>
                  )}

                  {q.circuitSvg && (
                    <div className="py-1 overflow-x-auto">
                      <PhysicsCircuitSvg svg={q.circuitSvg} />
                    </div>
                  )}

                  {q.graphData && q.graphData.points.length >= 2 && (
                    <div className="py-1 overflow-x-auto">
                      <PhysicsGraphSvg graphData={q.graphData} />
                    </div>
                  )}

                  {q.tableData && q.tableData.headers.length > 0 && (
                    <PhysicsTableView tableData={q.tableData} />
                  )}

                  {q.format === 'trac-nghiem' && q.options && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      {q.options.map((opt, oi) => {
                        const isRight = revealAnswers && q.correctIndex === oi;
                        return (
                          <div
                            key={oi}
                            className={`pls-option-text px-3 py-2 rounded-lg border flex items-start gap-2 ${
                              isRight
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold'
                                : 'bg-white border-slate-200 text-slate-900'
                            }`}
                          >
                            <span className="font-bold text-slate-800 shrink-0">
                              {String.fromCharCode(65 + oi)}.
                            </span>
                            <MathText content={stripOptionPrefix(opt, 'trac-nghiem') || '—'} className="flex-1" />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.format === 'dung-sai' && q.options && (
                    <div className="space-y-1.5 pt-1">
                      {q.options.map((stmt, si) => {
                        const clean = stripOptionPrefix(stmt, 'dung-sai');
                        const isTrue = !!q.trueFalseAnswers?.[si];
                        return (
                          <div
                            key={si}
                            className="pls-option-text flex flex-wrap items-start justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50/70 border border-slate-200"
                          >
                            <div className="flex items-start gap-2 flex-1">
                              <span className="font-bold text-slate-800 shrink-0">
                                {String.fromCharCode(97 + si)})
                              </span>
                              <MathText content={clean || '—'} />
                            </div>
                            {revealAnswers && (
                              <span
                                className={`px-2.5 py-0.5 rounded font-bold text-sm ${
                                  isTrue
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {isTrue ? 'Đúng' : 'Sai'}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.format === 'tra-loi-ngan' && (
                    <div className="pt-1 text-[15px]">
                      {revealAnswers ? (
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 font-bold text-emerald-900">
                          Đáp án chuẩn: <span className="font-mono">{q.shortAnswer || '—'}</span>
                          {q.shortUnit && <span>({q.shortUnit})</span>}
                        </div>
                      ) : (
                        <div className="text-slate-600 italic">
                          Trả lời ngắn: ..............................................................{' '}
                          {q.shortUnit ? `(${q.shortUnit})` : ''}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // ==================== MODE 1B: SET VIEW (MULTI-CODE MANAGEMENT WORKSPACE) ====================
  if (mode === 'set-view' && activeSet) {
    const targetVariants =
      selectedVariantIds.length > 0
        ? activeSetVariants.filter((v) => selectedVariantIds.includes(v.id))
        : activeSetVariants;
    const masterMatrix = buildMasterAnswerKeyMatrix(
      activeSetVariants,
      bankQuestions,
      activeSet.title
    );
    const filteredKeyCodes = masterKeyCodeFilter.trim()
      ? masterMatrix.codes.filter((c) =>
          c.toLowerCase().includes(masterKeyCodeFilter.trim().toLowerCase())
        )
      : masterMatrix.codes;

    const addCodeValidation = validateMultiCodeSetup(
      addCodeCountInput,
      addCodeStartInput,
      exams,
      examSets
    );

    const handleAddSupplementalCodes = async () => {
      if (!addCodeValidation.valid || isAddingCodes || activeSetVariants.length === 0) return;
      setIsAddingCodes(true);
      try {
        const refExam = activeSetVariants[0];
        const refQs = resolveExamQuestions(refExam, bankQuestions);
        const existingFps = new Set<string>(
          activeSetVariants
            .map((v) => v.shuffleMeta?.fingerprint || '')
            .filter(Boolean)
        );
        const res = await generateMultiCodeExamSet({
          baseExam: refExam,
          baseQuestions: refQs,
          codes: addCodeValidation.codes,
          examSetId: activeSet.id,
          existingFingerprints: existingFps,
          yieldBetweenCodes: true,
        });
        if (onAppendToExamSet) {
          onAppendToExamSet(activeSet.id, res.variants);
        } else {
          res.variants.forEach((v) => onAddExam(v));
        }
        notify(
          `Đã tạo bổ sung ${res.variants.length} mã đề (${formatCodePreviewList(
            addCodeValidation.codes
          )}) cho bộ đề "${activeSet.title}".`
        );
        setActiveSetTab('codes');
      } finally {
        setIsAddingCodes(false);
      }
    };

    const copyMasterKeyTable = () => {
      const headerLine = ['Phần', 'Câu', ...filteredKeyCodes.map((c) => `Mã ${c}`)].join('\t');
      const bodyLines = masterMatrix.rows.map((r) =>
        [`Phần ${r.part}`, `Câu ${r.partQuestionNum}`, ...filteredKeyCodes.map((c) => r.answersByCode[c])].join('\t')
      );
      const text = [headerLine, ...bodyLines].join('\n');
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(text);
        notify('Đã sao chép Bảng đáp án tổng hợp vào bộ nhớ tạm (có thể dán trực tiếp vào Excel/Word).');
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-sky-700">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-800 text-xs font-bold">
                  <Layers className="w-3.5 h-3.5" /> Bộ đề {activeSetVariants.length} mã đề
                </span>
                <span>Môn {activeSet.subject || 'Vật lý'} {activeSet.grade}</span>
                <span>·</span>
                <span>{activeSet.durationMinutes} phút</span>
                <span>·</span>
                <span>{activeSet.totalScore} điểm</span>
              </div>
              <h1 className="pls-page-title text-slate-900">{activeSet.title}</h1>
              <div className="text-xs text-slate-600">
                Dải mã đề:{' '}
                <strong className="font-mono text-indigo-800">
                  {formatCodePreviewList(activeSetVariants.map((v) => v.examCode || ''))}
                </strong>{' '}
                · Ngày tạo: {activeSet.createdAt}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isTeacher && (
                <button
                  type="button"
                  onClick={() => handleDuplicateExamSet(activeSet)}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-800 pls-btn font-semibold hover:bg-indigo-100"
                >
                  <Copy className="w-4 h-4" /> Nhân bản bộ đề
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode('list')}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 pls-btn font-semibold hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" /> Quay lại Kho đề
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setActiveSetTab('codes')}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-sm font-bold ${
                activeSetTab === 'codes' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Layers className="w-4 h-4" /> Danh sách mã đề ({activeSetVariants.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSetTab('master-key')}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-sm font-bold ${
                activeSetTab === 'master-key' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" /> Bảng đáp án tổng hợp
            </button>
            {isTeacher && (
              <button
                type="button"
                onClick={() => setActiveSetTab('add-codes')}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-sm font-bold ${
                  activeSetTab === 'add-codes' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Plus className="w-4 h-4" /> Tạo bổ sung mã đề mới
              </button>
            )}
          </div>
        </div>

        {inlineNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{inlineNotice.text}</span>
          </div>
        )}

        {activeSet.specialShuffleNotes && activeSet.specialShuffleNotes.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
            <div className="font-bold">Ghi chú bảo toàn logic khi trộn câu hỏi đặc biệt:</div>
            <ul className="list-disc pl-5">
              {activeSet.specialShuffleNotes.map((note, ni) => (
                <li key={ni}>{note}</li>
              ))}
            </ul>
          </div>
        )}

        {activeSetTab === 'codes' && (
          <div className="space-y-4">
            {/* Batch Selection & Export Toolbar */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedVariantIds(
                        selectedVariantIds.length === activeSetVariants.length
                          ? []
                          : activeSetVariants.map((v) => v.id)
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    {selectedVariantIds.length === activeSetVariants.length
                      ? 'Bỏ chọn tất cả'
                      : `Chọn tất cả (${activeSetVariants.length} mã)`}
                  </button>
                  <span className="text-xs font-semibold text-slate-600">
                    Đang thao tác trên:{' '}
                    <strong className="text-sky-800">
                      {selectedVariantIds.length > 0
                        ? `${selectedVariantIds.length} mã đề đã chọn`
                        : `Toàn bộ ${activeSetVariants.length} mã đề`}
                    </strong>
                  </span>
                </div>

                {isTeacher && selectedVariantIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!confirmDeleteSelectedInSet ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSelectedInSet(true)}
                        className="px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100"
                      >
                        Xóa {selectedVariantIds.length} mã đã chọn
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (onDeleteExamsBatch) {
                              onDeleteExamsBatch(selectedVariantIds);
                            } else {
                              selectedVariantIds.forEach((id) => onDeleteExam(id));
                            }
                            setSelectedVariantIds([]);
                            setConfirmDeleteSelectedInSet(false);
                            notify(`Đã xóa ${selectedVariantIds.length} mã đề khỏi bộ đề.`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSelectedInSet(false)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
                        >
                          Hủy
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={targetVariants.length === 0}
                  onClick={() => void exportMergedExamSetToDocx(targetVariants, bankQuestions, 'exam-only')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                >
                  <Download className="w-3.5 h-3.5" /> Xuất gộp Word ({targetVariants.length} mã)
                </button>
                <button
                  type="button"
                  disabled={targetVariants.length === 0}
                  onClick={() =>
                    void exportMergedExamSetToDocx(targetVariants, bankQuestions, 'exam-with-solutions')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 text-sky-900 text-xs font-bold hover:bg-sky-100"
                >
                  <Download className="w-3.5 h-3.5" /> Xuất Hướng dẫn chấm Word
                </button>
                <button
                  type="button"
                  disabled={targetVariants.length === 0}
                  onClick={() => void exportMergedExamSetToPdfFile(targetVariants, bankQuestions, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  <Download className="w-3.5 h-3.5" /> Xuất gộp PDF ({targetVariants.length} mã)
                </button>
                <button
                  type="button"
                  disabled={targetVariants.length === 0}
                  onClick={() => printExamSetA4(targetVariants, bankQuestions, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" /> In hàng loạt (A4)
                </button>
                <button
                  type="button"
                  disabled={targetVariants.length === 0}
                  onClick={() => void exportExamSetDocxZip(targetVariants, bankQuestions, 'exam-only')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-400 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                >
                  <FileArchive className="w-3.5 h-3.5" /> Xuất ZIP (Word từng mã + Excel)
                </button>
                <button
                  type="button"
                  disabled={targetVariants.length === 0}
                  onClick={() => void exportExamSetPackageZip(targetVariants, bankQuestions)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-400 bg-indigo-50 text-indigo-900 text-xs font-bold hover:bg-indigo-100"
                >
                  <FileArchive className="w-3.5 h-3.5" /> Tải ZIP trọn bộ (Word + PDF + Excel)
                </button>
              </div>
            </div>

            {/* Individual Variant Cards inside Set */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeSetVariants.map((variant) => {
                const vQs = resolveExamQuestions(variant, bankQuestions);
                const checked = selectedVariantIds.includes(variant.id);
                const isDeleting = confirmDeleteId === variant.id;
                return (
                  <div
                    key={variant.id}
                    className={`bg-white border rounded-xl p-4 space-y-3 ${
                      checked ? 'border-sky-500 ring-1 ring-sky-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedVariantIds((prev) =>
                              prev.includes(variant.id)
                                ? prev.filter((id) => id !== variant.id)
                                : [...prev, variant.id]
                            )
                          }
                          className="w-4 h-4 accent-sky-600"
                        />
                        <div>
                          <div className="text-base font-extrabold text-indigo-800 font-mono">
                            Mã đề {variant.examCode || '—'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {vQs.length} câu · {computeExamTotalScore(vQs, variant.questionScores)} điểm ·{' '}
                            {variant.locked ? 'Đã khóa' : 'Đang mở sửa'}
                          </div>
                        </div>
                      </label>
                    </div>

                    {isDeleting && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-rose-900">Xóa Mã đề {variant.examCode}?</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteExam(variant.id);
                              setConfirmDeleteId(null);
                              notify(`Đã xóa Mã đề ${variant.examCode}.`);
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold"
                          >
                            Xác nhận
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openViewExam(variant, 'paper')}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                      >
                        Xem đề
                      </button>
                      {isTeacher && (
                        <button
                          type="button"
                          onClick={() => openEditExam(variant)}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-900 text-xs font-bold hover:bg-sky-100"
                        >
                          Chỉnh sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openViewExam(variant, 'answers')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        Đáp án
                      </button>
                      <button
                        type="button"
                        onClick={() => openViewExam(variant, 'solutions')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        Lời giải
                      </button>
                      <button
                        type="button"
                        onClick={() => openViewExam(variant, 'matrix')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        Ma trận
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDocxExport(variant, 'exam-only')}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                      >
                        Word
                      </button>
                      <button
                        type="button"
                        onClick={() => void exportExamToPdfFile(variant, vQs, false)}
                        className="px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-900 text-xs font-bold hover:bg-indigo-100"
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => printExamA4(variant, vQs, false)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        In đề
                      </button>
                      {isTeacher && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDuplicateExam(variant)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                          >
                            Nhân bản
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isDeleting ? null : variant.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                          >
                            Xóa
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeSetTab === 'master-key' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="pls-exam-title text-slate-900">
                  Bảng Đáp Án Tổng Hợp ({masterMatrix.codes.length} mã đề)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Hiển thị đồng bộ đáp án Phần I (A/B/C/D), Phần II (Đúng/Sai 4 ý), Phần III (Trả lời ngắn).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={masterKeyCodeFilter}
                  onChange={(e) => setMasterKeyCodeFilter(e.target.value)}
                  placeholder="Lọc mã đề..."
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono w-32"
                />
                <button
                  type="button"
                  onClick={copyMasterKeyTable}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                >
                  Sao chép bảng
                </button>
                <button
                  type="button"
                  onClick={() => printMasterAnswerKeyA4(masterMatrix)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                >
                  In bảng đáp án
                </button>
                <button
                  type="button"
                  onClick={() => void exportMasterAnswerKeyToXlsx(masterMatrix, activeSet)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                >
                  Xuất Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => void exportMasterAnswerKeyToDocx(masterMatrix, activeSet)}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                >
                  Xuất Word (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => void exportMasterAnswerKeyToPdfFile(masterMatrix, activeSet)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  Xuất PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 p-2 text-center">Phần</th>
                    <th className="border border-slate-300 p-2 text-center">Câu</th>
                    {filteredKeyCodes.map((c) => (
                      <th key={c} className="border border-slate-300 p-2 text-center font-mono">
                        Mã {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {masterMatrix.rows.map((r) => (
                    <tr key={`${r.part}-${r.globalQuestionNum}`}>
                      <td className="border border-slate-300 p-2 text-center font-semibold">
                        Phần {r.part}
                      </td>
                      <td className="border border-slate-300 p-2 text-center font-bold">
                        Câu {r.partQuestionNum}
                      </td>
                      {filteredKeyCodes.map((c) => (
                        <td
                          key={c}
                          className="border border-slate-300 p-2 text-center font-mono font-bold text-emerald-800"
                        >
                          {r.answersByCode[c]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSetTab === 'add-codes' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="pls-exam-title text-slate-900">Tạo bổ sung mã đề mới cho Bộ đề</h2>
            <p className="text-sm text-slate-600">
              Hệ thống kiểm tra trùng mã đề và kiểm tra dấu vân tay tổ hợp trộn để đảm bảo các mã đề bổ sung không trùng lặp với {activeSetVariants.length} mã đề đã có.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Số mã đề tạo thêm (1–50)
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={addCodeCountInput}
                  onChange={(e) => setAddCodeCountInput(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mã đề bắt đầu</label>
                <input
                  value={addCodeStartInput}
                  onChange={(e) => setAddCodeStartInput(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 font-mono font-bold text-sm"
                />
              </div>
            </div>

            {addCodeValidation.codes.length > 0 && (
              <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-900">
                Mã mới sẽ tạo: <span className="font-mono">{formatCodePreviewList(addCodeValidation.codes)}</span>
              </div>
            )}

            {!addCodeValidation.valid && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-xs space-y-1.5">
                {addCodeValidation.errors.map((err, i) => (
                  <div key={i} className="font-semibold">{err}</div>
                ))}
                {addCodeValidation.suggestedStartCode && (
                  <button
                    type="button"
                    onClick={() => setAddCodeStartInput(addCodeValidation.suggestedStartCode!)}
                    className="px-3 py-1 rounded bg-white border border-rose-400 text-rose-900 font-bold"
                  >
                    Dùng mã gợi ý: {addCodeValidation.suggestedStartCode}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={!addCodeValidation.valid || isAddingCodes || activeSetVariants.length === 0}
              onClick={() => void handleAddSupplementalCodes()}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {isAddingCodes
                ? 'Đang tạo bổ sung...'
                : `Tạo bổ sung ${addCodeValidation.quantity} mã đề mới`}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== MODE 2: VIEW EXAM PAGE (6 TABS, ZERO POPUPS) ====================
  if (mode === 'view' && activeExam) {
    const qs = resolveExamQuestions(activeExam, bankQuestions);
    const totalScore = computeExamTotalScore(qs, activeExam.questionScores);
    const { byLevel, byFormat } = computeCognitiveAndFormatStats(qs);
    const revealAnswers = isTeacher && showAnswersInPaper;
    const siblingVariants = activeExam.examSetId
      ? sortExamsByCode(exams.filter((e) => e.examSetId === activeExam.examSetId))
      : [];

    return (
      <div className="space-y-4">
        {/* Top Action Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-sky-700">
                {activeExam.examCode && (
                  <span className="px-2.5 py-0.5 rounded bg-indigo-100 text-indigo-900 text-xs font-bold font-mono">
                    Mã đề {activeExam.examCode}
                  </span>
                )}
                <span>Môn {activeExam.subject || 'Vật lý'} {activeExam.grade}</span>
                <span>·</span>
                <span>{activeExam.durationMinutes} phút</span>
                <span>·</span>
                <span>{qs.length} câu ({totalScore} điểm)</span>
                {activeExam.locked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                    <Lock className="w-3.5 h-3.5" /> Phiên bản đã khóa
                  </span>
                )}
              </div>
              <h1 className="pls-page-title mt-1">{activeExam.title}</h1>
            </div>

            {siblingVariants.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-600 mr-1">Chuyển nhanh mã đề:</span>
                {siblingVariants.map((sib) => (
                  <button
                    key={sib.id}
                    type="button"
                    onClick={() => openViewExam(sib, viewTab)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold ${
                      sib.id === activeExam.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {sib.examCode || 'Đề'}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 pls-btn font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" /> Quay lại Kho đề
              </button>

              {activeExam.examSetId && examSets.some((s) => s.id === activeExam.examSetId) && (
                <button
                  type="button"
                  onClick={() => {
                    const targetSet = examSets.find((s) => s.id === activeExam.examSetId);
                    if (targetSet) openSetView(targetSet, 'codes');
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-800 pls-btn font-semibold hover:bg-indigo-100 whitespace-nowrap shrink-0"
                >
                  <Layers className="w-4 h-4" /> Quản lý bộ đề
                </button>
              )}

              {isTeacher && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditExam(activeExam)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-sky-600 text-white pls-btn font-semibold hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="w-4 h-4" /> Chỉnh sửa đề
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateExam(activeExam)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-800 pls-btn font-semibold hover:bg-indigo-100 whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-4 h-4" /> Nhân bản đề
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowViewWordBar((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 pls-btn font-semibold hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" /> Xuất Word (.docx)
              </button>

              <button
                type="button"
                onClick={() => void exportExamToPdfFile(activeExam, qs, revealAnswers)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-900 pls-btn font-semibold hover:bg-indigo-100 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" /> Xuất PDF
              </button>

              <button
                type="button"
                onClick={() => printExamA4(activeExam, qs, revealAnswers)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 pls-btn font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4" /> In đề / Lưu PDF
              </button>
            </div>
          </div>

          {/* Inline 4-mode Word (.docx) Export Selector (no popup) */}
          {showViewWordBar && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-emerald-950">
                Chọn chế độ xuất file Word (.docx chuẩn OMML):
              </span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['exam-only', '1. Chỉ đề kiểm tra'],
                    ['exam-with-answers', '2. Đề kèm đáp án'],
                    ['exam-with-solutions', '3. Đề + Đáp án + Lời giải'],
                    ['matrix-and-specs', '4. Ma trận & Bản đặc tả đã lưu'],
                  ] as [DocxExportMode, string][]
                ).map(([mKey, mLabel]) => (
                  <button
                    key={mKey}
                    type="button"
                    disabled={isExportingDocx}
                    onClick={() => void handleDocxExport(activeExam, mKey)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-emerald-400 text-emerald-900 text-sm font-semibold hover:bg-emerald-600 hover:text-white transition-colors"
                  >
                    {mLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 6 Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            {(
              [
                ['paper', 'Đề kiểm tra', BookOpenCheck],
                ['answers', 'Đáp án', CheckCircle2],
                ['solutions', 'Lời giải chi tiết', Sparkles],
                ['matrix', 'Ma trận đề', FileSpreadsheet],
                ['specs', 'Bản đặc tả', ClipboardList],
                ['info', 'Thông tin đề', Info],
              ] as [ViewTab, string, React.FC<{ className?: string }>][]
            ).map(([tabId, label, Icon]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setViewTab(tabId)}
                className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl pls-btn font-semibold transition-colors ${
                  viewTab === tabId
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}

            {viewTab === 'paper' && isTeacher && (
              <button
                type="button"
                onClick={() => setShowAnswersInPaper((v) => !v)}
                className={`ml-auto inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border pls-btn font-semibold ${
                  showAnswersInPaper
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {showAnswersInPaper ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showAnswersInPaper ? 'Ẩn đáp án trong đề' : 'Hiện đáp án khi xem'}
              </button>
            )}
          </div>
        </div>

        {/* Inline Notice */}
        {inlineNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{inlineNotice.text}</span>
          </div>
        )}

        {/* Tab 1: Đề kiểm tra (A4 layout) */}
        {viewTab === 'paper' && renderA4ExamSheet(activeExam, qs, revealAnswers)}

        {/* Tab 2: Đáp án */}
        {viewTab === 'answers' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="pls-exam-title text-slate-900">Bảng Đáp án & Thang điểm</h2>
              <span className="text-sm font-bold text-sky-800">
                Tổng điểm toàn đề: {totalScore} điểm ({qs.length} câu)
              </span>
            </div>
            {!isTeacher ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-semibold">
                Đáp án chi tiết dành cho tài khoản Giáo viên. Học sinh hãy làm bài tại mục Phiếu trả lời trắc nghiệm.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-[15px]">
                  <thead className="bg-slate-100 text-slate-900">
                    <tr>
                      <th className="border border-slate-300 px-3 py-2 text-center w-20">Câu</th>
                      <th className="border border-slate-300 px-3 py-2 text-left">Dạng câu hỏi</th>
                      <th className="border border-slate-300 px-3 py-2 text-left">Mức độ</th>
                      <th className="border border-slate-300 px-3 py-2 text-left">Đáp án đúng</th>
                      <th className="border border-slate-300 px-3 py-2 text-center w-24">Điểm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qs.map((q, idx) => {
                      let ansDisplay = '';
                      if (q.format === 'trac-nghiem') {
                        ansDisplay = String.fromCharCode(65 + (q.correctIndex ?? 0));
                      } else if (q.format === 'dung-sai') {
                        ansDisplay = [0, 1, 2, 3]
                          .map((i) => `${String.fromCharCode(97 + i)}) ${q.trueFalseAnswers?.[i] ? 'Đúng' : 'Sai'}`)
                          .join(' | ');
                      } else {
                        ansDisplay = `${q.shortAnswer || '—'}${q.shortUnit ? ` ${q.shortUnit}` : ''}`;
                      }
                      return (
                        <tr key={q.id}>
                          <td className="border border-slate-300 px-3 py-2 text-center font-bold">
                            Câu {idx + 1}
                          </td>
                          <td className="border border-slate-300 px-3 py-2">{FORMAT_LABELS[q.format]}</td>
                          <td className="border border-slate-300 px-3 py-2">{LEVEL_LABELS[q.level]}</td>
                          <td className="border border-slate-300 px-3 py-2 font-mono font-bold text-emerald-800">
                            {ansDisplay}
                          </td>
                          <td className="border border-slate-300 px-3 py-2 text-center font-mono font-semibold">
                            {getQuestionScore(activeExam, q.id, 1)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Lời giải chi tiết */}
        {viewTab === 'solutions' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="pls-exam-title text-slate-900">Lời giải chi tiết theo từng câu</h2>
            {!isTeacher ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-semibold">
                Lời giải chi tiết được giáo viên mở khi chữa bài.
              </div>
            ) : qs.length === 0 ? (
              <p className="text-slate-600">Chưa có câu hỏi trong đề.</p>
            ) : (
              <div className="space-y-4">
                {qs.map((q, idx) => {
                  const hasSol = Boolean(q.solution && q.solution.replace(/<[^>]+>/g, '').trim());
                  const isOutdated = activeExam.solutionOutdatedIds?.includes(q.id);
                  return (
                    <div key={q.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-sky-800 text-base">
                          Lời giải Câu {idx + 1} ({FORMAT_LABELS[q.format]})
                        </span>
                        {isOutdated && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Câu hỏi đã sửa — Cần rà soát lại lời giải
                          </span>
                        )}
                      </div>
                      {hasSol ? (
                        <MathText content={q.solution} className="pls-solution-text text-slate-900" />
                      ) : (
                        <p className="text-sm italic text-slate-500">
                          Chưa có dữ liệu lời giải chi tiết được lưu cho câu hỏi này.
                        </p>
                      )}
                      {q.format === 'dung-sai' &&
                        q.trueFalseSolutions &&
                        q.trueFalseSolutions.some((s) => s.trim()) && (
                          <div className="pl-4 border-l-2 border-indigo-300 space-y-1 pt-1">
                            {q.trueFalseSolutions.map((tfSol, si) =>
                              tfSol.trim() ? (
                                <div key={si} className="text-[15px] text-slate-800">
                                  <strong>Ý {String.fromCharCode(97 + si)}): </strong>
                                  <MathText content={tfSol} className="inline" />
                                </div>
                              ) : null
                            )}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Ma trận đề */}
        {viewTab === 'matrix' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="pls-exam-title text-slate-900">Ma trận đề kiểm tra</h2>
            {!activeExam.matrixData || activeExam.matrixData.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-[15px] font-medium">
                Đề kiểm tra này chưa có dữ liệu Ma trận đề được lưu. Hệ thống không tự tạo dữ liệu giả. Bạn có thể vào <strong>Chỉnh sửa đề</strong> để khởi tạo ma trận đồng bộ từ các câu hỏi thực tế của đề.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-[15px]">
                  <thead className="bg-slate-100 text-slate-900">
                    <tr>
                      <th className="border border-slate-300 px-3 py-2 text-left">Chủ đề / Chương</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Nhận biết</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Thông hiểu</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Vận dụng</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Vận dụng cao</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Tổng câu</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Điểm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeExam.matrixData.map((row, ri) => (
                      <tr key={ri}>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">{row.topic}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">{row.nb}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">{row.th}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">{row.vd}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">{row.vdc}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono font-bold text-sky-700">
                          {row.nb + row.th + row.vd + row.vdc}
                        </td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">
                          {row.points ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Bản đặc tả */}
        {viewTab === 'specs' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="pls-exam-title text-slate-900">Bản đặc tả đề kiểm tra</h2>
            {activeExam.specsOutdated && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                Cảnh báo: Nội dung câu hỏi trong đề đã thay đổi sau khi lưu Bản đặc tả. Giáo viên nên kiểm tra và cập nhật lại Bản đặc tả tương ứng.
              </div>
            )}
            {!activeExam.specsData || activeExam.specsData.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-[15px] font-medium">
                Đề kiểm tra này chưa có dữ liệu Bản đặc tả được lưu. Hệ thống không tự tạo nội dung đặc tả giả.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-[15px]">
                  <thead className="bg-slate-100 text-slate-900">
                    <tr>
                      <th className="border border-slate-300 px-3 py-2 text-left">Chủ đề</th>
                      <th className="border border-slate-300 px-3 py-2 text-left">Mức độ</th>
                      <th className="border border-slate-300 px-3 py-2 text-left">Yêu cầu cần đạt</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Số câu</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Câu số</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeExam.specsData.map((row, ri) => (
                      <tr key={ri}>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">{row.topic}</td>
                        <td className="border border-slate-300 px-3 py-2">{LEVEL_LABELS[row.level]}</td>
                        <td className="border border-slate-300 px-3 py-2">{row.requirement}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">{row.questionCount}</td>
                        <td className="border border-slate-300 px-3 py-2 text-center font-mono">
                          {row.questionNumbers || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 6: Thông tin đề */}
        {viewTab === 'info' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h2 className="pls-exam-title text-slate-900">Thông tin & Thống kê cấu trúc đề</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-[15px]">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold uppercase text-slate-500">Mã định danh đề</div>
                <div className="font-mono font-bold text-slate-900">{activeExam.id}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold uppercase text-slate-500">Môn học / Khối / Học kỳ</div>
                <div className="font-semibold text-slate-900">
                  {activeExam.subject || 'Vật lý'} · Lớp {activeExam.grade} ·{' '}
                  {activeExam.semester ? `HK ${activeExam.semester}` : 'Chưa gắn học kỳ'}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold uppercase text-slate-500">Loại đề & Thời gian</div>
                <div className="font-semibold text-slate-900">
                  {activeExam.examType ? EXAM_TYPE_LABELS[activeExam.examType] : 'Đề kiểm tra'} ·{' '}
                  {activeExam.durationMinutes} phút
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold uppercase text-slate-500">Phân bố dạng câu hỏi</div>
                <div className="font-semibold text-slate-900">
                  Nhiều lựa chọn: {byFormat['trac-nghiem']} · Đúng/Sai: {byFormat['dung-sai']} · Trả lời ngắn:{' '}
                  {byFormat['tra-loi-ngan']}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold uppercase text-slate-500">Phân bố mức độ nhận thức</div>
                <div className="font-semibold text-slate-900">
                  NB: {byLevel['nhan-biet']} · TH: {byLevel['thong-hieu']} · VD: {byLevel['van-dung']} · VDC:{' '}
                  {byLevel['van-dung-cao']}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold uppercase text-slate-500">Ngày tạo / Trạng thái</div>
                <div className="font-semibold text-slate-900">
                  {activeExam.createdAt} ·{' '}
                  {activeExam.locked ? 'Đã khóa phiên bản gốc' : 'Có thể chỉnh sửa trực tiếp'}
                </div>
              </div>
            </div>
            {activeExam.parentExamId && (
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sm text-sky-900">
                Phiên bản này được tạo từ đề gốc có mã: <strong className="font-mono">{activeExam.parentExamId}</strong>
                {activeExam.versionLabel ? ` (${activeExam.versionLabel})` : ''}.
              </div>
            )}
            {activeExam.teacherNote && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-[15px] text-slate-800">
                <strong>Ghi chú giáo viên:</strong> {activeExam.teacherNote}
              </div>
            )}
            {/* Completeness Report inside Info tab */}
            {(() => {
              const infoReport = validateExamCompleteness(activeExam, bankQuestions, qs);
              return infoReport.isComplete ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-sm font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  Đề kiểm tra đã đạt chuẩn hoàn chỉnh (đủ số lượng câu, không trùng câu, đủ ma trận – đặc tả – đáp án).
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm space-y-1.5">
                  <div className="font-bold flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                    Trạng thái: Chưa hoàn chỉnh ({infoReport.errors.length} mục cần bổ sung)
                  </div>
                  <ul className="list-disc pl-6 space-y-0.5 text-sm">
                    {infoReport.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  // ==================== MODE 3: FULL EXAM EDITOR (NO POPUPS) ====================
  if (mode === 'edit' && draftExam) {
    const totalScore = computeExamTotalScore(draftQuestions, draftExam.questionScores);
    const { byLevel } = computeCognitiveAndFormatStats(draftQuestions);

    const updateDraftQuestion = (idx: number, patch: Partial<QuestionItem>) => {
      setDraftQuestions((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
      );
    };

    const moveQuestion = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= draftQuestions.length) return;
      setDraftQuestions((prev) => {
        const next = [...prev];
        [next[idx], next[target]] = [next[target], next[idx]];
        return next;
      });
    };

    const removeQuestion = (idx: number) => {
      const removed = draftQuestions[idx];
      setDraftQuestions((prev) => prev.filter((_, i) => i !== idx));
      if (removed && expandedQuestionId === removed.id) {
        setExpandedQuestionId(null);
      }
    };

    const addBlankQuestion = (format: QuestionFormat) => {
      const created = createBlankExamQuestion(format, draftExam.grade);
      setDraftQuestions((prev) => [...prev, created]);
      setDraftExam((ex) =>
        ex
          ? {
              ...ex,
              questionScores: { ...(ex.questionScores || {}), [created.id]: 1 },
            }
          : ex
      );
      setExpandedQuestionId(created.id);
    };

    const addQuestionFromBank = (bankQ: QuestionItem) => {
      const cloned = cloneQuestionItem(bankQ);
      // If already inside exam, create distinct snapshot id so both stay independent
      const exists = draftQuestions.some((q) => q.id === cloned.id);
      if (exists) {
        cloned.id = `${cloned.id}-v${Date.now().toString(36).slice(-4)}`;
      }
      setDraftQuestions((prev) => [...prev, cloned]);
      setDraftExam((ex) =>
        ex
          ? {
              ...ex,
              questionScores: { ...(ex.questionScores || {}), [cloned.id]: 1 },
            }
          : ex
      );
      setExpandedQuestionId(cloned.id);
    };

    const draftReport = validateExamCompleteness(draftExam, bankQuestions, draftQuestions);

    const handleSaveChanges = (forceNewCopy: boolean) => {
      if (!draftExam.title.trim()) {
        setEditorError('Vui lòng nhập tên đề kiểm tra.');
        return;
      }
      if (draftQuestions.length === 0) {
        setEditorError('Đề kiểm tra cần có ít nhất 1 câu hỏi.');
        return;
      }
      if (draftExam.locked && !forceNewCopy && !creatingVersionFromLocked && !draftReport.isComplete) {
        setEditorError(
          `Không thể lưu ở trạng thái Khóa phát hành hoàn chỉnh khi đề còn thiếu/lỗi: ${draftReport.errors[0]} Hãy tắt nút "Khóa đề sau khi lưu" để lưu Bản nháp (Chưa hoàn chỉnh) hoặc bổ sung đủ câu hỏi.`
        );
        return;
      }

      if (forceNewCopy || creatingVersionFromLocked) {
        const newId = `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const baseNew: ExamPaper = {
          ...draftExam,
          id: newId,
          createdAt: new Date().toISOString().slice(0, 10),
          locked: false,
          published: false,
          parentExamId: creatingVersionFromLocked ? sourceExamForEdit?.id : draftExam.parentExamId,
          versionLabel: creatingVersionFromLocked
            ? 'Phiên bản chỉnh sửa tách từ đề đã khóa'
            : 'Lưu thành đề mới',
        };
        const synced = syncExamOnSave(sourceExamForEdit, baseNew, draftQuestions, {
          markSpecsFresh: markSpecsFreshOnSave,
        });
        onAddExam(synced);
        setActiveExamId(synced.id);
        setMode('view');
        setViewTab('paper');
        notify(
          creatingVersionFromLocked
            ? `Đã lưu phiên bản chỉnh sửa mới "${synced.title}". Đề gốc đã khóa vẫn được bảo toàn nguyên vẹn.`
            : synced.isComplete
            ? `Đã lưu thành đề mới hoàn chỉnh "${synced.title}" trong Kho đề.`
            : `Đã lưu bản nháp (Chưa hoàn chỉnh) "${synced.title}" trong Kho đề.`
        );
      } else {
        const synced = syncExamOnSave(sourceExamForEdit, draftExam, draftQuestions, {
          markSpecsFresh: markSpecsFreshOnSave,
        });
        onUpdateExam(synced);
        setActiveExamId(synced.id);
        setMode('view');
        setViewTab('paper');
        notify(
          synced.isComplete
            ? `Đã cập nhật đề hoàn chỉnh "${synced.title}" và đồng bộ bảng điểm, đáp án, ma trận.`
            : `Đã lưu bản nháp "${synced.title}" (Chưa hoàn chỉnh — còn ${draftReport.errors.length} mục cần bổ sung).`
        );
      }
    };

    const filteredBank = bankQuestions.filter((bq) => {
      if (!bankSearch.trim()) return true;
      const s = bankSearch.toLowerCase();
      return (
        bq.prompt.toLowerCase().includes(s) ||
        bq.chapter.toLowerCase().includes(s) ||
        `lớp ${bq.grade}`.includes(s)
      );
    });

    return (
      <div className="space-y-4">
        {/* Top Editor Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-sky-700">
              {creatingVersionFromLocked
                ? `Tạo phiên bản chỉnh sửa mới từ đề đã khóa: ${sourceExamForEdit?.id}`
                : `Đang chỉnh sửa đề: ${draftExam.id}`}
            </div>
            <h1 className="pls-page-title mt-0.5">Trình Chỉnh Sửa Đề Kiểm Tra Toàn Diện</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 pls-btn font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại Kho đề
            </button>
            <button
              type="button"
              onClick={() => setShowA4PreviewInEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-800 pls-btn font-semibold hover:bg-indigo-100 whitespace-nowrap shrink-0"
            >
              <Eye className="w-4 h-4" /> {showA4PreviewInEditor ? 'Ẩn xem trước đề' : 'Xem trước đề'}
            </button>
            <button
              type="button"
              onClick={() => handleSaveChanges(true)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-sky-400 bg-sky-50 text-sky-800 pls-btn font-semibold hover:bg-sky-100 whitespace-nowrap shrink-0"
            >
              <Copy className="w-4 h-4" /> Lưu thành đề mới
            </button>
            <button
              type="button"
              onClick={() => handleSaveChanges(false)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 rounded-xl bg-sky-600 text-white pls-btn font-semibold hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              {creatingVersionFromLocked ? 'Lưu phiên bản mới' : 'Lưu thay đổi'}
            </button>
          </div>
        </div>

        {creatingVersionFromLocked && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold flex items-start gap-2.5">
            <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              Đề gốc đang ở trạng thái <strong>Đã khóa phiên bản phát hành</strong> để bảo toàn lịch sử bài làm của học sinh. Mọi chỉnh sửa tại đây sẽ được lưu thành một <strong>phiên bản mới độc lập</strong>, không làm thay đổi đề gốc hay các mã đề khác.
            </div>
          </div>
        )}

        {draftExam.examSetId && (() => {
          const siblings = exams.filter((e) => e.examSetId === draftExam.examSetId);
          const eqCheck = checkVariantEquivalency(draftExam, draftQuestions, siblings, bankQuestions);
          if (eqCheck.equivalent) return null;
          return (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm space-y-1">
              <div className="font-bold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                Cảnh báo độ tương đương với các mã đề khác trong bộ đề (Hệ thống giữ nguyên các mã còn lại, không tự ghi đè):
              </div>
              <ul className="list-disc pl-6 text-xs space-y-0.5">
                {eqCheck.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          );
        })()}

        {editorError && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-sm font-semibold">
            {editorError}
          </div>
        )}

        {!draftReport.isComplete && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm space-y-1.5">
            <div className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
              Đề hiện tại đang ở trạng thái Chưa hoàn chỉnh (chỉ lưu dưới dạng Bản nháp nếu chưa bổ sung đủ):
            </div>
            <ul className="list-disc pl-6 space-y-0.5 text-xs sm:text-sm">
              {draftReport.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Section 1: Metadata Editor */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <h2 className="pls-exam-title text-slate-900">1. Thông tin chung & Cấu trúc điểm</h2>
            <div className="text-sm font-bold text-sky-800">
              {draftQuestions.length} câu · Tổng điểm: {totalScore} · NB {byLevel['nhan-biet']} / TH{' '}
              {byLevel['thong-hieu']} / VD {byLevel['van-dung']} / VDC {byLevel['van-dung-cao']}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Tên đề kiểm tra</label>
              <input
                value={draftExam.title}
                onChange={(e) => setDraftExam((ex) => (ex ? { ...ex, title: e.target.value } : ex))}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-base font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Khối lớp</label>
              <select
                value={draftExam.grade}
                onChange={(e) =>
                  setDraftExam((ex) => (ex ? { ...ex, grade: Number(e.target.value) as GradeLevel } : ex))
                }
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[15px]"
              >
                <option value={10}>Vật lý 10</option>
                <option value={11}>Vật lý 11</option>
                <option value={12}>Vật lý 12</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Thời gian (phút)</label>
              <input
                type="number"
                min={5}
                max={180}
                value={draftExam.durationMinutes}
                onChange={(e) =>
                  setDraftExam((ex) =>
                    ex ? { ...ex, durationMinutes: Math.max(5, Number(e.target.value)) } : ex
                  )
                }
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 font-mono text-[15px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Loại đề kiểm tra</label>
              <select
                value={draftExam.examType || 'giua-ky'}
                onChange={(e) =>
                  setDraftExam((ex) => (ex ? { ...ex, examType: e.target.value as ExamType } : ex))
                }
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[15px]"
              >
                <option value="thuong-xuyen">Kiểm tra thường xuyên</option>
                <option value="giua-ky">Kiểm tra giữa học kỳ</option>
                <option value="cuoi-ky">Kiểm tra cuối học kỳ</option>
                <option value="tot-nghiep-thpt">Đề luyện thi tốt nghiệp THPT</option>
                <option value="on-tap">Ôn tập / Luyện tập</option>
                <option value="chuyen-de">Kiểm tra chuyên đề</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Học kỳ</label>
              <select
                value={String(draftExam.semester ?? 1)}
                onChange={(e) => {
                  const v = e.target.value;
                  setDraftExam((ex) =>
                    ex ? { ...ex, semester: v === 'Cả năm' ? 'Cả năm' : (Number(v) as 1 | 2) } : ex
                  );
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[15px]"
              >
                <option value="1">Học kỳ I</option>
                <option value="2">Học kỳ II</option>
                <option value="Cả năm">Cả năm</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Mã đề (nếu có)</label>
              <input
                value={draftExam.examCode || ''}
                onChange={(e) => setDraftExam((ex) => (ex ? { ...ex, examCode: e.target.value } : ex))}
                placeholder="VD: 101"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 font-mono text-[15px]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Môn học</label>
              <input
                value={draftExam.subject || 'Vật lý'}
                onChange={(e) => setDraftExam((ex) => (ex ? { ...ex, subject: e.target.value } : ex))}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-[15px]"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Ghi chú giáo viên</label>
              <input
                value={draftExam.teacherNote || ''}
                onChange={(e) =>
                  setDraftExam((ex) => (ex ? { ...ex, teacherNote: e.target.value } : ex))
                }
                placeholder="Ghi chú phạm vi kiến thức, hướng dẫn coi thi hoặc lưu ý chấm..."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-[15px]"
              />
            </div>

            <div className="flex items-end">
              {!creatingVersionFromLocked && (
                <button
                  type="button"
                  onClick={() =>
                    setDraftExam((ex) => (ex ? { ...ex, locked: !ex.locked } : ex))
                  }
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-1.5 ${
                    draftExam.locked
                      ? 'bg-amber-100 border-amber-400 text-amber-900'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {draftExam.locked ? (
                    <>
                      <Lock className="w-4 h-4" /> Khóa đề sau khi lưu
                    </>
                  ) : (
                    <>
                      <Unlock className="w-4 h-4" /> Đang mở chỉnh sửa
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Sync Status Helper */}
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-sm text-sky-950">
            <div>
              <strong>Đồng bộ dữ liệu tự động:</strong> Khi lưu đề, hệ thống tự động tính lại tổng điểm, phân bố mức độ nhận thức, bảng đáp án
              {draftExam.matrixData ? ' và cập nhật Ma trận đề theo đúng câu hỏi thực tế' : ''}.
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraftExam((ex) =>
                    ex
                      ? {
                          ...ex,
                          matrixData: recomputeMatrixFromQuestions(draftQuestions, ex.questionScores),
                        }
                      : ex
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-sky-300 text-sky-900 text-xs font-bold hover:bg-sky-100"
              >
                {draftExam.matrixData ? 'Đồng bộ lại Ma trận ngay' : 'Tạo Ma trận từ câu hỏi hiện có'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftExam((ex) =>
                    ex ? { ...ex, specsData: generateSpecsFromQuestions(draftQuestions), specsOutdated: false } : ex
                  );
                  setMarkSpecsFreshOnSave(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-white border border-indigo-300 text-indigo-900 text-xs font-bold hover:bg-indigo-100"
              >
                Tạo / Cập nhật Bản đặc tả tự động
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraftExam((ex) =>
                    ex
                      ? {
                          ...ex,
                          questionScores: computeDefaultQuestionScores(
                            draftQuestions,
                            ex.examType || 'giua-ky',
                            ex.examConfig?.totalScore || 10
                          ),
                        }
                      : ex
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
              >
                Phân bổ điểm chuẩn (10đ)
              </button>
              {draftExam.specsData && draftExam.specsData.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMarkSpecsFreshOnSave((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${
                    markSpecsFreshOnSave
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {markSpecsFreshOnSave ? 'Đã xác nhận Bản đặc tả khớp' : 'Đánh dấu Bản đặc tả đã cập nhật'}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Live A4 Preview Pane when toggled */}
        {showA4PreviewInEditor && (
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="pls-exam-title text-sky-900">Xem trước bản in A4 của đề đang chỉnh sửa</h2>
              <button
                type="button"
                onClick={() => setShowA4PreviewInEditor(false)}
                className="text-sm font-semibold text-slate-600 hover:text-slate-900"
              >
                Đóng xem trước
              </button>
            </div>
            {renderA4ExamSheet(draftExam, draftQuestions, true)}
          </section>
        )}

        {/* Section 2: Add Questions Toolbar + Inline Bank Picker */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="pls-exam-title text-slate-900">
              2. Danh sách câu hỏi trong đề ({draftQuestions.length} câu)
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => addBlankQuestion('trac-nghiem')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
              >
                <FilePlus2 className="w-4 h-4" /> + Câu nhiều lựa chọn
              </button>
              <button
                type="button"
                onClick={() => addBlankQuestion('dung-sai')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                <FilePlus2 className="w-4 h-4" /> + Câu Đúng/Sai
              </button>
              <button
                type="button"
                onClick={() => addBlankQuestion('tra-loi-ngan')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                <FilePlus2 className="w-4 h-4" /> + Câu trả lời ngắn
              </button>
              <button
                type="button"
                onClick={() => setShowBankPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 text-sm font-semibold hover:bg-slate-100"
              >
                <Search className="w-4 h-4" />
                {showBankPicker ? 'Ẩn Ngân hàng câu hỏi' : 'Thêm từ Ngân hàng câu hỏi'}
              </button>
            </div>
          </div>

          {showBankPicker && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Tìm câu hỏi trong Ngân hàng theo nội dung, chương hoặc lớp..."
                  className="flex-1 min-w-[220px] min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-2">
                {filteredBank.map((bq) => (
                  <div
                    key={bq.id}
                    className="p-3 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-[200px]">
                      <div className="text-xs font-semibold text-sky-700">
                        Lớp {bq.grade} · {bq.chapter} · {FORMAT_LABELS[bq.format]} · {LEVEL_LABELS[bq.level]}
                      </div>
                      <div className="text-sm text-slate-900 mt-0.5 line-clamp-2">
                        <MathText content={bq.prompt} inline />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addQuestionFromBank(bq)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 min-h-[36px]"
                    >
                      + Thêm vào đề
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Question Cards inside Exam Editor */}
          <div className="space-y-4 pt-2">
            {draftQuestions.map((q, idx) => {
              const isExpanded = expandedQuestionId === q.id;
              const scoreVal = getQuestionScore(draftExam, q.id, 1);
              const isSolOutdated = draftExam.solutionOutdatedIds?.includes(q.id);

              return (
                <div key={q.id} className="border border-slate-300 rounded-xl bg-white overflow-hidden">
                  {/* Question Header Row */}
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sky-800 text-base">Câu {idx + 1}</span>
                      <span className="text-sm font-semibold text-indigo-700">
                        {FORMAT_LABELS[q.format]}
                      </span>
                      <span className="text-sm text-slate-600">· {LEVEL_LABELS[q.level]}</span>
                      <span className="text-sm text-slate-600">· {q.chapter}</span>
                      {isSolOutdated && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                          Cần rà soát lời giải
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                        Điểm:
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={10}
                          value={scoreVal}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setDraftExam((ex) =>
                              ex
                                ? {
                                    ...ex,
                                    questionScores: { ...(ex.questionScores || {}), [q.id]: val },
                                  }
                                : ex
                            );
                          }}
                          className="w-20 px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono text-sm text-center"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveQuestion(idx, -1)}
                        title="Đưa lên trên"
                        className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-100"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftQuestions.length - 1}
                        onClick={() => moveQuestion(idx, 1)}
                        title="Đưa xuống dưới"
                        className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-100"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedQuestionId(isExpanded ? null : q.id)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 min-h-[38px]"
                      >
                        {isExpanded ? 'Thu gọn câu này' : 'Chỉnh sửa câu này'}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-sm font-semibold hover:bg-rose-100 min-h-[38px]"
                      >
                        <Trash2 className="w-4 h-4" /> Xóa
                      </button>
                    </div>
                  </div>

                  {/* Collapsed Summary or Full Visual Editor */}
                  {!isExpanded ? (
                    <div className="p-4 space-y-2">
                      <MathText content={q.prompt || 'Chưa nhập nội dung câu hỏi'} className="pls-question-text" />
                      <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                        {q.formulaLatex && <span>Có công thức đính kèm</span>}
                        {q.imageDataUrl && <span>Có hình minh họa</span>}
                        {q.circuitSvg && <span>Có sơ đồ mạch điện</span>}
                        {q.graphData && <span>Có đồ thị</span>}
                        {q.tableData && <span>Có bảng số liệu</span>}
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 space-y-5 bg-white">
                      {/* Classification row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1">Dạng câu hỏi</label>
                          <select
                            value={q.format}
                            onChange={(e) => {
                              const nextFmt = e.target.value as QuestionFormat;
                              updateDraftQuestion(idx, {
                                format: nextFmt,
                                options:
                                  nextFmt === 'tra-loi-ngan'
                                    ? undefined
                                    : q.options && q.options.length === 4
                                    ? q.options
                                    : ['', '', '', ''],
                                correctIndex: nextFmt === 'trac-nghiem' ? q.correctIndex ?? 0 : undefined,
                                trueFalseAnswers:
                                  nextFmt === 'dung-sai'
                                    ? q.trueFalseAnswers || [true, false, true, false]
                                    : undefined,
                                trueFalseSolutions:
                                  nextFmt === 'dung-sai'
                                    ? q.trueFalseSolutions || ['', '', '', '']
                                    : undefined,
                              });
                            }}
                            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                          >
                            <option value="trac-nghiem">Nhiều lựa chọn</option>
                            <option value="dung-sai">Đúng / Sai (4 ý)</option>
                            <option value="tra-loi-ngan">Trả lời ngắn</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1">Mức độ nhận thức</label>
                          <select
                            value={q.level}
                            onChange={(e) =>
                              updateDraftQuestion(idx, { level: e.target.value as CognitiveLevel })
                            }
                            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                          >
                            <option value="nhan-biet">Nhận biết</option>
                            <option value="thong-hieu">Thông hiểu</option>
                            <option value="van-dung">Vận dụng</option>
                            <option value="van-dung-cao">Vận dụng cao</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1">Chương</label>
                          <input
                            value={q.chapter}
                            onChange={(e) => updateDraftQuestion(idx, { chapter: e.target.value })}
                            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1">Chủ đề</label>
                          <input
                            value={q.topic || ''}
                            onChange={(e) => updateDraftQuestion(idx, { topic: e.target.value })}
                            placeholder="VD: Con lắc đơn"
                            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                          />
                        </div>
                      </div>

                      {/* Prompt Rich Editor + MathLive */}
                      <PhysicsRichEditor
                        label={`Nội dung Câu ${idx + 1} (Nhấp vào công thức hoặc "Chèn công thức" để soạn bằng MathLive)`}
                        value={q.prompt}
                        onChange={(val) => updateDraftQuestion(idx, { prompt: val })}
                        minHeightPx={110}
                      />

                      {/* Standalone Formula Editor via MathLive (NO raw LaTeX text box) */}
                      <PhysicsMathEditor
                        compact
                        label="Công thức Vật lý đính kèm riêng (MathLive trực quan - tùy chọn)"
                        value={q.formulaLatex || ''}
                        onChange={(latex) => updateDraftQuestion(idx, { formulaLatex: latex })}
                      />

                      {/* Visual Attachments: Image, Circuit SVG, Graph SVG, Data Table */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                        <ImageAttachmentEditor
                          value={q.imageDataUrl || ''}
                          onChange={(url) => updateDraftQuestion(idx, { imageDataUrl: url })}
                        />
                        <CircuitDiagramEditor
                          value={q.circuitSvg || ''}
                          onChange={(svg) => updateDraftQuestion(idx, { circuitSvg: svg })}
                        />
                        <GraphDataEditor
                          value={q.graphData}
                          onChange={(g) => updateDraftQuestion(idx, { graphData: g })}
                        />
                        <TableDataEditor
                          value={q.tableData}
                          onChange={(t) => updateDraftQuestion(idx, { tableData: t })}
                        />
                      </div>

                      {/* Options & Answers based on Format */}
                      {q.format === 'trac-nghiem' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                          {[0, 1, 2, 3].map((oi) => {
                            const letter = String.fromCharCode(65 + oi);
                            const isCorrect = q.correctIndex === oi;
                            return (
                              <div
                                key={oi}
                                className={`p-3 rounded-xl border space-y-2 ${
                                  isCorrect ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/50'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-bold text-slate-900">Phương án {letter}</span>
                                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 cursor-pointer">
                                    <input
                                      type="radio"
                                      name={`correct-${q.id}`}
                                      checked={isCorrect}
                                      onChange={() => updateDraftQuestion(idx, { correctIndex: oi })}
                                      className="w-4 h-4 accent-emerald-600"
                                    />
                                    Đáp án đúng
                                  </label>
                                </div>
                                <PhysicsRichEditor
                                  compact
                                  minHeightPx={64}
                                  value={q.options?.[oi] || ''}
                                  onChange={(val) => {
                                    const nextOpts = [...(q.options || ['', '', '', ''])];
                                    nextOpts[oi] = val;
                                    updateDraftQuestion(idx, { options: nextOpts });
                                  }}
                                  placeholder={`Nhập phương án ${letter}...`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {q.format === 'dung-sai' && (
                        <div className="space-y-3">
                          {[0, 1, 2, 3].map((si) => {
                            const letter = String.fromCharCode(97 + si);
                            const isTrue = q.trueFalseAnswers?.[si] ?? true;
                            return (
                              <div key={si} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-base font-bold text-indigo-800">Ý {letter})</span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextB = [...(q.trueFalseAnswers || [true, false, true, false])];
                                        nextB[si] = true;
                                        updateDraftQuestion(idx, { trueFalseAnswers: nextB });
                                      }}
                                      className={`px-3.5 py-1 rounded-lg border text-sm font-bold ${
                                        isTrue
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : 'bg-white text-slate-700 border-slate-300'
                                      }`}
                                    >
                                      Đúng
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextB = [...(q.trueFalseAnswers || [true, false, true, false])];
                                        nextB[si] = false;
                                        updateDraftQuestion(idx, { trueFalseAnswers: nextB });
                                      }}
                                      className={`px-3.5 py-1 rounded-lg border text-sm font-bold ${
                                        !isTrue
                                          ? 'bg-rose-600 text-white border-rose-600'
                                          : 'bg-white text-slate-700 border-slate-300'
                                      }`}
                                    >
                                      Sai
                                    </button>
                                  </div>
                                </div>
                                <PhysicsRichEditor
                                  compact
                                  minHeightPx={64}
                                  label={`Nội dung ý ${letter})`}
                                  value={q.options?.[si] || ''}
                                  onChange={(val) => {
                                    const nextOpts = [...(q.options || ['', '', '', ''])];
                                    nextOpts[si] = val;
                                    updateDraftQuestion(idx, { options: nextOpts });
                                  }}
                                />
                                <PhysicsRichEditor
                                  compact
                                  minHeightPx={64}
                                  label={`Giải thích ý ${letter})`}
                                  value={q.trueFalseSolutions?.[si] || ''}
                                  onChange={(val) => {
                                    const nextSols = [...(q.trueFalseSolutions || ['', '', '', ''])];
                                    nextSols[si] = val;
                                    updateDraftQuestion(idx, { trueFalseSolutions: nextSols });
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {q.format === 'tra-loi-ngan' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">Đáp án chuẩn</label>
                            <input
                              value={q.shortAnswer || ''}
                              onChange={(e) => updateDraftQuestion(idx, { shortAnswer: e.target.value })}
                              placeholder="VD: 2,5"
                              className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-emerald-800"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">Đơn vị</label>
                            <input
                              value={q.shortUnit || ''}
                              onChange={(e) => updateDraftQuestion(idx, { shortUnit: e.target.value })}
                              placeholder="m/s, Hz, J..."
                              className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">Quy tắc làm tròn</label>
                            <input
                              value={q.roundingRule || ''}
                              onChange={(e) => updateDraftQuestion(idx, { roundingRule: e.target.value })}
                              className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">Sai số cho phép (±)</label>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={q.tolerance ?? 0}
                              onChange={(e) =>
                                updateDraftQuestion(idx, { tolerance: Math.max(0, Number(e.target.value)) })
                              }
                              className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-sm"
                            />
                          </div>
                        </div>
                      )}

                      {/* Detailed Solution Editor */}
                      <PhysicsRichEditor
                        label={`Lời giải chi tiết Câu ${idx + 1}`}
                        value={q.solution}
                        onChange={(val) => updateDraftQuestion(idx, { solution: val })}
                        minHeightPx={100}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Sticky-Style Save Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setMode('list')}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 pls-btn font-semibold hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại Kho đề
          </button>
          <button
            type="button"
            onClick={() => setShowA4PreviewInEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-800 pls-btn font-semibold hover:bg-indigo-100"
          >
            <Eye className="w-4 h-4" /> Xem trước đề
          </button>
          <button
            type="button"
            onClick={() => handleSaveChanges(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-sky-400 bg-sky-50 text-sky-800 pls-btn font-semibold hover:bg-sky-100"
          >
            <Copy className="w-4 h-4" /> Lưu thành đề mới
          </button>
          <button
            type="button"
            onClick={() => handleSaveChanges(false)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-xl bg-sky-600 text-white pls-btn font-semibold hover:bg-sky-700"
          >
            <Save className="w-4 h-4" />
            {creatingVersionFromLocked ? 'Lưu phiên bản mới' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    );
  }

  // ==================== MODE 1: KHO ĐỀ KIỂM TRA LIST VIEW ====================
  return (
    <div className="space-y-4">
      {/* Page Title */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="pls-page-title text-slate-900">Kho Đề Kiểm Tra Vật Lý</h1>
          <p className="pls-body text-slate-600 mt-1">
            Quản lý toàn bộ đề kiểm tra đã lưu ({exams.length} đề), xem bản in A4, chỉnh sửa trực tiếp bằng MathLive và xuất Word (.docx) chuẩn OMML.
          </p>
        </div>
      </div>

      {/* Inline Success Notice */}
      {inlineNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{inlineNotice.text}</span>
          </div>
          {inlineNotice.actionExamId && isTeacher && (
            <button
              type="button"
              onClick={() => {
                const target = exams.find((e) => e.id === inlineNotice.actionExamId);
                if (target) openEditExam(target);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
            >
              Mở chỉnh sửa ngay
            </button>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm theo tên đề, mã đề, ghi chú..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-[15px]"
            />
          </div>

          <select
            value={filterGrade}
            onChange={(e) =>
              setFilterGrade(e.target.value === 'all' ? 'all' : (Number(e.target.value) as GradeLevel))
            }
            className="md:col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
          >
            <option value="all">Tất cả khối lớp</option>
            <option value={10}>Vật lý 10</option>
            <option value={11}>Vật lý 11</option>
            <option value={12}>Vật lý 12</option>
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as ExamType | 'all')}
            className="md:col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
          >
            <option value="all">Tất cả loại đề</option>
            <option value="thuong-xuyen">Thường xuyên</option>
            <option value="giua-ky">Giữa học kỳ</option>
            <option value="cuoi-ky">Cuối học kỳ</option>
            <option value="tot-nghiep-thpt">Luyện thi TN THPT</option>
            <option value="on-tap">Ôn tập</option>
            <option value="chuyen-de">Chuyên đề</option>
          </select>

          <select
            value={filterSemester}
            onChange={(e) =>
              setFilterSemester(e.target.value as 'all' | '1' | '2' | 'Cả năm')
            }
            className="md:col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
          >
            <option value="all">Tất cả học kỳ</option>
            <option value="1">Học kỳ I</option>
            <option value="2">Học kỳ II</option>
            <option value="Cả năm">Cả năm</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterGrade('all');
              setFilterType('all');
              setFilterSemester('all');
            }}
            className="md:col-span-1 inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700"
            title="Đặt lại bộ lọc"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Exam Sets (Multi-Code Batches) Section */}
      {filteredExamSets.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="pls-exam-title text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              Bộ Đề Nhiều Mã Đề ({filteredExamSets.length} bộ ·{' '}
              {filteredExamSets.reduce((acc, s) => acc + s.examIds.length, 0)} mã đề)
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredExamSets.map((setItem) => {
              const idSet = new Set(setItem.examIds);
              const setVariants = sortExamsByCode(
                exams.filter((e) => idSet.has(e.id) || e.examSetId === setItem.id)
              );
              const isDeletingSet = confirmDeleteSetId === setItem.id;
              return (
                <article
                  key={setItem.id}
                  className="bg-white border-2 border-indigo-200 rounded-xl p-5 space-y-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-indigo-700">
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 text-xs font-extrabold">
                        {setVariants.length} mã đề
                      </span>
                      <span>Vật lý {setItem.grade}</span>
                      <span>·</span>
                      <span>{setItem.examType ? EXAM_TYPE_LABELS[setItem.examType] : 'Kiểm tra'}</span>
                      <span>·</span>
                      <span>{setItem.durationMinutes} phút</span>
                      <span>·</span>
                      <span>{setItem.totalScore} điểm</span>
                    </div>

                    <h3 className="pls-exam-title text-slate-900">{setItem.title}</h3>

                    <div className="text-xs text-slate-600">
                      Mã đề:{' '}
                      <strong className="font-mono text-indigo-800">
                        {formatCodePreviewList(setVariants.map((v) => v.examCode || ''))}
                      </strong>{' '}
                      · Ngày tạo: {setItem.createdAt}
                    </div>
                  </div>

                  {isDeletingSet && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-rose-900">
                        Xóa toàn bộ bộ đề ({setVariants.length} mã đề)?
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const idsToRemove = setVariants.map((v) => v.id);
                            if (onDeleteExamsBatch) {
                              onDeleteExamsBatch(idsToRemove, setItem.id);
                            } else {
                              idsToRemove.forEach((id) => onDeleteExam(id));
                            }
                            setConfirmDeleteSetId(null);
                            notify(`Đã xóa bộ đề "${setItem.title}".`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                        >
                          Xác nhận xóa bộ đề
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSetId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openSetView(setItem, 'codes')}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                    >
                      <Layers className="w-4 h-4" /> Mở bộ đề ({setVariants.length} mã)
                    </button>
                    <button
                      type="button"
                      onClick={() => openSetView(setItem, 'master-key')}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-400 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                    >
                      <FileSpreadsheet className="w-4 h-4" /> Bảng đáp án tổng hợp
                    </button>
                    <button
                      type="button"
                      onClick={() => void exportExamSetPackageZip(setVariants, bankQuestions)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 text-xs font-bold hover:bg-sky-100"
                    >
                      <FileArchive className="w-4 h-4" /> Tải ZIP trọn bộ
                    </button>
                    {isTeacher && (
                      <button
                        type="button"
                        onClick={() => handleDuplicateExamSet(setItem)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold hover:bg-indigo-100"
                      >
                        <Copy className="w-4 h-4" /> Nhân bản bộ đề
                      </button>
                    )}
                    {isTeacher && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSetId(isDeletingSet ? null : setItem.id)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                      >
                        <Trash2 className="w-4 h-4" /> Xóa bộ đề
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Standalone Exam Cards */}
      {filteredStandaloneExams.length === 0 && filteredExamSets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-600 pls-body">
          Không tìm thấy đề kiểm tra nào phù hợp với điều kiện tìm kiếm và bộ lọc.
        </div>
      ) : filteredStandaloneExams.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredStandaloneExams.map((ex) => {
            const examQs = resolveExamQuestions(ex, bankQuestions);
            const totalScore = computeExamTotalScore(examQs, ex.questionScores);
            const completeness = validateExamCompleteness(ex, bankQuestions, examQs);
            const isDeleting = confirmDeleteId === ex.id;
            const isWordOpen = wordMenuExamId === ex.id;

            return (
              <article key={ex.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-sky-700">
                      <span>Vật lý {ex.grade}</span>
                      <span>·</span>
                      <span>{ex.examType ? EXAM_TYPE_LABELS[ex.examType] : 'Kiểm tra'}</span>
                      {ex.semester && (
                        <>
                          <span>·</span>
                          <span>{ex.semester === 'Cả năm' ? 'Cả năm' : `HK ${ex.semester}`}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>{ex.durationMinutes} phút</span>
                      <span>·</span>
                      <span>
                        {examQs.length} câu ({totalScore} điểm)
                      </span>
                    </div>

                    <h2 className="pls-exam-title text-slate-900">{ex.title}</h2>

                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                      <span>Ngày tạo: {ex.createdAt}</span>
                      {ex.examCode && <span>· Mã đề: {ex.examCode}</span>}
                      {completeness.isComplete ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-xs font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Đủ chuẩn hoàn chỉnh
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                          <AlertTriangle className="w-3 h-3" /> Chưa hoàn chỉnh
                        </span>
                      )}
                      {ex.locked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                          <Lock className="w-3 h-3" /> Đã khóa phiên bản phát hành
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 text-xs font-semibold">
                          Đang mở chỉnh sửa
                        </span>
                      )}
                      {ex.specsOutdated && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-xs font-semibold">
                          Đặc tả cần rà soát
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!completeness.isComplete && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1.5">
                    <div className="font-bold">Cảnh báo cấu trúc chưa hoàn chỉnh:</div>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {completeness.errors.slice(0, 3).map((err, ei) => (
                        <li key={ei}>{err}</li>
                      ))}
                    </ul>
                    {isTeacher && (
                      <button
                        type="button"
                        onClick={() => openEditExam(ex)}
                        className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-200 text-amber-950 font-bold hover:bg-amber-300"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Bổ sung câu hỏi / hoàn thiện đề
                      </button>
                    )}
                  </div>
                )}

                {/* Inline Delete Confirmation (no popup) */}
                {isDeleting && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-rose-900">
                      Xác nhận xóa vĩnh viễn đề kiểm tra này?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteExam(ex.id);
                          setConfirmDeleteId(null);
                          notify(`Đã xóa đề "${ex.title}" khỏi Kho đề.`);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 min-h-[38px]"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 min-h-[38px]"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline 4-mode .docx Word Export Panel (no popup) */}
                {isWordOpen && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                      Chọn nội dung xuất Word (.docx chuẩn OMML):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          ['exam-only', '1. Chỉ đề kiểm tra'],
                          ['exam-with-answers', '2. Đề kèm đáp án'],
                          ['exam-with-solutions', '3. Đề + Đáp án + Lời giải'],
                          ['matrix-and-specs', '4. Ma trận & Bản đặc tả đã lưu'],
                        ] as [DocxExportMode, string][]
                      ).map(([mKey, mLabel]) => (
                        <button
                          key={mKey}
                          type="button"
                          disabled={isExportingDocx}
                          onClick={() => void handleDocxExport(ex, mKey)}
                          className="text-left px-3 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-950 text-sm font-semibold hover:bg-emerald-600 hover:text-white transition-colors"
                        >
                          {mLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Buttons — Prioritizing Xem đề and Chỉnh sửa đề */}
                <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openViewExam(ex, 'paper')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 text-white pls-btn font-semibold hover:bg-sky-700"
                  >
                    <Eye className="w-4 h-4" /> Xem đề
                  </button>

                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => openEditExam(ex)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-sky-400 bg-sky-50 text-sky-900 pls-btn font-semibold hover:bg-sky-100"
                    >
                      <Edit3 className="w-4 h-4" />
                      {ex.locked ? 'Chỉnh sửa (Tạo bản mới)' : 'Chỉnh sửa đề'}
                    </button>
                  )}

                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => handleDuplicateExam(ex)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 pls-btn font-semibold hover:bg-indigo-100"
                    >
                      <Copy className="w-4 h-4" /> Nhân bản đề
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setWordMenuExamId(isWordOpen ? null : ex.id)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 pls-btn font-semibold hover:bg-emerald-100"
                  >
                    <Download className="w-4 h-4" /> Xuất Word (.docx)
                  </button>

                  <button
                    type="button"
                    onClick={() => void exportExamToPdfFile(ex, examQs, false)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-900 pls-btn font-semibold hover:bg-indigo-100"
                  >
                    <Download className="w-4 h-4" /> Xuất PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => printExamA4(ex, examQs, false)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 pls-btn font-semibold hover:bg-slate-50"
                  >
                    <Printer className="w-4 h-4" /> In đề / Lưu PDF
                  </button>

                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(isDeleting ? null : ex.id)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 pls-btn font-semibold hover:bg-rose-100"
                    >
                      <Trash2 className="w-4 h-4" /> Xóa đề
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
