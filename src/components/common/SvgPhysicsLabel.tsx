import React from 'react';
import { normalizeVectorLatex } from '../../utils/mathUtils';

interface ParsedVectorLabel {
  accent: 'vec' | 'overline' | 'hat' | 'dot' | 'ddot' | null;
  base: string;
  sub: string;
}

export function parseVectorSvgLabel(raw: string): ParsedVectorLabel {
  const norm = normalizeVectorLatex((raw || '').trim());
  if (!norm) return { accent: null, base: '', sub: '' };

  let accent: ParsedVectorLabel['accent'] = null;
  let rest = norm;

  const accMatch = norm.match(/^\\(overrightarrow|vec|overline|hat|ddot|dot)\s*\{([^}]+)\}(.*)$/);
  if (accMatch) {
    const cmd = accMatch[1];
    accent =
      cmd === 'vec' || cmd === 'overrightarrow'
        ? 'vec'
        : cmd === 'overline'
        ? 'overline'
        : cmd === 'hat'
        ? 'hat'
        : cmd === 'ddot'
        ? 'ddot'
        : 'dot';
    const base = accMatch[2].trim();
    const tail = accMatch[3].trim();
    const subMatch = tail.match(/^_\s*(?:\{([^}]+)\}|([A-Za-z0-9]+))$/);
    return {
      accent,
      base,
      sub: subMatch ? (subMatch[1] || subMatch[2] || '').trim() : tail.replace(/^_/, ''),
    };
  }

  const plainSub = rest.match(/^([A-Za-zΑ-Ωα-ω]+)\s*_\s*(?:\{([^}]+)\}|([A-Za-z0-9]+))$/);
  if (plainSub) {
    return {
      accent: null,
      base: plainSub[1],
      sub: (plainSub[2] || plainSub[3] || '').trim(),
    };
  }

  return { accent: null, base: rest, sub: '' };
}

interface SvgPhysicsLabelProps {
  label: string;
  x: number;
  y: number;
  fontSize?: number;
  color?: string;
  textAnchor?: 'start' | 'middle' | 'end';
}

/**
 * Pure SVG physics label renderer that draws vector arrows, overlines, hats, and dots
 * accurately centered ABOVE characters, never shifted sideways like Unicode combining glyphs.
 */
export const SvgPhysicsLabel: React.FC<SvgPhysicsLabelProps> = ({
  label,
  x,
  y,
  fontSize = 14,
  color = '#0f172a',
  textAnchor = 'middle',
}) => {
  const parsed = parseVectorSvgLabel(label);
  if (!parsed.base) return null;

  const baseWidth = Math.max(8, parsed.base.length * fontSize * 0.62);
  const subWidth = parsed.sub ? parsed.sub.length * fontSize * 0.44 : 0;
  const totalWidth = baseWidth + subWidth;

  let baseCenterX = x;
  if (textAnchor === 'middle') {
    baseCenterX = x - subWidth / 2;
  } else if (textAnchor === 'start') {
    baseCenterX = x + baseWidth / 2;
  } else {
    baseCenterX = x - totalWidth + baseWidth / 2;
  }

  const arrowSpan = Math.max(9, baseWidth * 0.92);
  const leftX = baseCenterX - arrowSpan / 2;
  const rightX = baseCenterX + arrowSpan / 2;
  const accentY = y - fontSize * 0.95;

  return (
    <g fill={color} stroke={color}>
      <text
        x={baseCenterX}
        y={y}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="bold"
        stroke="none"
        fill={color}
      >
        {parsed.base}
      </text>
      {parsed.sub && (
        <text
          x={baseCenterX + baseWidth / 2 + 1}
          y={y + fontSize * 0.28}
          textAnchor="start"
          fontSize={Math.max(9, Math.round(fontSize * 0.72))}
          fontWeight="bold"
          stroke="none"
          fill={color}
        >
          {parsed.sub}
        </text>
      )}
      {parsed.accent === 'vec' && (
        <g>
          <line
            x1={leftX}
            y1={accentY}
            x2={rightX - 2}
            y2={accentY}
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          <polyline
            points={`${rightX - 4.2},${accentY - 2.6} ${rightX},${accentY} ${rightX - 4.2},${accentY + 2.6}`}
            fill="none"
            stroke={color}
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {parsed.accent === 'overline' && (
        <line
          x1={leftX}
          y1={accentY}
          x2={rightX}
          y2={accentY}
          stroke={color}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      )}
      {parsed.accent === 'hat' && (
        <polyline
          points={`${leftX + 1},${accentY + 2} ${baseCenterX},${accentY - 3} ${rightX - 1},${accentY + 2}`}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {parsed.accent === 'dot' && (
        <circle cx={baseCenterX} cy={accentY - 1} r={1.6} fill={color} stroke="none" />
      )}
      {parsed.accent === 'ddot' && (
        <g stroke="none" fill={color}>
          <circle cx={baseCenterX - 2.6} cy={accentY - 1} r={1.4} />
          <circle cx={baseCenterX + 2.6} cy={accentY - 1} r={1.4} />
        </g>
      )}
    </g>
  );
};

/**
 * Draws a physics label (including centered over-arrow vectors like \vec{F}_{ms} or legacy F⃗)
 * onto a 2D HTMLCanvasContext for crisp PNG export.
 */
export function drawCanvasPhysicsLabel(
  ctx: CanvasRenderingContext2D,
  rawLabel: string,
  cx: number,
  y: number,
  color: string,
  fontSize = 14
) {
  const parsed = parseVectorSvgLabel(rawLabel);
  if (!parsed.base) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.font = `bold ${fontSize}px sans-serif`;
  const baseWidth = Math.max(8, ctx.measureText(parsed.base).width);
  let subWidth = 0;
  if (parsed.sub) {
    ctx.font = `bold ${Math.round(fontSize * 0.72)}px sans-serif`;
    subWidth = ctx.measureText(parsed.sub).width;
  }

  const baseCenterX = cx - subWidth / 2;
  ctx.font = `bold ${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(parsed.base, baseCenterX, y);

  if (parsed.sub) {
    ctx.font = `bold ${Math.round(fontSize * 0.72)}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(parsed.sub, baseCenterX + baseWidth / 2 + 1, y + fontSize * 0.28);
  }

  if (parsed.accent === 'vec') {
    const span = Math.max(10, baseWidth * 0.95);
    const lx = baseCenterX - span / 2;
    const rx = baseCenterX + span / 2;
    const ay = y - fontSize * 0.95;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, ay);
    ctx.lineTo(rx - 1, ay);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - 4, ay - 2.5);
    ctx.lineTo(rx, ay);
    ctx.lineTo(rx - 4, ay + 2.5);
    ctx.stroke();
  } else if (parsed.accent === 'overline') {
    const span = Math.max(10, baseWidth * 0.95);
    const ay = y - fontSize * 0.95;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(baseCenterX - span / 2, ay);
    ctx.lineTo(baseCenterX + span / 2, ay);
    ctx.stroke();
  }
  ctx.restore();
}
