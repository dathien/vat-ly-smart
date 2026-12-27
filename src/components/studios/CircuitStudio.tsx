import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Info,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scan,
  Trash2,
  Undo2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { saveOfflinePractice } from '../../services/offlineDb';
import { renderLatexToHtml } from '../../utils/mathUtils';
import {
  exportCircuitExcel,
  exportCircuitPdf,
  exportCircuitPng,
  exportCircuitSvg,
} from './circuit/circuitExports';
import {
  CircuitElementSvg,
  COMP_TYPE_LABELS,
  PALETTE_ITEMS,
  PaletteSymbolIcon,
} from './circuit/CircuitSymbols';
import { evalRCState, solveCircuitMNA } from './circuit/mnaSolver';
import { CIRCUIT_PRESETS } from './circuit/presets';
import {
  BOARD_PAD_X,
  BOARD_PAD_Y,
  CircuitElement,
  CircuitModelMode,
  CircuitPreset,
  CompType,
  formatViFixed,
  formatViNumber,
  GRID_COLS,
  GRID_ROWS,
  GRID_STEP,
  gridToPixel,
  MeasurementTrial,
  nodeKey,
  OverlayFlags,
  pixelToGrid,
  SavedCircuitRecord,
} from './circuit/types';

const SAVED_CIRCUITS_KEY = 'pls2026_saved_circuits_v1';
const BOARD_WIDTH = BOARD_PAD_X * 2 + GRID_COLS * GRID_STEP;
const BOARD_HEIGHT = BOARD_PAD_Y * 2 + GRID_ROWS * GRID_STEP;

const DEFAULT_OVERLAYS: OverlayFlags = {
  name: true,
  value: true,
  current: true,
  voltage: false,
  nodePotential: false,
  currentDir: true,
  power: false,
};

function loadSavedCircuits(): SavedCircuitRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_CIRCUITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedCircuits(list: SavedCircuitRecord[]) {
  try {
    localStorage.setItem(SAVED_CIRCUITS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function cloneElements(els: CircuitElement[]): CircuitElement[] {
  return els.map((e) => ({ ...e }));
}

function makeElementName(type: CompType, existing: CircuitElement[]): string {
  const baseMap: Record<CompType, string> = {
    battery: 'E',
    resistor: 'R',
    bulb: 'Đ',
    switch: 'K',
    ammeter: 'A',
    voltmeter: 'V',
    rheostat: 'Rb',
    capacitor: 'C',
    wire: 'd',
  };
  const base = baseMap[type];
  const count = existing.filter((e) => e.type === type).length + 1;
  if (count === 1 && type !== 'wire') return base;
  return `${base}${count}`;
}

/**
 * Phát hiện hai đoạn dây dẫn cắt nhau về mặt hình học (không chung đầu nút)
 * để vẽ cầu vượt (crossing jump arc) phân biệt rõ dây không nối điện.
 */
function computeWireBridgeOffsets(elements: CircuitElement[]): Record<string, number[]> {
  const wires = elements.filter((e) => e.type === 'wire');
  const bridges: Record<string, number[]> = {};

  for (let i = 0; i < wires.length; i++) {
    for (let j = i + 1; j < wires.length; j++) {
      const a = wires[i];
      const b = wires[j];
      const shareEndpoint =
        (a.x1 === b.x1 && a.y1 === b.y1) ||
        (a.x1 === b.x2 && a.y1 === b.y2) ||
        (a.x2 === b.x1 && a.y2 === b.y1) ||
        (a.x2 === b.x2 && a.y2 === b.y2);
      if (shareEndpoint) continue;

      const x1 = a.x1, y1 = a.y1, x2 = a.x2, y2 = a.y2;
      const x3 = b.x1, y3 = b.y1, x4 = b.x2, y4 = b.y2;
      const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(denom) < 1e-9) continue;

      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
      const u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / denom;

      if (t > 0.05 && t < 0.95 && u > 0.05 && u < 0.95) {
        // Vẽ cầu vượt trên dây ngang (hoặc dây có index lớn hơn)
        const target = Math.abs(x2 - x1) >= Math.abs(y2 - y1) ? a : b;
        const param = target.id === a.id ? t : u;
        if (!bridges[target.id]) bridges[target.id] = [];
        bridges[target.id].push(param);
      }
    }
  }
  return bridges;
}

type DragMode =
  | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
  | {
      kind: 'move';
      id: string;
      startGridX: number;
      startGridY: number;
      origX1: number;
      origY1: number;
      origX2: number;
      origY2: number;
      moved: boolean;
    }
  | { kind: 'endpoint'; id: string; end: 1 | 2; origX: number; origY: number }
  | null;

export const CircuitStudio: React.FC = () => {
  const initialPreset = CIRCUIT_PRESETS[1]; // Hai điện trở mắc nối tiếp (12V, 4Ω, Đ 8Ω)

  const [elements, setElements] = useState<CircuitElement[]>(() => cloneElements(initialPreset.elements));
  const [history, setHistory] = useState<CircuitElement[][]>([cloneElements(initialPreset.elements)]);
  const [historyIdx, setHistoryIdx] = useState(0);

  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [circuitTitle, setCircuitTitle] = useState<string>(initialPreset.name);
  const [modelMode, setModelMode] = useState<CircuitModelMode>(initialPreset.modelMode);

  const [tool, setTool] = useState<CompType>('wire');
  const [newVal, setNewVal] = useState<number>(10);
  const [firstNode, setFirstNode] = useState<{ x: number; y: number } | null>(null);
  const [hoverNode, setHoverNode] = useState<{ x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState<'results' | 'trials' | 'lab'>('results');

  const [overlays, setOverlays] = useState<OverlayFlags>(DEFAULT_OVERLAYS);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<DragMode>(null);

  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [savedCircuits, setSavedCircuits] = useState<SavedCircuitRecord[]>(() => loadSavedCircuits());

  const [isExpanded, setIsExpanded] = useState(false);
  const [trials, setTrials] = useState<MeasurementTrial[]>([]);
  const [conclusion, setConclusion] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // RC transient simulation state (only used when circuit contains capacitor)
  const [rcPlaying, setRcPlaying] = useState(false);
  const [rcTime, setRcTime] = useState(0);
  const [rcU0, setRcU0] = useState(0);
  const rcRafRef = useRef<number | null>(null);
  const rcLastTsRef = useRef<number | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const pushElements = useCallback(
    (next: CircuitElement[]) => {
      setElements(next);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const updated = [...sliced, cloneElements(next)];
        return updated.slice(-50);
      });
      setHistoryIdx((idx) => Math.min(49, idx + 1));
    },
    [historyIdx]
  );

  const undo = useCallback(() => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setElements(cloneElements(history[nextIdx]));
    setFirstNode(null);
  }, [history, historyIdx]);

  const redo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setElements(cloneElements(history[nextIdx]));
    setFirstNode(null);
  }, [history, historyIdx]);

  const activePreset: CircuitPreset | undefined = useMemo(
    () => CIRCUIT_PRESETS.find((p) => p.id === activePresetId),
    [activePresetId]
  );

  const sim = useMemo(() => solveCircuitMNA(elements, modelMode), [elements, modelMode]);
  const wireBridges = useMemo(() => computeWireBridgeOffsets(elements), [elements]);

  const selectedEl = useMemo(
    () => elements.find((e) => e.id === selectedId) ?? null,
    [elements, selectedId]
  );

  // RC transient animation loop
  const rcInfo = sim.rcInfo;
  const rcLive = useMemo(() => {
    if (!rcInfo) return null;
    return evalRCState(rcInfo, rcU0, rcTime);
  }, [rcInfo, rcU0, rcTime]);

  useEffect(() => {
    if (!rcPlaying || !rcInfo || !rcInfo.isConnected || !Number.isFinite(rcInfo.tau)) {
      if (rcRafRef.current !== null) cancelAnimationFrame(rcRafRef.current);
      rcRafRef.current = null;
      rcLastTsRef.current = null;
      return;
    }

    const tick = (ts: number) => {
      if (rcLastTsRef.current === null) rcLastTsRef.current = ts;
      const dt = Math.min(0.08, (ts - rcLastTsRef.current) / 1000);
      rcLastTsRef.current = ts;
      setRcTime((prev) => {
        const next = prev + dt;
        const cap = Math.max(5 * rcInfo.tau, 5);
        if (next >= cap) {
          setRcPlaying(false);
          return cap;
        }
        return next;
      });
      rcRafRef.current = requestAnimationFrame(tick);
    };
    rcRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rcRafRef.current !== null) cancelAnimationFrame(rcRafRef.current);
      rcRafRef.current = null;
      rcLastTsRef.current = null;
    };
  }, [rcPlaying, rcInfo]);

  // Reset RC state cleanly when switching presets
  const loadPreset = useCallback(
    (preset: CircuitPreset) => {
      const cloned = cloneElements(preset.elements);
      setElements(cloned);
      setHistory([cloneElements(cloned)]);
      setHistoryIdx(0);
      setActivePresetId(preset.id);
      setCircuitTitle(preset.name);
      setModelMode(preset.modelMode);
      setSelectedId(null);
      setFirstNode(null);
      setTrials([]);
      setConclusion('');
      setShowPresetMenu(false);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setRcPlaying(false);
      setRcTime(0);
      setRcU0(0);
    },
    []
  );

  const handleNewCircuit = () => {
    pushElements([]);
    setActivePresetId(null);
    setCircuitTitle('Mạch điện tự lắp');
    setSelectedId(null);
    setFirstNode(null);
    setTrials([]);
    setRcPlaying(false);
    setRcTime(0);
    setRcU0(0);
  };

  // Delete & Escape & Undo/Redo keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Escape') {
        setFirstNode(null);
        setShowPresetMenu(false);
        setShowExportMenu(false);
        if (isExpanded) {
          setIsExpanded(false);
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          }
        }
        return;
      }

      if (typing) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        pushElements(elements.filter((el) => el.id !== selectedId));
        setSelectedId(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, elements, isExpanded, pushElements, undo, redo]);

  // Listen to browser fullscreen change
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (isExpanded) {
      setIsExpanded(false);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      return;
    }
    setIsExpanded(true);
    if (rootRef.current?.requestFullscreen) {
      void rootRef.current.requestFullscreen().catch(() => {
        // Fallback giữ chế độ mở rộng nội bộ trong ứng dụng
      });
    }
  };

  const clientToSvgCoord = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = BOARD_WIDTH / rect.width;
    const scaleY = BOARD_HEIGHT / rect.height;
    const viewX = (clientX - rect.left) * scaleX;
    const viewY = (clientY - rect.top) * scaleY;
    return {
      x: (viewX - BOARD_WIDTH / 2 - pan.x) / zoom + BOARD_WIDTH / 2,
      y: (viewY - BOARD_HEIGHT / 2 - pan.y) / zoom + BOARD_HEIGHT / 2,
    };
  }, [pan.x, pan.y, zoom]);

  const handlePlaceBetweenNodes = useCallback(
    (n1: { x: number; y: number }, n2: { x: number; y: number }, compType: CompType) => {
      if (n1.x === n2.x && n1.y === n2.y) return;
      const def = PALETTE_ITEMS.find((p) => p.type === compType);
      const val =
        compType === 'switch'
          ? 1
          : compType === 'wire' || compType === 'ammeter' || compType === 'voltmeter'
          ? 0
          : compType === 'battery' || compType === 'resistor' || compType === 'bulb' || compType === 'rheostat' || compType === 'capacitor'
          ? newVal > 0
            ? newVal
            : def?.defaultValue ?? 10
          : 0;
      const newEl: CircuitElement = {
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: compType,
        x1: n1.x,
        y1: n1.y,
        x2: n2.x,
        y2: n2.y,
        value: val,
        wiperPos: compType === 'rheostat' ? 0.5 : undefined,
        internalR:
          compType === 'battery'
            ? 0.5
            : compType === 'ammeter'
            ? 0.05
            : compType === 'voltmeter'
            ? 1_000_000
            : undefined,
        ratedPower: compType === 'bulb' ? 12 : undefined,
        name: makeElementName(compType, elements),
      };
      pushElements([...elements, newEl]);
      setSelectedId(newEl.id);
    },
    [elements, newVal, pushElements]
  );

  const handleGridNodeClick = (gx: number, gy: number) => {
    if (!firstNode) {
      setFirstNode({ x: gx, y: gy });
      return;
    }
    if (firstNode.x === gx && firstNode.y === gy) {
      setFirstNode(null);
      return;
    }
    handlePlaceBetweenNodes(firstNode, { x: gx, y: gy }, tool);
    setFirstNode(null);
  };

  // Drag & Drop linh kiện từ bảng bên trái vào bảng mạch
  const handlePaletteDragStart = (type: CompType, e: React.DragEvent) => {
    e.dataTransfer.setData('application/x-pls-comp', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleBoardDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const droppedType = e.dataTransfer.getData('application/x-pls-comp') as CompType;
    if (!droppedType) return;
    const svgPt = clientToSvgCoord(e.clientX, e.clientY);
    const g = pixelToGrid(svgPt.x, svgPt.y);
    const x1 = Math.max(0, Math.min(GRID_COLS - 2, g.x - 1));
    const x2 = x1 + 2;
    const y = Math.max(0, Math.min(GRID_ROWS, g.y));
    handlePlaceBetweenNodes({ x: x1, y }, { x: x2, y }, droppedType);
  };

  // Di chuyển, kéo đầu cực hoặc di chuyển vùng nhìn (Pan)
  const handleBoardMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && e.target === svgRef.current)) {
      setSelectedId(null);
      setFirstNode(null);
      setDrag({
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
    }
  };

  const handleBoardMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svgPt = clientToSvgCoord(e.clientX, e.clientY);
    const g = pixelToGrid(svgPt.x, svgPt.y);
    setHoverNode(g);

    if (!drag) return;
    if (drag.kind === 'pan') {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dx = (e.clientX - drag.startX) * (BOARD_WIDTH / rect.width);
      const dy = (e.clientY - drag.startY) * (BOARD_HEIGHT / rect.height);
      setPan({ x: drag.origPanX + dx, y: drag.origPanY + dy });
    } else if (drag.kind === 'move') {
      const dgx = g.x - drag.startGridX;
      const dgy = g.y - drag.startGridY;
      if (dgx === 0 && dgy === 0 && !drag.moved) return;
      const nx1 = Math.max(0, Math.min(GRID_COLS, drag.origX1 + dgx));
      const ny1 = Math.max(0, Math.min(GRID_ROWS, drag.origY1 + dgy));
      const nx2 = Math.max(0, Math.min(GRID_COLS, drag.origX2 + dgx));
      const ny2 = Math.max(0, Math.min(GRID_ROWS, drag.origY2 + dgy));
      if (nx1 === nx2 && ny1 === ny2) return;
      setDrag({ ...drag, moved: true });
      setElements((prev) =>
        prev.map((el) =>
          el.id === drag.id ? { ...el, x1: nx1, y1: ny1, x2: nx2, y2: ny2 } : el
        )
      );
    } else if (drag.kind === 'endpoint') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== drag.id) return el;
          if (drag.end === 1) {
            if (g.x === el.x2 && g.y === el.y2) return el;
            return { ...el, x1: g.x, y1: g.y };
          }
          if (g.x === el.x1 && g.y === el.y1) return el;
          return { ...el, x2: g.x, y2: g.y };
        })
      );
    }
  };

  const handleBoardMouseUp = () => {
    if (drag && (drag.kind === 'move' || drag.kind === 'endpoint')) {
      if (drag.kind === 'endpoint' || drag.moved) {
        pushElements(elements);
      }
    }
    setDrag(null);
  };

  const handleRotateSelected = () => {
    if (!selectedEl) return;
    const cx = Math.round((selectedEl.x1 + selectedEl.x2) / 2);
    const cy = Math.round((selectedEl.y1 + selectedEl.y2) / 2);
    const rx1 = cx - (selectedEl.y1 - cy);
    const ry1 = cy + (selectedEl.x1 - cx);
    const rx2 = cx - (selectedEl.y2 - cy);
    const ry2 = cy + (selectedEl.x2 - cx);
    const clampedX1 = Math.max(0, Math.min(GRID_COLS, rx1));
    const clampedY1 = Math.max(0, Math.min(GRID_ROWS, ry1));
    const clampedX2 = Math.max(0, Math.min(GRID_COLS, rx2));
    const clampedY2 = Math.max(0, Math.min(GRID_ROWS, ry2));
    if (clampedX1 === clampedX2 && clampedY1 === clampedY2) return;
    pushElements(
      elements.map((el) =>
        el.id === selectedEl.id
          ? { ...el, x1: clampedX1, y1: clampedY1, x2: clampedX2, y2: clampedY2 }
          : el
      )
    );
  };

  const handleToggleSwitch = (id: string) => {
    pushElements(
      elements.map((el) => (el.id === id ? { ...el, value: el.value > 0 ? 0 : 1 } : el))
    );
  };

  const handleUpdateSelected = (patch: Partial<CircuitElement>) => {
    if (!selectedEl) return;
    setElements((prev) =>
      prev.map((el) => (el.id === selectedEl.id ? { ...el, ...patch } : el))
    );
  };

  const handleCommitSelectedChange = () => {
    pushElements(elements);
  };

  const handleFitCenter = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Lưu / Mở / Nhân bản mạch điện (localStorage ngoại tuyến)
  const handleSaveCurrentCircuit = () => {
    const cleanName = saveName.trim() || circuitTitle || 'Mạch điện không tên';
    const rec: SavedCircuitRecord = {
      id: `cir-${Date.now()}`,
      name: cleanName,
      updatedAt: new Date().toISOString(),
      modelMode,
      elements: cloneElements(elements),
    };
    const next = [rec, ...savedCircuits];
    setSavedCircuits(next);
    persistSavedCircuits(next);
    setSaveName('');
    notify(`Đã lưu mạch "${cleanName}" trên thiết bị.`);
  };

  const handleOpenSavedCircuit = (rec: SavedCircuitRecord) => {
    setElements(cloneElements(rec.elements));
    setHistory([cloneElements(rec.elements)]);
    setHistoryIdx(0);
    setModelMode(rec.modelMode);
    setCircuitTitle(rec.name);
    setActivePresetId(null);
    setSelectedId(null);
    setShowSaveModal(false);
    notify(`Đã mở mạch "${rec.name}".`);
  };

  const handleDuplicateSaved = (rec: SavedCircuitRecord) => {
    const copy: SavedCircuitRecord = {
      ...rec,
      id: `cir-${Date.now()}`,
      name: `${rec.name} (bản sao)`,
      updatedAt: new Date().toISOString(),
      elements: cloneElements(rec.elements),
    };
    const next = [copy, ...savedCircuits];
    setSavedCircuits(next);
    persistSavedCircuits(next);
    notify('Đã nhân bản mạch điện.');
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedCircuits.filter((s) => s.id !== id);
    setSavedCircuits(next);
    persistSavedCircuits(next);
  };

  // Ghi lần đo vào bảng số liệu
  const handleRecordTrial = () => {
    const nextIdx = trials.length + 1;
    const trial: MeasurementTrial = {
      id: `tr-${Date.now()}`,
      index: nextIdx,
      label: sim.isOpenCircuit ? 'Khóa K mở' : circuitTitle,
      voltageV: sim.terminalVoltage ?? sim.sourceVoltage ?? 0,
      currentA: sim.totalCurrent ?? 0,
      rEqOhm: sim.rEquivalent,
      powerW: sim.totalPower ?? 0,
      note: '',
      recordedAt: new Date().toLocaleTimeString('vi-VN'),
    };
    setTrials((prev) => [...prev, trial]);
    setBottomTab('trials');
    notify(`Đã ghi lần đo #${nextIdx}.`);
  };

  // Lưu báo cáo thực hành vào IndexedDB (dùng chung với hệ thống ngoại tuyến sẵn có)
  const handleSavePracticeOffline = async () => {
    const params: Record<string, number> = {};
    elements.forEach((el) => {
      if (el.type === 'battery' || el.type === 'resistor' || el.type === 'bulb' || el.type === 'capacitor') {
        params[el.name] = el.value;
      } else if (el.type === 'rheostat') {
        params[el.name] = Number((el.value * (el.wiperPos ?? 0.5)).toFixed(2));
      }
    });
    await saveOfflinePractice({
      sourceType: 'lab-2d',
      experimentId: activePresetId ? `circuit-${activePresetId}` : 'circuit-custom',
      experimentCode: 'MĐ-2026',
      experimentTitle: circuitTitle,
      grade: activePreset?.grade === 12 ? 12 : 11,
      params,
      observation: `R_tđ = ${formatViNumber(sim.rEquivalent)} Ω, I = ${formatViNumber(sim.totalCurrent, 3)} A, U = ${formatViNumber(sim.terminalVoltage)} V, P = ${formatViNumber(sim.totalPower)} W`,
      trials: trials.map((t) => ({
        index: t.index,
        x: t.voltageV,
        y: t.currentA,
        note: t.note || `P=${formatViNumber(t.powerW)} W`,
      })),
      conclusion: conclusion.trim() || 'Đã hoàn thành lắp ráp và đo đạc trên Xưởng mạch điện tương tác.',
    });
    notify('Đã lưu bài thực hành mạch điện vào bộ nhớ ngoại tuyến (IndexedDB).');
  };

  // Tính bậc (số đầu nối) tại từng nút để phân biệt điểm nối điện (dot đen)
  const nodeDegrees = useMemo(() => {
    const deg = new Map<string, number>();
    elements.forEach((el) => {
      const k1 = nodeKey(el.x1, el.y1);
      const k2 = nodeKey(el.x2, el.y2);
      deg.set(k1, (deg.get(k1) ?? 0) + 1);
      deg.set(k2, (deg.get(k2) ?? 0) + 1);
    });
    return deg;
  }, [elements]);

  const errorElIds = useMemo(() => {
    const set = new Set<string>();
    sim.diagnostics.forEach((d) => {
      if (d.severity === 'error') d.elementIds.forEach((id) => set.add(id));
    });
    return set;
  }, [sim.diagnostics]);

  const warnElIds = useMemo(() => {
    const set = new Set<string>();
    sim.diagnostics.forEach((d) => {
      if (d.severity === 'warning') d.elementIds.forEach((id) => set.add(id));
    });
    return set;
  }, [sim.diagnostics]);

  const activeGridNodes = useMemo(() => {
    const set = new Set<string>();
    elements.forEach((el) => {
      set.add(nodeKey(el.x1, el.y1));
      set.add(nodeKey(el.x2, el.y2));
    });
    return set;
  }, [elements]);

  // Chọn biểu diễn RC curve SVG
  const rcCurvePath = useMemo(() => {
    if (!rcInfo || !rcInfo.isConnected || !Number.isFinite(rcInfo.tau)) return null;
    const tMax = Math.max(5 * rcInfo.tau, 1);
    const vMax = Math.max(rcInfo.vThevenin, rcU0, 1);
    const w = 360;
    const h = 110;
    const pts: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const t = (i / 50) * tMax;
      const st = evalRCState(rcInfo, rcU0, t);
      const px = 34 + (t / tMax) * (w - 48);
      const py = h - 22 - (st.uC / (vMax * 1.1)) * (h - 34);
      pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    const curX = 34 + (Math.min(rcTime, tMax) / tMax) * (w - 48);
    const curSt = evalRCState(rcInfo, rcU0, Math.min(rcTime, tMax));
    const curY = h - 22 - (curSt.uC / (vMax * 1.1)) * (h - 34);
    return { path: pts.join(' '), curX, curY, tMax, vMax, w, h };
  }, [rcInfo, rcU0, rcTime]);

  const workspaceCols =
    leftOpen && rightOpen
      ? 'lg:grid-cols-[minmax(190px,205px)_minmax(0,1fr)_minmax(240px,268px)]'
      : leftOpen && !rightOpen
      ? 'lg:grid-cols-[minmax(190px,205px)_minmax(0,1fr)]'
      : !leftOpen && rightOpen
      ? 'lg:grid-cols-[minmax(0,1fr)_minmax(240px,268px)]'
      : 'lg:grid-cols-[minmax(0,1fr)]';

  return (
    <div
      ref={rootRef}
      className={
        isExpanded
          ? 'fixed inset-0 z-[60] bg-slate-50 p-3 flex flex-col gap-2.5 overflow-y-auto'
          : 'space-y-3'
      }
    >
      {/* THANH CÔNG CỤ PHÍA TRÊN */}
      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              Xưởng mạch điện tương tác
            </h1>
            <div className="text-[11px] text-slate-500 truncate">{circuitTitle}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Chế độ Lí tưởng / Thực tế */}
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setModelMode('ideal')}
              className={`px-2 py-1 rounded-md transition-colors ${
                modelMode === 'ideal' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'
              }`}
              title="Dây, khóa K đóng và ampe kế có R = 0 Ω; vôn kế có I = 0 A"
            >
              Lí tưởng
            </button>
            <button
              type="button"
              onClick={() => setModelMode('real')}
              className={`px-2 py-1 rounded-md transition-colors ${
                modelMode === 'real' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
              title="Tính cả điện trở trong r của nguồn, R_A của ampe kế và R_V của vôn kế"
            >
              Thực tế
            </button>
          </div>

          <button
            type="button"
            onClick={handleNewCircuit}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Mạch mới
          </button>

          {/* Mạch mẫu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowPresetMenu((v) => !v);
                setShowExportMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Mạch mẫu ({CIRCUIT_PRESETS.length})
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showPresetMenu && (
              <div className="absolute right-0 mt-1.5 w-80 max-h-[420px] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-40 p-1.5 space-y-1">
                {CIRCUIT_PRESETS.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => loadPreset(p)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors ${
                      activePresetId === p.id ? 'bg-sky-50 border border-sky-200' : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                        Lớp {p.grade}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{p.description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={historyIdx <= 0}
            onClick={undo}
            title="Hoàn tác (Ctrl+Z)"
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={historyIdx >= history.length - 1}
            onClick={redo}
            title="Làm lại (Ctrl+Y)"
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSaveName(circuitTitle);
              setShowSaveModal(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Lưu mạch
          </button>

          {/* Xuất SVG/PNG/PDF/Excel */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowExportMenu((v) => !v);
                setShowPresetMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-40 p-1 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    exportCircuitSvg(svgRef.current, circuitTitle, `${activePresetId || 'mach_dien'}.svg`);
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  Xuất ảnh SVG (vector)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void exportCircuitPng(svgRef.current, circuitTitle, `${activePresetId || 'mach_dien'}.png`);
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  Xuất ảnh PNG (2x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportCircuitPdf(svgRef.current, circuitTitle, elements, sim, trials);
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  In / Xuất PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportCircuitExcel(circuitTitle, elements, sim, trials, `${activePresetId || 'mach_dien'}.xlsx`);
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  Xuất Excel (.xlsx)
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isExpanded ? 'Thoát toàn màn hình (Esc)' : 'Toàn màn hình'}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Toast thông báo nhẹ */}
      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KHÔNG GIAN 3 CỘT */}
      <div className={`grid grid-cols-1 ${workspaceCols} gap-3 items-start`}>
        {/* CỘT TRÁI: DANH SÁCH LINH KIỆN */}
        {leftOpen && (
          <aside className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Linh kiện chuẩn SGK</span>
              <button
                type="button"
                onClick={() => setLeftOpen(false)}
                title="Thu gọn danh sách linh kiện"
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              {PALETTE_ITEMS.map((item) => {
                const active = tool === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    draggable
                    onDragStart={(e) => handlePaletteDragStart(item.type, e)}
                    onClick={() => {
                      setTool(item.type);
                      if (item.defaultValue > 0 && item.type !== 'switch') {
                        setNewVal(item.defaultValue);
                      }
                      setFirstNode(null);
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-slate-50 border-slate-200/80 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <PaletteSymbolIcon type={item.type} active={active} />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className={`text-[10px] ${active ? 'text-sky-100' : 'text-slate-500'}`}>
                        {item.unit}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {(tool === 'battery' ||
              tool === 'resistor' ||
              tool === 'bulb' ||
              tool === 'rheostat' ||
              tool === 'capacitor') && (
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <label className="text-[11px] font-medium text-slate-600">
                  Giá trị mặc định ({tool === 'battery' ? 'V' : tool === 'capacitor' ? 'µF' : 'Ω'}):
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={tool === 'capacitor' ? 50 : 1}
                  value={newVal}
                  onChange={(e) => setNewVal(Math.max(0.1, Number(e.target.value) || 1))}
                  className="w-full px-2 py-1 text-xs font-mono-tabular border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
            )}

            <p className="text-[10px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2">
              <strong>Cách lắp:</strong> Kéo thả linh kiện trực tiếp vào lưới, hoặc chọn linh kiện rồi bấm 2 nút lưới.
            </p>
          </aside>
        )}

        {/* KHU VỰC TRUNG TÂM: BẢNG MẠCH ĐIỆN */}
        <section className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2 min-w-0">
          {/* Thanh điều khiển khung nhìn & nút mở lại 2 cột */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              {!leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  title="Mở danh sách linh kiện"
                  className="p-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="text-[11px] text-slate-600 truncate">
                {firstNode
                  ? `Đã chọn nút (${firstNode.x}; ${firstNode.y}) — Bấm nút thứ 2 để nối ${COMP_TYPE_LABELS[tool]}`
                  : 'Bấm 2 nút để nối · Kéo linh kiện để di chuyển · Bấm khóa K để đóng/mở'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                title="Thu nhỏ"
                className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono-tabular text-slate-600 w-10 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                title="Phóng to"
                className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFitCenter}
                title="Đưa toàn bộ mạch về giữa"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Scan className="w-3 h-3" />
                Giữa
              </button>
              {!rightOpen && (
                <button
                  type="button"
                  onClick={() => setRightOpen(true)}
                  title="Mở bảng thông số"
                  className="p-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <PanelRightOpen className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Cảnh báo / chẩn đoán lắp mạch */}
          {sim.diagnostics.length > 0 && (
            <div className="space-y-1">
              {sim.diagnostics.map((d, idx) => (
                <div
                  key={`${d.code}-${idx}`}
                  className={`px-3 py-1.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                    d.severity === 'error'
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : d.severity === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                  }`}
                >
                  {d.severity === 'error' ? (
                    <Zap className="w-3.5 h-3.5 text-rose-600 mt-0.5 shrink-0" />
                  ) : d.severity === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-sky-600 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <strong>{d.title}:</strong> {d.detail}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SVG CANVAS */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleBoardDrop}
            className="relative rounded-lg border border-slate-200 bg-slate-50 overflow-hidden"
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
              className="w-full h-[410px] sm:h-[455px] block touch-none select-none"
              style={{ cursor: drag?.kind === 'pan' ? 'grabbing' : 'default' }}
              onMouseDown={handleBoardMouseDown}
              onMouseMove={handleBoardMouseMove}
              onMouseUp={handleBoardMouseUp}
              onMouseLeave={() => {
                setHoverNode(null);
                handleBoardMouseUp();
              }}
            >
              <g
                transform={`translate(${BOARD_WIDTH / 2 + pan.x}, ${BOARD_HEIGHT / 2 + pan.y}) scale(${zoom}) translate(${-BOARD_WIDTH / 2}, ${-BOARD_HEIGHT / 2})`}
              >
                {/* Lưới chấm căn chỉnh */}
                <g opacity="0.55">
                  {Array.from({ length: GRID_ROWS + 1 }, (_, gy) =>
                    Array.from({ length: GRID_COLS + 1 }, (_, gx) => {
                      const pt = gridToPixel(gx, gy);
                      return <circle key={`dot-${gx}-${gy}`} cx={pt.x} cy={pt.y} r={1.8} fill="#94a3b8" />;
                    })
                  )}
                </g>

                {/* Lớp xuất sạch (chỉ gồm mạch điện, nhãn & nút nối) */}
                <g data-export-layer="circuit">
                  {/* Các linh kiện & dây dẫn */}
                  {elements.map((el) => {
                    const p1 = gridToPixel(el.x1, el.y1);
                    const p2 = gridToPixel(el.x2, el.y2);
                    const isCap = el.type === 'capacitor' && rcInfo?.capacitorId === el.id;
                    return (
                      <CircuitElementSvg
                        key={el.id}
                        el={el}
                        p1={p1}
                        p2={p2}
                        selected={el.id === selectedId}
                        hasError={errorElIds.has(el.id)}
                        hasWarning={warnElIds.has(el.id)}
                        currentA={
                          isCap && rcLive ? rcLive.iC : sim.branchCurrents[el.id] ?? 0
                        }
                        voltageV={
                          isCap && rcLive ? rcLive.uC : sim.elementVoltages[el.id] ?? 0
                        }
                        powerW={sim.elementPowers[el.id] ?? 0}
                        modelMode={modelMode}
                        overlays={overlays}
                        bridgeOffsets={wireBridges[el.id]}
                        capacitorVoltage={isCap && rcLive ? rcLive.uC : undefined}
                        onSelect={(id) => setSelectedId(id)}
                        onToggleSwitch={handleToggleSwitch}
                        onStartMove={(id, e) => {
                          e.stopPropagation();
                          setSelectedId(id);
                          const svgPt = clientToSvgCoord(e.clientX, e.clientY);
                          const g = pixelToGrid(svgPt.x, svgPt.y);
                          const target = elements.find((x) => x.id === id);
                          if (!target) return;
                          setDrag({
                            kind: 'move',
                            id,
                            startGridX: g.x,
                            startGridY: g.y,
                            origX1: target.x1,
                            origY1: target.y1,
                            origX2: target.x2,
                            origY2: target.y2,
                            moved: false,
                          });
                        }}
                      />
                    );
                  })}

                  {/* Điểm nối điện (chấm đen đậm tại các nút giao ≥ 3 dây) & nhãn điện thế nút */}
                  {Array.from(activeGridNodes).map((nk) => {
                    const [gx, gy] = nk.split(',').map(Number);
                    const pt = gridToPixel(gx, gy);
                    const deg = nodeDegrees.get(nk) ?? 0;
                    const vNode = sim.nodeVoltages[nk];
                    return (
                      <g key={`junc-${nk}`}>
                        {deg >= 3 && <circle cx={pt.x} cy={pt.y} r={4.5} fill="#0f172a" />}
                        {deg === 1 && (
                          <circle cx={pt.x} cy={pt.y} r={4} fill="#fef3c7" stroke="#d97706" strokeWidth={1.6} />
                        )}
                        {overlays.nodePotential && vNode !== undefined && (
                          <text
                            x={pt.x + 8}
                            y={pt.y - 8}
                            fontSize="9.5"
                            fontWeight="600"
                            fontFamily="JetBrains Mono, monospace"
                            fill="#475569"
                            paintOrder="stroke"
                            stroke="#f8fafc"
                            strokeWidth="3"
                          >
                            {formatViNumber(vNode, 1)}V
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Dây xem trước khi đặt bằng thao tác chọn 2 điểm */}
                {firstNode && hoverNode && (firstNode.x !== hoverNode.x || firstNode.y !== hoverNode.y) && (
                  <line
                    x1={gridToPixel(firstNode.x, firstNode.y).x}
                    y1={gridToPixel(firstNode.x, firstNode.y).y}
                    x2={gridToPixel(hoverNode.x, hoverNode.y).x}
                    y2={gridToPixel(hoverNode.x, hoverNode.y).y}
                    stroke="#0284c7"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                    pointerEvents="none"
                  />
                )}

                {/* Điểm bắt lưới tương tác (snap-to-grid terminals) */}
                {Array.from({ length: GRID_ROWS + 1 }, (_, gy) =>
                  Array.from({ length: GRID_COLS + 1 }, (_, gx) => {
                    const pt = gridToPixel(gx, gy);
                    const isFirst = firstNode?.x === gx && firstNode?.y === gy;
                    const isHover = hoverNode?.x === gx && hoverNode?.y === gy;
                    return (
                      <circle
                        key={`snap-${gx}-${gy}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={isFirst ? 8 : isHover ? 6.5 : 8}
                        fill={isFirst ? '#0284c7' : isHover ? 'rgba(2, 132, 199, 0.25)' : 'transparent'}
                        stroke={isFirst ? '#0369a1' : isHover ? '#0284c7' : 'transparent'}
                        strokeWidth={2}
                        className="cursor-crosshair"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGridNodeClick(gx, gy);
                        }}
                      />
                    );
                  })
                )}

                {/* Tay cầm kéo đầu cực khi đang chọn linh kiện */}
                {selectedEl && (
                  <g>
                    {([1, 2] as const).map((end) => {
                      const pt = gridToPixel(
                        end === 1 ? selectedEl.x1 : selectedEl.x2,
                        end === 1 ? selectedEl.y1 : selectedEl.y2
                      );
                      return (
                        <circle
                          key={`handle-${end}`}
                          cx={pt.x}
                          cy={pt.y}
                          r={7}
                          fill="#ffffff"
                          stroke="#0284c7"
                          strokeWidth={2.5}
                          className="cursor-grab"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDrag({
                              kind: 'endpoint',
                              id: selectedEl.id,
                              end,
                              origX: end === 1 ? selectedEl.x1 : selectedEl.x2,
                              origY: end === 1 ? selectedEl.y1 : selectedEl.y2,
                            });
                          }}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            </svg>
          </div>

          {/* Dải bật/tắt nhãn trực tiếp */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['name', 'Tên'],
                  ['value', 'Giá trị'],
                  ['current', 'I'],
                  ['voltage', 'U'],
                  ['nodePotential', 'V nút'],
                  ['currentDir', 'Chiều I'],
                  ['power', 'P'],
                ] as [keyof OverlayFlags, string][]
              ).map(([key, lbl]) => {
                const active = overlays[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOverlays((o) => ({ ...o, [key]: !o[key] }))}
                    className={`px-2 py-0.5 rounded-md border font-medium transition-colors ${
                      active
                        ? 'bg-sky-50 border-sky-300 text-sky-800'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
            <span className="font-mono-tabular text-slate-500">
              {elements.filter((e) => e.type !== 'wire').length} linh kiện · {elements.filter((e) => e.type === 'wire').length} dây
            </span>
          </div>

          {/* Bộ điều khiển mô phỏng tụ điện RC theo thời gian (chỉ hiện khi mạch có tụ điện) */}
          {rcInfo && rcLive && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="text-xs font-bold text-indigo-950">
                  Mô phỏng tụ điện RC theo thời gian thực · τ = R·C = {Number.isFinite(rcInfo.tau) ? `${formatViNumber(rcInfo.tau, 3)} s` : '∞ (hở)'}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-indigo-900">
                  <span>t = <strong>{formatViFixed(rcTime, 2)} s</strong></span>
                  <span>u<sub>C</sub>(t) = <strong>{formatViFixed(rcLive.uC, 2)} V</strong></span>
                  <span>i<sub>C</sub>(t) = <strong>{formatViFixed(rcLive.iC * 1000, 2)} mA</strong></span>
                  <span>q(t) = <strong>{formatViNumber(rcLive.qMicroC, 0)} µC</strong></span>
                  <span>W<sub>C</sub> = <strong>{formatViNumber(rcLive.energyMicroJ, 0)} µJ</strong></span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={!rcInfo.isConnected}
                    onClick={() => setRcPlaying((p) => !p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {rcPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {rcPlaying ? 'Tạm dừng' : 'Chạy nạp/phóng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRcPlaying(false);
                      setRcTime(0);
                      setRcU0(0);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-200 bg-white text-indigo-800 text-xs font-medium hover:bg-indigo-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Nạp lại (u₀ = 0 V)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRcPlaying(false);
                      const vNow = rcLive.uC > 0.5 ? rcLive.uC : rcInfo.vThevenin || 12;
                      setRcU0(vNow);
                      setRcTime(0);
                      setElements((prev) =>
                        prev.map((el) => (el.type === 'battery' ? { ...el, value: 0 } : el))
                      );
                    }}
                    className="px-2 py-1 rounded-lg border border-indigo-200 bg-white text-indigo-800 text-xs font-medium hover:bg-indigo-50"
                  >
                    Phóng điện (E = 0 V)
                  </button>
                </div>
              </div>

              {rcCurvePath && (
                <svg viewBox={`0 0 ${rcCurvePath.w} ${rcCurvePath.h}`} className="w-full md:w-[270px] h-[96px] bg-white rounded-lg border border-indigo-200 shrink-0">
                  <line x1="34" y1="10" x2="34" y2="88" stroke="#94a3b8" strokeWidth="1" />
                  <line x1="34" y1="88" x2="348" y2="88" stroke="#94a3b8" strokeWidth="1" />
                  <path d={rcCurvePath.path} fill="none" stroke="#4f46e5" strokeWidth="2.2" />
                  <circle cx={rcCurvePath.curX} cy={rcCurvePath.curY} r="4.5" fill="#dc2626" />
                  <text x="6" y="20" fontSize="9" fill="#475569">uC(V)</text>
                  <text x="315" y="103" fontSize="9" fill="#475569">t (s)</text>
                  <text x="36" y="103" fontSize="8.5" fill="#64748b">0</text>
                  <text x="200" y="103" fontSize="8.5" fill="#64748b">{formatViNumber(rcCurvePath.tMax / 2, 1)}s</text>
                </svg>
              )}
            </div>
          )}
        </section>

        {/* CỘT PHẢI: THÔNG SỐ LINH KIỆN ĐANG CHỌN */}
        {rightOpen && (
          <aside className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Thông số linh kiện</span>
              <button
                type="button"
                onClick={() => setRightOpen(false)}
                title="Thu gọn bảng thông số"
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <PanelRightClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {!selectedEl ? (
              <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-4 text-center">
                Bấm chọn một linh kiện trên sơ đồ để xem và chỉnh thông số, xoay 90° hoặc xóa.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <div className="text-[11px] font-semibold text-sky-700">
                      {COMP_TYPE_LABELS[selectedEl.type]}
                    </div>
                    <input
                      type="text"
                      value={selectedEl.name}
                      onChange={(e) => handleUpdateSelected({ name: e.target.value })}
                      onBlur={handleCommitSelectedChange}
                      className="text-sm font-bold text-slate-900 border border-slate-200 rounded px-1.5 py-0.5 w-24 mt-0.5"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleRotateSelected}
                      title="Xoay 90°"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pushElements(elements.filter((e) => e.id !== selectedEl.id));
                        setSelectedId(null);
                      }}
                      title="Xóa linh kiện (Delete)"
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Giá trị chính */}
                {selectedEl.type === 'switch' ? (
                  <button
                    type="button"
                    onClick={() => handleToggleSwitch(selectedEl.id)}
                    className={`w-full py-2 text-xs font-bold rounded-lg border ${
                      selectedEl.value > 0
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    {selectedEl.value > 0 ? 'Trạng thái: ĐÓNG — Bấm để mở' : 'Trạng thái: MỞ — Bấm để đóng'}
                  </button>
                ) : (
                  (selectedEl.type === 'battery' ||
                    selectedEl.type === 'resistor' ||
                    selectedEl.type === 'bulb' ||
                    selectedEl.type === 'rheostat' ||
                    selectedEl.type === 'capacitor') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-700">
                          {selectedEl.type === 'battery'
                            ? 'Suất điện động E'
                            : selectedEl.type === 'rheostat'
                            ? 'R cực đại'
                            : selectedEl.type === 'capacitor'
                            ? 'Điện dung C'
                            : 'Điện trở R'}
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={selectedEl.type === 'battery' ? 0 : 0.1}
                            step={selectedEl.type === 'capacitor' ? 50 : 0.5}
                            value={selectedEl.value}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v)) {
                                handleUpdateSelected({ value: v });
                              }
                            }}
                            onBlur={handleCommitSelectedChange}
                            className="w-20 px-1.5 py-0.5 text-right text-xs font-mono-tabular border border-slate-200 rounded bg-slate-50"
                          />
                          <span className="text-[11px] text-slate-500 w-5">
                            {selectedEl.type === 'battery'
                              ? 'V'
                              : selectedEl.type === 'capacitor'
                              ? 'µF'
                              : 'Ω'}
                          </span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={selectedEl.type === 'battery' ? 0 : selectedEl.type === 'capacitor' ? 100 : 1}
                        max={
                          selectedEl.type === 'battery'
                            ? 36
                            : selectedEl.type === 'capacitor'
                            ? 5000
                            : selectedEl.type === 'rheostat'
                            ? 100
                            : 1000
                        }
                        step={selectedEl.type === 'capacitor' ? 100 : 1}
                        value={Math.min(
                          selectedEl.type === 'battery' ? 36 : selectedEl.type === 'capacitor' ? 5000 : selectedEl.type === 'rheostat' ? 100 : 1000,
                          selectedEl.value
                        )}
                        onChange={(e) => handleUpdateSelected({ value: Number(e.target.value) })}
                        onMouseUp={handleCommitSelectedChange}
                        className="w-full accent-sky-600"
                      />
                    </div>
                  )
                )}

                {/* Thanh trượt con chạy biến trở */}
                {selectedEl.type === 'rheostat' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">Con chạy biến trở</span>
                      <span className="font-mono-tabular text-sky-700 font-semibold">
                        {Math.round((selectedEl.wiperPos ?? 0.5) * 100)}% ({formatViNumber(selectedEl.value * (selectedEl.wiperPos ?? 0.5), 2)} Ω)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round((selectedEl.wiperPos ?? 0.5) * 100)}
                      onChange={(e) => handleUpdateSelected({ wiperPos: Number(e.target.value) / 100 })}
                      onMouseUp={handleCommitSelectedChange}
                      className="w-full accent-sky-600"
                    />
                  </div>
                )}

                {/* Công suất định mức bóng đèn */}
                {selectedEl.type === 'bulb' && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700">P định mức</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        value={selectedEl.ratedPower ?? 12}
                        onChange={(e) => handleUpdateSelected({ ratedPower: Math.max(1, Number(e.target.value) || 12) })}
                        onBlur={handleCommitSelectedChange}
                        className="w-20 px-1.5 py-0.5 text-right text-xs font-mono-tabular border border-slate-200 rounded bg-slate-50"
                      />
                      <span className="text-[11px] text-slate-500 w-5">W</span>
                    </div>
                  </div>
                )}

                {/* Điện trở trong / dụng cụ đo khi ở chế độ Thực tế */}
                {modelMode === 'real' &&
                  (selectedEl.type === 'battery' ||
                    selectedEl.type === 'ammeter' ||
                    selectedEl.type === 'voltmeter') && (
                    <div className="flex items-center justify-between gap-2 text-xs bg-indigo-50/70 p-2 rounded-lg border border-indigo-100">
                      <span className="font-medium text-indigo-900">
                        {selectedEl.type === 'battery'
                          ? 'Điện trở trong r'
                          : selectedEl.type === 'ammeter'
                          ? 'Điện trở R_A'
                          : 'Điện trở R_V'}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          step={selectedEl.type === 'voltmeter' ? 10000 : 0.1}
                          value={
                            selectedEl.internalR ??
                            (selectedEl.type === 'battery' ? 0.5 : selectedEl.type === 'ammeter' ? 0.05 : 1_000_000)
                          }
                          onChange={(e) => handleUpdateSelected({ internalR: Math.max(0, Number(e.target.value) || 0) })}
                          onBlur={handleCommitSelectedChange}
                          className="w-20 px-1.5 py-0.5 text-right text-xs font-mono-tabular border border-indigo-200 rounded bg-white"
                        />
                        <span className="text-[11px] text-indigo-700 w-4">Ω</span>
                      </div>
                    </div>
                  )}

                {/* Thông số đo trực tiếp */}
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 text-center">
                  <div className="bg-slate-50 rounded-lg p-1.5">
                    <div className="text-[10px] text-slate-500">Hiệu điện thế</div>
                    <div className="text-xs font-bold font-mono-tabular text-indigo-700">
                      {formatViNumber(
                        selectedEl.type === 'capacitor' && rcLive
                          ? rcLive.uC
                          : sim.elementVoltages[selectedEl.id] ?? 0,
                        2
                      )}{' '}
                      V
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-1.5">
                    <div className="text-[10px] text-slate-500">Dòng điện</div>
                    <div className="text-xs font-bold font-mono-tabular text-sky-700">
                      {formatViNumber(
                        selectedEl.type === 'capacitor' && rcLive
                          ? Math.abs(rcLive.iC)
                          : Math.abs(sim.branchCurrents[selectedEl.id] ?? 0),
                        3
                      )}{' '}
                      A
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-1.5">
                    <div className="text-[10px] text-slate-500">Công suất</div>
                    <div className="text-xs font-bold font-mono-tabular text-amber-700">
                      {formatViNumber(sim.elementPowers[selectedEl.id] ?? 0, 2)} W
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tóm tắt nhanh toàn mạch */}
            <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="text-[11px] font-bold text-slate-700">Toàn mạch ({modelMode === 'ideal' ? 'Lí tưởng' : 'Thực tế'})</div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-slate-500">R<sub>tđ</sub> mạch ngoài</span>
                <span className="font-semibold text-slate-900">
                  {sim.rEquivalent !== null ? `${formatViNumber(sim.rEquivalent, 2)} Ω` : '—'}
                </span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-slate-500">I<sub>chính</sub></span>
                <span className="font-semibold text-sky-700">
                  {sim.totalCurrent !== null ? `${formatViNumber(sim.totalCurrent, 3)} A` : '—'}
                </span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-slate-500">P<sub>toàn mạch</sub></span>
                <span className="font-semibold text-amber-700">
                  {sim.totalPower !== null ? `${formatViNumber(sim.totalPower, 2)} W` : '—'}
                </span>
              </div>
              {modelMode === 'real' && (
                <div className="flex justify-between font-mono-tabular">
                  <span className="text-slate-500">Hao phí trong nguồn</span>
                  <span className="font-semibold text-rose-700">
                    {sim.internalLossPower !== null ? `${formatViNumber(sim.internalLossPower, 2)} W` : '—'}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={handleRecordTrial}
                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Ghi lần đo
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* KHU VỰC PHÍA DƯỚI: KẾT QUẢ, CÔNG THỨC, BẢNG SỐ LIỆU & HƯỚNG DẪN THỰC HÀNH */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-1">
            {(
              [
                ['results', 'Kết quả & Công thức'],
                ['trials', `Bảng số liệu đo (${trials.length})`],
                ['lab', 'Hướng dẫn & Nhận xét thực hành'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setBottomTab(id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  bottomTab === id
                    ? 'bg-white text-sky-700 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {activePreset?.expectedNote && (
            <span className="text-[11px] font-mono-tabular text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              Chuẩn: {activePreset.expectedNote}
            </span>
          )}
        </div>

        <div className="p-3">
          {bottomTab === 'results' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-7 overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-3 text-left">Ký hiệu</th>
                      <th className="py-1.5 pr-3 text-left">Loại</th>
                      <th className="py-1.5 pr-3 text-right">Thông số</th>
                      <th className="py-1.5 pr-3 text-right">U (V)</th>
                      <th className="py-1.5 pr-3 text-right">I (A)</th>
                      <th className="py-1.5 text-right">P (W)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-tabular">
                    {elements
                      .filter((e) => e.type !== 'wire')
                      .map((el) => (
                        <tr
                          key={el.id}
                          onClick={() => setSelectedId(el.id)}
                          className={`cursor-pointer hover:bg-sky-50/50 ${
                            selectedId === el.id ? 'bg-sky-50' : ''
                          }`}
                        >
                          <td className="py-1.5 pr-3 font-sans font-bold text-slate-900">{el.name}</td>
                          <td className="py-1.5 pr-3 font-sans text-slate-600">{COMP_TYPE_LABELS[el.type]}</td>
                          <td className="py-1.5 pr-3 text-right text-slate-700">
                            {el.type === 'battery'
                              ? `${formatViNumber(el.value)} V`
                              : el.type === 'resistor' || el.type === 'bulb'
                              ? `${formatViNumber(el.value)} Ω`
                              : el.type === 'rheostat'
                              ? `${formatViNumber(el.value * (el.wiperPos ?? 0.5))} / ${formatViNumber(el.value)} Ω`
                              : el.type === 'capacitor'
                              ? `${formatViNumber(el.value, 0)} µF`
                              : el.type === 'switch'
                              ? el.value > 0
                                ? 'Đóng'
                                : 'Mở'
                              : '—'}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-indigo-700 font-semibold">
                            {formatViNumber(sim.elementVoltages[el.id] ?? 0, 2)}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-sky-700 font-semibold">
                            {formatViNumber(Math.abs(sim.branchCurrents[el.id] ?? 0), 3)}
                          </td>
                          <td className="py-1.5 text-right text-amber-700 font-semibold">
                            {formatViNumber(sim.elementPowers[el.id] ?? 0, 2)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              <div className="xl:col-span-5 space-y-2 border-t xl:border-t-0 xl:border-l border-slate-100 pt-3 xl:pt-0 xl:pl-4">
                <div className="text-xs font-bold text-slate-800">Công thức áp dụng (KaTeX)</div>
                {(
                  activePreset?.formulas ?? [
                    { label: 'Định luật Ohm', latex: 'I = \\frac{U}{R}' },
                    { label: 'Công suất điện', latex: 'P = U \\cdot I = I^2 R = \\frac{U^2}{R}' },
                  ]
                ).map((f, i) => (
                  <div key={i} className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-600">{f.label}</span>
                    <span
                      className="text-xs text-slate-900"
                      dangerouslySetInnerHTML={{ __html: renderLatexToHtml(f.latex, false) }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {bottomTab === 'trials' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600">
                  Thay đổi thông số nguồn, biến trở hoặc khóa K rồi bấm <strong>Ghi lần đo</strong> để lập bảng thực hành.
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRecordTrial}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ghi lần đo
                  </button>
                  <button
                    type="button"
                    disabled={trials.length === 0}
                    onClick={() => exportCircuitExcel(circuitTitle, elements, sim, trials)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 text-xs font-medium"
                  >
                    Xuất Excel
                  </button>
                  {trials.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTrials([])}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium"
                    >
                      Xóa bảng
                    </button>
                  )}
                </div>
              </div>

              {trials.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                  Chưa có lần đo nào được ghi.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5 pr-3 text-left">Lần</th>
                        <th className="py-1.5 pr-3 text-left">Trạng thái</th>
                        <th className="py-1.5 pr-3 text-right">U (V)</th>
                        <th className="py-1.5 pr-3 text-right">I (A)</th>
                        <th className="py-1.5 pr-3 text-right">R<sub>tđ</sub> (Ω)</th>
                        <th className="py-1.5 pr-3 text-right">P (W)</th>
                        <th className="py-1.5 text-left">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono-tabular">
                      {trials.map((t) => (
                        <tr key={t.id}>
                          <td className="py-1.5 pr-3">{t.index}</td>
                          <td className="py-1.5 pr-3 font-sans">{t.label}</td>
                          <td className="py-1.5 pr-3 text-right">{formatViNumber(t.voltageV, 2)}</td>
                          <td className="py-1.5 pr-3 text-right">{formatViNumber(t.currentA, 3)}</td>
                          <td className="py-1.5 pr-3 text-right">
                            {t.rEqOhm !== null ? formatViNumber(t.rEqOhm, 2) : '—'}
                          </td>
                          <td className="py-1.5 pr-3 text-right">{formatViNumber(t.powerW, 2)}</td>
                          <td className="py-1.5 font-sans">
                            <input
                              type="text"
                              value={t.note}
                              onChange={(e) =>
                                setTrials((prev) =>
                                  prev.map((x) => (x.id === t.id ? { ...x, note: e.target.value } : x))
                                )
                              }
                              placeholder="Nhập nhận xét..."
                              className="w-full px-1.5 py-0.5 text-xs border border-slate-200 rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {bottomTab === 'lab' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <div>
                  <div className="font-bold text-slate-800">Mục tiêu thực hành</div>
                  <p className="text-slate-600 mt-0.5">
                    {activePreset?.objective || 'Tự lắp ráp và kiểm chứng các định luật Ohm, Kirchhoff và công suất điện.'}
                  </p>
                </div>
                {activePreset?.tools && (
                  <div>
                    <div className="font-bold text-slate-800">Dụng cụ</div>
                    <p className="text-slate-600 mt-0.5">{activePreset.tools.join(' · ')}</p>
                  </div>
                )}
                {activePreset?.procedure && (
                  <div>
                    <div className="font-bold text-slate-800">Các bước tiến hành</div>
                    <ol className="list-decimal list-inside text-slate-600 mt-0.5 space-y-0.5">
                      {activePreset.procedure.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {activePreset?.questions && (
                  <div>
                    <div className="font-bold text-slate-800">Câu hỏi nhận xét</div>
                    <ul className="list-disc list-inside text-slate-600 mt-0.5 space-y-0.5">
                      {activePreset.questions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <label className="font-bold text-slate-800 block mb-1">Kết luận của học sinh</label>
                  <textarea
                    rows={3}
                    value={conclusion}
                    onChange={(e) => setConclusion(e.target.value)}
                    placeholder={activePreset?.conclusion || 'Ghi lại kết luận rút ra từ kết quả đo...'}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSavePracticeOffline()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Lưu bài thực hành ngoại tuyến
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* HỘP THOẠI LƯU & MỞ MẠCH ĐÃ LƯU */}
      {showSaveModal && (
        <div className="fixed inset-0 z-[80] bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-sky-600" />
                Lưu & Quản lý mạch điện ngoại tuyến
              </h2>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Đặt tên mạch điện cần lưu..."
                className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleSaveCurrentCircuit}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                Lưu hiện tại
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100">
              {savedCircuits.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6">
                  Chưa có mạch điện nào được lưu trên thiết bị này.
                </div>
              ) : (
                savedCircuits.map((rec) => (
                  <div key={rec.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{rec.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {rec.elements.length} phần tử · {rec.modelMode === 'ideal' ? 'Lí tưởng' : 'Thực tế'} ·{' '}
                        {new Date(rec.updatedAt).toLocaleString('vi-VN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenSavedCircuit(rec)}
                        className="px-2 py-1 text-xs font-semibold bg-sky-50 text-sky-800 rounded hover:bg-sky-100"
                      >
                        Mở
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSaved(rec)}
                        title="Nhân bản"
                        className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(rec.id)}
                        title="Xóa"
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
