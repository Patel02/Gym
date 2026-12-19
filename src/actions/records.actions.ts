"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Division, EquipmentType, Gender, LiftType, WeightClass } from "@prisma/client";
import { revalidatePath, revalidateTag } from "next/cache";

export type RecordApprovalData = {
  liftType: LiftType;
  weightClass: WeightClass;
  division: Division;
  equipment: EquipmentType;
  gender: Gender;
  weight: number;
  athleteId: string;
  meetId: string;
};

export async function approveRecord(data: RecordApprovalData) {
  const session = await auth();
  const adminId = session?.user?.id;

  if (!adminId || (session.user?.role !== "ADMIN" && session.user?.role !== "SUPER_ADMIN")) {
    return { success: false, error: "Unauthorized. Admin access required." };
  }

  if (!Number.isFinite(data.weight) || data.weight <= 0 || !data.athleteId || !data.meetId) {
    return { success: false, error: "Invalid national record data." };
  }

  // A record must come from a real, judged lift at that meet, by a lifter in
  // that category. Totals need a good lift in all three disciplines (IPF).
  const [lifted, registration] = await Promise.all([
    prisma.result.findUnique({
      where: { userId_eventId: { userId: data.athleteId, eventId: data.meetId } },
      include: { user: { include: { profile: true } }, event: { select: { date: true } } },
    }),
    prisma.meetRegistration.findUnique({
      where: { userId_eventId: { userId: data.athleteId, eventId: data.meetId } },
      select: { division: true, equipment: true },
    }),
  ]);
  if (!lifted || !registration) {
    return { success: false, error: "This athlete has no result at that meet." };
  }
  const best = {
    SQUAT: lifted.bestSquat ?? 0,
    BENCH: lifted.bestBench ?? 0,
    DEADLIFT: lifted.bestDeadlift ?? 0,
    TOTAL:
      (lifted.bestSquat ?? 0) > 0 && (lifted.bestBench ?? 0) > 0 && (lifted.bestDeadlift ?? 0) > 0
        ? lifted.total ?? 0
        : 0,
  }[data.liftType];
  if (best <= 0 || Math.abs(best - data.weight) > 0.001) {
    return {
      success: false,
      error: `The judged ${data.liftType.toLowerCase()} at this meet is ${best || "no valid"} kg, not ${data.weight} kg.`,
    };
  }
  if (
    lifted.user.profile?.gender !== data.gender ||
    lifted.user.profile?.weightClass !== data.weightClass ||
    registration.division !== data.division ||
    registration.equipment !== data.equipment
  ) {
    return { success: false, error: "Gender, weight class, division or equipment doesn't match the lifter's entry." };
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const current = await transaction.nationalRecord.findUnique({
        where: {
          liftType_weightClass_division_equipment_gender: {
            liftType: data.liftType,
            weightClass: data.weightClass,
            division: data.division,
            equipment: data.equipment,
            gender: data.gender,
          },
        },
        select: { weight: true },
      });

      if (current && data.weight <= current.weight) {
        return { approved: false as const, currentWeight: current.weight };
      }

      const record = await transaction.nationalRecord.upsert({
        where: {
          liftType_weightClass_division_equipment_gender: {
            liftType: data.liftType,
            weightClass: data.weightClass,
            division: data.division,
            equipment: data.equipment,
            gender: data.gender,
          },
        },
        update: {
          weight: data.weight,
          athleteId: data.athleteId,
          meetId: data.meetId,
          dateSet: lifted.event?.date ?? new Date(),
        },
        create: { ...data, dateSet: lifted.event?.date ?? new Date() },
      });

      await transaction.auditLog.create({
        data: {
          adminId,
          action: "APPROVED_NATIONAL_RECORD",
          entityType: "RECORD",
          entityId: record.id,
          details: JSON.stringify({ weight: data.weight, athleteId: data.athleteId, liftType: data.liftType }),
        },
      });

      return { approved: true as const };
    });

    if (!result.approved) {
      return { success: false, error: `Approval rejected. Current record is ${result.currentWeight} kg or higher.` };
    }

    revalidateTag("records", "max");
    revalidatePath("/admin/records-manager");
    revalidatePath("/records");

    return { success: true };
  } catch (error) {
    console.error("Failed to approve national record:", error);
    return { success: false, error: "Database error during record approval." };
  }
}