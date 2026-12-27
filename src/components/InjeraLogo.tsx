"use client";

import { useState } from "react";

const INJERA_EYES = [
  { cx: 22, cy: 21, r: 2.3 },
  { cx: 32, cy: 17, r: 1.8 },
  { cx: 42, cy: 22, r: 2.5 },
  { cx: 19, cy: 32, r: 2.0 },
  { cx: 29, cy: 28, r: 2.7 },
  { cx: 39, cy: 30, r: 1.7 },
  { cx: 46, cy: 33, r: 2.0 },
  { cx: 23, cy: 41, r: 2.2 },
  { cx: 34, cy: 38, r: 2.4 },
  { cx: 42, cy: 42, r: 1.9 },
  { cx: 31, cy: 47, r: 1.7 },
  { cx: 36, cy: 22, r: 1.2 },
  { cx: 24, cy: 34, r: 1.4 },
  { cx: 45, cy: 27, r: 1.3 },
  { cx: 37, cy: 45, r: 1.2 },
] as const;

export function InjeraIcon({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Simple rounded cartoon injera flatbread */}
      <path
        d="M32 6C40.5 6 47.6 8.9 52.3 14.3C56.8 19.5 58.2 26.2 57.6 33.1C57 40.3 54 47.5 48.2 52.2C42.8 56.5 35.6 58.3 28.4 57.5C21.1 56.7 14.2 53.1 10.1 47C6.2 41.2 5.4 33.4 7.4 26.4C9.5 19 14.5 12.2 21.6 8.5C24.8 6.9 28.4 6 32 6Z"
        fill="var(--accent)"
        stroke="var(--injera-ring)"
        strokeWidth="3"
        strokeLinejoin="round"
        style={{ transition: "fill 220ms ease, stroke 220ms ease" }}
      />
      {/* Signature spongy pores ("eyes") */}
      {INJERA_EYES.map((eye) => (
        <circle
          key={`${eye.cx}-${eye.cy}`}
          cx={eye.cx}
          cy={eye.cy}
          r={eye.r}
          fill="var(--injera-eye)"
          style={{ transition: "fill 220ms ease" }}
        />
      ))}
    </svg>
  );
}

export function InjeraLogo() {
  const [clickCount, setClickCount] = useState(0);

  return (
    <div className="inline-flex items-center gap-3.5 select-none">
      <button
        type="button"
        onClick={() => setClickCount((count) => count + 1)}
        aria-label="Animate Injera icon"
        className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent cursor-pointer"
      >
        <span
          key={clickCount}
          className={`inline-flex ${
            clickCount === 0 ? "injera-enter" : "injera-bounce"
          }`}
        >
          <InjeraIcon className="h-14 w-14 shrink-0" />
        </span>
      </button>
      <span className="text-4xl font-semibold tracking-tight text-foreground">
        Injera
      </span>
    </div>
  );
}
