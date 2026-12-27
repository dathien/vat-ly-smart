import { GradeLevel, QuestionItem } from './physics';

export type LmsRole = 'admin' | 'teacher' | 'student';
export type AccountStatus = 'active' | 'pending_teacher' | 'locked';

export interface AuthUserProfile {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  role: LmsRole;
  isAdmin?: boolean;
  status: AccountStatus;
  authProvider: 'google' | 'internal' | 'student_code';
  studentCode?: string;
  classIds: string[];
  createdAt: string;
  lastLoginAt?: string;
  codeUpdatedAt?: string;
}

export interface TeacherApprovalRequest {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  schoolOrNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface LmsClass {
  id: string;
  name: string;
  grade: GradeLevel;
  academicYear: string;
  teacherId: string;
  teacherName: string;
  joinCode: string;
  status: 'active' | 'locked' | 'archived';
  teacherNote: string;
  createdAt: string;
}

export interface LmsStudentMember {
  id: string;
  uid: string;
  studentCode: string;
  username: string;
  fullName: string;
  email?: string;
  classId: string;
  teacherId: string;
  status: 'active' | 'locked';
  mustChangePassword?: boolean;
  hasPassword: boolean;
  isWeakCode?: boolean;
  codeUpdatedAt?: string;
  completedLabIds: string[];
  teacherComment: string;
  createdAt: string;
}

export type ActivityType = 'practice' | 'test' | 'online-exam' | 'lab-practice';
export type AssignmentStatus = 'draft' | 'scheduled' | 'published' | 'closed' | 'recalled';
export type CodeDistributionMode = 'single' | 'random' | 'balanced' | 'assigned';
export type AntiCheatPolicy = 'log-only' | 'warn-and-log' | 'auto-submit-limit' | 'flag-for-review';
export type ScoreReleasePolicy = 'immediate' | 'after-close' | 'manual';
export type AnswerReleasePolicy = 'never' | 'immediate' | 'after-close';

export interface AssignmentConfig {
  id: string;
  title: string;
  description: string;
  activityType: ActivityType;
  grade: GradeLevel;
  teacherId: string;
  teacherName: string;
  classIds: string[];
  targetStudentIds?: string[]; // empty => all students in selected classIds
  examId?: string;
  examSetId?: string;
  experimentId?: string;
  labPrompt?: string;
  status: AssignmentStatus;
  openAt: string; // ISO
  closeAt: string; // ISO
  durationMinutes: number;
  maxAttempts: number;
  joinCode?: string;
  requireJoinCode?: boolean;
  allowLateSubmission: boolean;
  latePenaltyPercent?: number;
  distributionMode: CodeDistributionMode;
  assignedCodesByStudent?: Record<string, string>; // studentUid -> examCode
  availableCodes: string[];
  antiCheatPolicy: AntiCheatPolicy;
  maxViolationsBeforeAction: number;
  scoreRelease: ScoreReleasePolicy;
  answerRelease: AnswerReleasePolicy;
  solutionRelease: AnswerReleasePolicy;
  lockedExamSnapshot: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AttemptStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'auto_submitted'
  | 'flagged'
  | 'graded';

export type AntiCheatEventType =
  | 'tab_blur'
  | 'tab_focus'
  | 'multi_tab'
  | 'network_offline'
  | 'network_online'
  | 'fullscreen_exit'
  | 'copy_attempt'
  | 'paste_attempt'
  | 'reload';

export interface AntiCheatEventLog {
  id: string;
  type: AntiCheatEventType;
  timestamp: string;
  detail?: string;
}

export interface StudentAttemptAnswers {
  mc: Record<string, number>;
  tf: Record<string, boolean[]>;
  short: Record<string, string>;
  flaggedIds: string[];
}

export interface ScoreRevisionEntry {
  id: string;
  previousScore: number;
  newScore: number;
  reason: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ExamAttemptRecord {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  activityType: ActivityType;
  grade: GradeLevel;
  studentUid: string;
  studentCode: string;
  studentName: string;
  classId: string;
  teacherId: string;
  assignedExamId: string;
  assignedExamCode: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  endsAt: string;
  extraMinutes: number;
  submittedAt?: string;
  lastSavedAt?: string;
  answers: StudentAttemptAnswers;
  violationCount: number;
  focusLossCount: number;
  networkDropCount: number;
  multiTabCount: number;
  events: AntiCheatEventLog[];
  autoScore?: number;
  manualScore?: number;
  finalScore?: number;
  maxScore: number;
  correctCount?: number;
  totalQuestions?: number;
  topicBreakdown?: { topic: string; percent: number }[];
  teacherComment?: string;
  scoreHistory: ScoreRevisionEntry[];
}

export interface SanitizedExamPayload {
  attempt: ExamAttemptRecord;
  assignment: AssignmentConfig;
  examTitle: string;
  examCode: string;
  durationMinutes: number;
  serverNow: string;
  questions: Omit<
    QuestionItem,
    'correctIndex' | 'trueFalseAnswers' | 'shortAnswer' | 'solution' | 'trueFalseSolutions'
  >[];
  questionScores: Record<string, number>;
}

export interface LabReportRecord {
  id: string;
  assignmentId?: string;
  studentUid: string;
  studentCode: string;
  studentName: string;
  classId: string;
  teacherId?: string;
  grade: GradeLevel;
  lessonTitle?: string;
  experimentId: string;
  experimentCode: string;
  experimentTitle: string;
  goal: string;
  hypothesis: string;
  params: Record<string, number>;
  trials: { index: number; x: number; y: number; note: string }[];
  analysisAnswer: string;
  conclusion: string;
  status: 'submitted' | 'graded';
  rubricScores?: {
    hypothesis: number; // 0-2
    dataMeasurement: number; // 0-3
    graphAnalysis: number; // 0-2.5
    conclusion: number; // 0-2.5
  };
  teacherScore?: number;
  teacherFeedback?: string;
  submittedAt: string;
  gradedAt?: string;
}

export interface TeacherNotification {
  id: string;
  teacherId: string;
  teacherName: string;
  recipientUid: string; // studentUid or 'class:<classId>'
  classId?: string;
  title: string;
  message: string;
  assignmentId?: string;
  createdAt: string;
  readByUids: string[];
}

export interface StoredVariantPayload {
  examId: string;
  examSetId?: string;
  examCode: string;
  title: string;
  grade: GradeLevel;
  durationMinutes: number;
  totalScore: number;
  questionScores: Record<string, number>;
  questions: QuestionItem[]; // server-only stores full items including answers/solutions
}
