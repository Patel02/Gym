import { NextRequest, NextResponse } from "next/server";
import type { OfficialRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUserRole } from "@/lib/authz";
import {
  calculateIpfGl,
  calculateTotal,
  getBestAttempt,
  officialGlPoints,
  isBombedOut,
} from "@/lib/calculations";
import { broadcastLiveArenaUpdate } from "@/lib/live-stream-hub";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

export const dynamic = "force-dynamic";

const LIFT_FIELDS = [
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

const DecisionSchema = z
  .object({
    resultId: z.string().min(1).max(64),
    decision: z.enum(["WHITE", "RED"]),
    refereePosition: z.enum(["LEFT", "CENTER", "RIGHT"]),
    liftField: z.enum(LIFT_FIELDS).optional(),
    declaredWeight: z.number().finite().positive().max(600).optional(),
    ref1: z.enum(["WHITE", "RED"]).optional(),
    headRef: z.enum(["WHITE", "RED"]).optional(),
    ref3: z.enum(["WHITE", "RED"]).optional(),
    infractions: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
    timestamp: z.union([z.string().datetime({ offset: true }), z.number().finite()]).optional(),
    idempotencyKey: z.string().min(1).max(128).optional(),
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/referee/decision
// Called by the Service Worker's background sync when replaying offline decisions,
// or directly by the online referee submission flow.
// ─────────────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const user = await requireUserRole("ADMIN", "SUPER_ADMIN", "REFEREE", "MEET_DIRECTOR");
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }

    const parsed = DecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid referee decision.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      resultId,
      decision,
      refereePosition,
      liftField,
      declaredWeight,
      ref1,
      headRef,
      ref3,
      infractions,
      timestamp,
      idempotencyKey,
    } = parsed.data;

    if (idempotencyKey) {
      const duplicateReceipt = await prisma.auditLog.findFirst({
        where: {
          entityType: "REFEREE_DECISION_RECEIPT",
          entityId: idempotencyKey,
        },
        select: { id: true },
      });
      if (duplicateReceipt) {
        return NextResponse.json({
          success: true,
          deduplicated: true,
          decision,
          refereePosition,
          resultId,
        });
      }
    }

    const existingResult = await prisma.result.findUnique({
      where: { id: resultId },
      include: {
        user: {
          select: {
            name: true,
            profile: { select: { gender: true } },
          },
        },
      },
    });

    if (!existingResult) {
      return NextResponse.json(
        { success: false, error: `Result not found: ${resultId}` },
        { status: 404 }
      );
    }

    if (user.role === "REFEREE") {
      const requiredRole: OfficialRole = (
        {
          LEFT: "SIDE_REFEREE_LEFT",
          CENTER: "CHIEF_REFEREE",
          RIGHT: "SIDE_REFEREE_RIGHT",
        } as const
      )[refereePosition];

      const assignment = await prisma.refereeAssignment.findFirst({
        where: {
          eventId: existingResult.eventId,
          role: requiredRole,
          status: "ASSIGNED",
          refereeProfile: {
            userId: user.id,
            isActive: true,
            licenseValidUntil: { gte: new Date() },
          },
        },
        select: { id: true },
      });

      // Fallback check: also allow chief/any active assigned referee on that meet if side-specific role wasn't separated
      if (!assignment) {
        const anyMeetAssignment = await prisma.refereeAssignment.findFirst({
          where: {
            eventId: existingResult.eventId,
            status: "ASSIGNED",
            refereeProfile: {
              userId: user.id,
              isActive: true,
              licenseValidUntil: { gte: new Date() },
            },
          },
          select: { id: true },
        });
        if (!anyMeetAssignment) {
          return NextResponse.json(
            { success: false, error: "You are not assigned to officiate this championship meet." },
            { status: 403 }
          );
        }
      }
    }

    const offlineAt =
      typeof timestamp === "number"
        ? new Date(timestamp)
        : timestamp
          ? new Date(timestamp)
          : new Date();
    const ageMs = Math.max(0, Date.now() - offlineAt.getTime());
    const isOfflineDecision = ageMs > 5000;

    // Determine Good Lift vs No Lift
    const isGoodLift =
      ref1 && headRef && ref3
        ? [ref1, headRef, ref3].filter((c) => c === "WHITE").length >= 2
        : decision === "WHITE";

    let updatedTotal: number | null = existingResult.total;
    let updatedGlPoints: number | null = existingResult.ipfGlPoints;

    await prisma.$transaction(async (tx) => {
      if (liftField && typeof declaredWeight === "number") {
        const recordedWeight = isGoodLift ? declaredWeight : -declaredWeight;

        const sq1 = liftField === "squat1" ? recordedWeight : existingResult.squat1;
        const sq2 = liftField === "squat2" ? recordedWeight : existingResult.squat2;
        const sq3 = liftField === "squat3" ? recordedWeight : existingResult.squat3;

        const bp1 = liftField === "bench1" ? recordedWeight : existingResult.bench1;
        const bp2 = liftField === "bench2" ? recordedWeight : existingResult.bench2;
        const bp3 = liftField === "bench3" ? recordedWeight : existingResult.bench3;

        const dl1 = liftField === "deadlift1" ? recordedWeight : existingResult.deadlift1;
        const dl2 = liftField === "deadlift2" ? recordedWeight : existingResult.deadlift2;
        const dl3 = liftField === "deadlift3" ? recordedWeight : existingResult.deadlift3;

        const bestSquat = getBestAttempt(sq1, sq2, sq3);
        const bestBench = getBestAttempt(bp1, bp2, bp3);
        const bestDeadlift = getBestAttempt(dl1, dl2, dl3);
        const bombedOut = isBombedOut({
          squat1: sq1, squat2: sq2, squat3: sq3,
          bench1: bp1, bench2: bp2, bench3: bp3,
          deadlift1: dl1, deadlift2: dl2, deadlift3: dl3,
        });
        const newTotal = bombedOut ? 0 : calculateTotal(bestSquat, bestBench, bestDeadlift);

        const reg = await tx.meetRegistration.findUnique({
          where: {
            userId_eventId: { userId: existingResult.userId, eventId: existingResult.eventId },
          },
          select: { bodyweight: true, equipment: true },
        });
        const bodyweight = reg?.bodyweight || 82.5;
        const gender = existingResult.user?.profile?.gender || "MALE";
        const newGlPoints = officialGlPoints({
          bestSquat, bestBench, bestDeadlift, total: newTotal, bodyweight, gender, equipment: reg?.equipment,
        });

        await tx.result.update({
          where: { id: existingResult.id },
          data: {
            [liftField]: recordedWeight,
            bestSquat,
            bestBench,
            bestDeadlift,
            total: newTotal,
            ipfGlPoints: newGlPoints,
            version: { increment: 1 },
          },
        });

        updatedTotal = newTotal;
        updatedGlPoints = newGlPoints;
      }

      await tx.auditLog.create({
        data: {
          adminId: user.id,
          action: "REFEREE_DECISION",
          entityType: "RESULT",
          entityId: resultId,
          details: JSON.stringify({
            decision,
            refereePosition,
            liftField,
            declaredWeight,
            isGoodLift,
            infractions,
            submittedAt: new Date().toISOString(),
            originallyAt: offlineAt.toISOString(),
            wasOffline: isOfflineDecision,
            queuedOfflineForMs: isOfflineDecision ? ageMs : 0,
          }),
        },
      });

      if (idempotencyKey) {
        await tx.auditLog.create({
          data: {
            adminId: user.id,
            action: "REFEREE_DECISION_RECEIPT",
            entityType: "REFEREE_DECISION_RECEIPT",
            entityId: idempotencyKey,
            details: JSON.stringify({ resultId, liftField, isGoodLift }),
          },
        });
      }
    });

    if (liftField && typeof declaredWeight === "number") {
      broadcastLiveArenaUpdate(
        "score_update",
        {
          meetId: existingResult.eventId,
          resultId: existingResult.id,
          liftField,
          recordedWeight: isGoodLift ? declaredWeight : -declaredWeight,
          total: updatedTotal,
          ipfGlPoints: updatedGlPoints,
        },
        existingResult.eventId
      );
      revalidateTag("leaderboard", "max");
      revalidateTag("home-live-championship", "max");
      revalidateTag("home-spotlight", "max");
      revalidateTag("live-arena", "max");
      revalidateTag("admin-dashboard", "max");
    }

    revalidatePath("/live");
    revalidatePath("/referee/dashboard");
    revalidatePath("/leaderboard");

    return NextResponse.json({
      success: true,
      decision,
      refereePosition,
      isGoodLift,
      wasOffline: isOfflineDecision,
      resultId,
      total: updatedTotal,
      ipfGlPoints: updatedGlPoints,
    });
  } catch (error) {
    console.error("[Referee Decision API] Error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}
