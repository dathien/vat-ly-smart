import fs from 'node:fs';
import path from 'node:path';
import type {
  AssignmentConfig,
  AuthUserProfile,
  ExamAttemptRecord,
  LabReportRecord,
  LmsClass,
  LmsStudentMember,
  StoredVariantPayload,
  TeacherApprovalRequest,
  TeacherNotification,
} from '../src/types/lms.ts';
import { INITIAL_EXAM_PAPERS, QUESTION_BANK_DATA } from '../src/data/knowledgeAndBank.ts';
import { computeDefaultQuestionScores, resolveExamQuestions } from '../src/utils/examSync.ts';
import { BOOTSTRAP_ADMIN_EMAIL, hashPassword } from './auth.ts';

export interface StoredUserRecord {
  profile: AuthUserProfile;
  passwordHash?: string;
  mustChangePassword?: boolean;
}

export interface LmsDatabaseState {
  users: Record<string, StoredUserRecord>; // keyed by uid
  teacherApprovals: TeacherApprovalRequest[];
  classes: LmsClass[];
  students: LmsStudentMember[];
  variants: Record<string, StoredVariantPayload>;
  assignments: AssignmentConfig[];
  attempts: ExamAttemptRecord[];
  labReports: LabReportRecord[];
  notifications: TeacherNotification[];
}

const DATA_DIR = path.resolve(process.cwd(), '.pls-data');
const DB_PATH = path.join(DATA_DIR, 'lms-db.json');

export const MASTER_TEACHER_UID = 'teacher-master-01';

function createInitialState(): LmsDatabaseState {
  const now = new Date().toISOString();
  const futureClose = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

  const teacherProfile: AuthUserProfile = {
    uid: MASTER_TEACHER_UID,
    username: 'dathien',
    email: BOOTSTRAP_ADMIN_EMAIL,
    displayName: 'Thầy Hồ Nguyễn Đa Thiện',
    role: 'teacher',
    isAdmin: true,
    status: 'active',
    authProvider: 'google',
    classIds: ['cls-10a1', 'cls-11a1', 'cls-12a1'],
    createdAt: now,
  };

  // Seed default student accounts (hashed passwords only; never stored in plaintext)
  const seededStudents: {
    uid: string;
    code: string;
    username: string;
    name: string;
    email: string;
    classId: string;
    labs: string[];
  }[] = [
    {
      uid: 'stu-uid-1001',
      code: 'HS1001',
      username: 'hs1001',
      name: 'Lê Hoàng Gia Bảo',
      email: 'giabao.10a1@student.local',
      classId: 'cls-10a1',
      labs: ['co-02', 'co-09'],
    },
    {
      uid: 'stu-uid-1101',
      code: 'HS1101',
      username: 'hs1101',
      name: 'Nguyễn Minh Anh',
      email: 'minhanh.11a1@student.local',
      classId: 'cls-11a1',
      labs: ['ds-01', 'ds-11', 'dh-02'],
    },
    {
      uid: 'stu-uid-1102',
      code: 'HS1102',
      username: 'hs1102',
      name: 'Trần Quốc Khang',
      email: 'quockhang.11a1@student.local',
      classId: 'cls-11a1',
      labs: ['ds-01'],
    },
    {
      uid: 'stu-uid-1201',
      code: 'HS1201',
      username: 'hs1201',
      name: 'Phạm Thảo Vy',
      email: 'thaovy.12a1@student.local',
      classId: 'cls-12a1',
      labs: ['nh-05', 'tt-04', 'hn-04'],
    },
  ];

  const defaultStudentHash = hashPassword('VatLy@2026');
  const defaultTeacherHash = hashPassword('GiaoVien@2026');

  const users: Record<string, StoredUserRecord> = {
    [MASTER_TEACHER_UID]: {
      profile: teacherProfile,
      passwordHash: defaultTeacherHash,
    },
  };

  const students: LmsStudentMember[] = seededStudents.map((s) => {
    users[s.uid] = {
      profile: {
        uid: s.uid,
        username: s.username,
        email: s.email,
        displayName: s.name,
        role: 'student',
        status: 'active',
        authProvider: 'internal',
        studentCode: s.code,
        classIds: [s.classId],
        createdAt: now,
      },
      passwordHash: defaultStudentHash,
      mustChangePassword: false,
    };

    return {
      id: `mem-${s.code.toLowerCase()}`,
      uid: s.uid,
      studentCode: s.code,
      username: s.username,
      fullName: s.name,
      email: s.email,
      classId: s.classId,
      teacherId: MASTER_TEACHER_UID,
      status: 'active',
      hasPassword: true,
      completedLabIds: s.labs,
      teacherComment: 'Tích cực tham gia thực hành thí nghiệm ảo và phân tích đồ thị.',
      createdAt: now,
    };
  });

  const classes: LmsClass[] = [
    {
      id: 'cls-10a1',
      name: '10A1',
      grade: 10,
      academicYear: '2025–2026',
      teacherId: MASTER_TEACHER_UID,
      teacherName: 'Thầy Hồ Nguyễn Đa Thiện',
      joinCode: 'VL10A1',
      status: 'active',
      teacherNote: 'Lớp chuyên Vật lý khối 10 — Kết nối tri thức',
      createdAt: now,
    },
    {
      id: 'cls-11a1',
      name: '11A1',
      grade: 11,
      academicYear: '2025–2026',
      teacherId: MASTER_TEACHER_UID,
      teacherName: 'Thầy Hồ Nguyễn Đa Thiện',
      joinCode: 'VL11A1',
      status: 'active',
      teacherNote: 'Trọng tâm Dao động, Sóng và Điện trường',
      createdAt: now,
    },
    {
      id: 'cls-12a1',
      name: '12A1',
      grade: 12,
      academicYear: '2025–2026',
      teacherId: MASTER_TEACHER_UID,
      teacherName: 'Thầy Hồ Nguyễn Đa Thiện',
      joinCode: 'VL12A1',
      status: 'active',
      teacherNote: 'Ôn thi Tốt nghiệp THPT 2026 — Vật lý 12',
      createdAt: now,
    },
  ];

  const variants: Record<string, StoredVariantPayload> = {};
  for (const ex of INITIAL_EXAM_PAPERS) {
    const qs = resolveExamQuestions(ex, QUESTION_BANK_DATA);
    variants[ex.id] = {
      examId: ex.id,
      examSetId: ex.examSetId,
      examCode: ex.examCode || '101',
      title: ex.title,
      grade: ex.grade,
      durationMinutes: ex.durationMinutes,
      totalScore: ex.totalScore || 10,
      questionScores: ex.questionScores || computeDefaultQuestionScores(qs),
      questions: qs,
    };
  }

  const assignments: AssignmentConfig[] = [
    {
      id: 'asg-sample-11-test',
      title: 'Kiểm tra thường xuyên: Dao động điều hòa & Sóng cơ (Lớp 11A1)',
      description: 'Đề chuẩn THPT 2025 gồm Trắc nghiệm nhiều lựa chọn, Đúng/Sai và Trả lời ngắn.',
      activityType: 'test',
      grade: 11,
      teacherId: MASTER_TEACHER_UID,
      teacherName: 'Thầy Hồ Nguyễn Đa Thiện',
      classIds: ['cls-11a1'],
      examId: INITIAL_EXAM_PAPERS[1]?.id || INITIAL_EXAM_PAPERS[0]?.id,
      status: 'published',
      openAt: new Date(Date.now() - 3600 * 1000).toISOString(),
      closeAt: futureClose,
      durationMinutes: 45,
      maxAttempts: 2,
      allowLateSubmission: true,
      latePenaltyPercent: 0,
      distributionMode: 'balanced',
      availableCodes: [INITIAL_EXAM_PAPERS[1]?.examCode || '111'],
      antiCheatPolicy: 'warn-and-log',
      maxViolationsBeforeAction: 5,
      scoreRelease: 'immediate',
      answerRelease: 'immediate',
      solutionRelease: 'immediate',
      lockedExamSnapshot: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'asg-sample-11-lab',
      title: 'Thực hành Lab 2D: Giao thoa sóng cơ hai nguồn kết hợp',
      description: 'Đưa ra dự đoán, thay đổi khoảng cách nguồn S1S2 và bước sóng, ghi tối thiểu 3 lần đo và viết kết luận.',
      activityType: 'lab-practice',
      grade: 11,
      teacherId: MASTER_TEACHER_UID,
      teacherName: 'Thầy Hồ Nguyễn Đa Thiện',
      classIds: ['cls-11a1'],
      experimentId: 'ds-11',
      labPrompt: 'Khảo sát số điểm cực đại giao thoa theo tỉ số d/λ và rút ra công thức tổng quát.',
      status: 'published',
      openAt: new Date(Date.now() - 3600 * 1000).toISOString(),
      closeAt: futureClose,
      durationMinutes: 30,
      maxAttempts: 3,
      allowLateSubmission: true,
      distributionMode: 'single',
      availableCodes: ['LAB'],
      antiCheatPolicy: 'log-only',
      maxViolationsBeforeAction: 10,
      scoreRelease: 'manual',
      answerRelease: 'never',
      solutionRelease: 'never',
      lockedExamSnapshot: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const notifications: TeacherNotification[] = [
    {
      id: 'notif-welcome-11a1',
      teacherId: MASTER_TEACHER_UID,
      teacherName: 'Thầy Hồ Nguyễn Đa Thiện',
      recipientUid: 'class:cls-11a1',
      classId: 'cls-11a1',
      title: 'Đã mở bài kiểm tra & thực hành tuần mới',
      message: 'Các em hoàn thành bài thực hành Giao thoa sóng cơ và bài kiểm tra 45 phút đúng thời hạn.',
      assignmentId: 'asg-sample-11-test',
      createdAt: now,
      readByUids: [],
    },
  ];

  return {
    users,
    teacherApprovals: [],
    classes,
    students,
    variants,
    assignments,
    attempts: [],
    labReports: [],
    notifications,
  };
}

class LmsStore {
  private state: LmsDatabaseState;

  constructor() {
    this.state = this.load();
  }

  private load(): LmsDatabaseState {
    try {
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<LmsDatabaseState>;
        const base = createInitialState();
        return {
          users: parsed.users || base.users,
          teacherApprovals: parsed.teacherApprovals || [],
          classes: parsed.classes || base.classes,
          students: parsed.students || base.students,
          variants: { ...base.variants, ...(parsed.variants || {}) },
          assignments: parsed.assignments || base.assignments,
          attempts: parsed.attempts || [],
          labReports: parsed.labReports || [],
          notifications: parsed.notifications || base.notifications,
        };
      }
    } catch (err) {
      console.error('Lỗi đọc dữ liệu LMS, khởi tạo lại mặc định:', err);
    }
    const fresh = createInitialState();
    this.persist(fresh);
    return fresh;
  }

  private persist(target: LmsDatabaseState = this.state): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DB_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
      fs.renameSync(tmp, DB_PATH);
    } catch (err) {
      console.error('Lỗi ghi dữ liệu LMS:', err);
    }
  }

  getState(): LmsDatabaseState {
    return this.state;
  }

  save(): void {
    this.persist(this.state);
  }
}

export const lmsStore = new LmsStore();
