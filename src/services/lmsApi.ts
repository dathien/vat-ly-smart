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

  login: async (identifier: string, password: string): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  register: async (payload: {
    displayName: string;
    username: string;
    email?: string;
    password: string;
    requestedRole: 'student' | 'teacher';
    classJoinCode?: string;
    schoolOrNote?: string;
  }): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  loginGoogle: async (idToken: string, requestedPortal: 'teacher' | 'student'): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken, requestedPortal }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  loginFirebase: async (payload: {
    idToken: string;
    requestedPortal: 'teacher' | 'student';
    displayName?: string;
    username?: string;
    classJoinCode?: string;
    schoolOrNote?: string;
    isRegistration?: boolean;
  }): Promise<AuthResponse> => {
    const res = await apiFetch<AuthResponse>('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },

  logout: async () => {
    setStoredToken(null);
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

  // Students CRUD & Import
  createStudent: (payload: {
    fullName: string;
    studentCode?: string;
    classId: string;
    email?: string;
    username?: string;
    initialPassword?: string;
  }) =>
    apiFetch<{
      student: LmsStudentMember;
      oneTimeCredentials: { username: string; studentCode: string; temporaryPassword: string };
    }>('/api/teacher/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importStudents: (
    classId: string,
    rows: { studentCode?: string; fullName?: string; email?: string; username?: string; initialPassword?: string }[]
  ) =>
    apiFetch<{
      createdCount: number;
      errorCount: number;
      created: { student: LmsStudentMember; temporaryPassword: string }[];
      errors: { rowIndex: number; message: string }[];
    }>('/api/teacher/students/import', {
      method: 'POST',
      body: JSON.stringify({ classId, rows }),
    }),

  updateStudent: (id: string, payload: Partial<LmsStudentMember>) =>
    apiFetch<{ student: LmsStudentMember }>(`/api/teacher/students/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resetStudentPassword: (id: string, customPassword?: string) =>
    apiFetch<{ studentCode: string; username: string; temporaryPassword: string }>(
      `/api/teacher/students/${id}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ customPassword }),
      }
    ),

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

  joinClassByCode: (joinCode: string) =>
    apiFetch<{ cls: LmsClass }>('/api/student/join-class', {
      method: 'POST',
      body: JSON.stringify({ joinCode }),
    }),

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

  submitLabReport: (payload: Partial<LabReportRecord>) =>
    apiFetch<{ report: LabReportRecord }>('/api/lab-reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
