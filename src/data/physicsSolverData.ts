import { FormulaItem, SolverStepResult } from '../types/physics';
import { formatViNumber, formatViNumberLatex } from '../utils/mathUtils';

export interface SolverFormulaDef extends FormulaItem {
  chapter: string;
  latexExpression: string;
  relatedExperimentId: string;
  solve8Steps: (
    targetSymbol: string,
    values: Record<string, number>,
    decimals: number,
    scientific: boolean
  ) => SolverStepResult;
}

const fNum = (v: number, d: number, s: boolean) => formatViNumber(v, d, s);
const fTex = (v: number, d: number, s: boolean) => formatViNumberLatex(v, d, s);

function makeErrorResult(
  formulaLatex: string,
  given: string,
  unitConversion: string,
  targetText: string,
  conditionNote: string,
  error: string
): SolverStepResult {
  return {
    value: NaN,
    formattedSummary: '',
    steps: {
      given,
      unitConversion,
      targetText,
      formulaLatex,
      transformedLatex: '',
      substitutionLatex: '',
      conclusionText: error,
      conditionNote,
    },
    error,
  };
}

export const SOLVER_FORMULAS: SolverFormulaDef[] = [
  {
    id: 'f-10-01',
    grade: 10,
    chapter: 'Chương II: Động học',
    topic: 'Chuyển động thẳng biến đổi đều',
    title: 'Độ dịch chuyển trong chuyển động thẳng biến đổi đều',
    expression: 'd = v₀·t + ½·a·t²',
    latexExpression: 'd = v_0 t + \\frac{1}{2} a t^2',
    relatedExperimentId: 'co-05',
    condition: 'Vật chuyển động thẳng với gia tốc không đổi a, khoảng thời gian t ≥ 0. Nếu vật đổi chiều chuyển động trong khoảng thời gian t thì độ dịch chuyển d khác quãng đường S.',
    variables: [
      { symbol: 'd', latexSymbol: 'd', name: 'Độ dịch chuyển d', unit: 'm', defaultVal: 50 },
      { symbol: 'v0', latexSymbol: 'v_0', name: 'Vận tốc đầu v₀', unit: 'm/s', defaultVal: 5 },
      { symbol: 'a', latexSymbol: 'a', name: 'Gia tốc a', unit: 'm/s²', defaultVal: 2 },
      { symbol: 't', latexSymbol: 't', name: 'Thời gian chuyển động t', unit: 's', defaultVal: 5 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { d, v0, a, t } = vals;
      const formulaLatex = 'd = v_0 t + \\frac{1}{2} a t^2';
      const unitConv = 'Các đại lượng đã ở đơn vị chuẩn SI (m, m/s, m/s², s).';
      const condNote = 'Chuyển động thẳng với gia tốc không đổi; t ≥ 0. Lưu ý d là độ dịch chuyển (có thể âm hoặc dương), khác với quãng đường khi vật đổi chiều.';

      if (target === 'd') {
        const given = `v₀ = ${fNum(v0, dec, sci)} m/s; a = ${fNum(a, dec, sci)} m/s²; t = ${fNum(t, dec, sci)} s`;
        if (t < 0) {
          return makeErrorResult(formulaLatex, given, unitConv, 'Tìm độ dịch chuyển d (m)', condNote, 'Lỗi vật lý: Thời gian chuyển động t không thể âm (t ≥ 0).');
        }
        const res = v0 * t + 0.5 * a * t * t;
        const tMax = Math.max(t, 1);
        const points = Array.from({ length: 13 }, (_, i) => {
          const ti = (tMax * i) / 12;
          return { x: Number(ti.toFixed(2)), y: Number((v0 * ti + 0.5 * a * ti * ti).toFixed(3)) };
        });
        return {
          value: res,
          formattedSummary: `d = ${fNum(res, dec, sci)} m`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính độ dịch chuyển d (m)',
            formulaLatex,
            transformedLatex: 'd = v_0 t + \\frac{1}{2} a t^2',
            substitutionLatex: `d = (${fTex(v0, dec, sci)}) \\cdot ${fTex(t, dec, sci)} + \\frac{1}{2} \\cdot (${fTex(a, dec, sci)}) \\cdot ${fTex(t, dec, sci)}^2 = ${fTex(res, dec, sci)}\\text{ m}`,
            conclusionText: `Độ dịch chuyển của vật sau ${fNum(t, dec, sci)} s là d = ${fNum(res, dec, sci)} m.`,
            conditionNote: condNote,
          },
          graphSeries: { title: 'Đồ thị Độ dịch chuyển d(t)', xLabel: 't (s)', yLabel: 'd (m)', points },
        };
      }

      if (target === 'v0') {
        const given = `d = ${fNum(d, dec, sci)} m; a = ${fNum(a, dec, sci)} m/s²; t = ${fNum(t, dec, sci)} s`;
        if (t <= 0) {
          return makeErrorResult(formulaLatex, given, unitConv, 'Tìm vận tốc đầu v₀ (m/s)', condNote, 'Lỗi toán học/vật lý: Thời gian t phải dương (t > 0) để không chia cho 0.');
        }
        const res = (d - 0.5 * a * t * t) / t;
        return {
          value: res,
          formattedSummary: `v₀ = ${fNum(res, dec, sci)} m/s`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính vận tốc ban đầu v₀ (m/s)',
            formulaLatex,
            transformedLatex: 'v_0 = \\frac{d - \\frac{1}{2} a t^2}{t}',
            substitutionLatex: `v_0 = \\frac{${fTex(d, dec, sci)} - \\frac{1}{2} \\cdot (${fTex(a, dec, sci)}) \\cdot ${fTex(t, dec, sci)}^2}{${fTex(t, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ m/s}`,
            conclusionText: `Vận tốc ban đầu của vật là v₀ = ${fNum(res, dec, sci)} m/s.`,
            conditionNote: condNote,
          },
        };
      }

      if (target === 'a') {
        const given = `d = ${fNum(d, dec, sci)} m; v₀ = ${fNum(v0, dec, sci)} m/s; t = ${fNum(t, dec, sci)} s`;
        if (t <= 0) {
          return makeErrorResult(formulaLatex, given, unitConv, 'Tìm gia tốc a (m/s²)', condNote, 'Lỗi toán học/vật lý: Thời gian t phải dương (t > 0) vì t² nằm ở mẫu số.');
        }
        const res = (2 * (d - v0 * t)) / (t * t);
        return {
          value: res,
          formattedSummary: `a = ${fNum(res, dec, sci)} m/s²`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính gia tốc a (m/s²)',
            formulaLatex,
            transformedLatex: 'a = \\frac{2(d - v_0 t)}{t^2}',
            substitutionLatex: `a = \\frac{2(${fTex(d, dec, sci)} - ${fTex(v0, dec, sci)} \\cdot ${fTex(t, dec, sci)})}{${fTex(t, dec, sci)}^2} = ${fTex(res, dec, sci)}\\text{ m/s}^2`,
            conclusionText: `Gia tốc của vật là a = ${fNum(res, dec, sci)} m/s².`,
            conditionNote: condNote,
          },
        };
      }

      // Target === 't': Giải phương trình bậc hai (1/2) a t^2 + v0 t - d = 0
      const given = `d = ${fNum(d, dec, sci)} m; v₀ = ${fNum(v0, dec, sci)} m/s; a = ${fNum(a, dec, sci)} m/s²`;
      if (Math.abs(a) < 1e-12) {
        if (Math.abs(v0) < 1e-12) {
          if (Math.abs(d) < 1e-12) {
            return makeErrorResult(formulaLatex, given, unitConv, 'Tìm thời gian t (s)', condNote, 'Vật đứng yên tại gốc (a = 0, v₀ = 0, d = 0): mọi thời gian t ≥ 0 đều thỏa mãn.');
          }
          return makeErrorResult(formulaLatex, given, unitConv, 'Tìm thời gian t (s)', condNote, 'Vô nghiệm: a = 0 và v₀ = 0 nhưng d ≠ 0 nên vật không thể dịch chuyển.');
        }
        const tLin = d / v0;
        if (tLin < 0) {
          return makeErrorResult(formulaLatex, given, unitConv, 'Tìm thời gian t (s)', condNote, `Vô nghiệm vật lý: a = 0 cho nghiệm t = d/v₀ = ${fNum(tLin, dec, sci)} s < 0 (loại vì t ≥ 0).`);
        }
        return {
          value: tLin,
          formattedSummary: `t = ${fNum(tLin, dec, sci)} s`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tìm thời gian chuyển động t (s)',
            formulaLatex,
            transformedLatex: 'a = 0 \\Rightarrow t = \\frac{d}{v_0}',
            substitutionLatex: `t = \\frac{${fTex(d, dec, sci)}}{${fTex(v0, dec, sci)}} = ${fTex(tLin, dec, sci)}\\text{ s}`,
            conclusionText: `Khi a = 0 (chuyển động thẳng đều), thời gian là t = ${fNum(tLin, dec, sci)} s.`,
            conditionNote: condNote,
          },
        };
      }

      const disc = v0 * v0 + 2 * a * d;
      if (disc < -1e-12) {
        return makeErrorResult(
          formulaLatex,
          given,
          unitConv,
          'Tìm thời gian t (s)',
          condNote,
          `Phương trình bậc hai $\\frac{1}{2}at^2 + v_0 t - d = 0$ có $\\Delta = v_0^2 + 2ad = ${fNum(disc, dec, sci)} < 0$ ⇒ Vô nghiệm thực (vật không đạt tới độ dịch chuyển d đã cho).`
        );
      }

      const sqrtDisc = Math.sqrt(Math.max(0, disc));
      const r1 = (-v0 + sqrtDisc) / a;
      const r2 = (-v0 - sqrtDisc) / a;
      const validRoots = [r1, r2].filter((r) => r >= -1e-9).map((r) => (Math.abs(r) < 1e-9 ? 0 : r));
      validRoots.sort((x, y) => x - y);

      if (validRoots.length === 0) {
        return makeErrorResult(
          formulaLatex,
          given,
          unitConv,
          'Tìm thời gian t (s)',
          condNote,
          `Cả hai nghiệm t₁ = ${fNum(r1, dec, sci)} s và t₂ = ${fNum(r2, dec, sci)} s đều âm (< 0) ⇒ Không có nghiệm vật lý hợp lệ.`
        );
      }

      const uniqueTwo = validRoots.length === 2 && Math.abs(validRoots[1] - validRoots[0]) > 1e-6;
      const primary = validRoots[0];
      const rejected = [r1, r2].filter((r) => r < -1e-9);
      const rootExplain = uniqueTwo
        ? `Phương trình có 2 nghiệm không âm hợp lệ: t₁ = ${fNum(validRoots[0], dec, sci)} s (lần đầu qua tọa độ d) và t₂ = ${fNum(validRoots[1], dec, sci)} s (vật đổi chiều quay lại qua d).`
        : `Nghiệm hợp lệ t = ${fNum(primary, dec, sci)} s${rejected.length > 0 ? ` (loại nghiệm âm t = ${fNum(rejected[0], dec, sci)} s < 0)` : ''}.`;

      return {
        value: primary,
        secondaryValue: uniqueTwo ? validRoots[1] : undefined,
        formattedSummary: uniqueTwo
          ? `t₁ = ${fNum(validRoots[0], dec, sci)} s ; t₂ = ${fNum(validRoots[1], dec, sci)} s`
          : `t = ${fNum(primary, dec, sci)} s`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Giải phương trình bậc hai tìm thời gian t ≥ 0 (s)',
          formulaLatex,
          transformedLatex: '\\frac{1}{2} a t^2 + v_0 t - d = 0 \\;\\Rightarrow\\; t = \\frac{-v_0 \\pm \\sqrt{v_0^2 + 2ad}}{a}',
          substitutionLatex: `\\Delta = (${fTex(v0, dec, sci)})^2 + 2(${fTex(a, dec, sci)})(${fTex(d, dec, sci)}) = ${fTex(disc, dec, sci)} \\;\\Rightarrow\\; t_1 = ${fTex(r1, dec, sci)}\\text{ s},\\; t_2 = ${fTex(r2, dec, sci)}\\text{ s}`,
          conclusionText: rootExplain,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-10-01b',
    grade: 10,
    chapter: 'Chương II: Động học',
    topic: 'Chuyển động thẳng biến đổi đều',
    title: 'Phân biệt Quãng đường & Độ dịch chuyển khi vật đổi chiều',
    expression: 'S = |d₁| + |d₂| ; d = v₀t + ½at²',
    latexExpression: 'S = |d_1| + |d_2|,\\quad d = v_0 t + \\frac{1}{2}at^2',
    relatedExperimentId: 'co-05',
    condition: 'Nếu v₀ và a trái dấu và t > t_đổi = -v₀/a, vật dừng tức thời rồi đổi chiều chuyển động; khi đó quãng đường S > |d| và tốc độ trung bình khác vận tốc trung bình.',
    variables: [
      { symbol: 'S', latexSymbol: 'S', name: 'Quãng đường đi được S', unit: 'm', defaultVal: 34 },
      { symbol: 'd', latexSymbol: 'd', name: 'Độ dịch chuyển d', unit: 'm', defaultVal: 16 },
      { symbol: 'v0', latexSymbol: 'v_0', name: 'Vận tốc đầu v₀', unit: 'm/s', defaultVal: 10 },
      { symbol: 'a', latexSymbol: 'a', name: 'Gia tốc a', unit: 'm/s²', defaultVal: -2 },
      { symbol: 't', latexSymbol: 't', name: 'Thời gian khảo sát t', unit: 's', defaultVal: 8 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { v0, a, t } = vals;
      const formulaLatex = 't_{\\text{đổi}} = -\\frac{v_0}{a},\\quad d = v_0 t + \\frac{1}{2} a t^2,\\quad S = |d_1| + |d_2|';
      const given = `v₀ = ${fNum(v0, dec, sci)} m/s; a = ${fNum(a, dec, sci)} m/s²; t = ${fNum(t, dec, sci)} s`;
      const unitConv = 'Đơn vị đã chuẩn SI (m/s, m/s², s).';
      const condNote = 'Tốc độ trung bình v_tb = S/t (luôn ≥ 0), còn vận tốc trung bình v_tb(vectơ) = d/t (mang dấu của độ dịch chuyển).';

      if (t <= 0) {
        return makeErrorResult(formulaLatex, given, unitConv, 'Phân tích quãng đường và độ dịch chuyển', condNote, 'Lỗi: Thời gian khảo sát t phải dương (t > 0).');
      }

      const dTotal = v0 * t + 0.5 * a * t * t;
      const reverses = Math.abs(a) > 1e-12 && v0 * a < 0 && -v0 / a < t;
      let S = Math.abs(dTotal);
      let turnExplain = 'Vì v₀ và a không làm vật đổi chiều trong [0; t] nên S = |d|.';
      let subLatex = `S = |d| = \\left|${fTex(v0, dec, sci)}\\cdot ${fTex(t, dec, sci)} + \\frac{1}{2}(${fTex(a, dec, sci)})${fTex(t, dec, sci)}^2\\right| = ${fTex(S, dec, sci)}\\text{ m}`;

      if (reverses) {
        const tTurn = -v0 / a;
        const d1 = v0 * tTurn + 0.5 * a * tTurn * tTurn;
        const d2 = dTotal - d1;
        S = Math.abs(d1) + Math.abs(d2);
        turnExplain = `Vật dừng tức thời và đổi chiều tại t_đổi = -v₀/a = ${fNum(tTurn, dec, sci)} s < ${fNum(t, dec, sci)} s.`;
        subLatex = `t_{\\text{đổi}} = ${fTex(tTurn, dec, sci)}\\text{ s};\\; d_1 = ${fTex(d1, dec, sci)}\\text{ m};\\; d_2 = ${fTex(d2, dec, sci)}\\text{ m} \\;\\Rightarrow\\; S = |d_1|+|d_2| = ${fTex(S, dec, sci)}\\text{ m},\\; d = ${fTex(dTotal, dec, sci)}\\text{ m}`;
      }

      const avgSpeed = S / t;
      const avgVel = dTotal / t;
      const points = Array.from({ length: 17 }, (_, i) => {
        const ti = (t * i) / 16;
        return { x: Number(ti.toFixed(2)), y: Number((v0 * ti + 0.5 * a * ti * ti).toFixed(3)) };
      });

      const primary = target === 'd' ? dTotal : S;
      return {
        value: primary,
        secondaryValue: target === 'd' ? S : dTotal,
        formattedSummary: `Quãng đường S = ${fNum(S, dec, sci)} m | Độ dịch chuyển d = ${fNum(dTotal, dec, sci)} m | Tốc độ TB = ${fNum(avgSpeed, dec, sci)} m/s | Vận tốc TB = ${fNum(avgVel, dec, sci)} m/s`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính quãng đường S, độ dịch chuyển d, tốc độ trung bình và vận tốc trung bình',
          formulaLatex,
          transformedLatex: `${turnExplain.includes('đổi chiều') ? 'S = \\left|-\\frac{v_0^2}{2a}\\right| + \\left|d - \\left(-\\frac{v_0^2}{2a}\\right)\\right|' : 'S = |d|'}`,
          substitutionLatex: subLatex,
          conclusionText: `${turnExplain} Kết quả: S = ${fNum(S, dec, sci)} m; d = ${fNum(dTotal, dec, sci)} m; Tốc độ TB = ${fNum(avgSpeed, dec, sci)} m/s; Vận tốc TB = ${fNum(avgVel, dec, sci)} m/s.`,
          conditionNote: condNote,
        },
        graphSeries: { title: 'Đồ thị tọa độ d(t) phát hiện điểm đổi chiều', xLabel: 't (s)', yLabel: 'd (m)', points },
      };
    },
  },
  {
    id: 'f-10-02',
    grade: 10,
    chapter: 'Chương III: Động lực học',
    topic: 'Định luật Newton',
    title: 'Định luật II Newton',
    expression: 'F = m · a',
    latexExpression: 'F = m \\cdot a',
    relatedExperimentId: 'co-14',
    condition: 'Khối lượng m > 0, F là độ lớn hợp lực tác dụng lên vật trong hệ quy chiếu quán tính.',
    variables: [
      { symbol: 'F', latexSymbol: 'F', name: 'Hợp lực F', unit: 'N', defaultVal: 24 },
      { symbol: 'm', latexSymbol: 'm', name: 'Khối lượng m', unit: 'kg', defaultVal: 6 },
      { symbol: 'a', latexSymbol: 'a', name: 'Gia tốc a', unit: 'm/s²', defaultVal: 4 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { F, m, a } = vals;
      const formulaLatex = 'F = m \\cdot a';
      const unitConv = 'Đơn vị chuẩn SI: Newton (N), kg, m/s².';
      const condNote = 'Khối lượng quán tính luôn dương (m > 0). Vectơ gia tốc cùng hướng với hợp lực.';

      if (target === 'F') {
        const given = `m = ${fNum(m, dec, sci)} kg; a = ${fNum(a, dec, sci)} m/s²`;
        if (m <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính hợp lực F (N)', condNote, 'Lỗi vật lý: Khối lượng vật phải dương (m > 0).');
        const res = m * a;
        return {
          value: res,
          formattedSummary: `F = ${fNum(res, dec, sci)} N`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính độ lớn hợp lực F (N)',
            formulaLatex,
            transformedLatex: 'F = m \\cdot a',
            substitutionLatex: `F = ${fTex(m, dec, sci)} \\cdot ${fTex(a, dec, sci)} = ${fTex(res, dec, sci)}\\text{ N}`,
            conclusionText: `Hợp lực tác dụng lên vật là F = ${fNum(res, dec, sci)} N.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'm') {
        const given = `F = ${fNum(F, dec, sci)} N; a = ${fNum(a, dec, sci)} m/s²`;
        if (Math.abs(a) < 1e-12) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khối lượng m (kg)', condNote, 'Lỗi toán học: Gia tốc a = 0 nằm ở mẫu số, không thể xác định khối lượng.');
        const res = F / a;
        if (res <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khối lượng m (kg)', condNote, 'Lỗi vật lý: F và a phải cùng dấu để khối lượng m > 0.');
        return {
          value: res,
          formattedSummary: `m = ${fNum(res, dec, sci)} kg`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính khối lượng m (kg)',
            formulaLatex,
            transformedLatex: 'm = \\frac{F}{a}',
            substitutionLatex: `m = \\frac{${fTex(F, dec, sci)}}{${fTex(a, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ kg}`,
            conclusionText: `Khối lượng của vật là m = ${fNum(res, dec, sci)} kg.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `F = ${fNum(F, dec, sci)} N; m = ${fNum(m, dec, sci)} kg`;
      if (m <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính gia tốc a (m/s²)', condNote, 'Lỗi vật lý: Khối lượng vật phải dương (m > 0).');
      const res = F / m;
      return {
        value: res,
        formattedSummary: `a = ${fNum(res, dec, sci)} m/s²`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính gia tốc a (m/s²)',
          formulaLatex,
          transformedLatex: 'a = \\frac{F}{m}',
          substitutionLatex: `a = \\frac{${fTex(F, dec, sci)}}{${fTex(m, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ m/s}^2`,
          conclusionText: `Gia tốc của vật là a = ${fNum(res, dec, sci)} m/s².`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-10-03',
    grade: 10,
    chapter: 'Chương IV: Năng lượng, Công, Công suất',
    topic: 'Động năng & Cơ năng',
    title: 'Động năng của vật',
    expression: 'W_đ = ½ · m · v²',
    latexExpression: 'W_{\\text{đ}} = \\frac{1}{2} m v^2',
    relatedExperimentId: 'co-20',
    condition: 'Khối lượng m > 0, động năng W_đ ≥ 0 trong cơ học cổ điển (v ≪ c).',
    variables: [
      { symbol: 'Wd', latexSymbol: 'W_{\\text{đ}}', name: 'Động năng W_đ', unit: 'J', defaultVal: 100 },
      { symbol: 'm', latexSymbol: 'm', name: 'Khối lượng m', unit: 'kg', defaultVal: 2 },
      { symbol: 'v', latexSymbol: 'v', name: 'Tốc độ v', unit: 'm/s', defaultVal: 10 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { Wd, m, v } = vals;
      const formulaLatex = 'W_{\\text{đ}} = \\frac{1}{2} m v^2';
      const unitConv = 'Đơn vị chuẩn SI: Joule (J), kg, m/s.';
      const condNote = 'Động năng là đại lượng vô hướng, luôn không âm (W_đ ≥ 0); khối lượng m > 0.';

      if (target === 'Wd') {
        const given = `m = ${fNum(m, dec, sci)} kg; v = ${fNum(v, dec, sci)} m/s`;
        if (m <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính động năng W_đ (J)', condNote, 'Lỗi vật lý: Khối lượng phải dương (m > 0).');
        const res = 0.5 * m * v * v;
        return {
          value: res,
          formattedSummary: `W_đ = ${fNum(res, dec, sci)} J`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính động năng W_đ (J)',
            formulaLatex,
            transformedLatex: 'W_{\\text{đ}} = \\frac{1}{2} m v^2',
            substitutionLatex: `W_{\\text{đ}} = \\frac{1}{2} \\cdot ${fTex(m, dec, sci)} \\cdot (${fTex(v, dec, sci)})^2 = ${fTex(res, dec, sci)}\\text{ J}`,
            conclusionText: `Động năng của vật bằng W_đ = ${fNum(res, dec, sci)} J.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'm') {
        const given = `W_đ = ${fNum(Wd, dec, sci)} J; v = ${fNum(v, dec, sci)} m/s`;
        if (Wd < 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khối lượng m (kg)', condNote, 'Lỗi vật lý: Động năng W_đ không thể âm.');
        if (Math.abs(v) < 1e-12) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khối lượng m (kg)', condNote, 'Lỗi toán học: Tốc độ v = 0 nằm ở mẫu số.');
        const res = (2 * Wd) / (v * v);
        if (res <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khối lượng m (kg)', condNote, 'Lỗi vật lý: Khối lượng phải lớn hơn 0.');
        return {
          value: res,
          formattedSummary: `m = ${fNum(res, dec, sci)} kg`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính khối lượng m (kg)',
            formulaLatex,
            transformedLatex: 'm = \\frac{2 W_{\\text{đ}}}{v^2}',
            substitutionLatex: `m = \\frac{2 \\cdot ${fTex(Wd, dec, sci)}}{(${fTex(v, dec, sci)})^2} = ${fTex(res, dec, sci)}\\text{ kg}`,
            conclusionText: `Khối lượng của vật là m = ${fNum(res, dec, sci)} kg.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `W_đ = ${fNum(Wd, dec, sci)} J; m = ${fNum(m, dec, sci)} kg`;
      if (m <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính tốc độ v (m/s)', condNote, 'Lỗi vật lý: Khối lượng m phải dương (m > 0).');
      if (Wd < 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính tốc độ v (m/s)', condNote, 'Lỗi: Biểu thức dưới căn bậc hai âm vì W_đ < 0.');
      const res = Math.sqrt((2 * Wd) / m);
      return {
        value: res,
        formattedSummary: `v = ${fNum(res, dec, sci)} m/s`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính tốc độ v (m/s)',
          formulaLatex,
          transformedLatex: 'v = \\sqrt{\\frac{2 W_{\\text{đ}}}{m}}',
          substitutionLatex: `v = \\sqrt{\\frac{2 \\cdot ${fTex(Wd, dec, sci)}}{${fTex(m, dec, sci)}}} = ${fTex(res, dec, sci)}\\text{ m/s}`,
          conclusionText: `Tốc độ của vật là v = ${fNum(res, dec, sci)} m/s.`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-10-04',
    grade: 10,
    chapter: 'Chương VI: Chuyển động tròn',
    topic: 'Động lực học chuyển động tròn',
    title: 'Lực hướng tâm',
    expression: 'F_ht = m · v² / R',
    latexExpression: 'F_{\\text{ht}} = \\frac{m v^2}{R}',
    relatedExperimentId: 'co-28',
    condition: 'Bán kính quỹ đạo R > 0, khối lượng m > 0.',
    variables: [
      { symbol: 'Fht', latexSymbol: 'F_{\\text{ht}}', name: 'Lực hướng tâm F_ht', unit: 'N', defaultVal: 32 },
      { symbol: 'm', latexSymbol: 'm', name: 'Khối lượng m', unit: 'kg', defaultVal: 2 },
      { symbol: 'v', latexSymbol: 'v', name: 'Tốc độ dài v', unit: 'm/s', defaultVal: 4 },
      { symbol: 'R', latexSymbol: 'R', name: 'Bán kính quỹ đạo R', unit: 'm', defaultVal: 1 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { Fht, m, v, R } = vals;
      const formulaLatex = 'F_{\\text{ht}} = \\frac{m v^2}{R}';
      const unitConv = 'Đơn vị SI: N, kg, m/s, m.';
      const condNote = 'Lực hướng tâm luôn hướng vào tâm quỹ đạo tròn; điều kiện m > 0, R > 0.';

      if (target === 'Fht') {
        const given = `m = ${fNum(m, dec, sci)} kg; v = ${fNum(v, dec, sci)} m/s; R = ${fNum(R, dec, sci)} m`;
        if (m <= 0 || R <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính lực hướng tâm F_ht (N)', condNote, 'Lỗi vật lý: Cần có m > 0 và bán kính quỹ đạo R > 0.');
        const res = (m * v * v) / R;
        return {
          value: res,
          formattedSummary: `F_ht = ${fNum(res, dec, sci)} N`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính độ lớn lực hướng tâm F_ht (N)',
            formulaLatex,
            transformedLatex: 'F_{\\text{ht}} = \\frac{m v^2}{R}',
            substitutionLatex: `F_{\\text{ht}} = \\frac{${fTex(m, dec, sci)} \\cdot (${fTex(v, dec, sci)})^2}{${fTex(R, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ N}`,
            conclusionText: `Độ lớn lực hướng tâm là F_ht = ${fNum(res, dec, sci)} N.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'R') {
        const given = `F_ht = ${fNum(Fht, dec, sci)} N; m = ${fNum(m, dec, sci)} kg; v = ${fNum(v, dec, sci)} m/s`;
        if (Fht <= 0 || m <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính bán kính R (m)', condNote, 'Lỗi: F_ht và m phải dương.');
        const res = (m * v * v) / Fht;
        return {
          value: res,
          formattedSummary: `R = ${fNum(res, dec, sci)} m`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính bán kính quỹ đạo R (m)',
            formulaLatex,
            transformedLatex: 'R = \\frac{m v^2}{F_{\\text{ht}}}',
            substitutionLatex: `R = \\frac{${fTex(m, dec, sci)} \\cdot (${fTex(v, dec, sci)})^2}{${fTex(Fht, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ m}`,
            conclusionText: `Bán kính quỹ đạo tròn là R = ${fNum(res, dec, sci)} m.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'm') {
        const given = `F_ht = ${fNum(Fht, dec, sci)} N; v = ${fNum(v, dec, sci)} m/s; R = ${fNum(R, dec, sci)} m`;
        if (Math.abs(v) < 1e-12 || R <= 0 || Fht <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khối lượng m (kg)', condNote, 'Lỗi: Cần v ≠ 0, R > 0, F_ht > 0.');
        const res = (Fht * R) / (v * v);
        return {
          value: res,
          formattedSummary: `m = ${fNum(res, dec, sci)} kg`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính khối lượng m (kg)',
            formulaLatex,
            transformedLatex: 'm = \\frac{F_{\\text{ht}} R}{v^2}',
            substitutionLatex: `m = \\frac{${fTex(Fht, dec, sci)} \\cdot ${fTex(R, dec, sci)}}{(${fTex(v, dec, sci)})^2} = ${fTex(res, dec, sci)}\\text{ kg}`,
            conclusionText: `Khối lượng vật là m = ${fNum(res, dec, sci)} kg.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `F_ht = ${fNum(Fht, dec, sci)} N; m = ${fNum(m, dec, sci)} kg; R = ${fNum(R, dec, sci)} m`;
      if (m <= 0 || R <= 0 || Fht < 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính tốc độ dài v (m/s)', condNote, 'Lỗi: Cần m > 0, R > 0 và F_ht ≥ 0.');
      const res = Math.sqrt((Fht * R) / m);
      return {
        value: res,
        formattedSummary: `v = ${fNum(res, dec, sci)} m/s`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính tốc độ dài v (m/s)',
          formulaLatex,
          transformedLatex: 'v = \\sqrt{\\frac{F_{\\text{ht}} R}{m}}',
          substitutionLatex: `v = \\sqrt{\\frac{${fTex(Fht, dec, sci)} \\cdot ${fTex(R, dec, sci)}}{${fTex(m, dec, sci)}}} = ${fTex(res, dec, sci)}\\text{ m/s}`,
          conclusionText: `Tốc độ dài của vật là v = ${fNum(res, dec, sci)} m/s.`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-11-01',
    grade: 11,
    chapter: 'Chương I: Dao động',
    topic: 'Con lắc đơn',
    title: 'Chu kỳ dao động điều hòa của con lắc đơn',
    expression: 'T = 2π · √(l / g)',
    latexExpression: 'T = 2\\pi \\sqrt{\\frac{l}{g}}',
    relatedExperimentId: 'ds-05',
    condition: 'Dao động nhỏ (α₀ < 10°), bỏ qua ma sát và lực cản không khí; l > 0, g > 0.',
    variables: [
      { symbol: 'T', latexSymbol: 'T', name: 'Chu kỳ T', unit: 's', defaultVal: 2.006 },
      { symbol: 'l', latexSymbol: 'l', name: 'Chiều dài dây treo l', unit: 'm', defaultVal: 1 },
      { symbol: 'g', latexSymbol: 'g', name: 'Gia tốc trọng trường g', unit: 'm/s²', defaultVal: 9.81 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { T, l, g } = vals;
      const formulaLatex = 'T = 2\\pi \\sqrt{\\frac{l}{g}}';
      const unitConv = 'Đơn vị SI: s, m, m/s².';
      const condNote = 'Chỉ áp dụng cho dao động điều hòa biên độ nhỏ α₀ < 10°, dây mảnh không giãn, l > 0, g > 0.';

      if (target === 'T') {
        const given = `l = ${fNum(l, dec, sci)} m; g = ${fNum(g, dec, sci)} m/s²`;
        if (l <= 0 || g <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính chu kỳ T (s)', condNote, 'Lỗi vật lý: Chiều dài dây l > 0 và gia tốc trọng trường g > 0.');
        const res = 2 * Math.PI * Math.sqrt(l / g);
        return {
          value: res,
          formattedSummary: `T = ${fNum(res, dec, sci)} s`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính chu kỳ dao động T (s)',
            formulaLatex,
            transformedLatex: 'T = 2\\pi \\sqrt{\\frac{l}{g}}',
            substitutionLatex: `T = 2\\pi \\sqrt{\\frac{${fTex(l, dec, sci)}}{${fTex(g, dec, sci)}}} = ${fTex(res, dec, sci)}\\text{ s}`,
            conclusionText: `Chu kỳ dao động của con lắc đơn là T = ${fNum(res, dec, sci)} s.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'l') {
        const given = `T = ${fNum(T, dec, sci)} s; g = ${fNum(g, dec, sci)} m/s²`;
        if (T <= 0 || g <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính chiều dài dây l (m)', condNote, 'Lỗi vật lý: Chu kỳ T > 0 và gia tốc g > 0.');
        const res = (g * T * T) / (4 * Math.PI * Math.PI);
        return {
          value: res,
          formattedSummary: `l = ${fNum(res, dec, sci)} m`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính chiều dài dây treo l (m)',
            formulaLatex,
            transformedLatex: 'l = \\frac{g T^2}{4\\pi^2}',
            substitutionLatex: `l = \\frac{${fTex(g, dec, sci)} \\cdot (${fTex(T, dec, sci)})^2}{4\\pi^2} = ${fTex(res, dec, sci)}\\text{ m}`,
            conclusionText: `Chiều dài dây treo con lắc đơn là l = ${fNum(res, dec, sci)} m.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `T = ${fNum(T, dec, sci)} s; l = ${fNum(l, dec, sci)} m`;
      if (T <= 0 || l <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính gia tốc g (m/s²)', condNote, 'Lỗi vật lý: Chu kỳ T > 0 và chiều dài l > 0.');
      const res = (4 * Math.PI * Math.PI * l) / (T * T);
      return {
        value: res,
        formattedSummary: `g = ${fNum(res, dec, sci)} m/s²`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính gia tốc trọng trường g (m/s²)',
          formulaLatex,
          transformedLatex: 'g = \\frac{4\\pi^2 l}{T^2}',
          substitutionLatex: `g = \\frac{4\\pi^2 \\cdot ${fTex(l, dec, sci)}}{(${fTex(T, dec, sci)})^2} = ${fTex(res, dec, sci)}\\text{ m/s}^2`,
          conclusionText: `Gia tốc trọng trường tại nơi làm thí nghiệm là g = ${fNum(res, dec, sci)} m/s².`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-11-02',
    grade: 11,
    chapter: 'Chương II: Sóng',
    topic: 'Giao thoa ánh sáng',
    title: 'Khoảng vân giao thoa khe Young',
    expression: 'i = (λ · D) / a',
    latexExpression: 'i = \\frac{\\lambda D}{a}',
    relatedExperimentId: 'ds-16',
    condition: 'Hai nguồn sóng kết hợp đơn sắc; quy ước thực hành phổ biến: λ (μm), D (m), a (mm) ⇒ i (mm).',
    variables: [
      { symbol: 'i', latexSymbol: 'i', name: 'Khoảng vân i', unit: 'mm', defaultVal: 0.9 },
      { symbol: 'lambda', latexSymbol: '\\lambda', name: 'Bước sóng λ', unit: 'μm', defaultVal: 0.6 },
      { symbol: 'D', latexSymbol: 'D', name: 'Khoảng cách 2 khe đến màn D', unit: 'm', defaultVal: 1.5 },
      { symbol: 'a', latexSymbol: 'a', name: 'Khoảng cách 2 khe a', unit: 'mm', defaultVal: 1 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { i, lambda, D, a } = vals;
      const formulaLatex = 'i = \\frac{\\lambda D}{a}';
      const unitConv = 'Hệ đơn vị đồng bộ: λ (10⁻⁶ m), D (m), a (10⁻³ m) ⇒ i = λD/a tính thẳng ra mm (10⁻³ m).';
      const condNote = 'Các đại lượng λ, D, a, i đều phải dương; ánh sáng đơn sắc kết hợp.';

      if (target === 'i') {
        const given = `λ = ${fNum(lambda, dec, sci)} μm; D = ${fNum(D, dec, sci)} m; a = ${fNum(a, dec, sci)} mm`;
        if (lambda <= 0 || D <= 0 || a <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khoảng vân i (mm)', condNote, 'Lỗi vật lý: λ, D và a phải dương (> 0).');
        const res = (lambda * D) / a;
        return {
          value: res,
          formattedSummary: `i = ${fNum(res, dec, sci)} mm`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính khoảng vân giao thoa i (mm)',
            formulaLatex,
            transformedLatex: 'i = \\frac{\\lambda D}{a}',
            substitutionLatex: `i = \\frac{${fTex(lambda, dec, sci)} \\cdot ${fTex(D, dec, sci)}}{${fTex(a, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ mm}`,
            conclusionText: `Khoảng vân giao thoa trên màn là i = ${fNum(res, dec, sci)} mm.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'lambda') {
        const given = `i = ${fNum(i, dec, sci)} mm; a = ${fNum(a, dec, sci)} mm; D = ${fNum(D, dec, sci)} m`;
        if (i <= 0 || a <= 0 || D <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính bước sóng λ (μm)', condNote, 'Lỗi vật lý: i, a, D phải dương (> 0).');
        const res = (i * a) / D;
        return {
          value: res,
          formattedSummary: `λ = ${fNum(res, dec, sci)} μm`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính bước sóng ánh sáng λ (μm)',
            formulaLatex,
            transformedLatex: '\\lambda = \\frac{i \\cdot a}{D}',
            substitutionLatex: `\\lambda = \\frac{${fTex(i, dec, sci)} \\cdot ${fTex(a, dec, sci)}}{${fTex(D, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ }\\mu\\text{m}`,
            conclusionText: `Bước sóng ánh sáng đơn sắc là λ = ${fNum(res, dec, sci)} μm.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'D') {
        const given = `i = ${fNum(i, dec, sci)} mm; a = ${fNum(a, dec, sci)} mm; λ = ${fNum(lambda, dec, sci)} μm`;
        if (i <= 0 || a <= 0 || lambda <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khoảng cách màn D (m)', condNote, 'Lỗi vật lý: i, a, λ phải dương (> 0).');
        const res = (i * a) / lambda;
        return {
          value: res,
          formattedSummary: `D = ${fNum(res, dec, sci)} m`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính khoảng cách từ hai khe đến màn D (m)',
            formulaLatex,
            transformedLatex: 'D = \\frac{i \\cdot a}{\\lambda}',
            substitutionLatex: `D = \\frac{${fTex(i, dec, sci)} \\cdot ${fTex(a, dec, sci)}}{${fTex(lambda, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ m}`,
            conclusionText: `Khoảng cách từ mặt phẳng hai khe đến màn là D = ${fNum(res, dec, sci)} m.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `λ = ${fNum(lambda, dec, sci)} μm; D = ${fNum(D, dec, sci)} m; i = ${fNum(i, dec, sci)} mm`;
      if (i <= 0 || D <= 0 || lambda <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính khoảng cách hai khe a (mm)', condNote, 'Lỗi vật lý: i, D, λ phải dương (> 0).');
      const res = (lambda * D) / i;
      return {
        value: res,
        formattedSummary: `a = ${fNum(res, dec, sci)} mm`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính khoảng cách giữa hai khe a (mm)',
          formulaLatex,
          transformedLatex: 'a = \\frac{\\lambda D}{i}',
          substitutionLatex: `a = \\frac{${fTex(lambda, dec, sci)} \\cdot ${fTex(D, dec, sci)}}{${fTex(i, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ mm}`,
          conclusionText: `Khoảng cách giữa hai khe hẹp là a = ${fNum(res, dec, sci)} mm.`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-11-03',
    grade: 11,
    chapter: 'Chương IV: Dòng điện & Mạch điện',
    topic: 'Định luật Ohm toàn mạch',
    title: 'Định luật Ohm cho toàn mạch',
    expression: 'I = E / (R_N + r)',
    latexExpression: 'I = \\frac{\\mathscr{E}}{R_N + r}',
    relatedExperimentId: 'dh-09',
    condition: 'Mạch kín gồm nguồn có suất điện động E, điện trở trong r ≥ 0 và điện trở mạch ngoài R_N ≥ 0, với R_N + r > 0.',
    variables: [
      { symbol: 'I', latexSymbol: 'I', name: 'Cường độ dòng điện I', unit: 'A', defaultVal: 2 },
      { symbol: 'E', latexSymbol: '\\mathscr{E}', name: 'Suất điện động E', unit: 'V', defaultVal: 12 },
      { symbol: 'RN', latexSymbol: 'R_N', name: 'Điện trở mạch ngoài R_N', unit: 'Ω', defaultVal: 5 },
      { symbol: 'r', latexSymbol: 'r', name: 'Điện trở trong r', unit: 'Ω', defaultVal: 1 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { I, E, RN, r } = vals;
      const formulaLatex = 'I = \\frac{\\mathscr{E}}{R_N + r}';
      const unitConv = 'Đơn vị chuẩn SI: Ampere (A), Volt (V), Ohm (Ω).';
      const condNote = 'Điện trở R_N ≥ 0, r ≥ 0 và R_N + r > 0 (tránh đoản mạch lý tưởng r = 0, R_N = 0).';

      if (target === 'I') {
        const given = `E = ${fNum(E, dec, sci)} V; R_N = ${fNum(RN, dec, sci)} Ω; r = ${fNum(r, dec, sci)} Ω`;
        if (RN < 0 || r < 0 || RN + r <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính cường độ dòng điện I (A)', condNote, 'Lỗi vật lý: Cần có R_N ≥ 0, r ≥ 0 và tổng trở R_N + r > 0.');
        const res = E / (RN + r);
        return {
          value: res,
          formattedSummary: `I = ${fNum(res, dec, sci)} A`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính cường độ dòng điện toàn mạch I (A)',
            formulaLatex,
            transformedLatex: 'I = \\frac{\\mathscr{E}}{R_N + r}',
            substitutionLatex: `I = \\frac{${fTex(E, dec, sci)}}{${fTex(RN, dec, sci)} + ${fTex(r, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ A}`,
            conclusionText: `Cường độ dòng điện chạy trong mạch là I = ${fNum(res, dec, sci)} A.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'E') {
        const given = `I = ${fNum(I, dec, sci)} A; R_N = ${fNum(RN, dec, sci)} Ω; r = ${fNum(r, dec, sci)} Ω`;
        if (RN < 0 || r < 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính suất điện động E (V)', condNote, 'Lỗi vật lý: Điện trở R_N và r không thể âm.');
        const res = I * (RN + r);
        return {
          value: res,
          formattedSummary: `E = ${fNum(res, dec, sci)} V`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính suất điện động nguồn điện E (V)',
            formulaLatex,
            transformedLatex: '\\mathscr{E} = I(R_N + r)',
            substitutionLatex: `\\mathscr{E} = ${fTex(I, dec, sci)} \\cdot (${fTex(RN, dec, sci)} + ${fTex(r, dec, sci)}) = ${fTex(res, dec, sci)}\\text{ V}`,
            conclusionText: `Suất điện động của nguồn điện là E = ${fNum(res, dec, sci)} V.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'RN') {
        const given = `E = ${fNum(E, dec, sci)} V; I = ${fNum(I, dec, sci)} A; r = ${fNum(r, dec, sci)} Ω`;
        if (Math.abs(I) < 1e-12) return makeErrorResult(formulaLatex, given, unitConv, 'Tính điện trở ngoài R_N (Ω)', condNote, 'Lỗi: Cường độ dòng điện I = 0 nên không thể xác định R_N.');
        const res = E / I - r;
        if (res < 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính điện trở ngoài R_N (Ω)', condNote, `Lỗi vật lý: Kết quả R_N = ${fNum(res, dec, sci)} Ω < 0 (vô lý vì điện trở không âm).`);
        return {
          value: res,
          formattedSummary: `R_N = ${fNum(res, dec, sci)} Ω`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính điện trở mạch ngoài R_N (Ω)',
            formulaLatex,
            transformedLatex: 'R_N = \\frac{\\mathscr{E}}{I} - r',
            substitutionLatex: `R_N = \\frac{${fTex(E, dec, sci)}}{${fTex(I, dec, sci)}} - ${fTex(r, dec, sci)} = ${fTex(res, dec, sci)}\\text{ }\\Omega`,
            conclusionText: `Điện trở mạch ngoài là R_N = ${fNum(res, dec, sci)} Ω.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `E = ${fNum(E, dec, sci)} V; I = ${fNum(I, dec, sci)} A; R_N = ${fNum(RN, dec, sci)} Ω`;
      if (Math.abs(I) < 1e-12) return makeErrorResult(formulaLatex, given, unitConv, 'Tính điện trở trong r (Ω)', condNote, 'Lỗi: Cường độ dòng điện I = 0.');
      const res = E / I - RN;
      if (res < 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính điện trở trong r (Ω)', condNote, `Lỗi vật lý: r = ${fNum(res, dec, sci)} Ω < 0 (vô lý).`);
      return {
        value: res,
        formattedSummary: `r = ${fNum(res, dec, sci)} Ω`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính điện trở trong của nguồn r (Ω)',
          formulaLatex,
          transformedLatex: 'r = \\frac{\\mathscr{E}}{I} - R_N',
          substitutionLatex: `r = \\frac{${fTex(E, dec, sci)}}{${fTex(I, dec, sci)}} - ${fTex(RN, dec, sci)} = ${fTex(res, dec, sci)}\\text{ }\\Omega`,
          conclusionText: `Điện trở trong của nguồn là r = ${fNum(res, dec, sci)} Ω.`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-12-01',
    grade: 12,
    chapter: 'Chương II: Khí lí tưởng',
    topic: 'Phương trình trạng thái',
    title: 'Phương trình Clapeyron (Khí lí tưởng)',
    expression: 'p · V = n · R · T',
    latexExpression: 'p V = n R T',
    relatedExperimentId: 'nh-07',
    condition: 'Khí lí tưởng; hằng số R = 8,31 J/(mol·K). Nhiệt độ tuyệt đối T > 0 K, áp suất p > 0, thể tích V > 0, số mol n > 0.',
    variables: [
      { symbol: 'p', latexSymbol: 'p', name: 'Áp suất p', unit: 'kPa', defaultVal: 100 },
      { symbol: 'V', latexSymbol: 'V', name: 'Thể tích V', unit: 'lít', defaultVal: 5 },
      { symbol: 'n', latexSymbol: 'n', name: 'Số mol n', unit: 'mol', defaultVal: 0.2 },
      { symbol: 'T', latexSymbol: 'T', name: 'Nhiệt độ tuyệt đối T', unit: 'K', defaultVal: 300.84 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { p, V, n, T } = vals;
      const R = 8.31;
      const formulaLatex = 'p V = n R T';
      const unitConv = '1 kPa · 1 lít = 10³ Pa · 10⁻³ m³ = 1 J nên R = 8,31 kPa·lít/(mol·K). T tính theo thang Kelvin (K).';
      const condNote = 'Bắt buộc nhiệt độ tuyệt đối T > 0 K, áp suất p > 0, thể tích V > 0, số mol n > 0.';

      if (target === 'p') {
        const given = `n = ${fNum(n, dec, sci)} mol; T = ${fNum(T, dec, sci)} K; V = ${fNum(V, dec, sci)} lít`;
        if (T <= 0 || V <= 0 || n <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính áp suất p (kPa)', condNote, 'Lỗi vật lý: Cần T > 0 K, V > 0 lít và n > 0 mol.');
        const res = (n * R * T) / V;
        return {
          value: res,
          formattedSummary: `p = ${fNum(res, dec, sci)} kPa`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính áp suất khối khí p (kPa)',
            formulaLatex,
            transformedLatex: 'p = \\frac{n R T}{V}',
            substitutionLatex: `p = \\frac{${fTex(n, dec, sci)} \\cdot 8,31 \\cdot ${fTex(T, dec, sci)}}{${fTex(V, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ kPa}`,
            conclusionText: `Áp suất của khối khí là p = ${fNum(res, dec, sci)} kPa.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'V') {
        const given = `n = ${fNum(n, dec, sci)} mol; T = ${fNum(T, dec, sci)} K; p = ${fNum(p, dec, sci)} kPa`;
        if (T <= 0 || p <= 0 || n <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính thể tích V (lít)', condNote, 'Lỗi vật lý: Cần T > 0 K, p > 0 kPa và n > 0 mol.');
        const res = (n * R * T) / p;
        return {
          value: res,
          formattedSummary: `V = ${fNum(res, dec, sci)} lít`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính thể tích khối khí V (lít)',
            formulaLatex,
            transformedLatex: 'V = \\frac{n R T}{p}',
            substitutionLatex: `V = \\frac{${fTex(n, dec, sci)} \\cdot 8,31 \\cdot ${fTex(T, dec, sci)}}{${fTex(p, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ lít}`,
            conclusionText: `Thể tích của khối khí là V = ${fNum(res, dec, sci)} lít.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'n') {
        const given = `p = ${fNum(p, dec, sci)} kPa; V = ${fNum(V, dec, sci)} lít; T = ${fNum(T, dec, sci)} K`;
        if (T <= 0 || p <= 0 || V <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính số mol n (mol)', condNote, 'Lỗi vật lý: Cần p > 0, V > 0 và T > 0 K.');
        const res = (p * V) / (R * T);
        return {
          value: res,
          formattedSummary: `n = ${fNum(res, dec, sci)} mol`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính số mol khí n (mol)',
            formulaLatex,
            transformedLatex: 'n = \\frac{p V}{R T}',
            substitutionLatex: `n = \\frac{${fTex(p, dec, sci)} \\cdot ${fTex(V, dec, sci)}}{8,31 \\cdot ${fTex(T, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ mol}`,
            conclusionText: `Số mol khí trong bình là n = ${fNum(res, dec, sci)} mol.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `p = ${fNum(p, dec, sci)} kPa; V = ${fNum(V, dec, sci)} lít; n = ${fNum(n, dec, sci)} mol`;
      if (p <= 0 || V <= 0 || n <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính nhiệt độ tuyệt đối T (K)', condNote, 'Lỗi vật lý: Cần p > 0, V > 0 và n > 0.');
      const res = (p * V) / (n * R);
      return {
        value: res,
        formattedSummary: `T = ${fNum(res, dec, sci)} K`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính nhiệt độ tuyệt đối T (K)',
          formulaLatex,
          transformedLatex: 'T = \\frac{p V}{n R}',
          substitutionLatex: `T = \\frac{${fTex(p, dec, sci)} \\cdot ${fTex(V, dec, sci)}}{${fTex(n, dec, sci)} \\cdot 8,31} = ${fTex(res, dec, sci)}\\text{ K}`,
          conclusionText: `Nhiệt độ tuyệt đối của khối khí là T = ${fNum(res, dec, sci)} K (tức ${fNum(res - 273.15, dec, sci)} °C).`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-12-02',
    grade: 12,
    chapter: 'Chương III: Từ trường & Cảm ứng điện từ',
    topic: 'Máy biến áp',
    title: 'Công thức máy biến áp lý tưởng',
    expression: 'U₁ / U₂ = N₁ / N₂',
    latexExpression: '\\frac{U_1}{U_2} = \\frac{N_1}{N_2}',
    relatedExperimentId: 'tt-07',
    condition: 'Máy biến áp lý tưởng nối với dòng điện xoay chiều; bỏ qua hao phí đồng và dòng Foucault; các đại lượng > 0.',
    variables: [
      { symbol: 'U1', latexSymbol: 'U_1', name: 'Điện áp sơ cấp U₁', unit: 'V', defaultVal: 220 },
      { symbol: 'U2', latexSymbol: 'U_2', name: 'Điện áp thứ cấp U₂', unit: 'V', defaultVal: 110 },
      { symbol: 'N1', latexSymbol: 'N_1', name: 'Số vòng sơ cấp N₁', unit: 'vòng', defaultVal: 1000 },
      { symbol: 'N2', latexSymbol: 'N_2', name: 'Số vòng thứ cấp N₂', unit: 'vòng', defaultVal: 500 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { U1, U2, N1, N2 } = vals;
      const formulaLatex = '\\frac{U_1}{U_2} = \\frac{N_1}{N_2}';
      const unitConv = 'Các đại lượng điện áp cùng đơn vị (V), số vòng cùng đơn vị (vòng).';
      const condNote = 'Chỉ hoạt động với điện áp xoay chiều; không dùng cho dòng điện một chiều không đổi.';

      if (target === 'U2') {
        const given = `U₁ = ${fNum(U1, dec, sci)} V; N₁ = ${fNum(N1, dec, sci)} vòng; N₂ = ${fNum(N2, dec, sci)} vòng`;
        if (U1 <= 0 || N1 <= 0 || N2 <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính điện áp thứ cấp U₂ (V)', condNote, 'Lỗi: U₁, N₁, N₂ phải dương (> 0).');
        const res = (U1 * N2) / N1;
        return {
          value: res,
          formattedSummary: `U₂ = ${fNum(res, dec, sci)} V`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính điện áp hiệu dụng cuộn thứ cấp U₂ (V)',
            formulaLatex,
            transformedLatex: 'U_2 = U_1 \\cdot \\frac{N_2}{N_1}',
            substitutionLatex: `U_2 = ${fTex(U1, dec, sci)} \\cdot \\frac{${fTex(N2, dec, sci)}}{${fTex(N1, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ V}`,
            conclusionText: `Điện áp hiệu dụng ở cuộn thứ cấp là U₂ = ${fNum(res, dec, sci)} V.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'U1') {
        const given = `U₂ = ${fNum(U2, dec, sci)} V; N₁ = ${fNum(N1, dec, sci)} vòng; N₂ = ${fNum(N2, dec, sci)} vòng`;
        if (U2 <= 0 || N1 <= 0 || N2 <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính điện áp sơ cấp U₁ (V)', condNote, 'Lỗi: U₂, N₁, N₂ phải dương (> 0).');
        const res = (U2 * N1) / N2;
        return {
          value: res,
          formattedSummary: `U₁ = ${fNum(res, dec, sci)} V`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính điện áp hiệu dụng cuộn sơ cấp U₁ (V)',
            formulaLatex,
            transformedLatex: 'U_1 = U_2 \\cdot \\frac{N_1}{N_2}',
            substitutionLatex: `U_1 = ${fTex(U2, dec, sci)} \\cdot \\frac{${fTex(N1, dec, sci)}}{${fTex(N2, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ V}`,
            conclusionText: `Điện áp cuộn sơ cấp là U₁ = ${fNum(res, dec, sci)} V.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 'N2') {
        const given = `N₁ = ${fNum(N1, dec, sci)} vòng; U₁ = ${fNum(U1, dec, sci)} V; U₂ = ${fNum(U2, dec, sci)} V`;
        if (U1 <= 0 || U2 <= 0 || N1 <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính số vòng thứ cấp N₂', condNote, 'Lỗi: U₁, U₂, N₁ phải dương (> 0).');
        const res = (N1 * U2) / U1;
        return {
          value: res,
          formattedSummary: `N₂ = ${fNum(res, dec, sci)} vòng`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính số vòng dây cuộn thứ cấp N₂ (vòng)',
            formulaLatex,
            transformedLatex: 'N_2 = N_1 \\cdot \\frac{U_2}{U_1}',
            substitutionLatex: `N_2 = ${fTex(N1, dec, sci)} \\cdot \\frac{${fTex(U2, dec, sci)}}{${fTex(U1, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ vòng}`,
            conclusionText: `Số vòng dây cuộn thứ cấp là N₂ = ${fNum(res, dec, sci)} vòng.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `N₂ = ${fNum(N2, dec, sci)} vòng; U₁ = ${fNum(U1, dec, sci)} V; U₂ = ${fNum(U2, dec, sci)} V`;
      if (U1 <= 0 || U2 <= 0 || N2 <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính số vòng sơ cấp N₁', condNote, 'Lỗi: U₁, U₂, N₂ phải dương (> 0).');
      const res = (N2 * U1) / U2;
      return {
        value: res,
        formattedSummary: `N₁ = ${fNum(res, dec, sci)} vòng`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính số vòng dây cuộn sơ cấp N₁ (vòng)',
          formulaLatex,
          transformedLatex: 'N_1 = N_2 \\cdot \\frac{U_1}{U_2}',
          substitutionLatex: `N_1 = ${fTex(N2, dec, sci)} \\cdot \\frac{${fTex(U1, dec, sci)}}{${fTex(U2, dec, sci)}} = ${fTex(res, dec, sci)}\\text{ vòng}`,
          conclusionText: `Số vòng dây cuộn sơ cấp là N₁ = ${fNum(res, dec, sci)} vòng.`,
          conditionNote: condNote,
        },
      };
    },
  },
  {
    id: 'f-12-03',
    grade: 12,
    chapter: 'Chương IV: Vật lý hạt nhân',
    topic: 'Phóng xạ',
    title: 'Định luật phóng xạ (Số hạt nhân còn lại)',
    expression: 'N = N₀ · 2^(-t / T)',
    latexExpression: 'N(t) = N_0 \\cdot 2^{-\\frac{t}{T}}',
    relatedExperimentId: 'hn-04',
    condition: 'Chu kỳ bán rã T > 0, thời gian t ≥ 0 cùng đơn vị với T; N₀ > 0 và 0 < N ≤ N₀.',
    variables: [
      { symbol: 'N', latexSymbol: 'N', name: 'Số hạt còn lại N', unit: 'hạt', defaultVal: 250 },
      { symbol: 'N0', latexSymbol: 'N_0', name: 'Số hạt ban đầu N₀', unit: 'hạt', defaultVal: 1000 },
      { symbol: 't', latexSymbol: 't', name: 'Thời gian phân rã t', unit: 'ngày', defaultVal: 16 },
      { symbol: 'T', latexSymbol: 'T', name: 'Chu kỳ bán rã T', unit: 'ngày', defaultVal: 8 },
    ],
    solve8Steps: (target, vals, dec, sci) => {
      const { N, N0, t, T } = vals;
      const formulaLatex = 'N = N_0 \\cdot 2^{-\\frac{t}{T}}';
      const unitConv = 'Thời gian t và chu kỳ bán rã T đã cùng đơn vị (ngày).';
      const condNote = 'Quá trình phân rã mang tính tự phát ngẫu nhiên, không phụ thuộc nhiệt độ/áp suất. Điều kiện T > 0, t ≥ 0, N ≤ N₀.';

      if (target === 'N') {
        const given = `N₀ = ${fNum(N0, dec, sci)} hạt; t = ${fNum(t, dec, sci)} ngày; T = ${fNum(T, dec, sci)} ngày`;
        if (T <= 0 || t < 0 || N0 <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính số hạt nhân còn lại N', condNote, 'Lỗi vật lý: Cần có T > 0, N₀ > 0 và t ≥ 0.');
        const res = N0 * Math.pow(2, -t / T);
        const tMax = Math.max(t, T * 3);
        const points = Array.from({ length: 13 }, (_, i) => {
          const ti = (tMax * i) / 12;
          return { x: Number(ti.toFixed(2)), y: Number((N0 * Math.pow(2, -ti / T)).toFixed(3)) };
        });
        return {
          value: res,
          formattedSummary: `N = ${fNum(res, dec, sci)} hạt`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính số hạt nhân còn lại N',
            formulaLatex,
            transformedLatex: 'N = N_0 \\cdot 2^{-\\frac{t}{T}}',
            substitutionLatex: `N = ${fTex(N0, dec, sci)} \\cdot 2^{-\\frac{${fTex(t, dec, sci)}}{${fTex(T, dec, sci)}}} = ${fTex(res, dec, sci)}\\text{ hạt}`,
            conclusionText: `Sau ${fNum(t, dec, sci)} ngày, số hạt nhân còn lại là N = ${fNum(res, dec, sci)} hạt.`,
            conditionNote: condNote,
          },
          graphSeries: { title: 'Đường cong phân rã phóng xạ N(t)', xLabel: 't (ngày)', yLabel: 'N (hạt)', points },
        };
      }
      if (target === 'N0') {
        const given = `N = ${fNum(N, dec, sci)} hạt; t = ${fNum(t, dec, sci)} ngày; T = ${fNum(T, dec, sci)} ngày`;
        if (T <= 0 || t < 0 || N <= 0) return makeErrorResult(formulaLatex, given, unitConv, 'Tính số hạt ban đầu N₀', condNote, 'Lỗi vật lý: Cần T > 0, N > 0, t ≥ 0.');
        const res = N * Math.pow(2, t / T);
        return {
          value: res,
          formattedSummary: `N₀ = ${fNum(res, dec, sci)} hạt`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính số hạt nhân ban đầu N₀',
            formulaLatex,
            transformedLatex: 'N_0 = N \\cdot 2^{\\frac{t}{T}}',
            substitutionLatex: `N_0 = ${fTex(N, dec, sci)} \\cdot 2^{\\frac{${fTex(t, dec, sci)}}{${fTex(T, dec, sci)}}} = ${fTex(res, dec, sci)}\\text{ hạt}`,
            conclusionText: `Số hạt nhân ban đầu là N₀ = ${fNum(res, dec, sci)} hạt.`,
            conditionNote: condNote,
          },
        };
      }
      if (target === 't') {
        const given = `N₀ = ${fNum(N0, dec, sci)} hạt; N = ${fNum(N, dec, sci)} hạt; T = ${fNum(T, dec, sci)} ngày`;
        if (T <= 0 || N0 <= 0 || N <= 0 || N > N0) {
          return makeErrorResult(formulaLatex, given, unitConv, 'Tính thời gian t', condNote, 'Lỗi vật lý: Số hạt còn lại phải thỏa mãn 0 < N ≤ N₀ và T > 0.');
        }
        const res = -T * Math.log2(N / N0);
        return {
          value: res,
          formattedSummary: `t = ${fNum(res, dec, sci)} ngày`,
          steps: {
            given,
            unitConversion: unitConv,
            targetText: 'Tính thời gian phân rã t (ngày)',
            formulaLatex,
            transformedLatex: 't = -T \\cdot \\log_2\\!\\left(\\frac{N}{N_0}\\right)',
            substitutionLatex: `t = -${fTex(T, dec, sci)} \\cdot \\log_2\\!\\left(\\frac{${fTex(N, dec, sci)}}{${fTex(N0, dec, sci)}}\\right) = ${fTex(res, dec, sci)}\\text{ ngày}`,
            conclusionText: `Thời gian phân rã là t = ${fNum(res, dec, sci)} ngày.`,
            conditionNote: condNote,
          },
        };
      }
      const given = `N₀ = ${fNum(N0, dec, sci)} hạt; N = ${fNum(N, dec, sci)} hạt; t = ${fNum(t, dec, sci)} ngày`;
      if (t <= 0 || N0 <= 0 || N <= 0 || N >= N0) {
        return makeErrorResult(formulaLatex, given, unitConv, 'Tính chu kỳ bán rã T', condNote, 'Lỗi vật lý: Cần có 0 < N < N₀ và t > 0.');
      }
      const res = t / Math.log2(N0 / N);
      return {
        value: res,
        formattedSummary: `T = ${fNum(res, dec, sci)} ngày`,
        steps: {
          given,
          unitConversion: unitConv,
          targetText: 'Tính chu kỳ bán rã T (ngày)',
          formulaLatex,
          transformedLatex: 'T = \\frac{t}{\\log_2(N_0 / N)}',
          substitutionLatex: `T = \\frac{${fTex(t, dec, sci)}}{\\log_2(${fTex(N0, dec, sci)} / ${fTex(N, dec, sci)})} = ${fTex(res, dec, sci)}\\text{ ngày}`,
          conclusionText: `Chu kỳ bán rã của đồng vị là T = ${fNum(res, dec, sci)} ngày.`,
          conditionNote: condNote,
        },
      };
    },
  },
];
