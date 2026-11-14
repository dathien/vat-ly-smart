import React, { useEffect, useState } from 'react';
import { ClipboardList, Copy, Download, FileText, Printer, Sigma } from 'lucide-react';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { QuestionItem } from '../../types/physics';
import { exportWordDoc, printWorksheet } from '../../utils/exportUtils';
import { MathFormula, MathText } from '../common/MathText';
import { PhysicsMathEditor } from '../common/PhysicsMathEditor';
import { PhysicsRichEditor } from '../common/PhysicsRichEditor';
import { PhysicsTeachingBoard } from './PhysicsTeachingBoard';

interface MaterialToolsProps {
  section: 'formula-editor' | 'whiteboard' | 'worksheets' | 'lab-sheets';
  questions: QuestionItem[];
}

const FORMULA_TEMPLATES = [
  { label: 'Độ dịch chuyển thẳng BĐĐ', expr: 'd = v_0 t + \\frac{1}{2} a t^2' },
  { label: 'Chu kỳ con lắc đơn', expr: 'T = 2\\pi \\sqrt{\\frac{l}{g}}' },
  { label: 'Khoảng vân khe Young', expr: 'i = \\frac{\\lambda D}{a}' },
  { label: 'Định luật Ohm toàn mạch', expr: 'I = \\frac{\\mathscr{E}}{R_N + r}' },
  { label: 'Khí lí tưởng Clapeyron', expr: 'p V = n R T' },
  { label: 'Định luật phóng xạ', expr: 'N(t) = N_0 \\cdot 2^{-\\frac{t}{T}}' },
];

export const MaterialToolsViews: React.FC<MaterialToolsProps> = ({ section, questions }) => {
  // Formula Editor state
  const [formulaText, setFormulaText] = useState('e_c = - N \\frac{\\Delta \\Phi}{\\Delta t}');
  const [formulaNote, setFormulaNote] = useState('Suất điện động cảm ứng Faraday — Vật lý 12');
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Worksheet & Lab-sheet state
  const [selectedExpId, setSelectedExpId] = useState(ALL_EXPERIMENTS[0].id);
  const [wsTitle, setWsTitle] = useState('PHIẾU HỌC TẬP VẬT LÝ — KHÁM PHÁ KIẾN THỨC');
  const [wsClass, setWsClass] = useState('Lớp 11A1 — Năm học 2025–2026');
  const [wsObjective, setWsObjective] = useState('');
  const [wsTasks, setWsTasks] = useState('');

  const selectedExp = ALL_EXPERIMENTS.find((e) => e.id === selectedExpId) || ALL_EXPERIMENTS[0];

  useEffect(() => {
    setWsObjective(selectedExp.problemStatement);
    setWsTasks(
      [
        `1. Dự đoán hiện tượng: ${selectedExp.predictionPrompt}`,
        `2. Dụng cụ sử dụng: ${selectedExp.apparatusList.join(', ')}.`,
        `3. Tiến hành đo ít nhất 3 bộ tham số khác nhau, ghi số liệu (${selectedExp.primaryMetricLabel} và ${selectedExp.secondaryMetricLabel}).`,
        `4. Vận dụng công thức ${selectedExp.formulas.map((f) => f.expr).join('; ')} để giải thích kết quả.`,
      ].join('\n')
    );
  }, [selectedExp]);

  if (section === 'formula-editor') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            <Sigma className="w-6 h-6 text-indigo-600" />
            Trình soạn thảo Công thức Vật lý trực quan (MathLive / Word OMML)
          </h1>
          <p className="pls-body text-slate-600 mt-1">
            Soạn nhanh biểu thức Vật lý trực tiếp bằng MathLive (không hiện mã LaTeX thô) và xuất file Word (.docx) kèm phương trình OMML.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <PhysicsMathEditor
              label="Khung soạn thảo công thức trực quan"
              value={formulaText}
              onChange={setFormulaText}
            />

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Ghi chú tên công thức</label>
              <input
                value={formulaNote}
                onChange={(e) => setFormulaNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <div className="pls-math-display text-indigo-950 overflow-x-auto">
                <MathFormula tex={formulaText} displayMode />
              </div>
              <div className="text-sm text-slate-600">{formulaNote}</div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(`$${formulaText}$`);
                  setCopiedNotice(true);
                  setTimeout(() => setCopiedNotice(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Copy className="w-4 h-4" /> {copiedNotice ? 'Đã sao chép công thức!' : 'Sao chép công thức'}
              </button>
              <button
                onClick={() =>
                  exportWordDoc(
                    'Công thức Vật lý',
                    `<p style="text-align:center;">$$${formulaText}$$</p><p style="text-align:center;">${formulaNote}</p>`,
                    'cong-thuc-vat-ly.docx'
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                <Download className="w-4 h-4" /> Xuất Word (.docx)
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="text-sm font-bold uppercase tracking-wider text-slate-700">Mẫu công thức nhanh</div>
            <div className="space-y-2.5">
              {FORMULA_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  onClick={() => {
                    setFormulaText(tpl.expr);
                    setFormulaNote(tpl.label);
                  }}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 space-y-1.5"
                >
                  <div className="text-sm font-bold text-slate-800">{tpl.label}</div>
                  <div className="text-indigo-900 overflow-x-auto">
                    <MathFormula tex={tpl.expr} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'whiteboard') {
    return <PhysicsTeachingBoard questions={questions} />;
  }

  // section === 'worksheets' | 'lab-sheets'
  const isLabSheet = section === 'lab-sheets';
  const buildSheetHtml = () => `
    <p><strong>Đơn vị / Lớp:</strong> ${wsClass}</p>
    <p><strong>Thí nghiệm liên kết:</strong> [${selectedExp.code}] ${selectedExp.title}</p>
    <h2>I. Vấn đề nghiên cứu & Mục tiêu</h2>
    <div>${wsObjective}</div>
    <h2>II. Nhiệm vụ thực hành của học sinh</h2>
    <div>${wsTasks}</div>
    <h2>III. Bảng ghi kết quả đo đạc</h2>
    <table>
      <thead>
        <tr>
          <th>Lần đo</th>
          <th>${selectedExp.primaryMetricLabel} (${selectedExp.primaryMetricUnit})</th>
          <th>${selectedExp.secondaryMetricLabel} (${selectedExp.secondaryMetricUnit})</th>
          <th>Nhận xét / Sai số</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>1</td><td></td><td></td><td></td></tr>
        <tr><td>2</td><td></td><td></td><td></td></tr>
        <tr><td>3</td><td></td><td></td><td></td></tr>
        <tr><td>4</td><td></td><td></td><td></td></tr>
      </tbody>
    </table>
    <h2>IV. Kết luận khoa học & Vận dụng</h2>
    <p>........................................................................................................................</p>
    <p>........................................................................................................................</p>
  `;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
            {isLabSheet ? <ClipboardList className="w-6 h-6 text-emerald-600 shrink-0" /> : <FileText className="w-6 h-6 text-sky-600 shrink-0" />}
            {isLabSheet ? 'Trình tạo Phiếu thực hành Thí nghiệm' : 'Trình tạo Phiếu học tập theo Chủ đề'}
          </h1>
          <p className="pls-body text-slate-600 mt-1">
            Tạo nhanh phiếu học tập / phiếu báo cáo thực hành gắn với 96 thí nghiệm ảo, soạn thảo công thức trực tiếp và xuất Word OMML.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => printWorksheet(isLabSheet ? `PHIẾU THỰC HÀNH: ${selectedExp.title}` : wsTitle, buildSheetHtml())}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" /> In / Xuất PDF
          </button>
          <button
            onClick={() =>
              exportWordDoc(
                isLabSheet ? `PHIẾU THỰC HÀNH: ${selectedExp.title}` : wsTitle,
                buildSheetHtml(),
                isLabSheet ? `phieu-thuc-hanh-${selectedExp.id}.docx` : `phieu-hoc-tap-${selectedExp.id}.docx`
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Xuất Word (.docx)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Chọn bài thí nghiệm liên kết</label>
            <select
              value={selectedExpId}
              onChange={(e) => setSelectedExpId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              {ALL_EXPERIMENTS.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  [{ex.code}] {ex.title}
                </option>
              ))}
            </select>
          </div>
          {!isLabSheet && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Tiêu đề phiếu</label>
              <input
                value={wsTitle}
                onChange={(e) => setWsTitle(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Lớp / Thông tin học sinh</label>
            <input
              value={wsClass}
              onChange={(e) => setWsClass(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <PhysicsRichEditor
              label="Vấn đề & Mục tiêu"
              value={wsObjective}
              onChange={setWsObjective}
              minHeightPx={90}
              placeholder="Nhập vấn đề nghiên cứu và mục tiêu..."
            />
          </div>
          <div>
            <PhysicsRichEditor
              label="Nội dung nhiệm vụ"
              value={wsTasks}
              onChange={setWsTasks}
              minHeightPx={140}
              placeholder="Nhập nhiệm vụ thực hành..."
            />
          </div>
        </div>

        {/* Live Document Preview */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="text-center border-b border-slate-200 pb-3">
            <div className="pls-section-title uppercase text-slate-900">
              {isLabSheet ? `PHIẾU THỰC HÀNH: ${selectedExp.title}` : wsTitle}
            </div>
            <div className="text-sm text-slate-600 mt-1">{wsClass} · Mã thí nghiệm: {selectedExp.code}</div>
          </div>

          <div className="space-y-1.5 pls-body text-slate-800">
            <div className="font-bold text-slate-900">I. Vấn đề nghiên cứu</div>
            <MathText content={wsObjective} />
          </div>

          <div className="space-y-1.5 pls-body text-slate-800">
            <div className="font-bold text-slate-900">II. Quy trình thực hiện</div>
            <MathText content={wsTasks} />
          </div>

          <div className="space-y-2 text-sm text-slate-800">
            <div className="font-bold text-slate-900">III. Bảng ghi kết quả đo</div>
            <table className="w-full border-collapse border border-slate-300 text-sm">
              <thead>
                <tr className="bg-slate-50">
                  <th className="border border-slate-300 p-2 text-left">Lần đo</th>
                  <th className="border border-slate-300 p-2 text-left">
                    {selectedExp.primaryMetricLabel} ({selectedExp.primaryMetricUnit})
                  </th>
                  <th className="border border-slate-300 p-2 text-left">
                    {selectedExp.secondaryMetricLabel} ({selectedExp.secondaryMetricUnit})
                  </th>
                  <th className="border border-slate-300 p-2 text-left">Nhận xét</th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4].map((n) => (
                  <tr key={n}>
                    <td className="border border-slate-300 p-2 font-mono">{n}</td>
                    <td className="border border-slate-300 p-2 h-8"></td>
                    <td className="border border-slate-300 p-2"></td>
                    <td className="border border-slate-300 p-2"></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
