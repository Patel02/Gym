"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

type MembershipPurchaseResult =
  | {
      success: true;
      cardNumber: string;
    }
  | {
      success: false;
      error: string;
    };

export async function purchaseMembership(
  ...args: unknown[]
): Promise<MembershipPurchaseResult> {
  void args;
  return {
    success: false,
    error:
      "Direct instant activation is disabled. Use /api/payments/create-order or submit a UPI UTR for verification.",
  };
}

const manualUtrSchema = z.object({
  utrReference: z
    .string()
    .trim()
    .min(6, "Enter a valid 6+ character UPI UTR / transaction ID.")
    .max(64),
});

export async function submitManualMembershipUtrAction(input: {
  utrReference: string;
}): Promise<{ success: boolean; message?: string; error?: string; cardNumber?: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Please sign in to submit a membership payment reference." };
    }

    const parsed = manualUtrSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid UTR reference.",
      };
    }

    const existingActive = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        status: "ACTIVE",
        endDate: { gt: new Date() },
      },
      select: { cardNumber: true },
    });
    if (existingActive) {
      return {
        success: false,
        error: `You already have an active Federation Pass (${existingActive.cardNumber}).`,
      };
    }

    const pending = await prisma.membership.findFirst({
      where: { userId: session.user.id, status: "PENDING" },
    });

    const cardNumber =
      pending?.cardNumber ||
      `WPI-${new Date().getFullYear()}-${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;

    await prisma.$transaction(async (tx) => {
      if (!pending) {
        await tx.membership.create({
          data: {
            userId: session.user.id,
            planType: "ANNUAL_ATHLETE",
            amountPaid: 1500,
            status: "PENDING",
            cardNumber,
            startDate: new Date(),
            endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
            securityHash: parsed.data.utrReference,
          },
        });
      } else {
        await tx.membership.update({
          where: { id: pending.id },
          data: { securityHash: parsed.data.utrReference },
        });
      }

      await tx.auditLog.create({
        data: {
          adminId: session.user.id,
          action: "MEMBERSHIP_UTR_SUBMITTED",
          entityType: "MEMBERSHIP",
          entityId: cardNumber,
          details: JSON.stringify({
            utrReference: parsed.data.utrReference,
            amountInr: 1500,
            planType: "ANNUAL_ATHLETE",
          }),
        },
      });
    });

    revalidateTag("memberships", "max");
    revalidateTag("admin-dashboard", "max");
    revalidatePath("/dashboard");
    revalidatePath("/admin/memberships");
    revalidatePath("/admin");

    return {
      success: true,
      cardNumber,
      message: `UPI reference ${parsed.data.utrReference} submitted! Pass ${cardNumber} is pending federation verification.`,
    };
  } catch (err) {
    console.error("Failed to submit membership UTR:", err);
    return { success: false, error: "Could not save membership payment reference." };
  }
}
