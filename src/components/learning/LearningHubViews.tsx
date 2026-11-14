import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Calculator, CheckCircle2, Compass, FlaskConical, RefreshCw, Search, Sigma, XCircle } from 'lucide-react';
import { ENCYCLOPEDIA_DATA, QUESTION_BANK_DATA } from '../../data/knowledgeAndBank';
import { LAB_CATEGORIES } from '../../data/experiments';
import { SOLVER_FORMULAS } from '../../data/physicsSolverData';
import { GradeLevel, LabCategory, NavSectionId, QuestionItem } from '../../types/physics';
import { MathFormula, MathText } from '../common/MathText';
import { PhysicsSolverView } from './PhysicsSolverView';

interface LearningHubProps {
  section: 'encyclopedia' | 'formulas' | 'solver' | 'unit-converter' | 'practice';
  questions?: QuestionItem[];
  onOpenExperiment: (expId: string) => void;
  onNavigate: (sec: NavSectionId) => void;
}

const UNIT_CATEGORIES = [
  {
    id: 'length',
    name: 'Chiều dài / Bước sóng',
    units: [
      { id: 'm', label: 'mét (m)', factor: 1 },
      { id: 'km', label: 'kilômét (km)', factor: 1000 },
      { id: 'cm', label: 'xentimét (cm)', factor: 0.01 },
      { id: 'mm', label: 'milimét (mm)', factor: 0.001 },
      { id: 'um', label: 'micrômét (μm)', factor: 1e-6 },
      { id: 'nm', label: 'nanômét (nm)', factor: 1e-9 },
    ],
  },
  {
    id: 'speed',
    name: 'Vận tốc / Tốc độ',
    units: [
      { id: 'ms', label: 'm/s', factor: 1 },
      { id: 'kmh', label: 'km/h', factor: 1 / 3.6 },
      { id: 'cms', label: 'cm/s', factor: 0.01 },
    ],
  },
  {
    id: 'energy',
    name: 'Công / Năng lượng',
    units: [
      { id: 'J', label: 'Joule (J)', factor: 1 },
      { id: 'kJ', label: 'kilôJoule (kJ)', factor: 1000 },
      { id: 'cal', label: 'calo (cal)', factor: 4.184 },
      { id: 'kWh', label: 'kWh', factor: 3.6e6 },
      { id: 'eV', label: 'electron-volt (eV)', factor: 1.602176634e-19 },
      { id: 'MeV', label: 'MeV', factor: 1.602176634e-13 },
    ],
  },
  {
    id: 'pressure',
    name: 'Áp suất',
    units: [
      { id: 'Pa', label: 'Pascal (Pa)', factor: 1 },
      { id: 'kPa', label: 'kilôPascal (kPa)', factor: 1000 },
      { id: 'atm', label: 'atm', factor: 101325 },
      { id: 'bar', label: 'bar', factor: 100000 },
      { id: 'mmHg', label: 'mmHg', factor: 133.322 },
    ],
  },
  {
    id: 'temperature',
    name: 'Nhiệt độ',
    units: [
      { id: 'C', label: 'Độ C (°C)', factor: 1 },
      { id: 'K', label: 'Kelvin (K)', factor: 1 },
      { id: 'F', label: 'Độ F (°F)', factor: 1 },
    ],
  },
  {
    id: 'electric',
    name: 'Điện tích & Điện dung',
    units: [
      { id: 'C', label: 'Coulomb (C)', factor: 1 },
      { id: 'mC', label: 'mC (10⁻³ C)', factor: 1e-3 },
      { id: 'uC', label: 'μC (10⁻⁶ C)', factor: 1e-6 },
      { id: 'nC', label: 'nC (10⁻⁹ C)', factor: 1e-9 },
    ],
  },
  {
    id: 'magnetic',
    name: 'Cảm ứng từ & Tần số',
    units: [
      { id: 'T', label: 'Tesla (T)', factor: 1 },
      { id: 'mT', label: 'miliTesla (mT)', factor: 1e-3 },
      { id: 'G', label: 'Gauss (G)', factor: 1e-4 },
    ],
  },
  {
    id: 'radiation',
    name: 'Độ phóng xạ',
    units: [
      { id: 'Bq', label: 'Becquerel (Bq)', factor: 1 },
      { id: 'kBq', label: 'kBq', factor: 1000 },
      { id: 'Ci', label: 'Curie (Ci)', factor: 3.7e10 },
      { id: 'mCi', label: 'mCi', factor: 3.7e7 },
    ],
  },
];

export const LearningHubViews: React.FC<LearningHubProps> = ({
  section,
  questions,
  onOpenExperiment,
  onNavigate,
}) => {
  const [encQuery, setEncQuery] = useState('');
  const [encCat, setEncCat] = useState<LabCategory | 'all'>('all');

  const [formulaGrade, setFormulaGrade] = useState<GradeLevel | 'all'>('all');
  const [selectedSolverFormulaId, setSelectedSolverFormulaId] = useState<string | null>(SOLVER_FORMULAS[0].id);

  // Unit converter state
  const [unitCatId, setUnitCatId] = useState('length');
  const [unitInputVal, setUnitInputVal] = useState('1');
  const [fromUnitId, setFromUnitId] = useState('um');
  const [toUnitId, setToUnitId] = useState('m');

  // Practice quiz state
  const [practiceGrade, setPracticeGrade] = useState<GradeLevel | 'all'>('all');
  const [mcAnswers, setMcAnswers] = useState<Record<string, number>>({});
  const [tfAnswers, setTfAnswers] = useState<Record<string, (boolean | null)[]>>({});
  const [shortAnswers, setShortAnswers] = useState<Record<string, string>>({});
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});

  const filteredEncyclopedia = useMemo(() => {
    const q = encQuery.trim().toLowerCase();
    return ENCYCLOPEDIA_DATA.filter((item) => {
      if (encCat !== 'all' && item.category !== encCat) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.keyLaw.toLowerCase().includes(q)
      );
    });
  }, [encQuery, encCat]);

  const filteredFormulas = useMemo(() => {
    return SOLVER_FORMULAS.filter((f) => formulaGrade === 'all' || f.grade === formulaGrade);
  }, [formulaGrade]);

  const activeUnitCategory = UNIT_CATEGORIES.find((c) => c.id === unitCatId) || UNIT_CATEGORIES[0];

  const convertedValue = useMemo(() => {
    const val = Number(unitInputVal);
    if (!Number.isFinite(val)) return '—';
    if (activeUnitCategory.id === 'temperature') {
      let celsius = val;
      if (fromUnitId === 'K') celsius = val - 273.15;
      else if (fromUnitId === 'F') celsius = ((val - 32) * 5) / 9;

      let out = celsius;
      if (toUnitId === 'K') out = celsius + 273.15;
      else if (toUnitId === 'F') out = (celsius * 9) / 5 + 32;
      return out.toFixed(2);
    }
    const fromU = activeUnitCategory.units.find((u) => u.id === fromUnitId) || activeUnitCategory.units[0];
    const toU = activeUnitCategory.units.find((u) => u.id === toUnitId) || activeUnitCategory.units[0];
    const res = (val * fromU.factor) / toU.factor;
    if (Math.abs(res) > 0 && (Math.abs(res) < 1e-4 || Math.abs(res) >= 1e7)) {
      return res.toExponential(4);
    }
    return Number(res.toPrecision(6)).toString();
  }, [activeUnitCategory, unitInputVal, fromUnitId, toUnitId]);

  const practicePool = questions && questions.length > 0 ? questions : QUESTION_BANK_DATA;
  const practiceQuestions = useMemo(() => {
    return practicePool.filter((q) => practiceGrade === 'all' || q.grade === practiceGrade);
  }, [practicePool, practiceGrade]);

  if (section === 'encyclopedia') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-sky-600 shrink-0" />
              Bách khoa Vật lý THPT (GDPT 2018)
            </h1>
            <p className="pls-body text-slate-600 mt-1">
              Tra cứu nhanh định nghĩa, định luật, biểu thức chuẩn và mở thẳng thí nghiệm kiểm chứng tương ứng.
            </p>
          </div>
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={encQuery}
              onChange={(e) => setEncQuery(e.target.value)}
              placeholder="Tìm khái niệm, định luật..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setEncCat('all')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-sm font-semibold ${
              encCat === 'all' ? 'bg-sky-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả chủ đề
          </button>
          {LAB_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setEncCat(c.id)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-sm font-semibold ${
                encCat === c.id ? 'bg-sky-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {c.shortName}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEncyclopedia.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 text-sm text-slate-500 mb-1.5">
                  <span className="font-semibold text-sky-700">Lớp {item.grade}</span>
                  <span>{LAB_CATEGORIES.find((c) => c.id === item.category)?.shortName}</span>
                </div>
                <h2 className="pls-feature-title text-slate-900">{item.term}</h2>
                <p className="pls-body text-slate-800 mt-1.5">{item.summary}</p>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.details}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <code className="text-sm font-mono font-semibold text-indigo-800 bg-indigo-50 px-3 py-1.5 rounded-lg">
                  {item.keyLaw}
                </code>
                {item.relatedExperimentId && (
                  <button
                    onClick={() => onOpenExperiment(item.relatedExperimentId!)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-sm font-semibold text-sky-700 hover:bg-sky-50"
                  >
                    <FlaskConical className="w-4 h-4" /> Mở thí nghiệm <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'formulas') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
              <Sigma className="w-6 h-6 text-indigo-600 shrink-0" />
              Kho Công thức Vật lý THPT (Lớp 10 – 11 – 12)
            </h1>
            <p className="pls-body text-slate-600 mt-1">
              Hệ thống công thức trọng tâm hiển thị bằng LaTeX/KaTeX kèm đơn vị SI, điều kiện áp dụng và nút mở thẳng vào Bộ giải 8 bước.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(['all', 10, 11, 12] as const).map((g) => (
              <button
                key={g}
                onClick={() => setFormulaGrade(g)}
                className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap ${
                  formulaGrade === g
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {g === 'all' ? 'Tất cả' : `Lớp ${g}`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFormulas.map((f) => (
            <div key={f.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-indigo-700">
                  Lớp {f.grade} · {f.topic}
                </div>
                <h2 className="pls-feature-title text-slate-900 mt-1">{f.title}</h2>
                <div className="my-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-indigo-950 pls-math-display overflow-x-auto">
                  <MathFormula tex={f.latexExpression} displayMode />
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{f.condition}</p>
                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                  {f.variables.map((v) => (
                    <div key={v.symbol} className="text-sm text-slate-700 flex justify-between gap-2">
                      <span>{v.name}</span>
                      <span className="font-mono font-semibold text-slate-600">{v.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedSolverFormulaId(f.id);
                  onNavigate('solver');
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-sm font-bold hover:bg-sky-100 inline-flex items-center justify-center gap-2"
              >
                <Calculator className="w-4 h-4" /> Giải bằng Bộ tính toán
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'solver') {
    return (
      <PhysicsSolverView
        initialFormulaId={selectedSolverFormulaId}
        onOpenExperiment={onOpenExperiment}
      />
    );
  }

  if (section === 'unit-converter') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            <Compass className="w-6 h-6 text-cyan-600" />
            Công cụ Đổi đơn vị Vật lý đa đại lượng
          </h1>
          <p className="pls-body text-slate-600 mt-1">
            Chuyển đổi chính xác giữa đơn vị chuẩn SI và đơn vị thực tế trong các bài tập Vật lý 10, 11, 12.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {UNIT_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setUnitCatId(c.id);
                setFromUnitId(c.units[0].id);
                setToUnitId(c.units[1]?.id || c.units[0].id);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold ${
                unitCatId === c.id
                  ? 'bg-cyan-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3 items-end">
            <div className="md:col-span-3 space-y-2">
              <label className="block text-sm font-semibold text-slate-700">Giá trị nguồn</label>
              <input
                type="number"
                step="any"
                value={unitInputVal}
                onChange={(e) => setUnitInputVal(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-300 font-mono text-base focus:outline-none focus:border-cyan-500"
              />
              <select
                value={fromUnitId}
                onChange={(e) => setFromUnitId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-slate-50"
              >
                {activeUnitCategory.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex justify-center pb-1">
              <button
                onClick={() => {
                  const tmp = fromUnitId;
                  setFromUnitId(toUnitId);
                  setToUnitId(tmp);
                }}
                className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 flex items-center justify-center"
                title="Đảo chiều đơn vị"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="md:col-span-3 space-y-2">
              <label className="block text-sm font-semibold text-slate-700">Kết quả quy đổi</label>
              <div className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-cyan-200 bg-cyan-50 font-mono text-lg font-bold text-cyan-900">
                {convertedValue}
              </div>
              <select
                value={toUnitId}
                onChange={(e) => setToUnitId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-slate-50"
              >
                {activeUnitCategory.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // section === 'practice'
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900">Bài tập Luyện tập & Tự kiểm tra</h1>
          <p className="pls-body text-slate-600 mt-1">
            Đa dạng 3 định dạng chuẩn GDPT 2018: Trắc nghiệm nhiều lựa chọn, Đúng/Sai 4 ý và Trả lời ngắn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(['all', 10, 11, 12] as const).map((g) => (
            <button
              key={g}
              onClick={() => setPracticeGrade(g)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap ${
                practiceGrade === g
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {g === 'all' ? 'Tất cả' : `Lớp ${g}`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {practiceQuestions.map((q, idx) => {
          const isChecked = !!checkedQuestions[q.id];
          const normalizedUserShort = (shortAnswers[q.id] || '').trim().replace(',', '.');
          const normalizedExpected = (q.shortAnswer || '').trim().replace(',', '.');
          const isShortMatch = (() => {
            if (!normalizedUserShort) return false;
            if (normalizedUserShort === normalizedExpected) return true;
            const uNum = Number(normalizedUserShort);
            const eNum = Number(normalizedExpected);
            if (Number.isFinite(uNum) && Number.isFinite(eNum)) {
              return Math.abs(uNum - eNum) <= (q.tolerance ?? 1e-6);
            }
            return false;
          })();

          return (
            <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span className="font-bold text-sky-700">
                  Câu {idx + 1} · Lớp {q.grade} · {q.chapter}
                </span>
                <span className="font-medium text-slate-700">
                  {q.format === 'trac-nghiem'
                    ? 'Trắc nghiệm 4 lựa chọn'
                    : q.format === 'dung-sai'
                    ? 'Trắc nghiệm Đúng / Sai'
                    : 'Trả lời ngắn'}
                </span>
              </div>

              <div className="pls-question-text font-semibold text-slate-900">
                <MathText content={q.prompt} />
              </div>

              {q.formulaLatex && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center overflow-x-auto">
                  <MathFormula tex={q.formulaLatex} displayMode />
                </div>
              )}

              {q.format === 'trac-nghiem' && q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oi) => {
                    const chosen = mcAnswers[q.id] === oi;
                    const right = isChecked && q.correctIndex === oi;
                    const wrong = isChecked && chosen && q.correctIndex !== oi;
                    return (
                      <button
                        key={oi}
                        onClick={() => setMcAnswers((p) => ({ ...p, [q.id]: oi }))}
                        className={`text-left min-h-[44px] px-4 py-2.5 rounded-xl border pls-option-text transition-colors ${
                          right
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                            : wrong
                            ? 'bg-rose-50 border-rose-400 text-rose-950'
                            : chosen
                            ? 'bg-sky-50 border-sky-400 text-sky-950 font-medium'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <span className="font-mono font-bold mr-2">{String.fromCharCode(65 + oi)}.</span>
                        <MathText content={opt} inline />
                      </button>
                    );
                  })}
                </div>
              )}

              {q.format === 'dung-sai' && q.options && (
                <div className="space-y-2.5">
                  {q.options.map((stmt, si) => {
                    const curArr = tfAnswers[q.id] || [null, null, null, null];
                    const val = curArr[si];
                    const expected = q.trueFalseAnswers?.[si];
                    const itemNote = q.trueFalseSolutions?.[si];
                    return (
                      <div key={si} className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 pls-option-text">
                          <span className="text-slate-900 flex-1">
                            <MathText content={stmt} inline />
                          </span>
                          <div className="flex items-center gap-2">
                            {([true, false] as const).map((b) => (
                              <button
                                key={String(b)}
                                onClick={() => {
                                  const next = [...curArr];
                                  next[si] = b;
                                  setTfAnswers((p) => ({ ...p, [q.id]: next }));
                                }}
                                className={`min-h-[38px] px-3.5 py-1 rounded-lg text-sm font-semibold border ${
                                  val === b
                                    ? 'bg-sky-600 text-white border-sky-600'
                                    : 'bg-white text-slate-700 border-slate-300'
                                }`}
                              >
                                {b ? 'Đúng' : 'Sai'}
                              </button>
                            ))}
                            {isChecked && (
                              <span className="ml-1">
                                {val === expected ? (
                                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                ) : (
                                  <XCircle className="w-5 h-5 text-rose-600" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        {isChecked && itemNote && (
                          <div className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                            <span className="font-semibold">Giải thích ý {String.fromCharCode(97 + si)}: </span>
                            <MathText content={itemNote} inline />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {q.format === 'tra-loi-ngan' && (
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    value={shortAnswers[q.id] || ''}
                    onChange={(e) => setShortAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder="Nhập đáp số..."
                    className="w-64 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-base focus:outline-none focus:border-sky-500"
                  />
                  {q.shortUnit && <span className="text-sm font-semibold text-slate-700">{q.shortUnit}</span>}
                  {isChecked && (
                    <span
                      className={`text-sm font-bold ${isShortMatch ? 'text-emerald-700' : 'text-rose-700'}`}
                    >
                      Đáp án chuẩn: {q.shortAnswer} {q.shortUnit || ''}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={() => setCheckedQuestions((p) => ({ ...p, [q.id]: true }))}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700"
                >
                  Kiểm tra đáp án
                </button>
              </div>

              {isChecked && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 pls-solution-text text-emerald-950">
                  <span className="font-bold">Hướng dẫn giải: </span>
                  <MathText content={q.solution} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
