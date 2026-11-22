import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SkipForward,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { saveOfflinePractice } from '../../services/offlineDb';
import { ExperimentDef, SavedLabSnapshot, UserRole } from '../../types/physics';
import { Physics2DCanvas } from './Physics2DCanvas';
import { exportCanvasPNG, exportCSVExcel } from '../../utils/exportUtils';

interface ExperimentWorkbenchProps {
  experiment: ExperimentDef;
  role: UserRole;
  onBack: () => void;
  onSaveSnapshot: (snap: SavedLabSnapshot) => void;
  onMarkCompleted?: (expId: string) => void;
}

const INQUIRY_STEPS = [
  '1. Xác định vấn đề',
  '2. Đưa ra dự đoán',
  '3. Lựa chọn dụng cụ',
  '4. Thiết lập thí nghiệm',
  '5. Tiến hành đo',
  '6. Thu thập số liệu',
  '7. Vẽ đồ thị',
  '8. Phân tích kết quả',
  '9. Rút ra kết luận',
  '10. Vận dụng',
];

export const ExperimentWorkbench: React.FC<ExperimentWorkbenchProps> = ({
  experiment,
  role,
  onBack,
  onSaveSnapshot,
  onMarkCompleted,
}) => {
  const defaultParams = useMemo(() => {
    const obj: Record<string, number> = {};
    experiment.params.forEach((p) => {
      obj[p.key] = p.defaultValue;
    });
    return obj;
  }, [experiment]);

  const [params, setParams] = useState<Record<string, number>>(defaultParams);
  const [lockedKeys, setLockedKeys] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<'demo' | 'practice'>(role === 'teacher' ? 'demo' : 'practice');
  const [isRunning, setIsRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stepTrigger, setStepTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [showVectors, setShowVectors] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [activeTab, setActiveTab] = useState<'kham-pha' | 'thi-nghiem' | 'giai-thich' | 'ung-dung'>('kham-pha');

  // Student inquiry progression (cannot skip prediction before seeing conclusion in practice mode)
  const [selectedPrediction, setSelectedPrediction] = useState<number | null>(null);
  const [predictionSubmitted, setPredictionSubmitted] = useState(false);
  const [selectedApparatus, setSelectedApparatus] = useState<string[]>(experiment.apparatusList);
  const [currentStep, setCurrentStep] = useState(0);
  const [studentConclusion, setStudentConclusion] = useState('');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  // Real-time telemetry & trials
  const [liveMetric, setLiveMetric] = useState({
    primary: 0,
    secondary: 0,
    simTime: 0,
    minP: Infinity,
    maxP: -Infinity,
    sumP: 0,
    samples: 0,
    statusText: '',
  });
  const [graphHistory, setGraphHistory] = useState<{ x: number; y: number }[]>([]);
  const [trials, setTrials] = useState<{ index: number; x: number; y: number; note: string }[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workbenchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setParams(defaultParams);
    setLockedKeys({});
    setIsRunning(mode === 'demo');
    setGraphHistory([]);
    setTrials([]);
    setSelectedPrediction(null);
    setPredictionSubmitted(false);
    setSelectedApparatus(mode === 'demo' ? experiment.apparatusList : []);
    setCurrentStep(0);
    setLiveMetric({ primary: 0, secondary: 0, simTime: 0, minP: Infinity, maxP: -Infinity, sumP: 0, samples: 0, statusText: '' });
  }, [experiment.id, defaultParams, mode, experiment.apparatusList]);

  const handleMetrics = (m: { primaryValue: number; secondaryValue: number; simTime: number; statusText?: string; graphPoint?: { x: number; y: number } }) => {
    setLiveMetric((prev) => ({
      primary: m.primaryValue,
      secondary: m.secondaryValue,
      simTime: m.simTime,
      minP: Math.min(prev.minP, m.primaryValue),
      maxP: Math.max(prev.maxP, m.primaryValue),
      sumP: prev.sumP + m.primaryValue,
      samples: prev.samples + 1,
      statusText: m.statusText || '',
    }));

    if (m.graphPoint && isRunning) {
      setGraphHistory((prev) => {
        const next = [...prev, m.graphPoint!];
        return next.length > 60 ? next.slice(next.length - 60) : next;
      });
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    setResetTrigger((c) => c + 1);
    setGraphHistory([]);
    setLiveMetric({ primary: 0, secondary: 0, simTime: 0, minP: Infinity, maxP: -Infinity, sumP: 0, samples: 0, statusText: '' });
  };

  const handleRecordTrial = () => {
    const firstParamKey = experiment.params[0]?.key;
    const xVal = firstParamKey ? params[firstParamKey] : Number(liveMetric.simTime.toFixed(2));
    setTrials((prev) => [
      ...prev,
      {
        index: prev.length + 1,
        x: xVal,
        y: liveMetric.primary,
        note: `${experiment.secondaryMetricLabel}: ${liveMetric.secondary} ${experiment.secondaryMetricUnit}`,
      },
    ]);
    setCurrentStep((s) => Math.max(s, 6));
  };

  const trialStats = useMemo(() => {
    if (trials.length === 0) return null;
    const mean = trials.reduce((acc, t) => acc + t.y, 0) / trials.length;
    const absErr = trials.reduce((acc, t) => acc + Math.abs(t.y - mean), 0) / trials.length;
    const relErr = mean !== 0 ? (absErr / Math.abs(mean)) * 100 : 0;
    return { mean, absErr, relErr };
  }, [trials]);

  const handleSave = () => {
    onSaveSnapshot({
      id: `snap-${Date.now()}`,
      experimentId: experiment.id,
      experimentTitle: experiment.title,
      savedAt: new Date().toLocaleString('vi-VN'),
      authorRole: role,
      params,
      trials,
      conclusion: studentConclusion || experiment.explanation,
    });
    const numericGrade: 10 | 11 | 12 =
      experiment.grade === 10 || experiment.grade === 11 || experiment.grade === 12
        ? experiment.grade
        : 11;
    void saveOfflinePractice({
      sourceType: 'lab-2d',
      experimentId: experiment.id,
      experimentCode: experiment.code,
      experimentTitle: experiment.title,
      grade: numericGrade,
      params,
      observation:
        `${experiment.primaryMetricLabel}: ${liveMetric.primary} ${experiment.primaryMetricUnit}; ` +
        `${experiment.secondaryMetricLabel}: ${liveMetric.secondary} ${experiment.secondaryMetricUnit}` +
        (liveMetric.statusText ? ` (${liveMetric.statusText})` : ''),
      trials,
      conclusion: studentConclusion || experiment.explanation,
    }).catch(() => {});
    if (onMarkCompleted) onMarkCompleted(experiment.id);
    setSavedFeedback('Đã lưu bài thực hành vào IndexedDB cục bộ (sẵn sàng đồng bộ khi có mạng).');
    setTimeout(() => setSavedFeedback(null), 3500);
  };

  const toggleFullscreen = () => {
    if (!workbenchRef.current) return;
    if (!document.fullscreenElement) {
      workbenchRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const canRevealConclusion = mode === 'demo' || (predictionSubmitted && trials.length >= 1);

  return (
    <div ref={workbenchRef} className="space-y-4 bg-slate-50 p-1">
      {/* Header bar & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Danh mục Lab
          </button>
          <div className="min-w-0">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <span className="font-mono-tabular font-semibold text-sky-700">{experiment.code}</span>
              <span aria-hidden="true">·</span>
              <span>{experiment.grade === 'Mở rộng' ? 'Khám phá mở rộng' : `Vật lý ${experiment.grade}`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {experiment.knowledgeType === 'chinh-khoa'
                  ? 'Kiến thức chính khóa'
                  : experiment.knowledgeType === 'chuyen-de'
                  ? 'Chuyên đề học tập'
                  : experiment.knowledgeType === 'on-tap'
                  ? 'Ôn tập nền tảng'
                  : 'Mở rộng'}
              </span>
            </div>
            <h2 className="text-base lg:text-lg font-bold text-slate-900 truncate">{experiment.title}</h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setMode('demo')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'demo' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chế độ trình diễn (GV)
            </button>
            <button
              onClick={() => setMode('practice')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'practice' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chế độ tự thực hành (HS)
            </button>
          </div>
          <button
            onClick={() => setShowGuide((g) => !g)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg whitespace-nowrap"
          >
            {showGuide ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showGuide ? 'Ẩn hướng dẫn' : 'Hiện hướng dẫn'}
          </button>
        </div>
      </div>

      {/* KHU VỰC 1: THANH CÔNG CỤ THÍ NGHIỆM */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              if (mode === 'practice' && !predictionSubmitted) {
                setActiveTab('thi-nghiem');
                setSavedFeedback('Hãy hoàn thành Bước 2 (Đưa ra dự đoán) trước khi chạy thí nghiệm tự thực hành.');
                setTimeout(() => setSavedFeedback(null), 3500);
                return;
              }
              setIsRunning(true);
              setCurrentStep((s) => Math.max(s, 4));
            }}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-lg whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {liveMetric.simTime > 0 ? 'Chạy tiếp' : 'Bắt đầu'}
          </button>
          <button
            onClick={() => setIsRunning(false)}
            disabled={!isRunning}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-800 border border-amber-200 rounded-lg whitespace-nowrap"
          >
            <Pause className="w-3.5 h-3.5" />
            Tạm dừng
          </button>
          <button
            onClick={() => {
              setIsRunning(false);
              setStepTrigger((c) => c + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Từng bước
          </button>
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Làm lại
          </button>

          <div className="flex items-center gap-1 ml-2 pl-2 border-l border-slate-200">
            <span className="text-xs text-slate-500">Tốc độ:</span>
            {[0.25, 0.5, 1, 2].map((sp) => (
              <button
                key={sp}
                onClick={() => setSpeed(sp)}
                className={`px-2 py-1 text-xs font-mono-tabular rounded ${
                  speed === sp ? 'bg-sky-600 text-white font-semibold' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(1))))}
            title="Phóng to"
            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(1))))}
            title="Thu nhỏ"
            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={toggleFullscreen}
            title="Toàn màn hình"
            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => exportCanvasPNG(canvasRef.current, `${experiment.code}_${experiment.id}.png`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Chụp kết quả
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Lưu thí nghiệm
          </button>
        </div>
      </div>

      {savedFeedback && (
        <div className="bg-sky-50 border border-sky-200 text-sky-900 px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
          <span>{savedFeedback}</span>
        </div>
      )}

      {/* KHU VỰC 2: BẢNG THÔNG SỐ VẬT LÝ */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500 truncate">{experiment.primaryMetricLabel}</div>
          <div className="text-lg font-bold font-mono-tabular text-sky-700">
            {liveMetric.primary} <span className="text-xs font-normal text-slate-500">{experiment.primaryMetricUnit}</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500 truncate">{experiment.secondaryMetricLabel}</div>
          <div className="text-lg font-bold font-mono-tabular text-indigo-700">
            {liveMetric.secondary} <span className="text-xs font-normal text-slate-500">{experiment.secondaryMetricUnit}</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">Cực đại / Cực tiểu</div>
          <div className="text-sm font-semibold font-mono-tabular text-slate-800 mt-0.5">
            {liveMetric.samples > 0 ? `${liveMetric.maxP.toFixed(2)} / ${liveMetric.minP.toFixed(2)}` : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">Giá trị trung bình</div>
          <div className="text-sm font-semibold font-mono-tabular text-slate-800 mt-0.5">
            {liveMetric.samples > 0 ? `${(liveMetric.sumP / liveMetric.samples).toFixed(2)} ${experiment.primaryMetricUnit}` : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">Thời gian mô phỏng</div>
          <div className="text-sm font-semibold font-mono-tabular text-slate-800 mt-0.5">{liveMetric.simTime.toFixed(2)} s</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">Sai số phép đo</div>
          <div className="text-sm font-semibold font-mono-tabular text-emerald-700 mt-0.5">
            {trialStats ? `±${trialStats.absErr.toFixed(2)} (${trialStats.relErr.toFixed(1)}%)` : 'Chưa ghi mẫu'}
          </div>
        </div>
      </div>

      {/* KHU VỰC 3 (MÔ PHỎNG) + KHU VỰC 4 (ĐIỀU KHIỂN THAM SỐ) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-2">
          <Physics2DCanvas
            experiment={experiment}
            params={params}
            isRunning={isRunning}
            speed={speed}
            zoom={zoom}
            stepTrigger={stepTrigger}
            resetTrigger={resetTrigger}
            showVectors={showVectors}
            showLabels={showLabels}
            onFrameMetrics={handleMetrics}
            canvasRefOut={canvasRef}
          />
          {liveMetric.statusText && (
            <div className="text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
              Trạng thái hiện tượng: <span className="text-sky-700 font-semibold">{liveMetric.statusText}</span>
            </div>
          )}
        </div>

        {/* KHU VỰC 4: BẢNG ĐIỀU KHIỂN THAM SỐ */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900">Bảng điều khiển tham số</h3>
            <button
              onClick={handleRecordTrial}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Ghi số liệu
            </button>
          </div>

          <div className="space-y-3.5">
            {experiment.params.map((p) => {
              const val = params[p.key] ?? p.defaultValue;
              const isLocked = !!lockedKeys[p.key];
              return (
                <div key={p.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">{p.label}</label>
                    <div className="flex items-center gap-1.5">
                      {!p.options && (
                        <input
                          type="number"
                          value={val}
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          disabled={isLocked}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            if (!Number.isNaN(num)) {
                              setParams((prev) => ({ ...prev, [p.key]: Math.min(p.max, Math.max(p.min, num)) }));
                            }
                          }}
                          className="w-16 px-1.5 py-0.5 text-xs font-mono-tabular text-right border border-slate-200 rounded bg-slate-50"
                        />
                      )}
                      {p.unit && <span className="text-xs text-slate-500 font-mono-tabular">{p.unit}</span>}
                      <button
                        onClick={() => setLockedKeys((prev) => ({ ...prev, [p.key]: !prev[p.key] }))}
                        title={isLocked ? 'Mở khóa tham số' : 'Khóa tham số'}
                        className="p-1 text-slate-400 hover:text-slate-700"
                      >
                        {isLocked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  {p.options ? (
                    <select
                      disabled={isLocked}
                      value={val}
                      onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: parseFloat(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800"
                    >
                      {p.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      disabled={isLocked}
                      value={val}
                      onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: parseFloat(e.target.value) }))}
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={showVectors} onChange={(e) => setShowVectors(e.target.checked)} className="accent-sky-600" />
              Hiển thị vectơ lực / vận tốc
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} className="accent-sky-600" />
              Hiển thị chú thích đo
            </label>
          </div>
        </div>
      </div>

      {/* KHU VỰC 5: ĐỒ THỊ THỜI GIAN THỰC, BẢNG SỐ LIỆU & CÔNG THỨC */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-slate-900">Đồ thị đồng bộ thời gian thực</h3>
            <span className="text-xs text-slate-500">
              {experiment.graphYLabel} theo {experiment.graphXLabel}
            </span>
          </div>
          <div className="h-44 w-full bg-slate-50 border border-slate-100 rounded-lg p-2">
            {graphHistory.length < 2 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Nhấn "Bắt đầu" để ghi nhận đường đồ thị thời gian thực
              </div>
            ) : (
              <svg viewBox="0 0 320 140" className="w-full h-full">
                {(() => {
                  const xs = graphHistory.map((p) => p.x);
                  const ys = graphHistory.map((p) => p.y);
                  const minX = Math.min(...xs);
                  const maxX = Math.max(...xs, minX + 0.1);
                  const minY = Math.min(...ys);
                  const maxY = Math.max(...ys, minY + 0.1);
                  const pts = graphHistory
                    .map((p) => {
                      const sx = 24 + ((p.x - minX) / (maxX - minX)) * 280;
                      const sy = 122 - ((p.y - minY) / (maxY - minY)) * 105;
                      return `${sx.toFixed(1)},${sy.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <>
                      <line x1="24" y1="15" x2="24" y2="122" stroke="#cbd5e1" strokeWidth="1" />
                      <line x1="24" y1="122" x2="306" y2="122" stroke="#cbd5e1" strokeWidth="1" />
                      <polyline fill="none" stroke="#0284c7" strokeWidth="2.2" points={pts} />
                      <text x="28" y="16" fontSize="9" fill="#64748b">
                        {maxY.toFixed(1)}
                      </text>
                      <text x="28" y="134" fontSize="9" fill="#64748b">
                        {minX.toFixed(1)} → {maxX.toFixed(1)}
                      </text>
                    </>
                  );
                })()}
              </svg>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-slate-900">Bảng số liệu các lần đo</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono-tabular text-slate-500">{trials.length} mẫu</span>
              {trials.length > 0 && (
                <button
                  onClick={() =>
                    exportCSVExcel(
                      ['Lan_do', 'Tham_so', experiment.primaryMetricLabel, 'Ghi_chu'],
                      trials.map((t) => [t.index, t.x, t.y, t.note]),
                      `So_lieu_${experiment.code}.csv`
                    )
                  }
                  className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-sky-50 text-[11px] font-semibold text-sky-700"
                >
                  Xuất CSV
                </button>
              )}
            </div>
          </div>
          <div className="max-h-44 overflow-y-auto border border-slate-100 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-2 py-1.5 text-left">Lần</th>
                  <th className="px-2 py-1.5 text-right">Tham số</th>
                  <th className="px-2 py-1.5 text-right">{experiment.primaryMetricLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-tabular">
                {trials.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-slate-400 font-sans">
                      Nhấn "Ghi số liệu" khi đo để thu thập bảng so sánh
                    </td>
                  </tr>
                ) : (
                  trials.map((t) => (
                    <tr key={t.index}>
                      <td className="px-2 py-1.5">#{t.index}</td>
                      <td className="px-2 py-1.5 text-right">{t.x}</td>
                      <td className="px-2 py-1.5 text-right font-semibold text-sky-700">
                        {t.y} {experiment.primaryMetricUnit}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Công thức Vật lý liên quan</h3>
          {experiment.formulas.map((f, idx) => (
            <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-mono-tabular text-xs font-semibold text-sky-800">{f.expr}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">{f.note}</div>
            </div>
          ))}
        </div>
      </div>

      {/* KHU VỰC 6: HOẠT ĐỘNG HỌC TẬP 4 TAB & QUY TRÌNH 10 BƯỚC */}
      {showGuide && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'kham-pha', label: '1. Khám phá' },
                { id: 'thi-nghiem', label: '2. Thí nghiệm (10 bước)' },
                { id: 'giai-thich', label: '3. Giải thích' },
                { id: 'ung-dung', label: '4. Ứng dụng' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeTab === tab.id ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-500">
              Tiến trình thực hành: <span className="font-semibold text-sky-700">{INQUIRY_STEPS[currentStep]}</span>
            </div>
          </div>

          <div className="p-4 text-sm text-slate-700 space-y-3">
            {activeTab === 'kham-pha' && (
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">Vấn đề cần khám phá:</div>
                <p>{experiment.problemStatement}</p>
                <div className="text-xs text-slate-500 pt-1">Tóm tắt mô hình: {experiment.summary}</div>
              </div>
            )}

            {activeTab === 'thi-nghiem' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {INQUIRY_STEPS.map((st, idx) => (
                    <button
                      key={st}
                      onClick={() => setCurrentStep(idx)}
                      className={`px-2 py-1.5 text-[11px] rounded border text-left transition-colors ${
                        idx <= currentStep
                          ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                    <div className="text-xs font-bold text-slate-900">Bước 2 — Đưa ra dự đoán trước khi đo</div>
                    <p className="text-xs text-slate-700">{experiment.predictionPrompt}</p>
                    <div className="space-y-1.5">
                      {experiment.predictionOptions.map((opt, idx) => (
                        <label
                          key={idx}
                          className={`flex items-start gap-2 p-2 rounded border text-xs cursor-pointer ${
                            selectedPrediction === idx ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`pred-${experiment.id}`}
                            checked={selectedPrediction === idx}
                            onChange={() => setSelectedPrediction(idx)}
                            className="mt-0.5 accent-sky-600"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        if (selectedPrediction !== null) {
                          setPredictionSubmitted(true);
                          setCurrentStep((s) => Math.max(s, 2));
                        }
                      }}
                      disabled={selectedPrediction === null}
                      className="px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white rounded-lg"
                    >
                      Xác nhận dự đoán
                    </button>
                    {predictionSubmitted && (
                      <div className="text-xs font-medium text-emerald-700">
                        {selectedPrediction === experiment.correctPredictionIndex
                          ? 'Dự đoán chính xác! Hãy tiếp tục lắp đặt dụng cụ và tiến hành đo kiểm chứng.'
                          : 'Dự đoán đã được ghi nhận. Hãy chạy thí nghiệm để đối chiếu kết quả thực tế!'}
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
                    <div className="text-xs font-bold text-slate-900">Bước 3 & 9 — Dụng cụ thí nghiệm và Kết luận</div>
                    <div className="space-y-1">
                      {experiment.apparatusList.map((item) => (
                        <label key={item} className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={selectedApparatus.includes(item)}
                            onChange={(e) => {
                              setSelectedApparatus((prev) =>
                                e.target.checked ? [...prev, item] : prev.filter((x) => x !== item)
                              );
                              setCurrentStep((s) => Math.max(s, 3));
                            }}
                            className="accent-sky-600"
                          />
                          <span>{item}</span>
                        </label>
                      ))}
                    </div>
                    <textarea
                      value={studentConclusion}
                      onChange={(e) => setStudentConclusion(e.target.value)}
                      placeholder="Nhập nhận xét, kết luận rút ra sau khi phân tích số liệu..."
                      rows={3}
                      className="w-full p-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'giai-thich' && (
              <div>
                {canRevealConclusion ? (
                  <div className="space-y-2">
                    <div className="font-semibold text-slate-900">Giải thích hiện tượng & Cơ sở lý thuyết:</div>
                    <p>{experiment.explanation}</p>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                    Ở chế độ tự thực hành, bạn cần hoàn thành <strong>Dự đoán (Bước 2)</strong> và nhấn <strong>Ghi số liệu</strong> ít nhất 1 lần đo trước khi mở khóa phần giải thích kết luận!
                  </div>
                )}
              </div>
            )}

            {activeTab === 'ung-dung' && (
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">Ứng dụng trong đời sống & kỹ thuật:</div>
                <ul className="list-disc pl-5 space-y-1">
                  {experiment.applications.map((app, i) => (
                    <li key={i}>{app}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
