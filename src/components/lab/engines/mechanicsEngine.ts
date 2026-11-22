import { EngineContext, EngineFrameOutput, drawArrow, drawLabGrid } from './engineTypes';

export function renderMechanicsEngine(ec: EngineContext): EngineFrameOutput {
  const { ctx, width: w, height: h, time, dt, variant, params, showVectors, showLabels, state } = ec;
  drawLabGrid(ctx, w, h);

  if (variant === 'ruler' || variant === 'caliper' || variant === 'micrometer' || variant === 'photogate') {
    if (variant === 'ruler') {
      const trueLen = params.objLength ?? 64.5;
      const offset = params.zeroOffset ?? 0;
      const parallax = params.parallax ?? 0;
      const pxPerMm = Math.min(4.2, (w - 120) / 160);
      const startX = 70;
      const rulerY = h * 0.56;

      // Object bar
      const objW = trueLen * pxPerMm;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(startX, rulerY - 54, objW, 38);
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2;
      ctx.strokeRect(startX, rulerY - 54, objW, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText('Vật mẫu kim loại', startX + 12, rulerY - 31);

      // Ruler body
      const rulerStart = startX + offset * pxPerMm;
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#d97706';
      ctx.fillRect(rulerStart - 15, rulerY, 150 * pxPerMm + 30, 62);
      ctx.strokeRect(rulerStart - 15, rulerY, 150 * pxPerMm + 30, 62);

      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#78350f';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      for (let mm = 0; mm <= 150; mm++) {
        const tx = rulerStart + mm * pxPerMm;
        const tickH = mm % 10 === 0 ? 22 : mm % 5 === 0 ? 15 : 9;
        ctx.beginPath();
        ctx.moveTo(tx, rulerY);
        ctx.lineTo(tx, rulerY + tickH);
        ctx.stroke();
        if (mm % 10 === 0) {
          ctx.fillText(String(mm), tx - 6, rulerY + 38);
        }
      }

      // Sight line for parallax
      const parallaxErr = Math.tan((parallax * Math.PI) / 180) * 14;
      const reading = Math.max(0, trueLen - offset + parallaxErr);
      const endObjX = startX + objW;
      const eyeX = endObjX + parallax * 4;
      const eyeY = rulerY - 125;

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = parallax === 0 ? '#059669' : '#dc2626';
      ctx.beginPath();
      ctx.moveTo(eyeX, eyeY);
      ctx.lineTo(endObjX + parallaxErr * pxPerMm, rulerY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 6, 0, Math.PI * 2);
      ctx.fill();
      if (showLabels) {
        ctx.fillText(`Mắt nhìn (${parallax}°)`, eyeX - 35, eyeY - 12);
      }

      return {
        primaryValue: Number(reading.toFixed(1)),
        secondaryValue: Number(parallaxErr.toFixed(2)),
        statusText: parallax === 0 ? 'Đặt mắt vuông góc — Không sai số thị sai' : 'Cảnh báo: Sai số thị sai do nhìn lệch!',
      };
    }

    if (variant === 'caliper') {
      const d = params.diameter ?? 23.35;
      const lc = params.leastCount ?? 0.05;
      const pxPerMm = Math.min(6.5, (w - 140) / 80);
      const baseX = 70;
      const baseY = h * 0.45;

      // Main scale bar
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.fillRect(baseX, baseY, 75 * pxPerMm, 44);
      ctx.strokeRect(baseX, baseY, 75 * pxPerMm, 44);

      // Fixed jaw
      ctx.beginPath();
      ctx.moveTo(baseX, baseY + 44);
      ctx.lineTo(baseX, baseY + 125);
      ctx.lineTo(baseX + 18, baseY + 95);
      ctx.lineTo(baseX + 18, baseY + 44);
      ctx.closePath();
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.stroke();

      // Main scale ticks
      ctx.fillStyle = '#0f172a';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      for (let mm = 0; mm <= 70; mm++) {
        const x = baseX + 18 + mm * pxPerMm;
        const th = mm % 10 === 0 ? 18 : mm % 5 === 0 ? 13 : 8;
        ctx.beginPath();
        ctx.moveTo(x, baseY + 44);
        ctx.lineTo(x, baseY + 44 - th);
        ctx.stroke();
        if (mm % 10 === 0) ctx.fillText(String(mm), x - 4, baseY + 18);
      }

      // Movable Vernier jaw
      const jawX = baseX + 18 + d * pxPerMm;
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0284c7';
      ctx.fillRect(jawX, baseY + 44, 24 * pxPerMm, 34);
      ctx.strokeRect(jawX, baseY + 44, 24 * pxPerMm, 34);

      ctx.beginPath();
      ctx.moveTo(jawX, baseY + 44);
      ctx.lineTo(jawX, baseY + 95);
      ctx.lineTo(jawX + 18, baseY + 125);
      ctx.lineTo(jawX + 18, baseY + 44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Measured sphere/cylinder
      const rad = (d * pxPerMm) / 2;
      ctx.beginPath();
      ctx.arc(baseX + 18 + rad, baseY + 78, rad, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.stroke();

      // Vernier ticks
      const divCount = lc === 0.02 ? 50 : 20;
      const stepV = lc === 0.02 ? 0.98 : 0.95;
      for (let i = 0; i <= 20; i++) {
        const vx = jawX + i * stepV * pxPerMm;
        ctx.beginPath();
        ctx.moveTo(vx, baseY + 44);
        ctx.lineTo(vx, baseY + 56);
        ctx.strokeStyle = '#0369a1';
        ctx.stroke();
      }

      const mainInt = Math.floor(d);
      const frac = d - mainInt;
      const vernierTick = Math.round(frac / lc) % divCount;

      if (showLabels) {
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
        ctx.fillText(`Thước chính: ${mainInt} mm | Vạch du xích trùng: ${vernierTick}`, baseX, baseY - 22);
      }
      return {
        primaryValue: Number(d.toFixed(2)),
        secondaryValue: vernierTick,
        statusText: `d = ${mainInt} + ${vernierTick}×${lc} = ${d.toFixed(2)} mm`,
      };
    }

    if (variant === 'micrometer') {
      const d = params.thickness ?? 4.78;
      const cx = w * 0.25;
      const cy = h * 0.5;
      const pxPerMm = 14;

      // U-Frame
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx + 60, cy + 40, 85, Math.PI * 0.05, Math.PI * 0.95);
      ctx.stroke();
      ctx.lineWidth = 2;

      // Sample object
      const objPx = d * pxPerMm;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 25, cy - 20, objPx, 40);
      ctx.strokeStyle = '#0284c7';
      ctx.strokeRect(cx - 25, cy - 20, objPx, 40);

      // Sleeve
      const sleeveX = cx - 25 + objPx + 20;
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#475569';
      ctx.fillRect(sleeveX, cy - 22, 190, 44);
      ctx.strokeRect(sleeveX, cy - 22, 190, 44);

      ctx.beginPath();
      ctx.moveTo(sleeveX, cy);
      ctx.lineTo(sleeveX + 185, cy);
      ctx.stroke();

      for (let i = 0; i <= 20; i++) {
        const tx = sleeveX + i * 8;
        ctx.beginPath();
        ctx.moveTo(tx, cy);
        ctx.lineTo(tx, cy - 12);
        ctx.stroke();
        if (i < 20) {
          ctx.beginPath();
          ctx.moveTo(tx + 4, cy);
          ctx.lineTo(tx + 4, cy + 10);
          ctx.stroke();
        }
      }

      // Thimble
      const thimbleX = sleeveX + Math.floor(d * 2) * 4 + 25;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(thimbleX, cy - 34, 80, 68);
      ctx.strokeRect(thimbleX, cy - 34, 80, 68);

      const drumTick = Math.round(((d % 0.5) / 0.01)) % 50;
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      for (let k = -3; k <= 3; k++) {
        const v = (drumTick + k + 50) % 50;
        const ty = cy - k * 9;
        ctx.beginPath();
        ctx.moveTo(thimbleX, ty);
        ctx.lineTo(thimbleX + 18, ty);
        ctx.stroke();
        if (k === 0) {
          ctx.fillStyle = '#dc2626';
          ctx.fillText(`← ${v}`, thimbleX + 24, ty + 4);
          ctx.fillStyle = '#0f172a';
        }
      }
      return {
        primaryValue: Number(d.toFixed(2)),
        secondaryValue: drumTick,
        statusText: `Đọc Panme: ${(Math.floor(d * 2) * 0.5).toFixed(1)} + ${drumTick}×0,01 = ${d.toFixed(2)} mm`,
      };
    }

    // Photogate timing
    const dist = params.distance ?? 0.8;
    const noise = params.noise ?? 1.5;
    const g = 9.8;
    const sinA = 0.25;
    const a = g * sinA;
    const tIdeal = Math.sqrt((2 * dist) / a);
    const seedNoise = Math.sin(Math.floor(time * 2) * 12.9898) * (noise / 100) * tIdeal;
    const tMeas = tIdeal + seedNoise;

    const trackY = h * 0.62;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(60, trackY - 90);
    ctx.lineTo(w - 60, trackY + 40);
    ctx.stroke();

    const gate1X = 150;
    const gate2X = gate1X + dist * 260;
    const gate1Y = trackY - 90 + ((gate1X - 60) / (w - 120)) * 130;
    const gate2Y = trackY - 90 + ((gate2X - 60) / (w - 120)) * 130;

    [
      [gate1X, gate1Y, 'Cổng 1'],
      [gate2X, gate2Y, 'Cổng 2'],
    ].forEach(([gx, gy, lbl]) => {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect((gx as number) - 6, (gy as number) - 34, 12, 34);
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText(lbl as string, (gx as number) - 18, (gy as number) - 42);
    });

    const prog = (time % 2.4) / 2.4;
    const ballT = prog * tIdeal * 1.4;
    const s = Math.min(dist + 0.3, 0.5 * a * ballT * ballT);
    const ballX = gate1X + s * 260;
    const ballY = trackY - 90 + ((ballX - 60) / (w - 120)) * 130 - 12;

    ctx.beginPath();
    ctx.arc(ballX, ballY, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();

    return {
      primaryValue: Number(tMeas.toFixed(4)),
      secondaryValue: Number((dist / tMeas).toFixed(3)),
      graphPoint: { x: Math.max(1, Math.floor(time)), y: Number(tMeas.toFixed(4)) },
    };
  }

  // 1D Kinematics
  if (variant === 'uniform' || variant === 'accelerated' || variant === 'dt_graph' || variant === 'vt_graph') {
    const x0 = params.x0 ?? 0;
    const v0 = params.v0 ?? 4;
    const a = variant === 'uniform' ? 0 : (params.accel ?? 2);
    const tLoop = time % 10;
    const xPos = x0 + v0 * tLoop + 0.5 * a * tLoop * tLoop;
    const vNow = v0 + a * tLoop;

    const roadY = h * 0.65;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(30, roadY, w - 60, 14);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(30, roadY, w - 60, 14);

    // Axis ticks
    const scale = (w - 120) / 100;
    ctx.fillStyle = '#475569';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    for (let m = 0; m <= 100; m += 10) {
      const tx = 60 + m * scale;
      ctx.beginPath();
      ctx.moveTo(tx, roadY + 14);
      ctx.lineTo(tx, roadY + 22);
      ctx.stroke();
      ctx.fillText(`${m}m`, tx - 8, roadY + 36);
    }

    // Strobe markers every 1s
    for (let s = 0; s <= Math.floor(tLoop); s++) {
      const mx = 60 + (x0 + v0 * s + 0.5 * a * s * s) * scale;
      if (mx >= 40 && mx <= w - 40) {
        ctx.beginPath();
        ctx.arc(mx, roadY - 12, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(2, 132, 199, 0.35)';
        ctx.fill();
      }
    }

    const carX = Math.max(40, Math.min(w - 60, 60 + xPos * scale));
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.roundRect(carX - 24, roadY - 34, 48, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(carX - 14, roadY - 6, 7, 0, Math.PI * 2);
    ctx.arc(carX + 14, roadY - 6, 7, 0, Math.PI * 2);
    ctx.fill();

    if (showVectors) {
      drawArrow(ctx, carX, roadY - 46, carX + vNow * 4, roadY - 46, '#059669', `v=${vNow.toFixed(1)} m/s`);
      if (a !== 0) {
        drawArrow(ctx, carX, roadY - 66, carX + a * 12, roadY - 66, '#dc2626', `a=${a.toFixed(1)} m/s²`);
      }
    }

    return {
      primaryValue: variant === 'vt_graph' || variant === 'accelerated' ? Number(vNow.toFixed(2)) : Number(xPos.toFixed(2)),
      secondaryValue: variant === 'vt_graph' ? Number((xPos - x0).toFixed(2)) : Number(vNow.toFixed(2)),
      graphPoint: {
        x: Number(tLoop.toFixed(2)),
        y: variant === 'vt_graph' || variant === 'accelerated' ? Number(vNow.toFixed(2)) : Number(xPos.toFixed(2)),
      },
    };
  }

  // Projectile 2D (free_fall, horizontal, oblique)
  if (variant === 'free_fall' || variant === 'horizontal' || variant === 'oblique') {
    const g = params.gravity ?? 9.8;
    const h0 = variant === 'oblique' ? 0 : (params.height ?? 25);
    const v0 = variant === 'free_fall' ? 0 : (params.v0 ?? 16);
    const angleRad = variant === 'oblique' ? ((params.angle ?? 45) * Math.PI) / 180 : 0;
    const drag = params.airDrag ?? 0;

    if (!state.proj || time === 0) {
      state.proj = { x: 0, y: h0, vx: v0 * Math.cos(angleRad), vy: v0 * Math.sin(angleRad), trail: [{ x: 0, y: h0 }], landed: false };
    }
    const p = state.proj;
    if (!p.landed && dt > 0) {
      const speed = Math.hypot(p.vx, p.vy);
      const ax = -drag * speed * p.vx;
      const ay = -g - drag * speed * p.vy;
      p.vx += ax * dt;
      p.vy += ay * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.landed = true;
      }
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 300) p.trail.shift();
    }

    const groundY = h - 55;
    const originX = 75;
    const scale = variant === 'free_fall' ? (groundY - 60) / 85 : Math.min((w - 140) / 110, (groundY - 60) / 65);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, groundY, w, 55);
    ctx.strokeStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    // Trail
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    p.trail.forEach((pt: { x: number; y: number }, idx: number) => {
      const sx = originX + pt.x * scale;
      const sy = groundY - pt.y * scale;
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    const bx = originX + p.x * scale;
    const by = groundY - p.y * scale;

    if (h0 > 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(originX - 18, groundY - h0 * scale, 18, h0 * scale);
    }

    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    if (showVectors) {
      drawArrow(ctx, bx, by, bx + p.vx * 3, by, '#059669', `vₓ=${p.vx.toFixed(1)}`);
      drawArrow(ctx, bx, by, bx, by - p.vy * 3, '#dc2626', `vᵧ=${p.vy.toFixed(1)}`);
    }

    const totalV = Math.hypot(p.vx, p.vy);
    return {
      primaryValue: variant === 'free_fall' ? Number(p.y.toFixed(2)) : Number(p.x.toFixed(2)),
      secondaryValue: variant === 'oblique' ? Number(p.y.toFixed(2)) : Number(totalV.toFixed(2)),
      graphPoint:
        variant === 'free_fall'
          ? { x: Number(time.toFixed(2)), y: Number(p.y.toFixed(2)) }
          : { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)) },
    };
  }

  // Forces & Newton's laws
  if (variant === 'vector_sum' || variant === 'newton1' || variant === 'newton2' || variant === 'newton3' || variant === 'friction' || variant === 'incline') {
    if (variant === 'vector_sum') {
      const f1 = params.f1 ?? 30;
      const f2 = params.f2 ?? 40;
      const ang = ((params.angle ?? 60) * Math.PI) / 180;
      const cx = w * 0.38;
      const cy = h * 0.6;
      const s = 2.6;

      const x1 = cx + f1 * s;
      const y1 = cy;
      const x2 = cx + f2 * Math.cos(ang) * s;
      const y2 = cy - f2 * Math.sin(ang) * s;
      const rx = x1 + (x2 - cx);
      const ry = y1 + (y2 - cy);

      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(rx, ry);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      drawArrow(ctx, cx, cy, x1, y1, '#0284c7', `F₁ = ${f1} N`, 3);
      drawArrow(ctx, cx, cy, x2, y2, '#0891b2', `F₂ = ${f2} N`, 3);
      drawArrow(ctx, cx, cy, rx, ry, '#dc2626', 'Hợp lực F', 3.5);

      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      const resF = Math.sqrt(f1 * f1 + f2 * f2 + 2 * f1 * f2 * Math.cos(ang));
      const resAng = (Math.atan2(f2 * Math.sin(ang), f1 + f2 * Math.cos(ang)) * 180) / Math.PI;
      return {
        primaryValue: Number(resF.toFixed(2)),
        secondaryValue: Number(resAng.toFixed(1)),
        graphPoint: { x: params.angle ?? 60, y: Number(resF.toFixed(2)) },
      };
    }

    if (variant === 'incline') {
      const ang = ((params.angle ?? 28) * Math.PI) / 180;
      const m = params.mass ?? 3;
      const mu = params.mu ?? 0.15;
      const g = 9.8;
      const N = m * g * Math.cos(ang);
      const Pt = m * g * Math.sin(ang);
      const fMax = mu * N;
      const a = Pt > fMax ? (Pt - fMax) / m : 0;

      const t = time % 5;
      const sDist = Math.min(6.5, 0.5 * a * t * t);
      const baseX = w * 0.78;
      const baseY = h * 0.78;
      const rampLen = Math.min(w * 0.55, 360);
      const topX = baseX - rampLen * Math.cos(ang);
      const topY = baseY - rampLen * Math.sin(ang);

      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(topX, baseY);
      ctx.lineTo(topX, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const frac = 0.15 + (sDist / 8) * 0.75;
      const bx = topX + (baseX - topX) * frac;
      const by = topY + (baseY - topY) * frac;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-22, -32, 44, 32);
      ctx.strokeStyle = '#0f172a';
      ctx.strokeRect(-22, -32, 44, 32);
      ctx.restore();

      if (showVectors) {
        const cx = bx + 16 * Math.sin(ang);
        const cy = by - 16 * Math.cos(ang);
        drawArrow(ctx, cx, cy, cx, cy + m * g * 2.2, '#dc2626', 'P');
        drawArrow(ctx, cx, cy, cx + N * 2.2 * Math.sin(ang), cy - N * 2.2 * Math.cos(ang), '#059669', 'N');
        if (mu > 0) {
          drawArrow(ctx, cx, cy, cx - fMax * 2.5 * Math.cos(ang), cy - fMax * 2.5 * Math.sin(ang), '#d97706', 'F_ms');
        }
      }

      return {
        primaryValue: Number(a.toFixed(2)),
        secondaryValue: Number(N.toFixed(2)),
        graphPoint: { x: Number(t.toFixed(2)), y: Number(sDist.toFixed(2)) },
      };
    }

    if (variant === 'newton3') {
      const m1 = params.m1 ?? 2;
      const m2 = params.m2 ?? 6;
      const impulse = params.impulse ?? 24;
      const v1 = -impulse / (m1 * 3);
      const v2 = impulse / (m2 * 3);
      const t = time % 4;
      const midX = w * 0.5;
      const x1 = Math.max(60, midX - 35 + v1 * t * 35);
      const x2 = Math.min(w - 60, midX + 35 + v2 * t * 35);
      const roadY = h * 0.62;

      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(40, roadY, w - 80, 12);

      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x1 - 28, roadY - 34, 56, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${m1}kg`, x1 - 12, roadY - 12);

      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(x2 - 28, roadY - 34, 56, 34);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${m2}kg`, x2 - 12, roadY - 12);

      if (showVectors && t < 0.8) {
        drawArrow(ctx, x1, roadY - 48, x1 - impulse * 1.8, roadY - 48, '#dc2626', `F₂₁=${impulse}N`);
        drawArrow(ctx, x2, roadY - 48, x2 + impulse * 1.8, roadY - 48, '#dc2626', `F₁₂=${impulse}N`);
      }

      return {
        primaryValue: impulse,
        secondaryValue: Number((Math.abs(v1) / Math.abs(v2)).toFixed(2)),
        graphPoint: { x: Number(t.toFixed(2)), y: Number(((x2 - x1) / 35).toFixed(2)) },
      };
    }

    // newton1, newton2, friction
    const m = params.mass ?? 4;
    const fPull = variant === 'newton1' ? 0 : (params.force ?? 20);
    const mu = params.mu ?? 0.15;
    const g = 9.8;
    const fMax = mu * m * g;
    let fFric = 0;
    let a = 0;

    if (variant === 'newton1') {
      const v0 = params.v0 ?? 10;
      const t = time % 6;
      const decel = mu * g;
      const vNow = Math.max(0, v0 - decel * t);
      fFric = vNow > 0 ? fMax : 0;
      const xPos = vNow > 0 ? v0 * t - 0.5 * decel * t * t : (v0 * v0) / (2 * Math.max(0.01, decel));
      const roadY = h * 0.64;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(40, roadY, w - 80, 14);
      const bx = 70 + ((xPos * 12) % (w - 160));
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(bx - 24, roadY - 36, 48, 36);
      if (showVectors) {
        drawArrow(ctx, bx, roadY - 50, bx + vNow * 6, roadY - 50, '#059669', `v=${vNow.toFixed(1)} m/s`);
        if (fFric > 0) drawArrow(ctx, bx, roadY - 18, bx - fFric * 2, roadY - 18, '#d97706', 'F_ms');
      }
      return {
        primaryValue: Number(vNow.toFixed(2)),
        secondaryValue: Number(fFric.toFixed(2)),
        graphPoint: { x: Number(t.toFixed(2)), y: Number(vNow.toFixed(2)) },
      };
    }

    if (fPull > fMax) {
      fFric = fMax;
      a = (fPull - fFric) / m;
    } else {
      fFric = fPull;
      a = 0;
    }

    const t = time % 5;
    const vNow = a * t;
    const bx = 80 + ((0.5 * a * t * t * 18) % (w - 180));
    const roadY = h * 0.64;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(40, roadY, w - 80, 14);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(bx - 28, roadY - 40, 56, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`${m} kg`, bx - 14, roadY - 16);

    if (showVectors) {
      drawArrow(ctx, bx + 28, roadY - 20, bx + 28 + fPull * 2.2, roadY - 20, '#0284c7', `F=${fPull}N`);
      if (fFric > 0) drawArrow(ctx, bx - 28, roadY - 10, bx - 28 - fFric * 2.2, roadY - 10, '#d97706', `F_ms=${fFric.toFixed(1)}N`);
    }

    return {
      primaryValue: variant === 'friction' ? Number(fFric.toFixed(2)) : Number(a.toFixed(2)),
      secondaryValue: variant === 'friction' ? Number(a.toFixed(2)) : Number((fPull - fFric).toFixed(2)),
      graphPoint: variant === 'friction' ? { x: fPull, y: Number(fFric.toFixed(2)) } : { x: Number(t.toFixed(2)), y: Number(vNow.toFixed(2)) },
    };
  }

  // Spring & Pulley (hooke, pulley)
  if (variant === 'hooke' || variant === 'pulley') {
    if (variant === 'hooke') {
      const k = params.k ?? 40;
      const m = params.mass ?? 0.4;
      const g = 9.8;
      const dl = (m * g) / k; // meters
      const dlCm = dl * 100;
      const springTop = 55;
      const eqLen = 110 + dlCm * 8;
      const cx = w * 0.48;

      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 70, 42, 140, 14);

      // Draw zig-zag spring
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, springTop);
      const coils = 12;
      for (let i = 1; i <= coils; i++) {
        const y = springTop + (i / (coils + 1)) * eqLen;
        const x = cx + (i % 2 === 0 ? -16 : 16);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(cx, springTop + eqLen);
      ctx.stroke();

      // Hanging mass
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(cx - 24, springTop + eqLen, 48, 42);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${(m * 1000).toFixed(0)}g`, cx - 16, springTop + eqLen + 25);

      // Ruler beside spring
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + 60, springTop + 110);
      ctx.lineTo(cx + 85, springTop + 110);
      ctx.moveTo(cx + 60, springTop + eqLen);
      ctx.lineTo(cx + 85, springTop + eqLen);
      ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.fillText(`Δl = ${dlCm.toFixed(1)} cm`, cx + 92, springTop + (110 + eqLen) / 2);

      return {
        primaryValue: Number(dlCm.toFixed(2)),
        secondaryValue: Number((m * g).toFixed(2)),
        graphPoint: { x: Number(dlCm.toFixed(2)), y: Number((m * g).toFixed(2)) },
      };
    }

    // Atwood Pulley
    const m1 = params.m1 ?? 4;
    const m2 = params.m2 ?? 2.5;
    const g = 9.8;
    const a = ((m1 - m2) * g) / (m1 + m2);
    const T = (2 * m1 * m2 * g) / (m1 + m2);
    const t = time % 3.5;
    const disp = Math.max(-70, Math.min(70, 0.5 * a * t * t * 18));

    const px = w * 0.5;
    const py = 95;
    ctx.beginPath();
    ctx.arc(px, py, 32, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    const y1 = 210 + disp;
    const y2 = 210 - disp;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 32, py);
    ctx.lineTo(px - 32, y1);
    ctx.moveTo(px + 32, py);
    ctx.lineTo(px + 32, y2);
    ctx.stroke();

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(px - 52, y1, 40, 40);
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(px + 12, y2, 40, 40);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`${m1}kg`, px - 46, y1 + 24);
    ctx.fillText(`${m2}kg`, px + 18, y2 + 24);

    return {
      primaryValue: Number(Math.abs(a).toFixed(2)),
      secondaryValue: Number(T.toFixed(2)),
      graphPoint: { x: Number(t.toFixed(2)), y: Number((Math.abs(a) * t).toFixed(2)) },
    };
  }

  // Torque & Lever
  if (variant === 'torque' || variant === 'lever') {
    const fL = params.fLeft ?? 30;
    const dL = params.dLeft ?? 40;
    const fR = params.fRight ?? 20;
    const dR = params.dRight ?? 60;
    const m1 = (fL * dL) / 100;
    const m2 = (fR * dR) / 100;
    const diff = m2 - m1;
    const tilt = Math.max(-0.35, Math.min(0.35, diff * 0.025));

    const cx = w * 0.5;
    const cy = h * 0.55;

    // Fulcrum triangle
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 6);
    ctx.lineTo(cx - 26, cy + 56);
    ctx.lineTo(cx + 26, cy + 56);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-190, -8, 380, 16);

    const xL = -(dL / 100) * 180;
    const xR = (dR / 100) * 180;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(xL - 18, 8, 36, 32);
    ctx.fillStyle = '#059669';
    ctx.fillRect(xR - 18, 8, 36, 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`${fL}N`, xL - 12, 28);
    ctx.fillText(`${fR}N`, xR - 12, 28);
    ctx.restore();

    return {
      primaryValue: variant === 'lever' ? Number((dR / dL).toFixed(2)) : Number(m1.toFixed(2)),
      secondaryValue: variant === 'lever' ? Number(((tilt * 180) / Math.PI).toFixed(1)) : Number(m2.toFixed(2)),
      statusText: Math.abs(diff) < 0.2 ? 'Cân bằng hoàn toàn (∑M = 0)' : diff > 0 ? 'Thanh nghiêng phải' : 'Thanh nghiêng trái',
      graphPoint: { x: dR, y: Number(diff.toFixed(2)) },
    };
  }

  // Energy & Collisions
  if (variant === 'work_power' || variant === 'conservation' || variant === 'collision') {
    if (variant === 'work_power') {
      const f = params.force ?? 40;
      const ang = ((params.angle ?? 30) * Math.PI) / 180;
      const m = params.mass ?? 5;
      const ax = (f * Math.cos(ang)) / m;
      const t = time % 5;
      const s = 0.5 * ax * t * t;
      const v = ax * t;
      const work = f * s * Math.cos(ang);
      const power = f * v * Math.cos(ang);

      const roadY = h * 0.65;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(40, roadY, w - 80, 12);
      const bx = 70 + ((s * 14) % (w - 160));
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(bx - 24, roadY - 36, 48, 36);
      if (showVectors) {
        drawArrow(ctx, bx + 20, roadY - 26, bx + 20 + f * Math.cos(ang) * 1.8, roadY - 26 - f * Math.sin(ang) * 1.8, '#dc2626', `F=${f}N`);
      }
      return {
        primaryValue: Number(work.toFixed(1)),
        secondaryValue: Number(power.toFixed(1)),
        graphPoint: { x: Number(s.toFixed(2)), y: Number(work.toFixed(1)) },
      };
    }

    if (variant === 'conservation') {
      const hMax = params.height ?? 10;
      const m = params.mass ?? 2;
      const mu = params.mu ?? 0;
      const g = 9.8;
      const damp = Math.exp(-mu * time * 1.5);
      const phase = time * 1.8;
      const pos = Math.cos(phase) * damp;
      const hNow = hMax * pos * pos;
      const E_total = m * g * hMax * damp * damp;
      const Wt = m * g * hNow;
      const Wd = Math.max(0, E_total - Wt);

      const cx = w * 0.5;
      const baseY = h * 0.78;
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = -180; x <= 180; x += 6) {
        const y = baseY - (x / 180) * (x / 180) * 160;
        if (x === -180) ctx.moveTo(cx + x, y);
        else ctx.lineTo(cx + x, y);
      }
      ctx.stroke();

      const bx = cx + pos * 175;
      const by = baseY - pos * pos * 160 - 12;
      ctx.beginPath();
      ctx.arc(bx, by, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();

      // Mini energy bars on canvas
      const maxBarH = 120;
      const E0 = m * g * hMax;
      ctx.fillStyle = '#059669';
      ctx.fillRect(36, 160 - (Wd / E0) * maxBarH, 24, (Wd / E0) * maxBarH);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(68, 160 - (Wt / E0) * maxBarH, 24, (Wt / E0) * maxBarH);
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText('Wđ', 38, 176);
      ctx.fillText('Wt', 70, 176);

      return {
        primaryValue: Number(Wd.toFixed(1)),
        secondaryValue: Number(Wt.toFixed(1)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(Wd.toFixed(1)) },
      };
    }

    // Collisions
    const m1 = params.m1 ?? 3;
    const v1i = params.v1 ?? 6;
    const m2 = params.m2 ?? 3;
    const v2i = params.v2 ?? -2;
    const e = params.restitution ?? 1;

    const t = time % 5;
    const tColl = 1.8;
    const v1f = (m1 * v1i + m2 * v2i + m2 * e * (v2i - v1i)) / (m1 + m2);
    const v2f = (m1 * v1i + m2 * v2i + m1 * e * (v1i - v2i)) / (m1 + m2);
    const midX = w * 0.5;
    const scale = 22;
    const x1 = t < tColl ? midX - 24 - v1i * (tColl - t) * scale : midX - 24 + v1f * (t - tColl) * scale;
    const x2 = t < tColl ? midX + 24 - v2i * (tColl - t) * scale : midX + 24 + v2f * (t - tColl) * scale;

    const roadY = h * 0.65;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(40, roadY, w - 80, 12);

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(x1, roadY - 22, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath();
    ctx.arc(x2, roadY - 22, 22, 0, Math.PI * 2);
    ctx.fill();

    const pTotal = m1 * v1i + m2 * v2i;
    const keNow = t < tColl ? 0.5 * m1 * v1i * v1i + 0.5 * m2 * v2i * v2i : 0.5 * m1 * v1f * v1f + 0.5 * m2 * v2f * v2f;

    return {
      primaryValue: Number(pTotal.toFixed(2)),
      secondaryValue: Number(keNow.toFixed(2)),
      graphPoint: { x: Number(t.toFixed(2)), y: Number((t < tColl ? v1i : v1f).toFixed(2)) },
    };
  }

  if (variant === 'drag_terminal') {
    const mass = params.mass ?? 2;
    const kDrag = params.kDrag ?? 0.35;
    const rhoFluid = params.rhoFluid ?? 1.2;
    const g = 9.8;
    const vTerm = Math.sqrt((mass * g) / Math.max(0.05, kDrag * rhoFluid));
    const vNow = vTerm * Math.tanh((g * time) / Math.max(0.5, vTerm));
    const Fg = mass * g;
    const Fc = Math.min(Fg, kDrag * rhoFluid * vNow * vNow);
    const aNet = (Fg - Fc) / mass;

    const fallSpan = h - 120;
    const yNorm = ((time * 22) % fallSpan) + 45;
    const cx = w * 0.5;

    ctx.fillStyle = rhoFluid > 2 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(226, 232, 240, 0.25)';
    ctx.fillRect(cx - 120, 32, 240, h - 64);
    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(cx - 120, 32, 240, h - 64);

    ctx.beginPath();
    ctx.arc(cx, yNorm, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();

    if (showVectors) {
      drawArrow(ctx, cx, yNorm, cx, yNorm + 58, '#dc2626', `P=${Fg.toFixed(1)}N`);
      const fcLen = Math.min(58, (Fc / Math.max(1, Fg)) * 58);
      if (fcLen > 2) drawArrow(ctx, cx, yNorm, cx, yNorm - fcLen, '#059669', `Fc=${Fc.toFixed(1)}N`);
    }
    if (showLabels) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`v(t) = ${vNow.toFixed(2)} m/s · v_gh = ${vTerm.toFixed(2)} m/s`, cx - 108, 22);
    }
    return {
      primaryValue: Number(vNow.toFixed(2)),
      secondaryValue: Number(aNet.toFixed(2)),
      statusText: Math.abs(aNet) < 0.15 ? 'Đã đạt vận tốc giới hạn' : 'Đang tăng tốc giảm dần',
      graphPoint: { x: Number(time.toFixed(2)), y: Number(vNow.toFixed(2)) },
    };
  }

  if (variant === 'efficiency_machine') {
    const mass = params.mass ?? 40;
    const angleDeg = params.angle ?? 30;
    const mu = params.mu ?? 0.15;
    const rad = (angleDeg * Math.PI) / 180;
    const g = 9.8;
    const Fuseful = mass * g * Math.sin(rad);
    const Fms = mu * mass * g * Math.cos(rad);
    const Fpull = Fuseful + Fms;
    const H = Fpull > 0 ? (Fuseful / Fpull) * 100 : 100;

    const baseX = 95;
    const baseY = h - 60;
    const slopeLen = Math.min(340, w * 0.56);
    const topX = baseX + slopeLen * Math.cos(rad);
    const topY = baseY - slopeLen * Math.sin(rad);

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(topX, baseY);
    ctx.lineTo(topX, topY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.stroke();

    const u = ((time * 0.25) % 0.8) + 0.1;
    const bx = baseX + u * (topX - baseX);
    const by = baseY - u * (baseY - topY);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-rad);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-18, -28, 36, 26);
    if (showVectors) {
      drawArrow(ctx, 18, -15, 76, -15, '#059669', `F_kéo=${Fpull.toFixed(0)}N`);
    }
    ctx.restore();

    if (showLabels) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Hiệu suất mặt phẳng nghiêng: H = ${H.toFixed(1)}% (α = ${angleDeg}°, μ = ${mu})`, 24, 28);
    }
    return {
      primaryValue: Number(H.toFixed(1)),
      secondaryValue: Number(Fpull.toFixed(1)),
      graphPoint: { x: angleDeg, y: Number(H.toFixed(1)) },
    };
  }

  if (variant === 'fluid_pressure') {
    const depth = params.depth ?? 2.5;
    const rho = params.rho ?? 1000;
    const sRatio = params.areaRatio ?? 5;
    const f1 = params.force1 ?? 40;
    const g = 9.8;
    const pGauge = (rho * g * depth) / 1000; // kPa
    const f2 = f1 * sRatio;

    const tankX = 70;
    const tankW = Math.min(200, w * 0.32);
    const tankY = 55;
    const tankH = h - 100;
    const liquidLevel = tankY + 24;
    const probeY = Math.min(tankY + tankH - 18, liquidLevel + (depth / 10) * (tankH - 45));

    ctx.fillStyle = rho > 1100 ? 'rgba(245, 158, 11, 0.28)' : 'rgba(14, 165, 233, 0.25)';
    ctx.fillRect(tankX, liquidLevel, tankW, tankY + tankH - liquidLevel);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(tankX, tankY, tankW, tankH);

    // Depth sensor
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(tankX + tankW * 0.5, probeY, 9, 0, Math.PI * 2);
    ctx.fill();

    // Hydraulic press visual on right
    const px = Math.max(tankX + tankW + 50, w * 0.54);
    const py = h - 70;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px, py - 95, 36, 95);
    ctx.fillRect(px + 36, py - 30, 75, 30);
    ctx.fillRect(px + 111, py - 115, 72, 115);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.fillRect(px + 3, py - 68, 30, 65);
    ctx.fillRect(px + 33, py - 26, 80, 22);
    ctx.fillRect(px + 114, py - 88, 66, 84);

    if (showVectors) {
      drawArrow(ctx, px + 18, py - 115, px + 18, py - 75, '#0284c7', `F₁=${f1}N`);
      drawArrow(ctx, px + 147, py - 95, px + 147, py - 140, '#059669', `F₂=${f2}N`);
    }
    if (showLabels) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Độ sâu h=${depth}m · p_chất lỏng = ${pGauge.toFixed(2)} kPa`, tankX, 38);
      ctx.fillText(`Máy nén thủy lực (S₂/S₁ = ${sRatio})`, px, 38);
    }
    return {
      primaryValue: Number(pGauge.toFixed(2)),
      secondaryValue: Number(f2.toFixed(1)),
      graphPoint: { x: depth, y: Number(pGauge.toFixed(2)) },
    };
  }

  // Circular Motion & Centripetal Force
  const R = params.radius ?? 2;
  const omega = params.omega ?? 2.5;
  const m = params.mass ?? 2;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rPx = Math.min(w, h) * 0.3 * (R / 3);
  const theta = omega * time;
  const bx = cx + rPx * Math.cos(theta);
  const by = cy - rPx * Math.sin(theta);

  ctx.strokeStyle = '#94a3b8';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(bx, by);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(bx, by, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#0284c7';
  ctx.fill();

  const v = omega * R;
  const ac = omega * omega * R;
  const fc = m * ac;

  if (showVectors) {
    drawArrow(ctx, bx, by, bx - Math.sin(theta) * 50, by - Math.cos(theta) * 50, '#059669', 'v⃗');
    drawArrow(ctx, bx, by, bx - Math.cos(theta) * 55, by + Math.sin(theta) * 55, '#dc2626', 'F_ht');
  }

  return {
    primaryValue: variant === 'centripetal' ? Number(fc.toFixed(2)) : Number(v.toFixed(2)),
    secondaryValue: variant === 'centripetal' ? Number(ac.toFixed(2)) : Number(((2 * Math.PI) / omega).toFixed(2)),
    graphPoint: variant === 'centripetal' ? { x: omega, y: Number(fc.toFixed(2)) } : { x: Number(time.toFixed(2)), y: Number((R * Math.cos(theta)).toFixed(2)) },
  };
}
