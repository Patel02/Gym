"use client";

import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  MapPin,
  Navigation,
  Sparkles,
} from "lucide-react";
import type { RefereeWorkspaceDto } from "@/actions/referee-saas.actions";

export type RefereeAssignmentDto = NonNullable<RefereeWorkspaceDto["nextAssignment"]>;

export interface PendingRefereeAction {
  id: "checklist" | "report";
  title: string;
  desc: string;
  actionLabel: string;
}

/** Outstanding work for the assigned meet, based only on saved records. */
export function getPendingRefereeActions(
  assignment: RefereeAssignmentDto | null,
  done: { checklist: boolean; report: boolean }
): PendingRefereeAction[] {
  if (!assignment) return [];
  const completed = assignment.eventStatus === "COMPLETED";
  if (completed) {
    return done.report
      ? []
      : [
          {
            id: "report",
            title: "Session report not submitted",
            desc: `No session report is on file for ${assignment.title}.`,
            actionLabel: "Write Report",
          },
        ];
  }
  return done.checklist
    ? []
    : [
        {
          id: "checklist",
          title: "Platform safety inspection not signed off",
          desc: `No inspection sign-off is on file for ${assignment.title}.`,
          actionLabel: "Start Checklist",
        },
      ];
}

interface NextMatchCommandCardProps {
  assignment: RefereeAssignmentDto | null;
  pendingActions: PendingRefereeAction[];
  checklistDone: boolean;
  reportDone: boolean;
  onOpenChecklist: () => void;
  onOpenReport: () => void;
  onOpenCalendar: () => void;
  onOpenAiAssistant: () => void;
}

export function NextMatchCommandCard({
  assignment,
  pendingActions,
  checklistDone,
  reportDone,
  onOpenChecklist,
  onOpenReport,
  onOpenCalendar,
  onOpenAiAssistant,
}: NextMatchCommandCardProps) {
  if (!assignment) {
    return (
      <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#140b06] to-[#080201] p-5 sm:p-6 shadow-xl">
        <h2 className="font-heading text-lg font-black uppercase tracking-wider text-white">
          No meet assigned yet
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Your next meet appears here once the federation assigns you. Keep your availability up to date.
        </p>
        <button
          type="button"
          onClick={onOpenCalendar}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <Calendar className="h-4 w-4 text-gym-primary" />
          <span>Update Availability</span>
        </button>
      </div>
    );
  }

  const isLive = assignment.eventStatus === "ONGOING";
  const isCompleted = assignment.eventStatus === "COMPLETED";
  // Fixed timezone so server and browser render the same date
  const shiftDate = new Date(assignment.shiftDateIso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(assignment.location)}`;
  const steps = [
    { label: "Assigned", done: true },
    { label: "Inspected", done: checklistDone },
    { label: "Meet Held", done: isCompleted },
    { label: "Reported", done: reportDone },
  ];

  return (
    <div className="space-y-6">
      {pendingActions.length > 0 && (
        <div className="rounded-2xl border border-red-500/30 bg-gradient-to-r from-red-950/40 via-zinc-950/80 to-zinc-950 p-4 sm:p-5">
          <h3 className="mb-3 flex items-center gap-2 border-b border-red-500/20 pb-3 text-xs font-black uppercase tracking-wider text-red-400">
            <AlertCircle className="h-4 w-4" />
            Action Required ({pendingActions.length})
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingActions.map((item) => (
              <div key={item.id} className="rounded-xl border border-gym-primary/40 bg-zinc-900/80 p-3.5">
                <h4 className="text-xs font-bold text-white">{item.title}</h4>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">{item.desc}</p>
                <button
                  type="button"
                  onClick={item.id === "checklist" ? onOpenChecklist : onOpenReport}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-gym-primary hover:text-orange-400 hover:underline cursor-pointer"
                >
                  <span>{item.actionLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#140b06] to-[#080201] p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 pb-5 border-b border-white/10">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest ${
                  isLive
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                    : "border-white/10 bg-white/5 text-zinc-300"
                }`}
              >
                {isLive && <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />}
                {isLive ? "Meet Live" : isCompleted ? "Meet Completed" : "Assigned Meet"}
              </span>
              <span className="rounded-full bg-white/5 border border-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                {assignment.platformName}
              </span>
            </div>
            <h2 className="font-heading text-xl sm:text-2xl font-black uppercase tracking-wider text-white">
              {assignment.title}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm font-semibold text-gym-primary">
              {assignment.flightGroup} • <span className="text-zinc-300">{assignment.role}</span>
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto">
            <button
              type="button"
              onClick={onOpenChecklist}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-gym-primary px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg hover:bg-orange-600 transition-all active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Pre-Match Checklist</span>
            </button>
            <button
              type="button"
              onClick={onOpenReport}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 hover:text-white transition-all cursor-pointer"
            >
              <FileText className="h-4 w-4 text-gym-primary" />
              <span>Match Report</span>
            </button>
            <button
              type="button"
              onClick={onOpenAiAssistant}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-950/30 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-purple-300 hover:bg-purple-900/40 hover:text-white transition-all cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-purple-400" />
              <span>AI Notes</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5">
              <Clock className="h-4 w-4 text-gym-primary" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Shift Date</span>
              <p className="mt-0.5 text-xs font-bold text-white">{shiftDate}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5">
              <MapPin className="h-4 w-4 text-amber-400" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Venue</span>
              <p className="mt-0.5 text-xs font-bold text-white">{assignment.location}</p>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:underline"
              >
                <Navigation className="h-3 w-3" />
                <span>Open in Maps</span>
              </a>
            </div>
          </div>
        </div>

        <ol className="mt-6 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-5 sm:grid-cols-4">
          {steps.map((step) => (
            <li
              key={step.label}
              className={`flex items-center justify-center gap-1.5 rounded-xl border p-2 text-[10px] font-bold uppercase tracking-wider ${
                step.done
                  ? "border-emerald-500/30 bg-emerald-950/20 text-emerald-400"
                  : "border-white/10 bg-white/[0.02] text-zinc-500"
              }`}
            >
              {step.done && <CheckCircle2 className="h-3 w-3" />}
              {step.label}
              <span className="sr-only">{step.done ? "(done)" : "(pending)"}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
