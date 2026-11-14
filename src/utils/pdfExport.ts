import JSZip from 'jszip';
import { ExamPaper, ExamSet, QuestionItem } from '../types/physics';
import { graphDataToSvgString } from '../components/common/PhysicsVisuals';
import {
  MasterAnswerKeyMatrix,
  buildMasterAnswerKeyMatrix,
  sortExamsByCode,
  stripOptionPrefix,
} from './examShuffleEngine';
import { EXAM_TYPE_LABELS, resolveExamQuestions } from './examSync';
import { decodeAttr, unescapeBasicHtml } from './mathUtils';
import { buildExamDocxBlob } from './docxExport';
import {
  buildMasterAnswerKeyXlsxBlob,
  buildOfficialExamFilename,
  triggerBinaryDownload,
} from './xlsxExport';

const A4_PT_W = 595.28;
const A4_PT_H = 841.89;

// 150 DPI pixel dimensions for crisp A4 portrait canvas pages
const PAGE_PX_W = 1240;
const PAGE_PX_H = 1754;
const MARGIN_TOP_PX = 118; // ~20mm
const MARGIN_BOTTOM_PX = 118; // ~20mm
const MARGIN_LEFT_PX = 148; // ~25mm
const MARGIN_RIGHT_PX = 118; // ~20mm
const CONTENT_W_PX = PAGE_PX_W - MARGIN_LEFT_PX - MARGIN_RIGHT_PX;

const FONT_FAMILY = '"Times New Roman", "Liberation Serif", Georgia, serif';

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ', s: 'ₛ', t: 'ₜ',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ',
};

function toScriptUnicode(text: string, map: Record<string, string>, fallbackPrefix: string): string {
  const chars = text.split('');
  if (chars.every((c) => map[c])) {
    return chars.map((c) => map[c]).join('');
  }
  return `${fallbackPrefix}${text}`;
}

export function latexToPlainUnicode(tex: string): string {
  let s = (tex || '').trim();
  s = s.replace(/\\overrightarrow\{([^}]+)\}/g, '$1⃗');
  s = s.replace(/\\vec\{([^}]+)\}/g, '$1⃗');
  s = s.replace(/\\overline\{([^}]+)\}/g, '$1̄');
  s = s.replace(/\\hat\{([^}]+)\}/g, '$1̂');
  s = s.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)');
  s = s.replace(/\\sqrt\{([^}]+)\}/g, '√($1)');
  s = s.replace(/\\text\{([^}]+)\}/g, '$1');
  s = s.replace(/\\mathrm\{([^}]+)\}/g, '$1');
  s = s.replace(/\\left|\\right/g, '');

  const symMap: [RegExp, string][] = [
    [/\\alpha/g, 'α'], [/\\beta/g, 'β'], [/\\gamma/g, 'γ'], [/\\Delta/g, 'Δ'], [/\\delta/g, 'δ'],
    [/\\theta/g, 'θ'], [/\\lambda/g, 'λ'], [/\\mu/g, 'μ'], [/\\pi/g, 'π'], [/\\rho/g, 'ρ'],
    [/\\sigma/g, 'σ'], [/\\varphi/g, 'φ'], [/\\phi/g, 'φ'], [/\\omega/g, 'ω'], [/\\Omega/g, 'Ω'],
    [/\\varepsilon/g, 'ε'], [/\\Phi/g, 'Φ'], [/\\infty/g, '∞'], [/\\cdot/g, '·'], [/\\times/g, '×'],
    [/\\div/g, '÷'], [/\\pm/g, '±'], [/\\approx/g, '≈'], [/\\le/g, '≤'], [/\\ge/g, '≥'],
    [/\\neq/g, '≠'], [/\\circ/g, '°'], [/\\rightarrow|\\to/g, '→'], [/\\Rightarrow/g, '⇒'],
  ];
  for (const [re, rep] of symMap) s = s.replace(re, rep);

  s = s.replace(/_\{([^}]+)\}/g, (_m, g) => toScriptUnicode(g, SUBSCRIPT_MAP, '_'));
  s = s.replace(/_([a-zA-Z0-9])/g, (_m, g) => toScriptUnicode(g, SUBSCRIPT_MAP, '_'));
  s = s.replace(/\^\{([^}]+)\}/g, (_m, g) => toScriptUnicode(g, SUPERSCRIPT_MAP, '^'));
  s = s.replace(/\^([a-zA-Z0-9+\-])/g, (_m, g) => toScriptUnicode(g, SUPERSCRIPT_MAP, '^'));
  s = s.replace(/[{}]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

export function richTextToPlainUnicode(rawInput: string): string {
  if (!rawInput) return '';
  let text = rawInput.replace(
    /<span[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
    (_m, encodedTex) => `$${decodeAttr(encodedTex)}$`
  );
  text = text
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<img[^>]*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"');

  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, t) => latexToPlainUnicode(unescapeBasicHtml(t)));
  text = text.replace(/\$([^$\n]+?)\$/g, (_m, t) => latexToPlainUnicode(unescapeBasicHtml(t)));
  return text.replace(/[ \t]+\n/g, '\n').trim();
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const trimmed = (src || '').trim();
  if (!trimmed) return null;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      let revokeUrl: string | null = null;
      img.onload = () => {
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
        resolve(img);
      };
      img.onerror = () => {
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
        resolve(null);
      };
      if (trimmed.startsWith('<svg')) {
        const blob = new Blob([trimmed], { type: 'image/svg+xml;charset=utf-8' });
        revokeUrl = URL.createObjectURL(blob);
        img.src = revokeUrl;
      } else {
        img.src = trimmed;
      }
    } catch {
      resolve(null);
    }
  });
}

// ==================== PURE-JS PDF 1.4 WRITER ====================

interface PdfJpegPage {
  jpegBytes: Uint8Array;
  pxW: number;
  pxH: number;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function encodeAscii(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function stripAccentsForFallbackPdf(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7e]/g, ' ');
}

function escapePdfLiteralString(str: string): string {
  return stripAccentsForFallbackPdf(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildPdfFromJpegPages(pages: PdfJpegPage[]): Blob {
  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   pageObj = 3 + i*3
  //   imgObj  = 4 + i*3
  //   contObj = 5 + i*3
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    cursor += arr.length;
  };
  const pushText = (s: string) => pushBytes(encodeAscii(s));

  pushText('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const pageIds = pages.map((_, i) => 3 + i * 3);

  // 1: Catalog
  offsets[1] = cursor;
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = cursor;
  pushText(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${
      pages.length
    } >>\nendobj\n`
  );

  pages.forEach((p, i) => {
    const pageId = 3 + i * 3;
    const imgId = 4 + i * 3;
    const contId = 5 + i * 3;

    offsets[pageId] = cursor;
    pushText(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_PT_W} ${A4_PT_H}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contId} 0 R >>\nendobj\n`
    );

    offsets[imgId] = cursor;
    pushText(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushText('\nendstream\nendobj\n');

    const streamStr = `q\n${A4_PT_W} 0 0 ${A4_PT_H} 0 0 cm\n/Im${i} Do\nQ\n`;
    offsets[contId] = cursor;
    pushText(
      `${contId} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`
    );
  });

  const xrefStart = cursor;
  const maxId = 2 + pages.length * 3;
  pushText(`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= maxId; id++) {
    pushText(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushText(`trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const merged = concatUint8Arrays(chunks);
  return new Blob([merged.buffer as ArrayBuffer], { type: 'application/pdf' });
}

function buildTextFallbackPdf(pagesLines: string[][]): Blob {
  const safePages = pagesLines.length > 0 ? pagesLines : [['De kiem tra Vat ly']];
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushText = (s: string) => {
    const arr = encodeAscii(s);
    chunks.push(arr);
    cursor += arr.length;
  };

  pushText('%PDF-1.4\n');
  const pageIds = safePages.map((_, i) => 4 + i * 2);

  offsets[1] = cursor;
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = cursor;
  pushText(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${
      safePages.length
    } >>\nendobj\n`
  );

  offsets[3] = cursor;
  pushText('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj\n');

  safePages.forEach((lines, idx) => {
    const pageId = 4 + idx * 2;
    const contId = 5 + idx * 2;
    offsets[pageId] = cursor;
    pushText(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_PT_W} ${A4_PT_H}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contId} 0 R >>\nendobj\n`
    );

    const ops: string[] = ['BT', '/F1 12 Tf', '70 780 Td', '15 TL'];
    lines.slice(0, 44).forEach((ln, li) => {
      const lit = escapePdfLiteralString(ln);
      if (li === 0) ops.push(`(${lit}) Tj`);
      else ops.push(`T* (${lit}) Tj`);
    });
    ops.push('ET');
    const streamStr = ops.join('\n');
    offsets[contId] = cursor;
    pushText(`${contId} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`);
  });

  const xrefStart = cursor;
  const maxId = 3 + safePages.length * 2;
  pushText(`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= maxId; id++) {
    pushText(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushText(`trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  return new Blob([concatUint8Arrays(chunks).buffer as ArrayBuffer], { type: 'application/pdf' });
}

// ==================== CANVAS A4 LAYOUT ENGINE ====================

class CanvasA4Document {
  pages: PdfJpegPage[] = [];
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  y: number = MARGIN_TOP_PX;
  hasContentOnCurrentPage = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = PAGE_PX_W;
    this.canvas.height = PAGE_PX_H;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
    this.resetPage();
  }

  private resetPage() {
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, PAGE_PX_W, PAGE_PX_H);
    this.ctx.fillStyle = '#000000';
    this.y = MARGIN_TOP_PX;
    this.hasContentOnCurrentPage = false;
  }

  flushPage(startNew = true) {
    if (!this.hasContentOnCurrentPage) return;
    const dataUrl = this.canvas.toDataURL('image/jpeg', 0.9);
    const b64 = dataUrl.split(',')[1] || '';
    this.pages.push({
      jpegBytes: base64ToUint8Array(b64),
      pxW: PAGE_PX_W,
      pxH: PAGE_PX_H,
    });
    if (startNew) {
      this.resetPage();
    } else {
      this.hasContentOnCurrentPage = false;
    }
  }

  startNewPageIfHasContent() {
    if (this.hasContentOnCurrentPage) {
      this.flushPage(true);
    }
  }

  ensureSpace(neededPx: number) {
    if (this.y + neededPx > PAGE_PX_H - MARGIN_BOTTOM_PX) {
      this.flushPage(true);
    }
  }

  wrapText(text: string, maxWidth: number, fontSpec: string): string[] {
    this.ctx.font = fontSpec;
    const paragraphs = (text || '').split('\n');
    const lines: string[] = [];
    paragraphs.forEach((para) => {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push('');
        return;
      }
      let line = words[0];
      for (let i = 1; i < words.length; i++) {
        const cand = `${line} ${words[i]}`;
        if (this.ctx.measureText(cand).width <= maxWidth) {
          line = cand;
        } else {
          lines.push(line);
          line = words[i];
        }
      }
      lines.push(line);
    });
    return lines;
  }

  drawParagraph(
    text: string,
    opts?: {
      fontSizePx?: number;
      bold?: boolean;
      italic?: boolean;
      align?: 'left' | 'center' | 'right';
      color?: string;
      indentPx?: number;
      spaceAfterPx?: number;
      lineHeightMult?: number;
    }
  ) {
    const fontSize = opts?.fontSizePx ?? 27; // 13pt at 150dpi
    const lineHeight = Math.round(fontSize * (opts?.lineHeightMult ?? 1.25));
    const indent = opts?.indentPx ?? 0;
    const fontSpec = `${opts?.italic ? 'italic ' : ''}${opts?.bold ? 'bold ' : ''}${fontSize}px ${FONT_FAMILY}`;
    const lines = this.wrapText(text, CONTENT_W_PX - indent, fontSpec);

    this.ctx.font = fontSpec;
    this.ctx.fillStyle = opts?.color || '#000000';

    lines.forEach((ln) => {
      this.ensureSpace(lineHeight + 4);
      let x = MARGIN_LEFT_PX + indent;
      if (opts?.align === 'center') {
        const w = this.ctx.measureText(ln).width;
        x = MARGIN_LEFT_PX + Math.max(0, (CONTENT_W_PX - w) / 2);
      } else if (opts?.align === 'right') {
        const w = this.ctx.measureText(ln).width;
        x = PAGE_PX_W - MARGIN_RIGHT_PX - w;
      }
      this.ctx.fillText(ln, x, this.y + fontSize);
      this.y += lineHeight;
      this.hasContentOnCurrentPage = true;
    });

    this.y += opts?.spaceAfterPx ?? 8;
  }

  drawTwoColumnHeader(
    leftLines: { text: string; bold?: boolean; fontSizePx?: number }[],
    rightLines: { text: string; bold?: boolean; italic?: boolean; fontSizePx?: number }[]
  ) {
    this.ensureSpace(150);
    const startY = this.y;
    const leftW = Math.floor(CONTENT_W_PX * 0.4);
    const rightW = CONTENT_W_PX - leftW - 24;
    const leftX = MARGIN_LEFT_PX;
    const rightX = MARGIN_LEFT_PX + leftW + 24;

    let ly = startY;
    leftLines.forEach((item) => {
      const sz = item.fontSizePx ?? 26;
      const font = `${item.bold ? 'bold ' : ''}${sz}px ${FONT_FAMILY}`;
      this.ctx.font = font;
      this.ctx.fillStyle = '#000000';
      const w = this.ctx.measureText(item.text).width;
      this.ctx.fillText(item.text, leftX + Math.max(0, (leftW - w) / 2), ly + sz);
      ly += Math.round(sz * 1.3);
    });

    let ry = startY;
    rightLines.forEach((item) => {
      const sz = item.fontSizePx ?? 27;
      const font = `${item.italic ? 'italic ' : ''}${item.bold ? 'bold ' : ''}${sz}px ${FONT_FAMILY}`;
      const wrapped = this.wrapText(item.text, rightW, font);
      this.ctx.font = font;
      this.ctx.fillStyle = '#000000';
      wrapped.forEach((ln) => {
        const w = this.ctx.measureText(ln).width;
        this.ctx.fillText(ln, rightX + Math.max(0, (rightW - w) / 2), ry + sz);
        ry += Math.round(sz * 1.28);
      });
    });

    this.y = Math.max(ly, ry) + 12;
    this.ctx.strokeStyle = '#000000';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(MARGIN_LEFT_PX, this.y);
    this.ctx.lineTo(PAGE_PX_W - MARGIN_RIGHT_PX, this.y);
    this.ctx.stroke();
    this.y += 20;
    this.hasContentOnCurrentPage = true;
  }

  drawImageFitted(img: HTMLImageElement, maxHeightPx = 300) {
    const natW = img.naturalWidth || 440;
    const natH = img.naturalHeight || 220;
    const scale = Math.min(1, CONTENT_W_PX / natW, maxHeightPx / natH);
    const drawW = Math.round(natW * scale);
    const drawH = Math.round(natH * scale);
    this.ensureSpace(drawH + 16);
    const x = MARGIN_LEFT_PX + Math.max(0, (CONTENT_W_PX - drawW) / 2);
    this.ctx.drawImage(img, x, this.y, drawW, drawH);
    this.y += drawH + 14;
    this.hasContentOnCurrentPage = true;
  }

  drawTable(headers: string[], rows: string[][]) {
    const colCount = Math.max(1, headers.length);
    const colW = Math.floor(CONTENT_W_PX / colCount);
    const fontSize = 23;
    const rowH = 38;

    const drawRow = (cells: string[], isHeader: boolean) => {
      this.ensureSpace(rowH + 4);
      if (isHeader) {
        this.ctx.fillStyle = '#f1f5f9';
        this.ctx.fillRect(MARGIN_LEFT_PX, this.y, colW * colCount, rowH);
      }
      this.ctx.strokeStyle = '#334155';
      this.ctx.lineWidth = 1.2;
      this.ctx.font = `${isHeader ? 'bold ' : ''}${fontSize}px ${FONT_FAMILY}`;
      this.ctx.fillStyle = '#000000';

      cells.forEach((cell, ci) => {
        const cx = MARGIN_LEFT_PX + ci * colW;
        this.ctx.strokeRect(cx, this.y, colW, rowH);
        const clipped = cell.length > 26 ? `${cell.slice(0, 24)}…` : cell;
        this.ctx.fillText(clipped, cx + 8, this.y + fontSize + 4);
      });
      this.y += rowH;
      this.hasContentOnCurrentPage = true;
    };

    drawRow(headers, true);
    rows.forEach((r) => drawRow(r, false));
    this.y += 14;
  }

  finalize(): Blob {
    this.flushPage(false);
    if (this.pages.length === 0) {
      this.drawParagraph('Đề kiểm tra Vật lý');
      this.flushPage(false);
    }
    return buildPdfFromJpegPages(this.pages);
  }
}

async function renderSingleExamToCanvasDoc(
  doc: CanvasA4Document,
  exam: ExamPaper,
  questions: QuestionItem[],
  includeAnswers: boolean
) {
  const examTypeText = exam.examType ? EXAM_TYPE_LABELS[exam.examType] : 'ĐỀ KIỂM TRA VẬT LÝ';
  const semesterText = exam.semester ? ` · Học kỳ: ${exam.semester}` : '';
  const codeText = exam.examCode?.trim() ? `MÃ ĐỀ: ${exam.examCode.trim()}` : 'ĐỀ CHÍNH THỨC';

  doc.drawTwoColumnHeader(
    [
      { text: 'TRƯỜNG THPT', bold: true, fontSizePx: 26 },
      { text: 'TỔ VẬT LÝ', bold: true, fontSizePx: 26 },
      { text: codeText, bold: true, fontSizePx: 27 },
    ],
    [
      { text: exam.title.toUpperCase(), bold: true, fontSizePx: 29 }, // 14pt bold
      {
        text: `Môn: ${exam.subject || 'Vật lý'} — Khối ${exam.grade}${semesterText}`,
        bold: true,
        fontSizePx: 26,
      },
      {
        text: `${examTypeText} · Thời gian làm bài: ${exam.durationMinutes} phút`,
        italic: true,
        fontSizePx: 25,
      },
    ]
  );

  doc.drawParagraph(
    'Họ và tên học sinh: .....................................................................   Lớp: ...............   SBD: .............',
    { fontSizePx: 26, spaceAfterPx: 14 }
  );

  const hasMultipleFormats = new Set(questions.map((q) => q.format)).size > 1;
  let lastFormat = '';
  let partIdx = 0;

  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    if (q.format !== lastFormat) {
      lastFormat = q.format;
      partIdx = 0;
      const heading =
        q.format === 'trac-nghiem'
          ? 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.'
          : q.format === 'dung-sai'
          ? 'PHẦN II. Câu trắc nghiệm đúng sai.'
          : 'PHẦN III. Câu trắc nghiệm trả lời ngắn.';
      doc.drawParagraph(heading, { fontSizePx: 29, bold: true, spaceAfterPx: 10 });
    }
    partIdx++;
    const numLabel = hasMultipleFormats ? partIdx : idx + 1;
    const promptPlain = richTextToPlainUnicode(q.prompt);
    doc.drawParagraph(`Câu ${numLabel}: ${promptPlain}`, {
      fontSizePx: 27, // 13pt
      spaceAfterPx: 6,
    });

    if (q.formulaLatex?.trim()) {
      doc.drawParagraph(latexToPlainUnicode(q.formulaLatex), {
        fontSizePx: 27,
        align: 'center',
        spaceAfterPx: 8,
      });
    }

    if (q.imageDataUrl) {
      const img = await loadImageElement(q.imageDataUrl);
      if (img) doc.drawImageFitted(img, 240);
    }
    if (q.circuitSvg) {
      const img = await loadImageElement(q.circuitSvg);
      if (img) doc.drawImageFitted(img, 220);
    }
    if (q.graphData && q.graphData.points.length >= 2) {
      const img = await loadImageElement(graphDataToSvgString(q.graphData));
      if (img) doc.drawImageFitted(img, 220);
    }

    if (q.format === 'trac-nghiem' && q.options) {
      q.options.forEach((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        const isRight = includeAnswers && q.correctIndex === oi;
        const text = `${letter}. ${richTextToPlainUnicode(stripOptionPrefix(opt, 'trac-nghiem'))}${
          isRight ? '  [ĐÚNG]' : ''
        }`;
        doc.drawParagraph(text, {
          fontSizePx: 27,
          bold: isRight,
          color: isRight ? '#15803d' : '#000000',
          indentPx: 24,
          spaceAfterPx: 4,
        });
      });
    } else if (q.format === 'dung-sai' && q.options) {
      q.options.forEach((stmt, si) => {
        const letter = String.fromCharCode(97 + si);
        const clean = richTextToPlainUnicode(stripOptionPrefix(stmt, 'dung-sai'));
        const tag = includeAnswers ? ` [${q.trueFalseAnswers?.[si] ? 'ĐÚNG' : 'SAI'}]` : '';
        doc.drawParagraph(`${letter}) ${clean}${tag}`, {
          fontSizePx: 27,
          indentPx: 24,
          spaceAfterPx: 4,
        });
      });
    } else if (q.format === 'tra-loi-ngan') {
      if (includeAnswers) {
        doc.drawParagraph(
          `Đáp án chuẩn: ${q.shortAnswer || '—'}${q.shortUnit ? ` ${q.shortUnit}` : ''}`,
          { fontSizePx: 27, bold: true, color: '#15803d', indentPx: 24, spaceAfterPx: 8 }
        );
      } else {
        doc.drawParagraph(
          `Đáp số: ..............................${q.shortUnit ? ` (${q.shortUnit})` : ''}`,
          { fontSizePx: 27, italic: true, indentPx: 24, spaceAfterPx: 8 }
        );
      }
    }
    doc.y += 4;
  }

  doc.drawParagraph('---------- HẾT ----------', {
    fontSizePx: 27,
    bold: true,
    align: 'center',
    spaceAfterPx: 14,
  });
}

function buildExamFallbackLines(
  exam: ExamPaper,
  questions: QuestionItem[],
  includeAnswers: boolean
): string[][] {
  const allLines: string[] = [
    `${exam.title}`,
    `Mon: ${exam.subject || 'Vat ly'} - Khoi ${exam.grade} - Ma de: ${exam.examCode || 'Chinh thuc'} - Thoi gian: ${exam.durationMinutes} phut`,
    '------------------------------------------------------------------------',
  ];
  questions.forEach((q, idx) => {
    allLines.push(`Cau ${idx + 1}: ${richTextToPlainUnicode(q.prompt)}`);
    if (q.format === 'trac-nghiem' && q.options) {
      q.options.forEach((o, oi) => {
        const right = includeAnswers && q.correctIndex === oi ? ' [DUNG]' : '';
        allLines.push(`   ${String.fromCharCode(65 + oi)}. ${richTextToPlainUnicode(stripOptionPrefix(o, 'trac-nghiem'))}${right}`);
      });
    } else if (q.format === 'dung-sai' && q.options) {
      q.options.forEach((s, si) => {
        const tag = includeAnswers ? ` [${q.trueFalseAnswers?.[si] ? 'DUNG' : 'SAI'}]` : '';
        allLines.push(`   ${String.fromCharCode(97 + si)}) ${richTextToPlainUnicode(stripOptionPrefix(s, 'dung-sai'))}${tag}`);
      });
    } else if (q.format === 'tra-loi-ngan') {
      allLines.push(
        includeAnswers
          ? `   Dap an: ${q.shortAnswer || ''} ${q.shortUnit || ''}`
          : `   Dap so: ....................`
      );
    }
  });
  const pages: string[][] = [];
  for (let i = 0; i < allLines.length; i += 40) {
    pages.push(allLines.slice(i, i + 40));
  }
  return pages;
}

export async function buildExamPdfBlob(
  exam: ExamPaper,
  questions: QuestionItem[],
  includeAnswers = false
): Promise<Blob> {
  if (typeof document === 'undefined') {
    return buildTextFallbackPdf(buildExamFallbackLines(exam, questions, includeAnswers));
  }
  const doc = new CanvasA4Document();
  await renderSingleExamToCanvasDoc(doc, exam, questions, includeAnswers);
  return doc.finalize();
}

export async function buildMergedExamSetPdfBlob(
  variants: ExamPaper[],
  bank: QuestionItem[],
  includeAnswers = false
): Promise<Blob> {
  const sorted = sortExamsByCode(variants);
  if (typeof document === 'undefined') {
    const pages: string[][] = [];
    sorted.forEach((ex) => {
      const qs = resolveExamQuestions(ex, bank);
      pages.push(...buildExamFallbackLines(ex, qs, includeAnswers));
    });
    return buildTextFallbackPdf(pages);
  }
  const doc = new CanvasA4Document();
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0) doc.startNewPageIfHasContent();
    const qs = resolveExamQuestions(sorted[i], bank);
    await renderSingleExamToCanvasDoc(doc, sorted[i], qs, includeAnswers);
  }
  return doc.finalize();
}

export async function buildMasterAnswerKeyPdfBlob(
  matrix: MasterAnswerKeyMatrix
): Promise<Blob> {
  if (typeof document === 'undefined') {
    const lines = [
      `BANG DAP AN TONG HOP - ${matrix.title}`,
      `Ma de: ${matrix.codes.join(', ')}`,
      ...matrix.rows.map(
        (r) =>
          `Phan ${r.part} - Cau ${r.partQuestionNum}: ` +
          matrix.codes.map((c) => `${c}=${r.answersByCode[c]}`).join(' | ')
      ),
    ];
    const pages: string[][] = [];
    for (let i = 0; i < lines.length; i += 40) pages.push(lines.slice(i, i + 40));
    return buildTextFallbackPdf(pages);
  }

  const doc = new CanvasA4Document();
  doc.drawParagraph('BẢNG ĐÁP ÁN TỔNG HỢP NHIỀU MÃ ĐỀ', {
    fontSizePx: 29,
    bold: true,
    align: 'center',
    spaceAfterPx: 6,
  });
  doc.drawParagraph(matrix.title.toUpperCase(), {
    fontSizePx: 27,
    bold: true,
    align: 'center',
    spaceAfterPx: 14,
  });

  // Chunk codes if > 6 columns so text remains clear on A4 portrait
  const chunkSize = 6;
  for (let offset = 0; offset < matrix.codes.length; offset += chunkSize) {
    const subCodes = matrix.codes.slice(offset, offset + chunkSize);
    if (offset > 0) doc.startNewPageIfHasContent();

    (['I', 'II', 'III'] as const).forEach((partKey) => {
      const subRows = matrix.rows.filter((r) => r.part === partKey);
      if (subRows.length === 0) return;
      doc.drawParagraph(
        partKey === 'I'
          ? 'PHẦN I. TRẮC NGHIỆM NHIỀU LỰA CHỌN'
          : partKey === 'II'
          ? 'PHẦN II. TRẮC NGHIỆM ĐÚNG / SAI'
          : 'PHẦN III. TRẢ LỜI NGẮN',
        { fontSizePx: 28, bold: true, spaceAfterPx: 8 }
      );
      const headers = ['Câu', ...subCodes.map((c) => `Mã ${c}`)];
      const rows = subRows.map((r) => [
        `Câu ${r.partQuestionNum}`,
        ...subCodes.map((c) => r.answersByCode[c] || '—'),
      ]);
      doc.drawTable(headers, rows);
    });
  }

  return doc.finalize();
}

export async function buildExamSetFullPackageZipBlob(
  variants: ExamPaper[],
  bank: QuestionItem[],
  options?: {
    includeWord?: boolean;
    includePdf?: boolean;
    includeMasterXlsx?: boolean;
    includeGradingGuideWord?: boolean;
    includeAnswersInExam?: boolean;
    title?: string;
  }
): Promise<Blob> {
  const sorted = sortExamsByCode(variants);
  const zip = new JSZip();

  const includeWord = options?.includeWord ?? true;
  const includePdf = options?.includePdf ?? true;
  const includeMasterXlsx = options?.includeMasterXlsx ?? true;
  const includeGradingGuide = options?.includeGradingGuideWord ?? true;
  const includeAnswers = options?.includeAnswersInExam ?? false;

  for (const ex of sorted) {
    const qs = resolveExamQuestions(ex, bank);
    if (includeWord) {
      const docxBlob = await buildExamDocxBlob(ex, qs, includeAnswers ? 'exam-with-answers' : 'exam-only');
      zip.file(buildOfficialExamFilename(ex, includeAnswers ? 'dap-an' : 'de-thi', 'docx'), docxBlob);
    }
    if (includePdf) {
      const pdfBlob = await buildExamPdfBlob(ex, qs, includeAnswers);
      zip.file(buildOfficialExamFilename(ex, 'de-thi', 'pdf'), pdfBlob);
    }
  }

  if (sorted.length > 0 && includeMasterXlsx) {
    const matrix = buildMasterAnswerKeyMatrix(sorted, bank, options?.title || sorted[0].title);
    const xlsxBlob = await buildMasterAnswerKeyXlsxBlob(matrix, sorted[0]);
    zip.file(
      buildOfficialExamFilename({ ...sorted[0], examCode: undefined }, 'dap-an-tong-hop', 'xlsx'),
      xlsxBlob
    );
  }

  if (sorted.length > 0 && includeGradingGuide) {
    const first = sorted[0];
    const qs = resolveExamQuestions(first, bank);
    const guideBlob = await buildExamDocxBlob(first, qs, 'exam-with-solutions');
    zip.file(
      buildOfficialExamFilename({ ...first, examCode: undefined }, 'huong-dan-cham', 'docx'),
      guideBlob
    );
  }

  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

export async function exportExamToPdfFile(
  exam: ExamPaper,
  questions: QuestionItem[],
  includeAnswers = false,
  filename?: string
): Promise<void> {
  const blob = await buildExamPdfBlob(exam, questions, includeAnswers);
  const name = filename || buildOfficialExamFilename(exam, 'de-thi', 'pdf');
  triggerBinaryDownload(blob, name);
}

export async function exportMergedExamSetToPdfFile(
  variants: ExamPaper[],
  bank: QuestionItem[],
  includeAnswers = false,
  filename?: string
): Promise<void> {
  const blob = await buildMergedExamSetPdfBlob(variants, bank, includeAnswers);
  const first = variants[0];
  const name =
    filename ||
    (first
      ? buildOfficialExamFilename(
          { ...first, examCode: undefined },
          `Bo${variants.length}MaDe`,
          'pdf'
        )
      : `BoDe_${variants.length}MaDe.pdf`);
  triggerBinaryDownload(blob, name);
}

export async function exportMasterAnswerKeyToPdfFile(
  matrix: MasterAnswerKeyMatrix,
  meta: Pick<ExamPaper | ExamSet, 'subject' | 'grade' | 'examType' | 'durationMinutes'>,
  filename?: string
): Promise<void> {
  const blob = await buildMasterAnswerKeyPdfBlob(matrix);
  const name = filename || buildOfficialExamFilename(meta, 'dap-an-tong-hop', 'pdf');
  triggerBinaryDownload(blob, name);
}

export async function exportExamSetPackageZip(
  variants: ExamPaper[],
  bank: QuestionItem[],
  options?: Parameters<typeof buildExamSetFullPackageZipBlob>[2]
): Promise<void> {
  const blob = await buildExamSetFullPackageZipBlob(variants, bank, options);
  const first = variants[0];
  const name = first
    ? buildOfficialExamFilename(
        { ...first, examCode: undefined },
        `${variants.length}MaDe`,
        'zip'
      )
    : `BoDe_${variants.length}MaDe.zip`;
  triggerBinaryDownload(blob, name);
}
