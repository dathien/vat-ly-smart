import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  BarChart2,
  ClipboardCheck,
  Download,
  FileText,
  FlaskConical,
  Printer,
  Users,
} from 'lucide-react';
import {
  AssignmentConfig,
  ExamAttemptRecord,
  LabReportRecord,
  LmsClass,
  LmsStudentMember,
} from '../../types/lms';
import { NavSectionId } from '../../types/physics';
import { exportWordDoc, printWorksheet } from '../../utils/exportUtils';

interface TeacherAnalyticsDashboardProps {
  section: 'teacher-overview' | 'reports';
  classes: LmsClass[];
  students: LmsStudentMember[];
  assignments: AssignmentConfig[];
  attempts: ExamAttemptRecord[];
  labReports: LabReportRecord[];
  onNavigate?: (sec: NavSectionId) => void;
}

export const TeacherAnalyticsDashboard: React.FC<TeacherAnalyticsDashboardProps> = ({
  section,
  classes,
  students,
  assignments,
  attempts,
  labReports,
  onNavigate,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('all');

  const classFilteredStudents = useMemo(
    () =>
      selectedClassId === 'all'
        ? students
        : students.filter((s) => s.classId === selectedClassId),
    [students, selectedClassId]
  );

  const classFilteredAttempts = useMemo(() => {
    const stuSet = new Set(classFilteredStudents.map((s) => s.uid));
    return attempts.filter((a) => (selectedClassId === 'all' ? true : stuSet.has(a.studentUid)));
  }, [attempts, classFilteredStudents, selectedClassId]);

  const gradedAttempts = useMemo(
    () =>
      classFilteredAttempts.filter(
        (a) => a.status !== 'in_progress' && (a.finalScore !== undefined || a.autoScore !== undefined)
      ),
    [classFilteredAttempts]
  );

  const averageScore = useMemo(() => {
    if (gradedAttempts.length === 0) return null;
    const sum = gradedAttempts.reduce((acc, a) => acc + (a.finalScore ?? a.autoScore ?? 0), 0);
    return Number((sum / gradedAttempts.length).toFixed(2));
  }, [gradedAttempts]);

  // Score Distribution Histogram (5 clean factual score ranges, no ranking tiers)
  const histogramBins = useMemo(() => {
    const bins = [
      { label: '0 – 3.9', count: 0, color: '#f43f5e' },
      { label: '4.0 – 5.4', count: 0, color: '#f59e0b' },
      { label: '5.5 – 6.9', count: 0, color: '#0ea5e9' },
      { label: '7.0 – 8.4', count: 0, color: '#2563eb' },
      { label: '8.5 – 10', count: 0, color: '#10b981' },
    ];
    gradedAttempts.forEach((a) => {
      const sc = a.finalScore ?? a.autoScore ?? 0;
      if (sc < 4) bins[0].count += 1;
      else if (sc < 5.5) bins[1].count += 1;
      else if (sc < 7) bins[2].count += 1;
      else if (sc < 8.5) bins[3].count += 1;
      else bins[4].count += 1;
    });
    const maxCount = Math.max(1, ...bins.map((b) => b.count));
    return bins.map((b) => ({ ...b, pct: Math.round((b.count / maxCount) * 100) }));
  }, [gradedAttempts]);

  // Topic Mastery Aggregation
  const topicMastery = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    gradedAttempts.forEach((a) => {
      (a.topicBreakdown || []).forEach((tb) => {
        const cur = map.get(tb.topic) || { sum: 0, count: 0 };
        cur.sum += tb.percent;
        cur.count += 1;
        map.set(tb.topic, cur);
      });
    });
    return Array.from(map.entries()).map(([topic, stat]) => ({
      topic,
      avgPercent: Math.round(stat.sum / stat.count),
    }));
  }, [gradedAttempts]);

  // Per-class Lab Completion & Assignment Progress
  const classSummaryRows = useMemo(() => {
    return classes.map((c) => {
      const clsStudents = students.filter((s) => s.classId === c.id);
      const clsAttempts = attempts.filter((a) => a.classId === c.id && a.status !== 'in_progress');
      const clsLabs = labReports.filter((r) => r.classId === c.id);
      const avg =
        clsAttempts.length > 0
          ? Number(
              (
                clsAttempts.reduce((s, a) => s + (a.finalScore ?? a.autoScore ?? 0), 0) /
                clsAttempts.length
              ).toFixed(2)
            )
          : null;
      return {
        cls: c,
        studentCount: clsStudents.length,
        submittedAttempts: clsAttempts.length,
        labCount: clsLabs.length,
        avgScore: avg,
      };
    });
  }, [classes, students, attempts, labReports]);

  const studentProgressRows = useMemo(() => {
    return classFilteredStudents.map((stu) => {
      const stuAtts = attempts.filter((a) => a.studentUid === stu.uid && a.status !== 'in_progress');
      const stuLabs = labReports.filter((r) => r.studentUid === stu.uid);
      const avg =
        stuAtts.length > 0
          ? Number(
              (
                stuAtts.reduce((s, a) => s + (a.finalScore ?? a.autoScore ?? 0), 0) / stuAtts.length
              ).toFixed(2)
            )
          : null;
      const clsName = classes.find((c) => c.id === stu.classId)?.name || stu.classId;
      return {
        stu,
        clsName,
        attemptCount: stuAtts.length,
        labCount: stuLabs.length,
        completedLabsTotal: stu.completedLabIds.length,
        avg,
      };
    });
  }, [classFilteredStudents, attempts, labReports, classes]);

  const handleExportExcelGradebook = () => {
    const rows = studentProgressRows.map((r, i) => ({
      STT: i + 1,
      MaHS: r.stu.studentCode,
      HoTen: r.stu.fullName,
      Lop: r.clsName,
      SoBaiDaNop: r.attemptCount,
      BaoCaoThucHanh: r.labCount,
      SoThiNghiemHoanThanh: r.completedLabsTotal,
      DiemTrungBinhCacBaiNop: r.avg ?? 'Chưa có dữ liệu',
      NhanXetGiaoVien: r.stu.teacherComment || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ThongKeHocTap');
    XLSX.writeFile(wb, `BaoCao_VatLy2026_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const buildSummaryHtml = () => {
    const rowsHtml = studentProgressRows
      .map(
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${r.stu.studentCode}</td><td>${r.stu.fullName}</td><td>${
            r.clsName
          }</td><td>${r.attemptCount}</td><td>${r.labCount}</td><td>${r.avg ?? '—'}</td><td>${
            r.stu.teacherComment || ''
          }</td></tr>`
      )
      .join('');
    return `
      <p>Tổng số lớp theo dõi: <strong>${classes.length}</strong> — Sĩ số lọc hiện tại: <strong>${
      classFilteredStudents.length
    }</strong> học sinh — Số lượt bài đã chấm: <strong>${gradedAttempts.length}</strong> — Điểm trung bình ghi nhận: <strong>${
      averageScore ?? 'Chưa có'
    }</strong>.</p>
      <p><em>Lưu ý sư phạm: Bảng thống kê phản ánh dữ liệu bài kiểm tra và thực hành trong hệ thống, không xếp loại học lực từ kết quả một bài kiểm tra đơn lẻ.</em></p>
      <table>
        <thead><tr><th>STT</th><th>Mã HS</th><th>Họ và tên</th><th>Lớp</th><th>Bài đã nộp</th><th>Báo cáo TN</th><th>Điểm TB</th><th>Nhận xét GV</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-sky-600" />
            {section === 'teacher-overview'
              ? 'Tổng quan Giảng dạy & Dashboard Giáo viên'
              : 'Phân tích Kết quả & Báo cáo Học tập Chuyên sâu'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Thống kê phân phối điểm, tỉ lệ hoàn thành thí nghiệm thực hành, mức độ nắm vững chủ đề và xuất Excel / Word / In PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
          >
            <option value="all">Tất cả lớp ({students.length} HS)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Lớp {c.name} ({students.filter((s) => s.classId === c.id).length} HS)
              </option>
            ))}
          </select>
          <button
            onClick={handleExportExcelGradebook}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" /> Xuất Excel (.xlsx)
          </button>
          <button
            onClick={() =>
              exportWordDoc(
                'Báo cáo Thống kê Giảng dạy & Thực hành Vật lý 2026',
                buildSummaryHtml(),
                `BaoCao_GiangDay_VatLy_${new Date().toISOString().slice(0, 10)}.docx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" /> Xuất Word (.docx)
          </button>
          <button
            onClick={() =>
              printWorksheet('Báo cáo Thống kê Giảng dạy & Thực hành Vật lý THPT', buildSummaryHtml())
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" /> In / Lưu PDF
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-600" /> Lớp phụ trách
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">{classes.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Học sinh đang lọc</div>
          <div className="text-2xl font-extrabold font-mono text-indigo-700 mt-1">
            {classFilteredStudents.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" /> Bài đã giao
          </div>
          <div className="text-2xl font-extrabold font-mono text-emerald-700 mt-1">
            {assignments.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 text-cyan-600" /> Báo cáo thực hành
          </div>
          <div className="text-2xl font-extrabold font-mono text-cyan-700 mt-1">{labReports.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-amber-600" /> Điểm TB các bài chấm
          </div>
          <div className="text-2xl font-extrabold font-mono text-sky-700 mt-1">
            {averageScore ?? '—'}
          </div>
        </div>
      </div>

      {/* Quick Actions on Overview */}
      {section === 'teacher-overview' && onNavigate && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            onClick={() => onNavigate('classes')}
            className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-sky-400 text-left space-y-1"
          >
            <div className="text-xs font-bold text-sky-700">Lớp & Học sinh</div>
            <div className="text-xs text-slate-600">Tạo lớp, nhập Excel học sinh, cấp mã học sinh</div>
          </button>
          <button
            onClick={() => onNavigate('online-exam-admin')}
            className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-sky-400 text-left space-y-1"
          >
            <div className="text-xs font-bold text-indigo-700">Tổ chức Thi Trực tuyến</div>
            <div className="text-xs text-slate-600">Phát nhiều mã đề, thiết lập chống gian lận</div>
          </button>
          <button
            onClick={() => onNavigate('monitoring')}
            className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-sky-400 text-left space-y-1"
          >
            <div className="text-xs font-bold text-rose-700">Giám sát Phòng thi</div>
            <div className="text-xs text-slate-600">Xem học sinh đang làm bài & gia hạn thời gian</div>
          </button>
          <button
            onClick={() => onNavigate('grading')}
            className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-sky-400 text-left space-y-1"
          >
            <div className="text-xs font-bold text-emerald-700">Chấm Rubric Thực hành</div>
            <div className="text-xs text-slate-600">Chấm báo cáo thí nghiệm & sửa điểm có nhật ký</div>
          </button>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Score Distribution Histogram */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Phổ điểm các bài kiểm tra đã chấm</h2>
            <span className="text-xs text-slate-500 font-mono">{gradedAttempts.length} bài</span>
          </div>
          {gradedAttempts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Chưa có bài kiểm tra nào được nộp để dựng phổ điểm.
            </div>
          ) : (
            <div className="space-y-2.5 pt-2">
              {histogramBins.map((bin) => (
                <div key={bin.label} className="flex items-center gap-3 text-xs">
                  <span className="w-16 font-mono font-semibold text-slate-700 shrink-0">{bin.label}</span>
                  <div className="flex-1 bg-slate-100 h-6 rounded-lg overflow-hidden">
                    <div
                      className="h-full rounded-lg transition-all"
                      style={{ width: `${bin.pct}%`, backgroundColor: bin.color }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800">{bin.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Topic Mastery & Lab Completion */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Mức độ hoàn thành theo Chương / Chủ đề</h2>
          {topicMastery.length === 0 ? (
            <div className="py-4 text-xs text-slate-500">
              Chưa có dữ liệu phân rã theo chủ đề từ các lượt nộp bài.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topicMastery.map((tm) => (
                <div key={tm.topic} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span className="truncate">{tm.topic}</span>
                    <span className="font-mono text-sky-700">{tm.avgPercent}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-600 rounded-full"
                      style={{ width: `${tm.avgPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-bold text-slate-800">Tổng hợp thực hành theo từng lớp</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {classSummaryRows.map((row) => (
                <div key={row.cls.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-bold text-slate-900">Lớp {row.cls.name}</div>
                  <div className="text-slate-600 mt-0.5">Sĩ số: {row.studentCount} · Bài nộp: {row.submittedAttempts}</div>
                  <div className="text-emerald-700 font-semibold">Báo cáo Lab: {row.labCount}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Student Progress Table (no academic tier ranking) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Bảng tổng hợp tiến độ từng học sinh</h2>
          <span className="text-[11px] text-slate-500">
            Chỉ hiển thị số liệu kiểm tra & thực hành thực tế, không gán nhãn xếp loại học lực từ 1 bài kiểm tra.
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Mã HS</th>
                <th className="px-4 py-2.5">Họ tên</th>
                <th className="px-4 py-2.5">Lớp</th>
                <th className="px-4 py-2.5">Bài kiểm tra đã nộp</th>
                <th className="px-4 py-2.5">Báo cáo thực hành</th>
                <th className="px-4 py-2.5">TN đã chạm</th>
                <th className="px-4 py-2.5">Điểm TB bài nộp</th>
                <th className="px-4 py-2.5">Nhận xét GV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {studentProgressRows.map((r) => (
                <tr key={r.stu.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-semibold text-indigo-700">{r.stu.studentCode}</td>
                  <td className="px-4 py-2.5 font-bold text-slate-900">{r.stu.fullName}</td>
                  <td className="px-4 py-2.5">{r.clsName}</td>
                  <td className="px-4 py-2.5 font-mono">{r.attemptCount}</td>
                  <td className="px-4 py-2.5 font-mono">{r.labCount}</td>
                  <td className="px-4 py-2.5 font-mono">{r.completedLabsTotal}</td>
                  <td className="px-4 py-2.5 font-mono font-bold text-sky-700">{r.avg ?? '—'}</td>
                  <td className="px-4 py-2.5 text-slate-600">{r.stu.teacherComment || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
