"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { InjeraIcon } from "@/components/InjeraIcon";

type TransitionPhase = "idle" | "growing" | "covered" | "fading";

interface OverlayOrigin {
  cx: number;
  cy: number;
  size: number;
  targetScale: number;
}

interface InjeraTransitionContextValue {
  isTransitioning: boolean;
  expandFromElement: (el: HTMLElement | null, href: string) => void;
}

const InjeraTransitionContext =
  createContext<InjeraTransitionContextValue | null>(null);

const GROW_DURATION_MS = 900;
const FADE_DURATION_MS = 380;

export function InjeraTransitionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<TransitionPhase>("idle");
  const [origin, setOrigin] = useState<OverlayOrigin | null>(null);
  const [scale, setScale] = useState(1);

  const growTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const targetPathRef = useRef<string | null>(null);

  const clearTimers = useCallback(() => {
    if (growTimerRef.current !== null) {
      window.clearTimeout(growTimerRef.current);
      growTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Once navigation reaches the target route, fade the golden cover away.
  useEffect(() => {
    if (
      phase === "covered" &&
      targetPathRef.current &&
      pathname === targetPathRef.current
    ) {
      targetPathRef.current = null;
      const startFade = window.requestAnimationFrame(() => {
        setPhase("fading");
        fadeTimerRef.current = window.setTimeout(() => {
          setPhase("idle");
          setOrigin(null);
          setScale(1);
        }, FADE_DURATION_MS);
      });
      return () => window.cancelAnimationFrame(startFade);
    }
  }, [pathname, phase]);

  const expandFromElement = useCallback(
    (el: HTMLElement | null, href: string) => {
      if (phase !== "idle") return;

      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      if (prefersReduced || !el) {
        router.push(href);
        return;
      }

      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const size = Math.max(rect.width, rect.height);

      // Distance from icon center to the farthest corner of the viewport.
      const maxCornerDist = Math.hypot(
        Math.max(cx, window.innerWidth - cx),
        Math.max(cy, window.innerHeight - cy)
      );

      // Injera disc inside the 64x64 viewBox spans roughly radius ~21px at 56px size.
      const innerRadius = size * (21 / 64);
      const targetScale = (maxCornerDist / innerRadius) * 1.28;

      router.prefetch(href);
      targetPathRef.current = href;

      setOrigin({ cx, cy, size, targetScale });
      setScale(1);
      setPhase("growing");

      // Double rAF guarantees the browser paints scale(1) before transitioning up.
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          setScale(targetScale);
        });
      });

      growTimerRef.current = window.setTimeout(() => {
        setPhase("covered");
        router.push(href);
      }, GROW_DURATION_MS);
    },
    [phase, router]
  );

  return (
    <InjeraTransitionContext.Provider
      value={{ isTransitioning: phase !== "idle", expandFromElement }}
    >
      {children}

      {phase !== "idle" && origin && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-50 overflow-hidden pointer-events-auto ${
            phase === "fading" ? "injera-cover-fade" : ""
          }`}
        >
          {phase === "covered" || phase === "fading" ? (
            <div className="h-full w-full bg-accent" />
          ) : (
            <>
              <div
                className="absolute will-change-transform"
                style={{
                  left: origin.cx - origin.size / 2,
                  top: origin.cy - origin.size / 2,
                  width: origin.size,
                  height: origin.size,
                  transformOrigin: "center center",
                  transform: `scale(${scale})`,
                  transition: `transform ${GROW_DURATION_MS}ms cubic-bezier(0.55, 0, 0.25, 1)`,
                }}
              >
                <InjeraIcon className="h-full w-full" />
              </div>
              {/* Smoothly melt into solid golden accent during the final stretch */}
              <div
                className="absolute inset-0 bg-accent"
                style={{
                  opacity: scale > 1 ? 1 : 0,
                  transition: `opacity 280ms ease-in ${GROW_DURATION_MS - 300}ms`,
                }}
              />
            </>
          )}
        </div>
      )}
    </InjeraTransitionContext.Provider>
  );
}

export function useInjeraTransition() {
  return useContext(InjeraTransitionContext);
}
