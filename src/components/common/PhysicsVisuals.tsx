import React, { useState } from 'react';
import {
  CircuitBoard,
  Image as ImageIcon,
  LineChart,
  Plus,
  RotateCcw,
  Table,
  Trash2,
} from 'lucide-react';
import { QuestionGraphData, QuestionTableData } from '../../types/physics';
import { escapeHtml } from '../../utils/mathUtils';

// ==================== PURE SVG GENERATORS (REUSED IN RENDER & DOCX EXPORT) ====================

export function graphDataToSvgString(g: QuestionGraphData): string {
  const pts = g.points && g.points.length >= 2 ? g.points : [{ x: 0, y: 0 }, { x: 1, y: 1 }];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);

  const mapX = (x: number) => 56 + ((x - minX) / spanX) * 300;
  const mapY = (y: number) => 170 - ((y - minY) / spanY) * 125;

  const poly = pts.map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(' ');

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const gx = (56 + f * 300).toFixed(1);
      const gy = (170 - f * 125).toFixed(1);
      return `<line x1="${gx}" y1="40" x2="${gx}" y2="170" stroke="#e2e8f0" stroke-width="1"/><line x1="56" y1="${gy}" x2="356" y2="${gy}" stroke="#e2e8f0" stroke-width="1"/>`;
    })
    .join('');

  const circles = pts
    .map(
      (p) =>
        `<circle cx="${mapX(p.x).toFixed(1)}" cy="${mapY(p.y).toFixed(1)}" r="4" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="210" viewBox="0 0 400 210" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
    <rect x="0" y="0" width="400" height="210" fill="#ffffff"/>
    <text x="200" y="22" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#0f172a">${escapeHtml(
      g.title || 'Đồ thị Vật lý'
    )}</text>
    ${gridLines}
    <line x1="56" y1="36" x2="56" y2="170" stroke="#334155" stroke-width="1.8"/>
    <line x1="56" y1="170" x2="366" y2="170" stroke="#334155" stroke-width="1.8"/>
    <polygon points="56,30 52,39 60,39" fill="#334155"/>
    <polygon points="372,170 363,166 363,174" fill="#334155"/>
    <polyline points="${poly}" fill="none" stroke="#0284c7" stroke-width="2.6"/>
    ${circles}
    <text x="56" y="185" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#64748b">${minX}</text>
    <text x="356" y="185" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#64748b">${maxX}</text>
    <text x="46" y="173" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#64748b">${minY}</text>
    <text x="46" y="48" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#64748b">${maxY}</text>
    <text x="210" y="200" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#1e293b">${escapeHtml(
      g.xLabel || 'x'
    )}</text>
    <text x="16" y="105" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#1e293b" transform="rotate(-90 16 105)">${escapeHtml(
      g.yLabel || 'y'
    )}</text>
  </svg>`;
}

export type CircuitPresetId = 'ohm-closed' | 'series-r1-r2' | 'parallel-r1-r2' | 'rc-dc' | 'rlc-ac';

export function buildCircuitPresetSvg(
  preset: CircuitPresetId,
  labels: { e?: string; r?: string; r1?: string; r2?: string; c?: string; l?: string } = {}
): string {
  const E = escapeHtml(labels.e || 'E, r');
  const R1 = escapeHtml(labels.r1 || 'R₁');
  const R2 = escapeHtml(labels.r2 || 'R₂');
  const C = escapeHtml(labels.c || 'C');
  const L = escapeHtml(labels.l || 'L');

  if (preset === 'series-r1-r2') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="175" viewBox="0 0 380 175" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
      <rect width="380" height="175" fill="#ffffff"/>
      <text x="190" y="20" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">Mạch nối tiếp R₁ — R₂</text>
      <path d="M 60 50 L 120 50 M 180 50 L 220 50 M 280 50 L 320 50 L 320 135 L 210 135 M 170 135 L 60 135 L 60 50" fill="none" stroke="#0f172a" stroke-width="2"/>
      <rect x="120" y="39" width="60" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <text x="150" y="54" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R1}</text>
      <rect x="220" y="39" width="60" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <text x="250" y="54" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R2}</text>
      <line x1="184" y1="120" x2="184" y2="150" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="196" y1="127" x2="196" y2="143" stroke="#0f172a" stroke-width="4"/>
      <text x="190" y="164" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0369a1">${E}</text>
      <circle cx="90" cy="50" r="12" fill="#ffffff" stroke="#0284c7" stroke-width="2"/>
      <text x="90" y="54" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0284c7">A</text>
    </svg>`;
  }

  if (preset === 'parallel-r1-r2') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="190" viewBox="0 0 380 190" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
      <rect width="380" height="190" fill="#ffffff"/>
      <text x="190" y="18" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">Mạch song song R₁ // R₂</text>
      <path d="M 60 65 L 130 65 M 130 42 L 160 42 M 220 42 L 250 42 M 130 88 L 160 88 M 220 88 L 250 88 M 130 42 L 130 88 M 250 42 L 250 88 M 250 65 L 320 65 L 320 145 L 200 145 M 180 145 L 60 145 L 60 65" fill="none" stroke="#0f172a" stroke-width="2"/>
      <rect x="160" y="31" width="60" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <text x="190" y="46" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R1}</text>
      <rect x="160" y="77" width="60" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <text x="190" y="92" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R2}</text>
      <line x1="184" y1="130" x2="184" y2="160" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="196" y1="137" x2="196" y2="153" stroke="#0f172a" stroke-width="4"/>
      <text x="190" y="176" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0369a1">${E}</text>
    </svg>`;
  }

  if (preset === 'rc-dc') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="175" viewBox="0 0 380 175" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
      <rect width="380" height="175" fill="#ffffff"/>
      <text x="190" y="20" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">Mạch điện trở — Tụ điện (R - C)</text>
      <path d="M 60 50 L 125 50 M 185 50 L 245 50 M 257 50 L 320 50 L 320 135 L 200 135 M 180 135 L 60 135 L 60 50" fill="none" stroke="#0f172a" stroke-width="2"/>
      <rect x="125" y="39" width="60" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <text x="155" y="54" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R1}</text>
      <line x1="245" y1="35" x2="245" y2="65" stroke="#0f172a" stroke-width="3"/>
      <line x1="257" y1="35" x2="257" y2="65" stroke="#0f172a" stroke-width="3"/>
      <text x="251" y="82" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0369a1">${C}</text>
      <line x1="184" y1="120" x2="184" y2="150" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="196" y1="127" x2="196" y2="143" stroke="#0f172a" stroke-width="4"/>
      <text x="190" y="165" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0369a1">${E}</text>
    </svg>`;
  }

  if (preset === 'rlc-ac') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="175" viewBox="0 0 380 175" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
      <rect width="380" height="175" fill="#ffffff"/>
      <text x="190" y="20" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">Mạch xoay chiều R — L — C nối tiếp</text>
      <path d="M 50 55 L 95 55 M 145 55 L 175 55 M 235 55 L 270 55 M 282 55 L 330 55 L 330 135 L 208 135 M 172 135 L 50 135 L 50 55" fill="none" stroke="#0f172a" stroke-width="2"/>
      <rect x="95" y="44" width="50" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <text x="120" y="59" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R1}</text>
      <path d="M 175 55 Q 185 38 195 55 Q 205 38 215 55 Q 225 38 235 55" fill="none" stroke="#0f172a" stroke-width="2"/>
      <text x="205" y="78" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${L}</text>
      <line x1="270" y1="40" x2="270" y2="70" stroke="#0f172a" stroke-width="3"/>
      <line x1="282" y1="40" x2="282" y2="70" stroke="#0f172a" stroke-width="3"/>
      <text x="276" y="85" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${C}</text>
      <circle cx="190" cy="135" r="18" fill="#ffffff" stroke="#0284c7" stroke-width="2"/>
      <text x="190" y="140" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0284c7">~</text>
      <text x="190" y="166" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0369a1">u = U₀cos(ωt)</text>
    </svg>`;
  }

  // Default: ohm-closed
  return `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="175" viewBox="0 0 380 175" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
    <rect width="380" height="175" fill="#ffffff"/>
    <text x="190" y="20" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">Mạch kín (Định luật Ohm toàn mạch)</text>
    <path d="M 60 55 L 155 55 M 225 55 L 320 55 L 320 130 L 200 130 M 180 130 L 60 130 L 60 55" fill="none" stroke="#0f172a" stroke-width="2"/>
    <rect x="155" y="44" width="70" height="22" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    <text x="190" y="59" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0f172a">${R1}</text>
    <path d="M 135 55 L 135 95 L 245 95 L 245 55" fill="none" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="4 2"/>
    <circle cx="190" cy="95" r="12" fill="#ffffff" stroke="#0284c7" stroke-width="2"/>
    <text x="190" y="99" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0284c7">V</text>
    <circle cx="102" cy="55" r="12" fill="#ffffff" stroke="#0284c7" stroke-width="2"/>
    <text x="102" y="59" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0284c7">A</text>
    <line x1="184" y1="115" x2="184" y2="145" stroke="#0f172a" stroke-width="2.5"/>
    <line x1="196" y1="122" x2="196" y2="138" stroke="#0f172a" stroke-width="4"/>
    <text x="190" y="163" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0369a1">${E}</text>
  </svg>`;
}

// ==================== DISPLAY COMPONENTS ====================

export const PhysicsGraphSvg: React.FC<{ graphData: QuestionGraphData; className?: string }> = ({
  graphData,
  className = '',
}) => {
  const svgMarkup = graphDataToSvgString(graphData);
  return (
    <div
      className={`inline-block max-w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

export const PhysicsCircuitSvg: React.FC<{ svg: string; className?: string }> = ({
  svg,
  className = '',
}) => {
  if (!svg) return null;
  return (
    <div
      className={`inline-block max-w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

export const PhysicsTableView: React.FC<{ tableData: QuestionTableData; className?: string }> = ({
  tableData,
  className = '',
}) => {
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full max-w-2xl border-collapse border border-slate-400 text-[15px]">
        <thead className="bg-slate-100">
          <tr>
            {tableData.headers.map((h, i) => (
              <th key={i} className="border border-slate-400 px-3 py-2 text-left font-bold text-slate-900">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableData.rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => (
                <td key={ci} className="border border-slate-400 px-3 py-1.5 text-slate-800">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// ==================== INLINE VISUAL EDITORS (NO POPUPS) ====================

export const ImageAttachmentEditor: React.FC<{
  value?: string;
  onChange: (nextUrl: string) => void;
}> = ({ value = '', onChange }) => {
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange(reader.result);
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-semibold text-slate-800 flex items-center gap-1.5">
          <ImageIcon className="w-4 h-4 text-sky-600" /> Hình minh họa (tùy chọn)
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" /> Xóa hình
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Dán đường dẫn ảnh (https://...) hoặc tải tệp từ máy"
          className="flex-1 min-w-[180px] min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
        />
        <label className="min-h-[42px] px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 text-sm font-semibold cursor-pointer hover:bg-sky-100 inline-flex items-center">
          Tải ảnh lên
          <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </label>
      </div>

      {value && (
        <div className="pt-1">
          <img
            src={value}
            alt="Xem trước hình minh họa"
            className="max-h-48 rounded-lg border border-slate-300 bg-white"
          />
        </div>
      )}
    </div>
  );
};

export const CircuitDiagramEditor: React.FC<{
  value?: string;
  onChange: (nextSvg: string) => void;
}> = ({ value = '', onChange }) => {
  const [preset, setPreset] = useState<CircuitPresetId>('ohm-closed');
  const [labelE, setLabelE] = useState('E = 12 V, r = 2 Ω');
  const [labelR1, setLabelR1] = useState('R₁ = 4 Ω');
  const [labelR2, setLabelR2] = useState('R₂ = 6 Ω');
  const [labelC, setLabelC] = useState('C');
  const [labelL, setLabelL] = useState('L');

  const applyPreset = (p: CircuitPresetId) => {
    setPreset(p);
    onChange(
      buildCircuitPresetSvg(p, {
        e: labelE,
        r1: labelR1,
        r2: labelR2,
        c: labelC,
        l: labelL,
      })
    );
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-semibold text-slate-800 flex items-center gap-1.5">
          <CircuitBoard className="w-4 h-4 text-indigo-600" /> Sơ đồ mạch điện (tùy chọn)
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" /> Xóa sơ đồ
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['ohm-closed', 'Mạch kín E, r, R'],
            ['series-r1-r2', 'Nối tiếp R₁ - R₂'],
            ['parallel-r1-r2', 'Song song R₁ // R₂'],
            ['rc-dc', 'Mạch R - C'],
            ['rlc-ac', 'Xoay chiều R-L-C'],
          ] as [CircuitPresetId, string][]
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            onClick={() => applyPreset(id)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
              preset === id && value
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-indigo-50'
            }`}
          >
            {text}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <input
          value={labelE}
          onChange={(e) => setLabelE(e.target.value)}
          placeholder="Nguồn (VD: E = 12 V)"
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
        />
        <input
          value={labelR1}
          onChange={(e) => setLabelR1(e.target.value)}
          placeholder="Điện trở R₁"
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
        />
        <input
          value={labelR2}
          onChange={(e) => setLabelR2(e.target.value)}
          placeholder="Điện trở R₂"
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
        />
        <button
          type="button"
          onClick={() => applyPreset(preset)}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
        >
          Cập nhật sơ đồ
        </button>
      </div>

      {value && (
        <div className="pt-1 overflow-x-auto">
          <PhysicsCircuitSvg svg={value} />
        </div>
      )}
    </div>
  );
};

export const GraphDataEditor: React.FC<{
  value?: QuestionGraphData;
  onChange: (next?: QuestionGraphData) => void;
}> = ({ value, onChange }) => {
  const active = value || {
    title: '',
    xLabel: 't (s)',
    yLabel: 'x (cm)',
    points: [],
  };

  const pointsText = active.points.map((p) => `${p.x}:${p.y}`).join(', ');

  const update = (patch: Partial<QuestionGraphData>) => {
    const merged: QuestionGraphData = { ...active, ...patch };
    if (merged.points.length >= 2 || merged.title.trim()) {
      onChange(merged);
    } else {
      onChange(undefined);
    }
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-semibold text-slate-800 flex items-center gap-1.5">
          <LineChart className="w-4 h-4 text-emerald-600" /> Đồ thị số liệu Vật lý (tùy chọn)
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" /> Xóa đồ thị
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          value={active.title}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="Tiêu đề đồ thị"
          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
        />
        <input
          value={active.xLabel}
          onChange={(e) => update({ xLabel: e.target.value })}
          placeholder="Nhãn trục X"
          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
        />
        <input
          value={active.yLabel}
          onChange={(e) => update({ yLabel: e.target.value })}
          placeholder="Nhãn trục Y"
          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
        />
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <input
          value={pointsText}
          onChange={(e) => {
            const pts = e.target.value
              .split(',')
              .map((s) => s.trim().split(':').map(Number))
              .filter((p) => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
              .map(([x, y]) => ({ x, y }));
            update({ points: pts });
          }}
          placeholder="Các điểm x:y (VD: 0:0, 1:4, 2:8, 3:12)"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-sm"
        />
        <button
          type="button"
          onClick={() =>
            onChange({
              title: active.title || 'Đồ thị phụ thuộc v theo t',
              xLabel: active.xLabel || 't (s)',
              yLabel: active.yLabel || 'v (m/s)',
              points: [
                { x: 0, y: 0 },
                { x: 1, y: 4 },
                { x: 2, y: 8 },
                { x: 3, y: 12 },
              ],
            })
          }
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Nạp mẫu đồ thị
        </button>
      </div>

      {value && value.points.length >= 2 && (
        <div className="pt-1 overflow-x-auto">
          <PhysicsGraphSvg graphData={value} />
        </div>
      )}
    </div>
  );
};

export const TableDataEditor: React.FC<{
  value?: QuestionTableData;
  onChange: (next?: QuestionTableData) => void;
}> = ({ value, onChange }) => {
  const headersStr = value ? value.headers.join(' | ') : '';
  const rowsStr = value ? value.rows.map((r) => r.join(' | ')).join('\n') : '';

  const handleParse = (nextHeaders: string, nextRows: string) => {
    const headers = nextHeaders
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const rows = nextRows
      .split('\n')
      .map((line) => line.split('|').map((c) => c.trim()))
      .filter((cells) => cells.some(Boolean));
    if (headers.length === 0 && rows.length === 0) {
      onChange(undefined);
    } else {
      onChange({
        headers: headers.length > 0 ? headers : ['Cột 1', 'Cột 2'],
        rows: rows.length > 0 ? rows : [['...', '...']],
      });
    }
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-semibold text-slate-800 flex items-center gap-1.5">
          <Table className="w-4 h-4 text-amber-600" /> Bảng số liệu thí nghiệm (tùy chọn)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChange({
                headers: ['Lần đo', 'l (m)', 'T (s)'],
                rows: [
                  ['1', '0,50', '1,42'],
                  ['2', '0,80', '1,79'],
                ],
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo bảng mẫu
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa bảng
            </button>
          )}
        </div>
      </div>

      <input
        value={headersStr}
        onChange={(e) => handleParse(e.target.value, rowsStr)}
        placeholder="Tiêu đề cột cách nhau bằng | (VD: Lần đo | U (V) | I (A))"
        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
      />
      <textarea
        rows={2}
        value={rowsStr}
        onChange={(e) => handleParse(headersStr, e.target.value)}
        placeholder="Mỗi dòng 1 hàng dữ liệu cách nhau bằng | (VD: 1 | 6,0 | 1,0)"
        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
      />

      {value && value.headers.length > 0 && (
        <div className="pt-1">
          <PhysicsTableView tableData={value} />
        </div>
      )}
    </div>
  );
};
