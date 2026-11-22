import * as THREE from 'three';

function makeMetal(color: number, roughness = 0.28, metalness = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeMatte(color: number, roughness = 0.72, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function buildExtra3DSubject(
  simId: string,
  _params: Record<string, number>,
  group: THREE.Group,
  state: Record<string, any>
): boolean {
  if (simId === '3d-21') {
    // Circular Motion & Centripetal Force 3D
    const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.5, 20), makeMetal(0x475569));
    centerPost.position.set(0, 0.9, 0);
    const track = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.04, 12, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    track.rotation.x = Math.PI / 2;
    track.position.y = 1.4;
    const armGroup = new THREE.Group();
    armGroup.position.set(0, 1.4, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.08), makeMetal(0x94a3b8));
    arm.position.x = 1.2;
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 24), makeMetal(0x0284c7, 0.2, 0.85));
    bob.position.x = 2.4;
    const fArrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 16), makeMatte(0xef4444));
    fArrow.rotation.z = Math.PI / 2;
    fArrow.position.x = 1.8;
    armGroup.add(arm, bob, fArrow);
    group.add(centerPost, track, armGroup);
    state.armGroup = armGroup;
    state.bob = bob;
    state.arm = arm;
    state.track = track;
    return true;
  }

  if (simId === '3d-22') {
    // Atwood Pulley System 3D
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.4, 16), makeMetal(0x64748b));
    stand.position.set(0, 2.3, -0.4);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.18, 28), makeMetal(0xf59e0b));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 4.2, 0);
    const ropeL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 10), makeMatte(0xe2e8f0));
    ropeL.position.set(-0.62, 3.0, 0);
    const ropeR = ropeL.clone();
    ropeR.position.set(0.62, 3.0, 0);
    const massL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.55), makeMetal(0x0284c7));
    massL.position.set(-0.62, 1.8, 0);
    const massR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.55), makeMetal(0x10b981));
    massR.position.set(0.62, 2.4, 0);
    group.add(stand, wheel, ropeL, ropeR, massL, massR);
    state.wheel = wheel;
    state.massL = massL;
    state.massR = massR;
    return true;
  }

  if (simId === '3d-23') {
    // Elastic Collision on Air Track 3D
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.25, 0.8), makeMetal(0x475569));
    rail.position.set(0, 0.45, 0);
    const cart1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.65), makeMetal(0x0284c7));
    cart1.position.set(-2.0, 0.9, 0);
    const cart2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.65), makeMetal(0xf59e0b));
    cart2.position.set(0.8, 0.9, 0);
    group.add(rail, cart1, cart2);
    state.cart1 = cart1;
    state.cart2 = cart2;
    return true;
  }

  if (simId === '3d-24') {
    // Hooke's Law Spring Deformation 3D
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.4), makeMetal(0x64748b));
    frame.position.set(0, 4.4, 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 50; i++) {
      const f = i / 50;
      pts.push(new THREE.Vector3(Math.cos(f * Math.PI * 14) * 0.28, 4.3 - f * 2.0, Math.sin(f * Math.PI * 14) * 0.28));
    }
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.05, 8, false), makeMetal(0xe2e8f0));
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.7, 24), makeMetal(0xdc2626));
    weight.position.set(0, 1.95, 0);
    group.add(frame, spring, weight);
    state.spring = spring;
    state.weight = weight;
    return true;
  }

  if (simId === '3d-25') {
    // Hydraulic Press Pascal 3D
    const cyl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.6, 24, 1, true), makeMatte(0x38bdf8, 0.2));
    cyl1.position.set(-1.6, 1.5, 0);
    const cyl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.8, 28, 1, true), makeMatte(0x38bdf8, 0.2));
    cyl2.position.set(1.3, 1.6, 0);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 0.7), makeMatte(0x0284c7, 0.3));
    bridge.position.set(-0.15, 0.5, 0);
    const pis1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 24), makeMetal(0x94a3b8));
    pis1.position.set(-1.6, 2.5, 0);
    const pis2 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.3, 28), makeMetal(0xf59e0b));
    pis2.position.set(1.3, 2.2, 0);
    group.add(cyl1, cyl2, bridge, pis1, pis2);
    state.pis1 = pis1;
    state.pis2 = pis2;
    return true;
  }

  if (simId === '3d-26') {
    // Transverse & Longitudinal Waves 3D
    const count = 48;
    const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 12), makeMetal(0x0ea5e9), count);
    spheres.frustumCulled = false;
    group.add(spheres);
    state.spheres = spheres;
    state.count = count;
    return true;
  }

  if (simId === '3d-27') {
    // Electromagnetic Wave E perpendicular B in 3D
    const n = 40;
    const eBars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 0.06), new THREE.MeshBasicMaterial({ color: 0xef4444 }), n);
    const bBars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 1), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), n);
    eBars.frustumCulled = false;
    bBars.frustumCulled = false;
    const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 7, 10), makeMatte(0x94a3b8));
    axis.rotation.z = Math.PI / 2;
    axis.position.set(0, 2.0, 0);
    group.add(axis, eBars, bBars);
    state.eBars = eBars;
    state.bBars = bBars;
    state.n = n;
    return true;
  }

  if (simId === '3d-28') {
    // Electric Dipole 3D Field Lines
    const posQ = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 24), makeMetal(0xef4444));
    posQ.position.set(-1.5, 2.0, 0);
    const negQ = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 24), makeMetal(0x0284c7));
    negQ.position.set(1.5, 2.0, 0);
    group.add(posQ, negQ);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.5, 2.0, 0),
        new THREE.Vector3(-0.5, 2.0 + Math.cos(ang) * 1.4, Math.sin(ang) * 1.4),
        new THREE.Vector3(0.5, 2.0 + Math.cos(ang) * 1.4, Math.sin(ang) * 1.4),
        new THREE.Vector3(1.5, 2.0, 0),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.025, 8, false), new THREE.MeshBasicMaterial({ color: 0xfacc15 })));
    }
    state.dipole = [posQ, negQ];
    return true;
  }

  if (simId === '3d-29') {
    // Parallel Plate Capacitor + Dielectric Slab 3D
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.14), makeMetal(0xdc2626));
    p1.position.set(0, 2.0, -0.9);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.14), makeMetal(0x0284c7));
    p2.position.set(0, 2.0, 0.9);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.9, 1.0), makeMatte(0xf59e0b, 0.4));
    slab.position.set(0.4, 2.0, 0);
    group.add(p1, p2, slab);
    state.p1 = p1;
    state.p2 = p2;
    state.slab = slab;
    return true;
  }

  if (simId === '3d-30') {
    // 3D Electric Circuit Bench (Battery + Resistor + Glowing Bulb)
    const battery = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), makeMetal(0x0284c7));
    battery.position.set(-2.0, 0.7, 0);
    const resistor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.3, 20), makeMatte(0xd97706));
    resistor.rotation.z = Math.PI / 2;
    resistor.position.set(0, 0.7, -1.2);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.4 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 24), bulbMat);
    bulb.position.set(2.0, 1.0, 0);
    const wireLoop = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.04, 10, 48), makeMetal(0x94a3b8));
    wireLoop.rotation.x = Math.PI / 2;
    wireLoop.position.set(0, 0.7, 0);
    group.add(battery, resistor, bulb, wireLoop);
    state.bulbMat = bulbMat;
    return true;
  }

  if (simId === '3d-31') {
    // Brownian Motion 3D Chamber
    const bigParticle = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 24), makeMetal(0xf59e0b));
    bigParticle.position.set(0, 1.9, 0);
    const dust = new THREE.InstancedMesh(new THREE.SphereGeometry(0.08, 10, 10), makeMatte(0x38bdf8), 55);
    dust.frustumCulled = false;
    group.add(bigParticle, dust);
    state.bigParticle = bigParticle;
    state.dust = dust;
    state.brownianPos = new THREE.Vector3(0, 1.9, 0);
    return true;
  }

  if (simId === '3d-32') {
    // Solenoid & Compass Needle 3D
    const coils = new THREE.Group();
    for (let i = -4; i <= 4; i++) {
      const turn = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 14, 36), makeMetal(0xd97706));
      turn.rotation.y = Math.PI / 2;
      turn.position.set(i * 0.45, 1.8, 0);
      coils.add(turn);
    }
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.9, 12), makeMatte(0xef4444));
    needle.rotation.z = -Math.PI / 2;
    needle.position.set(0, 1.8, 0);
    group.add(coils, needle);
    state.needle = needle;
    return true;
  }

  if (simId === '3d-33') {
    // Ampere Magnetic Force on Current Wire 3D
    const uMagBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 2.2), makeMetal(0x475569));
    uMagBase.position.set(0, 0.6, 0);
    const poleN = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.4), makeMatte(0xdc2626));
    poleN.position.set(0, 1.5, -0.9);
    const poleS = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.4), makeMatte(0x0284c7));
    poleS.position.set(0, 1.5, 0.9);
    const wireSwing = new THREE.Group();
    wireSwing.position.set(0, 3.2, 0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 14), makeMetal(0xf59e0b));
    rod.position.y = -1.2;
    wireSwing.add(rod);
    group.add(uMagBase, poleN, poleS, wireSwing);
    state.wireSwing = wireSwing;
    return true;
  }

  if (simId === '3d-34') {
    // Faraday Electromagnetic Induction 3D (Moving Magnet + Coil + Galvanometer indicator)
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.8, 28, 1, true), makeMetal(0xd97706));
    coil.rotation.z = Math.PI / 2;
    coil.position.set(1.1, 1.8, 0);
    const magGroup = new THREE.Group();
    magGroup.position.set(-1.5, 1.8, 0);
    const nHalf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.55), makeMatte(0xdc2626));
    nHalf.position.x = 0.5;
    const sHalf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.55), makeMatte(0x0284c7));
    sHalf.position.x = -0.5;
    magGroup.add(nHalf, sHalf);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0 }));
    lamp.position.set(1.1, 3.3, 0);
    group.add(coil, magGroup, lamp);
    state.magGroup = magGroup;
    state.lamp = lamp;
    return true;
  }

  if (simId === '3d-35') {
    // Nuclear Fission Chain Reaction 3D
    const nuclei: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), makeMetal(0x10b981));
      m.position.set(((i % 3) - 1) * 1.9, 1.8 + (Math.floor(i / 3) - 1) * 0.9, ((i % 2) - 0.5) * 1.4);
      group.add(m);
      nuclei.push(m);
    }
    const neutrons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 18);
    neutrons.frustumCulled = false;
    group.add(neutrons);
    state.fissionNuclei = nuclei;
    state.neutrons = neutrons;
    return true;
  }

  if (simId === '3d-36') {
    // Photoelectric Quantum Tube + Optical Bench 3D
    const cathode = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 1.4), makeMetal(0x0284c7));
    cathode.position.set(-2.0, 1.8, 0);
    const anode = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 1.4), makeMetal(0x475569));
    anode.position.set(2.0, 1.8, 0);
    const electrons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), 16);
    electrons.frustumCulled = false;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 14), new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.6 }));
    beam.rotation.z = -0.6;
    beam.position.set(-2.9, 2.8, 0);
    group.add(cathode, anode, electrons, beam);
    state.electrons = electrons;
    state.photonBeam = beam;
    return true;
  }

  return false;
}

const _tmpDummy = new THREE.Object3D();

export function animateExtra3DSubject(
  simId: string,
  params: Record<string, number>,
  _dt: number,
  state: Record<string, any>
): boolean {
  const t = state.elapsed || 0;

  if (simId === '3d-21' && state.armGroup) {
    const omega = params.omega ?? 2.4;
    const r = params.radius ?? 2.2;
    state.armGroup.rotation.y = t * omega;
    state.bob.position.x = r;
    state.arm.scale.x = r / 2.4;
    state.arm.position.x = r * 0.5;
    state.track.scale.set(r / 2.4, r / 2.4, 1);
    return true;
  }
  if (simId === '3d-22' && state.massL) {
    const m1 = params.m1 ?? 2.5;
    const m2 = params.m2 ?? 1.5;
    const diff = Math.max(-1, Math.min(1, (m1 - m2) * 0.35));
    const disp = Math.sin(t * 1.4) * 0.65 * diff;
    state.massL.position.y = 2.0 - disp;
    state.massR.position.y = 2.0 + disp;
    state.wheel.rotation.z = disp * 1.5;
    return true;
  }
  if (simId === '3d-23' && state.cart1) {
    const v1 = params.v1 ?? 2.5;
    const mRatio = params.mRatio ?? 1.0;
    const tau = (t * 0.8) % 3.2;
    const tColl = 1.4;
    if (tau < tColl) {
      state.cart1.position.x = -2.4 + v1 * 0.55 * tau;
      state.cart2.position.x = 0.2;
    } else {
      const dtAfter = tau - tColl;
      const v1p = ((mRatio - 1) / (mRatio + 1)) * v1 * 0.55;
      const v2p = ((2 * mRatio) / (mRatio + 1)) * v1 * 0.55;
      const hitX = -2.4 + v1 * 0.55 * tColl;
      state.cart1.position.x = hitX + v1p * dtAfter;
      state.cart2.position.x = 0.2 + v2p * dtAfter;
    }
    return true;
  }
  if (simId === '3d-24' && state.weight) {
    const force = params.force ?? 20;
    const k = params.stiffness ?? 40;
    const stretch = Math.min(1.4, force / k);
    state.weight.position.y = 2.2 - stretch * 0.9;
    state.spring.scale.y = 1 + stretch * 0.45;
    state.spring.position.y = 4.3 * (1 - state.spring.scale.y);
    return true;
  }
  if (simId === '3d-25' && state.pis1) {
    const f1 = params.force1 ?? 40;
    const offset = (f1 / 100) * 0.8;
    state.pis1.position.y = 2.6 - offset;
    state.pis2.position.y = 2.0 + offset * 0.45;
    return true;
  }
  if (simId === '3d-26' && state.spheres) {
    const longMode = (params.waveType ?? 0) === 1;
    const freq = params.freq ?? 2.0;
    const n = state.count;
    for (let i = 0; i < n; i++) {
      const x0 = -3.2 + (i / (n - 1)) * 6.4;
      const phase = i * 0.45 - t * freq * 3;
      const dx = longMode ? Math.sin(phase) * 0.22 : 0;
      const dy = longMode ? 0 : Math.sin(phase) * 0.55;
      _tmpDummy.position.set(x0 + dx, 2.0 + dy, 0);
      _tmpDummy.updateMatrix();
      state.spheres.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.spheres.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-27' && state.eBars) {
    const freq = params.freq ?? 2.0;
    const n = state.n;
    for (let i = 0; i < n; i++) {
      const x = -3.4 + (i / (n - 1)) * 6.8;
      const val = Math.sin(i * 0.38 - t * freq * 3);
      _tmpDummy.position.set(x, 2.0 + val * 0.6, 0);
      _tmpDummy.scale.set(1, Math.max(0.05, Math.abs(val) * 1.2), 1);
      _tmpDummy.updateMatrix();
      state.eBars.setMatrixAt(i, _tmpDummy.matrix);

      _tmpDummy.position.set(x, 2.0, val * 0.6);
      _tmpDummy.scale.set(1, 1, Math.max(0.05, Math.abs(val) * 1.2));
      _tmpDummy.updateMatrix();
      state.bBars.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.eBars.instanceMatrix.needsUpdate = true;
    state.bBars.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-29' && state.slab) {
    const d = params.distance ?? 1.8;
    const ins = params.dielectric ?? 0.5;
    state.p1.position.z = -d * 0.5;
    state.p2.position.z = d * 0.5;
    state.slab.position.x = (1 - ins) * 3.2;
    return true;
  }
  if (simId === '3d-30' && state.bulbMat) {
    const U = params.voltage ?? 12;
    state.bulbMat.emissiveIntensity = Math.min(2.6, U / 6);
    return true;
  }
  if (simId === '3d-31' && state.bigParticle) {
    const T = params.tempK ?? 300;
    const jitter = Math.sqrt(T / 300) * 0.04;
    state.bigParticle.position.x = Math.sin(t * 2.1) * 0.6 + Math.cos(t * 5.7) * jitter * 6;
    state.bigParticle.position.y = 1.9 + Math.cos(t * 1.7) * 0.45;
    for (let i = 0; i < 55; i++) {
      const a = i * 1.7 + t * (T / 120);
      _tmpDummy.position.set(Math.cos(a) * 2.0, 1.9 + Math.sin(a * 1.3) * 1.1, Math.sin(a * 0.8) * 1.8);
      _tmpDummy.updateMatrix();
      state.dust.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.dust.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-32' && state.needle) {
    const current = params.current ?? 4;
    state.needle.rotation.z = current >= 0 ? -Math.PI / 2 : Math.PI / 2;
    return true;
  }
  if (simId === '3d-33' && state.wireSwing) {
    const I = params.current ?? 5;
    const B = params.bField ?? 1.0;
    state.wireSwing.rotation.z = Math.max(-0.6, Math.min(0.6, I * B * 0.055));
    return true;
  }
  if (simId === '3d-34' && state.magGroup) {
    const freq = params.speed ?? 1.8;
    const xPos = -1.2 + Math.sin(t * freq) * 1.6;
    const vMag = Math.abs(Math.cos(t * freq) * freq);
    state.magGroup.position.x = xPos;
    (state.lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.min(2.5, vMag * 0.9);
    return true;
  }
  if (simId === '3d-35' && state.neutrons) {
    const k = params.controlRod ?? 0.7;
    for (let i = 0; i < 18; i++) {
      const u = ((t * 1.2 + i * 0.25) % 3) / 3;
      const spread = (i % 6) * 0.7 - 1.7;
      _tmpDummy.position.set(-2.8 + u * 5.6 * k, 1.8 + Math.sin(t * 3 + i) * 0.7, spread * u);
      _tmpDummy.updateMatrix();
      state.neutrons.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.neutrons.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-36' && state.electrons) {
    const lambda = params.lambdaNm ?? 350;
    const emits = lambda <= 540;
    state.electrons.visible = emits;
    const col = lambda < 420 ? 0x8b5cf6 : lambda < 520 ? 0x22c55e : 0xef4444;
    (state.photonBeam.material as THREE.MeshBasicMaterial).color.setHex(col);
    if (emits) {
      for (let i = 0; i < 16; i++) {
        const u = ((t * 1.5 + i * 0.2) % 1);
        _tmpDummy.position.set(-1.9 + u * 3.8, 1.3 + ((i % 4) - 1.5) * 0.35, ((Math.floor(i / 4)) - 1.5) * 0.28);
        _tmpDummy.updateMatrix();
        state.electrons.setMatrixAt(i, _tmpDummy.matrix);
      }
      state.electrons.instanceMatrix.needsUpdate = true;
    }
    return true;
  }

  return false;
}
