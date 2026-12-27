"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

const INJERA_DISC_PATH =
  "M32 6C40.5 6 47.6 8.9 52.3 14.3C56.8 19.5 58.2 26.2 57.6 33.1C57 40.3 54 47.5 48.2 52.2C42.8 56.5 35.6 58.3 28.4 57.5C21.1 56.7 14.2 53.1 10.1 47C6.2 41.2 5.4 33.4 7.4 26.4C9.5 19 14.5 12.2 21.6 8.5C24.8 6.9 28.4 6 32 6Z";

// Outside-in spiral matching traditional mazoria pouring onto a hot mitad.
const INJERA_POUR_SPIRAL =
  "M32.0,10.5L39.4,12.2L45.6,16.4L49.9,22.4L51.8,29.3L51.1,36.4L48.0,42.6L43.1,47.2L36.9,49.8L30.4,50.0L24.3,47.9L19.5,43.9L16.5,38.6L15.5,32.7L16.7,27.0L19.7,22.2L24.1,18.8L29.3,17.3L34.6,17.6L39.3,19.8L42.8,23.4L44.8,27.8L45.0,32.6L43.7,37.0L40.9,40.5L37.2,42.7L33.0,43.5L29.0,42.7L25.7,40.7L23.3,37.7L22.3,34.2L22.5,30.7L23.9,27.6L26.2,25.4L29.0,24.1L32.0,23.9L34.7,24.8L36.8,26.5L38.1,28.7L38.5,31.1L38.0,33.4L36.8,35.2L35.2,36.3L33.3,36.8L31.6,36.6L30.2,35.8L29.2,34.7L28.8,33.4L28.9,32.1L29.4,31.2L30.2,30.6L31.0,30.4L31.7,30.5L32.2,30.9L32.4,31.3L32.3,31.8L32.0,32.0";

// Ordered roughly outer-to-inner so sponge pores ("eyes") pop behind the pour.
const INJERA_EYES = [
  { cx: 32, cy: 17, r: 1.8, delay: 620 },
  { cx: 42, cy: 22, r: 2.5, delay: 680 },
  { cx: 45, cy: 27, r: 1.3, delay: 730 },
  { cx: 46, cy: 33, r: 2.0, delay: 780 },
  { cx: 42, cy: 42, r: 1.9, delay: 840 },
  { cx: 37, cy: 45, r: 1.2, delay: 890 },
  { cx: 31, cy: 47, r: 1.7, delay: 940 },
  { cx: 23, cy: 41, r: 2.2, delay: 990 },
  { cx: 19, cy: 32, r: 2.0, delay: 1040 },
  { cx: 22, cy: 21, r: 2.3, delay: 1090 },
  { cx: 36, cy: 22, r: 1.2, delay: 1140 },
  { cx: 39, cy: 30, r: 1.7, delay: 1190 },
  { cx: 24, cy: 34, r: 1.4, delay: 1240 },
  { cx: 34, cy: 38, r: 2.4, delay: 1290 },
  { cx: 29, cy: 28, r: 2.7, delay: 1340 },
] as const;

// Broad, soft haze billowing across the full face of the hot injera.
const STEAM_HAZE_PUFFS = [
  { cx: 19, cy: 30, rx: 12, ry: 9, delay: 720, duration: 1850 },
  { cx: 32, cy: 26, rx: 16, ry: 11, delay: 820, duration: 1950 },
  { cx: 45, cy: 30, rx: 12, ry: 9, delay: 900, duration: 1800 },
] as const;

// Organic curling vapor plumes rising from across the entire flatbread surface.
const STEAM_PLUMES = [
  {
    d: "M15 34C10 26 17 20 13 11C10 5 15 -2 12 -9",
    width: 6.5,
    dir: "left",
    delay: 760,
    duration: 1550,
  },
  {
    d: "M22 40C27 31 18 24 23 15C26 9 19 1 22 -8",
    width: 7.5,
    dir: "right",
    delay: 860,
    duration: 1700,
  },
  {
    d: "M30 44C24 34 34 26 29 16C25 8 33 -1 29 -12",
    width: 9,
    dir: "left",
    delay: 780,
    duration: 1850,
  },
  {
    d: "M37 38C43 29 33 21 38 12C41 5 35 -3 38 -11",
    width: 8,
    dir: "right",
    delay: 960,
    duration: 1720,
  },
  {
    d: "M45 36C40 28 48 21 44 12C41 6 47 -2 44 -9",
    width: 7,
    dir: "left",
    delay: 880,
    duration: 1620,
  },
  {
    d: "M51 30C55 23 48 16 52 8C54 2 50 -4 52 -9",
    width: 5.5,
    dir: "right",
    delay: 1060,
    duration: 1480,
  },
  {
    d: "M27 26C22 18 29 11 25 3C22 -3 28 -9 25 -15",
    width: 6,
    dir: "right",
    delay: 1180,
    duration: 1450,
  },
  {
    d: "M39 24C44 16 37 10 41 2C43 -4 38 -9 40 -14",
    width: 6,
    dir: "left",
    delay: 1240,
    duration: 1420,
  },
] as const;

const TRANSITION_NAVIGATE_MS = 2360;

interface ExpandOrigin {
  cx: number;
  cy: number;
  targetSize: number;
  startScale: number;
}

export function InjeraIcon({
  className = "h-12 w-12",
  style,
  animated = false,
}: {
  className?: string;
  style?: CSSProperties;
  animated?: boolean;
}) {
  const rawId = useId().replace(/:/g, "");
  const clipId = `injera-clip-${rawId}`;
  const plumeBlurId = `injera-plume-blur-${rawId}`;
  const hazeBlurId = `injera-haze-blur-${rawId}`;
  const fadeGradId = `injera-steam-grad-${rawId}`;
  const fadeMaskId = `injera-steam-mask-${rawId}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} overflow-visible`}
      style={style}
      aria-hidden="true"
    >
      {animated && (
        <defs>
          <clipPath id={clipId}>
            <path d={INJERA_DISC_PATH} />
          </clipPath>

          {/* Soft vapor filters with generous bounds to avoid clipped edges */}
          <filter
            id={plumeBlurId}
            x="-80%"
            y="-120%"
            width="260%"
            height="320%"
          >
            <feGaussianBlur stdDeviation="2.6" />
          </filter>

          <filter
            id={hazeBlurId}
            x="-80%"
            y="-120%"
            width="260%"
            height="320%"
          >
            <feGaussianBlur stdDeviation="5.2" />
          </filter>

          {/* Fade smoothly at the bottom origin and disperse softly at the top */}
          <linearGradient
            id={fadeGradId}
            x1="0"
            y1="-28"
            x2="0"
            y2="46"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset="28%" stopColor="white" stopOpacity="0.9" />
            <stop offset="72%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>

          <mask
            id={fadeMaskId}
            x="-32"
            y="-40"
            width="128"
            height="120"
            maskUnits="userSpaceOnUse"
          >
            <rect x="-32" y="-40" width="128" height="120" fill={`url(#${fadeGradId})`} />
          </mask>
        </defs>
      )}

      <g className={animated ? "injera-bake-body" : undefined}>
        {/* Liquid batter spiral pouring onto the mitad */}
        {animated && (
          <g clipPath={`url(#${clipId})`}>
            <path
              d={INJERA_POUR_SPIRAL}
              pathLength={1}
              stroke="var(--accent)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="injera-bake-spiral"
              style={{ transition: "stroke 220ms ease" }}
            />
          </g>
        )}

        {/* Solid golden flatbread filling in as it cooks */}
        <path
          d={INJERA_DISC_PATH}
          fill="var(--accent)"
          className={animated ? "injera-bake-fill" : undefined}
          style={{ transition: "fill 220ms ease" }}
        />

        {/* Mitad / injera outer rim */}
        <path
          d={INJERA_DISC_PATH}
          stroke="var(--injera-ring)"
          strokeWidth="3"
          strokeLinejoin="round"
          className={animated ? "injera-bake-ring" : undefined}
          style={{ transition: "stroke 220ms ease" }}
        />

        {/* Signature spongy pores ("eyes") bubbling open */}
        {INJERA_EYES.map((eye) => (
          <circle
            key={`${eye.cx}-${eye.cy}`}
            cx={eye.cx}
            cy={eye.cy}
            r={eye.r}
            fill="var(--injera-eye)"
            className={animated ? "injera-bake-eye" : undefined}
            style={{
              animationDelay: animated ? `${eye.delay}ms` : undefined,
              transition: "fill 220ms ease",
            }}
          />
        ))}
      </g>

      {/* Soft, layered steam rising right off the entire face of the hot injera */}
      {animated && (
        <g mask={`url(#${fadeMaskId})`} pointerEvents="none">
          <g filter={`url(#${hazeBlurId})`}>
            {STEAM_HAZE_PUFFS.map((puff) => (
              <ellipse
                key={`haze-${puff.cx}`}
                cx={puff.cx}
                cy={puff.cy}
                rx={puff.rx}
                ry={puff.ry}
                fill="var(--injera-steam)"
                className="injera-vapor-haze"
                style={{
                  animationDelay: `${puff.delay}ms`,
                  animationDuration: `${puff.duration}ms`,
                }}
              />
            ))}
          </g>

          <g filter={`url(#${plumeBlurId})`}>
            {STEAM_PLUMES.map((plume) => (
              <path
                key={plume.d}
                d={plume.d}
                stroke="var(--injera-steam)"
                strokeWidth={plume.width}
                strokeLinecap="round"
                fill="none"
                className={
                  plume.dir === "left"
                    ? "injera-vapor-left"
                    : "injera-vapor-right"
                }
                style={{
                  animationDelay: `${plume.delay}ms`,
                  animationDuration: `${plume.duration}ms`,
                }}
              />
            ))}
          </g>
        </g>
      )}
    </svg>
  );
}

export function InjeraLogo() {
  const router = useRouter();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [expand, setExpand] = useState<ExpandOrigin | null>(null);

  useEffect(() => {
    router.prefetch("/home");

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [router]);

  function handleEnter() {
    if (expand) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      router.push("/home");
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect();
    const startSize = rect ? rect.width : 56;
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;

    // Distance from icon center to the farthest viewport corner so the disc
    // covers 100% of every edge (disc radius is ~25/64 of the SVG viewBox).
    const maxX = Math.max(cx, window.innerWidth - cx);
    const maxY = Math.max(cy, window.innerHeight - cy);
    const farthestCorner = Math.hypot(maxX, maxY);
    const targetSize = Math.ceil(farthestCorner * (64 / 25) * 1.12);

    setExpand({
      cx,
      cy,
      targetSize,
      startScale: startSize / targetSize,
    });

    timerRef.current = setTimeout(() => {
      router.push("/home");
    }, TRANSITION_NAVIGATE_MS);
  }

  return (
    <>
      <div className="inline-flex items-center gap-3.5 select-none">
        <button
          ref={buttonRef}
          type="button"
          onClick={handleEnter}
          aria-label="Open Injera"
          title="Click to enter Injera"
          className={`rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent cursor-pointer ${
            expand ? "opacity-0" : ""
          }`}
        >
          <InjeraIcon className="h-14 w-14 shrink-0" animated={!expand} />
        </button>
        <span
          className={`text-4xl font-semibold tracking-tight text-foreground transition-opacity duration-300 ${
            expand ? "opacity-0" : "opacity-100"
          }`}
        >
          Injera
        </span>
      </div>

      {expand && (
        <div
          className="fixed inset-0 z-50 overflow-hidden pointer-events-none"
          aria-hidden="true"
        >
          <InjeraIcon
            animated
            className="injera-expand-icon fixed"
            style={
              {
                left: `${expand.cx}px`,
                top: `${expand.cy}px`,
                width: `${expand.targetSize}px`,
                height: `${expand.targetSize}px`,
                "--injera-start-scale": String(expand.startScale),
              } as CSSProperties
            }
          />
          <div className="injera-transition-veil fixed inset-0 bg-background" />
        </div>
      )}
    </>
  );
}
