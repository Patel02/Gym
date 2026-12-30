"use server";

import { errorMessage } from "@/lib/utils";
import { isMeetOfficial } from "@/lib/authz";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { MeetStatus, WeightClass } from "@prisma/client";
import { runCryptographicLotDraw, CryptographicDrawResult } from "@/lib/cryptographic-lot-randomizer";
import { officialGlPoints } from "@/lib/calculations";
import { classifyIpfWeightClass } from "@/lib/ipf-weight-classes";

const db = prisma;

const MALE_DB_CLASSES = ["WC_59", "WC_66", "WC_74", "WC_83", "WC_93", "WC_105", "WC_120", "WC_120_PLUS"];
const FEMALE_DB_CLASSES = ["WC_47", "WC_52", "WC_57", "WC_63", "WC_69", "WC_76", "WC_84", "WC_84_PLUS"];

export type WeighInData = {
  registrationId: string;
  bodyweight: number;
  lotNumber: number;
  openingSquat?: number;
  openingBench?: number;
  openingDeadlift?: number;
  rackHeightSquat?: string;
  rackHeightBench?: string;
  isReclassified?: boolean;
  reclassifiedClass?: string;
};

/**
 * Enhanced Weigh-In Submission with Opening Attempts & Audit Trail
 */
export async function submitWeighIn(data: WeighInData) {
  const session = await auth();
  const adminId = session?.user?.id;

  if (!adminId || !isMeetOfficial(session.user?.role)) {
    return { success: false, error: "Unauthorized. Admin/Referee access required." };
  }

  if (
    !data.registrationId ||
    !Number.isFinite(data.bodyweight) ||
    data.bodyweight <= 0 ||
    !Number.isInteger(data.lotNumber) ||
    data.lotNumber <= 0
  ) {
    return { success: false, error: "Enter a valid bodyweight and lot number." };
  }
  if (data.bodyweight < 25 || data.bodyweight > 300) {
    return { success: false, error: "Bodyweight must be between 25 and 300 kg. Check the scale reading." };
  }
  for (const w of [data.openingSquat, data.openingBench, data.openingDeadlift]) {
    if (w !== undefined && w !== null && w !== 0 && (!Number.isFinite(w) || w < 20 || w > 600)) {
      return { success: false, error: "Opening attempts must be between 20 and 600 kg." };
    }
  }

  try {
    const updatedRegistration = await db.$transaction(async (tx) => {
      // 1. Update registration bodyweight and lot number
      const registration = await tx.meetRegistration.update({
        where: { id: data.registrationId },
        data: {
          bodyweight: data.bodyweight,
          lotNumber: data.lotNumber,
        },
        include: {
          user: { include: { profile: true } },
          event: true,
        },
      });

      // 2. Weight class follows the scale. Overweight lifters move up
      //    automatically; officials can also apply a reclassification by hand.
      const gender: "MALE" | "FEMALE" = registration.user?.profile?.gender === "FEMALE" ? "FEMALE" : "MALE";
      const fit = classifyIpfWeightClass(data.bodyweight, gender, registration.user?.profile?.weightClass);
      // Junior-only classes (53 / 43) have no slot in the database enum; open lifters move up one.
      const fitCode =
        fit.classifiedCode === "WC_53" ? "WC_59" : fit.classifiedCode === "WC_43" ? "WC_47" : fit.classifiedCode;
      const validForGender = (code?: string) =>
        Boolean(code && (gender === "FEMALE" ? FEMALE_DB_CLASSES : MALE_DB_CLASSES).includes(code));
      let newClass: string | null = null;
      if (data.isReclassified && validForGender(data.reclassifiedClass)) newClass = data.reclassifiedClass!;
      else if (fit.status === "OVERWEIGHT" && validForGender(fitCode)) newClass = fitCode;
      if (newClass && registration.user?.profile && newClass !== registration.user.profile.weightClass) {
        await tx.profile.update({ where: { userId: registration.userId }, data: { weightClass: newClass as WeightClass } });
      }

      // 3. Opening attempts are *declarations*, stored with the registration.
      //    Result attempts stay empty until judged (positive = good lift).
      {
        let meta: Record<string, unknown> = {};
        try {
          meta = registration.paymentRef?.startsWith("{") ? JSON.parse(registration.paymentRef) : {};
        } catch {
          meta = {};
        }
        await tx.meetRegistration.update({
          where: { id: data.registrationId },
          data: {
            paymentRef: JSON.stringify({
              ...meta,
              ...(data.openingSquat ? { squatOpener: data.openingSquat } : {}),
              ...(data.openingBench ? { benchOpener: data.openingBench } : {}),
              ...(data.openingDeadlift ? { deadliftOpener: data.openingDeadlift } : {}),
              ...(data.rackHeightSquat ? { squatRackPin: data.rackHeightSquat } : {}),
              ...(data.rackHeightBench ? { benchRackPin: data.rackHeightBench } : {}),
              ...(newClass ? { declaredWeightClass: `${newClass.replace("WC_", "").replace("_PLUS", "+")} KG` } : {}),
              weighInBodyweight: data.bodyweight,
              weighedInAt: new Date().toISOString(),
            }),
          },
        });
      }
      const result = await tx.result.upsert({
        where: { userId_eventId: { userId: registration.userId, eventId: registration.eventId } },
        update: {},
        create: { userId: registration.userId, eventId: registration.eventId, total: 0, ipfGlPoints: 0 },
      });
      // Lifts judged before the weigh-in had no points; score them now.
      const ipfGlPoints = officialGlPoints({
        bestSquat: result.bestSquat ?? 0,
        bestBench: result.bestBench ?? 0,
        bestDeadlift: result.bestDeadlift ?? 0,
        total: result.total ?? 0,
        bodyweight: data.bodyweight,
        gender,
        equipment: registration.equipment,
      });
      if (ipfGlPoints !== (result.ipfGlPoints ?? 0)) {
        await tx.result.update({ where: { id: result.id }, data: { ipfGlPoints } });
      }

      // 3. Create Audit Log
      await tx.auditLog.create({
        data: {
          adminId,
          action: "WEIGH_IN_COMPLETED",
          entityType: "MEET_REGISTRATION",
          entityId: data.registrationId,
          details: JSON.stringify({
            athleteName: registration.user?.name,
            bodyweight: data.bodyweight,
            lotNumber: data.lotNumber,
            openingSquat: data.openingSquat,
            openingBench: data.openingBench,
            openingDeadlift: data.openingDeadlift,
            rackHeightSquat: data.rackHeightSquat,
            rackHeightBench: data.rackHeightBench,
            isReclassified: data.isReclassified,
            reclassifiedClass: data.reclassifiedClass,
            classAfterWeighIn: newClass ?? registration.user?.profile?.weightClass,
            timestamp: new Date().toISOString(),
          }),
        },
      });

      return registration;
    });

    revalidatePath("/admin/weigh-in");
    revalidatePath("/live");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      message: `Weigh-in recorded for ${updatedRegistration.user.name ?? "athlete"} (BW: ${data.bodyweight} kg, Lot #${data.lotNumber}).`,
    };
  } catch (error: unknown) {
    console.error("Weigh-in failed:", error);
    return { success: false, error: errorMessage(error) || "Database error during weigh-in submission." };
  }
}

/**
 * Provably Fair Cryptographic Lot Number Draw Action
 * 
 * Runs a cryptographically secure random permutation for all approved
 * registrations in a championship meet, writes proof hash to audit logs,
 * and updates database lot numbers.
 */
export async function runCryptographicLotDrawAction(
  eventId: string
): Promise<{ success: boolean; result?: CryptographicDrawResult; error?: string }> {
  const session = await auth();
  const adminId = session?.user?.id;

  if (!adminId || !isMeetOfficial(session.user?.role)) {
    return { success: false, error: "Unauthorized. Admin privileges required to run lot draw." };
  }

  try {
    const registrations = await db.meetRegistration.findMany({
      where: {
        eventId,
        status: MeetStatus.APPROVED,
      },
      include: {
        user: true,
      },
      orderBy: { id: "asc" }, // stable order; the draw itself is random
    });

    if (registrations.length === 0) {
      return { success: false, error: "No approved athletes found for this championship meet." };
    }

    const athletesPayload = registrations.map((r) => ({
      id: r.id,
      name: r.user?.name || "Athlete",
    }));

    // Run cryptographic random draw
    const drawResult = runCryptographicLotDraw(eventId, athletesPayload);

    // Save lot numbers in transaction
    await db.$transaction(async (tx) => {
      for (const assignment of drawResult.assignments) {
        await tx.meetRegistration.update({
          where: { id: assignment.registrationId },
          data: { lotNumber: assignment.lotNumber },
        });
      }

      // Record immutable audit log with cryptographic proof hash
      await tx.auditLog.create({
        data: {
          adminId,
          action: "CRYPTOGRAPHIC_LOT_DRAW_COMPLETED",
          entityType: "EVENT",
          entityId: eventId,
          details: JSON.stringify({
            proofHash: drawResult.proofHash,
            seedHex: drawResult.seedHex,
            timestamp: drawResult.sessionTimestamp,
            totalAthletes: drawResult.totalAthletes,
            algorithm: drawResult.algorithm,
            verifiedBy: drawResult.verifiedBy,
          }),
        },
      });
    });

    revalidatePath("/admin/weigh-in");
    revalidatePath("/live");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      result: drawResult,
    };
  } catch (err: unknown) {
    console.error("runCryptographicLotDrawAction error:", err);
    return { success: false, error: errorMessage(err) || "Failed to execute cryptographic lot draw." };
  }
}