import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FlaskConical,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { examPapersToVariants, lmsApi, MonitorRow } from '../../services/lmsApi';
import {
  ActivityType,
  AntiCheatPolicy,
  AnswerReleasePolicy,
  AssignmentConfig,
  CodeDistributionMode,
  ExamAttemptRecord,
  LabReportRecord,
  LmsClass,
  LmsStudentMember,
  ScoreReleasePolicy,
} from '../../types/lms';
import { ExamPaper, ExamSet, GradeLevel, QuestionItem } from '../../types/physics';

interface TeacherAssignmentsMonitorProps {
  section:
    | 'assignments'
    | 'assign-homework'
    | 'assign-test'
    | 'online-exam-admin'
    | 'assign-lab'
    | 'monitoring'
    | 'grading';
  classes: LmsClass[];
  students: LmsStudentMember[];
  assignments: AssignmentConfig[];
  attempts: ExamAttemptRecord[];
  labReports: LabReportRecord[];
  exams: ExamPaper[];
  examSets: ExamSet[];
  questions: QuestionItem[];
  onRefresh: () => void;
}

const ACTIVITY_LABEL: Record<ActivityType, string> = {
  practice: 'Bài tập luyện tập',
  test: 'Bài kiểm tra',
  'online-exam': 'Thi trực tuyến giám sát',
  'lab-practice': 'Thực hành thí nghiệm',
};

const ATTEMPT_STATUS_META: Record<
  ExamAttemptRecord['status'],
  { label: string; badge: string }
> = {
  not_started: { label: 'Chưa vào làm', badge: 'bg-slate-100 text-slate-600' },
  in_progress: { label: 'Đang làm bài', badge: 'bg-sky-50 text-sky-700 border border-sky-200' },
  submitted: { label: 'Đã nộp bài', badge: 'bg-emerald-50 text-emerald-700' },
  auto_submitted: { label: 'Tự nộp hết giờ/vi phạm', badge: 'bg-amber-50 text-amber-800' },
  flagged: { label: 'Cần kiểm tra', badge: 'bg-rose-50 text-rose-700' },
  graded: { label: 'Đã chấm điểm', badge: 'bg-indigo-50 text-indigo-700' },
};

function defaultActivityForSection(sec: TeacherAssignmentsMonitorProps['section']): ActivityType {
  if (sec === 'assign-homework') return 'practice';
  if (sec === 'assign-test') return 'test';
  if (sec === 'online-exam-admin') return 'online-exam';
  if (sec === 'assign-lab') return 'lab-practice';
  return 'online-exam';
}

export const TeacherAssignmentsMonitor: React.FC<TeacherAssignmentsMonitorProps> = ({
  section,
  classes,
  students,
  assignments,
  attempts,
  labReports,
  exams,
  examSets,
  questions,
  onRefresh,
}) => {
  // Creation Wizard state
  const [activityType, setActivityType] = useState<ActivityType>(() =>
    defaultActivityForSection(section)
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [grade, setGrade] = useState<GradeLevel>(11);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(() =>
    classes[0] ? [classes[0].id] : []
  );
  const [targetMode, setTargetMode] = useState<'whole-class' | 'subset'>('whole-class');
  const [targetStudentIds, setTargetStudentIds] = useState<string[]>([]);

  const [sourceKind, setSourceKind] = useState<'exam' | 'examSet'>('exam');
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id || '');
  const [selectedExamSetId, setSelectedExamSetId] = useState(examSets[0]?.id || '');
  const [selectedExperimentId, setSelectedExperimentId] = useState(ALL_EXPERIMENTS[0]?.id || '');
  const [labPrompt, setLabPrompt] = useState(
    'Thiết lập tham số thí nghiệm, đo ít nhất 4 bộ số liệu, nhận xét sai số và tự viết kết luận của em.'
  );

  const [openAt, setOpenAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [closeAt, setCloseAt] = useState(() =>
    new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [allowLateSubmission, setAllowLateSubmission] = useState(false);
  const [requireJoinCode, setRequireJoinCode] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const [distributionMode, setDistributionMode] = useState<CodeDistributionMode>('balanced');
  const [assignedCodesByStudent, setAssignedCodesByStudent] = useState<Record<string, string>>({});
  const [antiCheatPolicy, setAntiCheatPolicy] = useState<AntiCheatPolicy>('warn-and-log');
  const [maxViolations, setMaxViolations] = useState(5);
  const [scoreRelease, setScoreRelease] = useState<ScoreReleasePolicy>('immediate');
  const [answerRelease, setAnswerRelease] = useState<AnswerReleasePolicy>('after-close');
  const [solutionRelease, setSolutionRelease] = useState<AnswerReleasePolicy>('after-close');

  // Monitor & Grading state
  const [activeMonitorAsgId, setActiveMonitorAsgId] = useState<string>(assignments[0]?.id || '');
  const [monitorData, setMonitorData] = useState<{
    assignment: AssignmentConfig;
    rows: MonitorRow[];
    serverNow: string;
  } | null>(null);
  const [inspectAttempt, setInspectAttempt] = useState<ExamAttemptRecord | null>(null);
  const [manualScoreDraft, setManualScoreDraft] = useState('');
  const [manualCommentDraft, setManualCommentDraft] = useState('');
  const [manualReasonDraft, setManualReasonDraft] = useState('');

  // Grading tabs: 'exam-attempts' | 'lab-reports'
  const [gradingTab, setGradingTab] = useState<'exam-attempts' | 'lab-reports'>('exam-attempts');
  const [activeLabReport, setActiveLabReport] = useState<LabReportRecord | null>(null);
  const [rubric, setRubric] = useState({
    hypothesis: 2,
    dataMeasurement: 3,
    graphAnalysis: 2.5,
    conclusion: 2.5,
  });
  const [labFeedback, setLabFeedback] = useState('');

  // Notification Quick Sender
  const [notifClassId, setNotifClassId] = useState(classes[0]?.id || '');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const studentsInSelectedClasses = useMemo(
    () => students.filter((s) => selectedClassIds.includes(s.classId)),
    [students, selectedClassIds]
  );

  const availableCodesForSelection = useMemo(() => {
    if (sourceKind === 'examSet' && selectedExamSetId) {
      const set = examSets.find((s) => s.id === selectedExamSetId);
      if (set && set.codes.length > 0) return set.codes;
    }
    const ex = exams.find((e) => e.id === selectedExamId);
    return [ex?.examCode || '101'];
  }, [sourceKind, selectedExamSetId, selectedExamId, examSets, exams]);

  const loadMonitor = async (asgId: string) => {
    if (!asgId) return;
    setActiveMonitorAsgId(asgId);
    setBusy(true);
    try {
      const res = await lmsApi.getAssignmentMonitor(asgId);
      setMonitorData(res);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không tải được dữ liệu giám sát.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || selectedClassIds.length === 0) {
      setFeedback({ type: 'err', text: 'Vui lòng nhập tiêu đề và chọn ít nhất một lớp học.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      // Auto-sync current local exams & shuffled sets to authoritative server before creating assignment
      if (activityType !== 'lab-practice') {
        const variants = examPapersToVariants(exams, questions);
        if (variants.length > 0) {
          await lmsApi.syncExamVariants(variants);
        }
      }

      const activeSet = sourceKind === 'examSet' ? examSets.find((s) => s.id === selectedExamSetId) : undefined;
      const firstExamId =
        sourceKind === 'examSet' && activeSet?.examIds[0] ? activeSet.examIds[0] : selectedExamId;

      const res = await lmsApi.createAssignment({
        title: title.trim(),
        description: description.trim(),
        activityType,
        grade,
        classIds: selectedClassIds,
        targetStudentIds: targetMode === 'subset' && targetStudentIds.length > 0 ? targetStudentIds : undefined,
        examId: activityType === 'lab-practice' ? undefined : firstExamId,
        examSetId: activityType === 'lab-practice' || sourceKind !== 'examSet' ? undefined : selectedExamSetId,
        experimentId: activityType === 'lab-practice' ? selectedExperimentId : undefined,
        labPrompt: activityType === 'lab-practice' ? labPrompt : undefined,
        openAt: new Date(openAt).toISOString(),
        closeAt: new Date(closeAt).toISOString(),
        durationMinutes: Number(durationMinutes) || 45,
        maxAttempts: Number(maxAttempts) || 1,
        allowLateSubmission,
        requireJoinCode,
        joinCode: requireJoinCode ? joinCode.trim().toUpperCase() || 'VL2026' : undefined,
        distributionMode,
        availableCodes: availableCodesForSelection,
        assignedCodesByStudent: distributionMode === 'assigned' ? assignedCodesByStudent : {},
        antiCheatPolicy,
        maxViolationsBeforeAction: Number(maxViolations) || 5,
        scoreRelease,
        answerRelease,
        solutionRelease,
      });

      setTitle('');
      setDescription('');
      setFeedback({
        type: 'ok',
        text: `Đã giao "${res.assignment.title}" và gửi thông báo tới ${selectedClassIds.length} lớp.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể tạo nhiệm vụ.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLifecycle = async (
    id: string,
    action: 'publish' | 'recall' | 'close' | 'reopen' | 'extend'
  ) => {
    setBusy(true);
    try {
      const extendClose =
        action === 'extend'
          ? new Date(Date.now() + 24 * 3600 * 1000).toISOString()
          : undefined;
      await lmsApi.assignmentLifecycle(id, action, extendClose);
      onRefresh();
      if (activeMonitorAsgId === id) {
        void loadMonitor(id);
      }
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Thao tác thất bại.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    setBusy(true);
    try {
      await lmsApi.deleteAssignment(id);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể xóa bài giao.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExtendAttempt = async (attemptId: string, minutes: number) => {
    setBusy(true);
    try {
      await lmsApi.extendAttempt(attemptId, minutes);
      setFeedback({ type: 'ok', text: `Đã gia hạn thêm ${minutes} phút cho thí sinh.` });
      if (activeMonitorAsgId) void loadMonitor(activeMonitorAsgId);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi gia hạn.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAllowRetry = async (attemptId: string) => {
    setBusy(true);
    try {
      await lmsApi.allowRetryAttempt(attemptId);
      setFeedback({ type: 'ok', text: 'Đã cấp thêm lượt làm bài cho thí sinh.' });
      if (activeMonitorAsgId) void loadMonitor(activeMonitorAsgId);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi cấp lượt thi lại.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveManualGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectAttempt) return;
    setBusy(true);
    try {
      const updated = await lmsApi.gradeAttempt(
        inspectAttempt.id,
        Number(manualScoreDraft),
        manualCommentDraft,
        manualReasonDraft
      );
      setInspectAttempt(updated.attempt);
      setFeedback({ type: 'ok', text: `Đã cập nhật điểm cho ${inspectAttempt.studentName}.` });
      if (activeMonitorAsgId) void loadMonitor(activeMonitorAsgId);
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi lưu điểm.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLabRubric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLabReport) return;
    setBusy(true);
    try {
      const res = await lmsApi.gradeLabReport(activeLabReport.id, rubric, labFeedback);
      setActiveLabReport(res.report);
      setFeedback({
        type: 'ok',
        text: `Đã chấm báo cáo thí nghiệm của ${res.report.studentName}: ${res.report.teacherScore}/10 điểm.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lỗi chấm báo cáo.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) return;
    setBusy(true);
    try {
      await lmsApi.sendNotification({
        classId: notifClassId || undefined,
        title: notifTitle.trim(),
        message: notifMessage.trim(),
      });
      setNotifTitle('');
      setNotifMessage('');
      setFeedback({ type: 'ok', text: 'Đã gửi thông báo học tập tới học sinh.' });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không thể gửi thông báo.' });
    } finally {
      setBusy(false);
    }
  };

  // ==================== GRADING VIEW ====================
  if (section === 'grading') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-indigo-600" />
              Chấm bài, Phản hồi & Chấm Rubric Thí nghiệm
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Xem nhật ký chấm tự động THPT 2025, điều chỉnh điểm kèm lịch sử lý do và chấm báo cáo thực hành theo 4 tiêu chí Rubric.
            </p>
          </div>
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setGradingTab('exam-attempts')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                gradingTab === 'exam-attempts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Bài kiểm tra & Thi trực tuyến ({attempts.length})
            </button>
            <button
              onClick={() => setGradingTab('lab-reports')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                gradingTab === 'lab-reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Báo cáo Thực hành ({labReports.length})
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {gradingTab === 'exam-attempts' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-bold text-slate-900">
                Danh sách bài làm của học sinh
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {attempts.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">Chưa có bài làm nào được nộp.</div>
                ) : (
                  attempts.map((att) => {
                    const meta = ATTEMPT_STATUS_META[att.status];
                    const selected = inspectAttempt?.id === att.id;
                    return (
                      <div
                        key={att.id}
                        className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                          selected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-indigo-700">
                            {att.studentCode} · Mã đề {att.assignedExamCode} · Lần {att.attemptNumber}
                          </div>
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {att.studentName} — {att.assignmentTitle}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Vi phạm focus: {att.violationCount} · Rớt mạng: {att.networkDropCount}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${meta.badge}`}>
                            {meta.label}
                          </span>
                          <div className="text-base font-extrabold font-mono text-sky-700 min-w-[48px] text-right">
                            {att.finalScore ?? att.autoScore ?? '—'}
                          </div>
                          <button
                            onClick={() => {
                              setInspectAttempt(att);
                              setManualScoreDraft(String(att.finalScore ?? att.autoScore ?? 0));
                              setManualCommentDraft(att.teacherComment || '');
                              setManualReasonDraft('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Chấm / Chi tiết
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit">
              {!inspectAttempt ? (
                <div className="text-xs text-slate-500">
                  Chọn một bài làm bên trái để xem nhật ký sự kiện và điều chỉnh điểm kèm nhận xét.
                </div>
              ) : (
                <>
                  <div>
                    <div className="text-xs font-bold text-sky-700 uppercase">
                      {inspectAttempt.studentCode} · Mã đề {inspectAttempt.assignedExamCode}
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5">
                      {inspectAttempt.studentName}
                    </h2>
                    <div className="text-xs text-slate-600">
                      Điểm tự động: <strong className="font-mono">{inspectAttempt.autoScore ?? '—'}</strong> / {inspectAttempt.maxScore}
                    </div>
                  </div>

                  <form onSubmit={handleSaveManualGrade} className="space-y-3 border-t border-slate-100 pt-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">Điểm chốt</label>
                        <input
                          type="number"
                          step="0.05"
                          min={0}
                          max={inspectAttempt.maxScore || 10}
                          value={manualScoreDraft}
                          onChange={(e) => setManualScoreDraft(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-mono font-bold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">Lý do sửa điểm</label>
                        <input
                          value={manualReasonDraft}
                          onChange={(e) => setManualReasonDraft(e.target.value)}
                          placeholder="Chấm phần tự luận..."
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Nhận xét gửi học sinh</label>
                      <textarea
                        rows={2}
                        value={manualCommentDraft}
                        onChange={(e) => setManualCommentDraft(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                    >
                      Lưu điểm & Ghi lịch sử chỉnh sửa
                    </button>
                  </form>

                  {inspectAttempt.scoreHistory.length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-100 pt-3">
                      <div className="text-xs font-bold text-slate-800">Lịch sử điều chỉnh điểm</div>
                      {inspectAttempt.scoreHistory.map((h) => (
                        <div key={h.id} className="text-[11px] bg-slate-50 border border-slate-200 rounded p-2">
                          <strong>{h.previousScore} → {h.newScore}</strong> ({h.reason}) · {h.updatedBy} ·{' '}
                          {new Date(h.updatedAt).toLocaleString('vi-VN')}
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectAttempt.events.length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-100 pt-3">
                      <div className="text-xs font-bold text-slate-800">
                        Nhật ký phòng thi ({inspectAttempt.events.length} sự kiện)
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {inspectAttempt.events.map((ev) => (
                          <div key={ev.id} className="text-[11px] text-slate-600 bg-slate-50 px-2 py-1 rounded">
                            <span className="font-mono text-slate-500">
                              {new Date(ev.timestamp).toLocaleTimeString('vi-VN')}
                            </span>{' '}
                            · <strong>{ev.type}</strong> {ev.detail ? `(${ev.detail})` : ''}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-bold text-slate-900">
                Báo cáo thực hành thí nghiệm đã nộp
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {labReports.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">Chưa có học sinh nộp báo cáo thực hành.</div>
                ) : (
                  labReports.map((rep) => (
                    <div
                      key={rep.id}
                      className={`p-4 flex items-center justify-between gap-3 ${
                        activeLabReport?.id === rep.id ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-700">
                          [{rep.experimentCode}] · {rep.studentCode} · {rep.studentName}
                        </div>
                        <div className="text-sm font-bold text-slate-900 truncate">{rep.experimentTitle}</div>
                        <div className="text-[11px] text-slate-500">
                          {rep.trials.length} bộ số liệu · Nộp lúc {new Date(rep.submittedAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rep.status === 'graded' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono text-xs font-bold">
                            {rep.teacherScore}/10
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[11px] font-semibold">
                            Chờ chấm
                          </span>
                        )}
                        <button
                          onClick={() => {
                            setActiveLabReport(rep);
                            setRubric(
                              rep.rubricScores || {
                                hypothesis: 2,
                                dataMeasurement: 3,
                                graphAnalysis: 2.5,
                                conclusion: 2.5,
                              }
                            );
                            setLabFeedback(rep.teacherFeedback || '');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Xem & Chấm
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              {!activeLabReport ? (
                <div className="text-xs text-slate-500">
                  Chọn một báo cáo thực hành bên trái để xem số liệu đo, kết luận tự viết của học sinh và chấm theo Rubric.
                </div>
              ) : (
                <>
                  <div>
                    <div className="text-xs font-bold text-emerald-700">
                      [{activeLabReport.experimentCode}] · {activeLabReport.studentName} ({activeLabReport.studentCode})
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{activeLabReport.experimentTitle}</h2>
                  </div>

                  <div className="space-y-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                    <div>
                      <strong>Giả thuyết của HS:</strong> {activeLabReport.hypothesis || '—'}
                    </div>
                    <div>
                      <strong>Phân tích sai số & đồ thị:</strong> {activeLabReport.analysisAnswer || '—'}
                    </div>
                    <div>
                      <strong>Kết luận tự viết:</strong> {activeLabReport.conclusion}
                    </div>
                    {activeLabReport.trials.length > 0 && (
                      <div className="pt-1">
                        <strong>Bảng đo ({activeLabReport.trials.length} lần đo):</strong>
                        <div className="mt-1 grid grid-cols-3 gap-1 font-mono text-[11px]">
                          {activeLabReport.trials.slice(0, 6).map((tr) => (
                            <div key={tr.index} className="bg-white px-2 py-1 rounded border border-slate-200">
                              #{tr.index}: x={tr.x}, y={tr.y}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleSaveLabRubric} className="space-y-3 border-t border-slate-100 pt-3">
                    <div className="text-xs font-bold text-slate-900">
                      Chấm điểm Rubric (Tổng 10 điểm) — Hiện tại:{' '}
                      <span className="font-mono text-sky-700">
                        {(
                          rubric.hypothesis +
                          rubric.dataMeasurement +
                          rubric.graphAnalysis +
                          rubric.conclusion
                        ).toFixed(2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">1. Dự đoán / Giả thuyết (0–2)</span>
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={2}
                          value={rubric.hypothesis}
                          onChange={(e) => setRubric((p) => ({ ...p, hypothesis: Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">2. Đo số liệu thực (0–3)</span>
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={3}
                          value={rubric.dataMeasurement}
                          onChange={(e) => setRubric((p) => ({ ...p, dataMeasurement: Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">3. Đồ thị & Sai số (0–2.5)</span>
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={2.5}
                          value={rubric.graphAnalysis}
                          onChange={(e) => setRubric((p) => ({ ...p, graphAnalysis: Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">4. Kết luận khoa học (0–2.5)</span>
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={2.5}
                          value={rubric.conclusion}
                          onChange={(e) => setRubric((p) => ({ ...p, conclusion: Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                        />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={labFeedback}
                      onChange={(e) => setLabFeedback(e.target.value)}
                      placeholder="Nhận xét về kỹ năng đo đạc, xử lý sai số của học sinh..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Lưu điểm Rubric & Gửi phản hồi
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== MONITORING VIEW ====================
  if (section === 'monitoring') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-rose-600" />
              Giám sát Thi Trực tuyến & Phòng Lab Thời gian thực
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Theo dõi trạng thái từng thí sinh, mã đề được phát, thời gian còn lại, tách biệt mất mạng với rời tab và gia hạn/cấp lượt thi lại.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeMonitorAsgId}
              onChange={(e) => void loadMonitor(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold min-w-[240px]"
            >
              <option value="">-- Chọn bài giao cần giám sát --</option>
              {assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  [{ACTIVITY_LABEL[a.activityType]}] {a.title}
                </option>
              ))}
            </select>
            <button
              onClick={() => activeMonitorAsgId && void loadMonitor(activeMonitorAsgId)}
              className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              Làm mới trạng thái
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!monitorData ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="text-sm font-bold text-slate-900">Chọn nhanh bài giao để mở bảng giám sát:</div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {assignments.map((asg) => (
                <button
                  key={asg.id}
                  onClick={() => void loadMonitor(asg.id)}
                  className="text-left p-4 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 space-y-1"
                >
                  <div className="text-[11px] font-bold text-sky-700 uppercase">{ACTIVITY_LABEL[asg.activityType]}</div>
                  <div className="text-sm font-bold text-slate-900">{asg.title}</div>
                  <div className="text-xs text-slate-500">Thời lượng: {asg.durationMinutes} phút · {asg.availableCodes.length} mã đề</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div>
                <div className="text-sm font-bold text-slate-900">{monitorData.assignment.title}</div>
                <div className="text-xs text-slate-600">
                  Tổng thí sinh: {monitorData.rows.length} · Chính sách giám sát: <strong>{monitorData.assignment.antiCheatPolicy}</strong>
                </div>
              </div>
              <div className="text-xs font-mono text-slate-500">
                Server: {new Date(monitorData.serverNow).toLocaleTimeString('vi-VN')}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Học sinh</th>
                    <th className="px-3 py-2.5">Lớp</th>
                    <th className="px-3 py-2.5">Mã đề</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    <th className="px-3 py-2.5">Đã trả lời</th>
                    <th className="px-3 py-2.5">Còn lại</th>
                    <th className="px-3 py-2.5">Vi phạm / Rớt mạng</th>
                    <th className="px-3 py-2.5">Điểm</th>
                    <th className="px-3 py-2.5">Thao tác GV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monitorData.rows.map((row) => {
                    const att = row.attempt;
                    const st = att ? ATTEMPT_STATUS_META[att.status] : ATTEMPT_STATUS_META.not_started;
                    return (
                      <tr key={row.student.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{row.student.fullName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{row.student.studentCode}</div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold">{row.className}</td>
                        <td className="px-3 py-2.5 font-mono font-bold text-indigo-700">
                          {att?.assignedExamCode || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`px-2 py-0.5 rounded font-semibold ${st.badge}`}>{st.label}</span>
                        </td>
                        <td className="px-3 py-2.5 font-mono">{att ? `${row.answeredCount} câu` : '—'}</td>
                        <td className="px-3 py-2.5 font-mono">
                          {att?.status === 'in_progress'
                            ? `${Math.floor(row.remainingSec / 60)}p ${row.remainingSec % 60}s`
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {att ? (
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono ${
                                  att.violationCount > 0 ? 'bg-rose-50 text-rose-700 font-bold' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                Focus/Tab: {att.violationCount}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-mono">
                                Mạng: {att.networkDropCount}
                              </span>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-sky-700">
                          {att?.finalScore ?? att?.autoScore ?? '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {att && (
                            <div className="flex flex-wrap gap-1">
                              {att.status === 'in_progress' && (
                                <button
                                  onClick={() => handleExtendAttempt(att.id, 5)}
                                  className="px-2 py-1 rounded border border-sky-200 bg-sky-50 text-sky-700 font-semibold hover:bg-sky-100"
                                >
                                  +5p
                                </button>
                              )}
                              <button
                                onClick={() => handleAllowRetry(att.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50"
                              >
                                <RotateCcw className="w-3 h-3" /> Cấp thi lại
                              </button>
                              <button
                                onClick={() => setInspectAttempt(att)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100"
                              >
                                <Eye className="w-3 h-3" /> Log ({att.events.length})
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {inspectAttempt && (
          <div className="bg-white border border-indigo-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">
                Nhật ký chi tiết phiên thi: {inspectAttempt.studentName} (Mã đề {inspectAttempt.assignedExamCode})
              </div>
              <button onClick={() => setInspectAttempt(null)} className="text-xs font-semibold text-slate-500">
                Đóng
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {inspectAttempt.events.length === 0 ? (
                <div className="text-slate-500">Không ghi nhận vi phạm hay sự cố nào.</div>
              ) : (
                inspectAttempt.events.map((ev) => (
                  <div key={ev.id} className="p-2 rounded bg-slate-50 border border-slate-200">
                    <span className="font-mono text-slate-500">{new Date(ev.timestamp).toLocaleTimeString('vi-VN')}</span>{' '}
                    · <strong>{ev.type}</strong> {ev.detail ? `— ${ev.detail}` : ''}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== ASSIGNMENTS WIZARD VIEW ====================
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            {activityType === 'lab-practice' ? (
              <FlaskConical className="w-5 h-5 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-sky-600" />
            )}
            Giao bài, Kiểm tra, Thi Trực tuyến & Phân phối Mã đề
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Hỗ trợ 4 hình thức giao việc, 4 chế độ phát nhiều mã đề (1 mã / Ngẫu nhiên / Chia đều cân bằng / Gán từng học sinh), chống gian lận và mở/đóng/gia hạn linh hoạt.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg">
          {(['practice', 'test', 'online-exam', 'lab-practice'] as ActivityType[]).map((t) => (
            <button
              key={t}
              onClick={() => setActivityType(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                activityType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {ACTIVITY_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Assignment Creation Form */}
        <form onSubmit={handleCreateAssignment} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 h-fit">
          <div className="text-sm font-bold text-slate-900">
            Thiết lập {ACTIVITY_LABEL[activityType]}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Tiêu đề bài giao *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Kiểm tra giữa kì I Vật lý 11 - Chương Dao động"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Khối lớp</label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value) as GradeLevel)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                <option value={10}>Vật lý 10</option>
                <option value={11}>Vật lý 11</option>
                <option value={12}>Vật lý 12</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Thời lượng (phút)</label>
              <input
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
          </div>

          {/* Target Classes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Chọn lớp nhận bài *</label>
            <div className="flex flex-wrap gap-1.5">
              {classes.map((c) => {
                const checked = selectedClassIds.includes(c.id);
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() =>
                      setSelectedClassIds((prev) =>
                        prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                      checked
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Lớp {c.name}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 text-xs pt-1">
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  checked={targetMode === 'whole-class'}
                  onChange={() => setTargetMode('whole-class')}
                />
                Toàn bộ học sinh trong lớp
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  checked={targetMode === 'subset'}
                  onChange={() => setTargetMode('subset')}
                />
                Chọn nhóm học sinh cụ thể
              </label>
            </div>
            {targetMode === 'subset' && (
              <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
                {studentsInSelectedClasses.map((s) => (
                  <label key={s.uid} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={targetStudentIds.includes(s.uid)}
                      onChange={() =>
                        setTargetStudentIds((p) =>
                          p.includes(s.uid) ? p.filter((x) => x !== s.uid) : [...p, s.uid]
                        )
                      }
                    />
                    <span>
                      {s.studentCode} · {s.fullName}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Content Source */}
          {activityType === 'lab-practice' ? (
            <div className="space-y-2 p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
              <label className="text-xs font-bold text-emerald-900">Chọn bài Thí nghiệm 2D thực hành</label>
              <select
                value={selectedExperimentId}
                onChange={(e) => setSelectedExperimentId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-emerald-200 bg-white text-xs"
              >
                {ALL_EXPERIMENTS.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    [{ex.code}] {ex.title}
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                value={labPrompt}
                onChange={(e) => setLabPrompt(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-emerald-200 bg-white text-xs"
              />
            </div>
          ) : (
            <div className="space-y-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900">Nguồn đề thi / bộ nhiều mã đề</label>
                <div className="flex gap-2 text-xs">
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="radio"
                      checked={sourceKind === 'exam'}
                      onChange={() => setSourceKind('exam')}
                    />
                    Đề đơn
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="radio"
                      checked={sourceKind === 'examSet'}
                      onChange={() => setSourceKind('examSet')}
                    />
                    Bộ nhiều mã ({examSets.length})
                  </label>
                </div>
              </div>

              {sourceKind === 'examSet' && examSets.length > 0 ? (
                <select
                  value={selectedExamSetId}
                  onChange={(e) => setSelectedExamSetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {examSets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.title} ({set.codes.length} mã: {set.codes.slice(0, 4).join(', ')}...)
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      [Mã {ex.examCode || '101'}] {ex.title} ({ex.questionIds.length} câu)
                    </option>
                  ))}
                </select>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Chiến lược phân phối mã đề</label>
                <select
                  value={distributionMode}
                  onChange={(e) => setDistributionMode(e.target.value as CodeDistributionMode)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <option value="balanced">Chia đều cân bằng giữa các mã đề (Khuyên dùng)</option>
                  <option value="random">Ngẫu nhiên theo từng học sinh</option>
                  <option value="single">Dùng chung 1 mã đề cho cả lớp</option>
                  <option value="assigned">Gán mã đề cố định theo từng học sinh</option>
                </select>
              </div>

              {distributionMode === 'assigned' && studentsInSelectedClasses.length > 0 && (
                <div className="max-h-32 overflow-y-auto space-y-1 bg-white p-2 rounded border border-slate-200">
                  {studentsInSelectedClasses.map((s) => (
                    <div key={s.uid} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate">{s.studentCode} · {s.fullName}</span>
                      <select
                        value={assignedCodesByStudent[s.uid] || availableCodesForSelection[0]}
                        onChange={(e) =>
                          setAssignedCodesByStudent((p) => ({ ...p, [s.uid]: e.target.value }))
                        }
                        className="px-2 py-1 rounded border border-slate-200 font-mono"
                      >
                        {availableCodesForSelection.map((code) => (
                          <option key={code} value={code}>
                            Mã {code}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Schedule & Policies */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Mở từ</label>
              <input
                type="datetime-local"
                value={openAt}
                onChange={(e) => setOpenAt(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Đóng lúc</label>
              <input
                type="datetime-local"
                value={closeAt}
                onChange={(e) => setCloseAt(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Số lần làm tối đa</label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Chính sách giám sát</label>
              <select
                value={antiCheatPolicy}
                onChange={(e) => setAntiCheatPolicy(e.target.value as AntiCheatPolicy)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              >
                <option value="log-only">Chỉ ghi nhận nhật ký</option>
                <option value="warn-and-log">Cảnh báo và ghi log</option>
                <option value="flag-for-review">Đánh dấu cần kiểm tra</option>
                <option value="auto-submit-limit">Tự nộp khi vượt ngưỡng vi phạm</option>
              </select>
            </div>
          </div>

          {antiCheatPolicy === 'auto-submit-limit' && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Ngưỡng vi phạm focus/tab tự nộp</label>
              <input
                type="number"
                min={2}
                max={20}
                value={maxViolations}
                onChange={(e) => setMaxViolations(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Hiện điểm</label>
              <select
                value={scoreRelease}
                onChange={(e) => setScoreRelease(e.target.value as ScoreReleasePolicy)}
                className="w-full px-2 py-1.5 rounded border border-slate-200"
              >
                <option value="immediate">Sau khi nộp</option>
                <option value="after-close">Sau đóng đề</option>
                <option value="manual">GV mở tay</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Hiện đáp án</label>
              <select
                value={answerRelease}
                onChange={(e) => setAnswerRelease(e.target.value as AnswerReleasePolicy)}
                className="w-full px-2 py-1.5 rounded border border-slate-200"
              >
                <option value="after-close">Sau đóng đề</option>
                <option value="immediate">Sau khi nộp</option>
                <option value="never">Không hiện</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Lời giải</label>
              <select
                value={solutionRelease}
                onChange={(e) => setSolutionRelease(e.target.value as AnswerReleasePolicy)}
                className="w-full px-2 py-1.5 rounded border border-slate-200"
              >
                <option value="after-close">Sau đóng đề</option>
                <option value="immediate">Sau khi nộp</option>
                <option value="never">Không hiện</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={allowLateSubmission}
                onChange={(e) => setAllowLateSubmission(e.target.checked)}
              />
              Cho phép nộp muộn
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={requireJoinCode}
                onChange={(e) => setRequireJoinCode(e.target.checked)}
              />
              Yêu cầu mã vào phòng thi
            </label>
          </div>
          {requireJoinCode && (
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Nhập mã vào phòng thi (VD: THI2026)"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono uppercase"
            />
          )}

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Hướng dẫn bổ sung cho học sinh..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />

          <button
            type="submit"
            disabled={busy || selectedClassIds.length === 0}
            className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Phát hành bài giao tới lớp
          </button>
        </form>

        {/* Active Assignments & Notification Quick Sender */}
        <div className="lg:col-span-7 space-y-4">
          <div className="space-y-3">
            {assignments.map((asg) => {
              const targetClassNames = asg.classIds
                .map((cid) => classes.find((c) => c.id === cid)?.name || cid)
                .join(', ');
              const asgAttCount = attempts.filter((a) => a.assignmentId === asg.id).length;
              return (
                <div key={asg.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-sky-700 uppercase">
                      {ACTIVITY_LABEL[asg.activityType]} · Khối {asg.grade}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        asg.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700'
                          : asg.status === 'closed'
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {asg.status === 'published'
                        ? 'Đang mở'
                        : asg.status === 'closed'
                        ? 'Đã đóng'
                        : asg.status === 'recalled'
                        ? 'Đã thu hồi'
                        : 'Nháp'}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-slate-900">{asg.title}</h2>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Lớp: <strong>{targetClassNames}</strong></span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {asg.durationMinutes} phút
                    </span>
                    <span>Hạn: {new Date(asg.closeAt).toLocaleString('vi-VN')}</span>
                    <span>Phân phối mã: <strong>{asg.distributionMode}</strong> ({asg.availableCodes.length} mã)</span>
                    <span>Lượt làm: <strong className="font-mono">{asgAttCount}</strong></span>
                  </div>

                  {asg.requireJoinCode && asg.joinCode && (
                    <div className="text-xs font-mono text-indigo-700 bg-indigo-50 inline-block px-2.5 py-1 rounded">
                      Mã vào phòng thi: <strong>{asg.joinCode}</strong>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => void loadMonitor(asg.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                    >
                      <Activity className="w-3.5 h-3.5" /> Giám sát & Theo dõi
                    </button>
                    <button
                      onClick={() => handleLifecycle(asg.id, 'extend')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Gia hạn +24h
                    </button>
                    {asg.status === 'published' ? (
                      <>
                        <button
                          onClick={() => handleLifecycle(asg.id, 'close')}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100"
                        >
                          Đóng đề
                        </button>
                        <button
                          onClick={() => handleLifecycle(asg.id, 'recall')}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Thu hồi
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => handleLifecycle(asg.id, 'reopen')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mở lại
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteAssignment(asg.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Xóa
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Inline Live Monitor Panel when clicked directly from Assignment card */}
          {monitorData && (
            <div className="bg-white border border-sky-300 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-sky-600" />
                  Theo dõi nhanh: {monitorData.assignment.title}
                </div>
                <button
                  onClick={() => setMonitorData(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Thu gọn
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-700">
                    <tr>
                      <th className="px-2.5 py-2">Học sinh</th>
                      <th className="px-2.5 py-2">Mã đề</th>
                      <th className="px-2.5 py-2">Trạng thái</th>
                      <th className="px-2.5 py-2">Vi phạm / Mạng</th>
                      <th className="px-2.5 py-2">Điểm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monitorData.rows.map((r) => (
                      <tr key={r.student.id}>
                        <td className="px-2.5 py-1.5 font-semibold">{r.student.fullName}</td>
                        <td className="px-2.5 py-1.5 font-mono text-indigo-700">{r.attempt?.assignedExamCode || '—'}</td>
                        <td className="px-2.5 py-1.5">
                          {r.attempt ? ATTEMPT_STATUS_META[r.attempt.status].label : 'Chưa làm'}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono">
                          {r.attempt ? `${r.attempt.violationCount} / ${r.attempt.networkDropCount}` : '—'}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono font-bold text-sky-700">
                          {r.attempt?.finalScore ?? r.attempt?.autoScore ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Teacher Notification Sender */}
          <form onSubmit={handleSendNotification} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600" />
              Gửi thông báo nhắc nhở tới lớp học
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={notifClassId}
                onChange={(e) => setNotifClassId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
              >
                <option value="">Tất cả học sinh</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Lớp {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Tiêu đề thông báo..."
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <input
                required
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                placeholder="Nội dung dặn dò kiểm tra, phòng thí nghiệm..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
              >
                <Send className="w-3.5 h-3.5" /> Gửi
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
