import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CognitiveLevel,
  ExamConfig,
  ExamMatrixRow,
  ExamPaper,
  ExamSet,
  ExamSpecRow,
  ExamType,
  GradeLevel,
  QuestionFormat,
  QuestionItem,
} from '../../types/physics';
import {
  buildMasterAnswerKeyMatrix,
  formatCodePreviewList,
  generateMultiCodeExamSet,
  stripOptionPrefix,
  validateMultiCodeSetup,
} from '../../utils/examShuffleEngine';
import {
  EXAM_TYPE_LABELS,
  EXAM_TYPE_PRESETS,
  cloneQuestionItem,
  computeCognitiveAndFormatStats,
  computeDefaultQuestionScores,
  computeExamTotalScore,
  generateSpecsFromQuestions,
  recomputeMatrixFromQuestions,
  resolveExamQuestions,
  validateExamCompleteness,
} from '../../utils/examSync';
import {
  exportExamSetDocxZip,
  exportExamSetPackageZip,
  exportMasterAnswerKeyToDocx,
  exportMasterAnswerKeyToPdfFile,
  exportMasterAnswerKeyToXlsx,
  exportMergedExamSetToDocx,
  exportMergedExamSetToPdfFile,
  printMasterAnswerKeyA4,
} from '../../utils/exportUtils';
import { MathFormula, MathText } from '../common/MathText';
import { PhysicsCircuitSvg, PhysicsGraphSvg, PhysicsTableView } from '../common/PhysicsVisuals';

interface ExamBuilderWizardProps {
  questions: QuestionItem[];
  existingExams?: ExamPaper[];
  existingSets?: ExamSet[];
  onAddExam: (exam: ExamPaper) => void;
  onAddExamBatch?: (newExams: ExamPaper[], newSet?: ExamSet) => void;
}

const QUICK_CODE_COUNTS = [1, 2, 3, 4, 5, 10, 20, 40];

const WIZARD_STEPS = [
  { num: 1, title: 'Chọn khối lớp' },
  { num: 2, title: 'Chọn học kỳ' },
  { num: 3, title: 'Chọn loại đề' },
  { num: 4, title: 'Phạm vi kiến thức' },
  { num: 5, title: 'Thiết lập ma trận' },
  { num: 6, title: 'Thiết lập bản đặc tả' },
  { num: 7, title: 'Kiểm tra ngân hàng' },
  { num: 8, title: 'Tạo đề' },
  { num: 9, title: 'Kiểm tra đáp án' },
  { num: 10, title: 'Xem trước' },
  { num: 11, title: 'Lưu đề' },
] as const;

const LEVEL_LABELS: Record<CognitiveLevel, string> = {
  'nhan-biet': 'Nhận biết',
  'thong-hieu': 'Thông hiểu',
  'van-dung': 'Vận dụng',
  'van-dung-cao': 'Vận dụng cao',
};

const FORMAT_LABELS: Record<QuestionFormat, string> = {
  'trac-nghiem': 'Phần I · Nhiều lựa chọn',
  'dung-sai': 'Phần II · Đúng / Sai (4 ý)',
  'tra-loi-ngan': 'Phần III · Trả lời ngắn',
};

function defaultExamTitle(grade: GradeLevel, semester: 1 | 2 | 'Cả năm', examType: ExamType): string {
  const semText = semester === 'Cả năm' ? 'Cả năm' : `Học kỳ ${semester === 1 ? 'I' : 'II'}`;
  if (examType === 'tot-nghiep-thpt') {
    return `Đề luyện thi Tốt nghiệp THPT môn Vật lý ${grade} (${semText})`;
  }
  return `Đề ${EXAM_TYPE_LABELS[examType]} Vật lý ${grade} (${semText})`;
}

function normalizePrompt(prompt: string): string {
  return (prompt || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export const ExamBuilderWizard: React.FC<ExamBuilderWizardProps> = ({
  questions,
  existingExams = [],
  existingSets = [],
  onAddExam,
  onAddExamBatch,
}) => {
  const [step, setStep] = useState<number>(1);

  // Step 1–3: Metadata & Structure Config
  const [grade, setGrade] = useState<GradeLevel>(12);
  const [semester, setSemester] = useState<1 | 2 | 'Cả năm'>('Cả năm');
  const [examType, setExamType] = useState<ExamType>('tot-nghiep-thpt');
  const [examTitle, setExamTitle] = useState<string>(() =>
    defaultExamTitle(12, 'Cả năm', 'tot-nghiep-thpt')
  );
  const [variantCountInput, setVariantCountInput] = useState<string>('1');
  const [startCodeInput, setStartCodeInput] = useState<string>('101');
  const [teacherNote, setTeacherNote] = useState<string>('');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);

  const codeValidation = useMemo(
    () => validateMultiCodeSetup(variantCountInput, startCodeInput, existingExams, existingSets),
    [variantCountInput, startCodeInput, existingExams, existingSets]
  );

  const [config, setConfig] = useState<ExamConfig>(() => {
    const p = EXAM_TYPE_PRESETS['tot-nghiep-thpt'];
    return {
      mcCount: p.mcCount,
      tfCount: p.tfCount,
      saCount: p.saCount,
      durationMinutes: p.durationMinutes,
      totalScore: p.totalScore,
    };
  });

  // Step 4: Scope chapters (computed dynamically from bank for selected grade/semester)
  const availableChapters = useMemo(() => {
    const map = new Map<string, { chapter: string; count: number; semesters: Set<string> }>();
    questions
      .filter((q) => q.grade === grade)
      .forEach((q) => {
        const ch = q.chapter.trim() || 'Chủ đề khác';
        if (!map.has(ch)) {
          map.set(ch, { chapter: ch, count: 0, semesters: new Set() });
        }
        const entry = map.get(ch)!;
        entry.count += 1;
        if (q.semester !== undefined) entry.semesters.add(String(q.semester));
      });
    return Array.from(map.values());
  }, [questions, grade]);

  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [includeCrossGradeIfShort, setIncludeCrossGradeIfShort] = useState<boolean>(false);

  // Keep selectedChapters synchronized when grade or semester changes
  useEffect(() => {
    const matching = availableChapters
      .filter((c) => semester === 'Cả năm' || c.semesters.size === 0 || c.semesters.has(String(semester)))
      .map((c) => c.chapter);
    setSelectedChapters(matching.length > 0 ? matching : availableChapters.map((c) => c.chapter));
  }, [grade, semester, availableChapters]);

  // Keep default title fresh unless teacher edited it
  useEffect(() => {
    if (!titleManuallyEdited) {
      setExamTitle(defaultExamTitle(grade, semester, examType));
    }
  }, [grade, semester, examType, titleManuallyEdited]);

  const applyPreset = (nextType: ExamType) => {
    setExamType(nextType);
    const p = EXAM_TYPE_PRESETS[nextType];
    setConfig({
      mcCount: p.mcCount,
      tfCount: p.tfCount,
      saCount: p.saCount,
      durationMinutes: p.durationMinutes,
      totalScore: p.totalScore,
    });
    if (nextType === 'tot-nghiep-thpt') {
      setSemester('Cả năm');
    }
  };

  // Step 5–6: Matrix & Specs targets
  const [matrixRows, setMatrixRows] = useState<ExamMatrixRow[]>([]);
  const [specRows, setSpecRows] = useState<ExamSpecRow[]>([]);

  useEffect(() => {
    const totalTarget = config.mcCount + config.tfCount + config.saCount;
    const chapters = selectedChapters.length > 0 ? selectedChapters : availableChapters.map((c) => c.chapter);
    if (chapters.length === 0) {
      setMatrixRows([]);
      setSpecRows([]);
      return;
    }

    const basePerChapter = Math.floor(totalTarget / chapters.length);
    let remainder = totalTarget - basePerChapter * chapters.length;
    const nextMatrix: ExamMatrixRow[] = chapters.map((ch) => {
      const count = basePerChapter + (remainder-- > 0 ? 1 : 0);
      const nb = Math.round(count * 0.4);
      const th = Math.round(count * 0.3);
      const vd = Math.max(0, Math.round(count * 0.2));
      const vdc = Math.max(0, count - nb - th - vd);
      return {
        topic: ch,
        nb,
        th,
        vd,
        vdc,
        points: Math.round(((count / Math.max(1, totalTarget)) * config.totalScore) * 100) / 100,
      };
    });
    setMatrixRows(nextMatrix);

    const nextSpecs: ExamSpecRow[] = [];
    nextMatrix.forEach((row) => {
      const levels: [CognitiveLevel, number][] = [
        ['nhan-biet', row.nb],
        ['thong-hieu', row.th],
        ['van-dung', row.vd],
        ['van-dung-cao', row.vdc],
      ];
      levels.forEach(([lvl, cnt]) => {
        if (cnt > 0) {
          nextSpecs.push({
            topic: row.topic,
            level: lvl,
            requirement: `Nắm vững và vận dụng kiến thức chủ đề ${row.topic} ở mức ${LEVEL_LABELS[lvl]}.`,
            questionCount: cnt,
            questionNumbers: '',
          });
        }
      });
    });
    setSpecRows(nextSpecs);
  }, [selectedChapters, config.mcCount, config.tfCount, config.saCount, config.totalScore, availableChapters]);

  // Step 7: Matching Stock Inspection
  const scopedPool = useMemo(() => {
    const chapterSet = new Set(selectedChapters);
    return questions.filter((q) => {
      if (!includeCrossGradeIfShort && q.grade !== grade) return false;
      if (q.grade === grade && chapterSet.size > 0 && !chapterSet.has(q.chapter.trim())) return false;
      if (
        !includeCrossGradeIfShort &&
        semester !== 'Cả năm' &&
        q.semester &&
        q.semester !== 'Cả năm' &&
        q.semester !== semester
      ) {
        return false;
      }
      return true;
    });
  }, [questions, grade, semester, selectedChapters, includeCrossGradeIfShort]);

  const poolStats = useMemo(() => computeCognitiveAndFormatStats(scopedPool), [scopedPool]);

  const stockShortages = useMemo(() => {
    const list: string[] = [];
    if (poolStats.byFormat['trac-nghiem'] < config.mcCount) {
      list.push(
        `Phần I (Nhiều lựa chọn): Kho phù hợp hiện có ${poolStats.byFormat['trac-nghiem']}/${config.mcCount} câu, còn thiếu ${
          config.mcCount - poolStats.byFormat['trac-nghiem']
        } câu.`
      );
    }
    if (poolStats.byFormat['dung-sai'] < config.tfCount) {
      list.push(
        `Phần II (Đúng/Sai): Kho phù hợp hiện có ${poolStats.byFormat['dung-sai']}/${config.tfCount} câu, còn thiếu ${
          config.tfCount - poolStats.byFormat['dung-sai']
        } câu.`
      );
    }
    if (poolStats.byFormat['tra-loi-ngan'] < config.saCount) {
      list.push(
        `Phần III (Trả lời ngắn): Kho phù hợp hiện có ${poolStats.byFormat['tra-loi-ngan']}/${config.saCount} câu, còn thiếu ${
          config.saCount - poolStats.byFormat['tra-loi-ngan']
        } câu.`
      );
    }
    return list;
  }, [poolStats, config]);

  // Step 8–11: Assembled Draft State
  const [assembledQuestions, setAssembledQuestions] = useState<QuestionItem[]>([]);
  const [questionScores, setQuestionScores] = useState<Record<string, number>>({});
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [previewRevealAnswers, setPreviewRevealAnswers] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{
    cur: number;
    total: number;
    code: string;
  } | null>(null);
  const [generatedBatchResult, setGeneratedBatchResult] = useState<{
    examSet: ExamSet;
    variants: ExamPaper[];
    specialNotes: string[];
    warning?: string;
  } | null>(null);

  const assembleUniqueExam = (poolOverride?: QuestionItem[]) => {
    const sourcePool = poolOverride ?? scopedPool;
    const usedIds = new Set<string>();
    const usedPrompts = new Set<string>();

    const pickForFormat = (fmt: QuestionFormat, targetCount: number): QuestionItem[] => {
      if (targetCount <= 0) return [];
      const candidates = sourcePool.filter((q) => q.format === fmt);
      const sorted = [...candidates].sort((a, b) => {
        if (a.grade === grade && b.grade !== grade) return -1;
        if (b.grade === grade && a.grade !== grade) return 1;
        return a.chapter.localeCompare(b.chapter);
      });

      const picked: QuestionItem[] = [];
      for (const q of sorted) {
        if (picked.length >= targetCount) break;
        const pKey = normalizePrompt(q.prompt);
        if (usedIds.has(q.id) || (pKey && usedPrompts.has(pKey))) continue;
        usedIds.add(q.id);
        if (pKey) usedPrompts.add(pKey);
        picked.push(cloneQuestionItem(q));
      }
      return picked;
    };

    const mcs = pickForFormat('trac-nghiem', config.mcCount);
    const tfs = pickForFormat('dung-sai', config.tfCount);
    const sas = pickForFormat('tra-loi-ngan', config.saCount);
    const combined = [...mcs, ...tfs, ...sas];
    const scores = computeDefaultQuestionScores(combined, examType, config.totalScore);
    setAssembledQuestions(combined);
    setQuestionScores(scores);
    setSaveError(null);
    setGeneratedBatchResult(null);
  };

  useEffect(() => {
    if (step === 8 && assembledQuestions.length === 0 && scopedPool.length > 0) {
      assembleUniqueExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const draftExamObject: ExamPaper = useMemo(() => {
    const snaps: Record<string, QuestionItem> = {};
    assembledQuestions.forEach((q) => {
      snaps[q.id] = cloneQuestionItem(q);
    });
    const computedMatrix =
      assembledQuestions.length > 0
        ? recomputeMatrixFromQuestions(assembledQuestions, questionScores)
        : matrixRows;
    const computedSpecs =
      assembledQuestions.length > 0 ? generateSpecsFromQuestions(assembledQuestions) : specRows;

    return {
      id: `draft-preview`,
      title: examTitle.trim() || 'Đề kiểm tra Vật lý',
      subject: 'Vật lý',
      grade,
      examType,
      semester,
      examCode: codeValidation.codes[0] || startCodeInput.trim() || '101',
      durationMinutes: config.durationMinutes,
      createdAt: new Date().toISOString().slice(0, 10),
      questionIds: assembledQuestions.map((q) => q.id),
      published: false,
      locked: false,
      questionSnapshots: snaps,
      questionScores,
      totalScore: computeExamTotalScore(assembledQuestions, questionScores),
      matrixData: computedMatrix,
      specsData: computedSpecs,
      teacherNote: teacherNote.trim() || undefined,
      examConfig: { ...config },
      scopeChapters: [...selectedChapters],
    };
  }, [
    assembledQuestions,
    questionScores,
    matrixRows,
    specRows,
    examTitle,
    grade,
    examType,
    semester,
    codeValidation.codes,
    startCodeInput,
    config,
    teacherNote,
    selectedChapters,
  ]);

  const completenessReport = useMemo(
    () => validateExamCompleteness(draftExamObject, questions, assembledQuestions),
    [draftExamObject, questions, assembledQuestions]
  );

  const handleSaveExam = async (saveMode: 'draft' | 'complete-lock') => {
    if (isGenerating) return;
    setSaveError(null);
    setSavedNotice(null);

    if (!examTitle.trim()) {
      setSaveError('Vui lòng nhập tên đề kiểm tra trước khi tạo đề.');
      return;
    }
    if (!codeValidation.valid) {
      setSaveError(codeValidation.errors[0] || 'Cấu hình số lượng hoặc mã đề bắt đầu chưa hợp lệ.');
      return;
    }
    if (assembledQuestions.length === 0) {
      setSaveError('Đề chưa có câu hỏi nào. Hãy quay lại Bước 8 để chọn hoặc tự động tạo câu hỏi.');
      return;
    }
    if (saveMode === 'complete-lock' && !completenessReport.isComplete) {
      setSaveError(
        `Không thể lưu hoàn chỉnh hoặc khóa đề khi còn thiếu/lỗi: ${completenessReport.errors[0]}`
      );
      return;
    }

    const baseExam: ExamPaper = {
      ...draftExamObject,
      id: `base-${Date.now()}`,
      published: saveMode === 'complete-lock',
      locked: saveMode === 'complete-lock' && completenessReport.isComplete,
      isComplete: completenessReport.isComplete,
    };

    if (codeValidation.quantity === 1) {
      const singleExam: ExamPaper = {
        ...baseExam,
        id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        examCode: codeValidation.codes[0],
      };
      onAddExam(singleExam);
      setGeneratedBatchResult(null);
      setSavedNotice(
        saveMode === 'complete-lock'
          ? `Đã tạo & khóa hoàn chỉnh "${singleExam.title}" (Mã đề ${singleExam.examCode} · ${assembledQuestions.length} câu · ${completenessReport.totalScore} điểm) trong Kho đề!`
          : `Đã tạo bản nháp "${singleExam.title}" (Mã đề ${singleExam.examCode} · ${assembledQuestions.length} câu) trong Kho đề.`
      );
      return;
    }

    // Multi-code batch generation (2..100 codes)
    setIsGenerating(true);
    setGenerationProgress({
      cur: 0,
      total: codeValidation.quantity,
      code: codeValidation.codes[0] || '',
    });

    try {
      const baseQs = resolveExamQuestions(baseExam, questions);
      const res = await generateMultiCodeExamSet({
        baseExam,
        baseQuestions: baseQs,
        codes: codeValidation.codes,
        onProgress: (cur, total, code) => setGenerationProgress({ cur, total, code }),
        yieldBetweenCodes: true,
      });

      if (onAddExamBatch) {
        onAddExamBatch(res.variants, res.examSet);
      } else {
        res.variants.forEach((v) => onAddExam(v));
      }

      setGeneratedBatchResult({
        examSet: res.examSet,
        variants: res.variants,
        specialNotes: res.specialNotes,
        warning: res.warning,
      });

      setSavedNotice(
        `Đã tạo thành công bộ đề "${res.examSet.title}" gồm ${res.variants.length} mã đề (${formatCodePreviewList(
          res.examSet.codes
        )}) và lưu vào Kho đề kiểm tra!`
      );
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const replaceQuestionInSlot = (slotIdx: number, replacement: QuestionItem) => {
    setAssembledQuestions((prev) => {
      const next = [...prev];
      const oldId = next[slotIdx]?.id;
      next[slotIdx] = cloneQuestionItem(replacement);
      if (oldId && oldId !== replacement.id) {
        setQuestionScores((sc) => {
          const updated = { ...sc };
          updated[replacement.id] = updated[oldId] ?? 0.25;
          delete updated[oldId];
          return updated;
        });
      }
      return next;
    });
  };

  const addManualFromBank = (q: QuestionItem) => {
    const pKey = normalizePrompt(q.prompt);
    if (
      assembledQuestions.some(
        (existing) => existing.id === q.id || (pKey && normalizePrompt(existing.prompt) === pKey)
      )
    ) {
      setSaveError('Câu hỏi này đã có trong đề (không cho phép trùng câu hỏi).');
      return;
    }
    setSaveError(null);
    const cloned = cloneQuestionItem(q);
    const nextList = [...assembledQuestions, cloned];
    setAssembledQuestions(nextList);
    setQuestionScores((sc) => ({
      ...sc,
      [cloned.id]: cloned.format === 'dung-sai' ? 1 : 0.25,
    }));
  };

  const removeQuestionAt = (idx: number) => {
    const target = assembledQuestions[idx];
    setAssembledQuestions((prev) => prev.filter((_, i) => i !== idx));
    if (target) {
      setQuestionScores((sc) => {
        const copy = { ...sc };
        delete copy[target.id];
        return copy;
      });
    }
  };

  const moveQuestionAt = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= assembledQuestions.length) return;
    setAssembledQuestions((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const filteredBankForAdd = useMemo(() => {
    const usedIds = new Set(assembledQuestions.map((q) => q.id));
    const usedPrompts = new Set(assembledQuestions.map((q) => normalizePrompt(q.prompt)));
    const qLower = bankSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (usedIds.has(q.id)) return false;
      if (usedPrompts.has(normalizePrompt(q.prompt))) return false;
      if (!qLower) return true;
      return (
        q.prompt.toLowerCase().includes(qLower) ||
        q.chapter.toLowerCase().includes(qLower) ||
        `lớp ${q.grade}`.includes(qLower)
      );
    });
  }, [questions, assembledQuestions, bankSearch]);

  const matrixTotals = useMemo(
    () =>
      matrixRows.reduce(
        (acc, r) => ({
          nb: acc.nb + r.nb,
          th: acc.th + r.th,
          vd: acc.vd + r.vd,
          vdc: acc.vdc + r.vdc,
        }),
        { nb: 0, th: 0, vd: 0, vdc: 0 }
      ),
    [matrixRows]
  );

  const presetInfo = EXAM_TYPE_PRESETS[examType];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900">
            Trình Soạn Đề Kiểm Tra Vật Lý Theo Quy Trình Chuẩn (11 Bước)
          </h1>
          <p className="pls-body text-slate-600 mt-1">
            Thiết lập cấu trúc theo từng loại đề, kiểm tra đủ câu hỏi thực tế trong Ngân hàng trước khi tạo đề, không trùng lặp và đồng bộ Ma trận – Đặc tả – Đáp án.
          </p>
        </div>
        <div className="text-sm font-semibold text-sky-800 bg-sky-50 border border-sky-200 px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 self-start lg:self-auto">
          Bước {step}/11: {WIZARD_STEPS[step - 1].title}
        </div>
      </div>

      {/* 11-Step Horizontal Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {WIZARD_STEPS.map((st) => {
            const active = st.num === step;
            const visited = st.num < step;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => setStep(st.num)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : visited
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono ${
                    active ? 'bg-white text-sky-700' : visited ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {st.num}
                </span>
                <span>{st.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {savedNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {saveError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-sm font-semibold flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* ==================== STEP CONTENT ==================== */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {/* STEP 1: Chọn khối lớp */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="pls-exam-title text-slate-900">Bước 1. Chọn khối lớp</h2>
            <p className="text-sm text-slate-600">
              Chọn khối lớp theo Chương trình GDPT 2018 để lọc đúng chủ đề kiến thức và nguồn câu hỏi tương ứng.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {([10, 11, 12] as GradeLevel[]).map((g) => {
                const count = questions.filter((q) => q.grade === g).length;
                const active = grade === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGrade(g)}
                    className={`text-left p-5 rounded-xl border-2 transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="text-lg font-extrabold text-slate-900">Vật lý Lớp {g}</div>
                    <div className="text-sm text-slate-600 mt-1">
                      Kho hiện có <strong className="text-sky-700">{count}</strong> câu hỏi thuộc khối {g}.
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: Chọn học kỳ */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="pls-exam-title text-slate-900">Bước 2. Chọn học kỳ</h2>
            <p className="text-sm text-slate-600">
              Xác định phạm vi học kỳ áp dụng cho đề kiểm tra Vật lý {grade}.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  [1, 'Học kỳ I', 'Kiến thức trọng tâm nửa đầu năm học'],
                  [2, 'Học kỳ II', 'Kiến thức trọng tâm nửa sau năm học'],
                  ['Cả năm', 'Cả năm / Ôn thi tổng hợp', 'Bao gồm toàn bộ chuyên đề trong năm hoặc luyện thi THPT'],
                ] as [1 | 2 | 'Cả năm', string, string][]
              ).map(([val, label, desc]) => {
                const active = semester === val;
                return (
                  <button
                    key={String(val)}
                    type="button"
                    onClick={() => setSemester(val)}
                    className={`text-left p-5 rounded-xl border-2 transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="text-lg font-extrabold text-slate-900">{label}</div>
                    <div className="text-sm text-slate-600 mt-1">{desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: Chọn loại đề */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="pls-exam-title text-slate-900">Bước 3. Chọn loại đề kiểm tra</h2>
            <p className="text-sm text-slate-600">
              Mỗi loại đề nạp sẵn cấu trúc gợi ý chuẩn. Các cấu trúc kiểm tra định kỳ có thể chỉnh sửa ở Bước 5; đề luyện thi tốt nghiệp THPT tuân thủ đủ 3 phần chuẩn 28 câu – 40 lệnh hỏi.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {(Object.keys(EXAM_TYPE_PRESETS) as ExamType[]).map((tKey) => {
                const p = EXAM_TYPE_PRESETS[tKey];
                const active = examType === tKey;
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => applyPreset(tKey)}
                    className={`text-left p-4 rounded-xl border-2 space-y-2 transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="font-extrabold text-slate-900">{p.label}</div>
                    <div className="text-xs font-bold text-sky-700">
                      {p.mcCount + p.tfCount + p.saCount} câu · {p.durationMinutes} phút · Thang {p.totalScore} điểm
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-4 pt-3 border-t border-slate-200">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6">
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Tên đề kiểm tra</label>
                  <input
                    value={examTitle}
                    onChange={(e) => {
                      setTitleManuallyEdited(true);
                      setExamTitle(e.target.value);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 font-semibold text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Số lượng mã đề (1–100)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={variantCountInput}
                    onChange={(e) => setVariantCountInput(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 font-mono font-bold text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Mã đề bắt đầu</label>
                  <input
                    value={startCodeInput}
                    onChange={(e) => setStartCodeInput(e.target.value)}
                    placeholder="VD: 101 hoặc 001"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 font-mono font-bold text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-600 mr-1">Chọn nhanh số lượng mã đề:</span>
                {QUICK_CODE_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setVariantCountInput(String(cnt))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                      Number(variantCountInput) === cnt
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {cnt} đề
                  </button>
                ))}
              </div>

              {codeValidation.codes.length > 0 && (
                <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 text-xs text-slate-800 break-words">
                  <span className="font-bold text-sky-900">
                    Danh sách mã đề sẽ tạo ({codeValidation.codes.length} mã):{' '}
                  </span>
                  <span className="font-mono font-bold text-sky-800">
                    {formatCodePreviewList(codeValidation.codes)}
                  </span>
                </div>
              )}

              {!codeValidation.valid && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs space-y-1.5">
                  {codeValidation.errors.map((err, i) => (
                    <div key={i} className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{err}</span>
                    </div>
                  ))}
                  {codeValidation.suggestedStartCode && (
                    <button
                      type="button"
                      onClick={() => setStartCodeInput(codeValidation.suggestedStartCode!)}
                      className="px-3 py-1 rounded-lg bg-white border border-rose-400 text-rose-900 font-bold hover:bg-rose-100"
                    >
                      Dùng mã bắt đầu gợi ý chưa trùng: {codeValidation.suggestedStartCode}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: Chọn phạm vi kiến thức */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="pls-exam-title text-slate-900">Bước 4. Chọn phạm vi kiến thức (Vật lý {grade})</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Đánh dấu các chương/chủ đề sẽ xuất hiện trong đề. Hệ thống thống kê sẵn số lượng câu hỏi thực tế của từng chương.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedChapters(availableChapters.map((c) => c.chapter))}
                  className="px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100"
                >
                  Chọn tất cả chương lớp {grade}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedChapters([])}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Bỏ chọn hết
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {availableChapters.map((ch) => {
                const checked = selectedChapters.includes(ch.chapter);
                return (
                  <label
                    key={ch.chapter}
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                      checked ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedChapters((prev) =>
                          prev.includes(ch.chapter)
                            ? prev.filter((item) => item !== ch.chapter)
                            : [...prev, ch.chapter]
                        )
                      }
                      className="mt-1 w-4 h-4 accent-sky-600"
                    />
                    <div className="flex-1">
                      <div className="font-bold text-slate-900">{ch.chapter}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Có <strong>{ch.count}</strong> câu hỏi trong ngân hàng
                        {ch.semesters.size > 0 && ` · HK ${Array.from(ch.semesters).join(', ')}`}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 5: Thiết lập ma trận */}
        {step === 5 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="pls-exam-title text-slate-900">Bước 5. Thiết lập Cấu trúc & Ma trận đề</h2>
                <p className="text-sm text-slate-600 mt-0.5">{presetInfo.description}</p>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold">
                Tổng cấu hình: {config.mcCount + config.tfCount + config.saCount} câu ·{' '}
                {config.mcCount + config.tfCount * 4 + config.saCount} lệnh hỏi · {config.durationMinutes} phút
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phần I: Nhiều lựa chọn</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={config.mcCount}
                  onChange={(e) => setConfig((c) => ({ ...c, mcCount: Math.max(0, Number(e.target.value)) }))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phần II: Đúng/Sai (câu)</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={config.tfCount}
                  onChange={(e) => setConfig((c) => ({ ...c, tfCount: Math.max(0, Number(e.target.value)) }))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phần III: Trả lời ngắn</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={config.saCount}
                  onChange={(e) => setConfig((c) => ({ ...c, saCount: Math.max(0, Number(e.target.value)) }))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Thời gian (phút)</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={config.durationMinutes}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, durationMinutes: Math.max(5, Number(e.target.value)) }))
                  }
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tổng điểm</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  value={config.totalScore}
                  onChange={(e) => setConfig((c) => ({ ...c, totalScore: Math.max(1, Number(e.target.value)) }))}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 p-2.5 text-left">Chủ đề / Chương</th>
                    <th className="border border-slate-300 p-2.5 text-center">Nhận biết</th>
                    <th className="border border-slate-300 p-2.5 text-center">Thông hiểu</th>
                    <th className="border border-slate-300 p-2.5 text-center">Vận dụng</th>
                    <th className="border border-slate-300 p-2.5 text-center">Vận dụng cao</th>
                    <th className="border border-slate-300 p-2.5 text-center">Tổng câu</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((row, ri) => (
                    <tr key={row.topic}>
                      <td className="border border-slate-300 p-2.5 font-semibold">{row.topic}</td>
                      {(['nb', 'th', 'vd', 'vdc'] as const).map((fld) => (
                        <td key={fld} className="border border-slate-300 p-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={40}
                            value={row[fld]}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value));
                              setMatrixRows((prev) =>
                                prev.map((r, idx) => (idx === ri ? { ...r, [fld]: val } : r))
                              );
                            }}
                            className="w-16 px-2 py-1 text-center font-mono rounded border border-slate-300"
                          />
                        </td>
                      ))}
                      <td className="border border-slate-300 p-2.5 text-center font-mono font-bold text-sky-700">
                        {row.nb + row.th + row.vd + row.vdc}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td className="border border-slate-300 p-2.5">Tổng cộng ma trận</td>
                    <td className="border border-slate-300 p-2.5 text-center font-mono">{matrixTotals.nb}</td>
                    <td className="border border-slate-300 p-2.5 text-center font-mono">{matrixTotals.th}</td>
                    <td className="border border-slate-300 p-2.5 text-center font-mono">{matrixTotals.vd}</td>
                    <td className="border border-slate-300 p-2.5 text-center font-mono">{matrixTotals.vdc}</td>
                    <td className="border border-slate-300 p-2.5 text-center font-mono text-sky-700">
                      {matrixTotals.nb + matrixTotals.th + matrixTotals.vd + matrixTotals.vdc}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STEP 6: Thiết lập bản đặc tả */}
        {step === 6 && (
          <div className="space-y-4">
            <h2 className="pls-exam-title text-slate-900">Bước 6. Thiết lập Bản đặc tả đề kiểm tra</h2>
            <p className="text-sm text-slate-600">
              Giáo viên có thể chỉnh sửa trực tiếp "Yêu cầu cần đạt" theo Chương trình GDPT 2018 cho từng đơn vị kiến thức.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 p-2.5 text-left">Chủ đề</th>
                    <th className="border border-slate-300 p-2.5 text-left w-36">Mức độ</th>
                    <th className="border border-slate-300 p-2.5 text-left">Yêu cầu cần đạt (có thể sửa)</th>
                    <th className="border border-slate-300 p-2.5 text-center w-24">Số câu</th>
                  </tr>
                </thead>
                <tbody>
                  {specRows.map((sp, idx) => (
                    <tr key={`${sp.topic}-${sp.level}-${idx}`}>
                      <td className="border border-slate-300 p-2.5 font-semibold">{sp.topic}</td>
                      <td className="border border-slate-300 p-2.5">{LEVEL_LABELS[sp.level]}</td>
                      <td className="border border-slate-300 p-2">
                        <input
                          value={sp.requirement}
                          onChange={(e) =>
                            setSpecRows((prev) =>
                              prev.map((row, ri) => (ri === idx ? { ...row, requirement: e.target.value } : row))
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-sm"
                        />
                      </td>
                      <td className="border border-slate-300 p-2.5 text-center font-mono font-bold">
                        {sp.questionCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STEP 7: Kiểm tra ngân hàng câu hỏi */}
        {step === 7 && (
          <div className="space-y-4">
            <h2 className="pls-exam-title text-slate-900">Bước 7. Kiểm tra nguồn câu hỏi trong Ngân hàng</h2>
            <p className="text-sm text-slate-600">
              Hệ thống kiểm tra số lượng câu hỏi thực tế khớp với Khối {grade}, phạm vi {selectedChapters.length} chương đã chọn trước khi lắp ráp đề.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  ['Phần I · Nhiều lựa chọn', poolStats.byFormat['trac-nghiem'], config.mcCount],
                  ['Phần II · Đúng / Sai (4 ý)', poolStats.byFormat['dung-sai'], config.tfCount],
                  ['Phần III · Trả lời ngắn', poolStats.byFormat['tra-loi-ngan'], config.saCount],
                ] as [string, number, number][]
              ).map(([title, actual, expected]) => {
                const ok = actual >= expected;
                return (
                  <div
                    key={title}
                    className={`p-4 rounded-xl border-2 space-y-1 ${
                      ok ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-900">{title}</div>
                    <div className={`text-2xl font-extrabold font-mono ${ok ? 'text-emerald-700' : 'text-amber-800'}`}>
                      {actual} / {expected} câu
                    </div>
                    <div className="text-xs font-semibold text-slate-700">
                      {ok ? 'Đủ số lượng để rút ngẫu nhiên không trùng' : `Còn thiếu ${expected - actual} câu trong phạm vi đang chọn`}
                    </div>
                  </div>
                );
              })}
            </div>

            {stockShortages.length > 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                <div className="flex items-start gap-2 text-amber-950 text-sm font-bold">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div>Ngân hàng câu hỏi trong phạm vi đang lọc chưa đủ số lượng chuẩn:</div>
                    <ul className="list-disc pl-5 mt-1 space-y-0.5 font-medium">
                      {stockShortages.map((msg) => (
                        <li key={msg}>{msg}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSemester('Cả năm');
                      setSelectedChapters(availableChapters.map((c) => c.chapter));
                    }}
                    className="px-3.5 py-2 rounded-lg bg-white border border-amber-400 text-amber-950 text-xs font-bold hover:bg-amber-100"
                  >
                    Mở rộng phạm vi toàn bộ Vật lý {grade} (Cả năm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeCrossGradeIfShort((v) => !v)}
                    className={`px-3.5 py-2 rounded-lg border text-xs font-bold ${
                      includeCrossGradeIfShort
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {includeCrossGradeIfShort
                      ? 'Đang cho phép lấy thêm câu ôn tập liên khối (10-11-12)'
                      : 'Cho phép lấy thêm câu ôn tập liên khối THPT (nếu luyện thi)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(5)}
                    className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold hover:bg-slate-50"
                  >
                    Điều chỉnh cấu trúc ở Bước 5
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>
                  Nguồn Ngân hàng câu hỏi hoàn toàn đáp ứng đủ cấu trúc đề ({config.mcCount + config.tfCount + config.saCount} câu duy nhất, không trùng lặp). Hãy chuyển sang Bước 8 để tạo đề!
                </span>
              </div>
            )}
          </div>
        )}

        {/* STEP 8: Tạo đề */}
        {step === 8 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="pls-exam-title text-slate-900">
                  Bước 8. Tạo & Lắp ráp danh sách câu hỏi ({assembledQuestions.length} câu)
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Tự động bốc câu hỏi không trùng lặp từ phạm vi đã chọn, hoặc thay đổi/bổ sung từng câu thủ công.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => assembleUniqueExam()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700"
                >
                  <RefreshCw className="w-4 h-4" /> Tạo đề tự động từ Ngân hàng
                </button>
                <button
                  type="button"
                  onClick={() => setBankPickerOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
                >
                  <Plus className="w-4 h-4" /> {bankPickerOpen ? 'Đóng Ngân hàng' : 'Thêm câu hỏi từ Ngân hàng'}
                </button>
              </div>
            </div>

            {!completenessReport.isComplete && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  Trạng thái cấu trúc hiện tại: Chưa hoàn chỉnh
                </div>
                <ul className="list-disc pl-5 text-xs space-y-0.5">
                  {completenessReport.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {bankPickerOpen && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Tìm câu hỏi trong toàn bộ Ngân hàng (lớp, chương, nội dung)..."
                    className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {filteredBankForAdd.map((bq) => (
                    <div
                      key={bq.id}
                      className="p-3 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex-1 min-w-[200px]">
                        <div className="text-xs font-bold text-sky-700">
                          Lớp {bq.grade} · {bq.chapter} · {FORMAT_LABELS[bq.format]} · {LEVEL_LABELS[bq.level]}
                        </div>
                        <div className="text-sm text-slate-900 mt-0.5 line-clamp-2">
                          <MathText content={bq.prompt} inline />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => addManualFromBank(bq)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                      >
                        + Thêm vào đề
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {assembledQuestions.map((q, idx) => {
                const usedIds = new Set(assembledQuestions.map((item) => item.id));
                const alternatives = scopedPool.filter(
                  (cand) => cand.format === q.format && !usedIds.has(cand.id)
                );
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="flex-1 min-w-[240px] space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-800">
                        <span>Câu {idx + 1}</span>
                        <span>· {FORMAT_LABELS[q.format]}</span>
                        <span>· Lớp {q.grade}</span>
                        <span>· {q.chapter}</span>
                        <span>· {LEVEL_LABELS[q.level]}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-900">
                        <MathText content={q.prompt} inline />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {alternatives.length > 0 && (
                        <button
                          type="button"
                          onClick={() => replaceQuestionInSlot(idx, alternatives[0])}
                          className="px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-800 text-xs font-bold hover:bg-indigo-100"
                        >
                          Đổi câu khác
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveQuestionAt(idx, -1)}
                        className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                        title="Đưa lên"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === assembledQuestions.length - 1}
                        onClick={() => moveQuestionAt(idx, 1)}
                        className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                        title="Đưa xuống"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestionAt(idx)}
                        className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        title="Xóa khỏi đề"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 9: Kiểm tra đáp án & Thang điểm */}
        {step === 9 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="pls-exam-title text-slate-900">Bước 9. Kiểm tra Đáp án, Lời giải & Thang điểm</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Tổng điểm hiện tại:{' '}
                  <strong className="font-mono text-sky-800">
                    {computeExamTotalScore(assembledQuestions, questionScores)} / {config.totalScore} điểm
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setQuestionScores(
                    computeDefaultQuestionScores(assembledQuestions, examType, config.totalScore)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 text-xs font-bold hover:bg-sky-100"
              >
                <Sparkles className="w-4 h-4" /> Chia điểm chuẩn theo cấu trúc
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 p-2.5 text-center w-16">Câu</th>
                    <th className="border border-slate-300 p-2.5 text-left">Dạng & Mức độ</th>
                    <th className="border border-slate-300 p-2.5 text-left">Đáp án chuẩn</th>
                    <th className="border border-slate-300 p-2.5 text-center">Lời giải</th>
                    <th className="border border-slate-300 p-2.5 text-center w-28">Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {assembledQuestions.map((q, idx) => {
                    let ansText = '—';
                    if (q.format === 'trac-nghiem') {
                      ansText = String.fromCharCode(65 + (q.correctIndex ?? 0));
                    } else if (q.format === 'dung-sai') {
                      ansText = [0, 1, 2, 3]
                        .map((i) => `${String.fromCharCode(97 + i)}) ${q.trueFalseAnswers?.[i] ? 'Đ' : 'S'}`)
                        .join(' | ');
                    } else {
                      ansText = `${q.shortAnswer || '—'}${q.shortUnit ? ` ${q.shortUnit}` : ''}`;
                    }
                    const hasSol = Boolean(q.solution && q.solution.trim());
                    return (
                      <tr key={q.id}>
                        <td className="border border-slate-300 p-2.5 text-center font-bold">Câu {idx + 1}</td>
                        <td className="border border-slate-300 p-2.5">
                          <div className="font-semibold text-slate-900">{FORMAT_LABELS[q.format]}</div>
                          <div className="text-xs text-slate-500">{LEVEL_LABELS[q.level]} · {q.chapter}</div>
                        </td>
                        <td className="border border-slate-300 p-2.5 font-mono font-bold text-emerald-800">
                          {ansText}
                        </td>
                        <td className="border border-slate-300 p-2.5 text-center">
                          {hasSol ? (
                            <span className="text-xs font-bold text-emerald-700">Đầy đủ</span>
                          ) : (
                            <span className="text-xs font-bold text-rose-700">Thiếu lời giải</span>
                          )}
                        </td>
                        <td className="border border-slate-300 p-2 text-center">
                          <input
                            type="number"
                            step="0.05"
                            min={0}
                            max={10}
                            value={questionScores[q.id] ?? 0.25}
                            onChange={(e) =>
                              setQuestionScores((sc) => ({
                                ...sc,
                                [q.id]: Math.max(0, Number(e.target.value)),
                              }))
                            }
                            className="w-20 px-2 py-1 rounded border border-slate-300 text-center font-mono font-semibold"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STEP 10: Xem trước toàn đề */}
        {step === 10 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="pls-exam-title text-slate-900">Bước 10. Xem trước Đề kiểm tra hoàn chỉnh</h2>
              <button
                type="button"
                onClick={() => setPreviewRevealAnswers((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold ${
                  previewRevealAnswers
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {previewRevealAnswers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {previewRevealAnswers ? 'Ẩn đáp án trong bản xem trước' : 'Hiện đáp án đối chiếu'}
              </button>
            </div>

            <div className="pls-a4-sheet space-y-5 text-slate-900">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 border-b-2 border-slate-800 pb-4">
                <div className="sm:col-span-4 text-center space-y-1">
                  <div className="text-xs font-bold uppercase text-slate-800">TRƯỜNG THPT · TỔ VẬT LÝ</div>
                  <div className="inline-block px-3 py-0.5 border border-slate-800 text-xs font-bold font-mono">
                    MÃ ĐỀ {codeValidation.codes[0] || startCodeInput || '101'}
                  </div>
                </div>
                <div className="sm:col-span-8 text-center space-y-1">
                  <h3 className="pls-exam-title uppercase text-slate-950">{examTitle}</h3>
                  <div className="text-sm font-semibold text-slate-700">
                    Môn: Vật lý · Khối {grade} · {EXAM_TYPE_LABELS[examType]} · Thời gian: {config.durationMinutes} phút · {assembledQuestions.length} câu ({completenessReport.totalScore} điểm)
                  </div>
                </div>
              </div>

              <div className="space-y-5">
                {assembledQuestions.map((q, idx) => (
                  <div key={q.id} className="space-y-2 pb-4 border-b border-slate-200 last:border-b-0">
                    <div className="pls-question-text text-slate-950">
                      <span className="font-bold text-sky-900 mr-1.5">
                        Câu {idx + 1} ({questionScores[q.id] ?? 0.25} điểm):
                      </span>
                      <MathText content={q.prompt} className="inline" />
                    </div>
                    {q.formulaLatex && (
                      <div className="p-2 bg-slate-50 rounded border border-slate-200 text-center">
                        <MathFormula tex={q.formulaLatex} displayMode />
                      </div>
                    )}
                    {q.circuitSvg && <PhysicsCircuitSvg svg={q.circuitSvg} />}
                    {q.graphData && <PhysicsGraphSvg graphData={q.graphData} />}
                    {q.tableData && <PhysicsTableView tableData={q.tableData} />}

                    {q.format === 'trac-nghiem' && q.options && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {q.options.map((opt, oi) => {
                          const isRight = previewRevealAnswers && q.correctIndex === oi;
                          return (
                            <div
                              key={oi}
                              className={`px-3 py-2 rounded-lg border text-sm ${
                                isRight ? 'bg-emerald-50 border-emerald-500 font-bold' : 'border-slate-200'
                              }`}
                            >
                              <strong className="mr-1.5">{String.fromCharCode(65 + oi)}.</strong>
                              <MathText content={stripOptionPrefix(opt, 'trac-nghiem')} inline />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.format === 'dung-sai' && q.options && (
                      <div className="space-y-1.5">
                        {q.options.map((opt, si) => (
                          <div key={si} className="flex justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                            <span>
                              <strong>{String.fromCharCode(97 + si)})</strong>{' '}
                              <MathText content={stripOptionPrefix(opt, 'dung-sai')} inline />
                            </span>
                            {previewRevealAnswers && (
                              <span className="font-bold text-emerald-700">
                                {q.trueFalseAnswers?.[si] ? 'Đúng' : 'Sai'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {q.format === 'tra-loi-ngan' && previewRevealAnswers && (
                      <div className="inline-block px-3 py-1 rounded bg-emerald-50 border border-emerald-300 text-sm font-bold text-emerald-900">
                        Đáp án: {q.shortAnswer} {q.shortUnit || ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 11: Tạo nhiều mã đề & Lưu đề */}
        {step === 11 && (
          <div className="space-y-5">
            <h2 className="pls-exam-title text-slate-900">
              Bước 11. Thiết lập Tạo nhiều mã đề, Kiểm định & Lưu vào Kho
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-bold uppercase text-slate-500">Cấu trúc câu hỏi</div>
                <div className="text-base font-extrabold text-slate-900 mt-1">
                  I: {completenessReport.partSummary.mc.actual}/{completenessReport.partSummary.mc.expected} · II:{' '}
                  {completenessReport.partSummary.tf.actual}/{completenessReport.partSummary.tf.expected} · III:{' '}
                  {completenessReport.partSummary.sa.actual}/{completenessReport.partSummary.sa.expected}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-bold uppercase text-slate-500">Tổng lệnh hỏi & Điểm</div>
                <div className="text-base font-extrabold text-slate-900 mt-1">
                  {completenessReport.totalCommands} lệnh hỏi · {completenessReport.totalScore} / {config.totalScore} điểm
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-bold uppercase text-slate-500">Ma trận & Bản đặc tả</div>
                <div className="text-base font-extrabold text-emerald-700 mt-1">
                  Sẵn sàng đồng bộ ({draftExamObject.matrixData?.length || 0} chủ đề)
                </div>
              </div>
            </div>

            {/* Multi-code setup directly adjustable right before generation */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Shuffle className="w-4 h-4 text-sky-600" />
                  Cấu hình Sinh nhiều mã đề & Xáo trộn đề tự động
                </div>
                <span className="text-xs text-slate-600">
                  Xáo trộn thứ tự câu trong từng phần, đảo toàn bộ 4 phương án A/B/C/D & 4 ý Đúng/Sai a/b/c/d
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tên đề kiểm tra</label>
                  <input
                    value={examTitle}
                    onChange={(e) => {
                      setTitleManuallyEdited(true);
                      setExamTitle(e.target.value);
                    }}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Số lượng mã đề (1–100)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={variantCountInput}
                    onChange={(e) => setVariantCountInput(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono font-bold text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mã đề bắt đầu</label>
                  <input
                    value={startCodeInput}
                    onChange={(e) => setStartCodeInput(e.target.value)}
                    placeholder="VD: 101 hoặc 001"
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono font-bold text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-600 mr-1">Chọn nhanh:</span>
                {QUICK_CODE_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setVariantCountInput(String(cnt))}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                      Number(variantCountInput) === cnt
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {cnt} đề
                  </button>
                ))}
              </div>

              {codeValidation.codes.length > 0 && (
                <div className="p-2.5 rounded-lg bg-white border border-sky-200 text-xs text-slate-800 break-words">
                  <span className="font-bold text-sky-900">
                    Xem trước danh sách mã đề ({codeValidation.codes.length} mã):{' '}
                  </span>
                  <span className="font-mono font-bold text-sky-800">
                    {formatCodePreviewList(codeValidation.codes)}
                  </span>
                </div>
              )}

              {!codeValidation.valid && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-xs space-y-1.5">
                  {codeValidation.errors.map((err, i) => (
                    <div key={i} className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{err}</span>
                    </div>
                  ))}
                  {codeValidation.suggestedStartCode && (
                    <button
                      type="button"
                      onClick={() => setStartCodeInput(codeValidation.suggestedStartCode!)}
                      className="px-3 py-1 rounded bg-white border border-rose-400 text-rose-900 font-bold hover:bg-rose-100"
                    >
                      Dùng mã bắt đầu gợi ý chưa trùng: {codeValidation.suggestedStartCode}
                    </button>
                  )}
                </div>
              )}
            </div>

            {!completenessReport.isComplete ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                  Đề chưa đạt chuẩn hoàn chỉnh — Không cho phép khóa phát hành hoàn chỉnh
                </div>
                <ul className="list-disc pl-6 text-sm text-amber-900 space-y-1">
                  {completenessReport.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center gap-2 text-emerald-950 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>
                  Đề gốc đạt chuẩn hoàn chỉnh 100%: đủ số lượng câu, không trùng câu hỏi, đủ đáp án – lời giải – ma trận – bản đặc tả và khớp thang điểm {config.totalScore}.
                </span>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Ghi chú giáo viên (tùy chọn)</label>
              <input
                value={teacherNote}
                onChange={(e) => setTeacherNote(e.target.value)}
                placeholder="Ghi chú phạm vi kiến thức, lớp áp dụng..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {generationProgress && (
              <div className="p-4 rounded-xl bg-sky-50 border border-sky-300 space-y-2">
                <div className="text-sm font-bold text-sky-950">
                  Đang tạo mã đề {generationProgress.code} – Hoàn thành {generationProgress.cur}/{generationProgress.total} mã đề
                </div>
                <div className="h-2.5 rounded-full bg-sky-200 overflow-hidden">
                  <div
                    className="h-full bg-sky-600 transition-all"
                    style={{
                      width: `${Math.round(
                        (generationProgress.cur / Math.max(1, generationProgress.total)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                disabled={isGenerating || !codeValidation.valid}
                onClick={() => void handleSaveExam('draft')}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border border-sky-400 bg-sky-50 text-sky-900 font-bold text-sm hover:bg-sky-100 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {codeValidation.quantity <= 1
                  ? completenessReport.isComplete
                    ? 'Tạo đề kiểm tra (Mở chỉnh sửa)'
                    : 'Lưu bản nháp (Chưa hoàn chỉnh)'
                  : completenessReport.isComplete
                  ? `Tạo ${codeValidation.quantity} mã đề (Mở chỉnh sửa)`
                  : `Lưu bản nháp ${codeValidation.quantity} mã đề`}
              </button>

              <button
                type="button"
                disabled={!completenessReport.isComplete || isGenerating || !codeValidation.valid}
                onClick={() => void handleSaveExam('complete-lock')}
                className={`inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl font-bold text-sm ${
                  completenessReport.isComplete && !isGenerating && codeValidation.valid
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Lock className="w-4 h-4" />
                {codeValidation.quantity <= 1
                  ? 'Tạo đề kiểm tra & Khóa phát hành'
                  : `Tạo ${codeValidation.quantity} mã đề & Khóa phát hành`}
              </button>
            </div>

            {/* Inline Post-Generation Master Answer Key & Batch Exports */}
            {generatedBatchResult && (() => {
              const masterMatrix = buildMasterAnswerKeyMatrix(
                generatedBatchResult.variants,
                questions,
                generatedBatchResult.examSet.title
              );
              return (
                <div className="p-5 rounded-xl border-2 border-emerald-300 bg-emerald-50/40 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        Bảng Đáp Án Tổng Hợp ({masterMatrix.codes.length} mã đề)
                      </h3>
                      <p className="text-xs text-slate-600">
                        Tự động đồng bộ từ câu hỏi & đáp án đã xáo trộn cho toàn bộ các mã {formatCodePreviewList(masterMatrix.codes)}.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void exportMasterAnswerKeyToXlsx(masterMatrix, generatedBatchResult.examSet)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                      >
                        <Download className="w-3.5 h-3.5" /> Xuất Excel (.xlsx)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void exportMasterAnswerKeyToDocx(masterMatrix, generatedBatchResult.examSet)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                      >
                        <Download className="w-3.5 h-3.5" /> Xuất Bảng Đáp án Word
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void exportMasterAnswerKeyToPdfFile(masterMatrix, generatedBatchResult.examSet)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                      >
                        <Download className="w-3.5 h-3.5" /> Xuất Bảng Đáp án PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => printMasterAnswerKeyA4(masterMatrix)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                      >
                        <Printer className="w-3.5 h-3.5" /> In Bảng Đáp án
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void exportMergedExamSetToDocx(generatedBatchResult.variants, questions, 'exam-only')
                      }
                      className="px-3 py-1.5 rounded-lg border border-sky-400 bg-white text-sky-900 text-xs font-bold hover:bg-sky-50"
                    >
                      Xuất gộp {generatedBatchResult.variants.length} mã vào 1 Word (.docx)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void exportMergedExamSetToPdfFile(generatedBatchResult.variants, questions, false)
                      }
                      className="px-3 py-1.5 rounded-lg border border-indigo-400 bg-white text-indigo-900 text-xs font-bold hover:bg-indigo-50"
                    >
                      Xuất gộp {generatedBatchResult.variants.length} mã vào 1 PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void exportExamSetDocxZip(generatedBatchResult.variants, questions, 'exam-only')
                      }
                      className="px-3 py-1.5 rounded-lg border border-emerald-400 bg-white text-emerald-900 text-xs font-bold hover:bg-emerald-50"
                    >
                      Tải ZIP (Word từng mã + Excel)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void exportExamSetPackageZip(generatedBatchResult.variants, questions)
                      }
                      className="px-3 py-1.5 rounded-lg border border-indigo-500 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                    >
                      Tải ZIP trọn bộ (Word + PDF + Excel)
                    </button>
                  </div>

                  {generatedBatchResult.specialNotes.length > 0 && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                      <div className="font-bold">Ghi chú xử lý câu hỏi đặc biệt khi trộn:</div>
                      <ul className="list-disc pl-5">
                        {generatedBatchResult.specialNotes.map((n, ni) => (
                          <li key={ni}>{n}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {generatedBatchResult.warning && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950">
                      {generatedBatchResult.warning}
                    </div>
                  )}

                  <div className="overflow-x-auto max-h-96 bg-white rounded-lg border border-slate-200">
                    <table className="w-full border-collapse text-xs">
                      <thead className="bg-slate-100 sticky top-0">
                        <tr>
                          <th className="border border-slate-300 p-2 text-center">Phần</th>
                          <th className="border border-slate-300 p-2 text-center">Câu</th>
                          {masterMatrix.codes.map((c) => (
                            <th key={c} className="border border-slate-300 p-2 text-center font-mono">
                              Mã {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {masterMatrix.rows.map((r) => (
                          <tr key={`${r.part}-${r.globalQuestionNum}`}>
                            <td className="border border-slate-300 p-1.5 text-center font-semibold">
                              Phần {r.part}
                            </td>
                            <td className="border border-slate-300 p-1.5 text-center font-bold">
                              Câu {r.partQuestionNum}
                            </td>
                            {masterMatrix.codes.map((c) => (
                              <td
                                key={c}
                                className="border border-slate-300 p-1.5 text-center font-mono font-bold text-emerald-800"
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
              );
            })()}
          </div>
        )}
      </div>

      {/* Bottom Wizard Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại Bước trước
        </button>

        <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-600">
          <FileSpreadsheet className="w-4 h-4 text-sky-600" />
          <span>
            Vật lý {grade} · {semester === 'Cả năm' ? 'Cả năm' : `HK ${semester}`} · {EXAM_TYPE_LABELS[examType]}
          </span>
        </div>

        {step < 11 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(11, s + 1))}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700"
          >
            Tiếp tục (Bước {step + 1}) <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setStep(1);
              setAssembledQuestions([]);
              setSavedNotice(null);
              setSaveError(null);
            }}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
          >
            <ClipboardCheck className="w-4 h-4" /> Tạo đề mới khác
          </button>
        )}
      </div>
    </div>
  );
};
