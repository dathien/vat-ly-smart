import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Save,
  Scan,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SIMULATIONS_3D } from '../../data/simulations3d';
import { saveOfflinePractice } from '../../services/offlineDb';
import { SimulationErrorBoundary, SimulationLoading, WebGLFallback } from './SimulationErrorBoundary';
import type { CameraCommand, CameraViewMode, ProjectileMetrics } from './ThreeLabViewport';

const ThreeLabViewport = React.lazy(() =>
  import('./ThreeLabViewport').then((m) => ({ default: m.ThreeLabViewport }))
);

interface Space3DPageProps {
  initialSimId?: string | null;
  onOpen2DFallback?: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

const ProjectileSvgPlot: React.FC<{ metrics: ProjectileMetrics }> = ({ metrics }) => {
  const width = 560;
  const height = 210;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;

  const maxX = Math.max(10, metrics.range * 1.12);
  const maxY = Math.max(5, metrics.hMax * 1.2);
  const toSvgX = (x: number) => padL + (x / maxX) * (width - padL - padR);
  const toSvgY = (y: number) => height - padB - (y / maxY) * (height - padT - padB);

  const pathD = metrics.trajectory
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toSvgX(pt.x).toFixed(1)} ${toSvgY(pt.y).toFixed(1)}`)
    .join(' ');

  const ballX = toSvgX(metrics.x);
  const ballY = toSvgY(metrics.y);
  const peakX = toSvgX(metrics.xPeak);
  const peakY = toSvgY(metrics.hMax);
  const landX = toSvgX(metrics.range);
  const groundY = toSvgY(0);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-h-[220px] bg-slate-950 rounded-xl border border-slate-800"
        role="img"
        aria-label="Đồ thị quỹ đạo y theo x"
      >
        {/* Subtle Grid */}
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const gy = groundY - f * (groundY - padT);
          const gx = padL + f * (width - padL - padR);
          return (
            <g key={f}>
              <line x1={padL} y1={gy} x2={width - padR} y2={gy} stroke="#1e293b" strokeWidth="1" />
              <line x1={gx} y1={padT} x2={gx} y2={groundY} stroke="#1e293b" strokeWidth="1" />
            </g>
          );
        })}

        {/* Axes */}
        <line x1={padL} y1={groundY} x2={width - padR} y2={groundY} stroke="#94a3b8" strokeWidth="1.5" />
        <line x1={padL} y1={padT} x2={padL} y2={groundY} stroke="#94a3b8" strokeWidth="1.5" />
        <text x={width - padR - 6} y={groundY + 24} fill="#cbd5e1" fontSize="11" textAnchor="end">
          x (m) · Tầm xa R = {metrics.range.toFixed(2)} m
        </text>
        <text x={padL + 6} y={padT + 10} fill="#cbd5e1" fontSize="11">
          y (m)
        </text>
        <text x={padL - 8} y={groundY + 4} fill="#94a3b8" fontSize="10" textAnchor="end">0</text>
        <text x={padL - 8} y={toSvgY(maxY) + 4} fill="#94a3b8" fontSize="10" textAnchor="end">
          {maxY.toFixed(0)}
        </text>
        <text x={toSvgX(maxX)} y={groundY + 14} fill="#94a3b8" fontSize="10" textAnchor="middle">
          {maxX.toFixed(0)}
        </text>

        {/* Peak guide */}
        <line
          x1={peakX}
          y1={peakY}
          x2={peakX}
          y2={groundY}
          stroke="#34d399"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Expected parabola */}
        {pathD && <path d={pathD} fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.88" />}

        {/* Peak Marker */}
        <circle cx={peakX} cy={peakY} r="4.5" fill="#34d399" />
        <text x={peakX} y={Math.max(12, peakY - 8)} fill="#6ee7b7" fontSize="10" textAnchor="middle">
          H_max = {metrics.hMax.toFixed(2)} m
        </text>

        {/* Landing Marker */}
        <circle cx={landX} cy={groundY} r="4.5" fill="#f59e0b" />

        {/* Current Projectile */}
        <circle cx={ballX} cy={ballY} r="6.5" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
      </svg>
    </div>
  );
};

export const Space3DPage: React.FC<Space3DPageProps> = ({ initialSimId, onOpen2DFallback }) => {
  const [selectedId, setSelectedId] = useState<string>(initialSimId || SIMULATIONS_3D[0].id);
  const sim = useMemo(() => SIMULATIONS_3D.find((s) => s.id === selectedId) || SIMULATIONS_3D[0], [selectedId]);

  const buildDefaultParams = useCallback((targetSim: typeof sim) => {
    const o: Record<string, number> = {};
    targetSim.params.forEach((p) => (o[p.key] = p.defaultValue));
    return o;
  }, []);

  const [params, setParams] = useState<Record<string, number>>(() => buildDefaultParams(sim));

  useEffect(() => {
    setParams(buildDefaultParams(sim));
    setMetrics(null);
    setWebglError(null);
    setIsPlaying(true);
  }, [sim, buildDefaultParams]);

  const [isPlaying, setIsPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1);
  const [resetSeq, setResetSeq] = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);
  const [camCmd, setCamCmd] = useState<CameraCommand | null>(null);
  const [snapSeq, setSnapSeq] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ProjectileMetrics | null>(null);
  const [practiceNote, setPracticeNote] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);

  // Stable callbacks so ThreeLabViewport never tears down WebGL context
  const handleWebGLError = useCallback((msg: string) => {
    setWebglError(msg || null);
  }, []);

  const handleMetrics = useCallback((m: ProjectileMetrics | null) => {
    setMetrics(m);
  }, []);

  const triggerCamera = (mode: CameraViewMode) => {
    setCamCmd({ mode, seq: Date.now() + Math.random() });
  };

  const handleToggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleParamChange = (key: string, raw: number, min: number, max: number) => {
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(min, Math.min(max, raw));
    setParams((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleResetExperiment = () => {
    setResetSeq((s) => s + 1);
    setIsPlaying(true);
  };

  const handleResetDefaults = () => {
    setParams(buildDefaultParams(sim));
    setResetSeq((s) => s + 1);
    setIsPlaying(true);
  };

  const handleSave3DPractice = async () => {
    const numericGrade: 10 | 11 | 12 =
      sim.grade === 10 || sim.grade === 11 || sim.grade === 12 ? sim.grade : 11;
    const summaryParams = sim.params
      .map((p) => `${p.label}=${params[p.key] ?? p.defaultValue}${p.unit ? ` ${p.unit}` : ''}`)
      .join('; ');
    const projSummary =
      sim.id === '3d-01' && metrics
        ? ` | T=${metrics.tFlight.toFixed(2)}s, H_max=${metrics.hMax.toFixed(2)}m, R=${metrics.range.toFixed(2)}m`
        : '';
    await saveOfflinePractice({
      sourceType: 'sim-3d',
      experimentId: sim.id,
      experimentCode: `3D-${String(sim.index).padStart(2, '0')}`,
      experimentTitle: sim.title,
      grade: numericGrade,
      params,
      observation: `Mô hình 3D (${sim.formula}) · Tham số: ${summaryParams}${projSummary}`,
      trials: [],
      conclusion: practiceNote.trim() || `Quan sát mô phỏng 3D: ${sim.description}`,
    });
    setSavedNotice('Đã lưu tiến trình thực hành 3D ngoại tuyến (IndexedDB).');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const [gradeFilter, setGradeFilter] = useState<'all' | 10 | 11 | 12 | 'Mở rộng'>('all');
  const filteredSims = useMemo(
    () => SIMULATIONS_3D.filter((s) => gradeFilter === 'all' || s.grade === gradeFilter),
    [gradeFilter]
  );

  return (
    <div className="space-y-4">
      {/* ZONE 1: Header & Unified Simulation Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="pls-page-title text-slate-900">Không gian mô phỏng Vật lý 3D</h1>
              <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold font-mono-tabular">
                3D-{String(sim.index).padStart(2, '0')} · {sim.grade === 'Mở rộng' ? 'Mở rộng' : `Lớp ${sim.grade}`}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {SIMULATIONS_3D.length} mô hình WebGL tương tác · Kéo để xoay, cuộn để thu phóng, giữ chuột phải (hoặc Shift + kéo) để tịnh tiến.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label="Chọn mô phỏng 3D"
              className="px-3 py-2 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-800 max-w-full sm:max-w-xs"
            >
              {SIMULATIONS_3D.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.index}. {item.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
            >
              {panelOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
              {panelOpen ? 'Ẩn thông số' : 'Hiện thông số'}
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              if (sim.id === '3d-01' && metrics?.landed) {
                handleResetExperiment();
              } else {
                setIsPlaying((p) => !p);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg"
          >
            {isPlaying && !(sim.id === '3d-01' && metrics?.landed) ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {sim.id === '3d-01' && metrics?.landed
              ? 'Bắn lại'
              : isPlaying
                ? 'Tạm dừng'
                : 'Tiếp tục'}
          </button>

          <button
            type="button"
            onClick={handleResetExperiment}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
            title="Đưa thời gian và vệt quỹ đạo về ban đầu (giữ nguyên góc nhìn)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại TN
          </button>

          <button
            type="button"
            onClick={() => triggerCamera('resetView')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
            title="Căn vừa và đặt lại góc nhìn camera"
          >
            <Scan className="w-3.5 h-3.5" />
            Đặt lại góc nhìn
          </button>

          <div className="flex items-center gap-1 pl-2 border-l border-slate-200">
            <span className="text-[11px] text-slate-500 mr-0.5">Tốc độ:</span>
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSimSpeed(spd)}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md ${
                  simSpeed === spd
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 pl-2 border-l border-slate-200">
            <button
              type="button"
              onClick={() => triggerCamera('zoomIn')}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
              title="Phóng to"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => triggerCamera('zoomOut')}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
              title="Thu nhỏ"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => triggerCamera('front')}
              className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
            >
              Chính diện
            </button>
            <button
              type="button"
              onClick={() => triggerCamera('top')}
              className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
            >
              Từ trên xuống
            </button>
            <button
              type="button"
              onClick={() => triggerCamera('perspective')}
              className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
            >
              Phối cảnh
            </button>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            </button>
            <button
              type="button"
              onClick={() => setSnapSeq((s) => s + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
            >
              <Camera className="w-3.5 h-3.5" />
              Chụp 3D
            </button>
          </div>
        </div>
      </div>

      {/* ZONES 2 & 3: Responsive Viewport + Collapsible Side Parameter Panel (NO absolute clipped overlays) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* ZONE 2: 3D Simulation Viewport */}
        <div
          ref={stageRef}
          className={`${panelOpen ? 'lg:col-span-8' : 'lg:col-span-12'} relative w-full min-h-[380px] h-[54vh] max-h-[640px] rounded-2xl overflow-hidden border border-slate-300 bg-slate-950`}
        >
          {webglError ? (
            <WebGLFallback
              message={webglError}
              onReload={() => {
                setWebglError(null);
                setReloadKey((k) => k + 1);
              }}
              onOpen2DFallback={onOpen2DFallback}
            />
          ) : (
            <SimulationErrorBoundary
              resetKey={`${sim.id}-${reloadKey}`}
              onOpen2DFallback={onOpen2DFallback}
            >
              <Suspense fallback={<SimulationLoading />}>
                <ThreeLabViewport
                  key={`webgl-${reloadKey}`}
                  sim={sim}
                  params={params}
                  isPlaying={isPlaying}
                  simSpeed={simSpeed}
                  resetSeq={resetSeq}
                  cameraCommand={camCmd}
                  snapshotReq={snapSeq}
                  onWebGLContextError={handleWebGLError}
                  onMetrics={handleMetrics}
                />
              </Suspense>
            </SimulationErrorBoundary>
          )}
        </div>

        {/* ZONE 3: Collapsible Parameter Panel (right on desktop, stacked below on tablet/mobile) */}
        {panelOpen && (
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-3.5">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{sim.title}</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{sim.description}</p>
            </div>

            <div className="px-3 py-2 rounded-lg bg-slate-900 text-sky-300 text-xs font-mono-tabular break-words">
              {sim.formula}
            </div>

            <div className="space-y-3 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Thông số điều khiển
                </span>
                {sim.params.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="text-[11px] font-semibold text-sky-700 hover:underline"
                  >
                    Mặc định
                  </button>
                )}
              </div>

              {sim.params.length === 0 ? (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  Mô hình trực quan hóa đường sức tĩnh trong không gian 3D. Dùng chuột kéo hoặc chọn góc nhìn trên thanh công cụ để khảo sát.
                </div>
              ) : (
                sim.params.map((p) => {
                  const val = params[p.key] ?? p.defaultValue;
                  return (
                    <div key={p.key} className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`param-${sim.id}-${p.key}`}
                          className="text-xs font-semibold text-slate-800 leading-tight"
                        >
                          {p.label}
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            id={`param-${sim.id}-${p.key}`}
                            type="number"
                            min={p.min}
                            max={p.max}
                            step={p.step}
                            value={val}
                            onChange={(e) => handleParamChange(p.key, parseFloat(e.target.value), p.min, p.max)}
                            className="w-20 px-2 py-1 text-right text-xs font-mono-tabular font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-500"
                          />
                          {p.unit && (
                            <span className="text-[11px] font-medium text-slate-500 min-w-[26px]">
                              {p.unit}
                            </span>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={p.min}
                        max={p.max}
                        step={p.step}
                        value={val}
                        onChange={(e) => handleParamChange(p.key, parseFloat(e.target.value), p.min, p.max)}
                        className="w-full accent-sky-600 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-slate-400 font-mono-tabular">
                        <span>{p.min} {p.unit}</span>
                        <span>{p.max} {p.unit}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {sim.id === '3d-01' && (
              <div className="border-t border-slate-200 pt-2.5 space-y-1.5 text-[11px] text-slate-600">
                <div className="font-semibold text-slate-700">Chú giải vectơ & quỹ đạo</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-yellow-400 inline-block" /> Vận tốc v⃗</span>
                  <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Thành phần v⃗ₓ</span>
                  <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Thành phần v⃗ᵧ</span>
                  <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" /> Trọng trường g⃗</span>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* ZONE 4: Live Results, SVG Graph & Offline Notes */}
      {sim.id === '3d-01' && metrics && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Kết quả đo đạc & Đồ thị quỹ đạo ném xiên (hệ SI)
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                metrics.landed
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-sky-50 text-sky-700 border border-sky-200'
              }`}
            >
              {metrics.landed ? 'Đã chạm đất (giữ nguyên kết quả)' : 'Đang chuyển động'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: 'Thời gian bay T', value: `${metrics.tFlight.toFixed(2)} s` },
              { label: 'Độ cao cực đại H_max', value: `${metrics.hMax.toFixed(2)} m` },
              { label: 'Tầm bay xa R', value: `${metrics.range.toFixed(2)} m` },
              { label: 'Tọa độ (x, y)', value: `(${metrics.x.toFixed(2)}, ${metrics.y.toFixed(2)}) m` },
              { label: 'Thành phần (vₓ, vᵧ)', value: `(${metrics.vx.toFixed(2)}, ${metrics.vy.toFixed(2)}) m/s` },
              { label: 'Tốc độ |v| tại t', value: `${metrics.v.toFixed(2)} m/s` },
            ].map((item) => (
              <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className="text-xs sm:text-sm font-bold font-mono-tabular text-slate-900 mt-0.5">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <ProjectileSvgPlot metrics={metrics} />
        </section>
      )}

      {/* Offline 3D Practice Notes & Save Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <input
          type="text"
          value={practiceNote}
          onChange={(e) => setPracticeNote(e.target.value)}
          placeholder="Ghi chú quan sát / nhận xét mô phỏng 3D để lưu ngoại tuyến..."
          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-sky-500"
        />
        <button
          type="button"
          onClick={() => void handleSave3DPractice()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          Lưu bài thực hành 3D
        </button>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {savedNotice}
          </span>
        )}
      </div>

      {/* Filter Pills + Full 36-Model Catalog Grid */}
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 10, 11, 12, 'Mở rộng'] as const).map((g) => (
          <button
            key={String(g)}
            type="button"
            onClick={() => setGradeFilter(g)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              gradeFilter === g
                ? 'bg-sky-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {g === 'all' ? `Tất cả (${SIMULATIONS_3D.length})` : g === 'Mở rộng' ? 'Mở rộng' : `Vật lý ${g}`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {filteredSims.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelectedId(item.id)}
            className={`p-3 rounded-xl border text-left transition-colors ${
              item.id === selectedId
                ? 'bg-sky-50 border-sky-500 text-sky-900'
                : 'bg-white border-slate-200 text-slate-700 hover:border-sky-300'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-slate-500">
              3D-{String(item.index).padStart(2, '0')} · {item.grade === 'Mở rộng' ? 'Mở rộng' : `Lớp ${item.grade}`}
            </div>
            <div className="text-xs font-bold mt-0.5 line-clamp-2">{item.title}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
