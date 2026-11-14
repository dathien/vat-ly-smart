import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FlaskConical,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
} from 'lucide-react';
import { SOLVER_FORMULAS, SolverFormulaDef } from '../../data/physicsSolverData';
import { GradeLevel } from '../../types/physics';
import { exportWordDoc } from '../../utils/exportUtils';
import { formatViNumber } from '../../utils/mathUtils';
import { MathFormula, MathText } from '../common/MathText';

interface PhysicsSolverViewProps {
  initialFormulaId?: string | null;
  onOpenExperiment: (expId: string) => void;
}

export const PhysicsSolverView: React.FC<PhysicsSolverViewProps> = ({
  initialFormulaId,
  onOpenExperiment,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GradeLevel | 'all'>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [collapsedTopics, setCollapsedTopics] = useState<Record<string, boolean>>({});

  const initialFormula = useMemo(
    () => SOLVER_FORMULAS.find((f) => f.id === initialFormulaId) || SOLVER_FORMULAS[0],
    [initialFormulaId]
  );

  const [selectedFormula, setSelectedFormula] = useState<SolverFormulaDef>(initialFormula);
  const [targetSym, setTargetSym] = useState<string>(initialFormula.variables[0].symbol);
  const [rawInputs, setRawInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    initialFormula.variables.forEach((v) => {
      map[v.symbol] = String(v.defaultVal);
    });
    return map;
  });

  const [decimals, setDecimals] = useState<number>(2);
  const [scientific, setScientific] = useState<boolean>(false);
  const [solveTick, setSolveTick] = useState<number>(1);
  const [copiedKey, setCopiedKey] = useState<'formula' | 'solution' | null>(null);

  useEffect(() => {
    if (initialFormulaId) {
      const found = SOLVER_FORMULAS.find((f) => f.id === initialFormulaId);
      if (found) selectFormula(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFormulaId]);

  const selectFormula = (f: SolverFormulaDef) => {
    setSelectedFormula(f);
    setTargetSym(f.variables[0].symbol);
    const next: Record<string, string> = {};
    f.variables.forEach((v) => {
      next[v.symbol] = String(v.defaultVal);
    });
    setRawInputs(next);
    setSolveTick((t) => t + 1);
  };

  const chapters = useMemo(() => {
    const set = new Set<string>();
    SOLVER_FORMULAS.filter((f) => gradeFilter === 'all' || f.grade === gradeFilter).forEach((f) =>
      set.add(f.chapter)
    );
    return Array.from(set);
  }, [gradeFilter]);

  const filteredFormulas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SOLVER_FORMULAS.filter((f) => {
      if (gradeFilter !== 'all' && f.grade !== gradeFilter) return false;
      if (chapterFilter !== 'all' && f.chapter !== chapterFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.topic.toLowerCase().includes(q) ||
        f.chapter.toLowerCase().includes(q) ||
        f.expression.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, gradeFilter, chapterFilter]);

  const groupedByTopic = useMemo(() => {
    const groups: Record<string, SolverFormulaDef[]> = {};
    filteredFormulas.forEach((f) => {
      const key = `Lớp ${f.grade} — ${f.topic}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(f);
    });
    return Object.entries(groups);
  }, [filteredFormulas]);

  const parsedResult = useMemo(() => {
    void solveTick;
    const numericMap: Record<string, number> = {};
    const invalidFields: string[] = [];

    selectedFormula.variables.forEach((v) => {
      if (v.symbol === targetSym) {
        numericMap[v.symbol] = v.defaultVal;
        return;
      }
      const raw = (rawInputs[v.symbol] ?? '').trim().replace(',', '.');
      if (raw === '') {
        invalidFields.push(`Chưa nhập giá trị cho ${v.name}`);
        return;
      }
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        invalidFields.push(`Giá trị "${raw}" của ${v.name} không phải là số hợp lệ`);
        return;
      }
      numericMap[v.symbol] = num;
    });

    if (invalidFields.length > 0) {
      return {
        value: NaN,
        formattedSummary: '',
        error: invalidFields[0],
        steps: {
          given: 'Dữ liệu đầu vào chưa đầy đủ hoặc không hợp lệ.',
          unitConversion: '—',
          targetText: `Tìm ${selectedFormula.variables.find((v) => v.symbol === targetSym)?.name || targetSym}`,
          formulaLatex: selectedFormula.latexExpression,
          transformedLatex: '',
          substitutionLatex: '',
          conclusionText: invalidFields[0],
          conditionNote: selectedFormula.condition,
        },
      };
    }

    return selectedFormula.solve8Steps(targetSym, numericMap, decimals, scientific);
  }, [selectedFormula, targetSym, rawInputs, decimals, scientific, solveTick]);

  const handleResetInputs = () => {
    const next: Record<string, string> = {};
    selectedFormula.variables.forEach((v) => {
      next[v.symbol] = String(v.defaultVal);
    });
    setRawInputs(next);
    setSolveTick((t) => t + 1);
  };

  const handleCopyFormula = () => {
    navigator.clipboard?.writeText(`$$${selectedFormula.latexExpression}$$`);
    setCopiedKey('formula');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleCopySolution = () => {
    const s = parsedResult.steps;
    const text = [
      `BÀI TOÁN: ${selectedFormula.title}`,
      `1. Tóm tắt đề bài: ${s.given}`,
      `2. Đổi đơn vị: ${s.unitConversion}`,
      `3. Đại lượng cần tìm: ${s.targetText}`,
      `4. Công thức áp dụng: $${s.formulaLatex}$`,
      `5. Biến đổi công thức: $${s.transformedLatex}$`,
      `6. Thay số: $${s.substitutionLatex}$`,
      `7. Kết luận: ${s.conclusionText}`,
      `8. Điều kiện áp dụng: ${s.conditionNote}`,
    ].join('\n');
    navigator.clipboard?.writeText(text);
    setCopiedKey('solution');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleExportWord = () => {
    const s = parsedResult.steps;
    const html = `
      <h2>${selectedFormula.title}</h2>
      <p><strong>Chủ đề:</strong> Lớp ${selectedFormula.grade} · ${selectedFormula.chapter} · ${selectedFormula.topic}</p>
      <p><strong>1. Tóm tắt đề bài:</strong> ${s.given}</p>
      <p><strong>2. Đổi đơn vị:</strong> ${s.unitConversion}</p>
      <p><strong>3. Xác định đại lượng cần tìm:</strong> ${s.targetText}</p>
      <p><strong>4. Công thức áp dụng:</strong> $$${s.formulaLatex}$$</p>
      ${s.transformedLatex ? `<p><strong>5. Biến đổi công thức:</strong> $$${s.transformedLatex}$$</p>` : ''}
      ${s.substitutionLatex ? `<p><strong>6. Thay số chi tiết:</strong> $$${s.substitutionLatex}$$</p>` : ''}
      <p><strong>7. Tính toán và kết luận:</strong> ${s.conclusionText}</p>
      <p><strong>8. Giải thích điều kiện áp dụng:</strong> ${s.conditionNote}</p>
    `;
    exportWordDoc(`Lời giải: ${selectedFormula.title}`, html, `loi-giai-${selectedFormula.id}.docx`);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2.5">
            <Calculator className="w-6 h-6 text-sky-600 shrink-0" />
            Bộ giải & Phân tích Công thức Vật lý THPT (8 bước chuẩn)
          </h1>
          <p className="pls-body text-slate-600 mt-1">
            Công thức hiển thị chuẩn LaTeX/KaTeX, giải đa chiều (kể cả phương trình bậc hai thời gian t), kiểm tra điều kiện vật lý và xuất Word công thức OMML.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          className="hidden lg:inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 whitespace-nowrap shrink-0"
        >
          {sidebarOpen ? (
            <>
              <PanelLeftClose className="w-4 h-4" /> Thu gọn danh sách công thức
            </>
          ) : (
            <>
              <PanelLeftOpen className="w-4 h-4" /> Mở danh sách công thức
            </>
          )}
        </button>
      </div>

      {/* Responsive Mobile/Tablet Formula Selector */}
      <div className="lg:hidden bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <label className="block text-sm font-bold text-slate-800">Chọn công thức Vật lý:</label>
        <select
          value={selectedFormula.id}
          onChange={(e) => {
            const found = SOLVER_FORMULAS.find((f) => f.id === e.target.value);
            if (found) selectFormula(found);
          }}
          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900"
        >
          {SOLVER_FORMULAS.map((f) => (
            <option key={f.id} value={f.id}>
              [Lớp {f.grade}] {f.title} ({f.expression})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Collapsible Left Formula Catalog */}
        {sidebarOpen && (
          <aside className="hidden lg:flex lg:col-span-4 flex-col bg-white border border-slate-200 rounded-xl p-4 space-y-3 max-h-[820px]">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm công thức, chủ đề..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={gradeFilter}
                onChange={(e) => {
                  const val = e.target.value === 'all' ? 'all' : (Number(e.target.value) as GradeLevel);
                  setGradeFilter(val);
                  setChapterFilter('all');
                }}
                className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white"
              >
                <option value="all">Tất cả khối</option>
                <option value={10}>Vật lý 10</option>
                <option value={11}>Vật lý 11</option>
                <option value={12}>Vật lý 12</option>
              </select>

              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white"
              >
                <option value="all">Tất cả chương</option>
                {chapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-3">
              {groupedByTopic.length === 0 ? (
                <div className="text-sm text-slate-500 text-center py-6">
                  Không tìm thấy công thức phù hợp.
                </div>
              ) : (
                groupedByTopic.map(([groupName, items]) => {
                  const isClosed = !!collapsedTopics[groupName];
                  return (
                    <div key={groupName} className="border border-slate-200 rounded-xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedTopics((p) => ({ ...p, [groupName]: !p[groupName] }))
                        }
                        className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-left text-sm font-bold text-slate-800"
                      >
                        <span className="truncate">{groupName}</span>
                        {isClosed ? (
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" />
                        )}
                      </button>

                      {!isClosed && (
                        <div className="divide-y divide-slate-100">
                          {items.map((f) => {
                            const active = selectedFormula.id === f.id;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => selectFormula(f)}
                                className={`w-full text-left p-3.5 transition-colors space-y-1.5 ${
                                  active
                                    ? 'bg-sky-50 border-l-4 border-l-sky-600'
                                    : 'bg-white hover:bg-slate-50'
                                }`}
                              >
                                <div className="text-sm font-bold text-slate-900 leading-snug">
                                  {f.title}
                                </div>
                                <div className="text-indigo-800 overflow-x-auto py-0.5">
                                  <MathFormula tex={f.latexExpression} />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Main Workspace */}
        <div className={`${sidebarOpen ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-5`}>
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
            {/* Formula Title & LaTeX Display */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-sky-700">
                  Lớp {selectedFormula.grade} · {selectedFormula.chapter} · {selectedFormula.topic}
                </div>
                <h2 className="pls-section-title text-slate-900">{selectedFormula.title}</h2>
              </div>
              <div className="px-5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-indigo-900 pls-math-display">
                <MathFormula tex={selectedFormula.latexExpression} />
              </div>
            </div>

            {/* Step 1: Target variable */}
            <div className="space-y-2.5">
              <label className="block text-sm font-bold uppercase tracking-wide text-slate-700">
                1. Chọn đại lượng cần tìm
              </label>
              <div className="flex flex-wrap gap-2.5">
                {selectedFormula.variables.map((v) => {
                  const active = targetSym === v.symbol;
                  return (
                    <button
                      key={v.symbol}
                      type="button"
                      onClick={() => setTargetSym(v.symbol)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Tìm {v.name} ({v.unit})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Known Parameters */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="block text-sm font-bold uppercase tracking-wide text-slate-700">
                  2. Nhập giá trị các đại lượng đã biết
                </label>

                {/* Formatting & precision controls */}
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 font-medium">
                    <span>Số chữ số thập phân:</span>
                    <select
                      value={decimals}
                      onChange={(e) => setDecimals(Number(e.target.value))}
                      className="min-h-[38px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                    >
                      <option value={0}>0 (Nguyên)</option>
                      <option value={1}>1</option>
                      <option value={2}>2 (Mặc định)</option>
                      <option value={3}>3</option>
                      <option value={4}>4</option>
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scientific}
                      onChange={(e) => setScientific(e.target.checked)}
                      className="w-4 h-4 accent-sky-600"
                    />
                    <MathText content="Ký hiệu khoa học ($a \times 10^n$)" inline />
                  </label>
                </div>
              </div>

              {selectedFormula.id === 'f-10-01b' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {selectedFormula.variables
                    .filter((v) => ['v0', 'a', 't'].includes(v.symbol))
                    .map((v) => (
                      <div key={v.symbol} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <label className="block text-sm font-semibold text-slate-800">
                          {v.name} <span className="text-slate-500 font-normal">({v.unit})</span>
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={rawInputs[v.symbol] ?? ''}
                          onChange={(e) =>
                            setRawInputs((prev) => ({ ...prev, [v.symbol]: e.target.value }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-base text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {selectedFormula.variables
                    .filter((v) => v.symbol !== targetSym)
                    .map((v) => (
                      <div key={v.symbol} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <label className="block text-sm font-semibold text-slate-800">
                          {v.name} <span className="text-slate-500 font-normal">({v.unit})</span>
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={rawInputs[v.symbol] ?? ''}
                          onChange={(e) =>
                            setRawInputs((prev) => ({ ...prev, [v.symbol]: e.target.value }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-base text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSolveTick((t) => t + 1)}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700"
              >
                <Calculator className="w-4 h-4" /> Tính toán
              </button>
              <button
                type="button"
                onClick={handleResetInputs}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                <RotateCcw className="w-4 h-4" /> Làm lại
              </button>
              <button
                type="button"
                onClick={handleCopyFormula}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                {copiedKey === 'formula' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copiedKey === 'formula' ? 'Đã sao chép CT' : 'Sao chép công thức'}
              </button>
              <button
                type="button"
                onClick={handleCopySolution}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                {copiedKey === 'solution' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copiedKey === 'solution' ? 'Đã sao chép lời giải' : 'Sao chép lời giải'}
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                <Download className="w-4 h-4" /> Xuất Word (OMML)
              </button>
              <button
                type="button"
                onClick={() => onOpenExperiment(selectedFormula.relatedExperimentId)}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                <FlaskConical className="w-4 h-4" /> Mở thí nghiệm liên quan
              </button>
            </div>
          </div>

          {/* Result & 8-Step Solution */}
          {parsedResult.error ? (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-base font-bold text-amber-950">Không thể thực hiện phép tính</div>
                <div className="text-sm text-amber-900 leading-relaxed">
                  <MathText content={parsedResult.error} />
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
              {/* Highlighted Answer */}
              <div className="p-5 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold uppercase tracking-wide text-sky-800">
                    Kết quả tính toán chính xác
                  </div>
                  <div className="text-[1.85rem] leading-tight font-extrabold font-mono text-slate-950 mt-1">
                    {parsedResult.formattedSummary || formatViNumber(parsedResult.value, decimals, scientific)}
                  </div>
                </div>
                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-sky-300 text-sm font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <ChevronLeft className="w-4 h-4" /> Danh sách công thức
                  </button>
                )}
              </div>

              {/* 8-Step Structured Solution */}
              <div className="space-y-3">
                <h3 className="pls-feature-title text-slate-900">
                  Lời giải chi tiết theo 8 bước sư phạm
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-sm font-bold text-sky-800">Bước 1. Tóm tắt đề bài</div>
                    <div className="pls-solution-text text-slate-800">{parsedResult.steps.given}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-sm font-bold text-sky-800">Bước 2. Đổi đơn vị (nếu cần)</div>
                    <div className="pls-solution-text text-slate-800">{parsedResult.steps.unitConversion}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1 md:col-span-2">
                    <div className="text-sm font-bold text-sky-800">Bước 3. Xác định đại lượng cần tìm</div>
                    <div className="pls-solution-text text-slate-800 font-semibold">
                      {parsedResult.steps.targetText}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                  <div className="text-sm font-bold text-indigo-900">Bước 4. Công thức áp dụng</div>
                  <div className="pls-math-display text-indigo-950 overflow-x-auto py-1">
                    <MathFormula tex={parsedResult.steps.formulaLatex} displayMode />
                  </div>
                </div>

                {parsedResult.steps.transformedLatex && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="text-sm font-bold text-slate-900">Bước 5. Biến đổi công thức</div>
                    <div className="pls-math-display text-slate-950 overflow-x-auto py-1">
                      <MathFormula tex={parsedResult.steps.transformedLatex} displayMode />
                    </div>
                  </div>
                )}

                {parsedResult.steps.substitutionLatex && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="text-sm font-bold text-slate-900">Bước 6. Thay số chi tiết</div>
                    <div className="pls-math-display text-slate-950 overflow-x-auto py-1">
                      <MathFormula tex={parsedResult.steps.substitutionLatex} displayMode />
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <div className="text-sm font-bold text-emerald-900">Bước 7. Tính toán và kết luận</div>
                  <div className="pls-solution-text text-emerald-950 font-semibold">
                    {parsedResult.steps.conclusionText}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                  <div className="text-sm font-bold text-amber-900">Bước 8. Giải thích điều kiện áp dụng</div>
                  <div className="pls-solution-text text-amber-950">{parsedResult.steps.conditionNote}</div>
                </div>
              </div>

              {/* Synced SVG Graph */}
              {parsedResult.graphSeries && parsedResult.graphSeries.points.length >= 2 && (
                <SolverSvgGraph series={parsedResult.graphSeries} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const SolverSvgGraph: React.FC<{
  series: NonNullable<import('../../types/physics').SolverStepResult['graphSeries']>;
}> = ({ series }) => {
  const w = 640;
  const h = 240;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 40;

  const xs = series.points.map((p) => p.x);
  const ys = series.points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) === minX ? minX + 1 : Math.max(...xs);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(1, ...ys) === minY ? minY + 1 : Math.max(...ys);

  const mapX = (x: number) => padL + ((x - minX) / (maxX - minX)) * (w - padL - padR);
  const mapY = (y: number) => h - padB - ((y - minY) / (maxY - minY)) * (h - padT - padB);

  const pathD = series.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapY(p.y).toFixed(1)}`)
    .join(' ');

  const zeroY = mapY(0);

  return (
    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
      <div className="text-sm font-bold text-slate-900">{series.title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-2xl bg-white rounded-lg border border-slate-200">
        {/* Horizontal grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const yVal = minY + t * (maxY - minY);
          const py = mapY(yVal);
          return (
            <g key={t}>
              <line x1={padL} y1={py} x2={w - padR} y2={py} stroke="#e2e8f0" strokeDasharray="3,3" />
              <text x={padL - 8} y={py + 4} textAnchor="end" fontSize="11" fill="#475569">
                {formatViNumber(yVal, 1)}
              </text>
            </g>
          );
        })}

        {/* Zero axis */}
        {zeroY >= padT && zeroY <= h - padB && (
          <line x1={padL} y1={zeroY} x2={w - padR} y2={zeroY} stroke="#64748b" strokeWidth="1.2" />
        )}
        <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#475569" strokeWidth="1.5" />
        <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#475569" strokeWidth="1.5" />

        {/* Curve */}
        <path d={pathD} fill="none" stroke="#0284c7" strokeWidth="2.8" />
        {series.points.map((p, i) => (
          <circle key={i} cx={mapX(p.x)} cy={mapY(p.y)} r="3.5" fill="#0369a1" />
        ))}

        {/* Axis labels */}
        <text x={w - padR} y={h - 10} textAnchor="end" fontSize="12" fontWeight="600" fill="#0f172a">
          {series.xLabel}
        </text>
        <text x={padL + 6} y={padT + 10} textAnchor="start" fontSize="12" fontWeight="600" fill="#0f172a">
          {series.yLabel}
        </text>
      </svg>
    </div>
  );
};
