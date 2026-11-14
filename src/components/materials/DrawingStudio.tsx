import React, { useRef, useState } from 'react';
import { Download, Eraser, PenTool, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { exportSVGFile } from '../../utils/exportUtils';
import { MathFormula } from '../common/MathText';
import { QUICK_PHYSICS_VECTOR_ITEMS } from '../common/PhysicsMathEditor';
import { SvgPhysicsLabel } from '../common/SvgPhysicsLabel';

type ShapeKind =
  | 'block'
  | 'incline'
  | 'spring'
  | 'pendulum'
  | 'pulley'
  | 'vector-force'
  | 'lens-conv'
  | 'resistor'
  | 'source'
  | 'label';

interface DiagramItem {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  color: string;
  label: string;
  rotation: number;
  scale: number;
}

const PALETTE_ITEMS: { kind: ShapeKind; label: string; defaultLabel: string; color: string }[] = [
  { kind: 'block', label: 'Vật khối m', defaultLabel: 'm', color: '#0284c7' },
  { kind: 'incline', label: 'Mặt phẳng nghiêng', defaultLabel: 'α', color: '#475569' },
  { kind: 'spring', label: 'Lò xo', defaultLabel: 'k', color: '#0ea5e9' },
  { kind: 'pendulum', label: 'Con lắc đơn', defaultLabel: 'l', color: '#7c3aed' },
  { kind: 'pulley', label: 'Ròng rọc', defaultLabel: 'R', color: '#334155' },
  { kind: 'vector-force', label: 'Vectơ lực', defaultLabel: '\\vec{F}', color: '#dc2626' },
  { kind: 'lens-conv', label: 'Thấu kính hội tụ', defaultLabel: 'O', color: '#0891b2' },
  { kind: 'resistor', label: 'Điện trở R', defaultLabel: 'R', color: '#d97706' },
  { kind: 'source', label: 'Nguồn điện E', defaultLabel: 'E, r', color: '#16a34a' },
  { kind: 'label', label: 'Chú thích chữ', defaultLabel: 'Vật lý 2026', color: '#0f172a' },
];

export const DrawingStudio: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [items, setItems] = useState<DiagramItem[]>([
    { id: 'd-1', kind: 'incline', x: 220, y: 260, color: '#475569', label: 'α = 30°', rotation: 0, scale: 1 },
    { id: 'd-2', kind: 'block', x: 245, y: 190, color: '#0284c7', label: 'm', rotation: -28, scale: 1 },
    { id: 'd-3', kind: 'vector-force', x: 245, y: 190, color: '#dc2626', label: '\\vec{P}', rotation: 90, scale: 1 },
  ]);
  const [history, setHistory] = useState<DiagramItem[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>('d-2');
  const [dragging, setDragging] = useState<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const [snapGrid, setSnapGrid] = useState(true);

  const pushHistory = (next: DiagramItem[]) => {
    setHistory((h) => [...h.slice(-15), items]);
    setItems(next);
  };

  const addShape = (p: (typeof PALETTE_ITEMS)[number]) => {
    const newItem: DiagramItem = {
      id: `d-${Date.now()}`,
      kind: p.kind,
      x: 340 + ((items.length * 25) % 140),
      y: 180 + ((items.length * 20) % 100),
      color: p.color,
      label: p.defaultLabel,
      rotation: 0,
      scale: 1,
    };
    pushHistory([...items, newItem]);
    setSelectedId(newItem.id);
  };

  const selectedItem = items.find((i) => i.id === selectedId) || null;

  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 860,
      y: ((e.clientY - rect.top) / rect.height) * 440,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const pt = getSvgCoords(e);
    let nx = pt.x - dragging.offsetX;
    let ny = pt.y - dragging.offsetY;
    if (snapGrid) {
      nx = Math.round(nx / 10) * 10;
      ny = Math.round(ny / 10) * 10;
    }
    setItems((prev) => prev.map((it) => (it.id === dragging.id ? { ...it, x: nx, y: ny } : it)));
  };

  const renderShape = (it: DiagramItem) => {
    const isSel = it.id === selectedId;
    return (
      <g
        key={it.id}
        transform={`translate(${it.x}, ${it.y}) rotate(${it.rotation}) scale(${it.scale})`}
        onPointerDown={(e) => {
          e.stopPropagation();
          const pt = getSvgCoords(e as unknown as React.PointerEvent<SVGSVGElement>);
          setSelectedId(it.id);
          setHistory((h) => [...h.slice(-15), items]);
          setDragging({ id: it.id, offsetX: pt.x - it.x, offsetY: pt.y - it.y });
        }}
        className="cursor-move"
      >
        {it.kind === 'block' && (
          <>
            <rect x={-32} y={-22} width={64} height={44} rx={4} fill="#e0f2fe" stroke={it.color} strokeWidth={2.5} />
            <text x={0} y={5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'incline' && (
          <>
            <polygon points="-100,50 100,50 100,-55" fill="#e2e8f0" stroke={it.color} strokeWidth={2.5} />
            <text x={35} y={35} fontSize="13" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'spring' && (
          <>
            <polyline
              points="-60,0 -45,0 -38,-14 -24,14 -10,-14 4,14 18,-14 32,14 42,0 60,0"
              fill="none"
              stroke={it.color}
              strokeWidth={2.8}
            />
            <text x={0} y={-20} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'pendulum' && (
          <>
            <line x1={-25} y1={-60} x2={25} y2={-60} stroke="#334155" strokeWidth={3} />
            <line x1={0} y1={-60} x2={0} y2={40} stroke={it.color} strokeWidth={2} />
            <circle cx={0} cy={52} r={14} fill="#ede9fe" stroke={it.color} strokeWidth={2.5} />
            <text x={18} y={-10} fontSize="13" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'pulley' && (
          <>
            <circle cx={0} cy={0} r={24} fill="#f1f5f9" stroke={it.color} strokeWidth={2.5} />
            <circle cx={0} cy={0} r={5} fill={it.color} />
            <line x1={-22} y1={0} x2={-22} y2={60} stroke="#64748b" strokeWidth={2} />
            <line x1={22} y1={0} x2={22} y2={60} stroke="#64748b" strokeWidth={2} />
            <text x={0} y={-30} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'vector-force' && (
          <>
            <line x1={0} y1={0} x2={76} y2={0} stroke={it.color} strokeWidth={3} />
            <polygon points="84,0 70,-6 70,6" fill={it.color} />
            <SvgPhysicsLabel label={it.label} x={42} y={-10} fontSize={14} color={it.color} />
          </>
        )}
        {it.kind === 'lens-conv' && (
          <>
            <line x1={0} y1={-75} x2={0} y2={75} stroke={it.color} strokeWidth={2.8} />
            <polyline points="-7,-65 0,-77 7,-65" fill="none" stroke={it.color} strokeWidth={2.4} />
            <polyline points="-7,65 0,77 7,65" fill="none" stroke={it.color} strokeWidth={2.4} />
            <text x={12} y={14} fontSize="13" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'resistor' && (
          <>
            <line x1={-55} y1={0} x2={-26} y2={0} stroke="#334155" strokeWidth={2} />
            <rect x={-26} y={-12} width={52} height={24} fill="#fef3c7" stroke={it.color} strokeWidth={2.5} />
            <line x1={26} y1={0} x2={55} y2={0} stroke="#334155" strokeWidth={2} />
            <text x={0} y={-18} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'source' && (
          <>
            <line x1={-45} y1={0} x2={-8} y2={0} stroke="#334155" strokeWidth={2} />
            <line x1={-8} y1={-22} x2={-8} y2={22} stroke={it.color} strokeWidth={3} />
            <line x1={8} y1={-12} x2={8} y2={12} stroke={it.color} strokeWidth={4} />
            <line x1={8} y1={0} x2={45} y2={0} stroke="#334155" strokeWidth={2} />
            <text x={0} y={-28} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#0f172a">
              {it.label}
            </text>
          </>
        )}
        {it.kind === 'label' && (
          <SvgPhysicsLabel label={it.label} x={0} y={5} fontSize={15} color={it.color} />
        )}
        {isSel && (
          <rect
            x={-48}
            y={-40}
            width={96}
            height={80}
            fill="none"
            stroke="#0284c7"
            strokeWidth={1.2}
            strokeDasharray="4 3"
            pointerEvents="none"
          />
        )}
      </g>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col gap-3">
        <div>
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            <PenTool className="w-5 h-5 text-sky-600 shrink-0" />
            Xưởng vẽ hình Vật lý cho Đề kiểm tra & Bài giảng
          </h1>
          <p className="pls-body text-slate-600 mt-1">
            Chèn nhanh khối vật, mặt phẳng nghiêng, lò xo, vectơ lực, linh kiện mạch điện; kéo thả, xoay góc và xuất ảnh SVG sắc nét.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
          <button
            onClick={() => {
              if (history.length > 0) {
                setItems(history[history.length - 1]);
                setHistory((h) => h.slice(0, -1));
              }
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-[14px] font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-4 h-4" /> Hoàn tác
          </button>
          <button
            onClick={() => pushHistory([])}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-[14px] font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Eraser className="w-4 h-4" /> Xóa bảng
          </button>
          <button
            onClick={() => exportSVGFile(svgRef.current, 'hinh-ve-vat-ly.svg')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-600 text-white text-[14px] font-semibold hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" /> Xuất SVG
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Thư viện hình mẫu Vật lý
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PALETTE_ITEMS.map((p) => (
                <button
                  key={p.kind}
                  onClick={() => addShape(p)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:border-sky-400 hover:bg-sky-50 text-left"
                >
                  + {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={snapGrid}
              onChange={(e) => setSnapGrid(e.target.checked)}
              className="accent-sky-600"
            />
            Bắt dính lưới tọa độ (10 px)
          </label>

          {selectedItem && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Thuộc tính đối tượng</span>
                <button
                  onClick={() => {
                    pushHistory(items.filter((i) => i.id !== selectedItem.id));
                    setSelectedId(null);
                  }}
                  className="text-rose-600 hover:text-rose-700 text-xs inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa
                </button>
              </div>
              <div className="space-y-2">
                <label className="block text-xs text-slate-600">Nhãn ký hiệu (chọn nhanh vectơ hoặc nhập tên)</label>
                <input
                  value={selectedItem.label}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) => (i.id === selectedItem.id ? { ...i, label: e.target.value } : i))
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                />
                <div className="flex flex-wrap gap-1">
                  {QUICK_PHYSICS_VECTOR_ITEMS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      title={v.title}
                      onClick={() =>
                        setItems((prev) =>
                          prev.map((i) => (i.id === selectedItem.id ? { ...i, label: v.emptyLatex } : i))
                        )
                      }
                      className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300"
                    >
                      <MathFormula tex={v.previewTex} className="!text-[13px]" />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Góc xoay</span>
                  <span className="font-mono">{selectedItem.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={selectedItem.rotation}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) => (i.id === selectedItem.id ? { ...i, rotation: Number(e.target.value) } : i))
                    )
                  }
                  className="w-full accent-sky-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Tỉ lệ kích thước</span>
                  <span className="font-mono">{selectedItem.scale.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={selectedItem.scale}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) => (i.id === selectedItem.id ? { ...i, scale: Number(e.target.value) } : i))
                    )
                  }
                  className="w-full accent-sky-600"
                />
              </div>
              <button
                onClick={() =>
                  setItems((prev) =>
                    prev.map((i) => (i.id === selectedItem.id ? { ...i, rotation: 0, scale: 1 } : i))
                  )
                }
                className="w-full py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 inline-flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Khôi phục góc & tỉ lệ
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-xl p-3">
          <svg
            ref={svgRef}
            viewBox="0 0 860 440"
            onPointerDown={() => setSelectedId(null)}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={() => setDragging(null)}
            onPointerLeave={() => setDragging(null)}
            className="w-full h-[460px] rounded-lg border border-slate-200 bg-white select-none touch-none"
          >
            <g stroke="#f1f5f9" strokeWidth="1">
              {Array.from({ length: 43 }, (_, i) => (
                <line key={`x-${i}`} x1={i * 20} y1={0} x2={i * 20} y2={440} />
              ))}
              {Array.from({ length: 22 }, (_, i) => (
                <line key={`y-${i}`} x1={0} y1={i * 20} x2={860} y2={i * 20} />
              ))}
            </g>
            {items.map(renderShape)}
          </svg>
        </div>
      </div>
    </div>
  );
};
