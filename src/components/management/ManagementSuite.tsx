import React, { useState } from 'react';
import { BarChart2, CheckCircle2, ClipboardList, Download, Plus, ShieldCheck, UserCheck, Users } from 'lucide-react';
import {
  AssignmentTask,
  ClassGroup,
  ExamResult,
  GradeLevel,
  StudentRecord,
  UserAccount,
  UserRole,
} from '../../types/physics';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { exportCSVExcel, exportWordDoc } from '../../utils/exportUtils';

interface ManagementSuiteProps {
  section: 'classes' | 'students' | 'assignments' | 'reports' | 'account';
  currentUser: UserAccount;
  accounts: UserAccount[];
  onSwitchAccount: (acc: UserAccount) => void;
  classes: ClassGroup[];
  onAddClass: (cls: ClassGroup) => void;
  students: StudentRecord[];
  onUpdateStudentComment: (studentId: string, comment: string) => void;
  assignments: AssignmentTask[];
  onAddAssignment: (task: AssignmentTask) => void;
  onMarkSubmitted: (taskId: string, studentId: string) => void;
  onOpenExperiment: (expId: string) => void;
  results: ExamResult[];
}

const ROLE_TEXT: Record<UserRole, string> = {
  teacher: 'Giáo viên',
  student: 'Học sinh',
  parent: 'Phụ huynh',
};

export const ManagementSuite: React.FC<ManagementSuiteProps> = ({
  section,
  currentUser,
  accounts,
  onSwitchAccount,
  classes,
  onAddClass,
  students,
  onUpdateStudentComment,
  assignments,
  onAddAssignment,
  onMarkSubmitted,
  onOpenExperiment,
  results,
}) => {
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState<GradeLevel>(11);
  const [clsNote, setClsNote] = useState('');

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskClassId, setTaskClassId] = useState(classes[0]?.id || 'cls-11a1');
  const [taskExpId, setTaskExpId] = useState(ALL_EXPERIMENTS[0].id);
  const [taskDue, setTaskDue] = useState('2026-12-05');
  const [taskInstructions, setTaskInstructions] = useState('');

  if (section === 'classes') {
    const handleAddClass = (e: React.FormEvent) => {
      e.preventDefault();
      if (!clsName.trim()) return;
      onAddClass({
        id: `cls-${Date.now()}`,
        name: clsName.trim(),
        grade: clsGrade,
        academicYear: '2025–2026',
        teacherNote: clsNote.trim() || 'Lớp học thực hành Vật lý theo Chương trình GDPT 2018.',
      });
      setClsName('');
      setClsNote('');
    };

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-sky-600" />
            Quản lý Lớp học Vật lý THPT
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Tổ chức danh sách các lớp khối 10, 11, 12, sĩ số học sinh và ghi chú tiến độ chuyên môn.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {currentUser.role === 'teacher' && (
            <form onSubmit={handleAddClass} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3 h-fit">
              <div className="text-sm font-bold text-slate-900">Tạo lớp học mới</div>
              <input
                required
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                placeholder="Tên lớp (VD: 11A2)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <select
                value={clsGrade}
                onChange={(e) => setClsGrade(Number(e.target.value) as GradeLevel)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              >
                <option value={10}>Khối 10</option>
                <option value={11}>Khối 11</option>
                <option value={12}>Khối 12</option>
              </select>
              <textarea
                rows={3}
                value={clsNote}
                onChange={(e) => setClsNote(e.target.value)}
                placeholder="Ghi chú trọng tâm giảng dạy..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm lớp học
              </button>
            </form>
          )}

          <div className={`${currentUser.role === 'teacher' ? 'lg:col-span-8' : 'lg:col-span-12'} grid grid-cols-1 md:grid-cols-2 gap-4`}>
            {classes.map((c) => {
              const count = students.filter((s) => s.classId === c.id).length;
              return (
                <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-sky-700">Khối {c.grade} · {c.academicYear}</span>
                    <span className="font-mono">{count} học sinh</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">Lớp {c.name}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{c.teacherNote}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'students') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-600" />
              Quản lý Học sinh & Đánh giá Quá trình
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Theo dõi số bài thí nghiệm đã hoàn thành, điểm trung bình và cập nhật nhận xét của giáo viên gửi tới phụ huynh.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {students.map((st) => {
            const cls = classes.find((c) => c.id === st.classId);
            const isEditing = editingCommentId === st.id;
            return (
              <div key={st.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-indigo-700">
                      {st.code} · Lớp {cls?.name || st.classId} · Phụ huynh: {st.parentName}
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5">{st.name}</h2>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Điểm TB</div>
                    <div className="text-lg font-bold font-mono text-sky-700">{st.averageScore}</div>
                  </div>
                </div>
                <div className="text-xs text-slate-600">
                  <strong>Thí nghiệm đã hoàn thành ({st.completedLabIds.length}):</strong>{' '}
                  <span className="font-mono">{st.completedLabIds.join(', ')}</span>
                </div>
                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          onUpdateStudentComment(st.id, commentDraft);
                          setEditingCommentId(null);
                        }}
                        className="px-3 py-1 rounded bg-sky-600 text-white text-xs font-semibold"
                      >
                        Lưu nhận xét
                      </button>
                      <button
                        onClick={() => setEditingCommentId(null)}
                        className="px-3 py-1 rounded border border-slate-200 text-xs"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start justify-between gap-2">
                    <div>
                      <strong>Nhận xét GV:</strong> {st.teacherComment}
                    </div>
                    {currentUser.role === 'teacher' && (
                      <button
                        onClick={() => {
                          setEditingCommentId(st.id);
                          setCommentDraft(st.teacherComment);
                        }}
                        className="text-sky-700 font-semibold shrink-0 hover:underline"
                      >
                        Sửa
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'assignments') {
    const handleAddTask = (e: React.FormEvent) => {
      e.preventDefault();
      if (!taskTitle.trim()) return;
      onAddAssignment({
        id: `asg-${Date.now()}`,
        title: taskTitle.trim(),
        classId: taskClassId,
        experimentId: taskExpId,
        dueDate: taskDue,
        instructions: taskInstructions.trim() || 'Tiến hành đo ít nhất 3 bộ số liệu và lưu kết luận thực nghiệm.',
        submittedStudentIds: [],
      });
      setTaskTitle('');
      setTaskInstructions('');
    };

    const activeStudentId = currentUser.linkedStudentId || 'stu-01';

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-600" />
            Giao Nhiệm vụ Thực hành & Theo dõi Nộp bài
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Giáo viên giao nhiệm vụ thí nghiệm trực tiếp tới từng lớp; học sinh mở phòng Lab thực hiện và xác nhận nộp kết quả.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {currentUser.role === 'teacher' && (
            <form onSubmit={handleAddTask} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3 h-fit">
              <div className="text-sm font-bold text-slate-900">Giao nhiệm vụ mới</div>
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Tiêu đề nhiệm vụ thực hành..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <select
                value={taskClassId}
                onChange={(e) => setTaskClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Lớp {c.name} (Khối {c.grade})
                  </option>
                ))}
              </select>
              <select
                value={taskExpId}
                onChange={(e) => setTaskExpId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              >
                {ALL_EXPERIMENTS.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    [{ex.code}] {ex.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
              <textarea
                rows={3}
                value={taskInstructions}
                onChange={(e) => setTaskInstructions(e.target.value)}
                placeholder="Yêu cầu cụ thể cho học sinh..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                Giao nhiệm vụ
              </button>
            </form>
          )}

          <div className={`${currentUser.role === 'teacher' ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-3`}>
            {assignments.map((task) => {
              const cls = classes.find((c) => c.id === task.classId);
              const exp = ALL_EXPERIMENTS.find((e) => e.id === task.experimentId);
              const submitted = task.submittedStudentIds.includes(activeStudentId);
              return (
                <div key={task.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-emerald-700">
                      Lớp {cls?.name || task.classId} · Hạn nộp: {task.dueDate}
                    </span>
                    <span className="font-mono">Đã nộp: {task.submittedStudentIds.length} HS</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{task.title}</h2>
                  <p className="text-xs text-slate-700 leading-relaxed">{task.instructions}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    {exp && (
                      <button
                        onClick={() => onOpenExperiment(exp.id)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
                      >
                        Mở thí nghiệm [{exp.code}]
                      </button>
                    )}
                    {currentUser.role === 'student' && (
                      <button
                        onClick={() => onMarkSubmitted(task.id, activeStudentId)}
                        disabled={submitted}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          submitted
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {submitted ? 'Đã nộp nhiệm vụ' : 'Xác nhận hoàn thành & Nộp'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'reports') {
    const avgScore = results.length
      ? (results.reduce((s, r) => s + r.score, 0) / results.length).toFixed(2)
      : '0';

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-sky-600 shrink-0" />
              Báo cáo Tổng hợp Giảng dạy & Thực hành
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Tổng hợp số liệu lớp học, tỉ lệ hoàn thành thí nghiệm và xuất báo cáo Word / Excel.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={() =>
                exportCSVExcel(
                  ['Mã HS', 'Họ tên', 'Lớp', 'Số TN hoàn thành', 'Điểm TB', 'Nhận xét'],
                  students.map((s) => [
                    s.code,
                    s.name,
                    classes.find((c) => c.id === s.classId)?.name || s.classId,
                    s.completedLabIds.length,
                    s.averageScore,
                    s.teacherComment,
                  ]),
                  'bao-cao-lop-vat-ly.csv'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel
            </button>
            <button
              onClick={() =>
                exportWordDoc(
                  'Báo cáo Tổng hợp Thực hành Vật lý THPT',
                  `<p>Tổng số lớp: ${classes.length} — Tổng học sinh: ${students.length} — Điểm kiểm tra TB: ${avgScore}</p>` +
                    `<table><thead><tr><th>Họ tên</th><th>Số TN</th><th>Điểm TB</th><th>Nhận xét GV</th></tr></thead><tbody>${students
                      .map(
                        (s) =>
                          `<tr><td>${s.name}</td><td>${s.completedLabIds.length}</td><td>${s.averageScore}</td><td>${s.teacherComment}</td></tr>`
                      )
                      .join('')}</tbody></table>`,
                  'bao-cao-tong-hop-vat-ly.docx'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Word
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Tổng số lớp học</div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-1">{classes.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Học sinh theo dõi</div>
            <div className="text-2xl font-bold font-mono text-sky-700 mt-1">{students.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Nhiệm vụ đã giao</div>
            <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">{assignments.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Điểm trung bình chung</div>
            <div className="text-2xl font-bold font-mono text-indigo-700 mt-1">{avgScore}</div>
          </div>
        </div>
      </div>
    );
  }

  // section === 'account'
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-sky-600" />
          Tài khoản & Phân quyền Hệ sinh thái PHYSICS LAB SMART 2026
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Chuyển đổi nhanh giữa 3 cổng truy cập thực tế để trải nghiệm đầy đủ phân quyền Giáo viên – Học sinh – Phụ huynh.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {accounts.map((acc) => {
          const active = acc.id === currentUser.id;
          return (
            <div
              key={acc.id}
              className={`bg-white rounded-xl p-5 border flex flex-col justify-between gap-4 ${
                active ? 'border-sky-500 ring-2 ring-sky-100' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-sky-700 uppercase tracking-wider">
                  Vai trò: {ROLE_TEXT[acc.role]}
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-1">{acc.name}</h2>
                <div className="text-xs text-slate-500 mt-0.5">{acc.title}</div>
                <div className="text-xs font-mono text-slate-500 mt-2">{acc.email}</div>
                <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                  {acc.role === 'teacher'
                    ? 'Toàn quyền: Trình diễn Lab, vẽ hình, soạn đề, trộn đề, giao nhiệm vụ, quản lý lớp & xuất học liệu.'
                    : acc.role === 'student'
                    ? 'Khám phá thí nghiệm, thực hành quy trình 10 bước, làm bài tập, giải công thức và nộp nhiệm vụ.'
                    : 'Chỉ xem kết quả học tập, tiến độ thực hành và nhận xét của giáo viên dành cho học sinh Nguyễn Minh Anh.'}
                </p>
              </div>
              <button
                onClick={() => onSwitchAccount(acc)}
                className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {active ? 'Đang sử dụng tài khoản này' : `Chuyển sang ${ROLE_TEXT[acc.role]}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
