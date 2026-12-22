"use server";

import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import {
  recordMarshalIdentityCheck,
  type IdentityCheckResult,
} from "@/lib/identity-check";

const db = prisma;

async function ensureWeighInMarshalAccess() {
  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user?.id || (role !== "ADMIN" && role !== "SUPER_ADMIN" && role !== "REFEREE")) {
    throw new Error("Unauthorized. Technical Marshal, Referee, or Admin clearance required.");
  }
  return session.user;
}

/**
 * Record the weigh-in marshal's identity confirmation.
 *
 * There is no automated face matching: the marshal compares the lifter with
 * their registered photo and photo ID, then confirms. A mismatch is reported
 * with flagSuspectedProxyLifterAction instead. The desk snapshot is only shown
 * on screen for comparison and is never stored.
 */
export async function verifyAthleteBiometricsAction(
  registrationId: string,
  _liveCaptureBase64: string,
  options?: { isEnrollment?: boolean; marshalConfirmed?: boolean }
): Promise<{
  success: boolean;
  result?: IdentityCheckResult;
  athlete?: {
    id: string;
    name: string;
    weightClass: string;
    photoUrl: string | null;
  };
  error?: string;
}> {
  try {
    const caller = await ensureWeighInMarshalAccess();

    const registration = await db.meetRegistration.findUnique({
      where: { id: registrationId },
      include: {
        user: {
          include: { profile: true },
        },
        event: true,
      },
    });

    if (!registration) {
      return { success: false, error: "Competitor registration record not found." };
    }

    if (options?.marshalConfirmed !== true) {
      return {
        success: false,
        error: "Compare the lifter with their photo and photo ID, then confirm the match.",
      };
    }

    const athleteName = registration.user?.name || registration.user?.email || "Competitor";
    const referencePhoto = registration.user?.image || null;
    const marshal = caller.name || caller.email || "Weigh-in Marshal";

    const checkResult = recordMarshalIdentityCheck({
      registrationId,
      athleteId: registration.userId,
      marshal,
      hasReferencePhoto: Boolean(referencePhoto),
    });

    // Parse existing metadata in paymentRef
    let meta: Record<string, unknown> = {};
    try {
      if (registration.paymentRef && registration.paymentRef.startsWith("{")) {
        meta = JSON.parse(registration.paymentRef) as Record<string, unknown>;
      }
    } catch {
      meta = {};
    }

    // Drop any score fields left by the old automated matcher.
    delete meta.biometricConfidence;
    delete meta.biometricConfidenceGrade;

    const updatedMeta = {
      ...meta,
      biometricVerified: true,
      biometricStatus: checkResult.status,
      biometricVerifiedAt: checkResult.verifiedAt,
      biometricVerifiedBy: marshal,
      biometricProofHash: checkResult.proofHash,
      isProxyFlagged: false,
    };

    await db.$transaction(async (tx) => {
      await tx.meetRegistration.update({
        where: { id: registrationId },
        data: {
          paymentRef: JSON.stringify(updatedMeta),
        },
      });

      await tx.auditLog.create({
        data: {
          adminId: caller.id,
          action: "WEIGHIN_IDENTITY_CONFIRMED_BY_MARSHAL",
          entityType: "MEET_REGISTRATION",
          entityId: registrationId,
          details: JSON.stringify({
            athleteName,
            athleteId: registration.userId,
            status: checkResult.status,
            proofHash: checkResult.proofHash,
            marshal,
            timestamp: checkResult.verifiedAt,
          }),
        },
      });
    });

    revalidatePath("/admin/weigh-in");
    revalidatePath("/admin/flights");
    revalidatePath("/referee/dashboard");

    return {
      success: true,
      result: checkResult,
      athlete: {
        id: registration.userId,
        name: athleteName,
        weightClass: registration.user?.profile?.weightClass || "WC_83",
        photoUrl: referencePhoto,
      },
    };
  } catch (err: unknown) {
    console.error("Biometric verification error:", err);
    return { success: false, error: errorMessage(err) || "Could not record the identity check." };
  }
}

/**
 * Flag an athlete as a suspected proxy / imposter
 */
export async function flagSuspectedProxyLifterAction(
  registrationId: string,
  reason: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const caller = await ensureWeighInMarshalAccess();

    const registration = await db.meetRegistration.findUnique({
      where: { id: registrationId },
      include: { user: true },
    });

    if (!registration) return { success: false, error: "Registration not found." };

    let meta: Record<string, unknown> = {};
    try {
      if (registration.paymentRef && registration.paymentRef.startsWith("{")) {
        meta = JSON.parse(registration.paymentRef) as Record<string, unknown>;
      }
    } catch {}

    meta.isProxyFlagged = true;
    meta.proxyReason = reason;
    meta.proxyFlaggedAt = new Date().toISOString();
    meta.proxyFlaggedBy = caller.name || caller.email;

    await db.$transaction(async (tx) => {
      await tx.meetRegistration.update({
        where: { id: registrationId },
        data: { paymentRef: JSON.stringify(meta) },
      });

      await tx.auditLog.create({
        data: {
          adminId: caller.id,
          action: "ATHLETE_PROXY_FLAGGED_BY_MARSHAL",
          entityType: "MEET_REGISTRATION",
          entityId: registrationId,
          details: JSON.stringify({
            athleteName: registration.user?.name,
            reason,
            marshal: caller.name || caller.email,
            timestamp: new Date().toISOString(),
          }),
        },
      });
    });

    revalidatePath("/admin/weigh-in");

    return { success: true, message: "Competitor flagged for Chief Referee inspection." };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) || "Failed to flag competitor." };
  }
}

/**
 * Reset biometric verification state for re-scanning
 */
export async function resetAthleteBiometricStateAction(
  registrationId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    await ensureWeighInMarshalAccess();

    const registration = await db.meetRegistration.findUnique({
      where: { id: registrationId },
    });

    if (!registration) return { success: false, error: "Registration not found." };

    let meta: Record<string, unknown> = {};
    try {
      if (registration.paymentRef && registration.paymentRef.startsWith("{")) {
        meta = JSON.parse(registration.paymentRef) as Record<string, unknown>;
      }
    } catch {}

    delete meta.biometricVerified;
    delete meta.biometricConfidence;
    delete meta.biometricConfidenceGrade;
    delete meta.biometricStatus;
    delete meta.biometricVerifiedAt;
    delete meta.biometricProofHash;
    delete meta.biometricVerifiedBy;
    delete meta.isProxyFlagged;
    delete meta.proxyReason;

    await db.meetRegistration.update({
      where: { id: registrationId },
      data: { paymentRef: JSON.stringify(meta) },
    });

    revalidatePath("/admin/weigh-in");

    return { success: true, message: "Biometric record cleared. Ready for new live scan." };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) || "Failed to reset biometrics." };
  }
}
