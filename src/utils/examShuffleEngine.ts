import {
  ExamPaper,
  ExamSet,
  ExamShuffleConfig,
  QuestionItem,
} from '../types/physics';
import {
  cloneQuestionItem,
  computeExamTotalScore,
  generateSpecsFromQuestions,
  recomputeMatrixFromQuestions,
  resolveExamQuestions,
} from './examSync';

export const MIN_EXAM_VARIANT_COUNT = 1;
export const MAX_EXAM_VARIANT_COUNT = 100;

export interface CodeGenerationValidation {
  valid: boolean;
  quantity: number;
  startCode: string;
  codes: string[];
  duplicateCodes: string[];
  suggestedStartCode?: string;
  errors: string[];
}

/**
 * Generates sequential numeric codes preserving leading zeros.
 * Example: startCode="001", count=3 => ["001", "002", "003"]
 * Example: startCode="101", count=10 => ["101", ..., "110"]
 */
export function buildSequentialExamCodes(startCodeRaw: string, quantity: number): string[] {
  const clean = startCodeRaw.trim();
  if (!/^\d+$/.test(clean) || quantity < 1) return [];
  const startNum = Number.parseInt(clean, 10);
  if (!Number.isSafeInteger(startNum) || startNum < 0) return [];
  const width = clean.length;
  const codes: string[] = [];
  for (let i = 0; i < quantity; i++) {
    const val = startNum + i;
    const str = String(val);
    codes.push(str.length < width ? str.padStart(width, '0') : str);
  }
  return codes;
}

export function validateMultiCodeSetup(
  quantityRaw: number | string,
  startCodeRaw: string,
  existingExams: ExamPaper[] = [],
  existingSets: ExamSet[] = [],
  options?: { ignoreSetId?: string }
): CodeGenerationValidation {
  const errors: string[] = [];
  const qNum = typeof quantityRaw === 'number' ? quantityRaw : Number(String(quantityRaw).trim());
  const startCode = String(startCodeRaw ?? '').trim();

  if (!Number.isFinite(qNum) || !Number.isInteger(qNum)) {
    errors.push('Số lượng mã đề phải là một số nguyên dương hợp lệ.');
  } else if (qNum < MIN_EXAM_VARIANT_COUNT || qNum > MAX_EXAM_VARIANT_COUNT) {
    errors.push(
      `Số lượng mã đề phải nằm trong khoảng từ ${MIN_EXAM_VARIANT_COUNT} đến ${MAX_EXAM_VARIANT_COUNT} mã đề.`
    );
  }

  if (!startCode) {
    errors.push('Vui lòng nhập Mã đề bắt đầu (ví dụ: 101 hoặc 001).');
  } else if (!/^\d+$/.test(startCode)) {
    errors.push('Mã đề bắt đầu chỉ được chứa chữ số không âm (ví dụ: 101, 001, 201).');
  } else if (startCode.length > 8) {
    errors.push('Mã đề bắt đầu tối đa 8 chữ số.');
  }

  const quantity = Number.isInteger(qNum) ? qNum : 0;
  const codes =
    errors.length === 0 ? buildSequentialExamCodes(startCode, quantity) : [];

  const existingCodeSet = new Set<string>();
  existingExams.forEach((ex) => {
    if (options?.ignoreSetId && ex.examSetId === options.ignoreSetId) return;
    if (ex.examCode?.trim()) existingCodeSet.add(ex.examCode.trim());
  });
  existingSets.forEach((s) => {
    if (options?.ignoreSetId && s.id === options.ignoreSetId) return;
    s.codes.forEach((c) => existingCodeSet.add(c.trim()));
  });

  const duplicateCodes = codes.filter((c) => existingCodeSet.has(c));
  let suggestedStartCode: string | undefined;

  if (duplicateCodes.length > 0) {
    // Compute a conflict-free suggestion without overwriting user's input automatically
    const width = startCode.length || 3;
    let maxExistingNum = Number.parseInt(startCode || '100', 10);
    existingCodeSet.forEach((code) => {
      if (/^\d+$/.test(code)) {
        const n = Number.parseInt(code, 10);
        if (n >= maxExistingNum) maxExistingNum = n;
      }
    });
    const candidateNum = Math.max(101, maxExistingNum + 1);
    suggestedStartCode = String(candidateNum).padStart(width, '0');
    errors.push(
      `Mã đề bị trùng với đề đã lưu trong hệ thống: ${duplicateCodes.slice(0, 6).join(', ')}${
        duplicateCodes.length > 6 ? ` (và ${duplicateCodes.length - 6} mã khác)` : ''
      }. Vui lòng chọn mã đề bắt đầu khác để không ghi đè đề cũ.`
    );
  }

  return {
    valid: errors.length === 0 && codes.length === quantity && quantity >= 1,
    quantity,
    startCode,
    codes,
    duplicateCodes,
    suggestedStartCode,
    errors,
  };
}

export function formatCodePreviewList(codes: string[], maxInline = 10): string {
  if (codes.length === 0) return '';
  if (codes.length <= maxInline) return codes.join(' – ');
  const head = codes.slice(0, 4).join(' – ');
  const tail = codes.slice(-2).join(' – ');
  return `${head} – ... – ${tail}`;
}

// ==================== SEEDED DETERMINISTIC PRNG ====================

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function createSeededRng(seedStr: string): () => number {
  let a = fnv1a32(seedStr) || 1;
  return function mulberry32() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fisherYates<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ==================== SPECIAL CASE & DEPENDENCY DETECTION ====================

export function stripOptionPrefix(opt: string, format: 'trac-nghiem' | 'dung-sai'): string {
  const s = (opt || '').trim();
  if (format === 'trac-nghiem') {
    return s.replace(/^[A-D]\.\s*/, '').trim();
  }
  return s.replace(/^[a-d]\)\s*/i, '').trim();
}

function normalizeVietnameseForDetection(text: string): string {
  return (text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\$[^$]*\$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export interface SpecialCaseCheckResult {
  lockOptionsOrder: boolean;
  lockStatementsOrder: boolean;
  reason?: string;
}

export function detectQuestionShuffleConstraints(q: QuestionItem): SpecialCaseCheckResult {
  if (q.format === 'trac-nghiem' && q.options && q.options.length === 4) {
    const optsPlain = q.options.map((o) => normalizeVietnameseForDetection(stripOptionPrefix(o, 'trac-nghiem')));
    const combined = optsPlain.join(' | ');

    const compositePatterns: RegExp[] = [
      /cả\s+(?:hai\s+)?(?:phương\s+án\s+|đáp\s+án\s+|câu\s+|ý\s+)?[abcd]\s*(?:và|,|&)\s*[abcd]/i,
      /(?:phương\s+án|đáp\s+án|ý)\s+[abcd]\s*(?:và|,)\s*[abcd]\s*(?:đều\s+)?(?:đúng|sai)/i,
      /tất\s+cả\s+(?:các\s+)?(?:phương\s+án|đáp\s+án|câu|ý)\s*(?:trên|nêu\s+trên|sau|ở\s+trên)/i,
      /(?:các|những|mọi)\s+(?:phương\s+án|đáp\s+án|ý)\s+(?:trên|nêu\s+trên)\s+(?:đều\s+)?(?:đúng|sai)/i,
      /không\s+(?:có|chọn)\s+(?:phương\s+án|đáp\s+án|câu)\s+nào\s+(?:trên|đúng)/i,
      /\b(?:a|b|c|d)\s+(?:và|,)\s+(?:a|b|c|d)\s+(?:đều\s+)?(?:đúng|sai)\b/i,
      /(?:phương\s+án|đáp\s+án)\s+[abcd]\b/i,
    ];

    const hasLockedPhrase = optsPlain.some((opt) =>
      compositePatterns.some((re) => re.test(opt))
    ) || compositePatterns.some((re) => re.test(combined));

    if (hasLockedPhrase) {
      return {
        lockOptionsOrder: true,
        lockStatementsOrder: false,
        reason:
          'Có phương án tham chiếu vị trí ("Cả A và B", "Tất cả các phương án trên"...), giữ nguyên thứ tự 4 phương án để đảm bảo ngữ nghĩa chính xác.',
      };
    }
  }

  if (q.format === 'dung-sai' && q.options && q.options.length === 4) {
    const stmtsPlain = q.options.map((o) => normalizeVietnameseForDetection(stripOptionPrefix(o, 'dung-sai')));
    const tfDependencyPatterns: RegExp[] = [
      /(?:theo|từ|dựa\s+vào|sử\s+dụng\s+kết\s+quả)\s+(?:ý|câu|phát\s+biểu)\s*[a-d]\b/i,
      /\b(?:ở|tại)\s+(?:ý|câu)\s*[a-d]\b/i,
      /\b(?:ý|câu)\s+(?:trên|a|b|c)\s+(?:suy\s+ra|đã\s+tính|cho\s+thấy)/i,
      /từ\s+kết\s+quả\s+(?:ở\s+)?trên/i,
    ];
    const hasDep = stmtsPlain.some((st) => tfDependencyPatterns.some((re) => re.test(st)));
    if (hasDep) {
      return {
        lockOptionsOrder: false,
        lockStatementsOrder: true,
        reason:
          'Các ý Đúng/Sai có liên kết phụ thuộc thứ tự ("từ ý a", "kết quả trên"...), giữ cố định thứ tự các ý a, b, c, d.',
      };
    }
  }

  return {
    lockOptionsOrder: false,
    lockStatementsOrder: false,
  };
}

/**
 * Checks whether a question references the immediately preceding question(s) or shared context,
 * so contiguous dependent blocks stay ordered together within the same section.
 */
function isDependentOnPreviousQuestion(q: QuestionItem): boolean {
  const plain = normalizeVietnameseForDetection(q.prompt);
  return (
    /(?:dữ\s+kiện|bài\s+toán)\s+(?:ở|của)\s+câu\s+trên/i.test(plain) ||
    /từ\s+kết\s+quả\s+(?:của\s+)?câu\s+trên/i.test(plain) ||
    /sử\s+dụng\s+(?:lại\s+)?kết\s+quả\s+câu\s+\d+/i.test(plain)
  );
}

function isSharedContextHeaderQuestion(q: QuestionItem): boolean {
  const plain = normalizeVietnameseForDetection(q.prompt);
  return /(?:dữ\s+kiện|thông\s+tin)\s+(?:sau\s+)?dùng\s+(?:chung\s+)?cho\s+(?:các\s+)?câu/i.test(plain);
}

function groupPartBlocks(partQuestions: QuestionItem[]): QuestionItem[][] {
  const blocks: QuestionItem[][] = [];
  for (let i = 0; i < partQuestions.length; i++) {
    const q = partQuestions[i];
    if (blocks.length > 0 && isDependentOnPreviousQuestion(q)) {
      blocks[blocks.length - 1].push(q);
    } else if (isSharedContextHeaderQuestion(q) && i + 1 < partQuestions.length) {
      blocks.push([q, partQuestions[i + 1]]);
      i++;
    } else {
      blocks.push([q]);
    }
  }
  return blocks;
}

// ==================== SOLUTION REFERENCE SYNCHRONIZATION ====================

/**
 * Safely updates explicit answer-choice references in a solution (e.g. "Chọn đáp án A", "Phương án B đúng")
 * without touching physics symbols or units like "$I = 2 A$".
 */
function syncMcSolutionText(
  solution: string,
  origToNewIndex: number[]
): string {
  if (!solution) return solution;
  // Match explicit Vietnamese MC answer phrases followed by A/B/C/D at word/clause boundaries
  return solution.replace(
    /((?:Chọn|Đáp\s+án(?:\s+đúng(?:\s+là)?)?|Phương\s+án(?:\s+đúng(?:\s+là)?)?)\s*[:\-]?\s*)(?:\*\*|<strong>)?\b([A-D])\b(?:\*\*|<\/strong>)?(?=\s*(?:[.,;:)\]<]|$|\s))/gi,
    (_full, prefix: string, letter: string) => {
      const origIdx = letter.toUpperCase().charCodeAt(0) - 65;
      const newIdx = origToNewIndex[origIdx];
      if (newIdx === undefined || newIdx < 0 || newIdx > 3) return _full;
      return `${prefix}${String.fromCharCode(65 + newIdx)}`;
    }
  );
}

function syncTfSolutionText(
  solution: string,
  statementOrder: number[] // newIndex -> origIndex
): string {
  if (!solution) return solution;
  const isIdentity = statementOrder.every((v, i) => v === i);
  if (isIdentity) return solution;

  const origToNew: number[] = [0, 1, 2, 3];
  statementOrder.forEach((origIdx, newIdx) => {
    origToNew[origIdx] = newIdx;
  });

  // Update explicit standalone "Ý a)", "ý b)" references carefully
  return solution.replace(
    /(^|[\s;(])([Ýý]\s*)([a-d])\)/g,
    (_m, lead: string, word: string, ch: string) => {
      const origIdx = ch.toLowerCase().charCodeAt(0) - 97;
      const newIdx = origToNew[origIdx];
      if (newIdx === undefined) return _m;
      return `${lead}${word}${String.fromCharCode(97 + newIdx)})`;
    }
  );
}

// ==================== ANSWER DISTRIBUTION BALANCING (PART I) ====================

function applyMcPermutation(
  baseQ: QuestionItem,
  perm: number[] // newIndex -> origIndex
): QuestionItem {
  const cloned = cloneQuestionItem(baseQ);
  const rawOpts = cloned.options && cloned.options.length === 4 ? cloned.options : ['', '', '', ''];
  const cleanOpts = rawOpts.map((o) => stripOptionPrefix(o, 'trac-nghiem'));
  cloned.options = perm.map((origIdx) => cleanOpts[origIdx] ?? '');

  const baseCorrect = typeof baseQ.correctIndex === 'number' ? baseQ.correctIndex : 0;
  const newCorrect = perm.indexOf(baseCorrect);
  cloned.correctIndex = newCorrect >= 0 ? newCorrect : 0;

  const origToNew: number[] = [0, 1, 2, 3];
  perm.forEach((origIdx, newIdx) => {
    origToNew[origIdx] = newIdx;
  });
  cloned.solution = syncMcSolutionText(cloned.solution, origToNew);
  return cloned;
}

function applyTfPermutation(
  baseQ: QuestionItem,
  perm: number[] // newIndex -> origIndex
): QuestionItem {
  const cloned = cloneQuestionItem(baseQ);
  const rawStmts = cloned.options && cloned.options.length === 4 ? cloned.options : ['', '', '', ''];
  const cleanStmts = rawStmts.map((s) => stripOptionPrefix(s, 'dung-sai'));
  cloned.options = perm.map((origIdx) => cleanStmts[origIdx] ?? '');

  if (baseQ.trueFalseAnswers && baseQ.trueFalseAnswers.length === 4) {
    cloned.trueFalseAnswers = perm.map((origIdx) => Boolean(baseQ.trueFalseAnswers![origIdx]));
  }
  if (baseQ.trueFalseSolutions && baseQ.trueFalseSolutions.length === 4) {
    cloned.trueFalseSolutions = perm.map((origIdx) => baseQ.trueFalseSolutions![origIdx] || '');
  }
  cloned.solution = syncTfSolutionText(cloned.solution, perm);
  return cloned;
}

/**
 * Evaluates and gently rebalances Part I correct answer positions if they form
 * >2 consecutive identical letters, severe distribution skew, or repeating A-B-C-D cycles.
 * Mutates only non-locked MC questions' option permutations deterministically.
 */
function balancePartIMcDistributions(
  items: { baseQ: QuestionItem; perm: number[]; locked: boolean }[],
  rng: () => number
) {
  if (items.length < 4) return;
  const unlockedIndices = items
    .map((it, idx) => (!it.locked && typeof it.baseQ.correctIndex === 'number' ? idx : -1))
    .filter((idx) => idx >= 0);
  if (unlockedIndices.length === 0) return;

  const getLetterAt = (idx: number) => items[idx].perm.indexOf(items[idx].baseQ.correctIndex ?? 0);

  const rotatePermToTargetCorrect = (idx: number, targetCorrectIdx: number) => {
    const it = items[idx];
    const baseCorrect = it.baseQ.correctIndex ?? 0;
    const currPos = it.perm.indexOf(baseCorrect);
    if (currPos === targetCorrectIdx || currPos < 0) return;
    const next = [...it.perm];
    [next[currPos], next[targetCorrectIdx]] = [next[targetCorrectIdx], next[currPos]];
    it.perm = next;
  };

  const breakConsecutiveRuns = () => {
    for (let i = 2; i < items.length; i++) {
      const c0 = getLetterAt(i - 2);
      const c1 = getLetterAt(i - 1);
      const c2 = getLetterAt(i);
      if (c0 === c1 && c1 === c2) {
        const targetIdx = !items[i].locked
          ? i
          : !items[i - 1].locked
          ? i - 1
          : !items[i - 2].locked
          ? i - 2
          : -1;
        if (targetIdx < 0) continue;
        const counts = [0, 0, 0, 0];
        items.forEach((_, k) => {
          const l = getLetterAt(k);
          if (l >= 0 && l < 4) counts[l]++;
        });
        const prev1 = targetIdx > 0 ? getLetterAt(targetIdx - 1) : -1;
        const prev2 = targetIdx > 1 ? getLetterAt(targetIdx - 2) : -1;
        const next1 = targetIdx < items.length - 1 ? getLetterAt(targetIdx + 1) : -1;
        const next2 = targetIdx < items.length - 2 ? getLetterAt(targetIdx + 2) : -1;
        const safeCandidates = [0, 1, 2, 3].filter(
          (c) =>
            c !== c1 &&
            !(c === prev1 && c === prev2) &&
            !(c === next1 && c === next2) &&
            !(prev1 === c && next1 === c)
        );
        const pool = safeCandidates.length > 0 ? safeCandidates : [0, 1, 2, 3].filter((c) => c !== c1);
        pool.sort((a, b) => counts[a] - counts[b]);
        rotatePermToTargetCorrect(targetIdx, pool[0]);
      }
    }
  };

  // Pass 1: Initial streak break
  breakConsecutiveRuns();

  // Pass 2: Break obvious 0,1,2,3,0,1,2,3 repeating cycles
  if (items.length >= 8) {
    let cyclicCount = 0;
    for (let i = 0; i < items.length - 1; i++) {
      if ((getLetterAt(i) + 1) % 4 === getLetterAt(i + 1)) cyclicCount++;
    }
    if (cyclicCount >= items.length - 2) {
      const pickIdx = unlockedIndices[Math.floor(rng() * unlockedIndices.length)];
      const cur = getLetterAt(pickIdx);
      rotatePermToTargetCorrect(pickIdx, (cur + 2) % 4);
    }
  }

  // Pass 3: Balance severe frequency skew without creating 3-in-a-row
  const ideal = items.length / 4;
  for (let step = 0; step < items.length; step++) {
    const counts = [0, 0, 0, 0];
    items.forEach((_, k) => {
      const l = getLetterAt(k);
      if (l >= 0 && l < 4) counts[l]++;
    });
    const maxCount = Math.max(...counts);
    const minCount = Math.min(...counts);
    if (maxCount - minCount <= 2 || maxCount <= Math.ceil(ideal) + 1) break;

    const overLetter = counts.indexOf(maxCount);
    const underLetter = counts.indexOf(minCount);
    const candidateSlot = unlockedIndices.find((idx) => {
      if (getLetterAt(idx) !== overLetter) return false;
      const prev1 = idx > 0 ? getLetterAt(idx - 1) : -1;
      const prev2 = idx > 1 ? getLetterAt(idx - 2) : -1;
      const next1 = idx < items.length - 1 ? getLetterAt(idx + 1) : -1;
      const next2 = idx < items.length - 2 ? getLetterAt(idx + 2) : -1;
      if (prev1 === underLetter && prev2 === underLetter) return false;
      if (next1 === underLetter && next2 === underLetter) return false;
      if (prev1 === underLetter && next1 === underLetter) return false;
      return true;
    });
    if (candidateSlot === undefined) break;
    rotatePermToTargetCorrect(candidateSlot, underLetter);
  }

  // Pass 4: Final sweep guaranteeing no >=3 consecutive identical letters remain
  breakConsecutiveRuns();
}

// ==================== CORE MULTI-CODE VARIANT BUILDER ====================

export interface MultiCodeGenerationOptions {
  baseExam: ExamPaper;
  baseQuestions: QuestionItem[];
  codes: string[];
  examSetId?: string;
  existingFingerprints?: Set<string>;
  onProgress?: (currentIndex: number, total: number, currentCode: string) => void;
  yieldBetweenCodes?: boolean;
}

export interface MultiCodeGenerationResult {
  examSet: ExamSet;
  variants: ExamPaper[];
  specialNotes: string[];
  warning?: string;
}

function buildCanonicalFingerprint(
  qOrder: string[],
  optOrders: Record<string, number[]>,
  stmtOrders: Record<string, number[]>
): string {
  return qOrder
    .map((qid) => {
      const opt = optOrders[qid]?.join(',') || '';
      const stmt = stmtOrders[qid]?.join(',') || '';
      return `${qid}[${opt}|${stmt}]`;
    })
    .join(';');
}

function generateSingleVariantCandidate(
  baseExam: ExamPaper,
  baseQuestions: QuestionItem[],
  examSetId: string,
  code: string,
  variantIndex: number,
  salt: number
): { exam: ExamPaper; fingerprint: string; questionSpecialNotes: string[] } {
  const seed = `${examSetId}::code-${code}::salt-${salt}`;
  const rng = createSeededRng(seed);

  // Strictly partition into Part I -> Part II -> Part III (never mix across sections!)
  const partI = baseQuestions.filter((q) => q.format === 'trac-nghiem');
  const partII = baseQuestions.filter((q) => q.format === 'dung-sai');
  const partIII = baseQuestions.filter((q) => q.format === 'tra-loi-ngan');

  const shuffledPartI = fisherYates(groupPartBlocks(partI), rng).flat();
  const shuffledPartII = fisherYates(groupPartBlocks(partII), rng).flat();
  const shuffledPartIII = fisherYates(groupPartBlocks(partIII), rng).flat();

  const lockedOptionIds: string[] = [];
  const lockedStatementIds: string[] = [];
  const specialNotesSet = new Set<string>();

  // Prepare Part I MC permutations
  const mcEntries = shuffledPartI.map((q) => {
    const check = detectQuestionShuffleConstraints(q);
    if (check.lockOptionsOrder) {
      lockedOptionIds.push(q.id);
      if (check.reason) specialNotesSet.add(check.reason);
      return { baseQ: q, perm: [0, 1, 2, 3], locked: true };
    }
    const perm = fisherYates([0, 1, 2, 3], rng);
    return { baseQ: q, perm, locked: false };
  });

  // Balance Part I distribution without touching locked questions
  balancePartIMcDistributions(mcEntries, rng);

  const optionOrders: Record<string, number[]> = {};
  const statementOrders: Record<string, number[]> = {};
  const finalQuestions: QuestionItem[] = [];

  // Build Part I final snapshots
  mcEntries.forEach((entry) => {
    optionOrders[entry.baseQ.id] = [...entry.perm];
    finalQuestions.push(applyMcPermutation(entry.baseQ, entry.perm));
  });

  // Build Part II final snapshots (both question order & 4-statement order shuffled independently!)
  shuffledPartII.forEach((q) => {
    const check = detectQuestionShuffleConstraints(q);
    let perm = [0, 1, 2, 3];
    if (check.lockStatementsOrder) {
      lockedStatementIds.push(q.id);
      if (check.reason) specialNotesSet.add(check.reason);
    } else {
      perm = fisherYates([0, 1, 2, 3], rng);
    }
    statementOrders[q.id] = perm;
    finalQuestions.push(applyTfPermutation(q, perm));
  });

  // Build Part III final snapshots
  shuffledPartIII.forEach((q) => {
    finalQuestions.push(cloneQuestionItem(q));
  });

  const qOrder = finalQuestions.map((q) => q.id);
  const fingerprint = buildCanonicalFingerprint(qOrder, optionOrders, statementOrders);

  const snapshots: Record<string, QuestionItem> = {};
  const scores: Record<string, number> = {};
  finalQuestions.forEach((q) => {
    snapshots[q.id] = cloneQuestionItem(q);
    const s = baseExam.questionScores?.[q.id];
    scores[q.id] = typeof s === 'number' && Number.isFinite(s) ? s : 1;
  });

  const recomputedMatrix =
    baseExam.matrixData && baseExam.matrixData.length > 0
      ? recomputeMatrixFromQuestions(finalQuestions, scores)
      : recomputeMatrixFromQuestions(finalQuestions, scores);
  const recomputedSpecs = generateSpecsFromQuestions(finalQuestions);

  const shuffleMeta: ExamShuffleConfig = {
    examSetId,
    baseExamId: baseExam.id,
    seed,
    salt,
    variantIndex,
    questionOrder: qOrder,
    optionOrders,
    statementOrders,
    lockedOptionQuestionIds: lockedOptionIds,
    lockedStatementQuestionIds: lockedStatementIds,
    fingerprint,
  };

  const questionSpecialNotes = Array.from(specialNotesSet);
  const variantTitle = baseExam.title.replace(/\s*\(Mã đề [^)]+\)\s*$/i, '').trim();

  const variantExam: ExamPaper = {
    ...baseExam,
    id: `exam-${examSetId}-m${code}`,
    title: variantTitle,
    examCode: code,
    examSetId,
    createdAt: baseExam.createdAt || new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
    questionIds: qOrder,
    questionSnapshots: snapshots,
    questionScores: scores,
    totalScore: computeExamTotalScore(finalQuestions, scores),
    matrixData: recomputedMatrix,
    specsData: recomputedSpecs,
    specsOutdated: false,
    shuffleMeta,
    specialShuffleNotes: questionSpecialNotes.length > 0 ? questionSpecialNotes : undefined,
    versionLabel: `Mã đề ${code}`,
  };

  return { exam: variantExam, fingerprint, questionSpecialNotes };
}

export async function generateMultiCodeExamSet(
  opts: MultiCodeGenerationOptions
): Promise<MultiCodeGenerationResult> {
  const {
    baseExam,
    baseQuestions,
    codes,
    examSetId = `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    existingFingerprints = new Set<string>(),
    onProgress,
    yieldBetweenCodes = true,
  } = opts;

  const usedFingerprints = new Set<string>(existingFingerprints);
  const variants: ExamPaper[] = [];
  const allNotes = new Set<string>();
  let uniquenessWarning: string | undefined;

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (onProgress) onProgress(i + 1, codes.length, code);

    let chosen = generateSingleVariantCandidate(baseExam, baseQuestions, examSetId, code, i, 0);
    let salt = 1;
    const MAX_SALT = 80;
    while (usedFingerprints.has(chosen.fingerprint) && salt <= MAX_SALT) {
      chosen = generateSingleVariantCandidate(baseExam, baseQuestions, examSetId, code, i, salt);
      salt++;
    }

    if (usedFingerprints.has(chosen.fingerprint)) {
      uniquenessWarning =
        `Lưu ý: Số câu hỏi có thể hoán vị trong đề nhỏ nên từ mã đề ${code} có thể trùng tổ hợp với một mã đã tạo trước đó.`;
    }
    usedFingerprints.add(chosen.fingerprint);
    chosen.questionSpecialNotes.forEach((n) => allNotes.add(n));
    variants.push(chosen.exam);

    if (yieldBetweenCodes && i < codes.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const examSet: ExamSet = {
    id: examSetId,
    title: baseExam.title.replace(/\s*\(Mã đề [^)]+\)\s*$/i, '').trim(),
    subject: baseExam.subject || 'Vật lý',
    grade: baseExam.grade,
    semester: baseExam.semester,
    examType: baseExam.examType,
    durationMinutes: baseExam.durationMinutes,
    totalScore: computeExamTotalScore(baseQuestions, baseExam.questionScores),
    startCode: codes[0] || baseExam.examCode || '101',
    codes: variants.map((v) => v.examCode || ''),
    examIds: variants.map((v) => v.id),
    baseQuestionIds: baseQuestions.map((q) => q.id),
    createdAt: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
    locked: Boolean(baseExam.locked),
    specialShuffleNotes: allNotes.size > 0 ? Array.from(allNotes) : undefined,
  };

  return {
    examSet,
    variants,
    specialNotes: Array.from(allNotes),
    warning: uniquenessWarning,
  };
}

// ==================== MASTER ANSWER KEY MATRIX BUILDER ====================

export interface MasterAnswerRow {
  part: 'I' | 'II' | 'III';
  partLabel: string;
  globalQuestionNum: number;
  partQuestionNum: number;
  answersByCode: Record<string, string>; // examCode -> "A" | "a) Đ; b) S; c) Đ; d) S" | "2,5 m/s"
}

export interface MasterAnswerKeyMatrix {
  title: string;
  codes: string[];
  rows: MasterAnswerRow[];
  partICount: number;
  partIICount: number;
  partIIICount: number;
}

export function sortExamsByCode(exams: ExamPaper[]): ExamPaper[] {
  return [...exams].sort((a, b) => {
    const ca = (a.examCode || '').trim();
    const cb = (b.examCode || '').trim();
    if (/^\d+$/.test(ca) && /^\d+$/.test(cb)) {
      return Number.parseInt(ca, 10) - Number.parseInt(cb, 10);
    }
    return ca.localeCompare(cb, 'vi');
  });
}

export function buildMasterAnswerKeyMatrix(
  exams: ExamPaper[],
  bank: QuestionItem[],
  title?: string
): MasterAnswerKeyMatrix {
  const sorted = sortExamsByCode(exams);
  const codes = sorted.map((ex, idx) => ex.examCode?.trim() || `De${idx + 1}`);

  const resolvedPerExam = sorted.map((ex) => resolveExamQuestions(ex, bank));

  const maxMC = Math.max(
    0,
    ...resolvedPerExam.map((qs) => qs.filter((q) => q.format === 'trac-nghiem').length)
  );
  const maxTF = Math.max(
    0,
    ...resolvedPerExam.map((qs) => qs.filter((q) => q.format === 'dung-sai').length)
  );
  const maxSA = Math.max(
    0,
    ...resolvedPerExam.map((qs) => qs.filter((q) => q.format === 'tra-loi-ngan').length)
  );

  const rows: MasterAnswerRow[] = [];
  let globalIdx = 1;

  // Part I: Nhiều lựa chọn
  for (let i = 0; i < maxMC; i++) {
    const answersByCode: Record<string, string> = {};
    sorted.forEach((_, ei) => {
      const mcs = resolvedPerExam[ei].filter((q) => q.format === 'trac-nghiem');
      const q = mcs[i];
      answersByCode[codes[ei]] = q ? String.fromCharCode(65 + (q.correctIndex ?? 0)) : '—';
    });
    rows.push({
      part: 'I',
      partLabel: 'Phần I · Trắc nghiệm nhiều lựa chọn',
      globalQuestionNum: globalIdx++,
      partQuestionNum: i + 1,
      answersByCode,
    });
  }

  // Part II: Đúng / Sai (4 ý)
  for (let i = 0; i < maxTF; i++) {
    const answersByCode: Record<string, string> = {};
    sorted.forEach((_, ei) => {
      const tfs = resolvedPerExam[ei].filter((q) => q.format === 'dung-sai');
      const q = tfs[i];
      if (!q) {
        answersByCode[codes[ei]] = '—';
      } else {
        answersByCode[codes[ei]] = [0, 1, 2, 3]
          .map((si) => `${String.fromCharCode(97 + si)}) ${q.trueFalseAnswers?.[si] ? 'Đ' : 'S'}`)
          .join('; ');
      }
    });
    rows.push({
      part: 'II',
      partLabel: 'Phần II · Trắc nghiệm Đúng / Sai',
      globalQuestionNum: globalIdx++,
      partQuestionNum: i + 1,
      answersByCode,
    });
  }

  // Part III: Trả lời ngắn
  for (let i = 0; i < maxSA; i++) {
    const answersByCode: Record<string, string> = {};
    sorted.forEach((_, ei) => {
      const sas = resolvedPerExam[ei].filter((q) => q.format === 'tra-loi-ngan');
      const q = sas[i];
      if (!q) {
        answersByCode[codes[ei]] = '—';
      } else {
        const unit = q.shortUnit ? ` ${q.shortUnit}` : '';
        answersByCode[codes[ei]] = `${q.shortAnswer || '—'}${unit}`;
      }
    });
    rows.push({
      part: 'III',
      partLabel: 'Phần III · Trả lời ngắn',
      globalQuestionNum: globalIdx++,
      partQuestionNum: i + 1,
      answersByCode,
    });
  }

  return {
    title: title || sorted[0]?.title || 'Bảng đáp án tổng hợp nhiều mã đề',
    codes,
    rows,
    partICount: maxMC,
    partIICount: maxTF,
    partIIICount: maxSA,
  };
}

// ==================== VARIANT EQUIVALENCY CHECKER ====================

export interface EquivalencyDiffResult {
  equivalent: boolean;
  reasons: string[];
}

export function checkVariantEquivalency(
  editedExam: ExamPaper,
  editedQuestions: QuestionItem[],
  siblingExams: ExamPaper[],
  bank: QuestionItem[]
): EquivalencyDiffResult {
  const siblings = siblingExams.filter((s) => s.id !== editedExam.id);
  if (siblings.length === 0) return { equivalent: true, reasons: [] };

  const ref = siblings[0];
  const refQs = resolveExamQuestions(ref, bank);
  const reasons: string[] = [];

  if (editedQuestions.length !== refQs.length) {
    reasons.push(
      `Số lượng câu hỏi (${editedQuestions.length} câu) khác với mã đề ${ref.examCode || ''} (${refQs.length} câu).`
    );
  }

  const editScore = computeExamTotalScore(editedQuestions, editedExam.questionScores);
  const refScore = computeExamTotalScore(refQs, ref.questionScores);
  if (Math.abs(editScore - refScore) > 0.05) {
    reasons.push(`Tổng điểm (${editScore}) khác với mã đề ${ref.examCode || ''} (${refScore}).`);
  }

  const editIds = new Set(editedQuestions.map((q) => q.id));
  const refIds = new Set(refQs.map((q) => q.id));
  const missing = [...refIds].filter((id) => !editIds.has(id));
  const added = [...editIds].filter((id) => !refIds.has(id));
  if (missing.length > 0 || added.length > 0) {
    reasons.push(
      'Tập câu hỏi gốc đã thay đổi so với các mã đề anh em trong cùng bộ đề.'
    );
  }

  if (editedExam.durationMinutes !== ref.durationMinutes) {
    reasons.push(
      `Thời gian làm bài (${editedExam.durationMinutes} phút) khác với mã đề ${ref.examCode || ''} (${ref.durationMinutes} phút).`
    );
  }

  return {
    equivalent: reasons.length === 0,
    reasons,
  };
}
