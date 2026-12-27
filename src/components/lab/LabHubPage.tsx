import React, { useMemo, useState } from 'react';
import { ArrowLeft, FlaskConical, Play, Search } from 'lucide-react';
import { ALL_EXPERIMENTS, LAB_CATEGORIES } from '../../data/experiments';
import { ExperimentDef, LabCategory, SavedLabSnapshot, UserRole } from '../../types/physics';
import type { LessonReturnContext } from '../CurriculumPage';
import { ExperimentWorkbench } from './ExperimentWorkbench';

interface LabHubPageProps {
  role: UserRole;
  initialExperimentId?: string | null;
  onClearInitial?: () => void;
  returnLesson?: LessonReturnContext | null;
  onReturnToLesson?: (ctx: LessonReturnContext) => void;
  onSaveSnapshot: (snap: SavedLabSnapshot) => void;
  onMarkCompleted?: (expId: string) => void;
  completedIds?: string[];
}

export const LabHubPage: React.FC<LabHubPageProps> = ({
  role,
  initialExperimentId,
  onClearInitial,
  returnLesson,
  onReturnToLesson,
  onSaveSnapshot,
  onMarkCompleted,
  completedIds = [],
}) => {
  const [selectedLab, setSelectedLab] = useState<LabCategory | 'all'>('all');
  const [selectedGrade, setSelectedGrade] = useState<'all' | 10 | 11 | 12 | 'Mở rộng'>('all');
  const [query, setQuery] = useState('');
  const [activeExpId, setActiveExpId] = useState<string | null>(initialExperimentId || null);

  React.useEffect(() => {
    if (initialExperimentId) {
      setActiveExpId(initialExperimentId);
    }
  }, [initialExperimentId]);

  const activeExperiment: ExperimentDef | undefined = useMemo(
    () => ALL_EXPERIMENTS.find((e) => e.id === activeExpId),
    [activeExpId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_EXPERIMENTS.filter((e) => {
      if (selectedLab !== 'all' && e.lab !== selectedLab) return false;
      if (selectedGrade !== 'all' && e.grade !== selectedGrade) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q)
      );
    });
  }, [selectedLab, selectedGrade, query]);

  if (activeExperiment) {
    return (
      <div className="space-y-3">
        {returnLesson && onReturnToLesson && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2">
            <button
              type="button"
              onClick={() => onReturnToLesson(returnLesson)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 hover:text-sky-950"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay về bài học: Vật lý {returnLesson.grade} · {returnLesson.lessonTitle}
            </button>
            <span className="text-[11px] font-mono-tabular text-sky-700">
              {activeExperiment.code}
            </span>
          </div>
        )}
        <ExperimentWorkbench
          experiment={activeExperiment}
          role={role}
          onBack={() => {
            setActiveExpId(null);
            onClearInitial?.();
          }}
          onSaveSnapshot={onSaveSnapshot}
          onMarkCompleted={onMarkCompleted}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900">Phòng thí nghiệm Vật lý ảo</h1>
          <p className="pls-body text-slate-600 mt-1">
            {ALL_EXPERIMENTS.length} mô phỏng tương tác trực tiếp thuộc 7 phân khu thí nghiệm theo Chương trình GDPT 2018.
          </p>
        </div>
        <div className="relative w-full lg:w-80 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm thí nghiệm theo tên hoặc mã..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* 7 Lab Category Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <button
          onClick={() => setSelectedLab('all')}
          className={`p-3 rounded-xl border text-left transition-colors ${
            selectedLab === 'all' ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="text-xs font-bold">Tất cả</div>
          <div className={`text-xs mt-1 font-mono-tabular ${selectedLab === 'all' ? 'text-sky-100' : 'text-slate-500'}`}>
            {ALL_EXPERIMENTS.length} bài
          </div>
        </button>
        {LAB_CATEGORIES.map((cat) => {
          const cnt = ALL_EXPERIMENTS.filter((e) => e.lab === cat.id).length;
          const active = selectedLab === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedLab(cat.id)}
              className={`p-3 rounded-xl border text-left transition-colors ${
                active ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-bold truncate">{cat.shortName}</div>
              <div className={`text-xs mt-1 font-mono-tabular ${active ? 'text-sky-100' : 'text-slate-500'}`}>{cnt} bài</div>
            </button>
          );
        })}
      </div>

      {/* Grade Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'all', label: 'Tất cả khối' },
            { id: 10, label: 'Lớp 10' },
            { id: 11, label: 'Lớp 11' },
            { id: 12, label: 'Lớp 12' },
            { id: 'Mở rộng', label: 'Ôn tập & Mở rộng' },
          ].map((item) => (
            <button
              key={String(item.id)}
              onClick={() => setSelectedGrade(item.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedGrade === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500 font-mono-tabular">Hiển thị {filtered.length} thí nghiệm</div>
      </div>

      {/* Experiments Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((exp) => {
          const isDone = completedIds.includes(exp.id);
          return (
            <div
              key={exp.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-sky-300 transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tabular font-semibold text-sky-700">{exp.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{exp.grade === 'Mở rộng' ? 'Mở rộng' : `Lớp ${exp.grade}`}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {exp.knowledgeType === 'chinh-khoa'
                        ? 'Chính khóa'
                        : exp.knowledgeType === 'chuyen-de'
                        ? 'Chuyên đề'
                        : exp.knowledgeType === 'on-tap'
                        ? 'Ôn tập'
                        : 'Khám phá'}
                    </span>
                  </div>
                  {isDone && <span className="text-emerald-700 font-semibold">Đã thực hành</span>}
                </div>
                <h3 className="text-sm font-bold text-slate-900 leading-snug">{exp.title}</h3>
                <p className="text-xs text-slate-600 line-clamp-2">{exp.summary}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] font-mono-tabular text-slate-500 truncate max-w-[170px]">
                  {exp.formulas[0]?.expr}
                </span>
                <button
                  onClick={() => setActiveExpId(exp.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Mở phòng Lab
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <FlaskConical className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">Không tìm thấy thí nghiệm phù hợp</div>
          <div className="text-xs text-slate-500">Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc khối lớp.</div>
        </div>
      )}
    </div>
  );
};
