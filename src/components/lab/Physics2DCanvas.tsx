import React, { useEffect, useRef } from 'react';
import { ExperimentDef } from '../../types/physics';
import { EngineFrameOutput } from './engines/engineTypes';
import { renderMechanicsEngine } from './engines/mechanicsEngine';
import { renderWavesAndElectroEngine } from './engines/wavesElectroEngine';
import { renderThermoMagNuclearOpticsEngine } from './engines/thermoMagNuclearOpticsEngine';

interface Physics2DCanvasProps {
  experiment: ExperimentDef;
  params: Record<string, number>;
  isRunning: boolean;
  speed: number;
  zoom: number;
  stepTrigger: number;
  resetTrigger: number;
  showVectors: boolean;
  showLabels: boolean;
  onFrameMetrics: (metrics: EngineFrameOutput & { simTime: number }) => void;
  canvasRefOut: React.MutableRefObject<HTMLCanvasElement | null>;
}

const MECHANICS_SET = new Set([
  'measurement',
  'kinematics_1d',
  'projectile_2d',
  'forces_newton',
  'spring_pulley',
  'torque_lever',
  'energy_collision',
  'circular_motion',
]);

const WAVES_ELECTRO_SET = new Set([
  'oscillation',
  'waves_ripple',
  'standing_sound',
  'em_young',
  'electrostatics',
  'dc_circuit',
]);

export const Physics2DCanvas: React.FC<Physics2DCanvasProps> = ({
  experiment,
  params,
  isRunning,
  speed,
  zoom,
  stepTrigger,
  resetTrigger,
  showVectors,
  showLabels,
  onFrameMetrics,
  canvasRefOut,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const simTimeRef = useRef(0);
  const stateRef = useRef<Record<string, any>>({});
  const pointerRef = useRef({ x: -1, y: -1, down: false, dragX: 0, dragY: 0 });
  const latestProps = useRef({ experiment, params, isRunning, speed, zoom, showVectors, showLabels, onFrameMetrics });
  latestProps.current = { experiment, params, isRunning, speed, zoom, showVectors, showLabels, onFrameMetrics };

  useEffect(() => {
    simTimeRef.current = 0;
    stateRef.current = {};
  }, [experiment.id, resetTrigger]);

  useEffect(() => {
    if (stepTrigger > 0) {
      simTimeRef.current += 0.05;
    }
  }, [stepTrigger]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;

    const drawFrame = (now: number) => {
      const { experiment: exp, params: prm, isRunning: run, speed: spd, zoom: zm, showVectors: vec, showLabels: lbl, onFrameMetrics: cb } =
        latestProps.current;
      const canvas = canvasRefOut.current;
      const container = containerRef.current;
      if (canvas && container) {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(300, Math.floor(rect.width));
        const h = Math.max(260, Math.floor(rect.height));

        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          const rawDt = Math.min(0.05, (now - lastTs) / 1000);
          const dt = run ? rawDt * spd : 0;
          if (run) {
            simTimeRef.current += dt;
          }

          ctx.save();
          ctx.scale(dpr, dpr);
          if (zm !== 1) {
            ctx.translate(w / 2, h / 2);
            ctx.scale(zm, zm);
            ctx.translate(-w / 2, -h / 2);
          }

          const ec = {
            ctx,
            width: w,
            height: h,
            time: simTimeRef.current,
            dt,
            variant: exp.variant,
            params: prm,
            showVectors: vec,
            showLabels: lbl,
            pointer: pointerRef.current,
            state: stateRef.current,
          };

          let out: EngineFrameOutput;
          if (MECHANICS_SET.has(exp.engine)) {
            out = renderMechanicsEngine(ec);
          } else if (WAVES_ELECTRO_SET.has(exp.engine)) {
            out = renderWavesAndElectroEngine(ec);
          } else {
            out = renderThermoMagNuclearOpticsEngine(ec);
          }

          ctx.restore();

          if (now - lastUiSync > 90) {
            lastUiSync = now;
            cb({ ...out, simTime: simTimeRef.current });
          }
        }
      }
      lastTs = now;
      rafId = requestAnimationFrame(drawFrame);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (!document.hidden) {
      rafId = requestAnimationFrame(drawFrame);
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      cancelAnimationFrame(rafId);
    };
  }, [canvasRefOut]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>, downState?: boolean) => {
    const canvas = canvasRefOut.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (downState !== undefined) pointerRef.current.down = downState;
    pointerRef.current.x = x;
    pointerRef.current.y = y;
  };

  return (
    <div ref={containerRef} className="relative w-full h-[360px] lg:h-[430px] rounded-xl overflow-hidden border border-slate-200 bg-slate-50 select-none">
      <canvas
        ref={canvasRefOut}
        className="w-full h-full block cursor-crosshair touch-none select-none"
        onPointerDown={(e) => handlePointer(e, true)}
        onPointerMove={(e) => handlePointer(e)}
        onPointerUp={(e) => handlePointer(e, false)}
        onPointerCancel={() => {
          pointerRef.current.down = false;
        }}
        onPointerLeave={() => {
          pointerRef.current.down = false;
        }}
      />
    </div>
  );
};
