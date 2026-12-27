import React, { useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  SkipBack,
  SkipForward,
  Upload,
  Video,
} from 'lucide-react';
import { exportCSVExcel } from '../../utils/exportUtils';

interface TrackPoint {
  frame: number;
  t: number; // s
  px: number;
  py: number;
}

type ClickMode = 'track' | 'origin' | 'calib1' | 'calib2';

export const VideoMotionTracker: React.FC = () => {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [fps, setFps] = useState(30);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const [clickMode, setClickMode] = useState<ClickMode>('track');
  const [origin, setOrigin] = useState<{ x: number; y: number }>({ x: 80, y: 360 });
  const [calibP1, setCalibP1] = useState<{ x: number; y: number } | null>(null);
  const [calibP2, setCalibP2] = useState<{ x: number; y: number } | null>(null);
  const [calibMeters, setCalibMeters] = useState(1.0);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [graphAxis, setGraphAxis] = useState<'x' | 'y' | 'v'>('y');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleLoadVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setVideoName(file.name);
    setPoints([]);
    setCalibP1(null);
    setCalibP2(null);
    setIsPlaying(false);
    e.target.value = '';
  };

  const scaleMPerPx = useMemo(() => {
    if (!calibP1 || !calibP2) return 0.01; // mặc định 100 px = 1 m
    const distPx = Math.hypot(calibP2.x - calibP1.x, calibP2.y - calibP1.y);
    return distPx > 1 ? calibMeters / distPx : 0.01;
  }, [calibP1, calibP2, calibMeters]);

  const derivedRows = useMemo(() => {
    const sorted = [...points].sort((a, b) => a.t - b.t);
    return sorted.map((pt, i) => {
      const xM = (pt.px - origin.x) * scaleMPerPx;
      const yM = (origin.y - pt.py) * scaleMPerPx; // trục y hướng lên
      let vx = 0;
      let vy = 0;
      let v = 0;
      let ay = 0;
      if (i > 0) {
        const prev = sorted[i - 1];
        const dt = pt.t - prev.t;
        if (dt > 0.0001) {
          const prevXM = (prev.px - origin.x) * scaleMPerPx;
          const prevYM = (origin.y - prev.py) * scaleMPerPx;
          vx = (xM - prevXM) / dt;
          vy = (yM - prevYM) / dt;
          v = Math.hypot(vx, vy);
          if (i > 1) {
            const p2 = sorted[i - 2];
            const dt2 = prev.t - p2.t;
            if (dt2 > 0.0001) {
              const p2YM = (origin.y - p2.py) * scaleMPerPx;
              const prevVy = (prevYM - p2YM) / dt2;
              ay = (vy - prevVy) / dt;
            }
          }
        }
      }
      return {
        index: i + 1,
        frame: pt.frame,
        t: Number(pt.t.toFixed(3)),
        x: Number(xM.toFixed(3)),
        y: Number(yM.toFixed(3)),
        vx: Number(vx.toFixed(3)),
        vy: Number(vy.toFixed(3)),
        v: Number(v.toFixed(3)),
        ay: Number(ay.toFixed(3)),
      };
    });
  }, [points, origin, scaleMPerPx]);

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = overlayRef.current;
    if (!box || !videoUrl) return;
    const rect = box.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (clickMode === 'origin') {
      setOrigin({ x: px, y: py });
      setClickMode('track');
      return;
    }
    if (clickMode === 'calib1') {
      setCalibP1({ x: px, y: py });
      setClickMode('calib2');
      return;
    }
    if (clickMode === 'calib2') {
      setCalibP2({ x: px, y: py });
      setClickMode('track');
      return;
    }

    const v = videoRef.current;
    const t = v ? v.currentTime : 0;
    const frame = Math.round(t * fps);
    setPoints((prev) => [...prev, { frame, t, px, py }]);

    // Tự động bước tới 1 khung hình tiếp theo để giáo viên/HS bấm đánh dấu nhanh
    if (v && !v.paused) {
      v.pause();
      setIsPlaying(false);
    }
    if (v) {
      const nextT = Math.min(duration || v.duration || t + 1 / fps, t + 1 / fps);
      v.currentTime = nextT;
      setCurrentTime(nextT);
    }
  };

  const stepFrame = (dir: 1 | -1) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setIsPlaying(false);
    const nextT = Math.max(0, Math.min(v.duration || duration, v.currentTime + dir / fps));
    v.currentTime = nextT;
    setCurrentTime(nextT);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
            <Video className="w-4 h-4" /> Xử lý hoàn toàn cục bộ trên thiết bị
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">Phân tích video chuyển động (Tracker)</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Tải video MP4/WebM từ thiết bị (không upload lên máy chủ), hiệu chuẩn thước chuẩn, đặt gốc tọa độ O, đánh dấu vật qua từng khung hình để vẽ đồ thị x–t, y–t, v–t và tính gia tốc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Upload className="w-4 h-4" /> Chọn video từ máy
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="video/*"
            onChange={handleLoadVideo}
            className="hidden"
          />
          <button
            type="button"
            disabled={derivedRows.length === 0}
            onClick={() =>
              exportCSVExcel(
                ['Lan', 'Frame', 't_s', 'x_m', 'y_m', 'vx_ms', 'vy_ms', 'v_ms', 'ay_ms2'],
                derivedRows.map((r) => [r.index, r.frame, r.t, r.x, r.y, r.vx, r.vy, r.v, r.ay]),
                `Tracker_${videoName || 'chuyen_dong'}.csv`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40"
          >
            <Download className="w-4 h-4" /> Xuất CSV
          </button>
        </div>
      </div>

      {/* Tools Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setClickMode('origin')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              clickMode === 'origin'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" /> Đặt gốc O
          </button>
          <button
            type="button"
            onClick={() => {
              setCalibP1(null);
              setCalibP2(null);
              setClickMode('calib1');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              clickMode === 'calib1' || clickMode === 'calib2'
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" /> Hiệu chuẩn thước
          </button>
          <button
            type="button"
            onClick={() => setClickMode('track')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              clickMode === 'track'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Đánh dấu vị trí vật
          </button>
          <button
            type="button"
            onClick={() => setPoints([])}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Xóa điểm
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="text-slate-500">Chiều dài thước chuẩn (m):</span>
            <input
              type="number"
              min={0.05}
              step={0.1}
              value={calibMeters}
              onChange={(e) => setCalibMeters(Math.max(0.01, parseFloat(e.target.value) || 1))}
              className="w-16 px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono-tabular"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-slate-500">FPS:</span>
            <select
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              className="px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono-tabular"
            >
              <option value={24}>24</option>
              <option value={30}>30</option>
              <option value={60}>60</option>
              <option value={120}>120</option>
            </select>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Video Viewport + SVG Tracking Overlay */}
        <div className="xl:col-span-7 space-y-2.5">
          <div
            ref={overlayRef}
            onClick={handleOverlayClick}
            className="relative w-full h-[380px] sm:h-[420px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-300 cursor-crosshair select-none"
          >
            {videoUrl ? (
              <>
                <video
                  ref={videoRef}
                  src={videoUrl}
                  className="w-full h-full object-contain pointer-events-none"
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onEnded={() => setIsPlaying(false)}
                />
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  {/* Trục tọa độ O */}
                  <line x1={origin.x} y1={0} x2={origin.x} y2="100%" stroke="rgba(16,185,129,0.5)" strokeDasharray="4 4" />
                  <line x1={0} y1={origin.y} x2="100%" y2={origin.y} stroke="rgba(16,185,129,0.5)" strokeDasharray="4 4" />
                  <circle cx={origin.x} cy={origin.y} r={5} fill="#10b981" />
                  <text x={origin.x + 8} y={origin.y - 6} fontSize="11" fill="#34d399" fontWeight="bold">O</text>

                  {/* Thước hiệu chuẩn */}
                  {calibP1 && <circle cx={calibP1.x} cy={calibP1.y} r={5} fill="#f59e0b" />}
                  {calibP1 && calibP2 && (
                    <>
                      <line x1={calibP1.x} y1={calibP1.y} x2={calibP2.x} y2={calibP2.y} stroke="#f59e0b" strokeWidth={2.5} />
                      <circle cx={calibP2.x} cy={calibP2.y} r={5} fill="#f59e0b" />
                    </>
                  )}

                  {/* Quỹ đạo đánh dấu */}
                  {points.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      points={points.map((p) => `${p.px},${p.py}`).join(' ')}
                    />
                  )}
                  {points.map((p, idx) => (
                    <circle key={idx} cx={p.px} cy={p.py} r={4} fill="#38bdf8" stroke="#0f172a" strokeWidth={1.5} />
                  ))}
                </svg>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-6 text-center space-y-2">
                <Video className="w-10 h-10 text-slate-600" />
                <div className="text-sm font-semibold text-slate-200">
                  Chưa chọn video chuyển động
                </div>
                <div className="text-xs max-w-sm">
                  Nhấn “Chọn video từ máy” để nạp clip rơi tự do, ném ngang, ném xiên hoặc con lắc. Video chỉ xử lý trên trình duyệt, không tải lên máy chủ.
                </div>
              </div>
            )}
          </div>

          {/* Playback Controls */}
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!videoUrl}
                onClick={() => stepFrame(-1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40"
                title="Lùi 1 khung hình"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!videoUrl}
                onClick={togglePlay}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Dừng' : 'Phát'}
              </button>
              <button
                type="button"
                disabled={!videoUrl}
                onClick={() => stepFrame(1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40"
                title="Tiến 1 khung hình"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-mono-tabular text-slate-600">
              t = <strong>{currentTime.toFixed(3)} s</strong> / {duration.toFixed(2)} s · {points.length} điểm
            </div>
          </div>

          <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            <strong>Cảnh báo sai số đo:</strong> Cần đặt máy quay cố định vuông góc với mặt phẳng chuyển động và hiệu chuẩn bằng vật chuẩn cùng mặt phẳng để giảm sai số phối cảnh, méo ống kính và sai lệch FPS.
          </div>
        </div>

        {/* Graphs & Data Table */}
        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Đồ thị chuyển động</h2>
              <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg">
                {(['x', 'y', 'v'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setGraphAxis(k)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                      graphAxis === k ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {k}(t)
                  </button>
                ))}
              </div>
            </div>
            <div className="h-44 bg-slate-50 border border-slate-100 rounded-xl p-2">
              {derivedRows.length < 2 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Đánh dấu ít nhất 2 vị trí để vẽ đồ thị {graphAxis}(t)
                </div>
              ) : (
                <svg viewBox="0 0 360 150" className="w-full h-full">
                  {(() => {
                    const minT = derivedRows[0].t;
                    const maxT = Math.max(derivedRows[derivedRows.length - 1].t, minT + 0.05);
                    const vals = derivedRows.map((r) => r[graphAxis]);
                    const minV = Math.min(...vals);
                    const maxV = Math.max(...vals, minV + 0.05);
                    const pts = derivedRows
                      .map((r) => {
                        const px = 26 + ((r.t - minT) / (maxT - minT)) * 316;
                        const py = 128 - ((r[graphAxis] - minV) / (maxV - minV)) * 110;
                        return `${px.toFixed(1)},${py.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <>
                        <line x1="26" y1="14" x2="26" y2="128" stroke="#cbd5e1" />
                        <line x1="26" y1="128" x2="344" y2="128" stroke="#cbd5e1" />
                        <polyline fill="none" stroke="#0284c7" strokeWidth="2.2" points={pts} />
                      </>
                    );
                  })()}
                </svg>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Bảng số liệu x, y, v, a</h2>
            <div className="max-h-56 overflow-y-auto border border-slate-100 rounded-lg">
              <table className="w-full text-[11px] font-mono-tabular">
                <thead className="bg-slate-50 text-slate-600 sticky top-0">
                  <tr>
                    <th className="px-2 py-1.5 text-left">t (s)</th>
                    <th className="px-2 py-1.5 text-right">x (m)</th>
                    <th className="px-2 py-1.5 text-right">y (m)</th>
                    <th className="px-2 py-1.5 text-right">v (m/s)</th>
                    <th className="px-2 py-1.5 text-right">ay (m/s²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {derivedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-2 py-6 text-center text-slate-400 font-sans">
                        Chưa có điểm đánh dấu
                      </td>
                    </tr>
                  ) : (
                    derivedRows.map((r) => (
                      <tr key={r.index}>
                        <td className="px-2 py-1">{r.t}</td>
                        <td className="px-2 py-1 text-right">{r.x}</td>
                        <td className="px-2 py-1 text-right">{r.y}</td>
                        <td className="px-2 py-1 text-right text-sky-700 font-semibold">{r.v}</td>
                        <td className="px-2 py-1 text-right text-indigo-700">{r.ay}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
