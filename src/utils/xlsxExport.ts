import JSZip from 'jszip';
import { ExamPaper, ExamSet, ExamType } from '../types/physics';
import { MasterAnswerKeyMatrix } from './examShuffleEngine';

const EXAM_TYPE_SLUG: Record<ExamType, string> = {
  'thuong-xuyen': 'ThuongXuyen',
  'giua-ky': 'GiuaKy',
  'cuoi-ky': 'CuoiKy',
  'tot-nghiep-thpt': 'TotNghiepTHPT',
  'on-tap': 'OnTap',
  'chuyen-de': 'ChuyenDe',
};

export function buildOfficialExamFilename(
  meta: Pick<ExamPaper | ExamSet, 'subject' | 'grade' | 'examType'> & { examCode?: string },
  suffixOrKind:
    | 'de-thi'
    | 'dap-an'
    | 'huong-dan-cham'
    | 'dap-an-tong-hop'
    | 'ma-tran'
    | 'ban-dac-ta'
    | string,
  ext: 'docx' | 'pdf' | 'xlsx' | 'zip'
): string {
  const rawSubject = (meta.subject || 'Vật lý')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
  const subjectSlug = rawSubject
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
    .join('')
    .replace(/[^a-zA-Z0-9]/g, '') || 'VatLy';
  const gradePart = meta.grade ? String(meta.grade) : '';
  const typeSlug = meta.examType ? EXAM_TYPE_SLUG[meta.examType] || 'KiemTra' : 'KiemTra';
  const codePart = meta.examCode?.trim() ? `_Ma${meta.examCode.trim()}` : '';

  let tail = '';
  switch (suffixOrKind) {
    case 'de-thi':
      tail = '';
      break;
    case 'dap-an':
      tail = '_DapAn';
      break;
    case 'huong-dan-cham':
      tail = '_HuongDanCham';
      break;
    case 'dap-an-tong-hop':
      tail = '_DapAnTongHop';
      break;
    case 'ma-tran':
      tail = '_MaTran';
      break;
    case 'ban-dac-ta':
      tail = '_BanDacTa';
      break;
    default:
      tail = suffixOrKind.startsWith('_') ? suffixOrKind : `_${suffixOrKind}`;
  }

  return `${subjectSlug}${gradePart}_${typeSlug}${codePart}${tail}.${ext}`;
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(colIdx: number): string {
  let n = colIdx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * Generates a genuine OOXML .xlsx SpreadsheetML workbook for the Master Answer Key.
 */
export async function buildMasterAnswerKeyXlsxBlob(
  matrix: MasterAnswerKeyMatrix,
  meta?: { grade?: number; examType?: ExamType; durationMinutes?: number }
): Promise<Blob> {
  const zip = new JSZip();

  const totalCols = Math.max(3, 2 + matrix.codes.length);
  const lastColLetter = colIndexToLetter(totalCols - 1);

  const sheetRows: { cells: { value: string; styleId: number }[] }[] = [];

  // Title Row
  sheetRows.push({
    cells: [{ value: `BẢNG ĐÁP ÁN TỔNG HỢP — ${matrix.title.toUpperCase()}`, styleId: 1 }],
  });
  // Subtitle Row
  sheetRows.push({
    cells: [
      {
        value: `Môn: Vật lý${meta?.grade ? ` · Khối ${meta.grade}` : ''}${
          meta?.durationMinutes ? ` · Thời gian: ${meta.durationMinutes} phút` : ''
        } · Tổng số mã đề: ${matrix.codes.length}`,
        styleId: 2,
      },
    ],
  });
  // Blank spacer
  sheetRows.push({ cells: [] });

  // Table Header Row
  sheetRows.push({
    cells: [
      { value: 'Phần', styleId: 3 },
      { value: 'Câu', styleId: 3 },
      ...matrix.codes.map((c) => ({ value: `Mã đề ${c}`, styleId: 3 })),
    ],
  });

  // Data rows grouped cleanly by Part I, II, III
  matrix.rows.forEach((row) => {
    const partText = `Phần ${row.part}`;
    const qText = `Câu ${row.partQuestionNum} (#${row.globalQuestionNum})`;
    sheetRows.push({
      cells: [
        { value: partText, styleId: 4 },
        { value: qText, styleId: 4 },
        ...matrix.codes.map((code) => ({
          value: row.answersByCode[code] || '—',
          styleId: row.part === 'II' ? 5 : 4,
        })),
      ],
    });
  });

  const rowsXml = sheetRows
    .map((r, rIdx) => {
      const rowNum = rIdx + 1;
      if (r.cells.length === 0) return `<row r="${rowNum}"/>`;
      const cellsXml = r.cells
        .map((c, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
          return `<c r="${ref}" t="inlineStr" s="${c.styleId}"><is><t xml:space="preserve">${escapeXml(
            c.value
          )}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}" ht="${rIdx === 0 ? 26 : rIdx === 3 ? 22 : 20}" customHeight="1">${cellsXml}</row>`;
    })
    .join('');

  const colsXml = [
    `<col min="1" max="1" width="12" customWidth="1"/>`,
    `<col min="2" max="2" width="18" customWidth="1"/>`,
    `<col min="3" max="${totalCols}" width="${matrix.partIICount > 0 ? 22 : 12}" customWidth="1"/>`,
  ].join('');

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  <mergeCells count="2">
    <mergeCell ref="A1:${lastColLetter}1"/>
    <mergeCell ref="A2:${lastColLetter}2"/>
  </mergeCells>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="12"/><name val="Times New Roman"/></font>
    <font><b/><sz val="14"/><name val="Times New Roman"/></font>
    <font><i/><sz val="11"/><name val="Times New Roman"/></font>
    <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Times New Roman"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0369A1"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF94A3B8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="BangDapAnTongHop" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  zip.file('[Content_Types].xml', contentTypes);
  zip.file('_rels/.rels', rootRels);
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', workbookRels);
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/worksheets/sheet1.xml', worksheetXml);

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function exportMasterAnswerKeyToXlsx(
  matrix: MasterAnswerKeyMatrix,
  meta: Pick<ExamPaper | ExamSet, 'subject' | 'grade' | 'examType' | 'durationMinutes'>,
  filename?: string
): Promise<void> {
  const blob = await buildMasterAnswerKeyXlsxBlob(matrix, meta);
  const name = filename || buildOfficialExamFilename(meta, 'dap-an-tong-hop', 'xlsx');
  triggerBinaryDownload(blob, name);
}

export function triggerBinaryDownload(blob: Blob, filename: string) {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
