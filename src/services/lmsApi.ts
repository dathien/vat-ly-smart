import {
  AntiCheatEventType,
  AssignmentConfig,
  AuthUserProfile,
  ExamAttemptRecord,
  LabReportRecord,
  LmsClass,
  LmsStudentMember,
  SanitizedExamPayload,
  StoredVariantPayload,
  StudentAttemptAnswers,
  TeacherApprovalRequest,
  TeacherNotification,
} from '../types/lms';
import { ExamPaper, QuestionItem } from '../types/physics';
import { resolveExamQuestions } from '../utils/examSync';

const TOKEN_STORAGE_KEY = 'pls2026_auth_token';
const OFFLINE_STUDENT_SNAPSHOT_KEY = 'pls2026_offline_student_snapshot_v1';
const OFFLINE_SNAPSHOT_TTL_MS = 7 * 24 * 3600 * 1000;

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

export interface OfflineStudentSnapshot {
  user: AuthUserProfile;
  dashboard: StudentDashboardData;
  cachedAt: string;
  expiresAt: number;
}

export function saveOfflineStudentSnapshot(
  user: AuthUserProfile,
  dashboard: StudentDashboardData
): void {
  if (user.role !== 'student') return;
  try {
    const payload: OfflineStudentSnapshot = {
      user,
      dashboard,
      cachedAt: new Date().toISOString(),
      expiresAt: Date.now() + OFFLINE_SNAPSHOT_TTL_MS,
    };
    localStorage.setItem(OFFLINE_STUDENT_SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function loadOfflineStudentSnapshot(): OfflineStudentSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_STUDENT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineStudentSnapshot;
    if (
      !parsed?.user?.uid ||
      parsed.user.role !== 'student' ||
      !parsed.expiresAt ||
      parsed.expiresAt < Date.now()
    ) {
      localStorage.removeItem(OFFLINE_STUDENT_SNAPSHOT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearOfflineStudentSnapshot(): void {
  try {
    localStorage.removeItem(OFFLINE_STUDENT_SNAPSHOT_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && typeof data.error === 'string' && data.error) || `Lỗi máy chủ (${res.status})`;
    const err = new Error(msg) as Error & { status?: number; data?: Record<string, unknown> };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export interface AuthResponse {
  token?: string;
  user: AuthUserProfile;
  mustChangePassword?: boolean;
  pendingApproval?: boolean;
  message?: string;
}

export interface TeacherBootstrapData {
  classes: LmsClass[];
  students: LmsStudentMember[];
  assignments: AssignmentConfig[];
  attempts: ExamAttemptRecord[];
  labReports: LabReportRecord[];
  notifications: TeacherNotification[];
  approvals: TeacherApprovalRequest[];
  syncedVariantIds: string[];
}

export interface StudentDashboardData {
  classes: LmsClass[];
  teacherNames?: string[];
  assignments: AssignmentConfig[];
  attempts: ExamAttemptRecord[];
  labReports: LabReportRecord[];
  notifications: TeacherNotification[];
  serverNow: string;
}

export interface MonitorRow {
  student: LmsStudentMember;
  className: string;
  attempt: ExamAttemptRecord | null;
  attemptCount: number;
  answeredCount: number;
  remainingSec: number;
}

export interface ReviewAttemptResponse {
  attempt: ExamAttemptRecord;
  policy: { canSeeScore: boolean; canSeeAnswers: boolean; canSeeSolutions: boolean };
  questions: QuestionItem[];
  questionScores: Record<string, number>;
}

export function examPapersToVariants(
  papers: ExamPaper[],
  questionBank: QuestionItem[]
): StoredVariantPayload[] {
  return papers.map((ex) => {
    const resolved = resolveExamQuestions(ex, questionBank);
    return {
      examId: ex.id,
      examSetId: ex.examSetId,
      examCode: ex.examCode || '101',
      title: ex.title,
      grade: ex.grade,
      durationMinutes: ex.durationMinutes || 45,
      totalScore: ex.totalScore || ex.examConfig?.totalScore || 10,
      questionScores: ex.questionScores || {},
      questions: resolved,
    };
  });
}

export const lmsApi = {
  getServerTime: () => apiFetch<{ serverNow: string; epochMs: number }>('/api/time'),

  getMe: () => apiFetch<{ user: AuthUserProfile; mustChangePassword: boolean }>('/api/auth/me'),

  studentLogin: async (fullName: string, studentCode: string): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/student-login', {
      method: 'POST',
      body: JSON.stringify({ fullName, studentCode }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  login: async (identifier: string, password: string): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  registerTeacher: async (payload: {
    displayName: string;
    username: string;
    email?: string;
    password: string;
    schoolOrNote?: string;
  }): Promise<AuthResponse> => {
    return apiFetch<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...payload, requestedRole: 'teacher' }),
    });
  },

  loginGoogleTeacher: async (idToken: string): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken, requestedPortal: 'teacher' }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  loginFirebaseTeacher: async (payload: {
    idToken: string;
    displayName?: string;
    username?: string;
    schoolOrNote?: string;
    isRegistration?: boolean;
  }): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ ...payload, requestedPortal: 'teacher' }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  logout: async () => {
    setStoredToken(null);
    clearOfflineStudentSnapshot();
    return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Admin Approvals
  getApprovals: () => apiFetch<{ approvals: TeacherApprovalRequest[] }>('/api/teacher/approvals'),
  decideApproval: (id: string, decision: 'approved' | 'rejected') =>
    apiFetch<{ approval: TeacherApprovalRequest }>(`/api/teacher/approvals/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  // Teacher Bootstrap & Classes
  getTeacherBootstrap: () => apiFetch<TeacherBootstrapData>('/api/teacher/bootstrap'),

  createClass: (payload: { name: string; grade: 10 | 11 | 12; academicYear?: string; teacherNote?: string }) =>
    apiFetch<{ cls: LmsClass }>('/api/teacher/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClass: (id: string, payload: Partial<LmsClass>) =>
    apiFetch<{ cls: LmsClass }>(`/api/teacher/classes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  rotateClassCode: (id: string) =>
    apiFetch<{ cls: LmsClass }>(`/api/teacher/classes/${id}/rotate-code`, { method: 'POST' }),

  deleteClass: (id: string, force = false) =>
    apiFetch<{ ok: boolean }>(`/api/teacher/classes/${id}${force ? '?force=true' : ''}`, {
      method: 'DELETE',
    }),

  // Students CRUD, Excel Import & Safe Student Code Reissue (NO email/password)
  createStudent: (payload: {
    fullName: string;
    studentCode?: string;
    classId: string;
  }) =>
    apiFetch<{
      student: LmsStudentMember;
      isWeakCode: boolean;
      weakReason?: string;
    }>('/api/teacher/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importStudents: (
    classId: string,
    rows: { studentCode?: string; fullName?: string; className?: string }[]
  ) =>
    apiFetch<{
      createdCount: number;
      skippedCount: number;
      errorCount: number;
      created: { student: LmsStudentMember; isWeakCode: boolean; weakReason?: string }[];
      errors: { rowIndex: number; message: string; fullName?: string; studentCode?: string }[];
      weakCodes: { rowIndex: number; studentCode: string; reason: string }[];
    }>('/api/teacher/students/import', {
      method: 'POST',
      body: JSON.stringify({ classId, rows }),
    }),

  updateStudent: (id: string, payload: Partial<LmsStudentMember>) =>
    apiFetch<{ student: LmsStudentMember }>(`/api/teacher/students/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reissueStudentCode: (id: string, customCode?: string) =>
    apiFetch<{
      student: LmsStudentMember;
      previousCode: string;
      newStudentCode: string;
      isWeakCode: boolean;
      weakReason?: string;
    }>(`/api/teacher/students/${id}/reissue-code`, {
      method: 'POST',
      body: JSON.stringify({ customCode }),
    }),

  deleteStudent: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/teacher/students/${id}`, { method: 'DELETE' }),

  // Exams & Assignments
  syncExamVariants: (variants: StoredVariantPayload[]) =>
    apiFetch<{ ok: boolean; count: number }>('/api/teacher/exams/sync', {
      method: 'POST',
      body: JSON.stringify({ variants }),
    }),

  createAssignment: (payload: Partial<AssignmentConfig>) =>
    apiFetch<{ assignment: AssignmentConfig }>('/api/teacher/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAssignment: (id: string, payload: Partial<AssignmentConfig>) =>
    apiFetch<{ assignment: AssignmentConfig }>(`/api/teacher/assignments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  assignmentLifecycle: (
    id: string,
    action: 'publish' | 'recall' | 'close' | 'reopen' | 'extend',
    newCloseAt?: string
  ) =>
    apiFetch<{ assignment: AssignmentConfig }>(`/api/teacher/assignments/${id}/lifecycle`, {
      method: 'POST',
      body: JSON.stringify({ action, newCloseAt }),
    }),

  deleteAssignment: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/teacher/assignments/${id}`, { method: 'DELETE' }),

  getAssignmentMonitor: (id: string) =>
    apiFetch<{ assignment: AssignmentConfig; rows: MonitorRow[]; serverNow: string }>(
      `/api/teacher/assignments/${id}/monitor`
    ),

  extendAttempt: (attemptId: string, minutes: number) =>
    apiFetch<{ attempt: ExamAttemptRecord }>(`/api/teacher/attempts/${attemptId}/extend`, {
      method: 'POST',
      body: JSON.stringify({ minutes }),
    }),

  allowRetryAttempt: (attemptId: string) =>
    apiFetch<{ ok: boolean; maxAttempts?: number }>(`/api/teacher/attempts/${attemptId}/allow-retry`, {
      method: 'POST',
    }),

  gradeAttempt: (attemptId: string, finalScore: number, teacherComment: string, reason: string) =>
    apiFetch<{ attempt: ExamAttemptRecord }>(`/api/teacher/attempts/${attemptId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ finalScore, teacherComment, reason }),
    }),

  gradeLabReport: (
    reportId: string,
    rubricScores: LabReportRecord['rubricScores'],
    teacherFeedback: string
  ) =>
    apiFetch<{ report: LabReportRecord }>(`/api/teacher/lab-reports/${reportId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ rubricScores, teacherFeedback }),
    }),

  sendNotification: (payload: { recipientUid?: string; classId?: string; title: string; message: string }) =>
    apiFetch<{ notification: TeacherNotification }>('/api/teacher/notifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Student Routes
  getStudentDashboard: () => apiFetch<StudentDashboardData>('/api/student/dashboard'),

  markNotificationRead: (id: string) =>
    apiFetch<{ notification: TeacherNotification }>(`/api/student/notifications/${id}/read`, {
      method: 'POST',
    }),

  startExamAttempt: (assignmentId: string, joinCode?: string) =>
    apiFetch<SanitizedExamPayload>('/api/attempts/start', {
      method: 'POST',
      body: JSON.stringify({ assignmentId, joinCode }),
    }),

  autosaveAttempt: (attemptId: string, answers: StudentAttemptAnswers) =>
    apiFetch<{ ok: boolean; lastSavedAt: string; endsAt: string; serverNow: string }>(
      `/api/attempts/${attemptId}/autosave`,
      {
        method: 'POST',
        body: JSON.stringify({ answers }),
      }
    ),

  logAttemptEvent: (attemptId: string, type: AntiCheatEventType, detail?: string) =>
    apiFetch<{
      ok: boolean;
      violationCount: number;
      focusLossCount: number;
      networkDropCount: number;
      autoSubmitted: boolean;
    }>(`/api/attempts/${attemptId}/events`, {
      method: 'POST',
      body: JSON.stringify({ type, detail }),
    }),

  submitAttempt: (attemptId: string, answers: StudentAttemptAnswers, autoExpired = false) =>
    apiFetch<{
      attempt: ExamAttemptRecord;
      policy?: { canSeeScore: boolean; canSeeAnswers: boolean; canSeeSolutions: boolean };
    }>(`/api/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers, autoExpired }),
    }),

  reviewAttempt: (attemptId: string) =>
    apiFetch<ReviewAttemptResponse>(`/api/attempts/${attemptId}/review`),

  submitLabReport: (payload: Partial<LabReportRecord> & { clientMutationId?: string }) =>
    apiFetch<{ report: LabReportRecord; deduplicated?: boolean }>('/api/lab-reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
