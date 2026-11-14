import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Plus, Trash2 } from 'lucide-react';
import { exportCSVExcel, exportWordDoc } from '../../utils/exportUtils';

interface DataRow {
  id: string;
  x: number;
  y: number;
}

interface SampleDataset {
  id: string;
  title: string;
  xLabel: string;
  yLabel: string;
  instrumentError: number;
  rows: { x: number; y: number }[];
}

const SAMPLE_DATASETS: SampleDataset[] = [
  {
    id: 'pendulum-g',
    title: 'Đo gia tốc rơi tự do g bằng con lắc đơn (T² theo l)',
    xLabel: 'Chiều dài l (m)',
    yLabel: 'Chu kỳ bình phương T² (s²)',
    instrumentError: 0.02,
    rows: [
      { x: 0.4, y: 1.61 },
      { x: 0.6, y: 2.41 },
      { x: 0.8, y: 3.22 },
      { x: 1.0, y: 4.03 },
      { x: 1.2, y: 4.82 },
    ],
  },
  {
    id: 'hooke-k',
    title: 'Định luật Hooke — Độ dãn lò xo Δl theo lực kéo F',
    xLabel: 'Độ dãn Δl (m)',
    yLabel: 'Lực đàn hồi F (N)',
    instrumentError: 0.05,
    rows: [
      { x: 0.02, y: 0.98 },
      { x: 0.04, y: 2.02 },
      { x: 0.06, y: 2.95 },
      { x: 0.08, y: 4.05 },
      { x: 0.1, y: 4.98 },
    ],
  },
  {
    id: 'ohm-r',
    title: 'Định luật Ohm — Đo điện trở R từ U và I',
    xLabel: 'Cường độ dòng I (A)',
    yLabel: 'Hiệu điện thế U (V)',
    instrumentError: 0.05,
    rows: [
      { x: 0.2, y: 2.05 },
      { x: 0.4, y: 3.95 },
      { x: 0.6, y: 6.08 },
      { x: 0.8, y: 7.98 },
      { x: 1.0, y: 10.05 },
    ],
  },
];

export const MeasurementLab: React.FC = () => {
  const [title, setTitle] = useState(SAMPLE_DATASETS[0].title);
  const [xLabel, setXLabel] = useState(SAMPLE_DATASETS[0].xLabel);
  const [yLabel, setYLabel] = useState(SAMPLE_DATASETS[0].yLabel);
  const [instrumentError, setInstrumentError] = useState(SAMPLE_DATASETS[0].instrumentError);
  const [rows, setRows] = useState<DataRow[]>(
    SAMPLE_DATASETS[0].rows.map((r, idx) => ({ id: `r-${idx}`, x: r.x, y: r.y }))
  );

  const stats = useMemo(() => {
    const n = rows.length;
    if (n === 0) {
      return {
        meanX: 0,
        meanY: 0,
        randomErrY: 0,
        totalErrY: instrumentError,
        relErrPercent: 0,
        slope: 0,
        intercept: 0,
        r2: 0,
      };
    }
    const meanX = rows.reduce((s, r) => s + r.x, 0) / n;
    const meanY = rows.reduce((s, r) => s + r.y, 0) / n;
    const randomErrY = rows.reduce((s, r) => s + Math.abs(r.y - meanY), 0) / n;
    const totalErrY = randomErrY + instrumentError;
    const relErrPercent = meanY !== 0 ? (totalErrY / Math.abs(meanY)) * 100 : 0;

    let num = 0;
    let denX = 0;
    let denY = 0;
    for (const r of rows) {
      const dx = r.x - meanX;
      const dy = r.y - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }
    const slope = denX > 1e-12 ? num / denX : 0;
    const intercept = meanY - slope * meanX;
    const r2 = denX > 1e-12 && denY > 1e-12 ? (num * num) / (denX * denY) : 1;

    return { meanX, meanY, randomErrY, totalErrY, relErrPercent, slope, intercept, r2 };
  }, [rows, instrumentError]);

  const loadSample = (s: SampleDataset) => {
    setTitle(s.title);
    setXLabel(s.xLabel);
    setYLabel(s.yLabel);
    setInstrumentError(s.instrumentError);
    setRows(s.rows.map((r, i) => ({ id: `s-${Date.now()}-${i}`, x: r.x, y: r.y })));
  };

  // SVG Scatter & Linear Fit Plot geometry
  const chartGeom = useMemo(() => {
    const padL = 54;
    const padR = 24;
    const padT = 22;
    const padB = 42;
    const w = 540;
    const h = 320;
    const xs = rows.map((r) => r.x);
    const ys = rows.map((r) => r.y);
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 1;
    const minY = ys.length ? Math.min(...ys) : 0;
    const maxY = ys.length ? Math.max(...ys) : 1;
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const x0 = minX - spanX * 0.12;
    const x1 = maxX + spanX * 0.12;
    const y0 = minY - spanY * 0.15;
    const y1 = maxY + spanY * 0.15;
    const toPxX = (x: number) => padL + ((x - x0) / (x1 - x0)) * (w - padL - padR);
    const toPxY = (y: number) => h - padB - ((y - y0) / (y1 - y0)) * (h - padT - padB);
    return { padL, padR, padT, padB, w, h, x0, x1, y0, y1, toPxX, toPxY };
  }, [rows]);

  const handleExportWord = () => {
    const tableRows = rows
      .map(
        (r, idx) =>
          `<tr><td>${idx + 1}</td><td>${r.x}</td><td>${r.y}</td><td>${(stats.slope * r.x + stats.intercept).toFixed(4)}</td></tr>`
      )
      .join('');
    exportWordDoc(
      `Báo cáo Xử lý số liệu: ${title}`,
      `
      <h2>1. Bảng số liệu thực nghiệm</h2>
      <table>
        <thead><tr><th>Lần đo</th><th>${xLabel}</th><th>${yLabel}</th><th>Giá trị hồi quy</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
      <h2>2. Kết quả xử lý sai số & Hồi quy tuyến tính</h2>
      <p><strong>Trung bình ȳ:</strong> ${stats.meanY.toFixed(4)} ± ${stats.totalErrY.toFixed(4)} (Sai số tỉ đối δ = ${stats.relErrPercent.toFixed(2)}%)</p>
      <p><strong>Phương trình đường chuẩn:</strong> y = ${stats.slope.toFixed(4)}·x + (${stats.intercept.toFixed(4)})</p>
      <p><strong>Hệ số tương quan R²:</strong> ${stats.r2.toFixed(5)}</p>
      `,
      'xu-ly-so-lieu-vat-ly.docx'
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-600 shrink-0" />
            Phòng Đo lường & Xử lý số liệu thực nghiệm
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Tính sai số ngẫu nhiên, sai số dụng cụ, sai số tỉ đối theo chuẩn GDPT 2018 và hồi quy tuyến tính y = ax + b.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() =>
              exportCSVExcel(
                ['STT', xLabel, yLabel],
                rows.map((r, i) => [i + 1, r.x, r.y]),
                'so-lieu-thuc-nghiem.csv'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel (CSV)
          </button>
          <button
            onClick={handleExportWord}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs sm:text-sm font-semibold hover:bg-sky-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Báo cáo Word
          </button>
        </div>
      </div>

      {/* Sample presets */}
      <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1">Bộ số liệu mẫu:</span>
        {SAMPLE_DATASETS.map((s) => (
          <button
            key={s.id}
            onClick={() => loadSample(s)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:border-sky-400 hover:text-sky-700 hover:bg-sky-50"
          >
            {s.title}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Editable data table */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Đại lượng trục X</label>
              <input
                value={xLabel}
                onChange={(e) => setXLabel(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Đại lượng trục Y</label>
              <input
                value={yLabel}
                onChange={(e) => setYLabel(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Sai số dụng cụ Δy_dc</label>
            <input
              type="number"
              step={0.01}
              value={instrumentError}
              onChange={(e) => setInstrumentError(Math.max(0, Number(e.target.value)))}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-2 text-left">#</th>
                  <th className="py-2 px-2 text-left">{xLabel}</th>
                  <th className="py-2 px-2 text-left">{yLabel}</th>
                  <th className="py-2 px-2 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => (
                  <tr key={r.id}>
                    <td className="py-1.5 px-2 font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        step="any"
                        value={r.x}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setRows((prev) => prev.map((it) => (it.id === r.id ? { ...it, x: v } : it)));
                        }}
                        className="w-full px-2 py-1 font-mono rounded border border-slate-200"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        step="any"
                        value={r.y}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setRows((prev) => prev.map((it) => (it.id === r.id ? { ...it, y: v } : it)));
                        }}
                        className="w-full px-2 py-1 font-mono rounded border border-slate-200"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <button
                        onClick={() => setRows((prev) => prev.filter((it) => it.id !== r.id))}
                        className="text-slate-400 hover:text-rose-600"
                        title="Xóa dòng"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            onClick={() => {
              const last = rows[rows.length - 1];
              setRows((prev) => [
                ...prev,
                {
                  id: `r-${Date.now()}`,
                  x: last ? Number((last.x + 0.2).toFixed(2)) : 1,
                  y: last ? Number((last.y + 0.8).toFixed(2)) : 1,
                },
              ]);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-sky-300 text-sky-700 text-xs font-semibold hover:bg-sky-50"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm lần đo mới
          </button>
        </div>

        {/* Graph + Statistical Summary */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold text-slate-900">Đồ thị thực nghiệm & Đường hồi quy tuyến tính</div>
              <div className="text-xs font-mono text-sky-700 font-semibold">
                y = {stats.slope.toFixed(3)}x {stats.intercept >= 0 ? '+' : '−'} {Math.abs(stats.intercept).toFixed(3)} · R² = {stats.r2.toFixed(4)}
              </div>
            </div>
            <svg viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`} className="w-full h-72 bg-slate-50 rounded-lg border border-slate-200">
              {/* Grid lines */}
              {[0.25, 0.5, 0.75].map((t) => {
                const gy = chartGeom.padT + t * (chartGeom.h - chartGeom.padT - chartGeom.padB);
                const gx = chartGeom.padL + t * (chartGeom.w - chartGeom.padL - chartGeom.padR);
                return (
                  <g key={t} stroke="#e2e8f0" strokeWidth="1">
                    <line x1={chartGeom.padL} y1={gy} x2={chartGeom.w - chartGeom.padR} y2={gy} />
                    <line x1={gx} y1={chartGeom.padT} x2={gx} y2={chartGeom.h - chartGeom.padB} />
                  </g>
                );
              })}

              {/* Axes */}
              <line
                x1={chartGeom.padL}
                y1={chartGeom.padT}
                x2={chartGeom.padL}
                y2={chartGeom.h - chartGeom.padB}
                stroke="#334155"
                strokeWidth="1.5"
              />
              <line
                x1={chartGeom.padL}
                y1={chartGeom.h - chartGeom.padB}
                x2={chartGeom.w - chartGeom.padR}
                y2={chartGeom.h - chartGeom.padB}
                stroke="#334155"
                strokeWidth="1.5"
              />

              {/* Regression line */}
              {rows.length >= 2 && (
                <line
                  x1={chartGeom.toPxX(chartGeom.x0)}
                  y1={chartGeom.toPxY(stats.slope * chartGeom.x0 + stats.intercept)}
                  x2={chartGeom.toPxX(chartGeom.x1)}
                  y2={chartGeom.toPxY(stats.slope * chartGeom.x1 + stats.intercept)}
                  stroke="#0284c7"
                  strokeWidth="2.2"
                />
              )}

              {/* Data points */}
              {rows.map((r) => (
                <circle
                  key={r.id}
                  cx={chartGeom.toPxX(r.x)}
                  cy={chartGeom.toPxY(r.y)}
                  r={5}
                  fill="#ef4444"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              ))}

              {/* Axis labels */}
              <text
                x={(chartGeom.padL + chartGeom.w - chartGeom.padR) / 2}
                y={chartGeom.h - 10}
                textAnchor="middle"
                fontSize="11"
                fill="#334155"
              >
                {xLabel}
              </text>
              <text
                x={16}
                y={(chartGeom.padT + chartGeom.h - chartGeom.padB) / 2}
                textAnchor="middle"
                fontSize="11"
                fill="#334155"
                transform={`rotate(-90 16 ${(chartGeom.padT + chartGeom.h - chartGeom.padB) / 2})`}
              >
                {yLabel}
              </text>
            </svg>
          </div>

          {/* Computed errors */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-500">Trung bình ȳ</div>
              <div className="text-base font-bold font-mono text-slate-900 mt-0.5">{stats.meanY.toFixed(3)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-500">Sai số ngẫu nhiên</div>
              <div className="text-base font-bold font-mono text-amber-700 mt-0.5">{stats.randomErrY.toFixed(3)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-500">Sai số tuyệt đối Δy</div>
              <div className="text-base font-bold font-mono text-rose-700 mt-0.5">±{stats.totalErrY.toFixed(3)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-500">Sai số tỉ đối δ</div>
              <div className="text-base font-bold font-mono text-sky-700 mt-0.5">{stats.relErrPercent.toFixed(2)}%</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
