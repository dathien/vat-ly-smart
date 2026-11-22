import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { lmsApi } from '../../services/lmsApi';
import { LmsClass, LmsStudentMember } from '../../types/lms';
import { GradeLevel } from '../../types/physics';

interface TeacherClassesStudentsProps {
  section: 'classes' | 'students';
  classes: LmsClass[];
  students: LmsStudentMember[];
  onRefresh: () => void;
}

interface ParsedImportRow {
  rowIndex: number;
  studentCode: string;
  fullName: string;
  email: string;
  username: string;
  initialPassword: string;
  error?: string;
}

interface IssuedCredential {
  studentCode: string;
  fullName: string;
  username: string;
  temporaryPassword: string;
  className: string;
}

export const TeacherClassesStudents: React.FC<TeacherClassesStudentsProps> = ({
  section,
  classes,
  students,
  onRefresh,
}) => {
  // Class state
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState<GradeLevel>(11);
  const [clsYear, setClsYear] = useState('2025–2026');
  const [clsNote, setClsNote] = useState('');
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editClassNote, setEditClassNote] = useState('');
  const [deleteWarningClass, setDeleteWarningClass] = useState<{
    cls: LmsClass;
    msg: string;
    linkedStudents: number;
    linkedAssignments: number;
  } | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Student single add & filters
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [stuFullName, setStuFullName] = useState('');
  const [stuCode, setStuCode] = useState('');
  const [stuClassId, setStuClassId] = useState(classes[0]?.id || '');
  const [stuEmail, setStuEmail] = useState('');
  const [stuInitPass, setStuInitPass] = useState('');

  // Excel import state
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importTargetClassId, setImportTargetClassId] = useState(classes[0]?.id || '');
  const [importRows, setImportRows] = useState<ParsedImportRow[]>([]);
  const [importFileError, setImportFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // One-time credentials drawer (shown ONLY immediately after create/import/reset — never stored plaintext!)
  const [issuedCredentials, setIssuedCredentials] = useState<IssuedCredential[]>([]);

  // Student inline edit / transfer / comment
  const [editingStuId, setEditingStuId] = useState<string | null>(null);
  const [editStuName, setEditStuName] = useState('');
  const [editStuClassId, setEditStuClassId] = useState('');
  const [editStuComment, setEditStuComment] = useState('');
  const [confirmDeleteStuId, setConfirmDeleteStuId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeStuClassId = stuClassId || classes[0]?.id || '';
  const activeImportClassId = importTargetClassId || classes[0]?.id || '';

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (filterClassId !== 'all' && s.classId !== filterClassId) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      );
    });
  }, [students, filterClassId, searchQuery]);

  const handleCopyJoinCode = (cls: LmsClass) => {
    void navigator.clipboard?.writeText(cls.joinCode);
    setCopiedCodeId(cls.id);
    setTimeout(() => setCopiedCodeId(null), 1800);
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await lmsApi.createClass({
        name: clsName.trim(),
        grade: clsGrade,
        academicYear: clsYear.trim() || '2025–2026',
        teacherNote: clsNote.trim(),
      });
      setClsName('');
      setClsNote('');
      setFeedback({ type: 'ok', text: 'Đã tạo lớp học mới kèm mã tham gia lớp.' });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể tạo lớp.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRotateCode = async (cls: LmsClass) => {
    setBusy(true);
    setFeedback(null);
    try {
      await lmsApi.rotateClassCode(cls.id);
      setFeedback({ type: 'ok', text: `Đã cấp mã tham gia mới cho lớp ${cls.name}.` });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi đổi mã lớp.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClassEdit = async (cls: LmsClass) => {
    setBusy(true);
    try {
      await lmsApi.updateClass(cls.id, { teacherNote: editClassNote });
      setEditingClassId(null);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể cập nhật lớp.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleClassStatus = async (cls: LmsClass, status: 'active' | 'locked' | 'archived') => {
    setBusy(true);
    try {
      await lmsApi.updateClass(cls.id, { status });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể đổi trạng thái lớp.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClass = async (cls: LmsClass, force = false) => {
    setBusy(true);
    setFeedback(null);
    try {
      await lmsApi.deleteClass(cls.id, force);
      setDeleteWarningClass(null);
      setFeedback({ type: 'ok', text: `Đã xóa lớp ${cls.name}.` });
      onRefresh();
    } catch (err: unknown) {
      const apiErr = err as Error & { status?: number; data?: { linkedStudents?: number; linkedAssignments?: number } };
      if (apiErr.status === 409 && !force) {
        setDeleteWarningClass({
          cls,
          msg: apiErr.message,
          linkedStudents: Number(apiErr.data?.linkedStudents || 0),
          linkedAssignments: Number(apiErr.data?.linkedAssignments || 0),
        });
      } else {
        setFeedback({ type: 'err', text: apiErr.message || 'Không thể xóa lớp.' });
      }
    } finally {
      setBusy(false);
    }
  };

  // ==================== STUDENTS & EXCEL ====================

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stuFullName.trim() || !activeStuClassId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await lmsApi.createStudent({
        fullName: stuFullName.trim(),
        studentCode: stuCode.trim() || undefined,
        classId: activeStuClassId,
        email: stuEmail.trim() || undefined,
        initialPassword: stuInitPass.trim() || undefined,
      });
      const clsNameLabel = classes.find((c) => c.id === activeStuClassId)?.name || activeStuClassId;
      setIssuedCredentials((prev) => [
        {
          studentCode: res.oneTimeCredentials.studentCode,
          fullName: res.student.fullName,
          username: res.oneTimeCredentials.username,
          temporaryPassword: res.oneTimeCredentials.temporaryPassword,
          className: clsNameLabel,
        },
        ...prev,
      ]);
      setStuFullName('');
      setStuCode('');
      setStuEmail('');
      setStuInitPass('');
      setFeedback({
        type: 'ok',
        text: `Đã tạo tài khoản học sinh ${res.student.fullName} (${res.oneTimeCredentials.studentCode}). Tải phiếu tài khoản tạm bên dưới trước khi đóng.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể tạo học sinh.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        studentCode: 'HS1103',
        fullName: 'Nguyễn Hoàng Anh',
        email: 'anhnh11a1@student.edu.vn',
        username: 'hs1103',
        initialPassword: '',
      },
      {
        studentCode: 'HS1104',
        fullName: 'Trần Bảo Ngọc',
        email: 'ngoctb11a1@student.edu.vn',
        username: 'hs1104',
        initialPassword: '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DanhSachHocSinh');
    XLSX.writeFile(wb, 'Mau_Nhap_Hoc_Sinh_VatLy2026.xlsx');
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setImportFileError('File Excel không có trang tính (sheet) hợp lệ.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
      });
      if (rawRows.length === 0) {
        setImportFileError('Trang tính đầu tiên không có dòng dữ liệu nào.');
        return;
      }

      const existingCodes = new Set(students.map((s) => s.studentCode.toUpperCase()));
      const seenCodes = new Set<string>();

      const parsed: ParsedImportRow[] = rawRows.map((raw, idx) => {
        const getCol = (...keys: string[]) => {
          for (const k of Object.keys(raw)) {
            const norm = k.trim().toLowerCase();
            if (keys.some((target) => norm === target.toLowerCase())) {
              return String(raw[k] ?? '').trim();
            }
          }
          return '';
        };
        const fullName = getCol('fullName', 'họ tên', 'họ và tên', 'ho ten', 'name');
        const studentCode = getCol('studentCode', 'mã hs', 'mã học sinh', 'ma hs', 'code').toUpperCase();
        const email = getCol('email');
        const username = getCol('username', 'tên đăng nhập', 'ten dang nhap').toLowerCase() || studentCode.toLowerCase();
        const initialPassword = getCol('initialPassword', 'mật khẩu', 'mat khau', 'password');

        let error: string | undefined;
        if (!fullName) {
          error = 'Thiếu họ tên';
        } else if (studentCode && (existingCodes.has(studentCode) || seenCodes.has(studentCode))) {
          error = `Trùng mã HS ${studentCode}`;
        }
        if (studentCode) seenCodes.add(studentCode);

        return {
          rowIndex: idx + 1,
          studentCode,
          fullName,
          email,
          username,
          initialPassword,
          error,
        };
      });

      setImportRows(parsed);
      setShowImportPanel(true);
    } catch {
      setImportFileError('Không đọc được tệp Excel. Hãy sử dụng đúng tệp .xlsx hoặc .csv theo mẫu.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmBatchImport = async () => {
    const validRows = importRows.filter((r) => !r.error && r.fullName.trim());
    if (validRows.length === 0 || !activeImportClassId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await lmsApi.importStudents(
        activeImportClassId,
        validRows.map((r) => ({
          studentCode: r.studentCode || undefined,
          fullName: r.fullName,
          email: r.email || undefined,
          username: r.username || undefined,
          initialPassword: r.initialPassword || undefined,
        }))
      );
      const clsNameLabel = classes.find((c) => c.id === activeImportClassId)?.name || activeImportClassId;
      const creds: IssuedCredential[] = res.created.map((item) => ({
        studentCode: item.student.studentCode,
        fullName: item.student.fullName,
        username: item.student.username,
        temporaryPassword: item.temporaryPassword,
        className: clsNameLabel,
      }));
      setIssuedCredentials((prev) => [...creds, ...prev]);
      setImportRows([]);
      setShowImportPanel(false);
      setFeedback({
        type: 'ok',
        text: `Đã nhập thành công ${res.createdCount} học sinh${
          res.errorCount > 0 ? ` (${res.errorCount} dòng bị bỏ qua do trùng mã)` : ''
        }. Phiên đăng nhập giáo viên vẫn giữ nguyên.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi nhập Excel.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadOneTimeCredentials = () => {
    if (issuedCredentials.length === 0) return;
    const rows = issuedCredentials.map((c, idx) => ({
      STT: idx + 1,
      Lop: c.className,
      MaHocSinh: c.studentCode,
      HoTen: c.fullName,
      TenDangNhap: c.username,
      MatKhauTamThoi: c.temporaryPassword,
      GhiChu: 'Học sinh đổi mật khẩu sau khi đăng nhập lần đầu',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TaiKhoanTamThoi');
    XLSX.writeFile(wb, `Phieu_Tai_Khoan_Hoc_Sinh_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportStudentRoster = () => {
    const rows = filteredStudents.map((s, idx) => ({
      STT: idx + 1,
      MaHocSinh: s.studentCode,
      HoTen: s.fullName,
      TenDangNhap: s.username,
      Email: s.email || '',
      Lop: classes.find((c) => c.id === s.classId)?.name || s.classId,
      TrangThai: s.status === 'active' ? 'Đang học' : 'Đã khóa',
      SoThiNghiemHoanThanh: s.completedLabIds.length,
      NhanXetGiaoVien: s.teacherComment || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DanhSachLop');
    XLSX.writeFile(wb, `DanhSach_HocSinh_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleResetStudentPassword = async (stu: LmsStudentMember) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await lmsApi.resetStudentPassword(stu.id);
      const clsNameLabel = classes.find((c) => c.id === stu.classId)?.name || stu.classId;
      setIssuedCredentials((prev) => [
        {
          studentCode: res.studentCode,
          fullName: stu.fullName,
          username: res.username,
          temporaryPassword: res.temporaryPassword,
          className: clsNameLabel,
        },
        ...prev,
      ]);
      setFeedback({
        type: 'ok',
        text: `Đã đặt lại mật khẩu tạm một lần cho học sinh ${stu.fullName} (${res.studentCode}). Phiên giáo viên không bị ảnh hưởng.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStudentEdit = async (stu: LmsStudentMember) => {
    setBusy(true);
    try {
      await lmsApi.updateStudent(stu.id, {
        fullName: editStuName.trim() || stu.fullName,
        classId: editStuClassId || stu.classId,
        teacherComment: editStuComment,
      });
      setEditingStuId(null);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi cập nhật học sinh.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStudentLock = async (stu: LmsStudentMember) => {
    setBusy(true);
    try {
      await lmsApi.updateStudent(stu.id, { status: stu.status === 'active' ? 'locked' : 'active' });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi đổi trạng thái.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    setBusy(true);
    try {
      await lmsApi.deleteStudent(id);
      setConfirmDeleteStuId(null);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể xóa học sinh.' });
    } finally {
      setBusy(false);
    }
  };

  // ==================== CLASSES VIEW ====================
  if (section === 'classes') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-sky-600" />
              Quản lý Lớp học & Mã tham gia lớp
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Tạo nhiều lớp khối 10–11–12, cấp/đổi mã tham gia lớp, khóa hoặc lưu trữ lớp học an toàn.
            </p>
          </div>
          <div className="text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
            Tổng: {classes.length} lớp · {students.length} học sinh
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-800">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {deleteWarningClass && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5">
            <div className="text-sm font-bold text-amber-950">Xác nhận xóa lớp {deleteWarningClass.cls.name}</div>
            <p className="text-xs text-amber-900">{deleteWarningClass.msg}</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleToggleClassStatus(deleteWarningClass.cls, 'archived').then(() => setDeleteWarningClass(null))}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100"
              >
                Lưu trữ lớp (An toàn hơn)
              </button>
              <button
                onClick={() => handleDeleteClass(deleteWarningClass.cls, true)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Vẫn xóa lớp và {deleteWarningClass.linkedStudents} học sinh
              </button>
              <button
                onClick={() => setDeleteWarningClass(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleCreateClass} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
            <div className="text-sm font-bold text-slate-900">Tạo lớp học mới</div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Tên lớp *</label>
              <input
                required
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                placeholder="VD: 11A2"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Khối lớp</label>
                <select
                  value={clsGrade}
                  onChange={(e) => setClsGrade(Number(e.target.value) as GradeLevel)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                >
                  <option value={10}>Khối 10</option>
                  <option value={11}>Khối 11</option>
                  <option value={12}>Khối 12</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Năm học</label>
                <input
                  value={clsYear}
                  onChange={(e) => setClsYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Ghi chú chuyên môn</label>
              <textarea
                rows={3}
                value={clsNote}
                onChange={(e) => setClsNote(e.target.value)}
                placeholder="Lớp chọn KHTN, trọng tâm bồi dưỡng thí nghiệm..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Tạo lớp & Sinh mã tham gia
            </button>
          </form>

          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {classes.map((c) => {
              const count = students.filter((s) => s.classId === c.id).length;
              const isEditing = editingClassId === c.id;
              return (
                <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-sky-700">
                        Khối {c.grade} · {c.academicYear}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          c.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.status === 'locked'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {c.status === 'active' ? 'Đang mở' : c.status === 'locked' ? 'Đã khóa' : 'Lưu trữ'}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="text-lg font-bold text-slate-900">Lớp {c.name}</h2>
                      <span className="text-xs font-mono text-slate-600">{count} học sinh</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <div className="text-xs text-slate-600">
                        Mã lớp: <strong className="font-mono text-indigo-700 text-sm">{c.joinCode}</strong>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleCopyJoinCode(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedCodeId === c.id ? 'Đã chép' : 'Chép mã'}
                        </button>
                        <button
                          onClick={() => handleRotateCode(c)}
                          title="Đổi mã lớp mới"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <RefreshCw className="w-3 h-3" /> Đổi mã
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editClassNote}
                          onChange={(e) => setEditClassNote(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleSaveClassEdit(c)}
                            className="px-3 py-1 rounded bg-sky-600 text-white text-xs font-semibold"
                          >
                            Lưu ghi chú
                          </button>
                          <button
                            onClick={() => setEditingClassId(null)}
                            className="px-3 py-1 rounded border border-slate-200 text-xs"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {c.teacherNote || 'Chưa có ghi chú chuyên môn.'}{' '}
                        <button
                          onClick={() => {
                            setEditingClassId(c.id);
                            setEditClassNote(c.teacherNote);
                          }}
                          className="text-sky-700 font-semibold hover:underline ml-1"
                        >
                          Sửa
                        </button>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleToggleClassStatus(c, c.status === 'active' ? 'locked' : 'active')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {c.status === 'active' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      {c.status === 'active' ? 'Khóa lớp' : 'Mở lại'}
                    </button>
                    {c.status !== 'archived' && (
                      <button
                        onClick={() => handleToggleClassStatus(c, 'archived')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Archive className="w-3.5 h-3.5" /> Lưu trữ
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteClass(c, false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Xóa lớp
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== STUDENTS VIEW ====================
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-indigo-600" />
            Quản lý Tài khoản Học sinh & Nhập Excel
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Tạo học sinh lẻ, nhập hàng loạt từ Excel (.xlsx), đặt lại mật khẩu tạm an toàn, chuyển lớp và xuất danh sách.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Tải mẫu Excel
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            <Upload className="w-4 h-4" /> Nhập từ Excel
          </button>
          <button
            onClick={handleExportStudentRoster}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Xuất danh sách (.xlsx)
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {importFileError && (
        <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 font-medium">
          {importFileError}
        </div>
      )}

      {/* One-time credentials export card (no plaintext stored permanently) */}
      {issuedCredentials.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                Phiếu Tài khoản & Mật khẩu Tạm Thời (Chỉ hiển thị một lần)
              </h2>
              <p className="text-xs text-amber-900">
                Hệ thống băm mật khẩu an toàn trên máy chủ và không lưu mật khẩu thô. Hãy xuất ngay tệp Excel để phát cho học sinh.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadOneTimeCredentials}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Tải phiếu Excel tài khoản
              </button>
              <button
                onClick={() => setIssuedCredentials([])}
                className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-900"
              >
                Ẩn phiếu
              </button>
            </div>
          </div>
          <div className="overflow-x-auto bg-white rounded-lg border border-amber-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-amber-100/60 text-amber-950">
                <tr>
                  <th className="px-3 py-2">Lớp</th>
                  <th className="px-3 py-2">Mã HS</th>
                  <th className="px-3 py-2">Họ tên</th>
                  <th className="px-3 py-2">Tên đăng nhập</th>
                  <th className="px-3 py-2">Mật khẩu tạm thời</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {issuedCredentials.map((c, idx) => (
                  <tr key={`${c.studentCode}-${idx}`}>
                    <td className="px-3 py-1.5 font-semibold">{c.className}</td>
                    <td className="px-3 py-1.5 font-mono text-indigo-700">{c.studentCode}</td>
                    <td className="px-3 py-1.5">{c.fullName}</td>
                    <td className="px-3 py-1.5 font-mono">{c.username}</td>
                    <td className="px-3 py-1.5 font-mono font-bold text-rose-700">{c.temporaryPassword}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Excel Preview Drawer */}
      {showImportPanel && importRows.length > 0 && (
        <div className="bg-white border border-emerald-300 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Xem trước dữ liệu nhập từ Excel ({importRows.length} dòng)
              </h2>
              <p className="text-xs text-slate-600">
                Kiểm tra lỗi trùng mã/thiếu tên trước khi xác nhận tạo tài khoản vào lớp đã chọn.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeImportClassId}
                onChange={(e) => setImportTargetClassId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Nhập vào lớp {c.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleConfirmBatchImport}
                disabled={busy || importRows.filter((r) => !r.error).length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Xác nhận nhập {importRows.filter((r) => !r.error).length} học sinh hợp lệ
              </button>
              <button
                onClick={() => {
                  setShowImportPanel(false);
                  setImportRows([]);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Hủy
              </button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-700 sticky top-0">
                <tr>
                  <th className="px-3 py-2">Dòng</th>
                  <th className="px-3 py-2">Mã HS</th>
                  <th className="px-3 py-2">Họ tên</th>
                  <th className="px-3 py-2">Tên đăng nhập</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {importRows.map((r) => (
                  <tr key={r.rowIndex} className={r.error ? 'bg-rose-50' : ''}>
                    <td className="px-3 py-1.5 font-mono">{r.rowIndex}</td>
                    <td className="px-3 py-1.5 font-mono">{r.studentCode || '(Tự sinh)'}</td>
                    <td className="px-3 py-1.5 font-semibold">{r.fullName || '—'}</td>
                    <td className="px-3 py-1.5 font-mono">{r.username || '(Tự sinh)'}</td>
                    <td className="px-3 py-1.5">{r.email || '—'}</td>
                    <td className="px-3 py-1.5">
                      {r.error ? (
                        <span className="text-rose-700 font-semibold">{r.error}</span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Hợp lệ</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Single Student Form */}
        <form onSubmit={handleCreateStudent} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
          <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-indigo-600" />
            Thêm học sinh & Cấp tài khoản
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Lớp học *</label>
            <select
              value={activeStuClassId}
              onChange={(e) => setStuClassId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Lớp {c.name} (Khối {c.grade})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Họ và tên học sinh *</label>
            <input
              required
              value={stuFullName}
              onChange={(e) => setStuFullName(e.target.value)}
              placeholder="Nguyễn Minh Khang"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Mã HS (tùy chọn)</label>
              <input
                value={stuCode}
                onChange={(e) => setStuCode(e.target.value)}
                placeholder="HS1105"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Mật khẩu đầu (tùy chọn)</label>
              <input
                value={stuInitPass}
                onChange={(e) => setStuInitPass(e.target.value)}
                placeholder="Để trống tự sinh"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Email (tùy chọn)</label>
            <input
              type="email"
              value={stuEmail}
              onChange={(e) => setStuEmail(e.target.value)}
              placeholder="email@student.edu.vn"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !activeStuClassId}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Tạo học sinh & Xuất mật khẩu tạm
          </button>
        </form>

        {/* Student Roster */}
        <div className="lg:col-span-8 space-y-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo họ tên, mã HS, tên đăng nhập..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold"
            >
              <option value="all">Tất cả lớp ({students.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Lớp {c.name} ({students.filter((s) => s.classId === c.id).length})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredStudents.map((stu) => {
              const cls = classes.find((c) => c.id === stu.classId);
              const isEditing = editingStuId === stu.id;
              return (
                <div key={stu.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-indigo-700">
                        <span className="font-mono">{stu.studentCode}</span> · Lớp {cls?.name || stu.classId} · @{stu.username}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 truncate">{stu.fullName}</h3>
                      {stu.email && <div className="text-[11px] text-slate-500 truncate">{stu.email}</div>}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                        stu.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {stu.status === 'active' ? 'Đang học' : 'Đã khóa'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600">
                    <strong>Thí nghiệm hoàn thành:</strong> {stu.completedLabIds.length} bài
                    {stu.mustChangePassword && (
                      <span className="ml-2 text-amber-700 font-semibold">· Chờ đổi MK lần đầu</span>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <input
                        value={editStuName}
                        onChange={(e) => setEditStuName(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                        placeholder="Họ tên"
                      />
                      <select
                        value={editStuClassId}
                        onChange={(e) => setEditStuClassId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            Chuyển sang lớp {c.name}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={2}
                        value={editStuComment}
                        onChange={(e) => setEditStuComment(e.target.value)}
                        placeholder="Nhận xét quá trình học tập..."
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleSaveStudentEdit(stu)}
                          className="px-3 py-1 rounded bg-sky-600 text-white text-xs font-semibold"
                        >
                          Lưu thay đổi
                        </button>
                        <button
                          onClick={() => setEditingStuId(null)}
                          className="px-3 py-1 rounded border border-slate-200 bg-white text-xs"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <strong>Nhận xét GV:</strong> {stu.teacherComment || 'Chưa có nhận xét.'}
                    </div>
                  )}

                  {confirmDeleteStuId === stu.id ? (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                      <span className="text-rose-800 font-semibold">Xóa học sinh khỏi danh sách lớp?</span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => handleDeleteStudent(stu.id)}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          onClick={() => setConfirmDeleteStuId(null)}
                          className="px-2.5 py-1 rounded bg-white border border-slate-200"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => {
                          setEditingStuId(stu.id);
                          setEditStuName(stu.fullName);
                          setEditStuClassId(stu.classId);
                          setEditStuComment(stu.teacherComment);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Sửa / Chuyển lớp
                      </button>
                      <button
                        onClick={() => handleResetStudentPassword(stu)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <KeyRound className="w-3 h-3" /> Cấp lại MK
                      </button>
                      <button
                        onClick={() => handleToggleStudentLock(stu)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {stu.status === 'active' ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {stu.status === 'active' ? 'Khóa' : 'Mở'}
                      </button>
                      <button
                        onClick={() => setConfirmDeleteStuId(stu.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
