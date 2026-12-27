import * as THREE from 'three';

// Balanced PBR materials visible clearly on both hardware GPUs and software WebGL
function makeMetal(color: number, roughness = 0.34, metalness = 0.45) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeMatte(color: number, roughness = 0.68, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeSoftGlass(color = 0xbae6fd, opacity = 0.24) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.14,
    metalness: 0.06,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function safeNum(v: number | undefined, fallback: number, min?: number, max?: number): number {
  let n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  if (min !== undefined && n < min) n = min;
  if (max !== undefined && n > max) n = max;
  return n;
}

export function buildExtra3DSubject(
  simId: string,
  _params: Record<string, number>,
  group: THREE.Group,
  state: Record<string, any>
): boolean {
  if (simId === '3d-21') {
    // Circular Motion & Centripetal Force 3D
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.25, 24), makeMetal(0x64748b));
    base.position.set(0, 0.32, 0);
    const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.35, 20), makeMetal(0x94a3b8));
    centerPost.position.set(0, 1.0, 0);
    const track = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.045, 12, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    track.rotation.x = Math.PI / 2;
    track.position.y = 1.55;
    const armGroup = new THREE.Group();
    armGroup.position.set(0, 1.55, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 0.09), makeMetal(0xcbd5e1));
    arm.position.x = 1.2;
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 24), makeMetal(0x0ea5e9, 0.26, 0.4));
    bob.position.x = 2.4;
    const fArrow = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 16), makeMatte(0xef4444, 0.4));
    fArrow.rotation.z = Math.PI / 2;
    fArrow.position.x = 1.65;
    armGroup.add(arm, bob, fArrow);
    group.add(base, centerPost, track, armGroup);
    state.armGroup = armGroup;
    state.bob = bob;
    state.arm = arm;
    state.fArrow = fArrow;
    state.track = track;
    return true;
  }

  if (simId === '3d-22') {
    // Atwood Pulley System 3D
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.4, 16), makeMetal(0x94a3b8));
    stand.position.set(0, 2.35, -0.4);
    const axle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.6), makeMetal(0x64748b));
    axle.position.set(0, 4.2, -0.15);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.2, 28), makeMetal(0xf59e0b, 0.28, 0.45));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 4.2, 0);
    const ropeL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.2, 10), makeMatte(0xe2e8f0));
    ropeL.position.set(-0.62, 3.0, 0);
    const ropeR = ropeL.clone();
    ropeR.position.set(0.62, 3.0, 0);
    const massL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.6), makeMetal(0x0ea5e9, 0.32, 0.38));
    massL.position.set(-0.62, 1.85, 0);
    const massR = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.6), makeMetal(0x10b981, 0.32, 0.38));
    massR.position.set(0.62, 2.15, 0);
    group.add(stand, axle, wheel, ropeL, ropeR, massL, massR);
    state.wheel = wheel;
    state.ropeL = ropeL;
    state.ropeR = ropeR;
    state.massL = massL;
    state.massR = massR;
    return true;
  }

  if (simId === '3d-23') {
    // Elastic Collision on Air Track 3D
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.26, 0.9), makeMetal(0x64748b));
    rail.position.set(0, 0.6, 0);
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.45, 12), makeMetal(0x94a3b8));
    legL.position.set(-2.6, 0.32, 0);
    const legR = legL.clone();
    legR.position.set(2.6, 0.32, 0);
    const stopL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.8), makeMatte(0xef4444));
    stopL.position.set(-3.35, 0.85, 0);
    const stopR = stopL.clone();
    stopR.position.set(3.35, 0.85, 0);
    const cart1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.56, 0.72), makeMetal(0x0ea5e9, 0.3, 0.38));
    cart1.position.set(-2.0, 1.0, 0);
    const cart2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.56, 0.72), makeMetal(0xf59e0b, 0.3, 0.38));
    cart2.position.set(0.8, 1.0, 0);
    group.add(rail, legL, legR, stopL, stopR, cart1, cart2);
    state.cart1 = cart1;
    state.cart2 = cart2;
    return true;
  }

  if (simId === '3d-24') {
    // Hooke's Law Spring Deformation 3D
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 4.4, 16), makeMetal(0x94a3b8));
    pole.position.set(-1.3, 2.35, 0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.42), makeMetal(0x64748b));
    frame.position.set(-0.2, 4.45, 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 50; i++) {
      const f = i / 50;
      pts.push(new THREE.Vector3(Math.cos(f * Math.PI * 14) * 0.28, 4.35 - f * 2.0, Math.sin(f * Math.PI * 14) * 0.28));
    }
    const spring = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.052, 8, false),
      makeMetal(0xe2e8f0, 0.25, 0.55)
    );
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 24), makeMetal(0xef4444, 0.3, 0.38));
    weight.position.set(0, 1.98, 0);
    group.add(pole, frame, spring, weight);
    state.spring = spring;
    state.weight = weight;
    return true;
  }

  if (simId === '3d-25') {
    // Hydraulic Press Pascal 3D
    const fluid1 = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 1.9, 24), makeMatte(0x0ea5e9, 0.25));
    fluid1.position.set(-1.6, 1.45, 0);
    const fluid2 = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 1.65, 28), makeMatte(0x0ea5e9, 0.25));
    fluid2.position.set(1.3, 1.32, 0);
    const cyl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 2.7, 24, 1, true), makeSoftGlass(0xbae6fd, 0.3));
    cyl1.position.set(-1.6, 1.6, 0);
    const cyl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.8, 28, 1, true), makeSoftGlass(0xbae6fd, 0.3));
    cyl2.position.set(1.3, 1.65, 0);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 0.75), makeMatte(0x0284c7, 0.32));
    bridge.position.set(-0.15, 0.5, 0);
    const pis1 = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.26, 24), makeMetal(0xcbd5e1));
    pis1.position.set(-1.6, 2.5, 0);
    const pis2 = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.3, 28), makeMetal(0xf59e0b));
    pis2.position.set(1.3, 2.15, 0);
    group.add(bridge, fluid1, fluid2, cyl1, cyl2, pis1, pis2);
    state.pis1 = pis1;
    state.pis2 = pis2;
    state.fluid1 = fluid1;
    state.fluid2 = fluid2;
    return true;
  }

  if (simId === '3d-26') {
    // Transverse & Longitudinal Waves 3D
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 14), makeMetal(0x94a3b8));
    postL.position.set(-3.3, 1.3, 0);
    const postR = postL.clone();
    postR.position.set(3.3, 1.3, 0);
    const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6.6, 8), makeMatte(0x64748b));
    axis.rotation.z = Math.PI / 2;
    axis.position.set(0, 2.0, 0);
    const count = 48;
    const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 14, 14), makeMetal(0x38bdf8, 0.28, 0.32), count);
    spheres.frustumCulled = false;
    group.add(postL, postR, axis, spheres);
    state.spheres = spheres;
    state.count = count;
    return true;
  }

  if (simId === '3d-27') {
    // Electromagnetic Wave E perpendicular B in 3D
    const n = 40;
    const eBars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1, 0.07), new THREE.MeshBasicMaterial({ color: 0xf87171 }), n);
    const bBars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 1), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), n);
    eBars.frustumCulled = false;
    bBars.frustumCulled = false;
    const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 7.2, 10), makeMatte(0xe2e8f0));
    axis.rotation.z = Math.PI / 2;
    axis.position.set(0, 2.0, 0);
    const standL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 12), makeMetal(0x94a3b8));
    standL.position.set(-3.4, 1.1, 0);
    const standR = standL.clone();
    standR.position.set(3.4, 1.1, 0);
    group.add(axis, standL, standR, eBars, bBars);
    state.eBars = eBars;
    state.bBars = bBars;
    state.n = n;
    return true;
  }

  if (simId === '3d-28') {
    // Electric Dipole 3D Field Lines
    const posQ = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 24), makeMetal(0xef4444, 0.25, 0.3));
    posQ.position.set(-1.5, 2.0, 0);
    const negQ = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 24), makeMetal(0x38bdf8, 0.25, 0.3));
    negQ.position.set(1.5, 2.0, 0);
    const standL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.5, 12), makeMetal(0x94a3b8));
    standL.position.set(-1.5, 0.95, 0);
    const standR = standL.clone();
    standR.position.set(1.5, 0.95, 0);
    group.add(standL, standR, posQ, negQ);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.5, 2.0, 0),
        new THREE.Vector3(-0.5, 2.0 + Math.cos(ang) * 1.35, Math.sin(ang) * 1.35),
        new THREE.Vector3(0.5, 2.0 + Math.cos(ang) * 1.35, Math.sin(ang) * 1.35),
        new THREE.Vector3(1.5, 2.0, 0),
      ]);
      group.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 32, 0.032, 8, false),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        )
      );
      const midPt = curve.getPoint(0.5);
      const dir = curve.getTangent(0.5).normalize();
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      arrow.position.copy(midPt);
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      group.add(arrow);
    }
    state.dipole = [posQ, negQ];
    return true;
  }

  if (simId === '3d-29') {
    // Parallel Plate Capacitor + Dielectric Slab 3D
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.16), makeMetal(0xef4444, 0.3, 0.4));
    p1.position.set(0, 2.0, -0.9);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.16), makeMetal(0x0ea5e9, 0.3, 0.4));
    p2.position.set(0, 2.0, 0.9);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.9, 0.9), makeMatte(0xf59e0b, 0.38));
    slab.position.set(0.4, 2.0, 0);
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.85, 12), makeMetal(0x94a3b8));
    post1.position.set(0, 0.62, -0.9);
    const post2 = post1.clone();
    post2.position.set(0, 0.62, 0.9);
    group.add(post1, post2, p1, p2, slab);
    state.p1 = p1;
    state.p2 = p2;
    state.post1 = post1;
    state.post2 = post2;
    state.slab = slab;
    return true;
  }

  if (simId === '3d-30') {
    // 3D Electric Circuit Bench (Battery + Resistor + Glowing Bulb)
    const battery = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.85), makeMetal(0x0284c7, 0.32, 0.35));
    battery.position.set(-2.0, 0.72, 0);
    const termPos = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.25, 16), makeMatte(0xef4444));
    termPos.position.set(-2.0, 1.25, 0.2);
    const termNeg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.25, 16), makeMatte(0x1e293b));
    termNeg.position.set(-2.0, 1.25, -0.2);
    const resistor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 20), makeMatte(0xf59e0b, 0.45));
    resistor.rotation.z = Math.PI / 2;
    resistor.position.set(0, 0.72, -1.75);
    const bulbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.4, 20), makeMetal(0x94a3b8));
    bulbBase.position.set(1.9, 0.55, 0);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 24), bulbMat);
    bulb.position.set(1.9, 1.15, 0);
    const wireLoop = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.045, 10, 48), makeMetal(0xcbd5e1));
    wireLoop.rotation.x = Math.PI / 2;
    wireLoop.position.set(0, 0.72, 0);
    group.add(battery, termPos, termNeg, resistor, bulbBase, bulb, wireLoop);
    state.bulbMat = bulbMat;
    return true;
  }

  if (simId === '3d-31') {
    // Brownian Motion 3D Chamber
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.6, 2.8, 4.0)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    wire.position.set(0, 1.85, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 4.0), makeSoftGlass(0xbae6fd, 0.14));
    glass.position.set(0, 1.85, 0);
    const bigParticle = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 24), makeMetal(0xf59e0b, 0.26, 0.35));
    bigParticle.position.set(0, 1.85, 0);
    const dust = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 10), makeMatte(0x38bdf8, 0.35), 55);
    dust.frustumCulled = false;
    group.add(wire, glass, bigParticle, dust);
    state.bigParticle = bigParticle;
    state.dust = dust;
    return true;
  }

  if (simId === '3d-32') {
    // Solenoid & Compass Needle 3D
    const coils = new THREE.Group();
    for (let i = -4; i <= 4; i++) {
      const turn = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.09, 14, 36), makeMetal(0xf59e0b, 0.3, 0.45));
      turn.rotation.y = Math.PI / 2;
      turn.position.set(i * 0.45, 1.85, 0);
      coils.add(turn);
    }
    const baseRod = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 1.2), makeMetal(0x64748b));
    baseRod.position.set(0, 0.52, 0);
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.0, 12), makeMatte(0xef4444, 0.35));
    needle.rotation.z = -Math.PI / 2;
    needle.position.set(0, 1.85, 0);
    group.add(baseRod, coils, needle);
    state.needle = needle;
    return true;
  }

  if (simId === '3d-33') {
    // Ampere Magnetic Force on Current Wire 3D
    const uMagBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 2.3), makeMetal(0x64748b));
    uMagBase.position.set(0, 0.48, 0);
    const poleN = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.45, 0.42), makeMatte(0xef4444, 0.45));
    poleN.position.set(0, 1.4, -0.94);
    const poleS = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.45, 0.42), makeMatte(0x0ea5e9, 0.45));
    poleS.position.set(0, 1.4, 0.94);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.5), makeMetal(0x94a3b8));
    frame.position.set(0, 3.2, 0);
    const wireSwing = new THREE.Group();
    wireSwing.position.set(0, 3.2, 0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 14), makeMetal(0xf59e0b, 0.25, 0.45));
    rod.position.y = -1.2;
    wireSwing.add(rod);
    group.add(uMagBase, poleN, poleS, frame, wireSwing);
    state.wireSwing = wireSwing;
    return true;
  }

  if (simId === '3d-34') {
    // Faraday Electromagnetic Induction 3D
    const coil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 1.8, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.34, metalness: 0.45, side: THREE.DoubleSide })
    );
    coil.rotation.z = Math.PI / 2;
    coil.position.set(1.1, 1.85, 0);
    const magGroup = new THREE.Group();
    magGroup.position.set(-1.5, 1.85, 0);
    const nHalf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.58, 0.58), makeMatte(0xef4444, 0.4));
    nHalf.position.x = 0.5;
    const sHalf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.58, 0.58), makeMatte(0x0ea5e9, 0.4));
    sHalf.position.x = -0.5;
    magGroup.add(nHalf, sHalf);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.4 })
    );
    lamp.position.set(1.1, 3.25, 0);
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 10), makeMetal(0x94a3b8));
    lampPost.position.set(1.1, 2.8, 0);
    group.add(coil, magGroup, lampPost, lamp);
    state.magGroup = magGroup;
    state.lamp = lamp;
    return true;
  }

  if (simId === '3d-35') {
    // Nuclear Fission Chain Reaction 3D
    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(5.6, 3.2, 3.2)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    frame.position.set(0, 1.85, 0);
    const nuclei: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 20), makeMetal(0x10b981, 0.3, 0.32));
      m.position.set(((i % 3) - 1) * 1.8, 1.85 + (Math.floor(i / 3) - 1) * 0.85, ((i % 2) - 0.5) * 1.2);
      group.add(m);
      nuclei.push(m);
    }
    const neutrons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 18);
    neutrons.frustumCulled = false;
    group.add(frame, neutrons);
    state.fissionNuclei = nuclei;
    state.neutrons = neutrons;
    return true;
  }

  if (simId === '3d-36') {
    // Photoelectric Quantum Tube + Optical Bench 3D
    const tubeGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 4.4, 28), makeSoftGlass(0xbae6fd, 0.22));
    tubeGlass.rotation.z = Math.PI / 2;
    tubeGlass.position.set(0, 1.85, 0);
    const cathode = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 1.3), makeMetal(0x0ea5e9, 0.28, 0.45));
    cathode.position.set(-1.95, 1.85, 0);
    const anode = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 1.3), makeMetal(0x94a3b8, 0.28, 0.45));
    anode.position.set(1.95, 1.85, 0);
    const electrons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), 16);
    electrons.frustumCulled = false;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 2.8, 14),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.72 })
    );
    beam.rotation.z = -0.6;
    beam.position.set(-2.85, 2.85, 0);
    group.add(tubeGlass, cathode, anode, electrons, beam);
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
    const omega = safeNum(params.omega, 2.4, 0.2, 10);
    const r = safeNum(params.radius, 2.2, 0.8, 3.5);
    state.armGroup.rotation.y = t * omega;
    state.bob.position.x = r;
    state.arm.scale.x = r / 2.4;
    state.arm.position.x = r * 0.5;
    if (state.fArrow) state.fArrow.position.x = r * 0.65;
    state.track.scale.set(r / 2.4, r / 2.4, 1);
    return true;
  }
  if (simId === '3d-22' && state.massL) {
    const m1 = safeNum(params.m1, 2.5, 0.5, 10);
    const m2 = safeNum(params.m2, 1.5, 0.5, 10);
    const diff = Math.max(-1, Math.min(1, (m1 - m2) * 0.35));
    const disp = Math.sin(t * 1.4) * 0.65 * diff;
    const yL = 2.0 - disp;
    const yR = 2.0 + disp;
    state.massL.position.y = yL;
    state.massR.position.y = yR;
    if (state.ropeL) {
      const lenL = Math.max(0.2, 4.2 - yL);
      state.ropeL.scale.y = lenL / 2.2;
      state.ropeL.position.y = 4.2 - lenL / 2;
    }
    if (state.ropeR) {
      const lenR = Math.max(0.2, 4.2 - yR);
      state.ropeR.scale.y = lenR / 2.2;
      state.ropeR.position.y = 4.2 - lenR / 2;
    }
    state.wheel.rotation.z = disp * 1.5;
    return true;
  }
  if (simId === '3d-23' && state.cart1) {
    const v1 = safeNum(params.v1, 2.5, 0.5, 8);
    const mRatio = safeNum(params.mRatio, 1.0, 0.2, 5);
    const tau = (t * 0.8) % 3.2;
    const tColl = 1.4;
    if (tau < tColl) {
      state.cart1.position.x = Math.max(-2.85, Math.min(2.85, -2.4 + v1 * 0.55 * tau));
      state.cart2.position.x = 0.2;
    } else {
      const dtAfter = tau - tColl;
      const v1p = ((mRatio - 1) / (mRatio + 1)) * v1 * 0.55;
      const v2p = ((2 * mRatio) / (mRatio + 1)) * v1 * 0.55;
      const hitX = Math.max(-2.85, Math.min(2.85, -2.4 + v1 * 0.55 * tColl));
      state.cart1.position.x = Math.max(-2.85, Math.min(2.85, hitX + v1p * dtAfter));
      state.cart2.position.x = Math.max(-2.85, Math.min(2.85, 0.2 + v2p * dtAfter));
    }
    return true;
  }
  if (simId === '3d-24' && state.weight) {
    const force = safeNum(params.force, 20, 0, 120);
    const k = safeNum(params.stiffness, 40, 5, 200);
    const stretch = Math.min(1.35, force / k);
    state.weight.position.y = 2.05 - stretch * 0.85;
    state.spring.scale.y = 1 + stretch * 0.42;
    state.spring.position.y = 4.35 * (1 - state.spring.scale.y);
    return true;
  }
  if (simId === '3d-25' && state.pis1) {
    const f1 = safeNum(params.force1, 40, 0, 120);
    const offset = (f1 / 100) * 0.8;
    state.pis1.position.y = 2.55 - offset;
    state.pis2.position.y = 2.05 + offset * 0.42;
    return true;
  }
  if (simId === '3d-26' && state.spheres) {
    const longMode = Math.round(safeNum(params.waveType, 0, 0, 1)) === 1;
    const freq = safeNum(params.freq, 2.0, 0.2, 6);
    const n = state.count;
    for (let i = 0; i < n; i++) {
      const x0 = -3.1 + (i / (n - 1)) * 6.2;
      const phase = i * 0.45 - t * freq * 3;
      const dx = longMode ? Math.sin(phase) * 0.22 : 0;
      const dy = longMode ? 0 : Math.sin(phase) * 0.55;
      _tmpDummy.position.set(x0 + dx, 2.0 + dy, 0);
      _tmpDummy.scale.set(1, 1, 1);
      _tmpDummy.updateMatrix();
      state.spheres.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.spheres.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-27' && state.eBars) {
    const freq = safeNum(params.freq, 2.0, 0.2, 6);
    const n = state.n;
    for (let i = 0; i < n; i++) {
      const x = -3.3 + (i / (n - 1)) * 6.6;
      const val = Math.sin(i * 0.38 - t * freq * 3);
      _tmpDummy.position.set(x, 2.0 + val * 0.65, 0);
      _tmpDummy.scale.set(1, Math.max(0.05, Math.abs(val) * 1.3), 1);
      _tmpDummy.updateMatrix();
      state.eBars.setMatrixAt(i, _tmpDummy.matrix);

      _tmpDummy.position.set(x, 2.0, val * 0.65);
      _tmpDummy.scale.set(1, 1, Math.max(0.05, Math.abs(val) * 1.3));
      _tmpDummy.updateMatrix();
      state.bBars.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.eBars.instanceMatrix.needsUpdate = true;
    state.bBars.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-29' && state.slab) {
    const d = safeNum(params.distance, 1.8, 0.6, 3.5);
    const ins = safeNum(params.dielectric, 0.5, 0, 1);
    state.p1.position.z = -d * 0.5;
    state.p2.position.z = d * 0.5;
    if (state.post1) state.post1.position.z = -d * 0.5;
    if (state.post2) state.post2.position.z = d * 0.5;
    state.slab.position.x = (1 - ins) * 3.0;
    return true;
  }
  if (simId === '3d-30' && state.bulbMat) {
    const U = safeNum(params.voltage, 12, 0, 24);
    state.bulbMat.emissiveIntensity = Math.min(2.6, U / 6);
    return true;
  }
  if (simId === '3d-31' && state.bigParticle) {
    const T = safeNum(params.tempK, 300, 100, 800);
    const jitter = Math.sqrt(T / 300) * 0.04;
    state.bigParticle.position.x = Math.sin(t * 2.1) * 0.6 + Math.cos(t * 5.7) * jitter * 6;
    state.bigParticle.position.y = 1.85 + Math.cos(t * 1.7) * 0.45;
    for (let i = 0; i < 55; i++) {
      const a = i * 1.7 + t * (T / 120);
      _tmpDummy.position.set(
        Math.cos(a) * 1.95,
        1.85 + Math.sin(a * 1.3) * 1.0,
        Math.sin(a * 0.8) * 1.65
      );
      _tmpDummy.scale.set(1, 1, 1);
      _tmpDummy.updateMatrix();
      state.dust.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.dust.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-32' && state.needle) {
    const current = safeNum(params.current, 4, -10, 10);
    state.needle.rotation.z = current >= 0 ? -Math.PI / 2 : Math.PI / 2;
    return true;
  }
  if (simId === '3d-33' && state.wireSwing) {
    const I = safeNum(params.current, 5, -10, 10);
    const B = safeNum(params.bField, 1.0, 0.1, 3.0);
    state.wireSwing.rotation.z = Math.max(-0.6, Math.min(0.6, I * B * 0.055));
    return true;
  }
  if (simId === '3d-34' && state.magGroup) {
    const freq = safeNum(params.speed, 1.8, 0.2, 6);
    const xPos = -1.2 + Math.sin(t * freq) * 1.6;
    const vMag = Math.abs(Math.cos(t * freq) * freq);
    state.magGroup.position.x = xPos;
    (state.lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.min(2.5, vMag * 0.9);
    return true;
  }
  if (simId === '3d-35' && state.neutrons) {
    const k = safeNum(params.controlRod, 0.7, 0.1, 1.5);
    for (let i = 0; i < 18; i++) {
      const u = ((t * 1.2 + i * 0.25) % 3) / 3;
      const spread = (i % 6) * 0.55 - 1.35;
      _tmpDummy.position.set(-2.4 + u * 4.8 * k, 1.85 + Math.sin(t * 3 + i) * 0.65, spread * u);
      _tmpDummy.scale.set(1, 1, 1);
      _tmpDummy.updateMatrix();
      state.neutrons.setMatrixAt(i, _tmpDummy.matrix);
    }
    state.neutrons.instanceMatrix.needsUpdate = true;
    return true;
  }
  if (simId === '3d-36' && state.electrons) {
    const lambda = safeNum(params.lambdaNm, 350, 200, 750);
    const emits = lambda <= 540;
    state.electrons.visible = emits;
    const col = lambda < 420 ? 0x8b5cf6 : lambda < 520 ? 0x22c55e : 0xef4444;
    (state.photonBeam.material as THREE.MeshBasicMaterial).color.setHex(col);
    if (emits) {
      for (let i = 0; i < 16; i++) {
        const u = (t * 1.5 + i * 0.2) % 1;
        _tmpDummy.position.set(
          -1.85 + u * 3.7,
          1.45 + ((i % 4) - 1.5) * 0.28,
          (Math.floor(i / 4) - 1.5) * 0.24
        );
        _tmpDummy.scale.set(1, 1, 1);
        _tmpDummy.updateMatrix();
        state.electrons.setMatrixAt(i, _tmpDummy.matrix);
      }
      state.electrons.instanceMatrix.needsUpdate = true;
    }
    return true;
  }

  return false;
}
