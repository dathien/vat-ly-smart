import React, { useState } from 'react';
import { BookOpen, Box, FlaskConical, GraduationCap } from 'lucide-react';
import { CURRICULUM_DATA } from '../data/curriculum';
import { ALL_EXPERIMENTS } from '../data/experiments';
import { SIMULATIONS_3D } from '../data/simulations3d';
import { GradeLevel, KnowledgeType } from '../types/physics';

interface CurriculumPageProps {
  grade: GradeLevel;
  onOpenExperiment: (expId: string) => void;
  onOpenSim3D: (simId: string) => void;
}

const KNOWLEDGE_LABEL: Record<KnowledgeType, string> = {
  'chinh-khoa': 'Kiến thức chính khóa',
  'chuyen-de': 'Chuyên đề học tập',
  'on-tap': 'Ôn tập nền tảng',
  'mo-rong': 'Khám phá mở rộng',
};

export const CurriculumPage: React.FC<CurriculumPageProps> = ({
  grade,
  onOpenExperiment,
  onOpenSim3D,
}) => {
  const [semesterFilter, setSemesterFilter] = useState<'all' | 1 | 2 | 'Chuyên đề'>('all');
  const curriculum = CURRICULUM_DATA.find((c) => c.grade === grade) || CURRICULUM_DATA[0];

  const chapters = curriculum.chapters.filter(
    (ch) => semesterFilter === 'all' || ch.semester === semesterFilter
  );

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-sky-700 uppercase tracking-wider">
            Chương trình GDPT 2018 · {curriculum.bookSeries}
          </div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2 mt-1">
            <GraduationCap className="w-6 h-6 text-sky-600" />
            Vật lý Lớp {grade} — Hệ thống Bài học & Thí nghiệm liên kết
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 1, 2, 'Chuyên đề'] as const).map((sem) => (
            <button
              key={String(sem)}
              onClick={() => setSemesterFilter(sem)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                semesterFilter === sem
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {sem === 'all' ? 'Tất cả' : sem === 'Chuyên đề' ? 'Chuyên đề & Mở rộng' : `Học kỳ ${sem}`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {chapters.map((ch) => (
          <div key={ch.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  {ch.semester === 'Chuyên đề' ? 'Chuyên đề học tập' : `Học kỳ ${ch.semester}`} ·{' '}
                  <span className="text-indigo-700">{KNOWLEDGE_LABEL[ch.knowledgeType]}</span>
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">{ch.title}</h2>
              </div>
              <span className="text-xs font-mono text-slate-500">{ch.lessons.length} bài / chủ đề</span>
            </div>

            <div className="space-y-3">
              {ch.lessons.map((lesson) => (
                <div key={lesson.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
                      {lesson.title}
                    </h3>
                    <span className="text-xs font-semibold text-slate-600">
                      {KNOWLEDGE_LABEL[lesson.knowledgeType]}
                    </span>
                  </div>

                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                    {lesson.objectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {lesson.experimentIds.map((expId) => {
                      const exp = ALL_EXPERIMENTS.find((e) => e.id === expId);
                      if (!exp) return null;
                      return (
                        <button
                          key={expId}
                          onClick={() => onOpenExperiment(expId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-sky-200 text-sky-800 text-xs font-semibold hover:bg-sky-600 hover:text-white transition-colors"
                        >
                          <FlaskConical className="w-3.5 h-3.5" />
                          [{exp.code}] {exp.title}
                        </button>
                      );
                    })}
                    {lesson.sim3dIds.map((simId) => {
                      const sim = SIMULATIONS_3D.find((s) => s.id === simId);
                      if (!sim) return null;
                      return (
                        <button
                          key={simId}
                          onClick={() => onOpenSim3D(simId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold hover:bg-indigo-600 hover:text-white transition-colors"
                        >
                          <Box className="w-3.5 h-3.5" />
                          3D #{sim.index}: {sim.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
