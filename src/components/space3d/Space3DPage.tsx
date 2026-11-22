import React, { Suspense, useMemo, useState } from 'react';
import { Camera, CheckCircle2, ChevronDown, ChevronUp, Pause, Play, RotateCcw, Save } from 'lucide-react';
import { SIMULATIONS_3D } from '../../data/simulations3d';
import { saveOfflinePractice } from '../../services/offlineDb';

const ThreeLabViewport = React.lazy(() =>
  import('./ThreeLabViewport').then((m) => ({ default: m.ThreeLabViewport }))
);

interface Space3DPageProps {
  initialSimId?: string | null;
}

export const Space3DPage: React.FC<Space3DPageProps> = ({ initialSimId }) => {
  const [selectedId, setSelectedId] = useState<string>(initialSimId || SIMULATIONS_3D[0].id);
  const sim = useMemo(() => SIMULATIONS_3D.find((s) => s.id === selectedId) || SIMULATIONS_3D[0], [selectedId]);

  const [params, setParams] = useState<Record<string, number>>(() => {
    const o: Record<string, number> = {};
    sim.params.forEach((p) => (o[p.key] = p.defaultValue));
    return o;
  });

  React.useEffect(() => {
    const o: Record<string, number> = {};
    sim.params.forEach((p) => (o[p.key] = p.defaultValue));
    setParams(o);
  }, [sim]);

  const [isPlaying, setIsPlaying] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [camReq, setCamReq] = useState<{ pos: [number, number, number]; target: [number, number, number]; seq: number } | null>(null);
  const [snapSeq, setSnapSeq] = useState(0);
  const [webglWarning, setWebglWarning] = useState<string | null>(null);
  const [practiceNote, setPracticeNote] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSave3DPractice = async () => {
    const numericGrade: 10 | 11 | 12 =
      sim.grade === 10 || sim.grade === 11 || sim.grade === 12 ? sim.grade : 11;
    const summaryParams = sim.params
      .map((p) => `${p.label}=${params[p.key] ?? p.defaultValue}${p.unit ? ` ${p.unit}` : ''}`)
      .join('; ');
    await saveOfflinePractice({
      sourceType: 'sim-3d',
      experimentId: sim.id,
      experimentCode: `3D-${String(sim.index).padStart(2, '0')}`,
      experimentTitle: sim.title,
      grade: numericGrade,
      params,
      observation: `Mô hình 3D (${sim.formula}) · Tham số: ${summaryParams}`,
      trials: [],
      conclusion: practiceNote.trim() || `Quan sát mô phỏng 3D: ${sim.description}`,
    });
    setSavedNotice('Đã lưu tiến trình thực hành 3D vào bộ nhớ ngoại tuyến (IndexedDB).');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const [gradeFilter, setGradeFilter] = useState<'all' | 10 | 11 | 12 | 'Mở rộng'>('all');
  const filteredSims = useMemo(
    () => SIMULATIONS_3D.filter((s) => gradeFilter === 'all' || s.grade === gradeFilter),
    [gradeFilter]
  );

  return (
    <div className="space-y-4">
      {/* Header & Model Picker Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="pls-page-title text-slate-900">Không gian mô phỏng Vật lý 3D</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {SIMULATIONS_3D.length} mô hình WebGL tương tác · Kéo chuột / bàn di chuột để xoay, cuộn con lăn hoặc hai ngón để thu phóng, giữ chuột phải (hoặc Shift + kéo trên macOS) để di chuyển góc nhìn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-800 max-w-full sm:max-w-xs"
          >
            {SIMULATIONS_3D.map((item) => (
              <option key={item.id} value={item.id}>
                {item.index}. {item.title}
              </option>
            ))}
          </select>
          <button
            onClick={() => setSnapSeq((s) => s + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            Chụp 3D
          </button>
        </div>
      </div>

      {/* Main 3D Viewport with Unobstructed Center & Collapsible Bottom Dock */}
      <div className="relative w-full h-[560px] lg:h-[640px] rounded-2xl overflow-hidden border border-slate-300 bg-slate-950">
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center text-sky-200 text-sm font-medium bg-slate-950">
              Đang khởi tạo bộ dựng mô phỏng 3D WebGL...
            </div>
          }
        >
          <ThreeLabViewport
            sim={sim}
            params={params}
            isPlaying={isPlaying}
            cameraPresetReq={camReq}
            snapshotReq={snapSeq}
            onWebGLContextError={(msg) => setWebglWarning(msg || null)}
          />
        </Suspense>

        {/* Top-Left Minimal Spec Header (solid/rgba surface, NO backdrop-blur over WebGL) */}
        <div
          className="absolute top-4 left-4 max-w-md rounded-xl px-3.5 py-2.5 border border-slate-700 text-white pointer-events-auto"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
        >
          <div className="text-[11px] text-sky-300 font-mono-tabular">
            Mô hình 3D #{sim.index} · {sim.grade === 'Mở rộng' ? 'Mở rộng' : `Lớp ${sim.grade}`} · {sim.formula}
          </div>
          <div className="text-sm font-bold mt-0.5">{sim.title}</div>
          <div className="text-xs text-slate-300 mt-1 leading-relaxed">{sim.description}</div>
        </div>

        {webglWarning && (
          <div className="absolute top-4 right-4 bg-amber-900/90 text-amber-100 text-xs px-3 py-2 rounded-lg border border-amber-500">
            {webglWarning}
          </div>
        )}

        {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
        <div
          className="absolute left-1/2 -translate-x-1/2 transition-transform duration-200 flex flex-col items-center w-[94%] max-w-[920px] pointer-events-none"
          style={{
            bottom: '16px',
            transform: dockCollapsed ? 'translate(-50%, calc(100% - 34px))' : 'translate(-50%, 0)',
          }}
        >
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg text-[11px] font-semibold text-slate-200 border border-b-0 border-slate-700"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {dockCollapsed ? 'Hiện bảng điều khiển 3D' : 'Thu gọn điều khiển'}
          </button>

          <div
            className="pointer-events-auto w-full rounded-xl border border-slate-700 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          >
            {/* Playback & Camera Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-lg"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Tạm dừng' : 'Tiếp tục'}
              </button>
              <button
                onClick={() => {
                  const o: Record<string, number> = {};
                  sim.params.forEach((p) => (o[p.key] = p.defaultValue));
                  setParams(o);
                  if (sim.cameraPresets[0]) {
                    setCamReq({ pos: sim.cameraPresets[0].pos, target: sim.cameraPresets[0].target, seq: Date.now() });
                  }
                }}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg"
                title="Đặt lại tham số & góc nhìn mặc định"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1 pl-2 border-l border-slate-700">
                {sim.cameraPresets.map((preset, i) => (
                  <button
                    key={preset.label}
                    onClick={() => setCamReq({ pos: preset.pos, target: preset.target, seq: Date.now() + i })}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Model Parameter Sliders */}
            <div className="flex flex-wrap items-center gap-4">
              {sim.params.map((p) => {
                const v = params[p.key] ?? p.defaultValue;
                return (
                  <div key={p.key} className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-300 whitespace-nowrap">
                      {p.label}: <strong className="font-mono-tabular text-sky-300">{v} {p.unit}</strong>
                    </span>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={v}
                      onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: parseFloat(e.target.value) }))}
                      className="w-24 accent-sky-500 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Offline 3D Practice Notes & Save Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <input
          type="text"
          value={practiceNote}
          onChange={(e) => setPracticeNote(e.target.value)}
          placeholder="Ghi chú quan sát / nhận xét mô phỏng 3D để lưu ngoại tuyến..."
          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-sky-500"
        />
        <button
          type="button"
          onClick={() => void handleSave3DPractice()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          Lưu bài thực hành 3D
        </button>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {savedNotice}
          </span>
        )}
      </div>

      {/* Filter Pills + Full 3D Model Grid */}
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 10, 11, 12, 'Mở rộng'] as const).map((g) => (
          <button
            key={String(g)}
            onClick={() => setGradeFilter(g)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              gradeFilter === g
                ? 'bg-sky-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {g === 'all' ? `Tất cả (${SIMULATIONS_3D.length})` : g === 'Mở rộng' ? 'Mở rộng' : `Vật lý ${g}`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {filteredSims.map((item) => (
          <button
            key={item.id}
            onClick={() => setSelectedId(item.id)}
            className={`p-3 rounded-xl border text-left transition-colors ${
              item.id === selectedId
                ? 'bg-sky-50 border-sky-500 text-sky-900'
                : 'bg-white border-slate-200 text-slate-700 hover:border-sky-300'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-slate-500">
              3D-{String(item.index).padStart(2, '0')} · {item.grade === 'Mở rộng' ? 'Mở rộng' : `Lớp ${item.grade}`}
            </div>
            <div className="text-xs font-bold mt-0.5 line-clamp-2">{item.title}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
