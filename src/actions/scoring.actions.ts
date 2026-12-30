"use server";

import { errorMessage } from "@/lib/utils";
import { pickCurrentMeet } from "@/lib/meet-dates";
import { readSiteContent } from "@/lib/site-content";
import { auth } from "@/auth";
import { requireUserRole, isMeetOfficial } from "@/lib/authz";
import {
  calculateDots,
  calculateWilks,
  calculateTotal,
  getBestAttempt,
  officialGlPoints,
  isBombedOut,
} from "@/lib/calculations";
import { prisma } from "@/lib/prisma";
import { broadcastLiveArenaUpdate } from "@/lib/live-stream-hub";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";

const liftFields = [
  "squat1",
  "squat2",
  "squat3",
  "bench1",
  "bench2",
  "bench3",
  "deadlift1",
  "deadlift2",
  "deadlift3",
] as const;

export type LiftField = (typeof liftFields)[number];

export interface ScoreUpdateData {
  resultId: string;
  liftField: LiftField;
  weight: number;
  currentVersion: number;
}

export interface LiveScoringMeetDto {
  id: string;
  title: string;
  dates: string;
  city: string;
  status: string;
  liftersCount: number;
}

export interface LiveScoringResultDto {
  id: string;
  userId: string;
  eventId: string;
  version: number;
  bodyweight: number | null;
  squat1: number | null;
  squat2: number | null;
  squat3: number | null;
  bestSquat: number | null;
  bench1: number | null;
  bench2: number | null;
  bench3: number | null;
  bestBench: number | null;
  deadlift1: number | null;
  deadlift2: number | null;
  deadlift3: number | null;
  bestDeadlift: number | null;
  total: number | null;
  ipfGlPoints: number | null;
  rank: number | null;
  phoneNumber?: string | null;
  coachPhone?: string | null;
  coachName?: string | null;
  /** Declared opening attempts from the entry / weigh-in (not judged lifts). */
  openers?: { squat: number | null; bench: number | null; deadlift: number | null };
  user: {
    name: string | null;
    email: string | null;
    image: string | null;
    phone?: string | null;
    profile: {
      weightClass: string;
      gender: string;
      phoneNumber?: string | null;
      coachPhone?: string | null;
      coachName?: string | null;
    } | null;
  };
}

/**
 * Kept for older callers. Meets are created by admins (Events manager), which
 * writes the real date, fee and deadlines. Copying CMS cards into the Event
 * table invented dates and fees, so this no longer writes anything.
 */
export async function ensureEventsSeeded(): Promise<void> {
  return;
}

export async function getLiveScoringMeetsAction(): Promise<{
  success: boolean;
  meets?: LiveScoringMeetDto[];
  error?: string;
}> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (
      role !== "ADMIN" &&
      role !== "SUPER_ADMIN" &&
      role !== "REFEREE" &&
      role !== "MEET_DIRECTOR"
    ) {
      return { success: false, error: "Unauthorized access." };
    }

    await ensureEventsSeeded();

    const events = await prisma.event.findMany({
      orderBy: { date: "desc" },
      include: {
        _count: {
          select: { results: true },
        },
      },
    });

    const meets: LiveScoringMeetDto[] = events.map((ev) => ({
      id: ev.id,
      title: ev.title,
      dates: ev.date.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      city: ev.location,
      status: ev.status,
      liftersCount: ev._count.results,
    }));

    return { success: true, meets };
  } catch (err: unknown) {
    console.error("Failed to load meets for scoring:", err);
    return { success: false, error: errorMessage(err) || "Failed to load meets." };
  }
}

export async function getMeetScoringResultsAction(
  eventId: string
): Promise<{
  success: boolean;
  results?: LiveScoringResultDto[];
  error?: string;
}> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (
      role !== "ADMIN" &&
      role !== "SUPER_ADMIN" &&
      role !== "REFEREE" &&
      role !== "MEET_DIRECTOR"
    ) {
      return { success: false, error: "Unauthorized access." };
    }

    const records = await prisma.result.findMany({
      where: { eventId },
      include: {
        user: {
          select: {
            name: true,
            email: true,
            image: true,
            phone: true,
            profile: {
              select: {
                weightClass: true,
                gender: true,
                phoneNumber: true,
                coachPhone: true,
                coachName: true,
              },
            },
          },
        },
      },
      orderBy: [{ total: "desc" }, { ipfGlPoints: "desc" }, { user: { name: "asc" } }],
    });

    // Get bodyweight and contact phones from MeetRegistration if available
    const registrations = await prisma.meetRegistration.findMany({
      where: { eventId },
      select: { userId: true, bodyweight: true, contactPhone: true, coachPhone: true, paymentRef: true },
    });
    const bwMap = new Map(registrations.map((r) => [r.userId, r.bodyweight]));
    const openerMap = new Map(
      registrations.map((r) => {
        let m: Record<string, unknown> = {};
        try {
          m = r.paymentRef?.startsWith("{") ? JSON.parse(r.paymentRef) : {};
        } catch {
          m = {};
        }
        const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);
        return [r.userId, { squat: num(m.squatOpener), bench: num(m.benchOpener), deadlift: num(m.deadliftOpener) }];
      }),
    );
    const regMap = new Map(registrations.map((r) => [r.userId, r]));

    const results: LiveScoringResultDto[] = records.map((r, idx) => {
      const reg = regMap.get(r.userId);
      const lifterPhone = reg?.contactPhone || r.user.profile?.phoneNumber || r.user.phone || null;
      const coachPhone = reg?.coachPhone || r.user.profile?.coachPhone || null;
      const coachName = r.user.profile?.coachName || null;

      return {
        id: r.id,
        userId: r.userId,
        eventId: r.eventId,
        version: r.version,
        bodyweight: bwMap.get(r.userId) ?? null,
        phoneNumber: lifterPhone,
        coachPhone,
        coachName,
        openers: openerMap.get(r.userId) ?? { squat: null, bench: null, deadlift: null },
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
        total: r.total,
        ipfGlPoints: r.ipfGlPoints,
        rank: idx + 1,
        user: r.user,
      };
    });

    return { success: true, results };
  } catch (err: unknown) {
    console.error("Failed to load meet results:", err);
    return { success: false, error: errorMessage(err) || "Failed to load scoring results." };
  }
}

export async function enrollLifterToMeetAction(data: {
  eventId: string;
  userId: string;
  bodyweight?: number;
}): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (!isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized access." };
    }

    const athlete = await prisma.user.findUnique({
      where: { id: data.userId },
      include: { profile: true },
    });

    if (!athlete) {
      return { success: false, error: "Athlete not found." };
    }

    const event = await prisma.event.findUnique({
      where: { id: data.eventId },
    });

    if (!event) {
      return { success: false, error: "Championship meet not found." };
    }

    // Only a real scale reading is stored; without one the weigh-in stays pending.
    const weighedBodyweight = data.bodyweight;
    if (
      weighedBodyweight !== undefined &&
      (!Number.isFinite(weighedBodyweight) || weighedBodyweight < 25 || weighedBodyweight > 300)
    ) {
      return { success: false, error: "Bodyweight must be between 25 and 300 kg. Check the scale reading." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.meetRegistration.upsert({
        where: {
          userId_eventId: {
            userId: data.userId,
            eventId: data.eventId,
          },
        },
        update: {
          status: "APPROVED",
          ...(weighedBodyweight !== undefined ? { bodyweight: weighedBodyweight } : {}),
        },
        create: {
          userId: data.userId,
          eventId: data.eventId,
          status: "APPROVED",
          division: "OPEN",
          equipment: "RAW",
          bodyweight: weighedBodyweight ?? null,
        },
      });

      await tx.result.upsert({
        where: {
          userId_eventId: {
            userId: data.userId,
            eventId: data.eventId,
          },
        },
        update: {},
        create: {
          userId: data.userId,
          eventId: data.eventId,
          version: 1,
          squat1: null,
          squat2: null,
          squat3: null,
          bench1: null,
          bench2: null,
          bench3: null,
          deadlift1: null,
          deadlift2: null,
          deadlift3: null,
          total: 0,
          ipfGlPoints: 0,
        },
      });
    });

    revalidatePath("/admin/live-scoring");
    return {
      success: true,
      message: `${athlete.name || athlete.email} has been enrolled to the live platform.`,
    };
  } catch (err: unknown) {
    console.error("Failed to enroll athlete:", err);
    return { success: false, error: errorMessage(err) || "Failed to enroll athlete to platform." };
  }
}

export async function autoEnrollActiveLiftersAction(
  eventId: string
): Promise<{ success: boolean; error?: string; message?: string; enrolledCount?: number }> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (!isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized access." };
    }

    // Only lifters who registered for THIS meet and were approved get a
    // scoring row. Staff accounts are never enrolled, and bodyweight is
    // never invented: it comes from the weigh-in.
    const approved = await prisma.meetRegistration.findMany({
      where: {
        eventId,
        status: "APPROVED",
        user: { role: "MEMBER", isActive: true },
      },
      select: { userId: true },
    });

    if (approved.length === 0) {
      return {
        success: false,
        error: "No approved registrations for this meet yet. Approve entries first.",
      };
    }

    let count = 0;
    for (const athlete of approved.map((r) => ({ id: r.userId }))) {
      await prisma.result.upsert({
        where: {
          userId_eventId: {
            userId: athlete.id,
            eventId,
          },
        },
        update: {},
        create: {
          userId: athlete.id,
          eventId,
          version: 1,
          squat1: null,
          squat2: null,
          squat3: null,
          bench1: null,
          bench2: null,
          bench3: null,
          deadlift1: null,
          deadlift2: null,
          deadlift3: null,
          total: 0,
          ipfGlPoints: 0,
        },
      });

      count++;
    }

    revalidatePath("/admin/live-scoring");
    return {
      success: true,
      message: `Enrolled ${count} lifters to this championship meet platform.`,
      enrolledCount: count,
    };
  } catch (err: unknown) {
    console.error("Auto enroll failed:", err);
    return { success: false, error: errorMessage(err) || "Failed to auto-enroll lifters." };
  }
}

export async function submitRefereeAttemptDecisionAction(data: {
  resultId: string;
  liftField: LiftField;
  declaredWeight: number;
  ref1: "WHITE" | "RED";
  headRef: "WHITE" | "RED";
  ref3: "WHITE" | "RED";
}): Promise<{
  success: boolean;
  error?: string;
  isGoodLift?: boolean;
  recordedWeight?: number;
  bestSquat?: number;
  bestBench?: number;
  bestDeadlift?: number;
  total?: number;
  ipfGlPoints?: number;
}> {
  try {
    const session = await auth();
    const adminId = session?.user?.id;
    const role = session?.user?.role;
    if (!adminId || (role !== "ADMIN" && role !== "REFEREE" && role !== "SUPER_ADMIN")) {
      return { success: false, error: "Unauthorized access." };
    }

    // Count white lights
    const whiteCount = [data.ref1, data.headRef, data.ref3].filter((l) => l === "WHITE").length;
    const isGoodLift = whiteCount >= 2;

    // Per IPF rules: Good lift = positive weight, No lift = negative weight
    const absWeight = Math.abs(data.declaredWeight);
    const recordedWeight = isGoodLift ? absWeight : -absWeight;

    if (!liftFields.includes(data.liftField)) {
      return { success: false, error: "Unknown attempt." };
    }
    const absWeightCheck = Math.abs(Number(data.declaredWeight));
    // IPF: bar weights go in 2.5 kg steps; record attempts may use 0.5 kg.
    if (!Number.isFinite(absWeightCheck) || absWeightCheck < 20 || absWeightCheck > 600 || Math.round(absWeightCheck * 2) !== absWeightCheck * 2) {
      return { success: false, error: "Declared weight must be 20–600 kg in 0.5 kg steps." };
    }

    const currentResult = await prisma.result.findUnique({
      where: { id: data.resultId },
      include: { user: { include: { profile: true } } },
    });

    if (!currentResult || !currentResult.user.profile) {
      return { success: false, error: "Result record or athlete profile not found." };
    }

    // IPF attempt order: attempt N needs attempt N-1 judged, and the bar can
    // never go down within a discipline (a missed weight may be repeated).
    const discipline = data.liftField.replace(/[123]$/, "") as "squat" | "bench" | "deadlift";
    const attemptNo = Number(data.liftField.slice(-1));
    if (attemptNo > 1) {
      const previous = currentResult[`${discipline}${attemptNo - 1}` as LiftField];
      if (previous === null || previous === undefined) {
        return { success: false, error: `Attempt ${attemptNo - 1} must be judged first.` };
      }
      if (absWeight < Math.abs(previous)) {
        return {
          success: false,
          error: `Attempt ${attemptNo} can't be lighter than attempt ${attemptNo - 1} (${Math.abs(previous)} kg).`,
        };
      }
    }

    const attempts = {
      squat1: currentResult.squat1,
      squat2: currentResult.squat2,
      squat3: currentResult.squat3,
      bench1: currentResult.bench1,
      bench2: currentResult.bench2,
      bench3: currentResult.bench3,
      deadlift1: currentResult.deadlift1,
      deadlift2: currentResult.deadlift2,
      deadlift3: currentResult.deadlift3,
      [data.liftField]: recordedWeight,
    };

    const bestSquat = getBestAttempt(attempts.squat1, attempts.squat2, attempts.squat3);
    const bestBench = getBestAttempt(attempts.bench1, attempts.bench2, attempts.bench3);
    const bestDeadlift = getBestAttempt(attempts.deadlift1, attempts.deadlift2, attempts.deadlift3);
    // IPF: a bomb-out (three misses in one discipline) means no total.
    const total = isBombedOut(attempts) ? 0 : calculateTotal(bestSquat, bestBench, bestDeadlift);

    const registration = await prisma.meetRegistration.findUnique({
      where: {
        userId_eventId: {
          userId: currentResult.userId,
          eventId: currentResult.eventId,
        },
      },
      select: { bodyweight: true, equipment: true },
    });

    // IPF: no total (and no points) unless every discipline has a good lift.
    const ipfGlPoints = officialGlPoints({
      bestSquat, bestBench, bestDeadlift, total, bodyweight: registration?.bodyweight,
      gender: currentResult.user.profile.gender, equipment: registration?.equipment,
    });

    await prisma.result.update({
      where: { id: data.resultId },
      data: {
        [data.liftField]: recordedWeight,
        bestSquat,
        bestBench,
        bestDeadlift,
        total,
        ipfGlPoints,
        version: { increment: 1 },
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          adminId,
          action: "REFEREE_ATTEMPT_DECISION",
          entityType: "RESULT",
          entityId: data.resultId,
          details: JSON.stringify({
            lifterName: currentResult.user.name,
            field: data.liftField,
            declared: data.declaredWeight,
            decision: isGoodLift ? "GOOD LIFT" : "NO LIFT",
            whiteLights: whiteCount,
            recordedWeight,
            total,
            ipfGlPoints,
          }),
        },
      });
    } catch (auditErr) {
      console.warn("Audit log error:", auditErr);
    }

    // 🔴 SSE Real-Time Broadcast — push to all jumbotron & referee screens
    try {
      broadcastLiveArenaUpdate(
        "referee_decision",
        {
          resultId: data.resultId,
          lifterName: currentResult.user.name,
          liftField: data.liftField,
          declaredWeight: data.declaredWeight,
          isGoodLift,
          recordedWeight,
          ref1: data.ref1,
          headRef: data.headRef,
          ref3: data.ref3,
          bestSquat,
          bestBench,
          bestDeadlift,
          total,
          ipfGlPoints,
        },
        currentResult.eventId
      );
    } catch (broadcastErr) {
      console.warn("[SSE] Broadcast error (non-fatal):", broadcastErr);
    }

    revalidateTag("leaderboard", "max");
    revalidateTag("home-live-championship", "max");
    revalidateTag("live-arena", "max");
    revalidatePath("/");
    revalidatePath("/live");
    revalidatePath("/admin/live-scoring");
    revalidatePath("/championships");
    revalidatePath("/dashboard");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      isGoodLift,
      recordedWeight,
      bestSquat,
      bestBench,
      bestDeadlift,
      total,
      ipfGlPoints,
    };
  } catch (err: unknown) {
    console.error("Referee decision error:", err);
    return { success: false, error: errorMessage(err) || "Failed to record attempt." };
  }
}

export async function removeLifterFromMeetScoringAction(
  resultId: string
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (
      role !== "ADMIN" &&
      role !== "SUPER_ADMIN" &&
      role !== "REFEREE" &&
      role !== "MEET_DIRECTOR"
    ) {
      return { success: false, error: "Unauthorized access." };
    }

    const result = await prisma.result.findUnique({
      where: { id: resultId },
      include: { user: { select: { name: true, email: true } } },
    });

    if (!result) {
      return { success: false, error: "Scoring record not found." };
    }

    await prisma.result.delete({
      where: { id: resultId },
    });

    revalidatePath("/admin/live-scoring");
    return {
      success: true,
      message: `Removed ${result.user.name || result.user.email} from active scoring.`,
    };
  } catch (err: unknown) {
    console.error("Failed to remove lifter:", err);
    return { success: false, error: errorMessage(err) || "Failed to remove lifter." };
  }
}

export async function updateLiftScore(data: ScoreUpdateData) {
  try {
    const session = await auth();
    const adminId = session?.user?.id;
    const role = session?.user?.role;

    if (!adminId || !isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized. Admin/Referee access required." };
    }

    const currentResult = await prisma.result.findUnique({
      where: { id: data.resultId },
      include: { user: { include: { profile: true } } },
    });

    if (!currentResult || !currentResult.user.profile) {
      return { success: false, error: "Result or athlete profile not found." };
    }

    const attempts = {
      squat1: currentResult.squat1,
      squat2: currentResult.squat2,
      squat3: currentResult.squat3,
      bench1: currentResult.bench1,
      bench2: currentResult.bench2,
      bench3: currentResult.bench3,
      deadlift1: currentResult.deadlift1,
      deadlift2: currentResult.deadlift2,
      deadlift3: currentResult.deadlift3,
      [data.liftField]: data.weight,
    };

    const bestSquat = getBestAttempt(attempts.squat1, attempts.squat2, attempts.squat3);
    const bestBench = getBestAttempt(attempts.bench1, attempts.bench2, attempts.bench3);
    const bestDeadlift = getBestAttempt(attempts.deadlift1, attempts.deadlift2, attempts.deadlift3);
    // IPF: a bomb-out (three misses in one discipline) means no total.
    const total = isBombedOut(attempts) ? 0 : calculateTotal(bestSquat, bestBench, bestDeadlift);

    const registration = await prisma.meetRegistration.findUnique({
      where: {
        userId_eventId: {
          userId: currentResult.userId,
          eventId: currentResult.eventId,
        },
      },
      select: { bodyweight: true, equipment: true },
    });

    const ipfGlPoints = registration?.bodyweight
      ? officialGlPoints({
          bestSquat, bestBench, bestDeadlift, total, bodyweight: registration.bodyweight,
          gender: currentResult.user.profile.gender, equipment: registration.equipment,
        })
      : 0;

    await prisma.result.update({
      where: { id: data.resultId },
      data: {
        [data.liftField]: data.weight,
        bestSquat,
        bestBench,
        bestDeadlift,
        total,
        ipfGlPoints,
        version: { increment: 1 },
      },
    });

    // 🔴 SSE Real-Time Broadcast — push score update to all connected screens
    try {
      broadcastLiveArenaUpdate(
        "score_update",
        {
          resultId: data.resultId,
          liftField: data.liftField,
          weight: data.weight,
          bestSquat,
          bestBench,
          bestDeadlift,
          total,
          ipfGlPoints,
        },
        currentResult.eventId
      );
    } catch (broadcastErr) {
      console.warn("[SSE] Score broadcast error (non-fatal):", broadcastErr);
    }

    revalidateTag("leaderboard", "max");
    revalidateTag("home-live-championship", "max");
    revalidateTag("live-arena", "max");
    revalidatePath("/");
    revalidatePath("/live");
    revalidatePath("/admin/live-scoring");
    revalidatePath("/championships");
    revalidatePath("/dashboard");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      newVersion: currentResult.version + 1,
      bestSquat,
      bestBench,
      bestDeadlift,
      total,
      ipfGlPoints,
    };
  } catch (error: unknown) {
    console.error("Score update failed:", error);
    return { success: false, error: errorMessage(error) || "Database error during score update." };
  }
}

export async function getAvailableAthletesForEnrollAction(eventId: string): Promise<{
  success: boolean;
  athletes?: Array<{ id: string; name: string | null; email: string | null; weightClass?: string; gender?: string }>;
  error?: string;
}> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (!isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized access." };
    }

    // Get all userIds already in this event's results
    const existingResults = await prisma.result.findMany({
      where: { eventId },
      select: { userId: true },
    });
    const enrolledUserIds = new Set(existingResults.map((r) => r.userId));

    const users = await prisma.user.findMany({
      where: {
        role: { in: ["MEMBER", "ADMIN"] },
        id: { notIn: Array.from(enrolledUserIds) },
      },
      include: { profile: true },
      orderBy: { name: "asc" },
      take: 50,
    });

    const athletes = users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      weightClass: u.profile?.weightClass,
      gender: u.profile?.gender,
    }));

    return { success: true, athletes };
  } catch (err: unknown) {
    console.error("Failed to load available athletes:", err);
    return { success: false, error: errorMessage(err) || "Failed to load athletes." };
  }
}

export async function submitJuryOverruleAction(data: {
  resultId: string;
  liftField: LiftField;
  overruleTo: "GOOD_LIFT" | "NO_LIFT";
  reason: string;
}): Promise<{
  success: boolean;
  error?: string;
  recordedWeight?: number;
  bestSquat?: number;
  bestBench?: number;
  bestDeadlift?: number;
  total?: number;
  ipfGlPoints?: number;
}> {
  try {
    const session = await auth();
    const role = session?.user?.role;
    if (role !== "ADMIN" && role !== "REFEREE" && role !== "MEET_DIRECTOR") {
      return { success: false, error: "Unauthorized access: Technical Jury authorization required." };
    }

    const currentResult = await prisma.result.findUnique({
      where: { id: data.resultId },
      include: { user: { include: { profile: true } } },
    });

    if (!currentResult || !currentResult.user.profile) {
      return { success: false, error: "Result record or athlete profile not found." };
    }

    const currentVal = currentResult[data.liftField];
    if (currentVal === null || currentVal === undefined) {
      return { success: false, error: "Cannot overrule an attempt that has not been declared yet." };
    }

    const absWeight = Math.abs(currentVal);
    const recordedWeight = data.overruleTo === "GOOD_LIFT" ? absWeight : -absWeight;

    const attempts = {
      squat1: currentResult.squat1,
      squat2: currentResult.squat2,
      squat3: currentResult.squat3,
      bench1: currentResult.bench1,
      bench2: currentResult.bench2,
      bench3: currentResult.bench3,
      deadlift1: currentResult.deadlift1,
      deadlift2: currentResult.deadlift2,
      deadlift3: currentResult.deadlift3,
      [data.liftField]: recordedWeight,
    };

    const bestSquat = getBestAttempt(attempts.squat1, attempts.squat2, attempts.squat3);
    const bestBench = getBestAttempt(attempts.bench1, attempts.bench2, attempts.bench3);
    const bestDeadlift = getBestAttempt(attempts.deadlift1, attempts.deadlift2, attempts.deadlift3);
    // IPF: a bomb-out (three misses in one discipline) means no total.
    const total = isBombedOut(attempts) ? 0 : calculateTotal(bestSquat, bestBench, bestDeadlift);

    const registration = await prisma.meetRegistration.findUnique({
      where: {
        userId_eventId: {
          userId: currentResult.userId,
          eventId: currentResult.eventId,
        },
      },
      select: { bodyweight: true, equipment: true },
    });

    const bodyweight = registration?.bodyweight;
    const gender = currentResult.user.profile.gender;
    const ipfGlPoints = officialGlPoints({
      bestSquat, bestBench, bestDeadlift, total, bodyweight, gender, equipment: registration?.equipment,
    });

    await prisma.result.update({
      where: { id: data.resultId },
      data: {
        [data.liftField]: recordedWeight,
        bestSquat: bestSquat !== null ? bestSquat : null,
        bestBench: bestBench !== null ? bestBench : null,
        bestDeadlift: bestDeadlift !== null ? bestDeadlift : null,
        total,
        ipfGlPoints,
        version: { increment: 1 },
      },
    });

    revalidatePath("/live");
    revalidatePath("/leaderboard");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      recordedWeight,
      bestSquat: bestSquat || 0,
      bestBench: bestBench || 0,
      bestDeadlift: bestDeadlift || 0,
      total,
      ipfGlPoints,
    };
  } catch (err: unknown) {
    console.error("Jury overrule failed:", err);
    return { success: false, error: errorMessage(err) || "Failed to process Jury overrule." };
  }
}

// ── REFEREE PRE-MEET WEIGH-IN & COMPLIANCE CERTIFICATION ───────────────────────
export async function certifyAthleteWeighInAction(data: {
  userId: string;
  eventId: string;
  bodyweight: number;
  lotNumber: number;
  squatRack?: string;
  benchRack?: string;
  safetyPin?: string;
  gearSummary?: string;
}): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const session = await auth();
    const adminId = session?.user?.id;
    const role = session?.user?.role;
    if (!adminId || !isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized. Admin or Referee credentials required." };
    }

    if (!data.bodyweight || data.bodyweight <= 0) {
      return { success: false, error: "Invalid bodyweight." };
    }

    // 1. Update or create MeetRegistration
    const reg = await prisma.meetRegistration.upsert({
      where: {
        userId_eventId: {
          userId: data.userId,
          eventId: data.eventId,
        },
      },
      update: {
        bodyweight: data.bodyweight,
        lotNumber: data.lotNumber || 1,
        status: "APPROVED",
      },
      create: {
        userId: data.userId,
        eventId: data.eventId,
        bodyweight: data.bodyweight,
        lotNumber: data.lotNumber || 1,
        status: "APPROVED",
      },
      include: { user: { include: { profile: true } } },
    });

    // 2. Also update Result if exists and recalculate GL points
    const result = await prisma.result.findFirst({
      where: { userId: data.userId, eventId: data.eventId },
    });

    if (result && reg.user.profile?.gender) {
      const gl = officialGlPoints({
        bestSquat: result.bestSquat ?? 0, bestBench: result.bestBench ?? 0, bestDeadlift: result.bestDeadlift ?? 0,
        total: result.total ?? 0, bodyweight: data.bodyweight, gender: reg.user.profile.gender, equipment: reg.equipment,
      });
      await prisma.result.update({
        where: { id: result.id },
        data: {
          ipfGlPoints: gl,
        },
      });
    }

    // 3. Audit log
    await prisma.auditLog.create({
      data: {
        adminId,
        action: "REFEREE_WEIGH_IN_CERTIFIED",
        entityType: "MEET_REGISTRATION",
        entityId: reg.id,
        details: JSON.stringify({
          bodyweight: data.bodyweight,
          lotNumber: data.lotNumber,
          squatRack: data.squatRack,
          benchRack: data.benchRack,
          safetyPin: data.safetyPin,
          gearSummary: data.gearSummary,
        }),
      },
    });

    revalidatePath("/referee/dashboard");
    revalidatePath("/live");
    revalidatePath("/championships");

    return {
      success: true,
      message: `Weigh-in certified at ${data.bodyweight.toFixed(2)} KG for ${reg.user.name || "Competitor"}.`,
    };
  } catch (err: unknown) {
    console.error("Weigh-in certification failed:", err);
    return { success: false, error: errorMessage(err) || "Failed to certify weigh-in." };
  }
}

// ── REFEREE CODE OF CONDUCT & DISQUALIFICATION ACTION ─────────────────────────
export async function issueRefereeConductWarningAction(data: {
  athleteName: string;
  type: "YELLOW_WARNING" | "RED_DISQUALIFICATION";
  reason: string;
  ruleCode?: string;
}): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const session = await auth();
    const adminId = session?.user?.id;
    const role = session?.user?.role;
    if (!adminId || !isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized. Admin or Referee credentials required." };
    }

    await prisma.auditLog.create({
      data: {
        adminId,
        action: data.type === "RED_DISQUALIFICATION" ? "REFEREE_DISQUALIFICATION" : "REFEREE_CONDUCT_WARNING",
        entityType: "CODE_OF_CONDUCT",
        entityId: data.athleteName,
        details: JSON.stringify({
          sanction: data.type,
          athleteName: data.athleteName,
          reason: data.reason,
          ruleCode: data.ruleCode || "IPF Section 13",
          issuedBy: session?.user?.name || "Official Referee",
          timestamp: new Date().toISOString(),
        }),
      },
    });

    revalidatePath("/referee/dashboard");
    revalidatePath("/live");

    return {
      success: true,
      message: `${data.type === "RED_DISQUALIFICATION" ? "🟥 RED CARD: Immediate Disqualification" : "🟨 YELLOW CARD: Official Warning"} issued to ${data.athleteName}.`,
    };
  } catch (err: unknown) {
    console.error("Conduct warning failed:", err);
    return { success: false, error: errorMessage(err) || "Failed to issue conduct sanction." };
  }
}

// ── REFEREE LOADER ERROR CORRECTION ACTION (IPF RULE 8.4) ──────────────────────
export async function reportLoaderWeightMismatchAction(data: {
  declaredWeight: number;
  loadedWeight: number;
  lifterName: string;
}): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const session = await auth();
    const adminId = session?.user?.id;
    const role = session?.user?.role;
    if (!adminId || !isMeetOfficial(role)) {
      return { success: false, error: "Unauthorized." };
    }

    await prisma.auditLog.create({
      data: {
        adminId,
        action: "LOADER_ERROR_CORRECTION",
        entityType: "PLATFORM_LOAD",
        entityId: data.lifterName,
        details: JSON.stringify({
          lifterName: data.lifterName,
          declaredWeight: data.declaredWeight,
          loadedWeight: data.loadedWeight,
          incident: "Weight on bar differed from declared weight. Referee halted platform attempt and reset 60s clock per IPF Rule 8.4.",
          timestamp: new Date().toISOString(),
        }),
      },
    });

    return {
      success: true,
      message: `Loader error recorded: ${data.loadedWeight}kg found instead of ${data.declaredWeight}kg. 60s clock reset.`,
    };
  } catch (err: unknown) {
    console.error("Loader error report failed:", err);
    return { success: false, error: errorMessage(err) || "Failed to report loader error." };
  }
}

// ── OPENLIFTER COMPATIBLE: UPDATE ATTEMPT SCORE ACTION ─────────────────────────
export async function updateAttemptScore(data: {
  resultId: string;
  attemptType: LiftField;
  weight: number;
}) {
  try {
    const session = await auth();
    const adminId = session?.user?.id;
    const role = session?.user?.role;
    if (!adminId || (role !== "ADMIN" && role !== "REFEREE" && role !== "MEET_DIRECTOR")) {
      return { success: false, error: "Unauthorized. Admin/Referee credentials required." };
    }

    const currentResult = await prisma.result.findUnique({
      where: { id: data.resultId },
      include: {
        user: { include: { profile: true } },
        event: true,
      },
    });

    if (!currentResult || !currentResult.user.profile) {
      return { success: false, error: "Result record or athlete profile not found." };
    }

    const attempts = {
      squat1: data.attemptType === "squat1" ? data.weight : currentResult.squat1,
      squat2: data.attemptType === "squat2" ? data.weight : currentResult.squat2,
      squat3: data.attemptType === "squat3" ? data.weight : currentResult.squat3,
      bench1: data.attemptType === "bench1" ? data.weight : currentResult.bench1,
      bench2: data.attemptType === "bench2" ? data.weight : currentResult.bench2,
      bench3: data.attemptType === "bench3" ? data.weight : currentResult.bench3,
      deadlift1: data.attemptType === "deadlift1" ? data.weight : currentResult.deadlift1,
      deadlift2: data.attemptType === "deadlift2" ? data.weight : currentResult.deadlift2,
      deadlift3: data.attemptType === "deadlift3" ? data.weight : currentResult.deadlift3,
    };

    const bestSquat = getBestAttempt(attempts.squat1, attempts.squat2, attempts.squat3);
    const bestBench = getBestAttempt(attempts.bench1, attempts.bench2, attempts.bench3);
    const bestDeadlift = getBestAttempt(attempts.deadlift1, attempts.deadlift2, attempts.deadlift3);
    // IPF: a bomb-out (three misses in one discipline) means no total.
    const total = isBombedOut(attempts) ? 0 : calculateTotal(bestSquat, bestBench, bestDeadlift);

    const registration = await prisma.meetRegistration.findFirst({
      where: { userId: currentResult.userId, eventId: currentResult.eventId },
    });

    const bodyweight = registration?.bodyweight;
    const sex = (currentResult.user.profile.gender as "MALE" | "FEMALE") || "MALE";
    const equipment = registration?.equipment || "RAW";

    const ipfGlPoints = officialGlPoints({ bestSquat, bestBench, bestDeadlift, total, bodyweight, gender: sex, equipment });

    await prisma.result.update({
      where: { id: data.resultId },
      data: {
        [data.attemptType]: data.weight,
        bestSquat: bestSquat > 0 ? bestSquat : null,
        bestBench: bestBench > 0 ? bestBench : null,
        bestDeadlift: bestDeadlift > 0 ? bestDeadlift : null,
        total: total > 0 ? total : null,
        ipfGlPoints: ipfGlPoints > 0 ? ipfGlPoints : null,
        version: { increment: 1 },
      },
    });

    revalidateTag("leaderboard", "max");
    revalidateTag("home-live-championship", "max");
    revalidatePath("/");
    revalidatePath("/live");
    revalidatePath("/championships");
    revalidatePath("/admin/live-scoring");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      total,
      ipfGlPoints,
      bestSquat,
      bestBench,
      bestDeadlift,
    };
  } catch (err: unknown) {
    console.error("Score update error:", err);
    return { success: false, error: errorMessage(err) || "Failed to update attempt score." };
  }
}

// ── HOMEPAGE LIVE CHAMPIONSHIP DATA ACTION ─────────────────────────────────────
export interface HomeLiveStandingDto {
  id: string;
  rank: number;
  athleteName: string;
  avatarUrl: string | null;
  gender: "MALE" | "FEMALE";
  weightClass: string;
  division: string;
  /** null until the lifter has weighed in */
  bodyweight: number | null;
  squat1: number | null;
  squat2: number | null;
  squat3: number | null;
  bestSquat: number | null;
  bench1: number | null;
  bench2: number | null;
  bench3: number | null;
  bestBench: number | null;
  deadlift1: number | null;
  deadlift2: number | null;
  deadlift3: number | null;
  bestDeadlift: number | null;
  total: number;
  ipfGlPoints: number;
  dotsPoints: number;
  wilksPoints: number;
}

async function queryHomeLiveChampionshipData(selectedEventId?: string) {
    await ensureEventsSeeded();

    const meets = await prisma.event.findMany({
      orderBy: { date: "desc" },
      include: {
        _count: {
          select: { results: true },
        },
      },
    });

    if (meets.length === 0) {
      return { success: false, error: "No championship meets found." };
    }

    const activeMeet =
      (selectedEventId ? meets.find((m) => m.id === selectedEventId) : null) ||
      meets.find((m) => m.status === "ONGOING") ||
      pickCurrentMeet(meets);

    // Check if meet has results
    const resultsCount = await prisma.result.count({
      where: { eventId: activeMeet.id },
    });

    // Read-only: a public page never enrolls lifters or writes results.
    void resultsCount;

    // Fetch meet results
    const rawResults = await prisma.result.findMany({
      where: { eventId: activeMeet.id },
      include: {
        user: {
          select: {
            name: true,
            email: true,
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
      take: 25,
    });

    const registrations = await prisma.meetRegistration.findMany({
      where: { eventId: activeMeet.id },
      select: { userId: true, bodyweight: true, division: true, equipment: true },
    });

    const regMap = new Map<string, { bw: number | null; division: string; equipment: string }>();
    registrations.forEach((r) => {
      regMap.set(r.userId, {
        bw: r.bodyweight,
        division: r.division || "OPEN",
        equipment: r.equipment || "RAW",
      });
    });

    const topLifters: HomeLiveStandingDto[] = rawResults.map((r, idx) => {
      const reg = regMap.get(r.userId);
      const bw = reg?.bw || null;
      const gender = (r.user.profile?.gender as "MALE" | "FEMALE") || "MALE";
      // Stored values are scored under IPF rules (no total without a good
      // lift in every discipline); never recompute a different number here.
      const total = r.total || 0;
      const gl = r.ipfGlPoints || 0;
      const dots = gl > 0 && bw ? calculateDots(bw, total, gender) : 0;
      const wilks = gl > 0 && bw ? calculateWilks(bw, total, gender) : 0;

      return {
        id: r.id,
        rank: idx + 1,
        athleteName: r.user.name || "Competitor Lifter",
        avatarUrl: r.user.image,
        gender,
        weightClass: r.user.profile?.weightClass || "—",
        division: reg?.division || "OPEN",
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
        total,
        ipfGlPoints: gl,
        dotsPoints: dots,
        wilksPoints: wilks,
      };
    });

    // Best Male & Best Female lifters by GL points
    const males = topLifters.filter((l) => l.gender === "MALE");
    const females = topLifters.filter((l) => l.gender === "FEMALE");
    const pickBest = (list: HomeLiveStandingDto[]) => {
      const valid = list.filter((l) => l.ipfGlPoints > 0);
      return valid.length > 0 ? valid.reduce((prev, curr) => (curr.ipfGlPoints > prev.ipfGlPoints ? curr : prev)) : null;
    };
    const bestMaleLifter = pickBest(males);
    const bestFemaleLifter = pickBest(females);

    // Rank by GL among lifters with a valid total, then everyone else by subtotal.
    topLifters.sort((a, b) => {
      const af = a.ipfGlPoints > 0, bf = b.ipfGlPoints > 0;
      if (af !== bf) return af ? -1 : 1;
      return b.ipfGlPoints - a.ipfGlPoints || b.total - a.total;
    });
    topLifters.forEach((l, i) => (l.rank = i + 1));

    const highestGl = topLifters.length > 0 ? Math.max(...topLifters.map((l) => l.ipfGlPoints)) : 0;
    const highestTot = topLifters.length > 0 ? Math.max(...topLifters.map((l) => l.total)) : 0;

    return {
      success: true,
      data: {
        activeMeet: {
          id: activeMeet.id,
          title: activeMeet.title,
          location: activeMeet.location,
          dates: activeMeet.date.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
          status: activeMeet.status,
          platformStatus: activeMeet.status === "COMPLETED" ? "FINAL" : "LIVE",
        },
        topLifters,
        bestMaleLifter,
        bestFemaleLifter,
        stats: {
          totalLifters: topLifters.length,
          highestGlPoints: highestGl,
          highestTotal: highestTot,
          completedAttempts: rawResults.reduce(
            (n, r) =>
              n +
              [r.squat1, r.squat2, r.squat3, r.bench1, r.bench2, r.bench3, r.deadlift1, r.deadlift2, r.deadlift3].filter(
                (v) => v !== null && v !== undefined,
              ).length,
            0,
          ),
        },
        lastUpdated: new Date().toISOString(),
      },
    };
}

const getCachedHomeLiveChampionshipData =
  typeof unstable_cache === "function"
    ? unstable_cache(
        (selectedEventId?: string) => queryHomeLiveChampionshipData(selectedEventId),
        ["home-live-championship"],
        { revalidate: 20, tags: ["home-live-championship"] }
      )
    : queryHomeLiveChampionshipData;

export async function getHomeLiveChampionshipDataAction(selectedEventId?: string) {
  try {
    return await getCachedHomeLiveChampionshipData(selectedEventId);
  } catch (err: unknown) {
    console.warn("Home live championship: database unreachable or query failed, using offline fallback.", errorMessage(err) || err);
    try {
      // Read through the CMS store (database first) so admin edits show everywhere.
      const parsed = await readSiteContent<{
        events?: Array<{
          id: string;
          title: string;
          city?: string;
          venue?: string;
          dates?: string;
          status?: string;
        }>;
        announcements?: unknown[];
      }>("events", { events: [], announcements: [] });
      const fallbackEvent = parsed.events?.[0];
      if (fallbackEvent) {
        return {
          success: true,
          data: {
            activeMeet: {
              id: fallbackEvent.id,
              title: fallbackEvent.title,
              location: `${fallbackEvent.city || "Gujarat"}, ${fallbackEvent.venue || "Indoor Arena"}`,
              dates: fallbackEvent.dates || "Season 2026",
              status: fallbackEvent.status || "UPCOMING",
              platformStatus: "READY",
            },
            topLifters: [],
            bestMaleLifter: null,
            bestFemaleLifter: null,
            stats: {
              totalLifters: 0,
              highestGlPoints: 0,
              highestTotal: 0,
              completedAttempts: 0,
            },
            lastUpdated: new Date().toISOString(),
          },
        };
      }
    } catch {
      // Fallback read error ignored
    }
    return { success: false, error: errorMessage(err) || "Failed to fetch live championship data." };
  }
}

export interface BroadcastStagePayload {
  meetId: string;
  lifterName?: string;
  weightClass?: string;
  discipline?: "squat" | "bench" | "deadlift";
  attemptNum?: 1 | 2 | 3;
  declaredWeight?: number;
  timerEvent?: "BAR_LOADED" | "TIMER_START" | "TIMER_PAUSE" | "TIMER_RESET";
  timerSeconds?: number;
  refereeLights?: {
    ref1: "WHITE" | "RED";
    headRef: "WHITE" | "RED";
    ref3: "WHITE" | "RED";
    decisionText?: string;
    isGoodLift?: boolean;
    whiteCount?: number;
  };
}

export async function broadcastPlatformStageAction(
  payload: BroadcastStagePayload
): Promise<{ success: boolean; error?: string }> {
  try {
    // Only meet officials may drive the public live arena / jumbotron.
    const official = await requireUserRole("ADMIN", "SUPER_ADMIN", "REFEREE", "MEET_DIRECTOR");
    if (!official) {
      return { success: false, error: "Unauthorized access." };
    }
    if (!payload || typeof payload.meetId !== "string" || !payload.meetId) {
      return { success: false, error: "A meet ID is required." };
    }
    const meetExists = await prisma.event.count({ where: { id: payload.meetId } });
    if (!meetExists) {
      return { success: false, error: "Meet not found." };
    }

    broadcastLiveArenaUpdate("stage_update", payload, payload.meetId);
    return { success: true };
  } catch (err: unknown) {
    console.warn("Failed to broadcast stage update:", err);
    return { success: false, error: errorMessage(err) || "Failed to broadcast stage update." };
  }
}