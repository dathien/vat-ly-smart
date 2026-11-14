import React, { useRef, useState } from 'react';
import { Download, Eye, RotateCcw } from 'lucide-react';
import { exportSVGFile } from '../../utils/exportUtils';

type OpticalElementType = 'converging-lens' | 'diverging-lens' | 'concave-mirror' | 'convex-mirror' | 'plane-mirror';

const ELEMENT_LABELS: { id: OpticalElementType; label: string; defaultF: number }[] = [
  { id: 'converging-lens', label: 'Thấu kính hội tụ', defaultF: 12 },
  { id: 'diverging-lens', label: 'Thấu kính phân kì', defaultF: -12 },
  { id: 'concave-mirror', label: 'Gương cầu lõm', defaultF: 12 },
  { id: 'convex-mirror', label: 'Gương cầu lồi', defaultF: -12 },
  { id: 'plane-mirror', label: 'Gương phẳng', defaultF: 9999 },
];

export const OpticalBenchStudio: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [elementType, setElementType] = useState<OpticalElementType>('converging-lens');
  const [focalCm, setFocalCm] = useState(12);
  const [objDistCm, setObjDistCm] = useState(20);
  const [objHeightCm, setObjHeightCm] = useState(5);
  const [screenDistCm, setScreenDistCm] = useState(30);
  const [showGrid, setShowGrid] = useState(true);

  const isMirror = elementType.includes('mirror');
  const effectiveF =
    elementType === 'plane-mirror'
      ? 1e6
      : elementType === 'diverging-lens' || elementType === 'convex-mirror'
      ? -Math.abs(focalCm)
      : Math.abs(focalCm);

  // Thin lens / spherical mirror equation: 1/f = 1/d + 1/d'
  let imgDistCm = Infinity;
  let magK = Infinity;
  if (elementType === 'plane-mirror') {
    imgDistCm = -objDistCm;
    magK = 1;
  } else if (Math.abs(objDistCm - effectiveF) > 0.05) {
    imgDistCm = (objDistCm * effectiveF) / (objDistCm - effectiveF);
    magK = -imgDistCm / objDistCm;
  }
  const imgHeightCm = Number.isFinite(magK) ? magK * objHeightCm : 0;
  const isRealImage = Number.isFinite(imgDistCm) && imgDistCm > 0;

  // SVG coordinate mapping: origin O at (440, 210), scale 9 px/cm
  const cx = 440;
  const cy = 210;
  const pxPerCm = 9;
  const objX = cx - objDistCm * pxPerCm;
  const objTopY = cy - objHeightCm * pxPerCm;
  const f1X = isMirror ? cx - effectiveF * pxPerCm : cx - effectiveF * pxPerCm;
  const f2X = isMirror ? cx - effectiveF * pxPerCm : cx + effectiveF * pxPerCm;

  // Image position in SVG:
  // For lenses: real image (d' > 0) is on the right (cx + d'), virtual (d' < 0) is on the left (cx + d')
  // For mirrors: real image (d' > 0) reflects back to the left (cx - d'), virtual (d' < 0) is behind mirror on right (cx - d')
  const imgX = Number.isFinite(imgDistCm)
    ? isMirror
      ? cx - imgDistCm * pxPerCm
      : cx + imgDistCm * pxPerCm
    : cx + 400;
  const imgTopY = Number.isFinite(imgHeightCm) ? cy - imgHeightCm * pxPerCm : cy;

  const screenX = isMirror ? cx - screenDistCm * pxPerCm : cx + screenDistCm * pxPerCm;
  const screenSharpness =
    isRealImage && Number.isFinite(imgDistCm)
      ? Math.max(0, Math.round(100 - Math.min(100, Math.abs(screenDistCm - imgDistCm) * 6)))
      : 0;

  const handleElementChange = (t: OpticalElementType) => {
    setElementType(t);
    const meta = ELEMENT_LABELS.find((e) => e.id === t);
    if (meta && t !== 'plane-mirror') {
      setFocalCm(Math.abs(meta.defaultF));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            <Eye className="w-5 h-5 text-violet-600 shrink-0" />
            Băng Quang học & Tạo ảnh qua Thấu kính – Gương
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Dựng tự động 3 tia sáng đặc biệt, xác định ảnh thật – ảnh ảo, độ phóng đại k và kiểm tra độ nét trên màn hứng ảnh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => {
              setObjDistCm(20);
              setFocalCm(12);
              setObjHeightCm(5);
              setScreenDistCm(30);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
          </button>
          <button
            onClick={() => exportSVGFile(svgRef.current, 'bang-quang-hoc.svg')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Xuất SVG
          </button>
        </div>
      </div>

      {/* Element selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {ELEMENT_LABELS.map((el) => (
            <button
              key={el.id}
              onClick={() => handleElementChange(el.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                elementType === el.id
                  ? 'bg-violet-600 text-white'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {el.label}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={showGrid}
            onChange={(e) => setShowGrid(e.target.checked)}
            className="accent-violet-600"
          />
          Hiện thước đo trục chính
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Optical Bench SVG */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-3">
          <svg
            ref={svgRef}
            viewBox="0 0 880 420"
            className="w-full h-[420px] rounded-lg border border-slate-200 bg-slate-50"
          >
            {showGrid && (
              <g stroke="#e2e8f0" strokeWidth="1">
                {Array.from({ length: 22 }, (_, i) => (
                  <line key={`vx-${i}`} x1={i * 40} y1={0} x2={i * 40} y2={420} />
                ))}
                {Array.from({ length: 11 }, (_, i) => (
                  <line key={`hy-${i}`} x1={0} y1={i * 40} x2={880} y2={i * 40} />
                ))}
              </g>
            )}

            {/* Optical Rail Bar */}
            <rect x={30} y={355} width={820} height={12} rx={3} fill="#cbd5e1" />
            {Array.from({ length: 17 }, (_, i) => {
              const cm = (i - 8) * 5;
              const tx = cx + cm * pxPerCm;
              return (
                <g key={i}>
                  <line x1={tx} y1={355} x2={tx} y2={372} stroke="#475569" strokeWidth="1.2" />
                  <text x={tx} y={386} textAnchor="middle" fontSize="10" fill="#475569" fontFamily="JetBrains Mono, monospace">
                    {cm}
                  </text>
                </g>
              );
            })}

            {/* Principal Axis */}
            <line x1={20} y1={cy} x2={860} y2={cy} stroke="#334155" strokeWidth="1.5" strokeDasharray="6 4" />
            <text x={838} y={cy - 8} fontSize="11" fill="#475569">Δ</text>

            {/* Focal Points */}
            {elementType !== 'plane-mirror' && (
              <g>
                <circle cx={f1X} cy={cy} r={4} fill="#dc2626" />
                <text x={f1X} y={cy + 18} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#dc2626">
                  {isMirror ? 'F' : effectiveF > 0 ? 'F' : "F'"}
                </text>
                {!isMirror && (
                  <>
                    <circle cx={f2X} cy={cy} r={4} fill="#dc2626" />
                    <text x={f2X} y={cy + 18} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#dc2626">
                      {effectiveF > 0 ? "F'" : 'F'}
                    </text>
                  </>
                )}
              </g>
            )}

            {/* Optical Element at O */}
            <g>
              {elementType === 'converging-lens' && (
                <>
                  <path d={`M ${cx - 8} ${cy - 120} Q ${cx + 14} ${cy} ${cx - 8} ${cy + 120} Q ${cx - 30} ${cy} ${cx - 8} ${cy - 120}`}
                        transform={`translate(8,0)`} fill="rgba(56, 189, 248, 0.25)" stroke="#0284c7" strokeWidth="2" />
                  <line x1={cx} y1={cy - 125} x2={cx} y2={cy + 125} stroke="#0284c7" strokeWidth="2.5" />
                  <polyline points={`${cx - 7},${cy - 115} ${cx},${cy - 126} ${cx + 7},${cy - 115}`} fill="none" stroke="#0284c7" strokeWidth="2" />
                  <polyline points={`${cx - 7},${cy + 115} ${cx},${cy + 126} ${cx + 7},${cy + 115}`} fill="none" stroke="#0284c7" strokeWidth="2" />
                </>
              )}
              {elementType === 'diverging-lens' && (
                <>
                  <path d={`M ${cx - 12} ${cy - 120} Q ${cx + 2} ${cy} ${cx - 12} ${cy + 120} L ${cx + 12} ${cy + 120} Q ${cx - 2} ${cy} ${cx + 12} ${cy - 120} Z`}
                        fill="rgba(56, 189, 248, 0.25)" stroke="#0284c7" strokeWidth="2" />
                  <polyline points={`${cx - 7},${cy - 128} ${cx},${cy - 118} ${cx + 7},${cy - 128}`} fill="none" stroke="#0284c7" strokeWidth="2" />
                  <polyline points={`${cx - 7},${cy + 128} ${cx},${cy + 118} ${cx + 7},${cy + 128}`} fill="none" stroke="#0284c7" strokeWidth="2" />
                </>
              )}
              {elementType === 'plane-mirror' && (
                <g>
                  <line x1={cx} y1={cy - 120} x2={cx} y2={cy + 120} stroke="#0f172a" strokeWidth="3.5" />
                  {Array.from({ length: 16 }, (_, i) => (
                    <line key={i} x1={cx} y1={cy - 115 + i * 15} x2={cx + 8} y2={cy - 107 + i * 15} stroke="#64748b" strokeWidth="1.5" />
                  ))}
                </g>
              )}
              {(elementType === 'concave-mirror' || elementType === 'convex-mirror') && (
                <path
                  d={
                    elementType === 'concave-mirror'
                      ? `M ${cx - 14} ${cy - 120} Q ${cx + 18} ${cy} ${cx - 14} ${cy + 120}`
                      : `M ${cx + 14} ${cy - 120} Q ${cx - 18} ${cy} ${cx + 14} ${cy + 120}`
                  }
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="4"
                />
              )}
              <circle cx={cx} cy={cy} r={3.5} fill="#0f172a" />
              <text x={cx + 8} y={cy + 16} fontSize="11" fontWeight="bold" fill="#0f172a">O</text>
            </g>

            {/* Movable Screen */}
            <g>
              <line x1={screenX} y1={cy - 125} x2={screenX} y2={355} stroke="#64748b" strokeWidth="4" />
              <rect x={screenX - 6} y={348} width={12} height={14} rx={2} fill="#475569" />
              <text x={screenX} y={cy - 132} textAnchor="middle" fontSize="11" fill="#475569" fontWeight="600">
                Màn ({screenSharpness}% nét)
              </text>
            </g>

            {/* Object Arrow AB */}
            <g>
              <line x1={objX} y1={cy} x2={objX} y2={objTopY} stroke="#16a34a" strokeWidth="3.5" />
              <polygon points={`${objX},${objTopY - 8} ${objX - 6},${objTopY + 4} ${objX + 6},${objTopY + 4}`} fill="#16a34a" />
              <text x={objX - 6} y={cy + 16} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#15803d">A</text>
              <text x={objX - 6} y={objTopY - 12} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#15803d">B</text>
            </g>

            {/* Principal Rays */}
            {Number.isFinite(imgDistCm) && (
              <g>
                {/* Ray 1: Parallel to axis from B to O-plane, then through F' (or appears from F) */}
                <line x1={objX} y1={objTopY} x2={cx} y2={objTopY} stroke="#f59e0b" strokeWidth="2" />
                {!isMirror ? (
                  <>
                    <line
                      x1={cx}
                      y1={objTopY}
                      x2={860}
                      y2={objTopY + ((860 - cx) * (cy - objTopY)) / (f2X - cx)}
                      stroke="#f59e0b"
                      strokeWidth="2"
                    />
                    {!isRealImage && (
                      <line
                        x1={cx}
                        y1={objTopY}
                        x2={imgX}
                        y2={imgTopY}
                        stroke="#f59e0b"
                        strokeWidth="1.5"
                        strokeDasharray="5 4"
                      />
                    )}
                  </>
                ) : (
                  <>
                    <line x1={cx} y1={objTopY} x2={isRealImage ? imgX : 30} y2={isRealImage ? imgTopY : objTopY + ((30 - cx) * (imgTopY - objTopY)) / (imgX - cx)} stroke="#f59e0b" strokeWidth="2" />
                    {!isRealImage && (
                      <line x1={cx} y1={objTopY} x2={imgX} y2={imgTopY} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="5 4" />
                    )}
                  </>
                )}

                {/* Ray 2: Through optical center O (or mirror vertex O symmetric) */}
                {!isMirror ? (
                  <>
                    <line
                      x1={objX}
                      y1={objTopY}
                      x2={860}
                      y2={objTopY + ((860 - objX) * (cy - objTopY)) / (cx - objX)}
                      stroke="#7c3aed"
                      strokeWidth="2"
                    />
                    {!isRealImage && (
                      <line
                        x1={objX}
                        y1={objTopY}
                        x2={imgX}
                        y2={imgTopY}
                        stroke="#7c3aed"
                        strokeWidth="1.5"
                        strokeDasharray="5 4"
                      />
                    )}
                  </>
                ) : (
                  <>
                    <line x1={objX} y1={objTopY} x2={cx} y2={cy} stroke="#7c3aed" strokeWidth="2" />
                    <line x1={cx} y1={cy} x2={30} y2={cy + ((cx - 30) * (cy - objTopY)) / (cx - objX)} stroke="#7c3aed" strokeWidth="2" />
                    {!isRealImage && (
                      <line x1={cx} y1={cy} x2={imgX} y2={imgTopY} stroke="#7c3aed" strokeWidth="1.5" strokeDasharray="5 4" />
                    )}
                  </>
                )}
              </g>
            )}

            {/* Image Arrow A'B' */}
            {Number.isFinite(imgDistCm) && Math.abs(imgX - cx) < 420 && (
              <g>
                <line
                  x1={imgX}
                  y1={cy}
                  x2={imgX}
                  y2={imgTopY}
                  stroke="#dc2626"
                  strokeWidth="3.5"
                  strokeDasharray={isRealImage ? undefined : '6 4'}
                />
                <polygon
                  points={
                    imgTopY < cy
                      ? `${imgX},${imgTopY - 8} ${imgX - 6},${imgTopY + 4} ${imgX + 6},${imgTopY + 4}`
                      : `${imgX},${imgTopY + 8} ${imgX - 6},${imgTopY - 4} ${imgX + 6},${imgTopY - 4}`
                  }
                  fill="#dc2626"
                />
                <text x={imgX + 8} y={cy + (imgTopY < cy ? 16 : -10)} fontSize="12" fontWeight="bold" fill="#b91c1c">A'</text>
                <text x={imgX + 8} y={imgTopY + (imgTopY < cy ? -10 : 18)} fontSize="12" fontWeight="bold" fill="#b91c1c">B'</text>
              </g>
            )}
          </svg>
        </div>

        {/* Controls & Optical Telemetry */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Thông số ảnh tạo thành
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Vị trí ảnh d'</div>
                <div className="text-base font-bold font-mono text-violet-700 mt-0.5">
                  {Number.isFinite(imgDistCm) ? `${imgDistCm.toFixed(1)} cm` : '∞ (Ở vô cực)'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Số phóng đại k</div>
                <div className="text-base font-bold font-mono text-sky-700 mt-0.5">
                  {Number.isFinite(magK) ? `${magK.toFixed(2)}×` : '—'}
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
              <span className="font-semibold">Tính chất ảnh: </span>
              {!Number.isFinite(imgDistCm)
                ? 'Vật đặt tại tiêu diện F nên chùm tia ló song song, ảnh ở vô cực.'
                : `${isRealImage ? 'Ảnh thật' : 'Ảnh ảo'}, ${
                    magK < 0 ? 'ngược chiều vật' : 'cùng chiều vật'
                  }, cao ${Math.abs(imgHeightCm).toFixed(1)} cm (${
                    Math.abs(magK) > 1.02 ? 'lớn hơn vật' : Math.abs(magK) < 0.98 ? 'nhỏ hơn vật' : 'bằng vật'
                  }).`}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Điều chỉnh Băng quang học
            </div>
            {elementType !== 'plane-mirror' && (
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Độ lớn tiêu cự |f|</span>
                  <span className="font-mono">{focalCm} cm</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={24}
                  step={1}
                  value={focalCm}
                  onChange={(e) => setFocalCm(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
            )}
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Khoảng cách vật d</span>
                <span className="font-mono">{objDistCm} cm</span>
              </div>
              <input
                type="range"
                min={4}
                max={42}
                step={1}
                value={objDistCm}
                onChange={(e) => setObjDistCm(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Chiều cao vật h</span>
                <span className="font-mono">{objHeightCm} cm</span>
              </div>
              <input
                type="range"
                min={2}
                max={10}
                step={0.5}
                value={objHeightCm}
                onChange={(e) => setObjHeightCm(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Vị trí màn hứng ảnh</span>
                <span className="font-mono">{screenDistCm} cm</span>
              </div>
              <input
                type="range"
                min={8}
                max={44}
                step={1}
                value={screenDistCm}
                onChange={(e) => setScreenDistCm(Number(e.target.value))}
                className="w-full accent-slate-700"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
