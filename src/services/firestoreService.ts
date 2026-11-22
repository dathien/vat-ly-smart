import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, FIREBASE_PROJECT_ID } from '../lib/firebase';
import type { AuthUserProfile } from '../types/lms';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const FIRESTORE_COLLECTIONS = {
  admins: 'admins',
  users: 'users',
  teacherProfiles: 'teacherProfiles',
  studentProfiles: 'studentProfiles',
  workspaces: 'workspaces',
  classes: 'classes',
  classMembers: 'classMembers',
  joinRequests: 'joinRequests',
  questionBanks: 'questionBanks',
  questions: 'questions',
  exams: 'exams',
  examSets: 'examSets',
  examVariants: 'examVariants',
  answerKeys: 'answerKeys',
  assignments: 'assignments',
  attempts: 'attempts',
  submissions: 'submissions',
  results: 'results',
  labReports: 'labReports',
  notifications: 'notifications',
  auditLogs: 'auditLogs',
  systemSettings: 'systemSettings',
} as const;

export type FirestoreCollectionKey = keyof typeof FIRESTORE_COLLECTIONS;

function clampStr(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, max);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!cleaned) {
    throw new Error('Mã định danh tài liệu Firestore không hợp lệ.');
  }
  return cleaned;
}

function clampStringList(items: unknown, maxItems = 50, maxLen = 128): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, maxItems)
    .map((x) => clampStr(String(x || ''), maxLen))
    .filter(Boolean);
}

export interface FirestoreUserDoc {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  role: 'SUPER_ADMIN' | 'TEACHER' | 'STUDENT';
  status: 'active' | 'pending_teacher' | 'locked';
  authProvider: 'google' | 'password' | 'linked';
  workspaceId: string;
}

function mapRoleForFirestore(profile: AuthUserProfile): 'SUPER_ADMIN' | 'TEACHER' | 'STUDENT' {
  if (profile.isAdmin || profile.role === 'admin') return 'SUPER_ADMIN';
  if (profile.role === 'teacher') return 'TEACHER';
  return 'STUDENT';
}

/**
 * Đồng bộ hồ sơ người dùng hiện tại lên Firestore CHỈ KHI đang có phiên Firebase Auth hợp lệ
 * khớp UID. Nếu Security Rules trên project physics-lab-smart-2026 chưa mở hoặc từ chối ghi
 * (permission-denied), chỉ ghi log kỹ thuật và không tạo dữ liệu giả.
 */
export async function trySyncAuthProfileToFirestore(profile: AuthUserProfile): Promise<{
  synced: boolean;
  reason?: string;
}> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== profile.uid) {
    return { synced: false, reason: 'Chưa có phiên Firebase Auth khớp UID để đồng bộ Firestore.' };
  }

  const uid = sanitizeId(fbUser.uid);
  const docPath = `${FIRESTORE_COLLECTIONS.users}/${uid}`;

  try {
    const ref = doc(db, FIRESTORE_COLLECTIONS.users, uid);
    const snap = await getDoc(ref);
    const providerIds = fbUser.providerData.map((p) => p.providerId);
    const authProvider: 'google' | 'password' | 'linked' =
      providerIds.includes('google.com') && providerIds.includes('password')
        ? 'linked'
        : providerIds.includes('google.com')
        ? 'google'
        : 'password';

    if (!snap.exists()) {
      // Tài khoản tự đăng ký qua client luôn giữ vai trò STUDENT hoặc pending_teacher (không tự nâng quyền admin/teacher)
      const safeCreateRole: 'TEACHER' | 'STUDENT' =
        profile.role === 'teacher' ? 'TEACHER' : 'STUDENT';
      const safeCreateStatus: 'active' | 'pending_teacher' =
        safeCreateRole === 'TEACHER' ? 'pending_teacher' : 'active';

      await setDoc(ref, {
        uid,
        email: clampStr(fbUser.email || profile.email, 160),
        username: clampStr(profile.username || fbUser.email?.split('@')[0] || uid, 64),
        displayName: clampStr(profile.displayName || fbUser.displayName || 'Người dùng', 120),
        role: safeCreateRole,
        status: safeCreateStatus,
        authProvider,
        workspaceId: safeCreateRole === 'TEACHER' ? `ws_${uid}` : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampStr(profile.displayName || fbUser.displayName || 'Người dùng', 120),
        authProvider,
        updatedAt: serverTimestamp(),
      });
    }
    return { synced: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[Firestore Sync] Không thể ghi ${docPath}:`, msg);
    return { synced: false, reason: msg };
  }
}

export async function getUserProfileFromFirestore(uid: string): Promise<Record<string, unknown> | null> {
  const safeUid = sanitizeId(uid);
  const path = `${FIRESTORE_COLLECTIONS.users}/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.users, safeUid));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertTeacherProfile(payload: {
  uid: string;
  displayName: string;
  schoolName?: string;
  subject?: string;
  workspaceId?: string;
}): Promise<void> {
  const uid = sanitizeId(payload.uid);
  const path = `${FIRESTORE_COLLECTIONS.teacherProfiles}/${uid}`;
  try {
    const ref = doc(db, FIRESTORE_COLLECTIONS.teacherProfiles, uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: clampStr(payload.displayName, 120),
        schoolName: clampStr(payload.schoolName || '', 200),
        subject: clampStr(payload.subject || 'Vật lý THPT', 64),
        workspaceId: clampStr(payload.workspaceId || `ws_${uid}`, 128),
        approvalStatus: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampStr(payload.displayName, 120),
        schoolName: clampStr(payload.schoolName || '', 200),
        subject: clampStr(payload.subject || 'Vật lý THPT', 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertStudentProfile(payload: {
  uid: string;
  studentCode: string;
  fullName: string;
  grade?: number;
  teacherId?: string;
}): Promise<void> {
  const uid = sanitizeId(payload.uid);
  const path = `${FIRESTORE_COLLECTIONS.studentProfiles}/${uid}`;
  try {
    const ref = doc(db, FIRESTORE_COLLECTIONS.studentProfiles, uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        studentCode: clampStr(payload.studentCode, 32),
        fullName: clampStr(payload.fullName, 120),
        grade: Number(payload.grade || 10),
        teacherId: clampStr(payload.teacherId || '', 128),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        fullName: clampStr(payload.fullName, 120),
        grade: Number(payload.grade || 10),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveWorkspace(payload: {
  id: string;
  ownerUid: string;
  name: string;
  academicYear?: string;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.workspaces}/${id}`;
  try {
    const ref = doc(db, FIRESTORE_COLLECTIONS.workspaces, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ownerUid: sanitizeId(payload.ownerUid),
        name: clampStr(payload.name, 160),
        academicYear: clampStr(payload.academicYear || '2025-2026', 32),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clampStr(payload.name, 160),
        academicYear: clampStr(payload.academicYear || '2025-2026', 32),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveClassToFirestore(payload: {
  id: string;
  workspaceId?: string;
  teacherId: string;
  name: string;
  grade: number;
  academicYear: string;
  joinCode: string;
  status: 'active' | 'locked' | 'archived';
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.classes}/${id}`;
  try {
    const ref = doc(db, FIRESTORE_COLLECTIONS.classes, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        workspaceId: clampStr(payload.workspaceId || `ws_${payload.teacherId}`, 128),
        teacherId: sanitizeId(payload.teacherId),
        name: clampStr(payload.name, 80),
        grade: Number(payload.grade),
        academicYear: clampStr(payload.academicYear, 32),
        joinCode: clampStr(payload.joinCode.toUpperCase(), 24),
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clampStr(payload.name, 80),
        joinCode: clampStr(payload.joinCode.toUpperCase(), 24),
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listTeacherClassesFromFirestore(
  teacherId: string
): Promise<Record<string, unknown>[]> {
  const safeTeacherId = sanitizeId(teacherId);
  try {
    const q = query(
      collection(db, FIRESTORE_COLLECTIONS.classes),
      where('teacherId', '==', safeTeacherId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, FIRESTORE_COLLECTIONS.classes);
  }
}

export async function upsertClassMemberToFirestore(payload: {
  classId: string;
  studentUid: string;
  teacherId: string;
  studentCode: string;
  fullName: string;
  status: 'active' | 'locked';
}): Promise<void> {
  const id = sanitizeId(`${payload.classId}_${payload.studentUid}`);
  const path = `${FIRESTORE_COLLECTIONS.classMembers}/${id}`;
  try {
    const ref = doc(db, FIRESTORE_COLLECTIONS.classMembers, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        classId: sanitizeId(payload.classId),
        studentUid: sanitizeId(payload.studentUid),
        teacherId: sanitizeId(payload.teacherId),
        studentCode: clampStr(payload.studentCode, 32),
        fullName: clampStr(payload.fullName, 120),
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createJoinRequestInFirestore(payload: {
  id: string;
  classId: string;
  teacherId: string;
  studentUid: string;
  studentName: string;
  joinCode: string;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.joinRequests}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.joinRequests, id), {
      id,
      classId: sanitizeId(payload.classId),
      teacherId: sanitizeId(payload.teacherId),
      studentUid: sanitizeId(payload.studentUid),
      studentName: clampStr(payload.studentName, 120),
      joinCode: clampStr(payload.joinCode.toUpperCase(), 24),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveQuestionBankToFirestore(payload: {
  id: string;
  teacherId: string;
  workspaceId?: string;
  title: string;
  grade: number;
  isPublic?: boolean;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.questionBanks}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.questionBanks, id), {
      id,
      teacherId: sanitizeId(payload.teacherId),
      workspaceId: clampStr(payload.workspaceId || `ws_${payload.teacherId}`, 128),
      title: clampStr(payload.title, 160),
      grade: Number(payload.grade),
      isPublic: Boolean(payload.isPublic),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveQuestionToFirestore(payload: {
  id: string;
  bankId?: string;
  teacherId: string;
  grade: number;
  chapter?: string;
  questionType: 'mc' | 'tf' | 'short' | 'essay';
  level?: 'Biet' | 'Hieu' | 'VanDung' | 'VanDungCao';
  prompt: string;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.questions}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.questions, id), {
      id,
      bankId: clampStr(payload.bankId || '', 128),
      teacherId: sanitizeId(payload.teacherId),
      grade: Number(payload.grade),
      chapter: clampStr(payload.chapter || '', 120),
      questionType: payload.questionType,
      level: payload.level || 'Biet',
      prompt: clampStr(payload.prompt, 4000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveExamBundleToFirestore(payload: {
  examId: string;
  examSetId: string;
  variantId: string;
  answerKeyId: string;
  teacherId: string;
  title: string;
  grade: number;
  durationMinutes: number;
  examCode: string;
  variantCodes: string[];
  keys: Record<string, unknown>;
  published?: boolean;
}): Promise<void> {
  const examId = sanitizeId(payload.examId);
  const examSetId = sanitizeId(payload.examSetId);
  const variantId = sanitizeId(payload.variantId);
  const answerKeyId = sanitizeId(payload.answerKeyId);
  const teacherId = sanitizeId(payload.teacherId);

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.exams, examId), {
      id: examId,
      teacherId,
      workspaceId: `ws_${teacherId}`,
      title: clampStr(payload.title, 200),
      grade: Number(payload.grade),
      durationMinutes: Number(payload.durationMinutes),
      questionCount: Object.keys(payload.keys).length,
      status: payload.published ? 'ready' : 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.exams}/${examId}`);
  }

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.examSets, examSetId), {
      id: examSetId,
      teacherId,
      baseExamId: examId,
      title: clampStr(payload.title, 200),
      variantCodes: clampStringList(payload.variantCodes, 100, 16),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.examSets}/${examSetId}`);
  }

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.examVariants, variantId), {
      id: variantId,
      teacherId,
      examSetId,
      examCode: clampStr(payload.examCode, 24),
      title: clampStr(payload.title, 200),
      grade: Number(payload.grade),
      durationMinutes: Number(payload.durationMinutes),
      published: Boolean(payload.published),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.examVariants}/${variantId}`);
  }

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.answerKeys, answerKeyId), {
      id: answerKeyId,
      examId,
      examCode: clampStr(payload.examCode, 24),
      teacherId,
      keys: payload.keys,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.answerKeys}/${answerKeyId}`);
  }
}

export async function saveAssignmentToFirestore(payload: {
  id: string;
  teacherId: string;
  title: string;
  activityType: 'practice' | 'test' | 'online-exam' | 'lab-practice';
  grade: number;
  classIds: string[];
  status: 'draft' | 'scheduled' | 'published' | 'closed' | 'recalled';
  durationMinutes: number;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.assignments}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.assignments, id), {
      id,
      teacherId: sanitizeId(payload.teacherId),
      title: clampStr(payload.title, 200),
      activityType: payload.activityType,
      grade: Number(payload.grade),
      classIds: clampStringList(payload.classIds, 50, 128),
      status: payload.status,
      durationMinutes: Number(payload.durationMinutes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAttemptAndSubmissionToFirestore(payload: {
  attemptId: string;
  submissionId: string;
  assignmentId: string;
  studentUid: string;
  teacherId: string;
  assignedExamCode: string;
  answers: Record<string, unknown>;
  status: 'in_progress' | 'submitted' | 'auto_submitted' | 'flagged' | 'graded';
}): Promise<void> {
  const attemptId = sanitizeId(payload.attemptId);
  const submissionId = sanitizeId(payload.submissionId);

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.attempts, attemptId), {
      id: attemptId,
      assignmentId: sanitizeId(payload.assignmentId),
      studentUid: sanitizeId(payload.studentUid),
      teacherId: sanitizeId(payload.teacherId),
      assignedExamCode: clampStr(payload.assignedExamCode, 24),
      status: payload.status,
      violationCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.attempts}/${attemptId}`);
  }

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.submissions, submissionId), {
      id: submissionId,
      attemptId,
      assignmentId: sanitizeId(payload.assignmentId),
      studentUid: sanitizeId(payload.studentUid),
      teacherId: sanitizeId(payload.teacherId),
      answers: payload.answers,
      status: payload.status === 'in_progress' ? 'draft' : 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.submissions}/${submissionId}`);
  }
}

export async function saveResultToFirestore(payload: {
  id: string;
  attemptId: string;
  assignmentId: string;
  studentUid: string;
  teacherId: string;
  finalScore: number;
  maxScore: number;
  teacherComment?: string;
  released: boolean;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.results}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.results, id), {
      id,
      attemptId: sanitizeId(payload.attemptId),
      assignmentId: sanitizeId(payload.assignmentId),
      studentUid: sanitizeId(payload.studentUid),
      teacherId: sanitizeId(payload.teacherId),
      finalScore: Number(payload.finalScore),
      maxScore: Number(payload.maxScore),
      teacherComment: clampStr(payload.teacherComment || '', 1000),
      released: Boolean(payload.released),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLabReportToFirestore(payload: {
  id: string;
  studentUid: string;
  teacherId: string;
  experimentId: string;
  hypothesis: string;
  conclusion: string;
  status: 'submitted' | 'graded';
  teacherScore?: number;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.labReports}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.labReports, id), {
      id,
      studentUid: sanitizeId(payload.studentUid),
      teacherId: sanitizeId(payload.teacherId),
      experimentId: clampStr(payload.experimentId, 64),
      hypothesis: clampStr(payload.hypothesis, 2000),
      conclusion: clampStr(payload.conclusion, 2000),
      status: payload.status,
      ...(typeof payload.teacherScore === 'number' ? { teacherScore: payload.teacherScore } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createNotificationInFirestore(payload: {
  id: string;
  teacherId: string;
  recipientUid: string;
  title: string;
  message: string;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.notifications}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.notifications, id), {
      id,
      teacherId: sanitizeId(payload.teacherId),
      recipientUid: sanitizeId(payload.recipientUid),
      title: clampStr(payload.title, 160),
      message: clampStr(payload.message, 1500),
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function writeAuditLogToFirestore(payload: {
  id: string;
  actorUid: string;
  targetTeacherId?: string;
  action: string;
  resourcePath: string;
  detail?: string;
}): Promise<void> {
  const id = sanitizeId(payload.id);
  const path = `${FIRESTORE_COLLECTIONS.auditLogs}/${id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.auditLogs, id), {
      id,
      actorUid: sanitizeId(payload.actorUid),
      targetTeacherId: clampStr(payload.targetTeacherId || '', 128),
      action: clampStr(payload.action, 80),
      resourcePath: clampStr(payload.resourcePath, 240),
      detail: clampStr(payload.detail || '', 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTeacherOwnedDoc(
  collectionKey: keyof typeof FIRESTORE_COLLECTIONS,
  docId: string
): Promise<void> {
  const safeId = sanitizeId(docId);
  const col = FIRESTORE_COLLECTIONS[collectionKey];
  const path = `${col}/${safeId}`;
  try {
    await deleteDoc(doc(db, col, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getSystemSettingFromFirestore(
  settingId: string
): Promise<Record<string, unknown> | null> {
  const id = sanitizeId(settingId);
  const path = `${FIRESTORE_COLLECTIONS.systemSettings}/${id}`;
  try {
    const snap = await getDocFromServer(doc(db, FIRESTORE_COLLECTIONS.systemSettings, id));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function runFirestoreDiagnostics(): Promise<{
  projectId: string;
  authUid: string | null;
  collectionsCount: number;
  reachable: boolean;
  rulesAppliedStatus: 'ok_or_not_found' | 'permission_denied' | 'offline_or_error';
  message: string;
}> {
  const collectionsCount = Object.keys(FIRESTORE_COLLECTIONS).length - 1; // 21 collections (+ admins)
  try {
    await getDocFromServer(doc(db, FIRESTORE_COLLECTIONS.systemSettings, 'connection_check'));
    return {
      projectId: FIREBASE_PROJECT_ID,
      authUid: auth.currentUser?.uid || null,
      collectionsCount,
      reachable: true,
      rulesAppliedStatus: 'ok_or_not_found',
      message: 'Đọc dữ liệu từ Cloud Firestore thành công.',
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      return {
        projectId: FIREBASE_PROJECT_ID,
        authUid: auth.currentUser?.uid || null,
        collectionsCount,
        reachable: true,
        rulesAppliedStatus: 'permission_denied',
        message: 'Máy chủ Cloud Firestore phản hồi permission-denied theo Security Rules.',
      };
    }
    return {
      projectId: FIREBASE_PROJECT_ID,
      authUid: auth.currentUser?.uid || null,
      collectionsCount,
      reachable: false,
      rulesAppliedStatus: 'offline_or_error',
      message: msg,
    };
  }
}

export { mapRoleForFirestore };
