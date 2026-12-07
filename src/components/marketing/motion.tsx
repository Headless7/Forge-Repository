"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Rises into place the first time it scrolls into view. The server renders it visible, so the
 * page reads without JavaScript; on the client, anything already on screen stays as it is and
 * only content further down is hidden until it is reached. Off with reduced motion.
 */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"static" | "hidden" | "shown">("static");

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    setPhase("hidden");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPhase("shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        phase !== "static" && "transition-[opacity,transform,filter] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
        phase === "hidden" && "translate-y-8 opacity-0 blur-[6px]",
        className,
      )}
      style={phase === "shown" ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

/** A soft light that follows the pointer across the element while it is hovered. */
export function Spotlight({ children, className, color = "255 255 255", strength = 0.07 }: { children: ReactNode; className?: string; color?: string; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - box.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - box.top}px`);
  };
  const glow: CSSProperties = { background: `radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 0%), rgb(${color} / ${strength}), transparent 45%)` };
  return (
    <div ref={ref} onPointerMove={move} className={cn("group/spot relative", className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100" style={glow} />
      {children}
    </div>
  );
}
