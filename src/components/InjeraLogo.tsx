"use client";

import { useRef } from "react";
import { InjeraIcon } from "@/components/InjeraIcon";
import { useInjeraTransition } from "@/components/InjeraTransition";

export { InjeraIcon };

export function InjeraLogo() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const transition = useInjeraTransition();

  function handleClick() {
    transition?.expandFromElement(buttonRef.current, "/home");
  }

  return (
    <div className="inline-flex items-center gap-3.5 select-none">
      <button
        ref={buttonRef}
        type="button"
        onClick={handleClick}
        disabled={transition?.isTransitioning}
        aria-label="Enter Injera home page"
        title="Click to enter"
        className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent cursor-pointer disabled:cursor-default"
      >
        <InjeraIcon className="h-14 w-14 shrink-0" animated />
      </button>
      <span className="text-4xl font-semibold tracking-tight text-foreground">
        Injera
      </span>
    </div>
  );
}
