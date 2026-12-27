"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { InjeraIcon } from "@/components/InjeraLogo";

const EXPAND_DURATION_MS = 1800;

interface ExpandOrigin {
  x: number;
  y: number;
  size: number;
  scale: number;
}

export function IntroSplash() {
  const router = useRouter();
  const iconButtonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);
  const [expand, setExpand] = useState<ExpandOrigin | null>(null);

  useEffect(() => {
    router.prefetch("/home");

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [router]);

  function handleEnter() {
    if (expand) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReduced) {
      router.push("/home");
      return;
    }

    const rect = iconButtonRef.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const x = rect ? rect.left + rect.width / 2 : vw / 2;
    const y = rect ? rect.top + rect.height / 2 : vh / 2;
    const size = rect ? rect.width : 56;

    // Distance from the icon center to the farthest viewport corner.
    const maxCornerDistance = Math.hypot(
      Math.max(x, vw - x),
      Math.max(y, vh - y)
    );

    // Safe inner radius of the slightly organic disc inside the 64x64 viewBox is ~25.5px.
    const discInnerRadius = size * (25.5 / 64);
    const scale = (maxCornerDistance / discInnerRadius) * 1.18;

    setExpand({ x, y, size, scale });

    timerRef.current = window.setTimeout(() => {
      router.push("/home");
    }, EXPAND_DURATION_MS);
  }

  return (
    <>
      <div className="inline-flex items-center gap-3.5 select-none">
        <button
          ref={iconButtonRef}
          type="button"
          onClick={handleEnter}
          disabled={expand !== null}
          aria-label="Enter Injera home page"
          title="Click to enter"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent cursor-pointer disabled:cursor-default"
        >
          <span className={expand ? "opacity-0 inline-flex" : "inline-flex"}>
            <InjeraIcon className="h-14 w-14 shrink-0" animated />
          </span>
        </button>
        <span className="text-4xl font-semibold tracking-tight text-foreground">
          Injera
        </span>
      </div>

      {expand && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 overflow-hidden pointer-events-auto"
        >
          <div
            className="injera-expand fixed flex items-center justify-center"
            style={
              {
                left: expand.x,
                top: expand.y,
                width: expand.size,
                height: expand.size,
                marginLeft: -expand.size / 2,
                marginTop: -expand.size / 2,
                "--injera-target-scale": expand.scale,
              } as CSSProperties
            }
          >
            <InjeraIcon className="h-full w-full" animated />
          </div>
        </div>
      )}
    </>
  );
}
