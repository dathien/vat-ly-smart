import { EngineContext, EngineFrameOutput, drawArrow, drawLabGrid } from './engineTypes';

export function renderWavesAndElectroEngine(ec: EngineContext): EngineFrameOutput {
  const { ctx, width: w, height: h, time, variant, params, showVectors, showLabels } = ec;
  drawLabGrid(ctx, w, h);

  // 1. OSCILLATION VARIANTS
  if (
    variant === 'shm' ||
    variant === 'spring_pendulum' ||
    variant === 'simple_pendulum' ||
    variant === 'xva_graphs' ||
    variant === 'phasor' ||
    variant === 'energy' ||
    variant === 'damped' ||
    variant === 'resonance'
  ) {
    if (variant === 'simple_pendulum') {
      const l = params.length ?? 1.0;
      const g = params.gravity ?? 9.8;
      const a0Deg = params.angle0 ?? 8;
      const omega = Math.sqrt(g / l);
      const T = (2 * Math.PI) / omega;
      const alpha = ((a0Deg * Math.PI) / 180) * Math.cos(omega * time);

      const pivotX = w * 0.5;
      const pivotY = 55;
      const lenPx = Math.min(h * 0.65, l * 110 + 70);
      const bx = pivotX + lenPx * Math.sin(alpha);
      const by = pivotY + lenPx * Math.cos(alpha);

      ctx.fillStyle = '#334155';
      ctx.fillRect(pivotX - 50, pivotY - 10, 100, 10);

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, pivotY + lenPx + 20);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#0284c7';
      ctx.fill();

      if (showVectors) {
        drawArrow(ctx, bx, by, bx, by + 45, '#dc2626', 'P');
        drawArrow(ctx, bx, by, bx - 40 * Math.sin(alpha), by - 40 * Math.cos(alpha), '#059669', 'T');
      }

      const degNow = (alpha * 180) / Math.PI;
      return {
        primaryValue: Number(degNow.toFixed(2)),
        secondaryValue: Number(T.toFixed(3)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(degNow.toFixed(2)) },
      };
    }

    if (variant === 'resonance') {
      const f0 = params.f0 ?? 2.5;
      const fDrive = params.fDrive ?? 2.5;
      const b = params.damping ?? 0.25;
      const omegaDrive = 2 * Math.PI * fDrive;
      const omega0 = 2 * Math.PI * f0;
      const ampSteady = 14 / Math.sqrt(Math.pow(1 - Math.pow(fDrive / f0, 2), 2) + Math.pow((b * fDrive) / f0, 2));
      const ampClamped = Math.min(22, ampSteady);
      const x = ampClamped * Math.cos(omegaDrive * time);

      const cy = h * 0.38;
      const cx = w * 0.5 + x * 6;

      ctx.fillStyle = '#334155';
      ctx.fillRect(60, cy - 16, 16, 32);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(76, cy);
      for (let i = 1; i <= 12; i++) {
        ctx.lineTo(76 + ((cx - 76) * i) / 13, cy + (i % 2 === 0 ? -12 : 12));
      }
      ctx.lineTo(cx, cy);
      ctx.stroke();

      ctx.fillStyle = Math.abs(fDrive - f0) < 0.25 ? '#dc2626' : '#0284c7';
      ctx.fillRect(cx - 20, cy - 20, 40, 40);

      // Resonance curve below
      const gx0 = 80;
      const gy0 = h * 0.85;
      const gw = w - 160;
      const gh = h * 0.3;
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(gx0, gy0 - gh);
      ctx.lineTo(gx0, gy0);
      ctx.lineTo(gx0 + gw, gy0);
      ctx.stroke();

      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const ff = 0.5 + (i / 80) * 5.5;
        const aa = Math.min(22, 14 / Math.sqrt(Math.pow(1 - Math.pow(ff / f0, 2), 2) + Math.pow((b * ff) / f0, 2)));
        const px = gx0 + ((ff - 0.5) / 5.5) * gw;
        const py = gy0 - (aa / 22) * gh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const curPx = gx0 + ((fDrive - 0.5) / 5.5) * gw;
      const curPy = gy0 - (ampClamped / 22) * gh;
      ctx.beginPath();
      ctx.arc(curPx, curPy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626';
      ctx.fill();

      return {
        primaryValue: Number(ampClamped.toFixed(2)),
        secondaryValue: Number(Math.abs(fDrive - f0).toFixed(2)),
        statusText: Math.abs(fDrive - f0) < 0.2 ? 'Đang xảy ra CỘNG HƯỞNG!' : 'Dao động cưỡng bức ổn định',
        graphPoint: { x: fDrive, y: Number(ampClamped.toFixed(2)) },
      };
    }

    // SHM, spring_pendulum, xva_graphs, phasor, energy, damped
    const amp = params.amp ?? 10;
    const k = params.k ?? 40;
    const m = params.mass ?? 0.5;
    const omega = variant === 'spring_pendulum' || variant === 'energy' ? Math.sqrt(k / m) : (params.omega ?? 3.5);
    const phi = params.phi ?? 0;
    const gamma = variant === 'damped' ? (params.damping ?? 0.25) : 0;

    const env = Math.exp(-gamma * time);
    const phase = omega * time + phi;
    const x = amp * env * Math.cos(phase);
    const v = -omega * amp * env * Math.sin(phase);
    const a = -omega * omega * x;

    if (variant === 'phasor') {
      const cx = w * 0.34;
      const cy = h * 0.5;
      const R = 95;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - R - 20, cy);
      ctx.lineTo(cx + R + 20, cy);
      ctx.moveTo(cx, cy - R - 20);
      ctx.lineTo(cx, cy + R + 20);
      ctx.stroke();

      const px = cx + R * Math.cos(phase);
      const py = cy - R * Math.sin(phase);
      drawArrow(ctx, cx, cy, px, py, '#0284c7', 'A');
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(px, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626';
      ctx.fill();

      // Sine wave projection to the right
      const gx = w * 0.6;
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const tBack = i * 0.03;
        const val = R * Math.cos(omega * (time - tBack) + phi);
        const sx = gx + i * 1.4;
        const sy = cy - val;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      return {
        primaryValue: Number((phase % (2 * Math.PI)).toFixed(2)),
        secondaryValue: Number(x.toFixed(2)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(x.toFixed(2)) },
      };
    }

    // Spring-mass drawing
    const cy = h * 0.45;
    const eqX = w * 0.55;
    const massX = eqX + x * 11;

    ctx.fillStyle = '#334155';
    ctx.fillRect(60, cy - 45, 16, 90);

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(76, cy);
    for (let i = 1; i <= 14; i++) {
      ctx.lineTo(76 + ((massX - 24 - 76) * i) / 15, cy + (i % 2 === 0 ? -14 : 14));
    }
    ctx.lineTo(massX - 24, cy);
    ctx.stroke();

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(eqX, cy - 55);
    ctx.lineTo(eqX, cy + 55);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(massX - 24, cy - 24, 48, 48);

    if (showVectors) {
      drawArrow(ctx, massX, cy - 34, massX + v * 1.2, cy - 34, '#059669', 'v');
      drawArrow(ctx, massX, cy + 36, massX + a * 0.35, cy + 36, '#dc2626', 'a');
    }

    if (variant === 'energy') {
      const xm = x / 100;
      const vm = v / 100;
      const Wt = 0.5 * k * xm * xm * 1000;
      const Wd = 0.5 * m * vm * vm * 1000;
      return {
        primaryValue: Number(Wt.toFixed(2)),
        secondaryValue: Number(Wd.toFixed(2)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number(Wd.toFixed(2)) },
      };
    }

    return {
      primaryValue: variant === 'xva_graphs' ? Number(v.toFixed(2)) : variant === 'damped' ? Number((amp * env).toFixed(2)) : Number(x.toFixed(2)),
      secondaryValue: variant === 'xva_graphs' ? Number(a.toFixed(2)) : variant === 'damped' ? Number((env * env * 100).toFixed(1)) : Number(((2 * Math.PI) / omega).toFixed(2)),
      graphPoint: { x: Number(time.toFixed(2)), y: Number(x.toFixed(2)) },
    };
  }

  // 2. WAVES & INTERFERENCE RIPPLE TANK
  if (variant === 'transverse_longitudinal' || variant === 'propagation' || variant === 'interference') {
    if (variant === 'interference') {
      const sep = params.separation ?? 14;
      const lam = params.wavelength ?? 3;
      const dPhi = params.phaseDiff ?? 0;
      const s1x = w * 0.5 - sep * 8;
      const s2x = w * 0.5 + sep * 8;
      const sy = h * 0.5;

      // Draw concentric wave crests
      const kWave = (2 * Math.PI) / (lam * 14);
      const omega = 4;
      const imgStep = 8;
      for (let px = 40; px < w - 40; px += imgStep) {
        for (let py = 30; py < h - 30; py += imgStep) {
          const r1 = Math.hypot(px - s1x, py - sy);
          const r2 = Math.hypot(px - s2x, py - sy);
          const u1 = Math.sin(omega * time - kWave * r1);
          const u2 = Math.sin(omega * time - kWave * r2 + dPhi);
          const val = (u1 + u2) * 0.5;
          const intensity = Math.floor(128 + val * 115);
          ctx.fillStyle = `rgb(${Math.max(10, intensity - 80)}, ${Math.min(255, intensity + 20)}, 245)`;
          ctx.fillRect(px, py, imgStep, imgStep);
        }
      }

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(s1x, sy, 6, 0, Math.PI * 2);
      ctx.arc(s2x, sy, 6, 0, Math.PI * 2);
      ctx.fill();

      const maxCount = 2 * Math.floor(sep / lam) + 1;
      return {
        primaryValue: maxCount,
        secondaryValue: lam,
        graphPoint: { x: sep, y: maxCount },
      };
    }

    const mode = params.mode ?? 0;
    const freq = params.freq ?? 1.5;
    const amp = (params.amp ?? 7) * 5;
    const speed = params.speed ?? 6;
    const lam = speed / freq;
    const omega = 2 * Math.PI * freq;
    const k = (2 * Math.PI) / (lam * 42);
    const cy = h * 0.5;

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    const count = 48;
    for (let i = 0; i < count; i++) {
      const bx = 55 + (i / (count - 1)) * (w - 110);
      const disp = amp * Math.sin(omega * time - k * (bx - 55));
      const px = mode === 1 ? bx + disp * 0.6 : bx;
      const py = mode === 1 ? cy : cy - disp;

      ctx.beginPath();
      ctx.arc(px, py, i % 8 === 0 ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = i % 8 === 0 ? '#dc2626' : '#0284c7';
      ctx.fill();
    }

    const probeDist = params.probeDist ?? 2;
    const dPhi = (2 * Math.PI * probeDist) / lam;
    return {
      primaryValue: variant === 'propagation' ? Number(dPhi.toFixed(2)) : Number(lam.toFixed(2)),
      secondaryValue: variant === 'propagation' ? Number(lam.toFixed(2)) : speed,
      graphPoint: { x: Number(time.toFixed(2)), y: Number((amp * Math.sin(omega * time)).toFixed(2)) },
    };
  }

  // 3. STANDING WAVES & SOUND
  if (variant === 'standing_string' || variant === 'sound_wave' || variant === 'sound_resonance') {
    if (variant === 'sound_resonance') {
      const freq = params.freq ?? 680;
      const Lcm = params.tubeLength ?? 37.5;
      const v = params.speed ?? 340;
      const lamCm = (v / freq) * 100;
      const resFactor = Math.abs(Math.sin((2 * Math.PI * Lcm) / lamCm));
      const tubeX = 90;
      const tubeY = h * 0.45;
      const tubeW = w - 180;
      const pistonX = tubeX + (Lcm / 80) * tubeW;

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(tubeX, tubeY - 35, tubeW, 70);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(pistonX - 10, tubeY - 33, 20, 66);

      ctx.strokeStyle = resFactor > 0.85 ? '#dc2626' : '#0891b2';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let px = tubeX; px <= pistonX - 10; px += 4) {
        const xCm = ((px - tubeX) / tubeW) * 80;
        const env = Math.sin((2 * Math.PI * (Lcm - xCm)) / lamCm) * Math.cos(12 * time);
        const py = tubeY + env * 24 * (0.3 + 0.7 * resFactor);
        if (px === tubeX) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      return {
        primaryValue: Number((resFactor * 100).toFixed(1)),
        secondaryValue: Number(lamCm.toFixed(2)),
        statusText: resFactor > 0.88 ? 'Cộng hưởng âm cực đại!' : 'Điều chỉnh piston để tìm vị trí cộng hưởng',
        graphPoint: { x: Lcm, y: Number((resFactor * 100).toFixed(1)) },
      };
    }

    if (variant === 'sound_wave') {
      const f = params.freq ?? 440;
      const amp = params.amp ?? 5;
      const v = params.mediumSpeed ?? 340;
      const lam = v / f;
      const cy = h * 0.5;
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 40; x <= w - 40; x += 3) {
        const y = cy - amp * 8 * Math.sin((x - 40) * (f / 440) * 0.045 - time * 8);
        if (x === 40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const dB = 50 + 20 * Math.log10(amp);
      return {
        primaryValue: Number(lam.toFixed(3)),
        secondaryValue: Number(dB.toFixed(1)),
        graphPoint: { x: Number(time.toFixed(2)), y: Number((amp * Math.sin(time * 8)).toFixed(2)) },
      };
    }

    // Standing string
    const L = params.length ?? 1.2;
    const k = params.harmonics ?? 3;
    const v = params.speed ?? 24;
    const lam = (2 * L) / k;
    const f = v / lam;
    const cy = h * 0.5;

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 60; x <= w - 60; x += 3) {
      const frac = (x - 60) / (w - 120);
      const y = cy - 60 * Math.sin(k * Math.PI * frac) * Math.cos(f * time * 0.35);
      if (x === 60) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Nodes
    ctx.fillStyle = '#dc2626';
    for (let n = 0; n <= k; n++) {
      const nx = 60 + (n / k) * (w - 120);
      ctx.beginPath();
      ctx.arc(nx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    return {
      primaryValue: Number(f.toFixed(2)),
      secondaryValue: Number(lam.toFixed(3)),
      graphPoint: { x: L, y: Number(f.toFixed(2)) },
    };
  }

  // 4. EM WAVE & YOUNG'S DOUBLE SLIT
  if (variant === 'em_wave' || variant === 'young_slit') {
    if (variant === 'em_wave') {
      const freqMHz = params.freqMHz ?? 100;
      const ampE = params.ampE ?? 6;
      const lam = 300 / freqMHz;
      const cy = h * 0.5;

      ctx.strokeStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(40, cy);
      ctx.lineTo(w - 40, cy);
      ctx.stroke();

      for (let x = 60; x <= w - 60; x += 14) {
        const ph = (x - 60) * 0.04 * (freqMHz / 100) - time * 4;
        const val = Math.sin(ph);
        const eH = val * ampE * 11;
        const bX = val * ampE * 6;
        // E vertical (red)
        ctx.strokeStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(x, cy);
        ctx.lineTo(x, cy - eH);
        ctx.stroke();
        // B oblique (blue)
        ctx.strokeStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(x, cy);
        ctx.lineTo(x + bX * 0.6, cy + bX * 0.6);
        ctx.stroke();
      }
      return {
        primaryValue: Number(lam.toFixed(2)),
        secondaryValue: 3e8,
        graphPoint: { x: Number(time.toFixed(2)), y: Number((ampE * Math.sin(time * 4)).toFixed(2)) },
      };
    }

    // Young's double slit
    const lamNm = params.lambdaNm ?? 600;
    const aMm = params.slitA ?? 1.0;
    const Dm = params.screenD ?? 1.5;
    const iMm = ((lamNm / 1000) * Dm) / aMm;
    const hue = Math.max(0, Math.min(270, ((750 - lamNm) / (750 - 380)) * 270));
    const waveColor = `hsl(${hue}, 90%, 48%)`;

    // Slits & screen diagram on left
    const slitX = w * 0.25;
    const screenX = w * 0.65;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(slitX - 4, 30, 8, h - 60);
    ctx.clearRect(slitX - 5, h * 0.5 - 28, 10, 8);
    ctx.clearRect(slitX - 5, h * 0.5 + 20, 10, 8);

    // Laser beams
    ctx.strokeStyle = waveColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, h * 0.5);
    ctx.lineTo(slitX, h * 0.5 - 24);
    ctx.moveTo(40, h * 0.5);
    ctx.lineTo(slitX, h * 0.5 + 24);
    ctx.stroke();

    // Interference fringes on right screen
    const stripX = screenX + 20;
    const stripW = w - stripX - 30;
    for (let py = 35; py < h - 35; py += 2) {
      const yMm = ((py - h * 0.5) / 28);
      const I = Math.pow(Math.cos((Math.PI * yMm) / iMm), 2);
      ctx.fillStyle = `hsla(${hue}, 95%, ${12 + I * 45}%, 1)`;
      ctx.fillRect(stripX, py, stripW, 2);
    }

    return {
      primaryValue: Number(iMm.toFixed(3)),
      secondaryValue: Number((3 * iMm).toFixed(3)),
      graphPoint: { x: 0, y: Number(iMm.toFixed(3)) },
    };
  }

  // 5. ELECTROSTATICS
  if (variant === 'coulomb' || variant === 'point_field' || variant === 'uniform_field' || variant === 'charge_motion' || variant === 'capacitor' || variant === 'cap_combo') {
    if (variant === 'coulomb') {
      const q1 = params.q1 ?? 4;
      const q2 = params.q2 ?? -3;
      const rCm = params.dist ?? 20;
      const eps = params.eps ?? 1;
      const rM = rCm / 100;
      const F = (9e9 * Math.abs(q1 * 1e-6 * q2 * 1e-6)) / (eps * rM * rM);
      const attract = q1 * q2 < 0;

      const cy = h * 0.5;
      const x1 = w * 0.5 - rCm * 4.5;
      const x2 = w * 0.5 + rCm * 4.5;

      ctx.beginPath();
      ctx.arc(x1, cy, 20, 0, Math.PI * 2);
      ctx.fillStyle = q1 >= 0 ? '#dc2626' : '#0284c7';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x2, cy, 20, 0, Math.PI * 2);
      ctx.fillStyle = q2 >= 0 ? '#dc2626' : '#0284c7';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${q1 > 0 ? '+' : ''}${q1}μC`, x1 - 15, cy + 4);
      ctx.fillText(`${q2 > 0 ? '+' : ''}${q2}μC`, x2 - 15, cy + 4);

      if (showVectors) {
        const dir = attract ? 1 : -1;
        drawArrow(ctx, x1, cy - 30, x1 + dir * Math.min(80, 20 + F * 8), cy - 30, '#059669', 'F₂₁');
        drawArrow(ctx, x2, cy - 30, x2 - dir * Math.min(80, 20 + F * 8), cy - 30, '#059669', 'F₁₂');
      }

      return {
        primaryValue: Number(F.toFixed(2)),
        secondaryValue: attract ? -1 : 1,
        statusText: attract ? 'Hai điện tích trái dấu: HÚT NHAU' : 'Hai điện tích cùng dấu: ĐẨY NHAU',
        graphPoint: { x: rCm, y: Number(F.toFixed(2)) },
      };
    }

    if (variant === 'point_field') {
      const q1 = params.q1 ?? 5;
      const q2 = params.q2 ?? -5;
      const dCm = params.dist ?? 20;
      const x1 = w * 0.5 - dCm * 4;
      const x2 = w * 0.5 + dCm * 4;
      const cy = h * 0.5;

      // Vector field grid
      for (let gx = 40; gx < w - 30; gx += 34) {
        for (let gy = 30; gy < h - 30; gy += 34) {
          const dx1 = gx - x1;
          const dy1 = gy - cy;
          const r1 = Math.max(22, Math.hypot(dx1, dy1));
          const dx2 = gx - x2;
          const dy2 = gy - cy;
          const r2 = Math.max(22, Math.hypot(dx2, dy2));
          const ex = (q1 * dx1) / Math.pow(r1, 3) + (q2 * dx2) / Math.pow(r2, 3);
          const ey = (q1 * dy1) / Math.pow(r1, 3) + (q2 * dy2) / Math.pow(r2, 3);
          const mag = Math.hypot(ex, ey);
          if (mag > 0) {
            const len = 14;
            drawArrow(ctx, gx, gy, gx + (ex / mag) * len, gy + (ey / mag) * len, 'rgba(2, 132, 199, 0.55)', undefined, 1.5);
          }
        }
      }

      ctx.beginPath();
      ctx.arc(x1, cy, 16, 0, Math.PI * 2);
      ctx.fillStyle = q1 >= 0 ? '#dc2626' : '#0284c7';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x2, cy, 16, 0, Math.PI * 2);
      ctx.fillStyle = q2 >= 0 ? '#dc2626' : '#0284c7';
      ctx.fill();

      const rHalf = (dCm / 2) / 100;
      const Ecenter = (9e9 * Math.abs(q1 - q2) * 1e-6) / (rHalf * rHalf) / 1000;
      return {
        primaryValue: Number(Ecenter.toFixed(1)),
        secondaryValue: 0,
        graphPoint: { x: dCm, y: Number(Ecenter.toFixed(1)) },
      };
    }

    if (variant === 'charge_motion' || variant === 'uniform_field') {
      const U = params.voltage ?? 300;
      const dCm = params.plateDist ?? 6;
      const E = U / (dCm / 100);
      const topY = h * 0.25;
      const botY = h * 0.75;

      ctx.fillStyle = '#dc2626';
      ctx.fillRect(100, topY - 12, w - 200, 12);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(100, botY, w - 200, 12);

      for (let x = 130; x <= w - 130; x += 45) {
        drawArrow(ctx, x, topY + 6, x, botY - 6, 'rgba(100, 116, 139, 0.45)', undefined, 1.5);
      }

      if (variant === 'charge_motion') {
        const v0M = params.v0Factor ?? 8;
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const startX = 100;
        const startY = h * 0.5;
        for (let i = 0; i <= 50; i++) {
          const frac = i / 50;
          const px = startX + frac * (w - 200);
          const defl = (U / 300) * (10 / v0M) * frac * frac * 90;
          const py = Math.max(topY + 6, startY - defl);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        const yExit = (U / 300) * (10 / v0M) * 2.5;
        return {
          primaryValue: Number(yExit.toFixed(2)),
          secondaryValue: Number((E * 0.176).toFixed(2)),
          graphPoint: { x: 10, y: Number(yExit.toFixed(2)) },
        };
      }

      const qTest = params.qTest ?? 2;
      const work = (qTest * 1e-6 * U) * 1000;
      return {
        primaryValue: Number(E.toFixed(0)),
        secondaryValue: Number(work.toFixed(3)),
        graphPoint: { x: dCm, y: U },
      };
    }

    // Capacitor & combo
    if (variant === 'capacitor') {
      const area = params.area ?? 200;
      const dMm = params.plateDist ?? 2;
      const eps = params.eps ?? 1;
      const U = params.voltage ?? 100;
      const eps0 = 8.854e-12;
      const C_pF = (eps * eps0 * (area * 1e-4) / (dMm * 1e-3)) * 1e12;
      const W_uJ = 0.5 * C_pF * 1e-12 * U * U * 1e6;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const gap = dMm * 10 + 16;
      const plateH = Math.min(180, area * 0.35 + 40);

      if (eps > 1) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.fillRect(cx - gap / 2, cy - plateH / 2, gap, plateH);
      }
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(cx - gap / 2 - 12, cy - plateH / 2, 12, plateH);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx + gap / 2, cy - plateH / 2, 12, plateH);

      return {
        primaryValue: Number(C_pF.toFixed(1)),
        secondaryValue: Number(W_uJ.toFixed(2)),
        graphPoint: { x: U, y: Number(((C_pF * U) / 1000).toFixed(2)) },
      };
    }

    // cap_combo
    const mode = params.mode ?? 0;
    const c1 = params.c1 ?? 4;
    const c2 = params.c2 ?? 6;
    const U = params.voltage ?? 24;
    const cb = mode === 0 ? c1 + c2 : (c1 * c2) / (c1 + c2);
    const qb = cb * U;

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(120, h * 0.3, w - 240, h * 0.4);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
    ctx.fillText(mode === 0 ? `Ghép Song Song: C₁ = ${c1}μF // C₂ = ${c2}μF` : `Ghép Nối Tiếp: C₁ = ${c1}μF nt C₂ = ${c2}μF`, 140, h * 0.5);
    return {
      primaryValue: Number(cb.toFixed(2)),
      secondaryValue: Number(qb.toFixed(1)),
      graphPoint: { x: cb, y: Number((0.5 * cb * U * U * 1e-3).toFixed(2)) },
    };
  }

  // 6. DC CIRCUITS
  const cy = h * 0.5;
  if (variant === 'ohm_va') {
    const U = params.voltage ?? 12;
    const R0 = params.res ?? 10;
    const nl = params.nonlinear ?? 0;
    const R = nl === 1 ? R0 * (1 + 0.08 * U) : R0;
    const I = U / R;

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(110, 70, w - 220, h - 140);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(w * 0.5 - 45, 52, 90, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(nl === 1 ? 'Đèn sợi đốt' : `R = ${R0}Ω`, w * 0.5 - 28, 74);

    if (showLabels) {
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`U = ${U} V   |   I = ${I.toFixed(2)} A   |   P = ${(U * I).toFixed(2)} W`, w * 0.5 - 120, cy);
    }

    return {
      primaryValue: Number(I.toFixed(3)),
      secondaryValue: Number((U * I).toFixed(2)),
      graphPoint: { x: U, y: Number(I.toFixed(3)) },
    };
  }

  if (variant === 'full_circuit') {
    const E = params.emf ?? 12;
    const r = params.rInt ?? 2;
    const RN = params.rExt ?? 4;
    const I = E / (RN + r);
    const UN = E - I * r;
    const PN = UN * I;

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(110, 75, w - 220, h - 150);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(w * 0.5 - 60, h - 98, 120, 44);
    ctx.strokeRect(w * 0.5 - 60, h - 98, 120, 44);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`Nguồn E=${E}V, r=${r}Ω`, w * 0.5 - 52, h - 72);

    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(w * 0.5 - 45, 55, 90, 40);
    ctx.strokeRect(w * 0.5 - 45, 55, 90, 40);
    ctx.fillStyle = '#0369a1';
    ctx.fillText(`R_N = ${RN}Ω`, w * 0.5 - 30, 80);

    return {
      primaryValue: Number(UN.toFixed(2)),
      secondaryValue: Number(PN.toFixed(2)),
      graphPoint: { x: RN, y: Number(PN.toFixed(2)) },
    };
  }

  if (variant === 'bridge_divider') {
    const r1 = params.r1 ?? 10;
    const r2 = params.r2 ?? 20;
    const r3 = params.r3 ?? 15;
    const r4 = params.r4 ?? 30;
    const U = params.voltage ?? 12;
    const VM = (U * r3) / (r1 + r3);
    const VN = (U * r4) / (r2 + r4);
    const UMN = VM - VN;
    const IG = (UMN / 50) * 1000;

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    const cx = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy);
    ctx.lineTo(cx, cy - 85);
    ctx.lineTo(cx + 120, cy);
    ctx.lineTo(cx, cy + 85);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 85);
    ctx.lineTo(cx, cy + 85);
    ctx.stroke();

    ctx.fillStyle = Math.abs(UMN) < 0.05 ? '#059669' : '#0284c7';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
    ctx.fillText('G', cx - 5, cy + 5);

    return {
      primaryValue: Number(UMN.toFixed(3)),
      secondaryValue: Number(IG.toFixed(1)),
      statusText: Math.abs(UMN) < 0.05 ? 'Cầu Wheatstone CÂN BẰNG (I_G = 0)' : 'Cầu chưa cân bằng',
      graphPoint: { x: r4, y: Number(Math.abs(IG).toFixed(1)) },
    };
  }

  if (variant === 'radio_modulation') {
    const modeAM = (params.modMode ?? 0) === 0; // 0 = AM, 1 = FM
    const fc = params.carrierFreq ?? 12;
    const fm = params.signalFreq ?? 2;
    const depth = params.modIndex ?? 0.6;

    const plotLeft = 40;
    const plotW = w - 80;
    const midY1 = h * 0.28;
    const midY2 = h * 0.7;

    // Message signal
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= plotW; px += 3) {
      const u = px / plotW;
      const yVal = Math.sin(2 * Math.PI * fm * u - time * 2);
      const y = midY1 - yVal * 28;
      if (px === 0) ctx.moveTo(plotLeft + px, y);
      else ctx.lineTo(plotLeft + px, y);
    }
    ctx.stroke();

    // Modulated carrier
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let sampleVal = 0;
    for (let px = 0; px <= plotW; px += 2) {
      const u = px / plotW;
      const msg = Math.sin(2 * Math.PI * fm * u - time * 2);
      const wave = modeAM
        ? (1 + depth * msg) * Math.sin(2 * Math.PI * fc * u - time * 6)
        : Math.sin(2 * Math.PI * fc * u - time * 6 + depth * 3.5 * msg);
      if (px === Math.floor(plotW * 0.5)) sampleVal = wave;
      const y = midY2 - wave * 36;
      if (px === 0) ctx.moveTo(plotLeft + px, y);
      else ctx.lineTo(plotLeft + px, y);
    }
    ctx.stroke();

    if (showLabels) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Tín hiệu âm tần gốc (f_m = ${fm} Hz)`, plotLeft, midY1 - 38);
      ctx.fillText(
        modeAM
          ? `Sóng mang biến điệu biên độ AM (m = ${depth})`
          : `Sóng mang biến điệu tần số FM (β = ${(depth * 3.5).toFixed(1)})`,
        plotLeft,
        midY2 - 58
      );
    }

    return {
      primaryValue: Number((modeAM ? depth * 100 : depth * 3.5 * fm).toFixed(1)),
      secondaryValue: fc,
      graphPoint: { x: Number(time.toFixed(2)), y: Number(sampleVal.toFixed(2)) },
    };
  }

  if (variant === 'sensor_opamp') {
    const tempC = params.tempC ?? 32;
    const vRef = params.vRef ?? 2.5;
    const gain = params.gain ?? 10;
    // NTC thermistor: R decreases when temperature increases
    const rNtc = 10 * Math.exp(-0.04 * (tempC - 25));
    const vIn = (5 * 10) / (10 + rNtc);
    const vOut = Math.max(0, Math.min(12, (vIn - vRef) * gain + 6));
    const relayOn = vIn > vRef;

    const cx = w * 0.5;
    // Op-Amp Triangle
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 55, cy - 55);
    ctx.lineTo(cx - 55, cy + 55);
    ctx.lineTo(cx + 55, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('+', cx - 44, cy - 20);
    ctx.fillText('−', cx - 44, cy + 28);

    // Wires & Output LED
    ctx.strokeStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(cx - 150, cy - 25);
    ctx.lineTo(cx - 55, cy - 25);
    ctx.moveTo(cx - 150, cy + 25);
    ctx.lineTo(cx - 55, cy + 25);
    ctx.moveTo(cx + 55, cy);
    ctx.lineTo(cx + 150, cy);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx + 170, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = relayOn ? '#ef4444' : '#cbd5e1';
    ctx.fill();
    ctx.stroke();

    if (showLabels) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Cảm biến NTC: T=${tempC}°C → R=${rNtc.toFixed(2)}kΩ`, cx - 220, cy - 40);
      ctx.fillText(`U_+ = ${vIn.toFixed(2)}V | U_ngưỡng = ${vRef.toFixed(2)}V`, cx - 220, cy + 50);
      ctx.fillText(relayOn ? 'CẢNH BÁO BẬT' : 'Trạng thái bình thường', cx + 115, cy - 32);
    }

    return {
      primaryValue: Number(vIn.toFixed(2)),
      secondaryValue: Number(vOut.toFixed(2)),
      statusText: relayOn ? 'Ngõ ra kích hoạt (U_+ > U_ref)' : 'Ngõ ra tắt',
      graphPoint: { x: tempC, y: Number(vIn.toFixed(2)) },
    };
  }

  // resistor_network
  const topo = params.topology ?? 2;
  const r1 = params.r1 ?? 6;
  const r2 = params.r2 ?? 12;
  const r3 = params.r3 ?? 4;
  const U = params.voltage ?? 18;
  const Req = topo === 0 ? r1 + r2 + r3 : topo === 1 ? 1 / (1 / r1 + 1 / r2 + 1 / r3) : r1 + (r2 * r3) / (r2 + r3);
  const I = U / Req;

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(100, 75, w - 200, h - 150);
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    topo === 0 ? `Mạch nối tiếp: R₁=${r1}Ω, R₂=${r2}Ω, R₃=${r3}Ω` : topo === 1 ? `Mạch song song: R₁=${r1}Ω // R₂=${r2}Ω // R₃=${r3}Ω` : `Mạch hỗn hợp: R₁=${r1}Ω nt (R₂=${r2}Ω // R₃=${r3}Ω)`,
    130,
    cy
  );
  return {
    primaryValue: Number(Req.toFixed(2)),
    secondaryValue: Number(I.toFixed(2)),
    graphPoint: { x: 1, y: Number(I.toFixed(2)) },
  };
}
