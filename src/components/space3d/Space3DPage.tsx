import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  LayoutPanelLeft,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Save,
  Scan,
  Search,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SIMULATIONS_3D } from '../../data/simulations3d';
import { saveOfflinePractice } from '../../services/offlineDb';
import { LabCategory } from '../../types/physics';
import { getLessonsForSim3D } from '../../utils/curriculumMapping';
import { renderLatexToHtml } from '../../utils/mathUtils';
import type { LessonReturnContext } from '../CurriculumPage';
import { SimulationErrorBoundary, SimulationLoading, WebGLFallback } from './SimulationErrorBoundary';
import type { CameraCommand, CameraViewMode, ProjectileMetrics, SceneOverlayOptions } from './ThreeLabViewport';

const ThreeLabViewport = React.lazy(() =>
  import('./ThreeLabViewport').then((m) => ({ default: m.ThreeLabViewport }))
);

interface Space3DPageProps {
  initialSimId?: string | null;
  returnLesson?: LessonReturnContext | null;
  onReturnToLesson?: (ctx: LessonReturnContext) => void;
  onOpen2DFallback?: () => void;
  onToggleMainSidebar?: (collapse: boolean) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];
const LAYOUT_STORAGE_KEY = 'pls_3d_workspace_layout_v1';

const CATEGORY_LABEL: Record<LabCategory, string> = {
  'co-hoc': 'Cơ học',
  'dao-dong-song': 'Dao động & Sóng',
  'dien-hoc': 'Điện học',
  'tu-truong': 'Từ trường & Cảm ứng',
  'nhiet-hoc': 'Nhiệt học',
  'hat-nhan': 'Hạt nhân & Nguyên tử',
  'quang-hoc': 'Quang học & Lượng tử',
};

const fmtVi = (n: number, digits = 2) =>
  Number.isFinite(n)
    ? n.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';

interface StoredLayout {
  leftOpen: boolean;
  rightOpen: boolean;
  theme: 'light' | 'dark';
  showGraph: boolean;
}

function loadLayout(): StoredLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        leftOpen: typeof p.leftOpen === 'boolean' ? p.leftOpen : true,
        rightOpen: typeof p.rightOpen === 'boolean' ? p.rightOpen : true,
        theme: p.theme === 'dark' ? 'dark' : 'light',
        showGraph: typeof p.showGraph === 'boolean' ? p.showGraph : true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { leftOpen: true, rightOpen: true, theme: 'light', showGraph: true };
}

const ProjectileSvgPlot: React.FC<{ metrics: ProjectileMetrics }> = ({ metrics }) => {
  const [hoverPt, setHoverPt] = useState<{ x: number; y: number } | null>(null);
  const width = 620;
  const height = 215;
  const padL = 46;
  const padR = 22;
  const padT = 20;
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
        className="w-full h-auto max-h-[225px] bg-slate-950 rounded-xl border border-slate-800"
        role="img"
        aria-label="Đồ thị quỹ đạo y theo x"
        onMouseLeave={() => setHoverPt(null)}
      >
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const gy = groundY - f * (groundY - padT);
          const gx = padL + f * (width - padL - padR);
          return (
            <g key={f}>
              <line x1={padL} y1={gy} x2={width - padR} y2={gy} stroke="#1e293b" strokeWidth="1" />
              <line x1={gx} y1={padT} x2={gx} y2={groundY} stroke="#1e293b" strokeWidth="1" />
              <text x={padL - 7} y={gy + 3} fill="#94a3b8" fontSize="9.5" textAnchor="end">
                {fmtVi(f * maxY, 1)}
              </text>
              <text x={gx} y={groundY + 13} fill="#94a3b8" fontSize="9.5" textAnchor="middle">
                {fmtVi(f * maxX, 1)}
              </text>
            </g>
          );
        })}

        <line x1={padL} y1={groundY} x2={width - padR} y2={groundY} stroke="#94a3b8" strokeWidth="1.5" />
        <line x1={padL} y1={padT} x2={padL} y2={groundY} stroke="#94a3b8" strokeWidth="1.5" />

        <text x={width - padR} y={groundY + 27} fill="#cbd5e1" fontSize="10.5" textAnchor="end">
          x (m) — Tầm xa R = {fmtVi(metrics.range)} m
        </text>
        <text x={padL + 6} y={padT + 8} fill="#cbd5e1" fontSize="10.5">
          y (m)
        </text>

        <line x1={peakX} y1={peakY} x2={peakX} y2={groundY} stroke="#34d399" strokeDasharray="4 4" strokeWidth="1" />
        {pathD && <path d={pathD} fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.9" />}

        {/* Interactive invisible hover points */}
        {metrics.trajectory.map((pt, i) => (
          <circle
            key={i}
            cx={toSvgX(pt.x)}
            cy={toSvgY(pt.y)}
            r="6"
            fill="transparent"
            onMouseEnter={() => setHoverPt(pt)}
          />
        ))}

        <circle cx={peakX} cy={peakY} r="4.5" fill="#34d399" />
        <text x={peakX} y={Math.max(12, peakY - 8)} fill="#6ee7b7" fontSize="10" textAnchor="middle">
          Hₘₐₓ = {fmtVi(metrics.hMax)} m
        </text>

        <circle cx={landX} cy={groundY} r="4.5" fill="#f59e0b" />
        <circle cx={ballX} cy={ballY} r="6.5" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />

        {hoverPt && (
          <g>
            <circle cx={toSvgX(hoverPt.x)} cy={toSvgY(hoverPt.y)} r="4" fill="#e0f2fe" />
            <rect
              x={Math.min(width - 140, Math.max(padL, toSvgX(hoverPt.x) - 58))}
              y={Math.max(6, toSvgY(hoverPt.y) - 28)}
              width="124"
              height="20"
              rx="5"
              fill="#0f172a"
              stroke="#38bdf8"
              strokeWidth="1"
            />
            <text
              x={Math.min(width - 78, Math.max(padL + 62, toSvgX(hoverPt.x) + 4))}
              y={Math.max(19, toSvgY(hoverPt.y) - 15)}
              fill="#f8fafc"
              fontSize="9.5"
              textAnchor="middle"
            >
              x={fmtVi(hoverPt.x)}m, y={fmtVi(hoverPt.y)}m
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};

export const Space3DPage: React.FC<Space3DPageProps> = ({
  initialSimId,
  returnLesson,
  onReturnToLesson,
  onOpen2DFallback,
  onToggleMainSidebar,
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialSimId || SIMULATIONS_3D[0].id);
  const sim = useMemo(() => SIMULATIONS_3D.find((s) => s.id === selectedId) || SIMULATIONS_3D[0], [selectedId]);

  useEffect(() => {
    if (initialSimId) setSelectedId(initialSimId);
  }, [initialSimId]);

  const initialLayout = useMemo(() => loadLayout(), []);
  const [leftOpen, setLeftOpen] = useState(initialLayout.leftOpen);
  const [rightOpen, setRightOpen] = useState(initialLayout.rightOpen);
  const [theme, setTheme] = useState<'light' | 'dark'>(initialLayout.theme);
  const [showGraph, setShowGraph] = useState(initialLayout.showGraph);
  const [presentationMode, setPresentationMode] = useState(false);

  const [overlays, setOverlays] = useState<SceneOverlayOptions>({
    grid: true,
    axes: true,
    vectors: true,
    trajectory: true,
  });
  const [showLegend, setShowLegend] = useState(true);
  const [showOverlayMenu, setShowOverlayMenu] = useState(false);

  // Persist user's preferred layout
  useEffect(() => {
    try {
      localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({ leftOpen, rightOpen, theme, showGraph })
      );
    } catch {
      // ignore
    }
  }, [leftOpen, rightOpen, theme, showGraph]);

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
  const [camCmd, setCamCmd] = useState<CameraCommand | null>(null);
  const [snapSeq, setSnapSeq] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ProjectileMetrics | null>(null);
  const [practiceNote, setPracticeNote] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Catalog search & filters inside Left Zone
  const [catalogQuery, setCatalogQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'all' | 10 | 11 | 12 | 'Mở rộng'>('all');

  const stageRef = useRef<HTMLDivElement | null>(null);

  const handleWebGLError = useCallback((msg: string) => setWebglError(msg || null), []);
  const handleMetrics = useCallback((m: ProjectileMetrics | null) => setMetrics(m), []);

  const triggerCamera = (mode: CameraViewMode) => {
    setCamCmd({ mode, seq: Date.now() + Math.random() });
  };

  // Presentation mode + Esc key support (fallback in-app expand if Fullscreen API blocked)
  const togglePresentation = useCallback(() => {
    setPresentationMode((prev) => {
      const next = !prev;
      onToggleMainSidebar?.(next);
      if (next) {
        setLeftOpen(false);
        stageRef.current?.requestFullscreen?.().catch(() => {});
      } else {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        setLeftOpen(true);
      }
      return next;
    });
  }, [onToggleMainSidebar]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && presentationMode) {
        setPresentationMode(false);
        setLeftOpen(true);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && presentationMode) {
        setPresentationMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [presentationMode]);

  const handleParamChange = (key: string, raw: number, min: number, max: number) => {
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(min, Math.min(max, raw));
    setParams((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleResetLayout = () => {
    setLeftOpen(true);
    setRightOpen(true);
    setTheme('light');
    setShowGraph(true);
    setOverlays({ grid: true, axes: true, vectors: true, trajectory: true });
    setShowLegend(true);
    setPresentationMode(false);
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

  const linkedLessons = useMemo(() => getLessonsForSim3D(sim.id), [sim.id]);

  const filteredGrouped = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    const list = SIMULATIONS_3D.filter((s) => {
      if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        CATEGORY_LABEL[s.category].toLowerCase().includes(q)
      );
    });
    const map = new Map<LabCategory, typeof list>();
    list.forEach((s) => {
      const arr = map.get(s.category) || [];
      arr.push(s);
      map.set(s.category, arr);
    });
    return Array.from(map.entries());
  }, [catalogQuery, gradeFilter]);

  const handleSave3DPractice = async () => {
    const numericGrade: 10 | 11 | 12 =
      sim.grade === 10 || sim.grade === 11 || sim.grade === 12 ? sim.grade : 11;
    const summaryParams = sim.params
      .map((p) => `${p.label}=${params[p.key] ?? p.defaultValue}${p.unit ? ` ${p.unit}` : ''}`)
      .join('; ');
    const projSummary =
      sim.id === '3d-01' && metrics
        ? ` | T=${fmtVi(metrics.tFlight)}s, H_max=${fmtVi(metrics.hMax)}m, R=${fmtVi(metrics.range)}m`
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
    setSavedNotice('Đã lưu bài thực hành 3D vào bộ nhớ ngoại tuyến (IndexedDB).');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  // Compute CSS Grid columns dynamically so there is zero empty dead space
  const gridColsClass = useMemo(() => {
    if (leftOpen && rightOpen) return 'lg:grid-cols-[minmax(215px,21%)_minmax(0,1fr)_minmax(265px,25%)]';
    if (leftOpen && !rightOpen) return 'lg:grid-cols-[minmax(215px,22%)_minmax(0,1fr)]';
    if (!leftOpen && rightOpen) return 'lg:grid-cols-[minmax(0,1fr)_minmax(270px,26%)]';
    return 'lg:grid-cols-1';
  }, [leftOpen, rightOpen]);

  return (
    <div
      ref={stageRef}
      className={`${presentationMode ? 'bg-slate-50 p-3 min-h-screen' : ''} space-y-2.5`}
    >
      {/* Optional Return-to-Lesson Bar when opened from Curriculum */}
      {returnLesson && onReturnToLesson && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onReturnToLesson(returnLesson)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 hover:text-sky-950"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay về bài học: {returnLesson.lessonTitle} (Vật lí {returnLesson.grade})
          </button>
          <span className="text-[11px] text-sky-700 font-medium">
            Giữ nguyên bài học đã chọn
          </span>
        </div>
      )}

      {/* 3-ZONE SIMULATION WORKSPACE */}
      <div className={`grid grid-cols-1 ${gridColsClass} gap-3 items-start`}>
        {/* ZONE LEFT (~20%): Searchable, Grouped 3D Catalog (Independent Scroll) */}
        {leftOpen && (
          <aside className="bg-white border border-slate-200 rounded-xl flex flex-col max-h-[calc(100vh-120px)] lg:sticky lg:top-16">
            <div className="p-2.5 border-b border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  Danh mục 3D ({SIMULATIONS_3D.length})
                </span>
                <button
                  type="button"
                  onClick={() => setLeftOpen(false)}
                  title="Thu gọn danh mục mô phỏng"
                  className="p-1 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Tìm mô phỏng..."
                  className="w-full pl-8 pr-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(['all', 10, 11, 12, 'Mở rộng'] as const).map((g) => (
                  <button
                    key={String(g)}
                    type="button"
                    onClick={() => setGradeFilter(g)}
                    className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                      gradeFilter === g
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {g === 'all' ? 'Tất cả' : g === 'Mở rộng' ? 'Mở rộng' : `Lớp ${g}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-3">
              {filteredGrouped.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6">
                  Không tìm thấy mô phỏng phù hợp.
                </div>
              ) : (
                filteredGrouped.map(([cat, items]) => (
                  <div key={cat} className="space-y-1">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50 rounded">
                      {CATEGORY_LABEL[cat]} ({items.length})
                    </div>
                    {items.map((item) => {
                      const active = item.id === selectedId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs leading-snug transition-colors ${
                            active
                              ? 'bg-sky-50 border-sky-400 text-sky-900 font-semibold'
                              : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="text-[10px] font-mono-tabular text-slate-500">
                            3D-{String(item.index).padStart(2, '0')} ·{' '}
                            {item.grade === 'Mở rộng' ? 'Mở rộng' : `Lớp ${item.grade}`}
                          </div>
                          <div className="mt-0.5">{item.title}</div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* ZONE CENTER (~55%): Title -> Toolbar -> Canvas -> Instant Results -> Graph */}
        <section className="min-w-0 flex flex-col gap-2.5">
          {/* Header + Organized 3-Group Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                {!leftOpen && (
                  <button
                    type="button"
                    onClick={() => setLeftOpen(true)}
                    title="Hiện danh mục mô phỏng 3D"
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0"
                  >
                    <PanelLeftOpen className="w-4 h-4" />
                  </button>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h1
                      className={`${
                        presentationMode ? 'text-lg' : 'text-sm sm:text-base'
                      } font-extrabold text-slate-900 leading-tight`}
                    >
                      {sim.title}
                    </h1>
                    <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10.5px] font-semibold font-mono-tabular shrink-0">
                      3D-{String(sim.index).padStart(2, '0')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleResetLayout}
                  title="Khôi phục bố cục mặc định"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <LayoutPanelLeft className="w-4 h-4" />
                </button>
                {!rightOpen && (
                  <button
                    type="button"
                    onClick={() => setRightOpen(true)}
                    title="Hiện bảng thông số"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
                  >
                    <PanelRightOpen className="w-3.5 h-3.5" /> Thông số
                  </button>
                )}
              </div>
            </div>

            {/* 3-Group Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              {/* Group 1: Điều khiển mô phỏng */}
              <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    if (sim.id === '3d-01' && metrics?.landed) handleResetExperiment();
                    else setIsPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg"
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
                  title="Đặt lại thí nghiệm (giữ nguyên góc nhìn)"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Đặt lại</span>
                </button>
              </div>

              {/* Group 2: Tốc độ mô phỏng */}
              <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSimSpeed(spd)}
                    className={`px-1.5 py-1 text-[11px] font-semibold rounded ${
                      simSpeed === spd
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {String(spd).replace('.', ',')}×
                  </button>
                ))}
              </div>

              {/* Group 3: Quan sát */}
              <div className="flex flex-wrap items-center gap-1 flex-1">
                <button
                  type="button"
                  onClick={() => triggerCamera('zoomIn')}
                  title="Phóng to"
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => triggerCamera('zoomOut')}
                  title="Thu nhỏ"
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <select
                  aria-label="Góc nhìn camera"
                  defaultValue="perspective"
                  onChange={(e) => triggerCamera(e.target.value as CameraViewMode)}
                  className="px-2 py-1 text-xs font-medium bg-slate-100 border border-slate-200 rounded-md text-slate-800"
                >
                  <option value="perspective">Phối cảnh</option>
                  <option value="front">Chính diện</option>
                  <option value="side">Bên cạnh</option>
                  <option value="top">Từ trên xuống</option>
                </select>
                <button
                  type="button"
                  onClick={() => triggerCamera('resetView')}
                  title="Tự động căn vừa và đặt lại camera"
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                >
                  <Scan className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                  title={theme === 'light' ? 'Chuyển nền tối' : 'Chuyển nền sáng'}
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                >
                  {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowOverlayMenu((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Hiển thị
                  </button>
                  {showOverlayMenu && (
                    <div
                      onMouseLeave={() => setShowOverlayMenu(false)}
                      className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-30 space-y-1 text-xs"
                    >
                      {[
                        { key: 'grid', label: 'Lưới tọa độ' },
                        { key: 'axes', label: 'Trục tọa độ' },
                        { key: 'vectors', label: 'Vectơ lực / vận tốc' },
                        { key: 'trajectory', label: 'Quỹ đạo & vệt bay' },
                      ].map((item) => (
                        <label key={item.key} className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                          <input
                            type="checkbox"
                            checked={overlays[item.key as keyof SceneOverlayOptions]}
                            onChange={(e) =>
                              setOverlays((o) => ({ ...o, [item.key]: e.target.checked }))
                            }
                            className="accent-sky-600"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                      <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer border-t border-slate-100 pt-1.5">
                        <input
                          type="checkbox"
                          checked={showLegend}
                          onChange={(e) => setShowLegend(e.target.checked)}
                          className="accent-sky-600"
                        />
                        <span>Chú giải màu</span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    onClick={togglePresentation}
                    title={presentationMode ? 'Thoát trình chiếu (Esc)' : 'Chế độ trình chiếu'}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md ${
                      presentationMode
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {presentationMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span className="hidden xl:inline">{presentationMode ? 'Thoát (Esc)' : 'Trình chiếu'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnapSeq((s) => s + 1)}
                    title="Chụp ảnh mô phỏng 3D"
                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3D WebGL Canvas (NO blank space beneath — results sit flush underneath) */}
          <div
            className={`relative w-full rounded-2xl overflow-hidden border border-slate-300 ${
              theme === 'light' ? 'bg-slate-100' : 'bg-slate-950'
            } ${presentationMode ? 'h-[66vh] min-h-[420px]' : 'h-[430px] xl:h-[490px] min-h-[340px]'}`}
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
                    theme={theme}
                    overlays={overlays}
                    cameraCommand={camCmd}
                    snapshotReq={snapSeq}
                    onWebGLContextError={handleWebGLError}
                    onMetrics={handleMetrics}
                  />
                </Suspense>
              </SimulationErrorBoundary>
            )}
          </div>

          {/* Legend Strip */}
          {showLegend && sim.id === '3d-01' && (
            <div className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-700">
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-yellow-400 inline-block" /> Vận tốc v⃗</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> v⃗ₓ / Quỹ đạo dự kiến</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> v⃗ᵧ / Đỉnh Hₘₐₓ</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" /> Trọng trường g⃗</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> Vệt thực tế / Điểm rơi R</span>
            </div>
          )}

          {/* Instant Live Results RIGHT under Canvas */}
          {sim.id === '3d-01' && metrics ? (
            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">
                  Kết quả đo tức thời (hệ SI)
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    metrics.landed
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-sky-50 text-sky-700 border border-sky-200'
                  }`}
                >
                  {metrics.landed ? 'Đã chạm đất (giữ kết quả)' : `Đang bay · t = ${fmtVi(metrics.t)} s`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
                {[
                  { label: 'Thời gian bay T', value: `${fmtVi(metrics.tFlight)} s` },
                  { label: 'Cao cực đại Hₘₐₓ', value: `${fmtVi(metrics.hMax)} m` },
                  { label: 'Tầm bay xa R', value: `${fmtVi(metrics.range)} m` },
                  { label: 'Tọa độ (x, y)', value: `(${fmtVi(metrics.x)}; ${fmtVi(metrics.y)}) m` },
                  { label: '(vₓ, vᵧ)', value: `(${fmtVi(metrics.vx)}; ${fmtVi(metrics.vy)}) m/s` },
                  { label: 'Tốc độ |v|', value: `${fmtVi(metrics.v)} m/s` },
                ].map((m) => (
                  <div key={m.label} className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <div className="text-[10.5px] text-slate-500">{m.label}</div>
                    <div className={`${presentationMode ? 'text-sm' : 'text-xs'} font-bold font-mono-tabular text-slate-900`}>
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowGraph((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900"
                >
                  {showGraph ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  {showGraph ? 'Thu gọn đồ thị y(x)' : 'Mở đồ thị quỹ đạo y(x)'}
                </button>
                {showGraph && (
                  <div className="mt-2">
                    <ProjectileSvgPlot metrics={metrics} />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-700">
                <strong className="text-slate-900">Công thức trọng tâm: </strong>
                <span
                  dangerouslySetInnerHTML={{
                    __html: renderLatexToHtml(sim.formula, false),
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sim.params.map((p) => (
                  <span
                    key={p.key}
                    className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 font-mono-tabular text-[11px] text-slate-700"
                  >
                    {p.key}: {fmtVi(params[p.key] ?? p.defaultValue, p.step < 1 ? 2 : 0)} {p.unit}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ZONE RIGHT (~25%): Compact Parameters First, Collapsible Theory/Notes Below */}
        {rightOpen && (
          <aside className="bg-white border border-slate-200 rounded-xl flex flex-col max-h-[calc(100vh-120px)] lg:sticky lg:top-16 overflow-y-auto">
            <div className="p-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">Thông số điều khiển</span>
              <div className="flex items-center gap-1.5">
                {sim.params.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="text-[11px] font-semibold text-sky-700 hover:underline"
                  >
                    Mặc định
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRightOpen(false)}
                  title="Thu gọn bảng thông số"
                  className="p-1 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <PanelRightClose className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Compact Sliders */}
            <div className="p-2.5 space-y-2 border-b border-slate-200">
              {sim.params.length === 0 ? (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  Mô hình trường tĩnh 3D. Dùng chuột kéo hoặc đổi góc nhìn để quan sát đường sức.
                </div>
              ) : (
                sim.params.map((p) => {
                  const val = params[p.key] ?? p.defaultValue;
                  return (
                    <div key={p.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <label
                          htmlFor={`param-${sim.id}-${p.key}`}
                          className="text-[11.5px] font-semibold text-slate-800 leading-tight min-w-0"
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
                            className="w-16 px-1.5 py-0.5 text-right text-xs font-mono-tabular font-semibold bg-slate-50 border border-slate-300 rounded focus:outline-none focus:border-sky-500"
                          />
                          {p.unit && (
                            <span className="text-[10.5px] text-slate-500 min-w-[22px]">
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
                        className="w-full h-1.5 accent-sky-600 cursor-pointer"
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Collapsible Knowledge & Practice Sections */}
            <div className="p-2.5 space-y-2 text-xs">
              <details open className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                <summary className="font-bold text-slate-800 cursor-pointer">
                  Mục tiêu & Công thức
                </summary>
                <p className="mt-1.5 text-slate-600 leading-relaxed">{sim.description}</p>
                <div
                  className="mt-2 p-2 rounded bg-white border border-slate-200 overflow-x-auto text-slate-900"
                  dangerouslySetInnerHTML={{
                    __html: renderLatexToHtml(sim.formula, true),
                  }}
                />
              </details>

              {linkedLessons.length > 0 && (
                <details className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <summary className="font-bold text-slate-800 cursor-pointer">
                    Bài học liên quan ({linkedLessons.length})
                  </summary>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-slate-700">
                    {linkedLessons.map((ref) => (
                      <li key={ref.lessonId} className="leading-snug">
                        <span className="font-semibold text-sky-700">VL {ref.grade}</span> ·{' '}
                        {ref.lessonNumber ? `${ref.lessonNumber}: ` : ''}
                        {ref.title}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              <details className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                <summary className="font-bold text-slate-800 cursor-pointer">
                  Hướng dẫn thao tác
                </summary>
                <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11px] text-slate-600">
                  <li>Kéo chuột trái để xoay mô hình 3D quanh tâm.</li>
                  <li>Cuộn con lăn (hoặc chụm hai ngón) để phóng to / thu nhỏ.</li>
                  <li>Giữ chuột phải (hoặc Shift + kéo) để tịnh tiến góc nhìn.</li>
                  <li>Điều chỉnh thanh trượt hoặc gõ trực tiếp số liệu hệ SI để quan sát ngay.</li>
                </ul>
              </details>

              {/* Save Practice Note */}
              <div className="pt-1 space-y-2">
                <textarea
                  rows={2}
                  value={practiceNote}
                  onChange={(e) => setPracticeNote(e.target.value)}
                  placeholder="Ghi chú quan sát / nhận xét..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => void handleSave3DPractice()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Lưu bài thực hành 3D
                </button>
                {savedNotice && (
                  <div className="flex items-start gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{savedNotice}</span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
