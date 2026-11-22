import type { QuestionItem } from '../src/types/physics';
import type {
  AssignmentConfig,
  ExamAttemptRecord,
  SanitizedExamPayload,
  StoredVariantPayload,
  StudentAttemptAnswers,
} from '../src/types/lms';

export function scoreTrueFalseCount(matchCount: number, maxScore: number): number {
  if (matchCount === 1) return Number((0.1 * maxScore).toFixed(4));
  if (matchCount === 2) return Number((0.25 * maxScore).toFixed(4));
  if (matchCount === 3) return Number((0.5 * maxScore).toFixed(4));
  if (matchCount === 4) return Number(maxScore.toFixed(4));
  return 0;
}

export function normalizeShortAnswer(raw: string | undefined): string {
  return (raw || '').trim().replace(',', '.').replace(/\s+/g, '');
}

export function gradeShortAnswer(studentInput: string | undefined, q: QuestionItem): boolean {
  const expectedNorm = normalizeShortAnswer(q.shortAnswer);
  const actualNorm = normalizeShortAnswer(studentInput);
  if (!actualNorm || !expectedNorm) return false;
  if (actualNorm === expectedNorm) return true;
  const uNum = Number(actualNorm);
  const eNum = Number(expectedNorm);
  if (Number.isFinite(uNum) && Number.isFinite(eNum)) {
    const tol = q.tolerance ?? 1e-4;
    return Math.abs(uNum - eNum) <= tol;
  }
  return false;
}

export function gradeStudentAttempt(
  variant: StoredVariantPayload,
  answers: StudentAttemptAnswers
): {
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  topicBreakdown: { topic: string; percent: number }[];
} {
  const qs = variant.questions;
  if (qs.length === 0) {
    return { score: 0, maxScore: 10, correctCount: 0, totalQuestions: 0, topicBreakdown: [] };
  }

  let rawMax = 0;
  let earned = 0;
  let correctCount = 0;
  const topicTotals: Record<string, { earned: number; max: number }> = {};

  for (const q of qs) {
    const defaultMax = q.format === 'dung-sai' ? 1 : q.format === 'tra-loi-ngan' ? 0.5 : 0.25;
    const qMax = variant.questionScores[q.id] ?? defaultMax;
    rawMax += qMax;

    let qEarned = 0;
    if (q.format === 'trac-nghiem') {
      if (answers.mc?.[q.id] !== undefined && answers.mc[q.id] === q.correctIndex) {
        qEarned = qMax;
        correctCount += 1;
      }
    } else if (q.format === 'dung-sai' && q.trueFalseAnswers) {
      const studentArr = answers.tf?.[q.id];
      if (Array.isArray(studentArr)) {
        const matches = q.trueFalseAnswers.filter((ans, idx) => studentArr[idx] === ans).length;
        qEarned = scoreTrueFalseCount(matches, qMax);
        if (matches === 4) correctCount += 1;
      }
    } else if (q.format === 'tra-loi-ngan') {
      if (gradeShortAnswer(answers.short?.[q.id], q)) {
        qEarned = qMax;
        correctCount += 1;
      }
    }

    earned += qEarned;
    const topicKey = q.chapter || q.topic || `Vật lý ${variant.grade}`;
    if (!topicTotals[topicKey]) topicTotals[topicKey] = { earned: 0, max: 0 };
    topicTotals[topicKey].earned += qEarned;
    topicTotals[topicKey].max += qMax;
  }

  const targetTotal = variant.totalScore || 10;
  const normalizedScore = rawMax > 0 ? Number(((earned / rawMax) * targetTotal).toFixed(2)) : 0;

  const topicBreakdown = Object.entries(topicTotals).map(([topic, stat]) => ({
    topic,
    percent: stat.max > 0 ? Math.round((stat.earned / stat.max) * 100) : 0,
  }));

  return {
    score: normalizedScore,
    maxScore: targetTotal,
    correctCount,
    totalQuestions: qs.length,
    topicBreakdown,
  };
}

export function stripAnswerKeysForStudent(
  variant: StoredVariantPayload,
  assignment: AssignmentConfig,
  attempt: ExamAttemptRecord,
  serverNow: string
): SanitizedExamPayload {
  return {
    attempt,
    assignment,
    examTitle: variant.title,
    examCode: variant.examCode || '001',
    durationMinutes: assignment.durationMinutes || variant.durationMinutes,
    serverNow,
    questionScores: variant.questionScores,
    questions: variant.questions.map((q) => {
      const {
        correctIndex: _ci,
        trueFalseAnswers: _tf,
        shortAnswer: _sa,
        solution: _sol,
        trueFalseSolutions: _tfSol,
        ...safeQuestion
      } = q;
      return safeQuestion;
    }),
  };
}

export function assignExamCodeForStudent(
  assignment: AssignmentConfig,
  existingAttemptsForAssignment: ExamAttemptRecord[],
  studentUid: string
): string {
  const codes = assignment.availableCodes.length > 0 ? assignment.availableCodes : ['001'];

  // 1. If student already has a code on a prior or active attempt for this assignment (when immutable / assigned)
  if (assignment.distributionMode === 'assigned' && assignment.assignedCodesByStudent?.[studentUid]) {
    const preAssigned = assignment.assignedCodesByStudent[studentUid];
    if (codes.includes(preAssigned)) return preAssigned;
  }

  if (assignment.distributionMode === 'single') {
    return codes[0];
  }

  if (assignment.distributionMode === 'balanced') {
    // Count how many distinct students already got each code so distribution stays uniform (e.g. 40 students x 10 codes = 4 each)
    const counts: Record<string, number> = {};
    codes.forEach((c) => {
      counts[c] = 0;
    });
    const seenStudents = new Set<string>();
    for (const att of existingAttemptsForAssignment) {
      if (!seenStudents.has(att.studentUid) && counts[att.assignedExamCode] !== undefined) {
        seenStudents.add(att.studentUid);
        counts[att.assignedExamCode] += 1;
      }
    }
    let minCount = Infinity;
    let chosen = codes[0];
    for (const c of codes) {
      if (counts[c] < minCount) {
        minCount = counts[c];
        chosen = c;
      }
    }
    return chosen;
  }

  // Random mode (deterministic fallback mixed with timestamp entropy)
  const idx = Math.floor(Math.random() * codes.length);
  return codes[idx];
}
