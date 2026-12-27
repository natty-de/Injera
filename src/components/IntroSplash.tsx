"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { InjeraIcon } from "@/components/InjeraLogo";

const POUR_DURATION_MS = 1650;
const TOTAL_DURATION_MS = 2150;
const SPIRAL_TURNS = 5.5;
const GOLDEN_ANGLE = 2.399963229728653;

interface BakeOrigin {
  x: number;
  y: number;
}

interface EyeSpec {
  x: number;
  y: number;
  r: number;
  distRatio: number;
  popStartMs: number;
  popDurationMs: number;
}

interface SteamPuff {
  x: number;
  y: number;
  baseR: number;
  driftX: number;
  driftY: number;
  startMs: number;
  lifeMs: number;
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace("#", "");
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function buildEyes(cx: number, cy: number, maxR: number): EyeSpec[] {
  const count = 92;
  const eyes: EyeSpec[] = [];

  for (let i = 1; i <= count; i++) {
    const n = i / count;
    const jitterAngle = (hash01(i * 3.1) - 0.5) * 0.24;
    const jitterRadius = (hash01(i * 7.3) - 0.5) * (maxR * 0.035);
    const angle = i * GOLDEN_ANGLE + jitterAngle;
    const rDist = Math.max(22, Math.sqrt(n) * (maxR * 0.96) + jitterRadius);
    const distRatio = Math.min(1, rDist / maxR);
    const size = 5 + hash01(i * 11.7) * 12;

    eyes.push({
      x: cx + Math.cos(angle) * rDist,
      y: cy + Math.sin(angle) * rDist,
      r: size,
      distRatio,
      popStartMs: distRatio * POUR_DURATION_MS + 90 + hash01(i * 5.9) * 110,
      popDurationMs: 260 + hash01(i * 13.1) * 90,
    });
  }

  return eyes;
}

function buildSteamPuffs(cx: number, cy: number, maxR: number): SteamPuff[] {
  const count = 30;
  const puffs: SteamPuff[] = [];

  for (let i = 0; i < count; i++) {
    const n = (i + 0.5) / count;
    const angle = i * GOLDEN_ANGLE * 1.3 + hash01(i * 4.7) * 0.5;
    const rDist = Math.sqrt(n) * (maxR * 0.88);
    const distRatio = Math.min(1, rDist / maxR);
    const x = cx + Math.cos(angle) * rDist;
    const y = cy + Math.sin(angle) * rDist;
    const startMs = Math.max(
      260,
      distRatio * POUR_DURATION_MS + 140 + hash01(i * 9.2) * 260
    );

    puffs.push({
      x,
      y,
      baseR: 48 + hash01(i * 6.4) * 78,
      driftX: (hash01(i * 17.3) - 0.5) * 64,
      driftY: -(95 + hash01(i * 19.1) * 120),
      startMs,
      lifeMs: 1100 + hash01(i * 23.7) * 550,
    });
  }

  return puffs;
}

export function IntroSplash() {
  const router = useRouter();
  const iconButtonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);
  const [bakeOrigin, setBakeOrigin] = useState<BakeOrigin | null>(null);

  useEffect(() => {
    router.prefetch("/home");

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, [router]);

  useEffect(() => {
    if (!bakeOrigin || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      router.push("/home");
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue("--accent").trim() || "#EAB308";
    const ring = styles.getPropertyValue("--injera-ring").trim() || "#4A1D43";
    const eyeColor = styles.getPropertyValue("--injera-eye").trim() || "#4A1D43";
    const steamHex = styles.getPropertyValue("--injera-steam").trim() || ring;
    const isDark =
      document.documentElement.dataset.theme === "dark" ||
      (document.documentElement.dataset.theme !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    const { x: cx, y: cy } = bakeOrigin;
    const maxR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 70;
    const turnSpacing = maxR / SPIRAL_TURNS;
    const ribbonWidth = turnSpacing * 1.24;
    const totalAngle = SPIRAL_TURNS * Math.PI * 2;
    const sampleCount = 460;

    // Precompute the smooth inside-out spiral points once.
    const spiralPoints: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= sampleCount; i++) {
      const u = i / sampleCount;
      const angle = -Math.PI / 2 + u * totalAngle;
      const r = u * maxR;
      spiralPoints.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      });
    }

    const eyes = buildEyes(cx, cy, maxR);
    const steamPuffs = buildSteamPuffs(cx, cy, maxR);
    const startTime = performance.now();

    function traceSpiral(endIndex: number) {
      if (!ctx) return;
      ctx.beginPath();
      ctx.moveTo(spiralPoints[0].x, spiralPoints[0].y);
      for (let i = 1; i <= endIndex; i++) {
        ctx.lineTo(spiralPoints[i].x, spiralPoints[i].y);
      }
    }

    function drawFrame(now: number) {
      if (!ctx) return;
      const elapsed = now - startTime;
      const pourProgress = Math.min(1, elapsed / POUR_DURATION_MS);
      const easedPour = easeInOutSine(pourProgress);
      const endIndex = Math.max(1, Math.round(easedPour * sampleCount));
      const head = spiralPoints[endIndex];

      ctx.clearRect(0, 0, vw, vh);

      // Center starting batter dab bridging smoothly from the clicked icon.
      const centerRadius = Math.max(
        24,
        Math.min(ribbonWidth * 0.62, 24 + easedPour * turnSpacing * 0.65)
      );
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(cx, cy, centerRadius + 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(cx, cy, centerRadius, 0, Math.PI * 2);
      ctx.fill();

      // Solid full coverage near the end so no edge pixel can peek through.
      if (pourProgress < 0.995) {
        // Outer rim outline along the sweeping spiral edge.
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        traceSpiral(endIndex);
        ctx.strokeStyle = ring;
        ctx.lineWidth = ribbonWidth + 7;
        ctx.stroke();

        // Warm golden batter pouring outward from the middle.
        traceSpiral(endIndex);
        ctx.strokeStyle = accent;
        ctx.lineWidth = ribbonWidth;
        ctx.stroke();

        // Subtle pouring swirl highlight trail behind the leading edge.
        const trailStart = Math.max(0, endIndex - 68);
        ctx.beginPath();
        ctx.moveTo(spiralPoints[trailStart].x, spiralPoints[trailStart].y);
        for (let i = trailStart + 1; i <= endIndex; i++) {
          ctx.lineTo(spiralPoints[i].x, spiralPoints[i].y);
        }
        ctx.strokeStyle = hexToRgba(ring, isDark ? 0.2 : 0.14);
        ctx.lineWidth = Math.max(4, ribbonWidth * 0.08);
        ctx.stroke();

        // Leading batter tip circle matching the mazoria pour head.
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(head.x, head.y, ribbonWidth * 0.5, 0, Math.PI * 2);
        ctx.fill();

        // Gently settle the swirl into a uniform baked golden surface at the end.
        if (pourProgress > 0.84) {
          const settleAlpha = (pourProgress - 0.84) / 0.16;
          ctx.fillStyle = hexToRgba(accent, Math.min(1, settleAlpha));
          ctx.fillRect(0, 0, vw, vh);
        }
      } else {
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, vw, vh);
      }

      // Spongy pores ("eyes") bubbling open outward behind the spiral pour.
      ctx.fillStyle = eyeColor;
      for (let i = 0; i < eyes.length; i++) {
        const eye = eyes[i];
        const age = elapsed - eye.popStartMs;
        if (age <= 0) continue;

        const t = Math.min(1, age / eye.popDurationMs);
        const scale = Math.max(0, easeOutBack(t));
        const r = eye.r * scale;
        if (r < 0.5) continue;

        ctx.beginPath();
        ctx.arc(eye.x, eye.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft radial-gradient steam billowing across the freshly baked surface.
      const peakSteamAlpha = isDark ? 0.24 : 0.16;
      for (let i = 0; i < steamPuffs.length; i++) {
        const puff = steamPuffs[i];
        const age = elapsed - puff.startMs;
        if (age <= 0 || age >= puff.lifeMs) continue;

        const p = age / puff.lifeMs;
        const alphaCurve =
          p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75;
        const alpha = peakSteamAlpha * Math.max(0, alphaCurve);
        if (alpha < 0.005) continue;

        const px = puff.x + puff.driftX * p;
        const py = puff.y + puff.driftY * p;
        const pr = puff.baseR * (0.72 + p * 0.95);

        const grad = ctx.createRadialGradient(px, py, 0, px, py, pr);
        grad.addColorStop(0, hexToRgba(steamHex, alpha));
        grad.addColorStop(0.55, hexToRgba(steamHex, alpha * 0.45));
        grad.addColorStop(1, hexToRgba(steamHex, 0));

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      if (elapsed < TOTAL_DURATION_MS) {
        rafRef.current = window.requestAnimationFrame(drawFrame);
      }
    }

    rafRef.current = window.requestAnimationFrame(drawFrame);

    navTimerRef.current = window.setTimeout(() => {
      router.push("/home");
    }, TOTAL_DURATION_MS);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, [bakeOrigin, router]);

  function handleEnter() {
    if (bakeOrigin) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReduced) {
      router.push("/home");
      return;
    }

    const rect = iconButtonRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;

    setBakeOrigin({ x, y });
  }

  return (
    <>
      <div className="inline-flex items-center gap-3.5 select-none">
        <button
          ref={iconButtonRef}
          type="button"
          onClick={handleEnter}
          disabled={bakeOrigin !== null}
          aria-label="Enter Injera home page"
          title="Click to enter"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent cursor-pointer disabled:cursor-default"
        >
          <span className={bakeOrigin ? "opacity-0 inline-flex" : "inline-flex"}>
            <InjeraIcon className="h-14 w-14 shrink-0" animated />
          </span>
        </button>
        <span className="text-4xl font-semibold tracking-tight text-foreground">
          Injera
        </span>
      </div>

      {bakeOrigin && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="fixed inset-0 z-40 h-screen w-screen pointer-events-auto"
        />
      )}
    </>
  );
}
