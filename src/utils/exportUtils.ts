import { ExamPaper, QuestionItem } from '../types/physics';
import { graphDataToSvgString } from '../components/common/PhysicsVisuals';
import {
  DocxExportMode,
  exportExamSetDocxZip,
  exportExamToDocx,
  exportMasterAnswerKeyToDocx,
  exportMergedExamSetToDocx,
  exportRichContentToDocx,
} from './docxExport';
import { MasterAnswerKeyMatrix, sortExamsByCode, stripOptionPrefix } from './examShuffleEngine';
import { EXAM_TYPE_LABELS, resolveExamQuestions } from './examSync';
import { escapeHtml, renderLatexToHtml, renderRichContentToHtml } from './mathUtils';
import {
  exportExamSetPackageZip,
  exportExamToPdfFile,
  exportMasterAnswerKeyToPdfFile,
  exportMergedExamSetToPdfFile,
} from './pdfExport';
import { exportMasterAnswerKeyToXlsx } from './xlsxExport';

export type { DocxExportMode };
export {
  exportExamToDocx,
  exportMergedExamSetToDocx,
  exportMasterAnswerKeyToDocx,
  exportExamSetDocxZip,
  exportExamToPdfFile,
  exportMergedExamSetToPdfFile,
  exportMasterAnswerKeyToPdfFile,
  exportExamSetPackageZip,
  exportMasterAnswerKeyToXlsx,
};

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
    container.className = 'hidden print:block p-8 bg-white text-black';
    document.body.appendChild(container);
  }
  const renderedBody = renderRichContentToHtml(htmlBody);
  container.innerHTML = `
    <div style="font-family: 'Times New Roman', serif; font-size: 13pt; line-height: 1.15; color: #000000;">
      <h1 style="font-size: 14pt; font-weight: 700; text-align: center; margin-bottom: 10pt;">${escapeHtml(title)}</h1>
      <div class="pls-rich-content">${renderedBody}</div>
    </div>
  `;
  window.print();
}

function buildOfficialA4ExamHtml(
  exam: ExamPaper,
  questions: QuestionItem[],
  showAnswers = false
): string {
  const examTypeText = exam.examType ? EXAM_TYPE_LABELS[exam.examType] : 'ĐỀ KIỂM TRA';
  const hasMultipleFormats = new Set(questions.map((q) => q.format)).size > 1;
  let lastFormat = '';
  let partIdx = 0;

  const questionsHtml = questions
    .map((q, idx) => {
      let sectionBanner = '';
      if (q.format !== lastFormat) {
        lastFormat = q.format;
        partIdx = 0;
        const heading =
          q.format === 'trac-nghiem'
            ? 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.'
            : q.format === 'dung-sai'
            ? 'PHẦN II. Câu trắc nghiệm đúng sai.'
            : 'PHẦN III. Câu trắc nghiệm trả lời ngắn.';
        sectionBanner = `<div style="font-size:14pt;font-weight:700;margin:10pt 0 6pt 0;page-break-after:avoid;">${heading}</div>`;
      }
      partIdx++;
      const numLabel = hasMultipleFormats ? partIdx : idx + 1;
      const score = exam.questionScores?.[q.id];
      const scoreText = showAnswers && score !== undefined ? ` (${score} điểm)` : '';

      const formulaHtml = q.formulaLatex
        ? `<div style="margin:4pt 0;text-align:center;">${renderLatexToHtml(q.formulaLatex, true)}</div>`
        : '';
      const imgHtml = q.imageDataUrl
        ? `<div style="margin:6pt 0;text-align:center;"><img src="${escapeHtml(
            q.imageDataUrl
          )}" alt="Hình minh họa" style="max-height:180pt;" /></div>`
        : '';
      const circuitHtml = q.circuitSvg ? `<div style="margin:6pt 0;text-align:center;">${q.circuitSvg}</div>` : '';
      const graphHtml =
        q.graphData && q.graphData.points.length >= 2
          ? `<div style="margin:6pt 0;text-align:center;">${graphDataToSvgString(q.graphData)}</div>`
          : '';
      const tableHtml =
        q.tableData && q.tableData.headers.length > 0
          ? `<table style="width:100%;border-collapse:collapse;margin:6pt 0;font-size:12pt;">
              <thead><tr>${q.tableData.headers
                .map((h) => `<th style="border:1px solid #000;padding:3pt 6pt;background:#f8fafc;">${escapeHtml(h)}</th>`)
                .join('')}</tr></thead>
              <tbody>${q.tableData.rows
                .map(
                  (r) =>
                    `<tr>${r
                      .map((c) => `<td style="border:1px solid #000;padding:3pt 6pt;">${escapeHtml(c)}</td>`)
                      .join('')}</tr>`
                )
                .join('')}</tbody>
            </table>`
          : '';

      let answersHtml = '';
      if (q.format === 'trac-nghiem' && q.options) {
        answersHtml = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:3pt 14pt;margin-top:4pt;font-size:13pt;line-height:1.15;">
          ${q.options
            .map((opt, oi) => {
              const isRight = showAnswers && q.correctIndex === oi;
              const clean = stripOptionPrefix(opt, 'trac-nghiem');
              return `<div style="${isRight ? 'font-weight:700;text-decoration:underline;' : ''}"><strong>${String.fromCharCode(
                65 + oi
              )}.</strong> ${renderRichContentToHtml(clean)}</div>`;
            })
            .join('')}
        </div>`;
      } else if (q.format === 'dung-sai' && q.options) {
        answersHtml = `<div style="margin-top:4pt;font-size:13pt;line-height:1.15;">
          ${q.options
            .map((stmt, si) => {
              const clean = stripOptionPrefix(stmt, 'dung-sai');
              const ansTag = showAnswers
                ? ` <strong>[${q.trueFalseAnswers?.[si] ? 'Đúng' : 'Sai'}]</strong>`
                : '';
              return `<div style="margin-bottom:2pt;"><strong>${String.fromCharCode(
                97 + si
              )})</strong> ${renderRichContentToHtml(clean)}${ansTag}</div>`;
            })
            .join('')}
        </div>`;
      } else if (q.format === 'tra-loi-ngan') {
        answersHtml = showAnswers
          ? `<div style="margin-top:4pt;font-size:13pt;font-weight:700;">Đáp án: ${escapeHtml(
              q.shortAnswer || '—'
            )} ${escapeHtml(q.shortUnit || '')}</div>`
          : `<div style="margin-top:4pt;font-size:13pt;">Đáp số: ....................................... ${escapeHtml(
              q.shortUnit || ''
            )}</div>`;
      }

      return `
        ${sectionBanner}
        <div style="margin-bottom:9pt;break-inside:avoid;page-break-inside:avoid;">
          <div style="font-size:13pt;line-height:1.15;">
            <strong>Câu ${numLabel}${escapeHtml(scoreText)}:</strong> ${renderRichContentToHtml(q.prompt)}
          </div>
          ${formulaHtml}${imgHtml}${circuitHtml}${graphHtml}${tableHtml}${answersHtml}
        </div>
      `;
    })
    .join('');

  return `
    <div style="font-family:'Times New Roman',serif;font-size:13pt;line-height:1.15;color:#000000;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5pt solid #000000;padding-bottom:8pt;margin-bottom:10pt;">
        <div style="text-align:center;width:40%;">
          <div style="font-size:13pt;font-weight:700;text-transform:uppercase;">TRƯỜNG THPT</div>
          <div style="font-size:13pt;font-weight:700;text-transform:uppercase;">TỔ VẬT LÝ</div>
          ${
            exam.examCode?.trim()
              ? `<div style="display:inline-block;margin-top:4pt;padding:2pt 10pt;border:1pt solid #000;font-size:13pt;font-weight:700;">MÃ ĐỀ: ${escapeHtml(
                  exam.examCode.trim()
                )}</div>`
              : ''
          }
        </div>
        <div style="text-align:center;width:58%;">
          <div style="font-size:14pt;font-weight:700;text-transform:uppercase;">${escapeHtml(exam.title)}</div>
          <div style="font-size:13pt;font-weight:700;margin-top:2pt;">
            Môn: ${escapeHtml(exam.subject || 'Vật lý')} · Khối ${exam.grade}
          </div>
          <div style="font-size:13pt;font-style:italic;">
            ${escapeHtml(examTypeText)} · Thời gian làm bài: ${exam.durationMinutes} phút
          </div>
        </div>
      </div>
      <div style="font-size:13pt;margin-bottom:12pt;padding-bottom:6pt;border-bottom:0.75pt dashed #000;">
        Họ và tên học sinh: ..................................................................... Lớp: ................ SBD: ............
      </div>
      <div>${questionsHtml}</div>
      <div style="margin-top:14pt;text-align:center;font-size:13pt;font-weight:700;">---------- HẾT ----------</div>
    </div>
  `;
}

export function printExamA4(exam: ExamPaper, questions: QuestionItem[], showAnswers = false) {
  let container = document.getElementById('pls-print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'pls-print-container';
    container.className = 'hidden print:block bg-white text-black';
    document.body.appendChild(container);
  }
  container.innerHTML = buildOfficialA4ExamHtml(exam, questions, showAnswers);
  window.print();
}

export function printExamSetA4(variants: ExamPaper[], bank: QuestionItem[], showAnswers = false) {
  const sorted = sortExamsByCode(variants);
  let container = document.getElementById('pls-print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'pls-print-container';
    container.className = 'hidden print:block bg-white text-black';
    document.body.appendChild(container);
  }
  container.innerHTML = sorted
    .map((ex, idx) => {
      const qs = resolveExamQuestions(ex, bank);
      const breakStyle = idx > 0 ? 'page-break-before:always;break-before:page;' : '';
      return `<div style="${breakStyle}">${buildOfficialA4ExamHtml(ex, qs, showAnswers)}</div>`;
    })
    .join('');
  window.print();
}

export function printMasterAnswerKeyA4(matrix: MasterAnswerKeyMatrix) {
  let container = document.getElementById('pls-print-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'pls-print-container';
    container.className = 'hidden print:block bg-white text-black';
    document.body.appendChild(container);
  }
  const renderPart = (part: 'I' | 'II' | 'III', title: string) => {
    const subRows = matrix.rows.filter((r) => r.part === part);
    if (subRows.length === 0) return '';
    return `
      <div style="margin-top:12pt;">
        <div style="font-size:14pt;font-weight:700;margin-bottom:6pt;">${title}</div>
        <table style="width:100%;border-collapse:collapse;font-size:12pt;">
          <thead>
            <tr>
              <th style="border:1px solid #000;padding:4pt 6pt;background:#f1f5f9;">Câu</th>
              ${matrix.codes
                .map((c) => `<th style="border:1px solid #000;padding:4pt 6pt;background:#f1f5f9;">Mã ${escapeHtml(c)}</th>`)
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${subRows
              .map(
                (r) => `
              <tr>
                <td style="border:1px solid #000;padding:3pt 6pt;text-align:center;font-weight:700;">Câu ${r.partQuestionNum}</td>
                ${matrix.codes
                  .map(
                    (c) =>
                      `<td style="border:1px solid #000;padding:3pt 6pt;text-align:center;">${escapeHtml(
                        r.answersByCode[c] || '—'
                      )}</td>`
                  )
                  .join('')}
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  };

  container.innerHTML = `
    <div style="font-family:'Times New Roman',serif;font-size:13pt;line-height:1.15;color:#000;">
      <div style="font-size:14pt;font-weight:700;text-align:center;text-transform:uppercase;">BẢNG ĐÁP ÁN TỔNG HỢP NHIỀU MÃ ĐỀ</div>
      <div style="font-size:13pt;font-weight:700;text-align:center;margin-top:4pt;">${escapeHtml(matrix.title)}</div>
      ${renderPart('I', 'PHẦN I. TRẮC NGHIỆM NHIỀU LỰA CHỌN')}
      ${renderPart('II', 'PHẦN II. TRẮC NGHIỆM ĐÚNG / SAI')}
      ${renderPart('III', 'PHẦN III. TRẢ LỜI NGẮN')}
    </div>
  `;
  window.print();
}
