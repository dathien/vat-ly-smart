import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FlaskConical,
  LogOut,
  Play,
  Users,
} from 'lucide-react';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { lmsApi } from '../../services/lmsApi';
import {
  ActivityType,
  AssignmentConfig,
  AuthUserProfile,
  ExamAttemptRecord,
  LabReportRecord,
  LmsClass,
  TeacherNotification,
} from '../../types/lms';
import { NavSectionId } from '../../types/physics';

interface StudentWorkspaceProps {
  section:
    | 'student-overview'
    | 'student-tasks'
    | 'student-lab-reports'
    | 'student-notifications'
    | 'results';
  currentUser: AuthUserProfile;
  classes: LmsClass[];
  assignments: AssignmentConfig[];
  attempts: ExamAttemptRecord[];
  labReports: LabReportRecord[];
  notifications: TeacherNotification[];
  onRefresh: () => void;
  onEnterExamRoom: (assignmentId: string, reviewAttemptId?: string) => void;
  onOpenExperiment: (expId: string) => void;
  onNavigate: (sec: NavSectionId) => void;
  onLoggedOut?: () => void;
}

const ACTIVITY_META: Record<ActivityType, { label: string; color: string }> = {
  practice: { label: 'Bài tập luyện tập', color: 'bg-sky-50 text-sky-700 border-sky-200' },
  test: { label: 'Bài kiểm tra', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  'online-exam': { label: 'Thi trực tuyến', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  'lab-practice': { label: 'Thực hành thí nghiệm', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const StudentWorkspace: React.FC<StudentWorkspaceProps> = ({
  section,
  currentUser,
  classes,
  assignments,
  attempts,
  labReports,
  notifications,
  onRefresh,
  onEnterExamRoom,
  onOpenExperiment,
  onNavigate,
  onLoggedOut,
}) => {
  const [taskFilter, setTaskFilter] = useState<'all' | ActivityType>('all');

  const unreadNotifs = useMemo(
    () => notifications.filter((n) => !n.readByUids.includes(currentUser.uid)),
    [notifications, currentUser.uid]
  );

  const filteredAssignments = useMemo(
    () =>
      taskFilter === 'all'
        ? assignments
        : assignments.filter((a) => a.activityType === taskFilter),
    [assignments, taskFilter]
  );

  const teacherNamesText = useMemo(
    () =>
      Array.from(new Set(classes.map((c) => c.teacherName).filter(Boolean))).join(', ') ||
      'Đang cập nhật',
    [classes]
  );

  const completedAssignmentCount = useMemo(() => {
    return assignments.filter((asg) => {
      if (asg.activityType === 'lab-practice') {
        return labReports.some(
          (r) =>
            r.assignmentId === asg.id ||
            (asg.experimentId && r.experimentId === asg.experimentId)
        );
      }
      return attempts.some(
        (a) => a.assignmentId === asg.id && a.status !== 'in_progress'
      );
    }).length;
  }, [assignments, attempts, labReports]);

  const progressPct =
    assignments.length > 0
      ? Math.round((completedAssignmentCount / assignments.length) * 100)
      : 0;

  const handleMarkNotifRead = async (id: string) => {
    try {
      await lmsApi.markNotificationRead(id);
      onRefresh();
    } catch {
      // ignore
    }
  };

  // ==================== NOTIFICATIONS ====================
  if (section === 'student-notifications') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-5 h-5 text-indigo-600" />
              Thông báo từ Giáo viên
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Thông báo bài giao mới, lịch kiểm tra trực tuyến và phản hồi kết quả học tập.
            </p>
          </div>
          <span className="px-3 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
            {unreadNotifs.length} chưa đọc
          </span>
        </div>

        <div className="space-y-2.5">
          {notifications.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
              Hiện chưa có thông báo mới nào dành cho lớp của em.
            </div>
          ) : (
            notifications.map((n) => {
              const isRead = n.readByUids.includes(currentUser.uid);
              return (
                <div
                  key={n.id}
                  className={`bg-white border rounded-xl p-4 flex flex-wrap items-start justify-between gap-3 ${
                    isRead ? 'border-slate-200' : 'border-sky-300 bg-sky-50/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">
                      <strong>{n.teacherName}</strong> · {new Date(n.createdAt).toLocaleString('vi-VN')}
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{n.title}</h2>
                    <p className="text-sm text-slate-700">{n.message}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.assignmentId && (
                      <button
                        onClick={() => onEnterExamRoom(n.assignmentId!)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
                      >
                        Mở bài
                      </button>
                    )}
                    {!isRead && (
                      <button
                        onClick={() => void handleMarkNotifRead(n.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ==================== LAB REPORTS HISTORY ====================
  if (section === 'student-lab-reports') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-emerald-600" />
              Báo cáo Thực hành Thí nghiệm đã nộp
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Theo dõi các báo cáo thí nghiệm em đã thực hiện ở mục Chương trình học hoặc Phòng Lab và điểm Rubric giáo viên chấm.
            </p>
          </div>
          <button
            onClick={() => onNavigate('lab-hub')}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            Vào Phòng Lab thực hành
          </button>
        </div>

        {labReports.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
            Em chưa nộp báo cáo thực hành nào. Hãy vào bài học (Vật lý 10/11/12) → Tab <strong>7. Báo cáo thực hành</strong> để đo số liệu và nộp báo cáo.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {labReports.map((rep) => (
              <div key={rep.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-700 font-mono">[{rep.experimentCode}] · Khối {rep.grade}</span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      rep.status === 'graded'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {rep.status === 'graded' ? `Đã chấm: ${rep.teacherScore}/10` : 'Chờ giáo viên chấm'}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{rep.experimentTitle}</h2>
                <div className="text-xs text-slate-600">
                  <strong>Giả thuyết:</strong> {rep.hypothesis || '—'}
                </div>
                <div className="text-xs text-slate-700">
                  <strong>Kết luận của em:</strong> {rep.conclusion}
                </div>
                {rep.rubricScores && (
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-200 font-mono">
                    <div>Giả thuyết: {rep.rubricScores.hypothesis}/2</div>
                    <div>Số liệu đo: {rep.rubricScores.dataMeasurement}/3</div>
                    <div>Đồ thị/Sai số: {rep.rubricScores.graphAnalysis}/2.5</div>
                    <div>Kết luận: {rep.rubricScores.conclusion}/2.5</div>
                  </div>
                )}
                {rep.teacherFeedback && (
                  <div className="text-xs p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-900">
                    <strong>Nhận xét GV:</strong> {rep.teacherFeedback}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== RESULTS REVIEW ====================
  if (section === 'results') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-sky-600" />
            Kết quả Kiểm tra & Lịch sử Làm bài
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Xem điểm số (theo chính sách công bố của giáo viên), nhận xét và mở lại bài làm để ôn tập lời giải.
          </p>
        </div>

        {attempts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
            Em chưa có lượt làm bài kiểm tra trực tuyến nào.
          </div>
        ) : (
          <div className="space-y-3">
            {attempts.map((att) => (
              <div
                key={att.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-indigo-700">
                    Mã đề {att.assignedExamCode} · Lần {att.attemptNumber} ·{' '}
                    {att.submittedAt ? new Date(att.submittedAt).toLocaleString('vi-VN') : 'Đang làm bài'}
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{att.assignmentTitle}</h2>
                  {att.teacherComment && (
                    <div className="text-xs text-slate-700">
                      <strong>Nhận xét GV:</strong> {att.teacherComment}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Điểm số</div>
                    <div className="text-xl font-extrabold font-mono text-sky-700">
                      {att.finalScore ?? att.autoScore ?? 'Chờ công bố'}
                    </div>
                  </div>
                  {att.status === 'in_progress' ? (
                    <button
                      onClick={() => onEnterExamRoom(att.assignmentId)}
                      className="px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold"
                    >
                      Tiếp tục làm
                    </button>
                  ) : (
                    <button
                      onClick={() => onEnterExamRoom(att.assignmentId, att.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" /> Xem lại bài
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== OVERVIEW OR TASKS ====================
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            Góc Học sinh · Mã học sinh: {currentUser.studentCode || currentUser.username}
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {section === 'student-overview'
              ? currentUser.displayName
              : 'Bài tập, Kiểm tra & Thi Trực tuyến được giao'}
          </h1>
          <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
            <span>
              Lớp đang học:{' '}
              <strong>{classes.map((c) => c.name).join(', ') || 'Chưa được phân lớp'}</strong>
            </span>
            <span>
              Giáo viên phụ trách: <strong>{teacherNamesText}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('lab-hub')}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FlaskConical className="w-3.5 h-3.5" /> Phòng Lab 2D
          </button>
          <button
            type="button"
            onClick={() => onNavigate('space-3d')}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            Mô phỏng 3D
          </button>
          {onLoggedOut && (
            <button
              type="button"
              onClick={async () => {
                await lmsApi.logout();
                onLoggedOut();
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Đăng xuất
            </button>
          )}
        </div>
      </div>

      {section === 'student-overview' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-600" /> Lớp đang học
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">{classes.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-indigo-600" /> Nhiệm vụ được giao
              </div>
              <div className="text-2xl font-extrabold font-mono text-indigo-700 mt-1">{assignments.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-emerald-600" /> Báo cáo thực hành
              </div>
              <div className="text-2xl font-extrabold font-mono text-emerald-700 mt-1">{labReports.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-amber-600" /> Thông báo mới
              </div>
              <div className="text-2xl font-extrabold font-mono text-amber-700 mt-1">{unreadNotifs.length}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-700">Tiến độ hoàn thành nhiệm vụ</span>
              <span className="font-mono text-indigo-700">
                {completedAssignmentCount}/{assignments.length} ({progressPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'all', label: `Tất cả (${assignments.length})` },
          { id: 'online-exam', label: 'Thi trực tuyến' },
          { id: 'test', label: 'Bài kiểm tra' },
          { id: 'practice', label: 'Bài tập luyện tập' },
          { id: 'lab-practice', label: 'Thực hành thí nghiệm' },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setTaskFilter(f.id as 'all' | ActivityType)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              taskFilter === f.id
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Assignments Grid */}
      {filteredAssignments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
          Hiện chưa có nhiệm vụ nào được giao cho lớp của em. Vui lòng liên hệ giáo viên nếu chưa thấy lớp học.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAssignments.map((asg) => {
            const meta = ACTIVITY_META[asg.activityType];
            const myAtts = attempts.filter((a) => a.assignmentId === asg.id);
            const latestAtt = myAtts[myAtts.length - 1];
            const exp = asg.experimentId
              ? ALL_EXPERIMENTS.find((e) => e.id === asg.experimentId)
              : undefined;
            const myLabDone =
              asg.experimentId &&
              labReports.some((r) => r.experimentId === asg.experimentId || r.assignmentId === asg.id);

            return (
              <div key={asg.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`px-2 py-0.5 rounded border font-semibold ${meta.color}`}>
                      {meta.label}
                    </span>
                    <span className="font-mono text-slate-500">Khối {asg.grade}</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{asg.title}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {asg.description || asg.labPrompt || 'Hoàn thành nhiệm vụ đúng hạn theo hướng dẫn của giáo viên.'}
                  </p>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {asg.durationMinutes} phút
                    </span>
                    <span>Hạn: {new Date(asg.closeAt).toLocaleString('vi-VN')}</span>
                    <span>Lượt đã làm: {myAtts.length}/{asg.maxAttempts}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {asg.activityType === 'lab-practice' && exp ? (
                    <>
                      <button
                        onClick={() => onOpenExperiment(exp.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <FlaskConical className="w-3.5 h-3.5" /> Mở thí nghiệm [{exp.code}]
                      </button>
                      {myLabDone && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Đã nộp báo cáo
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      {(!latestAtt ||
                        latestAtt.status === 'in_progress' ||
                        myAtts.length < asg.maxAttempts) && (
                        <button
                          onClick={() => onEnterExamRoom(asg.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {latestAtt?.status === 'in_progress' ? 'Tiếp tục làm bài' : 'Vào làm bài'}
                        </button>
                      )}
                      {latestAtt && latestAtt.status !== 'in_progress' && (
                        <button
                          onClick={() => onEnterExamRoom(asg.id, latestAtt.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Xem kết quả ({latestAtt.finalScore ?? latestAtt.autoScore ?? '—'})
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
