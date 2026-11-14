import JSZip from 'jszip';
import {
  CognitiveLevel,
  ExamPaper,
  ExamSet,
  QuestionItem,
} from '../types/physics';
import { graphDataToSvgString } from '../components/common/PhysicsVisuals';
import {
  MasterAnswerKeyMatrix,
  buildMasterAnswerKeyMatrix,
  sortExamsByCode,
  stripOptionPrefix,
} from './examShuffleEngine';
import { EXAM_TYPE_LABELS, resolveExamQuestions } from './examSync';
import {
  decodeAttr,
  escapeHtml,
  latexToWordOmml,
  unescapeBasicHtml,
} from './mathUtils';
import {
  buildMasterAnswerKeyXlsxBlob,
  buildOfficialExamFilename,
  triggerBinaryDownload,
} from './xlsxExport';

export type DocxExportMode =
  | 'exam-only'
  | 'exam-with-answers'
  | 'exam-with-solutions'
  | 'matrix-and-specs';

const LEVEL_LABELS: Record<CognitiveLevel, string> = {
  'nhan-biet': 'Nhận biết',
  'thong-hieu': 'Thông hiểu',
  'van-dung': 'Vận dụng',
  'van-dung-cao': 'Vận dụng cao',
};

interface EmbeddedImage {
  rId: string;
  filename: string;
  ext: 'png' | 'jpeg';
  bytes: Uint8Array;
  emuWidth: number;
  emuHeight: number;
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

async function svgStringToPngBytes(
  svgStr: string,
  targetWidth = 520,
  targetHeight = 260
): Promise<{ bytes: Uint8Array; widthPx: number; heightPx: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || targetWidth;
          const h = img.naturalHeight || targetHeight;
          const canvas = document.createElement('canvas');
          canvas.width = w * 2;
          canvas.height = h * 2;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(2, 2);
          ctx.drawImage(img, 0, 0, w, h);
          const pngDataUrl = canvas.toDataURL('image/png');
          const base64 = pngDataUrl.split(',')[1] || '';
          URL.revokeObjectURL(url);
          resolve({ bytes: base64ToUint8Array(base64), widthPx: w, heightPx: h });
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

async function resolveImageData(
  src: string
): Promise<{ bytes: Uint8Array; ext: 'png' | 'jpeg'; widthPx: number; heightPx: number } | null> {
  const trimmed = (src || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('<svg')) {
    const res = await svgStringToPngBytes(trimmed, 460, 230);
    return res ? { ...res, ext: 'png' } : null;
  }

  const dataMatch = trimmed.match(/^data:image\/(png|jpeg|jpg|svg\+xml);base64,(.+)$/i);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    const b64 = dataMatch[2];
    if (mime === 'svg+xml') {
      try {
        const svgStr =
          typeof Buffer !== 'undefined'
            ? Buffer.from(b64, 'base64').toString('utf8')
            : decodeURIComponent(escape(atob(b64)));
        const res = await svgStringToPngBytes(svgStr, 460, 230);
        return res ? { ...res, ext: 'png' } : null;
      } catch {
        return null;
      }
    }
    return {
      bytes: base64ToUint8Array(b64),
      ext: mime === 'png' ? 'png' : 'jpeg',
      widthPx: 420,
      heightPx: 240,
    };
  }

  if (typeof fetch !== 'undefined' && /^https?:\/\//i.test(trimmed)) {
    try {
      const resp = await fetch(trimmed);
      if (!resp.ok) return null;
      const arr = new Uint8Array(await resp.arrayBuffer());
      const ct = resp.headers.get('content-type') || '';
      return {
        bytes: arr,
        ext: ct.includes('png') ? 'png' : 'jpeg',
        widthPx: 420,
        heightPx: 240,
      };
    } catch {
      return null;
    }
  }

  return null;
}

// ==================== WORDPROCESSINGML HELPERS (STRICT OFFICIAL A4: 13pt/14pt, 1.15 spacing, Times New Roman) ====================

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function wRun(
  text: string,
  opts?: { bold?: boolean; italic?: boolean; sizeHalfPt?: number; color?: string }
): string {
  if (!text) return '';
  const size = opts?.sizeHalfPt ?? 26; // Default strictly 13pt (26 half-pt)
  const rPrParts: string[] = [
    '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>',
    `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`,
  ];
  if (opts?.bold) rPrParts.push('<w:b/>');
  if (opts?.italic) rPrParts.push('<w:i/>');
  if (opts?.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`);
  return `<w:r><w:rPr>${rPrParts.join('')}</w:rPr><w:t xml:space="preserve">${escapeHtml(text)}</w:t></w:r>`;
}

export function richSnippetToWordXmlRuns(
  rawInput: string,
  opts?: { bold?: boolean; italic?: boolean; sizeHalfPt?: number; color?: string }
): string {
  if (!rawInput) return '';
  const resolvedOpts = { sizeHalfPt: 26, ...opts };

  let text = rawInput.replace(
    /<span[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
    (_m, encodedTex) => `$${decodeAttr(encodedTex)}$`
  );

  text = text.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  text = text.replace(/<img[^>]*>/gi, ' ');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<\/(p|div|li|tr)>/gi, '\n');
  text = text.replace(/<[^>]+>/g, '');
  text = decodeBasicEntities(text).replace(/[ \t]+\n/g, '\n').trim();

  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let xml = '';
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      xml += plainToRunsWithLineBreaks(plain, resolvedOpts);
    }
    const isDisplay = match[1] !== undefined;
    const rawTex = unescapeBasicHtml((match[1] ?? match[2] ?? '').trim());
    if (rawTex) {
      xml += latexToWordOmml(rawTex, isDisplay);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    xml += plainToRunsWithLineBreaks(text.slice(lastIndex), resolvedOpts);
  }

  return xml;
}

function plainToRunsWithLineBreaks(
  str: string,
  opts?: { bold?: boolean; italic?: boolean; sizeHalfPt?: number; color?: string }
): string {
  const parts = str.split('\n');
  return parts
    .map((part, idx) => (idx > 0 ? `<w:r><w:br/></w:r>${wRun(part, opts)}` : wRun(part, opts)))
    .join('');
}

function wParagraph(
  innerXml: string,
  opts?: {
    align?: 'left' | 'center' | 'right' | 'both';
    spaceBefore?: number;
    spaceAfter?: number;
    keepNext?: boolean;
    keepLines?: boolean;
    pageBreakBefore?: boolean;
  }
): string {
  const pPr: string[] = [];
  if (opts?.pageBreakBefore) pPr.push('<w:pageBreakBefore/>');
  if (opts?.align) pPr.push(`<w:jc w:val="${opts.align}"/>`);
  pPr.push(
    `<w:spacing w:before="${opts?.spaceBefore ?? 40}" w:after="${opts?.spaceAfter ?? 60}" w:line="276" w:lineRule="auto"/>`
  );
  if (opts?.keepNext) pPr.push('<w:keepNext/>');
  if (opts?.keepLines) pPr.push('<w:keepLines/>');
  return `<w:p><w:pPr>${pPr.join('')}</w:pPr>${innerXml}</w:p>`;
}

function wBorderlessHeaderTable(
  leftLines: { text: string; bold?: boolean; italic?: boolean; sizeHalfPt?: number }[],
  rightLines: { text: string; bold?: boolean; italic?: boolean; sizeHalfPt?: number }[]
): string {
  const buildCell = (lines: typeof leftLines, widthDxa: number) => {
    const ps = lines
      .map((l) =>
        wParagraph(
          wRun(l.text, {
            bold: l.bold,
            italic: l.italic,
            sizeHalfPt: l.sizeHalfPt ?? 26,
            color: '000000',
          }),
          { align: 'center', spaceBefore: 10, spaceAfter: 20 }
        )
      )
      .join('');
    return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/></w:tcPr>${ps}</w:tc>`;
  };
  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9355" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="3800"/><w:gridCol w:w="5555"/></w:tblGrid>
    <w:tr>${buildCell(leftLines, 3800)}${buildCell(rightLines, 5555)}</w:tr>
  </w:tbl>`;
}

function wTable(headers: string[], rows: string[][], colWidthsTwips?: number[]): string {
  const totalWidth = 9355;
  const cols = Math.max(1, headers.length);
  const widths =
    colWidthsTwips && colWidthsTwips.length === cols
      ? colWidthsTwips
      : Array.from({ length: cols }, () => Math.floor(totalWidth / cols));

  const gridCols = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

  const buildRow = (cells: string[], isHeader: boolean) => {
    const tcs = cells
      .map((cell, ci) => {
        const w = widths[ci] || Math.floor(totalWidth / cols);
        const shading = isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' : '';
        const runs = richSnippetToWordXmlRuns(cell, {
          bold: isHeader,
          sizeHalfPt: 24,
          color: '000000',
        });
        return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${shading}</w:tcPr>${wParagraph(
          runs || wRun(' ', { sizeHalfPt: 24 }),
          {
            align: isHeader || ci === 0 ? 'center' : 'left',
            spaceBefore: 20,
            spaceAfter: 20,
          }
        )}</w:tc>`;
      })
      .join('');
    return `<w:tr>${tcs}</w:tr>`;
  };

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalWidth}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="64748B"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="64748B"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid>${gridCols}</w:tblGrid>
    ${buildRow(headers, true)}
    ${rows.map((r) => buildRow(r, false)).join('')}
  </w:tbl>`;
}

function wDrawingParagraph(img: EmbeddedImage, docPrId: number, caption?: string): string {
  const p = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="60"/></w:pPr><w:r><w:drawing>
    <wp:inline distT="0" distB="0" distL="0" distR="0">
      <wp:extent cx="${img.emuWidth}" cy="${img.emuHeight}"/>
      <wp:docPr id="${docPrId}" name="Picture ${docPrId}"/>
      <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
          <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeHtml(img.filename)}"/><pic:cNvPicPr/></pic:nvPicPr>
            <pic:blipFill><a:blip r:embed="${img.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
            <pic:spPr>
              <a:xfrm><a:off x="0" y="0"/><a:ext cx="${img.emuWidth}" cy="${img.emuHeight}"/></a:xfrm>
              <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
            </pic:spPr>
          </pic:pic>
        </a:graphicData>
      </a:graphic>
    </wp:inline>
  </w:drawing></w:r></w:p>`;
  if (caption) {
    return (
      p +
      wParagraph(wRun(caption, { italic: true, sizeHalfPt: 22, color: '334155' }), {
        align: 'center',
        spaceBefore: 0,
        spaceAfter: 80,
      })
    );
  }
  return p;
}

function getFormatAnswerSummary(q: QuestionItem): string {
  if (q.format === 'trac-nghiem') {
    const idx = q.correctIndex ?? 0;
    return String.fromCharCode(65 + idx);
  }
  if (q.format === 'dung-sai') {
    return [0, 1, 2, 3]
      .map((i) => `${String.fromCharCode(97 + i)}) ${q.trueFalseAnswers?.[i] ? 'Đ' : 'S'}`)
      .join('; ');
  }
  const unit = q.shortUnit ? ` ${q.shortUnit}` : '';
  return `${q.shortAnswer || '—'}${unit}`;
}

// ==================== DOCX ZIP PACKAGING ====================

async function packageDocxZip(bodyXml: string, images: EmbeddedImage[]): Promise<Blob> {
  const zip = new JSZip();

  const hasPng = images.some((i) => i.ext === 'png');
  const hasJpeg = images.some((i) => i.ext === 'jpeg');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  ${hasJpeg ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : ''}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsItems = [
    '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    ...images.map(
      (img) =>
        `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${img.filename}"/>`
    ),
  ].join('\n  ');

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${docRelsItems}
</Relationships>`;

  // Default strictly Times New Roman 13pt (sz=26) and line spacing 1.15 (line=276)
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="26"/>
        <w:szCs w:val="26"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="40" w:after="60" w:line="276" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  zip.file('[Content_Types].xml', contentTypes);
  zip.file('_rels/.rels', rootRels);
  zip.file('word/_rels/document.xml.rels', docRels);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/document.xml', documentXml);

  images.forEach((img) => {
    zip.file(`word/media/${img.filename}`, img.bytes);
  });

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

// ==================== OFFICIAL SINGLE EXAM BODY BUILDER ====================

async function buildSingleExamBodyParts(
  exam: ExamPaper,
  questions: QuestionItem[],
  mode: DocxExportMode,
  registerImage: (src: string) => Promise<EmbeddedImage | null>,
  getImgCounter: () => number,
  options?: { pageBreakBeforeFirstParagraph?: boolean }
): Promise<string[]> {
  const parts: string[] = [];
  const examTypeText = exam.examType ? EXAM_TYPE_LABELS[exam.examType] : 'ĐỀ KIỂM TRA VẬT LÝ';
  const semesterText = exam.semester ? ` · Học kỳ: ${exam.semester}` : '';
  const codeText = exam.examCode?.trim() ? `MÃ ĐỀ: ${exam.examCode.trim()}` : 'ĐỀ CHÍNH THỨC';

  if (options?.pageBreakBeforeFirstParagraph) {
    parts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  }

  // Official Vietnamese school header table (NO app branding)
  parts.push(
    wBorderlessHeaderTable(
      [
        { text: 'TRƯỜNG THPT', bold: true, sizeHalfPt: 26 },
        { text: 'TỔ VẬT LÝ', bold: true, sizeHalfPt: 26 },
        { text: codeText, bold: true, sizeHalfPt: 26 },
      ],
      [
        { text: exam.title.toUpperCase(), bold: true, sizeHalfPt: 28 },
        {
          text: `Môn: ${exam.subject || 'Vật lý'} — Khối ${exam.grade}${semesterText}`,
          bold: true,
          sizeHalfPt: 26,
        },
        {
          text: `${examTypeText} · Thời gian làm bài: ${exam.durationMinutes} phút`,
          italic: true,
          sizeHalfPt: 24,
        },
      ]
    )
  );

  if (mode !== 'matrix-and-specs') {
    parts.push(
      wParagraph(
        wRun(
          'Họ và tên học sinh: ........................................................................   Lớp: ..................   SBD: ................',
          { sizeHalfPt: 26 }
        ),
        { align: 'left', spaceBefore: 100, spaceAfter: 120 }
      )
    );
  }

  if (mode === 'matrix-and-specs') {
    parts.push(
      wParagraph(wRun('I. MA TRẬN ĐỀ KIỂM TRA', { bold: true, sizeHalfPt: 28 }), {
        spaceBefore: 120,
        spaceAfter: 80,
      })
    );

    if (exam.matrixData && exam.matrixData.length > 0) {
      const headers = ['Chủ đề / Chương', 'Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao', 'Tổng câu', 'Điểm'];
      const rows = exam.matrixData.map((r) => [
        r.topic,
        String(r.nb),
        String(r.th),
        String(r.vd),
        String(r.vdc),
        String(r.nb + r.th + r.vd + r.vdc),
        r.points !== undefined ? String(r.points) : '—',
      ]);
      parts.push(wTable(headers, rows));
    } else {
      parts.push(
        wParagraph(
          wRun('Đề kiểm tra này chưa có dữ liệu Ma trận đề được lưu.', {
            italic: true,
            sizeHalfPt: 26,
            color: '475569',
          })
        )
      );
    }

    parts.push(
      wParagraph(wRun('II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA', { bold: true, sizeHalfPt: 28 }), {
        spaceBefore: 180,
        spaceAfter: 80,
      })
    );

    if (exam.specsData && exam.specsData.length > 0) {
      const headers = ['Chủ đề', 'Mức độ', 'Yêu cầu cần đạt (GDPT 2018)', 'Số câu', 'Câu số'];
      const rows = exam.specsData.map((r) => [
        r.topic,
        LEVEL_LABELS[r.level] || r.level,
        r.requirement,
        String(r.questionCount),
        r.questionNumbers || '—',
      ]);
      parts.push(wTable(headers, rows));
    } else {
      parts.push(
        wParagraph(
          wRun('Đề kiểm tra này chưa có dữ liệu Bản đặc tả được lưu.', {
            italic: true,
            sizeHalfPt: 26,
            color: '475569',
          })
        )
      );
    }
    return parts;
  }

  // Group into Part I, Part II, Part III cleanly while keeping sequential numbering
  const hasMultipleFormats =
    new Set(questions.map((q) => q.format)).size > 1;
  let lastFormat = '';
  let partLocalIdx = 0;

  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    if (q.format !== lastFormat) {
      lastFormat = q.format;
      partLocalIdx = 0;
      if (hasMultipleFormats || q.format === 'trac-nghiem' || q.format === 'dung-sai' || q.format === 'tra-loi-ngan') {
        const sectionHeading =
          q.format === 'trac-nghiem'
            ? 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn. Thí sinh trả lời từ câu 1. Mỗi câu hỏi thí sinh chỉ chọn một phương án.'
            : q.format === 'dung-sai'
            ? 'PHẦN II. Câu trắc nghiệm đúng sai. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.'
            : 'PHẦN III. Câu trắc nghiệm trả lời ngắn.';
        parts.push(
          wParagraph(wRun(sectionHeading, { bold: true, sizeHalfPt: 28 }), {
            spaceBefore: 120,
            spaceAfter: 60,
            keepNext: true,
          })
        );
      }
    }
    partLocalIdx++;
    const displayNum = hasMultipleFormats ? partLocalIdx : idx + 1;
    const qScore = exam.questionScores?.[q.id];
    const scoreTag = mode !== 'exam-only' && qScore !== undefined ? ` (${qScore} điểm)` : '';

    parts.push(
      wParagraph(
        wRun(`Câu ${displayNum}${scoreTag}: `, { bold: true, sizeHalfPt: 26 }) +
          richSnippetToWordXmlRuns(q.prompt, { sizeHalfPt: 26 }),
        { spaceBefore: 80, spaceAfter: 40, keepLines: true }
      )
    );

    if (q.formulaLatex && q.formulaLatex.trim()) {
      parts.push(wParagraph(latexToWordOmml(q.formulaLatex, true), { align: 'center', spaceBefore: 30, spaceAfter: 50 }));
    }

    if (q.imageDataUrl) {
      const img = await registerImage(q.imageDataUrl);
      if (img) parts.push(wDrawingParagraph(img, getImgCounter()));
    }

    if (q.circuitSvg) {
      const img = await registerImage(q.circuitSvg);
      if (img) parts.push(wDrawingParagraph(img, getImgCounter(), 'Sơ đồ mạch điện'));
    }

    if (q.graphData && q.graphData.points.length >= 2) {
      const svg = graphDataToSvgString(q.graphData);
      const img = await registerImage(svg);
      if (img) parts.push(wDrawingParagraph(img, getImgCounter(), q.graphData.title));
    }

    if (q.tableData && q.tableData.headers.length > 0) {
      parts.push(wTable(q.tableData.headers, q.tableData.rows));
    }

    if (q.format === 'trac-nghiem' && q.options) {
      q.options.forEach((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        const cleanOpt = stripOptionPrefix(opt, 'trac-nghiem');
        const isCorrect = mode !== 'exam-only' && q.correctIndex === oi;
        const prefix = isCorrect ? `[ĐÚNG] ${letter}. ` : `${letter}. `;
        parts.push(
          wParagraph(
            wRun(prefix, {
              bold: isCorrect || true,
              sizeHalfPt: 26,
              color: isCorrect ? '15803D' : '000000',
            }) +
              richSnippetToWordXmlRuns(cleanOpt, {
                bold: isCorrect,
                sizeHalfPt: 26,
                color: isCorrect ? '15803D' : '000000',
              }),
            { spaceBefore: 15, spaceAfter: 30 }
          )
        );
      });
    }

    if (q.format === 'dung-sai' && q.options) {
      q.options.forEach((stmt, si) => {
        const letter = String.fromCharCode(97 + si);
        const cleanStmt = stripOptionPrefix(stmt, 'dung-sai');
        const ansSuffix =
          mode !== 'exam-only'
            ? `  [${q.trueFalseAnswers?.[si] ? 'ĐÚNG' : 'SAI'}]`
            : '';
        parts.push(
          wParagraph(
            wRun(`${letter}) `, { bold: true, sizeHalfPt: 26 }) +
              richSnippetToWordXmlRuns(cleanStmt, { sizeHalfPt: 26 }) +
              (ansSuffix
                ? wRun(ansSuffix, {
                    bold: true,
                    sizeHalfPt: 24,
                    color: q.trueFalseAnswers?.[si] ? '15803D' : 'B91C1C',
                  })
                : ''),
            { spaceBefore: 15, spaceAfter: 30 }
          )
        );
      });
    }

    if (q.format === 'tra-loi-ngan') {
      if (mode === 'exam-only') {
        parts.push(
          wParagraph(
            wRun(
              `Đáp số: .................................${q.shortUnit ? ` (${q.shortUnit})` : ''}`,
              { italic: true, sizeHalfPt: 26 }
            )
          )
        );
      } else {
        parts.push(
          wParagraph(
            wRun(`Đáp án chuẩn: ${q.shortAnswer || '—'}${q.shortUnit ? ` ${q.shortUnit}` : ''}`, {
              bold: true,
              sizeHalfPt: 26,
              color: '15803D',
            })
          )
        );
      }
    }
  }

  parts.push(
    wParagraph(wRun('---------- HẾT ----------', { bold: true, sizeHalfPt: 26 }), {
      align: 'center',
      spaceBefore: 140,
      spaceAfter: 80,
    })
  );

  // Answer Key Summary for mode 2 & 3
  if (mode === 'exam-with-answers' || mode === 'exam-with-solutions') {
    parts.push(
      wParagraph(
        wRun(`BẢNG ĐÁP ÁN — ${exam.examCode ? `MÃ ĐỀ ${exam.examCode}` : exam.title.toUpperCase()}`, {
          bold: true,
          sizeHalfPt: 28,
        }),
        { align: 'center', spaceBefore: 160, spaceAfter: 80, pageBreakBefore: true }
      )
    );
    const ansHeaders = ['Câu', 'Phần / Dạng câu hỏi', 'Đáp án đúng', 'Điểm'];
    const ansRows = questions.map((q, idx) => [
      `Câu ${idx + 1}`,
      q.format === 'trac-nghiem'
        ? 'Phần I (Nhiều lựa chọn)'
        : q.format === 'dung-sai'
        ? 'Phần II (Đúng / Sai)'
        : 'Phần III (Trả lời ngắn)',
      getFormatAnswerSummary(q),
      exam.questionScores?.[q.id] !== undefined ? String(exam.questionScores[q.id]) : '—',
    ]);
    parts.push(wTable(ansHeaders, ansRows));
  }

  // Detailed Solutions for mode 3
  if (mode === 'exam-with-solutions') {
    parts.push(
      wParagraph(
        wRun(
          `HƯỚNG DẪN CHẤM & LỜI GIẢI CHI TIẾT — ${
            exam.examCode ? `MÃ ĐỀ ${exam.examCode}` : ''
          }`,
          { bold: true, sizeHalfPt: 28 }
        ),
        { spaceBefore: 180, spaceAfter: 80 }
      )
    );
    questions.forEach((q, idx) => {
      const hasSolution = !!(q.solution && q.solution.replace(/<[^>]+>/g, '').trim());
      parts.push(
        wParagraph(
          wRun(`Lời giải Câu ${idx + 1}: `, { bold: true, sizeHalfPt: 26 }) +
            (hasSolution
              ? richSnippetToWordXmlRuns(q.solution, { sizeHalfPt: 26 })
              : wRun('Chưa có dữ liệu lời giải chi tiết được lưu.', {
                  italic: true,
                  sizeHalfPt: 26,
                  color: '475569',
                })),
          { spaceBefore: 60, spaceAfter: 40 }
        )
      );
      if (q.format === 'dung-sai' && q.trueFalseSolutions?.some((s) => s.trim())) {
        q.trueFalseSolutions.forEach((sol, si) => {
          if (!sol.trim()) return;
          parts.push(
            wParagraph(
              wRun(`  - Ý ${String.fromCharCode(97 + si)}): `, { bold: true, sizeHalfPt: 24 }) +
                richSnippetToWordXmlRuns(sol, { sizeHalfPt: 24 }),
              { spaceBefore: 10, spaceAfter: 25 }
            )
          );
        });
      }
    });
  }

  return parts;
}

// ==================== PUBLIC EXAM .DOCX BUILDERS ====================

export async function buildExamDocxBlob(
  exam: ExamPaper,
  questions: QuestionItem[],
  mode: DocxExportMode
): Promise<Blob> {
  const images: EmbeddedImage[] = [];
  let imgCounter = 0;

  const registerImage = async (src: string): Promise<EmbeddedImage | null> => {
    const resolved = await resolveImageData(src);
    if (!resolved) return null;
    imgCounter++;
    const maxPx = 440;
    const scale = resolved.widthPx > maxPx ? maxPx / resolved.widthPx : 1;
    const wPx = Math.round(resolved.widthPx * scale);
    const hPx = Math.round(resolved.heightPx * scale);
    const img: EmbeddedImage = {
      rId: `rIdImg${imgCounter}`,
      filename: `image${imgCounter}.${resolved.ext}`,
      ext: resolved.ext,
      bytes: resolved.bytes,
      emuWidth: wPx * 9525,
      emuHeight: hPx * 9525,
    };
    images.push(img);
    return img;
  };

  const parts = await buildSingleExamBodyParts(
    exam,
    questions,
    mode,
    registerImage,
    () => imgCounter
  );
  return packageDocxZip(parts.join('\n'), images);
}

export async function buildMergedExamSetDocxBlob(
  variants: ExamPaper[],
  bank: QuestionItem[],
  mode: DocxExportMode
): Promise<Blob> {
  const sorted = sortExamsByCode(variants);
  const images: EmbeddedImage[] = [];
  let imgCounter = 0;

  const registerImage = async (src: string): Promise<EmbeddedImage | null> => {
    const resolved = await resolveImageData(src);
    if (!resolved) return null;
    imgCounter++;
    const maxPx = 440;
    const scale = resolved.widthPx > maxPx ? maxPx / resolved.widthPx : 1;
    const wPx = Math.round(resolved.widthPx * scale);
    const hPx = Math.round(resolved.heightPx * scale);
    const img: EmbeddedImage = {
      rId: `rIdImg${imgCounter}`,
      filename: `image${imgCounter}.${resolved.ext}`,
      ext: resolved.ext,
      bytes: resolved.bytes,
      emuWidth: wPx * 9525,
      emuHeight: hPx * 9525,
    };
    images.push(img);
    return img;
  };

  const allParts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const ex = sorted[i];
    const qs = resolveExamQuestions(ex, bank);
    const parts = await buildSingleExamBodyParts(
      ex,
      qs,
      mode,
      registerImage,
      () => imgCounter,
      { pageBreakBeforeFirstParagraph: i > 0 }
    );
    allParts.push(...parts);
  }

  return packageDocxZip(allParts.join('\n'), images);
}

export async function buildMasterAnswerKeyDocxBlob(
  matrix: MasterAnswerKeyMatrix,
  meta?: { grade?: number; durationMinutes?: number; examType?: ExamPaper['examType'] }
): Promise<Blob> {
  const parts: string[] = [
    wParagraph(wRun('BẢNG ĐÁP ÁN TỔNG HỢP NHIỀU MÃ ĐỀ', { bold: true, sizeHalfPt: 28 }), {
      align: 'center',
      spaceBefore: 40,
      spaceAfter: 40,
    }),
    wParagraph(wRun(matrix.title.toUpperCase(), { bold: true, sizeHalfPt: 26 }), {
      align: 'center',
      spaceBefore: 0,
      spaceAfter: 40,
    }),
    wParagraph(
      wRun(
        `Môn: Vật lý${meta?.grade ? ` · Khối ${meta.grade}` : ''}${
          meta?.durationMinutes ? ` · Thời gian: ${meta.durationMinutes} phút` : ''
        } · Tổng cộng: ${matrix.codes.length} mã đề`,
        { italic: true, sizeHalfPt: 24 }
      ),
      { align: 'center', spaceBefore: 0, spaceAfter: 120 }
    ),
  ];

  const renderSection = (partKey: 'I' | 'II' | 'III', title: string) => {
    const subRows = matrix.rows.filter((r) => r.part === partKey);
    if (subRows.length === 0) return;
    parts.push(
      wParagraph(wRun(title, { bold: true, sizeHalfPt: 28 }), {
        spaceBefore: 120,
        spaceAfter: 60,
        keepNext: true,
      })
    );
    const headers = ['Câu', ...matrix.codes.map((c) => `Mã ${c}`)];
    const rows = subRows.map((r) => [
      `Câu ${r.partQuestionNum}`,
      ...matrix.codes.map((c) => r.answersByCode[c] || '—'),
    ]);
    parts.push(wTable(headers, rows));
  };

  renderSection('I', 'PHẦN I. ĐÁP ÁN CÂU HỎI NHIỀU LỰA CHỌN');
  renderSection('II', 'PHẦN II. ĐÁP ÁN CÂU HỎI ĐÚNG / SAI');
  renderSection('III', 'PHẦN III. ĐÁP ÁN CÂU HỎI TRẢ LỜI NGẮN');

  return packageDocxZip(parts.join('\n'), []);
}

export async function exportExamToDocx(
  exam: ExamPaper,
  questions: QuestionItem[],
  mode: DocxExportMode,
  filename?: string
): Promise<void> {
  const blob = await buildExamDocxBlob(exam, questions, mode);
  const kind =
    mode === 'exam-only'
      ? 'de-thi'
      : mode === 'exam-with-answers'
      ? 'dap-an'
      : mode === 'exam-with-solutions'
      ? 'huong-dan-cham'
      : 'ma-tran';
  const targetName = filename || buildOfficialExamFilename(exam, kind, 'docx');
  triggerBinaryDownload(blob, targetName);
}

export async function exportMergedExamSetToDocx(
  variants: ExamPaper[],
  bank: QuestionItem[],
  mode: DocxExportMode,
  filename?: string
): Promise<void> {
  const blob = await buildMergedExamSetDocxBlob(variants, bank, mode);
  const first = variants[0];
  const suffix =
    mode === 'exam-only'
      ? `Bo${variants.length}MaDe`
      : mode === 'exam-with-answers'
      ? `Bo${variants.length}MaDe_DapAn`
      : `HuongDanCham_${variants.length}MaDe`;
  const targetName =
    filename ||
    (first
      ? buildOfficialExamFilename({ ...first, examCode: undefined }, suffix, 'docx')
      : `BoDeVatLy_${variants.length}MaDe.docx`);
  triggerBinaryDownload(blob, targetName);
}

export async function exportMasterAnswerKeyToDocx(
  matrix: MasterAnswerKeyMatrix,
  meta: Pick<ExamPaper | ExamSet, 'subject' | 'grade' | 'examType' | 'durationMinutes'>,
  filename?: string
): Promise<void> {
  const blob = await buildMasterAnswerKeyDocxBlob(matrix, meta);
  const targetName = filename || buildOfficialExamFilename(meta, 'dap-an-tong-hop', 'docx');
  triggerBinaryDownload(blob, targetName);
}

export async function exportExamSetDocxZip(
  variants: ExamPaper[],
  bank: QuestionItem[],
  mode: DocxExportMode = 'exam-only',
  options?: { includeMasterAnswerXlsx?: boolean; includeMasterAnswerDocx?: boolean; title?: string }
): Promise<void> {
  const blob = await buildExamSetDocxZipBlob(variants, bank, mode, options);
  const first = variants[0];
  const name = first
    ? buildOfficialExamFilename(
        { ...first, examCode: undefined },
        `${variants.length}MaDe_Word`,
        'zip'
      )
    : `BoDe_${variants.length}MaDe_Word.zip`;
  triggerBinaryDownload(blob, name);
}

export async function buildExamSetDocxZipBlob(
  variants: ExamPaper[],
  bank: QuestionItem[],
  mode: DocxExportMode = 'exam-only',
  options?: { includeMasterAnswerXlsx?: boolean; includeMasterAnswerDocx?: boolean; title?: string }
): Promise<Blob> {
  const sorted = sortExamsByCode(variants);
  const zip = new JSZip();

  const kind =
    mode === 'exam-only'
      ? 'de-thi'
      : mode === 'exam-with-answers'
      ? 'dap-an'
      : mode === 'exam-with-solutions'
      ? 'huong-dan-cham'
      : 'ma-tran';

  for (const ex of sorted) {
    const qs = resolveExamQuestions(ex, bank);
    const docxBlob = await buildExamDocxBlob(ex, qs, mode);
    const fname = buildOfficialExamFilename(ex, kind, 'docx');
    zip.file(fname, docxBlob);
  }

  if (sorted.length > 0 && (options?.includeMasterAnswerXlsx ?? true)) {
    const matrix = buildMasterAnswerKeyMatrix(sorted, bank, options?.title || sorted[0].title);
    const xlsxBlob = await buildMasterAnswerKeyXlsxBlob(matrix, sorted[0]);
    const xlsxName = buildOfficialExamFilename(
      { ...sorted[0], examCode: undefined },
      'dap-an-tong-hop',
      'xlsx'
    );
    zip.file(xlsxName, xlsxBlob);
  }

  if (sorted.length > 0 && options?.includeMasterAnswerDocx) {
    const matrix = buildMasterAnswerKeyMatrix(sorted, bank, options?.title || sorted[0].title);
    const keyDocxBlob = await buildMasterAnswerKeyDocxBlob(matrix, sorted[0]);
    const keyName = buildOfficialExamFilename(
      { ...sorted[0], examCode: undefined },
      'dap-an-tong-hop',
      'docx'
    );
    zip.file(keyName, keyDocxBlob);
  }

  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

// ==================== GENERIC RICH CONTENT .DOCX BUILDER ====================

export async function buildRichDocxBlob(
  title: string,
  htmlBody: string,
  subtitle = ''
): Promise<Blob> {
  const parts: string[] = [
    wParagraph(wRun(title.toUpperCase(), { bold: true, sizeHalfPt: 28, color: '000000' }), {
      align: 'center',
      spaceBefore: 40,
      spaceAfter: 60,
    }),
  ];
  if (subtitle.trim()) {
    parts.push(
      wParagraph(wRun(subtitle, { italic: true, sizeHalfPt: 24, color: '334155' }), {
        align: 'center',
        spaceBefore: 0,
        spaceAfter: 100,
      })
    );
  }

  const tableRegex = /<table[\s\S]*?<\/table>/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  const pushTextBlock = (chunk: string) => {
    const blocks = chunk
      .replace(/<\/(p|h1|h2|h3|div|li)>/gi, '\n')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    blocks.forEach((blk) => {
      const isHeading = /^<h[1-3]/i.test(blk);
      const runs = richSnippetToWordXmlRuns(blk, {
        bold: isHeading,
        sizeHalfPt: isHeading ? 28 : 26,
        color: '000000',
      });
      if (runs) parts.push(wParagraph(runs));
    });
  };

  while ((match = tableRegex.exec(htmlBody)) !== null) {
    if (match.index > lastIdx) {
      pushTextBlock(htmlBody.slice(lastIdx, match.index));
    }
    const tableHtml = match[0];
    const rowMatches = Array.from(tableHtml.matchAll(/<tr[\s\S]*?<\/tr>/gi));
    const parsedRows = rowMatches.map((rm) =>
      Array.from(rm[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)).map((cm) => cm[1].trim())
    );
    if (parsedRows.length > 0) {
      const headers = parsedRows[0];
      const rows = parsedRows.slice(1);
      parts.push(wTable(headers, rows));
    }
    lastIdx = tableRegex.lastIndex;
  }

  if (lastIdx < htmlBody.length) {
    pushTextBlock(htmlBody.slice(lastIdx));
  }

  return packageDocxZip(parts.join('\n'), []);
}

export async function exportRichContentToDocx(
  title: string,
  htmlBody: string,
  filename: string,
  subtitle?: string
): Promise<void> {
  const blob = await buildRichDocxBlob(title, htmlBody, subtitle);
  triggerBinaryDownload(
    blob,
    filename.endsWith('.docx') ? filename : `${filename.replace(/\.doc$/i, '')}.docx`
  );
}
