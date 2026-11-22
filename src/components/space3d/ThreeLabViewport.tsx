import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sim3DDef } from '../../types/physics';
import { animateExtra3DSubject, buildExtra3DSubject } from './extraBuilders';

interface ThreeLabViewportProps {
  sim: Sim3DDef;
  params: Record<string, number>;
  isPlaying: boolean;
  cameraPresetReq: { pos: [number, number, number]; target: [number, number, number]; seq: number } | null;
  snapshotReq: number;
  onWebGLContextError?: (msg: string) => void;
}

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

// Preallocated reusable math objects (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function createLabFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ThreeLabViewport: React.FC<ThreeLabViewportProps> = ({
  sim,
  params,
  isPlaying,
  cameraPresetReq,
  snapshotReq,
  onWebGLContextError,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const latestRef = useRef({ sim, params, isPlaying });
  latestRef.current = { sim, params, isPlaying };

  const sceneRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    subjectGroup?: THREE.Group;
    animState: Record<string, any>;
    camTransition: { active: boolean; pos: THREE.Vector3; target: THREE.Vector3 };
  }>({
    animState: {},
    camTransition: { active: false, pos: new THREE.Vector3(), target: new THREE.Vector3() },
  });

  // Trigger camera preset transition smoothly
  useEffect(() => {
    if (!cameraPresetReq) return;
    sceneRefs.current.camTransition = {
      active: true,
      pos: new THREE.Vector3(...cameraPresetReq.pos),
      target: new THREE.Vector3(...cameraPresetReq.target),
    };
  }, [cameraPresetReq]);

  // Snapshot handler
  useEffect(() => {
    if (snapshotReq === 0) return;
    const { renderer, scene, camera } = sceneRefs.current;
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `3D_${sim.id}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }, [snapshotReq, sim.id]);

  // Initialize Three.js WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebGLContextError?.(
        'Trình duyệt hiện không khởi tạo được ngữ cảnh đồ họa WebGL. Hãy bật tăng tốc phần cứng hoặc thử tải lại trang.'
      );
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 520;
    renderer.setSize(w, h);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onWebGLContextError?.('Ngữ cảnh đồ họa WebGL tạm gián đoạn. Đang chờ khôi phục...');
    };
    const handleContextRestored = () => {
      onWebGLContextError?.('');
    };
    // Ngăn Safari macOS phóng to toàn trang khi chụm hai ngón trên Trackpad bên trong khung 3D
    const handleSafariGesture = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    renderer.domElement.addEventListener('gesturestart', handleSafariGesture, { passive: false });
    renderer.domElement.addEventListener('gesturechange', handleSafariGesture, { passive: false });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1324);
    scene.fog = new THREE.FogExp2(0x0b1324, 0.025);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 150);
    camera.position.set(7, 4.5, 9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.screenSpacePanning = true;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.85;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 2.5;
    controls.maxDistance = 35;
    controls.target.set(0, 1.5, 0);
    controls.addEventListener('start', () => {
      sceneRefs.current.camTransition.active = false;
    });

    // 3-Point Warm/Cool Studio Lighting
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.65);
    keyLight.position.set(8, 14, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-8, 6, -8);
    scene.add(rimLight);

    // Ground Lab Plane
    const floorTex = createLabFloorTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.15 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const subjectGroup = new THREE.Group();
    scene.add(subjectGroup);

    sceneRefs.current.renderer = renderer;
    sceneRefs.current.scene = scene;
    sceneRefs.current.camera = camera;
    sceneRefs.current.controls = controls;
    sceneRefs.current.subjectGroup = subjectGroup;

    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 800;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // Software WebGL afterDraw pacing or rAF loop
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed || document.hidden) return;
      const delta = Math.min(0.05, clock.getDelta());
      const { sim: curSim, params: curParams, isPlaying: playing } = latestRef.current;

      // Smooth Camera Preset Interpolation
      const ct = sceneRefs.current.camTransition;
      if (ct.active) {
        camera.position.lerp(ct.pos, 1 - Math.exp(-6 * delta));
        controls.target.lerp(ct.target, 1 - Math.exp(-6 * delta));
        if (camera.position.distanceTo(ct.pos) < 0.04) ct.active = false;
      }
      controls.update();

      // Update 3D physics animation
      animate3DSubject(curSim.id, curParams, playing ? delta : 0, sceneRefs.current.animState);

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const scheduleNext = () => {
      if (disposed || document.hidden) return;
      clock.getDelta();
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      } else {
        scheduleNext();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    scheduleNext();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.domElement.removeEventListener('gesturestart', handleSafariGesture);
      renderer.domElement.removeEventListener('gesturechange', handleSafariGesture);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      // Giải phóng triệt để toàn bộ geometry, material và texture WebGL khi rời khỏi mô phỏng 3D
      scene.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose());
          else obj.material.dispose();
        }
      });
      if (scene.environment) scene.environment.dispose();
      floorTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onWebGLContextError]);

  // Rebuild composite 3-12 part procedural 3D subject when sim.id changes
  useEffect(() => {
    const group = sceneRefs.current.subjectGroup;
    const camera = sceneRefs.current.camera;
    const controls = sceneRefs.current.controls;
    if (!group) return;

    // Dispose old geometries & materials
    while (group.children.length > 0) {
      const child = group.children[0];
      child.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose());
          else obj.material.dispose();
        }
      });
      group.remove(child);
    }

    const state: Record<string, any> = { elapsed: 0 };
    build3DSubject(sim.id, params, group, state);
    sceneRefs.current.animState = state;

    if (camera && controls && sim.cameraPresets[0]) {
      sceneRefs.current.camTransition = {
        active: true,
        pos: new THREE.Vector3(...sim.cameraPresets[0].pos),
        target: new THREE.Vector3(...sim.cameraPresets[0].target),
      };
    }
  }, [sim.id]);

  // Update structural parameters dynamically where needed
  useEffect(() => {
    const st = sceneRefs.current.animState;
    if (st && st.onParamsChange) {
      st.onParamsChange(params);
    }
  }, [params]);

  return <div ref={mountRef} className="w-full h-full relative" />;
};

// Material helpers with calibrated PBR roughness/metalness
function makeMetal(color: number, roughness = 0.28, metalness = 0.88) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function makeMatte(color: number, roughness = 0.72, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function makeGlass(color = 0xbae6fd) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: isSoftwareGl ? 0.35 : 0.42,
    transmission: isSoftwareGl ? 0 : 0.65,
    ior: 1.5,
    depthWrite: false,
  });
}

function build3DSubject(simId: string, params: Record<string, number>, group: THREE.Group, state: Record<string, any>) {
  // Composite 3-12 part lab pedestal base for grounded apparatus
  const pedestal = new THREE.Group();
  const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(7, 0.2, 5), makeMatte(0x1e293b, 0.85));
  baseSlab.position.y = 0.1;
  baseSlab.receiveShadow = true;
  pedestal.add(baseSlab);
  group.add(pedestal);

  if (buildExtra3DSubject(simId, params, group, state)) {
    return;
  }

  if (simId === '3d-01') {
    // Projectile 3D: Launcher stand (3 parts) + Ball + Trajectory curve
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 24), makeMetal(0x475569));
    stand.position.set(-4, 0.8, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 20), makeMetal(0x0284c7, 0.2, 0.8));
    barrel.rotation.z = -Math.PI / 4;
    barrel.position.set(-3.6, 1.5, 0);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), makeMetal(0xf59e0b, 0.2, 0.85));
    ball.castShadow = true;
    const curvePts = Array.from({ length: 40 }, (_, i) => new THREE.Vector3(-4 + i * 0.25, 1.4, 0));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePts);
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    group.add(stand, barrel, ball, line);
    state.barrel = barrel;
    state.ball = ball;
    state.lineGeo = lineGeo;
    return;
  }

  if (simId === '3d-02') {
    // Inclined plane 3D (ramp + pulley + sliding block + vector arrows)
    const rampGeo = new THREE.BoxGeometry(5.5, 0.2, 2.2);
    const ramp = new THREE.Mesh(rampGeo, makeMatte(0x334155, 0.65));
    ramp.position.set(0, 1.6, 0);
    ramp.rotation.z = -0.45;
    const support = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.6, 16), makeMetal(0x64748b));
    support.position.set(-2.1, 1.4, 0);
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.85), makeMetal(0x0284c7, 0.35, 0.6));
    block.castShadow = true;
    group.add(ramp, support, block);
    state.ramp = ramp;
    state.block = block;
    return;
  }

  if (simId === '3d-03') {
    // 3D Force Vector Addition + Parallelepiped wireframe
    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 20), makeMetal(0xf8fafc));
    origin.position.set(0, 0.6, 0);
    group.add(origin);
    const mkArrow = (col: number) => {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 12), makeMatte(col, 0.3));
      shaft.position.y = 0.5;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 16), makeMatte(col, 0.3));
      tip.position.y = 1.15;
      grp.add(shaft, tip);
      grp.position.set(0, 0.6, 0);
      return grp;
    };
    const a1 = mkArrow(0xef4444);
    const a2 = mkArrow(0x22c55e);
    const a3 = mkArrow(0x38bdf8);
    const aSum = mkArrow(0xf59e0b);
    group.add(a1, a2, a3, aSum);
    state.arrows = { a1, a2, a3, aSum };
    return;
  }

  if (simId === '3d-04') {
    // Lever & Torque 3D
    const fulcrum = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 3), makeMetal(0x64748b));
    fulcrum.position.set(0, 0.9, 0);
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 1.65, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 0.45), makeMetal(0x0284c7));
    const wL = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 20), makeMetal(0xf59e0b));
    const wR = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 20), makeMetal(0x10b981));
    wL.position.set(-2, -0.4, 0);
    wR.position.set(3, -0.4, 0);
    beamGroup.add(beam, wL, wR);
    group.add(fulcrum, beamGroup);
    state.beamGroup = beamGroup;
    state.wL = wL;
    state.wR = wR;
    return;
  }

  if (simId === '3d-05') {
    // 3D Spring Pendulum (stand + coiled tube + bob)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.4, 16), makeMetal(0x94a3b8));
    pole.position.set(-1.6, 2.4, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.2), makeMetal(0x64748b));
    arm.position.set(-0.7, 4.5, 0);
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.7, 24), makeMetal(0x0284c7, 0.25, 0.85));
    bob.position.set(0.1, 2.0, 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      pts.push(new THREE.Vector3(0.1 + Math.cos(t * Math.PI * 16) * 0.26, 4.4 - t * 2.1, Math.sin(t * Math.PI * 16) * 0.26));
    }
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.04, 8, false), makeMetal(0xe2e8f0));
    group.add(pole, arm, spring, bob);
    state.spring = spring;
    state.bob = bob;
    return;
  }

  if (simId === '3d-06') {
    // 3D Simple Pendulum
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 16), makeMetal(0x64748b));
    postL.position.set(-1.5, 2.5, 0);
    const postR = postL.clone();
    postR.position.set(1.5, 2.5, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.25), makeMetal(0x475569));
    topBar.position.set(0, 4.8, 0);
    const pivot = new THREE.Group();
    pivot.position.set(0, 4.75, 0);
    const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3, 12), makeMatte(0xe2e8f0));
    stringMesh.position.y = -1.5;
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 28), makeMetal(0xf59e0b, 0.15, 0.92));
    bob.position.y = -3;
    pivot.add(stringMesh, bob);
    group.add(postL, postR, topBar, pivot);
    state.pivot = pivot;
    state.stringMesh = stringMesh;
    state.bob = bob;
    return;
  }

  if (simId === '3d-07') {
    // Fresnel Phasor 3D Helix
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.04, 16, 64), makeMatte(0x475569));
    ring.position.set(0, 2.2, 2);
    const vecMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 12), makeMetal(0x38bdf8));
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.2, 2);
    vecMesh.rotation.z = -Math.PI / 2;
    vecMesh.position.x = 0.9;
    pivot.add(vecMesh);
    const helixPts = Array.from({ length: 80 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.25) * 1.8, 2.2 + Math.sin(i * 0.25) * 1.8, 2 - i * 0.1));
    const helixGeo = new THREE.BufferGeometry().setFromPoints(helixPts);
    const helix = new THREE.Line(helixGeo, new THREE.LineBasicMaterial({ color: 0xf59e0b }));
    group.add(ring, pivot, helix);
    state.pivot = pivot;
    state.helixGeo = helixGeo;
    return;
  }

  if (simId === '3d-08') {
    // 3D Wave Interference Grid
    const geo = new THREE.PlaneGeometry(7, 5, 48, 36);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.2, wireframe: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 1.2;
    group.add(mesh);
    state.waveGeo = geo;
    return;
  }

  if (simId === '3d-09') {
    // 3D Standing Wave
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 16), makeMetal(0x64748b));
    postL.position.set(-3.2, 1.3, 0);
    const postR = postL.clone();
    postR.position.set(3.2, 1.3, 0);
    const count = 45;
    const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 14, 14), makeMetal(0x38bdf8, 0.2, 0.7), count);
    spheres.frustumCulled = false;
    group.add(postL, postR, spheres);
    state.spheres = spheres;
    state.count = count;
    return;
  }

  if (simId === '3d-10') {
    // Young's Double Slit 3D
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.1, 20), makeMetal(0xdc2626));
    laser.rotation.z = Math.PI / 2;
    laser.position.set(-3.2, 1.5, 0);
    const barrierL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 1.2), makeMatte(0x334155));
    barrierL.position.set(-0.8, 1.4, -0.95);
    const barrierM = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.5), makeMatte(0x334155));
    barrierM.position.set(-0.8, 1.4, 0);
    const barrierR = barrierL.clone();
    barrierR.position.set(-0.8, 1.4, 0.95);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 3.6), makeMatte(0x0f172a));
    screen.position.set(3.0, 1.5, 0);
    const fringes: THREE.Mesh[] = [];
    for (let k = -3; k <= 3; k++) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.3, 0.14), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      fr.position.set(2.91, 1.5, k * 0.45);
      group.add(fr);
      fringes.push(fr);
    }
    group.add(laser, barrierL, barrierM, barrierR, screen);
    state.fringes = fringes;
    return;
  }

  if (simId === '3d-11') {
    // Electric field plates + deflected particle stream
    const topP = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 2.2), makeMetal(0xdc2626));
    topP.position.set(0, 2.9, 0);
    const botP = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 2.2), makeMetal(0x0284c7));
    botP.position.set(0, 0.9, 0);
    const particles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), 24);
    particles.frustumCulled = false;
    group.add(topP, botP, particles);
    state.particles = particles;
    return;
  }

  if (simId === '3d-12') {
    // Magnetic Helmholtz coils + Helical charge path
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.12, 16, 48), makeMetal(0xd97706));
    coil1.position.set(0, 2.0, -1.6);
    const coil2 = coil1.clone();
    coil2.position.set(0, 2.0, 1.6);
    const charge = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 20), makeMetal(0x38bdf8, 0.1, 0.9));
    const helixPts = Array.from({ length: 90 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.3) * 0.9, 2.0 + Math.sin(i * 0.3) * 0.9, -2.5 + i * 0.055));
    const helixGeo = new THREE.BufferGeometry().setFromPoints(helixPts);
    const helix = new THREE.Line(helixGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    group.add(coil1, coil2, charge, helix);
    state.charge = charge;
    state.helixGeo = helixGeo;
    return;
  }

  if (simId === '3d-13') {
    // 3D AC Generator
    const poleN = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 2.2), makeMatte(0xdc2626));
    poleN.position.set(-2.2, 1.8, 0);
    const poleS = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 2.2), makeMatte(0x0284c7));
    poleS.position.set(2.2, 1.8, 0);
    const rotor = new THREE.Group();
    rotor.position.set(0, 1.8, 0);
    const coilFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 1.8), makeMetal(0xf59e0b));
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 12, 24), makeMetal(0xeab308));
    ring1.position.set(0, 0, 1.5);
    rotor.add(coilFrame, ring1);
    group.add(poleN, poleS, rotor);
    state.rotor = rotor;
    return;
  }

  if (simId === '3d-14') {
    // 3D Transformer
    const coreTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 0.7), makeMetal(0x475569));
    coreTop.position.set(0, 2.8, 0);
    const coreBot = coreTop.clone();
    coreBot.position.set(0, 0.6, 0);
    const coreL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.0, 0.7), makeMetal(0x475569));
    coreL.position.set(-1.5, 1.7, 0);
    const coreR = coreL.clone();
    coreR.position.set(1.5, 1.7, 0);
    const coil1 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.5, 24), makeMetal(0x0284c7));
    coil1.position.set(-1.5, 1.7, 0);
    const coil2 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.5, 24), makeMetal(0xdc2626));
    coil2.position.set(1.5, 1.7, 0);
    group.add(coreTop, coreBot, coreL, coreR, coil1, coil2);
    state.coil1 = coil1;
    state.coil2 = coil2;
    return;
  }

  if (simId === '3d-15' || simId === '3d-16') {
    // Ideal gas kinetic box OR Piston cylinder
    if (simId === '3d-15') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), makeGlass(0xbae6fd));
      box.position.set(0, 1.9, 0);
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.2, 3.2, 3.2)), new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
      wire.position.set(0, 1.9, 0);
      group.add(wire, box);
    } else {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3.6, 32, 1, true), makeGlass(0xbae6fd));
      cyl.position.set(0, 2.0, 0);
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.25, 32), makeMetal(0x94a3b8));
      piston.position.set(0, 2.8, 0);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 16), makeMetal(0x64748b));
      rod.position.set(0, 3.7, 0);
      group.add(cyl, piston, rod);
      state.piston = piston;
      state.rod = rod;
    }
    const maxCount = 100;
    const mols = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 12, 12), makeMetal(0x38bdf8, 0.2, 0.3), maxCount);
    mols.frustumCulled = false;
    group.add(mols);
    state.mols = mols;
    state.molData = Array.from({ length: maxCount }, () => ({
      pos: new THREE.Vector3((Math.random() - 0.5) * 2.2, 0.6 + Math.random() * 2.0, (Math.random() - 0.5) * 2.2),
      vel: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
    }));
    return;
  }

  if (simId === '3d-17') {
    // Nucleus & Atom 3D
    const nucleus = new THREE.Group();
    nucleus.position.set(0, 2.0, 0);
    for (let i = 0; i < 12; i++) {
      const nucleon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), makeMetal(i % 2 === 0 ? 0xdc2626 : 0x0284c7, 0.3, 0.4));
      const a = i * 2.4;
      nucleon.position.set(Math.cos(a) * 0.25, Math.sin(a * 1.3) * 0.25, Math.sin(a) * 0.25);
      nucleus.add(nucleon);
    }
    const orbits: THREE.Group[] = [];
    for (let k = 0; k < 3; k++) {
      const og = new THREE.Group();
      og.position.set(0, 2.0, 0);
      og.rotation.set(k * 0.8, k * 1.1, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.025, 10, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      const electron = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      electron.position.set(1.9, 0, 0);
      og.add(ring, electron);
      group.add(og);
      orbits.push(og);
    }
    group.add(nucleus);
    state.nucleus = nucleus;
    state.orbits = orbits;
    return;
  }

  if (simId === '3d-18') {
    // Radiation alpha/beta/gamma in B field
    const leadBox = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), makeMetal(0x334155));
    leadBox.position.set(-2.5, 1.0, 0);
    const beamG = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5, 12), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    beamG.rotation.z = Math.PI / 2;
    beamG.position.set(0.5, 1.0, 0);
    const beamA = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-2, 1, 0), new THREE.Vector3(0.5, 1.2, 0.3), new THREE.Vector3(3, 1.6, 0.9)]), 24, 0.05, 8, false), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    const beamB = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-2, 1, 0), new THREE.Vector3(0.5, 1.1, -0.5), new THREE.Vector3(3, 1.3, -2.0)]), 24, 0.04, 8, false), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    group.add(leadBox, beamG, beamA, beamB);
    return;
  }

  if (simId === '3d-19') {
    // Solar System Kepler 3D
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 32), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    sun.position.set(-0.8, 1.6, 0);
    const planets = [
      { r: 0.22, a: 2.2, color: 0x38bdf8, speed: 1.8 },
      { r: 0.32, a: 3.4, color: 0xef4444, speed: 1.05 },
      { r: 0.42, a: 4.8, color: 0xa855f7, speed: 0.65 },
    ].map((p) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 24, 24), makeMatte(p.color, 0.45));
      group.add(m);
      return { ...p, mesh: m };
    });
    group.add(sun);
    state.planets = planets;
    return;
  }

  // 3d-20: Optical Prism Dispersion 3D
  const prismGeo = new THREE.CylinderGeometry(1.3, 1.3, 1.6, 3);
  const prism = new THREE.Mesh(prismGeo, makeGlass(0xe0f2fe));
  prism.position.set(0, 1.5, 0);
  const whiteRay = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.0, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  whiteRay.rotation.z = Math.PI / 2 - 0.15;
  whiteRay.position.set(-2.1, 1.25, 0);
  group.add(prism, whiteRay);
  const spectrum = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x06b6d4, 0x3b82f6, 0x8b5cf6];
  spectrum.forEach((col, i) => {
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 8), new THREE.MeshBasicMaterial({ color: col }));
    ray.rotation.z = Math.PI / 2 + 0.15 + i * 0.06;
    ray.position.set(2.2, 1.35 - i * 0.14, 0);
    group.add(ray);
  });
}

function animate3DSubject(simId: string, params: Record<string, number>, dt: number, state: Record<string, any>) {
  state.elapsed = (state.elapsed || 0) + dt;
  const t = state.elapsed;

  if (animateExtra3DSubject(simId, params, dt, state)) {
    return;
  }

  if (simId === '3d-01' && state.ball) {
    const v0 = params.v0 ?? 14;
    const ang = ((params.angle ?? 45) * Math.PI) / 180;
    const h0 = params.height ?? 1;
    state.barrel.rotation.z = ang - Math.PI / 2;
    const vx = v0 * Math.cos(ang);
    const vy = v0 * Math.sin(ang);
    const g = 9.8;
    const tFlight = (vy + Math.sqrt(vy * vy + 2 * g * (h0 + 0.5))) / g;
    const tau = t % (tFlight + 0.6);
    const tc = Math.min(tau, tFlight);
    const x = -3.6 + vx * tc * 0.38;
    const y = Math.max(0.35, 1.4 + h0 * 0.4 + (vy * tc - 0.5 * g * tc * tc) * 0.38);
    state.ball.position.set(x, y, 0);
  } else if (simId === '3d-02' && state.ramp) {
    const ang = ((params.angle ?? 28) * Math.PI) / 180;
    state.ramp.rotation.z = -ang;
    const slide = ((t * 1.4) % 4) - 2;
    state.block.position.set(slide * Math.cos(ang), 1.9 - slide * Math.sin(ang), 0);
    state.block.rotation.z = -ang;
  } else if (simId === '3d-03' && state.arrows) {
    const { a1, a2, a3, aSum } = state.arrows;
    const f1 = params.f1 ?? 3;
    const f2 = params.f2 ?? 2.5;
    const f3 = params.f3 ?? 2;
    a1.rotation.set(0, 0, -Math.PI / 2);
    a1.scale.set(1, f1, 1);
    a2.rotation.set(0, 0, 0);
    a2.scale.set(1, f2, 1);
    a3.rotation.set(Math.PI / 2, 0, 0);
    a3.scale.set(1, f3, 1);
    _vec3A.set(f1, f2, f3);
    const len = _vec3A.length();
    _vec3B.copy(_vec3A).normalize();
    aSum.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _vec3B);
    aSum.scale.set(1, len, 1);
  } else if (simId === '3d-04' && state.beamGroup) {
    const diff = (params.mRight ?? 2) * (params.dRight ?? 3) - (params.mLeft ?? 3) * (params.dLeft ?? 2);
    const targetTilt = Math.max(-0.32, Math.min(0.32, -diff * 0.04));
    state.beamGroup.rotation.z = THREE.MathUtils.damp(state.beamGroup.rotation.z, targetTilt, 6, dt || 0.016);
    state.wL.position.x = -(params.dLeft ?? 2) * 0.85;
    state.wR.position.x = (params.dRight ?? 3) * 0.85;
  } else if (simId === '3d-05' && state.bob) {
    const k = params.k ?? 35;
    const m = params.mass ?? 0.6;
    const amp = params.amp ?? 0.8;
    const omega = Math.sqrt(k / m);
    const yOff = amp * Math.cos(omega * t);
    state.bob.position.y = 2.0 + yOff;
    state.spring.scale.y = 1 - yOff * 0.35;
    state.spring.position.y = 4.4 * (1 - state.spring.scale.y);
  } else if (simId === '3d-06' && state.pivot) {
    const len = params.length ?? 3.0;
    const a0 = ((params.angle0 ?? 18) * Math.PI) / 180;
    const omega = Math.sqrt(9.8 / len);
    state.pivot.rotation.z = a0 * Math.cos(omega * t);
  } else if (simId === '3d-07' && state.pivot) {
    const amp = params.amp ?? 1.8;
    const omega = params.omega ?? 2.5;
    state.pivot.rotation.z = omega * t;
    state.pivot.scale.set(amp / 1.8, amp / 1.8, 1);
  } else if (simId === '3d-08' && state.waveGeo) {
    const sep = (params.sep ?? 3) * 0.5;
    const freq = params.freq ?? 1.6;
    const pos = state.waveGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r1 = Math.hypot(x + sep, z);
      const r2 = Math.hypot(x - sep, z);
      const y = 0.28 * (Math.sin(4 * r1 - freq * 5 * t) + Math.sin(4 * r2 - freq * 5 * t));
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    state.waveGeo.computeVertexNormals();
  } else if (simId === '3d-09' && state.spheres) {
    const k = params.harmonics ?? 3;
    const amp = params.amp ?? 0.8;
    const n = state.count;
    for (let i = 0; i < n; i++) {
      const frac = i / (n - 1);
      const x = -3.2 + frac * 6.4;
      const y = 2.0 + amp * Math.sin(k * Math.PI * frac) * Math.cos(5 * t);
      _dummy.position.set(x, y, 0);
      _dummy.updateMatrix();
      state.spheres.setMatrixAt(i, _dummy.matrix);
    }
    state.spheres.instanceMatrix.needsUpdate = true;
  } else if (simId === '3d-11' && state.particles) {
    const U = params.voltage ?? 250;
    const spd = params.speed ?? 1.25;
    for (let i = 0; i < 24; i++) {
      const tau = ((t * spd + i * 0.12) % 2.4) / 2.4;
      const x = -2.2 + tau * 4.4;
      const y = Math.min(2.75, 1.9 + tau * tau * (U / 320));
      _dummy.position.set(x, y, 0);
      _dummy.updateMatrix();
      state.particles.setMatrixAt(i, _dummy.matrix);
    }
    state.particles.instanceMatrix.needsUpdate = true;
  } else if (simId === '3d-12' && state.charge) {
    const B = params.bField ?? 2.5;
    const pitch = params.pitch ?? 0.8;
    const r = 1.6 / B;
    const tau = (t * 2.2) % 6;
    state.charge.position.set(Math.cos(tau * 3) * r, 2.0 + Math.sin(tau * 3) * r, -2.5 + tau * pitch);
  } else if (simId === '3d-13' && state.rotor) {
    const spd = params.speed ?? 2.5;
    state.rotor.rotation.z = t * spd;
  } else if ((simId === '3d-15' || simId === '3d-16') && state.mols) {
    const tempK = params.tempK ?? 300;
    const count = simId === '3d-15' ? (params.count ?? 70) : 60;
    const volRatio = simId === '3d-16' ? (params.volumeRatio ?? 70) / 100 : 1;
    const maxY = 0.4 + volRatio * 3.0;
    if (state.piston) {
      state.piston.position.y = maxY;
      state.rod.position.y = maxY + 0.9;
    }
    const speedScale = Math.sqrt(tempK / 300) * 2.5;
    state.mols.count = count;
    for (let i = 0; i < count; i++) {
      const md = state.molData[i];
      md.pos.addScaledVector(md.vel, dt * speedScale);
      const boundXZ = simId === '3d-16' ? 1.05 : 1.45;
      if (Math.abs(md.pos.x) > boundXZ) {
        md.pos.x = Math.sign(md.pos.x) * boundXZ;
        md.vel.x *= -1;
      }
      if (Math.abs(md.pos.z) > boundXZ) {
        md.pos.z = Math.sign(md.pos.z) * boundXZ;
        md.vel.z *= -1;
      }
      if (md.pos.y < 0.4 || md.pos.y > maxY - 0.15) {
        md.pos.y = Math.max(0.4, Math.min(maxY - 0.15, md.pos.y));
        md.vel.y *= -1;
      }
      _dummy.position.copy(md.pos);
      _dummy.updateMatrix();
      state.mols.setMatrixAt(i, _dummy.matrix);
    }
    state.mols.instanceMatrix.needsUpdate = true;
  } else if (simId === '3d-17' && state.orbits) {
    state.nucleus.rotation.y = t * 0.6;
    state.orbits.forEach((og: THREE.Group, idx: number) => {
      og.rotation.z = t * (1.8 + idx * 0.6);
    });
  } else if (simId === '3d-19' && state.planets) {
    const spd = params.speed ?? 1.0;
    const ecc = params.ecc ?? 0.2;
    state.planets.forEach((p: any) => {
      const ang = t * spd * p.speed;
      const b = p.a * Math.sqrt(1 - ecc * ecc);
      p.mesh.position.set(-0.8 + p.a * Math.cos(ang), 1.6, b * Math.sin(ang));
    });
  }
}
