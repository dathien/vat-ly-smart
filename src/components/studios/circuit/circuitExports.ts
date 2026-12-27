import * as XLSX from 'xlsx';
import {
  CircuitElement,
  CircuitSolveResult,
  formatViNumber,
  MeasurementTrial,
} from './types';
import { COMP_TYPE_LABELS } from './CircuitSymbols';

/**
 * Tạo chuỗi SVG sạch chỉ gồm sơ đồ mạch (tự cắt viewBox vừa khít, không lẫn toolbar/UI, không mất chữ).
 */
export function buildCleanCircuitSvgString(
  sourceSvg: SVGSVGElement | null,
  title: string
): string | null {
  if (!sourceSvg) return null;
  const exportLayer = sourceSvg.querySelector('[data-export-layer="circuit"]') as SVGGElement | null;
  if (!exportLayer) return null;

  const bbox = exportLayer.getBBox();
  const pad = 42;
  const headerH = 38;
  const footerH = 26;
  const vx = Math.floor(bbox.x - pad);
  const vy = Math.floor(bbox.y - pad - headerH);
  const vw = Math.max(320, Math.ceil(bbox.width + pad * 2));
  const vh = Math.max(220, Math.ceil(bbox.height + pad * 2 + headerH + footerH));

  const clonedLayer = exportLayer.cloneNode(true) as SVGGElement;
  const escapedTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="Be Vietnam Pro, system-ui, -apple-system, sans-serif">
  <rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#ffffff" />
  <text x="${vx + vw / 2}" y="${vy + 26}" text-anchor="middle" font-size="16" font-weight="700" fill="#0f172a">${escapedTitle}</text>
  ${clonedLayer.outerHTML}
  <text x="${vx + vw / 2}" y="${vy + vh - 10}" text-anchor="middle" font-size="10" fill="#64748b">PHYSICS LAB SMART 2026 — Copyright @ 2026 - Phát triển bởi Thầy Hồ Nguyễn Đa Thiện</text>
</svg>`;
}

export function exportCircuitSvg(sourceSvg: SVGSVGElement | null, title: string, filename = 'so_do_mach_dien.svg'): boolean {
  const svgStr = buildCleanCircuitSvgString(sourceSvg, title);
  if (!svgStr) return false;
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

export function exportCircuitPng(
  sourceSvg: SVGSVGElement | null,
  title: string,
  filename = 'so_do_mach_dien.png'
): Promise<boolean> {
  return new Promise((resolve) => {
    const svgStr = buildCleanCircuitSvgString(sourceSvg, title);
    if (!svgStr) {
      resolve(false);
      return;
    }
    const vbMatch = svgStr.match(/viewBox="[^"]+\s+(\d+)\s+(\d+)"/);
    const w = vbMatch ? Number(vbMatch[1]) : 960;
    const h = vbMatch ? Number(vbMatch[2]) : 540;
    const scale = 2;

    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(false);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      resolve(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}

/**
 * In / Xuất PDF qua hidden iframe (không dùng window.open để tương thích AI Studio iframe và tránh chặn popup).
 */
export function exportCircuitPdf(
  sourceSvg: SVGSVGElement | null,
  title: string,
  elements: CircuitElement[],
  sim: CircuitSolveResult,
  trials: MeasurementTrial[]
): boolean {
  const svgStr = buildCleanCircuitSvgString(sourceSvg, title);
  if (!svgStr) return false;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const compRows = elements
    .filter((e) => e.type !== 'wire')
    .map((el) => {
      const u = sim.elementVoltages[el.id] ?? 0;
      const i = Math.abs(sim.branchCurrents[el.id] ?? 0);
      const p = sim.elementPowers[el.id] ?? 0;
      const valTxt =
        el.type === 'battery'
          ? `${formatViNumber(el.value)} V`
          : el.type === 'resistor' || el.type === 'bulb'
          ? `${formatViNumber(el.value)} Ω`
          : el.type === 'rheostat'
          ? `${formatViNumber(el.value * (el.wiperPos ?? 0.5))} / ${formatViNumber(el.value)} Ω`
          : el.type === 'capacitor'
          ? `${formatViNumber(el.value, 0)} µF`
          : el.type === 'switch'
          ? el.value > 0
            ? 'Đóng'
            : 'Mở'
          : '—';
      return `<tr>
        <td>${esc(el.name)}</td>
        <td>${esc(COMP_TYPE_LABELS[el.type])}</td>
        <td style="text-align:right">${esc(valTxt)}</td>
        <td style="text-align:right">${formatViNumber(u, 2)}</td>
        <td style="text-align:right">${formatViNumber(i, 3)}</td>
        <td style="text-align:right">${formatViNumber(p, 2)}</td>
      </tr>`;
    })
    .join('');

  const trialRows = trials
    .map(
      (t) => `<tr>
        <td>${t.index}</td>
        <td>${esc(t.label)}</td>
        <td style="text-align:right">${formatViNumber(t.voltageV, 2)}</td>
        <td style="text-align:right">${formatViNumber(t.currentA, 3)}</td>
        <td style="text-align:right">${t.rEqOhm !== null ? formatViNumber(t.rEqOhm, 2) : '—'}</td>
        <td style="text-align:right">${formatViNumber(t.powerW, 2)}</td>
        <td>${esc(t.note)}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 14mm; }
    body { font-family: "Be Vietnam Pro", system-ui, sans-serif; color: #0f172a; margin: 0; }
    h1 { font-size: 18px; margin: 0 0 6px; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 12px; }
    .svg-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; margin-bottom: 14px; text-align: center; }
    .svg-box svg { max-width: 100%; max-height: 320px; height: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; }
    th { background: #f1f5f9; text-align: left; }
    .summary { display: flex; gap: 18px; font-size: 12px; margin: 8px 0 12px; }
    .footer { margin-top: 16px; font-size: 10px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <h1>${esc(title)}</h1>
  <div class="meta">Chế độ: ${sim.modelMode === 'ideal' ? 'Mạch điện lí tưởng' : 'Mạch điện thực tế'} · Xuất từ Xưởng mạch điện tương tác PHYSICS LAB SMART 2026</div>
  <div class="svg-box">${svgStr.replace(/^<\?xml[^>]+>\s*/, '')}</div>
  <div class="summary">
    <span><strong>R<sub>tđ</sub>:</strong> ${sim.rEquivalent !== null ? `${formatViNumber(sim.rEquivalent, 2)} Ω` : '—'}</span>
    <span><strong>I<sub>chính</sub>:</strong> ${sim.totalCurrent !== null ? `${formatViNumber(sim.totalCurrent, 3)} A` : '—'}</span>
    <span><strong>E / U:</strong> ${sim.sourceVoltage !== null ? `${formatViNumber(sim.sourceVoltage, 2)} V` : '—'}</span>
    <span><strong>P<sub>toàn mạch</sub>:</strong> ${sim.totalPower !== null ? `${formatViNumber(sim.totalPower, 2)} W` : '—'}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>Ký hiệu</th><th>Loại linh kiện</th><th style="text-align:right">Thông số</th>
        <th style="text-align:right">U (V)</th><th style="text-align:right">I (A)</th><th style="text-align:right">P (W)</th>
      </tr>
    </thead>
    <tbody>${compRows}</tbody>
  </table>
  ${
    trialRows
      ? `<h2 style="font-size:14px;margin:14px 0 6px;">Bảng số liệu đo thực hành</h2>
      <table>
        <thead><tr><th>Lần</th><th>Mô tả</th><th style="text-align:right">U (V)</th><th style="text-align:right">I (A)</th><th style="text-align:right">R_tđ (Ω)</th><th style="text-align:right">P (W)</th><th>Ghi chú</th></tr></thead>
        <tbody>${trialRows}</tbody>
      </table>`
      : ''
  }
  <div class="footer">Copyright @ 2026 - Phát triển bởi Thầy Hồ Nguyễn Đa Thiện</div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1500);
    }
  }, 250);
  return true;
}

export function exportCircuitExcel(
  title: string,
  elements: CircuitElement[],
  sim: CircuitSolveResult,
  trials: MeasurementTrial[],
  filename = 'so_lieu_mach_dien.xlsx'
): void {
  const wb = XLSX.utils.book_new();

  const elementRows = elements
    .filter((e) => e.type !== 'wire')
    .map((el) => ({
      'Ký hiệu': el.name,
      'Loại linh kiện': COMP_TYPE_LABELS[el.type],
      'Thông số gốc': el.type === 'switch' ? (el.value > 0 ? 'Đóng' : 'Mở') : el.value,
      'R hiệu dụng (Ω)': sim.effectiveResistances[el.id] !== undefined && Number.isFinite(sim.effectiveResistances[el.id])
        ? Number(sim.effectiveResistances[el.id].toFixed(4))
        : '',
      'Hiệu điện thế U (V)': Number((sim.elementVoltages[el.id] ?? 0).toFixed(4)),
      'Cường độ I (A)': Number(Math.abs(sim.branchCurrents[el.id] ?? 0).toFixed(4)),
      'Công suất P (W)': Number((sim.elementPowers[el.id] ?? 0).toFixed(4)),
    }));
  const ws1 = XLSX.utils.json_to_sheet(
    elementRows.length > 0
      ? elementRows
      : [{ 'Ký hiệu': title, 'Loại linh kiện': 'Trống', 'Thông số gốc': '', 'R hiệu dụng (Ω)': '', 'Hiệu điện thế U (V)': '', 'Cường độ I (A)': '', 'Công suất P (W)': '' }]
  );
  XLSX.utils.book_append_sheet(wb, ws1, 'Thông số linh kiện');

  const trialRows = trials.map((t) => ({
    'Lần đo': t.index,
    'Trạng thái': t.label,
    'Hiệu điện thế U (V)': Number(t.voltageV.toFixed(4)),
    'Cường độ I (A)': Number(t.currentA.toFixed(4)),
    'R tương đương (Ω)': t.rEqOhm !== null ? Number(t.rEqOhm.toFixed(4)) : '',
    'Công suất P (W)': Number(t.powerW.toFixed(4)),
    'Ghi chú': t.note,
    'Thời điểm': t.recordedAt,
  }));
  const ws2 = XLSX.utils.json_to_sheet(
    trialRows.length > 0
      ? trialRows
      : [{ 'Lần đo': '', 'Trạng thái': 'Chưa ghi lần đo nào', 'Hiệu điện thế U (V)': '', 'Cường độ I (A)': '', 'R tương đương (Ω)': '', 'Công suất P (W)': '', 'Ghi chú': '', 'Thời điểm': '' }]
  );
  XLSX.utils.book_append_sheet(wb, ws2, 'Bảng số liệu đo');

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
