import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { exportCSVExcel } from '../../utils/exportUtils';

interface SensorSample {
  t: number; // s
  x: number;
  y: number;
  z: number;
  mark?: boolean;
}

type SensorKind = 'accel' | 'gyro' | 'gps';

const SENSOR_EXPERIMENTS_27 = [
  '1. Đo gia tốc trọng trường bằng phương pháp phù hợp (giá đỡ/con lắc)',
  '2. Gia tốc trong thang máy (cầm chắc điện thoại khi thang máy khởi động)',
  '3. Gia tốc khi đi bộ đều',
  '4. Gia tốc khi chuyển động thẳng trên mặt phẳng ngang',
  '5. Khảo sát định luật II Newton trên xe lăn có gắn điện thoại cố định',
  '6. Dao động của con lắc đơn (gắn túi bảo vệ chắc chắn)',
  '7. Dao động của con lắc lò xo treo cố định',
  '8. Dao động tắt dần trong không khí',
  '9. Đo chu kì dao động T từ đồ thị gia tốc',
  '10. Đo tần số dao động f = 1/T',
  '11. Khảo sát chuyển động tròn trên bàn xoay an toàn',
  '12. Đo tốc độ góc ω bằng con quay hồi chuyển',
  '13. Khảo sát gia tốc hướng tâm a_ht = ω²r',
  '14. Đo góc nghiêng mặt phẳng nghiêng bằng cảm biến trọng lực',
  '15. Xác định phương hướng (khi trình duyệt hỗ trợ la bàn)',
  '16. Khảo sát từ trường nam châm (dùng app từ kế hỗ trợ)',
  '17. Khảo sát từ trường theo khoảng cách r',
  '18. Khảo sát từ trường Trái Đất',
  '19. Đo tần số âm bằng Dao động kí / Microphone',
  '20. Phân tích phổ âm FFT của nhạc cụ/âm thoa',
  '21. Khảo sát cường độ âm tương đối theo khoảng cách',
  '22. Đo tốc độ truyền âm bằng ống cộng hưởng',
  '23. Hiệu ứng Doppler với nguồn âm di chuyển an toàn',
  '24. Hiện tượng cộng hưởng âm học',
  '25. Khảo sát độ sáng tương đối (nếu thiết bị có AmbientLightSensor)',
  '26. Đo tốc độ tức thời bằng GPS ngoài trời',
  '27. Khảo sát quãng đường chuyển động bằng GPS',
];

export const SensorLabPage: React.FC = () => {
  const [sensorKind, setSensorKind] = useState<SensorKind>('accel');
  const [isRecording, setIsRecording] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [samples, setSamples] = useState<SensorSample[]>([]);
  const [zeroOffset, setZeroOffset] = useState({ x: 0, y: 0, z: 0 });
  const [latest, setLatest] = useState({ x: 0, y: 0, z: 0 });
  const [supportInfo, setSupportInfo] = useState({
    motion: false,
    orientation: false,
    gps: false,
  });

  const startTsRef = useRef<number>(0);
  const watchIdRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSampleTsRef = useRef<number>(0);

  useEffect(() => {
    setSupportInfo({
      motion: typeof window !== 'undefined' && 'DeviceMotionEvent' in window,
      orientation: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
      gps: typeof navigator !== 'undefined' && 'geolocation' in navigator,
    });
  }, []);

  const stopAll = () => {
    setIsRecording(false);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const handleStart = async () => {
    setStatusMsg(null);

    if (sensorKind === 'accel') {
      if (!('DeviceMotionEvent' in window)) {
        setStatusMsg('Thiết bị/trình duyệt này không hỗ trợ DeviceMotionEvent (gia tốc kế). Hãy mở trên điện thoại hoặc nhập tệp CSV đã đo.');
        return;
      }
      const dme = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof dme.requestPermission === 'function') {
        try {
          const perm = await dme.requestPermission();
          if (perm !== 'granted') {
            setStatusMsg('Bạn chưa cấp quyền truy cập gia tốc kế trên trình duyệt iOS/Safari.');
            return;
          }
        } catch {
          setStatusMsg('Không thể xin quyền cảm biến chuyển động trên thiết bị này.');
          return;
        }
      }
      startTsRef.current = performance.now();
      setIsRecording(true);
      setStatusMsg('Đang lắng nghe dữ liệu thật từ gia tốc kế (lưu ý: máy tính để bàn thường không phát sự kiện cảm biến).');
      return;
    }

    if (sensorKind === 'gyro') {
      if (!('DeviceOrientationEvent' in window)) {
        setStatusMsg('Thiết bị/trình duyệt này không hỗ trợ DeviceOrientationEvent (con quay hồi chuyển/góc nghiêng).');
        return;
      }
      const doe = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof doe.requestPermission === 'function') {
        try {
          const perm = await doe.requestPermission();
          if (perm !== 'granted') {
            setStatusMsg('Bạn chưa cấp quyền truy cập cảm biến định hướng.');
            return;
          }
        } catch {
          setStatusMsg('Không thể xin quyền cảm biến định hướng.');
          return;
        }
      }
      startTsRef.current = performance.now();
      setIsRecording(true);
      setStatusMsg('Đang lắng nghe góc quay α, β, γ thực tế từ thiết bị.');
      return;
    }

    if (sensorKind === 'gps') {
      if (!navigator.geolocation) {
        setStatusMsg('Trình duyệt không hỗ trợ GPS (Geolocation).');
        return;
      }
      startTsRef.current = performance.now();
      setIsRecording(true);
      setStatusMsg('Đang yêu cầu vị trí GPS thực tế...');
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const t = Number(((performance.now() - startTsRef.current) / 1000).toFixed(2));
          const x = Number(pos.coords.latitude.toFixed(6));
          const y = Number(pos.coords.longitude.toFixed(6));
          const z = Number((pos.coords.speed ?? 0).toFixed(2));
          setLatest({ x, y, z });
          setSamples((prev) => [...prev.slice(-199), { t, x, y, z }]);
        },
        () => {
          setStatusMsg('Không thể lấy tín hiệu GPS. Hãy kiểm tra quyền vị trí và thử ngoài trời.');
          stopAll();
        },
        { enableHighAccuracy: true, maximumAge: 1000 }
      );
    }
  };

  useEffect(() => {
    if (!isRecording) return;

    const onMotion = (e: DeviceMotionEvent) => {
      if (sensorKind !== 'accel') return;
      const now = performance.now();
      if (now - lastSampleTsRef.current < 80) return; // ~12 Hz an toàn
      lastSampleTsRef.current = now;
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      const rx = (acc.x ?? 0) - zeroOffset.x;
      const ry = (acc.y ?? 0) - zeroOffset.y;
      const rz = (acc.z ?? 0) - zeroOffset.z;
      const t = Number(((now - startTsRef.current) / 1000).toFixed(2));
      setLatest({ x: Number(rx.toFixed(3)), y: Number(ry.toFixed(3)), z: Number(rz.toFixed(3)) });
      setSamples((prev) => [...prev.slice(-199), { t, x: rx, y: ry, z: rz }]);
    };

    const onOrient = (e: DeviceOrientationEvent) => {
      if (sensorKind !== 'gyro') return;
      const now = performance.now();
      if (now - lastSampleTsRef.current < 80) return;
      lastSampleTsRef.current = now;
      const rx = (e.alpha ?? 0) - zeroOffset.x;
      const ry = (e.beta ?? 0) - zeroOffset.y;
      const rz = (e.gamma ?? 0) - zeroOffset.z;
      const t = Number(((now - startTsRef.current) / 1000).toFixed(2));
      setLatest({ x: Number(rx.toFixed(2)), y: Number(ry.toFixed(2)), z: Number(rz.toFixed(2)) });
      setSamples((prev) => [...prev.slice(-199), { t, x: rx, y: ry, z: rz }]);
    };

    window.addEventListener('devicemotion', onMotion);
    window.addEventListener('deviceorientation', onOrient);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, [isRecording, sensorKind, zeroOffset]);

  useEffect(() => () => stopAll(), []);

  const stats = useMemo(() => {
    if (samples.length === 0) return { mx: 0, my: 0, mz: 0 };
    const sum = samples.reduce(
      (a, s) => ({ x: a.x + s.x, y: a.y + s.y, z: a.z + s.z }),
      { x: 0, y: 0, z: 0 }
    );
    return {
      mx: sum.x / samples.length,
      my: sum.y / samples.length,
      mz: sum.z / samples.length,
    };
  }, [samples]);

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter(Boolean).slice(1);
      const parsed: SensorSample[] = [];
      for (const line of lines) {
        const parts = line.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
        if (parts.length >= 4) {
          const t = parseFloat(parts[0]);
          const x = parseFloat(parts[1]);
          const y = parseFloat(parts[2]);
          const z = parseFloat(parts[3]);
          if ([t, x, y, z].every((n) => Number.isFinite(n))) {
            parsed.push({ t, x, y, z, mark: parts[4] === 'MARK' });
          }
        }
      }
      if (parsed.length > 0) {
        setSamples(parsed);
        const last = parsed[parsed.length - 1];
        setLatest({ x: last.x, y: last.y, z: last.z });
        setStatusMsg(`Đã nhập thành công ${parsed.length} mẫu dữ liệu từ tệp CSV.`);
      } else {
        setStatusMsg('Tệp CSV không đúng định dạng (t, x, y, z).');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const axisLabels =
    sensorKind === 'accel'
      ? ['ax (m/s²)', 'ay (m/s²)', 'az (m/s²)']
      : sensorKind === 'gyro'
      ? ['α (°)', 'β (°)', 'γ (°)']
      : ['Vĩ độ (°)', 'Kinh độ (°)', 'Tốc độ (m/s)'];

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
            <Smartphone className="w-4 h-4" /> Thu thập dữ liệu thực nghiệm
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">Phòng thí nghiệm cảm biến điện thoại</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Đọc trực tiếp từ phần cứng thiết bị (Gia tốc kế, Con quay/Góc nghiêng, GPS). Không giả lập số liệu đo thật. Hỗ trợ xuất/nhập CSV để đồng bộ với máy tính khi không có WebRTC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRecording ? (
            <button
              type="button"
              onClick={stopAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              <Pause className="w-4 h-4" /> Tạm dừng đo
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleStart()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              <Play className="w-4 h-4" /> Bắt đầu ghi
            </button>
          )}
          <button
            type="button"
            onClick={() => setZeroOffset({ x: latest.x, y: latest.y, z: latest.z })}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
          >
            Hiệu chỉnh điểm 0
          </button>
          <button
            type="button"
            disabled={samples.length === 0}
            onClick={() =>
              setSamples((prev) =>
                prev.map((s, i) => (i === prev.length - 1 ? { ...s, mark: true } : s))
              )
            }
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold disabled:opacity-40"
          >
            <Flag className="w-3.5 h-3.5" /> Đánh dấu
          </button>
          <button
            type="button"
            onClick={() => {
              stopAll();
              setSamples([]);
              setZeroOffset({ x: 0, y: 0, z: 0 });
              setLatest({ x: 0, y: 0, z: 0 });
            }}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
            title="Xóa mẫu đo"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hardware Support Readout */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium ${
            supportInfo.motion
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Gia tốc kế API: {supportInfo.motion ? 'Có hỗ trợ' : 'Không hỗ trợ'}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium ${
            supportInfo.orientation
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Góc nghiêng/La bàn API: {supportInfo.orientation ? 'Có hỗ trợ' : 'Không hỗ trợ'}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium ${
            supportInfo.gps
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          GPS Geolocation API: {supportInfo.gps ? 'Có hỗ trợ' : 'Không hỗ trợ'}
        </span>
      </div>

      {statusMsg && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Sensor Picker & Live Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2.5">
            <div className="flex gap-1.5">
              {[
                { id: 'accel', label: 'Gia tốc kế (3 trục)' },
                { id: 'gyro', label: 'Góc nghiêng / Con quay' },
                { id: 'gps', label: 'GPS (Tốc độ / Quãng đường)' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    stopAll();
                    setSensorKind(s.id as SensorKind);
                    setSamples([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    sensorKind === s.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={samples.length === 0}
                onClick={() =>
                  exportCSVExcel(
                    ['t_s', axisLabels[0], axisLabels[1], axisLabels[2], 'Mark'],
                    samples.map((s) => [s.t, s.x, s.y, s.z, s.mark ? 'MARK' : '']),
                    `Cam_bien_${sensorKind}.csv`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 text-xs font-semibold text-sky-700 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" /> Xuất CSV
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <Upload className="w-3.5 h-3.5" /> Nhập CSV
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsv}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: axisLabels[0], val: latest.x, avg: stats.mx, cls: 'text-sky-700' },
              { label: axisLabels[1], val: latest.y, avg: stats.my, cls: 'text-emerald-700' },
              { label: axisLabels[2], val: latest.z, avg: stats.mz, cls: 'text-indigo-700' },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className={`text-lg sm:text-xl font-bold font-mono-tabular mt-0.5 ${item.cls}`}>
                  {item.val.toFixed(sensorKind === 'gps' ? 4 : 2)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono-tabular">
                  TB: {item.avg.toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          {/* 3-Axis SVG Chart */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">Đồ thị 3 trục theo thời gian</span>
              <span className="text-slate-500 font-mono-tabular">{samples.length} mẫu</span>
            </div>
            <div className="h-52 bg-slate-50 border border-slate-100 rounded-xl p-2">
              {samples.length < 2 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">
                  Nhấn “Bắt đầu ghi” trên thiết bị có cảm biến hoặc nhấn “Nhập CSV” để xem đồ thị số liệu thực tế.
                </div>
              ) : (
                <svg viewBox="0 0 600 180" className="w-full h-full">
                  {(() => {
                    const minT = samples[0].t;
                    const maxT = Math.max(samples[samples.length - 1].t, minT + 0.1);
                    const allV = samples.flatMap((s) => [s.x, s.y, s.z]);
                    const minV = Math.min(...allV, -1);
                    const maxV = Math.max(...allV, 1);
                    const mapPts = (key: 'x' | 'y' | 'z') =>
                      samples
                        .map((s) => {
                          const px = 20 + ((s.t - minT) / (maxT - minT)) * 560;
                          const py = 160 - ((s[key] - minV) / (maxV - minV)) * 140;
                          return `${px.toFixed(1)},${py.toFixed(1)}`;
                        })
                        .join(' ');
                    return (
                      <>
                        <line x1="20" y1="20" x2="20" y2="160" stroke="#cbd5e1" />
                        <line x1="20" y1="160" x2="580" y2="160" stroke="#cbd5e1" />
                        <polyline fill="none" stroke="#0284c7" strokeWidth="2" points={mapPts('x')} />
                        <polyline fill="none" stroke="#10b981" strokeWidth="2" points={mapPts('y')} />
                        <polyline fill="none" stroke="#6366f1" strokeWidth="2" points={mapPts('z')} />
                      </>
                    );
                  })()}
                </svg>
              )}
            </div>
          </div>
        </div>

        {/* 27 Proposed Experiments */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 max-h-[520px] flex flex-col">
          <div className="text-sm font-bold text-slate-900">
            Danh mục 27 thí nghiệm cảm biến đề xuất
          </div>
          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
            <strong>An toàn thiết bị:</strong> Tuyệt đối không thả rơi điện thoại không được bảo vệ hoặc thực hiện thao tác gây nguy hiểm.
          </div>
          <div className="overflow-y-auto space-y-1.5 pr-1 flex-1">
            {SENSOR_EXPERIMENTS_27.map((item) => (
              <div
                key={item}
                className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-2"
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
