import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flag,
  KeyRound,
  Send,
  ShieldAlert,
  Wifi,
  WifiOff,
  ZoomIn,
} from 'lucide-react';
import { lmsApi, ReviewAttemptResponse } from '../../services/lmsApi';
import {
  AntiCheatEventType,
  AssignmentConfig,
  ExamAttemptRecord,
  SanitizedExamPayload,
  StudentAttemptAnswers,
} from '../../types/lms';
import { stripOptionPrefix } from '../../utils/examShuffleEngine';
import { MathText } from '../common/MathText';
import { graphDataToSvgString } from '../common/PhysicsVisuals';

interface OnlineExamRoomProps {
  assignmentId: string | null;
  reviewAttemptId?: string | null;
  availableAssignments: AssignmentConfig[];
  onBackToTasks: () => void;
  onFinished?: () => void;
}

const DRAFT_KEY_PREFIX = 'pls2026_exam_draft_';

function isQuestionAnswered(
  q: SanitizedExamPayload['questions'][number],
  answers: StudentAttemptAnswers
): boolean {
  if (q.format === 'trac-nghiem') {
    return answers.mc[q.id] !== undefined;
  }
  if (q.format === 'dung-sai') {
    const arr = answers.tf[q.id];
    return Array.isArray(arr) && arr.length === 4 && arr.every((v) => typeof v === 'boolean');
  }
  return Boolean(answers.short[q.id]?.trim());
}

export const OnlineExamRoom: React.FC<OnlineExamRoomProps> = ({
  assignmentId,
  reviewAttemptId,
  availableAssignments,
  onBackToTasks,
  onFinished,
}) => {
  const [selectedAsgId, setSelectedAsgId] = useState<string>(
    assignmentId || availableAssignments[0]?.id || ''
  );
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [payload, setPayload] = useState<SanitizedExamPayload | null>(null);
  const [answers, setAnswers] = useState<StudentAttemptAnswers>({
    mc: {},
    tf: {},
    short: {},
    flaggedIds: [],
  });
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [reviewData, setReviewData] = useState<ReviewAttemptResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const payloadRef = useRef(payload);
  payloadRef.current = payload;
  const autoSubmittedRef = useRef(false);

  const activeAsg = useMemo(
    () => availableAssignments.find((a) => a.id === (assignmentId || selectedAsgId)),
    [availableAssignments, assignmentId, selectedAsgId]
  );

  const loadReview = useCallback(async (attId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const rev = await lmsApi.reviewAttempt(attId);
      setReviewData(rev);
      setPayload(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được chi tiết bài làm.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (reviewAttemptId) {
      void loadReview(reviewAttemptId);
    }
  }, [reviewAttemptId, loadReview]);

  const handleStartOrResume = async (targetAsgId?: string) => {
    const id = targetAsgId || assignmentId || selectedAsgId;
    if (!id) return;
    setBusy(true);
    setErrorMsg(null);
    setReviewData(null);
    autoSubmittedRef.current = false;
    try {
      const res = await lmsApi.startExamAttempt(id, joinCodeInput.trim());
      const offset = new Date(res.serverNow).getTime() - Date.now();
      setClockOffsetMs(offset);

      // Merge local draft if more recent / offline recovery
      let initialAns: StudentAttemptAnswers = res.attempt.answers || {
        mc: {},
        tf: {},
        short: {},
        flaggedIds: [],
      };
      try {
        const savedRaw = localStorage.getItem(`${DRAFT_KEY_PREFIX}${res.attempt.id}`);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw) as StudentAttemptAnswers;
          initialAns = {
            mc: { ...initialAns.mc, ...parsed.mc },
            tf: { ...initialAns.tf, ...parsed.tf },
            short: { ...initialAns.short, ...parsed.short },
            flaggedIds: parsed.flaggedIds || initialAns.flaggedIds || [],
          };
        }
      } catch {
        // Ignore storage error
      }

      setAnswers(initialAns);
      setPayload(res);
      setCurrentIndex(0);
      const sec = Math.max(
        0,
        Math.floor((new Date(res.attempt.endsAt).getTime() - (Date.now() + offset)) / 1000)
      );
      setRemainingSec(sec);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể bắt đầu làm bài.');
    } finally {
      setBusy(false);
    }
  };

  // Persist draft locally whenever answers change
  useEffect(() => {
    if (!payload) return;
    try {
      localStorage.setItem(`${DRAFT_KEY_PREFIX}${payload.attempt.id}`, JSON.stringify(answers));
    } catch {
      // Ignore
    }
  }, [answers, payload]);

  const syncAnswersToServer = useCallback(async () => {
    const p = payloadRef.current;
    if (!p) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveState('offline');
      return;
    }
    setSaveState('saving');
    try {
      const res = await lmsApi.autosaveAttempt(p.attempt.id, answersRef.current);
      const offset = new Date(res.serverNow).getTime() - Date.now();
      setClockOffsetMs(offset);
      if (res.endsAt !== p.attempt.endsAt) {
        setPayload((prev) =>
          prev ? { ...prev, attempt: { ...prev.attempt, endsAt: res.endsAt } } : prev
        );
      }
      setSaveState('saved');
    } catch {
      setSaveState('offline');
    }
  }, []);

  const handleSubmitExam = useCallback(
    async (autoExpired = false) => {
      const p = payloadRef.current;
      if (!p || autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setBusy(true);
      setErrorMsg(null);
      try {
        const res = await lmsApi.submitAttempt(p.attempt.id, answersRef.current, autoExpired);
        try {
          localStorage.removeItem(`${DRAFT_KEY_PREFIX}${p.attempt.id}`);
        } catch {
          // Ignore
        }
        setShowSubmitConfirm(false);
        await loadReview(res.attempt.id);
        onFinished?.();
      } catch (err: unknown) {
        autoSubmittedRef.current = false;
        setErrorMsg(err instanceof Error ? err.message : 'Không thể nộp bài. Kiểm tra kết nối mạng.');
      } finally {
        setBusy(false);
      }
    },
    [loadReview, onFinished]
  );

  // Trusted Server-Synced Countdown Timer
  useEffect(() => {
    if (!payload) return;
    const timer = setInterval(() => {
      const trustedNow = Date.now() + clockOffsetMs;
      const endMs = new Date(payload.attempt.endsAt).getTime();
      const sec = Math.max(0, Math.floor((endMs - trustedNow) / 1000));
      setRemainingSec(sec);
      if (sec <= 0 && !autoSubmittedRef.current) {
        void handleSubmitExam(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [payload, clockOffsetMs, handleSubmitExam]);

  // Periodic Autosave every 10s
  useEffect(() => {
    if (!payload) return;
    const saver = setInterval(() => {
      void syncAnswersToServer();
    }, 10000);
    return () => clearInterval(saver);
  }, [payload, syncAnswersToServer]);

  // Client Anti-Cheat Listeners (Network drop explicitly separated from tab/focus loss)
  useEffect(() => {
    if (!payload) return;
    const attemptId = payload.attempt.id;
    const policy = payload.assignment.antiCheatPolicy;

    const sendEvent = async (type: AntiCheatEventType, detail?: string) => {
      try {
        const res = await lmsApi.logAttemptEvent(attemptId, type, detail);
        if (type === 'tab_blur' || type === 'multi_tab' || type === 'copy_attempt') {
          if (policy === 'warn-and-log' || policy === 'flag-for-review' || policy === 'auto-submit-limit') {
            setWarningBanner(
              `Cảnh báo phòng thi: Ghi nhận sự kiện (${type}). Tổng số lần mất tập trung/chuyển tab: ${res.violationCount}.`
            );
          }
        }
        if (res.autoSubmitted && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          setWarningBanner('Hệ thống đã tự động thu bài do vượt quá ngưỡng vi phạm quy chế phòng thi.');
          void loadReview(attemptId);
          onFinished?.();
        }
      } catch {
        // Offline queue — do not crash UI
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        void sendEvent('tab_blur', 'Rời khỏi tab làm bài');
      } else {
        void sendEvent('tab_focus', 'Quay lại tab làm bài');
      }
    };

    const onOffline = () => {
      setIsOnline(false);
      setSaveState('offline');
      void sendEvent('network_offline', 'Mất kết nối mạng tạm thời (không tính gian lận)');
    };

    const onOnline = () => {
      setIsOnline(true);
      void sendEvent('network_online', 'Khôi phục kết nối mạng');
      void syncAnswersToServer();
    };

    const onCopy = () => {
      void sendEvent('copy_attempt', 'Thao tác sao chép trong phòng thi');
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(`pls-exam-${attemptId}`);
      bc.postMessage({ type: 'ping' });
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'ping') {
          bc?.postMessage({ type: 'pong' });
          void sendEvent('multi_tab', 'Phát hiện mở nhiều tab làm cùng 1 bài thi');
        } else if (ev.data?.type === 'pong') {
          void sendEvent('multi_tab', 'Phát hiện phiên thi đang mở ở tab khác');
        }
      };
    }

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    document.addEventListener('copy', onCopy);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('copy', onCopy);
      bc?.close();
    };
  }, [payload, loadReview, onFinished, syncAnswersToServer]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // ==================== 1. REVIEW VIEW ====================
  if (reviewData) {
    const { attempt, policy, questions: reviewQs, questionScores } = reviewData;
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-indigo-700 uppercase">
              Kết quả & Xem lại bài làm · Mã đề {attempt.assignedExamCode}
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">{attempt.assignmentTitle}</h1>
            <div className="text-xs text-slate-600 mt-0.5">
              Nộp lúc: {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString('vi-VN') : '—'} ·
              Lần thi #{attempt.attemptNumber}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {policy.canSeeScore ? (
              <div className="px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-center">
                <div className="text-[11px] font-semibold text-sky-700">Điểm số đạt được</div>
                <div className="text-2xl font-extrabold font-mono text-sky-800">
                  {attempt.finalScore ?? attempt.autoScore ?? 0} / {attempt.maxScore}
                </div>
              </div>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                Điểm sẽ được công bố theo lịch của giáo viên
              </div>
            )}
            <button
              onClick={onBackToTasks}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </button>
          </div>
        </div>

        {attempt.teacherComment && (
          <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-sm text-indigo-950">
            <strong>Nhận xét của Giáo viên:</strong> {attempt.teacherComment}
          </div>
        )}

        {attempt.topicBreakdown && attempt.topicBreakdown.length > 0 && policy.canSeeScore && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Phân tích mức độ hoàn thành theo chủ đề</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {attempt.topicBreakdown.map((tb) => (
                <div key={tb.topic} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-semibold text-slate-800">{tb.topic}</div>
                  <div className="text-base font-extrabold font-mono text-sky-700 mt-0.5">{tb.percent}%</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!policy.canSeeAnswers && (
          <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 font-medium">
            Giáo viên đang thiết lập ẩn đáp án chi tiết cho đến khi đóng đề kiểm tra. Em vẫn có thể xem lại các phương án đã chọn bên dưới.
          </div>
        )}

        <div className="space-y-3">
          {reviewQs.map((q, idx) => {
            const stuMc = attempt.answers.mc[q.id];
            const stuTf = attempt.answers.tf[q.id];
            const stuShort = attempt.answers.short[q.id];
            const qScore = questionScores[q.id];
            return (
              <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-sky-700">
                    Câu {idx + 1} · {q.chapter}
                  </span>
                  {qScore !== undefined && (
                    <span className="font-mono text-slate-500">Thang điểm câu: {qScore}</span>
                  )}
                </div>

                <div className="text-[15px] text-slate-900 leading-relaxed">
                  <MathText content={q.prompt} />
                </div>

                {q.format === 'trac-nghiem' && q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    {q.options.map((opt, oi) => {
                      const picked = stuMc === oi;
                      const isCorrect = policy.canSeeAnswers && q.correctIndex === oi;
                      const isWrongPicked = policy.canSeeAnswers && picked && q.correctIndex !== oi;
                      return (
                        <div
                          key={oi}
                          className={`p-2.5 rounded-lg border ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                              : isWrongPicked
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : picked
                              ? 'bg-sky-50 border-sky-300 text-sky-950 font-medium'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <strong className="mr-1.5">{String.fromCharCode(65 + oi)}.</strong>
                          <MathText content={stripOptionPrefix(opt, 'trac-nghiem')} />
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.format === 'dung-sai' && q.options && (
                  <div className="space-y-1.5 text-sm">
                    {q.options.map((stmt, si) => {
                      const pickedVal = stuTf?.[si];
                      const correctVal = q.trueFalseAnswers?.[si];
                      return (
                        <div key={si} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="mr-1.5">{String.fromCharCode(97 + si)})</strong>
                            <MathText content={stripOptionPrefix(stmt, 'dung-sai')} />
                          </div>
                          <div className="flex items-center gap-2 text-xs font-mono">
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                              Bạn chọn: {pickedVal === undefined ? '—' : pickedVal ? 'Đúng' : 'Sai'}
                            </span>
                            {policy.canSeeAnswers && correctVal !== undefined && (
                              <span
                                className={`px-2 py-0.5 rounded font-bold ${
                                  pickedVal === correctVal
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                Đáp án: {correctVal ? 'Đúng' : 'Sai'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.format === 'tra-loi-ngan' && (
                  <div className="flex flex-wrap gap-3 text-sm">
                    <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                      Bài làm: <strong className="font-mono">{stuShort || '(Bỏ trống)'}</strong> {q.shortUnit}
                    </div>
                    {policy.canSeeAnswers && (
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                        Đáp án chuẩn: <strong className="font-mono">{q.shortAnswer}</strong> {q.shortUnit}
                      </div>
                    )}
                  </div>
                )}

                {policy.canSeeSolutions && q.solution && (
                  <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 text-xs text-slate-800 leading-relaxed">
                    <strong>Lời giải chi tiết:</strong> <MathText content={q.solution} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== 2. ACTIVE EXAM ROOM ====================
  if (payload) {
    const qs = payload.questions;
    const currentQ = qs[currentIndex] || qs[0];
    const unansweredList = qs
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => !isQuestionAnswered(q, answers));
    const answeredCount = qs.length - unansweredList.length;

    const toggleFlag = (qid: string) => {
      setAnswers((prev) => ({
        ...prev,
        flaggedIds: prev.flaggedIds.includes(qid)
          ? prev.flaggedIds.filter((x) => x !== qid)
          : [...prev.flaggedIds, qid],
      }));
    };

    return (
      <div className="space-y-4">
        {/* Sticky Exam Control Header */}
        <div className="sticky top-16 z-20 bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono font-bold border border-indigo-200">
                Mã đề: {payload.examCode}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold ${
                  isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isOnline ? 'Trực tuyến' : 'Mất mạng (Lưu cục bộ)'}
              </span>
              <span className="text-slate-500">
                {saveState === 'saving'
                  ? 'Đang lưu...'
                  : saveState === 'saved'
                  ? 'Đã đồng bộ máy chủ'
                  : saveState === 'offline'
                  ? 'Đang lưu tạm trên máy'
                  : ''}
              </span>
            </div>
            <h1 className="text-base font-bold text-slate-900 truncate mt-1">{payload.examTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`px-3.5 py-2 rounded-xl border font-mono text-lg font-extrabold flex items-center gap-2 ${
                remainingSec <= 180
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-sky-50 border-sky-200 text-sky-800'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(remainingSec)}
            </div>
            <button
              onClick={() => setShowSubmitConfirm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              <Send className="w-4 h-4" /> Nộp bài ({answeredCount}/{qs.length})
            </button>
          </div>
        </div>

        {warningBanner && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 font-semibold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              {warningBanner}
            </span>
            <button onClick={() => setWarningBanner(null)} className="text-amber-800 underline shrink-0">
              Đã hiểu
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
            {errorMsg}
          </div>
        )}

        {/* Inline Submit Confirmation Drawer (zero window.confirm) */}
        {showSubmitConfirm && (
          <div className="bg-white border-2 border-emerald-400 rounded-xl p-5 space-y-3 shadow-md">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              Xác nhận nộp bài kiểm tra (Mã đề {payload.examCode})
            </div>
            <p className="text-sm text-slate-700">
              Em đã trả lời <strong>{answeredCount} / {qs.length}</strong> câu hỏi.{' '}
              {unansweredList.length > 0 ? (
                <span className="text-rose-700 font-semibold">
                  Còn {unansweredList.length} câu chưa hoàn thành (Câu{' '}
                  {unansweredList.map((u) => u.idx + 1).join(', ')}).
                </span>
              ) : (
                <span className="text-emerald-700 font-semibold">Tất cả câu hỏi đã được điền đáp án.</span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => void handleSubmitExam(false)}
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                {busy ? 'Đang chấm & nộp bài...' : 'Xác nhận Nộp bài ngay'}
              </button>
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Quay lại kiểm tra tiếp
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Active Question Card */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            {currentQ && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="text-xs font-bold text-sky-700">
                    CÂU {currentIndex + 1} / {qs.length} ·{' '}
                    {currentQ.format === 'trac-nghiem'
                      ? 'Phần I: Trắc nghiệm 4 lựa chọn'
                      : currentQ.format === 'dung-sai'
                      ? 'Phần II: Đúng / Sai'
                      : 'Phần III: Trả lời ngắn'}
                  </div>
                  <button
                    onClick={() => toggleFlag(currentQ.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                      answers.flaggedIds.includes(currentQ.id)
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {answers.flaggedIds.includes(currentQ.id) ? 'Đã đánh dấu xem lại' : 'Đánh dấu xem lại'}
                  </button>
                </div>

                <div className="text-base text-slate-900 leading-relaxed">
                  <MathText content={currentQ.prompt} />
                </div>

                {currentQ.formulaLatex && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                    <MathText content={`$$${currentQ.formulaLatex}$$`} />
                  </div>
                )}

                {currentQ.imageDataUrl && (
                  <div className="space-y-1.5">
                    <div className="relative inline-block border border-slate-200 rounded-xl overflow-hidden bg-white p-2">
                      <img
                        src={currentQ.imageDataUrl}
                        alt="Hình minh họa câu hỏi"
                        className="max-h-64 object-contain"
                      />
                      <button
                        onClick={() => setZoomImageUrl(currentQ.imageDataUrl || null)}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                      >
                        <ZoomIn className="w-3.5 h-3.5" /> Phóng to hình vẽ
                      </button>
                    </div>
                  </div>
                )}

                {currentQ.circuitSvg && (
                  <div
                    className="p-3 bg-white border border-slate-200 rounded-xl flex justify-center"
                    dangerouslySetInnerHTML={{ __html: currentQ.circuitSvg }}
                  />
                )}

                {currentQ.graphData && currentQ.graphData.points.length >= 2 && (
                  <div
                    className="p-3 bg-white border border-slate-200 rounded-xl flex justify-center"
                    dangerouslySetInnerHTML={{ __html: graphDataToSvgString(currentQ.graphData) }}
                  />
                )}

                {currentQ.tableData && currentQ.tableData.headers.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse border border-slate-300">
                      <thead>
                        <tr className="bg-slate-50">
                          {currentQ.tableData.headers.map((h, i) => (
                            <th key={i} className="border border-slate-300 px-3 py-1.5 text-left font-bold">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {currentQ.tableData.rows.map((r, ri) => (
                          <tr key={ri}>
                            {r.map((cell, ci) => (
                              <td key={ci} className="border border-slate-300 px-3 py-1.5">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Answer Input Area */}
                {currentQ.format === 'trac-nghiem' && currentQ.options && (
                  <div className="space-y-2.5 pt-2">
                    {currentQ.options.map((opt, oi) => {
                      const selected = answers.mc[currentQ.id] === oi;
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              mc: { ...prev.mc, [currentQ.id]: oi },
                            }))
                          }
                          className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 text-[15px] ${
                            selected
                              ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-300 text-slate-950 font-semibold'
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              selected ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {String.fromCharCode(65 + oi)}
                          </span>
                          <span className="flex-1 pt-0.5">
                            <MathText content={stripOptionPrefix(opt, 'trac-nghiem')} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQ.format === 'dung-sai' && currentQ.options && (
                  <div className="space-y-2.5 pt-2">
                    {currentQ.options.map((stmt, si) => {
                      const arr = answers.tf[currentQ.id] || [undefined, undefined, undefined, undefined];
                      const currentVal = arr[si];
                      const setTfChoice = (val: boolean) => {
                        setAnswers((prev) => {
                          const existing = prev.tf[currentQ.id]
                            ? [...prev.tf[currentQ.id]]
                            : [false, false, false, false];
                          existing[si] = val;
                          return { ...prev, tf: { ...prev.tf, [currentQ.id]: existing } };
                        });
                      };
                      return (
                        <div
                          key={si}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="text-[15px] text-slate-900 flex-1 min-w-[220px]">
                            <strong className="mr-1.5 text-indigo-700">{String.fromCharCode(97 + si)})</strong>
                            <MathText content={stripOptionPrefix(stmt, 'dung-sai')} />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setTfChoice(true)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border ${
                                currentVal === true
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              Đúng
                            </button>
                            <button
                              type="button"
                              onClick={() => setTfChoice(false)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border ${
                                currentVal === false
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              Sai
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {currentQ.format === 'tra-loi-ngan' && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-700">
                      Nhập kết quả số {currentQ.shortUnit ? `(Đơn vị: ${currentQ.shortUnit})` : ''}
                    </label>
                    <input
                      value={answers.short[currentQ.id] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          short: { ...prev.short, [currentQ.id]: e.target.value },
                        }))
                      }
                      placeholder="VD: 12,5 hoặc 0.45"
                      className="w-full max-w-xs px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-base font-mono font-bold focus:outline-none focus:border-sky-500"
                    />
                    {currentQ.roundingRule && (
                      <div className="text-xs text-slate-500">{currentQ.roundingRule}</div>
                    )}
                  </div>
                )}

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                  <button
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40"
                  >
                    Câu trước
                  </button>
                  <button
                    disabled={currentIndex >= qs.length - 1}
                    onClick={() => setCurrentIndex((i) => Math.min(qs.length - 1, i + 1))}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    Câu tiếp theo
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Right Question Navigation Grid */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit">
            <div className="text-sm font-bold text-slate-900">Bảng theo dõi câu hỏi</div>
            <div className="grid grid-cols-5 gap-2">
              {qs.map((q, idx) => {
                const done = isQuestionAnswered(q, answers);
                const flagged = answers.flaggedIds.includes(q.id);
                const isCur = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-lg font-mono text-xs font-bold border relative transition-all ${
                      isCur
                        ? 'ring-2 ring-sky-500 border-sky-600 bg-sky-50 text-sky-900'
                        : done
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                    {flagged && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 absolute top-1 right-1" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-400 inline-block" /> Đã trả lời ({answeredCount})
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-300 inline-block" /> Chưa trả lời ({unansweredList.length})
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block ml-0.5" /> Đã gắn cờ xem lại ({answers.flaggedIds.length})
              </div>
            </div>

            <button
              onClick={() => void syncAnswersToServer()}
              className="w-full py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Đồng bộ lưu bài ngay
            </button>
          </div>
        </div>

        {/* Image Zoom Overlay */}
        {zoomImageUrl && (
          <div
            onClick={() => setZoomImageUrl(null)}
            className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-6"
          >
            <div className="bg-white rounded-2xl p-4 max-w-4xl max-h-[90vh] overflow-auto">
              <img src={zoomImageUrl} alt="Phóng to" className="max-w-full max-h-[80vh] object-contain" />
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 3. EXAM LOBBY ====================
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            Phòng Thi & Làm bài Trực tuyến
          </span>
          <button
            onClick={onBackToTasks}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Danh sách nhiệm vụ
          </button>
        </div>

        {!assignmentId && availableAssignments.length > 0 && (
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Chọn bài kiểm tra / kỳ thi</label>
            <select
              value={selectedAsgId}
              onChange={(e) => setSelectedAsgId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold"
            >
              {availableAssignments
                .filter((a) => a.activityType !== 'lab-practice')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.durationMinutes} phút)
                  </option>
                ))}
            </select>
          </div>
        )}

        {activeAsg ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">{activeAsg.title}</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {activeAsg.description || 'Hệ thống tự động phát mã đề và tính giờ theo máy chủ.'}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Thời gian làm bài</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                  {activeAsg.durationMinutes} phút
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Số lần làm tối đa</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                  {activeAsg.maxAttempts} lượt
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Giám sát phòng thi</div>
                <div className="text-sm font-bold text-indigo-700 mt-0.5">{activeAsg.antiCheatPolicy}</div>
              </div>
            </div>

            {activeAsg.requireJoinCode && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-sky-600" />
                  Nhập mã vào phòng thi do giáo viên cung cấp
                </label>
                <input
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="VD: THI2026"
                  className="w-full max-w-xs px-3 py-2 rounded-lg border border-slate-300 font-mono uppercase text-sm"
                />
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                {errorMsg}
              </div>
            )}

            <button
              onClick={() => void handleStartOrResume()}
              disabled={busy}
              className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? 'Đang phát đề...' : 'Bắt đầu / Tiếp tục làm bài'}
            </button>
          </div>
        ) : (
          <div className="text-sm text-slate-600">
            Hiện chưa có bài kiểm tra hoặc kỳ thi nào được giao cho lớp của em.
          </div>
        )}
      </div>
    </div>
  );
};
