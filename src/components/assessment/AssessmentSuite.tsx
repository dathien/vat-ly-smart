import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Save,
  Shuffle,
} from 'lucide-react';
import {
  ExamPaper,
  ExamResult,
  ExamSet,
  GradeLevel,
  QuestionFormat,
  QuestionItem,
  StudentRecord,
  UserAccount,
} from '../../types/physics';
import {
  buildMasterAnswerKeyMatrix,
  formatCodePreviewList,
  generateMultiCodeExamSet,
  validateMultiCodeSetup,
} from '../../utils/examShuffleEngine';
import {
  computeExamTotalScore,
  getQuestionScore,
  resolveExamQuestions,
  scoreTrueFalseQuestion,
} from '../../utils/examSync';
import {
  exportCSVExcel,
  exportExamSetDocxZip,
  exportExamSetPackageZip,
  exportExamToDocx,
  exportExamToPdfFile,
  exportMasterAnswerKeyToDocx,
  exportMasterAnswerKeyToPdfFile,
  exportMasterAnswerKeyToXlsx,
  exportMergedExamSetToDocx,
  exportMergedExamSetToPdfFile,
  exportWordDoc,
  printMasterAnswerKeyA4,
} from '../../utils/exportUtils';
import { MathText } from '../common/MathText';
import { ExamBuilderWizard } from './ExamBuilderWizard';
import { ExamRepositorySuite } from './ExamRepositorySuite';
import { QuestionBankWorkspace } from './QuestionBankWorkspace';

interface AssessmentSuiteProps {
  section:
    | 'question-bank'
    | 'exam-matrix'
    | 'exam-specs'
    | 'exam-builder'
    | 'exam-repo'
    | 'exam-shuffle'
    | 'answer-sheet'
    | 'results';
  currentUser: UserAccount;
  questions: QuestionItem[];
  onAddQuestion: (q: QuestionItem) => void;
  onUpdateQuestion: (q: QuestionItem) => void;
  onDeleteQuestion: (id: string) => void;
  exams: ExamPaper[];
  examSets: ExamSet[];
  onAddExam: (exam: ExamPaper) => void;
  onAddExamBatch: (newExams: ExamPaper[], newSet?: ExamSet) => void;
  onAppendToExamSet: (setId: string, newExams: ExamPaper[]) => void;
  onUpdateExam: (exam: ExamPaper) => void;
  onUpdateExamSet: (updatedSet: ExamSet) => void;
  onDeleteExam: (id: string) => void;
  onDeleteExamsBatch: (ids: string[], removeSetId?: string) => void;
  results: ExamResult[];
  onAddResult: (res: ExamResult) => void;
  students: StudentRecord[];
}

const FORMAT_LABELS: Record<QuestionFormat, string> = {
  'trac-nghiem': 'Nhiều lựa chọn',
  'dung-sai': 'Đúng / Sai (4 ý)',
  'tra-loi-ngan': 'Trả lời ngắn',
};

const QUICK_QTY_OPTIONS = [1, 2, 3, 4, 5, 10, 20, 40];

export const AssessmentSuite: React.FC<AssessmentSuiteProps> = ({
  section,
  currentUser,
  questions,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  exams,
  examSets,
  onAddExam,
  onAddExamBatch,
  onAppendToExamSet,
  onUpdateExam,
  onUpdateExamSet,
  onDeleteExam,
  onDeleteExamsBatch,
  results,
  onAddResult,
  students,
}) => {
  // Exam matrix editable counts
  const [matrixGrade, setMatrixGrade] = useState<GradeLevel>(11);
  const [matrixRows, setMatrixRows] = useState([
    { topic: 'Chủ đề 1: Dao động điều hòa & Con lắc', nb: 4, th: 3, vd: 2, vdc: 1 },
    { topic: 'Chủ đề 2: Sóng cơ & Giao thoa sóng', nb: 3, th: 3, vd: 2, vdc: 1 },
    { topic: 'Chủ đề 3: Điện trường & Mạch điện', nb: 3, th: 2, vd: 1, vdc: 1 },
  ]);

  // Online exam taking / Answer sheet
  const [activeExamId, setActiveExamId] = useState(exams[0]?.id || '');
  const [mcAns, setMcAns] = useState<Record<string, number>>({});
  const [tfAns, setTfAns] = useState<Record<string, boolean[]>>({});
  const [shortAns, setShortAns] = useState<Record<string, string>>({});
  const [submittedScore, setSubmittedScore] = useState<{ score: number; max: number } | null>(null);

  // Standalone Exam Shuffle Tool state
  const [shuffleExamId, setShuffleExamId] = useState(exams[0]?.id || '');
  const [shuffleQtyInput, setShuffleQtyInput] = useState<string>('4');
  const [shuffleStartCode, setShuffleStartCode] = useState<string>('101');
  const [shuffleProgress, setShuffleProgress] = useState<{ cur: number; total: number; code: string } | null>(null);
  const [generatedSetPreview, setGeneratedSetPreview] = useState<{
    examSet: ExamSet;
    variants: ExamPaper[];
    specialNotes: string[];
    warning?: string;
    saved: boolean;
  } | null>(null);

  const shuffleValidation = useMemo(
    () => validateMultiCodeSetup(shuffleQtyInput, shuffleStartCode, exams, examSets),
    [shuffleQtyInput, shuffleStartCode, exams, examSets]
  );

  // Parent role strictly sees only their linked student's results
  const visibleResults = useMemo(() => {
    if (currentUser.role === 'parent') {
      return results.filter((r) => r.studentId === currentUser.linkedStudentId);
    }
    if (currentUser.role === 'student' && currentUser.linkedStudentId) {
      return results.filter((r) => r.studentId === currentUser.linkedStudentId);
    }
    return results;
  }, [results, currentUser]);

  if (section === 'question-bank') {
    return (
      <QuestionBankWorkspace
        questions={questions}
        onAddQuestion={onAddQuestion}
        onUpdateQuestion={onUpdateQuestion}
        onDeleteQuestion={onDeleteQuestion}
      />
    );
  }

  if (section === 'exam-matrix' || section === 'exam-specs') {
    const totals = matrixRows.reduce(
      (acc, r) => ({
        nb: acc.nb + r.nb,
        th: acc.th + r.th,
        vd: acc.vd + r.vd,
        vdc: acc.vdc + r.vdc,
      }),
      { nb: 0, th: 0, vd: 0, vdc: 0 }
    );
    const totalAll = totals.nb + totals.th + totals.vd + totals.vdc;
    const isSpecs = section === 'exam-specs';

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-sky-600 shrink-0" />
              {isSpecs ? 'Bảng Đặc tả Đề kiểm tra Vật lý (GDPT 2018)' : 'Ma trận Đề kiểm tra Định kỳ Vật lý'}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Phân bổ số câu theo 4 mức độ nhận thức (Nhận biết – Thông hiểu – Vận dụng – Vận dụng cao) và xuất Word/Excel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={matrixGrade}
              onChange={(e) => setMatrixGrade(Number(e.target.value) as GradeLevel)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
            >
              <option value={10}>Vật lý 10</option>
              <option value={11}>Vật lý 11</option>
              <option value={12}>Vật lý 12</option>
            </select>
            <button
              onClick={() =>
                exportCSVExcel(
                  ['Chủ đề', 'Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao', 'Tổng'],
                  matrixRows.map((r) => [r.topic, r.nb, r.th, r.vd, r.vdc, r.nb + r.th + r.vd + r.vdc]),
                  `ma-tran-vat-ly-${matrixGrade}.csv`
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel
            </button>
            <button
              onClick={() => {
                const html = `<table><thead><tr><th>Chủ đề</th><th>Nhận biết</th><th>Thông hiểu</th><th>Vận dụng</th><th>Vận dụng cao</th><th>Tổng</th></tr></thead><tbody>${matrixRows
                  .map(
                    (r) =>
                      `<tr><td>${r.topic}</td><td>${r.nb}</td><td>${r.th}</td><td>${r.vd}</td><td>${r.vdc}</td><td>${
                        r.nb + r.th + r.vd + r.vdc
                      }</td></tr>`
                  )
                  .join('')}</tbody></table>`;
                exportWordDoc(
                  `${isSpecs ? 'Bảng Đặc tả' : 'Ma trận Đề'} Vật lý ${matrixGrade}`,
                  html,
                  `${section}-vat-ly-${matrixGrade}.docx`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Word
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="p-3 text-left">Nội dung / Chủ đề Vật lý {matrixGrade}</th>
                {isSpecs && <th className="p-3 text-left">Yêu cầu cần đạt (GDPT 2018)</th>}
                <th className="p-3 text-center">Nhận biết</th>
                <th className="p-3 text-center">Thông hiểu</th>
                <th className="p-3 text-center">Vận dụng</th>
                <th className="p-3 text-center">Vận dụng cao</th>
                <th className="p-3 text-center">Tổng số câu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrixRows.map((r, idx) => (
                <tr key={idx}>
                  <td className="p-3 font-semibold text-slate-800">{r.topic}</td>
                  {isSpecs && (
                    <td className="p-3 text-slate-600">
                      Nêu được khái niệm, viết được biểu thức định luật, đọc được đồ thị thực nghiệm và giải quyết bài toán định lượng.
                    </td>
                  )}
                  {(['nb', 'th', 'vd', 'vdc'] as const).map((field) => (
                    <td key={field} className="p-3 text-center">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={r[field]}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value));
                          setMatrixRows((prev) =>
                            prev.map((row, ri) => (ri === idx ? { ...row, [field]: v } : row))
                          );
                        }}
                        className="w-14 px-2 py-1 text-center font-mono rounded border border-slate-200"
                      />
                    </td>
                  ))}
                  <td className="p-3 text-center font-mono font-bold text-sky-700">
                    {r.nb + r.th + r.vd + r.vdc}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td className="p-3" colSpan={isSpecs ? 2 : 1}>
                  Tổng cộng toàn đề ({totalAll} câu)
                </td>
                <td className="p-3 text-center font-mono">
                  {totals.nb} ({totalAll ? Math.round((totals.nb / totalAll) * 100) : 0}%)
                </td>
                <td className="p-3 text-center font-mono">
                  {totals.th} ({totalAll ? Math.round((totals.th / totalAll) * 100) : 0}%)
                </td>
                <td className="p-3 text-center font-mono">
                  {totals.vd} ({totalAll ? Math.round((totals.vd / totalAll) * 100) : 0}%)
                </td>
                <td className="p-3 text-center font-mono">
                  {totals.vdc} ({totalAll ? Math.round((totals.vdc / totalAll) * 100) : 0}%)
                </td>
                <td className="p-3 text-center font-mono text-sky-700">{totalAll}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'exam-builder') {
    return (
      <ExamBuilderWizard
        questions={questions}
        existingExams={exams}
        existingSets={examSets}
        onAddExam={onAddExam}
        onAddExamBatch={onAddExamBatch}
      />
    );
  }

  if (section === 'exam-repo') {
    return (
      <ExamRepositorySuite
        currentUser={currentUser}
        exams={exams}
        examSets={examSets}
        bankQuestions={questions}
        onAddExam={onAddExam}
        onAddExamBatch={onAddExamBatch}
        onAppendToExamSet={onAppendToExamSet}
        onUpdateExam={onUpdateExam}
        onUpdateExamSet={onUpdateExamSet}
        onDeleteExam={onDeleteExam}
        onDeleteExamsBatch={onDeleteExamsBatch}
      />
    );
  }

  if (section === 'exam-shuffle') {
    const baseExam = exams.find((e) => e.id === shuffleExamId) || exams[0];

    const runShuffleBatch = async () => {
      if (!baseExam || !shuffleValidation.valid || shuffleProgress) return;
      const baseQs = resolveExamQuestions(baseExam, questions);
      if (baseQs.length === 0) return;

      setShuffleProgress({ cur: 0, total: shuffleValidation.quantity, code: shuffleValidation.codes[0] });
      const res = await generateMultiCodeExamSet({
        baseExam,
        baseQuestions: baseQs,
        codes: shuffleValidation.codes,
        onProgress: (cur, total, code) => setShuffleProgress({ cur, total, code }),
      });
      setShuffleProgress(null);
      setGeneratedSetPreview({ ...res, saved: false });
    };

    const masterMatrix = generatedSetPreview
      ? buildMasterAnswerKeyMatrix(generatedSetPreview.variants, questions, generatedSetPreview.examSet.title)
      : null;

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="min-w-0">
            <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
              <Shuffle className="w-6 h-6 text-indigo-600 shrink-0" />
              Trộn Đề Nhiều Mã Tự Động & Xuất Bảng Đáp Án Tổng Hợp
            </h1>
            <p className="pls-body text-slate-600 mt-1">
              Xáo trộn câu hỏi trong từng phần, đảo toàn bộ 4 phương án A/B/C/D và 4 ý Đúng/Sai a/b/c/d, đồng bộ đáp án – lời giải – ma trận và xuất bộ Word/PDF/Excel/ZIP.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
            <div className="md:col-span-6">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Chọn đề gốc để trộn</label>
              <select
                value={shuffleExamId}
                onChange={(e) => {
                  setShuffleExamId(e.target.value);
                  setGeneratedSetPreview(null);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} {ex.examCode ? `(Mã ${ex.examCode})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Số lượng mã đề (1–100)</label>
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                value={shuffleQtyInput}
                onChange={(e) => setShuffleQtyInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-sm"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Mã đề bắt đầu</label>
              <input
                value={shuffleStartCode}
                onChange={(e) => setShuffleStartCode(e.target.value)}
                placeholder="VD: 101 hoặc 001"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 mr-1">Chọn nhanh:</span>
            {QUICK_QTY_OPTIONS.map((qty) => (
              <button
                key={qty}
                type="button"
                onClick={() => setShuffleQtyInput(String(qty))}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${
                  Number(shuffleQtyInput) === qty
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {qty} đề
              </button>
            ))}
          </div>

          {shuffleValidation.codes.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
              <span className="font-bold">Xem trước danh sách mã đề ({shuffleValidation.codes.length} mã): </span>
              <span className="font-mono font-semibold text-indigo-800">
                {formatCodePreviewList(shuffleValidation.codes)}
              </span>
            </div>
          )}

          {!shuffleValidation.valid && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-sm space-y-1.5">
              {shuffleValidation.errors.map((err, i) => (
                <div key={i} className="font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{err}</span>
                </div>
              ))}
              {shuffleValidation.suggestedStartCode && (
                <button
                  type="button"
                  onClick={() => setShuffleStartCode(shuffleValidation.suggestedStartCode!)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-rose-400 text-rose-900 text-xs font-bold hover:bg-rose-100"
                >
                  Dùng mã bắt đầu gợi ý chưa trùng: {shuffleValidation.suggestedStartCode}
                </button>
              )}
            </div>
          )}

          {shuffleProgress && (
            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-300 space-y-1.5">
              <div className="text-sm font-bold text-indigo-950">
                Đang tạo mã đề {shuffleProgress.code} – Hoàn thành {shuffleProgress.cur}/{shuffleProgress.total} mã đề
              </div>
              <div className="h-2 rounded-full bg-indigo-200 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{ width: `${Math.round((shuffleProgress.cur / Math.max(1, shuffleProgress.total)) * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!baseExam || !shuffleValidation.valid || Boolean(shuffleProgress)}
              onClick={() => void runShuffleBatch()}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Shuffle className="w-4 h-4" />
              {shuffleValidation.quantity <= 1
                ? 'Tạo đề kiểm tra'
                : `Tạo ${shuffleValidation.quantity} mã đề`}
            </button>

            {generatedSetPreview && !generatedSetPreview.saved && (
              <button
                type="button"
                onClick={() => {
                  onAddExamBatch(
                    generatedSetPreview.variants,
                    generatedSetPreview.variants.length >= 1 ? generatedSetPreview.examSet : undefined
                  );
                  setGeneratedSetPreview((prev) => (prev ? { ...prev, saved: true } : prev));
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700"
              >
                <Save className="w-4 h-4" /> Lưu toàn bộ {generatedSetPreview.variants.length} mã đề vào Kho đề
              </button>
            )}

            {generatedSetPreview?.saved && (
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Đã lưu bộ đề vào Kho đề kiểm tra!
              </span>
            )}
          </div>
        </div>

        {generatedSetPreview && (
          <div className="space-y-4">
            {generatedSetPreview.specialNotes.length > 0 && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1">
                <div className="font-bold">Lưu ý xử lý câu hỏi đặc biệt khi trộn:</div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {generatedSetPreview.specialNotes.map((n, idx) => (
                    <li key={idx}>{n}</li>
                  ))}
                </ul>
              </div>
            )}

            {masterMatrix && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="pls-exam-title text-slate-900">
                    Bảng Đáp Án Tổng Hợp ({masterMatrix.codes.length} mã đề)
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void exportMasterAnswerKeyToXlsx(masterMatrix, generatedSetPreview.examSet)}
                      className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                    >
                      Xuất Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => void exportMasterAnswerKeyToDocx(masterMatrix, generatedSetPreview.examSet)}
                      className="px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-900 text-xs font-bold hover:bg-sky-100"
                    >
                      Xuất Bảng Đáp án Word
                    </button>
                    <button
                      type="button"
                      onClick={() => void exportMasterAnswerKeyToPdfFile(masterMatrix, generatedSetPreview.examSet)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                    >
                      Xuất Bảng Đáp án PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => printMasterAnswerKeyA4(masterMatrix)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
                    >
                      In Bảng Đáp án
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => void exportMergedExamSetToDocx(generatedSetPreview.variants, questions, 'exam-only')}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700"
                  >
                    Xuất gộp {generatedSetPreview.variants.length} mã vào 1 Word (.docx)
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportMergedExamSetToPdfFile(generatedSetPreview.variants, questions, false)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                  >
                    Xuất gộp {generatedSetPreview.variants.length} mã vào 1 PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportExamSetDocxZip(generatedSetPreview.variants, questions, 'exam-only')}
                    className="px-3 py-1.5 rounded-lg border border-emerald-400 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                  >
                    Tải ZIP (Word từng mã + Excel)
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportExamSetPackageZip(generatedSetPreview.variants, questions)}
                    className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-900 text-xs font-bold hover:bg-indigo-100"
                  >
                    Tải ZIP trọn bộ (Word + PDF + Excel)
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-300 p-2 text-center">Phần</th>
                        <th className="border border-slate-300 p-2 text-center">Câu</th>
                        {masterMatrix.codes.map((c) => (
                          <th key={c} className="border border-slate-300 p-2 text-center font-mono">
                            Mã {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {masterMatrix.rows.map((r) => (
                        <tr key={`${r.part}-${r.globalQuestionNum}`}>
                          <td className="border border-slate-300 p-2 text-center font-semibold">Phần {r.part}</td>
                          <td className="border border-slate-300 p-2 text-center font-bold">Câu {r.partQuestionNum}</td>
                          {masterMatrix.codes.map((c) => (
                            <td key={c} className="border border-slate-300 p-2 text-center font-mono font-bold text-emerald-800">
                              {r.answersByCode[c]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {generatedSetPreview.variants.slice(0, 12).map((variant) => {
                const vQs = resolveExamQuestions(variant, questions);
                return (
                  <div key={variant.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-base font-bold text-indigo-700 font-mono">
                        Mã đề {variant.examCode}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void exportExamToDocx(variant, vQs, 'exam-only')}
                          className="px-2.5 py-1 rounded-lg border border-sky-300 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                        >
                          Word (.docx)
                        </button>
                        <button
                          type="button"
                          onClick={() => void exportExamToPdfFile(variant, vQs, false)}
                          className="px-2.5 py-1 rounded-lg border border-indigo-300 text-xs font-semibold text-indigo-800 hover:bg-indigo-50"
                        >
                          PDF
                        </button>
                      </div>
                    </div>
                    <ol className="space-y-1 text-xs text-slate-700 list-decimal pl-4">
                      {vQs.slice(0, 5).map((q) => (
                        <li key={q.id} className="line-clamp-1">
                          <MathText content={q.prompt} inline />
                        </li>
                      ))}
                    </ol>
                    {vQs.length > 5 && (
                      <div className="text-[11px] text-slate-500 italic">
                        ... và {vQs.length - 5} câu tiếp theo (tổng {vQs.length} câu).
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (section === 'answer-sheet') {
    const activeExam = exams.find((e) => e.id === activeExamId) || exams[0];
    const examQs = activeExam ? resolveExamQuestions(activeExam, questions) : [];

    const gradeSubmission = () => {
      if (!activeExam || examQs.length === 0) return;
      const maxTotal = computeExamTotalScore(examQs, activeExam.questionScores) || 10;
      let earned = 0;
      examQs.forEach((q) => {
        const qMax = getQuestionScore(activeExam, q.id, 1);
        if (q.format === 'trac-nghiem' && mcAns[q.id] === q.correctIndex) {
          earned += qMax;
        } else if (q.format === 'dung-sai' && q.trueFalseAnswers) {
          const userArr = tfAns[q.id] || [false, false, false, false];
          const matches = q.trueFalseAnswers.filter((ans, idx) => userArr[idx] === ans).length;
          earned += scoreTrueFalseQuestion(matches, qMax);
        } else if (q.format === 'tra-loi-ngan') {
          const u = (shortAns[q.id] || '').trim().replace(',', '.');
          const e = (q.shortAnswer || '').trim().replace(',', '.');
          if (u && u === e) {
            earned += qMax;
          } else if (u && Number.isFinite(Number(u)) && Number.isFinite(Number(e))) {
            if (Math.abs(Number(u) - Number(e)) <= (q.tolerance ?? 1e-6)) earned += qMax;
          }
        }
      });
      const scaled = Number(((earned / maxTotal) * 10).toFixed(2));
      setSubmittedScore({ score: scaled, max: 10 });
      onAddResult({
        id: `res-${Date.now()}`,
        studentId: currentUser.linkedStudentId || students[0]?.id || 'stu-01',
        examTitle: `${activeExam.title}${activeExam.examCode ? ` (Mã ${activeExam.examCode})` : ''}`,
        grade: activeExam.grade,
        score: scaled,
        maxScore: 10,
        completedAt: new Date().toISOString().slice(0, 10),
        topicBreakdown: [{ topic: `Tổng hợp Vật lý ${activeExam.grade}`, percent: Math.round(scaled * 10) }],
      });
    };

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="pls-page-title text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-6 h-6 text-emerald-600 shrink-0" />
              Phiếu Trả lời Trắc nghiệm Trực tuyến (Chấm điểm tự động)
            </h1>
            <p className="pls-body text-slate-600 mt-1">
              Làm bài theo đúng mã đề được phát (tự động đồng bộ thứ tự câu hỏi và đáp án theo mã đề).
            </p>
          </div>
          <select
            value={activeExamId}
            onChange={(e) => {
              setActiveExamId(e.target.value);
              setSubmittedScore(null);
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold max-w-full lg:max-w-md shrink-0"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.examCode ? `[Mã ${ex.examCode}] ` : ''}{ex.title}
              </option>
            ))}
          </select>
        </div>

        {submittedScore && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-950 text-base font-semibold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Đã nộp bài ({activeExam?.examCode ? `Mã đề ${activeExam.examCode}` : 'Đề chuẩn'}) và chấm điểm tự động thành công!
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-800">
              {submittedScore.score} / {submittedScore.max} điểm
            </div>
          </div>
        )}

        <div className="space-y-3">
          {examQs.map((q, idx) => (
            <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-sm font-bold text-sky-700">
                Câu {idx + 1} · {FORMAT_LABELS[q.format]}
              </div>
              <div className="pls-question-text font-semibold text-slate-900">
                <MathText content={q.prompt} />
              </div>
              {q.format === 'trac-nghiem' && q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oi) => (
                    <button
                      key={oi}
                      onClick={() => setMcAns((p) => ({ ...p, [q.id]: oi }))}
                      className={`text-left min-h-[44px] px-3.5 py-2.5 rounded-xl border pls-option-text ${
                        mcAns[q.id] === oi
                          ? 'bg-sky-600 text-white border-sky-600 font-semibold'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="font-mono font-bold mr-1.5">{String.fromCharCode(65 + oi)}.</span>
                      <MathText content={opt} inline />
                    </button>
                  ))}
                </div>
              )}
              {q.format === 'dung-sai' && q.options && (
                <div className="space-y-2">
                  {q.options.map((stmt, si) => {
                    const arr = tfAns[q.id] || [false, false, false, false];
                    return (
                      <div key={si} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 pls-option-text">
                        <span className="flex-1 text-slate-900">
                          <strong>{String.fromCharCode(97 + si)})</strong>{' '}
                          <MathText content={stmt.replace(/^[a-d]\)\s*/i, '')} inline />
                        </span>
                        <div className="flex gap-2">
                          {([true, false] as const).map((b) => (
                            <button
                              key={String(b)}
                              onClick={() => {
                                const next = [...arr];
                                next[si] = b;
                                setTfAns((p) => ({ ...p, [q.id]: next }));
                              }}
                              className={`min-h-[38px] px-3 py-1 rounded-lg border text-sm font-semibold ${
                                arr[si] === b ? 'bg-sky-600 text-white border-sky-600' : 'bg-white border-slate-300 text-slate-700'
                              }`}
                            >
                              {b ? 'Đúng' : 'Sai'}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {q.format === 'tra-loi-ngan' && (
                <div className="flex items-center gap-2">
                  <input
                    value={shortAns[q.id] || ''}
                    onChange={(e) => setShortAns((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder="Nhập đáp số..."
                    className="w-60 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 font-mono text-base"
                  />
                  {q.shortUnit && <span className="text-sm font-semibold text-slate-700">{q.shortUnit}</span>}
                </div>
              )}
            </div>
          ))}
        </div>

        <button
          onClick={gradeSubmission}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700"
        >
          Nộp phiếu & Chấm điểm ngay
        </button>
      </div>
    );
  }

  // section === 'results'
  const linkedChild = students.find((s) => s.id === currentUser.linkedStudentId);
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900">
            {currentUser.role === 'parent'
              ? `Kết quả Học tập & Thực hành của con (${linkedChild?.name || 'Học sinh liên kết'})`
              : 'Thống kê Kết quả Học tập & Thực hành'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {currentUser.role === 'parent'
              ? 'Tài khoản Phụ huynh chỉ hiển thị dữ liệu học tập, điểm số và nhận xét giáo viên của học sinh được liên kết.'
              : 'Theo dõi điểm bài kiểm tra, mức độ hoàn thành chủ đề và tiến độ thực hành thí nghiệm.'}
          </p>
        </div>
        <button
          onClick={() =>
            exportCSVExcel(
              ['Học sinh', 'Bài kiểm tra', 'Khối', 'Điểm', 'Ngày hoàn thành'],
              visibleResults.map((r) => [
                students.find((s) => s.id === r.studentId)?.name || r.studentId,
                r.examTitle,
                r.grade,
                `${r.score}/${r.maxScore}`,
                r.completedAt,
              ]),
              'ket-qua-hoc-tap.csv'
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Download className="w-3.5 h-3.5" /> Xuất Excel
        </button>
      </div>

      {currentUser.role === 'parent' && linkedChild && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-1.5">
          <div className="text-sm font-bold text-sky-950">
            Học sinh: {linkedChild.name} · Mã HS: {linkedChild.code} · Điểm TB: {linkedChild.averageScore}
          </div>
          <div className="text-xs text-sky-900">
            <strong>Số thí nghiệm đã thực hành:</strong> {linkedChild.completedLabIds.length} bài
          </div>
          <div className="text-xs text-sky-900">
            <strong>Nhận xét của Giáo viên:</strong> {linkedChild.teacherComment}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleResults.map((r) => {
          const st = students.find((s) => s.id === r.studentId);
          return (
            <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500">
                    {st?.name || 'Học sinh'} · Lớp {r.grade} · {r.completedAt}
                  </div>
                  <h2 className="text-sm font-bold text-slate-900 mt-0.5">{r.examTitle}</h2>
                </div>
                <div className="text-lg font-bold font-mono text-sky-700">
                  {r.score}/{r.maxScore}
                </div>
              </div>
              <div className="space-y-1.5">
                {r.topicBreakdown.map((tb) => (
                  <div key={tb.topic} className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>{tb.topic}</span>
                      <span className="font-mono font-semibold">{tb.percent}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-sky-600 rounded-full" style={{ width: `${tb.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
