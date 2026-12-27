import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Gift,
  Grid,
  Puzzle,
  RotateCw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { GradeLevel, QuestionItem } from '../../types/physics';
import { MathText } from '../common/MathText';

interface PhysicsGamesHubProps {
  questions: QuestionItem[];
}

type GameMode = 'puzzle' | 'wheel' | 'matching' | 'race' | 'boxes';

const MATCH_PAIRS = [
  { id: 'f1', left: 'Định luật II Newton', right: 'F = m · a' },
  { id: 'f2', left: 'Đơn vị Áp suất (SI)', right: 'Pa (N/m²)' },
  { id: 'f3', left: 'Bước sóng cơ', right: 'λ = v / f' },
  { id: 'f4', left: 'Định luật Ohm', right: 'I = U / R' },
  { id: 'f5', left: 'Chu kì con lắc đơn', right: 'T = 2π√(l/g)' },
  { id: 'f6', left: 'Áp suất chất lỏng', right: 'p = ρ · g · h' },
];

export const PhysicsGamesHub: React.FC<PhysicsGamesHubProps> = ({ questions }) => {
  const [mode, setMode] = useState<GameMode>('puzzle');
  const [gradeFilter, setGradeFilter] = useState<'all' | GradeLevel>('all');
  const [score, setScore] = useState(0);
  const [teamScores, setTeamScores] = useState<[number, number]>([0, 0]);
  const [activeTeam, setActiveTeam] = useState<0 | 1>(0);

  // Puzzle state (6 pieces hiding a physics formula)
  const [openedPieces, setOpenedPieces] = useState<number[]>([]);
  const [activeQuestion, setActiveQuestion] = useState<QuestionItem | null>(null);
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Wheel state
  const [wheelAngle, setWheelAngle] = useState(0);
  const [wheelPoints, setWheelPoints] = useState<number | null>(null);

  // Race state (0..10 steps for 2 teams)
  const [racePos, setRacePos] = useState<[number, number]>([0, 0]);

  // Mystery boxes state
  const [boxStates, setBoxStates] = useState<Record<number, string>>({});

  // Matching state
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchMoves, setMatchMoves] = useState(0);

  const mcPool = useMemo(
    () =>
      questions.filter(
        (q) =>
          q.format === 'trac-nghiem' &&
          q.options?.length === 4 &&
          q.correctIndex !== undefined &&
          (gradeFilter === 'all' || q.grade === gradeFilter)
      ),
    [questions, gradeFilter]
  );

  const shuffledRight = useMemo(() => {
    return [...MATCH_PAIRS].sort((a, b) => a.right.localeCompare(b.right));
  }, []);

  const pickQuestion = () => {
    if (mcPool.length === 0) return null;
    const idx = Math.floor(Math.random() * mcPool.length);
    return mcPool[idx];
  };

  const handleOpenPuzzleOrBox = (slot: number) => {
    const q = pickQuestion();
    if (!q) {
      setFeedback({ ok: false, text: 'Không có câu hỏi trắc nghiệm phù hợp khối lớp đang chọn.' });
      return;
    }
    setPendingSlot(slot);
    setActiveQuestion(q);
    setFeedback(null);
  };

  const handleSpinWheel = () => {
    const prizes = [10, 20, 30, 50, 15, 25];
    const seg = Math.floor(Math.random() * prizes.length);
    const spin = 360 * 3 + seg * 60 + 30;
    setWheelAngle((prev) => prev + spin);
    setWheelPoints(prizes[seg]);
    const q = pickQuestion();
    setTimeout(() => {
      if (q) setActiveQuestion(q);
    }, 350);
  };

  const handleAnswer = (choiceIdx: number) => {
    if (!activeQuestion) return;
    const isRight = choiceIdx === activeQuestion.correctIndex;

    if (mode === 'puzzle') {
      if (isRight && pendingSlot !== null) {
        setOpenedPieces((p) => (p.includes(pendingSlot) ? p : [...p, pendingSlot]));
        setScore((s) => s + 10);
        setFeedback({ ok: true, text: 'Chính xác! +10 điểm và đã mở mảnh ghép.' });
      } else {
        setFeedback({ ok: false, text: 'Chưa đúng. Hãy thử lại hoặc chọn mảnh khác.' });
      }
    } else if (mode === 'wheel') {
      const pts = wheelPoints || 10;
      if (isRight) {
        setTeamScores((prev) => {
          const next: [number, number] = [...prev];
          next[activeTeam] += pts;
          return next;
        });
        setFeedback({ ok: true, text: `Đội ${activeTeam + 1} trả lời đúng! +${pts} điểm.` });
      } else {
        setFeedback({ ok: false, text: `Đội ${activeTeam + 1} chưa đúng. Chuyển lượt sang đội kia.` });
      }
      setActiveTeam((t) => (t === 0 ? 1 : 0));
    } else if (mode === 'race') {
      if (isRight) {
        setRacePos((prev) => {
          const next: [number, number] = [...prev];
          next[activeTeam] = Math.min(10, next[activeTeam] + 2);
          return next;
        });
        setFeedback({ ok: true, text: `Đội ${activeTeam + 1} tiến 2 chặng!` });
      } else {
        setFeedback({ ok: false, text: `Đội ${activeTeam + 1} giữ nguyên vị trí.` });
      }
      setActiveTeam((t) => (t === 0 ? 1 : 0));
    } else if (mode === 'boxes' && pendingSlot !== null) {
      const rewards = ['+20 điểm', '+10 điểm', '+50 điểm', 'Nhân đôi (+30)', '+15 điểm', 'Ngôi sao (+40)'];
      if (isRight) {
        const reward = rewards[pendingSlot % rewards.length];
        setBoxStates((prev) => ({ ...prev, [pendingSlot]: reward }));
        setScore((s) => s + 20);
        setFeedback({ ok: true, text: `Mở hộp #${pendingSlot + 1}: ${reward}!` });
      } else {
        setBoxStates((prev) => ({ ...prev, [pendingSlot]: 'Chưa mở' }));
        setFeedback({ ok: false, text: 'Trả lời chưa đúng nên hộp quà chưa được mở.' });
      }
    }
    setActiveQuestion(null);
    setPendingSlot(null);
  };

  const handleMatchClick = (side: 'left' | 'right', id: string) => {
    if (matchedIds.includes(id)) return;
    if (side === 'left') {
      setSelectedLeft(id);
      return;
    }
    if (!selectedLeft) return;
    setMatchMoves((m) => m + 1);
    if (selectedLeft === id) {
      setMatchedIds((prev) => [...prev, id]);
      setScore((s) => s + 10);
      setFeedback({ ok: true, text: 'Ghép cặp chính xác! +10 điểm.' });
    } else {
      setFeedback({ ok: false, text: 'Chưa khớp. Hãy thử lại!' });
    }
    setSelectedLeft(null);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700">
            <Gamepad2 className="w-4 h-4" /> Trò chơi hóa từ Ngân hàng câu hỏi thật
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">Trò chơi học tập Vật lý</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            5 chế độ chơi khác nhau về luật và cách tính điểm, lấy trực tiếp {mcPool.length} câu hỏi trắc nghiệm Vật lý hiện có trong ngân hàng đề.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={String(gradeFilter)}
            onChange={(e) => setGradeFilter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as GradeLevel))}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50"
          >
            <option value="all">Tất cả khối 10–12</option>
            <option value="10">Vật lý 10</option>
            <option value="11">Vật lý 11</option>
            <option value="12">Vật lý 12</option>
          </select>
          <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
            <Trophy className="w-4 h-4" /> Điểm cá nhân: {score}
          </span>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'puzzle', label: 'Lật mảnh ghép', icon: Puzzle },
          { id: 'wheel', label: 'Vòng quay câu hỏi', icon: RotateCw },
          { id: 'matching', label: 'Ghép đôi công thức', icon: Grid },
          { id: 'race', label: 'Đường đua 2 đội', icon: Trophy },
          { id: 'boxes', label: 'Hộp quà bí mật', icon: Gift },
        ].map((g) => {
          const Icon = g.icon;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setMode(g.id as GameMode);
                setActiveQuestion(null);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                mode === g.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {g.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Active Question Panel */}
      {activeQuestion && (
        <div className="bg-white border-2 border-sky-300 rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-700">
            Câu hỏi thử thách (Vật lý {activeQuestion.grade})
          </div>
          <div className="text-sm font-semibold text-slate-900">
            <MathText content={activeQuestion.prompt} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(activeQuestion.options || []).map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAnswer(idx)}
                className="text-left p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs sm:text-sm font-medium text-slate-800 transition-colors"
              >
                <span className="font-bold text-sky-700 mr-2">{String.fromCharCode(65 + idx)}.</span>
                <MathText content={opt} inline />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mode 1: Flip Puzzle */}
      {mode === 'puzzle' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="text-xs text-slate-600">
            <strong>Luật chơi:</strong> Mở đủ 6 mảnh ghép bằng cách trả lời đúng câu hỏi Vật lý để lộ công thức bí mật phía sau.
          </div>
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-gradient-to-br from-sky-900 to-indigo-900 p-6">
            <div className="text-center text-white py-10">
              <div className="text-xs uppercase tracking-widest text-sky-300 font-semibold">
                Công thức bí mật
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold font-mono mt-2">
                W = ½mv² + mgh = const
              </div>
              <div className="text-xs text-sky-200 mt-2">Định luật Bảo toàn cơ năng</div>
            </div>
            <div className="grid grid-cols-3 gap-2 absolute inset-0 p-2">
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const open = openedPieces.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={open}
                    onClick={() => handleOpenPuzzleOrBox(idx)}
                    className={`rounded-xl font-bold text-sm transition-all ${
                      open
                        ? 'opacity-0 pointer-events-none'
                        : 'bg-sky-600 hover:bg-sky-500 text-white border border-sky-400 shadow'
                    }`}
                  >
                    Mảnh #{idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpenedPieces([])}
            className="text-xs font-semibold text-slate-600 underline"
          >
            Úp lại tất cả mảnh ghép
          </button>
        </div>
      )}

      {/* Mode 2: Spin Wheel */}
      {mode === 'wheel' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row items-center gap-8">
          <div className="relative w-56 h-56 shrink-0 flex items-center justify-center">
            <div
              className="w-52 h-52 rounded-full border-8 border-slate-800 transition-transform duration-500 flex items-center justify-center text-white font-bold text-xs shadow-lg"
              style={{
                transform: `rotate(${wheelAngle}deg)`,
                background:
                  'conic-gradient(#0284c7 0 60deg, #6366f1 60deg 120deg, #0ea5e9 120deg 180deg, #10b981 180deg 240deg, #f59e0b 240deg 300deg, #ec4899 300deg 360deg)',
              }}
            >
              <span className="bg-white text-slate-900 px-3 py-1 rounded-full shadow">QUAY</span>
            </div>
          </div>
          <div className="space-y-3 flex-1">
            <div className="text-sm font-bold text-slate-900">
              Lượt hiện tại: <span className="text-sky-700">Đội {activeTeam + 1}</span>
            </div>
            <div className="flex gap-3 text-xs font-bold">
              <span className="px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800">
                Đội 1: {teamScores[0]} điểm
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800">
                Đội 2: {teamScores[1]} điểm
              </span>
            </div>
            <button
              type="button"
              onClick={handleSpinWheel}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold"
            >
              <RotateCw className="w-4 h-4" /> Quay vòng điểm &amp; Lấy câu hỏi
            </button>
            {wheelPoints !== null && (
              <div className="text-xs text-slate-600">
                Ô điểm vừa quay được: <strong>+{wheelPoints} điểm</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 3: Concept Matching */}
      {mode === 'matching' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span>
              <strong>Luật chơi:</strong> Chọn tên định luật/đại lượng bên trái rồi chọn công thức/đơn vị tương ứng bên phải.
            </span>
            <span className="font-mono-tabular text-slate-500">
              Đã ghép {matchedIds.length}/{MATCH_PAIRS.length} · {matchMoves} lượt
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              {MATCH_PAIRS.map((p) => {
                const done = matchedIds.includes(p.id);
                const sel = selectedLeft === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={done}
                    onClick={() => handleMatchClick('left', p.id)}
                    className={`w-full p-3 rounded-xl border text-left text-xs font-semibold transition-colors ${
                      done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : sel
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-sky-50'
                    }`}
                  >
                    {p.left}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2">
              {shuffledRight.map((p) => {
                const done = matchedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={done}
                    onClick={() => handleMatchClick('right', p.id)}
                    className={`w-full p-3 rounded-xl border text-left text-xs font-mono font-bold transition-colors ${
                      done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-white border-slate-200 text-indigo-800 hover:bg-indigo-50'
                    }`}
                  >
                    {p.right}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mode 4: Knowledge Race */}
      {mode === 'race' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              <strong>Luật chơi:</strong> Mỗi câu trả lời đúng giúp đội tiến 2 chặng. Đội chạm mốc 10 trước sẽ thắng!
            </span>
            <span className="font-bold text-sky-700">Lượt của: Đội {activeTeam + 1}</span>
          </div>
          {[0, 1].map((tIdx) => (
            <div key={tIdx} className="space-y-1">
              <div className="text-xs font-bold text-slate-700">
                Đội {tIdx + 1}: {racePos[tIdx]}/10 {racePos[tIdx] >= 10 && '🏆 CHIẾN THẮNG!'}
              </div>
              <div className="h-6 bg-slate-100 rounded-xl overflow-hidden p-0.5">
                <div
                  className={`h-full rounded-lg transition-all duration-300 ${
                    tIdx === 0 ? 'bg-sky-600' : 'bg-indigo-600'
                  }`}
                  style={{ width: `${(racePos[tIdx] / 10) * 100}%` }}
                />
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const q = pickQuestion();
                if (q) setActiveQuestion(q);
              }}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              Rút câu hỏi cho Đội {activeTeam + 1}
            </button>
            <button
              type="button"
              onClick={() => setRacePos([0, 0])}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold"
            >
              Chơi lại
            </button>
          </div>
        </div>
      )}

      {/* Mode 5: Mystery Boxes */}
      {mode === 'boxes' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="text-xs text-slate-600">
            <strong>Luật chơi:</strong> Chọn hộp quà bí mật và trả lời đúng câu hỏi Vật lý để nhận điểm thưởng ngẫu nhiên bên trong.
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleOpenPuzzleOrBox(idx)}
                className="p-5 rounded-2xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-center space-y-1.5 transition-colors"
              >
                <Gift className="w-7 h-7 text-amber-600 mx-auto" />
                <div className="text-sm font-bold text-slate-900">Hộp #{idx + 1}</div>
                {boxStates[idx] && (
                  <div className="text-xs font-semibold text-emerald-700">{boxStates[idx]}</div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
