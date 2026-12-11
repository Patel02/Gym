"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[App ErrorBoundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#080201] px-4 pt-28 pb-16 text-white">
      <div className="w-full max-w-md rounded-3xl border border-red-500/30 bg-[#140704] p-7 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/40 bg-red-500/15 text-red-400">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-red-400">
            Platform Recovery
          </p>
          <h1 className="font-heading text-2xl font-black uppercase tracking-wide text-white">
            Something Went Wrong
          </h1>
          <p className="text-xs leading-relaxed text-zinc-400">
            An unexpected error interrupted this screen. Retry loading or return to the main federation portal.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gym-primary px-4 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-orange-600 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Retry</span>
          </button>
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 transition-colors"
          >
            <Home className="h-4 w-4" />
            <span>Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
