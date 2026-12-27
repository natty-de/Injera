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
  r: number;
  maxR: number;
  bornAt: number; // radial distance from origin when the pore starts popping
  delayMs: number;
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

// Match the icon's visible batter stroke (~10px in 64-unit viewBox at 56px = 8.75px).
const BATTER_STROKE_PX = 9.5;
const SPIRAL_PITCH_PX = 7.4; // Overlap adjacent turns by ~2px for seamless coverage.
const POUR_DURATION_MS = 3600;
const HOLD_STEAM_MS = 650;
const FADE_TO_HOME_MS = 520;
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
  const c1 = 1.70158;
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
      r: 0,
      maxR,
      bornAt: Math.hypot(x - ox, y - oy) + 18 + rand() * 28,
      delayMs: 0,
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

    // Offscreen layer accumulates the continuous batter spiral without redrawing 150+ turns per frame.
    const batterCanvas = document.createElement("canvas");
    batterCanvas.width = canvas.width;
    batterCanvas.height = canvas.height;
    const bCtx = batterCanvas.getContext("2d");
    if (!bCtx) return;
    bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bCtx.strokeStyle = accent;
    bCtx.fillStyle = accent;
    bCtx.lineWidth = BATTER_STROKE_PX;
    bCtx.lineCap = "round";
    bCtx.lineJoin = "round";

    const maxR =
      Math.hypot(
        Math.max(originX, width - originX),
        Math.max(originY, height - originY)
      ) + 22;
    const totalTurns = maxR / SPIRAL_PITCH_PX;
    const totalTheta = totalTurns * Math.PI * 2;
    const bCoeff = SPIRAL_PITCH_PX / (Math.PI * 2);

    const pores = createPores(width, height, originX, originY);
    const poreStartTime = new Map<Pore, number>();
    const steamPuffs: SteamPuff[] = [];

    let prevTheta = 0;
    let lastFrameTime = performance.now();
    const startTime = lastFrameTime;
    let rafId = 0;

    // Seed the tiny starting drop right at the exact center of the clicked icon.
    bCtx.beginPath();
    bCtx.arc(originX, originY, BATTER_STROKE_PX / 2, 0, Math.PI * 2);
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

      // Phase 1: Inside-out uniform-thickness spiral pouring across the viewport.
      const pourProgress = Math.min(1, elapsed / POUR_DURATION_MS);
      // Gentle ease-in so the tiny center loops feel calm and clearly visible.
      const currentRadius = maxR * Math.pow(pourProgress, 1.85);
      const targetTheta = Math.min(totalTheta, currentRadius / bCoeff);

      if (targetTheta > prevTheta) {
        const dTheta = Math.min(0.14, Math.max(0.03, 7 / Math.max(24, bCoeff * prevTheta)));
        bCtx.beginPath();
        let theta = prevTheta;
        let px = originX + bCoeff * theta * Math.cos(theta - Math.PI / 2);
        let py = originY + bCoeff * theta * Math.sin(theta - Math.PI / 2);
        bCtx.moveTo(px, py);

        while (theta < targetTheta) {
          theta = Math.min(targetTheta, theta + dTheta);
          px = originX + bCoeff * theta * Math.cos(theta - Math.PI / 2);
          py = originY + bCoeff * theta * Math.sin(theta - Math.PI / 2);
          bCtx.lineTo(px, py);
        }
        bCtx.stroke();
        prevTheta = targetTheta;
      }

      // Trigger full-surface steam puffs across the freshly baked area.
      if (elapsed > 500 && elapsed < POUR_DURATION_MS + HOLD_STEAM_MS && steamPuffs.length < 28) {
        if (Math.random() < (pourProgress < 1 ? 0.35 : 0.55)) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.random() * Math.max(30, currentRadius * 0.9);
          const sx = Math.min(width, Math.max(0, originX + Math.cos(angle) * dist));
          const sy = Math.min(height, Math.max(0, originY + Math.sin(angle) * dist));
          spawnSteamAt(sx, sy, 24, 1);
        }
      }

      // Compose visible frame: clear -> golden spiral layer -> popping eyes -> steam.
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(batterCanvas, 0, 0, width, height);

      // Once the spiral reaches the final corner, lock solid golden fill behind eyes.
      if (pourProgress >= 1) {
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw spongy "eyes" (ayn) popping open behind the expanding spiral.
      ctx.fillStyle = eyeColor;
      for (const pore of pores) {
        if (currentRadius >= pore.bornAt) {
          let bornTime = poreStartTime.get(pore);
          if (bornTime === undefined) {
            bornTime = elapsed;
            poreStartTime.set(pore, bornTime);
          }
          const age = Math.min(1, (elapsed - bornTime) / 340);
          if (age > 0) {
            const scale = Math.max(0, easeOutBack(age));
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
