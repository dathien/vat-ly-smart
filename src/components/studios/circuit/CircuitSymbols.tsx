import React from 'react';
import {
  CircuitElement,
  CircuitModelMode,
  CompType,
  formatViNumber,
  OverlayFlags,
} from './types';

export interface PaletteItemDef {
  type: CompType;
  label: string;
  unit: string;
  defaultValue: number;
  defaultName: string;
}

export const PALETTE_ITEMS: PaletteItemDef[] = [
  { type: 'wire', label: 'Dây dẫn', unit: '0 Ω', defaultValue: 0, defaultName: 'd' },
  { type: 'battery', label: 'Nguồn điện DC', unit: 'V', defaultValue: 12, defaultName: 'E' },
  { type: 'resistor', label: 'Điện trở', unit: 'Ω', defaultValue: 10, defaultName: 'R' },
  { type: 'bulb', label: 'Bóng đèn', unit: 'Ω', defaultValue: 8, defaultName: 'Đ' },
  { type: 'switch', label: 'Khóa K', unit: 'Đóng/Mở', defaultValue: 1, defaultName: 'K' },
  { type: 'ammeter', label: 'Ampe kế', unit: 'A', defaultValue: 0, defaultName: 'A' },
  { type: 'voltmeter', label: 'Vôn kế', unit: 'V', defaultValue: 0, defaultName: 'V' },
  { type: 'rheostat', label: 'Biến trở', unit: 'Ω', defaultValue: 20, defaultName: 'Rb' },
  { type: 'capacitor', label: 'Tụ điện', unit: 'µF', defaultValue: 1000, defaultName: 'C' },
];

export const COMP_TYPE_LABELS: Record<CompType, string> = {
  battery: 'Nguồn điện DC',
  resistor: 'Điện trở',
  bulb: 'Bóng đèn',
  switch: 'Khóa K',
  ammeter: 'Ampe kế',
  voltmeter: 'Vôn kế',
  rheostat: 'Biến trở',
  capacitor: 'Tụ điện',
  wire: 'Dây dẫn',
};

/**
 * Biểu tượng thu nhỏ chuẩn SGK dùng cho danh sách linh kiện bên trái.
 */
export const PaletteSymbolIcon: React.FC<{ type: CompType; active?: boolean }> = ({
  type,
  active,
}) => {
  const stroke = active ? '#ffffff' : '#0f172a';
  const accent = active ? '#e0f2fe' : '#0284c7';

  return (
    <svg viewBox="0 0 56 28" className="w-12 h-6 shrink-0" aria-hidden="true">
      {type === 'wire' && (
        <>
          <line x1="6" y1="14" x2="50" y2="14" stroke={stroke} strokeWidth="2.2" />
          <circle cx="8" cy="14" r="2.2" fill={stroke} />
          <circle cx="48" cy="14" r="2.2" fill={stroke} />
        </>
      )}
      {type === 'battery' && (
        <>
          <line x1="4" y1="14" x2="23" y2="14" stroke={stroke} strokeWidth="2" />
          <line x1="23" y1="9" x2="23" y2="19" stroke={stroke} strokeWidth="3.2" />
          <line x1="32" y1="5" x2="32" y2="23" stroke={stroke} strokeWidth="1.9" />
          <line x1="32" y1="14" x2="52" y2="14" stroke={stroke} strokeWidth="2" />
          <text x="15" y="10" fontSize="8" fontWeight="700" fill={active ? '#bae6fd' : '#2563eb'}>−</text>
          <text x="35" y="10" fontSize="8" fontWeight="700" fill={active ? '#fde68a' : '#dc2626'}>+</text>
        </>
      )}
      {type === 'resistor' && (
        <>
          <line x1="4" y1="14" x2="14" y2="14" stroke={stroke} strokeWidth="2" />
          <rect x="14" y="8" width="28" height="12" fill="none" stroke={stroke} strokeWidth="2" />
          <line x1="42" y1="14" x2="52" y2="14" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === 'bulb' && (
        <>
          <line x1="4" y1="14" x2="18" y2="14" stroke={stroke} strokeWidth="2" />
          <circle cx="28" cy="14" r="10" fill="none" stroke={stroke} strokeWidth="2" />
          <line x1="21" y1="7" x2="35" y2="21" stroke={stroke} strokeWidth="1.8" />
          <line x1="35" y1="7" x2="21" y2="21" stroke={stroke} strokeWidth="1.8" />
          <line x1="38" y1="14" x2="52" y2="14" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === 'switch' && (
        <>
          <line x1="4" y1="18" x2="19" y2="18" stroke={stroke} strokeWidth="2" />
          <circle cx="19" cy="18" r="2.2" fill={stroke} />
          <line x1="19" y1="18" x2="37" y2="9" stroke={stroke} strokeWidth="2.1" />
          <circle cx="37" cy="18" r="2.2" fill={stroke} />
          <line x1="37" y1="18" x2="52" y2="18" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === 'ammeter' && (
        <>
          <line x1="4" y1="14" x2="18" y2="14" stroke={stroke} strokeWidth="2" />
          <circle cx="28" cy="14" r="10" fill="none" stroke={accent} strokeWidth="2" />
          <text x="28" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill={accent}>A</text>
          <line x1="38" y1="14" x2="52" y2="14" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === 'voltmeter' && (
        <>
          <line x1="4" y1="14" x2="18" y2="14" stroke={stroke} strokeWidth="2" />
          <circle cx="28" cy="14" r="10" fill="none" stroke={active ? '#e0e7ff' : '#4f46e5'} strokeWidth="2" />
          <text x="28" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill={active ? '#e0e7ff' : '#4f46e5'}>V</text>
          <line x1="38" y1="14" x2="52" y2="14" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === 'rheostat' && (
        <>
          <line x1="4" y1="17" x2="14" y2="17" stroke={stroke} strokeWidth="2" />
          <rect x="14" y="11" width="28" height="12" fill="none" stroke={stroke} strokeWidth="2" />
          <line x1="42" y1="17" x2="52" y2="17" stroke={stroke} strokeWidth="2" />
          <line x1="16" y1="25" x2="40" y2="5" stroke={accent} strokeWidth="1.8" />
          <polygon points="40,5 34,6 37,11" fill={accent} />
        </>
      )}
      {type === 'capacitor' && (
        <>
          <line x1="4" y1="14" x2="24" y2="14" stroke={stroke} strokeWidth="2" />
          <line x1="24" y1="5" x2="24" y2="23" stroke={stroke} strokeWidth="2.3" />
          <line x1="32" y1="5" x2="32" y2="23" stroke={stroke} strokeWidth="2.3" />
          <line x1="32" y1="14" x2="52" y2="14" stroke={stroke} strokeWidth="2" />
        </>
      )}
    </svg>
  );
};

interface CircuitElementSvgProps {
  el: CircuitElement;
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  selected: boolean;
  hasError: boolean;
  hasWarning: boolean;
  currentA: number;
  voltageV: number;
  powerW: number;
  modelMode: CircuitModelMode;
  overlays: OverlayFlags;
  /** Khi dây dẫn giao nhau với dây khác không có nút chung, vẽ cầu vượt tại các điểm t (0..1) */
  bridgeOffsets?: number[];
  /** Điện áp tức thời trên tụ nếu là mạch RC */
  capacitorVoltage?: number;
  onSelect: (id: string, e: React.MouseEvent) => void;
  onStartMove: (id: string, e: React.MouseEvent) => void;
  onToggleSwitch: (id: string) => void;
}

/**
 * Vẽ từng linh kiện đúng ký hiệu sơ đồ mạch điện SGK Vật lí THPT (Kết nối tri thức với cuộc sống).
 * Nhãn Tên / Giá trị / I / U / P được tách biệt theo vector pháp tuyến để không bao giờ chồng lên dây dẫn.
 */
export const CircuitElementSvg: React.FC<CircuitElementSvgProps> = ({
  el,
  p1,
  p2,
  selected,
  hasError,
  hasWarning,
  currentA,
  voltageV,
  powerW,
  modelMode,
  overlays,
  bridgeOffsets = [],
  capacitorVoltage,
  onSelect,
  onStartMove,
  onToggleSwitch,
}) => {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;

  const angleRad = Math.atan2(dy, dx);
  const angleDeg = (angleRad * 180) / Math.PI;
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const half = length / 2;

  const activeCurrent = Math.abs(currentA) > 1e-4;
  const wireColor = hasError
    ? '#dc2626'
    : selected
    ? '#0284c7'
    : hasWarning
    ? '#d97706'
    : activeCurrent
    ? '#0f172a'
    : '#475569';

  const symbolStroke = hasError ? '#dc2626' : selected ? '#0284c7' : '#0f172a';
  const strokeW = selected ? 3 : 2.3;

  // Vẽ chiều dòng điện quy ước (+ -> −)
  // Với pin, dòng đi ra khỏi cực dương (+) (x2,y2) vào mạch ngoài; dòng mũi tên đặt dọc mạch ngoài trên mọi nhánh mang dòng
  const showCurrentArrow =
    overlays.currentDir && activeCurrent && el.type !== 'voltmeter' && el.type !== 'capacitor';
  const arrowSign = el.type === 'battery' ? (currentA >= 0 ? 1 : -1) : currentA >= 0 ? 1 : -1;

  // Tỉ lệ độ sáng bóng đèn theo công suất tiêu thụ & công suất định mức (chỉ mang tính minh họa trực quan)
  const ratedP = el.ratedPower && el.ratedPower > 0 ? el.ratedPower : 12;
  const brightness = el.type === 'bulb' && powerW > 1e-4 ? Math.min(1.4, Math.sqrt(powerW / ratedP)) : 0;

  // Bố trí nhãn tách biệt theo pháp tuyến ngoài
  const isVertical = Math.abs(dx) < Math.abs(dy) * 0.6;
  // Pháp tuyến quay sang phía ngoài gọn gàng (trên nếu ngang, phải/trái nếu dọc)
  const labelSideOffset = el.type === 'wire' ? 18 : 26;
  const textAnchor: 'middle' | 'start' | 'end' = isVertical ? 'start' : 'middle';
  const labelX = isVertical ? mx + labelSideOffset : mx;
  const labelY = isVertical ? my - 2 : my - labelSideOffset;
  const subLabelY = isVertical ? my + 12 : my + labelSideOffset + 10;

  // Xây dựng các dòng thông tin tách biệt
  const topParts: string[] = [];
  if (el.type !== 'wire') {
    if (overlays.name) topParts.push(el.name);
    if (overlays.value) {
      if (el.type === 'battery') {
        const rTxt = modelMode === 'real' && (el.internalR ?? 0.5) > 0 ? `, r=${formatViNumber(el.internalR ?? 0.5)}Ω` : '';
        topParts.push(`${formatViNumber(el.value)} V${rTxt}`);
      } else if (el.type === 'resistor' || el.type === 'bulb') {
        topParts.push(`${formatViNumber(el.value)} Ω`);
      } else if (el.type === 'rheostat') {
        const rEff = el.value * (el.wiperPos ?? 0.5);
        topParts.push(`${formatViNumber(rEff)}/${formatViNumber(el.value)} Ω`);
      } else if (el.type === 'capacitor') {
        topParts.push(`${formatViNumber(el.value, 0)} µF`);
      } else if (el.type === 'switch') {
        topParts.push(el.value > 0 ? 'Đóng' : 'Mở');
      }
    }
  }

  const bottomParts: string[] = [];
  if (el.type === 'ammeter') {
    bottomParts.push(`${formatViNumber(Math.abs(currentA), 3)} A`);
  } else if (el.type === 'voltmeter') {
    bottomParts.push(`${formatViNumber(voltageV, 2)} V`);
  } else if (el.type === 'capacitor' && capacitorVoltage !== undefined) {
    bottomParts.push(`uC = ${formatViNumber(capacitorVoltage, 2)} V`);
  } else if (el.type !== 'wire') {
    if (overlays.current && activeCurrent) {
      bottomParts.push(`I = ${formatViNumber(Math.abs(currentA), 2)} A`);
    }
    if (overlays.voltage && el.type !== 'switch') {
      bottomParts.push(`U = ${formatViNumber(voltageV, 2)} V`);
    }
    if (overlays.power && (el.type === 'resistor' || el.type === 'bulb' || el.type === 'rheostat' || el.type === 'battery')) {
      bottomParts.push(`P = ${formatViNumber(powerW, 2)} W`);
    }
  } else if (overlays.current && activeCurrent) {
    bottomParts.push(`I = ${formatViNumber(Math.abs(currentA), 2)} A`);
  }

  // Tạo path dây dẫn có cầu vượt (jump arc) khi dây cắt ngang dây khác không nối điện
  const renderWirePath = (segStart: number, segEnd: number) => {
    const validBridges = bridgeOffsets
      .map((t) => -half + t * length)
      .filter((x) => x > segStart + 10 && x < segEnd - 10)
      .sort((a, b) => a - b);

    if (validBridges.length === 0) {
      return <line x1={segStart} y1={0} x2={segEnd} y2={0} stroke={wireColor} strokeWidth={strokeW} strokeLinecap="round" />;
    }

    let d = `M ${segStart} 0`;
    for (const bx of validBridges) {
      d += ` L ${bx - 8} 0 A 8 8 0 0 1 ${bx + 8} 0`;
    }
    d += ` L ${segEnd} 0`;
    return <path d={d} fill="none" stroke={wireColor} strokeWidth={strokeW} strokeLinecap="round" />;
  };

  const bodyHalf =
    el.type === 'battery'
      ? 10
      : el.type === 'capacitor'
      ? 7
      : el.type === 'switch'
      ? 19
      : el.type === 'bulb' || el.type === 'ammeter' || el.type === 'voltmeter'
      ? 19
      : el.type === 'resistor' || el.type === 'rheostat'
      ? 24
      : 0;

  return (
    <g
      data-element-id={el.id}
      className="cursor-pointer select-none"
      onClick={(e) => {
        e.stopPropagation();
        if (el.type === 'switch' && e.detail === 2) {
          onToggleSwitch(el.id);
          return;
        }
        onSelect(el.id, e);
      }}
      onMouseDown={(e) => {
        if (e.button === 0) {
          onStartMove(el.id, e);
        }
      }}
    >
      {/* Vùng bấm rộng vô hình giúp chọn & kéo dễ dàng */}
      <g transform={`translate(${mx},${my}) rotate(${angleDeg})`}>
        <rect x={-half} y={-22} width={length} height={44} fill="transparent" />

        {/* Hào quang minh họa khi bóng đèn có công suất tiêu thụ */}
        {el.type === 'bulb' && brightness > 0 && (
          <>
            <circle
              cx={0}
              cy={0}
              r={19 + Math.min(26, brightness * 18)}
              fill={`rgba(250, 204, 21, ${Math.min(0.45, 0.14 + brightness * 0.24)})`}
            />
            <circle
              cx={0}
              cy={0}
              r={19}
              fill={`rgba(254, 240, 138, ${Math.min(0.92, 0.35 + brightness * 0.55)})`}
            />
          </>
        )}

        {/* Dây nối hai đầu */}
        {el.type === 'wire' ? (
          renderWirePath(-half, half)
        ) : (
          <>
            {half > bodyHalf && (
              <>
                <line x1={-half} y1={0} x2={-bodyHalf} y2={0} stroke={wireColor} strokeWidth={strokeW} strokeLinecap="round" />
                <line x1={bodyHalf} y1={0} x2={half} y2={0} stroke={wireColor} strokeWidth={strokeW} strokeLinecap="round" />
              </>
            )}
          </>
        )}

        {/* Mũi tên chỉ chiều dòng điện quy ước */}
        {showCurrentArrow && el.type === 'wire' && (
          <g transform={`translate(0, 0) scale(${arrowSign}, 1)`}>
            <polygon points="7,0 -4,-5.5 -1.5,0 -4,5.5" fill="#0284c7" />
          </g>
        )}
        {showCurrentArrow && el.type !== 'wire' && half - bodyHalf >= 22 && (
          <g transform={`translate(${(bodyHalf + half) / 2}, 0) scale(${arrowSign}, 1)`}>
            <polygon points="6,0 -3.5,-4.5 -1.2,0 -3.5,4.5" fill="#0284c7" />
          </g>
        )}

        {/* KÝ HIỆU LINH KIỆN CHUẨN SGK VIỆT NAM */}
        {el.type === 'battery' && (
          <g>
            {/* Cực âm (−): nét ngắn, dày hơn */}
            <line x1={-6} y1={-11} x2={-6} y2={11} stroke={symbolStroke} strokeWidth={4} strokeLinecap="round" />
            {/* Cực dương (+): nét dài, mảnh hơn */}
            <line x1={6} y1={-20} x2={6} y2={20} stroke={symbolStroke} strokeWidth={2.2} strokeLinecap="round" />
            {/* Dấu cực - và + */}
            <text x={-16} y={-10} fontSize="12" fontWeight="700" fill="#2563eb" textAnchor="middle">−</text>
            <text x={16} y={-10} fontSize="12" fontWeight="700" fill="#dc2626" textAnchor="middle">+</text>
          </g>
        )}

        {el.type === 'resistor' && (
          <rect
            x={-24}
            y={-10}
            width={48}
            height={20}
            fill={selected ? '#e0f2fe' : '#ffffff'}
            stroke={symbolStroke}
            strokeWidth={strokeW}
          />
        )}

        {el.type === 'rheostat' && (
          <g>
            <rect
              x={-24}
              y={-10}
              width={48}
              height={20}
              fill={selected ? '#e0f2fe' : '#ffffff'}
              stroke={symbolStroke}
              strokeWidth={strokeW}
            />
            {/* Mũi tên con chạy biến trở chuẩn SGK */}
            <line x1={-18} y1={17} x2={16} y2={-17} stroke="#0284c7" strokeWidth={2} />
            <polygon points="18,-19 10,-16 15,-11" fill="#0284c7" />
            {/* Vị trí chấm con chạy */}
            <circle cx={-16 + 32 * (el.wiperPos ?? 0.5)} cy={-10} r={3} fill="#0284c7" />
          </g>
        )}

        {el.type === 'bulb' && (
          <g>
            <circle
              cx={0}
              cy={0}
              r={19}
              fill={brightness > 0 ? `rgba(254, 240, 138, ${Math.min(0.95, 0.35 + brightness * 0.55)})` : '#ffffff'}
              stroke={symbolStroke}
              strokeWidth={strokeW}
            />
            <line x1={-13.2} y1={-13.2} x2={13.2} y2={13.2} stroke={symbolStroke} strokeWidth={1.9} />
            <line x1={13.2} y1={-13.2} x2={-13.2} y2={13.2} stroke={symbolStroke} strokeWidth={1.9} />
          </g>
        )}

        {el.type === 'switch' && (
          <g
            onClick={(e) => {
              e.stopPropagation();
              onToggleSwitch(el.id);
              onSelect(el.id, e);
            }}
          >
            <circle cx={-18} cy={0} r={3.5} fill="#ffffff" stroke={symbolStroke} strokeWidth={2} />
            <circle cx={18} cy={0} r={3.5} fill="#ffffff" stroke={symbolStroke} strokeWidth={2} />
            {el.value > 0 ? (
              <line x1={-18} y1={0} x2={18} y2={0} stroke="#16a34a" strokeWidth={3} strokeLinecap="round" />
            ) : (
              <line x1={-18} y1={0} x2={14} y2={-18} stroke="#dc2626" strokeWidth={2.8} strokeLinecap="round" />
            )}
          </g>
        )}

        {el.type === 'ammeter' && (
          <g>
            <circle
              cx={0}
              cy={0}
              r={19}
              fill={selected ? '#e0f2fe' : '#f0f9ff'}
              stroke={hasError ? '#dc2626' : '#0284c7'}
              strokeWidth={strokeW}
            />
            <g transform={`rotate(${-angleDeg})`}>
              <text x={0} y={5} textAnchor="middle" fontSize="15" fontWeight="700" fill={hasError ? '#dc2626' : '#0369a1'}>
                A
              </text>
            </g>
          </g>
        )}

        {el.type === 'voltmeter' && (
          <g>
            <circle
              cx={0}
              cy={0}
              r={19}
              fill={selected ? '#e0e7ff' : '#eef2ff'}
              stroke={hasWarning ? '#d97706' : '#4f46e5'}
              strokeWidth={strokeW}
            />
            <g transform={`rotate(${-angleDeg})`}>
              <text x={0} y={5} textAnchor="middle" fontSize="15" fontWeight="700" fill={hasWarning ? '#b45309' : '#4338ca'}>
                V
              </text>
            </g>
          </g>
        )}

        {el.type === 'capacitor' && (
          <g>
            <line x1={-7} y1={-17} x2={-7} y2={17} stroke={symbolStroke} strokeWidth={2.8} strokeLinecap="round" />
            <line x1={7} y1={-17} x2={7} y2={17} stroke={symbolStroke} strokeWidth={2.8} strokeLinecap="round" />
          </g>
        )}
      </g>

      {/* Nhãn tách biệt phía trên / phải (Tên + Giá trị) */}
      {topParts.length > 0 && (
        <text
          x={labelX}
          y={labelY}
          textAnchor={textAnchor}
          fontSize="11.5"
          fontWeight="600"
          fill="#0f172a"
          paintOrder="stroke"
          stroke="#f8fafc"
          strokeWidth="4"
          strokeLinejoin="round"
        >
          {topParts.join(' · ')}
        </text>
      )}

      {/* Nhãn thông số đo tách biệt phía dưới / bên phải (I, U, P hoặc số chỉ A/V) */}
      {bottomParts.length > 0 && (
        <text
          x={labelX}
          y={subLabelY}
          textAnchor={textAnchor}
          fontSize="10.5"
          fontWeight="600"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
          fill={
            el.type === 'ammeter'
              ? '#0369a1'
              : el.type === 'voltmeter'
              ? '#4338ca'
              : '#0284c7'
          }
          paintOrder="stroke"
          stroke="#f8fafc"
          strokeWidth="4"
          strokeLinejoin="round"
        >
          {bottomParts.join(' · ')}
        </text>
      )}
    </g>
  );
};
