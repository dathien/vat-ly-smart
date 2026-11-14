import React, { useEffect, useRef } from 'react';
import { MathfieldElement } from 'mathlive';
import 'mathlive';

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

interface MathPaletteGroup {
  label: string;
  items: { label: string; insertLatex: string; title: string }[];
}

const PHYSICS_MATH_PALETTE: MathPaletteGroup[] = [
  {
    label: 'Cấu trúc',
    items: [
      { label: 'a/b', insertLatex: '\\frac{#@}{#?}', title: 'Phân số' },
      { label: '√x', insertLatex: '\\sqrt{#@}', title: 'Căn bậc hai' },
      { label: 'ⁿ√x', insertLatex: '\\sqrt[#?]{#@}', title: 'Căn bậc n' },
      { label: 'xⁿ', insertLatex: '^{#?}', title: 'Số mũ / Lũy thừa' },
      { label: 'xₙ', insertLatex: '_{#?}', title: 'Chỉ số dưới' },
      { label: 'v⃗', insertLatex: '\\vec{#@}', title: 'Vectơ' },
      { label: '|x|', insertLatex: '\\left|#@\\right|', title: 'Trị tuyệt đối' },
    ],
  },
  {
    label: 'Hàm & Giải tích',
    items: [
      { label: 'd/dt', insertLatex: '\\frac{d#@}{dt}', title: 'Đạo hàm theo thời gian' },
      { label: '∫', insertLatex: '\\int_{#?}^{#?}', title: 'Tích phân' },
      { label: '∑', insertLatex: '\\sum_{#?}^{#?}', title: 'Tổng sigma' },
      { label: 'sin', insertLatex: '\\sin(#@)', title: 'Hàm sin' },
      { label: 'cos', insertLatex: '\\cos(#@)', title: 'Hàm cos' },
      { label: 'tan', insertLatex: '\\tan(#@)', title: 'Hàm tan' },
      { label: 'ln', insertLatex: '\\ln(#@)', title: 'Logarithm tự nhiên' },
      { label: 'log', insertLatex: '\\log_{10}(#@)', title: 'Logarithm cơ số 10' },
    ],
  },
  {
    label: 'Hy Lạp & Ký hiệu',
    items: [
      { label: 'α', insertLatex: '\\alpha', title: 'alpha' },
      { label: 'β', insertLatex: '\\beta', title: 'beta' },
      { label: 'γ', insertLatex: '\\gamma', title: 'gamma' },
      { label: 'Δ', insertLatex: '\\Delta', title: 'Delta' },
      { label: 'θ', insertLatex: '\\theta', title: 'theta' },
      { label: 'λ', insertLatex: '\\lambda', title: 'lambda' },
      { label: 'μ', insertLatex: '\\mu', title: 'mu' },
      { label: 'π', insertLatex: '\\pi', title: 'pi' },
      { label: 'ρ', insertLatex: '\\rho', title: 'rho' },
      { label: 'σ', insertLatex: '\\sigma', title: 'sigma' },
      { label: 'φ', insertLatex: '\\varphi', title: 'varphi' },
      { label: 'ω', insertLatex: '\\omega', title: 'omega' },
      { label: 'Ω', insertLatex: '\\Omega', title: 'Ohm / Omega' },
      { label: 'Φ', insertLatex: '\\Phi', title: 'Từ thông Phi' },
      { label: '∞', insertLatex: '\\infty', title: 'Vô cùng' },
      { label: '°', insertLatex: '^{\\circ}', title: 'Độ' },
      { label: '·', insertLatex: '\\cdot', title: 'Nhân chấm' },
      { label: '×', insertLatex: '\\times', title: 'Nhân' },
      { label: '÷', insertLatex: '\\div', title: 'Chia' },
      { label: '≈', insertLatex: '\\approx', title: 'Gần bằng' },
      { label: '±', insertLatex: '\\pm', title: 'Cộng trừ' },
      { label: '×10ⁿ', insertLatex: '\\times 10^{#?}', title: 'Ký hiệu khoa học' },
    ],
  },
  {
    label: 'Đơn vị Vật lý',
    items: [
      { label: 'm/s', insertLatex: '\\text{ m/s}', title: 'm/s' },
      { label: 'm/s²', insertLatex: '\\text{ m/s}^2', title: 'm/s²' },
      { label: 'N', insertLatex: '\\text{ N}', title: 'Newton' },
      { label: 'J', insertLatex: '\\text{ J}', title: 'Joule' },
      { label: 'W', insertLatex: '\\text{ W}', title: 'Watt' },
      { label: 'Pa', insertLatex: '\\text{ Pa}', title: 'Pascal' },
      { label: 'V', insertLatex: '\\text{ V}', title: 'Volt' },
      { label: 'A', insertLatex: '\\text{ A}', title: 'Ampe' },
      { label: 'T', insertLatex: '\\text{ T}', title: 'Tesla' },
      { label: 'Bq', insertLatex: '\\text{ Bq}', title: 'Becquerel' },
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
  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mf = new MathfieldElement();
    mf.className = 'pls-mathlive-field';
    mf.mathVirtualKeyboardPolicy = 'manual';
    mf.value = value || '';

    const handleInput = () => {
      onChangeRef.current(mf.value);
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
    if (mf.value !== (value || '')) {
      mf.setValue(value || '', { silenceNotifications: true });
    }
  }, [value]);

  const insertToken = (latexSnippet: string) => {
    const mf = mfRef.current;
    if (!mf) return;
    mf.focus();
    mf.executeCommand(['insert', latexSnippet, { format: 'latex', selectionMode: 'placeholder' }]);
    onChangeRef.current(mf.value);
  };

  return (
    <div className="space-y-2.5 bg-sky-50/60 border border-sky-200 rounded-xl p-3.5">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[15px] font-bold text-slate-900">{label}</span>
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-sky-600 text-white text-[15px] font-semibold hover:bg-sky-700"
            >
              Xong công thức
            </button>
          )}
        </div>
      )}

      {/* Visual MathLive field — never shows raw LaTeX source */}
      <div ref={hostRef} className="w-full" />

      {/* Direct visual palette */}
      <div className="space-y-2 pt-1">
        {(compact ? PHYSICS_MATH_PALETTE.slice(0, 3) : PHYSICS_MATH_PALETTE).map((grp) => (
          <div key={grp.label} className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-600 min-w-[92px]">
              {grp.label}:
            </span>
            {grp.items.map((item) => (
              <button
                key={item.label}
                type="button"
                title={item.title}
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertToken(item.insertLatex);
                }}
                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-sky-50 hover:border-sky-400 text-[15px] font-semibold text-slate-900 transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </div>

      <p className="text-[13px] text-sky-900 font-medium">
        Công thức hiển thị trực tiếp bằng MathLive. Nhấp trực tiếp vào tử số, mẫu số, căn thức hoặc dùng bảng ký hiệu để chỉnh sửa (không hiện mã LaTeX thô).
      </p>
    </div>
  );
};
