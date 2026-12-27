import React, { useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  auth,
  linkEmailPasswordToCurrentFirebaseUser,
  linkGoogleToCurrentFirebaseUser,
  registerWithEmailFirebase,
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
  compact?: boolean;
}

export const AuthPortals: React.FC<AuthPortalsProps> = ({
  currentUser,
  mustChangePassword,
  onAuthenticated,
  onLoggedOut,
  compact = false,
}) => {
  const [selectedPortal, setSelectedPortal] = useState<'student' | 'teacher'>('student');
  const [teacherMode, setTeacherMode] = useState<'login' | 'register'>('login');

  // Student login ONLY: Full Name + Teacher-issued Student Code
  const [studentFullName, setStudentFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');

  // Teacher login / pending registration
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regSchoolNote, setRegSchoolNote] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg(
        'Đang ngoại tuyến — Đăng nhập học sinh cần kết nối Internet. Các Phòng Lab 2D/3D và học liệu đã tải vẫn sử dụng bình thường.'
      );
      return;
    }
    if (!studentFullName.trim() || !studentCode.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ họ và tên cùng mã học sinh.');
      return;
    }
    setBusy(true);
    try {
      const res = await lmsApi.studentLogin(studentFullName, studentCode);
      onAuthenticated(res.user, false);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Thông tin đăng nhập chưa chính xác. Vui lòng kiểm tra lại hoặc liên hệ giáo viên.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg(
        'Đang ngoại tuyến — Đăng nhập giáo viên cần Internet. Các Phòng Lab 2D/3D và học liệu đã tải vẫn sử dụng bình thường.'
      );
      return;
    }
    setBusy(true);
    const idTrim = identifier.trim();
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
        setErrorMsg(
          'Tài khoản này không có quyền truy cập Cổng Giáo viên.'
        );
        return;
      }
      void trySyncAuthProfileToFirestore(res.user);
      onAuthenticated(res.user, res.mustChangePassword);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleTeacherRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('Đang ngoại tuyến — Không thể gửi đăng ký giáo viên khi chưa có Internet.');
      return;
    }
    setBusy(true);
    const cleanEmail = regEmail.trim();
    try {
      let res;
      if (cleanEmail) {
        const fb = await registerWithEmailFirebase(cleanEmail, regPassword, regName.trim());
        res = await lmsApi.loginFirebaseTeacher({
          idToken: fb.idToken,
          displayName: regName.trim(),
          username: regUsername.trim(),
          schoolOrNote: regSchoolNote.trim(),
          isRegistration: true,
        });
      } else {
        res = await lmsApi.registerTeacher({
          displayName: regName.trim(),
          username: regUsername.trim(),
          email: '',
          password: regPassword,
          schoolOrNote: regSchoolNote.trim(),
        });
      }

      if (res.pendingApproval) {
        await signOutFirebase();
        setInfoMsg(
          res.message ||
            'Đã gửi yêu cầu tài khoản Giáo viên. Quản trị viên sẽ phê duyệt trước khi cấp quyền.'
        );
        setTeacherMode('login');
      } else if (res.user) {
        void trySyncAuthProfileToFirestore(res.user);
        onAuthenticated(res.user, false);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng ký không thành công.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleTeacherSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('Đang ngoại tuyến — Đăng nhập Google lần đầu yêu cầu kết nối Internet.');
      return;
    }
    setBusy(true);
    try {
      const fb = await signInWithGoogleFirebase();
      const res = await lmsApi.loginGoogleTeacher(fb.idToken);
      void trySyncAuthProfileToFirestore(res.user);
      onAuthenticated(res.user, false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Xác thực Google chưa hoàn tất.');
    } finally {
      setBusy(false);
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" /> Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-sky-600" />
          Cổng đăng nhập Hệ thống
        </h2>
        <span className="text-xs text-slate-500">
          {isOfflineNow
            ? 'Đang ngoại tuyến · Đăng nhập tài khoản cần kết nối Internet'
            : 'Học sinh dùng Họ tên & Mã học sinh do giáo viên cấp · Giáo viên đăng nhập bảo mật'}
        </span>
      </div>

      {/* 2 Role Portal Switch Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Góc Học sinh */}
        <div
          onClick={() => {
            setSelectedPortal('student');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`cursor-pointer bg-white rounded-2xl p-5 border transition-colors flex flex-col justify-between gap-3 ${
            selectedPortal === 'student'
              ? 'border-indigo-500 ring-2 ring-indigo-100'
              : 'border-slate-200 hover:border-indigo-300'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
                GÓC HỌC SINH
              </span>
              <GraduationCap className="w-5 h-5 text-indigo-600" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Đăng nhập học sinh</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sử dụng họ và tên, mã học sinh do giáo viên cấp.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPortal('student');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${
                selectedPortal === 'student'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Đăng nhập học sinh
            </button>
          </div>
        </div>

        {/* Góc Giáo viên */}
        <div
          onClick={() => {
            setSelectedPortal('teacher');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`cursor-pointer bg-white rounded-2xl p-5 border transition-colors flex flex-col justify-between gap-3 ${
            selectedPortal === 'teacher'
              ? 'border-sky-500 ring-2 ring-sky-100'
              : 'border-slate-200 hover:border-sky-300'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-sky-700 uppercase tracking-wider">
                GÓC GIÁO VIÊN
              </span>
              <ShieldCheck className="w-5 h-5 text-sky-600" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Giảng dạy, Quản lý lớp & Ra đề
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Quản lý danh sách học sinh, cấp mã đăng nhập, giao bài, giám sát thi và chấm điểm.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPortal('teacher');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${
                selectedPortal === 'teacher'
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Đăng nhập Giáo viên
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPortal('teacher');
                void handleGoogleTeacherSignIn();
              }}
              className="px-3.5 py-2 rounded-lg border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-semibold whitespace-nowrap"
            >
              Google Giáo viên
            </button>
          </div>
        </div>
      </div>

      {/* Form Panel */}
      {!compact && selectedPortal === 'student' && (
        <div className="bg-white border border-indigo-200 rounded-2xl p-6 max-w-2xl space-y-4">
          <div className="space-y-1 border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Đăng nhập học sinh</h3>
            <p className="text-xs text-slate-600">
              Sử dụng họ và tên, mã học sinh do giáo viên cấp.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleStudentLogin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="student-full-name"
                  className="text-xs font-semibold text-slate-700 block"
                >
                  Họ và tên học sinh
                </label>
                <input
                  id="student-full-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={studentFullName}
                  onChange={(e) => setStudentFullName(e.target.value)}
                  placeholder="Nguyễn Văn An"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="student-code"
                  className="text-xs font-semibold text-slate-700 block"
                >
                  Mã học sinh
                </label>
                <input
                  id="student-code"
                  type="text"
                  required
                  autoComplete="off"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="HS1101"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[42px] px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              {busy ? 'Đang kiểm tra...' : 'Đăng nhập hệ thống'}
            </button>
          </form>

          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            “Liên hệ giáo viên nếu chưa có hoặc quên mã học sinh.”
          </p>
        </div>
      )}

      {!compact && selectedPortal === 'teacher' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="text-sm font-bold text-slate-900">
              Cổng Giáo viên —{' '}
              {teacherMode === 'login' ? 'Đăng nhập bằng tài khoản nội bộ' : 'Đăng ký tài khoản Giáo viên mới'}
            </div>
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setTeacherMode('login');
                  setErrorMsg(null);
                }}
                className={`px-3 py-1 rounded-md text-xs font-semibold ${
                  teacherMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setTeacherMode('register');
                  setErrorMsg(null);
                }}
                className={`px-3 py-1 rounded-md text-xs font-semibold ${
                  teacherMode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Đăng ký giáo viên
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              {infoMsg}
            </div>
          )}

          {teacherMode === 'login' ? (
            <form onSubmit={handleTeacherLogin} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Email hoặc Tên đăng nhập
                </label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="VD: dathien2412@gmail.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Mật khẩu</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                {busy ? 'Đang xác thực...' : 'Đăng nhập hệ thống'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleTeacherRegister} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Họ và tên *</label>
                <input
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Nguyễn Thị B"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Tên đăng nhập *</label>
                <input
                  required
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="nguyenthib"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Email</label>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="email@truong.edu.vn"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Mật khẩu (≥ 6 ký tự) *</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Đơn vị / Ghi chú xác minh</label>
                <input
                  value={regSchoolNote}
                  onChange={(e) => setRegSchoolNote(e.target.value)}
                  placeholder="Trường THPT ... - Tổ Vật lý"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  Gửi đăng ký chờ duyệt
                </button>
              </div>
            </form>
          )}
        </div>
      )}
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
