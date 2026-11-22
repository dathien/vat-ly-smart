import { EngineContext, EngineFrameOutput, drawArrow, drawLabGrid } from './engineTypes';

export function renderThermoMagNuclearOpticsEngine(ec: EngineContext): EngineFrameOutput {
  const { ctx, width: w, height: h, time, dt, variant, params, showVectors, state } = ec;
  drawLabGrid(ctx, w, h);

  // 1. THERMODYNAMICS & MOLECULAR KINETIC
  if (variant === 'states_matter' || variant === 'brownian' || variant === 'phase_change') {
    if (variant === 'phase_change') {
      const mass = params.mass ?? 0.5;
      const P = params.powerW ?? 1000;
      const Q = (P * time * 12) / 1000; // accelerated kJ
      const cIce = 2.1;
      const cWater = 4.18;
      const lam = 334;
      const Lvap = 2260;
      const q1 = mass * cIce * 20;
      const q2 = q1 + mass * lam;
      const q3 = q2 + mass * cWater * 100;
      const q4 = q3 + mass * Lvap;

      let temp = -20;
      let phaseLabel = 'Nước đá nóng lên';
      if (Q < q1) {
        temp = -20 + Q / (mass * cIce);
      } else if (Q < q2) {
        temp = 0;
        phaseLabel = 'Đang nóng chảy ở 0°C';
      } else if (Q < q3) {
        temp = (Q - q2) / (mass * cWater);
        phaseLabel = 'Nước lỏng tăng nhiệt';
      } else if (Q < q4) {
        temp = 100;
        phaseLabel = 'Đang sôi hóa hơi ở 100°C';
      } else {
        temp = 100 + (Q - q4) / (mass * 2.0);
        phaseLabel = 'Hơi nước quá nhiệt';
      }

      // Draw beaker & thermometer
      const bx = w * 0.45;
      const by = h * 0.35;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx - 65, by, 130, 140);
      ctx.fillStyle = temp <= 0 ? '#bae6fd' : '#38bdf8';
      ctx.fillRect(bx - 63, by + 40, 126, 98);

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx - 50, by + 146, 100, 10);

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${phaseLabel}: ${temp.toFixed(1)} °C`, bx - 75, by - 16);

      return {
        primaryValue: Number(temp.toFixed(1)),
        secondaryValue: Number(Q.toFixed(1)),
        statusText: phaseLabel,
        graphPoint: { x: Number(time.toFixed(2)), y: Number(temp.toFixed(1)) },
      };
    }

    if (variant === 'brownian') {
      const tempC = params.tempC ?? 35;
      const T = tempC + 273.15;
      if (!state.brownian || time === 0) {
        state.brownian = { x: w * 0.5, y: h * 0.5, path: [{ x: w * 0.5, y: h * 0.5 }] };
      }
      const b = state.brownian;
      if (dt > 0) {
        const step = Math.sqrt(T / 300) * 6.5;
        b.x = Math.max(40, Math.min(w - 40, b.x + (Math.random() - 0.5) * step * 2));
        b.y = Math.max(40, Math.min(h - 40, b.y + (Math.random() - 0.5) * step * 2));
        b.path.push({ x: b.x, y: b.y });
        if (b.path.length > 260) b.path.shift();
      }
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      b.path.forEach((pt: { x: number; y: number }, i: number) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(b.x, b.y, (params.particleSize ?? 5) * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.stroke();

      const dist = Math.hypot(b.x - w * 0.5, b.y - h * 0.5);
      return {
        primaryValue: Number(dist.toFixed(1)),
        secondaryValue: Number(T.toFixed(1)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(dist.toFixed(1)) },
      };
    }

    // states_matter
    const mode = params.stateMode ?? 2;
    const tempC = params.tempC ?? 27;
    const T = tempC + 273.15;
    const vRms = Math.sqrt((3 * 8.31 * T) / 0.028);

    if (!state.mol || state.molMode !== mode) {
      state.molMode = mode;
      state.mol = Array.from({ length: 42 }, (_, idx) => ({
        x: 90 + (idx % 7) * 52,
        y: 60 + Math.floor(idx / 7) * 42,
        vx: (Math.random() - 0.5) * 140,
        vy: (Math.random() - 0.5) * 140,
        ox: w * 0.35 + (idx % 7) * 32,
        oy: h * 0.3 + Math.floor(idx / 7) * 32,
      }));
    }
    const speedScale = Math.sqrt(Math.max(10, T) / 300);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(50, 35, w - 100, h - 70);

    state.mol.forEach((m: any, i: number) => {
      if (mode === 0) {
        m.x = m.ox + Math.sin(time * 12 * speedScale + i) * 3 * speedScale;
        m.y = m.oy + Math.cos(time * 14 * speedScale + i * 2) * 3 * speedScale;
      } else {
        const factor = mode === 1 ? 0.35 : 1.0;
        m.x += m.vx * dt * speedScale * factor;
        m.y += m.vy * dt * speedScale * factor;
        if (m.x < 65 || m.x > w - 65) m.vx *= -1;
        if (m.y < 50 || m.y > h - 50) m.vy *= -1;
        m.x = Math.max(65, Math.min(w - 65, m.x));
        m.y = Math.max(50, Math.min(h - 50, m.y));
      }
      ctx.beginPath();
      ctx.arc(m.x, m.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = mode === 0 ? '#0284c7' : mode === 1 ? '#0891b2' : '#dc2626';
      ctx.fill();
    });

    return {
      primaryValue: Number(T.toFixed(1)),
      secondaryValue: Number(vRms.toFixed(1)),
      graphPoint: { x: Number(T.toFixed(0)), y: Number((1.5 * 1.38 * T * 0.01).toFixed(2)) },
    };
  }

  // 2. IDEAL GAS & FIRST LAW
  if (variant === 'first_law' || variant === 'boyle' || variant === 'charles' || variant === 'ideal_gas') {
    if (variant === 'first_law') {
      const Q = params.heatQ ?? 400;
      const A = params.workA ?? -150;
      const dU = A + Q;
      const pistonOffset = Math.max(-50, Math.min(50, -A * 0.08));

      const cx = w * 0.5;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 80, 60, 160, 220);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
      ctx.fillRect(cx - 78, 130 + pistonOffset, 156, 148 - pistonOffset);
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 78, 114 + pistonOffset, 156, 16);

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Q = ${Q} J  |  A = ${A} J  ⇒  ΔU = ${dU} J`, cx - 105, 45);
      return {
        primaryValue: dU,
        secondaryValue: Number((4 + pistonOffset * 0.04).toFixed(2)),
        graphPoint: { x: 4, y: 100 },
      };
    }

    const n = params.moles ?? 0.2;
    const T = (params.tempC ?? 27) + 273.15;
    const R = 8.31;
    let V = params.volume ?? 4;
    let P = (n * R * T) / V;
    if (variant === 'charles') {
      const pAtm = params.pressureAtm ?? 1;
      P = pAtm * 101.3;
      V = (n * R * T) / P;
    }

    const cylX = w * 0.45;
    const cylH = 220;
    const pistonY = 60 + cylH - Math.min(200, Math.max(30, (V / 8) * 190));

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(cylX - 75, 60, 150, cylH);
    ctx.fillStyle = 'rgba(2, 132, 199, 0.16)';
    ctx.fillRect(cylX - 73, pistonY, 146, 60 + cylH - pistonY);
    ctx.fillStyle = '#334155';
    ctx.fillRect(cylX - 73, pistonY - 14, 146, 14);

    // Animated gas molecules inside piston
    for (let i = 0; i < 20; i++) {
      const mx = cylX - 60 + ((Math.sin(time * 3 + i * 7) * 0.5 + 0.5) * 120);
      const my = pistonY + 8 + ((Math.cos(time * 3.7 + i * 5) * 0.5 + 0.5) * (60 + cylH - pistonY - 16));
      ctx.beginPath();
      ctx.arc(mx, my, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
    }

    return {
      primaryValue: variant === 'charles' ? Number(V.toFixed(2)) : Number(P.toFixed(1)),
      secondaryValue: variant === 'boyle' ? Number((P * V).toFixed(1)) : variant === 'charles' ? Number(T.toFixed(1)) : Number((1.5 * n * R * T).toFixed(1)),
      graphPoint: variant === 'boyle' ? { x: Number(V.toFixed(2)), y: Number(P.toFixed(1)) } : variant === 'charles' ? { x: Number(T.toFixed(1)), y: Number(V.toFixed(2)) } : { x: Number(T.toFixed(1)), y: Number(P.toFixed(1)) },
    };
  }

  // 3. MAGNETISM & LORENTZ
  if (variant === 'magnetic_field' || variant === 'ampere_force' || variant === 'lorentz') {
    if (variant === 'magnetic_field') {
      const src = params.sourceType ?? 0;
      const I = params.current ?? 5;
      const cx = w * 0.5;
      const cy = h * 0.5;

      if (src === 0) {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cx - 75, cy - 22, 75, 44);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(cx, cy - 22, 75, 44);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 16px "Be Vietnam Pro", sans-serif';
        ctx.fillText('N', cx - 45, cy + 6);
        ctx.fillText('S', cx + 32, cy + 6);
      } else if (src === 1) {
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fillStyle = '#d97706';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 16px "Be Vietnam Pro", sans-serif';
        ctx.fillText(I >= 0 ? '•' : '×', cx - 5, cy + 6);
        for (let r = 45; r <= 135; r += 30) {
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.5)';
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        for (let i = -3; i <= 3; i++) {
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(cx + i * 26, cy, 10, 48, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawArrow(ctx, cx - 120, cy, cx + 120, cy, '#0284c7', 'B⃗ đều');
      }

      const probeX = ec.pointer.x > 0 ? ec.pointer.x : cx + 90;
      const probeY = ec.pointer.y > 0 ? ec.pointer.y : cy - 70;
      const ang = Math.atan2(probeY - cy, probeX - cx);
      ctx.save();
      ctx.translate(probeX, probeY);
      ctx.rotate(ang);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const rCm = Math.max(2, Math.hypot(probeX - cx, probeY - cy) / 10);
      const B_mT = Math.abs(I) * (src === 2 ? 0.6 : 0.2) * (10 / rCm);
      return {
        primaryValue: Number(B_mT.toFixed(2)),
        secondaryValue: Number(((ang * 180) / Math.PI).toFixed(1)),
        graphPoint: { x: Number(rCm.toFixed(1)), y: Number(B_mT.toFixed(2)) },
      };
    }

    if (variant === 'ampere_force') {
      const B = params.bField ?? 0.4;
      const I = params.current ?? 4;
      const lCm = params.wireLen ?? 15;
      const ang = ((params.angle ?? 90) * Math.PI) / 180;
      const F_mN = B * I * (lCm / 100) * Math.sin(ang) * 1000;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.fillStyle = '#fee2e2';
      ctx.fillRect(cx - 120, cy - 80, 240, 160);
      ctx.strokeStyle = '#dc2626';
      ctx.strokeRect(cx - 120, cy - 80, 240, 160);
      drawArrow(ctx, cx - 90, cy - 55, cx + 90, cy - 55, '#0284c7', 'B⃗');

      const dx = Math.cos(ang) * 70;
      const dy = -Math.sin(ang) * 70;
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();

      if (showVectors && F_mN > 0.1) {
        drawArrow(ctx, cx, cy, cx, cy - Math.min(90, F_mN * 0.15), '#059669', `F=${F_mN.toFixed(1)} mN`, 3);
      }
      return {
        primaryValue: Number(F_mN.toFixed(1)),
        secondaryValue: Number((B * I * (lCm / 100) * 1000).toFixed(1)),
        graphPoint: { x: I, y: Number(F_mN.toFixed(1)) },
      };
    }

    // Lorentz circular motion
    const B = params.bField ?? 6;
    const v = params.vSpeed ?? 5;
    const sign = params.chargeSign ?? 1;
    const R_cm = (v * 10) / B;
    const rPx = Math.min(h * 0.38, Math.max(25, R_cm * 8));
    const cx = w * 0.5;
    const cy = h * 0.5;

    ctx.fillStyle = '#0284c7';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    for (let x = 60; x < w - 60; x += 60) {
      for (let y = 50; y < h - 50; y += 60) {
        ctx.fillText('×', x, y);
      }
    }

    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();

    const theta = sign * time * (v / Math.max(1, R_cm)) * 4;
    const px = cx + rPx * Math.cos(theta);
    const py = cy + rPx * Math.sin(theta);
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = sign > 0 ? '#dc2626' : '#0284c7';
    ctx.fill();

    return {
      primaryValue: Number(R_cm.toFixed(2)),
      secondaryValue: Number((B * 1.5).toFixed(2)),
      graphPoint: { x: B, y: Number(R_cm.toFixed(2)) },
    };
  }

  // 4. INDUCTION & AC
  if (variant === 'faraday_lenz' || variant === 'ac_generator' || variant === 'transformer' || variant === 'rlc_ac') {
    if (variant === 'faraday_lenz') {
      const N = params.turns ?? 80;
      const B0 = params.magStrength ?? 0.8;
      const f = params.autoSpeed ?? 1;
      const magX = ec.pointer.down ? ec.pointer.x : w * 0.36 + Math.sin(2 * Math.PI * f * time) * 85;
      const coilX = w * 0.62;
      const cy = h * 0.5;
      const dist = Math.max(20, Math.abs(coilX - magX));
      const flux = (N * B0 * 1500) / (dist * dist + 1800);
      const prevDist = Math.abs(coilX - (w * 0.36 + Math.sin(2 * Math.PI * f * (time - 0.02)) * 85));
      const prevFlux = (N * B0 * 1500) / (prevDist * prevDist + 1800);
      const emf = -((flux - prevFlux) / 0.02);

      // Coil
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(coilX + i * 12, cy, 8, 52, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Magnet
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(magX - 65, cy - 20, 45, 40);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(magX - 20, cy - 20, 45, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px "Be Vietnam Pro", sans-serif';
      ctx.fillText('S', magX - 48, cy + 5);
      ctx.fillText('N', magX - 2, cy + 5);

      return {
        primaryValue: Number(flux.toFixed(2)),
        secondaryValue: Number(emf.toFixed(1)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(emf.toFixed(1)) },
      };
    }

    if (variant === 'ac_generator') {
      const f = params.freq ?? 2;
      const B = params.bField ?? 0.5;
      const N = params.turns ?? 100;
      const omega = 2 * Math.PI * f;
      const E0 = omega * N * B * 0.02;
      const eNow = E0 * Math.sin(omega * time);

      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - 150, cy - 45, 45, 90);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(cx + 105, cy - 45, 45, 90);

      const projW = Math.cos(omega * time) * 55;
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 4;
      ctx.strokeRect(cx - projW, cy - 40, projW * 2, 80);

      return {
        primaryValue: Number(eNow.toFixed(2)),
        secondaryValue: Number((E0 / Math.SQRT2).toFixed(2)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(eNow.toFixed(2)) },
      };
    }

    if (variant === 'transformer') {
      const u1 = params.u1 ?? 220;
      const n1 = params.n1 ?? 400;
      const n2 = params.n2 ?? 800;
      const u2 = (u1 * n2) / n1;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 22;
      ctx.strokeRect(cx - 110, cy - 70, 220, 140);

      ctx.fillStyle = '#0284c7';
      for (let i = 0; i < Math.min(10, Math.round(n1 / 100)); i++) {
        ctx.fillRect(cx - 128, cy - 50 + i * 11, 36, 7);
      }
      ctx.fillStyle = '#dc2626';
      for (let i = 0; i < Math.min(10, Math.round(n2 / 120)); i++) {
        ctx.fillRect(cx + 92, cy - 50 + i * 11, 36, 7);
      }

      return {
        primaryValue: Number(u2.toFixed(1)),
        secondaryValue: Number((n2 / n1).toFixed(2)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number((u2 * Math.SQRT2 * Math.sin(time * 8)).toFixed(1)) },
      };
    }

    // rlc_ac
    const f = params.freq ?? 50;
    const R = params.res ?? 50;
    const L = (params.indMh ?? 200) * 1e-3;
    const C = (params.capUf ?? 50) * 1e-6;
    const omega = 2 * Math.PI * f;
    const ZL = omega * L;
    const ZC = 1 / (omega * C);
    const Z = Math.sqrt(R * R + Math.pow(ZL - ZC, 2));
    const cosPhi = R / Z;
    const I = 100 / Z;

    const ox = w * 0.32;
    const oy = h * 0.55;
    drawArrow(ctx, ox, oy, ox + R * 1.4, oy, '#0f172a', 'R');
    drawArrow(ctx, ox, oy, ox, oy - ZL * 1.4, '#0284c7', 'Z_L');
    drawArrow(ctx, ox, oy, ox, oy + ZC * 1.4, '#059669', 'Z_C');
    drawArrow(ctx, ox, oy, ox + R * 1.4, oy - (ZL - ZC) * 1.4, '#dc2626', 'Z');

    return {
      primaryValue: Number(Z.toFixed(2)),
      secondaryValue: Number(cosPhi.toFixed(3)),
      graphPoint: { x: f, y: Number(I.toFixed(2)) },
    };
  }

  // 5. NUCLEAR PHYSICS
  if (variant === 'isotopes' || variant === 'binding_energy' || variant === 'radiation_types' || variant === 'half_life' || variant === 'fission_fusion') {
    if (variant === 'half_life') {
      const T = params.halfLife ?? 6;
      const n0 = params.n0 ?? 200;
      if (!state.decay || state.decayN0 !== n0 || state.decayT !== T || time === 0) {
        state.decayN0 = n0;
        state.decayT = T;
        state.decay = Array.from({ length: n0 }, () => ({
          x: 60 + Math.random() * (w - 120),
          y: 45 + Math.random() * (h - 90),
          decayTime: (-T / Math.LN2) * Math.log(Math.max(1e-6, Math.random())),
        }));
      }
      let alive = 0;
      state.decay.forEach((p: any) => {
        const isAlive = time < p.decayTime;
        if (isAlive) alive++;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = isAlive ? '#0284c7' : '#cbd5e1';
        ctx.fill();
      });
      return {
        primaryValue: alive,
        secondaryValue: n0 - alive,
        graphPoint: { x: Number(time.toFixed(2)), y: alive },
      };
    }

    if (variant === 'radiation_types') {
      const B = params.bField ?? 0.8;
      const shield = params.shieldLevel ?? 0;
      const sx = 80;
      const sy = h * 0.5;
      ctx.fillStyle = '#334155';
      ctx.fillRect(sx - 25, sy - 25, 45, 50);

      if (shield > 0) {
        ctx.fillStyle = shield === 1 ? '#fef3c7' : shield === 2 ? '#cbd5e1' : '#475569';
        ctx.fillRect(sx + 60, sy - 70, 12, 140);
      }

      // Gamma (straight)
      if (shield < 3) {
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx + 20, sy);
        ctx.lineTo(w - 50, sy);
        ctx.stroke();
      }
      // Alpha (slight upward)
      if (shield < 1) {
        ctx.strokeStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(sx + 20, sy);
        ctx.quadraticCurveTo(w * 0.5, sy - 10, w - 50, sy - B * 35);
        ctx.stroke();
      }
      // Beta (strong downward)
      if (shield < 2) {
        ctx.strokeStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(sx + 20, sy);
        ctx.quadraticCurveTo(w * 0.45, sy + 15, w - 50, sy + B * 110);
        ctx.stroke();
      }

      return {
        primaryValue: Number((B * 4.5).toFixed(2)),
        secondaryValue: shield === 0 ? 100 : shield === 1 ? 68 : shield === 2 ? 35 : 8,
        graphPoint: { x: shield, y: shield === 0 ? 100 : shield === 1 ? 68 : shield === 2 ? 35 : 8 },
      };
    }

    if (variant === 'fission_fusion') {
      const mode = params.reactionMode ?? 0;
      const rod = params.controlRod ?? 40;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const kEff = Math.max(0.2, 2.2 - rod * 0.02);

      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fillStyle = mode === 0 ? '#0284c7' : '#f59e0b';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.fillText(mode === 0 ? '²³⁵U' : 'D+T', cx - 15, cy + 5);

      const nPhase = (time * 1.4) % 2;
      const nx = 90 + nPhase * (cx - 110);
      ctx.beginPath();
      ctx.arc(nx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      return {
        primaryValue: mode === 0 ? 200 : 17.6,
        secondaryValue: Number(kEff.toFixed(2)),
        graphPoint: { x: Number(time.toFixed(1)), y: Number((kEff * 100).toFixed(1)) },
      };
    }

    // isotopes & binding_energy
    const Z = params.protons ?? 6;
    const N = params.neutrons ?? 6;
    const A = variant === 'binding_energy' ? (params.massNumberA ?? 56) : Z + N;
    const R_fm = 1.2 * Math.cbrt(A);
    const wLkr = 8.8 - Math.abs(A - 56) * 0.015 - (A < 16 ? (16 - A) * 0.35 : 0);

    const cx = w * 0.5;
    const cy = h * 0.5;
    for (let i = 0; i < Math.min(36, A); i++) {
      const ang = i * 2.399;
      const rad = Math.sqrt(i + 1) * 8;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 6, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#0284c7';
      ctx.fill();
    }

    return {
      primaryValue: variant === 'binding_energy' ? Number(Math.max(1.1, wLkr).toFixed(2)) : A,
      secondaryValue: Number(R_fm.toFixed(2)),
      graphPoint: { x: A, y: Number(Math.max(1.1, wLkr).toFixed(2)) },
    };
  }

  // 6. OPTICS & KEPLER / CHAOS / CYCLOTRON
  if (variant === 'refraction_tir' || variant === 'lenses' || variant === 'prism_dispersion') {
    if (variant === 'refraction_tir') {
      const incDeg = params.incAngle ?? 35;
      const n1 = params.n1 ?? 1.5;
      const n2 = params.n2 ?? 1.0;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.fillRect(0, 0, w, cy);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.fillRect(0, cy, w, cy);

      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(cx, 25);
      ctx.lineTo(cx, h - 25);
      ctx.stroke();
      ctx.setLineDash([]);

      const incRad = (incDeg * Math.PI) / 180;
      const sinR = (n1 / n2) * Math.sin(incRad);
      const isTIR = sinR > 1;
      const rDeg = isTIR ? incDeg : (Math.asin(sinR) * 180) / Math.PI;
      const igh = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : 90;

      // Incident ray
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.sin(incRad) * 160, cy - Math.cos(incRad) * 160);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      // Reflected ray
      ctx.strokeStyle = isTIR ? '#dc2626' : 'rgba(220, 38, 38, 0.35)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(incRad) * 160, cy - Math.cos(incRad) * 160);
      ctx.stroke();

      if (!isTIR) {
        const rRad = (rDeg * Math.PI) / 180;
        ctx.strokeStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.sin(rRad) * 160, cy + Math.cos(rRad) * 160);
        ctx.stroke();
      }

      return {
        primaryValue: Number(rDeg.toFixed(1)),
        secondaryValue: Number(igh.toFixed(1)),
        statusText: isTIR ? 'Xảy ra PHẢN XẠ TOÀN PHẦN!' : 'Khúc xạ ánh sáng qua mặt phân cách',
        graphPoint: { x: incDeg, y: Number(rDeg.toFixed(1)) },
      };
    }

    if (variant === 'lenses') {
      const f = params.focal ?? 16;
      const d = params.objDist ?? 28;
      const objH = params.objHeight ?? 6;
      const dPrime = d === f ? 999 : (d * f) / (d - f);
      const kMag = -dPrime / d;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = 5.5;

      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(30, cy);
      ctx.lineTo(w - 30, cy);
      ctx.stroke();

      // Lens
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 95);
      ctx.lineTo(cx, cy + 95);
      ctx.stroke();

      const ox = cx - d * scale;
      const oy = cy - objH * scale;
      drawArrow(ctx, ox, cy, ox, oy, '#059669', 'AB');

      if (Math.abs(dPrime) < 400) {
        const ix = cx + dPrime * scale;
        const iy = cy - objH * kMag * scale;
        drawArrow(ctx, ix, cy, ix, iy, dPrime > 0 ? '#dc2626' : '#d97706', "A'B'");

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(cx, oy);
        ctx.lineTo(ix, iy);
        ctx.moveTo(ox, oy);
        ctx.lineTo(ix, iy);
        ctx.stroke();
      }

      return {
        primaryValue: Number(dPrime.toFixed(2)),
        secondaryValue: Number(Math.abs(kMag).toFixed(2)),
        graphPoint: { x: d, y: Number(dPrime.toFixed(1)) },
      };
    }

    // Prism dispersion
    const A = params.prismAngle ?? 60;
    const disp = params.dispersion ?? 1.5;
    const cx = w * 0.45;
    const cy = h * 0.52;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 75);
    ctx.lineTo(cx - 70, cy + 60);
    ctx.lineTo(cx + 70, cy + 60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(50, cy + 15);
    ctx.lineTo(cx - 32, cy - 10);
    ctx.stroke();

    const colors = ['#dc2626', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#7c3aed'];
    colors.forEach((c, idx) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + 32, cy - 5 + idx * 2);
      ctx.lineTo(w - 50, cy - 10 + idx * 14 * disp);
      ctx.stroke();
    });

    const dRed = (1.51 - 1) * A;
    const dViolet = (1.54 - 1) * A * disp * 0.7;
    return {
      primaryValue: Number(dRed.toFixed(1)),
      secondaryValue: Number(dViolet.toFixed(1)),
      graphPoint: { x: 450, y: Number(dViolet.toFixed(1)) },
    };
  }

  // Kepler, Double Pendulum, Cyclotron
  if (variant === 'kepler') {
    const e = params.eccentricity ?? 0.45;
    const aAU = params.semiMajor ?? 1.2;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const aPx = 115 * aAU;
    const bPx = aPx * Math.sqrt(1 - e * e);
    const cPx = aPx * e;

    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, aPx, bPx, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sun at focus
    ctx.beginPath();
    ctx.arc(cx - cPx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();

    const E = time * 1.4;
    const px = cx + aPx * Math.cos(E);
    const py = cy + bPx * Math.sin(E);
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();

    const rAU = aAU * (1 - e * Math.cos(E));
    const speedKm = 29.8 * Math.sqrt(2 / rAU - 1 / aAU);
    return {
      primaryValue: Number(rAU.toFixed(3)),
      secondaryValue: Number(speedKm.toFixed(2)),
      graphPoint: { x: Number(time.toFixed(2)), y: Number(speedKm.toFixed(2)) },
    };
  }

  if (variant === 'double_pendulum') {
    const t1 = ((params.theta1 ?? 120) * Math.PI) / 180;
    const t2 = ((params.theta2 ?? 135) * Math.PI) / 180;
    const ratio = params.ratio ?? 1.0;

    if (!state.dp || time === 0) {
      state.dp = { a1: t1, a2: t2, w1: 0, w2: 0, b1: t1 + 0.01, b2: t2, wb1: 0, wb2: 0, trail: [] };
    }
    const dp = state.dp;
    const g = 9.8;
    const m1 = 1;
    const m2 = ratio;
    const l1 = 1;
    const l2 = 1;
    const stepPendulum = (a1: number, a2: number, w1: number, w2: number, hDt: number) => {
      const num1 = -g * (2 * m1 + m2) * Math.sin(a1) - m2 * g * Math.sin(a1 - 2 * a2) - 2 * Math.sin(a1 - a2) * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * Math.cos(a1 - a2));
      const den1 = l1 * (2 * m1 + m2 - m2 * Math.cos(2 * a1 - 2 * a2));
      const num2 = 2 * Math.sin(a1 - a2) * (w1 * w1 * l1 * (m1 + m2) + g * (m1 + m2) * Math.cos(a1) + w2 * w2 * l2 * m2 * Math.cos(a1 - a2));
      const den2 = l2 * (2 * m1 + m2 - m2 * Math.cos(2 * a1 - 2 * a2));
      const nw1 = w1 + (num1 / den1) * hDt;
      const nw2 = w2 + (num2 / den2) * hDt;
      return [a1 + nw1 * hDt, a2 + nw2 * hDt, nw1, nw2];
    };
    if (dt > 0) {
      const sub = 4;
      const sdt = Math.min(0.02, dt) / sub;
      for (let s = 0; s < sub; s++) {
        [dp.a1, dp.a2, dp.w1, dp.w2] = stepPendulum(dp.a1, dp.a2, dp.w1, dp.w2, sdt);
        [dp.b1, dp.b2, dp.wb1, dp.wb2] = stepPendulum(dp.b1, dp.b2, dp.wb1, dp.wb2, sdt);
      }
    }

    const cx = w * 0.5;
    const cy = h * 0.42;
    const Lpx = 85;
    const x1 = cx + Lpx * Math.sin(dp.a1);
    const y1 = cy + Lpx * Math.cos(dp.a1);
    const x2 = x1 + Lpx * Math.sin(dp.a2);
    const y2 = y1 + Lpx * Math.cos(dp.a2);

    dp.trail.push({ x: x2, y: y2 });
    if (dp.trail.length > 160) dp.trail.shift();

    ctx.strokeStyle = 'rgba(2, 132, 199, 0.35)';
    ctx.beginPath();
    dp.trail.forEach((pt: any, i: number) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Ghost comparison pendulum
    const gx1 = cx + Lpx * Math.sin(dp.b1);
    const gy1 = cy + Lpx * Math.cos(dp.b1);
    const gx2 = gx1 + Lpx * Math.sin(dp.b2);
    const gy2 = gy1 + Lpx * Math.cos(dp.b2);
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(gx1, gy1);
    ctx.lineTo(gx2, gy2);
    ctx.stroke();

    const diffDeg = Math.abs(((dp.a2 - dp.b2) * 180) / Math.PI);
    return {
      primaryValue: Number(diffDeg.toFixed(1)),
      secondaryValue: Number((10 * (1 + ratio)).toFixed(1)),
      graphPoint: { x: Number(time.toFixed(2)), y: Number(((dp.a2 * 180) / Math.PI).toFixed(1)) },
    };
  }

  if (variant === 'rectifier_ac_dc') {
    const fullWave = (params.bridgeMode ?? 1) === 1;
    const capSmooth = params.capFactor ?? 0.5;
    const U0 = params.ampV ?? 12;
    const plotLeft = 40;
    const plotW = w - 80;
    const midY = h * 0.58;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    for (let px = 0; px <= plotW; px += 3) {
      const ang = (px / plotW) * Math.PI * 6 - time * 4;
      const y = midY - Math.sin(ang) * 75;
      if (px === 0) ctx.moveTo(plotLeft + px, y);
      else ctx.lineTo(plotLeft + px, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let vSum = 0;
    let count = 0;
    let lastV = 0;
    for (let px = 0; px <= plotW; px += 2) {
      const ang = (px / plotW) * Math.PI * 6 - time * 4;
      const raw = Math.sin(ang);
      const rectV = fullWave ? Math.abs(raw) : Math.max(0, raw);
      const filtered = rectV + (1 - rectV) * capSmooth * (fullWave ? 0.82 : 0.6);
      vSum += filtered * U0;
      count += 1;
      lastV = filtered * U0;
      const y = midY - filtered * 75;
      if (px === 0) ctx.moveTo(plotLeft + px, y);
      else ctx.lineTo(plotLeft + px, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(
      fullWave ? 'Chỉnh lưu cầu 4 Diode (cả chu kì) + Tụ lọc C' : 'Chỉnh lưu 1 Diode (nửa chu kì) + Tụ lọc C',
      plotLeft,
      36
    );
    const avgV = count > 0 ? vSum / count : 0;
    return {
      primaryValue: Number(avgV.toFixed(2)),
      secondaryValue: Number((U0 * (1 - capSmooth * 0.75)).toFixed(2)),
      graphPoint: { x: Number(time.toFixed(2)), y: Number(lastV.toFixed(2)) },
    };
  }

  if (variant === 'medical_xray') {
    const kv = params.tubeKV ?? 80;
    const thickness = params.boneThickness ?? 3;
    const muTissue = 0.08;
    const muBone = 0.45 * (80 / kv);
    const Ibone = 100 * Math.exp(-muBone * thickness);
    const Itissue = 100 * Math.exp(-muTissue * thickness);

    const cx = w * 0.5;
    const cy = h * 0.52;
    ctx.fillStyle = '#334155';
    ctx.fillRect(45, cy - 35, 70, 70);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(115, cy - 12, 16, 24);

    ctx.strokeStyle = 'rgba(14, 165, 233, 0.5)';
    ctx.lineWidth = 2;
    for (let dy = -48; dy <= 48; dy += 16) {
      ctx.beginPath();
      ctx.moveTo(131, cy);
      ctx.lineTo(w - 70, cy + dy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(251, 146, 60, 0.32)';
    ctx.fillRect(cx - 40, cy - 68, 80, 136);
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#64748b';
    ctx.fillRect(cx - 12 - thickness * 3, cy - 28, 24 + thickness * 6, 56);
    ctx.strokeRect(cx - 12 - thickness * 3, cy - 28, 24 + thickness * 6, 56);

    const filmX = w - 68;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(filmX, cy - 75, 24, 150);
    ctx.fillStyle = `rgba(248, 250, 252, ${Math.max(0.15, 1 - Ibone / 100)})`;
    ctx.fillRect(filmX + 4, cy - 26, 16, 52);

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`Ống tia X (${kv} kV) · Độ truyền qua xương: ${Ibone.toFixed(1)}% | Mô mềm: ${Itissue.toFixed(1)}%`, 45, 34);
    return {
      primaryValue: Number(Ibone.toFixed(1)),
      secondaryValue: Number((1240 / kv).toFixed(4)),
      graphPoint: { x: kv, y: Number(Ibone.toFixed(1)) },
    };
  }

  if (variant === 'photoelectric') {
    const lambdaNm = params.lambdaNm ?? 360;
    const workEv = params.workFunc ?? 2.2;
    const uStop = params.uAK ?? 0;
    const ePhotonEv = 1240 / lambdaNm;
    const ekMax = Math.max(0, ePhotonEv - workEv);
    const emits = ePhotonEv >= workEv;
    const currentMa = emits && uStop > -ekMax ? Number(((ekMax + Math.min(2, uStop)) * 1.4).toFixed(2)) : 0;

    const cx = w * 0.5;
    const cy = h * 0.54;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 140, cy - 65, 280, 130);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(cx - 115, cy - 45, 14, 90);
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx + 100, cy - 45, 14, 90);

    const hue = Math.max(210, Math.min(310, 310 - (lambdaNm - 200) * 0.25));
    ctx.strokeStyle = `hsl(${hue}, 85%, 55%)`;
    for (let i = 0; i < 4; i++) {
      const shift = ((time * 90 + i * 40) % 120) - 60;
      ctx.beginPath();
      ctx.moveTo(cx - 210 + shift, cy - 85 + i * 16);
      ctx.lineTo(cx - 120, cy - 25 + i * 16);
      ctx.stroke();
    }

    if (emits && uStop > -ekMax) {
      ctx.fillStyle = '#f59e0b';
      for (let i = 0; i < 6; i++) {
        const progress = (time * (0.4 + ekMax * 0.12) + i * 0.17) % 1;
        const ex = cx - 98 + progress * 195;
        const ey = cy - 25 + i * 10;
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(
      `λ = ${lambdaNm}nm (ε = ${ePhotonEv.toFixed(2)} eV) | Công thoát A = ${workEv} eV → ${
        emits ? 'CÓ QUANG ĐIỆN' : 'CHƯA ĐẠT GIỚI HẠN λ₀'
      }`,
      36,
      36
    );
    return {
      primaryValue: Number(ekMax.toFixed(2)),
      secondaryValue: currentMa,
      statusText: emits ? `λ ≤ λ₀ (${(1240 / workEv).toFixed(0)} nm): Bật quang electron` : 'Không có quang electron',
      graphPoint: { x: lambdaNm, y: Number(ekMax.toFixed(2)) },
    };
  }

  // Cyclotron
  const B = params.bField ?? 1.2;
  const U = params.deeVoltage ?? 35;
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.fillStyle = 'rgba(2, 132, 199, 0.12)';
  ctx.beginPath();
  ctx.arc(cx - 8, cy, 130, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 8, cy, 130, -Math.PI / 2, Math.PI / 2);
  ctx.fill();

  const loops = (time * 1.8) % 6.5;
  const rNow = 16 + loops * 17;
  const theta = loops * Math.PI * 2;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) {
    const t = (i / 140) * theta;
    const rad = 16 + (t / (Math.PI * 2)) * 17;
    const sx = cx + rad * Math.cos(t);
    const sy = cy + rad * Math.sin(t);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  const px = cx + rNow * Math.cos(theta);
  const py = cy + rNow * Math.sin(theta);
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#dc2626';
  ctx.fill();

  const keMeV = (loops * 2 * U) / 1000 * B;
  return {
    primaryValue: Number(keMeV.toFixed(3)),
    secondaryValue: Number((rNow * 0.4).toFixed(1)),
    graphPoint: { x: Number(loops.toFixed(1)), y: Number(keMeV.toFixed(3)) },
  };
}
