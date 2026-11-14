import katex from 'katex';

export function normalizeVectorLatex(tex: string): string {
  if (!tex) return '';
  // Convert legacy Unicode combining arrow X⃗ (U+20D7) into proper LaTeX \vec{X}
  return tex.replace(/([A-Za-zΑ-Ωα-ω])\u20D7/g, '\\vec{$1}');
}

export function renderLatexToHtml(tex: string, displayMode = false): string {
  const clean = normalizeVectorLatex((tex || '').trim());
  if (!clean) return '';
  try {
    return katex.renderToString(clean, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return escapeHtml(clean);
  }
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Renders mixed Rich Text (HTML or plain text) containing $...$ or $$...$$ LaTeX
 * and <span data-latex="..."> tokens into crisp HTML with KaTeX math.
 */
export function renderRichContentToHtml(input: string): string {
  if (!input) return '';
  // First replace interactive editor math chips <span ... data-latex="...">[...]</span>
  let working = input.replace(
    /<span[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
    (_m, encodedTex) => {
      const tex = decodeAttr(encodedTex);
      return `<span class="pls-rendered-math">${renderLatexToHtml(tex, false)}</span>`;
    }
  );

  // If string looks like plain text (no HTML tags), escape angle brackets before splitting math
  const hasHtmlTags = /<\/?[a-z][\s\S]*>/i.test(working);
  if (!hasHtmlTags) {
    working = escapeHtml(working).replace(/\n/g, '<br/>');
  }

  // Replace display math $$...$$
  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => {
    return `<div class="my-2 text-center">${renderLatexToHtml(unescapeBasicHtml(tex), true)}</div>`;
  });

  // Replace inline math $...$
  working = working.replace(/\$([^$\n]+?)\$/g, (_m, tex) => {
    return `<span class="inline-block align-middle mx-0.5">${renderLatexToHtml(unescapeBasicHtml(tex), false)}</span>`;
  });

  return working;
}

export function stripHtmlAndMathToPlain(input: string): string {
  if (!input) return '';
  return input
    .replace(/<span[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi, (_m, tex) => decodeAttr(tex))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function decodeAttr(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function unescapeBasicHtml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"');
}

/**
 * Formats numbers according to Vietnamese scientific convention:
 * - Exact integers (or within 1e-9) have NO trailing decimals (e.g. 50 -> "50", never "50,000").
 * - Decimals use comma "," without thousands grouping separators to avoid ambiguity.
 * - Optional scientific notation a × 10^n.
 */
export function formatViNumber(
  value: number,
  decimals = 2,
  scientific = false
): string {
  if (!Number.isFinite(value)) return 'Không xác định';
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;

  if (scientific && normalized !== 0) {
    const exp = Math.floor(Math.log10(Math.abs(normalized)));
    const mantissa = normalized / Math.pow(10, exp);
    const mStr = formatPlainDecimal(mantissa, Math.max(1, decimals));
    return `${mStr} × 10^${exp}`;
  }

  if (normalized !== 0 && (Math.abs(normalized) >= 1e7 || Math.abs(normalized) < 1e-4)) {
    const exp = Math.floor(Math.log10(Math.abs(normalized)));
    const mantissa = normalized / Math.pow(10, exp);
    const mStr = formatPlainDecimal(mantissa, Math.max(1, decimals));
    return `${mStr} × 10^${exp}`;
  }

  return formatPlainDecimal(normalized, decimals);
}

export function formatViNumberLatex(
  value: number,
  decimals = 2,
  scientific = false
): string {
  if (!Number.isFinite(value)) return '\\text{Không xác định}';
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;

  if (scientific && normalized !== 0) {
    const exp = Math.floor(Math.log10(Math.abs(normalized)));
    const mantissa = normalized / Math.pow(10, exp);
    const mStr = formatPlainDecimal(mantissa, Math.max(1, decimals));
    return `${mStr} \\times 10^{${exp}}`;
  }

  if (normalized !== 0 && (Math.abs(normalized) >= 1e7 || Math.abs(normalized) < 1e-4)) {
    const exp = Math.floor(Math.log10(Math.abs(normalized)));
    const mantissa = normalized / Math.pow(10, exp);
    const mStr = formatPlainDecimal(mantissa, Math.max(1, decimals));
    return `${mStr} \\times 10^{${exp}}`;
  }

  return formatPlainDecimal(normalized, decimals);
}

function formatPlainDecimal(val: number, decimals: number): string {
  const nearestInt = Math.round(val);
  if (Math.abs(val - nearestInt) < 1e-9) {
    return String(nearestInt);
  }
  const fixed = val.toFixed(Math.max(0, Math.min(6, decimals)));
  const trimmed = fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
  return trimmed.replace('.', ',');
}

// ==================== LaTeX -> Microsoft Word OMML Converter ====================
const GREEK_MAP: Record<string, string> = {
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\Delta': 'Δ',
  '\\delta': 'δ',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\mu': 'μ',
  '\\pi': 'π',
  '\\rho': 'ρ',
  '\\sigma': 'σ',
  '\\varphi': 'φ',
  '\\phi': 'φ',
  '\\omega': 'ω',
  '\\Omega': 'Ω',
  '\\varepsilon': 'ε',
  '\\Phi': 'Φ',
  '\\infty': '∞',
  '\\cdot': '·',
  '\\times': '×',
  '\\div': '÷',
  '\\pm': '±',
  '\\approx': '≈',
  '\\le': '≤',
  '\\ge': '≥',
  '\\neq': '≠',
  '\\circ': '°',
  '\\rightarrow': '→',
  '\\Rightarrow': '⇒',
  '\\to': '→',
  '\\mathscr': 'ℰ',
  '\\partial': '∂',
};

function readBraced(str: string, start: number): { content: string; next: number } {
  let pos = start;
  while (pos < str.length && str[pos] === ' ') pos++;
  if (pos >= str.length) return { content: '', next: str.length };

  if (str[pos] !== '{') {
    if (str[pos] === '\\') {
      const m = str.slice(pos).match(/^\\[a-zA-Z]+/);
      if (m) {
        const afterCmd = pos + m[0].length;
        if (str[afterCmd] === '{') {
          const arg = readBraced(str, afterCmd);
          return { content: str.slice(pos, arg.next), next: arg.next };
        }
        return { content: m[0], next: afterCmd };
      }
    }
    return { content: str[pos] || '', next: pos + 1 };
  }
  let depth = 0;
  let i = pos;
  while (i < str.length) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        return { content: str.slice(pos + 1, i), next: i + 1 };
      }
    }
    i++;
  }
  return { content: str.slice(pos + 1), next: str.length };
}

function ommlRun(text: string, plain = false): string {
  if (!text) return '';
  const rPr = plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : '';
  return `<m:r>${rPr}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${escapeHtml(text)}</m:t></m:r>`;
}

function ommlAccent(chrEntity: string, innerLatex: string): string {
  return `<m:acc><m:accPr><m:chr m:val="${chrEntity}"/></m:accPr><m:e>${parseLatexToOmmlNodes(innerLatex)}</m:e></m:acc>`;
}

export function parseLatexToOmmlNodes(tex: string): string {
  let out = '';
  let i = 0;
  const s = normalizeVectorLatex((tex || '').trim());

  while (i < s.length) {
    const ch = s[i];

    if (ch === ' ') {
      i++;
      continue;
    }

    let baseToken = '';

    if (ch === '\\') {
      if (s[i + 1] === '%' || s[i + 1] === ',' || s[i + 1] === ';') {
        out += ommlRun(s[i + 1] === '%' ? '%' : ' ');
        i += 2;
        continue;
      }

      if (s.startsWith('\\frac', i)) {
        let p = i + 5;
        while (s[p] === ' ') p++;
        const num = readBraced(s, p);
        p = num.next;
        while (s[p] === ' ') p++;
        const den = readBraced(s, p);
        baseToken = `<m:f><m:num>${parseLatexToOmmlNodes(num.content)}</m:num><m:den>${parseLatexToOmmlNodes(den.content)}</m:den></m:f>`;
        i = den.next;
      } else if (s.startsWith('\\sqrt', i)) {
        let p = i + 5;
        while (s[p] === ' ') p++;
        let deg = '';
        if (s[p] === '[') {
          const close = s.indexOf(']', p);
          if (close !== -1) {
            deg = s.slice(p + 1, close);
            p = close + 1;
          }
        }
        while (s[p] === ' ') p++;
        const base = readBraced(s, p);
        if (deg) {
          baseToken = `<m:rad><m:deg>${parseLatexToOmmlNodes(deg)}</m:deg><m:e>${parseLatexToOmmlNodes(base.content)}</m:e></m:rad>`;
        } else {
          baseToken = `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${parseLatexToOmmlNodes(base.content)}</m:e></m:rad>`;
        }
        i = base.next;
      } else if (s.startsWith('\\overrightarrow', i)) {
        const inner = readBraced(s, i + 15);
        baseToken = ommlAccent('\u20D7', inner.content);
        i = inner.next;
      } else if (s.startsWith('\\vec', i)) {
        const inner = readBraced(s, i + 4);
        baseToken = ommlAccent('\u20D7', inner.content);
        i = inner.next;
      } else if (s.startsWith('\\overline', i)) {
        const inner = readBraced(s, i + 9);
        baseToken = `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>${parseLatexToOmmlNodes(inner.content)}</m:e></m:bar>`;
        i = inner.next;
      } else if (s.startsWith('\\hat', i)) {
        const inner = readBraced(s, i + 4);
        baseToken = ommlAccent('\u0302', inner.content);
        i = inner.next;
      } else if (s.startsWith('\\ddot', i)) {
        const inner = readBraced(s, i + 5);
        baseToken = ommlAccent('\u0308', inner.content);
        i = inner.next;
      } else if (s.startsWith('\\dot', i)) {
        const inner = readBraced(s, i + 4);
        baseToken = ommlAccent('\u0307', inner.content);
        i = inner.next;
      } else if (s.startsWith('\\text', i) || s.startsWith('\\mathrm', i)) {
        const cmdLen = s.startsWith('\\mathrm', i) ? 7 : 5;
        const inner = readBraced(s, i + cmdLen);
        baseToken = ommlRun(inner.content, true);
        i = inner.next;
      } else if (s.startsWith('\\mathscr', i) || s.startsWith('\\mathcal', i)) {
        const inner = readBraced(s, i + 8);
        baseToken = ommlRun(inner.content === 'E' ? 'ℰ' : inner.content);
        i = inner.next;
      } else if (s.startsWith('\\left|', i)) {
        const endIdx = s.indexOf('\\right|', i + 6);
        if (endIdx !== -1) {
          const inner = s.slice(i + 6, endIdx);
          baseToken = `<m:d><m:dPr><m:begChr m:val="|"/><m:endChr m:val="|"/></m:dPr><m:e>${parseLatexToOmmlNodes(inner)}</m:e></m:d>`;
          i = endIdx + 7;
        }
      }

      if (!baseToken) {
        const cmdMatch = s.slice(i).match(/^\\[a-zA-Z]+/);
        if (cmdMatch) {
          const cmd = cmdMatch[0];
          if (GREEK_MAP[cmd]) {
            baseToken = ommlRun(GREEK_MAP[cmd]);
          } else if (['\\sin', '\\cos', '\\tan', '\\cot', '\\ln', '\\log', '\\lim'].includes(cmd)) {
            baseToken = ommlRun(cmd.slice(1) + ' ', true);
          } else if (cmd === '\\int') {
            baseToken = ommlRun('∫');
          } else if (cmd === '\\sum') {
            baseToken = ommlRun('∑');
          } else if (cmd === '\\left' || cmd === '\\right') {
            i += cmd.length;
            continue;
          } else if (cmd === '\\placeholder') {
            const ph = readBraced(s, i + cmd.length);
            i = ph.next;
            continue;
          } else {
            baseToken = ommlRun(cmd.slice(1));
          }
          i += cmd.length;
        }
      }
    }

    if (!baseToken) {
      if (ch === '{') {
        const grp = readBraced(s, i);
        baseToken = parseLatexToOmmlNodes(grp.content);
        i = grp.next;
      } else {
        baseToken = ommlRun(ch);
        i++;
      }
    }

    // Skip whitespace before possible subscript/superscript
    let look = i;
    while (look < s.length && s[look] === ' ') look++;
    if (s[look] === '_' || s[look] === '^') {
      i = look;
    }

    let subPart = '';
    let supPart = '';
    while (i < s.length && (s[i] === '_' || s[i] === '^')) {
      const op = s[i];
      i++;
      while (s[i] === ' ') i++;
      const arg = readBraced(s, i);
      i = arg.next;
      if (op === '_') subPart = parseLatexToOmmlNodes(arg.content);
      else supPart = parseLatexToOmmlNodes(arg.content);
    }

    if (subPart && supPart) {
      out += `<m:sSubSup><m:e>${baseToken}</m:e><m:sub>${subPart}</m:sub><m:sup>${supPart}</m:sup></m:sSubSup>`;
    } else if (supPart) {
      out += `<m:sSup><m:e>${baseToken}</m:e><m:sup>${supPart}</m:sup></m:sSup>`;
    } else if (subPart) {
      out += `<m:sSub><m:e>${baseToken}</m:e><m:sub>${subPart}</m:sub></m:sSub>`;
    } else {
      out += baseToken;
    }
  }

  return out;
}

export function latexToWordOmml(tex: string, displayMode = false): string {
  const inner = parseLatexToOmmlNodes(tex);
  const omath = `<m:oMath>${inner || ommlRun('')}</m:oMath>`;
  if (displayMode) {
    return `<m:oMathPara>${omath}</m:oMathPara>`;
  }
  return omath;
}

/**
 * Converts HTML + embedded LaTeX ($...$, $$...$$, <span data-latex="...">) into Word-compatible HTML
 * containing true Word Equation OMML (<m:oMath>) nodes instead of raster images.
 */
export function convertRichContentToWordHtml(input: string): string {
  if (!input) return '';
  let out = input.replace(
    /<span[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
    (_m, encodedTex) => latexToWordOmml(decodeAttr(encodedTex), false)
  );
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => latexToWordOmml(unescapeBasicHtml(tex), true));
  out = out.replace(/\$([^$\n]+?)\$/g, (_m, tex) => latexToWordOmml(unescapeBasicHtml(tex), false));
  return out;
}
