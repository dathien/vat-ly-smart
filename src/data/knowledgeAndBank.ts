import type {
  AssignmentTask,
  ClassGroup,
  EncyclopediaEntry,
  ExamPaper,
  ExamResult,
  FormulaItem,
  QuestionItem,
  StudentRecord,
  UserAccount,
} from '../types/physics.ts';
import {
  cloneQuestionItem,
  computeDefaultQuestionScores,
  generateSpecsFromQuestions,
  recomputeMatrixFromQuestions,
} from '../utils/examSync.ts';
import { EXPANDED_QUESTION_BANK } from './expandedQuestionBank.ts';

export const DEMO_ACCOUNTS: UserAccount[] = [
  {
    id: 'acc-teacher',
    name: 'Thầy Hồ Nguyễn Đa Thiện',
    role: 'teacher',
    email: 'giaovien@physicslab2026.edu.vn',
    title: 'Giáo viên Vật lý THPT',
  },
  {
    id: 'acc-student',
    name: 'Nguyễn Minh Anh',
    role: 'student',
    email: 'minhanh.11a1@physicslab2026.edu.vn',
    classId: 'cls-11a1',
    linkedStudentId: 'stu-01',
    title: 'Học sinh lớp 11A1',
  },
  {
    id: 'acc-parent',
    name: 'Phụ huynh Trần Thu Hà',
    role: 'parent',
    email: 'phuhuynh.ha@physicslab2026.edu.vn',
    linkedStudentId: 'stu-01', // Chỉ được phép xem dữ liệu của học sinh Nguyễn Minh Anh
    title: 'Phụ huynh học sinh Nguyễn Minh Anh',
  },
];

export const ENCYCLOPEDIA_DATA: EncyclopediaEntry[] = [
  {
    id: 'enc-01',
    term: 'Gia tốc rơi tự do (g)',
    category: 'co-hoc',
    grade: 10,
    summary: 'Gia tốc mà mọi vật thu được khi chỉ chịu tác dụng của trọng lực gần bề mặt Trái Đất (g ≈ 9,8 m/s²).',
    details: 'Tại cùng một nơi trên Trái Đất và bỏ qua sức cản không khí, mọi vật nặng nhẹ khác nhau đều rơi tự do với cùng gia tốc g hướng thẳng đứng xuống dưới.',
    keyLaw: 'h = ½·g·t² ; v = g·t',
    relatedExperimentId: 'co-09',
  },
  {
    id: 'enc-02',
    term: 'Định luật II Newton',
    category: 'co-hoc',
    grade: 10,
    summary: 'Gia tốc của một vật cùng hướng với hợp lực tác dụng lên vật, độ lớn tỉ lệ thuận với hợp lực và tỉ lệ nghịch với khối lượng.',
    details: 'Là định luật cơ bản của động lực học cổ điển. Khối lượng m là đại lượng đặc trưng cho mức quán tính của vật.',
    keyLaw: 'a⃗ = F⃗_hợp / m  hay  F⃗_hợp = m·a⃗',
    relatedExperimentId: 'co-14',
  },
  {
    id: 'enc-03',
    term: 'Động lượng và Bảo toàn động lượng',
    category: 'co-hoc',
    grade: 10,
    summary: 'Động lượng p⃗ = m·v⃗ đặc trưng cho trạng thái chuyển động về mặt động lực học; tổng động lượng hệ cô lập luôn không đổi.',
    details: 'Định luật bảo toàn động lượng đúng cho cả va chạm đàn hồi, va chạm mềm, chuyển động bằng phản lực và phản ứng hạt nhân.',
    keyLaw: 'p⃗₁ + p⃗₂ = p⃗₁\' + p⃗₂\'',
    relatedExperimentId: 'co-24',
  },
  {
    id: 'enc-04',
    term: 'Dao động điều hòa',
    category: 'dao-dong-song',
    grade: 11,
    summary: 'Dao động trong đó li độ của vật là một hàm cosin (hoặc sin) của thời gian: x = A·cos(ωt + φ).',
    details: 'Vận tốc sớm pha π/2 so với li độ; gia tốc ngược pha với li độ (a = -ω²x) và luôn hướng về vị trí cân bằng.',
    keyLaw: 'x = A·cos(ωt + φ) ; a = -ω²x',
    relatedExperimentId: 'ds-01',
  },
  {
    id: 'enc-05',
    term: 'Hiện tượng cộng hưởng cơ',
    category: 'dao-dong-song',
    grade: 11,
    summary: 'Biên độ dao động cưỡng bức tăng nhanh đến giá trị cực đại khi tần số ngoại lực bằng tần số riêng của hệ.',
    details: 'Cộng hưởng có lợi trong nhạc cụ, mạch chọn sóng, lò vi sóng; nhưng có hại làm rung lắc cầu, nhà cao tầng, bệ máy.',
    keyLaw: 'f_cưỡng bức = f_riêng',
    relatedExperimentId: 'ds-08',
  },
  {
    id: 'enc-06',
    term: 'Giao thoa sóng và khe Young',
    category: 'dao-dong-song',
    grade: 11,
    summary: 'Sự tổng hợp của hai hay nhiều sóng kết hợp trong không gian tạo nên các vùng tăng cường (cực đại) và triệt tiêu (cực tiểu) xen kẽ ổn định.',
    details: 'Thí nghiệm khe Young chứng minh bản chất sóng của ánh sáng và cho phép đo chính xác bước sóng λ = ia/D.',
    keyLaw: 'i = (λ · D) / a',
    relatedExperimentId: 'ds-16',
  },
  {
    id: 'enc-07',
    term: 'Cường độ điện trường và Điện thế',
    category: 'dien-hoc',
    grade: 11,
    summary: 'Điện trường là môi trường truyền tương tác điện. Cường độ E đặc trưng về phương diện lực; điện thế V đặc trưng về phương diện năng lượng.',
    details: 'Đường sức điện là đường cong tiếp tuyến với vectơ E⃗ tại mỗi điểm, đi ra từ điện tích dương và kết thúc ở điện tích âm.',
    keyLaw: 'E = k·|Q| / (ε·r²) ; U_MN = V_M - V_N = A_MN / q',
    relatedExperimentId: 'dh-02',
  },
  {
    id: 'enc-08',
    term: 'Suất điện động và Định luật Ohm toàn mạch',
    category: 'dien-hoc',
    grade: 11,
    summary: 'Suất điện động E đặc trưng cho khả năng thực hiện công của nguồn điện. Dòng điện trong mạch kín tỉ lệ với E và nghịch với tổng trở (R_N + r).',
    details: 'Khi mạch hở (I = 0), hiệu điện thế hai cực nguồn đúng bằng suất điện động E.',
    keyLaw: 'I = E / (R_N + r) ; U_N = E - I·r',
    relatedExperimentId: 'dh-09',
  },
  {
    id: 'enc-09',
    term: 'Định luật I Nhiệt động lực học',
    category: 'nhiet-hoc',
    grade: 12,
    summary: 'Độ biến thiên nội năng của hệ bằng tổng công và nhiệt lượng mà hệ nhận được: ΔU = A + Q.',
    details: 'Là phát biểu tổng quát của định luật bảo toàn và chuyển hóa năng lượng cho các quá trình nhiệt.',
    keyLaw: 'ΔU = A + Q',
    relatedExperimentId: 'nh-04',
  },
  {
    id: 'enc-10',
    term: 'Phương trình trạng thái khí lí tưởng',
    category: 'nhiet-hoc',
    grade: 12,
    summary: 'Liên hệ áp suất p, thể tích V và nhiệt độ tuyệt đối T của n mol khí lí tưởng qua hằng số khí R = 8,31 J/(mol·K).',
    details: 'Bao hàm các trường hợp riêng: đẳng nhiệt (Boyle), đẳng áp (Charles) và đẳng tích.',
    keyLaw: 'p · V = n · R · T',
    relatedExperimentId: 'nh-07',
  },
  {
    id: 'enc-11',
    term: 'Hiện tượng cảm ứng điện từ (Faraday – Lenz)',
    category: 'tu-truong',
    grade: 12,
    summary: 'Khi từ thông qua mạch kín biến thiên theo thời gian, trong mạch xuất hiện suất điện động cảm ứng tỉ lệ với tốc độ biến thiên từ thông.',
    details: 'Định luật Lenz khẳng định dòng điện cảm ứng có chiều chống lại sự biến thiên từ thông ban đầu sinh ra nó.',
    keyLaw: 'e_c = - ΔΦ / Δt',
    relatedExperimentId: 'tt-04',
  },
  {
    id: 'enc-12',
    term: 'Định luật phóng xạ và Chu kỳ bán rã',
    category: 'hat-nhan',
    grade: 12,
    summary: 'Số hạt nhân phóng xạ còn lại giảm theo hàm số mũ theo thời gian; sau mỗi chu kỳ bán rã T có một nửa số hạt nhân bị phân rã.',
    details: 'Quá trình phân rã mang tính ngẫu nhiên nội tại, không bị ảnh hưởng bởi điều kiện hóa lý bên ngoài.',
    keyLaw: 'N(t) = N₀ · 2^(-t/T)',
    relatedExperimentId: 'hn-04',
  },
];

export const FORMULAS_DATA: FormulaItem[] = [
  {
    id: 'f-10-01',
    grade: 10,
    topic: 'Động học',
    title: 'Độ dịch chuyển trong chuyển động thẳng biến đổi đều',
    expression: 'd = v₀·t + ½·a·t²',
    latexExpression: 'd = v_0 t + \\frac{1}{2} a t^2',
    condition: 'Chuyển động thẳng với gia tốc a không đổi.',
    variables: [
      { symbol: 'd', name: 'Độ dịch chuyển', unit: 'm', defaultVal: 50 },
      { symbol: 'v0', name: 'Vận tốc đầu v₀', unit: 'm/s', defaultVal: 5 },
      { symbol: 'a', name: 'Gia tốc a', unit: 'm/s²', defaultVal: 2 },
      { symbol: 't', name: 'Thời gian t', unit: 's', defaultVal: 5 },
    ],
    solveFor: (target, vals) => {
      const { d, v0, a, t } = vals;
      if (target === 'd') {
        const res = v0 * t + 0.5 * a * t * t;
        return { value: res, steps: `d = ${v0}·${t} + 0,5·${a}·${t}² = ${res.toFixed(3)} m` };
      }
      if (target === 'v0' && t !== 0) {
        const res = (d - 0.5 * a * t * t) / t;
        return { value: res, steps: `v₀ = (d - 0,5·a·t²)/t = (${d} - 0,5·${a}·${t}²)/${t} = ${res.toFixed(3)} m/s` };
      }
      if (target === 'a' && t !== 0) {
        const res = (2 * (d - v0 * t)) / (t * t);
        return { value: res, steps: `a = 2·(d - v₀·t)/t² = ${res.toFixed(3)} m/s²` };
      }
      return null;
    },
  },
  {
    id: 'f-10-02',
    grade: 10,
    topic: 'Động lực học',
    title: 'Định luật II Newton',
    expression: 'F = m · a',
    condition: 'F là độ lớn hợp lực tác dụng lên vật khối lượng m.',
    variables: [
      { symbol: 'F', name: 'Hợp lực F', unit: 'N', defaultVal: 24 },
      { symbol: 'm', name: 'Khối lượng m', unit: 'kg', defaultVal: 6 },
      { symbol: 'a', name: 'Gia tốc a', unit: 'm/s²', defaultVal: 4 },
    ],
    solveFor: (target, vals) => {
      const { F, m, a } = vals;
      if (target === 'F') return { value: m * a, steps: `F = ${m} · ${a} = ${(m * a).toFixed(3)} N` };
      if (target === 'm' && a !== 0) return { value: F / a, steps: `m = F/a = ${F}/${a} = ${(F / a).toFixed(3)} kg` };
      if (target === 'a' && m !== 0) return { value: F / m, steps: `a = F/m = ${F}/${m} = ${(F / m).toFixed(3)} m/s²` };
      return null;
    },
  },
  {
    id: 'f-10-03',
    grade: 10,
    topic: 'Năng lượng',
    title: 'Động năng của vật',
    expression: 'W_đ = ½ · m · v²',
    condition: 'Hệ quy chiếu quán tính, tốc độ v << c.',
    variables: [
      { symbol: 'Wd', name: 'Động năng W_đ', unit: 'J', defaultVal: 100 },
      { symbol: 'm', name: 'Khối lượng m', unit: 'kg', defaultVal: 2 },
      { symbol: 'v', name: 'Tốc độ v', unit: 'm/s', defaultVal: 10 },
    ],
    solveFor: (target, vals) => {
      const { Wd, m, v } = vals;
      if (target === 'Wd') {
        const res = 0.5 * m * v * v;
        return { value: res, steps: `W_đ = 0,5 · ${m} · ${v}² = ${res.toFixed(3)} J` };
      }
      if (target === 'm' && v !== 0) {
        const res = (2 * Wd) / (v * v);
        return { value: res, steps: `m = 2·W_đ / v² = ${res.toFixed(3)} kg` };
      }
      if (target === 'v' && m > 0 && Wd >= 0) {
        const res = Math.sqrt((2 * Wd) / m);
        return { value: res, steps: `v = √(2·W_đ / m) = √(2·${Wd}/${m}) = ${res.toFixed(3)} m/s` };
      }
      return null;
    },
  },
  {
    id: 'f-10-04',
    grade: 10,
    topic: 'Chuyển động tròn',
    title: 'Lực hướng tâm',
    expression: 'F_ht = m · v² / R',
    condition: 'Chuyển động tròn bán kính R.',
    variables: [
      { symbol: 'Fht', name: 'Lực hướng tâm F_ht', unit: 'N', defaultVal: 32 },
      { symbol: 'm', name: 'Khối lượng m', unit: 'kg', defaultVal: 2 },
      { symbol: 'v', name: 'Tốc độ dài v', unit: 'm/s', defaultVal: 4 },
      { symbol: 'R', name: 'Bán kính R', unit: 'm', defaultVal: 1 },
    ],
    solveFor: (target, vals) => {
      const { Fht, m, v, R } = vals;
      if (target === 'Fht' && R !== 0) {
        const res = (m * v * v) / R;
        return { value: res, steps: `F_ht = ${m}·${v}² / ${R} = ${res.toFixed(3)} N` };
      }
      if (target === 'R' && Fht !== 0) {
        const res = (m * v * v) / Fht;
        return { value: res, steps: `R = m·v² / F_ht = ${res.toFixed(3)} m` };
      }
      if (target === 'v' && m > 0 && Fht >= 0 && R >= 0) {
        const res = Math.sqrt((Fht * R) / m);
        return { value: res, steps: `v = √(F_ht·R / m) = ${res.toFixed(3)} m/s` };
      }
      return null;
    },
  },
  {
    id: 'f-11-01',
    grade: 11,
    topic: 'Dao động',
    title: 'Chu kỳ con lắc đơn',
    expression: 'T = 2π · √(l / g)',
    condition: 'Dao động nhỏ (α₀ < 10°), bỏ qua lực cản.',
    variables: [
      { symbol: 'T', name: 'Chu kỳ T', unit: 's', defaultVal: 2.006 },
      { symbol: 'l', name: 'Chiều dài dây l', unit: 'm', defaultVal: 1.0 },
      { symbol: 'g', name: 'Gia tốc g', unit: 'm/s²', defaultVal: 9.81 },
    ],
    solveFor: (target, vals) => {
      const { T, l, g } = vals;
      if (target === 'T' && g > 0) {
        const res = 2 * Math.PI * Math.sqrt(l / g);
        return { value: res, steps: `T = 2π·√(${l}/${g}) = ${res.toFixed(4)} s` };
      }
      if (target === 'l') {
        const res = (g * T * T) / (4 * Math.PI * Math.PI);
        return { value: res, steps: `l = g·T² / (4π²) = ${res.toFixed(4)} m` };
      }
      if (target === 'g' && T > 0) {
        const res = (4 * Math.PI * Math.PI * l) / (T * T);
        return { value: res, steps: `g = 4π²·l / T² = ${res.toFixed(4)} m/s²` };
      }
      return null;
    },
  },
  {
    id: 'f-11-02',
    grade: 11,
    topic: 'Sóng & Giao thoa',
    title: 'Khoảng vân giao thoa khe Young',
    expression: 'i = (λ · D) / a',
    condition: 'Ánh sáng đơn sắc bước sóng λ (μm), a (mm), D (m) ⇒ i (mm).',
    variables: [
      { symbol: 'i', name: 'Khoảng vân i', unit: 'mm', defaultVal: 0.9 },
      { symbol: 'lambda', name: 'Bước sóng λ', unit: 'μm', defaultVal: 0.6 },
      { symbol: 'D', name: 'Khoảng cách màn D', unit: 'm', defaultVal: 1.5 },
      { symbol: 'a', name: 'Khoảng cách 2 khe a', unit: 'mm', defaultVal: 1.0 },
    ],
    solveFor: (target, vals) => {
      const { i, lambda, D, a } = vals;
      if (target === 'i' && a !== 0) {
        const res = (lambda * D) / a;
        return { value: res, steps: `i = (${lambda} · ${D}) / ${a} = ${res.toFixed(4)} mm` };
      }
      if (target === 'lambda' && D !== 0) {
        const res = (i * a) / D;
        return { value: res, steps: `λ = (i·a)/D = (${i}·${a})/${D} = ${res.toFixed(4)} μm` };
      }
      if (target === 'a' && i !== 0) {
        const res = (lambda * D) / i;
        return { value: res, steps: `a = (λ·D)/i = ${res.toFixed(4)} mm` };
      }
      return null;
    },
  },
  {
    id: 'f-11-03',
    grade: 11,
    topic: 'Điện trường & Mạch điện',
    title: 'Định luật Ohm cho toàn mạch',
    expression: 'I = E / (R_N + r)',
    condition: 'Nguồn có suất điện động E (V), điện trở trong r (Ω).',
    variables: [
      { symbol: 'I', name: 'Cường độ dòng I', unit: 'A', defaultVal: 2 },
      { symbol: 'E', name: 'Suất điện động E', unit: 'V', defaultVal: 12 },
      { symbol: 'RN', name: 'Điện trở ngoài R_N', unit: 'Ω', defaultVal: 5 },
      { symbol: 'r', name: 'Điện trở trong r', unit: 'Ω', defaultVal: 1 },
    ],
    solveFor: (target, vals) => {
      const { I, E, RN, r } = vals;
      if (target === 'I' && RN + r !== 0) {
        const res = E / (RN + r);
        return { value: res, steps: `I = ${E} / (${RN} + ${r}) = ${res.toFixed(4)} A` };
      }
      if (target === 'E') {
        const res = I * (RN + r);
        return { value: res, steps: `E = I·(R_N + r) = ${I}·(${RN} + ${r}) = ${res.toFixed(4)} V` };
      }
      if (target === 'RN' && I !== 0) {
        const res = E / I - r;
        return { value: res, steps: `R_N = E/I - r = ${E}/${I} - ${r} = ${res.toFixed(4)} Ω` };
      }
      return null;
    },
  },
  {
    id: 'f-12-01',
    grade: 12,
    topic: 'Khí lí tưởng',
    title: 'Phương trình Clapeyron – Mendeleev',
    expression: 'p · V = n · R · T',
    condition: 'R = 8,31 J/(mol·K), p tính bằng Pa, V tính bằng m³, T tính bằng K.',
    variables: [
      { symbol: 'p', name: 'Áp suất p', unit: 'kPa', defaultVal: 100 },
      { symbol: 'V', name: 'Thể tích V', unit: 'lít', defaultVal: 5 },
      { symbol: 'n', name: 'Số mol n', unit: 'mol', defaultVal: 0.2 },
      { symbol: 'T', name: 'Nhiệt độ tuyệt đối T', unit: 'K', defaultVal: 300.8 },
    ],
    solveFor: (target, vals) => {
      const { p, V, n, T } = vals;
      const R = 8.31; // kPa * lít / (mol * K) == J/(mol*K) because kPa * L = 10^3 Pa * 10^-3 m3 = 1 J
      if (target === 'p' && V !== 0) {
        const res = (n * R * T) / V;
        return { value: res, steps: `p = nRT/V = (${n}·8,31·${T})/${V} = ${res.toFixed(3)} kPa` };
      }
      if (target === 'V' && p !== 0) {
        const res = (n * R * T) / p;
        return { value: res, steps: `V = nRT/p = ${res.toFixed(3)} lít` };
      }
      if (target === 'T' && n !== 0) {
        const res = (p * V) / (n * R);
        return { value: res, steps: `T = pV/(nR) = ${res.toFixed(2)} K` };
      }
      return null;
    },
  },
  {
    id: 'f-12-02',
    grade: 12,
    topic: 'Từ trường & Điện xoay chiều',
    title: 'Công thức máy biến áp lý tưởng',
    expression: 'U₁ / U₂ = N₁ / N₂',
    condition: 'Bỏ qua hao phí điện trở cuộn dây và dòng Foucault.',
    variables: [
      { symbol: 'U1', name: 'Điện áp sơ cấp U₁', unit: 'V', defaultVal: 220 },
      { symbol: 'U2', name: 'Điện áp thứ cấp U₂', unit: 'V', defaultVal: 110 },
      { symbol: 'N1', name: 'Số vòng sơ cấp N₁', unit: 'vòng', defaultVal: 1000 },
      { symbol: 'N2', name: 'Số vòng thứ cấp N₂', unit: 'vòng', defaultVal: 500 },
    ],
    solveFor: (target, vals) => {
      const { U1, U2, N1, N2 } = vals;
      if (target === 'U2' && N1 !== 0) {
        const res = (U1 * N2) / N1;
        return { value: res, steps: `U₂ = U₁·(N₂/N₁) = ${U1}·(${N2}/${N1}) = ${res.toFixed(2)} V` };
      }
      if (target === 'N2' && U1 !== 0) {
        const res = (N1 * U2) / U1;
        return { value: res, steps: `N₂ = N₁·(U₂/U₁) = ${res.toFixed(0)} vòng` };
      }
      return null;
    },
  },
  {
    id: 'f-12-03',
    grade: 12,
    topic: 'Vật lý hạt nhân',
    title: 'Định luật phóng xạ (Số hạt nhân còn lại)',
    expression: 'N = N₀ · 2^(-t / T)',
    condition: 'Chu kỳ bán rã T và thời gian t cùng đơn vị.',
    variables: [
      { symbol: 'N', name: 'Số hạt còn lại N', unit: 'hạt', defaultVal: 250 },
      { symbol: 'N0', name: 'Số hạt ban đầu N₀', unit: 'hạt', defaultVal: 1000 },
      { symbol: 't', name: 'Thời gian t', unit: 'ngày', defaultVal: 16 },
      { symbol: 'T', name: 'Chu kỳ bán rã T', unit: 'ngày', defaultVal: 8 },
    ],
    solveFor: (target, vals) => {
      const { N, N0, t, T } = vals;
      if (target === 'N' && T > 0) {
        const res = N0 * Math.pow(2, -t / T);
        return { value: res, steps: `N = ${N0} · 2^(-${t}/${T}) = ${res.toFixed(3)} hạt` };
      }
      if (target === 't' && N > 0 && N0 > 0) {
        const res = -T * Math.log2(N / N0);
        return { value: res, steps: `t = -T · log₂(N/N₀) = ${res.toFixed(3)} ngày` };
      }
      return null;
    },
  },
];

const BASE_QUESTION_BANK: QuestionItem[] = [
  {
    id: 'q-10-01',
    grade: 10,
    semester: 1,
    chapter: 'Động học',
    lesson: 'Gia tốc và chuyển động thẳng biến đổi đều',
    requirement: 'Nêu được khái niệm gia tốc đặc trưng cho sự biến thiên nhanh hay chậm của vận tốc.',
    format: 'trac-nghiem',
    level: 'nhan-biet',
    prompt: 'Trong chuyển động thẳng biến đổi đều, đại lượng nào sau đây đặc trưng cho sự biến thiên nhanh hay chậm của vận tốc?',
    options: ['Gia tốc', 'Quãng đường', 'Độ dịch chuyển', 'Tốc độ trung bình'],
    correctIndex: 0,
    solution: 'Gia tốc $a = \\frac{\\Delta v}{\\Delta t}$ đặc trưng cho độ nhanh chậm của sự thay đổi vận tốc theo thời gian.',
  },
  {
    id: 'q-10-02',
    grade: 10,
    semester: 1,
    chapter: 'Động học',
    lesson: 'Chuyển động ném ngang',
    requirement: 'Tính tầm bay xa và thời gian rơi của vật ném ngang.',
    format: 'trac-nghiem',
    level: 'van-dung',
    prompt: 'Một vật được ném ngang từ độ cao 45 m với tốc độ đầu 20 m/s (lấy g = 10 m/s²). Tầm bay xa của vật bằng:',
    options: ['60 m', '45 m', '30 m', '90 m'],
    correctIndex: 0,
    solution: 'Thời gian rơi $t = \\sqrt{2h/g} = \\sqrt{90/10} = 3\\text{ s}$. Tầm xa $L = v_0\\cdot t = 20\\cdot 3 = 60\\text{ m}$.',
  },
  {
    id: 'q-10-03',
    grade: 10,
    semester: 1,
    chapter: 'Động lực học',
    lesson: 'Lực ma sát và Cân bằng lực',
    requirement: 'Phân biệt ma sát nghỉ và ma sát trượt, xác định lực kéo khi trượt đều.',
    format: 'dung-sai',
    level: 'thong-hieu',
    prompt: 'Một khối gỗ khối lượng 2 kg nằm yên trên mặt sàn nằm ngang có hệ số ma sát trượt μ = 0,25 (g = 10 m/s²). Xét tính đúng/sai của các phát biểu sau:',
    options: [
      'a) Trọng lực tác dụng lên khối gỗ có độ lớn 20 N.',
      'b) Khi chưa có lực kéo, lực ma sát nghỉ bằng 5 N.',
      'c) Khi kéo vật trượt đều theo phương ngang, lực kéo bằng 5 N.',
      'd) Lực ma sát và phản lực mặt sàn là cặp lực cân bằng.',
    ],
    trueFalseAnswers: [true, false, true, false],
    trueFalseSolutions: [
      'Đúng: $P = m g = 2 \\cdot 10 = 20\\text{ N}$.',
      'Sai: Khi chưa có lực kéo theo phương ngang thì lực ma sát nghỉ bằng $0\\text{ N}$.',
      'Đúng: Vật trượt đều nên $F_k = F_{mst} = \\mu N = 0,25 \\cdot 20 = 5\\text{ N}$.',
      'Sai: Lực ma sát theo phương ngang và phản lực theo phương thẳng đứng (vuông góc nhau).',
    ],
    solution: 'a) Đúng ($P = mg = 20\\text{ N}$). b) Sai (chưa có lực kéo thì $F_{msn} = 0$). c) Đúng ($F_k = \\mu N = 5\\text{ N}$). d) Sai (hai lực vuông góc nhau).',
  },
  {
    id: 'q-10-04',
    grade: 10,
    semester: 2,
    chapter: 'Năng lượng & Động lượng',
    lesson: 'Bảo toàn động lượng và Va chạm mềm',
    requirement: 'Vận dụng định luật bảo toàn động lượng cho bài toán va chạm mềm.',
    format: 'tra-loi-ngan',
    level: 'van-dung',
    prompt: 'Một vật có khối lượng 4 kg chuyển động với tốc độ 5 m/s đến va chạm mềm và dính chặt vào vật thứ hai khối lượng 6 kg đang đứng yên. Tính tốc độ chung của hai vật ngay sau va chạm (đơn vị m/s).',
    shortAnswer: '2',
    shortUnit: 'm/s',
    solution: 'Bảo toàn động lượng: $m_1 v_1 = (m_1 + m_2)V \\Rightarrow V = \\frac{4\\cdot 5}{4 + 6} = 2\\text{ m/s}$.',
  },
  {
    id: 'q-11-01',
    grade: 11,
    semester: 1,
    chapter: 'Dao động',
    lesson: 'Mô tả dao động điều hòa',
    requirement: 'Xác định chu kỳ dao động điều hòa từ tần số góc.',
    format: 'trac-nghiem',
    level: 'thong-hieu',
    prompt: 'Một chất điểm dao động điều hòa với phương trình x = 6·cos(4πt + π/3) cm. Chu kỳ dao động của chất điểm là:',
    options: ['0,5 s', '2,0 s', '4,0 s', '0,25 s'],
    correctIndex: 0,
    solution: '$T = \\frac{2\\pi}{\\omega} = \\frac{2\\pi}{4\\pi} = 0,5\\text{ s}$.',
  },
  {
    id: 'q-11-02',
    grade: 11,
    semester: 1,
    chapter: 'Sóng',
    lesson: 'Giao thoa ánh sáng khe Young',
    requirement: 'Tính khoảng vân giao thoa ánh sáng đơn sắc.',
    format: 'trac-nghiem',
    level: 'van-dung',
    prompt: 'Trong thí nghiệm giao thoa khe Young, khoảng cách hai khe a = 1 mm, khoảng cách màn D = 2 m, bước sóng λ = 0,5 μm. Khoảng vân i là:',
    options: ['1,0 mm', '0,5 mm', '2,0 mm', '0,25 mm'],
    correctIndex: 0,
    solution: '$i = \\frac{\\lambda D}{a} = \\frac{0,5 \\cdot 2}{1} = 1,0\\text{ mm}$.',
  },
  {
    id: 'q-11-03',
    grade: 11,
    semester: 2,
    chapter: 'Điện trường & Mạch điện',
    lesson: 'Định luật Ohm toàn mạch',
    requirement: 'Tính cường độ dòng điện, hiệu điện thế ngoài, công suất và hiệu suất nguồn.',
    format: 'dung-sai',
    level: 'van-dung',
    prompt: 'Một nguồn điện có suất điện động E = 12 V, điện trở trong r = 2 Ω nối với điện trở ngoài R = 4 Ω thành mạch kín. Xét các nhận định sau:',
    options: [
      'a) Cường độ dòng điện chạy trong mạch bằng 2 A.',
      'b) Hiệu điện thế hai cực nguồn điện bằng 12 V.',
      'c) Công suất tiêu thụ ở mạch ngoài bằng 16 W.',
      'd) Hiệu suất của nguồn điện bằng 66,7%.',
    ],
    trueFalseAnswers: [true, false, true, true],
    trueFalseSolutions: [
      'Đúng: $I = \\frac{\\mathscr{E}}{R + r} = \\frac{12}{4 + 2} = 2\\text{ A}$.',
      'Sai: $U_N = \\mathscr{E} - I r = 12 - 2 \\cdot 2 = 8\\text{ V} \\neq 12\\text{ V}$.',
      'Đúng: $P_N = I^2 R = 2^2 \\cdot 4 = 16\\text{ W}$.',
      'Đúng: $H = \\frac{R}{R + r} = \\frac{4}{6} \\approx 66,7\\%$.',
    ],
    solution: 'a) $I = 12/(4+2) = 2\\text{ A}$. b) $U_N = \\mathscr{E} - Ir = 8\\text{ V}$ (nên 12 V là sai). c) $P_N = I^2 R = 16\\text{ W}$. d) $H = R/(R+r) = 66,7\\%$.',
  },
  {
    id: 'q-11-04',
    grade: 11,
    semester: 1,
    chapter: 'Sóng',
    lesson: 'Sóng dừng trên dây',
    requirement: 'Xác định bước sóng từ chiều dài dây và số bó sóng.',
    format: 'tra-loi-ngan',
    level: 'van-dung',
    prompt: 'Một dây đàn dài 0,9 m có hai đầu cố định đang có sóng dừng với 3 bó sóng. Tính bước sóng trên dây theo đơn vị mét (m).',
    shortAnswer: '0.6',
    shortUnit: 'm',
    solution: '$L = k\\frac{\\lambda}{2} \\Rightarrow 0,9 = 3\\frac{\\lambda}{2} \\Rightarrow \\lambda = 0,6\\text{ m}$.',
  },
  {
    id: 'q-12-01',
    grade: 12,
    semester: 1,
    chapter: 'Vật lý nhiệt & Khí lí tưởng',
    lesson: 'Nội năng và Định luật I Nhiệt động lực học',
    requirement: 'Phát biểu và viết đúng hệ thức Định luật I Nhiệt động lực học.',
    format: 'trac-nghiem',
    level: 'nhan-biet',
    prompt: 'Hệ thức nào sau đây diễn tả đúng Định luật I Nhiệt động lực học theo quy ước SGK Vật lý 12 (Kết nối tri thức)?',
    options: ['ΔU = A + Q', 'ΔU = A - Q', 'Q = ΔU + A', 'A = ΔU + Q'],
    correctIndex: 0,
    solution: 'Độ biến thiên nội năng $\\Delta U = A + Q$ với quy ước hệ nhận nhiệt $Q > 0$, nhận công $A > 0$.',
  },
  {
    id: 'q-12-02',
    grade: 12,
    semester: 1,
    chapter: 'Vật lý nhiệt & Khí lí tưởng',
    lesson: 'Định luật Boyle (Quá trình đẳng nhiệt)',
    requirement: 'Vận dụng định luật Boyle tính áp suất hoặc thể tích khí ở nhiệt độ không đổi.',
    format: 'trac-nghiem',
    level: 'van-dung',
    prompt: 'Nén đẳng nhiệt một khối khí xác định từ thể tích 12 lít ở áp suất 1 atm xuống còn 3 lít. Áp suất của khí sau khi nén là:',
    options: ['4 atm', '0,25 atm', '3 atm', '9 atm'],
    correctIndex: 0,
    solution: 'Định luật Boyle: $p_1 V_1 = p_2 V_2 \\Rightarrow 1\\cdot 12 = p_2\\cdot 3 \\Rightarrow p_2 = 4\\text{ atm}$.',
  },
  {
    id: 'q-12-03',
    grade: 12,
    semester: 2,
    chapter: 'Từ trường & Cảm ứng điện từ',
    lesson: 'Máy biến áp và Truyền tải điện',
    requirement: 'Vận dụng công thức máy biến áp lý tưởng và giải thích nguyên tắc hoạt động.',
    format: 'dung-sai',
    level: 'thong-hieu',
    prompt: 'Một máy biến áp lý tưởng có cuộn sơ cấp 1000 vòng nối vào điện áp xoay chiều hiệu dụng 220 V, cuộn thứ cấp 250 vòng. Xét các kết luận sau:',
    options: [
      'a) Đây là máy hạ áp.',
      'b) Điện áp hiệu dụng ở hai đầu cuộn thứ cấp bằng 55 V.',
      'c) Tần số dòng điện ở cuộn thứ cấp giảm 4 lần so với cuộn sơ cấp.',
      'd) Máy biến áp có thể dùng để biến đổi điện áp của pin 12 V không đổi.',
    ],
    trueFalseAnswers: [true, true, false, false],
    trueFalseSolutions: [
      'Đúng: Vì số vòng cuộn thứ cấp $N_2 = 250 < N_1 = 1000$.',
      'Đúng: $U_2 = U_1 \\cdot \\frac{N_2}{N_1} = 220 \\cdot \\frac{250}{1000} = 55\\text{ V}$.',
      'Sai: Máy biến áp chỉ làm thay đổi điện áp, không làm thay đổi tần số dòng điện xoay chiều.',
      'Sai: Pin 12 V tạo dòng một chiều không đổi nên từ thông không biến thiên, không tạo suất điện động cảm ứng.',
    ],
    solution: 'a) Đúng ($N_2 < N_1$). b) $U_2 = 220 \\cdot 250/1000 = 55\\text{ V}$. c) Sai (tần số không đổi). d) Sai (dòng một chiều không đổi không tạo từ thông biến thiên).',
  },
  {
    id: 'q-12-04',
    grade: 12,
    semester: 2,
    chapter: 'Vật lý hạt nhân',
    lesson: 'Định luật phóng xạ',
    requirement: 'Tính khối lượng chất phóng xạ còn lại sau thời gian t.',
    format: 'tra-loi-ngan',
    level: 'van-dung',
    prompt: 'Đồng vị phóng xạ ¹³¹I có chu kỳ bán rã T = 8 ngày. Một mẫu ban đầu có khối lượng 40 g, hỏi sau 24 ngày khối lượng ¹³¹I còn lại là bao nhiêu gam?',
    shortAnswer: '5',
    shortUnit: 'g',
    solution: '$t = 24 = 3\\cdot T \\Rightarrow m = m_0\\cdot 2^{-3} = 40 / 8 = 5\\text{ g}$.',
  },
];

export const QUESTION_BANK_DATA: QuestionItem[] = [
  ...BASE_QUESTION_BANK,
  ...EXPANDED_QUESTION_BANK,
];

export const INITIAL_CLASSES: ClassGroup[] = [
  { id: 'cls-10a1', name: '10A1', grade: 10, academicYear: '2025–2026', teacherNote: 'Lớp chuyên khối Tự nhiên, chú trọng thí nghiệm cơ học và sai số.' },
  { id: 'cls-11a1', name: '11A1', grade: 11, academicYear: '2025–2026', teacherNote: 'Đang hoàn thành chuyên đề Giao thoa sóng và Mạch điện.' },
  { id: 'cls-12a1', name: '12A1', grade: 12, academicYear: '2025–2026', teacherNote: 'Ôn luyện trọng tâm Vật lý nhiệt, Từ trường và Hạt nhân.' },
];

export const INITIAL_STUDENTS: StudentRecord[] = [
  {
    id: 'stu-01',
    name: 'Nguyễn Minh Anh',
    code: 'HS1101',
    classId: 'cls-11a1',
    parentName: 'Trần Thu Hà',
    completedLabIds: ['ds-01', 'ds-03', 'ds-16', 'dh-01', 'dh-09'],
    averageScore: 8.8,
    teacherComment: 'Thao tác đo số liệu thí nghiệm chính xác, giải thích tốt hiện tượng giao thoa khe Young.',
  },
  {
    id: 'stu-02',
    name: 'Trần Quốc Bảo',
    code: 'HS1102',
    classId: 'cls-11a1',
    parentName: 'Trần Văn Nam',
    completedLabIds: ['ds-01', 'ds-08', 'dh-07'],
    averageScore: 8.1,
    teacherComment: 'Tích cực thực hành mạch điện, cần chú ý đổi đơn vị bước sóng từ μm sang m.',
  },
  {
    id: 'stu-03',
    name: 'Lê Thảo Nguyên',
    code: 'HS1005',
    classId: 'cls-10a1',
    parentName: 'Lê Minh Tâm',
    completedLabIds: ['co-02', 'co-09', 'co-11', 'co-17'],
    averageScore: 9.0,
    teacherComment: 'Nắm vững phương pháp vẽ vectơ lực trên mặt phẳng nghiêng.',
  },
  {
    id: 'stu-04',
    name: 'Phạm Hoàng Gia Huy',
    code: 'HS1203',
    classId: 'cls-12a1',
    parentName: 'Phạm Thị Mai',
    completedLabIds: ['nh-04', 'nh-05', 'tt-04', 'tt-05', 'hn-04'],
    averageScore: 8.6,
    teacherComment: 'Hoàn thành đầy đủ bài thực hành phóng xạ Monte Carlo và máy phát điện xoay chiều.',
  },
];

export const INITIAL_ASSIGNMENTS: AssignmentTask[] = [
  {
    id: 'asg-01',
    title: 'Thực hành đo bước sóng ánh sáng bằng khe Young',
    classId: 'cls-11a1',
    experimentId: 'ds-16',
    dueDate: '2026-11-25',
    instructions: 'Thay đổi D từ 1,0 m đến 2,0 m với a = 1,0 mm, ghi tối thiểu 3 lần đo khoảng vân i vào bảng số liệu và lưu kết quả.',
    submittedStudentIds: ['stu-01'],
  },
  {
    id: 'asg-02',
    title: 'Khảo sát chuyển động ném xiên và góc tầm xa cực đại',
    classId: 'cls-10a1',
    experimentId: 'co-11',
    dueDate: '2026-11-28',
    instructions: 'Khảo sát tầm xa L theo các góc 15°, 30°, 45°, 60°, 75° khi giữ v₀ = 20 m/s.',
    submittedStudentIds: ['stu-03'],
  },
  {
    id: 'asg-03',
    title: 'Kiểm chứng định luật phóng xạ với 200 hạt nhân',
    classId: 'cls-12a1',
    experimentId: 'hn-04',
    dueDate: '2026-11-30',
    instructions: 'Chạy mô phỏng chu kỳ bán rã T = 6 s, ghi số hạt còn lại tại t = 6 s, 12 s, 18 s và đối chiếu lý thuyết.',
    submittedStudentIds: ['stu-04'],
  },
];

function buildCompleteSampleExam(opts: {
  id: string;
  title: string;
  grade: 10 | 11 | 12;
  semester: 1 | 2 | 'Cả năm';
  examType: ExamPaper['examType'];
  examCode?: string;
  durationMinutes: number;
  teacherNote: string;
  questionIds: string[];
  published: boolean;
  locked: boolean;
  createdAt: string;
}): ExamPaper {
  const qs = opts.questionIds
    .map((id) => QUESTION_BANK_DATA.find((q) => q.id === id))
    .filter(Boolean)
    .map((q) => cloneQuestionItem(q!));
  const mcCount = qs.filter((q) => q.format === 'trac-nghiem').length;
  const tfCount = qs.filter((q) => q.format === 'dung-sai').length;
  const saCount = qs.filter((q) => q.format === 'tra-loi-ngan').length;
  const scores = computeDefaultQuestionScores(qs, opts.examType || 'giua-ky', 10);
  const snapshots: Record<string, QuestionItem> = {};
  qs.forEach((q) => {
    snapshots[q.id] = cloneQuestionItem(q);
  });
  return {
    id: opts.id,
    title: opts.title,
    subject: 'Vật lý',
    grade: opts.grade,
    semester: opts.semester,
    examType: opts.examType,
    examCode: opts.examCode,
    durationMinutes: opts.durationMinutes,
    createdAt: opts.createdAt,
    teacherNote: opts.teacherNote,
    questionIds: qs.map((q) => q.id),
    questionSnapshots: snapshots,
    questionScores: scores,
    totalScore: 10,
    examConfig: {
      mcCount,
      tfCount,
      saCount,
      durationMinutes: opts.durationMinutes,
      totalScore: 10,
    },
    matrixData: recomputeMatrixFromQuestions(qs, scores),
    specsData: generateSpecsFromQuestions(qs),
    isComplete: true,
    published: opts.published,
    locked: opts.locked,
  };
}

export const INITIAL_EXAM_PAPERS: ExamPaper[] = [
  buildCompleteSampleExam({
    id: 'exam-12-thpt-2026',
    title: 'Đề luyện thi tốt nghiệp THPT môn Vật lý — Đề mẫu số 01 (28 câu / 40 lệnh hỏi)',
    grade: 12,
    semester: 'Cả năm',
    examType: 'tot-nghiep-thpt',
    examCode: '1201',
    durationMinutes: 50,
    createdAt: '2026-11-12',
    teacherNote:
      'Đề chuẩn cấu trúc 2025: Phần I 18 câu nhiều lựa chọn (4,5đ), Phần II 4 câu Đúng/Sai = 16 ý (4,0đ), Phần III 6 câu trả lời ngắn (1,5đ).',
    published: true,
    locked: false,
    questionIds: [
      // 18 MC
      'q-12-01', 'q-12-02', 'q-12-05', 'q-12-06', 'q-12-07', 'q-12-08', 'q-12-09', 'q-12-10', 'q-12-11',
      'q-12-12', 'q-12-13', 'q-12-14', 'q-12-15', 'q-12-16', 'q-12-17', 'q-12-18', 'q-12-19', 'q-12-20',
      // 4 TF
      'q-12-23', 'q-12-24', 'q-12-03', 'q-12-26',
      // 6 SA
      'q-12-27', 'q-12-28', 'q-12-29', 'q-12-30', 'q-12-31', 'q-12-04',
    ],
  }),
  buildCompleteSampleExam({
    id: 'exam-11-giuaky-2026',
    title: 'Kiểm tra giữa học kỳ I — Vật lý 11 (Dao động & Sóng)',
    grade: 11,
    semester: 1,
    examType: 'giua-ky',
    examCode: '1101',
    durationMinutes: 45,
    createdAt: '2026-11-10',
    teacherNote:
      'Đề kiểm tra giữa kỳ I khối 11 đầy đủ 19 câu (12 nhiều lựa chọn + 3 Đúng/Sai + 4 trả lời ngắn), đã khóa phiên bản phát hành.',
    published: true,
    locked: true,
    questionIds: [
      // 12 MC
      'q-11-01', 'q-11-02', 'q-11-05', 'q-11-06', 'q-11-07', 'q-11-08',
      'q-11-09', 'q-11-10', 'q-11-11', 'q-11-12', 'q-11-13', 'q-11-14',
      // 3 TF
      'q-11-21', 'q-11-22', 'q-11-29',
      // 4 SA
      'q-11-04', 'q-11-24', 'q-11-25', 'q-11-30',
    ],
  }),
  buildCompleteSampleExam({
    id: 'exam-10-thuongxuyen-2026',
    title: 'Kiểm tra thường xuyên 15 phút — Vật lý 10 (Động học & Động lực học)',
    grade: 10,
    semester: 1,
    examType: 'thuong-xuyen',
    examCode: '1001',
    durationMinutes: 15,
    createdAt: '2026-11-08',
    teacherNote: 'Đề kiểm tra nhanh 10 câu nhiều lựa chọn học kỳ I lớp 10 (10 điểm).',
    published: true,
    locked: false,
    questionIds: [
      'q-10-01', 'q-10-02', 'q-10-05', 'q-10-06', 'q-10-07',
      'q-10-08', 'q-10-09', 'q-10-10', 'q-10-11', 'q-10-12',
    ],
  }),
];

export const INITIAL_RESULTS: ExamResult[] = [
  {
    id: 'res-01',
    studentId: 'stu-01',
    examTitle: 'Kiểm tra định kỳ Dao động điều hòa',
    grade: 11,
    score: 9.0,
    maxScore: 10,
    completedAt: '2026-11-02',
    topicBreakdown: [
      { topic: 'Dao động điều hòa', percent: 95 },
      { topic: 'Con lắc & Năng lượng', percent: 90 },
      { topic: 'Giao thoa sóng', percent: 85 },
    ],
  },
  {
    id: 'res-02',
    studentId: 'stu-01',
    examTitle: 'Bài thực hành Điện trường & Định luật Ohm',
    grade: 11,
    score: 8.6,
    maxScore: 10,
    completedAt: '2026-11-09',
    topicBreakdown: [
      { topic: 'Định luật Coulomb', percent: 90 },
      { topic: 'Mạch điện toàn phần', percent: 82 },
    ],
  },
  {
    id: 'res-03',
    studentId: 'stu-03',
    examTitle: 'Kiểm tra Động học & Định luật Newton',
    grade: 10,
    score: 9.2,
    maxScore: 10,
    completedAt: '2026-11-05',
    topicBreakdown: [
      { topic: 'Chuyển động ném', percent: 95 },
      { topic: 'Định luật Newton', percent: 90 },
    ],
  },
  {
    id: 'res-04',
    studentId: 'stu-04',
    examTitle: 'Kiểm tra Nhiệt học & Cảm ứng điện từ',
    grade: 12,
    score: 8.75,
    maxScore: 10,
    completedAt: '2026-11-11',
    topicBreakdown: [
      { topic: 'Khí lí tưởng', percent: 88 },
      { topic: 'Cảm ứng điện từ', percent: 87 },
    ],
  },
];
