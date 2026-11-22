/**
 * Adversarial Security Rules Specification Tests ("Dirty Dozen")
 * Target ruleset: /firestore.rules for project physics-lab-smart-2026
 *
 * Run against Firebase Rules Unit Testing Emulator when configured:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface SecurityTestCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorRole: 'unauthenticated' | 'STUDENT' | 'TEACHER' | 'SUPER_ADMIN';
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  rationale: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 'D01',
    collection: 'users',
    operation: 'create',
    actorRole: 'STUDENT',
    emailVerified: true,
    payload: {
      uid: 'stu_1',
      displayName: 'Attacker',
      role: 'SUPER_ADMIN',
      status: 'active',
      authProvider: 'password',
    },
    expected: 'PERMISSION_DENIED',
    rationale: 'Blocks self-assignment of SUPER_ADMIN role on user creation.',
  },
  {
    id: 'D02',
    collection: 'users',
    operation: 'update',
    actorRole: 'STUDENT',
    emailVerified: true,
    payload: { role: 'TEACHER', status: 'active' },
    expected: 'PERMISSION_DENIED',
    rationale: 'Blocks client-side privilege escalation from STUDENT/pending_teacher to active TEACHER.',
  },
  {
    id: 'D03',
    collection: 'classes',
    operation: 'create',
    actorRole: 'TEACHER',
    emailVerified: false,
    payload: {
      id: 'cls_spoof',
      teacherId: 'teacher_1',
      name: '11A1',
      grade: 11,
      joinCode: 'VL11A1',
      status: 'active',
    },
    expected: 'PERMISSION_DENIED',
    rationale: 'Rejects unverified email tokens from performing teacher/admin writes.',
  },
  {
    id: 'D04',
    collection: 'classes',
    operation: 'update',
    actorRole: 'TEACHER',
    emailVerified: true,
    payload: { name: '11A1 Updated', shadowFlag: true },
    expected: 'PERMISSION_DENIED',
    rationale: 'Rejects Shadow Updates containing unallowlisted ghost fields.',
  },
  {
    id: 'D05',
    collection: 'users',
    operation: 'get',
    actorRole: 'STUDENT',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    rationale: 'Blocks non-owner authenticated users from reading another user PII document.',
  },
  {
    id: 'D06',
    collection: 'questions',
    operation: 'list',
    actorRole: 'STUDENT',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    rationale: 'Blocks unguarded list queries on teacher-owned question bank documents.',
  },
  {
    id: 'D07',
    collection: 'answerKeys',
    operation: 'get',
    actorRole: 'STUDENT',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    rationale: 'Strictly prevents students from reading exam answer keys.',
  },
  {
    id: 'D08',
    collection: 'results',
    operation: 'update',
    actorRole: 'STUDENT',
    emailVerified: true,
    payload: { finalScore: 10, released: true },
    expected: 'PERMISSION_DENIED',
    rationale: 'Prevents students from tampering with graded exam scores or release flags.',
  },
  {
    id: 'D09',
    collection: 'classes',
    operation: 'delete',
    actorRole: 'TEACHER',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    rationale: 'Enforces multi-tenant isolation: Teacher B cannot delete Teacher A class.',
  },
  {
    id: 'D10',
    collection: 'classMembers',
    operation: 'create',
    actorRole: 'STUDENT',
    emailVerified: true,
    payload: {
      id: 'nonexistent_stu_1',
      classId: 'nonexistent',
      studentUid: 'stu_1',
      teacherId: 'teacher_1',
      status: 'active',
    },
    expected: 'PERMISSION_DENIED',
    rationale: 'Enforces relational existence of parent class via exists().',
  },
  {
    id: 'D11',
    collection: 'assignments',
    operation: 'create',
    actorRole: 'TEACHER',
    emailVerified: true,
    payload: {
      id: '../invalid/id',
      teacherId: 'teacher_1',
      title: 'A'.repeat(2000),
    },
    expected: 'PERMISSION_DENIED',
    rationale: 'Rejects path injection IDs and oversized string payloads.',
  },
  {
    id: 'D12',
    collection: 'auditLogs',
    operation: 'delete',
    actorRole: 'TEACHER',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    rationale: 'Enforces immutable append-only audit logs.',
  },
];
