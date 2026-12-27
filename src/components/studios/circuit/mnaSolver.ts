import {
  CircuitDiagnostic,
  CircuitElement,
  CircuitModelMode,
  CircuitSolveResult,
  nodeKey,
  RCTransientInfo,
} from './types';

class UnionFind {
  private parent = new Map<string, string>();

  add(x: string): void {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  find(x: string): string {
    this.add(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (this.parent.get(cur) !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

interface LinearSolveOutput {
  ok: boolean;
  singular: boolean;
  x: number[];
}

function solveLinearSystem(AInput: number[][], bInput: number[]): LinearSolveOutput {
  const n = bInput.length;
  if (n === 0) return { ok: true, singular: false, x: [] };

  const A = AInput.map((row) => row.slice());
  const b = bInput.slice();

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(A[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) {
      return { ok: false, singular: true, x: [] };
    }
    if (pivotRow !== col) {
      const tmpRow = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmpRow;
      const tmpB = b[col];
      b[col] = b[pivotRow];
      b[pivotRow] = tmpB;
    }
    const pivot = A[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = A[r][col] / pivot;
      if (factor === 0) continue;
      A[r][col] = 0;
      for (let c = col + 1; c < n; c++) {
        A[r][c] -= factor * A[col][c];
      }
      b[r] -= factor * b[col];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * x[j];
    }
    const diag = A[i][i];
    if (Math.abs(diag) < 1e-12 || !Number.isFinite(sum / diag)) {
      return { ok: false, singular: true, x: [] };
    }
    x[i] = sum / diag;
  }

  if (x.some((v) => !Number.isFinite(v))) {
    return { ok: false, singular: true, x: [] };
  }

  return { ok: true, singular: false, x };
}

/**
 * Tìm dòng điện chạy qua các dây dẫn và khóa K đóng (R = 0 Ω) bằng cách
 * giải cân bằng dòng Kirchhoff (KCL) trên cây khung của từng siêu nút đẳng thế.
 * Phương pháp này giữ nguyên R = 0 Ω tuyệt đối mà không cần chèn điện trở giả 0,01 Ω!
 */
function distributeZeroOhmBranchCurrents(
  zeroBranches: CircuitElement[],
  externalNetInjection: Map<string, number>,
  outCurrents: Record<string, number>
): void {
  if (zeroBranches.length === 0) return;

  // Nhóm các nhánh R=0 thành từng thành phần liên thông (siêu nút)
  const adj = new Map<string, { el: CircuitElement; to: string; dir: 1 | -1 }[]>();
  const allNodes = new Set<string>();

  for (const el of zeroBranches) {
    const k1 = nodeKey(el.x1, el.y1);
    const k2 = nodeKey(el.x2, el.y2);
    allNodes.add(k1);
    allNodes.add(k2);
    if (!adj.has(k1)) adj.set(k1, []);
    if (!adj.has(k2)) adj.set(k2, []);
    adj.get(k1)!.push({ el, to: k2, dir: 1 });
    adj.get(k2)!.push({ el, to: k1, dir: -1 });
    outCurrents[el.id] = 0;
  }

  const visited = new Set<string>();

  const dfs = (u: string): number => {
    visited.add(u);
    // Dòng thuần đi VÀO nút u từ các linh kiện khác (R>0, nguồn, ampe kế)
    let netOutflow = externalNetInjection.get(u) ?? 0;
    const neighbors = adj.get(u) ?? [];
    for (const edge of neighbors) {
      if (!visited.has(edge.to)) {
        const subOutflow = dfs(edge.to);
        // Nếu nút con có dòng rò đi vào từ ngoài (>0), dòng phải chạy từ u -> edge.to bằng -subOutflow
        const flowFromUToChild = -subOutflow;
        outCurrents[edge.el.id] = edge.dir * flowFromUToChild;
        netOutflow += flowFromUToChild;
      }
    }
    return netOutflow;
  };

  for (const start of allNodes) {
    if (!visited.has(start)) {
      dfs(start);
    }
  }
}

/**
 * Kiểm tra xem Vôn kế có bị mắc nối tiếp sai mục đích (cản đường đi duy nhất của dòng điện) hay không.
 */
function detectVoltmeterInSeries(elements: CircuitElement[]): string[] {
  const voltmeters = elements.filter((e) => e.type === 'voltmeter');
  if (voltmeters.length === 0) return [];
  const batteries = elements.filter((e) => e.type === 'battery');
  if (batteries.length === 0) return [];

  const buildAdj = (includeVoltmeters: boolean) => {
    const adj = new Map<string, string[]>();
    const add = (a: string, b: string) => {
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push(b);
      adj.get(b)!.push(a);
    };
    for (const el of elements) {
      if (el.type === 'battery') continue;
      if (el.type === 'switch' && el.value <= 0) continue;
      if (el.type === 'capacitor') continue;
      if (el.type === 'voltmeter' && !includeVoltmeters) continue;
      add(nodeKey(el.x1, el.y1), nodeKey(el.x2, el.y2));
    }
    return adj;
  };

  const canReach = (adj: Map<string, string[]>, start: string, target: string): boolean => {
    if (start === target) return true;
    const seen = new Set<string>([start]);
    const q = [start];
    while (q.length > 0) {
      const u = q.shift()!;
      for (const v of adj.get(u) ?? []) {
        if (v === target) return true;
        if (!seen.has(v)) {
          seen.add(v);
          q.push(v);
        }
      }
    }
    return false;
  };

  const adjWithoutV = buildAdj(false);
  const adjWithV = buildAdj(true);
  const badIds: string[] = [];

  for (const bat of batteries) {
    const s = nodeKey(bat.x1, bat.y1);
    const t = nodeKey(bat.x2, bat.y2);
    if (!canReach(adjWithoutV, s, t) && canReach(adjWithV, s, t)) {
      badIds.push(...voltmeters.map((v) => v.id));
      break;
    }
  }
  return Array.from(new Set(badIds));
}

function emptyResult(modelMode: CircuitModelMode, diagnostics: CircuitDiagnostic[]): CircuitSolveResult {
  return {
    canSolve: false,
    modelMode,
    nodeVoltages: {},
    branchCurrents: {},
    elementVoltages: {},
    elementPowers: {},
    effectiveResistances: {},
    totalCurrent: null,
    sourceVoltage: null,
    rEquivalent: null,
    totalPower: null,
    loadPower: null,
    internalLossPower: null,
    terminalVoltage: null,
    isShortCircuit: diagnostics.some((d) => d.code === 'short_circuit' || d.code === 'ammeter_across_source'),
    isOpenCircuit: diagnostics.some((d) => d.code === 'open_circuit'),
    diagnostics,
    rcInfo: null,
  };
}

/**
 * Bộ giải mạch điện một chiều MNA (Modified Nodal Analysis) chính xác:
 * - Chế độ Lí tưởng (mặc định):
 *     * Dây dẫn, khóa K đóng: hợp nhất siêu nút đẳng thế (R = 0 Ω tuyệt đối).
 *     * Ampe kế lí tưởng: nhánh nguồn áp 0 V trong MNA (R_A = 0 Ω tuyệt đối).
 *     * Vôn kế lí tưởng: nhánh hở (I_V = 0 A).
 *     * Khóa K mở: nhánh hở (I = 0 A).
 *     * Nguồn điện lí tưởng: E, r = 0 Ω.
 * - Chế độ Thực tế:
 *     * Nguồn điện có điện trở trong r (mặc định 0,5 Ω nếu chưa đặt).
 *     * Ampe kế có R_A (mặc định 0,05 Ω).
 *     * Vôn kế có R_V (mặc định 1 000 000 Ω).
 * - Không bao giờ làm tròn trong quá trình tính trung gian; không trả về NaN/Infinity.
 */
export function solveCircuitMNA(
  elements: CircuitElement[],
  modelMode: CircuitModelMode = 'ideal'
): CircuitSolveResult {
  const diagnostics: CircuitDiagnostic[] = [];

  if (elements.length === 0) {
    return {
      canSolve: true,
      modelMode,
      nodeVoltages: {},
      branchCurrents: {},
      elementVoltages: {},
      elementPowers: {},
      effectiveResistances: {},
      totalCurrent: 0,
      sourceVoltage: null,
      rEquivalent: null,
      totalPower: 0,
      loadPower: 0,
      internalLossPower: 0,
      terminalVoltage: null,
      isShortCircuit: false,
      isOpenCircuit: false,
      diagnostics: [],
      rcInfo: null,
    };
  }

  // 1. Kiểm tra thông số hợp lệ
  const invalidIds: string[] = [];
  for (const el of elements) {
    if (el.x1 === el.x2 && el.y1 === el.y2) {
      invalidIds.push(el.id);
      diagnostics.push({
        code: 'invalid_value',
        severity: 'warning',
        title: `Linh kiện ${el.name} bị nối trùng hai đầu`,
        detail: 'Hai đầu cực nằm cùng một điểm nút nên không tạo ra nhánh mạch hợp lệ.',
        elementIds: [el.id],
      });
      continue;
    }
    if ((el.type === 'resistor' || el.type === 'bulb') && (!Number.isFinite(el.value) || el.value <= 0)) {
      invalidIds.push(el.id);
      diagnostics.push({
        code: 'invalid_value',
        severity: 'error',
        title: `Điện trở của ${el.name} không hợp lệ`,
        detail: 'Giá trị điện trở phải là số thực dương lớn hơn 0 Ω.',
        elementIds: [el.id],
      });
    } else if (el.type === 'rheostat' && (!Number.isFinite(el.value) || el.value <= 0)) {
      invalidIds.push(el.id);
      diagnostics.push({
        code: 'invalid_value',
        severity: 'error',
        title: `Điện trở cực đại của ${el.name} không hợp lệ`,
        detail: 'Biến trở cần có giá trị R_max > 0 Ω.',
        elementIds: [el.id],
      });
    } else if (el.type === 'capacitor' && (!Number.isFinite(el.value) || el.value <= 0)) {
      invalidIds.push(el.id);
      diagnostics.push({
        code: 'invalid_value',
        severity: 'error',
        title: `Điện dung của ${el.name} không hợp lệ`,
        detail: 'Điện dung C phải lớn hơn 0 µF.',
        elementIds: [el.id],
      });
    } else if (el.type === 'battery' && (!Number.isFinite(el.value) || el.value < 0)) {
      invalidIds.push(el.id);
      diagnostics.push({
        code: 'invalid_value',
        severity: 'error',
        title: `Suất điện động của ${el.name} không hợp lệ`,
        detail: 'Suất điện động E phải là số hữu hạn không âm (V).',
        elementIds: [el.id],
      });
    } else if (el.type === 'battery' && modelMode === 'real' && (el.internalR ?? 0) < 0) {
      invalidIds.push(el.id);
      diagnostics.push({
        code: 'invalid_value',
        severity: 'error',
        title: `Điện trở trong của ${el.name} không hợp lệ`,
        detail: 'Điện trở trong r phải ≥ 0 Ω.',
        elementIds: [el.id],
      });
    }
  }

  if (diagnostics.some((d) => d.severity === 'error')) {
    return emptyResult(modelMode, diagnostics);
  }

  const validElements = elements.filter((el) => !(el.x1 === el.x2 && el.y1 === el.y2));
  if (validElements.length === 0) {
    return emptyResult(modelMode, diagnostics);
  }

  // 2. Phát hiện đầu cực lơ lửng (chỉ nối 1 linh kiện)
  const degree = new Map<string, number>();
  for (const el of validElements) {
    const k1 = nodeKey(el.x1, el.y1);
    const k2 = nodeKey(el.x2, el.y2);
    degree.set(k1, (degree.get(k1) ?? 0) + 1);
    degree.set(k2, (degree.get(k2) ?? 0) + 1);
  }
  const danglingEls = validElements.filter((el) => {
    const d1 = degree.get(nodeKey(el.x1, el.y1)) ?? 0;
    const d2 = degree.get(nodeKey(el.x2, el.y2)) ?? 0;
    return d1 < 2 || d2 < 2;
  });
  if (danglingEls.length > 0) {
    diagnostics.push({
      code: 'unconnected_terminal',
      severity: 'warning',
      title: `Có ${danglingEls.length} linh kiện chưa nối kín hai đầu`,
      detail: `Kiểm tra đầu nối của: ${danglingEls.map((e) => e.name).join(', ')}.`,
      elementIds: danglingEls.map((e) => e.id),
    });
  }

  const batteries = validElements.filter((e) => e.type === 'battery');
  const capacitors = validElements.filter((e) => e.type === 'capacitor');

  if (batteries.length === 0 && capacitors.length === 0) {
    diagnostics.push({
      code: 'no_source',
      severity: 'info',
      title: 'Mạch chưa có nguồn điện',
      detail: 'Hãy thêm Nguồn điện một chiều (V) để cấp hiệu điện thế cho mạch.',
      elementIds: [],
    });
  }

  // 3. Hợp nhất các siêu nút đẳng thế (dây dẫn và khóa K đóng — R = 0 Ω tuyệt đối)
  const uf = new UnionFind();
  const rawNodes = new Set<string>();
  const zeroBranches: CircuitElement[] = [];

  for (const el of validElements) {
    const k1 = nodeKey(el.x1, el.y1);
    const k2 = nodeKey(el.x2, el.y2);
    rawNodes.add(k1);
    rawNodes.add(k2);
    uf.add(k1);
    uf.add(k2);

    if (el.type === 'wire' || (el.type === 'switch' && el.value > 0)) {
      zeroBranches.push(el);
      uf.union(k1, k2);
    }
  }

  // Kiểm tra riêng ngắn mạch do dây / ampe kế nối trực tiếp hai cực nguồn
  const ufWithAmmeters = new UnionFind();
  rawNodes.forEach((n) => ufWithAmmeters.add(n));
  zeroBranches.forEach((el) => ufWithAmmeters.union(nodeKey(el.x1, el.y1), nodeKey(el.x2, el.y2)));
  validElements
    .filter((el) => el.type === 'ammeter' && (modelMode === 'ideal' || (el.internalR ?? 0.05) === 0))
    .forEach((el) => ufWithAmmeters.union(nodeKey(el.x1, el.y1), nodeKey(el.x2, el.y2)));

  for (const bat of batteries) {
    const r1 = uf.find(nodeKey(bat.x1, bat.y1));
    const r2 = uf.find(nodeKey(bat.x2, bat.y2));
    const hasIdealR = modelMode === 'ideal' || (bat.internalR ?? 0.5) <= 0;
    if (r1 === r2 && bat.value > 0) {
      if (hasIdealR) {
        diagnostics.push({
          code: 'short_circuit',
          severity: 'error',
          title: `Đoản mạch trực tiếp hai cực ${bat.name}`,
          detail: 'Dây dẫn hoặc khóa K đóng nối thẳng cực (+) và cực (−) của nguồn lí tưởng không qua điện trở.',
          elementIds: [bat.id],
        });
        return emptyResult(modelMode, diagnostics);
      }
      const rInt = Math.max(0, bat.internalR ?? 0.5);
      const iShort = bat.value / rInt;
      diagnostics.push({
        code: 'short_circuit',
        severity: 'error',
        title: `Đoản mạch nguồn thực tế ${bat.name}`,
        detail: `Hai cực nối tắt trực tiếp qua dây 0 Ω. Dòng đoản mạch giới hạn bởi điện trở trong r: I_ngắn = E/r = ${iShort.toFixed(2)} A.`,
        elementIds: [bat.id],
      });
      return emptyResult(modelMode, diagnostics);
    }

    const r1a = ufWithAmmeters.find(nodeKey(bat.x1, bat.y1));
    const r2a = ufWithAmmeters.find(nodeKey(bat.x2, bat.y2));
    if (r1a === r2a && r1 !== r2 && hasIdealR && bat.value > 0) {
      const ammeterIds = validElements.filter((e) => e.type === 'ammeter').map((e) => e.id);
      diagnostics.push({
        code: 'ammeter_across_source',
        severity: 'error',
        title: `Ampe kế mắc trực tiếp vào hai cực ${bat.name}`,
        detail: 'Ampe kế lí tưởng có điện trở 0 Ω; mắc song song trực tiếp với nguồn gây đoản mạch cực lớn. Hãy mắc nối tiếp với phụ tải.',
        elementIds: [bat.id, ...ammeterIds],
      });
      return emptyResult(modelMode, diagnostics);
    }
  }

  // 4. Phân chia siêu nút thành các thành phần liên thông theo phần tử mang dòng (loại trừ vôn kế lí tưởng và tụ điện DC tĩnh)
  const conductiveAdj = new Map<string, Set<string>>();
  const addAdj = (a: string, b: string) => {
    if (!conductiveAdj.has(a)) conductiveAdj.set(a, new Set());
    if (!conductiveAdj.has(b)) conductiveAdj.set(b, new Set());
    conductiveAdj.get(a)!.add(b);
    conductiveAdj.get(b)!.add(a);
  };

  const effectiveResistances: Record<string, number> = {};
  interface ResistorStamp {
    el: CircuitElement;
    r1: string;
    r2: string;
    R: number;
  }
  interface VSourceStamp {
    el: CircuitElement;
    kind: 'battery' | 'ammeter';
    /** cực âm / n1 */
    rNeg: string;
    /** cực dương / n2 */
    rPos: string;
    voltage: number;
    seriesR: number;
  }

  const resistors: ResistorStamp[] = [];
  const vsources: VSourceStamp[] = [];

  for (const el of validElements) {
    const r1 = uf.find(nodeKey(el.x1, el.y1));
    const r2 = uf.find(nodeKey(el.x2, el.y2));

    if (el.type === 'resistor' || el.type === 'bulb') {
      effectiveResistances[el.id] = el.value;
      if (r1 !== r2) {
        resistors.push({ el, r1, r2, R: el.value });
        addAdj(r1, r2);
      }
    } else if (el.type === 'rheostat') {
      const pos = Math.max(0, Math.min(1, el.wiperPos ?? 0.5));
      const rEff = el.value * pos;
      effectiveResistances[el.id] = rEff;
      if (r1 !== r2) {
        if (rEff <= 1e-12) {
          // Biến trở chỉnh về 0 Ω -> coi như nhánh 0 Ω trong MNA (nguồn áp 0 V)
          vsources.push({ el, kind: 'ammeter', rNeg: r1, rPos: r2, voltage: 0, seriesR: 0 });
        } else {
          resistors.push({ el, r1, r2, R: rEff });
        }
        addAdj(r1, r2);
      }
    } else if (el.type === 'ammeter') {
      if (modelMode === 'real') {
        const ra = Math.max(0, el.internalR ?? 0.05);
        effectiveResistances[el.id] = ra;
        if (r1 !== r2) {
          if (ra === 0) {
            vsources.push({ el, kind: 'ammeter', rNeg: r1, rPos: r2, voltage: 0, seriesR: 0 });
          } else {
            resistors.push({ el, r1, r2, R: ra });
          }
          addAdj(r1, r2);
        }
      } else {
        effectiveResistances[el.id] = 0;
        if (r1 !== r2) {
          vsources.push({ el, kind: 'ammeter', rNeg: r1, rPos: r2, voltage: 0, seriesR: 0 });
          addAdj(r1, r2);
        }
      }
    } else if (el.type === 'voltmeter') {
      if (modelMode === 'real') {
        const rv = Math.max(1, el.internalR ?? 1_000_000);
        effectiveResistances[el.id] = rv;
        if (r1 !== r2) {
          resistors.push({ el, r1, r2, R: rv });
          addAdj(r1, r2);
        }
      } else {
        effectiveResistances[el.id] = Infinity;
      }
    } else if (el.type === 'battery') {
      const rInt = modelMode === 'real' ? Math.max(0, el.internalR ?? 0.5) : 0;
      effectiveResistances[el.id] = rInt;
      if (r1 !== r2) {
        vsources.push({ el, kind: 'battery', rNeg: r1, rPos: r2, voltage: el.value, seriesR: rInt });
        addAdj(r1, r2);
      }
    }
  }

  // Xây dựng các thành phần liên thông của siêu nút
  const allSuperNodes = new Set<string>();
  rawNodes.forEach((n) => allSuperNodes.add(uf.find(n)));

  const nodeVoltagesBySuper = new Map<string, number>();
  const branchCurrents: Record<string, number> = {};
  const externalInjection = new Map<string, number>(); // tổng dòng ĐI RA khỏi mỗi rawNode vào các phần tử không phải wire/switch

  const addRawInjection = (raw: string, outCurrent: number) => {
    externalInjection.set(raw, (externalInjection.get(raw) ?? 0) + outCurrent);
  };

  const visitedSuper = new Set<string>();

  for (const startSuper of allSuperNodes) {
    if (visitedSuper.has(startSuper)) continue;
    // BFS lấy thành phần liên thông
    const compNodes: string[] = [];
    const q = [startSuper];
    visitedSuper.add(startSuper);
    while (q.length > 0) {
      const u = q.shift()!;
      compNodes.push(u);
      const nb = conductiveAdj.get(u);
      if (nb) {
        nb.forEach((v) => {
          if (!visitedSuper.has(v)) {
            visitedSuper.add(v);
            q.push(v);
          }
        });
      }
    }

    const compSet = new Set(compNodes);
    const compResistors = resistors.filter((r) => compSet.has(r.r1) && compSet.has(r.r2));
    const compVSources = vsources.filter((v) => compSet.has(v.rNeg) && compSet.has(v.rPos));

    // Nếu không có nguồn áp trong thành phần liên thông này -> toàn bộ điện thế = 0 V, dòng = 0 A
    if (!compVSources.some((v) => v.kind === 'battery' && v.voltage !== 0)) {
      compNodes.forEach((sn) => nodeVoltagesBySuper.set(sn, 0));
      compResistors.forEach((r) => {
        branchCurrents[r.el.id] = 0;
      });
      compVSources.forEach((v) => {
        branchCurrents[v.el.id] = 0;
      });
      continue;
    }

    // Chọn cực âm nguồn đầu tiên làm mốc điện thế 0 V
    const refBattery = compVSources.find((v) => v.kind === 'battery')!;
    const groundSuper = refBattery.rNeg;

    const unknownNodes = compNodes.filter((n) => n !== groundSuper);
    const nodeIdx = new Map<string, number>();
    unknownNodes.forEach((n, idx) => nodeIdx.set(n, idx));

    const nCount = unknownNodes.length;
    const mCount = compVSources.length;
    const size = nCount + mCount;

    const A: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const z: number[] = new Array<number>(size).fill(0);

    // Đóng dấu các điện trở G = 1/R
    for (const r of compResistors) {
      const g = 1 / r.R;
      const i1 = nodeIdx.get(r.r1);
      const i2 = nodeIdx.get(r.r2);
      if (i1 !== undefined) A[i1][i1] += g;
      if (i2 !== undefined) A[i2][i2] += g;
      if (i1 !== undefined && i2 !== undefined) {
        A[i1][i2] -= g;
        A[i2][i1] -= g;
      }
    }

    // Đóng dấu các nguồn áp (pin lí tưởng, pin có r trong, ampe kế lí tưởng 0V)
    // Quy ước ẩn I_k: dòng điện đi TỪ cực âm (rNeg) -> cực dương (rPos) BÊN TRONG nguồn
    // Phương trình: V(rPos) - V(rNeg) + seriesR * I_k = voltage  (tức U = E - I·r)
    compVSources.forEach((vs, k) => {
      const row = nCount + k;
      const iNeg = nodeIdx.get(vs.rNeg);
      const iPos = nodeIdx.get(vs.rPos);

      if (iPos !== undefined) {
        A[iPos][row] -= 1; // dòng I_k đi vào nút cực dương
        A[row][iPos] += 1;
      }
      if (iNeg !== undefined) {
        A[iNeg][row] += 1; // dòng I_k đi ra khỏi nút cực âm
        A[row][iNeg] -= 1;
      }
      if (vs.seriesR > 0) {
        A[row][row] += vs.seriesR;
      }
      z[row] = vs.voltage;
    });

    const solved = solveLinearSystem(A, z);
    if (!solved.ok) {
      const hasMultipleBatteries = compVSources.filter((v) => v.kind === 'battery').length >= 2;
      diagnostics.push({
        code: hasMultipleBatteries ? 'voltage_source_conflict' : 'singular_matrix',
        severity: 'error',
        title: hasMultipleBatteries
          ? 'Nguồn điện lí tưởng mắc xung đột'
          : 'Không thể giải duy nhất hệ phương trình mạch',
        detail: hasMultipleBatteries
          ? 'Hai hoặc nhiều nguồn lí tưởng (r = 0 Ω) tạo vòng áp mâu thuẫn. Hãy chuyển sang Chế độ Thực tế hoặc thêm điện trở.'
          : 'Phát hiện vòng dây kín gồm các phần tử lí tưởng 0 Ω (hoặc ma trận suy biến). Hãy kiểm tra lại ampe kế và dây nối.',
        elementIds: compVSources.map((v) => v.el.id),
      });
      return emptyResult(modelMode, diagnostics);
    }

    nodeVoltagesBySuper.set(groundSuper, 0);
    unknownNodes.forEach((n, idx) => {
      nodeVoltagesBySuper.set(n, solved.x[idx]);
    });

    // Tính dòng qua điện trở
    for (const r of compResistors) {
      const v1 = nodeVoltagesBySuper.get(r.r1) ?? 0;
      const v2 = nodeVoltagesBySuper.get(r.r2) ?? 0;
      const I = (v1 - v2) / r.R; // từ x1 -> x2
      branchCurrents[r.el.id] = I;
      addRawInjection(nodeKey(r.el.x1, r.el.y1), I);
      addRawInjection(nodeKey(r.el.x2, r.el.y2), -I);
    }

    // Tính dòng qua nguồn áp / ampe kế lí tưởng
    compVSources.forEach((vs, k) => {
      const iSource = solved.x[nCount + k]; // từ rNeg -> rPos
      if (vs.kind === 'battery') {
        // Quy ước: dòng I_battery dương khi dòng đi ra từ cực dương (x2,y2) vào mạch ngoài
        branchCurrents[vs.el.id] = iSource;
        addRawInjection(nodeKey(vs.el.x1, vs.el.y1), iSource); // đi vào nguồn tại cực âm
        addRawInjection(nodeKey(vs.el.x2, vs.el.y2), -iSource); // đi ra từ cực dương
      } else {
        // Ampe kế hoặc biến trở 0 Ω: lưu dòng theo chiều x1 -> x2 (nghĩa là -iSource nếu đi từ rPos -> rNeg)
        branchCurrents[vs.el.id] = iSource;
        addRawInjection(nodeKey(vs.el.x1, vs.el.y1), iSource);
        addRawInjection(nodeKey(vs.el.x2, vs.el.y2), -iSource);
      }
    });
  }

  // Ánh xạ điện thế ngược về từng tọa độ lưới
  const nodeVoltages: Record<string, number> = {};
  rawNodes.forEach((raw) => {
    nodeVoltages[raw] = nodeVoltagesBySuper.get(uf.find(raw)) ?? 0;
  });

  // Kiểm tra các phần tử chưa được gán dòng (như ampe kế bị nối tắt hai đầu cùng siêu nút)
  for (const el of validElements) {
    if (el.type === 'voltmeter' && modelMode === 'ideal') {
      branchCurrents[el.id] = 0;
    } else if (el.type === 'switch' && el.value <= 0) {
      branchCurrents[el.id] = 0;
    } else if (el.type === 'capacitor') {
      branchCurrents[el.id] = 0;
    } else if (branchCurrents[el.id] === undefined) {
      branchCurrents[el.id] = 0;
    }
  }

  // Giải dòng điện chính xác trên từng dây dẫn & khóa K đóng (KCL trên cây khung)
  distributeZeroOhmBranchCurrents(zeroBranches, externalInjection, branchCurrents);

  // Tính hiệu điện thế & công suất từng linh kiện
  const elementVoltages: Record<string, number> = {};
  const elementPowers: Record<string, number> = {};
  let loadPower = 0;
  let internalLossPower = 0;
  let isShortCircuit = false;

  for (const el of validElements) {
    const v1 = nodeVoltages[nodeKey(el.x1, el.y1)] ?? 0;
    const v2 = nodeVoltages[nodeKey(el.x2, el.y2)] ?? 0;
    const uAbs = Math.abs(v2 - v1);
    const iVal = branchCurrents[el.id] ?? 0;
    elementVoltages[el.id] = uAbs;

    if (el.type === 'battery') {
      const pTotal = Math.abs(el.value * iVal);
      elementPowers[el.id] = pTotal;
      if (modelMode === 'real') {
        const rInt = Math.max(0, el.internalR ?? 0.5);
        internalLossPower += iVal * iVal * rInt;
      }
      if (Math.abs(iVal) > 50) {
        isShortCircuit = true;
      }
    } else if (el.type === 'resistor' || el.type === 'bulb' || el.type === 'rheostat') {
      const p = uAbs * Math.abs(iVal);
      elementPowers[el.id] = p;
      loadPower += p;
    } else if (el.type === 'ammeter' && modelMode === 'real') {
      const p = uAbs * Math.abs(iVal);
      elementPowers[el.id] = p;
      loadPower += p;
    } else {
      elementPowers[el.id] = 0;
    }
  }

  const primaryBat = batteries[0] ?? null;
  const totalCurrent = primaryBat ? Math.abs(branchCurrents[primaryBat.id] ?? 0) : 0;
  const sourceVoltage = primaryBat ? primaryBat.value : null;
  const terminalVoltage = primaryBat ? elementVoltages[primaryBat.id] ?? sourceVoltage : null;
  const totalPower =
    primaryBat && sourceVoltage !== null ? sourceVoltage * totalCurrent : loadPower;
  const rEquivalent =
    primaryBat && totalCurrent > 1e-9 && terminalVoltage !== null
      ? terminalVoltage / totalCurrent
      : null;

  const isOpenCircuit =
    batteries.length > 0 && capacitors.length === 0 && totalCurrent < 1e-9 && !isShortCircuit;

  // Chẩn đoán bổ sung
  if (isShortCircuit && primaryBat) {
    diagnostics.push({
      code: 'short_circuit',
      severity: 'error',
      title: `Dòng điện quá lớn qua ${primaryBat.name} (ngắn mạch)`,
      detail: `Cường độ dòng điện đạt ${totalCurrent.toFixed(1)} A do điện trở mạch ngoài quá nhỏ. Hãy tăng điện trở hoặc ngắt khóa K.`,
      elementIds: [primaryBat.id],
    });
  }

  const vSeriesIds = detectVoltmeterInSeries(validElements);
  if (vSeriesIds.length > 0) {
    diagnostics.push({
      code: 'voltmeter_in_series',
      severity: 'warning',
      title: 'Vôn kế đang mắc nối tiếp trong mạch',
      detail: 'Vôn kế lí tưởng có điện trở vô cùng lớn nên cản dòng điện. Hãy mắc vôn kế song song với hai đầu dụng cụ cần đo.',
      elementIds: vSeriesIds,
    });
  }

  if (isOpenCircuit && vSeriesIds.length === 0) {
    const openSwitches = validElements.filter((e) => e.type === 'switch' && e.value <= 0);
    diagnostics.push({
      code: 'open_circuit',
      severity: 'info',
      title: openSwitches.length > 0 ? 'Mạch đang hở do khóa K mở' : 'Mạch đang hở (dòng điện bằng 0 A)',
      detail:
        openSwitches.length > 0
          ? `Nhấn vào ${openSwitches.map((s) => s.name).join(', ')} để đóng mạch và quan sát dòng điện.`
          : 'Chưa có đường dẫn kín từ cực (+) về cực (−) của nguồn điện.',
      elementIds: openSwitches.map((s) => s.id),
    });
  }

  // 5. Tính toán thông số tương đương Thevenin cho mạch RC (nếu có đúng 1 tụ điện)
  let rcInfo: RCTransientInfo | null = null;
  if (capacitors.length > 0) {
    rcInfo = computeRCThevenin(validElements, capacitors[0], modelMode);
    diagnostics.push({
      code: 'capacitor_transient',
      severity: 'info',
      title: 'Mạch có tụ điện — Chế độ nạp/phóng theo thời gian',
      detail:
        rcInfo && rcInfo.isConnected
          ? `Hằng số thời gian τ = R·C = ${rcInfo.tau.toFixed(3)} s. Dùng thanh điều khiển Nạp / Phóng điện để quan sát u_C(t) và i_C(t).`
          : 'Tụ đang ở nhánh hở nên giữ nguyên điện tích (i_C = 0).',
      elementIds: [capacitors[0].id],
    });
  }

  return {
    canSolve: true,
    modelMode,
    nodeVoltages,
    branchCurrents,
    elementVoltages,
    elementPowers,
    effectiveResistances,
    totalCurrent,
    sourceVoltage,
    rEquivalent,
    totalPower,
    loadPower,
    internalLossPower,
    terminalVoltage,
    isShortCircuit,
    isOpenCircuit,
    diagnostics,
    rcInfo,
  };
}

/**
 * Tìm mạch tương đương Thevenin (V_th, R_th) nhìn từ hai đầu tụ điện C
 * bằng phương pháp 2 lần giải MNA thực sự:
 * - Lần 1 (hở tụ): V_th = V(n1) - V(n2)
 * - Lần 2 (ngắn mạch tụ bằng ampe kế 0 V): I_sc → R_th = |V_th / I_sc|
 *   (hoặc nếu V_th = 0 trong mạch phóng điện, đặt nguồn thử 1 V để đo R_discharge!)
 */
function computeRCThevenin(
  elements: CircuitElement[],
  cap: CircuitElement,
  modelMode: CircuitModelMode
): RCTransientInfo | null {
  const capacitanceF = Math.max(1e-12, cap.value * 1e-6);
  const withoutCap = elements.filter((e) => e.id !== cap.id);

  // Lần 1: hở hai đầu tụ để lấy V_th
  const ocRes = solveCircuitMNA(withoutCap, modelMode);
  const v1 = ocRes.nodeVoltages[nodeKey(cap.x1, cap.y1)] ?? 0;
  const v2 = ocRes.nodeVoltages[nodeKey(cap.x2, cap.y2)] ?? 0;
  const vTh = v2 - v1; // hiệu điện thế khi cực x2 dương hơn x1

  // Lần 2: chèn nguồn thử 1 V (tắt mọi nguồn pin thành dây ngắn mạch / r trong) để đo chính xác R_th
  const passiveElements: CircuitElement[] = withoutCap.map((el) => {
    if (el.type === 'battery') {
      if (modelMode === 'real' && (el.internalR ?? 0.5) > 0) {
        return { ...el, type: 'resistor', value: el.internalR ?? 0.5 };
      }
      return { ...el, type: 'wire', value: 0 };
    }
    return el;
  });

  const testSource: CircuitElement = {
    id: '__rc_test_src__',
    type: 'battery',
    x1: cap.x1,
    y1: cap.x2 === cap.x1 && cap.y2 === cap.y1 ? cap.y1 + 1 : cap.y1,
    x2: cap.x2,
    y2: cap.y2,
    value: 1,
    internalR: 0,
    name: 'V_test',
  };

  // Kiểm tra nhanh xem có đường nối điện kín giữa 2 đầu tụ hay không
  const adj = new Map<string, string[]>();
  for (const el of passiveElements) {
    if (el.type === 'switch' && el.value <= 0) continue;
    if (el.type === 'voltmeter' && modelMode === 'ideal') continue;
    const a = nodeKey(el.x1, el.y1);
    const b = nodeKey(el.x2, el.y2);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }
  const s = nodeKey(cap.x1, cap.y1);
  const t = nodeKey(cap.x2, cap.y2);
  let connected = false;
  const seen = new Set<string>([s]);
  const q = [s];
  while (q.length > 0) {
    const u = q.shift()!;
    if (u === t) {
      connected = true;
      break;
    }
    for (const v of adj.get(u) ?? []) {
      if (!seen.has(v)) {
        seen.add(v);
        q.push(v);
      }
    }
  }

  if (!connected) {
    return {
      capacitorId: cap.id,
      capacitanceF,
      vThevenin: 0,
      rThevenin: Infinity,
      tau: Infinity,
      isConnected: false,
      mode: 'holding',
    };
  }

  const testRes = solveCircuitMNA([...passiveElements, testSource], 'ideal');
  const iTest = Math.abs(testRes.branchCurrents[testSource.id] ?? 0);
  if (!testRes.canSolve || iTest < 1e-12) {
    return {
      capacitorId: cap.id,
      capacitanceF,
      vThevenin: Math.abs(vTh),
      rThevenin: Infinity,
      tau: Infinity,
      isConnected: false,
      mode: 'holding',
    };
  }

  const rTh = 1 / iTest;
  const tau = rTh * capacitanceF;
  const mode: RCTransientInfo['mode'] =
    Math.abs(vTh) > 1e-6 ? 'charging' : 'discharging';

  return {
    capacitorId: cap.id,
    capacitanceF,
    vThevenin: Math.abs(vTh),
    rThevenin: rTh,
    tau,
    isConnected: true,
    mode,
  };
}

/**
 * Đánh giá chính xác nghiệm giải tích mạch RC tại thời điểm t:
 *   u_C(t) = V_target + (u0 - V_target) · exp(-t / τ)
 *   i_C(t) = ((V_target - u0) / R_th) · exp(-t / τ)
 */
export function evalRCState(
  rc: RCTransientInfo,
  u0: number,
  tSec: number
): { uC: number; iC: number; qMicroC: number; energyMicroJ: number } {
  if (!rc.isConnected || !Number.isFinite(rc.tau) || rc.tau <= 0) {
    const qMicroC = rc.capacitanceF * 1e6 * u0;
    return {
      uC: u0,
      iC: 0,
      qMicroC,
      energyMicroJ: 0.5 * rc.capacitanceF * u0 * u0 * 1e6,
    };
  }
  const factor = Math.exp(-Math.max(0, tSec) / rc.tau);
  const uC = rc.vThevenin + (u0 - rc.vThevenin) * factor;
  const iC = ((rc.vThevenin - u0) / rc.rThevenin) * factor;
  const qMicroC = rc.capacitanceF * 1e6 * uC;
  const energyMicroJ = 0.5 * rc.capacitanceF * uC * uC * 1e6;
  return { uC, iC, qMicroC, energyMicroJ };
}
