import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sim3DDef } from '../../types/physics';
import { animateExtra3DSubject, buildExtra3DSubject } from './extraBuilders';

export type CameraViewMode = 'perspective' | 'front' | 'side' | 'top' | 'zoomIn' | 'zoomOut' | 'resetView';

export interface SceneOverlayOptions {
  grid: boolean;
  axes: boolean;
  vectors: boolean;
  trajectory: boolean;
}

export interface CameraCommand {
  mode: CameraViewMode;
  seq: number;
}

export interface ProjectileMetrics {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  v: number;
  tFlight: number;
  hMax: number;
  xPeak: number;
  range: number;
  landed: boolean;
  trajectory: Array<{ x: number; y: number }>;
}

interface ThreeLabViewportProps {
  sim: Sim3DDef;
  params: Record<string, number>;
  isPlaying: boolean;
  simSpeed: number;
  resetSeq: number;
  theme?: 'light' | 'dark';
  overlays?: SceneOverlayOptions;
  cameraCommand: CameraCommand | null;
  snapshotReq: number;
  onWebGLContextError?: (msg: string) => void;
  onMetrics?: (metrics: ProjectileMetrics | null) => void;
}

// Preallocated reusable math objects (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3Up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _box = new THREE.Box3();
const _boxSize = new THREE.Vector3();
const _boxCenter = new THREE.Vector3();

function safeNum(v: number | undefined, fallback: number, min?: number, max?: number): number {
  let n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  if (min !== undefined && n < min) n = min;
  if (max !== undefined && n > max) n = max;
  return n;
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function computeProjectileKinematics(params: Record<string, number>) {
  const v0 = safeNum(params.v0, 14, 1, 60);
  const angleDeg = safeNum(params.angle, 45, 0, 89);
  const alpha = (angleDeg * Math.PI) / 180;
  const h0 = safeNum(params.height, 1, 0, 50);
  const g = safeNum(params.g, 9.81, 0.5, 30);

  const vx0 = v0 * Math.cos(alpha);
  const vy0 = v0 * Math.sin(alpha);
  const disc = Math.max(0, vy0 * vy0 + 2 * g * h0);
  const tFlight = (vy0 + Math.sqrt(disc)) / g;
  const tPeak = Math.max(0, vy0 / g);
  const xPeak = vx0 * tPeak;
  const hMax = h0 + vy0 * tPeak - 0.5 * g * tPeak * tPeak;
  const range = vx0 * tFlight;

  return { v0, angleDeg, alpha, h0, g, vx0, vy0, tFlight, tPeak, xPeak, hMax, range };
}

function createLabFloorTexture(theme: 'light' | 'dark' = 'light'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    if (theme === 'light') {
      ctx.fillStyle = '#edf2f7';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.22)';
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
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 32; i < 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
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
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 32; i < 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj: any) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m: any) => {
        if (!m) return;
        const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'];
        texKeys.forEach((k) => {
          if (m[k] && typeof m[k].dispose === 'function') {
            m[k].dispose();
          }
        });
        if (typeof m.dispose === 'function') m.dispose();
      });
    }
  });
}

function computeFittedCameraPose(
  camera: THREE.PerspectiveCamera,
  subjectGroup: THREE.Group,
  mode: 'perspective' | 'front' | 'side' | 'top'
): { pos: THREE.Vector3; target: THREE.Vector3; distance: number } {
  subjectGroup.updateMatrixWorld(true);
  _box.setFromObject(subjectGroup);

  if (
    _box.isEmpty() ||
    !Number.isFinite(_box.min.x) ||
    !Number.isFinite(_box.max.x) ||
    !Number.isFinite(_box.min.y) ||
    !Number.isFinite(_box.max.y)
  ) {
    return {
      pos: new THREE.Vector3(7, 5, 10),
      target: new THREE.Vector3(0, 1.8, 0),
      distance: 12,
    };
  }

  _box.getSize(_boxSize);
  _box.getCenter(_boxCenter);

  const safeW = Math.max(1.5, _boxSize.x);
  const safeH = Math.max(1.5, _boxSize.y);
  const safeD = Math.max(1.5, _boxSize.z);
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const aspect = Math.max(0.5, camera.aspect || 1.5);

  const hFov = 2 * Math.atan(Math.tan(fovRad / 2) * aspect);
  let distV = (safeH / 2) / Math.tan(fovRad / 2);
  let distH = (safeW / 2) / Math.tan(hFov / 2);
  if (mode === 'top') {
    distV = (safeD / 2) / Math.tan(fovRad / 2);
    distH = (safeW / 2) / Math.tan(hFov / 2);
  } else if (mode === 'side') {
    distH = (safeD / 2) / Math.tan(hFov / 2);
  }
  const baseDist = Math.max(distV, distH, Math.max(safeW, safeH, safeD) * 0.65) * 1.48;
  const distance = Math.max(5.5, Math.min(180, baseDist + safeD * 0.35));

  const target = _boxCenter.clone();
  const pos = new THREE.Vector3();
  if (mode === 'front') {
    pos.set(target.x, Math.max(target.y + safeH * 0.08, 1.5), target.z + distance);
  } else if (mode === 'side') {
    pos.set(target.x + distance, Math.max(target.y + safeH * 0.1, 1.5), target.z);
  } else if (mode === 'top') {
    pos.set(target.x, Math.max(target.y + distance, 6), target.z + Math.max(0.6, distance * 0.08));
  } else {
    pos.set(
      target.x + distance * 0.52,
      Math.max(target.y + distance * 0.36, 2.2),
      target.z + distance * 0.82
    );
  }

  return { pos, target, distance };
}

function wavelengthToHex(nm: number): number {
  if (nm < 440) return 0x8b5cf6;
  if (nm < 490) return 0x3b82f6;
  if (nm < 520) return 0x06b6d4;
  if (nm < 565) return 0x22c55e;
  if (nm < 590) return 0xeab308;
  if (nm < 625) return 0xf97316;
  return 0xef4444;
}

export const ThreeLabViewport: React.FC<ThreeLabViewportProps> = ({
  sim,
  params,
  isPlaying,
  simSpeed,
  resetSeq,
  theme = 'light',
  overlays = { grid: true, axes: true, vectors: true, trajectory: true },
  cameraCommand,
  snapshotReq,
  onWebGLContextError,
  onMetrics,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onErrorRef = useRef(onWebGLContextError);
  const onMetricsRef = useRef(onMetrics);
  onErrorRef.current = onWebGLContextError;
  onMetricsRef.current = onMetrics;

  const latestRef = useRef({ sim, params, isPlaying, simSpeed, theme, overlays });
  latestRef.current = { sim, params, isPlaying, simSpeed, theme, overlays };

  const sceneRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    floor?: THREE.Mesh;
    floorTexLight?: THREE.CanvasTexture;
    floorTexDark?: THREE.CanvasTexture;
    subjectGroup?: THREE.Group;
    animState: Record<string, any>;
    isSoftwareGl: boolean;
    lastMetricsEmit: number;
    camTransition: { active: boolean; pos: THREE.Vector3; target: THREE.Vector3 };
  }>({
    animState: {},
    isSoftwareGl: false,
    lastMetricsEmit: 0,
    camTransition: { active: false, pos: new THREE.Vector3(), target: new THREE.Vector3() },
  });

  const applyCameraMode = (mode: CameraViewMode, instant = false) => {
    const { camera, controls, subjectGroup } = sceneRefs.current;
    if (!camera || !controls || !subjectGroup) return;

    if (mode === 'zoomIn' || mode === 'zoomOut') {
      const factor = mode === 'zoomIn' ? 0.78 : 1.28;
      const offset = camera.position.clone().sub(controls.target);
      const nextLen = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
      offset.setLength(nextLen);
      const nextPos = controls.target.clone().add(offset);
      if (instant) {
        camera.position.copy(nextPos);
        controls.update();
      } else {
        sceneRefs.current.camTransition = {
          active: true,
          pos: nextPos,
          target: controls.target.clone(),
        };
      }
      return;
    }

    const fitMode = mode === 'resetView' ? 'perspective' : mode;
    const pose = computeFittedCameraPose(camera, subjectGroup, fitMode);
    camera.near = Math.max(0.05, pose.distance / 250);
    camera.far = Math.max(250, pose.distance * 10);
    camera.updateProjectionMatrix();
    controls.minDistance = Math.max(1.8, pose.distance * 0.16);
    controls.maxDistance = Math.max(45, pose.distance * 5.0);

    if (instant) {
      camera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      controls.update();
      sceneRefs.current.camTransition.active = false;
    } else {
      sceneRefs.current.camTransition = {
        active: true,
        pos: pose.pos,
        target: pose.target,
      };
    }
  };

  // Handle imperative camera buttons (front, top, perspective, zoomIn, zoomOut, resetView)
  useEffect(() => {
    if (!cameraCommand) return;
    applyCameraMode(cameraCommand.mode, false);
  }, [cameraCommand]);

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

  // Initialize Three.js WebGLRenderer strictly ONCE (fixes recreation bug on state updates)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      onErrorRef.current?.(
        'Trình duyệt hiện không khởi tạo được ngữ cảnh đồ họa WebGL. Hãy bật tăng tốc phần cứng hoặc thử tải lại trang.'
      );
      return;
    }

    const gl = renderer.getContext();
    const isSoftwareGl = detectSoftwareGl(gl);
    sceneRefs.current.isSoftwareGl = isSoftwareGl;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(240, container.clientWidth || 800);
    const h = Math.max(240, container.clientHeight || 480);
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    renderer.domElement.style.webkitUserSelect = 'none';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onErrorRef.current?.('Ngữ cảnh đồ họa WebGL tạm gián đoạn. Đang chờ khôi phục...');
    };
    const handleContextRestored = () => {
      onErrorRef.current?.('');
    };
    const handleSafariGesture = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    renderer.domElement.addEventListener('gesturestart', handleSafariGesture, { passive: false });
    renderer.domElement.addEventListener('gesturechange', handleSafariGesture, { passive: false });

    const scene = new THREE.Scene();
    const initTheme = latestRef.current.theme;
    const bgHex = initTheme === 'light' ? 0xeaf0f6 : 0x0b1324;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, initTheme === 'light' ? 0.005 : 0.008);

    // Safe environment generation: never abort scene init if PMREMGenerator fails
    let envTex: THREE.Texture | null = null;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTex;
      roomEnv.dispose();
      pmremGenerator.dispose();
    } catch {
      scene.environment = null;
    }

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 300);
    camera.position.set(10, 6, 12);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.screenSpacePanning = true;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 2.0;
    controls.maxDistance = 120;
    controls.target.set(0, 1.8, 0);
    controls.addEventListener('start', () => {
      sceneRefs.current.camTransition.active = false;
    });

    // Reliable 4-point Studio Lighting (visible even without environment map)
    const ambient = new THREE.AmbientLight(0xf1f5f9, 0.72);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(14, 22, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -20;
    keyLight.shadow.camera.right = 20;
    keyLight.shadow.camera.top = 20;
    keyLight.shadow.camera.bottom = -20;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.9);
    fillLight.position.set(-14, 10, -10);
    scene.add(fillLight);

    // Dual-theme Metric Lab Floor Plane
    const floorTexLight = createLabFloorTexture('light');
    const floorTexDark = createLabFloorTexture('dark');
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    floorTexLight.anisotropy = maxAniso;
    floorTexDark.anisotropy = maxAniso;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({
        map: initTheme === 'light' ? floorTexLight : floorTexDark,
        roughness: 0.85,
        metalness: 0.06,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    floor.visible = latestRef.current.overlays.grid;
    scene.add(floor);

    const subjectGroup = new THREE.Group();
    scene.add(subjectGroup);

    sceneRefs.current.renderer = renderer;
    sceneRefs.current.scene = scene;
    sceneRefs.current.camera = camera;
    sceneRefs.current.controls = controls;
    sceneRefs.current.floor = floor;
    sceneRefs.current.floorTexLight = floorTexLight;
    sceneRefs.current.floorTexDark = floorTexDark;
    sceneRefs.current.subjectGroup = subjectGroup;

    // Build initial subject right away (guarantees zero empty frame on first mount)
    const initState: Record<string, any> = { elapsed: 0, trailCount: 0 };
    build3DSubject(latestRef.current.sim.id, latestRef.current.params, subjectGroup, initState);
    sceneRefs.current.animState = initState;
    const initMetrics = animate3DSubject(
      latestRef.current.sim.id,
      latestRef.current.params,
      0,
      initState
    );
    if (initMetrics) onMetricsRef.current?.(initMetrics);
    applyCameraMode('perspective', true);
    onErrorRef.current?.('');

    const handleResize = () => {
      if (!container) return;
      const nw = Math.max(240, container.clientWidth || 800);
      const nh = Math.max(240, container.clientHeight || 480);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl2.fenceSync?.(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
        if (status === gl2.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl2.deleteSync(sync);
          frameId = window.setTimeout(cb, 70);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed || document.hidden) return;
      const rawDelta = Math.min(0.05, clock.getDelta());
      const { sim: curSim, params: curParams, isPlaying: playing, simSpeed: spd } = latestRef.current;

      const ct = sceneRefs.current.camTransition;
      if (ct.active) {
        const k = 1 - Math.exp(-7 * Math.max(0.016, rawDelta));
        camera.position.lerp(ct.pos, k);
        controls.target.lerp(ct.target, k);
        if (camera.position.distanceTo(ct.pos) < 0.04 && controls.target.distanceTo(ct.target) < 0.04) {
          ct.active = false;
        }
      }
      controls.update();

      const scaledDt = playing ? rawDelta * Math.max(0.1, spd) : 0;
      const metrics = animate3DSubject(curSim.id, curParams, scaledDt, sceneRefs.current.animState);
      if (metrics && onMetricsRef.current) {
        const now = performance.now();
        if (now - sceneRefs.current.lastMetricsEmit > 60 || metrics.landed) {
          sceneRefs.current.lastMetricsEmit = now;
          onMetricsRef.current(metrics);
        }
      }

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
      disposeObjectTree(scene);
      if (envTex) envTex.dispose();
      floorTexLight.dispose();
      floorTexDark.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Dynamically update light/dark studio theme without recreating renderer
  useEffect(() => {
    const { scene, floor, floorTexLight, floorTexDark } = sceneRefs.current;
    if (!scene || !floor) return;
    const bgHex = theme === 'light' ? 0xeaf0f6 : 0x0b1324;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, theme === 'light' ? 0.005 : 0.008);
    const mat = floor.material as THREE.MeshStandardMaterial;
    const targetTex = theme === 'light' ? floorTexLight : floorTexDark;
    if (targetTex && mat.map !== targetTex) {
      mat.map = targetTex;
      mat.needsUpdate = true;
    }
  }, [theme]);

  // Dynamically toggle grid, axes, vectors, trajectory
  useEffect(() => {
    const { floor, animState } = sceneRefs.current;
    if (floor) floor.visible = overlays.grid;
    if (animState.axisGroup) animState.axisGroup.visible = overlays.axes;
    if (animState.trajectoryGroup) animState.trajectoryGroup.visible = overlays.trajectory;
    if (animState.vectorsGroup) animState.vectorsGroup.visible = overlays.vectors;
  }, [overlays, sim.id, resetSeq]);

  // Rebuild subject when sim.id changes or Reset Experiment is clicked
  const mountedSimRef = useRef<string | null>(null);
  const mountedResetRef = useRef<number>(resetSeq);

  useEffect(() => {
    const group = sceneRefs.current.subjectGroup;
    if (!group) return;

    // Skip duplicate run on very first mount (already built in init effect)
    if (mountedSimRef.current === null) {
      mountedSimRef.current = sim.id;
      mountedResetRef.current = resetSeq;
      return;
    }

    const simChanged = mountedSimRef.current !== sim.id;
    const resetChanged = mountedResetRef.current !== resetSeq;
    mountedSimRef.current = sim.id;
    mountedResetRef.current = resetSeq;

    if (!simChanged && !resetChanged) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      disposeObjectTree(child);
      group.remove(child);
    }

    const state: Record<string, any> = { elapsed: 0, trailCount: 0 };
    build3DSubject(sim.id, params, group, state);
    sceneRefs.current.animState = state;

    // Evaluate immediately at t = 0 so every object & InstancedMesh renders properly before Play
    const metrics = animate3DSubject(sim.id, params, 0, state);
    onMetricsRef.current?.(metrics);

    // Apply current overlay visibility flags to rebuilt subject
    if (state.axisGroup) state.axisGroup.visible = latestRef.current.overlays.axes;
    if (state.trajectoryGroup) state.trajectoryGroup.visible = latestRef.current.overlays.trajectory;
    if (state.vectorsGroup) state.vectorsGroup.visible = latestRef.current.overlays.vectors;

    // Only auto-fit camera when switching simulation (Reset Experiment preserves user's view)
    if (simChanged) {
      applyCameraMode('perspective', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.id, resetSeq]);

  // Immediately reflect parameter changes (even while paused)
  useEffect(() => {
    const state = sceneRefs.current.animState;
    if (!state) return;
    if (sim.id === '3d-01') {
      // Restart trail and reset flight to t=0 when user adjusts launch parameters
      state.elapsed = 0;
      state.trailCount = 0;
      state.lastParamKey = undefined;
    }
    const metrics = animate3DSubject(sim.id, params, 0, state);
    if (metrics) onMetricsRef.current?.(metrics);
  }, [params, sim.id]);

  return <div ref={mountRef} className="w-full h-full relative" />;
};

// Material helpers balanced for visibility on both GPUs and software WebGL
function makeMetal(color: number, roughness = 0.34, metalness = 0.42) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function makeMatte(color: number, roughness = 0.7, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function makeGlass(color = 0xbae6fd, opacity = 0.25) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function makeVectorArrow(color: number, shaftRadius = 0.045, headRadius = 0.13, headLen = 0.32) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 12), mat);
  shaft.position.y = 0.5;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(headRadius, headLen, 14), mat);
  tip.position.y = 1 + headLen * 0.42;
  grp.add(shaft, tip);
  grp.userData.shaft = shaft;
  grp.userData.tip = tip;
  return grp;
}

function orientArrow(arrow: THREE.Group, origin: THREE.Vector3, dir: THREE.Vector3, length: number) {
  if (!Number.isFinite(length) || length < 0.08 || dir.lengthSq() < 1e-6) {
    arrow.visible = false;
    return;
  }
  arrow.visible = true;
  arrow.position.copy(origin);
  _vec3B.copy(dir).normalize();
  arrow.quaternion.setFromUnitVectors(_vec3Up, _vec3B);
  const shaft = arrow.userData.shaft as THREE.Mesh;
  const tip = arrow.userData.tip as THREE.Mesh;
  shaft.scale.set(1, length, 1);
  shaft.position.y = length * 0.5;
  tip.position.y = length + 0.12;
}

function buildProjectile3D(params: Record<string, number>, group: THREE.Group, state: Record<string, any>) {
  // Coordinate axes Oxyz (clean metric world: 1 unit = 1 meter, scaled smoothly inside camera fit)
  const axesLenX = 24;
  const axesLenY = 12;
  const axesLenZ = 6;

  const axisX = new THREE.Mesh(
    new THREE.BoxGeometry(axesLenX, 0.06, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xf87171 })
  );
  axisX.position.set(axesLenX / 2, 0.03, 0);
  const axisY = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, axesLenY, 0.06),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 })
  );
  axisY.position.set(0, axesLenY / 2, 0);
  const axisZ = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.06, axesLenZ),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  axisZ.position.set(0, 0.03, axesLenZ / 2);

  // Axis arrowheads
  const coneX = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 12), new THREE.MeshBasicMaterial({ color: 0xf87171 }));
  coneX.rotation.z = -Math.PI / 2;
  coneX.position.set(axesLenX + 0.2, 0.03, 0);
  const coneY = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 12), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
  coneY.position.set(0, axesLenY + 0.2, 0);
  const coneZ = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  coneZ.rotation.x = Math.PI / 2;
  coneZ.position.set(0, 0.03, axesLenZ + 0.2);

  // Meter tick markers along X (every 2 m) and Y (every 2 m)
  const ticksGroup = new THREE.Group();
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  for (let mx = 2; mx <= axesLenX; mx += 2) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.35), tickMat);
    tick.position.set(mx, 0.02, 0);
    ticksGroup.add(tick);
  }
  for (let my = 2; my <= axesLenY; my += 2) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.04), tickMat);
    tick.position.set(0, my, 0);
    ticksGroup.add(tick);
  }

  // Ground launch pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.8), makeMatte(0x334155, 0.65));
  pad.position.set(0, 0.08, 0);
  pad.receiveShadow = true;

  // Adjustable height support column + pivot barrel
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1, 20), makeMetal(0x64748b));
  pillar.castShadow = true;
  const barrelPivot = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.25, 20), makeMetal(0x0ea5e9, 0.28, 0.45));
  barrel.rotation.z = -Math.PI / 2;
  barrel.position.x = 0.45;
  barrel.castShadow = true;
  const collar = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), makeMetal(0x94a3b8));
  barrelPivot.add(collar, barrel);

  // Projectile ball
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), makeMetal(0xf59e0b, 0.24, 0.35));
  ball.castShadow = true;

  // Expected parabolic trajectory (solid sky-blue line)
  const expectedMaxPts = 120;
  const expectedGeo = new THREE.BufferGeometry();
  expectedGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(expectedMaxPts * 3), 3));
  const expectedLine = new THREE.Line(
    expectedGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
  );
  expectedLine.frustumCulled = false;

  // Actual traveled trail (bright amber line)
  const trailMaxPts = 240;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailMaxPts * 3), 3));
  trailGeo.setDrawRange(0, 0);
  const trailLine = new THREE.Line(
    trailGeo,
    new THREE.LineBasicMaterial({ color: 0xfbbf24 })
  );
  trailLine.frustumCulled = false;

  // Peak marker (H_max) & drop guide
  const peakMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  const peakDropGeo = new THREE.BufferGeometry();
  peakDropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const peakDrop = new THREE.Line(
    peakDropGeo,
    new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55 })
  );

  // Landing marker (R)
  const landMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.45, 28),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
  );
  landMarker.rotation.x = -Math.PI / 2;
  landMarker.position.y = 0.04;

  // Velocity & gravity vectors attached to projectile
  const vecV = makeVectorArrow(0xfacc15, 0.05, 0.14, 0.32);
  const vecVx = makeVectorArrow(0x38bdf8, 0.038, 0.11, 0.25);
  const vecVy = makeVectorArrow(0x34d399, 0.038, 0.11, 0.25);
  const vecG = makeVectorArrow(0xf87171, 0.038, 0.11, 0.25);

  const axisGroup = new THREE.Group();
  axisGroup.add(axisX, axisY, axisZ, coneX, coneY, coneZ, ticksGroup);

  const trajectoryGroup = new THREE.Group();
  trajectoryGroup.add(expectedLine, trailLine, peakMarker, peakDrop, landMarker);

  const vectorsGroup = new THREE.Group();
  vectorsGroup.add(vecV, vecVx, vecVy, vecG);

  group.add(pad, pillar, barrelPivot, ball, axisGroup, trajectoryGroup, vectorsGroup);

  state.axisGroup = axisGroup;
  state.trajectoryGroup = trajectoryGroup;
  state.vectorsGroup = vectorsGroup;
  state.axisX = axisX;
  state.coneX = coneX;
  state.axisY = axisY;
  state.coneY = coneY;
  state.pillar = pillar;
  state.barrelPivot = barrelPivot;
  state.ball = ball;
  state.expectedGeo = expectedGeo;
  state.expectedMaxPts = expectedMaxPts;
  state.trailGeo = trailGeo;
  state.trailMaxPts = trailMaxPts;
  state.peakMarker = peakMarker;
  state.peakDropGeo = peakDropGeo;
  state.landMarker = landMarker;
  state.vecV = vecV;
  state.vecVx = vecVx;
  state.vecVy = vecVy;
  state.vecG = vecG;
  state.trailCount = 0;

  // Ensure initial trajectory fits axes neatly
  const kin = computeProjectileKinematics(params);
  const axisXLen = Math.max(12, Math.min(80, kin.range * 1.15 + 2));
  const axisYLen = Math.max(8, Math.min(45, kin.hMax * 1.2 + 2));
  axisX.scale.x = axisXLen / axesLenX;
  axisX.position.x = axisXLen / 2;
  coneX.position.x = axisXLen + 0.2;
  axisY.scale.y = axisYLen / axesLenY;
  axisY.position.y = axisYLen / 2;
  coneY.position.y = axisYLen + 0.2;
}

function build3DSubject(simId: string, params: Record<string, number>, group: THREE.Group, state: Record<string, any>) {
  // Projectile uses full open metric floor without dark slab clipping
  if (simId === '3d-01') {
    buildProjectile3D(params, group, state);
    return;
  }

  // Tabletop lab pedestal only for benchtop apparatus (skip wide wave/solar scenes)
  const skipPedestal = simId === '3d-08' || simId === '3d-19';
  if (!skipPedestal) {
    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.22, 5.0),
      makeMatte(0x334155, 0.78, 0.12)
    );
    baseSlab.position.y = 0.11;
    baseSlab.receiveShadow = true;
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(7.32, 0.05, 5.12),
      makeMetal(0x38bdf8, 0.35, 0.35)
    );
    trim.position.y = 0.22;
    group.add(baseSlab, trim);
  }

  if (buildExtra3DSubject(simId, params, group, state)) {
    return;
  }

  if (simId === '3d-02') {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.22, 2.2), makeMatte(0x475569, 0.65));
    ramp.position.set(0, 1.65, 0);
    ramp.rotation.z = -0.45;
    const support = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.6, 16), makeMetal(0x94a3b8));
    support.position.set(-2.1, 1.45, 0);
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.56, 0.88), makeMetal(0x0ea5e9, 0.3, 0.4));
    block.castShadow = true;
    group.add(ramp, support, block);
    state.ramp = ramp;
    state.block = block;
    return;
  }

  if (simId === '3d-03') {
    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), makeMetal(0xf8fafc));
    origin.position.set(0, 0.6, 0);
    group.add(origin);
    const a1 = makeVectorArrow(0xef4444);
    const a2 = makeVectorArrow(0x22c55e);
    const a3 = makeVectorArrow(0x38bdf8);
    const aSum = makeVectorArrow(0xf59e0b);
    group.add(a1, a2, a3, aSum);
    state.arrows = { a1, a2, a3, aSum };
    return;
  }

  if (simId === '3d-04') {
    const fulcrum = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.45, 3), makeMetal(0x94a3b8));
    fulcrum.position.set(0, 0.94, 0);
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 1.72, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 0.48), makeMetal(0x0ea5e9));
    const wL = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.62, 20), makeMetal(0xf59e0b));
    const wR = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.62, 20), makeMetal(0x10b981));
    wL.position.set(-2, -0.42, 0);
    wR.position.set(3, -0.42, 0);
    beamGroup.add(beam, wL, wR);
    group.add(fulcrum, beamGroup);
    state.beamGroup = beamGroup;
    state.wL = wL;
    state.wR = wR;
    return;
  }

  if (simId === '3d-05') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.4, 16), makeMetal(0x94a3b8));
    pole.position.set(-1.6, 2.42, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.24), makeMetal(0x64748b));
    arm.position.set(-0.7, 4.55, 0);
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.72, 24), makeMetal(0x0ea5e9, 0.26, 0.4));
    bob.position.set(0.1, 2.0, 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      pts.push(new THREE.Vector3(0.1 + Math.cos(t * Math.PI * 16) * 0.28, 4.45 - t * 2.1, Math.sin(t * Math.PI * 16) * 0.28));
    }
    const spring = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.048, 8, false),
      makeMetal(0xe2e8f0, 0.28, 0.55)
    );
    group.add(pole, arm, spring, bob);
    state.spring = spring;
    state.bob = bob;
    return;
  }

  if (simId === '3d-06') {
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 16), makeMetal(0x94a3b8));
    postL.position.set(-1.5, 2.52, 0);
    const postR = postL.clone();
    postR.position.set(1.5, 2.52, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.28), makeMetal(0x64748b));
    topBar.position.set(0, 4.82, 0);
    const pivot = new THREE.Group();
    pivot.position.set(0, 4.75, 0);
    const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3, 12), makeMatte(0xe2e8f0));
    stringMesh.position.y = -1.5;
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.4, 28, 28), makeMetal(0xf59e0b, 0.22, 0.45));
    bob.position.y = -3;
    pivot.add(stringMesh, bob);
    group.add(postL, postR, topBar, pivot);
    state.pivot = pivot;
    state.stringMesh = stringMesh;
    state.bob = bob;
    return;
  }

  if (simId === '3d-07') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.05, 16, 64), makeMatte(0x94a3b8));
    ring.position.set(0, 2.2, 2);
    const vecMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.8, 12), makeMetal(0x38bdf8));
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.2, 2);
    vecMesh.rotation.z = -Math.PI / 2;
    vecMesh.position.x = 0.9;
    pivot.add(vecMesh);
    const helixPts = Array.from({ length: 80 }, (_, i) =>
      new THREE.Vector3(Math.cos(i * 0.25) * 1.8, 2.2 + Math.sin(i * 0.25) * 1.8, 2 - i * 0.1)
    );
    const helixGeo = new THREE.BufferGeometry().setFromPoints(helixPts);
    const helix = new THREE.Line(helixGeo, new THREE.LineBasicMaterial({ color: 0xf59e0b }));
    group.add(ring, pivot, helix);
    state.pivot = pivot;
    state.helixGeo = helixGeo;
    return;
  }

  if (simId === '3d-08') {
    const geo = new THREE.PlaneGeometry(8, 6, 48, 36);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.28,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 1.1;
    const src1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    const src2 = src1.clone();
    group.add(mesh, src1, src2);
    state.waveGeo = geo;
    state.src1 = src1;
    state.src2 = src2;
    return;
  }

  if (simId === '3d-09') {
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.3, 16), makeMetal(0x94a3b8));
    postL.position.set(-3.2, 1.35, 0);
    const postR = postL.clone();
    postR.position.set(3.2, 1.35, 0);
    const count = 45;
    const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 14, 14), makeMetal(0x38bdf8, 0.25, 0.35), count);
    spheres.frustumCulled = false;
    group.add(postL, postR, spheres);
    state.spheres = spheres;
    state.count = count;
    return;
  }

  if (simId === '3d-10') {
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.15, 20), makeMetal(0xef4444));
    laser.rotation.z = Math.PI / 2;
    laser.position.set(-3.1, 1.55, 0);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.72 });
    const mainBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 10), beamMat);
    mainBeam.rotation.z = Math.PI / 2;
    mainBeam.position.set(-1.85, 1.55, 0);
    const barrierL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 1.15), makeMatte(0x64748b));
    barrierL.position.set(-0.8, 1.45, -1.0);
    const barrierM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.45), makeMatte(0x64748b));
    barrierM.position.set(-0.8, 1.45, 0);
    const barrierR = barrierL.clone();
    barrierR.position.set(-0.8, 1.45, 1.0);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 3.8), makeMatte(0x1e293b));
    screen.position.set(3.0, 1.55, 0);
    const fringes: THREE.Mesh[] = [];
    for (let k = -3; k <= 3; k++) {
      const fr = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 2.3, 0.14),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: Math.max(0.3, 1 - Math.abs(k) * 0.18) })
      );
      fr.position.set(2.9, 1.55, k * 0.45);
      group.add(fr);
      fringes.push(fr);
    }
    group.add(laser, mainBeam, barrierL, barrierM, barrierR, screen);
    state.fringes = fringes;
    state.beamMat = beamMat;
    state.barrierM = barrierM;
    return;
  }

  if (simId === '3d-11') {
    const topP = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 2.2), makeMetal(0xef4444));
    topP.position.set(0, 2.9, 0);
    const botP = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 2.2), makeMetal(0x0ea5e9));
    botP.position.set(0, 0.9, 0);
    const particles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), 24);
    particles.frustumCulled = false;
    group.add(topP, botP, particles);
    state.particles = particles;
    return;
  }

  if (simId === '3d-12') {
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.13, 16, 48), makeMetal(0xf59e0b));
    coil1.position.set(0, 2.0, -1.6);
    const coil2 = coil1.clone();
    coil2.position.set(0, 2.0, 1.6);
    const charge = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 20), makeMetal(0x38bdf8, 0.2, 0.35));
    const helixPts = Array.from({ length: 90 }, (_, i) =>
      new THREE.Vector3(Math.cos(i * 0.3) * 0.9, 2.0 + Math.sin(i * 0.3) * 0.9, -2.5 + i * 0.055)
    );
    const helixGeo = new THREE.BufferGeometry().setFromPoints(helixPts);
    const helix = new THREE.Line(helixGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    group.add(coil1, coil2, charge, helix);
    state.charge = charge;
    state.helixGeo = helixGeo;
    return;
  }

  if (simId === '3d-13') {
    const poleN = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 2.2), makeMatte(0xef4444));
    poleN.position.set(-2.2, 1.85, 0);
    const poleS = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 2.2), makeMatte(0x0ea5e9));
    poleS.position.set(2.2, 1.85, 0);
    const rotor = new THREE.Group();
    rotor.position.set(0, 1.85, 0);
    const coilFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 1.85), makeMetal(0xf59e0b));
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 12, 24), makeMetal(0xfacc15));
    ring1.position.set(0, 0, 1.5);
    rotor.add(coilFrame, ring1);
    group.add(poleN, poleS, rotor);
    state.rotor = rotor;
    return;
  }

  if (simId === '3d-14') {
    const coreTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.46, 0.72), makeMetal(0x94a3b8));
    coreTop.position.set(0, 2.8, 0);
    const coreBot = coreTop.clone();
    coreBot.position.set(0, 0.6, 0);
    const coreL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.0, 0.72), makeMetal(0x94a3b8));
    coreL.position.set(-1.5, 1.7, 0);
    const coreR = coreL.clone();
    coreR.position.set(1.5, 1.7, 0);
    const coil1 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.4, 24), makeMetal(0x0ea5e9));
    coil1.position.set(-1.5, 1.7, 0);
    const coil2 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.4, 24), makeMetal(0xef4444));
    coil2.position.set(1.5, 1.7, 0);
    group.add(coreTop, coreBot, coreL, coreR, coil1, coil2);
    state.coil1 = coil1;
    state.coil2 = coil2;
    return;
  }

  if (simId === '3d-15' || simId === '3d-16') {
    if (simId === '3d-15') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), makeGlass(0xbae6fd, 0.22));
      box.position.set(0, 1.9, 0);
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(3.2, 3.2, 3.2)),
        new THREE.LineBasicMaterial({ color: 0x38bdf8 })
      );
      wire.position.set(0, 1.9, 0);
      group.add(wire, box);
    } else {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3.6, 32, 1, true), makeGlass(0xbae6fd, 0.24));
      cyl.position.set(0, 2.0, 0);
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.26, 32), makeMetal(0xcbd5e1));
      piston.position.set(0, 2.8, 0);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 16), makeMetal(0x94a3b8));
      rod.position.set(0, 3.7, 0);
      group.add(cyl, piston, rod);
      state.piston = piston;
      state.rod = rod;
    }
    const maxCount = 100;
    const mols = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 12, 12), makeMetal(0x38bdf8, 0.22, 0.28), maxCount);
    mols.frustumCulled = false;
    group.add(mols);
    state.mols = mols;
    state.molData = Array.from({ length: maxCount }, () => ({
      pos: new THREE.Vector3((Math.random() - 0.5) * 2.2, 0.65 + Math.random() * 1.9, (Math.random() - 0.5) * 2.2),
      vel: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
    }));
    return;
  }

  if (simId === '3d-17') {
    const nucleus = new THREE.Group();
    nucleus.position.set(0, 2.0, 0);
    const maxNuc = 22;
    const nucleons: THREE.Mesh[] = [];
    for (let i = 0; i < maxNuc; i++) {
      const nucleon = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 14, 14),
        makeMetal(0xef4444, 0.3, 0.32)
      );
      const phi = Math.acos(1 - (2 * (i + 0.5)) / maxNuc);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 0.28 + (i % 3) * 0.1;
      nucleon.position.set(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
      nucleus.add(nucleon);
      nucleons.push(nucleon);
    }
    const orbits: THREE.Group[] = [];
    for (let k = 0; k < 3; k++) {
      const og = new THREE.Group();
      og.position.set(0, 2.0, 0);
      og.rotation.set(k * 0.8, k * 1.1, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.03, 10, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      const electron = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      electron.position.set(1.9, 0, 0);
      og.add(ring, electron);
      group.add(og);
      orbits.push(og);
    }
    group.add(nucleus);
    state.nucleus = nucleus;
    state.nucleons = nucleons;
    state.orbits = orbits;
    return;
  }

  if (simId === '3d-18') {
    const leadBox = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), makeMetal(0x64748b));
    leadBox.position.set(-2.5, 1.1, 0);
    const magTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 1.6), makeMatte(0xef4444));
    magTop.position.set(-0.2, 2.1, 0);
    const magBot = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 1.6), makeMatte(0x0ea5e9));
    magBot.position.set(-0.2, 0.45, 0);
    const beamG = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.2, 12), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    beamG.rotation.z = Math.PI / 2;
    beamG.position.set(0.6, 1.1, 0);
    const beamAGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2, 1.1, 0), new THREE.Vector3(3, 1.1, 0.8)]);
    const beamBGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2, 1.1, 0), new THREE.Vector3(3, 1.1, -1.6)]);
    const beamA = new THREE.Line(beamAGeo, new THREE.LineBasicMaterial({ color: 0xef4444 }));
    const beamB = new THREE.Line(beamBGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    group.add(leadBox, magTop, magBot, beamG, beamA, beamB);
    state.beamAGeo = beamAGeo;
    state.beamBGeo = beamBGeo;
    return;
  }

  if (simId === '3d-19') {
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 32), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    sun.position.set(-0.8, 1.6, 0);
    const planets = [
      { r: 0.24, a: 2.2, color: 0x38bdf8, speed: 1.8 },
      { r: 0.34, a: 3.4, color: 0xef4444, speed: 1.05 },
      { r: 0.44, a: 4.8, color: 0xa855f7, speed: 0.65 },
    ].map((p) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 24, 24), makeMatte(p.color, 0.45));
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 65 }, (_, i) => {
          const ang = (i / 64) * Math.PI * 2;
          return new THREE.Vector3(-0.8 + p.a * Math.cos(ang), 1.6, p.a * Math.sin(ang));
        })
      );
      const orbitLine = new THREE.Line(orbitGeo, new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0.45 }));
      group.add(orbitLine, m);
      return { ...p, mesh: m, orbitGeo };
    });
    group.add(sun);
    state.planets = planets;
    return;
  }

  // 3d-20: Optical Prism Dispersion 3D
  const prismGeo = new THREE.CylinderGeometry(1.3, 1.3, 1.6, 3);
  const prism = new THREE.Mesh(prismGeo, makeGlass(0xe0f2fe, 0.32));
  prism.position.set(0, 1.55, 0);
  const prismWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(prismGeo),
    new THREE.LineBasicMaterial({ color: 0xbae6fd })
  );
  prismWire.position.set(0, 1.55, 0);
  const whiteRay = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.0, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  whiteRay.position.set(-2.1, 1.35, 0);
  group.add(prism, prismWire, whiteRay);
  const spectrum = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x06b6d4, 0x3b82f6, 0x8b5cf6];
  const rays = spectrum.map((col, i) => {
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 3.2, 8), new THREE.MeshBasicMaterial({ color: col }));
    ray.position.set(2.2, 1.4 - i * 0.14, 0);
    group.add(ray);
    return ray;
  });
  state.whiteRay = whiteRay;
  state.rays = rays;
}

function animate3DSubject(
  simId: string,
  params: Record<string, number>,
  dt: number,
  state: Record<string, any>
): ProjectileMetrics | null {
  state.elapsed = (state.elapsed || 0) + dt;
  const t = state.elapsed;

  if (animateExtra3DSubject(simId, params, dt, state)) {
    return null;
  }

  if (simId === '3d-01' && state.ball) {
    const kin = computeProjectileKinematics(params);
    const paramKey = `${kin.v0}|${kin.angleDeg}|${kin.h0}|${kin.g}`;

    // Update barrel & support pillar to match height h0 and launch angle alpha
    const launchY = Math.max(0.32, kin.h0);
    state.pillar.scale.y = Math.max(0.2, launchY);
    state.pillar.position.set(0, Math.max(0.1, launchY * 0.5), 0);
    state.barrelPivot.position.set(0, launchY, 0);
    state.barrelPivot.rotation.z = kin.alpha;

    // Update expected parabolic trajectory + peak + landing markers whenever params change
    if (state.lastParamKey !== paramKey) {
      state.lastParamKey = paramKey;
      const expAttr = state.expectedGeo.attributes.position as THREE.BufferAttribute;
      const nPts = state.expectedMaxPts;
      const trajectory: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < nPts; i++) {
        const frac = i / (nPts - 1);
        const ti = frac * kin.tFlight;
        const xi = kin.vx0 * ti;
        const yi = Math.max(0, kin.h0 + kin.vy0 * ti - 0.5 * kin.g * ti * ti);
        expAttr.setXYZ(i, xi, yi, 0);
        if (i % 3 === 0 || i === nPts - 1) trajectory.push({ x: xi, y: yi });
      }
      expAttr.needsUpdate = true;
      state.cachedTrajectory = trajectory;

      state.peakMarker.position.set(kin.xPeak, Math.max(0.2, kin.hMax), 0);
      const pdAttr = state.peakDropGeo.attributes.position as THREE.BufferAttribute;
      pdAttr.setXYZ(0, kin.xPeak, 0, 0);
      pdAttr.setXYZ(1, kin.xPeak, Math.max(0, kin.hMax), 0);
      pdAttr.needsUpdate = true;
      state.landMarker.position.set(kin.range, 0.04, 0);

      // Keep coordinate axes sized properly for the trajectory
      const axisXLen = Math.max(10, Math.min(90, kin.range * 1.15 + 2));
      const axisYLen = Math.max(6, Math.min(50, kin.hMax * 1.2 + 2));
      state.axisX.scale.x = axisXLen / 24;
      state.axisX.position.x = axisXLen / 2;
      state.coneX.position.x = axisXLen + 0.2;
      state.axisY.scale.y = axisYLen / 12;
      state.axisY.position.y = axisYLen / 2;
      state.coneY.position.y = axisYLen + 0.2;

      // Reset trail
      state.trailCount = 0;
      state.trailGeo.setDrawRange(0, 0);
    }

    // Exact kinematics: stop on landing (never sink below ground)
    const landed = t >= kin.tFlight && kin.tFlight > 0;
    const tc = Math.min(Math.max(0, t), kin.tFlight);
    const x = kin.vx0 * tc;
    const y = Math.max(0, kin.h0 + kin.vy0 * tc - 0.5 * kin.g * tc * tc);
    const vx = kin.vx0;
    const vy = kin.vy0 - kin.g * tc;
    const v = Math.hypot(vx, vy);

    state.ball.position.set(x, Math.max(0.32, y), 0);

    // Record traveled trail points
    const trailAttr = state.trailGeo.attributes.position as THREE.BufferAttribute;
    const prevCount = state.trailCount || 0;
    if (prevCount === 0) {
      trailAttr.setXYZ(0, x, Math.max(0.2, y), 0);
      state.trailCount = 1;
      trailAttr.needsUpdate = true;
      state.trailGeo.setDrawRange(0, 1);
    } else if (prevCount < state.trailMaxPts) {
      const lx = trailAttr.getX(prevCount - 1);
      const ly = trailAttr.getY(prevCount - 1);
      if (Math.hypot(x - lx, y - ly) > 0.14 || landed) {
        trailAttr.setXYZ(prevCount, x, Math.max(0.2, y), 0);
        state.trailCount = prevCount + 1;
        trailAttr.needsUpdate = true;
        state.trailGeo.setDrawRange(0, state.trailCount);
      }
    }

    // Scale velocity & gravity vectors cleanly relative to trajectory size
    const vecScale = Math.max(0.08, Math.min(0.22, 2.2 / Math.max(4, kin.v0)));
    _vec3A.set(x, Math.max(0.32, y), 0);
    orientArrow(state.vecV, _vec3A, new THREE.Vector3(vx, vy, 0), v * vecScale);
    orientArrow(state.vecVx, _vec3A, new THREE.Vector3(vx, 0, 0), Math.abs(vx) * vecScale);
    orientArrow(state.vecVy, _vec3A, new THREE.Vector3(0, vy, 0), Math.abs(vy) * vecScale);
    orientArrow(state.vecG, _vec3A, new THREE.Vector3(0, -1, 0), Math.min(2.2, kin.g * 0.16));

    return {
      t: tc,
      x,
      y,
      vx,
      vy,
      v,
      tFlight: kin.tFlight,
      hMax: kin.hMax,
      xPeak: kin.xPeak,
      range: kin.range,
      landed,
      trajectory: state.cachedTrajectory || [],
    };
  }

  if (simId === '3d-02' && state.ramp) {
    const ang = (safeNum(params.angle, 28, 5, 65) * Math.PI) / 180;
    state.ramp.rotation.z = -ang;
    const slide = ((t * 1.4) % 4) - 2;
    state.block.position.set(slide * Math.cos(ang), 1.98 - slide * Math.sin(ang), 0);
    state.block.rotation.z = -ang;
  } else if (simId === '3d-03' && state.arrows) {
    const { a1, a2, a3, aSum } = state.arrows;
    const f1 = safeNum(params.f1, 3, 0.2, 10);
    const f2 = safeNum(params.f2, 2.5, 0.2, 10);
    const f3 = safeNum(params.f3, 2, 0.2, 10);
    const orig = new THREE.Vector3(0, 0.6, 0);
    orientArrow(a1, orig, new THREE.Vector3(1, 0, 0), f1 * 0.65);
    orientArrow(a2, orig, new THREE.Vector3(0, 1, 0), f2 * 0.65);
    orientArrow(a3, orig, new THREE.Vector3(0, 0, 1), f3 * 0.65);
    _vec3A.set(f1, f2, f3);
    orientArrow(aSum, orig, _vec3A, _vec3A.length() * 0.65);
  } else if (simId === '3d-04' && state.beamGroup) {
    const mL = safeNum(params.mLeft, 3, 0.5, 10);
    const dL = safeNum(params.dLeft, 2, 0.5, 4);
    const mR = safeNum(params.mRight, 2, 0.5, 10);
    const dR = safeNum(params.dRight, 3, 0.5, 4);
    const diff = mR * dR - mL * dL;
    const targetTilt = Math.max(-0.32, Math.min(0.32, -diff * 0.04));
    state.beamGroup.rotation.z = THREE.MathUtils.damp(state.beamGroup.rotation.z, targetTilt, 6, dt || 0.016);
    state.wL.position.x = -dL * 0.85;
    state.wR.position.x = dR * 0.85;
  } else if (simId === '3d-05' && state.bob) {
    const k = safeNum(params.k, 35, 5, 150);
    const m = safeNum(params.mass, 0.6, 0.1, 5);
    const amp = safeNum(params.amp, 0.8, 0.1, 1.8);
    const omega = Math.sqrt(k / m);
    const yOff = amp * Math.cos(omega * t);
    state.bob.position.y = 2.0 + yOff;
    state.spring.scale.y = Math.max(0.25, 1 - yOff * 0.35);
    state.spring.position.y = 4.45 * (1 - state.spring.scale.y);
  } else if (simId === '3d-06' && state.pivot) {
    const len = safeNum(params.length, 3.0, 1.0, 6.0);
    const a0 = (safeNum(params.angle0, 18, 2, 50) * Math.PI) / 180;
    const omega = Math.sqrt(9.81 / len);
    state.pivot.rotation.z = a0 * Math.cos(omega * t);
  } else if (simId === '3d-07' && state.pivot) {
    const amp = safeNum(params.amp, 1.8, 0.4, 3.0);
    const omega = safeNum(params.omega, 2.5, 0.2, 8);
    state.pivot.rotation.z = omega * t;
    state.pivot.scale.set(amp / 1.8, amp / 1.8, 1);
  } else if (simId === '3d-08' && state.waveGeo) {
    const sep = safeNum(params.sep, 3, 0.5, 6) * 0.5;
    const freq = safeNum(params.freq, 1.6, 0.2, 5);
    if (state.src1) state.src1.position.set(-sep, 1.15, 0);
    if (state.src2) state.src2.position.set(sep, 1.15, 0);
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
    const k = safeNum(params.harmonics, 3, 1, 8);
    const amp = safeNum(params.amp, 0.8, 0.1, 1.5);
    const n = state.count;
    for (let i = 0; i < n; i++) {
      const frac = i / (n - 1);
      const x = -3.2 + frac * 6.4;
      const y = 2.0 + amp * Math.sin(k * Math.PI * frac) * Math.cos(5 * t);
      _dummy.position.set(x, y, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      state.spheres.setMatrixAt(i, _dummy.matrix);
    }
    state.spheres.instanceMatrix.needsUpdate = true;
  } else if (simId === '3d-10' && state.fringes) {
    const lambda = safeNum(params.lambdaNm, 580, 400, 700);
    const slitA = safeNum(params.slitA, 1.0, 0.3, 3.0);
    const hex = wavelengthToHex(lambda);
    if (state.beamMat) state.beamMat.color.setHex(hex);
    if (state.barrierM) state.barrierM.scale.z = Math.max(0.4, slitA * 0.9);
    const spacing = Math.min(0.62, Math.max(0.22, (lambda / 580) * (0.45 / slitA)));
    state.fringes.forEach((fr: THREE.Mesh, idx: number) => {
      const k = idx - 3;
      fr.position.z = k * spacing;
      (fr.material as THREE.MeshBasicMaterial).color.setHex(hex);
    });
  } else if (simId === '3d-11' && state.particles) {
    const U = safeNum(params.voltage, 250, 0, 600);
    const spd = safeNum(params.speed, 1.25, 0.2, 4);
    for (let i = 0; i < 24; i++) {
      const tau = ((t * spd + i * 0.12) % 2.4) / 2.4;
      const x = -2.2 + tau * 4.4;
      const y = Math.min(2.72, 1.9 + tau * tau * (U / 320));
      _dummy.position.set(x, y, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      state.particles.setMatrixAt(i, _dummy.matrix);
    }
    state.particles.instanceMatrix.needsUpdate = true;
  } else if (simId === '3d-12' && state.charge) {
    const B = safeNum(params.bField, 2.5, 0.5, 8);
    const pitch = safeNum(params.pitch, 0.8, 0.1, 3);
    const r = Math.min(1.5, 1.6 / B);
    const tau = (t * 2.2) % 6;
    state.charge.position.set(Math.cos(tau * 3) * r, 2.0 + Math.sin(tau * 3) * r, -2.5 + tau * pitch);
    const hAttr = state.helixGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hAttr.count; i++) {
      const u = (i / (hAttr.count - 1)) * 6;
      hAttr.setXYZ(i, Math.cos(u * 3) * r, 2.0 + Math.sin(u * 3) * r, -2.5 + u * pitch);
    }
    hAttr.needsUpdate = true;
  } else if (simId === '3d-13' && state.rotor) {
    const spd = safeNum(params.speed, 2.5, 0.2, 10);
    state.rotor.rotation.z = t * spd;
  } else if (simId === '3d-14' && state.coil1 && state.coil2) {
    const n1 = safeNum(params.n1, 6, 2, 20);
    const n2 = safeNum(params.n2, 12, 2, 24);
    state.coil1.scale.set(0.85 + n1 * 0.03, Math.min(1.3, 0.55 + n1 * 0.055), 0.85 + n1 * 0.03);
    state.coil2.scale.set(0.85 + n2 * 0.03, Math.min(1.3, 0.55 + n2 * 0.045), 0.85 + n2 * 0.03);
  } else if ((simId === '3d-15' || simId === '3d-16') && state.mols) {
    const tempK = safeNum(params.tempK, 300, 100, 800);
    const count = simId === '3d-15' ? Math.round(safeNum(params.count, 70, 10, 100)) : 60;
    const volRatio = simId === '3d-16' ? safeNum(params.volumeRatio, 70, 20, 100) / 100 : 1;
    const maxY = 0.45 + volRatio * 2.95;
    if (state.piston) {
      state.piston.position.y = maxY;
      state.rod.position.y = maxY + 0.9;
    }
    const speedScale = Math.sqrt(tempK / 300) * 2.5;
    state.mols.count = count;
    for (let i = 0; i < count; i++) {
      const md = state.molData[i];
      md.pos.addScaledVector(md.vel, dt * speedScale);
      const boundXZ = simId === '3d-16' ? 1.05 : 1.42;
      if (Math.abs(md.pos.x) > boundXZ) {
        md.pos.x = Math.sign(md.pos.x) * boundXZ;
        md.vel.x *= -1;
      }
      if (Math.abs(md.pos.z) > boundXZ) {
        md.pos.z = Math.sign(md.pos.z) * boundXZ;
        md.vel.z *= -1;
      }
      if (md.pos.y < 0.42 || md.pos.y > maxY - 0.16) {
        md.pos.y = Math.max(0.42, Math.min(maxY - 0.16, md.pos.y));
        md.vel.y *= -1;
      }
      _dummy.position.copy(md.pos);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      state.mols.setMatrixAt(i, _dummy.matrix);
    }
    state.mols.instanceMatrix.needsUpdate = true;
  } else if (simId === '3d-17' && state.orbits) {
    const Z = Math.round(safeNum(params.protons, 6, 1, 12));
    const N = Math.round(safeNum(params.neutrons, 6, 1, 12));
    const total = Math.min(state.nucleons.length, Z + N);
    state.nucleons.forEach((m: THREE.Mesh, idx: number) => {
      m.visible = idx < total;
      if (m.visible) {
        (m.material as THREE.MeshStandardMaterial).color.setHex(idx < Z ? 0xef4444 : 0x0ea5e9);
      }
    });
    state.nucleus.rotation.y = t * 0.6;
    state.orbits.forEach((og: THREE.Group, idx: number) => {
      og.rotation.z = t * (1.8 + idx * 0.6);
    });
  } else if (simId === '3d-18' && state.beamAGeo && state.beamBGeo) {
    const B = safeNum(params.bField, 1.0, 0.1, 3.0);
    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const x = -2 + u * 5;
      ptsA.push(new THREE.Vector3(x, 1.1 + u * 0.35 * B, u * u * 0.85 * B));
      ptsB.push(new THREE.Vector3(x, 1.1 + u * 0.18 * B, -u * u * 1.65 * B));
    }
    state.beamAGeo.setFromPoints(ptsA);
    state.beamBGeo.setFromPoints(ptsB);
  } else if (simId === '3d-19' && state.planets) {
    const spd = safeNum(params.speed, 1.0, 0.1, 4.0);
    const ecc = safeNum(params.ecc, 0.2, 0, 0.65);
    state.planets.forEach((p: any) => {
      const ang = t * spd * p.speed;
      const b = p.a * Math.sqrt(Math.max(0.1, 1 - ecc * ecc));
      p.mesh.position.set(-0.8 + p.a * Math.cos(ang), 1.6, b * Math.sin(ang));
      if (p.orbitGeo) {
        const attr = p.orbitGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i++) {
          const oa = (i / (attr.count - 1)) * Math.PI * 2;
          attr.setXYZ(i, -0.8 + p.a * Math.cos(oa), 1.6, b * Math.sin(oa));
        }
        attr.needsUpdate = true;
      }
    });
  } else if (simId === '3d-20' && state.whiteRay && state.rays) {
    const incDeg = safeNum(params.incAngle, 5, -25, 30);
    const spread = safeNum(params.spread, 1.25, 0.4, 2.5);
    const incRad = (incDeg * Math.PI) / 180;
    state.whiteRay.rotation.z = Math.PI / 2 - 0.15 + incRad * 0.5;
    state.rays.forEach((ray: THREE.Mesh, i: number) => {
      const offset = (i - 3) * 0.065 * spread;
      ray.rotation.z = Math.PI / 2 + 0.12 + incRad * 0.3 + i * 0.045 * spread;
      ray.position.set(2.2, 1.45 - (i - 3) * 0.13 * spread + offset * 0.4, 0);
    });
  }

  return null;
}
