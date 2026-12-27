import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  auth,
  linkEmailPasswordToCurrentFirebaseUser,
  linkGoogleToCurrentFirebaseUser,
  signInWithEmailFirebase,
  signInWithGoogleFirebase,
  signOutFirebase,
} from '../../firebase';
import { trySyncAuthProfileToFirestore } from '../../services/firestoreService';
import { lmsApi } from '../../services/lmsApi';
import { AuthUserProfile, LmsClass, TeacherApprovalRequest } from '../../types/lms';

interface AuthPortalsProps {
  currentUser: AuthUserProfile | null;
  mustChangePassword?: boolean;
  onAuthenticated: (user: AuthUserProfile, mustChangePassword?: boolean) => void;
  onLoggedOut: () => void;
}

export const AuthPortals: React.FC<AuthPortalsProps> = ({
  currentUser,
  mustChangePassword,
  onAuthenticated,
  onLoggedOut,
}) => {
  // Student login ONLY: Full Name + Teacher-issued Student Code
  const [studentFullName, setStudentFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [studentBusy, setStudentBusy] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);

  // Teacher login: Email/Username + Password (+ Google Sign-In)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [teacherBusy, setTeacherBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [teacherError, setTeacherError] = useState<string | null>(null);

  const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
  const anyTeacherBusy = teacherBusy || googleBusy;

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentError(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStudentError(
        'Đang ngoại tuyến — Đăng nhập học sinh cần kết nối Internet.'
      );
      return;
    }
    if (!studentFullName.trim() || !studentCode.trim()) {
      setStudentError('Vui lòng nhập đầy đủ họ và tên cùng mã học sinh.');
      return;
    }
    setStudentBusy(true);
    try {
      const res = await lmsApi.studentLogin(studentFullName, studentCode);
      onAuthenticated(res.user, false);
    } catch (err: unknown) {
      setStudentError(
        err instanceof Error
          ? err.message
          : 'Thông tin đăng nhập chưa chính xác. Vui lòng kiểm tra lại hoặc liên hệ giáo viên.'
      );
    } finally {
      setStudentBusy(false);
    }
  };

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherError(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setTeacherError(
        'Đang ngoại tuyến — Đăng nhập giáo viên cần kết nối Internet.'
      );
      return;
    }
    const idTrim = identifier.trim();
    if (!idTrim || !password) {
      setTeacherError('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
      return;
    }
    setTeacherBusy(true);
    try {
      let res;
      if (idTrim.includes('@')) {
        try {
          const fb = await signInWithEmailFirebase(idTrim, password);
          res = await lmsApi.loginFirebaseTeacher({ idToken: fb.idToken });
        } catch (fbErr: unknown) {
          const fbCode =
            typeof fbErr === 'object' && fbErr !== null && 'code' in fbErr
              ? String((fbErr as { code?: unknown }).code || '')
              : '';
          if (
            fbCode === 'auth/user-not-found' ||
            fbCode === 'auth/invalid-credential' ||
            fbCode === 'auth/wrong-password' ||
            fbCode === 'auth/operation-not-allowed'
          ) {
            res = await lmsApi.login(idTrim, password);
          } else {
            throw fbErr;
          }
        }
      } else {
        res = await lmsApi.login(idTrim, password);
      }

      if (res.user.role !== 'teacher' && res.user.role !== 'admin') {
        await signOutFirebase();
        await lmsApi.logout();
        setTeacherError('Tài khoản này không có quyền truy cập Góc Giáo viên.');
        return;
      }
      void trySyncAuthProfileToFirestore(res.user);
      onAuthenticated(res.user, res.mustChangePassword);
    } catch (err: unknown) {
      setTeacherError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setTeacherBusy(false);
    }
  };

  const handleGoogleTeacherSignIn = async () => {
    setTeacherError(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setTeacherError('Đang ngoại tuyến — Đăng nhập Google cần kết nối Internet.');
      return;
    }
    setGoogleBusy(true);
    try {
      const fb = await signInWithGoogleFirebase();
      const res = await lmsApi.loginGoogleTeacher(fb.idToken);
      void trySyncAuthProfileToFirestore(res.user);
      onAuthenticated(res.user, false);
    } catch (err: unknown) {
      setTeacherError(err instanceof Error ? err.message : 'Xác thực Google chưa hoàn tất.');
    } finally {
      setGoogleBusy(false);
    }
  };

  if (currentUser) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
            {currentUser.role === 'student' ? (
              <GraduationCap className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-700">
              {currentUser.role === 'student'
                ? `Học sinh · ${currentUser.studentCode || currentUser.username}`
                : currentUser.isAdmin
                ? 'Giáo viên Quản trị · Master Account'
                : 'Giáo viên đã xác thực'}
            </div>
            <div className="text-base font-bold text-slate-900 truncate">
              {currentUser.displayName}
            </div>
            {currentUser.role !== 'student' && (
              <div className="text-xs text-slate-500 truncate">{currentUser.email}</div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mustChangePassword && currentUser.role !== 'student' && (
            <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              Khuyến nghị đổi mật khẩu tạm thời ở mục Tài khoản
            </span>
          )}
          <button
            onClick={async () => {
              await signOutFirebase();
              await lmsApi.logout();
              onLoggedOut();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" /> Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby="login-portal-heading" className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="login-portal-heading"
          className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5"
        >
          <ShieldCheck className="w-6 h-6 text-sky-600 shrink-0" />
          Cổng đăng nhập hệ thống
        </h2>
        {isOfflineNow && (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
            <WifiOff className="w-4 h-4 shrink-0" />
            Đang ngoại tuyến · Cần Internet để đăng nhập
          </span>
        )}
      </div>

      {/* 2 balanced login cards: Student (left / first on mobile), Teacher (right) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Khung bên trái – GÓC HỌC SINH */}
        <article className="bg-white border border-indigo-200 border-t-4 border-t-indigo-600 rounded-2xl p-6 shadow-sm flex flex-col h-full">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold tracking-wide text-indigo-700 uppercase">
                GÓC HỌC SINH
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-600">
                Sử dụng tài khoản do giáo viên cấp.
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          {studentError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
            >
              {studentError}
            </div>
          )}

          <form onSubmit={handleStudentLogin} className="flex-1 flex flex-col gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="student-full-name"
                className="block text-sm font-semibold text-slate-700"
              >
                Họ và tên học sinh
              </label>
              <input
                id="student-full-name"
                name="studentFullName"
                type="text"
                required
                autoComplete="name"
                value={studentFullName}
                onChange={(e) => setStudentFullName(e.target.value)}
                placeholder="Nhập họ và tên đầy đủ"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="student-code"
                className="block text-sm font-semibold text-slate-700"
              >
                Mã học sinh
              </label>
              <input
                id="student-code"
                name="studentCode"
                type="text"
                required
                autoComplete="off"
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value)}
                placeholder="Ví dụ: HS1101"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-[15px] font-mono uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-500"
              />
            </div>

            <div className="mt-auto pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={studentBusy}
                className="w-full h-11 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                {studentBusy ? 'Đang kiểm tra...' : 'Đăng nhập học sinh'}
              </button>

              <p className="text-sm text-slate-500 text-center min-h-[44px] flex items-center justify-center">
                Liên hệ giáo viên nếu quên mã học sinh.
              </p>
            </div>
          </form>
        </article>

        {/* Khung bên phải – GÓC GIÁO VIÊN */}
        <article className="bg-white border border-sky-200 border-t-4 border-t-sky-600 rounded-2xl p-6 shadow-sm flex flex-col h-full">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold tracking-wide text-sky-700 uppercase">
                GÓC GIÁO VIÊN
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-600">
                Giảng dạy, quản lý lớp, ra đề và chấm điểm.
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>

          {teacherError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
            >
              {teacherError}
            </div>
          )}

          <form onSubmit={handleTeacherLogin} className="flex-1 flex flex-col gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="teacher-identifier"
                className="block text-sm font-semibold text-slate-700"
              >
                Email hoặc tên đăng nhập
              </label>
              <input
                id="teacher-identifier"
                name="teacherIdentifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Nhập email hoặc tên đăng nhập"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-100 focus:border-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="teacher-password"
                className="block text-sm font-semibold text-slate-700"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="teacher-password"
                  name="teacherPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 bg-white text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-100 focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-0 top-0 h-11 w-11 inline-flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-r-lg focus:outline-none focus:ring-2 focus:ring-sky-200"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="mt-auto pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={anyTeacherBusy}
                className="w-full h-11 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                {teacherBusy ? 'Đang xác thực...' : 'Đăng nhập giáo viên'}
              </button>

              <button
                type="button"
                disabled={anyTeacherBusy}
                onClick={handleGoogleTeacherSignIn}
                className="w-full h-11 px-4 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-60 text-sky-800 text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {googleBusy ? 'Đang kết nối Google...' : 'Đăng nhập bằng Google'}
              </button>
            </div>
          </form>
        </article>
      </div>
    </section>
  );
};

interface AccountCenterProps {
  currentUser: AuthUserProfile;
  approvals: TeacherApprovalRequest[];
  studentClasses?: LmsClass[];
  onRefreshBootstrap: () => void;
  onLoggedOut: () => void;
}

export const AccountCenterPanel: React.FC<AccountCenterProps> = ({
  currentUser,
  approvals,
  studentClasses = [],
  onRefreshBootstrap,
  onLoggedOut,
}) => {
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const isStudent = currentUser.role === 'student';

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (newPass.length < 6) {
      setMsg({ type: 'err', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (newPass !== confirmPass) {
      setMsg({ type: 'err', text: 'Xác nhận mật khẩu không khớp.' });
      return;
    }
    setBusy(true);
    try {
      const res = await lmsApi.changePassword(currPass, newPass);
      setMsg({ type: 'ok', text: res.message });
      setCurrPass('');
      setNewPass('');
      setConfirmPass('');
    } catch (err: unknown) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDecideApproval = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await lmsApi.decideApproval(id, decision);
      onRefreshBootstrap();
    } catch (err: unknown) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Không thể xử lý yêu cầu.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-sky-700 uppercase tracking-wider">
            {isStudent
              ? 'Góc Học sinh · Thông tin tài khoản'
              : currentUser.isAdmin
              ? 'Góc Giáo viên · Quản trị Hệ thống'
              : 'Góc Giáo viên · Tài khoản cá nhân'}
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-1">{currentUser.displayName}</h1>
          <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {isStudent ? (
              <>
                <span>
                  Mã học sinh:{' '}
                  <strong className="font-mono text-indigo-700">
                    {currentUser.studentCode || currentUser.username}
                  </strong>
                </span>
                <span>
                  Lớp đang học:{' '}
                  <strong>
                    {studentClasses.length > 0
                      ? studentClasses.map((c) => c.name).join(', ')
                      : 'Chưa được phân lớp'}
                  </strong>
                </span>
                <span>
                  Giáo viên phụ trách:{' '}
                  <strong>
                    {studentClasses.length > 0
                      ? Array.from(new Set(studentClasses.map((c) => c.teacherName).filter(Boolean))).join(', ')
                      : 'Đang cập nhật'}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  Tên đăng nhập: <strong className="font-mono">{currentUser.username}</strong>
                </span>
                <span>
                  Email: <strong>{currentUser.email}</strong>
                </span>
              </>
            )}
          </div>
        </div>
        <button
          onClick={async () => {
            await signOutFirebase();
            await lmsApi.logout();
            onLoggedOut();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
        >
          <LogOut className="w-4 h-4" /> Đăng xuất
        </button>
      </div>

      {isStudent ? (
        <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-4 text-xs text-indigo-950 space-y-1">
          <div className="font-bold">Tài khoản học sinh do giáo viên quản lý</div>
          <p>
            Bạn đăng nhập bằng <strong>Họ và tên</strong> cùng <strong>Mã học sinh</strong>, không cần mật khẩu hay email. Nếu cần đổi tên hiển thị, chuyển lớp hoặc cấp lại mã học sinh, vui lòng liên hệ giáo viên phụ trách.
          </p>
        </div>
      ) : (
        <>
          {/* Password Change Section (Teachers only) */}
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-600" />
              Đổi mật khẩu đăng nhập nội bộ
            </h2>
            {msg && (
              <div
                className={`p-3 rounded-lg text-xs font-medium border ${
                  msg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {msg.text}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Mật khẩu hiện tại {currentUser.authProvider === 'google' ? '(nếu đã đặt)' : '*'}
                </label>
                <input
                  type="password"
                  required={currentUser.authProvider === 'internal'}
                  value={currPass}
                  onChange={(e) => setCurrPass(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Mật khẩu mới *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Xác nhận mật khẩu *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busy ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </div>
          </form>

          {/* Firebase Account Linking Section (Teachers only) */}
          {auth.currentUser && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-600" />
                Liên kết phương thức đăng nhập Firebase (đã xác minh sở hữu)
              </h2>
              <p className="text-xs text-slate-600">
                Phương thức hiện liên kết:{' '}
                <strong>
                  {auth.currentUser.providerData.map((p) => p.providerId).join(', ') || 'Firebase'}
                </strong>
              </p>
              <div className="flex flex-wrap gap-2">
                {!auth.currentUser.providerData.some((p) => p.providerId === 'google.com') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setMsg(null);
                      setBusy(true);
                      try {
                        await linkGoogleToCurrentFirebaseUser();
                        setMsg({ type: 'ok', text: 'Đã liên kết tài khoản Google thành công.' });
                      } catch (err: unknown) {
                        setMsg({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Không thể liên kết Google.',
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-semibold"
                  >
                    Liên kết thêm Google Sign-In
                  </button>
                )}
                {!auth.currentUser.providerData.some((p) => p.providerId === 'password') &&
                  currentUser.email && (
                    <button
                      type="button"
                      disabled={busy || newPass.length < 6}
                      onClick={async () => {
                        setMsg(null);
                        setBusy(true);
                        try {
                          await linkEmailPasswordToCurrentFirebaseUser(currentUser.email, newPass);
                          setMsg({
                            type: 'ok',
                            text: 'Đã liên kết đăng nhập Email & Mật khẩu cho tài khoản Firebase.',
                          });
                        } catch (err: unknown) {
                          setMsg({
                            type: 'err',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Không thể liên kết Email/Mật khẩu.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      title="Nhập mật khẩu mới ở ô phía trên (>= 6 ký tự) rồi nhấn để liên kết"
                      className="px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 text-xs font-semibold"
                    >
                      Liên kết Email & Mật khẩu (dùng mật khẩu mới ở trên)
                    </button>
                  )}
              </div>
            </div>
          )}

          {/* Admin Approval Queue */}
          {currentUser.isAdmin && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                Phê duyệt Tài khoản Giáo viên mới ({approvals.filter((a) => a.status === 'pending').length} chờ duyệt)
              </h2>
              {approvals.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có yêu cầu đăng ký quyền Giáo viên nào.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {approvals.map((ap) => (
                    <div key={ap.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{ap.displayName}</div>
                        <div className="text-xs text-slate-600">
                          {ap.email} · {ap.schoolOrNote || 'Yêu cầu quyền Giáo viên'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Gửi lúc: {new Date(ap.requestedAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {ap.status === 'pending' ? (
                          <>
                            <button
                              onClick={() => handleDecideApproval(ap.id, 'approved')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Phê duyệt
                            </button>
                            <button
                              onClick={() => handleDecideApproval(ap.id, 'rejected')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Từ chối
                            </button>
                          </>
                        ) : (
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                              ap.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {ap.status === 'approved' ? 'Đã phê duyệt' : 'Đã từ chối'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
