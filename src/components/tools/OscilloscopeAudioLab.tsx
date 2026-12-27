import React, { useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, Mic, MicOff, Pause, Play, Volume2, VolumeX } from 'lucide-react';

type WaveKind = 'sine' | 'triangle' | 'square' | 'sawtooth';

export const OscilloscopeAudioLab: React.FC = () => {
  const [sourceMode, setSourceMode] = useState<'generator' | 'mic'>('generator');
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const [tonePlaying, setTonePlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [masterVol, setMasterVol] = useState(0.2); // giới hạn an toàn mặc định
  const [freq1, setFreq1] = useState(440);
  const [freq2, setFreq2] = useState(444);
  const [enableTone2, setEnableTone2] = useState(true);
  const [wave1, setWave1] = useState<WaveKind>('sine');
  const [wave2, setWave2] = useState<WaveKind>('sine');
  const [frozen, setFrozen] = useState(false);

  const [dominantFreq, setDominantFreq] = useState<number>(440);
  const [relativeLevel, setRelativeLevel] = useState<number>(0);

  const timeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fftCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const osc1Ref = useRef<OscillatorNode | null>(null);
  const osc2Ref = useRef<OscillatorNode | null>(null);
  const gain1Ref = useRef<GainNode | null>(null);
  const gain2Ref = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;

  const ensureAudioContext = () => {
    if (!audioCtxRef.current) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      masterGainRef.current = master;
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const stopGenerator = () => {
    try {
      osc1Ref.current?.stop();
      osc1Ref.current?.disconnect();
    } catch {
      // ignore
    }
    try {
      osc2Ref.current?.stop();
      osc2Ref.current?.disconnect();
    } catch {
      // ignore
    }
    osc1Ref.current = null;
    osc2Ref.current = null;
    gain1Ref.current = null;
    gain2Ref.current = null;
    setTonePlaying(false);
  };

  const stopMic = () => {
    micSourceRef.current?.disconnect();
    micSourceRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    setMicActive(false);
  };

  const startGenerator = () => {
    stopMic();
    setMicError(null);
    const ctx = ensureAudioContext();
    const master = masterGainRef.current!;
    master.gain.setValueAtTime(muted ? 0 : Math.min(0.4, masterVol), ctx.currentTime);

    const o1 = ctx.createOscillator();
    o1.type = wave1;
    o1.frequency.setValueAtTime(freq1, ctx.currentTime);
    const g1 = ctx.createGain();
    g1.gain.value = enableTone2 ? 0.5 : 1.0;
    o1.connect(g1).connect(master);
    o1.start();

    const o2 = ctx.createOscillator();
    o2.type = wave2;
    o2.frequency.setValueAtTime(freq2, ctx.currentTime);
    const g2 = ctx.createGain();
    g2.gain.value = enableTone2 ? 0.5 : 0;
    o2.connect(g2).connect(master);
    o2.start();

    osc1Ref.current = o1;
    osc2Ref.current = o2;
    gain1Ref.current = g1;
    gain2Ref.current = g2;
    setSourceMode('generator');
    setTonePlaying(true);
  };

  const startMic = async () => {
    stopGenerator();
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Trình duyệt hiện tại không hỗ trợ API thu âm Microphone.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = ensureAudioContext();
      const analyser = analyserRef.current!;
      // Không nối mic ra loa ngoài để tránh hú (feedback)
      analyser.disconnect();
      const src = ctx.createMediaStreamSource(stream);
      src.connect(analyser);
      micStreamRef.current = stream;
      micSourceRef.current = src;
      setSourceMode('mic');
      setMicActive(true);
    } catch {
      setMicError(
        'Không thể truy cập Microphone. Hãy kiểm tra quyền truy cập micro của trình duyệt hoặc thiết bị.'
      );
    }
  };

  // Khi chuyển về generator, nối lại analyser -> destination nếu đã ngắt
  useEffect(() => {
    if (sourceMode === 'generator' && audioCtxRef.current && analyserRef.current) {
      try {
        analyserRef.current.connect(audioCtxRef.current.destination);
      } catch {
        // already connected
      }
    }
  }, [sourceMode]);

  // Đồng bộ tham số phát âm thời gian thực
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (osc1Ref.current) {
      osc1Ref.current.type = wave1;
      osc1Ref.current.frequency.setTargetAtTime(freq1, ctx.currentTime, 0.015);
    }
    if (osc2Ref.current) {
      osc2Ref.current.type = wave2;
      osc2Ref.current.frequency.setTargetAtTime(freq2, ctx.currentTime, 0.015);
    }
    if (gain1Ref.current && gain2Ref.current) {
      gain1Ref.current.gain.setTargetAtTime(enableTone2 ? 0.5 : 1.0, ctx.currentTime, 0.02);
      gain2Ref.current.gain.setTargetAtTime(enableTone2 ? 0.5 : 0, ctx.currentTime, 0.02);
    }
    if (masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        muted ? 0 : Math.min(0.4, masterVol),
        ctx.currentTime,
        0.02
      );
    }
  }, [freq1, freq2, wave1, wave2, enableTone2, muted, masterVol]);

  // Vẽ dạng sóng & phổ FFT
  useEffect(() => {
    let rafId = 0;
    const timeBuf = new Float32Array(2048);
    const freqBuf = new Uint8Array(1024);
    let lastUi = 0;

    const draw = (now: number) => {
      const tc = timeCanvasRef.current;
      const fc = fftCanvasRef.current;
      const analyser = analyserRef.current;
      const ctx = audioCtxRef.current;

      if (!frozenRef.current && tc && fc) {
        const tctx = tc.getContext('2d');
        const fctx = fc.getContext('2d');

        if (tctx && fctx) {
          const w = tc.width;
          const h = tc.height;
          tctx.fillStyle = '#0f172a';
          tctx.fillRect(0, 0, w, h);

          // Lưới dao động kí
          tctx.strokeStyle = 'rgba(148,163,184,0.16)';
          tctx.lineWidth = 1;
          for (let x = 0; x <= w; x += 50) {
            tctx.beginPath();
            tctx.moveTo(x, 0);
            tctx.lineTo(x, h);
            tctx.stroke();
          }
          for (let y = 0; y <= h; y += 40) {
            tctx.beginPath();
            tctx.moveTo(0, y);
            tctx.lineTo(w, y);
            tctx.stroke();
          }
          tctx.strokeStyle = 'rgba(56,189,248,0.4)';
          tctx.beginPath();
          tctx.moveTo(0, h / 2);
          tctx.lineTo(w, h / 2);
          tctx.stroke();

          if (analyser && ctx && (tonePlaying || micActive)) {
            analyser.getFloatTimeDomainData(timeBuf);
            analyser.getByteFrequencyData(freqBuf);

            let sumSq = 0;
            tctx.strokeStyle = '#38bdf8';
            tctx.lineWidth = 2;
            tctx.beginPath();
            const len = Math.min(800, timeBuf.length);
            for (let i = 0; i < len; i++) {
              const v = timeBuf[i];
              sumSq += v * v;
              const px = (i / (len - 1)) * w;
              const py = h / 2 - v * (h * 0.42);
              if (i === 0) tctx.moveTo(px, py);
              else tctx.lineTo(px, py);
            }
            tctx.stroke();

            // FFT spectrum
            const fw = fc.width;
            const fh = fc.height;
            fctx.fillStyle = '#0f172a';
            fctx.fillRect(0, 0, fw, fh);

            let peakBin = 0;
            let peakVal = 0;
            const maxFreqDisplay = 2400; // Hz
            const nyquist = ctx.sampleRate / 2;
            const displayBins = Math.min(
              freqBuf.length,
              Math.floor((maxFreqDisplay / nyquist) * freqBuf.length)
            );

            for (let i = 1; i < displayBins; i++) {
              if (freqBuf[i] > peakVal) {
                peakVal = freqBuf[i];
                peakBin = i;
              }
              const bh = (freqBuf[i] / 255) * (fh - 22);
              const bx = (i / displayBins) * fw;
              const bw = Math.max(2, fw / displayBins);
              fctx.fillStyle = '#6366f1';
              fctx.fillRect(bx, fh - 18 - bh, bw, bh);
            }

            fctx.fillStyle = '#94a3b8';
            fctx.font = '11px monospace';
            [0, 500, 1000, 1500, 2000].forEach((hz) => {
              const lx = (hz / maxFreqDisplay) * fw;
              fctx.fillText(`${hz} Hz`, Math.min(fw - 45, lx + 2), fh - 4);
            });

            if (now - lastUi > 120) {
              lastUi = now;
              const rms = Math.sqrt(sumSq / len);
              setRelativeLevel(Math.min(100, Math.round(rms * 260)));
              if (peakVal > 20) {
                const hz = (peakBin * nyquist) / freqBuf.length;
                setDominantFreq(Math.round(hz));
              }
            }
          } else {
            // Vẽ dạng sóng lý thuyết xem trước khi chưa nhấn phát
            tctx.strokeStyle = 'rgba(56,189,248,0.55)';
            tctx.lineWidth = 1.8;
            tctx.beginPath();
            const sampleT = 0.025; // 25 ms
            for (let px = 0; px < w; px++) {
              const t = (px / w) * sampleT;
              const s1 = Math.sin(2 * Math.PI * freq1 * t);
              const s2 = enableTone2 ? Math.sin(2 * Math.PI * freq2 * t) : 0;
              const val = enableTone2 ? 0.48 * (s1 + s2) : 0.8 * s1;
              const py = h / 2 - val * (h * 0.4);
              if (px === 0) tctx.moveTo(px, py);
              else tctx.lineTo(px, py);
            }
            tctx.stroke();

            const fw = fc.width;
            const fh = fc.height;
            fctx.fillStyle = '#0f172a';
            fctx.fillRect(0, 0, fw, fh);
            fctx.fillStyle = '#64748b';
            fctx.font = '12px sans-serif';
            fctx.fillText('Nhấn "Phát tín hiệu" hoặc "Thu Microphone" để phân tích phổ FFT thực tế', 24, fh / 2);
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [tonePlaying, micActive, freq1, freq2, enableTone2]);

  useEffect(() => {
    return () => {
      stopGenerator();
      stopMic();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const beatFreq = enableTone2 ? Math.abs(freq1 - freq2) : 0;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
            <Activity className="w-4 h-4" /> Thực hành Âm học · Web Audio API
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">Dao động kí ảo &amp; Phân tích âm thanh</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Phát tín hiệu chuẩn, so sánh hai sóng âm khảo sát hiện tượng phách, hoặc thu âm từ Microphone để phân tích dạng sóng và phổ FFT theo thời gian thực.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tonePlaying ? (
            <button
              type="button"
              onClick={stopGenerator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              <Pause className="w-4 h-4" /> Dừng phát
            </button>
          ) : (
            <button
              type="button"
              onClick={startGenerator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              <Play className="w-4 h-4" /> Phát tín hiệu
            </button>
          )}

          {micActive ? (
            <button
              type="button"
              onClick={stopMic}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold"
            >
              <MicOff className="w-4 h-4" /> Tắt Microphone
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startMic()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Mic className="w-4 h-4" /> Thu Microphone
            </button>
          )}

          <button
            type="button"
            onClick={() => setFrozen((f) => !f)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
              frozen
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {frozen ? 'Đang giữ hình' : 'Giữ hình'}
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
            title={muted ? 'Bật âm lượng' : 'Tắt âm nhanh'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-600" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {micError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{micError}</span>
        </div>
      )}

      {/* Telemetry KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Tần số cơ bản đo được (FFT)</div>
          <div className="text-xl font-bold font-mono-tabular text-sky-700 mt-0.5">
            {tonePlaying || micActive ? `${dominantFreq} Hz` : `${freq1} Hz (mẫu)`}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Tần số phách lý thuyết |f₁ − f₂|</div>
          <div className="text-xl font-bold font-mono-tabular text-indigo-700 mt-0.5">
            {enableTone2 ? `${beatFreq} Hz` : 'Tắt kênh 2'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Biên độ tương đối (không phải dB SPL)</div>
          <div className="text-xl font-bold font-mono-tabular text-emerald-700 mt-0.5">
            {relativeLevel}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Âm lượng an toàn (tối đa 40%)</div>
          <input
            type="range"
            min={0}
            max={0.4}
            step={0.01}
            value={masterVol}
            onChange={(e) => setMasterVol(parseFloat(e.target.value))}
            className="w-full accent-sky-600 mt-1.5"
          />
        </div>
      </div>

      {/* Main Scopes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Dạng sóng theo thời gian u(t)
              </h2>
              <span className="text-[11px] text-slate-500 font-mono-tabular">
                {micActive ? 'Nguồn: Microphone thực tế' : 'Nguồn: Máy phát âm đôi Web Audio'}
              </span>
            </div>
            <canvas
              ref={timeCanvasRef}
              width={760}
              height={240}
              className="w-full h-56 rounded-xl bg-slate-900 block"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Phổ tần số FFT (0 – 2400 Hz)
              </h2>
              <span className="text-[11px] text-slate-500">
                Phân tích âm sắc &amp; hài bậc cao
              </span>
            </div>
            <canvas
              ref={fftCanvasRef}
              width={760}
              height={200}
              className="w-full h-48 rounded-xl bg-slate-900 block"
            />
          </div>
        </div>

        {/* Signal Generator Controls */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Điều khiển 2 kênh phát tín hiệu
          </h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">Kênh 1 (f₁)</span>
              <span className="font-mono-tabular font-bold text-sky-700">{freq1} Hz</span>
            </div>
            <input
              type="range"
              min={80}
              max={2000}
              step={1}
              value={freq1}
              onChange={(e) => setFreq1(Number(e.target.value))}
              className="w-full accent-sky-600"
            />
            <select
              value={wave1}
              onChange={(e) => setWave1(e.target.value as WaveKind)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50"
            >
              <option value="sine">Sóng hình sin (Âm thuần)</option>
              <option value="triangle">Sóng tam giác</option>
              <option value="square">Sóng vuông (Giàu hài lẻ)</option>
              <option value="sawtooth">Sóng răng cưa (Giàu âm sắc)</option>
            </select>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-100">
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="flex items-center gap-2 font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={enableTone2}
                  onChange={(e) => setEnableTone2(e.target.checked)}
                  className="accent-indigo-600"
                />
                Kênh 2 (f₂) — Khảo sát phách
              </span>
              <span className="font-mono-tabular font-bold text-indigo-700">{freq2} Hz</span>
            </label>
            <input
              type="range"
              disabled={!enableTone2}
              min={80}
              max={2000}
              step={1}
              value={freq2}
              onChange={(e) => setFreq2(Number(e.target.value))}
              className="w-full accent-indigo-600 disabled:opacity-40"
            />
            <select
              disabled={!enableTone2}
              value={wave2}
              onChange={(e) => setWave2(e.target.value as WaveKind)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 disabled:opacity-40"
            >
              <option value="sine">Sóng hình sin</option>
              <option value="triangle">Sóng tam giác</option>
              <option value="square">Sóng vuông</option>
              <option value="sawtooth">Sóng răng cưa</option>
            </select>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-[11px] text-slate-600 leading-relaxed">
            <div className="font-bold text-slate-800">Lưu ý khoa học &amp; an toàn thính giác</div>
            <p>
              • Giá trị biên độ hiển thị là <strong>mức tương đối (%)</strong>, không phải cường độ âm tuyệt đối theo đơn vị dB SPL do thiết bị chưa được hiệu chuẩn âm thanh.
            </p>
            <p>
              • Khi đặt f₁ = 440 Hz và f₂ = 444 Hz, học sinh sẽ nghe và quan sát biên độ dao động tuần hoàn với tần số phách <strong>f_phách = |440 − 444| = 4 Hz</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
