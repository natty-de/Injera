"use client";

import { useEffect, useRef } from "react";

interface InjeraBakeTransitionProps {
  originX: number;
  originY: number;
  onComplete: () => void;
}

interface Pore {
  x: number;
  y: number;
  dist: number;
  maxR: number;
  bakeLagMs: number;
  popDurationMs: number;
  reachedAtMs: number | null;
}

interface SteamPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
}

// Start matching the icon's visible pour width (~8.75px), then widen gently outward.
const START_STROKE_PX = 9.5;
const END_STROKE_EXTRA_PX = 21; // Grows gradually from 9.5px at center to ~30.5px at corners.
const PITCH_RATIO = 0.72; // Overlap each turn by ~28% for seamless solid batter coverage.

const POUR_DURATION_MS = 3800;
const HOLD_STEAM_MS = 1100;
const FADE_TO_HOME_MS = 560;
const TOTAL_DURATION_MS = POUR_DURATION_MS + HOLD_STEAM_MS + FADE_TO_HOME_MS;

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return hex;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function easeOutBack(t: number): number {
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function createPores(
  width: number,
  height: number,
  ox: number,
  oy: number,
  maxR: number
): Pore[] {
  // Deterministic pseudo-random generator for natural, non-clumpy spacing.
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const pores: Pore[] = [];
  const targetCount = Math.min(95, Math.max(44, Math.round((width * height) / 17000)));
  const baseSpacing = Math.max(44, Math.sqrt((width * height) / targetCount) * 0.58);

  for (let attempt = 0; attempt < targetCount * 16 && pores.length < targetCount; attempt++) {
    const x = 26 + rand() * Math.max(1, width - 52);
    const y = 26 + rand() * Math.max(1, height - 52);
    const dist = Math.hypot(x - ox, y - oy);
    const norm = Math.min(1, dist / Math.max(1, maxR));

    // Scale pores gradually larger as the spiral expands outward from the tiny icon.
    const sizeScale = 1 + norm * 1.45;
    const maxPoreR = (2.1 + rand() * 2.5) * sizeScale;
    const requiredSpacing = baseSpacing * (0.8 + norm * 0.45);

    let tooClose = false;
    for (const p of pores) {
      if (Math.hypot(x - p.x, y - p.y) < requiredSpacing) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    pores.push({
      x,
      y,
      dist,
      maxR: maxPoreR,
      // Brief pause after batter arrives so each spot "heats up" before bubbling open.
      bakeLagMs: 220 + rand() * 280,
      // Slower, gentler pop so you can watch the eyes form naturally.
      popDurationMs: 680 + rand() * 220,
      reachedAtMs: null,
    });
  }

  return pores;
}

export function InjeraBakeTransition({
  originX,
  originY,
  onComplete,
}: InjeraBakeTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue("--accent").trim() || "#B84422";
    const eyeColor = styles.getPropertyValue("--injera-eye").trim() || "#231914";
    const steamColor = styles.getPropertyValue("--injera-steam").trim() || eyeColor;
    const bgColor = styles.getPropertyValue("--background").trim() || "#FBF8F3";
    const isDark =
      document.documentElement.dataset.theme === "dark" ||
      (document.documentElement.dataset.theme !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Offscreen layer accumulates the variable-width batter spiral smoothly at 60 FPS.
    const batterCanvas = document.createElement("canvas");
    batterCanvas.width = canvas.width;
    batterCanvas.height = canvas.height;
    const bCtx = batterCanvas.getContext("2d");
    if (!bCtx) return;
    bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bCtx.strokeStyle = accent;
    bCtx.fillStyle = accent;
    bCtx.lineCap = "round";
    bCtx.lineJoin = "round";

    const maxR =
      Math.hypot(
        Math.max(originX, width - originX),
        Math.max(originY, height - originY)
      ) + 26;

    const strokeAtRadius = (r: number) =>
      START_STROKE_PX + Math.min(1, r / maxR) * END_STROKE_EXTRA_PX;

    const pores = createPores(width, height, originX, originY, maxR);
    const steamPuffs: SteamPuff[] = [];

    // Integrate the widening spiral state step-by-step so thickness and pitch stay perfectly linked.
    let spiralTheta = 0;
    let spiralRadius = 0;
    let prevX = originX;
    let prevY = originY;

    let lastFrameTime = performance.now();
    const startTime = lastFrameTime;
    let rafId = 0;

    // Seed the tiny starting drop right at the exact center of the clicked icon.
    bCtx.beginPath();
    bCtx.arc(originX, originY, START_STROKE_PX / 2, 0, Math.PI * 2);
    bCtx.fill();

    function spawnSteamAt(x: number, y: number, spread: number, count: number) {
      for (let i = 0; i < count; i++) {
        steamPuffs.push({
          x: x + (Math.random() - 0.5) * spread,
          y: y + (Math.random() - 0.5) * spread,
          vx: (Math.random() - 0.5) * 24,
          vy: -(30 + Math.random() * 42),
          r: 14 + Math.random() * 18,
          maxR: 50 + Math.random() * 58,
          life: 0,
          maxLife: 950 + Math.random() * 680,
        });
      }
    }

    function frame(now: number) {
      if (!ctx || !bCtx) return;

      const elapsed = now - startTime;
      const dt = Math.min(48, Math.max(1, now - lastFrameTime));
      lastFrameTime = now;

      // Phase 1: Inside-out widening spiral pouring smoothly across the whole page.
      const pourProgress = Math.min(1, elapsed / POUR_DURATION_MS);
      // Gentle ease-in so the tiny inner circles stay calm and readable.
      const targetRadius = maxR * Math.pow(pourProgress, 1.85);

      while (spiralRadius < targetRadius) {
        const localWidth = strokeAtRadius(spiralRadius);
        const localPitch = localWidth * PITCH_RATIO;
        const dTheta = Math.min(0.14, Math.max(0.035, 8 / Math.max(20, spiralRadius)));
        const dr = localPitch * (dTheta / (Math.PI * 2));

        spiralTheta += dTheta;
        spiralRadius = Math.min(targetRadius, spiralRadius + dr);

        const nx = originX + spiralRadius * Math.cos(spiralTheta - Math.PI / 2);
        const ny = originY + spiralRadius * Math.sin(spiralTheta - Math.PI / 2);

        bCtx.lineWidth = localWidth;
        bCtx.beginPath();
        bCtx.moveTo(prevX, prevY);
        bCtx.lineTo(nx, ny);
        bCtx.stroke();

        prevX = nx;
        prevY = ny;
      }

      // Trigger full-surface steam puffs across the freshly baked area.
      if (elapsed > 520 && elapsed < POUR_DURATION_MS + HOLD_STEAM_MS && steamPuffs.length < 28) {
        if (Math.random() < (pourProgress < 1 ? 0.35 : 0.52)) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.random() * Math.max(30, spiralRadius * 0.9);
          const sx = Math.min(width, Math.max(0, originX + Math.cos(angle) * dist));
          const sy = Math.min(height, Math.max(0, originY + Math.sin(angle) * dist));
          spawnSteamAt(sx, sy, 26, 1);
        }
      }

      // Compose visible frame: clear -> widening golden spiral -> baking eyes -> steam.
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(batterCanvas, 0, 0, width, height);

      // Once the spiral sweeps past the final corner, lock solid golden fill behind eyes.
      if (pourProgress >= 1) {
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw spongy "eyes" (ayn) popping slowly after the batter cooks each spot.
      ctx.fillStyle = eyeColor;
      for (const pore of pores) {
        if (pore.reachedAtMs === null && spiralRadius >= pore.dist) {
          pore.reachedAtMs = elapsed;
        }
        if (pore.reachedAtMs !== null) {
          const bakingElapsed = elapsed - pore.reachedAtMs - pore.bakeLagMs;
          if (bakingElapsed > 0) {
            const age = Math.min(1, bakingElapsed / pore.popDurationMs);
            const scale = Math.max(0, easeOutBack(age));
            ctx.beginPath();
            ctx.arc(pore.x, pore.y, pore.maxR * scale, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Update & draw soft billowing vapor puffs rising off the baked injera.
      const baseAlpha = isDark ? 0.14 : 0.08;
      for (let i = steamPuffs.length - 1; i >= 0; i--) {
        const puff = steamPuffs[i];
        puff.life += dt;
        if (puff.life >= puff.maxLife) {
          steamPuffs.splice(i, 1);
          continue;
        }
        const t = puff.life / puff.maxLife;
        puff.x += puff.vx * (dt / 1000) + Math.sin(t * Math.PI * 2) * 0.25;
        puff.y += puff.vy * (dt / 1000);
        const radius = puff.r + (puff.maxR - puff.r) * t;
        const alpha =
          t < 0.22
            ? baseAlpha * (t / 0.22)
            : baseAlpha * (1 - (t - 0.22) / 0.78);

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        const grad = ctx.createRadialGradient(
          puff.x,
          puff.y,
          radius * 0.08,
          puff.x,
          puff.y,
          radius
        );
        grad.addColorStop(0, hexToRgba(steamColor, 1));
        grad.addColorStop(1, hexToRgba(steamColor, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Phase 3: Seamlessly fade into the blank home page background color.
      const fadeStart = POUR_DURATION_MS + HOLD_STEAM_MS;
      if (elapsed >= fadeStart) {
        const fadeT = Math.min(1, (elapsed - fadeStart) / FADE_TO_HOME_MS);
        const smoothFade = fadeT * fadeT * (3 - 2 * fadeT);
        ctx.save();
        ctx.globalAlpha = smoothFade;
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      if (elapsed < TOTAL_DURATION_MS) {
        rafId = requestAnimationFrame(frame);
      } else if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    }

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [originX, originY, onComplete]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-auto"
    />
  );
}
