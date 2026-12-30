"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

interface MobileSectionProps {
  title: string;
  /** Short status shown next to the title, so it is useful while collapsed. */
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/**
 * Collapsible section on phones; from `md` up the children always show and the
 * toggle disappears. Children stay mounted, so timers and form state survive.
 */
export function MobileSection({ title, summary, open, onToggle, children }: MobileSectionProps) {
  const contentId = useId();

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-white/10 bg-zinc-950 px-4 py-3 text-left md:hidden"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-xs font-bold uppercase tracking-wider text-white">
            {title}
          </span>
          {summary && <span className="block truncate text-[11px] text-zinc-400">{summary}</span>}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-gym-primary transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div id={contentId} className={open ? "mt-3 md:mt-0" : "hidden md:block"}>
        {children}
      </div>
    </div>
  );
}
