import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart2,
  BookOpen,
  Box,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  FlaskConical,
  GraduationCap,
  Search,
  ShieldCheck,
  Sigma,
  Zap,
} from 'lucide-react';
import { ALL_EXPERIMENTS, LAB_CATEGORIES } from '../data/experiments';
import { FORMULAS_DATA, QUESTION_BANK_DATA } from '../data/knowledgeAndBank';
import { SIMULATIONS_3D } from '../data/simulations3d';
import { NavSectionId, UserAccount } from '../types/physics';

interface HomePageProps {
  currentUser: UserAccount;
  accounts: UserAccount[];
  onSwitchAccount: (acc: UserAccount) => void;
  onNavigate: (sec: NavSectionId) => void;
  onOpenExperiment: (expId: string) => void;
  onOpenSim3D: (simId: string) => void;
}

const SLIDES = [
  {
    id: 'projectile',
    expId: 'co-11',
    title: 'Chuyển động Ném xiên & Quỹ đạo Parabol',
    subtitle: 'Phòng Lab Cơ học · Vật lý 10',
    formula: 'y = x·tanα - g·x² / (2·v₀²·cos²α)',
  },
  {
    id: 'interference',
    expId: 'ds-11',
    title: 'Giao thoa Sóng cơ hai nguồn kết hợp',
    subtitle: 'Phòng Lab Dao động & Sóng · Vật lý 11',
    formula: 'd₂ - d₁ = k·λ (Cực đại)  |  (k + 0,5)·λ (Cực tiểu)',
  },
  {
    id: 'pendulum',
    expId: 'ds-03',
    title: 'Dao động điều hòa Con lắc đơn & Bảo toàn cơ năng',
    subtitle: 'Phòng Lab Dao động & Sóng · Vật lý 11',
    formula: 'T = 2π·√(l / g)  |  W = ½·m·g·l·α₀²',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  currentUser,
  accounts,
  onSwitchAccount,
  onNavigate,
  onOpenExperiment,
  onOpenSim3D,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeSlide = SLIDES[slideIdx];

  // Real interactive animated mini-simulation preview inside showcase slider
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let t = 0;

    const render = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      if (activeSlide.id === 'projectile') {
        const groundY = h - 36;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(20, groundY);
        ctx.lineTo(w - 20, groundY);
        ctx.stroke();

        // Draw parabolic arc
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        const span = w - 80;
        for (let px = 0; px <= span; px += 4) {
          const u = px / span;
          const py = groundY - 4 * 120 * u * (1 - u);
          if (px === 0) ctx.moveTo(40 + px, py);
          else ctx.lineTo(40 + px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        const u = (t * 0.38) % 1;
        const bx = 40 + u * span;
        const by = groundY - 4 * 120 * u * (1 - u);
        ctx.beginPath();
        ctx.arc(bx, by, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
      } else if (activeSlide.id === 'interference') {
        const s1x = w * 0.35;
        const s2x = w * 0.65;
        const sy = h * 0.5;
        for (let r = (t * 36) % 24; r < 220; r += 24) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(s1x, sy, r, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
          ctx.beginPath();
          ctx.arc(s2x, sy, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(s1x, sy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a78bfa';
        ctx.beginPath();
        ctx.arc(s2x, sy, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const px = w * 0.5;
        const py = 28;
        const len = 145;
        const theta = 0.42 * Math.cos(t * 2.4);
        const bx = px + len * Math.sin(theta);
        const by = py + len * Math.cos(theta);

        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px - 50, py);
        ctx.lineTo(px + 50, py);
        ctx.stroke();

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(bx, by, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
      }

      t += 0.016;
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeSlide.id]);

  const matchingExperiments = searchQuery.trim()
    ? ALL_EXPERIMENTS.filter(
        (e) =>
          e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.code.toLowerCase().includes(searchQuery.toLowerCase())
      ).slice(0, 6)
    : [];

  return (
    <div className="space-y-8">
      {/* Hero Discovery Banner */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="text-xs font-bold tracking-wider uppercase text-sky-700">
            Hệ sinh thái Vật lý THPT · Chương trình GDPT 2018
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
            PHYSICS LAB SMART 2026
            <span className="block text-lg sm:text-xl font-semibold text-sky-700 mt-1">
              Phòng thí nghiệm Vật lý thông minh
            </span>
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            <strong>Khám phá hiện tượng – Thực hành thí nghiệm – Kiến tạo tri thức.</strong> Trực quan hóa toàn bộ kiến thức Vật lý lớp 10, 11, 12 thông qua thí nghiệm tương tác, mô hình 3D WebGL, đồ thị đồng bộ thời gian thực và công cụ giảng dạy cho giáo viên.
          </p>

          {/* Smart Search Bar */}
          {currentUser.role !== 'parent' && (
            <div className="relative max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm thí nghiệm, hiện tượng, công thức (VD: Khe Young, Ném xiên, Phóng xạ)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-sky-500"
              />
              {matchingExperiments.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-20 space-y-1">
                  {matchingExperiments.map((ex) => (
                    <button
                      key={ex.id}
                      onClick={() => {
                        onOpenExperiment(ex.id);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-sky-50 text-xs flex items-center justify-between"
                    >
                      <span>
                        <strong className="font-mono text-sky-700 mr-1.5">[{ex.code}]</strong>
                        {ex.title}
                      </span>
                      <span className="text-slate-400">Lớp {ex.grade}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Real Computed Ecosystem Counts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xl font-extrabold font-mono text-sky-700">{ALL_EXPERIMENTS.length}</div>
              <div className="text-xs text-slate-600 mt-0.5">Thí nghiệm ảo 2D</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xl font-extrabold font-mono text-indigo-700">{SIMULATIONS_3D.length}</div>
              <div className="text-xs text-slate-600 mt-0.5">Mô phỏng 3D WebGL</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xl font-extrabold font-mono text-cyan-700">{FORMULAS_DATA.length}</div>
              <div className="text-xs text-slate-600 mt-0.5">Công thức giải tự động</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xl font-extrabold font-mono text-emerald-700">{QUESTION_BANK_DATA.length}</div>
              <div className="text-xs text-slate-600 mt-0.5">Câu hỏi chuẩn 2025</div>
            </div>
          </div>
        </div>

        {/* Interactive Animated Showcase Slider */}
        <div className="lg:col-span-5 bg-slate-900 rounded-2xl p-4 text-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              {activeSlide.subtitle}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setSlideIdx((i) => (i - 1 + SLIDES.length) % SLIDES.length)}
                className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSlideIdx((i) => (i + 1) % SLIDES.length)}
                className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <canvas ref={miniCanvasRef} width={420} height={200} className="w-full h-48 rounded-xl border border-slate-700" />
          <div className="space-y-1">
            <div className="text-sm font-bold text-white">{activeSlide.title}</div>
            <div className="text-xs font-mono text-cyan-300">{activeSlide.formula}</div>
          </div>
          {currentUser.role !== 'parent' && (
            <button
              onClick={() => onOpenExperiment(activeSlide.expId)}
              className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              Mở phòng Lab thực hành ngay <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {currentUser.role === 'parent' ? (
        <section className="bg-sky-50 border border-sky-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-sky-950">Cổng Theo dõi dành cho Phụ huynh</h2>
          <p className="text-sm text-sky-900">
            Tài khoản hiện tại được liên kết duy nhất với học sinh <strong>Nguyễn Minh Anh (Lớp 11A1)</strong>. Vui lòng mở mục <strong>Kết quả</strong> để xem điểm kiểm tra, số thí nghiệm đã hoàn thành và nhận xét của giáo viên.
          </p>
          <button
            onClick={() => onNavigate('results')}
            className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
          >
            Xem kết quả học tập của con
          </button>
        </section>
      ) : (
        <>
          {/* Grade 10, 11, 12 Curriculum Cards */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Chương trình Vật lý THPT (GDPT 2018)</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  grade: 10,
                  sec: 'grade-10' as NavSectionId,
                  topics: 'Phép đo & Sai số, Động học, Định luật Newton, Năng lượng, Động lượng, Chuyển động tròn, Hooke.',
                },
                {
                  grade: 11,
                  sec: 'grade-11' as NavSectionId,
                  topics: 'Dao động điều hòa, Con lắc, Sóng cơ, Sóng âm, Khe Young, Điện trường, Tụ điện, Định luật Ohm.',
                },
                {
                  grade: 12,
                  sec: 'grade-12' as NavSectionId,
                  topics: 'Vật lý nhiệt, Khí lí tưởng, Từ trường, Cảm ứng điện từ, Máy biến áp, Phóng xạ & Hạt nhân.',
                },
              ].map((item) => (
                <button
                  key={item.grade}
                  onClick={() => onNavigate(item.sec)}
                  className="text-left bg-white border border-slate-200 hover:border-sky-400 rounded-xl p-5 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-700 uppercase tracking-wider">
                      Kết nối tri thức
                    </span>
                    <GraduationCap className="w-5 h-5 text-sky-600" />
                  </div>
                  <div className="text-lg font-bold text-slate-900">Vật lý Lớp {item.grade}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.topics}</p>
                  <div className="text-xs font-semibold text-sky-700 inline-flex items-center gap-1 pt-1">
                    Khám phá bài học <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* 7 Virtual Labs & Specialized Studios */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">7 Phòng Lab Ảo & Xưởng Thực hành Chuyên sâu</h2>
              <button
                onClick={() => onNavigate('lab-hub')}
                className="text-xs font-semibold text-sky-700 hover:underline inline-flex items-center gap-1"
              >
                Xem toàn bộ {ALL_EXPERIMENTS.length} thí nghiệm <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                onClick={() => onNavigate('circuit-studio')}
                className="text-left bg-white border border-slate-200 hover:border-sky-400 rounded-xl p-4 space-y-1.5"
              >
                <Activity className="w-5 h-5 text-amber-600" />
                <div className="text-sm font-bold text-slate-900">Xưởng Mạch điện</div>
                <p className="text-xs text-slate-600">Lắp ráp mạch DC nối tiếp, song song, đo Ampe kế và Vôn kế thực.</p>
              </button>
              <button
                onClick={() => onNavigate('electric-field')}
                className="text-left bg-white border border-slate-200 hover:border-sky-400 rounded-xl p-4 space-y-1.5"
              >
                <Zap className="w-5 h-5 text-indigo-600" />
                <div className="text-sm font-bold text-slate-900">Điện trường & Đường sức</div>
                <p className="text-xs text-slate-600">Kéo thả điện tích điểm, bản tụ phẳng và đo đầu dò E, V.</p>
              </button>
              <button
                onClick={() => onNavigate('optical-bench')}
                className="text-left bg-white border border-slate-200 hover:border-sky-400 rounded-xl p-4 space-y-1.5"
              >
                <Eye className="w-5 h-5 text-violet-600" />
                <div className="text-sm font-bold text-slate-900">Băng Quang học</div>
                <p className="text-xs text-slate-600">Dựng 3 tia sáng qua thấu kính hội tụ, phân kì và gương cầu.</p>
              </button>
              <button
                onClick={() => onNavigate('measurement-lab')}
                className="text-left bg-white border border-slate-200 hover:border-sky-400 rounded-xl p-4 space-y-1.5"
              >
                <BarChart2 className="w-5 h-5 text-sky-600" />
                <div className="text-sm font-bold text-slate-900">Phòng Đo & Sai số</div>
                <p className="text-xs text-slate-600">Tính sai số ngẫu nhiên, hồi quy tuyến tính và xuất báo cáo Word.</p>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {LAB_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => onNavigate('lab-hub')}
                  className="bg-white border border-slate-200 hover:border-sky-400 rounded-xl p-3 text-left space-y-1"
                >
                  <FlaskConical className="w-4 h-4 text-sky-600" />
                  <div className="text-xs font-bold text-slate-900">{cat.shortName}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {ALL_EXPERIMENTS.filter((e) => e.lab === cat.id).length} bài
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Featured 3D Simulations & Quick Tools */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Box className="w-4 h-4 text-indigo-600" />
                  Không gian Mô phỏng 3D WebGL nổi bật
                </h2>
                <button
                  onClick={() => onNavigate('space-3d')}
                  className="text-xs font-semibold text-indigo-700 hover:underline"
                >
                  Xem cả {SIMULATIONS_3D.length} mô hình
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SIMULATIONS_3D.slice(0, 6).map((sim) => (
                  <button
                    key={sim.id}
                    onClick={() => onOpenSim3D(sim.id)}
                    className="text-left p-3 rounded-lg bg-slate-50 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40"
                  >
                    <div className="text-[11px] font-mono font-semibold text-indigo-700">
                      3D #{sim.index} · Lớp {sim.grade}
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5">{sim.title}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900">Công cụ Học tập & Tính toán nhanh</h2>
              <div className="space-y-2">
                <button
                  onClick={() => onNavigate('encyclopedia')}
                  className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-slate-800">
                    <BookOpen className="w-4 h-4 text-sky-600" /> Bách khoa Vật lý THPT
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  onClick={() => onNavigate('formulas')}
                  className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-slate-800">
                    <Sigma className="w-4 h-4 text-indigo-600" /> Kho Công thức Lớp 10–11–12
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  onClick={() => onNavigate('solver')}
                  className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-slate-800">
                    <Calculator className="w-4 h-4 text-emerald-600" /> Bộ giải & Tính toán từng bước
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  onClick={() => onNavigate('unit-converter')}
                  className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-slate-800">
                    <Compass className="w-4 h-4 text-cyan-600" /> Đổi đơn vị SI đa đại lượng
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* 3 Role Login Portals */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-sky-600" />
          3 Cổng truy cập theo Vai trò
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {accounts.map((acc) => {
            const active = acc.id === currentUser.id;
            return (
              <div
                key={acc.id}
                className={`bg-white rounded-xl p-5 border flex flex-col justify-between gap-3 ${
                  active ? 'border-sky-500 ring-2 ring-sky-100' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-sky-700 uppercase">{acc.title}</div>
                  <div className="text-base font-bold text-slate-900 mt-1">{acc.name}</div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {acc.role === 'teacher'
                      ? 'Soạn bài giảng, trình diễn thí nghiệm lớn, vẽ hình đề thi, trộn đề, giao nhiệm vụ và xuất Word/Excel.'
                      : acc.role === 'student'
                      ? 'Thực hành thí nghiệm theo quy trình 10 bước, dự đoán – đo đạc – vẽ đồ thị và luyện tập tự đánh giá.'
                      : 'Theo dõi kết quả kiểm tra, tiến độ thực hành và nhận xét của giáo viên dành riêng cho con.'}
                  </p>
                </div>
                <button
                  onClick={() => onSwitchAccount(acc)}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    active ? 'bg-sky-600 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {active ? 'Đang đăng nhập' : 'Đăng nhập vai trò này'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
