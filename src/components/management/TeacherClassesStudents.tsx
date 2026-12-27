import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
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
import {
  generateClientStudentCodeSuggestion,
  isWeakOrGuessableCode,
  normalizeDisplayName,
  normalizeStudentCode,
} from '../../utils/studentIdentity';

interface TeacherClassesStudentsProps {
  section: 'classes' | 'students';
  classes: LmsClass[];
  students: LmsStudentMember[];
  onRefresh: () => void;
}

interface ParsedImportRow {
  rowIndex: number;
  fullName: string;
  studentCode: string;
  className: string;
  error?: string;
  weakWarning?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

  // Student single add & filters (NO email, NO password)
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [stuFullName, setStuFullName] = useState('');
  const [stuCode, setStuCode] = useState('');
  const [stuClassId, setStuClassId] = useState(classes[0]?.id || '');

  // Excel import state
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importTargetClassId, setImportTargetClassId] = useState(classes[0]?.id || '');
  const [importRows, setImportRows] = useState<ParsedImportRow[]>([]);
  const [importFileError, setImportFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Student inline edit / code change / transfer / comment
  const [editingStuId, setEditingStuId] = useState<string | null>(null);
  const [editStuName, setEditStuName] = useState('');
  const [editStuCode, setEditStuCode] = useState('');
  const [editStuClassId, setEditStuClassId] = useState('');
  const [editStuComment, setEditStuComment] = useState('');
  const [confirmDeleteStuId, setConfirmDeleteStuId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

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

  const validateImportRows = (rows: ParsedImportRow[]): ParsedImportRow[] => {
    const existingCodes = new Set(students.map((s) => normalizeStudentCode(s.studentCode)));
    const classNames = new Set(classes.map((c) => c.name.trim().toLowerCase()));
    const seenCodes = new Map<string, number>();
    for (const r of rows) {
      const nc = r.studentCode ? normalizeStudentCode(r.studentCode) : '';
      if (nc) seenCodes.set(nc, (seenCodes.get(nc) || 0) + 1);
    }

    return rows.map((r) => {
      const cleanName = normalizeDisplayName(r.fullName);
      const nc = r.studentCode ? normalizeStudentCode(r.studentCode) : '';
      const clsTrim = r.className.trim();
      let error: string | undefined;
      let weakWarning: string | undefined;

      if (!cleanName) {
        error = 'Thiếu họ và tên';
      } else if (clsTrim && !classNames.has(clsTrim.toLowerCase())) {
        error = `Không có lớp "${clsTrim}"`;
      } else if (nc) {
        if (nc.length < 4) {
          error = 'Mã HS < 4 ký tự';
        } else if (existingCodes.has(nc)) {
          error = `Đã tồn tại (${nc}) — không ghi đè`;
        } else if ((seenCodes.get(nc) || 0) > 1) {
          error = `Trùng trong file (${nc})`;
        } else {
          const weak = isWeakOrGuessableCode(nc);
          if (weak.weak) weakWarning = weak.reason;
        }
      }

      return {
        ...r,
        studentCode: nc,
        error,
        weakWarning,
      };
    });
  };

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
      });
      setStuFullName('');
      setStuCode('');
      const clsLabel = classes.find((c) => c.id === activeStuClassId)?.name || activeStuClassId;
      if (res.isWeakCode && res.weakReason) {
        setFeedback({
          type: 'warn',
          text: `Đã tạo học sinh ${res.student.fullName} (Mã: ${res.student.studentCode}, Lớp ${clsLabel}). Lưu ý: ${res.weakReason}`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Đã tạo học sinh ${res.student.fullName} · Mã học sinh: ${res.student.studentCode} · Lớp ${clsLabel}.`,
        });
      }
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể tạo học sinh.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleClass = classes[0]?.name || '11A1';
    const sampleRows = [
      {
        STT: 1,
        'Họ và tên': 'Nguyễn Văn An',
        'Mã học sinh': '',
        Lớp: sampleClass,
      },
      {
        STT: 2,
        'Họ và tên': 'Trần Bảo Ngọc',
        'Mã học sinh': 'HS11-8K4M9Q',
        Lớp: sampleClass,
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
        const fullName = getCol('Họ và tên', 'họ tên', 'ho va ten', 'ho ten', 'fullName', 'name');
        const studentCode = getCol('Mã học sinh', 'mã hs', 'ma hoc sinh', 'ma hs', 'studentCode', 'code');
        const className = getCol('Lớp', 'lop', 'class', 'className', 'lớp học');

        return {
          rowIndex: idx + 1,
          fullName,
          studentCode,
          className,
        };
      });

      setImportRows(validateImportRows(parsed));
      setShowImportPanel(true);
    } catch {
      setImportFileError('Không đọc được tệp Excel. Hãy sử dụng đúng tệp .xlsx hoặc .csv theo mẫu.');
    } finally {
      e.target.value = '';
    }
  };

  const handleEditImportRow = (
    rowIndex: number,
    field: 'fullName' | 'studentCode' | 'className',
    value: string
  ) => {
    setImportRows((prev) => {
      const next = prev.map((r) => (r.rowIndex === rowIndex ? { ...r, [field]: value } : r));
      return validateImportRows(next);
    });
  };

  const handleAutoFillBlankImportCodes = () => {
    const targetCls = classes.find((c) => c.id === activeImportClassId);
    const used = new Set(students.map((s) => normalizeStudentCode(s.studentCode)));
    importRows.forEach((r) => {
      if (r.studentCode) used.add(normalizeStudentCode(r.studentCode));
    });
    const next = importRows.map((r) => {
      if (r.studentCode.trim()) return r;
      const clsMatch = r.className
        ? classes.find((c) => c.name.trim().toLowerCase() === r.className.trim().toLowerCase())
        : targetCls;
      let code = generateClientStudentCodeSuggestion(clsMatch?.grade || 11);
      while (used.has(code)) {
        code = generateClientStudentCodeSuggestion(clsMatch?.grade || 11);
      }
      used.add(code);
      return { ...r, studentCode: code };
    });
    setImportRows(validateImportRows(next));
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
          fullName: r.fullName,
          studentCode: r.studentCode || undefined,
          className: r.className || undefined,
        }))
      );
      setImportRows([]);
      setShowImportPanel(false);
      const weakNote =
        res.weakCodes && res.weakCodes.length > 0
          ? ` Có ${res.weakCodes.length} mã dễ đoán nên cân nhắc cấp lại.`
          : '';
      const skipNote =
        res.skippedCount > 0 || res.errorCount > 0
          ? ` (${res.skippedCount || res.errorCount} dòng trùng/lỗi được bỏ qua, không ghi đè).`
          : '';
      setFeedback({
        type: res.weakCodes?.length ? 'warn' : 'ok',
        text: `Đã nhập thành công ${res.createdCount} học sinh.${skipNote}${weakNote}`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi nhập Excel.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportStudentAccounts = () => {
    const rows = filteredStudents.map((s, idx) => ({
      STT: idx + 1,
      'Họ và tên': s.fullName,
      'Mã học sinh': s.studentCode,
      Lớp: classes.find((c) => c.id === s.classId)?.name || s.classId,
      'Trạng thái': s.status === 'active' ? 'Đang học' : 'Đã khóa',
      'Số TN hoàn thành': s.completedLabIds.length,
      'Cảnh báo mã': s.isWeakCode ? 'Mã dễ đoán — nên cấp lại' : 'An toàn',
      'Nhận xét GV': s.teacherComment || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TaiKhoanHocSinh');
    XLSX.writeFile(wb, `DanhSach_TaiKhoan_HocSinh_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handlePrintStudentCards = () => {
    if (filteredStudents.length === 0) return;
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const cardsHtml = filteredStudents
      .map((s, idx) => {
        const cls = classMap.get(s.classId);
        return `
          <div class="card">
            <div class="card-head">PHYSICS LAB SMART 2026 · PHIẾU ĐĂNG NHẬP</div>
            <div class="card-name">${idx + 1}. ${escapeHtml(s.fullName)}</div>
            <div class="card-row"><span>Lớp:</span> <strong>${escapeHtml(cls?.name || s.classId)}</strong></div>
            <div class="card-row"><span>Mã học sinh:</span> <strong class="code">${escapeHtml(s.studentCode)}</strong></div>
            <div class="card-row"><span>Giáo viên:</span> <span>${escapeHtml(cls?.teacherName || '')}</span></div>
            <div class="card-note">Đăng nhập bằng đúng Họ và tên + Mã học sinh. Không chia sẻ mã cho bạn khác.</div>
          </div>`;
      })
      .join('');

    const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Phiếu đăng nhập học sinh - PHYSICS LAB SMART 2026</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }
  h1 { font-size: 16px; margin: 0 0 4px; }
  p.sub { font-size: 11px; color: #475569; margin: 0 0 12px; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .card { border: 1px dashed #64748b; border-radius: 8px; padding: 10px 12px; break-inside: avoid; }
  .card-head { font-size: 9px; font-weight: 700; color: #1d4ed8; letter-spacing: 0.4px; margin-bottom: 6px; }
  .card-name { font-size: 14px; font-weight: 700; margin-bottom: 4px; }
  .card-row { font-size: 12px; margin: 2px 0; }
  .code { font-family: "Courier New", monospace; font-size: 14px; color: #4338ca; background: #eef2ff; padding: 1px 6px; border-radius: 4px; }
  .card-note { font-size: 9.5px; color: #475569; margin-top: 6px; border-top: 1px solid #e2e8f0; padding-top: 4px; }
</style>
</head>
<body>
  <h1>DANH SÁCH PHÁT TÀI KHOẢN HỌC SINH — PHYSICS LAB SMART 2026</h1>
  <p class="sub">Ngày in: ${new Date().toLocaleDateString('vi-VN')} · Tổng số: ${filteredStudents.length} học sinh</p>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

    const existing = document.getElementById('pls-print-frame');
    if (existing) existing.remove();
    const iframe = document.createElement('iframe');
    iframe.id = 'pls-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1500);
    }, 150);
  };

  const handleReissueStudentCode = async (stu: LmsStudentMember) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await lmsApi.reissueStudentCode(stu.id);
      setFeedback({
        type: 'ok',
        text: `Đã cấp mã học sinh mới cho ${stu.fullName}: ${res.newStudentCode} (mã cũ ${res.previousCode} đã hết hiệu lực). Toàn bộ điểm số và lịch sử vẫn giữ nguyên.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể cấp lại mã học sinh.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStudentEdit = async (stu: LmsStudentMember) => {
    setBusy(true);
    setFeedback(null);
    try {
      await lmsApi.updateStudent(stu.id, {
        fullName: editStuName.trim() || stu.fullName,
        studentCode: editStuCode.trim() ? normalizeStudentCode(editStuCode) : stu.studentCode,
        classId: editStuClassId || stu.classId,
        teacherComment: editStuComment,
      });
      setEditingStuId(null);
      setFeedback({
        type: 'ok',
        text: 'Đã cập nhật thông tin học sinh. Toàn bộ điểm số và báo cáo thực hành vẫn được giữ nguyên.',
      });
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
            Học sinh đăng nhập chỉ bằng Họ tên & Mã học sinh. Không cần email hoặc mật khẩu.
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
            onClick={handleExportStudentAccounts}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Xuất Excel TK
          </button>
          <button
            onClick={handlePrintStudentCards}
            disabled={filteredStudents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-800 text-xs font-semibold"
          >
            <Printer className="w-4 h-4" /> In phiếu phát HS
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'warn'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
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

      {/* Excel Preview Drawer with Inline Editing & Duplicate Detection */}
      {showImportPanel && importRows.length > 0 && (
        <div className="bg-white border border-emerald-300 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Xem trước & Chỉnh sửa danh sách Excel ({importRows.length} dòng)
              </h2>
              <p className="text-xs text-slate-600">
                Hệ thống không tự ghi đè học sinh đã tồn tại. Dòng để trống Mã học sinh sẽ được tự sinh mã bảo mật duy nhất.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAutoFillBlankImportCodes}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold hover:bg-indigo-100"
              >
                <Sparkles className="w-3.5 h-3.5" /> Tự sinh mã cho ô trống
              </button>
              <select
                value={activeImportClassId}
                onChange={(e) => setImportTargetClassId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Lớp mặc định: {c.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleConfirmBatchImport}
                disabled={busy || importRows.filter((r) => !r.error && r.fullName.trim()).length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Xác nhận nhập {importRows.filter((r) => !r.error && r.fullName.trim()).length} học sinh hợp lệ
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

          <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-700 sticky top-0">
                <tr>
                  <th className="px-3 py-2 w-12">STT</th>
                  <th className="px-3 py-2">Họ và tên</th>
                  <th className="px-3 py-2">Mã học sinh</th>
                  <th className="px-3 py-2 w-28">Lớp</th>
                  <th className="px-3 py-2">Kiểm tra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {importRows.map((r) => (
                  <tr
                    key={r.rowIndex}
                    className={r.error ? 'bg-rose-50/70' : r.weakWarning ? 'bg-amber-50/60' : ''}
                  >
                    <td className="px-3 py-1.5 font-mono">{r.rowIndex}</td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.fullName}
                        onChange={(e) => handleEditImportRow(r.rowIndex, 'fullName', e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.studentCode}
                        onChange={(e) => handleEditImportRow(r.rowIndex, 'studentCode', e.target.value)}
                        placeholder="(Tự sinh)"
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-xs font-mono uppercase"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.className}
                        onChange={(e) => handleEditImportRow(r.rowIndex, 'className', e.target.value)}
                        placeholder={classes.find((c) => c.id === activeImportClassId)?.name || ''}
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-xs"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      {r.error ? (
                        <span className="text-rose-700 font-semibold">{r.error}</span>
                      ) : r.weakWarning ? (
                        <span className="text-amber-800 font-medium inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Mã dễ đoán
                        </span>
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
        {/* Single Student Form (NO email, NO password) */}
        <form onSubmit={handleCreateStudent} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
          <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-indigo-600" />
            Thêm học sinh thủ công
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
              placeholder="Nguyễn Văn An"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Mã học sinh (tùy chọn)</label>
              <button
                type="button"
                onClick={() => {
                  const cls = classes.find((c) => c.id === activeStuClassId);
                  setStuCode(generateClientStudentCodeSuggestion(cls?.grade || 11));
                }}
                className="text-[11px] font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" /> Tự sinh mã an toàn
              </button>
            </div>
            <input
              value={stuCode}
              onChange={(e) => setStuCode(e.target.value)}
              placeholder="Để trống để tự sinh mã khó đoán"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
            />
            {stuCode.trim() && isWeakOrGuessableCode(stuCode).weak && (
              <p className="text-[11px] text-amber-800 flex items-center gap-1 pt-0.5">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                {isWeakOrGuessableCode(stuCode).reason}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={busy || !activeStuClassId}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Tạo tài khoản học sinh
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
                placeholder="Tìm theo họ tên hoặc mã học sinh..."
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
                      <div className="text-xs font-semibold text-indigo-700 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono bg-indigo-50 px-1.5 py-0.5 rounded">{stu.studentCode}</span>
                        <span>· Lớp {cls?.name || stu.classId}</span>
                        {stu.isWeakCode && (
                          <span
                            title="Mã học sinh dễ đoán — khuyến nghị nhấn Cấp lại mã HS"
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" /> Mã ngắn/dễ đoán
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 truncate mt-1">{stu.fullName}</h3>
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
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <input
                        value={editStuName}
                        onChange={(e) => setEditStuName(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                        placeholder="Họ và tên"
                      />
                      <input
                        value={editStuCode}
                        onChange={(e) => setEditStuCode(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs font-mono uppercase bg-white"
                        placeholder="Mã học sinh"
                      />
                      <select
                        value={editStuClassId}
                        onChange={(e) => setEditStuClassId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            Lớp {c.name}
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
                          setEditStuCode(stu.studentCode);
                          setEditStuClassId(stu.classId);
                          setEditStuComment(stu.teacherComment);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Sửa / Chuyển lớp
                      </button>
                      <button
                        onClick={() => handleReissueStudentCode(stu)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <KeyRound className="w-3 h-3" /> Cấp lại mã HS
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
