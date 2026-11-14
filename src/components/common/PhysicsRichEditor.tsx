import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Image as ImageIcon,
  Italic,
  LineChart,
  List,
  Sigma,
  Subscript,
  Superscript,
  Table,
  Trash2,
  Underline,
} from 'lucide-react';
import { escapeHtml, renderLatexToHtml } from '../../utils/mathUtils';
import { PhysicsMathEditor } from './PhysicsMathEditor';

interface PhysicsRichEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minHeightPx?: number;
  compact?: boolean;
  label?: string;
}

function hydrateStoredToEditorHtml(stored: string): string {
  if (!stored) return '';
  const hasTags = /<\/?[a-z][\s\S]*>/i.test(stored);
  let html = hasTags ? stored : escapeHtml(stored).replace(/\n/g, '<br>');

  html = html.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => buildChipHtml(tex.trim()));
  html = html.replace(/\$([^$\n]+?)\$/g, (_m, tex) => buildChipHtml(tex.trim()));
  return html;
}

function buildChipHtml(tex: string, chipId?: string): string {
  const id = chipId || `math-${Math.random().toString(36).slice(2, 9)}`;
  const katexHtml = renderLatexToHtml(tex, false);
  const encoded = escapeHtml(tex);
  return `<span class="pls-inline-math-chip" contenteditable="false" data-math-id="${id}" data-latex="${encoded}">${katexHtml || encoded}</span>`;
}

function serializeEditorDomToStored(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement;
  const chips = clone.querySelectorAll<HTMLElement>('[data-latex]');
  chips.forEach((chip) => {
    const tex = chip.getAttribute('data-latex') || '';
    const textNode = document.createTextNode(`$${tex}$`);
    chip.replaceWith(textNode);
  });
  let raw = clone.innerHTML;
  if (raw === '<br>' || raw === '<div><br></div>') raw = '';
  return raw;
}

export const PhysicsRichEditor: React.FC<PhysicsRichEditorProps> = ({
  value,
  onChange,
  placeholder = 'Nhập nội dung văn bản hoặc nhấp "Chèn công thức" để soạn công thức trực quan...',
  minHeightPx = 110,
  compact = false,
  label,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeMathId, setActiveMathId] = useState<string | null>(null);
  const [mathDraft, setMathDraft] = useState('');
  const [showImageUrlPanel, setShowImageUrlPanel] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [showGraphPanel, setShowGraphPanel] = useState(false);
  const [graphTitle, setGraphTitle] = useState('Đồ thị phụ thuộc y theo x');
  const [graphPointsStr, setGraphPointsStr] = useState('0:0, 1:2, 2:4, 3:6, 4:8');

  const lastSerializedRef = useRef<string>(value);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastSerializedRef.current || el.innerHTML === '') {
      el.innerHTML = hydrateStoredToEditorHtml(value);
      lastSerializedRef.current = value;
      setActiveMathId(null);
      setMathDraft('');
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const serialized = serializeEditorDomToStored(el);
    lastSerializedRef.current = serialized;
    onChange(serialized);
  };

  const execFormat = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    emitChange();
  };

  const insertHtmlAtCursor = (html: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const temp = document.createElement('div');
      temp.innerHTML = html;
      const frag = document.createDocumentFragment();
      let lastNode: ChildNode | null = null;
      while (temp.firstChild) {
        lastNode = temp.firstChild;
        frag.appendChild(lastNode);
      }
      range.insertNode(frag);
      if (lastNode) {
        const nextRange = document.createRange();
        nextRange.setStartAfter(lastNode);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
    } else {
      el.insertAdjacentHTML('beforeend', html);
    }
    emitChange();
  };

  const highlightActiveChip = (targetId: string | null) => {
    const el = editorRef.current;
    if (!el) return;
    el.querySelectorAll('.pls-inline-math-chip').forEach((chip) => {
      if (chip.getAttribute('data-math-id') === targetId) chip.classList.add('active');
      else chip.classList.remove('active');
    });
  };

  const handleStartNewFormula = (initialTex = '\\frac{a}{b}') => {
    const newId = `math-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const chipHtml = buildChipHtml(initialTex, newId) + '&nbsp;';
    insertHtmlAtCursor(chipHtml);
    setActiveMathId(newId);
    setMathDraft(initialTex);
    setTimeout(() => {
      highlightActiveChip(newId);
    }, 0);
  };

  const updateActiveChipTex = (nextTex: string) => {
    setMathDraft(nextTex);
    const el = editorRef.current;
    if (!el || !activeMathId) return;
    const chip = el.querySelector<HTMLElement>(`[data-math-id="${activeMathId}"]`);
    if (chip) {
      chip.setAttribute('data-latex', nextTex);
      chip.innerHTML = renderLatexToHtml(nextTex, false) || escapeHtml(nextTex);
      emitChange();
    }
  };

  const handleDeleteActiveChip = () => {
    const el = editorRef.current;
    if (!el || !activeMathId) return;
    const chip = el.querySelector<HTMLElement>(`[data-math-id="${activeMathId}"]`);
    chip?.remove();
    setActiveMathId(null);
    setMathDraft('');
    emitChange();
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('.pls-inline-math-chip');
    if (target) {
      e.preventDefault();
      e.stopPropagation();
      const id = target.getAttribute('data-math-id');
      const tex = target.getAttribute('data-latex') || '';
      setActiveMathId(id);
      setMathDraft(tex);
      highlightActiveChip(id);
    }
  };

  const handleInsertTable = () => {
    const tableHtml = `
      <table>
        <thead><tr><th>Đại lượng</th><th>Lần đo 1</th><th>Lần đo 2</th></tr></thead>
        <tbody><tr><td>Giá trị</td><td>...</td><td>...</td></tr></tbody>
      </table><p></p>
    `;
    insertHtmlAtCursor(tableHtml);
  };

  const handleInsertSvgGraph = () => {
    const pairs = graphPointsStr
      .split(',')
      .map((s) => s.trim().split(':').map(Number))
      .filter((p) => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    const pts = pairs.length >= 2 ? pairs : [[0, 0], [1, 2], [2, 4], [3, 6]];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs) || 1;
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys) || 1;
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const poly = pts
      .map(([x, y]) => {
        const px = 42 + ((x - minX) / spanX) * 260;
        const py = 140 - ((y - minY) / spanY) * 105;
        return `${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');
    const svgHtml = `<div style="margin:8px 0;"><svg width="330" height="170" viewBox="0 0 330 170" style="border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;"><text x="165" y="18" text-anchor="middle" font-size="11" font-weight="bold" fill="#0f172a">${escapeHtml(
      graphTitle
    )}</text><line x1="40" y1="25" x2="40" y2="145" stroke="#334155" stroke-width="1.5"/><line x1="40" y1="145" x2="310" y2="145" stroke="#334155" stroke-width="1.5"/><polyline points="${poly}" fill="none" stroke="#0284c7" stroke-width="2.5"/></svg></div>`;
    insertHtmlAtCursor(svgHtml);
    setShowGraphPanel(false);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        insertHtmlAtCursor(`<img src="${reader.result}" alt="Hình minh họa Vật lý" style="max-height:220px;" />`);
        setShowImageUrlPanel(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="border border-slate-300 rounded-xl bg-white overflow-hidden focus-within:border-sky-500 transition-colors">
      {label && (
        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-800">
          {label}
        </div>
      )}

      {/* Rich Text Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 bg-slate-50 border-b border-slate-200">
        <button type="button" onClick={() => execFormat('bold')} title="In đậm" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <Bold className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('italic')} title="In nghiêng" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <Italic className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('underline')} title="Gạch chân" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <Underline className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('superscript')} title="Chỉ số trên" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <Superscript className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('subscript')} title="Chỉ số dưới" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <Subscript className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-1" />
        <button type="button" onClick={() => execFormat('justifyLeft')} title="Căn trái" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <AlignLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('justifyCenter')} title="Căn giữa" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <AlignCenter className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('justifyRight')} title="Căn phải" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <AlignRight className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => execFormat('insertUnorderedList')} title="Danh sách" className="p-2 rounded-lg hover:bg-white text-slate-700 min-h-[36px]">
          <List className="w-4 h-4" />
        </button>

        {!compact && (
          <>
            <span className="w-px h-5 bg-slate-300 mx-1" />
            <button
              type="button"
              onClick={handleInsertTable}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white text-slate-700 text-sm font-medium min-h-[36px]"
            >
              <Table className="w-4 h-4" /> Bảng
            </button>
            <button
              type="button"
              onClick={() => {
                setShowImageUrlPanel((v) => !v);
                setShowGraphPanel(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white text-slate-700 text-sm font-medium min-h-[36px]"
            >
              <ImageIcon className="w-4 h-4" /> Hình ảnh
            </button>
            <button
              type="button"
              onClick={() => {
                setShowGraphPanel((v) => !v);
                setShowImageUrlPanel(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white text-slate-700 text-sm font-medium min-h-[36px]"
            >
              <LineChart className="w-4 h-4" /> Đồ thị
            </button>
          </>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStartNewFormula('\\vec{F}')}
            title="Chèn công thức vectơ trực quan"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 text-sm font-semibold hover:bg-sky-100 min-h-[36px] whitespace-nowrap"
          >
            Chèn vectơ
          </button>
          <button
            type="button"
            onClick={() => handleStartNewFormula('\\frac{a}{b}')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 min-h-[36px] whitespace-nowrap"
          >
            <Sigma className="w-4 h-4" /> Chèn công thức
          </button>
        </div>
      </div>

      {/* Inline Image Inserter (no popup) */}
      {showImageUrlPanel && (
        <div className="p-3 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageFile}
            className="text-sm text-slate-700"
          />
          <input
            value={imageUrlDraft}
            onChange={(e) => setImageUrlDraft(e.target.value)}
            placeholder="Hoặc dán đường dẫn ảnh (https://...)"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
          <button
            type="button"
            onClick={() => {
              if (imageUrlDraft.trim()) {
                insertHtmlAtCursor(`<img src="${escapeHtml(imageUrlDraft.trim())}" alt="Hình minh họa" style="max-height:220px;" />`);
                setImageUrlDraft('');
                setShowImageUrlPanel(false);
              }
            }}
            className="px-3 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold"
          >
            Chèn ảnh
          </button>
        </div>
      )}

      {/* Inline SVG Graph Inserter (no popup) */}
      {showGraphPanel && (
        <div className="p-3 bg-indigo-50 border-b border-indigo-200 flex flex-wrap items-center gap-2">
          <input
            value={graphTitle}
            onChange={(e) => setGraphTitle(e.target.value)}
            placeholder="Tiêu đề đồ thị"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
          <input
            value={graphPointsStr}
            onChange={(e) => setGraphPointsStr(e.target.value)}
            placeholder="Các điểm x:y (VD: 0:0, 1:2, 2:4)"
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-sm"
          />
          <button
            type="button"
            onClick={handleInsertSvgGraph}
            className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold"
          >
            Chèn đồ thị vào bài
          </button>
        </div>
      )}

      {/* Visual MathLive Formula Editor when a formula chip is active (NEVER shows raw LaTeX) */}
      {activeMathId && (
        <div className="p-3 bg-indigo-50/50 border-b border-indigo-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-indigo-900">
              Chỉnh sửa công thức trực quan (MathLive)
            </span>
            <button
              type="button"
              onClick={handleDeleteActiveChip}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa công thức này
            </button>
          </div>
          <PhysicsMathEditor
            compact
            value={mathDraft}
            onChange={updateActiveChipTex}
            onDone={() => {
              setActiveMathId(null);
              highlightActiveChip(null);
            }}
          />
        </div>
      )}

      {/* Auto-expanding WYSIWYG Editable Canvas */}
      <div className="relative">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={emitChange}
          onClick={handleEditorClick}
          style={{ minHeight: `${minHeightPx}px` }}
          data-placeholder={placeholder}
          className="pls-rich-content pls-body w-full p-3.5 outline-none bg-white text-slate-900 empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
        />
      </div>
    </div>
  );
};
