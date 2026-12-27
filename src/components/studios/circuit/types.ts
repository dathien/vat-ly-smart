export type CompType =
  | 'battery'
  | 'resistor'
  | 'bulb'
  | 'switch'
  | 'ammeter'
  | 'voltmeter'
  | 'rheostat'
  | 'capacitor'
  | 'wire';

export type CircuitModelMode = 'ideal' | 'real';

export interface CircuitElement {
  id: string;
  type: CompType;
  /** Tọa độ nút 1 theo đơn vị ô lưới (integer grid coordinates) */
  x1: number;
  y1: number;
  /** Tọa độ nút 2 theo đơn vị ô lưới (integer grid coordinates) */
  x2: number;
  y2: number;
  /**
   * Giá trị chính (SI hoặc µF với tụ):
   * - battery: suất điện động E (V)
   * - resistor / bulb: điện trở R (Ω)
   * - rheostat: điện trở cực đại R_max (Ω)
   * - switch: 1 = đóng, 0 = mở
   * - capacitor: điện dung C (µF)
   * - ammeter / voltmeter / wire: 0
   */
  value: number;
  /** Tỉ lệ con chạy biến trở 0..1 (điện trở thực = value * wiperPos) */
  wiperPos?: number;
  /**
   * Điện trở phụ trong chế độ mạch thực tế (Ω):
   * - battery: điện trở trong r (Ω)
   * - ammeter: điện trở R_A (Ω)
   * - voltmeter: điện trở R_V (Ω)
   */
  internalR?: number;
  /** Công suất định mức của bóng đèn P_dm (W) để quy chiếu độ sáng minh họa */
  ratedPower?: number;
  /** Tên ký hiệu ngắn (VD: E, R₁, Đ₁, K, A, V, C, R_b) */
  name: string;
}

export interface CircuitDiagnostic {
  code:
    | 'invalid_value'
    | 'short_circuit'
    | 'ammeter_across_source'
    | 'voltage_source_conflict'
    | 'singular_matrix'
    | 'voltmeter_in_series'
    | 'open_circuit'
    | 'unconnected_terminal'
    | 'capacitor_transient'
    | 'no_source';
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  elementIds: string[];
}

export interface RCTransientInfo {
  capacitorId: string;
  capacitanceF: number;
  /** Điện thế tương đương Thevenin (V) khi khóa/mạch ở trạng thái hiện tại */
  vThevenin: number;
  /** Điện trở tương đương Thevenin (Ω) nhìn từ hai đầu tụ */
  rThevenin: number;
  /** Hằng số thời gian τ = R_th · C (giây) */
  tau: number;
  /** true nếu tụ đang nối kín mạch để nạp hoặc phóng điện */
  isConnected: boolean;
  /** 'charging' nếu hướng về nguồn ≠ 0, 'discharging' nếu R kín không nguồn, 'holding' nếu hở mạch */
  mode: 'charging' | 'discharging' | 'holding';
}

export interface CircuitSolveResult {
  canSolve: boolean;
  modelMode: CircuitModelMode;
  /** Điện thế tại từng điểm lưới "x,y" (V) */
  nodeVoltages: Record<string, number>;
  /** Cường độ dòng điện chạy qua từng phần tử từ (x1,y1) -> (x2,y2) (A) */
  branchCurrents: Record<string, number>;
  /** Hiệu điện thế tuyệt đối |V1 - V2| giữa hai đầu phần tử (V) */
  elementVoltages: Record<string, number>;
  /** Công suất tiêu thụ hoặc phát (W) */
  elementPowers: Record<string, number>;
  /** Điện trở hiệu dụng (Ω) của điện trở / bóng đèn / biến trở */
  effectiveResistances: Record<string, number>;
  /** Tổng cường độ dòng điện qua nguồn chính (A) */
  totalCurrent: number | null;
  /** Suất điện động nguồn chính (V) */
  sourceVoltage: number | null;
  /** Điện trở tương đương mạch ngoài (Ω) nếu mạch có 1 nguồn chính và tính được */
  rEquivalent: number | null;
  /** Công suất toàn mạch E·I (W) */
  totalPower: number | null;
  /** Công suất tiêu thụ trên mạch ngoài (W) */
  loadPower: number | null;
  /** Công suất hao phí bên trong nguồn I²·r (W) */
  internalLossPower: number | null;
  /** Điện thế cực nguồn mạch ngoài U_AB (V) */
  terminalVoltage: number | null;
  isShortCircuit: boolean;
  isOpenCircuit: boolean;
  diagnostics: CircuitDiagnostic[];
  /** Thông tin mô phỏng nạp/phóng tụ phụ thuộc thời gian nếu mạch có 1 tụ điện */
  rcInfo: RCTransientInfo | null;
}

export interface OverlayFlags {
  name: boolean;
  value: boolean;
  current: boolean;
  voltage: boolean;
  nodePotential: boolean;
  currentDir: boolean;
  power: boolean;
}

export interface MeasurementTrial {
  id: string;
  index: number;
  label: string;
  voltageV: number;
  currentA: number;
  rEqOhm: number | null;
  powerW: number;
  note: string;
  recordedAt: string;
}

export interface SavedCircuitRecord {
  id: string;
  name: string;
  updatedAt: string;
  modelMode: CircuitModelMode;
  elements: CircuitElement[];
  note?: string;
}

export interface CircuitPreset {
  id: string;
  name: string;
  shortName: string;
  category: 'co-ban' | 'noi-tiep-song-song' | 'do-luong' | 'bien-tro-nguon' | 'tu-dien';
  grade: 11 | 12 | 'Mở rộng';
  knowledgeType: 'chinh-khoa' | 'mo-rong';
  modelMode: CircuitModelMode;
  description: string;
  objective: string;
  tools: string[];
  procedure: string[];
  formulas: { label: string; latex: string }[];
  questions: string[];
  conclusion: string;
  elements: CircuitElement[];
  /** Chỉ dẫn xác thực kết quả mẫu chuẩn (nếu có) */
  expectedNote?: string;
}

export const GRID_COLS = 10;
export const GRID_ROWS = 6;
export const GRID_STEP = 88;
export const BOARD_PAD_X = 72;
export const BOARD_PAD_Y = 64;

export function nodeKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function gridToPixel(gx: number, gy: number): { x: number; y: number } {
  return {
    x: BOARD_PAD_X + gx * GRID_STEP,
    y: BOARD_PAD_Y + gy * GRID_STEP,
  };
}

export function pixelToGrid(px: number, py: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(GRID_COLS, Math.round((px - BOARD_PAD_X) / GRID_STEP))),
    y: Math.max(0, Math.min(GRID_ROWS, Math.round((py - BOARD_PAD_Y) / GRID_STEP))),
  };
}

export function getEffectiveResistance(el: CircuitElement, modelMode: CircuitModelMode): number | null {
  if (el.type === 'resistor' || el.type === 'bulb') {
    return Number.isFinite(el.value) && el.value > 0 ? el.value : null;
  }
  if (el.type === 'rheostat') {
    const pos = el.wiperPos ?? 0.5;
    const eff = el.value * Math.max(0, Math.min(1, pos));
    return Number.isFinite(eff) && eff >= 0 ? eff : null;
  }
  if (el.type === 'battery') {
    return modelMode === 'real' ? Math.max(0, el.internalR ?? 0.5) : 0;
  }
  if (el.type === 'ammeter') {
    return modelMode === 'real' ? Math.max(0, el.internalR ?? 0.05) : 0;
  }
  if (el.type === 'voltmeter') {
    return modelMode === 'real' ? Math.max(1, el.internalR ?? 1_000_000) : Infinity;
  }
  if (el.type === 'wire') return 0;
  if (el.type === 'switch') return el.value > 0 ? 0 : Infinity;
  return null;
}

export function formatViNumber(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const cleaned = Math.abs(val) < 1e-10 ? 0 : val;
  return cleaned.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatViFixed(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const cleaned = Math.abs(val) < 1e-10 ? 0 : val;
  return cleaned.toLocaleString('vi-VN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
