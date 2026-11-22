import type {
  CognitiveLevel,
  ExamConfig,
  ExamMatrixRow,
  ExamPaper,
  ExamSpecRow,
  ExamType,
  QuestionFormat,
  QuestionItem,
} from '../types/physics.ts';

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  'thuong-xuyen': 'Kiểm tra thường xuyên',
  'giua-ky': 'Kiểm tra giữa học kỳ',
  'cuoi-ky': 'Kiểm tra cuối học kỳ',
  'tot-nghiep-thpt': 'Đề luyện thi tốt nghiệp THPT',
  'on-tap': 'Đề ôn tập / Luyện tập',
  'chuyen-de': 'Kiểm tra chuyên đề',
};

export interface ExamTypePreset {
  type: ExamType;
  label: string;
  mcCount: number;
  tfCount: number;
  saCount: number;
  durationMinutes: number;
  totalScore: number;
  isEditableTemplate: boolean;
  description: string;
}

export const EXAM_TYPE_PRESETS: Record<ExamType, ExamTypePreset> = {
  'thuong-xuyen': {
    type: 'thuong-xuyen',
    label: 'Kiểm tra thường xuyên',
    mcCount: 10,
    tfCount: 0,
    saCount: 0,
    durationMinutes: 15,
    totalScore: 10,
    isEditableTemplate: true,
    description:
      'Cấu trúc mặc định gợi ý: 10 câu nhiều lựa chọn (15 phút, 10 điểm). Giáo viên có thể chỉnh sửa linh hoạt theo kế hoạch dạy học.',
  },
  'giua-ky': {
    type: 'giua-ky',
    label: 'Kiểm tra giữa học kỳ',
    mcCount: 12,
    tfCount: 3,
    saCount: 4,
    durationMinutes: 45,
    totalScore: 10,
    isEditableTemplate: true,
    description:
      'Cấu trúc mặc định gợi ý: 12 câu nhiều lựa chọn + 3 câu Đúng/Sai (mỗi câu 4 ý) + 4 câu trả lời ngắn = 19 câu (45 phút, 10 điểm). Không cố định bắt buộc, có thể chỉnh sửa.',
  },
  'cuoi-ky': {
    type: 'cuoi-ky',
    label: 'Kiểm tra cuối học kỳ',
    mcCount: 18,
    tfCount: 4,
    saCount: 6,
    durationMinutes: 50,
    totalScore: 10,
    isEditableTemplate: true,
    description:
      'Cấu trúc mặc định gợi ý: 18 câu nhiều lựa chọn + 4 câu Đúng/Sai + 6 câu trả lời ngắn = 28 câu (50 phút, 10 điểm). Có thể điều chỉnh linh hoạt theo phân phối chương trình.',
  },
  'tot-nghiep-thpt': {
    type: 'tot-nghiep-thpt',
    label: 'Đề luyện thi tốt nghiệp THPT môn Vật lý',
    mcCount: 18,
    tfCount: 4,
    saCount: 6,
    durationMinutes: 50,
    totalScore: 10,
    isEditableTemplate: false,
    description:
      'Đủ 3 phần chuẩn đề thi 2025: Phần I 18 câu nhiều lựa chọn (0,25 đ/câu = 4,5đ); Phần II 4 câu Đúng/Sai = 16 ý (0,1/0,25/0,5/1,0 đ/câu = 4,0đ); Phần III 6 câu trả lời ngắn (0,25 đ/câu = 1,5đ). Tổng 28 câu – 40 lệnh hỏi – 50 phút – 10 điểm.',
  },
  'on-tap': {
    type: 'on-tap',
    label: 'Đề ôn tập / Luyện tập',
    mcCount: 10,
    tfCount: 2,
    saCount: 3,
    durationMinutes: 35,
    totalScore: 10,
    isEditableTemplate: true,
    description: 'Cấu trúc ôn tập theo chuyên đề, có thể tùy chỉnh số lượng câu ở từng phần.',
  },
  'chuyen-de': {
    type: 'chuyen-de',
    label: 'Kiểm tra chuyên đề',
    mcCount: 10,
    tfCount: 2,
    saCount: 2,
    durationMinutes: 45,
    totalScore: 10,
    isEditableTemplate: true,
    description: 'Cấu trúc kiểm tra chuyên đề học tập Vật lý, có thể tùy chỉnh linh hoạt.',
  },
};

export function cloneQuestionItem(q: QuestionItem): QuestionItem {
  return {
    ...q,
    options: q.options ? [...q.options] : undefined,
    trueFalseAnswers: q.trueFalseAnswers ? [...q.trueFalseAnswers] : undefined,
    trueFalseSolutions: q.trueFalseSolutions ? [...q.trueFalseSolutions] : undefined,
    graphData: q.graphData
      ? {
          ...q.graphData,
          points: q.graphData.points.map((p) => ({ ...p })),
        }
      : undefined,
    tableData: q.tableData
      ? {
          headers: [...q.tableData.headers],
          rows: q.tableData.rows.map((r) => [...r]),
        }
      : undefined,
  };
}

export function resolveExamQuestions(exam: ExamPaper, bank: QuestionItem[]): QuestionItem[] {
  return exam.questionIds
    .map((id) => exam.questionSnapshots?.[id] ?? bank.find((q) => q.id === id))
    .filter(Boolean)
    .map((q) => cloneQuestionItem(q as QuestionItem));
}

export function getQuestionScore(exam: Pick<ExamPaper, 'questionScores'>, qId: string, fallback = 1): number {
  const s = exam.questionScores?.[qId];
  return typeof s === 'number' && Number.isFinite(s) ? s : fallback;
}

export function computeExamTotalScore(
  questions: QuestionItem[],
  questionScores?: Record<string, number>
): number {
  const sum = questions.reduce((acc, q) => {
    const val = questionScores?.[q.id];
    return acc + (typeof val === 'number' && Number.isFinite(val) ? val : 1);
  }, 0);
  return Math.round(sum * 100) / 100;
}

/**
 * Thang điểm chuẩn câu Đúng/Sai (4 ý):
 * 0 ý đúng = 0; 1 ý đúng = 0,1; 2 ý đúng = 0,25; 3 ý đúng = 0,5; 4 ý đúng = 1,0 (tỉ lệ theo maxScore).
 */
export function scoreTrueFalseQuestion(correctSubCount: number, maxScore = 1): number {
  const ratio =
    correctSubCount >= 4
      ? 1.0
      : correctSubCount === 3
      ? 0.5
      : correctSubCount === 2
      ? 0.25
      : correctSubCount === 1
      ? 0.1
      : 0;
  return Math.round(ratio * maxScore * 1000) / 1000;
}

export function computeDefaultQuestionScores(
  questions: QuestionItem[],
  examType: ExamType = 'giua-ky',
  totalScore = 10
): Record<string, number> {
  const scores: Record<string, number> = {};
  if (questions.length === 0) return scores;

  const mcs = questions.filter((q) => q.format === 'trac-nghiem');
  const tfs = questions.filter((q) => q.format === 'dung-sai');
  const sas = questions.filter((q) => q.format === 'tra-loi-ngan');

  if (
    (examType === 'tot-nghiep-thpt' || examType === 'cuoi-ky') &&
    mcs.length === 18 &&
    tfs.length === 4 &&
    sas.length === 6 &&
    Math.abs(totalScore - 10) < 0.01
  ) {
    mcs.forEach((q) => (scores[q.id] = 0.25));
    tfs.forEach((q) => (scores[q.id] = 1.0));
    sas.forEach((q) => (scores[q.id] = 0.25));
    return scores;
  }

  if (
    examType === 'giua-ky' &&
    mcs.length === 12 &&
    tfs.length === 3 &&
    sas.length === 4 &&
    Math.abs(totalScore - 10) < 0.01
  ) {
    mcs.forEach((q) => (scores[q.id] = 0.25));
    tfs.forEach((q) => (scores[q.id] = 1.0));
    sas.forEach((q) => (scores[q.id] = 1.0));
    return scores;
  }

  if (tfs.length === 0 && sas.length === 0) {
    const each = Math.floor((totalScore / questions.length) * 100) / 100;
    let running = 0;
    questions.forEach((q, i) => {
      if (i === questions.length - 1) {
        scores[q.id] = Math.round((totalScore - running) * 100) / 100;
      } else {
        scores[q.id] = each;
        running += each;
      }
    });
    return scores;
  }

  // Weighted: TF = 4 units, SA = 2 units, MC = 1 unit, adjusted cleanly to sum to totalScore
  const weightOf = (q: QuestionItem) =>
    q.format === 'dung-sai' ? 4 : q.format === 'tra-loi-ngan' ? 2 : 1;
  const totalWeight = questions.reduce((acc, q) => acc + weightOf(q), 0);
  let running = 0;
  questions.forEach((q, idx) => {
    if (idx === questions.length - 1) {
      scores[q.id] = Math.round((totalScore - running) * 100) / 100;
    } else {
      const val = Math.round(((totalScore * weightOf(q)) / totalWeight) * 100) / 100;
      scores[q.id] = val;
      running += val;
    }
  });
  return scores;
}

export function computeCognitiveAndFormatStats(questions: QuestionItem[]) {
  const byLevel: Record<CognitiveLevel, number> = {
    'nhan-biet': 0,
    'thong-hieu': 0,
    'van-dung': 0,
    'van-dung-cao': 0,
  };
  const byFormat: Record<QuestionFormat, number> = {
    'trac-nghiem': 0,
    'dung-sai': 0,
    'tra-loi-ngan': 0,
  };
  questions.forEach((q) => {
    byLevel[q.level] = (byLevel[q.level] || 0) + 1;
    byFormat[q.format] = (byFormat[q.format] || 0) + 1;
  });
  return { byLevel, byFormat };
}

export function recomputeMatrixFromQuestions(
  questions: QuestionItem[],
  questionScores?: Record<string, number>
): ExamMatrixRow[] {
  const map = new Map<string, ExamMatrixRow>();
  questions.forEach((q) => {
    const topicName = q.chapter?.trim() || q.topic?.trim() || 'Chủ đề Vật lý';
    if (!map.has(topicName)) {
      map.set(topicName, { topic: topicName, nb: 0, th: 0, vd: 0, vdc: 0, points: 0 });
    }
    const row = map.get(topicName)!;
    if (q.level === 'nhan-biet') row.nb += 1;
    else if (q.level === 'thong-hieu') row.th += 1;
    else if (q.level === 'van-dung') row.vd += 1;
    else row.vdc += 1;
    const pts = questionScores?.[q.id];
    row.points = Math.round(((row.points || 0) + (typeof pts === 'number' && Number.isFinite(pts) ? pts : 1)) * 100) / 100;
  });
  return Array.from(map.values());
}

export function generateSpecsFromQuestions(questions: QuestionItem[]): ExamSpecRow[] {
  const grouped = new Map<string, { topic: string; level: CognitiveLevel; reqs: Set<string>; nums: string[] }>();
  questions.forEach((q, idx) => {
    const topic = q.chapter?.trim() || q.topic?.trim() || 'Chủ đề Vật lý';
    const key = `${topic}::${q.level}`;
    if (!grouped.has(key)) {
      grouped.set(key, { topic, level: q.level, reqs: new Set<string>(), nums: [] });
    }
    const g = grouped.get(key)!;
    g.nums.push(`Câu ${idx + 1}`);
    if (q.requirement?.trim()) {
      g.reqs.add(q.requirement.trim());
    } else if (q.lesson?.trim()) {
      g.reqs.add(`Vận dụng kiến thức bài: ${q.lesson.trim()}.`);
    } else {
      g.reqs.add(`Nắm vững kiến thức và giải quyết câu hỏi chủ đề ${topic}.`);
    }
  });
  return Array.from(grouped.values()).map((g) => ({
    topic: g.topic,
    level: g.level,
    requirement: Array.from(g.reqs).join(' '),
    questionCount: g.nums.length,
    questionNumbers: g.nums.join(', '),
  }));
}

export interface ExamCompletenessReport {
  isComplete: boolean;
  errors: string[];
  warnings: string[];
  partSummary: {
    mc: { actual: number; expected: number };
    tf: { actual: number; expected: number };
    sa: { actual: number; expected: number };
  };
  totalCommands: number;
  totalScore: number;
  duplicateQuestionIndices: number[];
}

function normalizePromptKey(prompt: string): string {
  return (prompt || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function validateExamCompleteness(
  exam: ExamPaper,
  bank: QuestionItem[],
  overrideQuestions?: QuestionItem[]
): ExamCompletenessReport {
  const qs = overrideQuestions ?? resolveExamQuestions(exam, bank);
  const { byFormat } = computeCognitiveAndFormatStats(qs);
  const preset = EXAM_TYPE_PRESETS[exam.examType || 'giua-ky'];
  const cfg: ExamConfig = exam.examConfig || {
    mcCount: preset.mcCount,
    tfCount: preset.tfCount,
    saCount: preset.saCount,
    durationMinutes: preset.durationMinutes,
    totalScore: preset.totalScore,
  };

  const errors: string[] = [];
  const warnings: string[] = [];

  if (cfg.mcCount > 0 && byFormat['trac-nghiem'] < cfg.mcCount) {
    errors.push(
      `Phần I (Nhiều lựa chọn): Đã có ${byFormat['trac-nghiem']}/${cfg.mcCount} câu, còn thiếu ${
        cfg.mcCount - byFormat['trac-nghiem']
      } câu.`
    );
  }
  if (cfg.tfCount > 0 && byFormat['dung-sai'] < cfg.tfCount) {
    errors.push(
      `Phần II (Đúng/Sai): Đã có ${byFormat['dung-sai']}/${cfg.tfCount} câu, còn thiếu ${
        cfg.tfCount - byFormat['dung-sai']
      } câu.`
    );
  }
  if (cfg.saCount > 0 && byFormat['tra-loi-ngan'] < cfg.saCount) {
    errors.push(
      `Phần III (Trả lời ngắn): Đã có ${byFormat['tra-loi-ngan']}/${cfg.saCount} câu, còn thiếu ${
        cfg.saCount - byFormat['tra-loi-ngan']
      } câu.`
    );
  }

  // Check duplicate prompts or duplicate IDs
  const seenPrompts = new Map<string, number>();
  const duplicateQuestionIndices: number[] = [];
  qs.forEach((q, idx) => {
    const num = idx + 1;
    if (!q.prompt?.trim()) {
      errors.push(`Câu ${num} chưa có nội dung đề bài.`);
    }
    if (!q.solution?.trim()) {
      errors.push(`Câu ${num} chưa có lời giải chi tiết.`);
    }
    if (!q.chapter?.trim()) {
      errors.push(`Câu ${num} chưa gắn chương/chủ đề.`);
    }
    if (q.format === 'trac-nghiem') {
      if (!q.options || q.options.length < 4 || q.options.some((o) => !o.trim())) {
        errors.push(`Câu ${num} (Nhiều lựa chọn) chưa đủ 4 phương án A, B, C, D hợp lệ.`);
      }
      if (q.correctIndex === undefined || q.correctIndex < 0 || q.correctIndex > 3) {
        errors.push(`Câu ${num} chưa chọn đáp án đúng.`);
      }
    } else if (q.format === 'dung-sai') {
      if (!q.options || q.options.length < 4 || q.options.some((o) => !o.trim())) {
        errors.push(`Câu ${num} (Đúng/Sai) chưa đủ 4 ý a, b, c, d.`);
      }
      if (!q.trueFalseAnswers || q.trueFalseAnswers.length < 4) {
        errors.push(`Câu ${num} (Đúng/Sai) chưa xác định đầy đủ đáp án Đúng/Sai cho 4 ý.`);
      }
    } else if (q.format === 'tra-loi-ngan') {
      if (!q.shortAnswer?.trim()) {
        errors.push(`Câu ${num} (Trả lời ngắn) chưa có đáp án chuẩn.`);
      }
    }

    const pKey = normalizePromptKey(q.prompt);
    if (pKey) {
      if (seenPrompts.has(pKey)) {
        duplicateQuestionIndices.push(idx);
        errors.push(
          `Câu ${num} bị trùng nội dung với Câu ${seenPrompts.get(pKey)! + 1}. Không được trùng câu hỏi trong cùng một đề.`
        );
      } else {
        seenPrompts.set(pKey, idx);
      }
    }
  });

  const totalScore = computeExamTotalScore(qs, exam.questionScores);
  const expectedScore = cfg.totalScore || 10;
  if (Math.abs(totalScore - expectedScore) > 0.05) {
    errors.push(`Tổng điểm hiện tại là ${totalScore} điểm, chưa khớp thang điểm chuẩn ${expectedScore} điểm.`);
  }

  if (!exam.matrixData || exam.matrixData.length === 0) {
    errors.push('Đề chưa có dữ liệu Ma trận đề đã lưu.');
  }
  if (!exam.specsData || exam.specsData.length === 0) {
    errors.push('Đề chưa có dữ liệu Bản đặc tả đã lưu.');
  }

  const totalCommands = byFormat['trac-nghiem'] + byFormat['dung-sai'] * 4 + byFormat['tra-loi-ngan'];
  if (exam.examType === 'tot-nghiep-thpt' && totalCommands !== 40) {
    warnings.push(`Đề luyện thi tốt nghiệp THPT chuẩn có 40 lệnh hỏi (18 + 4×4 + 6), hiện có ${totalCommands} lệnh hỏi.`);
  }

  return {
    isComplete: errors.length === 0,
    errors,
    warnings,
    partSummary: {
      mc: { actual: byFormat['trac-nghiem'], expected: cfg.mcCount },
      tf: { actual: byFormat['dung-sai'], expected: cfg.tfCount },
      sa: { actual: byFormat['tra-loi-ngan'], expected: cfg.saCount },
    },
    totalCommands,
    totalScore,
    duplicateQuestionIndices,
  };
}

function questionCoreFingerprint(q: QuestionItem): string {
  return JSON.stringify({
    format: q.format,
    level: q.level,
    chapter: q.chapter,
    prompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
    trueFalseAnswers: q.trueFalseAnswers,
    shortAnswer: q.shortAnswer,
    shortUnit: q.shortUnit,
    formulaLatex: q.formulaLatex,
    imageDataUrl: q.imageDataUrl,
    circuitSvg: q.circuitSvg,
    graphData: q.graphData,
    tableData: q.tableData,
  });
}

export function duplicateExamPaper(
  source: ExamPaper,
  bank: QuestionItem[],
  options?: { asNewVersionFromLocked?: boolean }
): ExamPaper {
  const asVersion = !!options?.asNewVersionFromLocked;
  const resolved = resolveExamQuestions(source, bank);
  const snaps: Record<string, QuestionItem> = {};
  resolved.forEach((q) => {
    snaps[q.id] = cloneQuestionItem(q);
  });

  const nowDate = new Date().toISOString().slice(0, 10);
  const newId = `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const clonedScores: Record<string, number> = {};
  resolved.forEach((q) => {
    clonedScores[q.id] = getQuestionScore(source, q.id, 1);
  });

  return {
    ...source,
    id: newId,
    title: asVersion ? `${source.title} (Phiên bản chỉnh sửa)` : `${source.title} (Bản sao)`,
    createdAt: nowDate,
    updatedAt: new Date().toISOString(),
    questionIds: resolved.map((q) => q.id),
    questionSnapshots: snaps,
    questionScores: clonedScores,
    totalScore: computeExamTotalScore(resolved, clonedScores),
    matrixData: source.matrixData ? source.matrixData.map((r) => ({ ...r })) : undefined,
    specsData: source.specsData ? source.specsData.map((r) => ({ ...r })) : undefined,
    solutionOutdatedIds: source.solutionOutdatedIds ? [...source.solutionOutdatedIds] : undefined,
    locked: false,
    published: asVersion ? false : source.published,
    parentExamId: asVersion ? source.id : source.parentExamId,
    versionLabel: asVersion ? 'Phiên bản mới tách từ đề đã khóa' : 'Bản nhân bản độc lập',
  };
}

export function syncExamOnSave(
  originalExam: ExamPaper | null,
  draftExam: ExamPaper,
  draftQuestions: QuestionItem[],
  opts?: { markSpecsFresh?: boolean }
): ExamPaper {
  const snapshots: Record<string, QuestionItem> = {};
  const normalizedScores: Record<string, number> = {};
  const outdatedSolutions = new Set<string>(draftExam.solutionOutdatedIds || []);

  const originalQuestionsMap = new Map<string, QuestionItem>();
  if (originalExam) {
    originalExam.questionIds.forEach((qid) => {
      const snap = originalExam.questionSnapshots?.[qid];
      if (snap) originalQuestionsMap.set(qid, snap);
    });
  }

  let structureOrContentChanged = !originalExam || originalExam.questionIds.length !== draftQuestions.length;

  draftQuestions.forEach((q, idx) => {
    snapshots[q.id] = cloneQuestionItem(q);
    const score = draftExam.questionScores?.[q.id];
    normalizedScores[q.id] = typeof score === 'number' && Number.isFinite(score) && score >= 0 ? score : 1;

    const orig = originalQuestionsMap.get(q.id);
    if (!orig) {
      structureOrContentChanged = true;
    } else {
      if (originalExam && originalExam.questionIds[idx] !== q.id) {
        structureOrContentChanged = true;
      }
      const coreChanged = questionCoreFingerprint(orig) !== questionCoreFingerprint(q);
      const solutionChanged = orig.solution !== q.solution;
      if (coreChanged) {
        structureOrContentChanged = true;
        if (!solutionChanged && (q.solution || '').trim()) {
          outdatedSolutions.add(q.id);
        }
      }
      if (solutionChanged) {
        outdatedSolutions.delete(q.id);
      }
    }
  });

  const nextMatrix = draftExam.matrixData
    ? recomputeMatrixFromQuestions(draftQuestions, normalizedScores)
    : undefined;

  const hasSavedSpecs = !!(draftExam.specsData && draftExam.specsData.length > 0);
  const nextSpecsOutdated = opts?.markSpecsFresh
    ? false
    : hasSavedSpecs
    ? Boolean(draftExam.specsOutdated || structureOrContentChanged)
    : false;

  const preliminary: ExamPaper = {
    ...draftExam,
    subject: draftExam.subject || 'Vật lý',
    updatedAt: new Date().toISOString(),
    questionIds: draftQuestions.map((q) => q.id),
    questionSnapshots: snapshots,
    questionScores: normalizedScores,
    totalScore: computeExamTotalScore(draftQuestions, normalizedScores),
    matrixData: nextMatrix,
    specsOutdated: nextSpecsOutdated,
    solutionOutdatedIds: outdatedSolutions.size > 0 ? Array.from(outdatedSolutions) : undefined,
  };

  const report = validateExamCompleteness(preliminary, [], draftQuestions);
  return {
    ...preliminary,
    isComplete: report.isComplete,
    locked: report.isComplete ? Boolean(draftExam.locked) : false,
  };
}
