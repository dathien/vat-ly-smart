import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Eye,
  FilePlus2,
  Image as ImageIcon,
  LineChart,
  RotateCcw,
  Save,
  Search,
  Sigma,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import {
  CognitiveLevel,
  GradeLevel,
  QuestionFormat,
  QuestionItem,
} from '../../types/physics';
import { MathFormula, MathText } from '../common/MathText';
import { PhysicsMathEditor } from '../common/PhysicsMathEditor';
import { PhysicsRichEditor } from '../common/PhysicsRichEditor';
import { CircuitDiagramEditor, PhysicsCircuitSvg } from '../common/PhysicsVisuals';

interface QuestionBankWorkspaceProps {
  questions: QuestionItem[];
  onAddQuestion: (q: QuestionItem) => void;
  onUpdateQuestion: (q: QuestionItem) => void;
  onDeleteQuestion: (id: string) => void;
}

const LEVEL_LABELS: Record<CognitiveLevel, string> = {
  'nhan-biet': 'Nhận biết',
  'thong-hieu': 'Thông hiểu',
  'van-dung': 'Vận dụng',
  'van-dung-cao': 'Vận dụng cao',
};

const FORMAT_LABELS: Record<QuestionFormat, string> = {
  'trac-nghiem': 'Trắc nghiệm nhiều phương án',
  'dung-sai': 'Trắc nghiệm Đúng / Sai',
  'tra-loi-ngan': 'Trả lời ngắn',
};

function createBlankDraft(): QuestionItem {
  return {
    id: '',
    grade: 11,
    chapter: 'Dao động',
    topic: 'Dao động điều hòa',
    lesson: '',
    source: 'Giáo viên biên soạn',
    format: 'trac-nghiem',
    level: 'thong-hieu',
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    trueFalseAnswers: [true, false, true, false],
    trueFalseSolutions: ['', '', '', ''],
    shortAnswer: '',
    shortUnit: '',
    roundingRule: 'Làm tròn đến hàng phần mười',
    tolerance: 0,
    isHighSchoolGradMode: false,
    formulaLatex: '',
    imageDataUrl: '',
    solution: '',
  };
}

export const QuestionBankWorkspace: React.FC<QuestionBankWorkspaceProps> = ({
  questions,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
}) => {
  // View modes: list | detail | editor
  const [viewMode, setViewMode] = useState<'list' | 'detail' | 'editor'>('list');
  const [detailQuestionId, setDetailQuestionId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<QuestionItem>(createBlankDraft);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGrade, setFilterGrade] = useState<GradeLevel | 'all'>('all');
  const [filterChapter, setFilterChapter] = useState<string>('all');
  const [filterTopic, setFilterTopic] = useState<string>('all');
  const [filterFormat, setFilterFormat] = useState<QuestionFormat | 'all'>('all');
  const [filterLevel, setFilterLevel] = useState<CognitiveLevel | 'all'>('all');

  // Inline UI states (no popups)
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showPreviewInEditor, setShowPreviewInEditor] = useState(true);

  // Optional structured attachments inside editor
  const [graphTitle, setGraphTitle] = useState('');
  const [graphXLabel, setGraphXLabel] = useState('t (s)');
  const [graphYLabel, setGraphYLabel] = useState('x (cm)');
  const [graphPointsInput, setGraphPointsInput] = useState('');
  const [tableHeadersInput, setTableHeadersInput] = useState('');
  const [tableRowsInput, setTableRowsInput] = useState('');

  const availableChapters = useMemo(() => {
    const set = new Set<string>();
    questions.forEach((q) => {
      if (filterGrade === 'all' || q.grade === filterGrade) {
        if (q.chapter) set.add(q.chapter);
      }
    });
    return Array.from(set);
  }, [questions, filterGrade]);

  const availableTopics = useMemo(() => {
    const set = new Set<string>();
    questions.forEach((q) => {
      if (q.topic) set.add(q.topic);
    });
    return Array.from(set);
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (filterGrade !== 'all' && q.grade !== filterGrade) return false;
      if (filterChapter !== 'all' && q.chapter !== filterChapter) return false;
      if (filterTopic !== 'all' && (q.topic || '') !== filterTopic) return false;
      if (filterFormat !== 'all' && q.format !== filterFormat) return false;
      if (filterLevel !== 'all' && q.level !== filterLevel) return false;
      if (!query) return true;
      return (
        q.prompt.toLowerCase().includes(query) ||
        q.solution.toLowerCase().includes(query) ||
        q.chapter.toLowerCase().includes(query) ||
        (q.topic || '').toLowerCase().includes(query) ||
        (q.source || '').toLowerCase().includes(query)
      );
    });
  }, [questions, searchQuery, filterGrade, filterChapter, filterTopic, filterFormat, filterLevel]);

  const stats = useMemo(() => {
    return {
      total: questions.length,
      g10: questions.filter((q) => q.grade === 10).length,
      g11: questions.filter((q) => q.grade === 11).length,
      g12: questions.filter((q) => q.grade === 12).length,
      mc: questions.filter((q) => q.format === 'trac-nghiem').length,
      tf: questions.filter((q) => q.format === 'dung-sai').length,
      sa: questions.filter((q) => q.format === 'tra-loi-ngan').length,
    };
  }, [questions]);

  const showToast = (msg: string) => {
    setInlineNotice(msg);
    setTimeout(() => setInlineNotice(null), 4000);
  };

  const openCreateEditor = () => {
    setEditingId(null);
    setDraft(createBlankDraft());
    setGraphTitle('');
    setGraphPointsInput('');
    setTableHeadersInput('');
    setTableRowsInput('');
    setValidationError(null);
    setViewMode('editor');
  };

  const openEditEditor = (q: QuestionItem) => {
    setEditingId(q.id);
    setDraft({
      ...q,
      options: q.options ? [...q.options] : ['', '', '', ''],
      trueFalseAnswers: q.trueFalseAnswers ? [...q.trueFalseAnswers] : [true, false, true, false],
      trueFalseSolutions: q.trueFalseSolutions ? [...q.trueFalseSolutions] : ['', '', '', ''],
      topic: q.topic || '',
      lesson: q.lesson || '',
      source: q.source || '',
      shortUnit: q.shortUnit || '',
      roundingRule: q.roundingRule || '',
      formulaLatex: q.formulaLatex || '',
      imageDataUrl: q.imageDataUrl || '',
    });
    if (q.graphData) {
      setGraphTitle(q.graphData.title);
      setGraphXLabel(q.graphData.xLabel);
      setGraphYLabel(q.graphData.yLabel);
      setGraphPointsInput(q.graphData.points.map((p) => `${p.x}:${p.y}`).join(', '));
    } else {
      setGraphTitle('');
      setGraphPointsInput('');
    }
    if (q.tableData) {
      setTableHeadersInput(q.tableData.headers.join(' | '));
      setTableRowsInput(q.tableData.rows.map((r) => r.join(' | ')).join('\n'));
    } else {
      setTableHeadersInput('');
      setTableRowsInput('');
    }
    setValidationError(null);
    setViewMode('editor');
  };

  const handleDuplicate = (q: QuestionItem) => {
    const copy: QuestionItem = {
      ...q,
      id: `q-copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      prompt: `${q.prompt} (Bản sao)`,
      options: q.options ? [...q.options] : undefined,
      trueFalseAnswers: q.trueFalseAnswers ? [...q.trueFalseAnswers] : undefined,
      trueFalseSolutions: q.trueFalseSolutions ? [...q.trueFalseSolutions] : undefined,
      graphData: q.graphData ? { ...q.graphData, points: [...q.graphData.points] } : undefined,
      tableData: q.tableData
        ? { headers: [...q.tableData.headers], rows: q.tableData.rows.map((r) => [...r]) }
        : undefined,
      updatedAt: new Date().toISOString(),
    };
    onAddQuestion(copy);
    showToast('Đã nhân bản câu hỏi độc lập với mã ID mới.');
  };

  const handleSaveDraft = () => {
    if (!draft.prompt.replace(/<[^>]+>/g, '').trim()) {
      setValidationError('Vui lòng nhập nội dung câu hỏi trước khi lưu.');
      return;
    }

    if (draft.format === 'trac-nghiem') {
      const opts = draft.options || [];
      if (opts.filter((o) => o.replace(/<[^>]+>/g, '').trim()).length < 2) {
        setValidationError('Câu hỏi trắc nghiệm nhiều phương án cần ít nhất 2 phương án hợp lệ.');
        return;
      }
    }

    if (draft.format === 'dung-sai') {
      const stmts = draft.options || [];
      if (stmts.filter((s) => s.replace(/<[^>]+>/g, '').trim()).length < 4) {
        setValidationError('Câu hỏi Đúng/Sai phải nhập đầy đủ nội dung cho cả 4 ý a), b), c), d).');
        return;
      }
    }

    if (draft.format === 'tra-loi-ngan') {
      const ans = (draft.shortAnswer || '').trim();
      if (!ans) {
        setValidationError('Vui lòng nhập đáp án cho câu hỏi trả lời ngắn.');
        return;
      }
      if (draft.isHighSchoolGradMode && ans.length > 4) {
        setValidationError('Ở chế độ Đề thi Tốt nghiệp THPT, đáp án trả lời ngắn tối đa 4 ký tự (bao gồm dấu "-" và dấu ",").');
        return;
      }
    }

    // Parse optional graph & table attachments
    const parsedPts = graphPointsInput
      .split(',')
      .map((s) => s.trim().split(':').map(Number))
      .filter((p) => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map(([x, y]) => ({ x, y }));

    const parsedGraph =
      parsedPts.length >= 2
        ? {
            title: graphTitle.trim() || 'Đồ thị số liệu',
            xLabel: graphXLabel.trim() || 'x',
            yLabel: graphYLabel.trim() || 'y',
            points: parsedPts,
          }
        : undefined;

    const parsedHeaders = tableHeadersInput
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedRows = tableRowsInput
      .split('\n')
      .map((line) => line.split('|').map((c) => c.trim()))
      .filter((cells) => cells.some(Boolean));
    const parsedTable =
      parsedHeaders.length > 0 && parsedRows.length > 0
        ? { headers: parsedHeaders, rows: parsedRows }
        : undefined;

    const finalItem: QuestionItem = {
      ...draft,
      id: editingId || `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      chapter: draft.chapter.trim() || 'Chuyên đề Vật lý',
      graphData: parsedGraph,
      tableData: parsedTable,
      updatedAt: new Date().toISOString(),
    };

    if (editingId) {
      onUpdateQuestion(finalItem);
      showToast('Đã lưu thay đổi câu hỏi thành công (giữ nguyên ID và bảo toàn dữ liệu đề thi đã phát hành).');
    } else {
      onAddQuestion(finalItem);
      showToast('Đã thêm câu hỏi mới vào Ngân hàng câu hỏi.');
    }

    setValidationError(null);
    setViewMode('list');
    setEditingId(null);
  };

  const renderGraphSvg = (g: NonNullable<QuestionItem['graphData']>) => {
    const xs = g.points.map((p) => p.x);
    const ys = g.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const poly = g.points
      .map((p) => {
        const px = 48 + ((p.x - minX) / spanX) * 280;
        const py = 155 - ((p.y - minY) / spanY) * 115;
        return `${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');
    return (
      <svg viewBox="0 0 360 190" className="w-full max-w-md h-44 bg-slate-50 border border-slate-200 rounded-lg">
        <text x="180" y="18" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">
          {g.title}
        </text>
        <line x1="48" y1="30" x2="48" y2="155" stroke="#334155" strokeWidth="1.5" />
        <line x1="48" y1="155" x2="340" y2="155" stroke="#334155" strokeWidth="1.5" />
        <polyline points={poly} fill="none" stroke="#0284c7" strokeWidth="2.5" />
        {g.points.map((p, i) => {
          const px = 48 + ((p.x - minX) / spanX) * 280;
          const py = 155 - ((p.y - minY) / spanY) * 115;
          return <circle key={i} cx={px} cy={py} r="4" fill="#dc2626" />;
        })}
        <text x="195" y="178" textAnchor="middle" fontSize="11" fill="#475569">
          {g.xLabel}
        </text>
        <text x="16" y="95" textAnchor="middle" fontSize="11" fill="#475569" transform="rotate(-90 16 95)">
          {g.yLabel}
        </text>
      </svg>
    );
  };

  const renderQuestionPreviewBody = (q: QuestionItem) => (
    <div className="space-y-3">
      <MathText content={q.prompt || '<span class="text-slate-400">Chưa nhập nội dung câu hỏi</span>'} className="pls-question-text" />

      {q.formulaLatex && (
        <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 text-center">
          <MathFormula tex={q.formulaLatex} displayMode />
        </div>
      )}

      {q.imageDataUrl && (
        <div>
          <img src={q.imageDataUrl} alt="Hình minh họa câu hỏi" className="max-h-60 rounded-lg border border-slate-200" />
        </div>
      )}

      {q.circuitSvg && <PhysicsCircuitSvg svg={q.circuitSvg} />}

      {q.graphData && renderGraphSvg(q.graphData)}

      {q.tableData && (
        <div className="overflow-x-auto">
          <table className="w-full max-w-2xl border-collapse border border-slate-300 text-sm">
            <thead className="bg-slate-100">
              <tr>
                {q.tableData.headers.map((h, hi) => (
                  <th key={hi} className="border border-slate-300 px-3 py-2 text-left font-semibold text-slate-800">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.tableData.rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci} className="border border-slate-300 px-3 py-1.5 text-slate-700">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {q.format === 'trac-nghiem' && q.options && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {q.options.map((opt, i) => (
            <div
              key={i}
              className={`px-3.5 py-2.5 rounded-lg border pls-option-text flex items-start gap-2 ${
                q.correctIndex === i
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="font-mono font-bold text-sky-800 shrink-0">{String.fromCharCode(65 + i)}.</span>
              <MathText content={opt || '—'} className="flex-1" />
            </div>
          ))}
        </div>
      )}

      {q.format === 'dung-sai' && q.options && (
        <div className="space-y-2.5">
          {q.options.map((stmt, i) => (
            <div key={i} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="pls-option-text flex items-start gap-2 flex-1">
                  <span className="font-bold text-indigo-700 shrink-0">{String.fromCharCode(97 + i)})</span>
                  <MathText content={stmt || '—'} />
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[13px] font-bold ${
                    q.trueFalseAnswers?.[i] ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {q.trueFalseAnswers?.[i] ? 'ĐÚNG' : 'SAI'}
                </span>
              </div>
              {q.trueFalseSolutions?.[i] && (
                <div className="text-[14px] text-slate-700 pl-5 border-l-2 border-indigo-300">
                  <span className="font-semibold">Giải thích ý {String.fromCharCode(97 + i)}: </span>
                  <MathText content={q.trueFalseSolutions[i]} className="inline" />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {q.format === 'tra-loi-ngan' && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
          <div className="pls-option-text font-bold text-emerald-900">
            Đáp án chuẩn: <span className="font-mono text-lg">{q.shortAnswer || '—'}</span>{' '}
            {q.shortUnit && <span className="font-normal">({q.shortUnit})</span>}
          </div>
          <div className="text-[13px] text-emerald-800 flex flex-wrap gap-4">
            {q.roundingRule && <span>Quy tắc làm tròn: {q.roundingRule}</span>}
            {q.tolerance !== undefined && q.tolerance > 0 && <span>Sai số chấp nhận: ±{q.tolerance}</span>}
            {q.isHighSchoolGradMode && <span className="font-semibold">Chế độ Tốt nghiệp THPT (≤ 4 ký tự)</span>}
          </div>
        </div>
      )}
    </div>
  );

  // ==================== DETAIL VIEW (in-page, no popup) ====================
  if (viewMode === 'detail' && detailQuestionId) {
    const q = questions.find((item) => item.id === detailQuestionId);
    if (!q) {
      setViewMode('list');
      return null;
    }
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-sky-700">
              Mã ID: {q.id} · Khối {q.grade} · {q.chapter} {q.topic ? `· ${q.topic}` : ''}
            </div>
            <h1 className="pls-page-title mt-1">Chi tiết Câu hỏi Vật lý</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => openEditEditor(q)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 min-h-[44px] whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4" /> Chỉnh sửa câu hỏi
            </button>
            <button
              onClick={() => setViewMode('list')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 min-h-[44px] whitespace-nowrap"
            >
              <X className="w-4 h-4" /> Quay lại danh sách
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap gap-4 text-[14px] text-slate-700 pb-3 border-b border-slate-200">
            <span><strong>Dạng:</strong> {FORMAT_LABELS[q.format]}</span>
            <span><strong>Mức độ:</strong> {LEVEL_LABELS[q.level]}</span>
            {q.lesson && <span><strong>Bài học:</strong> {q.lesson}</span>}
            {q.source && <span><strong>Nguồn:</strong> {q.source}</span>}
          </div>

          {renderQuestionPreviewBody(q)}

          <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-1.5">
            <div className="text-sm font-bold text-sky-900">Lời giải chi tiết</div>
            <MathText content={q.solution || 'Chưa có lời giải chi tiết.'} className="pls-solution-text" />
          </div>
        </div>
      </div>
    );
  }

  // ==================== WIDE EDITOR VIEW (6 sections, no popup/modal) ====================
  if (viewMode === 'editor') {
    const updateOption = (idx: number, val: string) => {
      const next = [...(draft.options || ['', '', '', ''])];
      next[idx] = val;
      setDraft((d) => ({ ...d, options: next }));
    };

    const updateTfBool = (idx: number, val: boolean) => {
      const next = [...(draft.trueFalseAnswers || [true, false, true, false])];
      next[idx] = val;
      setDraft((d) => ({ ...d, trueFalseAnswers: next }));
    };

    const updateTfSol = (idx: number, val: string) => {
      const next = [...(draft.trueFalseSolutions || ['', '', '', ''])];
      next[idx] = val;
      setDraft((d) => ({ ...d, trueFalseSolutions: next }));
    };

    return (
      <div className="space-y-5">
        {/* Header Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-sky-700">
              {editingId ? `Đang chỉnh sửa câu hỏi ID: ${editingId}` : 'Tạo câu hỏi mới cho Ngân hàng Vật lý'}
            </div>
            <h1 className="pls-page-title mt-0.5">
              {editingId ? 'Trình Chỉnh Sửa Câu Hỏi Chi Tiết' : 'Trình Soạn Thảo Câu Hỏi Mới'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPreviewInEditor((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 min-h-[44px] whitespace-nowrap"
            >
              <Eye className="w-4 h-4" /> {showPreviewInEditor ? 'Ẩn xem trước' : 'Xem trước'}
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setEditingId(null);
                setValidationError(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 min-h-[44px] whitespace-nowrap"
            >
              <X className="w-4 h-4" /> Hủy chỉnh sửa
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 min-h-[44px] whitespace-nowrap"
            >
              <Save className="w-4 h-4" /> {editingId ? 'Lưu thay đổi' : 'Lưu câu hỏi'}
            </button>
          </div>
        </div>

        {validationError && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-sm font-semibold">
            {validationError}
          </div>
        )}

        {/* Phần 1: Thông tin phân loại & Lựa chọn Dạng câu hỏi ngay đầu */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="pls-feature-title border-b border-slate-200 pb-2">
            Phần 1. Thông tin phân loại & Chọn dạng câu hỏi
          </h2>

          {/* Question Format Picker at Top */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              Dạng câu hỏi (Thay đổi dạng sẽ tự động cập nhật biểu mẫu đáp án bên dưới)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(['trac-nghiem', 'dung-sai', 'tra-loi-ngan'] as QuestionFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, format: fmt }))}
                  className={`px-4 py-3 rounded-xl border text-sm font-semibold text-left transition-colors min-h-[44px] ${
                    draft.format === fmt
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {FORMAT_LABELS[fmt]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Khối lớp</label>
              <select
                value={draft.grade}
                onChange={(e) => setDraft((d) => ({ ...d, grade: Number(e.target.value) as GradeLevel }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-[15px] min-h-[44px]"
              >
                <option value={10}>Vật lý 10</option>
                <option value={11}>Vật lý 11</option>
                <option value={12}>Vật lý 12</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Mức độ nhận thức</label>
              <select
                value={draft.level}
                onChange={(e) => setDraft((d) => ({ ...d, level: e.target.value as CognitiveLevel }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-[15px] min-h-[44px]"
              >
                <option value="nhan-biet">Nhận biết</option>
                <option value="thong-hieu">Thông hiểu</option>
                <option value="van-dung">Vận dụng</option>
                <option value="van-dung-cao">Vận dụng cao</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Chương</label>
              <input
                value={draft.chapter}
                onChange={(e) => setDraft((d) => ({ ...d, chapter: e.target.value }))}
                placeholder="VD: Dao động / Điện trường / Khí lí tưởng"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[15px] min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Chủ đề</label>
              <input
                value={draft.topic || ''}
                onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                placeholder="VD: Giao thoa ánh sáng khe Young"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[15px] min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Bài học (SGK)</label>
              <input
                value={draft.lesson || ''}
                onChange={(e) => setDraft((d) => ({ ...d, lesson: e.target.value }))}
                placeholder="VD: Bài 12. Giao thoa sóng"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[15px] min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nguồn câu hỏi</label>
              <input
                value={draft.source || ''}
                onChange={(e) => setDraft((d) => ({ ...d, source: e.target.value }))}
                placeholder="VD: Đề minh họa BGD 2025 / SGK KNTT"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[15px] min-h-[44px]"
              />
            </div>
          </div>
        </section>

        {/* Phần 2: Nội dung câu hỏi & Học liệu đính kèm */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="pls-feature-title border-b border-slate-200 pb-2">
            Phần 2. Nội dung câu hỏi (Rich Text + Công thức trực tiếp)
          </h2>

          <PhysicsRichEditor
            value={draft.prompt}
            onChange={(val) => setDraft((d) => ({ ...d, prompt: val }))}
            minHeightPx={130}
            placeholder={
              draft.format === 'dung-sai'
                ? 'Nhập nội dung dẫn (bối cảnh bài toán, thí nghiệm, số liệu chung) cho 4 ý Đúng/Sai...'
                : 'Nhập nội dung câu hỏi Vật lý, chèn công thức trực tiếp bằng thanh công cụ phía trên...'
            }
          />

          {/* Optional direct attachments: Công thức nổi bật (MathLive), Sơ đồ mạch điện, Hình ảnh, Đồ thị, Bảng dữ liệu */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 lg:col-span-2">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <Sigma className="w-4 h-4 text-indigo-600" /> Công thức đính kèm riêng (soạn trực quan bằng MathLive - tùy chọn)
              </div>
              <PhysicsMathEditor
                compact
                value={draft.formulaLatex || ''}
                onChange={(latex) => setDraft((d) => ({ ...d, formulaLatex: latex }))}
              />
            </div>

            <div className="lg:col-span-2">
              <CircuitDiagramEditor
                value={draft.circuitSvg || ''}
                onChange={(svg) => setDraft((d) => ({ ...d, circuitSvg: svg }))}
              />
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-sky-600" /> Hình ảnh đính kèm (URL hoặc tải tệp)
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={draft.imageDataUrl || ''}
                  onChange={(e) => setDraft((d) => ({ ...d, imageDataUrl: e.target.value }))}
                  placeholder="Dán URL hình ảnh..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm min-h-[44px]"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => {
                      if (typeof r.result === 'string') setDraft((d) => ({ ...d, imageDataUrl: r.result as string }));
                    };
                    r.readAsDataURL(f);
                  }}
                  className="text-xs text-slate-600 self-center"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <LineChart className="w-4 h-4 text-emerald-600" /> Đồ thị số liệu đính kèm (tùy chọn)
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input value={graphTitle} onChange={(e) => setGraphTitle(e.target.value)} placeholder="Tên đồ thị" className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm" />
                <input value={graphXLabel} onChange={(e) => setGraphXLabel(e.target.value)} placeholder="Trục X" className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm" />
                <input value={graphYLabel} onChange={(e) => setGraphYLabel(e.target.value)} placeholder="Trục Y" className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm" />
              </div>
              <input
                value={graphPointsInput}
                onChange={(e) => setGraphPointsInput(e.target.value)}
                placeholder="Các cặp điểm x:y cách nhau dấu phẩy (VD: 0:0, 1:5, 2:10, 3:15)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-sm min-h-[44px]"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <Table className="w-4 h-4 text-amber-600" /> Bảng dữ liệu thí nghiệm (tùy chọn)
              </div>
              <input
                value={tableHeadersInput}
                onChange={(e) => setTableHeadersInput(e.target.value)}
                placeholder="Tiêu đề cột cách nhau bằng | (VD: Lần đo | l (m) | T (s))"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm min-h-[44px]"
              />
              <textarea
                rows={2}
                value={tableRowsInput}
                onChange={(e) => setTableRowsInput(e.target.value)}
                placeholder="Mỗi dòng 1 hàng dữ liệu cách nhau bằng | (VD: 1 | 0,5 | 1,42)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
          </div>
        </section>

        {/* Phần 3: Phương án & Đáp án (thay đổi hoàn toàn theo 3 Dạng) */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="pls-feature-title border-b border-slate-200 pb-2">
            Phần 3. Phương án và Đáp án ({FORMAT_LABELS[draft.format]})
          </h2>

          {draft.format === 'trac-nghiem' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {[0, 1, 2, 3].map((idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const isCorrect = draft.correctIndex === idx;
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-xl border space-y-2 ${
                        isCorrect ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">Phương án {letter}</span>
                        <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-semibold text-emerald-800">
                          <input
                            type="radio"
                            name="correctOptionRadio"
                            checked={isCorrect}
                            onChange={() => setDraft((d) => ({ ...d, correctIndex: idx }))}
                            className="w-4 h-4 accent-emerald-600"
                          />
                          Đáp án đúng
                        </label>
                      </div>
                      <PhysicsRichEditor
                        compact
                        minHeightPx={68}
                        value={(draft.options && draft.options[idx]) || ''}
                        onChange={(val) => updateOption(idx, val)}
                        placeholder={`Nhập nội dung phương án ${letter}...`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {draft.format === 'dung-sai' && (
            <div className="space-y-4">
              {[0, 1, 2, 3].map((idx) => {
                const letter = String.fromCharCode(97 + idx);
                const isTrue = draft.trueFalseAnswers?.[idx] ?? true;
                return (
                  <div key={idx} className="p-4 rounded-xl border border-slate-300 bg-slate-50/60 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-base font-bold text-indigo-800">Ý {letter})</span>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-700">Đáp án ý {letter}):</span>
                        <button
                          type="button"
                          onClick={() => updateTfBool(idx, true)}
                          className={`px-4 py-1.5 rounded-lg text-sm font-bold border min-h-[40px] ${
                            isTrue
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTfBool(idx, false)}
                          className={`px-4 py-1.5 rounded-lg text-sm font-bold border min-h-[40px] ${
                            !isTrue
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>

                    <PhysicsRichEditor
                      compact
                      minHeightPx={72}
                      label={`Nội dung mệnh đề ý ${letter})`}
                      value={(draft.options && draft.options[idx]) || ''}
                      onChange={(val) => updateOption(idx, val)}
                      placeholder={`Nhập nội dung mệnh đề ý ${letter})...`}
                    />

                    <PhysicsRichEditor
                      compact
                      minHeightPx={72}
                      label={`Lời giải riêng cho ý ${letter})`}
                      value={(draft.trueFalseSolutions && draft.trueFalseSolutions[idx]) || ''}
                      onChange={(val) => updateTfSol(idx, val)}
                      placeholder={`Giải thích chi tiết vì sao ý ${letter}) Đúng hoặc Sai...`}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {draft.format === 'tra-loi-ngan' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-sky-950">
                    Chế độ cấu hình riêng cho Đề luyện thi Tốt nghiệp THPT (2025+)
                  </div>
                  <div className="text-[13px] text-sky-800">
                    Bật chế độ này để kiểm tra đáp án tối đa 4 ký tự (bao gồm số, dấu trừ "-" và dấu phẩy ",").
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-bold text-sky-900">
                  <input
                    type="checkbox"
                    checked={!!draft.isHighSchoolGradMode}
                    onChange={(e) => setDraft((d) => ({ ...d, isHighSchoolGradMode: e.target.checked }))}
                    className="w-5 h-5 accent-sky-600"
                  />
                  Bật chuẩn Tốt nghiệp THPT
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Đáp án chuẩn (Số nguyên / thập phân / âm / biểu thức)
                  </label>
                  <input
                    value={draft.shortAnswer || ''}
                    onChange={(e) => setDraft((d) => ({ ...d, shortAnswer: e.target.value }))}
                    placeholder="VD: -12,5 hoặc 2,4"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-base font-bold text-emerald-800 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Đơn vị (nếu có)</label>
                  <input
                    value={draft.shortUnit || ''}
                    onChange={(e) => setDraft((d) => ({ ...d, shortUnit: e.target.value }))}
                    placeholder="VD: m/s, J, Hz, cm..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[15px] min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Yêu cầu làm tròn</label>
                  <input
                    value={draft.roundingRule || ''}
                    onChange={(e) => setDraft((d) => ({ ...d, roundingRule: e.target.value }))}
                    placeholder="VD: Làm tròn đến 1 chữ số thập phân"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[15px] min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Sai số chấp nhận (±)</label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={draft.tolerance ?? 0}
                    onChange={(e) => setDraft((d) => ({ ...d, tolerance: Math.max(0, Number(e.target.value)) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-[15px] min-h-[44px]"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Phần 4: Lời giải chi tiết */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="pls-feature-title border-b border-slate-200 pb-2">
            Phần 4. Lời giải chi tiết (Tự động mở rộng chiều cao)
          </h2>
          <PhysicsRichEditor
            value={draft.solution}
            onChange={(val) => setDraft((d) => ({ ...d, solution: val }))}
            minHeightPx={150}
            placeholder="Trình bày lời giải chi tiết từng bước kèm công thức Vật lý..."
          />
        </section>

        {/* Phần 5: Xem trước trực tiếp */}
        {showPreviewInEditor && (
          <section className="bg-white border border-sky-300 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="pls-feature-title text-sky-900">Phần 5. Xem trước hiển thị câu hỏi</h2>
              <span className="text-[13px] font-semibold text-slate-600">
                Lớp {draft.grade} · {draft.chapter} · {LEVEL_LABELS[draft.level]}
              </span>
            </div>
            {renderQuestionPreviewBody(draft)}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-sm font-bold text-slate-800 mb-1">Lời giải chi tiết:</div>
              <MathText content={draft.solution || 'Chưa nhập lời giải.'} className="pls-solution-text" />
            </div>
          </section>
        )}

        {/* Phần 6: Thanh lưu hoặc hủy */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setViewMode('list');
              setEditingId(null);
              setValidationError(null);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 min-h-[44px]"
          >
            <X className="w-4 h-4" /> Hủy chỉnh sửa
          </button>
          <button
            type="button"
            onClick={() => setShowPreviewInEditor(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 text-sm font-semibold hover:bg-sky-100 min-h-[44px]"
          >
            <Eye className="w-4 h-4" /> Xem trước
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 min-h-[44px]"
          >
            <Save className="w-4 h-4" /> {editingId ? 'Lưu thay đổi' : 'Lưu vào Ngân hàng'}
          </button>
        </section>
      </div>
    );
  }

  // ==================== LIST VIEW (Full-width, clear toolbar per card) ====================
  return (
    <div className="space-y-4">
      {/* 1. Tiêu đề và thống kê ngân hàng */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0 flex-1">
          <h1 className="pls-page-title">Ngân hàng Câu hỏi Vật lý THPT</h1>
          <p className="pls-body text-slate-600">
            Tổng cộng <strong className="text-sky-700">{stats.total}</strong> câu hỏi (Lớp 10: {stats.g10} · Lớp 11: {stats.g11} · Lớp 12: {stats.g12}) · Nhiều lựa chọn: {stats.mc} · Đúng/Sai: {stats.tf} · Trả lời ngắn: {stats.sa}.
          </p>
        </div>
        <button
          onClick={openCreateEditor}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 min-h-[44px] whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <FilePlus2 className="w-4 h-4" /> Thêm câu hỏi mới
        </button>
      </div>

      {inlineNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          {inlineNotice}
        </div>
      )}

      {/* 2 & 3. Thanh tìm kiếm & Bộ lọc đầy đủ */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm theo nội dung câu hỏi, công thức, chương, chủ đề, nguồn..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-[15px] min-h-[44px] focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={filterGrade}
            onChange={(e) => {
              setFilterGrade(e.target.value === 'all' ? 'all' : (Number(e.target.value) as GradeLevel));
              setFilterChapter('all');
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium min-h-[44px]"
          >
            <option value="all">Tất cả khối lớp</option>
            <option value={10}>Vật lý 10</option>
            <option value={11}>Vật lý 11</option>
            <option value={12}>Vật lý 12</option>
          </select>

          <select
            value={filterChapter}
            onChange={(e) => setFilterChapter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium min-h-[44px]"
          >
            <option value="all">Tất cả chương</option>
            {availableChapters.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>

          <select
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium min-h-[44px]"
          >
            <option value="all">Tất cả chủ đề</option>
            {availableTopics.map((tp) => (
              <option key={tp} value={tp}>
                {tp}
              </option>
            ))}
          </select>

          <select
            value={filterFormat}
            onChange={(e) => setFilterFormat(e.target.value as QuestionFormat | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium min-h-[44px]"
          >
            <option value="all">Tất cả dạng câu hỏi</option>
            <option value="trac-nghiem">Nhiều phương án</option>
            <option value="dung-sai">Đúng / Sai (4 ý)</option>
            <option value="tra-loi-ngan">Trả lời ngắn</option>
          </select>

          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value as CognitiveLevel | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium min-h-[44px]"
          >
            <option value="all">Tất cả mức độ</option>
            <option value="nhan-biet">Nhận biết</option>
            <option value="thong-hieu">Thông hiểu</option>
            <option value="van-dung">Vận dụng</option>
            <option value="van-dung-cao">Vận dụng cao</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterGrade('all');
              setFilterChapter('all');
              setFilterTopic('all');
              setFilterFormat('all');
              setFilterLevel('all');
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" /> Đặt lại lọc
          </button>
        </div>
      </div>

      {/* 5. Danh sách câu hỏi chiếm toàn bộ chiều rộng */}
      <div className="space-y-4">
        {filteredQuestions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
            <p className="pls-body text-slate-700">Không tìm thấy câu hỏi phù hợp với bộ lọc hiện tại.</p>
            <button
              onClick={openCreateEditor}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold min-h-[44px]"
            >
              <FilePlus2 className="w-4 h-4" /> Thêm câu hỏi mới
            </button>
          </div>
        ) : (
          filteredQuestions.map((q, idx) => {
            const isSolOpen = !!expandedSolutions[q.id];
            const isDeleting = confirmDeleteId === q.id;

            return (
              <article key={q.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                {/* Metadata & Action Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div className="flex flex-wrap items-center gap-2 text-[14px] text-slate-700">
                    <span className="font-bold text-sky-700">Câu {idx + 1}</span>
                    <span>·</span>
                    <span className="font-semibold">Lớp {q.grade}</span>
                    <span>·</span>
                    <span>{q.chapter}</span>
                    {q.topic && (
                      <>
                        <span>·</span>
                        <span>{q.topic}</span>
                      </>
                    )}
                    <span>·</span>
                    <span className="font-semibold text-indigo-700">{FORMAT_LABELS[q.format]}</span>
                    <span>·</span>
                    <span>{LEVEL_LABELS[q.level]}</span>
                  </div>

                  {/* Per-question toolbar with clear icons AND labels */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailQuestionId(q.id);
                        setViewMode('detail');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold min-h-[40px]"
                    >
                      <Eye className="w-4 h-4" /> Xem chi tiết
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditEditor(q)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-sm font-semibold min-h-[40px]"
                    >
                      <Edit3 className="w-4 h-4" /> Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(q)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-semibold min-h-[40px]"
                    >
                      <Copy className="w-4 h-4" /> Nhân bản
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(isDeleting ? null : q.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold min-h-[40px]"
                    >
                      <Trash2 className="w-4 h-4" /> Xóa
                    </button>
                  </div>
                </div>

                {/* Inline Delete Confirmation (no popup) */}
                {isDeleting && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-rose-900">
                      Xác nhận xóa câu hỏi này khỏi ngân hàng? Các đề thi và bài làm đã phát hành vẫn được bảo toàn nguyên vẹn.
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteQuestion(q.id);
                          setConfirmDeleteId(null);
                          showToast('Đã xóa câu hỏi khỏi ngân hàng (đề thi đã phát hành vẫn được bảo toàn).');
                        }}
                        className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 min-h-[40px]"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 min-h-[40px]"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                {renderQuestionPreviewBody(q)}

                {/* Collapsible Solution */}
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setExpandedSolutions((p) => ({ ...p, [q.id]: !p[q.id] }))}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900 py-1"
                  >
                    {isSolOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {isSolOpen ? 'Thu gọn lời giải chi tiết' : 'Xem lời giải chi tiết'}
                  </button>

                  {isSolOpen && (
                    <div className="mt-2 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <MathText content={q.solution || 'Chưa có lời giải chi tiết.'} className="pls-solution-text" />
                      {q.source && (
                        <div className="text-[13px] text-slate-600 pt-1">
                          <strong>Nguồn:</strong> {q.source}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
