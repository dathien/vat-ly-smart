import { ExamPaper, QuestionItem } from '../types/physics';
import { graphDataToSvgString } from '../components/common/PhysicsVisuals';
import { DocxExportMode, exportExamToDocx, exportRichContentToDocx } from './docxExport';
import { EXAM_TYPE_LABELS } from './examSync';
import { escapeHtml, renderLatexToHtml, renderRichContentToHtml } from './mathUtils';

export type { DocxExportMode };
export { exportExamToDocx };

export function exportCanvasPNG(canvas: HTMLCanvasElement | null, filename: string) {
  if (!canvas) return;
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportSVGFile(svgEl: SVGSVGElement | null, filename: string) {
  if (!svgEl) return;
  const serializer = new XMLSerializer();
  const source = '<?xml version="1.0" standalone="no"?>\r\n' + serializer.serializeToString(svgEl);
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportCSVExcel(headers: string[], rows: (string | number)[][], filename: string) {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports genuine Word (.docx) OOXML package with native Word Equation OMML (<m:oMath>).
 */
export function exportWordDoc(title: string, htmlBody: string, filename: string) {
  const cleanName = filename.replace(/\.doc$/i, '.docx');
  void exportRichContentToDocx(title, htmlBody, cleanName);
}

export function printWorksheet(title: string, htmlBody: string) {
  let container = document.getElementById('pls-print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'pls-print-container';
    container.className = 'hidden print:block p-8 bg-white text-slate-900';
    document.body.appendChild(container);
  }
  const renderedBody = renderRichContentToHtml(htmlBody);
  container.innerHTML = `
    <div style="font-family: 'Be Vietnam Pro', sans-serif;">
      <h1 style="font-size: 20px; font-weight: 700; text-align: center; margin-bottom: 4px;">${escapeHtml(title)}</h1>
      <p style="font-size: 12px; text-align: center; color: #475569; margin-bottom: 16px;">PHYSICS LAB SMART 2026 — Phòng thí nghiệm Vật lý thông minh</p>
      <div class="pls-rich-content">${renderedBody}</div>
      <div style="margin-top: 24px; padding-top: 8px; border-top: 1px solid #cbd5e1; text-align: center; font-size: 12px; color: #64748b;">
        Copyright @ 2026 - Phát triển bởi Thầy Hồ Nguyễn Đa Thiện
      </div>
    </div>
  `;
  window.print();
}

export function printExamA4(exam: ExamPaper, questions: QuestionItem[], showAnswers = false) {
  let container = document.getElementById('pls-print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'pls-print-container';
    container.className = 'hidden print:block bg-white text-slate-900';
    document.body.appendChild(container);
  }

  const examTypeText = exam.examType ? EXAM_TYPE_LABELS[exam.examType] : 'Đề kiểm tra';
  const questionsHtml = questions
    .map((q, idx) => {
      const score = exam.questionScores?.[q.id];
      const scoreText = score !== undefined ? ` (${score} điểm)` : '';
      const formulaHtml = q.formulaLatex
        ? `<div style="margin:6px 0;text-align:center;">${renderLatexToHtml(q.formulaLatex, true)}</div>`
        : '';
      const imgHtml = q.imageDataUrl
        ? `<div style="margin:8px 0;"><img src="${escapeHtml(q.imageDataUrl)}" alt="Hình minh họa" style="max-height:200px;border:1px solid #cbd5e1;border-radius:6px;" /></div>`
        : '';
      const circuitHtml = q.circuitSvg
        ? `<div style="margin:8px 0;">${q.circuitSvg}</div>`
        : '';
      const graphHtml =
        q.graphData && q.graphData.points.length >= 2
          ? `<div style="margin:8px 0;">${graphDataToSvgString(q.graphData)}</div>`
          : '';
      const tableHtml =
        q.tableData && q.tableData.headers.length > 0
          ? `<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:13px;">
              <thead><tr>${q.tableData.headers
                .map((h) => `<th style="border:1px solid #334155;padding:4px 8px;background:#f1f5f9;">${escapeHtml(h)}</th>`)
                .join('')}</tr></thead>
              <tbody>${q.tableData.rows
                .map(
                  (r) =>
                    `<tr>${r
                      .map((c) => `<td style="border:1px solid #334155;padding:4px 8px;">${escapeHtml(c)}</td>`)
                      .join('')}</tr>`
                )
                .join('')}</tbody>
            </table>`
          : '';

      let answersHtml = '';
      if (q.format === 'trac-nghiem' && q.options) {
        answersHtml = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 16px;margin-top:6px;font-size:15px;">
          ${q.options
            .map((opt, oi) => {
              const isRight = showAnswers && q.correctIndex === oi;
              return `<div style="${isRight ? 'font-weight:700;color:#15803d;text-decoration:underline;' : ''}"><strong>${String.fromCharCode(
                65 + oi
              )}.</strong> ${renderRichContentToHtml(opt)}</div>`;
            })
            .join('')}
        </div>`;
      } else if (q.format === 'dung-sai' && q.options) {
        answersHtml = `<div style="margin-top:6px;font-size:15px;">
          ${q.options
            .map((stmt, si) => {
              const clean = stmt.replace(/^[a-d]\)\s*/i, '');
              const ansTag = showAnswers
                ? ` <strong style="color:${q.trueFalseAnswers?.[si] ? '#15803d' : '#b91c1c'};">[${
                    q.trueFalseAnswers?.[si] ? 'Đúng' : 'Sai'
                  }]</strong>`
                : '';
              return `<div style="margin-bottom:3px;"><strong>${String.fromCharCode(
                97 + si
              )})</strong> ${renderRichContentToHtml(clean)}${ansTag}</div>`;
            })
            .join('')}
        </div>`;
      } else if (q.format === 'tra-loi-ngan') {
        answersHtml = showAnswers
          ? `<div style="margin-top:6px;font-size:14px;font-weight:700;color:#15803d;">Đáp án: ${escapeHtml(
              q.shortAnswer || '—'
            )} ${escapeHtml(q.shortUnit || '')}</div>`
          : `<div style="margin-top:6px;font-size:14px;color:#475569;">Trả lời ngắn: .......................................... ${escapeHtml(
              q.shortUnit || ''
            )}</div>`;
      }

      return `
        <div style="margin-bottom:14px;page-break-inside:avoid;">
          <div style="font-size:16px;line-height:1.55;">
            <strong>Câu ${idx + 1}${escapeHtml(scoreText)}:</strong> ${renderRichContentToHtml(q.prompt)}
          </div>
          ${formulaHtml}${imgHtml}${circuitHtml}${graphHtml}${tableHtml}${answersHtml}
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div style="font-family:'Be Vietnam Pro',sans-serif;color:#0f172a;padding:10px 14px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
        <div style="text-align:center;width:44%;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;">TRƯỜNG THPT — TỔ VẬT LÝ</div>
          <div style="font-size:12px;color:#475569;">PHYSICS LAB SMART 2026</div>
        </div>
        <div style="text-align:center;width:54%;">
          <div style="font-size:16px;font-weight:700;text-transform:uppercase;">${escapeHtml(exam.title)}</div>
          <div style="font-size:13px;margin-top:2px;">
            ${escapeHtml(exam.subject || 'Môn: Vật lý')} · Khối ${exam.grade} · ${escapeHtml(examTypeText)}
          </div>
          <div style="font-size:13px;">
            Thời gian làm bài: ${exam.durationMinutes} phút ${exam.examCode ? `· Mã đề: ${escapeHtml(exam.examCode)}` : ''}
          </div>
        </div>
      </div>
      <div style="font-size:14px;margin-bottom:16px;padding:6px 0;border-bottom:1px dashed #94a3b8;">
        Họ và tên học sinh: ........................................................................ Lớp: ................... Điểm: ...............
      </div>
      <div>${questionsHtml}</div>
      <div style="margin-top:24px;padding-top:8px;border-top:1px solid #cbd5e1;text-align:center;font-size:11px;color:#64748b;">
        Copyright @ 2026 - Phát triển bởi Thầy Hồ Nguyễn Đa Thiện
      </div>
    </div>
  `;

  window.print();
}
