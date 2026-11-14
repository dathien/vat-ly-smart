import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileJson,
  FlaskConical,
  FolderOpen,
  Grid,
  Highlighter,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Pause,
  Pen,
  Play,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Shapes,
  Sigma,
  Square,
  Table as TableIcon,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { SOLVER_FORMULAS, SolverFormulaDef } from '../../data/physicsSolverData';
import {
  ExperimentDef,
  PhysicsShapeKind,
  QuestionGraphData,
  QuestionItem,
  QuestionTableData,
  TeachingBoardLecture,
  TeachingBoardObject,
  TeachingBoardSlide,
  TeachingBoardStroke,
  TeachingBoardTool,
} from '../../types/physics';
import { escapeHtml, normalizeVectorLatex, renderLatexToHtml, renderRichContentToHtml } from '../../utils/mathUtils';
import { MathFormula, MathText } from '../common/MathText';
import { PhysicsMathEditor, QUICK_PHYSICS_VECTOR_ITEMS } from '../common/PhysicsMathEditor';
import { SvgPhysicsLabel, drawCanvasPhysicsLabel } from '../common/SvgPhysicsLabel';
import {
  CircuitDiagramEditor,
  GraphDataEditor,
  ImageAttachmentEditor,
  PhysicsCircuitSvg,
  PhysicsGraphSvg,
  PhysicsTableView,
  TableDataEditor,
  graphDataToSvgString,
} from '../common/PhysicsVisuals';
import { Physics2DCanvas } from '../lab/Physics2DCanvas';

interface PhysicsTeachingBoardProps {
  questions: QuestionItem[];
}

const BOARD_WIDTH = 1120;
const BOARD_HEIGHT = 640;
const LECTURES_STORAGE_KEY = 'pls2026_teaching_lectures';

const PHYSICS_LIBRARY: {
  group: string;
  items: { kind: PhysicsShapeKind; label: string; defaultLabel: string; color: string }[];
}[] = [
  {
    group: 'Cơ học',
    items: [
      { kind: 'block', label: 'Vật khối m', defaultLabel: 'm', color: '#0284c7' },
      { kind: 'particle', label: 'Chất điểm', defaultLabel: 'M', color: '#0369a1' },
      { kind: 'vector-force', label: 'Vectơ lực', defaultLabel: '\\vec{F}', color: '#dc2626' },
      { kind: 'spring', label: 'Lò xo', defaultLabel: 'k', color: '#0ea5e9' },
      { kind: 'pendulum', label: 'Con lắc đơn', defaultLabel: 'l, m', color: '#7c3aed' },
      { kind: 'incline', label: 'Mặt phẳng nghiêng', defaultLabel: 'α', color: '#475569' },
      { kind: 'pulley', label: 'Ròng rọc', defaultLabel: 'R', color: '#334155' },
      { kind: 'car', label: 'Xe chuyển động', defaultLabel: '\\vec{v}', color: '#0f766e' },
    ],
  },
  {
    group: 'Điện & Từ học',
    items: [
      { kind: 'charge-pos', label: 'Điện tích +q', defaultLabel: '+q', color: '#dc2626' },
      { kind: 'charge-neg', label: 'Điện tích -q', defaultLabel: '-q', color: '#2563eb' },
      { kind: 'magnet', label: 'Nam châm N-S', defaultLabel: 'N - S', color: '#dc2626' },
      { kind: 'coil', label: 'Cuộn dây', defaultLabel: 'N vòng', color: '#b45309' },
      { kind: 'resistor', label: 'Điện trở R', defaultLabel: 'R', color: '#d97706' },
      { kind: 'source', label: 'Nguồn điện E', defaultLabel: 'E, r', color: '#16a34a' },
      { kind: 'capacitor', label: 'Tụ điện C', defaultLabel: 'C', color: '#0284c7' },
      { kind: 'ammeter', label: 'Ampe kế', defaultLabel: 'A', color: '#0f766e' },
      { kind: 'voltmeter', label: 'Vôn kế', defaultLabel: 'V', color: '#7c3aed' },
      { kind: 'switch', label: 'Khóa K', defaultLabel: 'K', color: '#334155' },
    ],
  },
  {
    group: 'Quang học & Đồ thị mẫu',
    items: [
      { kind: 'mirror', label: 'Gương phẳng', defaultLabel: 'G', color: '#0284c7' },
      { kind: 'lens-conv', label: 'Thấu kính hội tụ', defaultLabel: 'O, f>0', color: '#0891b2' },
      { kind: 'lens-div', label: 'Thấu kính phân kỳ', defaultLabel: 'O, f<0', color: '#6366f1' },
      { kind: 'ray', label: 'Tia sáng', defaultLabel: 'Tia tới', color: '#eab308' },
      { kind: 'graph-motion', label: 'Đồ thị chuyển động', defaultLabel: 'v - t', color: '#0284c7' },
      { kind: 'graph-oscillation', label: 'Đồ thị dao động', defaultLabel: 'x - t', color: '#7c3aed' },
      { kind: 'graph-wave', label: 'Đồ thị sóng', defaultLabel: 'u - x', color: '#0891b2' },
      { kind: 'graph-thermo-electric', label: 'Đồ thị nhiệt / điện', defaultLabel: 'p - V', color: '#dc2626' },
    ],
  },
];

function createEmptySlide(index = 1): TeachingBoardSlide {
  return {
    id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: `Trang ${index}`,
    background: 'white-grid',
    strokes: [],
    objects: [],
  };
}

function createInitialLecture(): TeachingBoardLecture {
  const slide1 = createEmptySlide(1);
  slide1.title = 'Trang 1 — Mở đầu bài giảng';
  slide1.objects = [
    {
      id: 'obj-welcome-title',
      kind: 'text',
      x: 40,
      y: 36,
      width: 560,
      height: 52,
      rotation: 0,
      scale: 1,
      color: '#0f172a',
      strokeWidth: 2,
      text: 'CHỦ ĐỀ: PHÂN TÍCH LỰC & CHUYỂN ĐỘNG TRÊN MẶT PHẲNG NGHIÊNG',
      fontSize: 18,
    },
    {
      id: 'obj-welcome-math',
      kind: 'math',
      x: 40,
      y: 102,
      width: 310,
      height: 76,
      rotation: 0,
      scale: 1,
      color: '#1e3a8a',
      strokeWidth: 2,
      latex: '\\vec{F}_{hp} = m\\vec{a} = \\vec{P} + \\vec{N} + \\vec{F}_{ms}',
    },
    {
      id: 'obj-welcome-incline',
      kind: 'physics',
      physicsShape: 'incline',
      x: 150,
      y: 320,
      width: 200,
      height: 110,
      rotation: 0,
      scale: 1,
      color: '#475569',
      strokeWidth: 2.5,
      label: 'α = 30°',
    },
    {
      id: 'obj-welcome-block',
      kind: 'physics',
      physicsShape: 'block',
      x: 220,
      y: 255,
      width: 80,
      height: 56,
      rotation: -28,
      scale: 1,
      color: '#0284c7',
      strokeWidth: 2.5,
      label: 'm',
    },
    {
      id: 'obj-welcome-vec',
      kind: 'physics',
      physicsShape: 'vector-force',
      x: 245,
      y: 280,
      width: 96,
      height: 40,
      rotation: 90,
      scale: 1,
      color: '#dc2626',
      strokeWidth: 3,
      label: 'P⃗',
    },
  ];
  return {
    id: `lec-${Date.now()}`,
    title: 'Bài giảng Vật lý tương tác — Mẫu khởi tạo',
    grade: 10,
    updatedAt: new Date().toISOString(),
    slides: [slide1],
  };
}

function loadSavedLectures(): TeachingBoardLecture[] {
  try {
    const raw = localStorage.getItem(LECTURES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TeachingBoardLecture[]) : [];
  } catch {
    return [];
  }
}

const RenderPhysicsShapeSvg: React.FC<{
  kind: PhysicsShapeKind;
  color: string;
  label?: string;
  strokeWidth?: number;
}> = ({ kind, color, label, strokeWidth = 2.5 }) => {
  const lbl = label ?? '';
  switch (kind) {
    case 'block':
      return (
        <svg viewBox="-50 -36 100 72" className="w-full h-full overflow-visible">
          <rect x={-34} y={-22} width={68} height={44} rx={5} fill="#e0f2fe" stroke={color} strokeWidth={strokeWidth} />
          <text x={0} y={5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'particle':
      return (
        <svg viewBox="-35 -35 70 70" className="w-full h-full overflow-visible">
          <circle cx={0} cy={0} r={14} fill={color} />
          <circle cx={0} cy={0} r={22} fill="none" stroke={color} strokeWidth={1.4} strokeDasharray="3 3" />
          <text x={0} y={-24} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'incline':
      return (
        <svg viewBox="-110 -65 220 125" className="w-full h-full overflow-visible">
          <polygon points="-100,48 100,48 100,-55" fill="#e2e8f0" stroke={color} strokeWidth={strokeWidth} />
          <path d="M -55 48 A 45 45 0 0 0 -62 28" fill="none" stroke={color} strokeWidth={1.8} />
          <text x={40} y={32} fontSize="13" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'spring':
      return (
        <svg viewBox="-75 -26 150 52" className="w-full h-full overflow-visible">
          <line x1={-70} y1={-16} x2={-70} y2={16} stroke="#334155" strokeWidth={3} />
          <polyline
            points="-70,0 -50,0 -42,-14 -28,14 -14,-14 0,14 14,-14 28,14 42,-14 52,0 70,0"
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <text x={0} y={-18} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'pendulum':
      return (
        <svg viewBox="-45 -72 90 144" className="w-full h-full overflow-visible">
          <line x1={-32} y1={-62} x2={32} y2={-62} stroke="#334155" strokeWidth={3.5} />
          <line x1={0} y1={-62} x2={0} y2={40} stroke={color} strokeWidth={strokeWidth} />
          <circle cx={0} cy={52} r={15} fill="#ede9fe" stroke={color} strokeWidth={strokeWidth} />
          <text x={18} y={-8} fontSize="13" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'pulley':
      return (
        <svg viewBox="-45 -45 90 120" className="w-full h-full overflow-visible">
          <line x1={0} y1={-40} x2={0} y2={0} stroke="#334155" strokeWidth={3} />
          <circle cx={0} cy={0} r={24} fill="#f1f5f9" stroke={color} strokeWidth={strokeWidth} />
          <circle cx={0} cy={0} r={5} fill={color} />
          <line x1={-22} y1={0} x2={-22} y2={62} stroke="#64748b" strokeWidth={2} />
          <line x1={22} y1={0} x2={22} y2={62} stroke="#64748b" strokeWidth={2} />
          <text x={28} y={-18} fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'car':
      return (
        <svg viewBox="-65 -35 130 70" className="w-full h-full overflow-visible">
          <rect x={-48} y={-16} width={96} height={30} rx={6} fill="#ccfbf1" stroke={color} strokeWidth={strokeWidth} />
          <circle cx={-26} cy={18} r={9} fill="#334155" />
          <circle cx={26} cy={18} r={9} fill="#334155" />
          <line x1={48} y1={-2} x2={76} y2={-2} stroke="#dc2626" strokeWidth={2.5} />
          <polygon points="82,-2 72,-7 72,3" fill="#dc2626" />
          <SvgPhysicsLabel label={lbl} x={0} y={5} fontSize={13} color="#0f172a" />
        </svg>
      );
    case 'vector-force':
      return (
        <svg viewBox="-10 -28 110 52" className="w-full h-full overflow-visible">
          <line x1={0} y1={4} x2={78} y2={4} stroke={color} strokeWidth={strokeWidth} />
          <polygon points="88,4 74,-2 74,10" fill={color} />
          <SvgPhysicsLabel label={lbl} x={44} y={-8} fontSize={14} color={color} />
        </svg>
      );
    case 'charge-pos':
    case 'charge-neg': {
      const isPos = kind === 'charge-pos';
      return (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <circle cx={0} cy={0} r={20} fill={isPos ? '#fee2e2' : '#dbeafe'} stroke={color} strokeWidth={strokeWidth} />
          <text x={0} y={6} textAnchor="middle" fontSize="20" fontWeight="bold" fill={color}>
            {isPos ? '+' : '−'}
          </text>
          <text x={0} y={32} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    }
    case 'magnet':
      return (
        <svg viewBox="-65 -26 130 52" className="w-full h-full overflow-visible">
          <rect x={-55} y={-16} width={55} height={32} fill="#ef4444" stroke="#334155" strokeWidth={2} />
          <rect x={0} y={-16} width={55} height={32} fill="#3b82f6" stroke="#334155" strokeWidth={2} />
          <text x={-27} y={5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#ffffff">N</text>
          <text x={27} y={5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#ffffff">S</text>
          <text x={0} y={-22} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'coil':
      return (
        <svg viewBox="-65 -26 130 52" className="w-full h-full overflow-visible">
          <line x1={-62} y1={0} x2={-42} y2={0} stroke="#334155" strokeWidth={2} />
          {[-34, -17, 0, 17, 34].map((cx) => (
            <path key={cx} d={`M ${cx - 8} 0 A 8 14 0 1 1 ${cx + 8} 0`} fill="none" stroke={color} strokeWidth={strokeWidth} />
          ))}
          <line x1={42} y1={0} x2={62} y2={0} stroke="#334155" strokeWidth={2} />
          <text x={0} y={-20} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'resistor':
      return (
        <svg viewBox="-60 -26 120 52" className="w-full h-full overflow-visible">
          <line x1={-56} y1={0} x2={-26} y2={0} stroke="#334155" strokeWidth={2} />
          <rect x={-26} y={-12} width={52} height={24} fill="#fef3c7" stroke={color} strokeWidth={strokeWidth} />
          <line x1={26} y1={0} x2={56} y2={0} stroke="#334155" strokeWidth={2} />
          <text x={0} y={-18} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'source':
      return (
        <svg viewBox="-50 -30 100 60" className="w-full h-full overflow-visible">
          <line x1={-46} y1={0} x2={-8} y2={0} stroke="#334155" strokeWidth={2} />
          <line x1={-8} y1={-22} x2={-8} y2={22} stroke={color} strokeWidth={3} />
          <line x1={8} y1={-11} x2={8} y2={11} stroke={color} strokeWidth={4} />
          <line x1={8} y1={0} x2={46} y2={0} stroke="#334155" strokeWidth={2} />
          <text x={-16} y={-14} fontSize="12" fontWeight="bold" fill={color}>+</text>
          <text x={0} y={-26} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'capacitor':
      return (
        <svg viewBox="-50 -28 100 56" className="w-full h-full overflow-visible">
          <line x1={-46} y1={0} x2={-7} y2={0} stroke="#334155" strokeWidth={2} />
          <line x1={-7} y1={-20} x2={-7} y2={20} stroke={color} strokeWidth={3.2} />
          <line x1={7} y1={-20} x2={7} y2={20} stroke={color} strokeWidth={3.2} />
          <line x1={7} y1={0} x2={46} y2={0} stroke="#334155" strokeWidth={2} />
          <text x={0} y={-24} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'ammeter':
    case 'voltmeter':
      return (
        <svg viewBox="-50 -28 100 56" className="w-full h-full overflow-visible">
          <line x1={-46} y1={0} x2={-18} y2={0} stroke="#334155" strokeWidth={2} />
          <circle cx={0} cy={0} r={18} fill="#ffffff" stroke={color} strokeWidth={strokeWidth} />
          <line x1={18} y1={0} x2={46} y2={0} stroke="#334155" strokeWidth={2} />
          <text x={0} y={5} textAnchor="middle" fontSize="15" fontWeight="bold" fill={color}>
            {kind === 'ammeter' ? 'A' : 'V'}
          </text>
          {lbl && <text x={0} y={-23} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">{lbl}</text>}
        </svg>
      );
    case 'switch':
      return (
        <svg viewBox="-50 -28 100 56" className="w-full h-full overflow-visible">
          <line x1={-46} y1={0} x2={-16} y2={0} stroke="#334155" strokeWidth={2} />
          <circle cx={-16} cy={0} r={3.5} fill={color} />
          <line x1={-16} y1={0} x2={14} y2={-16} stroke={color} strokeWidth={strokeWidth} />
          <circle cx={16} cy={0} r={3.5} fill={color} />
          <line x1={16} y1={0} x2={46} y2={0} stroke="#334155" strokeWidth={2} />
          <text x={0} y={20} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'mirror':
      return (
        <svg viewBox="-25 -75 50 150" className="w-full h-full overflow-visible">
          <line x1={0} y1={-68} x2={0} y2={68} stroke={color} strokeWidth={3.5} />
          {[-60, -44, -28, -12, 4, 20, 36, 52].map((y) => (
            <line key={y} x1={0} y1={y} x2={10} y2={y + 10} stroke="#64748b" strokeWidth={1.6} />
          ))}
          <text x={-14} y={5} textAnchor="end" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'lens-conv':
      return (
        <svg viewBox="-30 -82 60 164" className="w-full h-full overflow-visible">
          <line x1={0} y1={-75} x2={0} y2={75} stroke={color} strokeWidth={strokeWidth} />
          <polyline points="-7,-65 0,-77 7,-65" fill="none" stroke={color} strokeWidth={2.4} />
          <polyline points="-7,65 0,77 7,65" fill="none" stroke={color} strokeWidth={2.4} />
          <text x={12} y={14} fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'lens-div':
      return (
        <svg viewBox="-30 -82 60 164" className="w-full h-full overflow-visible">
          <line x1={0} y1={-75} x2={0} y2={75} stroke={color} strokeWidth={strokeWidth} />
          <polyline points="-7,-75 0,-64 7,-75" fill="none" stroke={color} strokeWidth={2.4} />
          <polyline points="-7,75 0,64 7,75" fill="none" stroke={color} strokeWidth={2.4} />
          <text x={12} y={14} fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'ray':
      return (
        <svg viewBox="-5 -20 120 40" className="w-full h-full overflow-visible">
          <line x1={0} y1={0} x2={108} y2={0} stroke={color} strokeWidth={strokeWidth} />
          <polygon points="62,0 50,-5 50,5" fill={color} />
          <text x={54} y={-8} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    case 'graph-motion':
    case 'graph-oscillation':
    case 'graph-wave':
    case 'graph-thermo-electric': {
      const pathD =
        kind === 'graph-motion'
          ? 'M 22 92 L 75 40 L 145 40 L 185 18'
          : kind === 'graph-oscillation'
          ? 'M 22 58 Q 42 15 62 58 T 102 58 T 142 58 T 182 58'
          : kind === 'graph-wave'
          ? 'M 22 58 C 42 12 62 104 82 58 C 102 12 122 104 142 58 C 162 12 182 104 196 58'
          : 'M 28 20 Q 50 82 180 94';
      return (
        <svg viewBox="0 0 210 118" className="w-full h-full bg-white/95 rounded-lg border border-slate-200">
          <line x1={22} y1={12} x2={22} y2={100} stroke="#334155" strokeWidth={1.6} />
          <line x1={18} y1={98} x2={198} y2={98} stroke="#334155" strokeWidth={1.6} />
          {kind !== 'graph-motion' && kind !== 'graph-thermo-electric' && (
            <line x1={22} y1={58} x2={196} y2={58} stroke="#cbd5e1" strokeDasharray="3 3" />
          )}
          <path d={pathD} fill="none" stroke={color} strokeWidth={2.5} />
          <text x={110} y={14} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">{lbl}</text>
        </svg>
      );
    }
    default:
      return null;
  }
};

const EmbeddedBoardSim: React.FC<{
  experiment: ExperimentDef;
  initialParams?: Record<string, number>;
}> = ({ experiment, initialParams }) => {
  const [params, setParams] = useState<Record<string, number>>(() => {
    const base: Record<string, number> = {};
    experiment.params.forEach((p) => {
      base[p.key] = initialParams?.[p.key] ?? p.defaultValue;
    });
    return base;
  });
  const [isRunning, setIsRunning] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [metric, setMetric] = useState({ primary: 0, secondary: 0, simTime: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  return (
    <div
      className="w-full h-full flex flex-col bg-white rounded-xl border border-sky-300 shadow-sm overflow-hidden"
      onPointerDown={(e) => {
        // Allow interactive controls inside widget without accidentally starting object drag unless clicking header bar
        if ((e.target as HTMLElement).closest('[data-sim-interactive="true"]')) {
          e.stopPropagation();
        }
      }}
    >
      <div className="px-2.5 py-1.5 bg-sky-700 text-white text-xs font-bold flex items-center justify-between gap-2 cursor-move">
        <span className="truncate">
          [MÔ PHỎNG TƯƠNG TÁC] {experiment.code} — {experiment.title}
        </span>
        <span className="font-mono bg-sky-900/60 px-1.5 py-0.5 rounded shrink-0">
          {experiment.primaryMetricLabel}: {metric.primary} {experiment.primaryMetricUnit}
        </span>
      </div>

      <div className="flex-1 min-h-0 relative bg-slate-50" data-sim-interactive="true">
        <Physics2DCanvas
          experiment={experiment}
          params={params}
          isRunning={isRunning}
          speed={1}
          zoom={1}
          stepTrigger={0}
          resetTrigger={resetTrigger}
          showVectors
          showLabels
          onFrameMetrics={(m) =>
            setMetric({ primary: m.primaryValue, secondary: m.secondaryValue, simTime: m.simTime })
          }
          canvasRefOut={canvasRef}
        />
      </div>

      <div
        className="p-2 bg-slate-50 border-t border-slate-200 space-y-1.5 text-xs"
        data-sim-interactive="true"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold text-white ${
              isRunning ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
            }`}
          >
            {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {isRunning ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsRunning(false);
              setResetTrigger((c) => c + 1);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
          >
            <RotateCcw className="w-3 h-3" /> Làm lại
          </button>
          <span className="ml-auto font-mono text-[11px] text-slate-600">
            t = {metric.simTime.toFixed(1)}s · {experiment.secondaryMetricLabel}: {metric.secondary}{' '}
            {experiment.secondaryMetricUnit}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {experiment.params.slice(0, 2).map((p) => (
            <label key={p.key} className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                <span className="truncate">{p.label}</span>
                <span className="font-mono text-sky-700">
                  {params[p.key]} {p.unit}
                </span>
              </div>
              <input
                type="range"
                min={p.min}
                max={p.max}
                step={p.step}
                value={params[p.key] ?? p.defaultValue}
                onChange={(e) =>
                  setParams((prev) => ({ ...prev, [p.key]: parseFloat(e.target.value) }))
                }
                className="w-full accent-sky-600 cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};

export const PhysicsTeachingBoard: React.FC<PhysicsTeachingBoardProps> = ({ questions }) => {
  const [lecture, setLecture] = useState<TeachingBoardLecture>(() => createInitialLecture());
  const [savedLectures, setSavedLectures] = useState<TeachingBoardLecture[]>(() =>
    loadSavedLectures()
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // Undo / Redo per session
  const [undoStack, setUndoStack] = useState<TeachingBoardSlide[]>([]);
  const [redoStack, setRedoStack] = useState<TeachingBoardSlide[]>([]);

  // Active tool & styling
  const [tool, setTool] = useState<TeachingBoardTool>('select');
  const [drawColor, setDrawColor] = useState('#0284c7');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [zoom, setZoom] = useState(1);
  const [snapGrid, setSnapGrid] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Selection & dragging
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeStroke, setActiveStroke] = useState<TeachingBoardStroke | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    objId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origScale: number;
  } | null>(null);

  // Inline side drawer (ZERO popups)
  type DrawerTab =
    | null
    | 'physics-lib'
    | 'math'
    | 'question'
    | 'experiment'
    | 'solver'
    | 'graph'
    | 'circuit'
    | 'table'
    | 'image'
    | 'lectures';
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('physics-lib');
  const [notice, setNotice] = useState<string | null>(null);

  // MathLive inline editor state
  const [mathLatex, setMathLatex] = useState('F = m \\cdot a');
  const [editingMathObjId, setEditingMathObjId] = useState<string | null>(null);

  // Question picker state
  const [qSearch, setQSearch] = useState('');
  const [qGradeFilter, setQGradeFilter] = useState<'all' | 10 | 11 | 12>('all');

  // Experiment picker state
  const [expSearch, setExpSearch] = useState('');

  // Solver picker state
  const [solverFormula, setSolverFormula] = useState<SolverFormulaDef>(SOLVER_FORMULAS[0]);
  const [solverTarget, setSolverTarget] = useState(SOLVER_FORMULAS[0].variables[0].symbol);
  const [solverInputs, setSolverInputs] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    SOLVER_FORMULAS[0].variables.forEach((v) => (m[v.symbol] = String(v.defaultVal)));
    return m;
  });

  // Visual builders state
  const [draftGraph, setDraftGraph] = useState<QuestionGraphData | undefined>({
    title: 'Đồ thị vận tốc - thời gian v(t)',
    xLabel: 't (s)',
    yLabel: 'v (m/s)',
    points: [
      { x: 0, y: 2 },
      { x: 2, y: 6 },
      { x: 4, y: 10 },
      { x: 6, y: 14 },
    ],
  });
  const [draftCircuitSvg, setDraftCircuitSvg] = useState<string | undefined>(undefined);
  const [draftTable, setDraftTable] = useState<QuestionTableData | undefined>({
    headers: ['Lần đo', 'Chiều dài l (m)', 'Chu kỳ T (s)'],
    rows: [
      ['1', '0,50', '1,42'],
      ['2', '0,80', '1,79'],
      ['3', '1,00', '2,01'],
    ],
  });
  const [draftImage, setDraftImage] = useState<string | undefined>(undefined);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const projectUploadRef = useRef<HTMLInputElement | null>(null);

  const currentSlide = lecture.slides[activeSlideIdx] || lecture.slides[0];
  const selectedObj = useMemo(
    () => currentSlide.objects.find((o) => o.id === selectedId) || null,
    [currentSlide.objects, selectedId]
  );

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const commitSlideChange = useCallback(
    (updater: (slide: TeachingBoardSlide) => TeachingBoardSlide, recordHistory = true) => {
      setLecture((prev) => {
        const cur = prev.slides[activeSlideIdx] || prev.slides[0];
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-24), cur]);
          setRedoStack([]);
        }
        const nextSlide = updater(cur);
        const nextSlides = prev.slides.map((s, i) => (i === activeSlideIdx ? nextSlide : s));
        return { ...prev, updatedAt: new Date().toISOString(), slides: nextSlides };
      });
    },
    [activeSlideIdx]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSlide = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, currentSlide]);
    setLecture((prev) => ({
      ...prev,
      slides: prev.slides.map((s, i) => (i === activeSlideIdx ? prevSlide : s)),
    }));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSlide = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, currentSlide]);
    setLecture((prev) => ({
      ...prev,
      slides: prev.slides.map((s, i) => (i === activeSlideIdx ? nextSlide : s)),
    }));
  };

  const addObjectToSlide = (partial: Omit<TeachingBoardObject, 'id'>) => {
    const id = `obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const obj: TeachingBoardObject = { id, ...partial };
    commitSlideChange((s) => ({ ...s, objects: [...s.objects, obj] }));
    setSelectedId(id);
    setTool('select');
    return id;
  };

  const updateObject = (id: string, patch: Partial<TeachingBoardObject>, recordHistory = false) => {
    commitSlideChange(
      (s) => ({
        ...s,
        objects: s.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      }),
      recordHistory
    );
  };

  const deleteObject = (id: string) => {
    commitSlideChange((s) => ({
      ...s,
      objects: s.objects.filter((o) => o.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const duplicateObject = (obj: TeachingBoardObject) => {
    addObjectToSlide({
      ...obj,
      x: Math.min(BOARD_WIDTH - 100, obj.x + 28),
      y: Math.min(BOARD_HEIGHT - 80, obj.y + 28),
    });
  };

  const getBoardCoords = (clientX: number, clientY: number) => {
    const el = boardRef.current;
    if (!el) return { x: 100, y: 100 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(BOARD_WIDTH, ((clientX - rect.left) / rect.width) * BOARD_WIDTH)),
      y: Math.max(0, Math.min(BOARD_HEIGHT, ((clientY - rect.top) / rect.height) * BOARD_HEIGHT)),
    };
  };

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getBoardCoords(e.clientX, e.clientY);

    if (tool === 'pen' || tool === 'highlighter') {
      const stroke: TeachingBoardStroke = {
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        points: [pt],
        color: drawColor,
        width: tool === 'highlighter' ? Math.max(14, strokeWidth * 4) : strokeWidth,
        opacity: tool === 'highlighter' ? 0.38 : 1,
        kind: tool,
      };
      setActiveStroke(stroke);
      return;
    }

    if (tool === 'eraser') {
      // Erase nearby stroke if clicked
      commitSlideChange((s) => ({
        ...s,
        strokes: s.strokes.filter(
          (st) => !st.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 18)
        ),
      }));
      return;
    }

    if (
      tool === 'text' ||
      tool === 'line' ||
      tool === 'arrow' ||
      tool === 'vector' ||
      tool === 'rect' ||
      tool === 'circle' ||
      tool === 'triangle' ||
      tool === 'angle'
    ) {
      const defaults: Record<string, Partial<TeachingBoardObject>> = {
        text: { width: 240, height: 52, text: 'Nhập nội dung giảng dạy...', fontSize: 16 },
        line: { width: 140, height: 24 },
        arrow: { width: 150, height: 32 },
        vector: { width: 140, height: 42, label: '\\vec{v}' },
        rect: { width: 140, height: 90 },
        circle: { width: 100, height: 100 },
        triangle: { width: 120, height: 100 },
        angle: { width: 110, height: 90, label: 'α' },
      };
      const d = defaults[tool];
      addObjectToSlide({
        kind: tool,
        x: Math.round(pt.x - (d.width || 100) / 2),
        y: Math.round(pt.y - (d.height || 50) / 2),
        width: d.width || 120,
        height: d.height || 60,
        rotation: 0,
        scale: 1,
        color: drawColor,
        strokeWidth,
        ...d,
      });
      return;
    }

    setSelectedId(null);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeStroke) {
      const pt = getBoardCoords(e.clientX, e.clientY);
      setActiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
      return;
    }
    if (tool === 'eraser' && e.buttons === 1) {
      const pt = getBoardCoords(e.clientX, e.clientY);
      commitSlideChange(
        (s) => ({
          ...s,
          strokes: s.strokes.filter(
            (st) => !st.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 18)
          ),
        }),
        false
      );
      return;
    }
    if (dragState) {
      const el = boardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = ((e.clientX - dragState.startClientX) / rect.width) * BOARD_WIDTH;
      const dy = ((e.clientY - dragState.startClientY) / rect.height) * BOARD_HEIGHT;
      if (dragState.mode === 'move') {
        let nx = dragState.origX + dx;
        let ny = dragState.origY + dy;
        if (snapGrid) {
          nx = Math.round(nx / 10) * 10;
          ny = Math.round(ny / 10) * 10;
        }
        updateObject(dragState.objId, { x: nx, y: ny }, false);
      } else {
        const nw = Math.max(50, Math.round(dragState.origW + dx));
        const nh = Math.max(36, Math.round(dragState.origH + dy));
        updateObject(dragState.objId, { width: nw, height: nh }, false);
      }
    }
  };

  const handleBoardPointerUp = () => {
    if (activeStroke) {
      const finalized = activeStroke;
      setActiveStroke(null);
      commitSlideChange((s) => ({ ...s, strokes: [...s.strokes, finalized] }));
    }
    if (dragState) {
      setDragState(null);
    }
  };

  // Solver computation for inline drawer
  const solverResult = useMemo(() => {
    const numericMap: Record<string, number> = {};
    for (const v of solverFormula.variables) {
      if (v.symbol === solverTarget) {
        numericMap[v.symbol] = v.defaultVal;
      } else {
        const num = Number((solverInputs[v.symbol] ?? '').replace(',', '.'));
        if (!Number.isFinite(num)) {
          return null;
        }
        numericMap[v.symbol] = num;
      }
    }
    return solverFormula.solve8Steps(solverTarget, numericMap, 2, false);
  }, [solverFormula, solverTarget, solverInputs]);

  // Lecture Persistence
  const handleSaveLectureToLocal = () => {
    const updated: TeachingBoardLecture = { ...lecture, updatedAt: new Date().toISOString() };
    const nextList = [updated, ...savedLectures.filter((l) => l.id !== updated.id)];
    setSavedLectures(nextList);
    localStorage.setItem(LECTURES_STORAGE_KEY, JSON.stringify(nextList));
    showToast(`Đã lưu bài giảng "${updated.title}" (${updated.slides.length} trang) với đầy đủ đối tượng chỉnh sửa.`);
  };

  const handleExportProjectJson = () => {
    const blob = new Blob([JSON.stringify(lecture, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${lecture.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.plsboard.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Đã xuất tệp dự án bài giảng (.plsboard.json).');
  };

  const handleImportProjectJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TeachingBoardLecture;
        if (parsed && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
          setLecture(parsed);
          setActiveSlideIdx(0);
          setSelectedId(null);
          showToast(`Đã mở lại bài giảng "${parsed.title}" (${parsed.slides.length} trang).`);
        }
      } catch {
        showToast('Tệp dự án không đúng định dạng .plsboard.json.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Export active page as high-res PNG
  const handleExportPagePng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = BOARD_WIDTH * 2;
    canvas.height = BOARD_HEIGHT * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(2, 2);

    const isDark = currentSlide.background === 'chalkboard';
    ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    if (currentSlide.background === 'white-grid') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 0.8;
      for (let x = 0; x <= BOARD_WIDTH; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, BOARD_HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y <= BOARD_HEIGHT; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(BOARD_WIDTH, y);
        ctx.stroke();
      }
    }

    // Draw strokes
    currentSlide.strokes.forEach((st) => {
      if (st.points.length < 2) return;
      ctx.save();
      ctx.globalAlpha = st.opacity;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.points[0].x, st.points[0].y);
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo(st.points[i].x, st.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    });

    // Draw objects representation cleanly
    currentSlide.objects.forEach((obj) => {
      ctx.save();
      ctx.translate(obj.x + obj.width / 2, obj.y + obj.height / 2);
      ctx.rotate((obj.rotation * Math.PI) / 180);
      ctx.strokeStyle = obj.color;
      ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
      ctx.lineWidth = obj.strokeWidth;

      if (obj.kind === 'rect' || obj.kind === 'physics') {
        ctx.fillStyle = 'rgba(224,242,254,0.65)';
        ctx.fillRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
        ctx.strokeRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
        drawCanvasPhysicsLabel(
          ctx,
          obj.label || obj.physicsShape || '',
          0,
          5,
          isDark ? '#f8fafc' : '#0f172a',
          14
        );
      } else if (obj.kind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(0, 0, obj.width / 2, obj.height / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obj.kind === 'line' || obj.kind === 'arrow' || obj.kind === 'vector') {
        ctx.beginPath();
        ctx.moveTo(-obj.width / 2, 0);
        ctx.lineTo(obj.width / 2, 0);
        ctx.stroke();
        if (obj.kind !== 'line') {
          ctx.beginPath();
          ctx.moveTo(obj.width / 2, 0);
          ctx.lineTo(obj.width / 2 - 12, -6);
          ctx.lineTo(obj.width / 2 - 12, 6);
          ctx.closePath();
          ctx.fillStyle = obj.color;
          ctx.fill();
        }
        if (obj.label) {
          drawCanvasPhysicsLabel(ctx, obj.label, 0, -10, obj.color, 14);
        }
      } else {
        ctx.fillStyle = isDark ? '#1e293b' : '#f8fafc';
        ctx.fillRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
        ctx.strokeRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
        ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
        ctx.font = `bold ${obj.fontSize || 14}px sans-serif`;
        ctx.textAlign = 'left';
        const summaryText =
          obj.text ||
          obj.latex ||
          obj.questionData?.prompt ||
          obj.solverSummary?.resultText ||
          obj.label ||
          obj.kind;
        ctx.fillText(summaryText.slice(0, 48), -obj.width / 2 + 10, 4);
      }
      ctx.restore();
    });

    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `${lecture.title.replace(/\s+/g, '-')}-trang-${activeSlideIdx + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Đã xuất Trang ${activeSlideIdx + 1} thành ảnh PNG.`);
  };

  // Multi-page PDF export via clean print container
  const handlePrintMultiPagePdf = () => {
    let container = document.getElementById('pls-print-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'pls-print-container';
      container.className = 'hidden print:block bg-white text-slate-900';
      document.body.appendChild(container);
    }

    const pagesHtml = lecture.slides
      .map((slide, sIdx) => {
        const bgColor = slide.background === 'chalkboard' ? '#0f172a' : '#ffffff';
        const fgColor = slide.background === 'chalkboard' ? '#f8fafc' : '#0f172a';
        const strokesSvg = slide.strokes
          .map((st) => {
            const pts = st.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
            return `<polyline points="${pts}" fill="none" stroke="${escapeHtml(st.color)}" stroke-width="${st.width}" stroke-opacity="${st.opacity}" stroke-linecap="round" stroke-linejoin="round" />`;
          })
          .join('');

        const objectsHtml = slide.objects
          .map((obj) => {
            let inner = '';
            if (obj.kind === 'text') {
              inner = `<div style="font-size:${obj.fontSize || 16}px;font-weight:700;color:${escapeHtml(obj.color)};">${escapeHtml(obj.text || '')}</div>`;
            } else if (obj.kind === 'math') {
              inner = `<div style="padding:6px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;">${renderLatexToHtml(obj.latex || '', true)}</div>`;
            } else if (obj.kind === 'question' && obj.questionData) {
              const q = obj.questionData;
              inner = `<div style="padding:8px;background:#ffffff;border:1px solid #0284c7;border-radius:8px;font-size:13px;color:#0f172a;">
                <div><strong>Câu hỏi:</strong> ${renderRichContentToHtml(q.prompt)}</div>
                ${obj.showSolutionOnBoard ? `<div style="margin-top:6px;color:#15803d;"><strong>Lời giải:</strong> ${renderRichContentToHtml(q.solution)}</div>` : ''}
              </div>`;
            } else if (obj.kind === 'graph' && obj.graphData) {
              inner = graphDataToSvgString(obj.graphData);
            } else if (obj.kind === 'circuit' && obj.circuitSvg) {
              inner = obj.circuitSvg;
            } else if (obj.kind === 'solver' && obj.solverSummary) {
              inner = `<div style="padding:8px;background:#eef2ff;border:1px solid #6366f1;border-radius:8px;font-size:13px;">
                <strong>${escapeHtml(obj.solverSummary.title)}</strong>
                <div>${renderLatexToHtml(obj.solverSummary.formulaLatex, true)}</div>
                <div><strong>${escapeHtml(obj.solverSummary.resultText)}</strong></div>
              </div>`;
            } else {
              const rawLbl = normalizeVectorLatex(obj.label || obj.physicsShape || obj.kind);
              const renderedLbl = /\\[a-zA-Z]+/.test(rawLbl) ? renderLatexToHtml(rawLbl, false) : escapeHtml(rawLbl);
              inner = `<div style="padding:6px;border:1.5px solid ${escapeHtml(obj.color)};border-radius:6px;font-size:13px;font-weight:600;background:rgba(255,255,255,0.85);color:#0f172a;">${renderedLbl}</div>`;
            }
            return `<div style="position:absolute;left:${(obj.x / BOARD_WIDTH) * 100}%;top:${(obj.y / BOARD_HEIGHT) * 100}%;width:${(obj.width / BOARD_WIDTH) * 100}%;transform:rotate(${obj.rotation}deg);">${inner}</div>`;
          })
          .join('');

        return `
          <div style="page-break-after:always;padding:12px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:13px;font-weight:700;">
              <span>${escapeHtml(lecture.title)}</span>
              <span>Trang ${sIdx + 1}/${lecture.slides.length}: ${escapeHtml(slide.title)}</span>
            </div>
            <div style="position:relative;width:100%;aspect-ratio:${BOARD_WIDTH}/${BOARD_HEIGHT};background:${bgColor};color:${fgColor};border:1.5px solid #94a3b8;overflow:hidden;">
              <svg viewBox="0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}" style="position:absolute;inset:0;width:100%;height:100%;">${strokesSvg}</svg>
              ${objectsHtml}
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `<div style="font-family:'Be Vietnam Pro',sans-serif;">${pagesHtml}</div>`;
    window.print();
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const filteredQuestions = useMemo(() => {
    const s = qSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (qGradeFilter !== 'all' && q.grade !== qGradeFilter) return false;
      if (!s) return true;
      return q.prompt.toLowerCase().includes(s) || q.chapter.toLowerCase().includes(s);
    });
  }, [questions, qSearch, qGradeFilter]);

  const filteredExperiments = useMemo(() => {
    const s = expSearch.trim().toLowerCase();
    if (!s) return ALL_EXPERIMENTS.slice(0, 24);
    return ALL_EXPERIMENTS.filter(
      (ex) =>
        ex.title.toLowerCase().includes(s) ||
        ex.code.toLowerCase().includes(s) ||
        ex.summary.toLowerCase().includes(s)
    ).slice(0, 24);
  }, [expSearch]);

  return (
    <div ref={containerRef} className={`space-y-3 ${isFullscreen ? 'bg-slate-100 p-4 overflow-y-auto' : ''}`}>
      {/* Header & Lecture Controls (2 independent rows: Title Block -> Action Bar) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-3">
        {/* Row 1: Full-width Title, Description & Lecture Name */}
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0 mt-0.5">
              <Pen className="w-5 h-5 text-sky-600" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-[22px] sm:text-[24px] font-bold leading-snug text-slate-900">
                Bảng giảng dạy Vật lý tương tác
              </h1>
              <p className="pls-body text-slate-600 mt-0.5">
                Viết vẽ, soạn công thức vectơ trực quan (MathLive), chèn đồ thị, mạch điện và thí nghiệm tương tác nhiều trang.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label htmlFor="pls-lecture-title" className="text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
              Tên bài giảng:
            </label>
            <input
              id="pls-lecture-title"
              value={lecture.title}
              onChange={(e) => setLecture((p) => ({ ...p, title: e.target.value }))}
              aria-label="Tên bài giảng"
              className="flex-1 min-w-[220px] max-w-2xl text-[15px] font-bold text-slate-900 bg-slate-50 focus:bg-white rounded-lg border border-slate-200 focus:border-sky-500 focus:outline-none px-3 py-1.5"
            />
          </div>
        </div>

        {/* Row 2: Independent Action Bar */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-200">
          <button
            type="button"
            onClick={handleSaveLectureToLocal}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-600 text-white text-[14px] font-semibold hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4 shrink-0" /> Lưu bài giảng
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab(drawerTab === 'lectures' ? null : 'lectures')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-[14px] font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-4 h-4 shrink-0" /> Bài giảng đã lưu ({savedLectures.length})
          </button>
          <button
            type="button"
            onClick={handleExportProjectJson}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-[14px] font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileJson className="w-4 h-4 shrink-0" /> Lưu dự án
          </button>
          <button
            type="button"
            onClick={() => projectUploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-[14px] font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 shrink-0" /> Mở tệp
          </button>
          <input
            ref={projectUploadRef}
            type="file"
            accept=".json,.plsboard.json"
            onChange={handleImportProjectJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportPagePng}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-[14px] font-semibold hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" /> Xuất PNG
          </button>
          <button
            type="button"
            onClick={handlePrintMultiPagePdf}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-900 text-[14px] font-semibold hover:bg-indigo-100 whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4 shrink-0" /> Xuất PDF nhiều trang
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 text-white text-[14px] font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 shrink-0" /> : <Maximize2 className="w-4 h-4 shrink-0" />}
            {isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}
          </button>
        </div>

        {/* Multi-Tool Ribbon */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200">
          {(
            [
              ['select', 'Chọn đối tượng', MousePointer2],
              ['pen', 'Viết tay', Pen],
              ['highlighter', 'Bút đánh dấu', Highlighter],
              ['eraser', 'Tẩy', Eraser],
              ['text', 'Văn bản', Type],
              ['line', 'Đường thẳng', Minus],
              ['arrow', 'Mũi tên', ArrowRight],
              ['vector', 'Vectơ', ArrowRight],
              ['rect', 'Hình chữ nhật', Square],
              ['circle', 'Hình tròn', Circle],
              ['triangle', 'Tam giác', Triangle],
              ['angle', 'Góc α', RotateCw],
            ] as [TeachingBoardTool, string, React.FC<{ className?: string }>][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              title={label}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                tool === id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{label}</span>
            </button>
          ))}

          <span className="h-5 w-px bg-slate-200 mx-0.5" />

          {/* Drawer Triggers for Rich Physics Tools */}
          {(
            [
              ['math', 'Công thức MathLive', Sigma],
              ['physics-lib', 'Hình Vật lý', Shapes],
              ['graph', 'Đồ thị Vật lý', Activity],
              ['circuit', 'Mạch điện', Activity],
              ['table', 'Bảng số liệu', TableIcon],
              ['image', 'Hình ảnh', ImageIcon],
              ['question', 'Chèn câu hỏi', BookOpen],
              ['experiment', 'Chèn thí nghiệm', FlaskConical],
              ['solver', 'Bộ giải Vật lý', Calculator],
            ] as [Exclude<DrawerTab, null>, string, React.FC<{ className?: string }>][]
          ).map(([dId, label, Icon]) => (
            <button
              key={dId}
              type="button"
              onClick={() => setDrawerTab(drawerTab === dId ? null : dId)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                drawerTab === dId
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Secondary Styling & Canvas Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-600">Màu:</span>
            {['#0284c7', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0f172a', '#ffffff'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setDrawColor(c)}
                style={{ backgroundColor: c }}
                className={`w-5 h-5 rounded-full border-2 ${
                  drawColor === c ? 'border-sky-500 scale-110' : 'border-slate-300'
                }`}
                title={`Màu ${c}`}
              />
            ))}
            <select
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="px-2 py-1 rounded border border-slate-200 bg-white font-semibold"
            >
              <option value={2}>Nét mảnh (2px)</option>
              <option value={3}>Nét vừa (3px)</option>
              <option value={5}>Nét đậm (5px)</option>
            </select>
            <select
              value={currentSlide.background}
              onChange={(e) =>
                commitSlideChange((s) => ({
                  ...s,
                  background: e.target.value as TeachingBoardSlide['background'],
                }))
              }
              className="px-2 py-1 rounded border border-slate-200 bg-white font-semibold"
            >
              <option value="white-grid">Nền trắng kẻ ô</option>
              <option value="white-plain">Nền trắng trơn</option>
              <option value="chalkboard">Bảng xanh/tối</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setShowGrid((g) => !g);
                setSnapGrid((s) => !s);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold ${
                snapGrid ? 'bg-sky-50 border-sky-300 text-sky-800' : 'border-slate-200 text-slate-600'
              }`}
            >
              <Grid className="w-3.5 h-3.5" /> Căn lưới: {snapGrid ? 'Bật' : 'Tắt'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 font-semibold"
            >
              <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 font-semibold"
            >
              <Redo2 className="w-3.5 h-3.5" /> Làm lại
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
              className="p-1 rounded border border-slate-200 bg-white"
              title="Thu nhỏ"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono font-semibold text-slate-700 w-11 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(1))))}
              className="p-1 rounded border border-slate-200 bg-white"
              title="Phóng to"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold">
          {notice}
        </div>
      )}

      {/* Main Workspace: Interactive Canvas + Inline Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <div className={`${drawerTab ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-2.5`}>
          {/* Selected Object Inline Property Bar */}
          {selectedObj && (
            <div className="bg-white border border-sky-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-bold text-sky-800">Đang chọn: {selectedObj.kind}</span>
              {selectedObj.kind === 'text' && (
                <input
                  value={selectedObj.text || ''}
                  onChange={(e) => updateObject(selectedObj.id, { text: e.target.value })}
                  className="px-2 py-1 rounded border border-slate-300 text-xs min-w-[200px] font-semibold"
                  placeholder="Nội dung văn bản..."
                />
              )}
              {selectedObj.kind !== 'text' &&
                selectedObj.kind !== 'question' &&
                selectedObj.kind !== 'experiment-sim' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      value={selectedObj.label || ''}
                      onChange={(e) => updateObject(selectedObj.id, { label: e.target.value })}
                      className="px-2 py-1 rounded border border-slate-300 text-xs w-28 font-semibold"
                      placeholder="Nhãn..."
                    />
                    {QUICK_PHYSICS_VECTOR_ITEMS.slice(0, 7).map((vec) => (
                      <button
                        key={vec.id}
                        type="button"
                        title={vec.title}
                        onClick={() => updateObject(selectedObj.id, { label: vec.emptyLatex })}
                        className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300"
                      >
                        <MathFormula tex={vec.previewTex} className="!text-[12px]" />
                      </button>
                    ))}
                  </div>
                )}
              {selectedObj.kind === 'math' && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMathObjId(selectedObj.id);
                    setMathLatex(selectedObj.latex || '');
                    setDrawerTab('math');
                  }}
                  className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold"
                >
                  Sửa công thức MathLive
                </button>
              )}
              <label className="inline-flex items-center gap-1">
                <span>Xoay:</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={selectedObj.rotation}
                  onChange={(e) => updateObject(selectedObj.id, { rotation: Number(e.target.value) })}
                  className="w-20 accent-sky-600"
                />
                <span className="font-mono w-9">{selectedObj.rotation}°</span>
              </label>
              <label className="inline-flex items-center gap-1">
                <span>Màu:</span>
                <input
                  type="color"
                  value={selectedObj.color}
                  onChange={(e) => updateObject(selectedObj.id, { color: e.target.value })}
                  className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                />
              </label>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => duplicateObject(selectedObj)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" /> Nhân bản
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitSlideChange((s) => {
                      const idx = s.objects.findIndex((o) => o.id === selectedObj.id);
                      if (idx < 0 || idx === s.objects.length - 1) return s;
                      const next = [...s.objects];
                      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                      return { ...s, objects: next };
                    })
                  }
                  className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 font-semibold"
                  title="Đưa lên trên"
                >
                  <Layers className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteObject(selectedObj.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa
                </button>
              </div>
            </div>
          )}

          {/* Interactive Board Canvas Container */}
          <div className="bg-slate-200/70 border border-slate-300 rounded-xl p-2 overflow-auto">
            <div
              ref={boardRef}
              onPointerDown={handleBoardPointerDown}
              onPointerMove={handleBoardPointerMove}
              onPointerUp={handleBoardPointerUp}
              style={{
                width: `${BOARD_WIDTH * zoom}px`,
                height: `${BOARD_HEIGHT * zoom}px`,
                backgroundColor: currentSlide.background === 'chalkboard' ? '#0f172a' : '#ffffff',
                backgroundImage:
                  showGrid && currentSlide.background === 'white-grid'
                    ? 'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)'
                    : undefined,
                backgroundSize: `${28 * zoom}px ${28 * zoom}px`,
              }}
              className={`relative mx-auto rounded-lg shadow-sm overflow-hidden select-none touch-none ${
                tool === 'pen' || tool === 'highlighter' || tool === 'eraser'
                  ? 'cursor-crosshair'
                  : 'cursor-default'
              }`}
            >
              {/* Vector Freehand Strokes Layer */}
              <svg
                viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {[...currentSlide.strokes, ...(activeStroke ? [activeStroke] : [])].map((st) => (
                  <polyline
                    key={st.id}
                    points={st.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={st.width}
                    strokeOpacity={st.opacity}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </svg>

              {/* Interactive Objects Layer */}
              {currentSlide.objects.map((obj) => {
                const isSel = selectedId === obj.id;
                const isDarkBoard = currentSlide.background === 'chalkboard';
                return (
                  <div
                    key={obj.id}
                    onPointerDown={(e) => {
                      if (tool === 'eraser') {
                        e.stopPropagation();
                        deleteObject(obj.id);
                        return;
                      }
                      if (tool !== 'select') return;
                      e.stopPropagation();
                      setSelectedId(obj.id);
                      setDragState({
                        mode: 'move',
                        objId: obj.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: obj.x,
                        origY: obj.y,
                        origW: obj.width,
                        origH: obj.height,
                        origScale: obj.scale,
                      });
                    }}
                    style={{
                      left: `${(obj.x / BOARD_WIDTH) * 100}%`,
                      top: `${(obj.y / BOARD_HEIGHT) * 100}%`,
                      width: `${(obj.width / BOARD_WIDTH) * 100}%`,
                      height: `${(obj.height / BOARD_HEIGHT) * 100}%`,
                      transform: `rotate(${obj.rotation}deg)`,
                    }}
                    className={`absolute group ${
                      isSel ? 'ring-2 ring-sky-500 ring-offset-1' : 'hover:ring-1 hover:ring-sky-300'
                    }`}
                  >
                    {/* Object Content Renderer */}
                    {obj.kind === 'text' && (
                      <div
                        style={{
                          color: isDarkBoard && obj.color === '#0f172a' ? '#f8fafc' : obj.color,
                          fontSize: `${(obj.fontSize || 16) * zoom}px`,
                        }}
                        className="w-full h-full font-bold leading-snug p-1 flex items-center"
                      >
                        {obj.text}
                      </div>
                    )}

                    {obj.kind === 'math' && (
                      <div
                        onDoubleClick={() => {
                          setEditingMathObjId(obj.id);
                          setMathLatex(obj.latex || '');
                          setDrawerTab('math');
                        }}
                        className="w-full h-full bg-white/95 border border-indigo-200 rounded-lg p-2 flex items-center justify-center text-indigo-950 overflow-hidden cursor-move"
                      >
                        <MathFormula tex={obj.latex || ''} displayMode />
                      </div>
                    )}

                    {(obj.kind === 'line' || obj.kind === 'arrow' || obj.kind === 'vector') && (
                      <svg viewBox="0 0 160 48" className="w-full h-full overflow-visible">
                        <line x1={6} y1={26} x2={146} y2={26} stroke={obj.color} strokeWidth={obj.strokeWidth} />
                        {obj.kind !== 'line' && (
                          <polygon points="156,26 140,19 140,33" fill={obj.color} />
                        )}
                        {obj.label && (
                          <SvgPhysicsLabel label={obj.label} x={80} y={14} fontSize={14} color={obj.color} />
                        )}
                      </svg>
                    )}

                    {obj.kind === 'rect' && (
                      <svg viewBox="0 0 120 80" className="w-full h-full">
                        <rect
                          x={4}
                          y={4}
                          width={112}
                          height={72}
                          rx={4}
                          fill="rgba(14,165,233,0.08)"
                          stroke={obj.color}
                          strokeWidth={obj.strokeWidth}
                        />
                        {obj.label && (
                          <text x={60} y={44} textAnchor="middle" fontSize="13" fontWeight="bold" fill={obj.color}>
                            {obj.label}
                          </text>
                        )}
                      </svg>
                    )}

                    {obj.kind === 'circle' && (
                      <svg viewBox="0 0 100 100" className="w-full h-full">
                        <circle
                          cx={50}
                          cy={50}
                          r={44}
                          fill="rgba(14,165,233,0.08)"
                          stroke={obj.color}
                          strokeWidth={obj.strokeWidth}
                        />
                        {obj.label && (
                          <text x={50} y={54} textAnchor="middle" fontSize="13" fontWeight="bold" fill={obj.color}>
                            {obj.label}
                          </text>
                        )}
                      </svg>
                    )}

                    {obj.kind === 'triangle' && (
                      <svg viewBox="0 0 120 100" className="w-full h-full">
                        <polygon
                          points="60,8 112,92 8,92"
                          fill="rgba(14,165,233,0.08)"
                          stroke={obj.color}
                          strokeWidth={obj.strokeWidth}
                        />
                      </svg>
                    )}

                    {obj.kind === 'angle' && (
                      <svg viewBox="0 0 110 90" className="w-full h-full">
                        <line x1={12} y1={76} x2={100} y2={76} stroke={obj.color} strokeWidth={obj.strokeWidth} />
                        <line x1={12} y1={76} x2={82} y2={16} stroke={obj.color} strokeWidth={obj.strokeWidth} />
                        <path d="M 48 76 A 36 36 0 0 0 38 54" fill="none" stroke={obj.color} strokeWidth={2} />
                        <text x={54} y={64} fontSize="13" fontWeight="bold" fill={obj.color}>
                          {obj.label || 'α'}
                        </text>
                      </svg>
                    )}

                    {obj.kind === 'physics' && obj.physicsShape && (
                      <RenderPhysicsShapeSvg
                        kind={obj.physicsShape}
                        color={obj.color}
                        label={obj.label}
                        strokeWidth={obj.strokeWidth}
                      />
                    )}

                    {obj.kind === 'graph' && obj.graphData && (
                      <div className="w-full h-full bg-white rounded-lg border border-slate-200 p-1 overflow-hidden">
                        <PhysicsGraphSvg graphData={obj.graphData} />
                      </div>
                    )}

                    {obj.kind === 'circuit' && obj.circuitSvg && (
                      <div className="w-full h-full bg-white rounded-lg border border-slate-200 p-1 overflow-hidden flex items-center justify-center">
                        <PhysicsCircuitSvg svg={obj.circuitSvg} />
                      </div>
                    )}

                    {obj.kind === 'table' && obj.tableData && (
                      <div className="w-full h-full bg-white rounded-lg border border-slate-200 p-2 overflow-auto">
                        <PhysicsTableView tableData={obj.tableData} />
                      </div>
                    )}

                    {obj.kind === 'image' && obj.imageDataUrl && (
                      <img
                        src={obj.imageDataUrl}
                        alt={obj.label || 'Hình minh họa'}
                        className="w-full h-full object-contain rounded-lg border border-slate-200 bg-white pointer-events-none"
                      />
                    )}

                    {obj.kind === 'question' && obj.questionData && (
                      <div className="w-full h-full bg-white rounded-xl border-2 border-sky-400 shadow-sm p-3 overflow-y-auto text-slate-900 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                          <span className="font-bold text-sky-800">
                            Câu hỏi Vật lý {obj.questionData.grade} · {obj.questionData.chapter}
                          </span>
                          <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() =>
                                updateObject(obj.id, { showAnswerOnBoard: !obj.showAnswerOnBoard })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold"
                            >
                              {obj.showAnswerOnBoard ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              {obj.showAnswerOnBoard ? 'Ẩn ĐA' : 'Hiện ĐA'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateObject(obj.id, { showSolutionOnBoard: !obj.showSolutionOnBoard })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-300 text-indigo-800 font-bold"
                            >
                              {obj.showSolutionOnBoard ? 'Ẩn LG' : 'Hiện LG'}
                            </button>
                          </div>
                        </div>
                        <div className="font-semibold text-sm leading-snug">
                          <MathText content={obj.questionData.prompt} />
                        </div>
                        {obj.questionData.format === 'trac-nghiem' && obj.questionData.options && (
                          <div className="grid grid-cols-2 gap-1.5">
                            {obj.questionData.options.map((opt, oi) => {
                              const isRight = obj.showAnswerOnBoard && obj.questionData?.correctIndex === oi;
                              return (
                                <div
                                  key={oi}
                                  className={`px-2 py-1 rounded border ${
                                    isRight
                                      ? 'bg-emerald-100 border-emerald-500 font-bold text-emerald-950'
                                      : 'bg-slate-50 border-slate-200'
                                  }`}
                                >
                                  <strong>{String.fromCharCode(65 + oi)}.</strong> <MathText content={opt} inline />
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {obj.questionData.format === 'dung-sai' && obj.questionData.options && (
                          <div className="space-y-1">
                            {obj.questionData.options.map((st, si) => (
                              <div key={si} className="flex justify-between gap-2 px-2 py-1 rounded bg-slate-50 border border-slate-200">
                                <MathText content={st} inline />
                                {obj.showAnswerOnBoard && (
                                  <span className="font-bold text-emerald-700 shrink-0">
                                    {obj.questionData?.trueFalseAnswers?.[si] ? '[Đúng]' : '[Sai]'}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {obj.questionData.format === 'tra-loi-ngan' && obj.showAnswerOnBoard && (
                          <div className="px-2 py-1 rounded bg-emerald-50 border border-emerald-300 font-bold text-emerald-900">
                            Đáp án: {obj.questionData.shortAnswer} {obj.questionData.shortUnit || ''}
                          </div>
                        )}
                        {obj.showSolutionOnBoard && (
                          <div className="p-2 rounded bg-indigo-50/70 border border-indigo-200 text-slate-800">
                            <strong>Lời giải:</strong> <MathText content={obj.questionData.solution} />
                          </div>
                        )}
                      </div>
                    )}

                    {obj.kind === 'solver' && obj.solverSummary && (
                      <div className="w-full h-full bg-white rounded-xl border-2 border-indigo-400 shadow-sm p-3 overflow-y-auto text-slate-900 space-y-1.5 text-xs">
                        <div className="font-bold text-indigo-800 border-b border-indigo-100 pb-1">
                          Bộ giải Vật lý: {obj.solverSummary.title}
                        </div>
                        <div className="text-center py-1 bg-slate-50 rounded">
                          <MathFormula tex={obj.solverSummary.formulaLatex} />
                        </div>
                        <div className="font-bold text-emerald-800 text-sm">{obj.solverSummary.resultText}</div>
                        <div className="space-y-0.5 text-[11px] text-slate-700">
                          {obj.solverSummary.steps.map((st, i) => (
                            <div key={i}>• {st}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    {obj.kind === 'experiment-image' && obj.experimentId && (
                      (() => {
                        const ex = ALL_EXPERIMENTS.find((e) => e.id === obj.experimentId);
                        if (!ex) return null;
                        return (
                          <div className="w-full h-full bg-white rounded-xl border-2 border-emerald-500 p-3 overflow-y-auto text-slate-900 space-y-1.5 text-xs">
                            <div className="font-bold text-emerald-800">
                              [MINH HỌA THÍ NGHIỆM] {ex.code} — {ex.title}
                            </div>
                            <div className="text-slate-600">{ex.summary}</div>
                            <div className="p-2 rounded bg-emerald-50 border border-emerald-200 space-y-1">
                              <div className="font-semibold text-emerald-900">Dụng cụ: {ex.apparatusList.join(', ')}</div>
                              {ex.formulas.map((f, i) => (
                                <div key={i} className="font-mono font-bold text-sky-900">
                                  {f.expr} — <span className="font-sans font-normal text-slate-700">{f.note}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()
                    )}

                    {obj.kind === 'experiment-sim' && obj.experimentId && (
                      (() => {
                        const ex = ALL_EXPERIMENTS.find((e) => e.id === obj.experimentId);
                        if (!ex) return null;
                        return <EmbeddedBoardSim experiment={ex} initialParams={obj.experimentParams} />;
                      })()
                    )}

                    {/* Resize Handle */}
                    {isSel && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDragState({
                            mode: 'resize',
                            objId: obj.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: obj.x,
                            origY: obj.y,
                            origW: obj.width,
                            origH: obj.height,
                            origScale: obj.scale,
                          });
                        }}
                        title="Kéo để thay đổi kích thước"
                        className="absolute -right-1.5 -bottom-1.5 w-4 h-4 bg-sky-600 border-2 border-white rounded-sm cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Multi-Page Slide Manager Strip */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {lecture.slides.map((sl, idx) => (
                <div
                  key={sl.id}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                    idx === activeSlideIdx
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSlideIdx(idx);
                      setSelectedId(null);
                    }}
                  >
                    Trang {idx + 1}
                  </button>
                  {idx === activeSlideIdx && lecture.slides.length > 1 && (
                    <span className="inline-flex items-center gap-0.5 ml-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...lecture.slides];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setLecture((p) => ({ ...p, slides: next }));
                          setActiveSlideIdx(idx - 1);
                        }}
                        className="opacity-80 hover:opacity-100 disabled:opacity-30"
                        title="Đưa lên trước"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === lecture.slides.length - 1}
                        onClick={() => {
                          const next = [...lecture.slides];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          setLecture((p) => ({ ...p, slides: next }));
                          setActiveSlideIdx(idx + 1);
                        }}
                        className="opacity-80 hover:opacity-100 disabled:opacity-30"
                        title="Đưa ra sau"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const next = createEmptySlide(lecture.slides.length + 1);
                  setLecture((p) => ({ ...p, slides: [...p.slides, next] }));
                  setActiveSlideIdx(lecture.slides.length);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm trang
              </button>
              <button
                type="button"
                onClick={() => {
                  const dup: TeachingBoardSlide = {
                    ...JSON.parse(JSON.stringify(currentSlide)),
                    id: `slide-${Date.now()}`,
                    title: `${currentSlide.title} (Bản sao)`,
                  };
                  setLecture((p) => ({ ...p, slides: [...p.slides, dup] }));
                  setActiveSlideIdx(lecture.slides.length);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" /> Nhân bản trang
              </button>
              {lecture.slides.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = lecture.slides.filter((_, i) => i !== activeSlideIdx);
                    setLecture((p) => ({ ...p, slides: next }));
                    setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
                    setSelectedId(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa trang
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => commitSlideChange((s) => ({ ...s, strokes: [], objects: [] }))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa trắng trang hiện tại
            </button>
          </div>
        </div>

        {/* Inline Side Drawer (Zero Popups) */}
        {drawerTab && (
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3 max-h-[760px] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                {drawerTab === 'physics-lib' && 'Thư viện đối tượng Vật lý'}
                {drawerTab === 'math' && 'Soạn công thức trực quan (MathLive)'}
                {drawerTab === 'question' && 'Chèn câu hỏi từ Ngân hàng'}
                {drawerTab === 'experiment' && 'Chèn thí nghiệm ảo lên bảng'}
                {drawerTab === 'solver' && 'Chèn kết quả từ Bộ giải Vật lý'}
                {drawerTab === 'graph' && 'Tạo & chèn Đồ thị Vật lý'}
                {drawerTab === 'circuit' && 'Tạo & chèn Sơ đồ mạch điện'}
                {drawerTab === 'table' && 'Tạo & chèn Bảng số liệu'}
                {drawerTab === 'image' && 'Chèn hình ảnh minh họa'}
                {drawerTab === 'lectures' && 'Quản lý bài giảng đã lưu'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Đóng bảng
              </button>
            </div>

            {drawerTab === 'physics-lib' && (
              <div className="space-y-3">
                {PHYSICS_LIBRARY.map((grp) => (
                  <div key={grp.group} className="space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500">{grp.group}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {grp.items.map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() =>
                            addObjectToSlide({
                              kind: 'physics',
                              physicsShape: item.kind,
                              x: 180 + ((currentSlide.objects.length * 24) % 240),
                              y: 140 + ((currentSlide.objects.length * 18) % 160),
                              width: item.kind.startsWith('graph-') ? 210 : item.kind === 'incline' ? 190 : 100,
                              height: item.kind.startsWith('graph-') ? 120 : item.kind === 'incline' ? 110 : 80,
                              rotation: 0,
                              scale: 1,
                              color: item.color,
                              strokeWidth: 2.5,
                              label: item.defaultLabel,
                            })
                          }
                          className="text-left p-2 rounded-lg border border-slate-200 hover:border-sky-400 hover:bg-sky-50 text-xs font-semibold text-slate-800 flex items-center gap-2"
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {drawerTab === 'math' && (
              <div className="space-y-3">
                <PhysicsMathEditor
                  label="Soạn thảo công thức trực quan (không cần nhập mã LaTeX)"
                  value={mathLatex}
                  onChange={setMathLatex}
                />
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                  <MathFormula tex={mathLatex} displayMode />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (editingMathObjId) {
                        updateObject(editingMathObjId, { latex: mathLatex }, true);
                        setEditingMathObjId(null);
                        showToast('Đã cập nhật công thức trên bảng.');
                      } else {
                        addObjectToSlide({
                          kind: 'math',
                          x: 160,
                          y: 140,
                          width: 300,
                          height: 76,
                          rotation: 0,
                          scale: 1,
                          color: '#1e3a8a',
                          strokeWidth: 2,
                          latex: mathLatex,
                        });
                      }
                    }}
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                  >
                    {editingMathObjId ? 'Cập nhật công thức đang chọn' : 'Chèn công thức lên bảng'}
                  </button>
                  {editingMathObjId && (
                    <button
                      type="button"
                      onClick={() => setEditingMathObjId(null)}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                    >
                      Hủy sửa
                    </button>
                  )}
                </div>
              </div>
            )}

            {drawerTab === 'question' && (
              <div className="space-y-2.5">
                <div className="flex gap-1.5">
                  <input
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    placeholder="Tìm câu hỏi theo nội dung, chương..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <select
                    value={qGradeFilter}
                    onChange={(e) =>
                      setQGradeFilter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 10 | 11 | 12))
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                  >
                    <option value="all">Tất cả</option>
                    <option value={10}>Lớp 10</option>
                    <option value={11}>Lớp 11</option>
                    <option value={12}>Lớp 12</option>
                  </select>
                </div>
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {filteredQuestions.slice(0, 20).map((q) => (
                    <div key={q.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="text-[11px] font-bold text-sky-700">
                        Lớp {q.grade} · {q.chapter}
                      </div>
                      <div className="text-xs text-slate-900 line-clamp-3">
                        <MathText content={q.prompt} />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            addObjectToSlide({
                              kind: 'question',
                              x: 80,
                              y: 90,
                              width: 480,
                              height: 250,
                              rotation: 0,
                              scale: 1,
                              color: '#0284c7',
                              strokeWidth: 2,
                              questionData: q,
                              showAnswerOnBoard: false,
                              showSolutionOnBoard: false,
                            })
                          }
                          className="px-2.5 py-1 rounded bg-sky-600 text-white text-[11px] font-bold hover:bg-sky-700"
                        >
                          Chèn câu hỏi (ẩn ĐA khi giảng)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            addObjectToSlide({
                              kind: 'question',
                              x: 100,
                              y: 120,
                              width: 480,
                              height: 260,
                              rotation: 0,
                              scale: 1,
                              color: '#16a34a',
                              strokeWidth: 2,
                              questionData: q,
                              showAnswerOnBoard: true,
                              showSolutionOnBoard: true,
                            })
                          }
                          className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100"
                        >
                          Chèn kèm Đáp án & Lời giải
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawerTab === 'experiment' && (
              <div className="space-y-2.5">
                <input
                  value={expSearch}
                  onChange={(e) => setExpSearch(e.target.value)}
                  placeholder="Tìm bài thí nghiệm ảo (tên hoặc mã)..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <p className="text-[11px] text-slate-600">
                  Phân biệt rõ: <strong>Ảnh minh họa</strong> (thẻ sơ đồ/công thức tĩnh) hoặc{' '}
                  <strong>Mô phỏng tương tác</strong> (chạy trực tiếp, chỉnh thanh trượt thông số ngay trên bảng).
                </p>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {filteredExperiments.map((ex) => (
                    <div key={ex.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
                      <div className="text-xs font-bold text-slate-900">
                        [{ex.code}] {ex.title}
                      </div>
                      <div className="text-[11px] text-slate-600 line-clamp-2">{ex.summary}</div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            addObjectToSlide({
                              kind: 'experiment-image',
                              x: 90,
                              y: 100,
                              width: 380,
                              height: 200,
                              rotation: 0,
                              scale: 1,
                              color: '#059669',
                              strokeWidth: 2,
                              experimentId: ex.id,
                            })
                          }
                          className="px-2.5 py-1 rounded border border-emerald-400 bg-white text-emerald-800 text-[11px] font-bold hover:bg-emerald-50"
                        >
                          Chèn ảnh minh họa
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            addObjectToSlide({
                              kind: 'experiment-sim',
                              x: 110,
                              y: 70,
                              width: 520,
                              height: 360,
                              rotation: 0,
                              scale: 1,
                              color: '#0284c7',
                              strokeWidth: 2,
                              experimentId: ex.id,
                            })
                          }
                          className="px-2.5 py-1 rounded bg-sky-600 text-white text-[11px] font-bold hover:bg-sky-700"
                        >
                          Chèn mô phỏng tương tác
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawerTab === 'solver' && (
              <div className="space-y-3 text-xs">
                <select
                  value={solverFormula.id}
                  onChange={(e) => {
                    const found = SOLVER_FORMULAS.find((f) => f.id === e.target.value) || SOLVER_FORMULAS[0];
                    setSolverFormula(found);
                    setSolverTarget(found.variables[0].symbol);
                    const next: Record<string, string> = {};
                    found.variables.forEach((v) => (next[v.symbol] = String(v.defaultVal)));
                    setSolverInputs(next);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-semibold"
                >
                  {SOLVER_FORMULAS.map((f) => (
                    <option key={f.id} value={f.id}>
                      [Lớp {f.grade}] {f.title}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-1.5">
                  {solverFormula.variables.map((v) => (
                    <button
                      key={v.symbol}
                      type="button"
                      onClick={() => setSolverTarget(v.symbol)}
                      className={`px-2 py-1 rounded border font-semibold ${
                        solverTarget === v.symbol
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      Tìm {v.symbol}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {solverFormula.variables
                    .filter((v) => v.symbol !== solverTarget)
                    .map((v) => (
                      <label key={v.symbol} className="block space-y-1">
                        <span className="font-semibold text-slate-700">
                          {v.name} ({v.unit})
                        </span>
                        <input
                          value={solverInputs[v.symbol] ?? ''}
                          onChange={(e) =>
                            setSolverInputs((p) => ({ ...p, [v.symbol]: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 rounded border border-slate-300 font-mono"
                        />
                      </label>
                    ))}
                </div>
                {solverResult && !solverResult.error && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                    <div className="font-bold text-emerald-900">{solverResult.formattedSummary}</div>
                    <div className="text-[11px] text-slate-700">{solverResult.steps.conclusionText}</div>
                  </div>
                )}
                <button
                  type="button"
                  disabled={!solverResult || !!solverResult.error}
                  onClick={() => {
                    if (!solverResult) return;
                    addObjectToSlide({
                      kind: 'solver',
                      x: 120,
                      y: 110,
                      width: 440,
                      height: 220,
                      rotation: 0,
                      scale: 1,
                      color: '#4f46e5',
                      strokeWidth: 2,
                      solverSummary: {
                        title: solverFormula.title,
                        formulaLatex: solverFormula.latexExpression,
                        resultText: solverResult.formattedSummary,
                        steps: [
                          `Dữ kiện: ${solverResult.steps.given}`,
                          `Kết luận: ${solverResult.steps.conclusionText}`,
                        ],
                      },
                    });
                  }}
                  className="w-full py-2 rounded-lg bg-indigo-600 disabled:opacity-40 text-white font-bold hover:bg-indigo-700"
                >
                  Chèn kết quả Bộ giải lên bảng
                </button>
              </div>
            )}

            {drawerTab === 'graph' && (
              <div className="space-y-2.5">
                <GraphDataEditor value={draftGraph} onChange={setDraftGraph} />
                {draftGraph && (
                  <button
                    type="button"
                    onClick={() =>
                      addObjectToSlide({
                        kind: 'graph',
                        x: 140,
                        y: 100,
                        width: 440,
                        height: 230,
                        rotation: 0,
                        scale: 1,
                        color: '#0284c7',
                        strokeWidth: 2,
                        graphData: JSON.parse(JSON.stringify(draftGraph)),
                      })
                    }
                    className="w-full py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                  >
                    Chèn Đồ thị lên bảng
                  </button>
                )}
              </div>
            )}

            {drawerTab === 'circuit' && (
              <div className="space-y-2.5">
                <CircuitDiagramEditor value={draftCircuitSvg} onChange={setDraftCircuitSvg} />
                {draftCircuitSvg && (
                  <button
                    type="button"
                    onClick={() =>
                      addObjectToSlide({
                        kind: 'circuit',
                        x: 160,
                        y: 120,
                        width: 420,
                        height: 220,
                        rotation: 0,
                        scale: 1,
                        color: '#0284c7',
                        strokeWidth: 2,
                        circuitSvg: draftCircuitSvg,
                      })
                    }
                    className="w-full py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                  >
                    Chèn Sơ đồ mạch lên bảng
                  </button>
                )}
              </div>
            )}

            {drawerTab === 'table' && (
              <div className="space-y-2.5">
                <TableDataEditor value={draftTable} onChange={setDraftTable} />
                {draftTable && (
                  <button
                    type="button"
                    onClick={() =>
                      addObjectToSlide({
                        kind: 'table',
                        x: 160,
                        y: 140,
                        width: 420,
                        height: 180,
                        rotation: 0,
                        scale: 1,
                        color: '#334155',
                        strokeWidth: 2,
                        tableData: JSON.parse(JSON.stringify(draftTable)),
                      })
                    }
                    className="w-full py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                  >
                    Chèn Bảng số liệu lên bảng
                  </button>
                )}
              </div>
            )}

            {drawerTab === 'image' && (
              <div className="space-y-2.5">
                <ImageAttachmentEditor value={draftImage} onChange={setDraftImage} />
                {draftImage && (
                  <button
                    type="button"
                    onClick={() =>
                      addObjectToSlide({
                        kind: 'image',
                        x: 180,
                        y: 120,
                        width: 340,
                        height: 220,
                        rotation: 0,
                        scale: 1,
                        color: '#334155',
                        strokeWidth: 2,
                        imageDataUrl: draftImage,
                      })
                    }
                    className="w-full py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                  >
                    Chèn Hình ảnh lên bảng
                  </button>
                )}
              </div>
            )}

            {drawerTab === 'lectures' && (
              <div className="space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setLecture(createInitialLecture());
                    setActiveSlideIdx(0);
                    setSelectedId(null);
                    showToast('Đã tạo bài giảng mới.');
                  }}
                  className="w-full py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                >
                  + Tạo bài giảng mới
                </button>
                {savedLectures.length === 0 ? (
                  <div className="p-4 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
                    Chưa có bài giảng nào được lưu trong trình duyệt.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {savedLectures.map((lec) => (
                      <div key={lec.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                        <div className="font-bold text-slate-900">{lec.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {lec.slides.length} trang · Cập nhật: {new Date(lec.updatedAt).toLocaleString('vi-VN')}
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setLecture(lec);
                              setActiveSlideIdx(0);
                              setSelectedId(null);
                              showToast(`Đã mở bài giảng "${lec.title}".`);
                            }}
                            className="px-2.5 py-1 rounded bg-sky-600 text-white font-semibold"
                          >
                            Mở bài giảng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = savedLectures.filter((x) => x.id !== lec.id);
                              setSavedLectures(next);
                              localStorage.setItem(LECTURES_STORAGE_KEY, JSON.stringify(next));
                            }}
                            className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 font-semibold"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
