"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronsRight } from "lucide-react";

interface TableScrollProps {
  children: ReactNode;
  /** Extra classes for the scroll container (borders, radius, bg). */
  className?: string;
  /** Solid row background used by `.sticky-action` cells while pinned. */
  bg?: string;
  /** Solid header background used by `thead .sticky-action` while pinned. */
  headBg?: string;
}

/**
 * Horizontal scroll container for wide admin tables.
 *
 * - Shows a small "swipe" hint on narrow screens while the table is wider
 *   than the viewport and the user has not scrolled yet.
 * - Exposes `--table-bg` / `--table-head-bg` so the last column can be pinned
 *   with the global `.sticky-action` utility (see globals.css).
 */
export default function TableScroll({ children, className = "", bg, headBg }: TableScrollProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => setScrollable(el.scrollWidth - el.clientWidth > 4);
    const onScroll = () => {
      if (el.scrollLeft > 8) setScrolled(true);
    };

    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro?.disconnect();
    };
  }, []);

  const style: CSSProperties & Record<string, string | undefined> = {
    "--table-bg": bg,
    "--table-head-bg": headBg ?? bg,
  };

  return (
    <div className="relative" style={style}>
      <div ref={ref} className={`overflow-x-auto overscroll-x-contain ${className}`}>
        {children}
      </div>
      {scrollable && !scrolled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-black/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-200 shadow-lg backdrop-blur lg:hidden"
        >
          Swipe for more
          <ChevronsRight className="h-3.5 w-3.5 animate-pulse" />
        </div>
      )}
    </div>
  );
}
