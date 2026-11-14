import React, { useMemo, useRef, useState } from 'react';
import { Camera, RotateCcw, Trash2, Zap } from 'lucide-react';
import { exportSVGFile } from '../../utils/exportUtils';

type CompType = 'battery' | 'resistor' | 'bulb' | 'switch' | 'ammeter' | 'voltmeter' | 'wire';

interface CircuitElement {
  id: string;
  type: CompType;
  n1: number; // Node ID 0..N
  n2: number;
  value: number; // V for battery, Ohm for resistor/bulb, 1/0 closed/open for switch
  label: string;
}

// Grid nodes: 3 rows x 4 cols = 12 nodes (0..11)
const COLS = 4;
const ROWS = 3;
const GRID_SPACING_X = 150;
const GRID_SPACING_Y = 120;
const OFFSET_X = 110;
const OFFSET_Y = 75;

function nodeCoord(nodeId: number) {
  const r = Math.floor(nodeId / COLS);
  const c = nodeId % COLS;
  return { x: OFFSET_X + c * GRID_SPACING_X, y: OFFSET_Y + r * GRID_SPACING_Y };
}

// Real Nodal Analysis Linear Solver (Gaussian elimination)
function solveCircuit(elements: CircuitElement[]) {
  const numNodes = ROWS * COLS;
  const activeNodes = new Set<number>();
  elements.forEach((e) => {
    activeNodes.add(e.n1);
    activeNodes.add(e.n2);
  });

  if (activeNodes.size === 0) return { nodeVoltages: {} as Record<number, number>, branchCurrents: {} as Record<string, number>, shortCircuit: false };

  // Find reference ground node (prefer negative side of first battery)
  const firstBattery = elements.find((e) => e.type === 'battery');
  const ground = firstBattery ? firstBattery.n1 : Array.from(activeNodes)[0];

  const nonGroundNodes = Array.from(activeNodes).filter((n) => n !== ground);
  const batteries = elements.filter((e) => e.type === 'battery');
  const size = nonGroundNodes.length + batteries.length;

  if (size === 0) return { nodeVoltages: { [ground]: 0 }, branchCurrents: {}, shortCircuit: false };

  // Build MNA matrix A * x = z
  const A: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const z: number[] = Array(size).fill(0);
  const nodeIndex = new Map<number, number>();
  nonGroundNodes.forEach((n, idx) => nodeIndex.set(n, idx));

  const addG = (n1: number, n2: number, g: number) => {
    const i1 = nodeIndex.get(n1);
    const i2 = nodeIndex.get(n2);
    if (i1 !== undefined) A[i1][i1] += g;
    if (i2 !== undefined) A[i2][i2] += g;
    if (i1 !== undefined && i2 !== undefined) {
      A[i1][i2] -= g;
      A[i2][i1] -= g;
    }
  };

  elements.forEach((el) => {
    if (el.type === 'resistor' || el.type === 'bulb') {
      addG(el.n1, el.n2, 1 / Math.max(0.1, el.value));
    } else if (el.type === 'wire' || el.type === 'ammeter') {
      addG(el.n1, el.n2, 1 / 0.01);
    } else if (el.type === 'switch') {
      addG(el.n1, el.n2, el.value > 0 ? 1 / 0.01 : 1e-8);
    } else if (el.type === 'voltmeter') {
      addG(el.n1, el.n2, 1e-7);
    }
  });

  // Small leakage to ground for numerical stability on floating islands
  for (let i = 0; i < nonGroundNodes.length; i++) {
    A[i][i] += 1e-9;
  }

  batteries.forEach((bat, bIdx) => {
    const row = nonGroundNodes.length + bIdx;
    const i1 = nodeIndex.get(bat.n1); // - terminal
    const i2 = nodeIndex.get(bat.n2); // + terminal
    if (i1 !== undefined) {
      A[i1][row] -= 1;
      A[row][i1] -= 1;
    }
    if (i2 !== undefined) {
      A[i2][row] += 1;
      A[row][i2] += 1;
    }
    z[row] = bat.value;
  });

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < size; col++) {
    let maxRow = col;
    for (let r = col + 1; r < size; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[maxRow][col])) maxRow = r;
    }
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [z[col], z[maxRow]] = [z[maxRow], z[col]];
    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let r = col + 1; r < size; r++) {
      const f = A[r][col] / pivot;
      for (let c = col; c < size; c++) A[r][c] -= f * A[col][c];
      z[r] -= f * z[col];
    }
  }

  const x = Array(size).fill(0);
  for (let i = size - 1; i >= 0; i--) {
    let sum = z[i];
    for (let j = i + 1; j < size; j++) sum -= A[i][j] * x[j];
    x[i] = Math.abs(A[i][i]) > 1e-12 ? sum / A[i][i] : 0;
  }

  const nodeVoltages: Record<number, number> = { [ground]: 0 };
  nonGroundNodes.forEach((n, idx) => {
    nodeVoltages[n] = x[idx];
  });

  const branchCurrents: Record<string, number> = {};
  let shortCircuit = false;
  elements.forEach((el) => {
    const v1 = nodeVoltages[el.n1] ?? 0;
    const v2 = nodeVoltages[el.n2] ?? 0;
    if (el.type === 'resistor' || el.type === 'bulb') {
      branchCurrents[el.id] = (v1 - v2) / Math.max(0.1, el.value);
    } else if (el.type === 'wire' || el.type === 'ammeter') {
      branchCurrents[el.id] = (v1 - v2) / 0.01;
    } else if (el.type === 'switch') {
      branchCurrents[el.id] = el.value > 0 ? (v1 - v2) / 0.01 : 0;
    } else if (el.type === 'voltmeter') {
      branchCurrents[el.id] = 0;
    } else if (el.type === 'battery') {
      const idx = batteries.findIndex((b) => b.id === el.id);
      const curr = -x[nonGroundNodes.length + idx];
      branchCurrents[el.id] = curr;
      if (Math.abs(curr) > 50) shortCircuit = true;
    }
  });

  return { nodeVoltages, branchCurrents, shortCircuit };
}

const PRESET_CIRCUITS: { name: string; elements: CircuitElement[] }[] = [
  {
    name: 'Mạch nối tiếp cơ bản (Nguồn + Khóa K + Bóng đèn + Điện trở)',
    elements: [
      { id: 'c1', type: 'battery', n1: 8, n2: 0, value: 12, label: 'Nguồn 12V' },
      { id: 'c2', type: 'switch', n1: 0, n2: 1, value: 1, label: 'Khóa K' },
      { id: 'c3', type: 'ammeter', n1: 1, n2: 2, value: 0, label: 'Ampe kế' },
      { id: 'c4', type: 'resistor', n1: 2, n2: 6, value: 4, label: 'R₁ = 4Ω' },
      { id: 'c5', type: 'bulb', n1: 6, n2: 10, value: 8, label: 'Đèn 8Ω' },
      { id: 'c6', type: 'wire', n1: 10, n2: 9, value: 0, label: 'Dây dẫn' },
      { id: 'c7', type: 'wire', n1: 9, n2: 8, value: 0, label: 'Dây dẫn' },
    ],
  },
  {
    name: 'Mạch song song hai nhánh đèn & điện trở',
    elements: [
      { id: 'p1', type: 'battery', n1: 8, n2: 0, value: 12, label: 'Nguồn 12V' },
      { id: 'p2', type: 'switch', n1: 0, n2: 1, value: 1, label: 'Khóa K' },
      { id: 'p3', type: 'bulb', n1: 1, n2: 5, value: 6, label: 'Đèn 1 (6Ω)' },
      { id: 'p4', type: 'wire', n1: 1, n2: 2, value: 0, label: 'Dây' },
      { id: 'p5', type: 'resistor', n1: 2, n2: 6, value: 12, label: 'R₂ = 12Ω' },
      { id: 'p6', type: 'wire', n1: 5, n2: 9, value: 0, label: 'Dây' },
      { id: 'p7', type: 'wire', n1: 6, n2: 10, value: 0, label: 'Dây' },
      { id: 'p8', type: 'wire', n1: 10, n2: 9, value: 0, label: 'Dây' },
      { id: 'p9', type: 'wire', n1: 9, n2: 8, value: 0, label: 'Dây' },
    ],
  },
];

export const CircuitStudio: React.FC = () => {
  const [elements, setElements] = useState<CircuitElement[]>(PRESET_CIRCUITS[0].elements);
  const [tool, setTool] = useState<CompType>('resistor');
  const [newVal, setNewVal] = useState(10);
  const [firstNode, setFirstNode] = useState<number | null>(null);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const sim = useMemo(() => solveCircuit(elements), [elements]);

  const handleNodeClick = (nodeId: number) => {
    if (firstNode === null) {
      setFirstNode(nodeId);
      return;
    }
    if (firstNode === nodeId) {
      setFirstNode(null);
      return;
    }
    const id = `el-${Date.now()}`;
    const labelMap: Record<CompType, string> = {
      battery: `Nguồn ${newVal}V`,
      resistor: `R = ${newVal}Ω`,
      bulb: `Đèn ${newVal}Ω`,
      switch: 'Khóa K',
      ammeter: 'Ampe kế',
      voltmeter: 'Vôn kế',
      wire: 'Dây dẫn',
    };
    setElements((prev) => [
      ...prev,
      {
        id,
        type: tool,
        n1: firstNode,
        n2: nodeId,
        value: tool === 'switch' ? 1 : newVal,
        label: labelMap[tool],
      },
    ]);
    setFirstNode(null);
  };

  const selectedEl = elements.find((e) => e.id === selectedElId);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900">Xưởng mạch điện tương tác</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Chọn linh kiện bên dưới, sau đó bấm lần lượt 2 điểm nút trên lưới để nối mạch. Bộ giải mạch tự động tính dòng điện và điện thế từng nhánh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {PRESET_CIRCUITS.map((pr, idx) => (
            <button
              key={idx}
              onClick={() => {
                setElements(pr.elements);
                setFirstNode(null);
              }}
              className="px-3 py-1.5 text-xs sm:text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
            >
              Mẫu {idx + 1}
            </button>
          ))}
          <button
            onClick={() => {
              setElements([]);
              setFirstNode(null);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs sm:text-sm font-medium bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Xóa hết
          </button>
          <button
            onClick={() => exportSVGFile(svgRef.current, 'mach_dien_vat_ly.svg')}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs sm:text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white rounded-lg whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Xuất SVG
          </button>
        </div>
      </div>

      {sim.shortCircuit && (
        <div className="bg-rose-50 border border-rose-300 text-rose-800 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <Zap className="w-4 h-4 text-rose-600 shrink-0" />
          Cảnh báo đoản mạch! Dòng điện qua nguồn vượt ngưỡng an toàn (ngắn mạch không tải). Hãy thêm điện trở hoặc ngắt khóa K.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Palette & Inspector */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="text-xs font-bold text-slate-900">1. Chọn linh kiện lắp mạch</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['battery', 'Nguồn DC (V)'],
                ['resistor', 'Điện trở (Ω)'],
                ['bulb', 'Bóng đèn (Ω)'],
                ['switch', 'Khóa K'],
                ['ammeter', 'Ampe kế (A)'],
                ['voltmeter', 'Vôn kế (V)'],
                ['wire', 'Dây dẫn'],
              ] as [CompType, string][]
            ).map(([t, lbl]) => (
              <button
                key={t}
                onClick={() => setTool(t)}
                className={`px-2.5 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                  tool === t ? 'bg-sky-600 text-white border-sky-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {(tool === 'battery' || tool === 'resistor' || tool === 'bulb') && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Giá trị ({tool === 'battery' ? 'V' : 'Ω'}):
              </label>
              <input
                type="number"
                min={1}
                max={240}
                value={newVal}
                onChange={(e) => setNewVal(Math.max(1, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg bg-slate-50"
              />
            </div>
          )}

          {selectedEl && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Linh kiện đang chọn: {selectedEl.label}</div>
              <div className="text-xs font-mono-tabular text-sky-700">
                Dòng điện: {Math.abs(sim.branchCurrents[selectedEl.id] ?? 0).toFixed(3)} A
              </div>
              <div className="text-xs font-mono-tabular text-indigo-700">
                Hiệu điện thế: {Math.abs((sim.nodeVoltages[selectedEl.n1] ?? 0) - (sim.nodeVoltages[selectedEl.n2] ?? 0)).toFixed(2)} V
              </div>
              {selectedEl.type === 'switch' ? (
                <button
                  onClick={() =>
                    setElements((prev) =>
                      prev.map((e) => (e.id === selectedEl.id ? { ...e, value: e.value > 0 ? 0 : 1 } : e))
                    )
                  }
                  className="w-full py-1.5 text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg"
                >
                  {selectedEl.value > 0 ? 'Mở khóa K' : 'Đóng khóa K'}
                </button>
              ) : (
                (selectedEl.type === 'battery' || selectedEl.type === 'resistor' || selectedEl.type === 'bulb') && (
                  <input
                    type="range"
                    min={1}
                    max={selectedEl.type === 'battery' ? 36 : 50}
                    value={selectedEl.value}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setElements((prev) =>
                        prev.map((el) =>
                          el.id === selectedEl.id
                            ? {
                                ...el,
                                value: v,
                                label: el.type === 'battery' ? `Nguồn ${v}V` : el.type === 'bulb' ? `Đèn ${v}Ω` : `R=${v}Ω`,
                              }
                            : el
                        )
                      );
                    }}
                    className="w-full accent-sky-600"
                  />
                )
              )}
              <button
                onClick={() => {
                  setElements((prev) => prev.filter((e) => e.id !== selectedEl.id));
                  setSelectedElId(null);
                }}
                className="inline-flex items-center justify-center gap-1 w-full py-1.5 text-xs font-medium bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa linh kiện
              </button>
            </div>
          )}
        </div>

        {/* Circuit SVG Board */}
        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-2 flex items-center justify-between">
            <span>
              {firstNode !== null
                ? `Đang chọn nút #${firstNode} — Hãy bấm nút thứ 2 để nối ${tool}`
                : 'Bấm 2 nút trên bảng mạch để đặt linh kiện, hoặc bấm trực tiếp vào linh kiện để chỉnh giá trị / đóng mở khóa K'}
            </span>
            <span className="font-mono-tabular">{elements.length} phần tử</span>
          </div>

          <svg ref={svgRef} viewBox="0 0 680 390" className="w-full h-[400px] bg-slate-50 rounded-lg border border-slate-100">
            {/* Render elements */}
            {elements.map((el) => {
              const p1 = nodeCoord(el.n1);
              const p2 = nodeCoord(el.n2);
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              const curr = sim.branchCurrents[el.id] ?? 0;
              const isSelected = el.id === selectedElId;
              const vDiff = Math.abs((sim.nodeVoltages[el.n1] ?? 0) - (sim.nodeVoltages[el.n2] ?? 0));
              const glow = el.type === 'bulb' && Math.abs(curr) > 0.05;

              return (
                <g
                  key={el.id}
                  onClick={() => {
                    if (el.type === 'switch') {
                      setElements((prev) => prev.map((x) => (x.id === el.id ? { ...x, value: x.value > 0 ? 0 : 1 } : x)));
                    }
                    setSelectedElId(el.id);
                  }}
                  className="cursor-pointer"
                >
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={isSelected ? '#0284c7' : Math.abs(curr) > 0.01 ? '#0f172a' : '#64748b'}
                    strokeWidth={isSelected ? 4 : 2.8}
                  />
                  {el.type === 'bulb' && glow && (
                    <circle cx={mx} cy={my} r={Math.min(28, 12 + Math.abs(curr) * 6)} fill="rgba(250, 204, 21, 0.45)" />
                  )}
                  {el.type !== 'wire' && (
                    <g>
                      <rect
                        x={mx - 34}
                        y={my - 14}
                        width={68}
                        height={28}
                        rx={6}
                        fill={
                          el.type === 'battery'
                            ? '#fef3c7'
                            : el.type === 'bulb'
                            ? glow
                              ? '#fef08a'
                              : '#f8fafc'
                            : el.type === 'switch'
                            ? el.value > 0
                              ? '#dcfce7'
                              : '#fee2e2'
                            : '#e0f2fe'
                        }
                        stroke={isSelected ? '#0284c7' : '#334155'}
                        strokeWidth={1.5}
                      />
                      <text x={mx} y={my + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">
                        {el.type === 'ammeter'
                          ? `${Math.abs(curr).toFixed(2)} A`
                          : el.type === 'voltmeter'
                          ? `${vDiff.toFixed(1)} V`
                          : el.type === 'switch'
                          ? el.value > 0
                            ? 'K: Đóng'
                            : 'K: Mở'
                          : el.label}
                      </text>
                    </g>
                  )}
                  {Math.abs(curr) > 0.02 && el.type !== 'voltmeter' && (
                    <text x={mx} y={my + 26} textAnchor="middle" fontSize="9" fill="#0284c7" fontWeight="600">
                      I = {Math.abs(curr).toFixed(2)} A
                    </text>
                  )}
                </g>
              );
            })}

            {/* Render Grid Nodes */}
            {Array.from({ length: ROWS * COLS }, (_, idx) => {
              const { x, y } = nodeCoord(idx);
              const isFirst = firstNode === idx;
              const v = sim.nodeVoltages[idx];
              return (
                <g key={idx} onClick={() => handleNodeClick(idx)} className="cursor-pointer">
                  <circle
                    cx={x}
                    cy={y}
                    r={isFirst ? 10 : 7}
                    fill={isFirst ? '#0284c7' : '#ffffff'}
                    stroke={isFirst ? '#0369a1' : '#334155'}
                    strokeWidth={2}
                  />
                  {v !== undefined && (
                    <text x={x + 11} y={y - 8} fontSize="9" fill="#64748b" fontFamily="JetBrains Mono">
                      {v.toFixed(1)}V
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
