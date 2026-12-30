"use client";

import React, { useState, useTransition, useEffect, useCallback, useRef } from "react";
import {
  submitRefereeAttemptDecisionAction,
  broadcastPlatformStageAction,
  LiveScoringMeetDto,
  LiveScoringResultDto,
  LiftField,
} from "@/actions/scoring.actions";
import { meetTimerAudio } from "@/lib/meet-timer-audio";
import { RefereeJurySwitchboard, RefereeColor, InfractionCard } from "./RefereeJurySwitchboard";
import { JuryReviewVarDesk, RecentAttemptDecision } from "./JuryReviewVarDesk";
import { RefereeCredentialWidget } from "./RefereeCredentialWidget";
import { RefereeRulebookQuickMatrix } from "./RefereeRulebookQuickMatrix";
import { PlatformTimerDesk } from "./PlatformTimerDesk";
import { BarbellPlateVisualizer } from "./BarbellPlateVisualizer";
import { AthleteQueueStrip } from "./AthleteQueueStrip";
import { PreMeetWeighInDesk } from "./PreMeetWeighInDesk";
import { KeyboardShortcutsModal } from "./KeyboardShortcutsModal";
import { RefereeVisualSignalConsole } from "./RefereeVisualSignalConsole";
import { RefereeConductDesk } from "./RefereeConductDesk";
import { FlightManagerPanel } from "./FlightManagerPanel";
import { MobileSection } from "./MobileSection";
import {
  useOfflineRefereeSync,
  OfflineSyncStatusBar,
  type QueuedDecision,
} from "@/components/pwa/OfflineRefereeSync";
import Link from "next/link";
import {
  Shield,
  ShieldAlert,
  Play,
  Scale,
  BookOpen,
  BarChart3,
  Maximize2,
  Minimize2,
  Keyboard,
  ExternalLink,
  Layers,
  CreditCard,
  CheckSquare,
  FileText,
  Calendar as CalendarIcon,
  X,
} from "lucide-react";
import { getRefereeCredentialPassAction, RefereePassPayload } from "@/actions/referee-management.actions";
import type { RefereeWorkspaceDto } from "@/actions/referee-saas.actions";
import { RefereeCredentialPassModal } from "@/components/credentials/RefereeCredentialPassModal";
import { NextMatchCommandCard, getPendingRefereeActions } from "./saas/NextMatchCommandCard";
import { PreMatchChecklistDesk } from "./saas/PreMatchChecklistDesk";
import { MatchReportBuilder } from "./saas/MatchReportBuilder";
import { RefereeAvailabilityCalendar } from "./saas/RefereeAvailabilityCalendar";
import { RefereeEarningsLedger } from "./saas/RefereeEarningsLedger";
import { AiReportAssistantModal } from "./saas/AiReportAssistantModal";
import { RefereeMobileBottomNav, RefereeMobileNavTab } from "./saas/RefereeMobileBottomNav";

interface RefereeDashboardMasterProps {
  initialMeets: LiveScoringMeetDto[];
  initialResults: LiveScoringResultDto[];
  initialWorkspace?: RefereeWorkspaceDto | null;
  userRole?: string;
  userName?: string;
}

type DashboardTab =
  | "platform"
  | "jury"
  | "weighin"
  | "flights"
  | "rules"
  | "conduct"
  | "stats"
  | "checklist"
  | "report"
  | "calendar"
  | "earnings";

function NoLiftersNotice() {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 text-center">
      <p className="font-heading text-sm font-bold uppercase tracking-wider text-white">
        No lifters enrolled in this meet
      </p>
      <p className="mt-1 text-xs text-zinc-400">
        Scoring and weigh-in open once an admin enrols lifters.
      </p>
    </div>
  );
}

export function RefereeDashboardMaster({
  initialMeets,
  initialResults,
  initialWorkspace,
  userName = "Chief Technical Referee",
}: RefereeDashboardMasterProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("platform");
  const [meets] = useState<LiveScoringMeetDto[]>(initialMeets);
  const [selectedMeetId] = useState<string>(
    initialMeets.length > 0 ? initialMeets[0].id : ""
  );
  const [results, setResults] = useState<LiveScoringResultDto[]>(initialResults);
  const [activeResultIndex, setActiveResultIndex] = useState<number>(0);

  // Discipline & Attempt
  const [discipline, setDiscipline] = useState<"squat" | "bench" | "deadlift">("squat");
  const [attemptNum, setAttemptNum] = useState<1 | 2 | 3>(1);
  const [declaredWeight, setDeclaredWeight] = useState<number>(220);
  const [isSubmitting, startTransition] = useTransition();

  // Clock Reset signal for PlatformTimerDesk
  const [clockResetSignal, setClockResetSignal] = useState<number>(0);

  // Fullscreen & Shortcuts Modal
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);

  // Official Credential Pass Modal state
  const [officialPass, setOfficialPass] = useState<RefereePassPayload | null>(null);
  const [isLoadingPass, setIsLoadingPass] = useState<boolean>(false);

  // AI Report Assistant Modal state
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState<boolean>(false);
  const [injectedAiText, setInjectedAiText] = useState<string | null>(null);
  const [activeQuickModal, setActiveQuickModal] = useState<
    "checklist" | "report" | "earnings" | "calendar" | null
  >(null);
  // Checklist and report belong to the assigned meet; ignore records of other meets.
  const assignment = initialWorkspace?.nextAssignment ?? null;
  const deskMeetId = assignment?.eventId ?? selectedMeetId;
  const deskMeetTitle = assignment?.title ?? meets.find((m) => m.id === deskMeetId)?.title;
  const savedChecklist =
    initialWorkspace?.checklist?.eventId === deskMeetId ? initialWorkspace.checklist : null;
  const savedReport =
    initialWorkspace?.sessionReport?.eventId === deskMeetId ? initialWorkspace.sessionReport : null;
  const [checklistDone, setChecklistDone] = useState(Boolean(savedChecklist?.certifiedAt));
  const [reportDone, setReportDone] = useState(Boolean(savedReport?.submittedAt));
  const workspaceRef = useRef<HTMLDivElement>(null);
  const commandRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);

  // Phone-only accordion state; everything is always visible from md up.
  const [openSections, setOpenSections] = useState({
    overview: false,
    session: false,
    plates: false,
    signals: false,
  });
  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  // Keep the active tab visible in the horizontally scrolling phone strip.
  useEffect(() => {
    const strip = tabStripRef.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!strip || !active) return;
    const offset = active.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollTo({ left: strip.scrollLeft + offset - 16, behavior: "smooth" });
  }, [activeTab]);

  useEffect(() => {
    if (!activeQuickModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isAiAssistantOpen) {
        setActiveQuickModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeQuickModal, isAiAssistantOpen]);

  const openTabAndScroll = useCallback((tab: DashboardTab) => {
    setActiveTab(tab);
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const handleMobileTabChange = (mTab: RefereeMobileNavTab) => {
    if (mTab === "overview") {
      setOpenSections((prev) => ({ ...prev, overview: true }));
      requestAnimationFrame(() => {
        commandRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else if (mTab === "platform") openTabAndScroll("platform");
    else if (mTab === "checklist") openTabAndScroll("checklist");
    else if (mTab === "report") openTabAndScroll("report");
    else if (mTab === "calendar") openTabAndScroll("calendar");
    else if (mTab === "earnings") openTabAndScroll("earnings");
  };

  const handleOpenOfficialPass = async () => {
    setIsLoadingPass(true);
    try {
      const res = await getRefereeCredentialPassAction();
      if (res.success && res.pass) {
        setOfficialPass(res.pass);
      }
    } catch (e) {
      console.error("Failed to load pass:", e);
    } finally {
      setIsLoadingPass(false);
    }
  };

  // Audit history of recent decisions
  const [recentDecisions, setRecentDecisions] = useState<RecentAttemptDecision[]>([]);

  // Session Statistics
  const [stats, setStats] = useState({
    totalJudged: 0,
    goodLifts: 0,
    noLifts: 0,
    overruled: 0,
  });

  const activeAthlete = results[activeResultIndex] as LiveScoringResultDto | undefined;
  const athleteName = activeAthlete ? activeAthlete.user?.name || "Unnamed lifter" : "No lifter selected";
  const weightClass = activeAthlete?.user?.profile?.weightClass || "—";

  // Fullscreen toggle handler
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
      }
    }
  };

  // Keyboard navigation for Prev/Next lifter and Shortcuts Help
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }
      if (results.length === 0 && e.key.startsWith("Arrow")) return;
      if (e.key === "ArrowLeft") {
        setActiveResultIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (e.key === "ArrowRight") {
        setActiveResultIndex((prev) => (prev + 1) % results.length);
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [results.length]);

  // ── Offline Referee Sync ──────────────────────────────────────────────────
  const onlineSubmitDecision = async (dec: QueuedDecision) => {
    const targetLiftField = (dec.liftField || `${discipline}${attemptNum}`) as LiftField;
    const targetWeight = dec.declaredWeight ?? declaredWeight;
    const result = await submitRefereeAttemptDecisionAction({
      resultId: dec.resultId,
      liftField: targetLiftField,
      declaredWeight: targetWeight,
      ref1: dec.ref1 ?? (dec.refereePosition === "LEFT" ? (dec.decision as RefereeColor) : "WHITE"),
      headRef:
        dec.headRef ?? (dec.refereePosition === "CENTER" ? (dec.decision as RefereeColor) : "WHITE"),
      ref3: dec.ref3 ?? (dec.refereePosition === "RIGHT" ? (dec.decision as RefereeColor) : "WHITE"),
    });
    return result;
  };
  const { isOnline, queueCount, queueDecision, forcSync, lastSyncAt, syncStatus } =
    useOfflineRefereeSync(onlineSubmitDecision);

  // ── SSE broadcast for timer events ──────────────────────────────────────
  const handleTimerEvent = useCallback(
    (timerEvent: "BAR_LOADED" | "TIMER_START" | "TIMER_PAUSE" | "TIMER_RESET", timerSeconds?: number) => {
      if (!selectedMeetId || !activeAthlete) return;
      broadcastPlatformStageAction({
        meetId: selectedMeetId,
        lifterName: athleteName,
        weightClass,
        discipline,
        attemptNum: attemptNum as 1 | 2 | 3,
        declaredWeight,
        timerEvent,
        timerSeconds,
      }).catch(() => {/* non-fatal */});
    },
    [selectedMeetId, activeAthlete, athleteName, weightClass, discipline, attemptNum, declaredWeight]
  );

  // When referee submits decision
  const handleDecisionSubmit = (
    ref1: RefereeColor,
    chiefRef: RefereeColor,
    ref3: RefereeColor,
    card: InfractionCard,
    reason: string
  ) => {
    if (!activeAthlete) return;
    const liftField = `${discipline}${attemptNum}` as LiftField;

    startTransition(async () => {
      // 1. Route once through offline-resilient submit handler (online submits directly, offline queues to SW)
      const whiteCount = [ref1, chiefRef, ref3].filter((l) => l === "WHITE").length;
      const overallDecision: "WHITE" | "RED" = whiteCount >= 2 ? "WHITE" : "RED";

      await queueDecision({
        resultId: activeAthlete.id,
        decision: overallDecision,
        refereePosition: "CENTER",
        liftField,
        declaredWeight,
        ref1,
        headRef: chiefRef,
        ref3,
        infractions: reason ? [reason] : [],
        timestamp: new Date().toISOString(),
        idempotencyKey:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${activeAthlete.id}:${liftField}:${Date.now()}`,
      });

      // Derive pass/fail from already-calculated whiteCount above
      const isGood = whiteCount >= 2;
      const recordedWeight = isGood ? declaredWeight : -declaredWeight;

      // 2. Play IPF match day audio signal (Good Lift chime or No Lift buzzer)
      if (isGood) {
        meetTimerAudio.playGoodLiftChime();
      } else {
        meetTimerAudio.playNoLiftBuzzer();
      }

      // 4. Update session statistics
      setStats((prev) => ({
        ...prev,
        totalJudged: prev.totalJudged + 1,
        goodLifts: prev.goodLifts + (isGood ? 1 : 0),
        noLifts: prev.noLifts + (isGood ? 0 : 1),
      }));

      // 5. Update local result record using true IPF best-lift rules
      setResults((prev) =>
        prev.map((r, idx) => {
          if (idx === activeResultIndex) {
            const updated = { ...r, [liftField]: recordedWeight };
            const bestSq = Math.max(0, updated.squat1 || 0, updated.squat2 || 0, updated.squat3 || 0);
            const bestBp = Math.max(0, updated.bench1 || 0, updated.bench2 || 0, updated.bench3 || 0);
            const bestDl = Math.max(0, updated.deadlift1 || 0, updated.deadlift2 || 0, updated.deadlift3 || 0);
            return {
              ...updated,
              bestSquat: bestSq > 0 ? bestSq : null,
              bestBench: bestBp > 0 ? bestBp : null,
              bestDeadlift: bestDl > 0 ? bestDl : null,
              total: (bestSq > 0 ? bestSq : 0) + (bestBp > 0 ? bestBp : 0) + (bestDl > 0 ? bestDl : 0),
            };
          }
          return r;
        })
      );

      // 6. Log to local recent decisions
      const newDecision: RecentAttemptDecision = {
        resultId: activeAthlete.id,
        athleteName,
        weightClass,
        discipline,
        attemptNum,
        liftField,
        recordedWeight,
        timestamp: "Just now",
      };

      setRecentDecisions((prev) => [newDecision, ...prev.slice(0, 9)]);

      // 7. Broadcast stage update so spectator arena refreshes immediately
      if (selectedMeetId) {
        broadcastPlatformStageAction({
          meetId: selectedMeetId,
          lifterName: athleteName,
          weightClass,
          discipline,
          attemptNum: attemptNum as 1 | 2 | 3,
          declaredWeight,
          refereeLights: {
            ref1,
            headRef: chiefRef,
            ref3,
            decisionText: isGood
              ? `${whiteCount}-${3 - whiteCount} GOOD LIFT`
              : `${whiteCount}-${3 - whiteCount} NO LIFT`,
            isGoodLift: isGood,
            whiteCount,
          },
        }).catch(() => {/* non-fatal */});
      }

      // 8. Auto-advance to next attempt or next athlete
      if (attemptNum < 3) {
        setAttemptNum((prev) => (prev + 1) as 1 | 2 | 3);
        setDeclaredWeight((prev) => prev + (isGood ? 7.5 : 2.5));
      } else {
        // Move to next discipline or next lifter
        if (discipline === "squat") {
          setDiscipline("bench");
          setAttemptNum(1);
          setDeclaredWeight(145);
        } else if (discipline === "bench") {
          setDiscipline("deadlift");
          setAttemptNum(1);
          setDeclaredWeight(240);
        } else {
          setActiveResultIndex((prev) => (prev + 1) % results.length);
          setDiscipline("squat");
          setAttemptNum(1);
          setDeclaredWeight(210);
        }
      }
    });
  };

  const pendingActions = getPendingRefereeActions(assignment, {
    checklist: checklistDone,
    report: reportDone,
  });
  const passRate = stats.totalJudged > 0 ? Math.round((stats.goodLifts / stats.totalJudged) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* ── OFFLINE SYNC STATUS BAR ── */}
      <OfflineSyncStatusBar
        isOnline={isOnline}
        queueCount={queueCount}
        syncStatus={syncStatus}
        lastSyncAt={lastSyncAt}
        onForceSync={forcSync}
      />

      {/* ── PHASE 1: CORE SAAS ACTION REQUIRED & NEXT MATCH CARD (10-SECOND RULE) ── */}
      <div ref={commandRef} className="scroll-mt-28">
        <MobileSection
          title="Match Overview"
          summary={
            assignment
              ? `${pendingActions.length} action${pendingActions.length === 1 ? "" : "s"} pending`
              : "No meet assigned"
          }
          open={openSections.overview}
          onToggle={() => toggleSection("overview")}
        >
        <NextMatchCommandCard
          assignment={assignment}
          pendingActions={pendingActions}
          checklistDone={checklistDone}
          reportDone={reportDone}
          onOpenChecklist={() => setActiveQuickModal("checklist")}
          onOpenReport={() => setActiveQuickModal("report")}
          onOpenCalendar={() => setActiveQuickModal("calendar")}
          onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
        />
        </MobileSection>
      </div>

      <MobileSection
        title="Session Stats & Credentials"
        summary={`${stats.totalJudged} judged today`}
        open={openSections.session}
        onToggle={() => toggleSection("session")}
      >
      <div className="space-y-6">
      {/* ── TOP HERO COMMAND BANNER ── */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r from-[#180803] via-[#0e0301] to-[#120402] p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
        <div className="absolute -right-16 -top-16 h-60 w-60 rounded-full bg-gym-primary/15 blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-gym-primary/40 bg-gym-primary/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gym-primary">
              <Shield className="h-3.5 w-3.5 fill-current" />
              <span>OFFICIAL TECHNICAL OFFICIAL COMMAND CENTER</span>
            </div>

            <h1 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-wider text-white">
              Technical Referee <span className="text-gym-primary">&amp; Jury Command</span>
            </h1>

            <p className="text-sm font-medium text-zinc-400 max-w-2xl leading-relaxed">
              Official 3-referee electronic switchboard, 60s/90s attempt countdown clock, calibrated plate loader, live match arena sync, and Technical Jury VAR appeal desk.
            </p>
          </div>

          {/* Quick Meet Status & Utility Badges */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-end gap-2 shrink-0">
            <div className="rounded-2xl border border-white/10 bg-black/60 p-4 text-right space-y-1 w-full sm:w-auto">
              <span className="text-[10px] font-bold uppercase text-zinc-500 block">
                Active Championship Meet
              </span>
              <span className="text-base font-bold text-white font-heading block">
                {meets.find((m) => m.id === selectedMeetId)?.title || "No meet selected"}
              </span>
              <div className="flex items-center justify-end gap-2 text-xs">
                {meets.find((m) => m.id === selectedMeetId)?.status === "ONGOING" && (
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Meet Live</span>
                  </span>
                )}
                <Link
                  href="/live"
                  target="_blank"
                  className="text-gym-primary hover:underline font-bold inline-flex items-center gap-0.5"
                >
                  <span>Open Live Arena</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>

            {/* Quick Action Buttons: Keyboard Shortcuts, Digital Pass & Fullscreen */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleOpenOfficialPass}
                disabled={isLoadingPass}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 text-xs font-bold text-purple-300 hover:text-white transition-colors cursor-pointer"
                title="View Official Technical Accreditation Pass"
              >
                <CreditCard className="h-3.5 w-3.5 text-purple-400" />
                <span>{isLoadingPass ? "Loading..." : "My Official Pass"}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsShortcutsOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <Keyboard className="h-3.5 w-3.5 text-gym-primary" />
                <span>Hotkeys [?]</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
                title="Toggle Fullscreen Arena Mode"
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                <span>{isFullscreen ? "Exit Full" : "Zen Arena"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── SESSION LIVE STATS TICKER ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/10">
          <div className="rounded-xl border border-white/5 bg-black/40 p-3">
            <span className="text-[10px] font-bold uppercase text-zinc-500 block">Total Judged Today</span>
            <span className="text-xl font-bold text-white font-heading font-mono">{stats.totalJudged} Attempts</span>
          </div>
          <div className="rounded-xl border border-white/5 bg-black/40 p-3">
            <span className="text-[10px] font-bold uppercase text-emerald-500/80 block">Good Lifts (White)</span>
            <span className="text-xl font-bold text-emerald-400 font-heading font-mono">
              {stats.goodLifts} <span className="text-xs opacity-70">({passRate}%)</span>
            </span>
          </div>
          <div className="rounded-xl border border-white/5 bg-black/40 p-3">
            <span className="text-[10px] font-bold uppercase text-red-500/80 block">No Lifts (Red)</span>
            <span className="text-xl font-bold text-red-400 font-heading font-mono">
              {stats.noLifts} <span className="text-xs opacity-70">({stats.totalJudged > 0 ? 100 - passRate : 0}%)</span>
            </span>
          </div>
          <div className="rounded-xl border border-white/5 bg-black/40 p-3">
            <span className="text-[10px] font-bold uppercase text-amber-500/80 block">Jury Overruled</span>
            <span className="text-xl font-bold text-amber-400 font-heading font-mono">{stats.overruled} Reviews</span>
          </div>
        </div>
      </div>

      {/* ── CREDENTIAL STATUS WIDGET ── */}
      <RefereeCredentialWidget
        refereeName={userName}
        credentialCode={initialWorkspace?.profile?.licenseNumber}
        category={initialWorkspace?.profile?.category}
      />
      </div>
      </MobileSection>

      {/* ── MODULAR FUNCTION TABS BAR ── */}
      <div
        ref={workspaceRef}
        className="scroll-mt-28 p-1.5 rounded-2xl border border-white/10 bg-black/60 backdrop-blur-md"
      >
      <div
        ref={tabStripRef}
        className="scroll-fade-x flex items-center gap-2 overflow-x-auto md:flex-wrap"
      >
        {[
          { id: "platform", label: "Platform Console", icon: Play, count: undefined },
          { id: "checklist", label: "Pre-Match Inspection", icon: CheckSquare, count: undefined },
          { id: "report", label: "Session Report", icon: FileText, count: undefined },
          { id: "calendar", label: "Availability Roster", icon: CalendarIcon, count: undefined },
          { id: "earnings", label: "Honorarium & Ledger", icon: CreditCard, count: undefined },
          { id: "jury", label: "Jury VAR Desk", icon: Shield, count: recentDecisions.length },
          { id: "weighin", label: "Weigh-In & Gear", icon: Scale, count: undefined },
          { id: "flights", label: "Flight Manager", icon: Layers, count: undefined },
          { id: "rules", label: "IPF Rulebook", icon: BookOpen, count: undefined },
          { id: "conduct", label: "Conduct & Sanctions", icon: ShieldAlert, count: undefined },
          { id: "stats", label: "Session Scorecard", icon: BarChart3, count: undefined },
        ].map(({ id, label, icon: Icon, count }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as DashboardTab)}
              aria-current={isActive ? "true" : undefined}
              className={`flex shrink-0 items-center whitespace-nowrap gap-2 px-4 py-2.5 rounded-xl font-heading text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-gym-primary to-gym-red text-white shadow-lg shadow-gym-primary/30 scale-[1.02]"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              {count !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px] font-mono">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      </div>

      {/* ── TAB 1: LIVE PLATFORM MATCH DAY CONSOLE ── */}
      {activeTab === "platform" && (
        <div className="space-y-6">
          {/* Active Flight Queue Strip */}
          <AthleteQueueStrip
            results={results}
            activeResultIndex={activeResultIndex}
            onSelectAthlete={(idx) => setActiveResultIndex(idx)}
            discipline={discipline}
            attemptNum={attemptNum}
          />

          {/* Platform Setup Controls: Discipline, Attempt, and Declared Weight */}
          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 shadow-xl">
            <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-4">
              {/* Lifter Selection */}
              <div className="flex items-center gap-3 md:w-full xl:w-auto">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 shrink-0">
                  Current Lifter:
                </span>
                <select
                  value={activeResultIndex}
                  onChange={(e) => setActiveResultIndex(parseInt(e.target.value, 10))}
                  className="min-w-0 max-w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-gym-primary cursor-pointer"
                >
                  {results.length === 0 && <option value={0}>No lifters enrolled</option>}
                  {results.map((r, i) => (
                    <option key={r.id} value={i}>
                      {r.user?.name || `Competitor ${i + 1}`} ({r.user?.profile?.weightClass || "83 KG"})
                    </option>
                  ))}
                </select>
              </div>

              {/* Discipline Selector */}
              <div className="flex flex-wrap items-center gap-1.5 bg-black/60 p-1 rounded-xl border border-white/10">
                {(["squat", "bench", "deadlift"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiscipline(d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      discipline === d
                        ? "bg-gym-primary text-white shadow"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              {/* Attempt Selector */}
              <div className="flex flex-wrap items-center gap-1.5 bg-black/60 p-1 rounded-xl border border-white/10">
                {([1, 2, 3] as const).map((att) => (
                  <button
                    key={att}
                    type="button"
                    onClick={() => setAttemptNum(att)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      attemptNum === att
                        ? "bg-gym-primary text-white shadow"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Attempt {att}
                  </button>
                ))}
              </div>

              {/* Declared Weight */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-zinc-400 uppercase">Declared Bar:</span>
                <input
                  type="number"
                  step="2.5"
                  value={declaredWeight}
                  onChange={(e) => setDeclaredWeight(parseFloat(e.target.value) || 200)}
                  className="w-24 bg-black/60 border border-white/15 rounded-xl px-2.5 py-1.5 text-center font-heading font-bold text-sm text-white focus:outline-none focus:border-gym-primary font-mono"
                />
                <span className="text-xs font-black text-gym-primary">KG</span>
              </div>
            </div>
          </div>

          {/* Grid: 60s Attempt Timer & Visual Calibrated Barbell Plate Loader */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PlatformTimerDesk
              athleteName={athleteName}
              discipline={discipline}
              attemptNumber={attemptNum}
              declaredWeight={declaredWeight}
              onTimeExpired={() => {}}
              externalResetSignal={clockResetSignal}
              onTimerEvent={handleTimerEvent}
            />

            <MobileSection
              title="Plate Loader"
              summary={`${declaredWeight} kg on the bar`}
              open={openSections.plates}
              onToggle={() => toggleSection("plates")}
            >
              <BarbellPlateVisualizer
                declaredWeight={declaredWeight}
                onWeightChange={(newWeight) => setDeclaredWeight(newWeight)}
              />
            </MobileSection>
          </div>

          {/* Chief Referee Official Verbal & Visual Hand Signals Console */}
          {activeAthlete ? (
          <>
          <MobileSection
            title="Chief Referee Signals"
            summary="Voice commands & hand signals"
            open={openSections.signals}
            onToggle={() => toggleSection("signals")}
          >
            <RefereeVisualSignalConsole
              discipline={discipline}
              lifterName={athleteName}
              declaredWeight={declaredWeight}
              onResetClock={() => setClockResetSignal((prev) => prev + 1)}
            />
          </MobileSection>

          {/* ── 3-REFEREE JURY SWITCHBOARD ── */}
          <RefereeJurySwitchboard
            athleteName={athleteName}
            weightClass={weightClass}
            discipline={discipline}
            attemptNumber={attemptNum}
            declaredWeight={declaredWeight}
            onDecisionSubmit={handleDecisionSubmit}
            isSubmitting={isSubmitting}
            onToggleShortcutsModal={() => setIsShortcutsOpen(true)}
          />
          </>
          ) : (
            <NoLiftersNotice />
          )}
        </div>
      )}

      {/* ── TAB: PRE-MATCH PLATFORM SAFETY CHECKLIST ── */}
      {activeTab === "checklist" && (
        <div className="space-y-6">
          <PreMatchChecklistDesk
            eventId={deskMeetId}
            defaultInspectorName={userName}
            initialChecklist={savedChecklist}
            onCertify={() => {
              setChecklistDone(true);
              openTabAndScroll("platform");
            }}
          />
        </div>
      )}

      {/* ── TAB: TECHNICAL SESSION REPORT BUILDER ── */}
      {activeTab === "report" && (
        <div className="space-y-6">
          <MatchReportBuilder
            eventId={deskMeetId}
            initialReport={savedReport}
            defaultTitle={deskMeetTitle}
            defaultPlatform={assignment?.platformName}
            sessionStats={stats}
            injectedAiText={injectedAiText}
            onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
            onSubmitSuccess={() =>
              setReportDone(true)
            }
          />
        </div>
      )}

      {/* ── TAB: REFEREE AVAILABILITY ROSTER ── */}
      {activeTab === "calendar" && (
        <div className="space-y-6">
          <RefereeAvailabilityCalendar
                initialDays={initialWorkspace?.availabilityDays}
                initialMonth={initialWorkspace?.availabilityMonth}
              />
        </div>
      )}

      {/* ── TAB: HONORARIUM & PAYOUT LEDGER ── */}
      {activeTab === "earnings" && (
        <div className="space-y-6">
          <RefereeEarningsLedger
            refereeName={userName}
            initialEntries={initialWorkspace?.honorariumEntries}
          />
        </div>
      )}

      {/* ── TAB 2: TECHNICAL JURY VAR DESK ── */}
      {activeTab === "jury" && (
        <div className="space-y-6">
          <JuryReviewVarDesk
            recentDecisions={recentDecisions}
            onOverruleSuccess={() => {
              setStats((prev) => ({ ...prev, overruled: prev.overruled + 1 }));
            }}
          />
        </div>
      )}

      {/* ── TAB 3: WEIGH-IN & GEAR INSPECTION DESK ── */}
      {activeTab === "weighin" && (
        <div className="space-y-6">
          {activeAthlete ? (
            <PreMeetWeighInDesk
              key={activeAthlete.id}
              athlete={activeAthlete}
              onUpdateBodyweight={(newBw) => {
                setResults((prev) =>
                  prev.map((r, idx) => (idx === activeResultIndex ? { ...r, bodyweight: newBw } : r))
                );
              }}
            />
          ) : (
            <NoLiftersNotice />
          )}
        </div>
      )}

      {/* ── TAB 4: IPF TECHNICAL RULEBOOK INFRACTION MATRIX ── */}
      {activeTab === "rules" && (
        <div className="space-y-6">
          <RefereeRulebookQuickMatrix />
        </div>
      )}

      {/* ── TAB 5: REFEREE CODE OF CONDUCT & DISCIPLINARY SANCTIONS ── */}
      {activeTab === "conduct" && (
        <div className="space-y-6">
          <RefereeConductDesk
            currentAthleteName={activeAthlete ? athleteName : ""}
            refereeName={userName}
          />
        </div>
      )}

      {/* ── TAB 6: REFEREE SESSION SCORECARD & ANALYTICS ── */}
      {/* ── TAB: FLIGHT MANAGER ── */}
      {activeTab === "flights" && (
        <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-[#160c08] via-[#0d0705] to-[#070302] p-6 shadow-2xl">
          <FlightManagerPanel
            eventId={selectedMeetId}
            initialData={{
              eventId: selectedMeetId,
              eventTitle: meets.find((m) => m.id === selectedMeetId)?.title || "Championship Meet",
              flights: [],
              totalLifters: results.length,
              totalFlights: 0,
              isLotAssigned: false,
            }}
          />
        </div>
      )}

      {activeTab === "stats" && (
        <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-[#160c08] via-[#0d0705] to-[#070302] p-6 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h3 className="font-heading text-lg font-bold uppercase tracking-wider text-white">
                Official Referee Session Audit &amp; Scorecard
              </h3>
              <p className="text-xs text-zinc-400">
                Summary of all adjudicated platform attempts under Chief Referee {userName}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
            >
              Print Official Scoresheet
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
              <span className="text-[10px] font-bold uppercase text-emerald-400 block">White Light Accuracy</span>
              <div className="text-3xl font-bold text-white font-heading font-mono mt-1">
                {stats.goodLifts} / {stats.totalJudged}
              </div>
              <p className="text-xs text-emerald-300/70 mt-1">
                {passRate}% of competitor attempts passed IPF technical criteria.
              </p>
            </div>

            <div className="rounded-2xl border border-red-500/30 bg-red-950/20 p-4">
              <span className="text-[10px] font-bold uppercase text-red-400 block">Red Light Infractions</span>
              <div className="text-3xl font-bold text-white font-heading font-mono mt-1">
                {stats.noLifts} Disqualifications
              </div>
              <p className="text-xs text-red-300/70 mt-1">
                Attempts given no lift in this session.
              </p>
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-4">
              <span className="text-[10px] font-bold uppercase text-amber-400 block">Jury Interventions</span>
              <div className="text-3xl font-bold text-white font-heading font-mono mt-1">
                {stats.overruled} VAR Appeals
              </div>
              <p className="text-xs text-amber-300/70 mt-1">
                Decisions overruled by the jury in this session.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── KEYBOARD SHORTCUTS MODAL ── */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* ── OFFICIAL DIGITAL PASS MODAL ── */}
      {officialPass && (
        <RefereeCredentialPassModal
          pass={officialPass}
          isOpen={!!officialPass}
          onClose={() => setOfficialPass(null)}
        />
      )}

      {/* ── INSTANT ACTION POPUP MODAL (CHECKLIST / REPORT / LEDGER / CALENDAR) ── */}
      {activeQuickModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveQuickModal(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl max-h-[85vh] overflow-y-auto rounded-3xl border border-white/15 bg-[#0a0402] p-3 sm:p-5 shadow-[0_0_60px_rgba(0,0,0,0.85)]"
          >
            <div className="sticky top-0 z-10 mb-3 flex items-center justify-between rounded-2xl border border-white/10 bg-[#120704]/95 px-4 py-2.5 backdrop-blur-md">
              <span className="text-xs font-black uppercase tracking-widest text-gym-primary">
                {activeQuickModal === "checklist"
                  ? "Pre-Match Platform Safety Inspection"
                  : activeQuickModal === "report"
                  ? "Technical Match & Session Report"
                  : activeQuickModal === "earnings"
                  ? "Honorarium & Payout Ledger"
                  : "Official Availability Roster"}
              </span>
              <button
                type="button"
                onClick={() => setActiveQuickModal(null)}
                aria-label="Close popup"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>

            {activeQuickModal === "checklist" && (
              <PreMatchChecklistDesk
                eventId={deskMeetId}
                defaultInspectorName={userName}
                initialChecklist={savedChecklist}
                onCertify={() => {
                  setChecklistDone(true);
                  setActiveQuickModal(null);
                  setActiveTab("platform");
                }}
              />
            )}

            {activeQuickModal === "report" && (
              <MatchReportBuilder
                eventId={deskMeetId}
                initialReport={savedReport}
                defaultTitle={deskMeetTitle}
                defaultPlatform={assignment?.platformName}
                sessionStats={stats}
                injectedAiText={injectedAiText}
                onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
                onSubmitSuccess={() =>
                  setReportDone(true)
                }
              />
            )}

            {activeQuickModal === "earnings" && (
              <RefereeEarningsLedger
                refereeName={userName}
                initialEntries={initialWorkspace?.honorariumEntries}
              />
            )}

            {activeQuickModal === "calendar" && (
              <RefereeAvailabilityCalendar
                initialDays={initialWorkspace?.availabilityDays}
                initialMonth={initialWorkspace?.availabilityMonth}
              />
            )}
          </div>
        </div>
      )}

      {/* ── AI TECHNICAL REPORT ASSISTANT MODAL ── */}
      <AiReportAssistantModal
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        onApplyText={(formattedText) => {
          setInjectedAiText(formattedText);
          if (activeQuickModal !== "report" && activeTab !== "report") {
            setActiveQuickModal("report");
          }
        }}
      />

      {/* ── MOBILE-FIRST BOTTOM NAVIGATION ── */}
      <RefereeMobileBottomNav
        activeTab={
          activeTab === "checklist"
            ? "checklist"
            : activeTab === "report"
            ? "report"
            : activeTab === "calendar"
            ? "calendar"
            : activeTab === "earnings"
            ? "earnings"
            : "platform"
        }
        onChangeTab={handleMobileTabChange}
        urgentCount={pendingActions.filter((a) => a.id === "checklist").length}
      />
    </div>
  );
}
