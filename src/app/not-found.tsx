import Link from "next/link";
import { Calendar, Home, Radio, Shield } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#080201] px-4 pt-28 pb-16 text-white">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-gradient-to-b from-[#160a06] to-[#0a0302] p-8 text-center shadow-2xl space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-gym-primary/40 bg-gym-primary/15 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-gym-primary">
          <Shield className="h-3.5 w-3.5" />
          <span>404 • Page Not Found</span>
        </div>

        <div className="space-y-2">
          <h1 className="font-heading text-4xl font-black uppercase tracking-tight text-white">
            Route Unavailable
          </h1>
          <p className="text-sm text-zinc-400">
            The federation page or championship link you requested could not be found.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gym-primary px-4 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-orange-600 transition-colors"
          >
            <Home className="h-4 w-4" />
            <span>Home</span>
          </Link>
          <Link
            href="/championships"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 transition-colors"
          >
            <Calendar className="h-4 w-4 text-gym-primary" />
            <span>Meets</span>
          </Link>
          <Link
            href="/live"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-xs font-bold uppercase tracking-wider text-red-300 hover:bg-red-900/40 transition-colors"
          >
            <Radio className="h-4 w-4 text-red-400" />
            <span>Live Arena</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
