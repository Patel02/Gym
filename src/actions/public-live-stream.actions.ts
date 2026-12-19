"use server";

import { pickCurrentMeet } from "@/lib/meet-dates";
import { readSiteContent } from "@/lib/site-content";
import { ensureEventsSeeded, type LiveScoringMeetDto, type LiveScoringResultDto } from "@/actions/scoring.actions";
import { calculateIpfGl } from "@/lib/calculations";
import { prisma } from "@/lib/prisma";
import { unstable_cache } from "next/cache";

export interface PublicLifterStageState {
  resultId: string;
  athleteId: string;
  name: string;
  email: null;
  weightClass: string;
  gender: string;
  division: string;
  equipment: string;
  bodyweight: number;
  currentDiscipline: "squat" | "bench" | "deadlift";
  attemptNumber: 1 | 2 | 3;
  declaredWeight: number;
  bestSquat: number | null;
  bestBench: number | null;
  bestDeadlift: number | null;
  total: number | null;
  ipfGlPoints: number | null;
  rank: number;
}

export interface PublicRefereeLightsState {
  ref1: "WHITE" | "RED";
  headRef: "WHITE" | "RED";
  ref3: "WHITE" | "RED";
  decisionText: string;
  isGoodLift: boolean;
  whiteCount: number;
}

export type PublicLiveScoringResultDto = Omit<
  LiveScoringResultDto,
  "phoneNumber" | "coachPhone" | "coachName" | "user"
> & {
  /** Placing within gender + weight class (IPF medals). null = no valid total yet. */
  classPlace?: number | null;
  user: {
    name: string | null;
    image: string | null;
    profile: {
      weightClass: string;
      gender: string;
    } | null;
  };
};

export interface PublicLiveArenaData {
  meets: LiveScoringMeetDto[];
  selectedMeetId: string;
  currentMeet: {
    id: string;
    title: string;
    city: string;
    location: string;
    dates: string;
    status: string;
  } | null;
  activeLifter: PublicLifterStageState | null;
  refereeLights: PublicRefereeLightsState;
  results: PublicLiveScoringResultDto[];
  /** Not tracked: there is no reliable viewer count on serverless. */
  spectatorCount: number | null;
  lastUpdatedIso: string;
}

// ---------------------------------------------------------------------------
// Internal cached fetcher — invalidated by revalidateTag("leaderboard", "max") or
// revalidateTag("live-arena", "max") which scoring.actions calls after every update.
// ---------------------------------------------------------------------------
const fetchLiveArenaEvents = unstable_cache(
  async (): Promise<LiveScoringMeetDto[]> => {
    await ensureEventsSeeded();
    const events = await prisma.event.findMany({
      orderBy: { date: "desc" },
      include: {
        _count: {
          select: { results: true },
        },
      },
    });

    // Default selection first: the meet closest to today that has results.
    const current = events.length ? pickCurrentMeet(events) : null;
    const ordered = current ? [current, ...events.filter((e) => e.id !== current.id)] : events;
    return ordered.map((ev) => ({
      id: ev.id,
      title: ev.title,
      dates: ev.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      city: ev.location,
      status: ev.status,
      liftersCount: ev._count.results,
    }));
  },
  ["live-arena-events"],
  { tags: ["events", "leaderboard", "live-arena"], revalidate: 20 }
);

const fetchLiveArenaDb = unstable_cache(
  async (selectedMeetId: string) => {
    const results = await prisma.result.findMany({
      where: { eventId: selectedMeetId },
      include: {
        user: {
          select: {
            name: true,
            image: true,
            profile: {
              select: {
                weightClass: true,
                gender: true,
              },
            },
          },
        },
      },
      orderBy: [{ total: "desc" }, { ipfGlPoints: "desc" }],
    });

    const registrations = await prisma.meetRegistration.findMany({
      where: { eventId: selectedMeetId },
      select: {
        userId: true,
        bodyweight: true,
        division: true,
        equipment: true,
      },
    });

    // The real "on platform" lifter is whoever was judged most recently.
    const lastDecision = results.length
      ? await prisma.auditLog.findFirst({
          where: { action: "REFEREE_ATTEMPT_DECISION", entityId: { in: results.map((r) => r.id) } },
          orderBy: { timestamp: "desc" },
          select: { entityId: true, details: true },
        })
      : null;

    return { results, registrations, lastDecision };
  },
  ["live-arena-db"],
  { tags: ["leaderboard", "live-arena"], revalidate: 8 }
);

export async function getPublicLiveArenaDataAction(
  requestedEventId?: string
): Promise<{
  success: boolean;
  data?: PublicLiveArenaData;
  error?: string;
}> {
  try {
    // 1. Fetch cached championship events
    const meets = await fetchLiveArenaEvents();

    if (meets.length === 0) {
      return {
        success: true,
        data: {
          meets: [],
          selectedMeetId: "",
          currentMeet: null,
          activeLifter: null,
          refereeLights: {
            ref1: "WHITE",
            headRef: "WHITE",
            ref3: "WHITE",
            decisionText: "READY ON PLATFORM",
            isGoodLift: true,
            whiteCount: 3,
          },
          results: [],
          spectatorCount: null,
          lastUpdatedIso: new Date().toISOString(),
        },
      };
    }

    const selectedMeetId =
      requestedEventId && meets.some((m) => m.id === requestedEventId)
        ? requestedEventId
        : meets[0].id;

    const currentMeet = meets.find((m) => m.id === selectedMeetId) || meets[0];

    // 2. Fetch cached results & registrations for selected meet
    const { results: rawResults, registrations, lastDecision } = await fetchLiveArenaDb(selectedMeetId);

    const bwMap = new Map<string, number>();
    const regMap = new Map<string, (typeof registrations)[number]>();
    registrations.forEach((r) => {
      if (r.bodyweight) bwMap.set(r.userId, r.bodyweight);
      regMap.set(r.userId, r);
    });

    // Use the stored, officially scored values (same IPF rules as the scoring
    // console). Never recompute here, or screens disagree with the result sheet.
    const unsorted: PublicLiveScoringResultDto[] = rawResults.map((r, idx) => {
      const bw = bwMap.get(r.userId) || 0;
      const currentTotal = r.total ?? 0;
      const computedGl = r.ipfGlPoints ?? 0;

      return {
        id: r.id,
        userId: r.userId,
        eventId: r.eventId,
        version: r.version,
        bodyweight: bw,
        squat1: r.squat1,
        squat2: r.squat2,
        squat3: r.squat3,
        bestSquat: r.bestSquat,
        bench1: r.bench1,
        bench2: r.bench2,
        bench3: r.bench3,
        bestBench: r.bestBench,
        deadlift1: r.deadlift1,
        deadlift2: r.deadlift2,
        deadlift3: r.deadlift3,
        bestDeadlift: r.bestDeadlift,
        total: currentTotal,
        ipfGlPoints: computedGl,
        rank: idx + 1,
        classPlace: null,
        user: {
          name: r.user.name,
          image: r.user.image,
          profile: r.user.profile
            ? {
                weightClass: r.user.profile.weightClass,
                gender: r.user.profile.gender,
              }
            : null,
        },
      };
    });

    // Overall order: lifters with a full total by GL points (IPF best lifter),
    // then everyone else by running subtotal.
    const hasFull = (r: PublicLiveScoringResultDto) => (r.ipfGlPoints ?? 0) > 0;
    const results = [...unsorted].sort((a, b) => {
      if (hasFull(a) !== hasFull(b)) return hasFull(a) ? -1 : 1;
      return (b.ipfGlPoints ?? 0) - (a.ipfGlPoints ?? 0) || (b.total ?? 0) - (a.total ?? 0);
    });
    results.forEach((r, i) => (r.rank = i + 1));

    // IPF medals: per gender + weight class, by total; ties go to the lighter lifter.
    const groups = new Map<string, PublicLiveScoringResultDto[]>();
    for (const r of results.filter(hasFull)) {
      const key = `${r.user.profile?.gender}|${r.user.profile?.weightClass}`;
      groups.set(key, [...(groups.get(key) || []), r]);
    }
    for (const group of groups.values()) {
      group
        .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || (a.bodyweight ?? 0) - (b.bodyweight ?? 0))
        .forEach((r, i) => (r.classPlace = i + 1));
    }

    // 3. Determine Active Lifter on Platform
    let activeLifter: PublicLifterStageState | null = null;
    let refereeLights: PublicRefereeLightsState = {
      ref1: "WHITE",
      headRef: "WHITE",
      ref3: "WHITE",
      decisionText: "3-0 UNANIMOUS GOOD LIFT",
      isGoodLift: true,
      whiteCount: 3,
    };

    const lastJudged = lastDecision ? results.find((r) => r.id === lastDecision.entityId) : undefined;
    if (lastJudged && lastDecision) {
      let d: Record<string, any> = {};
      try {
        d = JSON.parse(lastDecision.details || "{}");
      } catch {
        d = {};
      }
      const field = String(d.field || "squat1");
      const currentDiscipline = (field.replace(/[123]$/, "") || "squat") as "squat" | "bench" | "deadlift";
      const attemptNumber = (Number(field.slice(-1)) || 1) as 1 | 2 | 3;
      const whiteCount = Number(d.whiteLights ?? (d.decision === "GOOD LIFT" ? 3 : 0));
      const isGoodLift = d.decision === "GOOD LIFT";
      const light = (v: unknown, fallback: boolean): "WHITE" | "RED" =>
        v === "WHITE" || v === "RED" ? v : fallback ? "WHITE" : "RED";
      refereeLights = {
        // Older log entries only stored the count; fill lights left to right.
        ref1: light(d.ref1, whiteCount >= 1),
        headRef: light(d.headRef, whiteCount >= 2),
        ref3: light(d.ref3, whiteCount >= 3),
        decisionText: `${whiteCount}-${3 - whiteCount} ${whiteCount === 3 || whiteCount === 0 ? "UNANIMOUS" : "MAJORITY"} ${isGoodLift ? "GOOD LIFT" : "NO LIFT"}`,
        isGoodLift,
        whiteCount,
      };
      const reg = regMap.get(lastJudged.userId);
      activeLifter = {
        resultId: lastJudged.id,
        athleteId: lastJudged.userId,
        name: lastJudged.user.name || "Lifter",
        email: null,
        weightClass: lastJudged.user.profile?.weightClass || "",
        gender: lastJudged.user.profile?.gender || "MALE",
        division: reg?.division || "OPEN",
        equipment: reg?.equipment || "RAW",
        bodyweight: lastJudged.bodyweight || 0,
        currentDiscipline,
        attemptNumber,
        declaredWeight: Math.abs(Number(d.declared) || 0),
        bestSquat: lastJudged.bestSquat,
        bestBench: lastJudged.bestBench,
        bestDeadlift: lastJudged.bestDeadlift,
        total: lastJudged.total,
        ipfGlPoints: lastJudged.ipfGlPoints,
        rank: lastJudged.rank || 1,
      };
    }

    const spectatorCount = null;

    return {
      success: true,
      data: {
        meets,
        selectedMeetId,
        currentMeet: {
          id: currentMeet.id,
          title: currentMeet.title,
          city: currentMeet.city,
          location: currentMeet.city,
          dates: currentMeet.dates,
          status: currentMeet.status,
        },
        activeLifter,
        refereeLights,
        results,
        spectatorCount,
        lastUpdatedIso: new Date().toISOString(),
      },
    };
  } catch (err: unknown) {
    // Never show invented lifters or results on the public live screen.
    console.error("Public live arena: database query failed:", err instanceof Error ? err.message : err);
    return { success: false, error: "Live results are temporarily unavailable. Please refresh in a moment." };
  }
}

