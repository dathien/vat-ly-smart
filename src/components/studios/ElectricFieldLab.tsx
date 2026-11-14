import React, { useEffect, useRef, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2, Zap } from 'lucide-react';
import { exportCanvasPNG } from '../../utils/exportUtils';

interface PointCharge {
  id: string;
  x: number; // normalized [0, 1]
  y: number; // normalized [0, 1]
  q: number; // microCoulomb (-5 to +5)
}

interface PresetConfig {
  id: string;
  label: string;
  charges: PointCharge[];
  mode: 'point' | 'plates';
}

const PRESETS: PresetConfig[] = [
  {
    id: 'dipole',
    label: 'Lưỡng cực (+q, -q)',
    mode: 'point',
    charges: [
      { id: 'c1', x: 0.34, y: 0.5, q: 3 },
      { id: 'c2', x: 0.66, y: 0.5, q: -3 },
    ],
  },
  {
    id: 'same',
    label: 'Hai điện tích cùng dấu (+q, +q)',
    mode: 'point',
    charges: [
      { id: 'c1', x: 0.34, y: 0.5, q: 3 },
      { id: 'c2', x: 0.66, y: 0.5, q: 3 },
    ],
  },
  {
    id: 'quad',
    label: 'Tứ cực đối xứng',
    mode: 'point',
    charges: [
      { id: 'c1', x: 0.36, y: 0.34, q: 2 },
      { id: 'c2', x: 0.64, y: 0.34, q: -2 },
      { id: 'c3', x: 0.36, y: 0.66, q: -2 },
      { id: 'c4', x: 0.64, y: 0.66, q: 2 },
    ],
  },
  {
    id: 'plates',
    label: 'Điện trường đều (2 bản tụ)',
    mode: 'plates',
    charges: [],
  },
];

export const ElectricFieldLab: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [charges, setCharges] = useState<PointCharge[]>(PRESETS[0].charges);
  const [mode, setMode] = useState<'point' | 'plates'>('point');
  const [plateVoltage, setPlateVoltage] = useState(120); // V
  const [plateGapCm, setPlateGapCm] = useState(12); // cm
  const [showVectors, setShowVectors] = useState(true);
  const [showFieldLines, setShowFieldLines] = useState(true);
  const [showEquipotential, setShowEquipotential] = useState(true);
  const [probe, setProbe] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.38 });
  const [dragTarget, setDragTarget] = useState<{ type: 'probe' | 'charge'; id?: string } | null>(null);

  const computeFieldAt = (nx: number, ny: number, width: number, height: number) => {
    // 1 px = 0.002 m (so 500 px = 1.0 m)
    const scaleM = 0.002;
    if (mode === 'plates') {
      const xLeft = 0.28;
      const xRight = 0.72;
      const yTop = 0.16;
      const yBot = 0.84;
      const dMeters = Math.max(0.02, plateGapCm / 100);
      const Emag = plateVoltage / dMeters;
      if (nx >= xLeft && nx <= xRight && ny >= yTop && ny <= yBot) {
        const frac = (nx - xLeft) / (xRight - xLeft);
        const V = plateVoltage * (1 - frac);
        return { Ex: Emag, Ey: 0, Emag, V };
      }
      // Fringe approximation outside plates
      return { Ex: Emag * 0.12, Ey: 0, Emag: Emag * 0.12, V: nx < 0.5 ? plateVoltage : 0 };
    }

    const k = 8.99e9;
    let Ex = 0;
    let Ey = 0;
    let V = 0;
    const px = nx * width;
    const py = ny * height;

    for (const c of charges) {
      const dx = (px - c.x * width) * scaleM;
      const dy = (py - c.y * height) * scaleM;
      const r2 = dx * dx + dy * dy + 0.0004;
      const r = Math.sqrt(r2);
      const qC = c.q * 1e-6;
      const E = (k * qC) / r2;
      Ex += E * (dx / r);
      Ey += E * (dy / r);
      V += (k * qC) / r;
    }
    return { Ex, Ey, Emag: Math.hypot(Ex, Ey), V };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(640, Math.round(rect.width));
    const h = 440;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Clean light scientific background
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    // Equipotential shading (low-res heatmap grid interpolated cleanly)
    if (showEquipotential && mode === 'point' && charges.length > 0) {
      const step = 12;
      for (let gx = 0; gx < w; gx += step) {
        for (let gy = 0; gy < h; gy += step) {
          const { V } = computeFieldAt((gx + step / 2) / w, (gy + step / 2) / h, w, h);
          const norm = Math.tanh(V / 45000);
          if (Math.abs(norm) > 0.04) {
            ctx.fillStyle =
              norm > 0
                ? `rgba(239, 68, 68, ${Math.min(0.24, norm * 0.26)})`
                : `rgba(37, 99, 235, ${Math.min(0.24, -norm * 0.26)})`;
            ctx.fillRect(gx, gy, step, step);
          }
          // Equipotential contour lines near integer voltage steps
          const band = Math.abs((V / 15000) % 1);
          if (band < 0.09 || band > 0.91) {
            ctx.fillStyle = 'rgba(100, 116, 139, 0.18)';
            ctx.fillRect(gx, gy, step, step);
          }
        }
      }
    }

    // Fine coordinate grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (mode === 'plates') {
      const xL = w * 0.28;
      const xR = w * 0.72;
      const yT = h * 0.16;
      const yB = h * 0.84;

      if (showEquipotential) {
        for (let i = 1; i < 6; i++) {
          const ex = xL + ((xR - xL) * i) / 6;
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(ex, yT);
          ctx.lineTo(ex, yB);
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#475569';
          ctx.font = '11px "JetBrains Mono", monospace';
          ctx.fillText(`${Math.round(plateVoltage * (1 - i / 6))}V`, ex - 12, yT - 8);
        }
      }

      if (showFieldLines) {
        const lines = 9;
        for (let i = 0; i < lines; i++) {
          const ly = yT + 20 + ((yB - yT - 40) * i) / (lines - 1);
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(xL + 10, ly);
          ctx.lineTo(xR - 10, ly);
          ctx.stroke();
          // Arrowhead in middle
          const mx = (xL + xR) / 2;
          ctx.fillStyle = '#0284c7';
          ctx.beginPath();
          ctx.moveTo(mx + 8, ly);
          ctx.lineTo(mx - 4, ly - 5);
          ctx.lineTo(mx - 4, ly + 5);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Positive & negative plates
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(xL - 10, yT, 16, yB - yT);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(xR - 6, yT, 16, yB - yT);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px "Be Vietnam Pro", sans-serif';
      for (let i = 0; i < 6; i++) {
        const py = yT + 26 + ((yB - yT - 52) * i) / 5;
        ctx.fillText('+', xL - 6, py);
        ctx.fillText('−', xR - 2, py);
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Bản dương (+${plateVoltage} V)`, xL - 48, yB + 22);
      ctx.fillText(`Bản âm (0 V)`, xR - 32, yB + 22);
    } else {
      // Trace field lines starting around charges
      if (showFieldLines) {
        const traceLine = (startX: number, startY: number, dirSign: number) => {
          ctx.beginPath();
          let cx = startX;
          let cy = startY;
          ctx.moveTo(cx, cy);
          const stepPx = 6;
          for (let s = 0; s < 140; s++) {
            const { Ex, Ey, Emag } = computeFieldAt(cx / w, cy / h, w, h);
            if (Emag < 1e-3) break;
            const nx = cx + dirSign * (Ex / Emag) * stepPx;
            const ny = cy + dirSign * (Ey / Emag) * stepPx;
            ctx.lineTo(nx, ny);
            cx = nx;
            cy = ny;
            if (cx < 0 || cx > w || cy < 0 || cy > h) break;
            let hitCharge = false;
            for (const ch of charges) {
              const dist = Math.hypot(cx - ch.x * w, cy - ch.y * h);
              if (dist < 14) {
                hitCharge = true;
                break;
              }
            }
            if (hitCharge) break;
          }
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        };

        for (const c of charges) {
          if (c.q === 0) continue;
          const rays = Math.min(16, Math.max(8, Math.round(Math.abs(c.q) * 4)));
          const dir = c.q > 0 ? 1 : -1;
          for (let i = 0; i < rays; i++) {
            const ang = (Math.PI * 2 * i) / rays;
            const sx = c.x * w + Math.cos(ang) * 18;
            const sy = c.y * h + Math.sin(ang) * 18;
            traceLine(sx, sy, dir);
          }
        }
      }

      // Vector grid
      if (showVectors) {
        const cols = 15;
        const rows = 9;
        for (let ix = 1; ix < cols; ix++) {
          for (let iy = 1; iy < rows; iy++) {
            const vx = (ix / cols) * w;
            const vy = (iy / rows) * h;
            const nearCharge = charges.some((c) => Math.hypot(vx - c.x * w, vy - c.y * h) < 24);
            if (nearCharge) continue;
            const { Ex, Ey, Emag } = computeFieldAt(vx / w, vy / h, w, h);
            if (Emag < 1) continue;
            const ux = Ex / Emag;
            const uy = Ey / Emag;
            const len = 14;
            const alpha = Math.min(0.9, Math.max(0.25, Math.log10(Emag + 10) / 6));
            ctx.strokeStyle = `rgba(15, 23, 42, ${alpha})`;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(vx - ux * (len * 0.4), vy - uy * (len * 0.4));
            ctx.lineTo(vx + ux * (len * 0.6), vy + uy * (len * 0.6));
            ctx.stroke();

            const tx = vx + ux * (len * 0.6);
            const ty = vy + uy * (len * 0.6);
            const angle = Math.atan2(uy, ux);
            ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(tx - 5 * Math.cos(angle - 0.5), ty - 5 * Math.sin(angle - 0.5));
            ctx.lineTo(tx - 5 * Math.cos(angle + 0.5), ty - 5 * Math.sin(angle + 0.5));
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // Draw point charges
      for (const c of charges) {
        const cx = c.x * w;
        const cy = c.y * h;
        ctx.beginPath();
        ctx.arc(cx, cy, 17, 0, Math.PI * 2);
        ctx.fillStyle = c.q >= 0 ? '#ef4444' : '#2563eb';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${c.q > 0 ? '+' : ''}${c.q}μC`, cx, cy);
      }
    }

    // Draw interactive sensor probe
    const px = probe.x * w;
    const py = probe.y * h;
    const probeField = computeFieldAt(probe.x, probe.y, w, h);
    if (probeField.Emag > 1) {
      const ux = probeField.Ex / probeField.Emag;
      const uy = probeField.Ey / probeField.Emag;
      const arrowLen = Math.min(48, Math.max(18, Math.log10(probeField.Emag + 1) * 7));
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + ux * arrowLen, py + uy * arrowLen);
      ctx.stroke();
      const ang = Math.atan2(uy, ux);
      const ax = px + ux * arrowLen;
      const ay = py + uy * arrowLen;
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 8 * Math.cos(ang - 0.45), ay - 8 * Math.sin(ang - 0.45));
      ctx.lineTo(ax - 8 * Math.cos(ang + 0.45), ay - 8 * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#d97706';
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 10px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Đầu dò E', px, py - 15);

    ctx.restore();
  }, [charges, mode, plateVoltage, plateGapCm, showVectors, showFieldLines, showEquipotential, probe]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    const distProbe = Math.hypot((nx - probe.x) * rect.width, (ny - probe.y) * rect.height);
    if (distProbe < 20) {
      setDragTarget({ type: 'probe' });
      return;
    }

    if (mode === 'point') {
      for (const c of charges) {
        const d = Math.hypot((nx - c.x) * rect.width, (ny - c.y) * rect.height);
        if (d < 24) {
          setDragTarget({ type: 'charge', id: c.id });
          return;
        }
      }
    }
    // Otherwise move probe directly to click point
    setProbe({ x: Math.min(0.95, Math.max(0.05, nx)), y: Math.min(0.94, Math.max(0.06, ny)) });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragTarget || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.94, Math.max(0.06, (e.clientY - rect.top) / rect.height));
    if (dragTarget.type === 'probe') {
      setProbe({ x: nx, y: ny });
    } else if (dragTarget.type === 'charge' && dragTarget.id) {
      setCharges((prev) => prev.map((c) => (c.id === dragTarget.id ? { ...c, x: nx, y: ny } : c)));
    }
  };

  const applyPreset = (p: PresetConfig) => {
    setMode(p.mode);
    setCharges(p.charges.map((c) => ({ ...c })));
    setProbe({ x: 0.5, y: 0.38 });
  };

  const addCharge = (sign: 1 | -1) => {
    setMode('point');
    const id = `c-${Date.now()}`;
    setCharges((prev) => [
      ...prev,
      {
        id,
        x: 0.25 + ((prev.length * 0.14) % 0.5),
        y: 0.3 + ((prev.length * 0.17) % 0.4),
        q: sign * 2,
      },
    ]);
  };

  const probeStats = computeFieldAt(probe.x, probe.y, 700, 440);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            <Zap className="w-5 h-5 text-indigo-600 shrink-0" />
            Xưởng Điện trường & Đường sức điện
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Kéo thả trực tiếp các điện tích điểm hoặc đầu dò cảm biến để đo cường độ điện trường E và điện thế V.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => addCharge(1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs sm:text-sm font-semibold hover:bg-rose-700 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm +q
          </button>
          <button
            onClick={() => addCharge(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm -q
          </button>
          <button
            onClick={() => applyPreset(PRESETS[0])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
          </button>
          <button
            onClick={() => exportCanvasPNG(canvasRef.current, 'dien-truong-duong-suc.png')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Xuất PNG
          </button>
        </div>
      </div>

      {/* Presets & Layer Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1">Cấu hình mẫu:</span>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:border-sky-400 hover:text-sky-700 hover:bg-sky-50"
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showFieldLines}
              onChange={(e) => setShowFieldLines(e.target.checked)}
              className="accent-sky-600"
            />
            Đường sức điện
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showVectors}
              onChange={(e) => setShowVectors(e.target.checked)}
              className="accent-sky-600"
            />
            Lưới vectơ E⃗
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showEquipotential}
              onChange={(e) => setShowEquipotential(e.target.checked)}
              className="accent-sky-600"
            />
            Đẳng thế V
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-3">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDragTarget(null)}
            onPointerLeave={() => setDragTarget(null)}
            className="w-full h-[440px] rounded-lg border border-slate-200 cursor-crosshair touch-none"
          />
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Probe telemetry */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Số đo tại Đầu dò (E, V)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Cường độ |E⃗|</div>
                <div className="text-base font-bold font-mono text-sky-700 mt-0.5">
                  {probeStats.Emag >= 1000
                    ? `${(probeStats.Emag / 1000).toFixed(2)} kV/m`
                    : `${probeStats.Emag.toFixed(1)} V/m`}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Điện thế V</div>
                <div className="text-base font-bold font-mono text-indigo-700 mt-0.5">
                  {Math.abs(probeStats.V) >= 1000
                    ? `${(probeStats.V / 1000).toFixed(2)} kV`
                    : `${probeStats.V.toFixed(1)} V`}
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-600 font-mono">
              E_x = {(probeStats.Ex / 1000).toFixed(2)} kV/m · E_y = {(probeStats.Ey / 1000).toFixed(2)} kV/m
            </div>
          </div>

          {mode === 'plates' ? (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Tham số tụ điện phẳng
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Hiệu điện thế U</span>
                  <span className="font-mono">{plateVoltage} V</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={500}
                  step={10}
                  value={plateVoltage}
                  onChange={(e) => setPlateVoltage(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Khoảng cách 2 bản d</span>
                  <span className="font-mono">{plateGapCm} cm</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={30}
                  step={1}
                  value={plateGapCm}
                  onChange={(e) => setPlateGapCm(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                Công thức điện trường đều: <span className="font-mono font-semibold">E = U / d = {(plateVoltage / (plateGapCm / 100)).toFixed(0)} V/m</span>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Danh sách điện tích điểm ({charges.length})
              </div>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {charges.map((c, idx) => (
                  <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        q{idx + 1} ({c.q > 0 ? '+' : ''}{c.q} μC)
                      </span>
                      <button
                        onClick={() => setCharges((prev) => prev.filter((item) => item.id !== c.id))}
                        className="text-slate-400 hover:text-rose-600"
                        title="Xóa điện tích"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="range"
                      min={-5}
                      max={5}
                      step={0.5}
                      value={c.q}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setCharges((prev) => prev.map((item) => (item.id === c.id ? { ...item, q: val } : item)));
                      }}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
