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
  maxR: number;
  distFromOrigin: number;
  bakeDelayMs: number; // Wait briefly after batter covers this spot before bubbling open.
  popDurationMs: number;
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

// Start at the icon's visible batter stroke (~8.75px) and thicken slowly outward.
const START_STROKE_PX = 9;
const END_STROKE_PX = 26;
const PITCH_RATIO = 0.74; // Keep adjacent turns overlapping cleanly with zero gaps.
const POUR_DURATION_MS = 3800;
const HOLD_STEAM_MS = 1050;
const FADE_TO_HOME_MS = 520;
const TOTAL_DURATION_MS = POUR_DURATION_MS + HOLD_STEAM_MS + FADE_TO_HOME_MS;

function strokeWidthAt(radiusProgress: number): number {
  const p = Math.min(1, Math.max(0, radiusProgress));
  return START_STROKE_PX + (END_STROKE_PX - START_STROKE_PX) * Math.pow(p, 1.3);
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return hex;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Softer bubble-open overshoot so eyes emerge like baking pores, not snaps.
function easeOutBubble(t: number): number {
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function createPores(width: number, height: number, ox: number, oy: number): Pore[] {
  // Deterministic pseudo-random generator for clean, non-clumpy spacing.
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const pores: Pore[] = [];
  const targetCount = Math.min(110, Math.max(48, Math.round((width * height) / 15000)));
  const minSpacing = Math.max(42, Math.sqrt((width * height) / targetCount) * 0.62);

  for (let attempt = 0; attempt < targetCount * 14 && pores.length < targetCount; attempt++) {
    const x = 24 + rand() * Math.max(1, width - 48);
    const y = 24 + rand() * Math.max(1, height - 48);
    const maxR = 2.6 + rand() * 4.4;

    let tooClose = false;
    for (const p of pores) {
      if (Math.hypot(x - p.x, y - p.y) < minSpacing) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    pores.push({
      x,
      y,
      maxR,
      distFromOrigin: Math.hypot(x - ox, y - oy),
      bakeDelayMs: 260 + rand() * 380,
      popDurationMs: 620 + rand() * 220,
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
    const accent = styles.getPropertyValue("--accent").trim() || "#EAB308";
    const eyeColor = styles.getPropertyValue("--injera-eye").trim() || "#4A1D43";
    const steamColor = styles.getPropertyValue("--injera-steam").trim() || eyeColor;
    const bgColor = styles.getPropertyValue("--background").trim() || "#FAF8F5";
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

    // Offscreen layer accumulates the growing batter spiral cleanly at 60 FPS.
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
      ) + 28;

    const pores = createPores(width, height, originX, originY);
    const poreCoveredAt = new Map<Pore, number>();
    const steamPuffs: SteamPuff[] = [];

    // Incremental spiral state so pitch expands seamlessly alongside stroke width.
    let drawnTheta = 0;
    let drawnRadius = 0;
    let lastX = originX;
    let lastY = originY;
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
          vy: -(32 + Math.random() * 44),
          r: 14 + Math.random() * 18,
          maxR: 48 + Math.random() * 54,
          life: 0,
          maxLife: 900 + Math.random() * 650,
        });
      }
    }

    function frame(now: number) {
      if (!ctx || !bCtx) return;

      const elapsed = now - startTime;
      const dt = Math.min(48, Math.max(1, now - lastFrameTime));
      lastFrameTime = now;

      // Phase 1: Inside-out spiral pouring from thin icon line to wider outer turns.
      const pourProgress = Math.min(1, elapsed / POUR_DURATION_MS);
      const targetRadius = maxR * Math.pow(pourProgress, 1.75);

      while (drawnRadius < targetRadius) {
        const radiusProgress = drawnRadius / maxR;
        const widthPx = strokeWidthAt(radiusProgress);
        const dTheta = Math.min(0.12, Math.max(0.03, 7 / Math.max(24, drawnRadius)));
        const dRadius = widthPx * PITCH_RATIO * (dTheta / (Math.PI * 2));

        drawnTheta += dTheta;
        drawnRadius = Math.min(targetRadius, drawnRadius + dRadius);

        const nx = originX + drawnRadius * Math.cos(drawnTheta - Math.PI / 2);
        const ny = originY + drawnRadius * Math.sin(drawnTheta - Math.PI / 2);

        bCtx.lineWidth = widthPx;
        bCtx.beginPath();
        bCtx.moveTo(lastX, lastY);
        bCtx.lineTo(nx, ny);
        bCtx.stroke();

        lastX = nx;
        lastY = ny;
      }

      // Trigger full-surface steam puffs across the freshly baked area.
      if (
        elapsed > 500 &&
        elapsed < POUR_DURATION_MS + HOLD_STEAM_MS &&
        steamPuffs.length < 28
      ) {
        if (Math.random() < (pourProgress < 1 ? 0.35 : 0.55)) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.random() * Math.max(30, drawnRadius * 0.9);
          const sx = Math.min(width, Math.max(0, originX + Math.cos(angle) * dist));
          const sy = Math.min(height, Math.max(0, originY + Math.sin(angle) * dist));
          spawnSteamAt(sx, sy, 24, 1);
        }
      }

      // Compose visible frame: clear -> golden spiral layer -> baking eyes -> steam.
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(batterCanvas, 0, 0, width, height);

      // Once the spiral reaches the final corner, ensure 100% solid golden coverage.
      if (pourProgress >= 1) {
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, width, height);
      }

      // Record when batter covers each pore, wait its bake delay, then bubble it open slowly.
      ctx.fillStyle = eyeColor;
      for (const pore of pores) {
        if (drawnRadius >= pore.distFromOrigin) {
          let coveredAt = poreCoveredAt.get(pore);
          if (coveredAt === undefined) {
            coveredAt = elapsed;
            poreCoveredAt.set(pore, coveredAt);
          }

          const bakeElapsed = elapsed - coveredAt - pore.bakeDelayMs;
          if (bakeElapsed > 0) {
            const age = Math.min(1, bakeElapsed / pore.popDurationMs);
            const scale = Math.max(0, easeOutBubble(age));
            ctx.beginPath();
            ctx.arc(pore.x, pore.y, pore.maxR * scale, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Update & draw soft billowing vapor puffs over the hot injera.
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
