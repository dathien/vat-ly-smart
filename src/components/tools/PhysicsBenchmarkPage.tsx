import React, { useMemo, useState } from 'react';
import { CheckCircle2, Play, ShieldCheck, XCircle } from 'lucide-react';
import { runPhysicsBenchmarkSuite } from '../../utils/physicsCoreEngine';

export const PhysicsBenchmarkPage: React.FC = () => {
  const [runCount, setRunCount] = useState(1);
  const results = useMemo(() => {
    void runCount;
    return runPhysicsBenchmarkSuite();
  }, [runCount]);

  const passedCount = results.filter((r) => r.passed).length;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <ShieldCheck className="w-4 h-4" /> Chuẩn hóa độ chính xác Vật lý · Hệ đơn vị SI
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">
            Bộ kiểm thử 10 giá trị chuẩn Vật lý
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Kiểm chứng trực tiếp lớp tính toán thuần (tách độc lập khỏi giao diện) trên 10 bài toán chuẩn từ Động học đến Vật lí hạt nhân.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            Đạt {passedCount} / {results.length} kiểm thử
          </div>
          <button
            type="button"
            onClick={() => setRunCount((c) => c + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Play className="w-3.5 h-3.5" /> Chạy lại kiểm thử
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {results.map((item) => (
          <div
            key={item.id}
            className={`p-4 rounded-2xl border bg-white space-y-2 ${
              item.passed ? 'border-emerald-200' : 'border-rose-300'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  Test #{item.id} · {item.topic}
                </div>
                <h2 className="text-sm font-bold text-slate-900 mt-0.5">{item.title}</h2>
              </div>
              {item.passed ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-bold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đạt
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-bold shrink-0">
                  <XCircle className="w-3.5 h-3.5" /> Sai lệch
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600">Dữ kiện: {item.givenText}</div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
              <span>
                Kỳ vọng: <strong className="text-slate-900">{item.expectedText}</strong>
              </span>
              <span className="font-mono-tabular">
                Tính được: <strong className="text-sky-700">{item.displayComputed}</strong>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
