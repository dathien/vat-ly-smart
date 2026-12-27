import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Printer, QrCode, RotateCcw } from 'lucide-react';
import { exportCSVExcel } from '../../utils/exportUtils';

type AnswerChoice = 'A' | 'B' | 'C' | 'D' | null;

/**
 * Tạo ma trận marker nhị phân định hướng 4x4 duy nhất cho từng học sinh (không dùng QR thường)
 * Góc trên-trái luôn cố định màu đen để nhận diện đúng hướng xoay A/B/C/D khi quét camera.
 */
function buildOrientedMarkerMatrix(studentIndex: number): boolean[][] {
  const seed = (studentIndex * 37 + 13) % 4096;
  const bits = seed.toString(2).padStart(12, '0');
  const m: boolean[][] = [
    [true, bits[0] === '1', bits[1] === '1', false],
    [bits[2] === '1', bits[3] === '1', bits[4] === '1', bits[5] === '1'],
    [bits[6] === '1', bits[7] === '1', bits[8] === '1', bits[9] === '1'],
    [false, bits[10] === '1', bits[11] === '1', true],
  ];
  return m;
}

export const ABCDCardScannerPage: React.FC = () => {
  const [rawNames, setRawNames] = useState(
    'Nguyễn An\nTrần Bình\nLê Chi\nPhạm Dũng\nHoàng Em\nVũ Gia'
  );
  const [correctKey, setCorrectKey] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [responses, setResponses] = useState<Record<number, AnswerChoice>>({});

  const students = useMemo(
    () =>
      rawNames
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name, idx) => ({ id: idx + 1, name })),
    [rawNames]
  );

  const summary = useMemo(() => {
    const counts = { A: 0, B: 0, C: 0, D: 0, empty: 0 };
    students.forEach((s) => {
      const r = responses[s.id];
      if (r) counts[r] += 1;
      else counts.empty += 1;
    });
    return counts;
  }, [students, responses]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 print:hidden">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
            <QrCode className="w-4 h-4" /> Kiểm tra nhanh cả lớp · Không dùng nhận diện khuôn mặt
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">Kiểm tra nhanh bằng thẻ ABCD</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Tạo bộ thẻ định danh marker nhị phân có hướng xoay A/B/C/D riêng cho từng học sinh (không dùng QR thông thường), in khổ A4 và ghi nhận / thống kê nhanh đáp án.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Printer className="w-4 h-4" /> In thẻ A4 (PDF)
          </button>
          <button
            type="button"
            onClick={() =>
              exportCSVExcel(
                ['STT', 'Ho_ten', 'Dap_an_HS', 'Dap_an_dung', 'Ket_qua'],
                students.map((s) => {
                  const ans = responses[s.id] || '';
                  return [s.id, s.name, ans, correctKey, ans ? (ans === correctKey ? 'Đúng' : 'Sai') : 'Chưa trả lời'];
                }),
                'Thong_ke_The_ABCD.csv'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Xuất thống kê CSV
          </button>
        </div>
      </div>

      {/* Config & Quick Response Recording */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 print:hidden">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">1. Danh sách học sinh (mỗi dòng 1 em)</h2>
          <textarea
            rows={7}
            value={rawNames}
            onChange={(e) => setRawNames(e.target.value)}
            className="w-full p-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-sky-500"
          />
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Đáp án đúng câu hiện tại:</span>
            <div className="flex gap-1">
              {(['A', 'B', 'C', 'D'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setCorrectKey(ch)}
                  className={`w-8 h-8 rounded-lg font-bold border ${
                    correctKey === ch
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
          <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
            <strong>Hướng dẫn sử dụng thẻ:</strong> In trên giấy A4 nhám (tránh lóa đèn), học sinh xoay cạnh có chữ cái A/B/C/D lên phía trên khi giơ thẻ, giữ khoảng cách 1,5–4 m và tránh che các ô marker đen trắng.
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">2. Ghi nhận / Chỉnh sửa kết quả &amp; Thống kê</h2>
            <button
              type="button"
              onClick={() => setResponses({})}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Đặt lại câu mới
            </button>
          </div>

          <div className="grid grid-cols-5 gap-2 text-center">
            {(['A', 'B', 'C', 'D'] as const).map((ch) => (
              <div
                key={ch}
                className={`p-2.5 rounded-xl border ${
                  ch === correctKey
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="text-xs font-bold">{ch}</div>
                <div className="text-lg font-extrabold font-mono-tabular">{summary[ch]}</div>
              </div>
            ))}
            <div className="p-2.5 rounded-xl border bg-amber-50 border-amber-200 text-amber-900">
              <div className="text-xs font-bold">Chưa có</div>
              <div className="text-lg font-extrabold font-mono-tabular">{summary.empty}</div>
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
            {students.map((st) => {
              const cur = responses[st.id] || null;
              return (
                <div key={st.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-slate-800">
                    #{st.id} · {st.name}
                    {cur && cur === correctKey && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline ml-1.5" />
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {(['A', 'B', 'C', 'D'] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setResponses((prev) => ({ ...prev, [st.id]: ch }))}
                        className={`w-7 h-7 rounded-md font-bold border ${
                          cur === ch
                            ? ch === correctKey
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Printable Marker Cards Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 print:border-none print:p-0">
        <div className="text-sm font-bold text-slate-900 print:hidden">
          3. Xem trước bộ thẻ marker định hướng A/B/C/D ({students.length} thẻ sẵn sàng in A4)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2">
          {students.map((st) => {
            const mat = buildOrientedMarkerMatrix(st.id);
            return (
              <div
                key={st.id}
                className="border-2 border-slate-900 rounded-xl p-3.5 flex flex-col items-center justify-between gap-2 bg-white break-inside-avoid"
              >
                <div className="text-xs font-extrabold text-slate-900 tracking-wider">▲ A ▲</div>
                <div className="w-full flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-900 -rotate-90">D</div>
                  <div className="grid grid-cols-4 gap-0.5 p-1.5 border-2 border-slate-900 bg-white">
                    {mat.flatMap((row, ri) =>
                      row.map((cell, ci) => (
                        <div
                          key={`${ri}-${ci}`}
                          className={`w-6 h-6 ${cell ? 'bg-slate-950' : 'bg-white'}`}
                        />
                      ))
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 rotate-90">B</div>
                </div>
                <div className="text-xs font-extrabold text-slate-900 tracking-wider">▼ C ▼</div>
                <div className="text-[11px] font-bold text-slate-700 border-t border-slate-200 w-full text-center pt-1.5">
                  #{String(st.id).padStart(2, '0')} — {st.name}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
