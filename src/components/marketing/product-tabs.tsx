"use client";

import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ProductTab {
  /** Also the panel's element id, so links like /#review open that tab. */
  id: string;
  label: string;
  summary: string;
  color: string;
  icon: ReactNode;
  panel: ReactNode;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The landing page's feature tabs. Picking one slides the highlight over to it and swaps the pane
 * below in place: every pane sits in the same grid cell, so the pane is always as tall as the
 * tallest one and nothing on the page moves or scrolls when the tab changes.
 */
export function ProductTabs({ tabs, label }: { tabs: ProductTab[]; label: string }) {
  const [active, setActive] = useState(0);
  // Counts picks, so the picked tab's icon animates again on every click.
  const [picks, setPicks] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const ids = tabs.map((tab) => tab.id).join(" ");

  const measure = useCallback(() => {
    const el = tabRefs.current[active];
    if (el) setBox({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  }, [active]);

  useLayoutEffect(measure, [measure]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [measure]);

  // A link to one of the panes (/#review, /#discord…) opens its tab and brings the tabs, not the
  // pane, into view, so the reader sees which one is open.
  useEffect(() => {
    const keys = ids.split(" ");
    const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
    const open = (index: number, behavior: ScrollBehavior) => {
      setActive(index);
      setPicks((n) => n + 1);
      requestAnimationFrame(() => rootRef.current?.scrollIntoView({ behavior, block: "start" }));
    };
    const fromHash = (behavior: ScrollBehavior) => {
      const index = keys.indexOf(window.location.hash.slice(1));
      if (index >= 0) open(index, behavior);
    };
    // Next's <Link> changes the hash with pushState, which fires no hashchange, so same-page
    // links to a pane are handled here before the router scrolls to the (stacked) pane itself.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
      const index = keys.indexOf(url.hash.slice(1));
      if (index < 0) return;
      e.preventDefault();
      if (url.hash !== window.location.hash) window.history.pushState(window.history.state, "", url.hash);
      open(index, smooth());
    };
    const onHashChange = () => fromHash(smooth());
    fromHash("auto");
    document.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [ids]);

  const pick = (index: number, focus = false) => {
    setActive(index);
    setPicks((n) => n + 1);
    if (focus) tabRefs.current[index]?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = tabs.length - 1;
    const next = { ArrowRight: active + 1, ArrowDown: active + 1, ArrowLeft: active - 1, ArrowUp: active - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    pick(next < 0 ? last : next > last ? 0 : next, true);
  };

  const color = tabs[active]?.color ?? "#ffffff";

  return (
    <div ref={rootRef} className="scroll-mt-24 overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.012]">
      <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative grid grid-cols-2 lg:grid-cols-4">
        {box ? (
          <span
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 z-0 transition-[transform,width,height] duration-500 ease-[cubic-bezier(0.2,0.9,0.1,1)]"
            style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }}
          >
            <span className="absolute inset-0 bg-white/[0.045]" />
            <span className="absolute inset-x-0 top-0 h-px transition-[background] duration-500" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
            <span className="absolute inset-x-8 -top-6 h-12 rounded-full opacity-35 blur-2xl transition-[background-color] duration-500" style={{ backgroundColor: color }} />
          </span>
        ) : null}
        {tabs.map((tab, i) => {
          const selected = i === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={tab.id}
              tabIndex={selected ? 0 : -1}
              onClick={() => pick(i)}
              className={cn(
                "group relative z-10 flex flex-col items-start gap-2 border-white/[0.08] p-5 text-left transition-[transform,background-color] duration-150 active:scale-[0.97] sm:p-6",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
                i % 2 === 0 && "border-r",
                i < 2 && "border-b lg:border-b-0",
                i < tabs.length - 1 ? "lg:border-r" : "lg:border-r-0",
                !selected && "hover:bg-white/[0.02]",
              )}
            >
              <span
                key={selected ? `on-${picks}` : "off"}
                className={cn("flex size-9 items-center justify-center rounded-lg border transition-colors duration-300 [&_svg]:size-[18px]", selected ? "animate-[site-pop_0.55s_cubic-bezier(0.2,0.9,0.3,1.2)] border-white/15 bg-white/[0.06]" : "border-white/[0.08] opacity-70 group-hover:opacity-100")}
                style={{ color: tab.color }}
              >
                {tab.icon}
              </span>
              <span className={cn("mt-2 flex items-center gap-1.5 text-[15px] font-medium transition-colors", selected ? "text-fg" : "text-fg-muted group-hover:text-fg")}>
                {tab.label}
                <ArrowRight aria-hidden className={cn("size-3.5 transition-transform duration-300", selected ? "rotate-90 text-fg" : "text-fg-subtle group-hover:translate-x-0.5")} />
              </span>
              <span className="hidden text-[14px] leading-relaxed text-fg-muted sm:block">{tab.summary}</span>
            </button>
          );
        })}
      </div>

      <div className="relative grid border-t border-white/[0.08]">
        {tabs.map((tab, i) => {
          const selected = i === active;
          return (
            <div
              key={tab.id}
              id={tab.id}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${tab.id}`}
              inert={!selected}
              className={cn(
                "scroll-mt-24 [grid-area:1/1] transition-[opacity,transform,filter,visibility] ease-[cubic-bezier(0.16,1,0.3,1)]",
                selected ? "visible translate-y-0 opacity-100 blur-0 duration-700" : "pointer-events-none invisible translate-y-3 opacity-0 blur-[6px] duration-300",
              )}
            >
              {tab.panel}
            </div>
          );
        })}
      </div>
    </div>
  );
}
