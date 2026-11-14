import React, { useEffect, useRef } from 'react';
import { MathfieldElement } from 'mathlive';
import 'mathlive';
import { Redo2, Undo2 } from 'lucide-react';
import { MathFormula } from './MathText';

// Disable sound effects in browser sandbox
if (typeof window !== 'undefined' && MathfieldElement) {
  MathfieldElement.soundsDirectory = null;
}

interface PhysicsMathEditorProps {
  value: string;
  onChange: (latex: string) => void;
  label?: string;
  placeholder?: string;
  compact?: boolean;
  onDone?: () => void;
}

interface MathPaletteItem {
  id: string;
  previewTex: string;
  /** Used when selection is non-empty (contains #@) or direct insertion */
  wrapLatex?: string;
  /** Used when cursor is collapsed (contains #?) or direct insertion */
  emptyLatex: string;
  caption?: string;
  title: string;
  selectionMode?: 'placeholder' | 'after';
}

interface MathPaletteGroup {
  label: string;
  showCaptions?: boolean;
  items: MathPaletteItem[];
}

export const VECTOR_ACCENT_ITEMS: MathPaletteItem[] = [
  {
    id: 'vec-single',
    previewTex: '\\vec{x}',
    wrapLatex: '\\vec{#@}',
    emptyLatex: '\\vec{#?}',
    caption: 'Vectơ 1 chữ',
    title: 'Vectơ một chữ (bọc vùng chọn hoặc tạo khung dưới dấu mũi tên)',
  },
  {
    id: 'vec-points',
    previewTex: '\\overrightarrow{AB}',
    wrapLatex: '\\overrightarrow{#@}',
    emptyLatex: '\\overrightarrow{#?}',
    caption: 'Vectơ 2 điểm',
    title: 'Vectơ hai điểm (mũi tên trùm qua đoạn ký tự như AB)',
  },
  {
    id: 'overline',
    previewTex: '\\overline{x}',
    wrapLatex: '\\overline{#@}',
    emptyLatex: '\\overline{#?}',
    caption: 'Gạch ngang trên',
    title: 'Gạch ngang trên chữ (giá trị trung bình)',
  },
  {
    id: 'hat',
    previewTex: '\\hat{x}',
    wrapLatex: '\\hat{#@}',
    emptyLatex: '\\hat{#?}',
    caption: 'Dấu mũ trên',
    title: 'Dấu mũ trên chữ (vectơ đơn vị)',
  },
  {
    id: 'dot',
    previewTex: '\\dot{x}',
    wrapLatex: '\\dot{#@}',
    emptyLatex: '\\dot{#?}',
    caption: '1 chấm trên',
    title: 'Dấu chấm trên chữ (đạo hàm bậc nhất theo thời gian)',
  },
  {
    id: 'ddot',
    previewTex: '\\ddot{x}',
    wrapLatex: '\\ddot{#@}',
    emptyLatex: '\\ddot{#?}',
    caption: '2 chấm trên',
    title: 'Hai dấu chấm trên chữ (đạo hàm bậc hai theo thời gian)',
  },
];

export const QUICK_PHYSICS_VECTOR_ITEMS: MathPaletteItem[] = [
  {
    id: 'vec-F',
    previewTex: '\\vec{F}',
    emptyLatex: '\\vec{F}',
    caption: 'Lực',
    title: 'Chèn nhanh vectơ lực F',
    selectionMode: 'after',
  },
  {
    id: 'vec-N',
    previewTex: '\\vec{N}',
    emptyLatex: '\\vec{N}',
    caption: 'Phản lực',
    title: 'Chèn nhanh vectơ phản lực N',
    selectionMode: 'after',
  },
  {
    id: 'vec-P',
    previewTex: '\\vec{P}',
    emptyLatex: '\\vec{P}',
    caption: 'Trọng lực',
    title: 'Chèn nhanh vectơ trọng lực P',
    selectionMode: 'after',
  },
  {
    id: 'vec-a',
    previewTex: '\\vec{a}',
    emptyLatex: '\\vec{a}',
    caption: 'Gia tốc',
    title: 'Chèn nhanh vectơ gia tốc a',
    selectionMode: 'after',
  },
  {
    id: 'vec-v',
    previewTex: '\\vec{v}',
    emptyLatex: '\\vec{v}',
    caption: 'Vận tốc',
    title: 'Chèn nhanh vectơ vận tốc v',
    selectionMode: 'after',
  },
  {
    id: 'vec-p',
    previewTex: '\\vec{p}',
    emptyLatex: '\\vec{p}',
    caption: 'Động lượng',
    title: 'Chèn nhanh vectơ động lượng p',
    selectionMode: 'after',
  },
  {
    id: 'vec-E',
    previewTex: '\\vec{E}',
    emptyLatex: '\\vec{E}',
    caption: 'Điện trường',
    title: 'Chèn nhanh vectơ cường độ điện trường E',
    selectionMode: 'after',
  },
  {
    id: 'vec-B',
    previewTex: '\\vec{B}',
    emptyLatex: '\\vec{B}',
    caption: 'Cảm ứng từ',
    title: 'Chèn nhanh vectơ cảm ứng từ B',
    selectionMode: 'after',
  },
  {
    id: 'vec-Fms',
    previewTex: '\\vec{F}_{ms}',
    emptyLatex: '\\vec{F}_{ms}',
    caption: 'Lực ma sát',
    title: 'Chèn nhanh vectơ lực ma sát',
    selectionMode: 'after',
  },
  {
    id: 'vec-Fhl',
    previewTex: '\\vec{F}_{hl}',
    emptyLatex: '\\vec{F}_{hl}',
    caption: 'Hợp lực',
    title: 'Chèn nhanh vectơ hợp lực',
    selectionMode: 'after',
  },
  {
    id: 'vec-d',
    previewTex: '\\vec{d}',
    emptyLatex: '\\vec{d}',
    caption: 'Độ dịch chuyển',
    title: 'Chèn nhanh vectơ độ dịch chuyển',
    selectionMode: 'after',
  },
];

const PHYSICS_MATH_PALETTE: MathPaletteGroup[] = [
  {
    label: 'Vectơ và ký hiệu trên chữ',
    showCaptions: true,
    items: VECTOR_ACCENT_ITEMS,
  },
  {
    label: 'Vectơ Vật lý thường dùng',
    showCaptions: true,
    items: QUICK_PHYSICS_VECTOR_ITEMS,
  },
  {
    label: 'Cấu trúc toán học',
    items: [
      { id: 'frac', previewTex: '\\frac{a}{b}', wrapLatex: '\\frac{#@}{#?}', emptyLatex: '\\frac{#?}{#?}', title: 'Phân số' },
      { id: 'sqrt', previewTex: '\\sqrt{x}', wrapLatex: '\\sqrt{#@}', emptyLatex: '\\sqrt{#?}', title: 'Căn bậc hai' },
      { id: 'nroot', previewTex: '\\sqrt[n]{x}', wrapLatex: '\\sqrt[#?]{#@}', emptyLatex: '\\sqrt[#?]{#?}', title: 'Căn bậc n' },
      { id: 'sup', previewTex: 'x^n', emptyLatex: '^{#?}', title: 'Số mũ / Lũy thừa' },
      { id: 'sub', previewTex: 'x_n', emptyLatex: '_{#?}', title: 'Chỉ số dưới' },
      { id: 'abs', previewTex: '\\left|x\\right|', wrapLatex: '\\left|#@\\right|', emptyLatex: '\\left|#?\\right|', title: 'Trị tuyệt đối' },
      { id: 'eq', previewTex: '=', emptyLatex: '=', title: 'Dấu bằng', selectionMode: 'after' },
      { id: 'plus', previewTex: '+', emptyLatex: '+', title: 'Dấu cộng', selectionMode: 'after' },
      { id: 'minus', previewTex: '-', emptyLatex: '-', title: 'Dấu trừ', selectionMode: 'after' },
    ],
  },
  {
    label: 'Hàm & Giải tích',
    items: [
      { id: 'ddt', previewTex: '\\frac{dx}{dt}', wrapLatex: '\\frac{d#@}{dt}', emptyLatex: '\\frac{d#?}{dt}', title: 'Đạo hàm theo thời gian' },
      { id: 'int', previewTex: '\\int_a^b', emptyLatex: '\\int_{#?}^{#?}', title: 'Tích phân' },
      { id: 'sum', previewTex: '\\sum', emptyLatex: '\\sum_{#?}^{#?}', title: 'Tổng sigma' },
      { id: 'sin', previewTex: '\\sin', wrapLatex: '\\sin(#@)', emptyLatex: '\\sin(#?)', title: 'Hàm sin' },
      { id: 'cos', previewTex: '\\cos', wrapLatex: '\\cos(#@)', emptyLatex: '\\cos(#?)', title: 'Hàm cos' },
      { id: 'tan', previewTex: '\\tan', wrapLatex: '\\tan(#@)', emptyLatex: '\\tan(#?)', title: 'Hàm tan' },
      { id: 'ln', previewTex: '\\ln', wrapLatex: '\\ln(#@)', emptyLatex: '\\ln(#?)', title: 'Logarithm tự nhiên' },
      { id: 'log', previewTex: '\\log_{10}', wrapLatex: '\\log_{10}(#@)', emptyLatex: '\\log_{10}(#?)', title: 'Logarithm cơ số 10' },
    ],
  },
  {
    label: 'Hy Lạp & Ký hiệu',
    items: [
      { id: 'alpha', previewTex: '\\alpha', emptyLatex: '\\alpha', title: 'alpha', selectionMode: 'after' },
      { id: 'beta', previewTex: '\\beta', emptyLatex: '\\beta', title: 'beta', selectionMode: 'after' },
      { id: 'gamma', previewTex: '\\gamma', emptyLatex: '\\gamma', title: 'gamma', selectionMode: 'after' },
      { id: 'Delta', previewTex: '\\Delta', emptyLatex: '\\Delta', title: 'Delta', selectionMode: 'after' },
      { id: 'theta', previewTex: '\\theta', emptyLatex: '\\theta', title: 'theta', selectionMode: 'after' },
      { id: 'lambda', previewTex: '\\lambda', emptyLatex: '\\lambda', title: 'lambda', selectionMode: 'after' },
      { id: 'mu', previewTex: '\\mu', emptyLatex: '\\mu', title: 'mu', selectionMode: 'after' },
      { id: 'pi', previewTex: '\\pi', emptyLatex: '\\pi', title: 'pi', selectionMode: 'after' },
      { id: 'rho', previewTex: '\\rho', emptyLatex: '\\rho', title: 'rho', selectionMode: 'after' },
      { id: 'sigma', previewTex: '\\sigma', emptyLatex: '\\sigma', title: 'sigma', selectionMode: 'after' },
      { id: 'varphi', previewTex: '\\varphi', emptyLatex: '\\varphi', title: 'varphi', selectionMode: 'after' },
      { id: 'omega', previewTex: '\\omega', emptyLatex: '\\omega', title: 'omega', selectionMode: 'after' },
      { id: 'Omega', previewTex: '\\Omega', emptyLatex: '\\Omega', title: 'Ohm / Omega', selectionMode: 'after' },
      { id: 'Phi', previewTex: '\\Phi', emptyLatex: '\\Phi', title: 'Từ thông Phi', selectionMode: 'after' },
      { id: 'infty', previewTex: '\\infty', emptyLatex: '\\infty', title: 'Vô cùng', selectionMode: 'after' },
      { id: 'deg', previewTex: '^\\circ', emptyLatex: '^{\\circ}', title: 'Độ', selectionMode: 'after' },
      { id: 'cdot', previewTex: '\\cdot', emptyLatex: '\\cdot', title: 'Nhân chấm', selectionMode: 'after' },
      { id: 'times', previewTex: '\\times', emptyLatex: '\\times', title: 'Nhân', selectionMode: 'after' },
      { id: 'div', previewTex: '\\div', emptyLatex: '\\div', title: 'Chia', selectionMode: 'after' },
      { id: 'approx', previewTex: '\\approx', emptyLatex: '\\approx', title: 'Gần bằng', selectionMode: 'after' },
      { id: 'pm', previewTex: '\\pm', emptyLatex: '\\pm', title: 'Cộng trừ', selectionMode: 'after' },
      { id: 'sci', previewTex: '\\times 10^n', emptyLatex: '\\times 10^{#?}', title: 'Ký hiệu khoa học' },
    ],
  },
  {
    label: 'Đơn vị Vật lý',
    items: [
      { id: 'u-ms', previewTex: '\\text{m/s}', emptyLatex: '\\text{ m/s}', title: 'm/s', selectionMode: 'after' },
      { id: 'u-ms2', previewTex: '\\text{m/s}^2', emptyLatex: '\\text{ m/s}^2', title: 'm/s²', selectionMode: 'after' },
      { id: 'u-N', previewTex: '\\text{N}', emptyLatex: '\\text{ N}', title: 'Newton', selectionMode: 'after' },
      { id: 'u-J', previewTex: '\\text{J}', emptyLatex: '\\text{ J}', title: 'Joule', selectionMode: 'after' },
      { id: 'u-W', previewTex: '\\text{W}', emptyLatex: '\\text{ W}', title: 'Watt', selectionMode: 'after' },
      { id: 'u-Pa', previewTex: '\\text{Pa}', emptyLatex: '\\text{ Pa}', title: 'Pascal', selectionMode: 'after' },
      { id: 'u-V', previewTex: '\\text{V}', emptyLatex: '\\text{ V}', title: 'Volt', selectionMode: 'after' },
      { id: 'u-A', previewTex: '\\text{A}', emptyLatex: '\\text{ A}', title: 'Ampe', selectionMode: 'after' },
      { id: 'u-T', previewTex: '\\text{T}', emptyLatex: '\\text{ T}', title: 'Tesla', selectionMode: 'after' },
      { id: 'u-Bq', previewTex: '\\text{Bq}', emptyLatex: '\\text{ Bq}', title: 'Becquerel', selectionMode: 'after' },
    ],
  },
];

export const PhysicsMathEditor: React.FC<PhysicsMathEditorProps> = ({
  value,
  onChange,
  label,
  compact = false,
  onDone,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const onChangeRef = useRef(onChange);
  const lastEmittedRef = useRef<string>(value || '');
  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mf = new MathfieldElement();
    mf.className = 'pls-mathlive-field';
    mf.mathVirtualKeyboardPolicy = 'manual';
    mf.value = value || '';
    lastEmittedRef.current = mf.value;

    const handleInput = () => {
      const next = mf.value;
      lastEmittedRef.current = next;
      onChangeRef.current(next);
    };

    mf.addEventListener('input', handleInput);
    host.innerHTML = '';
    host.appendChild(mf);
    mfRef.current = mf;

    return () => {
      mf.removeEventListener('input', handleInput);
      if (host.contains(mf)) host.removeChild(mf);
      mfRef.current = null;
    };
    // Mount once per component instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;
    const normalized = value || '';
    if (normalized === lastEmittedRef.current) return;
    if (mf.value !== normalized) {
      lastEmittedRef.current = normalized;
      mf.setValue(normalized, { silenceNotifications: true });
    }
  }, [value]);

  const insertPaletteItem = (item: MathPaletteItem) => {
    const mf = mfRef.current;
    if (!mf) return;
    if (!mf.hasFocus()) mf.focus();

    const hasSelection = !mf.selectionIsCollapsed;
    const selectedLatex = hasSelection ? mf.getValue(mf.selection, 'latex-unstyled').trim() : '';

    if (hasSelection && selectedLatex && item.wrapLatex) {
      // Way 1: Wrap explicitly selected expression under arrow/accent/structure
      mf.executeCommand([
        'insert',
        item.wrapLatex,
        {
          format: 'latex',
          insertionMode: 'replaceSelection',
          selectionMode: item.wrapLatex.includes('#?') ? 'placeholder' : 'after',
        },
      ]);
    } else {
      // Way 2 (placeholder #? under arrow/accent) or Way 3 (quick physics vector / symbol at cursor)
      mf.executeCommand([
        'insert',
        item.emptyLatex,
        {
          format: 'latex',
          insertionMode: 'replaceSelection',
          selectionMode: item.selectionMode ?? 'placeholder',
        },
      ]);
    }

    const next = mf.value;
    lastEmittedRef.current = next;
    onChangeRef.current(next);
  };

  const handleHistory = (cmd: 'undo' | 'redo') => {
    const mf = mfRef.current;
    if (!mf) return;
    if (!mf.hasFocus()) mf.focus();
    mf.executeCommand(cmd);
    const next = mf.value;
    lastEmittedRef.current = next;
    onChangeRef.current(next);
  };

  const groupsToShow = compact
    ? PHYSICS_MATH_PALETTE.filter((g) => g.label !== 'Đơn vị Vật lý')
    : PHYSICS_MATH_PALETTE;

  return (
    <div className="space-y-3 bg-sky-50/60 border border-sky-200 rounded-xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] font-bold text-slate-900">
          {label || 'Khung soạn thảo công thức trực quan (MathLive)'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            title="Hoàn tác bước soạn công thức"
            onMouseDown={(e) => {
              e.preventDefault();
              handleHistory('undo');
            }}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
          </button>
          <button
            type="button"
            title="Làm lại bước vừa hoàn tác"
            onMouseDown={(e) => {
              e.preventDefault();
              handleHistory('redo');
            }}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Redo2 className="w-3.5 h-3.5" /> Làm lại
          </button>
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="min-h-[36px] px-3.5 py-1 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
            >
              Xong công thức
            </button>
          )}
        </div>
      </div>

      {/* Visual MathLive field — never shows raw LaTeX source */}
      <div ref={hostRef} className="w-full" />

      {/* Direct visual palette rendered via KaTeX (never raw LaTeX text) */}
      <div className="space-y-2.5 pt-1">
        {groupsToShow.map((grp) => (
          <div key={grp.label} className="space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
              {grp.label}
            </div>
            <div className="flex flex-wrap items-stretch gap-1.5">
              {grp.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.title}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertPaletteItem(item);
                  }}
                  className={`inline-flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-sky-50 hover:border-sky-400 text-slate-900 transition-colors ${
                    grp.showCaptions
                      ? 'min-h-[50px] px-2.5 py-1 min-w-[68px]'
                      : 'min-h-[38px] px-2.5 py-1 min-w-[40px]'
                  }`}
                >
                  <span className="text-[16px] leading-none pointer-events-none">
                    <MathFormula tex={item.previewTex} className="!text-[16px] !leading-none" />
                  </span>
                  {grp.showCaptions && item.caption && (
                    <span className="text-[11px] font-semibold text-slate-600 mt-1 leading-tight whitespace-nowrap pointer-events-none">
                      {item.caption}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="text-[13px] text-sky-900 font-medium leading-snug">
        Mẹo nhập vectơ: Bôi đen ký tự (ví dụ <strong>F</strong> hoặc <strong>AB</strong>) rồi nhấn nút vectơ để bọc mũi tên lên trên; hoặc nhấn nút vectơ khi con trỏ trống để mở khung nhập trực tiếp dưới dấu mũi tên.
      </p>
    </div>
  );
};
