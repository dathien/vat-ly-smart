/**
 * Lớp tính toán Vật lý chuẩn hóa độc lập (SI Units) & Bộ kiểm thử 10 giá trị chuẩn.
 * Mọi mô phỏng, bộ giải và trang kiểm chứng đều có thể dùng chung các hàm thuần này.
 */

export const PHYSICS_CONSTANTS = {
  g: 9.81, // m/s^2 (chuẩn kiểm thử)
  c: 3e8, // m/s (tốc độ ánh sáng trong chân không)
  kCoulomb: 8.9875517923e9, // N·m^2/C^2
  R: 8.314462618, // J/(mol·K)
  h: 6.62607015e-34, // J·s
  e: 1.602176634e-19, // C
};

/** 1. Hai xe chuyển động thẳng đều ngược chiều gặp nhau */
export function calcMeetingTimeOpposite(distanceM: number, v1Ms: number, v2Ms: number) {
  if (distanceM < 0 || v1Ms < 0 || v2Ms < 0) {
    throw new Error('Khoảng cách và tốc độ phải không âm.');
  }
  const relSpeed = v1Ms + v2Ms;
  if (relSpeed === 0) return { timeS: Infinity, xMeetM: NaN };
  const timeS = distanceM / relSpeed;
  const xMeetM = v1Ms * timeS;
  return { timeS, xMeetM };
}

/** 2. Tổng hợp hai lực hợp nhau góc alpha (độ) theo quy tắc hình bình hành */
export function calcResultantForce(f1N: number, f2N: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const fSquared = f1N * f1N + f2N * f2N + 2 * f1N * f2N * Math.cos(rad);
  const resultantN = Math.sqrt(Math.max(0, fSquared));
  return { resultantN, angleRad: rad };
}

/** 3. Định luật II Newton: a = F_net / m */
export function calcNewtonAcceleration(forceN: number, massKg: number) {
  if (massKg <= 0) throw new Error('Khối lượng phải lớn hơn 0 kg.');
  return forceN / massKg;
}

/** 4. Định luật phản xạ ánh sáng */
export function calcReflectionAngle(incidenceDeg: number) {
  if (incidenceDeg < 0 || incidenceDeg > 90) {
    throw new Error('Góc tới phải nằm trong [0°, 90°].');
  }
  return incidenceDeg;
}

/** 5. Áp suất chất lỏng (không tính áp suất khí quyển): p = rho * g * h */
export function calcHydrostaticPressure(
  densityKgM3: number,
  depthM: number,
  g = PHYSICS_CONSTANTS.g
) {
  if (densityKgM3 < 0 || depthM < 0) {
    throw new Error('Khối lượng riêng và độ sâu phải không âm.');
  }
  return densityKgM3 * g * depthM;
}

/** 6. Bước sóng cơ: lambda = v / f */
export function calcWavelength(speedMs: number, frequencyHz: number) {
  if (frequencyHz <= 0) throw new Error('Tần số phải lớn hơn 0 Hz.');
  return speedMs / frequencyHz;
}

/** 7. Tần số ánh sáng trong chân không: f = c / lambda */
export function calcLightFrequency(wavelengthNm: number, c = PHYSICS_CONSTANTS.c) {
  if (wavelengthNm <= 0) throw new Error('Bước sóng phải lớn hơn 0 nm.');
  const wavelengthM = wavelengthNm * 1e-9;
  return c / wavelengthM;
}

/** 8. Định luật Ohm cho đoạn mạch thuần điện trở: I = U / R */
export function calcOhmCurrent(voltageV: number, resistanceOhm: number) {
  if (resistanceOhm <= 0) throw new Error('Điện trở phải lớn hơn 0 Ω (nếu R = 0 xảy ra đoản mạch).');
  return voltageV / resistanceOhm;
}

/** 9. Định luật Boyle (đẳng nhiệt): p1 * V1 = p2 * V2 */
export function calcBoylePressure(p1: number, v1: number, v2: number) {
  if (v1 <= 0 || v2 <= 0) throw new Error('Thể tích phải lớn hơn 0.');
  return (p1 * v1) / v2;
}

/** 10. Định luật phóng xạ: N(t) = N0 * 2^(-t / T) */
export function calcRadioactiveRemainingFraction(elapsedHalfLives: number) {
  if (elapsedHalfLives < 0) throw new Error('Thời gian phân rã phải không âm.');
  return Math.pow(2, -elapsedHalfLives);
}

/** Tính lực đẩy Archimedes: F_A = rho * g * V_chim */
export function calcArchimedesForce(
  fluidDensityKgM3: number,
  submergedVolumeM3: number,
  g = PHYSICS_CONSTANTS.g
) {
  return Math.max(0, fluidDensityKgM3 * g * submergedVolumeM3);
}

/** Tính quãng đường và vận tốc chuyển động thẳng biến đổi đều */
export function calcUniformlyAcceleratedMotion(x0: number, v0: number, a: number, t: number) {
  const x = x0 + v0 * t + 0.5 * a * t * t;
  const v = v0 + a * t;
  return { x, v };
}

/** Tính tầm xa, độ cao cực đại và thời gian bay ném xiên */
export function calcProjectileMotion(v0: number, angleDeg: number, y0 = 0, g = PHYSICS_CONSTANTS.g) {
  const rad = (angleDeg * Math.PI) / 180;
  const vx = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);
  const tPeak = Math.max(0, vy0 / g);
  const maxHeight = y0 + (vy0 * vy0) / (2 * g);
  const disc = vy0 * vy0 + 2 * g * Math.max(0, y0);
  const flightTime = (vy0 + Math.sqrt(disc)) / g;
  const range = vx * flightTime;
  return { vx, vy0, tPeak, maxHeight, flightTime, range };
}

export interface PhysicsBenchmarkCase {
  id: number;
  topic: string;
  title: string;
  formulaLatex: string;
  givenText: string;
  expectedText: string;
  computedValue: number;
  expectedValue: number;
  unit: string;
  tolerance: number;
  passed: boolean;
  displayComputed: string;
}

/** Chạy toàn bộ 10 bài kiểm thử giá trị chuẩn Vật lý (Mục XXI) */
export function runPhysicsBenchmarkSuite(): PhysicsBenchmarkCase[] {
  const cases: Omit<PhysicsBenchmarkCase, 'passed'>[] = [];

  const c1 = calcMeetingTimeOpposite(100, 6, 4).timeS;
  cases.push({
    id: 1,
    topic: 'Động học',
    title: 'Hai xe cách nhau 100 m chuyển động ngược chiều',
    formulaLatex: 't = \\frac{s}{v_1 + v_2}',
    givenText: 's = 100 m; v₁ = 6 m/s; v₂ = 4 m/s',
    expectedText: '10 s',
    computedValue: c1,
    expectedValue: 10,
    unit: 's',
    tolerance: 1e-6,
    displayComputed: `${c1.toFixed(2)} s`,
  });

  const c2 = calcResultantForce(6, 5, 75).resultantN;
  cases.push({
    id: 2,
    topic: 'Động lực học',
    title: 'Tổng hợp hai lực hợp góc 75°',
    formulaLatex: 'F = \\sqrt{F_1^2 + F_2^2 + 2F_1F_2\\cos\\alpha}',
    givenText: 'F₁ = 6 N; F₂ = 5 N; α = 75°',
    expectedText: '≈ 8,75 N',
    computedValue: c2,
    expectedValue: 8.75,
    unit: 'N',
    tolerance: 0.01,
    displayComputed: `${c2.toFixed(2)} N`,
  });

  const c3 = calcNewtonAcceleration(18.04, 4);
  cases.push({
    id: 3,
    topic: 'Động lực học',
    title: 'Định luật II Newton',
    formulaLatex: 'a = \\frac{F}{m}',
    givenText: 'm = 4 kg; F = 18,04 N',
    expectedText: '4,51 m/s²',
    computedValue: c3,
    expectedValue: 4.51,
    unit: 'm/s²',
    tolerance: 1e-4,
    displayComputed: `${c3.toFixed(2)} m/s²`,
  });

  const c4 = calcReflectionAngle(40);
  cases.push({
    id: 4,
    topic: 'Quang học',
    title: 'Định luật phản xạ ánh sáng',
    formulaLatex: "i' = i",
    givenText: 'Góc tới i = 40°',
    expectedText: '40°',
    computedValue: c4,
    expectedValue: 40,
    unit: '°',
    tolerance: 1e-6,
    displayComputed: `${c4.toFixed(1)}°`,
  });

  const c5 = calcHydrostaticPressure(1000, 0.08, 9.81);
  cases.push({
    id: 5,
    topic: 'Áp suất chất lưu',
    title: 'Áp suất do cột nước gây ra',
    formulaLatex: 'p = \\rho g h',
    givenText: 'ρ = 1000 kg/m³; h = 0,08 m; g = 9,81 m/s²',
    expectedText: '784,8 Pa',
    computedValue: c5,
    expectedValue: 784.8,
    unit: 'Pa',
    tolerance: 1e-4,
    displayComputed: `${c5.toFixed(1)} Pa`,
  });

  const c6 = calcWavelength(10, 12);
  cases.push({
    id: 6,
    topic: 'Sóng cơ',
    title: 'Bước sóng cơ từ tốc độ và tần số',
    formulaLatex: '\\lambda = \\frac{v}{f}',
    givenText: 'v = 10 m/s; f = 12 Hz',
    expectedText: '≈ 0,833 m',
    computedValue: c6,
    expectedValue: 0.833333,
    unit: 'm',
    tolerance: 0.001,
    displayComputed: `${c6.toFixed(3)} m`,
  });

  const c7 = calcLightFrequency(550, 3e8);
  cases.push({
    id: 7,
    topic: 'Sóng ánh sáng',
    title: 'Tần số ánh sáng xanh lá (550 nm)',
    formulaLatex: 'f = \\frac{c}{\\lambda}',
    givenText: 'λ = 550 nm; c = 3×10⁸ m/s',
    expectedText: '≈ 5,45 × 10¹⁴ Hz',
    computedValue: c7 / 1e14,
    expectedValue: 5.4545,
    unit: '×10¹⁴ Hz',
    tolerance: 0.01,
    displayComputed: `${(c7 / 1e14).toFixed(2)} × 10¹⁴ Hz`,
  });

  const c8 = calcOhmCurrent(12, 6);
  cases.push({
    id: 8,
    topic: 'Mạch điện',
    title: 'Định luật Ohm cho đoạn mạch',
    formulaLatex: 'I = \\frac{U}{R}',
    givenText: 'U = 12 V; R = 6 Ω',
    expectedText: '2 A',
    computedValue: c8,
    expectedValue: 2,
    unit: 'A',
    tolerance: 1e-6,
    displayComputed: `${c8.toFixed(2)} A`,
  });

  const c9 = calcBoylePressure(1, 2, 1);
  cases.push({
    id: 9,
    topic: 'Khí lí tưởng',
    title: 'Quá trình đẳng nhiệt (giảm thể tích 1/2)',
    formulaLatex: 'p_1 V_1 = p_2 V_2',
    givenText: 'p₁ = 1 atm; V₂ = V₁ / 2',
    expectedText: '2× áp suất ban đầu',
    computedValue: c9,
    expectedValue: 2,
    unit: '×p₁',
    tolerance: 1e-6,
    displayComputed: `${c9.toFixed(2)} × p₁`,
  });

  const c10 = calcRadioactiveRemainingFraction(3);
  cases.push({
    id: 10,
    topic: 'Vật lí hạt nhân',
    title: 'Số hạt nhân chưa phân rã sau 3 chu kì bán rã',
    formulaLatex: 'N = N_0 \\cdot 2^{-t/T}',
    givenText: 't = 3T',
    expectedText: '1/8 = 0,125 (12,5%)',
    computedValue: c10,
    expectedValue: 0.125,
    unit: 'N₀',
    tolerance: 1e-6,
    displayComputed: `${c10} N₀ (${(c10 * 100).toFixed(1)}%)`,
  });

  return cases.map((c) => ({
    ...c,
    passed: Math.abs(c.computedValue - c.expectedValue) <= c.tolerance,
  }));
}
