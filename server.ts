import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  AntiCheatEventLog,
  AntiCheatEventType,
  AssignmentConfig,
  AuthUserProfile,
  ExamAttemptRecord,
  LabReportRecord,
  LmsClass,
  LmsStudentMember,
  StoredVariantPayload,
  TeacherNotification,
} from './src/types/lms.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  checkStudentLoginRateLimit,
  clearStudentLoginFailures,
  generateSecureStudentCode,
  hashPassword,
  recordStudentLoginFailure,
  signSessionToken,
  verifyFirebaseIdToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import {
  assignExamCodeForStudent,
  gradeStudentAttempt,
  stripAnswerKeysForStudent,
} from './server/grading.ts';
import { lmsStore, MASTER_TEACHER_UID, type LmsDatabaseState } from './server/store.ts';
import {
  isWeakOrGuessableCode,
  normalizeDisplayName,
  normalizeStudentCode,
  normalizeStudentNameForAuth,
} from './src/utils/studentIdentity.ts';

interface AuthedRequest extends Request {
  user?: AuthUserProfile;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || req.ip || 'unknown';
}

function isStudentCodeTaken(db: LmsDatabaseState, normCode: string, excludeUid?: string): boolean {
  if (!normCode) return false;
  const inStudents = db.students.some(
    (s) => s.uid !== excludeUid && normalizeStudentCode(s.studentCode) === normCode
  );
  if (inStudents) return true;
  return Object.values(db.users).some(
    (u) =>
      u.profile.uid !== excludeUid &&
      u.profile.role === 'student' &&
      normalizeStudentCode(u.profile.studentCode || '') === normCode
  );
}

function generateUniqueStudentCode(db: LmsDatabaseState, grade?: number): string {
  for (let i = 0; i < 40; i++) {
    const candidate = normalizeStudentCode(generateSecureStudentCode(grade));
    if (!isStudentCodeTaken(db, candidate)) return candidate;
  }
  return normalizeStudentCode(`HS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`);
}

function projectStudentIdentity(
  db: LmsDatabaseState,
  studentUid: string,
  fallbackName: string,
  fallbackCode: string
): { studentName: string; studentCode: string } {
  const stu = db.students.find((s) => s.uid === studentUid);
  const usr = db.users[studentUid];
  return {
    studentName: stu?.fullName || usr?.profile.displayName || fallbackName,
    studentCode: stu?.studentCode || usr?.profile.studentCode || fallbackCode,
  };
}

function generateJoinCode(prefix = 'VL'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `${prefix}${suffix}`;
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)pls_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `pls_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader('Set-Cookie', 'pls_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  const session = verifySessionToken(token);
  if (session) {
    const rec = lmsStore.getState().users[session.uid];
    const expectedVer = rec?.codeVersion;
    const versionMatches = !expectedVer || (session.ver ?? 1) === expectedVer;
    if (rec && rec.profile.status !== 'locked' && versionMatches) {
      req.user = rec.profile;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  if (req.user.status === 'locked') {
    res.status(403).json({ error: 'Tài khoản đã bị khóa.' });
    return;
  }
  next();
}

function requireTeacher(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Chưa đăng nhập.' });
    return;
  }
  if ((req.user.role !== 'teacher' && req.user.role !== 'admin') || req.user.status !== 'active') {
    res.status(403).json({
      error: 'Bạn không có quyền Giáo viên đã được phê duyệt để thực hiện thao tác này.',
    });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.isAdmin) {
    res.status(403).json({ error: 'Chỉ quản trị viên mới có quyền phê duyệt giáo viên.' });
    return;
  }
  next();
}

function checkCanReviewAttempt(attempt: ExamAttemptRecord, assignment: AssignmentConfig | undefined, isTeacher: boolean) {
  if (isTeacher) {
    return { canSeeScore: true, canSeeAnswers: true, canSeeSolutions: true };
  }
  if (!assignment) {
    return { canSeeScore: true, canSeeAnswers: false, canSeeSolutions: false };
  }
  const nowMs = Date.now();
  const isClosed = assignment.status === 'closed' || (assignment.closeAt ? nowMs >= new Date(assignment.closeAt).getTime() : false);
  const canSeeScore =
    assignment.scoreRelease === 'immediate' ||
    (assignment.scoreRelease === 'after-close' && isClosed) ||
    attempt.status === 'graded';
  const canSeeAnswers =
    assignment.answerRelease === 'immediate' || (assignment.answerRelease === 'after-close' && isClosed);
  const canSeeSolutions =
    assignment.solutionRelease === 'immediate' || (assignment.solutionRelease === 'after-close' && isClosed);
  return { canSeeScore, canSeeAnswers, canSeeSolutions };
}

function resolveExamVariantForAssignment(assignment: AssignmentConfig, examCode: string): StoredVariantPayload | undefined {
  const db = lmsStore.getState();
  // Exact match by examCode + examSetId or examId
  const allVariants = Object.values(db.variants);
  if (assignment.examSetId) {
    const found = allVariants.find((v) => v.examSetId === assignment.examSetId && v.examCode === examCode);
    if (found) return found;
  }
  if (assignment.examId) {
    const direct = db.variants[assignment.examId];
    if (direct && (direct.examCode === examCode || !examCode)) return direct;
  }
  const byCode = allVariants.find((v) => v.examCode === examCode && v.grade === assignment.grade);
  if (byCode) return byCode;
  return assignment.examId ? db.variants[assignment.examId] : allVariants[0];
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(attachAuth);

  // Health & Trusted Server Time
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverNow: new Date().toISOString() });
  });

  app.get('/api/time', (_req, res) => {
    res.json({ serverNow: new Date().toISOString(), epochMs: Date.now() });
  });

  // =========================================================================
  // AUTHENTICATION & RBAC
  // =========================================================================
  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ user: null });
      return;
    }
    const rec = lmsStore.getState().users[req.user.uid];
    res.json({
      user: req.user,
      mustChangePassword: req.user.role === 'student' ? false : Boolean(rec?.mustChangePassword),
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Student login: ONLY Full Name + Teacher-issued Student Code (Vietnamese diacritics preserved)
  app.post('/api/auth/student-login', (req, res) => {
    const { fullName, studentCode } = req.body as { fullName?: string; studentCode?: string };
    const normName = normalizeStudentNameForAuth(fullName || '');
    const normCode = normalizeStudentCode(studentCode || '');
    const genericError =
      'Thông tin đăng nhập chưa chính xác. Vui lòng kiểm tra lại hoặc liên hệ giáo viên.';

    if (!normName || !normCode) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên và mã học sinh.' });
      return;
    }

    const clientIp = getClientIp(req);
    const rate = checkStudentLoginRateLimit(clientIp, normName);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error: `Bạn đã thử sai nhiều lần. Vui lòng chờ ${Math.max(1, Math.ceil(rate.retryAfterSec / 60))} phút rồi thử lại hoặc liên hệ giáo viên.`,
      });
      return;
    }

    const db = lmsStore.getState();
    const matches = Object.values(db.users).filter((u) => {
      if (u.profile.role !== 'student') return false;
      const storedNormName =
        u.normalizedFullName || normalizeStudentNameForAuth(u.profile.displayName || '');
      if (storedNormName !== normName) return false;
      return Boolean(u.studentCodeHash) && verifyPassword(normCode, u.studentCodeHash!);
    });

    if (matches.length === 0) {
      recordStudentLoginFailure(clientIp, normName);
      res.status(401).json({ error: genericError });
      return;
    }

    const matched = matches[0];
    if (matched.profile.status === 'locked') {
      res.status(403).json({
        error: 'Tài khoản học sinh đang bị khóa. Vui lòng liên hệ giáo viên.',
      });
      return;
    }

    clearStudentLoginFailures(clientIp, normName);
    matched.profile.lastLoginAt = new Date().toISOString();
    lmsStore.save();

    const token = signSessionToken({
      uid: matched.profile.uid,
      role: 'student',
      isAdmin: false,
      ver: matched.codeVersion ?? 1,
    });
    setSessionCookie(res, token);
    res.json({ token, user: matched.profile });
  });

  // Teacher / Admin internal login ONLY (students must use /api/auth/student-login)
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    const idNorm = (identifier || '').trim().toLowerCase();
    if (!idNorm || !password) {
      res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập/email và mật khẩu.' });
      return;
    }
    const db = lmsStore.getState();
    const candidates = Object.values(db.users).filter(
      (u) =>
        u.profile.username.toLowerCase() === idNorm ||
        u.profile.email.toLowerCase() === idNorm ||
        (u.profile.studentCode && u.profile.studentCode.toLowerCase() === idNorm) ||
        u.profile.displayName.trim().toLowerCase() === idNorm
    );

    // Block any student account from using password-based login
    if (candidates.length > 0 && candidates.every((u) => u.profile.role === 'student')) {
      res.status(403).json({
        error: 'Học sinh vui lòng đăng nhập bằng Họ và tên kèm Mã học sinh do giáo viên cấp.',
      });
      return;
    }

    const verifiedMatches = candidates.filter(
      (u) =>
        u.profile.role !== 'student' &&
        Boolean(u.passwordHash) &&
        verifyPassword(password, u.passwordHash!)
    );
    if (verifiedMatches.length > 1) {
      res.status(409).json({
        error: 'Có nhiều tài khoản trùng họ tên. Vui lòng đăng nhập bằng Email hoặc Tên đăng nhập.',
      });
      return;
    }
    const matched = verifiedMatches[0];
    if (!matched) {
      res.status(401).json({ error: 'Thông tin đăng nhập hoặc mật khẩu không chính xác.' });
      return;
    }
    if (matched.profile.status === 'locked') {
      res.status(403).json({ error: 'Tài khoản này đang bị khóa. Vui lòng liên hệ quản trị viên.' });
      return;
    }
    if (matched.profile.status === 'pending_teacher') {
      res.status(403).json({
        error: 'Tài khoản giáo viên đang chờ quản trị viên phê duyệt trước khi cấp quyền.',
      });
      return;
    }

    matched.profile.lastLoginAt = new Date().toISOString();
    lmsStore.save();

    const token = signSessionToken({
      uid: matched.profile.uid,
      role: matched.profile.role,
      isAdmin: Boolean(matched.profile.isAdmin),
      ver: matched.codeVersion ?? 1,
    });
    setSessionCookie(res, token);
    res.json({
      token,
      user: matched.profile,
      mustChangePassword: Boolean(matched.mustChangePassword),
    });
  });

  // Self-registration is ONLY allowed for pending Teacher approval requests. Student self-registration is disabled.
  app.post('/api/auth/register', (req, res) => {
    const { displayName, username, email, password, requestedRole, schoolOrNote } = req.body as {
      displayName?: string;
      username?: string;
      email?: string;
      password?: string;
      requestedRole?: 'student' | 'teacher';
      schoolOrNote?: string;
    };

    if (requestedRole !== 'teacher') {
      res.status(403).json({
        error: 'Hệ thống không hỗ trợ học sinh tự đăng ký tài khoản. Vui lòng liên hệ giáo viên để được cấp mã học sinh.',
      });
      return;
    }

    const nameTrim = normalizeDisplayName(displayName || '');
    const userNorm = (username || '').trim().toLowerCase();
    const emailNorm = (email || '').trim().toLowerCase();
    if (!nameTrim || !userNorm || !password || password.length < 6) {
      res.status(400).json({ error: 'Họ tên, tên đăng nhập và mật khẩu tối thiểu 6 ký tự là bắt buộc.' });
      return;
    }

    const db = lmsStore.getState();
    const duplicate = Object.values(db.users).some(
      (u) =>
        u.profile.username.toLowerCase() === userNorm ||
        (emailNorm && u.profile.email.toLowerCase() === emailNorm)
    );
    if (duplicate) {
      res.status(409).json({ error: 'Tên đăng nhập hoặc email đã tồn tại trên hệ thống.' });
      return;
    }

    const now = new Date().toISOString();
    const uid = `usr-${crypto.randomUUID().slice(0, 12)}`;
    const profile: AuthUserProfile = {
      uid,
      username: userNorm,
      email: emailNorm || `${userNorm}@teacher.local`,
      displayName: nameTrim,
      role: 'teacher',
      isAdmin: false,
      status: 'pending_teacher',
      authProvider: 'internal',
      classIds: [],
      createdAt: now,
    };
    db.users[uid] = { profile, passwordHash: hashPassword(password) };
    db.teacherApprovals.unshift({
      id: `apr-${Date.now()}`,
      uid,
      email: profile.email,
      displayName: nameTrim,
      schoolOrNote: schoolOrNote || 'Đăng ký tài khoản Giáo viên mới',
      status: 'pending',
      requestedAt: now,
    });
    lmsStore.save();
    res.status(202).json({
      pendingApproval: true,
      message: 'Yêu cầu tài khoản Giáo viên đã được ghi nhận và đang chờ quản trị viên phê duyệt.',
    });
  });

  // Google / Firebase Auth exchange — TEACHER portal ONLY (student Firebase/Google login disabled)
  const handleFirebaseExchange = async (req: Request, res: Response) => {
    const {
      idToken,
      requestedPortal,
      displayName,
      username,
      schoolOrNote,
      isRegistration,
    } = req.body as {
      idToken?: string;
      requestedPortal?: 'teacher' | 'student';
      displayName?: string;
      username?: string;
      schoolOrNote?: string;
      isRegistration?: boolean;
    };

    if (requestedPortal === 'student') {
      res.status(403).json({
        error: 'Học sinh không đăng nhập bằng Google hoặc email. Vui lòng dùng Họ và tên kèm Mã học sinh do giáo viên cấp.',
      });
      return;
    }
    if (isRegistration && requestedPortal !== 'teacher') {
      res.status(403).json({
        error: 'Hệ thống không hỗ trợ học sinh tự đăng ký tài khoản.',
      });
      return;
    }
    if (!idToken) {
      res.status(400).json({ error: 'Thiếu token xác thực Firebase.' });
      return;
    }
    try {
      const verified = await verifyFirebaseIdToken(idToken);
      const db = lmsStore.getState();
      const now = new Date().toISOString();

      let userRec = db.users[verified.uid];
      if (!userRec && verified.email) {
        const emailMatch = Object.values(db.users).find(
          (u) => u.profile.email && u.profile.email.toLowerCase() === verified.email
        );
        if (emailMatch) {
          if (!verified.emailVerified) {
            res.status(403).json({
              error:
                'Email này đã tồn tại trên hệ thống và chưa được xác minh quyền sở hữu trên Firebase. Vui lòng xác minh email hoặc đăng nhập bằng phương thức ban đầu.',
            });
            return;
          }
          userRec = emailMatch;
        }
      }

      const isBootstrapAdmin =
        verified.email === BOOTSTRAP_ADMIN_EMAIL && verified.emailVerified;

      if (!userRec) {
        if (isBootstrapAdmin) {
          userRec = db.users[MASTER_TEACHER_UID];
          if (userRec) {
            userRec.profile.lastLoginAt = now;
            lmsStore.save();
          }
        } else if (requestedPortal === 'teacher') {
          const cleanName = normalizeDisplayName(displayName || verified.name || verified.email || 'Giáo viên');
          const cleanUser =
            (username || verified.email.split('@')[0] || verified.uid)
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9._-]/g, '') || verified.uid;
          const providerType = verified.signInProvider === 'google.com' ? 'google' : 'internal';
          const uid = verified.uid;
          const pendingProfile: AuthUserProfile = {
            uid,
            username: cleanUser,
            email: verified.email,
            displayName: cleanName,
            role: 'teacher',
            isAdmin: false,
            status: 'pending_teacher',
            authProvider: providerType,
            classIds: [],
            createdAt: now,
          };
          db.users[uid] = { profile: pendingProfile };
          if (!db.teacherApprovals.some((a) => a.uid === uid && a.status === 'pending')) {
            db.teacherApprovals.unshift({
              id: `apr-${Date.now()}`,
              uid,
              email: verified.email,
              displayName: cleanName,
              schoolOrNote:
                schoolOrNote?.trim() ||
                (providerType === 'google'
                  ? 'Đăng nhập Google yêu cầu quyền Giáo viên'
                  : 'Đăng ký Firebase Email/Mật khẩu yêu cầu quyền Giáo viên'),
              status: 'pending',
              requestedAt: now,
            });
          }
          lmsStore.save();
          res.status(isRegistration ? 202 : 403).json({
            pendingApproval: true,
            message:
              'Tài khoản Giáo viên mới đã được ghi nhận và đang chờ quản trị viên phê duyệt quyền hợp lệ trước khi sử dụng.',
            error:
              'Tài khoản Giáo viên mới cần được quản trị viên phê duyệt quyền hợp lệ trước khi sử dụng.',
          });
          return;
        } else {
          res.status(403).json({
            error: 'Hệ thống không hỗ trợ học sinh đăng nhập hoặc tự đăng ký bằng Google/Email.',
          });
          return;
        }
      }

      if (!userRec) {
        res.status(500).json({ error: 'Không thể khởi tạo hồ sơ giáo viên.' });
        return;
      }

      if (userRec.profile.role === 'student') {
        res.status(403).json({
          error: 'Học sinh vui lòng đăng nhập bằng Họ và tên kèm Mã học sinh do giáo viên cấp.',
        });
        return;
      }

      if (userRec.profile.status === 'locked') {
        res.status(403).json({ error: 'Tài khoản của bạn đang bị khóa.' });
        return;
      }

      if (userRec.profile.status === 'pending_teacher') {
        res.status(403).json({
          pendingApproval: true,
          error: 'Tài khoản Giáo viên đang chờ phê duyệt từ quản trị viên.',
        });
        return;
      }

      userRec.profile.lastLoginAt = now;
      lmsStore.save();

      const token = signSessionToken({
        uid: userRec.profile.uid,
        role: userRec.profile.role,
        isAdmin: Boolean(userRec.profile.isAdmin),
        ver: userRec.codeVersion ?? 1,
      });
      setSessionCookie(res, token);
      res.json({ token, user: userRec.profile });
    } catch (err: unknown) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Xác thực Firebase thất bại.',
      });
    }
  };

  app.post('/api/auth/firebase', handleFirebaseExchange);
  app.post('/api/auth/google', handleFirebaseExchange);

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    if (req.user!.role === 'student') {
      res.status(403).json({
        error: 'Tài khoản học sinh đăng nhập bằng mã do giáo viên cấp, không sử dụng mật khẩu.',
      });
      return;
    }
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    const db = lmsStore.getState();
    const rec = db.users[req.user!.uid];
    if (!rec) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }
    if (rec.passwordHash && (!currentPassword || !verifyPassword(currentPassword, rec.passwordHash))) {
      res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
      return;
    }
    rec.passwordHash = hashPassword(newPassword);
    rec.mustChangePassword = false;
    lmsStore.save();
    res.json({ ok: true, message: 'Đổi mật khẩu thành công.' });
  });

  // Teacher Approvals (Admin only)
  app.get('/api/teacher/approvals', requireTeacher, requireAdmin, (_req, res) => {
    res.json({ approvals: lmsStore.getState().teacherApprovals });
  });

  app.post('/api/teacher/approvals/:id/decide', requireTeacher, requireAdmin, (req: AuthedRequest, res) => {
    const { decision } = req.body as { decision?: 'approved' | 'rejected' };
    const db = lmsStore.getState();
    const item = db.teacherApprovals.find((a) => a.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Không tìm thấy yêu cầu phê duyệt.' });
      return;
    }
    item.status = decision === 'approved' ? 'approved' : 'rejected';
    item.decidedAt = new Date().toISOString();
    item.decidedBy = req.user!.email;

    const u = db.users[item.uid];
    if (u) {
      if (item.status === 'approved') {
        u.profile.role = 'teacher';
        u.profile.status = 'active';
      } else {
        u.profile.status = 'locked';
      }
    }
    lmsStore.save();
    res.json({ approval: item });
  });

  // =========================================================================
  // TEACHER MANAGEMENT & LMS ROUTES
  // =========================================================================
  app.get('/api/teacher/bootstrap', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const uid = req.user!.uid;
    const isAdmin = Boolean(req.user!.isAdmin);
    const classes = db.classes.filter((c) => isAdmin || c.teacherId === uid);
    const classIdSet = new Set(classes.map((c) => c.id));
    const students = db.students.filter((s) => isAdmin || s.teacherId === uid || classIdSet.has(s.classId));
    const assignments = db.assignments.filter((a) => isAdmin || a.teacherId === uid);
    const asgIdSet = new Set(assignments.map((a) => a.id));
    const attempts = db.attempts
      .filter((att) => isAdmin || asgIdSet.has(att.assignmentId))
      .map((att) => ({
        ...att,
        ...projectStudentIdentity(db, att.studentUid, att.studentName, att.studentCode),
      }));
    const labReports = db.labReports
      .filter((lr) => isAdmin || lr.teacherId === uid || classIdSet.has(lr.classId))
      .map((lr) => ({
        ...lr,
        ...projectStudentIdentity(db, lr.studentUid, lr.studentName, lr.studentCode),
      }));
    const notifications = db.notifications.filter((n) => isAdmin || n.teacherId === uid);
    const approvals = isAdmin ? db.teacherApprovals : [];

    res.json({
      classes,
      students,
      assignments,
      attempts,
      labReports,
      notifications,
      approvals,
      syncedVariantIds: Object.keys(db.variants),
    });
  });

  // Classes CRUD
  app.post('/api/teacher/classes', requireTeacher, (req: AuthedRequest, res) => {
    const { name, grade, academicYear, teacherNote } = req.body as Partial<LmsClass>;
    if (!name?.trim() || !grade) {
      res.status(400).json({ error: 'Tên lớp và khối lớp là bắt buộc.' });
      return;
    }
    const db = lmsStore.getState();
    const cls: LmsClass = {
      id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: name.trim(),
      grade: Number(grade) as 10 | 11 | 12,
      academicYear: academicYear?.trim() || '2025–2026',
      teacherId: req.user!.uid,
      teacherName: req.user!.displayName,
      joinCode: generateJoinCode(`VL${grade}`),
      status: 'active',
      teacherNote: teacherNote?.trim() || '',
      createdAt: new Date().toISOString(),
    };
    db.classes.unshift(cls);
    lmsStore.save();
    res.json({ cls });
  });

  app.patch('/api/teacher/classes/:id', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const cls = db.classes.find((c) => c.id === req.params.id);
    if (!cls || (!req.user!.isAdmin && cls.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy lớp học thuộc quyền quản lý.' });
      return;
    }
    const { name, grade, academicYear, status, teacherNote } = req.body as Partial<LmsClass>;
    if (name !== undefined) cls.name = name.trim();
    if (grade !== undefined) cls.grade = grade;
    if (academicYear !== undefined) cls.academicYear = academicYear.trim();
    if (status !== undefined) cls.status = status;
    if (teacherNote !== undefined) cls.teacherNote = teacherNote;
    lmsStore.save();
    res.json({ cls });
  });

  app.post('/api/teacher/classes/:id/rotate-code', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const cls = db.classes.find((c) => c.id === req.params.id);
    if (!cls || (!req.user!.isAdmin && cls.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy lớp học.' });
      return;
    }
    cls.joinCode = generateJoinCode(`VL${cls.grade}`);
    lmsStore.save();
    res.json({ cls });
  });

  app.delete('/api/teacher/classes/:id', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const idx = db.classes.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Lớp học không tồn tại.' });
      return;
    }
    const cls = db.classes[idx];
    if (!req.user!.isAdmin && cls.teacherId !== req.user!.uid) {
      res.status(403).json({ error: 'Không có quyền xóa lớp này.' });
      return;
    }
    const linkedStudents = db.students.filter((s) => s.classId === cls.id).length;
    const linkedAssignments = db.assignments.filter((a) => a.classIds.includes(cls.id)).length;
    const force = req.query.force === 'true';
    if ((linkedStudents > 0 || linkedAssignments > 0) && !force) {
      res.status(409).json({
        error: `Lớp ${cls.name} đang có ${linkedStudents} học sinh và ${linkedAssignments} bài giao liên kết. Hãy chuyển học sinh hoặc lưu trữ lớp, hoặc xác nhận xóa kèm dữ liệu liên kết.`,
        linkedStudents,
        linkedAssignments,
      });
      return;
    }
    db.classes.splice(idx, 1);
    db.students = db.students.filter((s) => s.classId !== cls.id);
    lmsStore.save();
    res.json({ ok: true });
  });

  // Students CRUD, Excel Import & Safe Code Reissue (NO email/password required; preserves student uid & history)
  app.post('/api/teacher/students', requireTeacher, (req: AuthedRequest, res) => {
    const { fullName, studentCode, classId } = req.body as {
      fullName?: string;
      studentCode?: string;
      classId?: string;
    };
    const db = lmsStore.getState();
    const cls = db.classes.find((c) => c.id === classId);
    if (!cls || (!req.user!.isAdmin && cls.teacherId !== req.user!.uid)) {
      res.status(400).json({ error: 'Lớp học không hợp lệ.' });
      return;
    }
    const cleanName = normalizeDisplayName(fullName || '');
    if (!cleanName) {
      res.status(400).json({ error: 'Họ và tên học sinh là bắt buộc.' });
      return;
    }

    const normCode = studentCode?.trim()
      ? normalizeStudentCode(studentCode)
      : generateUniqueStudentCode(db, cls.grade);

    if (normCode.length < 4) {
      res.status(400).json({ error: 'Mã học sinh cần tối thiểu 4 ký tự.' });
      return;
    }
    if (isStudentCodeTaken(db, normCode)) {
      res.status(409).json({ error: `Mã học sinh (${normCode}) đã tồn tại trên hệ thống.` });
      return;
    }

    const weakInfo = isWeakOrGuessableCode(normCode);
    const uid = `stu-uid-${crypto.randomUUID().slice(0, 10)}`;
    const uname = normCode.toLowerCase();
    const now = new Date().toISOString();

    const profile: AuthUserProfile = {
      uid,
      username: uname,
      email: `${uname}@student.local`,
      displayName: cleanName,
      role: 'student',
      status: 'active',
      authProvider: 'student_code',
      studentCode: normCode,
      classIds: [cls.id],
      createdAt: now,
      codeUpdatedAt: now,
    };
    db.users[uid] = {
      profile,
      studentCodeHash: hashPassword(normCode),
      normalizedFullName: normalizeStudentNameForAuth(cleanName),
      codeVersion: 1,
      mustChangePassword: false,
    };

    const student: LmsStudentMember = {
      id: `mem-${uid}`,
      uid,
      studentCode: normCode,
      username: uname,
      fullName: cleanName,
      email: profile.email,
      classId: cls.id,
      teacherId: cls.teacherId,
      status: 'active',
      hasPassword: false,
      mustChangePassword: false,
      isWeakCode: weakInfo.weak,
      codeUpdatedAt: now,
      completedLabIds: [],
      teacherComment: '',
      createdAt: now,
    };
    db.students.push(student);
    lmsStore.save();

    res.json({
      student,
      isWeakCode: weakInfo.weak,
      weakReason: weakInfo.reason,
    });
  });

  app.post('/api/teacher/students/import', requireTeacher, (req: AuthedRequest, res) => {
    const { classId, rows } = req.body as {
      classId?: string;
      rows?: { studentCode?: string; fullName?: string; className?: string }[];
    };
    const db = lmsStore.getState();
    const fallbackClass = classId ? db.classes.find((c) => c.id === classId) : undefined;
    if (fallbackClass && !req.user!.isAdmin && fallbackClass.teacherId !== req.user!.uid) {
      res.status(403).json({ error: 'Lớp học đích không thuộc quyền quản lý của bạn.' });
      return;
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Danh sách học sinh nhập trống.' });
      return;
    }

    const teacherClasses = db.classes.filter((c) => req.user!.isAdmin || c.teacherId === req.user!.uid);
    const created: { student: LmsStudentMember; isWeakCode: boolean; weakReason?: string }[] = [];
    const errors: { rowIndex: number; message: string; fullName?: string; studentCode?: string }[] = [];
    const weakCodes: { rowIndex: number; studentCode: string; reason: string }[] = [];
    const batchCodes = new Set<string>();
    const now = new Date().toISOString();
    let skippedCount = 0;

    rows.forEach((row, idx) => {
      const cleanName = normalizeDisplayName(row.fullName || '');
      if (!cleanName) {
        errors.push({ rowIndex: idx + 1, message: 'Thiếu họ và tên học sinh.' });
        return;
      }

      // Resolve target class from row.className (if provided) or fallbackClass
      let targetClass = fallbackClass;
      if (row.className && row.className.trim()) {
        const cnNorm = row.className.trim().toLowerCase();
        const foundCls = teacherClasses.find((c) => c.name.trim().toLowerCase() === cnNorm);
        if (!foundCls) {
          errors.push({
            rowIndex: idx + 1,
            fullName: cleanName,
            message: `Không tìm thấy lớp "${row.className.trim()}" thuộc quyền quản lý.`,
          });
          return;
        }
        targetClass = foundCls;
      }
      if (!targetClass) {
        errors.push({
          rowIndex: idx + 1,
          fullName: cleanName,
          message: 'Thiếu lớp học đích hợp lệ.',
        });
        return;
      }

      const providedCode = row.studentCode?.trim() ? normalizeStudentCode(row.studentCode) : '';
      if (providedCode) {
        if (providedCode.length < 4) {
          errors.push({
            rowIndex: idx + 1,
            fullName: cleanName,
            studentCode: providedCode,
            message: `Mã học sinh (${providedCode}) quá ngắn (tối thiểu 4 ký tự).`,
          });
          return;
        }
        if (batchCodes.has(providedCode)) {
          skippedCount += 1;
          errors.push({
            rowIndex: idx + 1,
            fullName: cleanName,
            studentCode: providedCode,
            message: `Trùng mã học sinh (${providedCode}) ngay trong danh sách nhập — bỏ qua, không ghi đè.`,
          });
          return;
        }
        if (isStudentCodeTaken(db, providedCode)) {
          skippedCount += 1;
          errors.push({
            rowIndex: idx + 1,
            fullName: cleanName,
            studentCode: providedCode,
            message: `Mã học sinh (${providedCode}) đã tồn tại trên hệ thống — không tự động ghi đè.`,
          });
          return;
        }
      }

      const normCode = providedCode || generateUniqueStudentCode(db, targetClass.grade);
      batchCodes.add(normCode);
      const weakInfo = isWeakOrGuessableCode(normCode);
      if (weakInfo.weak && weakInfo.reason) {
        weakCodes.push({ rowIndex: idx + 1, studentCode: normCode, reason: weakInfo.reason });
      }

      const uid = `stu-uid-${crypto.randomUUID().slice(0, 10)}`;
      const uname = normCode.toLowerCase();
      const profile: AuthUserProfile = {
        uid,
        username: uname,
        email: `${uname}@student.local`,
        displayName: cleanName,
        role: 'student',
        status: 'active',
        authProvider: 'student_code',
        studentCode: normCode,
        classIds: [targetClass.id],
        createdAt: now,
        codeUpdatedAt: now,
      };
      db.users[uid] = {
        profile,
        studentCodeHash: hashPassword(normCode),
        normalizedFullName: normalizeStudentNameForAuth(cleanName),
        codeVersion: 1,
        mustChangePassword: false,
      };
      const student: LmsStudentMember = {
        id: `mem-${uid}`,
        uid,
        studentCode: normCode,
        username: uname,
        fullName: cleanName,
        email: profile.email,
        classId: targetClass.id,
        teacherId: targetClass.teacherId,
        status: 'active',
        hasPassword: false,
        mustChangePassword: false,
        isWeakCode: weakInfo.weak,
        codeUpdatedAt: now,
        completedLabIds: [],
        teacherComment: '',
        createdAt: now,
      };
      db.students.push(student);
      created.push({ student, isWeakCode: weakInfo.weak, weakReason: weakInfo.reason });
    });

    lmsStore.save();
    res.json({
      createdCount: created.length,
      skippedCount,
      errorCount: errors.length,
      created,
      errors,
      weakCodes,
    });
  });

  app.patch('/api/teacher/students/:id', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const stu = db.students.find((s) => s.id === req.params.id);
    if (!stu || (!req.user!.isAdmin && stu.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    const { fullName, studentCode, classId, status, teacherComment } = req.body as Partial<LmsStudentMember>;
    const userRec = db.users[stu.uid];

    if (studentCode !== undefined && studentCode.trim()) {
      const nextCode = normalizeStudentCode(studentCode);
      if (nextCode.length < 4) {
        res.status(400).json({ error: 'Mã học sinh cần tối thiểu 4 ký tự.' });
        return;
      }
      if (nextCode !== normalizeStudentCode(stu.studentCode)) {
        if (isStudentCodeTaken(db, nextCode, stu.uid)) {
          res.status(409).json({ error: `Mã học sinh (${nextCode}) đã được dùng cho học sinh khác.` });
          return;
        }
        const now = new Date().toISOString();
        const weakInfo = isWeakOrGuessableCode(nextCode);
        stu.studentCode = nextCode;
        stu.username = nextCode.toLowerCase();
        stu.isWeakCode = weakInfo.weak;
        stu.codeUpdatedAt = now;
        if (userRec) {
          userRec.profile.studentCode = nextCode;
          userRec.profile.username = nextCode.toLowerCase();
          userRec.profile.codeUpdatedAt = now;
          userRec.studentCodeHash = hashPassword(nextCode);
          userRec.codeVersion = (userRec.codeVersion ?? 1) + 1;
        }
      }
    }

    if (fullName !== undefined) {
      const cleanName = normalizeDisplayName(fullName);
      if (!cleanName) {
        res.status(400).json({ error: 'Họ và tên không được để trống.' });
        return;
      }
      stu.fullName = cleanName;
      if (userRec) {
        userRec.profile.displayName = cleanName;
        userRec.normalizedFullName = normalizeStudentNameForAuth(cleanName);
      }
    }
    if (classId !== undefined) {
      const targetCls = db.classes.find((c) => c.id === classId);
      if (!targetCls || (!req.user!.isAdmin && targetCls.teacherId !== req.user!.uid)) {
        res.status(400).json({ error: 'Lớp đích không hợp lệ hoặc không thuộc quyền quản lý.' });
        return;
      }
      stu.classId = targetCls.id;
      stu.teacherId = targetCls.teacherId;
      if (userRec) userRec.profile.classIds = [targetCls.id];
    }
    if (status !== undefined) {
      const prevStatus = stu.status;
      stu.status = status;
      if (userRec) {
        userRec.profile.status = status;
        if (status === 'locked' && prevStatus !== 'locked') {
          userRec.codeVersion = (userRec.codeVersion ?? 1) + 1;
        }
      }
    }
    if (teacherComment !== undefined) stu.teacherComment = teacherComment;
    lmsStore.save();
    res.json({ student: stu });
  });

  // Safe Student Code Reissue (invalidates old code & sessions, keeps immutable uid & ALL scores/history)
  app.post('/api/teacher/students/:id/reissue-code', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const stu = db.students.find((s) => s.id === req.params.id);
    if (!stu || (!req.user!.isAdmin && stu.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    const { customCode } = req.body as { customCode?: string };
    const cls = db.classes.find((c) => c.id === stu.classId);
    const nextCode = customCode?.trim()
      ? normalizeStudentCode(customCode)
      : generateUniqueStudentCode(db, cls?.grade);

    if (nextCode.length < 4) {
      res.status(400).json({ error: 'Mã học sinh mới cần tối thiểu 4 ký tự.' });
      return;
    }
    if (isStudentCodeTaken(db, nextCode, stu.uid)) {
      res.status(409).json({ error: `Mã học sinh (${nextCode}) đã được sử dụng cho học sinh khác.` });
      return;
    }

    const now = new Date().toISOString();
    const weakInfo = isWeakOrGuessableCode(nextCode);
    const previousCode = stu.studentCode;

    stu.studentCode = nextCode;
    stu.username = nextCode.toLowerCase();
    stu.isWeakCode = weakInfo.weak;
    stu.codeUpdatedAt = now;
    stu.hasPassword = false;
    stu.mustChangePassword = false;

    const userRec = db.users[stu.uid];
    if (userRec) {
      userRec.profile.studentCode = nextCode;
      userRec.profile.username = nextCode.toLowerCase();
      userRec.profile.codeUpdatedAt = now;
      userRec.profile.authProvider = 'student_code';
      userRec.studentCodeHash = hashPassword(nextCode);
      userRec.normalizedFullName = normalizeStudentNameForAuth(stu.fullName);
      userRec.codeVersion = (userRec.codeVersion ?? 1) + 1;
      delete userRec.passwordHash;
    }

    lmsStore.save();
    res.json({
      student: stu,
      previousCode,
      newStudentCode: nextCode,
      isWeakCode: weakInfo.weak,
      weakReason: weakInfo.reason,
    });
  });

  app.post('/api/teacher/students/:id/reset-password', requireTeacher, (_req, res) => {
    res.status(410).json({
      error: 'Tài khoản học sinh không còn dùng mật khẩu. Vui lòng sử dụng chức năng Cấp lại mã học sinh.',
    });
  });

  app.delete('/api/teacher/students/:id', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const idx = db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    const stu = db.students[idx];
    if (!req.user!.isAdmin && stu.teacherId !== req.user!.uid) {
      res.status(403).json({ error: 'Không có quyền xóa học sinh này.' });
      return;
    }
    // Revoke student login immediately while preserving historical records for teacher grading audit
    const userRec = db.users[stu.uid];
    if (userRec) {
      userRec.profile.status = 'locked';
      userRec.codeVersion = (userRec.codeVersion ?? 1) + 1;
      delete userRec.studentCodeHash;
    }
    db.students.splice(idx, 1);
    lmsStore.save();
    res.json({ ok: true });
  });

  // Sync Exam Variants & Private Answer Keys to Authoritative Server
  app.post('/api/teacher/exams/sync', requireTeacher, (req: AuthedRequest, res) => {
    const { variants } = req.body as { variants?: StoredVariantPayload[] };
    if (!Array.isArray(variants)) {
      res.status(400).json({ error: 'Danh sách đề không hợp lệ.' });
      return;
    }
    const db = lmsStore.getState();
    for (const v of variants) {
      if (v && v.examId && Array.isArray(v.questions)) {
        db.variants[v.examId] = v;
      }
    }
    lmsStore.save();
    res.json({ ok: true, count: variants.length });
  });

  // Assignments CRUD & Lifecycle
  app.post('/api/teacher/assignments', requireTeacher, (req: AuthedRequest, res) => {
    const body = req.body as Partial<AssignmentConfig>;
    if (!body.title?.trim() || !body.classIds?.length) {
      res.status(400).json({ error: 'Tên bài giao và danh sách lớp nhận bài là bắt buộc.' });
      return;
    }
    const now = new Date().toISOString();
    const asg: AssignmentConfig = {
      id: `asg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: body.title.trim(),
      description: body.description?.trim() || '',
      activityType: body.activityType || 'test',
      grade: body.grade || 11,
      teacherId: req.user!.uid,
      teacherName: req.user!.displayName,
      classIds: body.classIds,
      targetStudentIds: body.targetStudentIds?.length ? body.targetStudentIds : undefined,
      examId: body.examId,
      examSetId: body.examSetId,
      experimentId: body.experimentId,
      labPrompt: body.labPrompt,
      status: body.status || 'published',
      openAt: body.openAt || now,
      closeAt: body.closeAt || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      durationMinutes: Number(body.durationMinutes) || 45,
      maxAttempts: Number(body.maxAttempts) || 1,
      joinCode: body.joinCode?.trim().toUpperCase(),
      requireJoinCode: Boolean(body.requireJoinCode),
      allowLateSubmission: Boolean(body.allowLateSubmission),
      latePenaltyPercent: Number(body.latePenaltyPercent) || 0,
      distributionMode: body.distributionMode || 'balanced',
      assignedCodesByStudent: body.assignedCodesByStudent || {},
      availableCodes: body.availableCodes?.length ? body.availableCodes : ['101'],
      antiCheatPolicy: body.antiCheatPolicy || 'warn-and-log',
      maxViolationsBeforeAction: Number(body.maxViolationsBeforeAction) || 5,
      scoreRelease: body.scoreRelease || 'immediate',
      answerRelease: body.answerRelease || 'after-close',
      solutionRelease: body.solutionRelease || 'after-close',
      lockedExamSnapshot: false,
      createdAt: now,
      updatedAt: now,
    };

    const db = lmsStore.getState();
    db.assignments.unshift(asg);

    if (asg.status === 'published' || asg.status === 'scheduled') {
      asg.classIds.forEach((cid) => {
        db.notifications.unshift({
          id: `notif-${Date.now()}-${cid}`,
          teacherId: req.user!.uid,
          teacherName: req.user!.displayName,
          recipientUid: `class:${cid}`,
          classId: cid,
          title: `Bài mới: ${asg.title}`,
          message: `Hạn nộp: ${new Date(asg.closeAt).toLocaleString('vi-VN')} · Thời gian: ${asg.durationMinutes} phút.`,
          assignmentId: asg.id,
          createdAt: now,
          readByUids: [],
        });
      });
    }
    lmsStore.save();
    res.json({ assignment: asg });
  });

  app.post('/api/teacher/assignments/:id/lifecycle', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const asg = db.assignments.find((a) => a.id === req.params.id);
    if (!asg || (!req.user!.isAdmin && asg.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy bài giao.' });
      return;
    }
    const { action, newCloseAt } = req.body as {
      action: 'publish' | 'recall' | 'close' | 'reopen' | 'extend';
      newCloseAt?: string;
    };
    if (action === 'publish' || action === 'reopen') asg.status = 'published';
    if (action === 'recall') asg.status = 'recalled';
    if (action === 'close') asg.status = 'closed';
    if (action === 'extend' && newCloseAt) asg.closeAt = newCloseAt;
    asg.updatedAt = new Date().toISOString();
    lmsStore.save();
    res.json({ assignment: asg });
  });

  app.patch('/api/teacher/assignments/:id', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const asg = db.assignments.find((a) => a.id === req.params.id);
    if (!asg || (!req.user!.isAdmin && asg.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy bài giao.' });
      return;
    }
    const body = req.body as Partial<AssignmentConfig>;
    if (body.title !== undefined) asg.title = body.title.trim();
    if (body.description !== undefined) asg.description = body.description.trim();
    if (body.openAt !== undefined) asg.openAt = body.openAt;
    if (body.closeAt !== undefined) asg.closeAt = body.closeAt;
    if (body.durationMinutes !== undefined) asg.durationMinutes = Number(body.durationMinutes) || asg.durationMinutes;
    if (body.maxAttempts !== undefined) asg.maxAttempts = Number(body.maxAttempts) || asg.maxAttempts;
    if (body.allowLateSubmission !== undefined) asg.allowLateSubmission = Boolean(body.allowLateSubmission);
    if (body.antiCheatPolicy !== undefined) asg.antiCheatPolicy = body.antiCheatPolicy;
    if (body.scoreRelease !== undefined) asg.scoreRelease = body.scoreRelease;
    if (body.answerRelease !== undefined) asg.answerRelease = body.answerRelease;
    if (body.solutionRelease !== undefined) asg.solutionRelease = body.solutionRelease;
    if (body.requireJoinCode !== undefined) asg.requireJoinCode = Boolean(body.requireJoinCode);
    if (body.joinCode !== undefined) asg.joinCode = body.joinCode.trim().toUpperCase();
    asg.updatedAt = new Date().toISOString();
    lmsStore.save();
    res.json({ assignment: asg });
  });

  app.delete('/api/teacher/assignments/:id', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const idx = db.assignments.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy bài giao.' });
      return;
    }
    const asg = db.assignments[idx];
    if (!req.user!.isAdmin && asg.teacherId !== req.user!.uid) {
      res.status(403).json({ error: 'Không có quyền xóa bài giao.' });
      return;
    }
    db.assignments.splice(idx, 1);
    lmsStore.save();
    res.json({ ok: true });
  });

  // Real-time Assignment Monitor
  app.get('/api/teacher/assignments/:id/monitor', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const asg = db.assignments.find((a) => a.id === req.params.id);
    if (!asg || (!req.user!.isAdmin && asg.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy bài giao.' });
      return;
    }
    const targetStudents = db.students.filter((s) => {
      if (!asg.classIds.includes(s.classId)) return false;
      if (asg.targetStudentIds?.length) return asg.targetStudentIds.includes(s.uid);
      return true;
    });
    const asgAttempts = db.attempts.filter((a) => a.assignmentId === asg.id);
    const nowMs = Date.now();

    const rows = targetStudents.map((stu) => {
      const stuAtts = asgAttempts.filter((a) => a.studentUid === stu.uid);
      const latest = stuAtts[stuAtts.length - 1];
      const cls = db.classes.find((c) => c.id === stu.classId);
      const answeredCount = latest
        ? Object.keys(latest.answers.mc).length +
          Object.keys(latest.answers.tf).length +
          Object.keys(latest.answers.short).length
        : 0;
      const remainingSec =
        latest && latest.status === 'in_progress'
          ? Math.max(0, Math.floor((new Date(latest.endsAt).getTime() - nowMs) / 1000))
          : 0;
      return {
        student: stu,
        className: cls?.name || stu.classId,
        attempt: latest
          ? { ...latest, studentName: stu.fullName, studentCode: stu.studentCode }
          : null,
        attemptCount: stuAtts.length,
        answeredCount,
        remainingSec,
      };
    });

    res.json({ assignment: asg, rows, serverNow: new Date().toISOString() });
  });

  // Teacher Actions on Attempts: Extend, Allow Retry, Manual Grade / Feedback
  app.post('/api/teacher/attempts/:id/extend', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att || (!req.user!.isAdmin && att.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy lượt làm bài.' });
      return;
    }
    const extraMin = Math.max(1, Number(req.body?.minutes) || 5);
    att.extraMinutes += extraMin;
    att.endsAt = new Date(new Date(att.endsAt).getTime() + extraMin * 60_000).toISOString();
    lmsStore.save();
    res.json({ attempt: att });
  });

  app.post('/api/teacher/attempts/:id/allow-retry', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att || (!req.user!.isAdmin && att.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy lượt làm bài.' });
      return;
    }
    const asg = db.assignments.find((a) => a.id === att.assignmentId);
    if (asg) {
      const stuAttCount = db.attempts.filter(
        (a) => a.assignmentId === asg.id && a.studentUid === att.studentUid
      ).length;
      if (asg.maxAttempts <= stuAttCount) {
        asg.maxAttempts = stuAttCount + 1;
      }
    }
    lmsStore.save();
    res.json({ ok: true, maxAttempts: asg?.maxAttempts });
  });

  app.post('/api/teacher/attempts/:id/grade', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att || (!req.user!.isAdmin && att.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy bài làm.' });
      return;
    }
    const { finalScore, teacherComment, reason } = req.body as {
      finalScore?: number;
      teacherComment?: string;
      reason?: string;
    };
    const prev = att.finalScore ?? att.autoScore ?? 0;
    if (finalScore !== undefined && Number.isFinite(Number(finalScore))) {
      const nextScore = Math.max(0, Math.min(att.maxScore || 10, Number(finalScore)));
      att.scoreHistory.push({
        id: `rev-${Date.now()}`,
        previousScore: prev,
        newScore: nextScore,
        reason: reason?.trim() || 'Giáo viên điều chỉnh điểm / chấm tự luận',
        updatedBy: req.user!.displayName,
        updatedAt: new Date().toISOString(),
      });
      att.manualScore = nextScore;
      att.finalScore = nextScore;
      att.status = 'graded';
    }
    if (teacherComment !== undefined) att.teacherComment = teacherComment;
    lmsStore.save();
    res.json({ attempt: att });
  });

  // Lab Reports Grading
  app.post('/api/teacher/lab-reports/:id/grade', requireTeacher, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const rep = db.labReports.find((r) => r.id === req.params.id);
    if (!rep || (!req.user!.isAdmin && rep.teacherId !== req.user!.uid)) {
      res.status(404).json({ error: 'Không tìm thấy báo cáo thực hành thuộc quyền quản lý.' });
      return;
    }
    const { rubricScores, teacherFeedback } = req.body as {
      rubricScores?: LabReportRecord['rubricScores'];
      teacherFeedback?: string;
    };
    if (rubricScores) {
      rep.rubricScores = rubricScores;
      rep.teacherScore = Number(
        (
          (rubricScores.hypothesis || 0) +
          (rubricScores.dataMeasurement || 0) +
          (rubricScores.graphAnalysis || 0) +
          (rubricScores.conclusion || 0)
        ).toFixed(2)
      );
    }
    if (teacherFeedback !== undefined) rep.teacherFeedback = teacherFeedback;
    rep.status = 'graded';
    rep.gradedAt = new Date().toISOString();
    lmsStore.save();
    res.json({ report: rep });
  });

  app.post('/api/teacher/notifications', requireTeacher, (req: AuthedRequest, res) => {
    const { recipientUid, classId, title, message } = req.body as Partial<TeacherNotification>;
    if (!title?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Tiêu đề và nội dung thông báo không được trống.' });
      return;
    }
    const notif: TeacherNotification = {
      id: `notif-${Date.now()}`,
      teacherId: req.user!.uid,
      teacherName: req.user!.displayName,
      recipientUid: recipientUid || (classId ? `class:${classId}` : 'all'),
      classId,
      title: title.trim(),
      message: message.trim(),
      createdAt: new Date().toISOString(),
      readByUids: [],
    };
    lmsStore.getState().notifications.unshift(notif);
    lmsStore.save();
    res.json({ notification: notif });
  });

  // =========================================================================
  // STUDENT DASHBOARD, EXAM ROOM, ANTI-CHEAT, AUTO-GRADING & LAB REPORTS
  // =========================================================================
  app.get('/api/student/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const uid = req.user!.uid;
    const myMemberships = db.students.filter((s) => s.uid === uid);
    const myClassIds = Array.from(new Set([...req.user!.classIds, ...myMemberships.map((m) => m.classId)]));
    const classes = db.classes.filter((c) => myClassIds.includes(c.id));

    const assignments = db.assignments.filter((a) => {
      if (a.status === 'draft' || a.status === 'recalled') return false;
      const inClass = a.classIds.some((cid) => myClassIds.includes(cid));
      if (!inClass) return false;
      if (a.targetStudentIds?.length) return a.targetStudentIds.includes(uid);
      return true;
    });

    const attempts = db.attempts
      .filter((att) => att.studentUid === uid)
      .map((att) => {
        const projected = {
          ...att,
          ...projectStudentIdentity(db, att.studentUid, att.studentName, att.studentCode),
        };
        const asg = db.assignments.find((a) => a.id === att.assignmentId);
        const policy = checkCanReviewAttempt(projected, asg, false);
        if (!policy.canSeeScore && projected.status !== 'in_progress') {
          return { ...projected, autoScore: undefined, finalScore: undefined, manualScore: undefined };
        }
        return projected;
      });

    const labReports = db.labReports
      .filter((r) => r.studentUid === uid)
      .map((r) => ({
        ...r,
        ...projectStudentIdentity(db, r.studentUid, r.studentName, r.studentCode),
      }));
    const notifications = db.notifications.filter(
      (n) =>
        n.recipientUid === uid ||
        n.recipientUid === 'all' ||
        (n.classId && myClassIds.includes(n.classId))
    );

    const teacherNames = Array.from(
      new Set(classes.map((c) => c.teacherName).filter(Boolean))
    );

    res.json({
      classes,
      teacherNames,
      assignments,
      attempts,
      labReports,
      notifications,
      serverNow: new Date().toISOString(),
    });
  });

  app.post('/api/student/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const notif = db.notifications.find((n) => n.id === req.params.id);
    if (!notif) {
      res.status(404).json({ error: 'Không tìm thấy thông báo.' });
      return;
    }
    if (!notif.readByUids.includes(req.user!.uid)) {
      notif.readByUids.push(req.user!.uid);
      lmsStore.save();
    }
    res.json({ notification: notif });
  });

  // Self-joining classes by class code is disabled; teachers assign students to classes.
  app.post('/api/student/join-class', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'Lớp học do giáo viên phân công trực tiếp. Vui lòng liên hệ giáo viên nếu bạn chưa thấy lớp của mình.',
    });
  });

  // Start or Resume Attempt (Strict class membership check, immutable exam code, server-time countdown, NO answer keys leaked)
  app.post('/api/attempts/start', requireAuth, (req: AuthedRequest, res) => {
    const { assignmentId, joinCode } = req.body as { assignmentId?: string; joinCode?: string };
    const db = lmsStore.getState();
    const uid = req.user!.uid;
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (!asg || asg.status === 'draft' || asg.status === 'recalled') {
      res.status(404).json({ error: 'Bài thi hoặc bài tập không khả dụng.' });
      return;
    }

    const isPrivileged =
      (req.user!.role === 'teacher' || req.user!.role === 'admin') && req.user!.status === 'active';
    if (!isPrivileged) {
      const myMemberships = db.students.filter((s) => s.uid === uid && s.status !== 'locked');
      const myClassIds = new Set([...req.user!.classIds, ...myMemberships.map((m) => m.classId)]);
      const inAssignedClass = asg.classIds.some((cid) => myClassIds.has(cid));
      const inTargets = !asg.targetStudentIds?.length || asg.targetStudentIds.includes(uid);
      if (!inAssignedClass || !inTargets) {
        res.status(403).json({
          error: 'Bài kiểm tra này không thuộc lớp hoặc danh sách học sinh được giao của bạn.',
        });
        return;
      }
    }

    const myAttempts = db.attempts.filter((a) => a.assignmentId === asg.id && a.studentUid === uid);
    // 1. Resume existing in_progress attempt with exact same code and server endsAt
    const active = myAttempts.find((a) => a.status === 'in_progress');
    if (active) {
      const variant = resolveExamVariantForAssignment(asg, active.assignedExamCode);
      if (!variant) {
        res.status(404).json({ error: 'Không tìm thấy nội dung đề thi trên máy chủ.' });
        return;
      }
      active.events.push({
        id: `ev-${Date.now()}`,
        type: 'reload',
        timestamp: new Date().toISOString(),
        detail: 'Khôi phục phiên làm bài',
      });
      lmsStore.save();
      res.json(stripAnswerKeysForStudent(variant, asg, active, new Date().toISOString()));
      return;
    }

    // 2. Validate open/close schedule & joinCode & attempt limit
    const nowMs = Date.now();
    if (asg.status === 'closed') {
      res.status(403).json({ error: 'Kỳ kiểm tra đã đóng.' });
      return;
    }
    if (asg.openAt && nowMs < new Date(asg.openAt).getTime()) {
      res.status(403).json({ error: 'Chưa đến giờ mở đề.' });
      return;
    }
    if (asg.closeAt && nowMs > new Date(asg.closeAt).getTime() && !asg.allowLateSubmission) {
      res.status(403).json({ error: 'Đã quá hạn làm bài.' });
      return;
    }
    if (myAttempts.length >= asg.maxAttempts) {
      res.status(403).json({ error: `Bạn đã sử dụng hết ${asg.maxAttempts} lượt làm bài cho phép.` });
      return;
    }
    if (asg.requireJoinCode && asg.joinCode && (joinCode || '').trim().toUpperCase() !== asg.joinCode.toUpperCase()) {
      res.status(403).json({ error: 'Mã vào phòng thi không chính xác.' });
      return;
    }

    // 3. Assign immutable examCode
    const allAsgAttempts = db.attempts.filter((a) => a.assignmentId === asg.id);
    const chosenCode = assignExamCodeForStudent(asg, allAsgAttempts, uid);
    const variant = resolveExamVariantForAssignment(asg, chosenCode);
    if (!variant) {
      res.status(404).json({ error: 'Chưa có đề thi cho nhiệm vụ này.' });
      return;
    }

    const stuMember = db.students.find((s) => s.uid === uid && asg.classIds.includes(s.classId));
    const startedAt = new Date(nowMs).toISOString();
    const durationMs = (asg.durationMinutes || variant.durationMinutes || 45) * 60_000;
    const endsAt = new Date(nowMs + durationMs).toISOString();

    const newAttempt: ExamAttemptRecord = {
      id: `att-${Date.now()}-${crypto.randomInt(100, 999)}`,
      assignmentId: asg.id,
      assignmentTitle: asg.title,
      activityType: asg.activityType,
      grade: asg.grade,
      studentUid: uid,
      studentCode: stuMember?.studentCode || req.user!.studentCode || 'HS',
      studentName: req.user!.displayName,
      classId: stuMember?.classId || asg.classIds[0] || '',
      teacherId: asg.teacherId,
      assignedExamId: variant.examId,
      assignedExamCode: variant.examCode || chosenCode,
      attemptNumber: myAttempts.length + 1,
      status: 'in_progress',
      startedAt,
      endsAt,
      extraMinutes: 0,
      answers: { mc: {}, tf: {}, short: {}, flaggedIds: [] },
      violationCount: 0,
      focusLossCount: 0,
      networkDropCount: 0,
      multiTabCount: 0,
      events: [],
      maxScore: variant.totalScore || 10,
      scoreHistory: [],
    };

    asg.lockedExamSnapshot = true;
    db.attempts.push(newAttempt);
    lmsStore.save();

    res.json(stripAnswerKeysForStudent(variant, asg, newAttempt, startedAt));
  });

  app.post('/api/attempts/:id/autosave', requireAuth, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att || att.studentUid !== req.user!.uid) {
      res.status(404).json({ error: 'Không tìm thấy phiên làm bài.' });
      return;
    }
    if (att.status !== 'in_progress') {
      res.status(409).json({ error: 'Bài làm đã được nộp, không thể chỉnh sửa.' });
      return;
    }
    const { answers } = req.body as { answers?: ExamAttemptRecord['answers'] };
    if (answers) {
      att.answers = {
        mc: answers.mc || {},
        tf: answers.tf || {},
        short: answers.short || {},
        flaggedIds: Array.isArray(answers.flaggedIds) ? answers.flaggedIds : [],
      };
      att.lastSavedAt = new Date().toISOString();
      lmsStore.save();
    }
    res.json({ ok: true, lastSavedAt: att.lastSavedAt, endsAt: att.endsAt, serverNow: new Date().toISOString() });
  });

  app.post('/api/attempts/:id/events', requireAuth, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att || att.studentUid !== req.user!.uid || att.status !== 'in_progress') {
      res.status(404).json({ ok: false });
      return;
    }
    const { type, detail } = req.body as { type?: AntiCheatEventType; detail?: string };
    if (!type) {
      res.status(400).json({ error: 'Thiếu loại sự kiện.' });
      return;
    }
    const ev: AntiCheatEventLog = {
      id: `ev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type,
      timestamp: new Date().toISOString(),
      detail,
    };
    att.events.push(ev);

    if (type === 'network_offline') {
      att.networkDropCount += 1;
    } else if (type === 'tab_blur' || type === 'fullscreen_exit') {
      att.focusLossCount += 1;
      att.violationCount += 1;
    } else if (type === 'multi_tab') {
      att.multiTabCount += 1;
      att.violationCount += 1;
    } else if (type === 'copy_attempt' || type === 'paste_attempt') {
      att.violationCount += 1;
    }

    const asg = db.assignments.find((a) => a.id === att.assignmentId);
    let autoSubmitted = false;
    if (
      asg &&
      asg.antiCheatPolicy === 'auto-submit-limit' &&
      att.violationCount >= (asg.maxViolationsBeforeAction || 5)
    ) {
      const variant = resolveExamVariantForAssignment(asg, att.assignedExamCode);
      if (variant) {
        const graded = gradeStudentAttempt(variant, att.answers);
        att.autoScore = graded.score;
        att.finalScore = graded.score;
        att.maxScore = graded.maxScore;
        att.correctCount = graded.correctCount;
        att.totalQuestions = graded.totalQuestions;
        att.topicBreakdown = graded.topicBreakdown;
      }
      att.status = 'auto_submitted';
      att.submittedAt = new Date().toISOString();
      autoSubmitted = true;
    } else if (
      asg &&
      asg.antiCheatPolicy === 'flag-for-review' &&
      att.violationCount >= (asg.maxViolationsBeforeAction || 3)
    ) {
      // Mark flagged note while keeping in_progress until submission or teacher check
      ev.detail = `${ev.detail || ''} [Đánh dấu cần kiểm tra]`.trim();
    }

    lmsStore.save();
    res.json({
      ok: true,
      violationCount: att.violationCount,
      focusLossCount: att.focusLossCount,
      networkDropCount: att.networkDropCount,
      autoSubmitted,
    });
  });

  app.post('/api/attempts/:id/submit', requireAuth, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att || att.studentUid !== req.user!.uid) {
      res.status(404).json({ error: 'Không tìm thấy bài làm.' });
      return;
    }
    if (att.status !== 'in_progress') {
      res.json({ attempt: att, alreadySubmitted: true });
      return;
    }
    const { answers, autoExpired } = req.body as {
      answers?: ExamAttemptRecord['answers'];
      autoExpired?: boolean;
    };
    if (answers) {
      att.answers = {
        mc: answers.mc || {},
        tf: answers.tf || {},
        short: answers.short || {},
        flaggedIds: Array.isArray(answers.flaggedIds) ? answers.flaggedIds : [],
      };
    }

    const asg = db.assignments.find((a) => a.id === att.assignmentId);
    const variant = asg ? resolveExamVariantForAssignment(asg, att.assignedExamCode) : db.variants[att.assignedExamId];

    if (variant) {
      const graded = gradeStudentAttempt(variant, att.answers);
      att.autoScore = graded.score;
      att.finalScore = graded.score;
      att.maxScore = graded.maxScore;
      att.correctCount = graded.correctCount;
      att.totalQuestions = graded.totalQuestions;
      att.topicBreakdown = graded.topicBreakdown;
    }
    att.status = autoExpired ? 'auto_submitted' : 'submitted';
    att.submittedAt = new Date().toISOString();
    lmsStore.save();

    const policy = checkCanReviewAttempt(att, asg, false);
    res.json({
      attempt: policy.canSeeScore
        ? att
        : { ...att, autoScore: undefined, finalScore: undefined, manualScore: undefined },
      policy,
    });
  });

  app.get('/api/attempts/:id/review', requireAuth, (req: AuthedRequest, res) => {
    const db = lmsStore.getState();
    const att = db.attempts.find((a) => a.id === req.params.id);
    if (!att) {
      res.status(404).json({ error: 'Không tìm thấy bài làm.' });
      return;
    }
    const isTeacher =
      (req.user!.role === 'teacher' || req.user!.role === 'admin') &&
      req.user!.status === 'active' &&
      (req.user!.isAdmin || att.teacherId === req.user!.uid);
    if (!isTeacher && att.studentUid !== req.user!.uid) {
      res.status(403).json({ error: 'Không có quyền xem bài làm này.' });
      return;
    }

    const asg = db.assignments.find((a) => a.id === att.assignmentId);
    const policy = checkCanReviewAttempt(att, asg, isTeacher);
    const variant = asg ? resolveExamVariantForAssignment(asg, att.assignedExamCode) : db.variants[att.assignedExamId];

    const reviewQuestions = (variant?.questions || []).map((q) => {
      if (policy.canSeeAnswers && policy.canSeeSolutions) return q;
      const cloned = { ...q };
      if (!policy.canSeeAnswers) {
        delete cloned.correctIndex;
        delete cloned.trueFalseAnswers;
        delete cloned.shortAnswer;
      }
      if (!policy.canSeeSolutions) {
        cloned.solution = '';
        delete cloned.trueFalseSolutions;
      }
      return cloned;
    });

    res.json({
      attempt: policy.canSeeScore
        ? att
        : { ...att, autoScore: undefined, finalScore: undefined, manualScore: undefined },
      policy,
      questions: reviewQuestions,
      questionScores: variant?.questionScores || {},
    });
  });

  // Lab Reports Submission (Student) — Idempotent via clientMutationId for safe offline re-sync
  app.post('/api/lab-reports', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Partial<LabReportRecord> & { clientMutationId?: string };
    if (!body.experimentId || !body.conclusion?.trim()) {
      res.status(400).json({ error: 'Vui lòng nhập kết luận thí nghiệm của riêng bạn trước khi nộp.' });
      return;
    }
    const db = lmsStore.getState();
    const uid = req.user!.uid;
    const stuMember = db.students.find((s) => s.uid === uid);
    const asg = body.assignmentId ? db.assignments.find((a) => a.id === body.assignmentId) : undefined;

    if (asg && req.user!.role === 'student') {
      const myClassIds = new Set([...req.user!.classIds, ...(stuMember ? [stuMember.classId] : [])]);
      if (!asg.classIds.some((cid) => myClassIds.has(cid))) {
        res.status(403).json({ error: 'Bài thực hành này không thuộc lớp của bạn.' });
        return;
      }
    }

    const mutationId = body.clientMutationId?.trim();
    if (mutationId) {
      const marker = `[offline:${mutationId}]`;
      const existing = db.labReports.find(
        (r) =>
          r.studentUid === uid &&
          ((r as LabReportRecord & { clientMutationId?: string }).clientMutationId === mutationId ||
            (r.analysisAnswer && r.analysisAnswer.includes(marker)) ||
            (r.conclusion && r.conclusion.includes(marker)))
      );
      if (existing) {
        res.json({ report: existing, deduplicated: true });
        return;
      }
    }

    const liveId = projectStudentIdentity(db, uid, req.user!.displayName, req.user!.studentCode || 'HS');
    const report: LabReportRecord & { clientMutationId?: string } = {
      id: `lab-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      assignmentId: body.assignmentId,
      studentUid: uid,
      studentCode: liveId.studentCode,
      studentName: liveId.studentName,
      classId: stuMember?.classId || req.user!.classIds[0] || '',
      teacherId: asg?.teacherId || stuMember?.teacherId || MASTER_TEACHER_UID,
      grade: (body.grade as 10 | 11 | 12) || 11,
      lessonTitle: body.lessonTitle || '',
      experimentId: body.experimentId,
      experimentCode: body.experimentCode || '',
      experimentTitle: body.experimentTitle || '',
      goal: body.goal || '',
      hypothesis: body.hypothesis || '',
      params: body.params || {},
      trials: Array.isArray(body.trials) ? body.trials : [],
      analysisAnswer: body.analysisAnswer || '',
      conclusion: body.conclusion.trim(),
      status: 'submitted',
      submittedAt: new Date().toISOString(),
      ...(mutationId ? { clientMutationId: mutationId } : {}),
    };
    db.labReports.unshift(report);
    if (stuMember && !stuMember.completedLabIds.includes(report.experimentId)) {
      stuMember.completedLabIds.push(report.experimentId);
    }
    lmsStore.save();
    res.json({ report });
  });

  // Mount Vite dev middleware in dev mode or static build in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const noStoreFiles = new Set(['/sw.js', '/registerSW.js', '/version.json', '/manifest.webmanifest', '/index.html']);
    app.use((req, res, next) => {
      if (noStoreFiles.has(req.path)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        if (req.path === '/sw.js') {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Service-Worker-Allowed', '/');
        } else if (req.path === '/manifest.webmanifest') {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      } else if (req.path.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
      next();
    });
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/assets/') || req.path.endsWith('.js') || req.path.endsWith('.css')) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PHYSICS LAB SMART 2026 server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
