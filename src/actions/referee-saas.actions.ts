"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PrintableHonorariumEntry } from "@/lib/honorarium-print";

export interface SavedChecklistPayload {
  /** Meet this sign-off belongs to (from the audit log entity). */
  eventId?: string;
  inspectorName: string;
  certifiedAt: string;
  items: Array<{
    id: string;
    checked: boolean;
    notes: string;
  }>;
}

export interface SavedSessionReportPayload {
  /** Meet this report belongs to (from the audit log entity). */
  eventId?: string;
  sessionTitle: string;
  platform: string;
  juryPresident: string;
  chiefReferee: string;
  totalAttempts: number;
  goodLifts: number;
  noLifts: number;
  stateRecordsWitnessed: string;
  disciplinaryIncidents: string;
  equipmentMalfunctions: string;
  generalRemarks: string;
  submittedAt: string;
}

export interface RefereeWorkspaceDto {
  profile: {
    licenseNumber: string;
    category: string;
    stateAffiliation: string;
    totalMeetsJudged: number;
    isActive: boolean;
    licenseValidUntil: string | null;
  } | null;
  nextAssignment: {
    id: string;
    eventId: string;
    title: string;
    location: string;
    platformName: string;
    role: string;
    flightGroup: string;
    shiftDateIso: string;
    status: string;
    eventStatus: string;
  } | null;
  checklist: SavedChecklistPayload | null;
  sessionReport: SavedSessionReportPayload | null;
  availabilityDays: Record<number, "AVAILABLE" | "UNAVAILABLE" | "PARTIAL"> | null;
  /** Month the saved availability is for, e.g. "October 2026". */
  availabilityMonth: string | null;
  honorariumEntries: PrintableHonorariumEntry[];
}

function isOfficialRole(role?: string | null) {
  return (
    role === "REFEREE" ||
    role === "ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "MEET_DIRECTOR"
  );
}

const STIPEND_BY_ROLE: Record<string, { stipend: number; travel: number }> = {
  CHIEF_REFEREE: { stipend: 2500, travel: 1200 },
  JURY_PRESIDENT: { stipend: 3000, travel: 1500 },
  JURY_MEMBER: { stipend: 2500, travel: 1000 },
  SIDE_REFEREE_LEFT: { stipend: 2000, travel: 800 },
  SIDE_REFEREE_RIGHT: { stipend: 2000, travel: 800 },
  TECHNICAL_CONTROLLER: { stipend: 2200, travel: 900 },
};

export async function getRefereeWorkspaceDataAction(): Promise<{
  success: boolean;
  workspace?: RefereeWorkspaceDto;
  error?: string;
}> {
  try {
    const session = await auth();
    if (!session?.user?.id || !isOfficialRole(session.user.role)) {
      return { success: false, error: "Unauthorized official access." };
    }

    const userId = session.user.id;
    const [refProfile, checklistLog, reportLog, availabilityLog] = await Promise.all([
      prisma.refereeProfile.findUnique({
        where: { userId },
        include: {
          assignments: {
            include: { event: true },
            orderBy: { shiftDate: "desc" },
            take: 15,
          },
        },
      }),
      prisma.auditLog.findFirst({
        where: { adminId: userId, action: "REFEREE_CHECKLIST_SIGN_OFF" },
        orderBy: { timestamp: "desc" },
      }),
      prisma.auditLog.findFirst({
        where: { adminId: userId, action: "REFEREE_SESSION_REPORT" },
        orderBy: { timestamp: "desc" },
      }),
      prisma.auditLog.findFirst({
        where: { adminId: userId, action: "REFEREE_AVAILABILITY" },
        orderBy: { timestamp: "desc" },
      }),
    ]);

    let checklist: SavedChecklistPayload | null = null;
    if (checklistLog?.details) {
      try {
        checklist = {
          ...(JSON.parse(checklistLog.details) as SavedChecklistPayload),
          eventId: checklistLog.entityId ?? undefined,
        };
      } catch {}
    }

    let sessionReport: SavedSessionReportPayload | null = null;
    if (reportLog?.details) {
      try {
        sessionReport = {
          ...(JSON.parse(reportLog.details) as SavedSessionReportPayload),
          eventId: reportLog.entityId ?? undefined,
        };
      } catch {}
    }

    let availabilityDays: Record<number, "AVAILABLE" | "UNAVAILABLE" | "PARTIAL"> | null = null;
    let availabilityMonth: string | null = null;
    if (availabilityLog?.details) {
      try {
        const parsed = JSON.parse(availabilityLog.details) as {
          monthKey?: string;
          days?: Record<number, "AVAILABLE" | "UNAVAILABLE" | "PARTIAL">;
        };
        if (parsed.days) availabilityDays = parsed.days;
        availabilityMonth = parsed.monthKey ?? null;
      } catch {}
    }

    const assignments = refProfile?.assignments || [];
    const primaryAssignment =
      assignments.find((a) => a.event.status === "ONGOING") || assignments[0] || null;

    const honorariumEntries: PrintableHonorariumEntry[] = assignments.map((a, i) => {
      const rate = STIPEND_BY_ROLE[a.role] || { stipend: 2500, travel: 1000 };
      return {
        id: `HON-${a.shiftDate.getFullYear()}-${String(i + 1).padStart(3, "0")}`,
        meetTitle: a.event.title,
        date: a.shiftDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        platform: a.platformName,
        role: a.role.replace(/_/g, " "),
        stipendAmount: rate.stipend,
        travelAmount: rate.travel,
        totalAmount: rate.stipend + rate.travel,
        // No approval or payout is recorded in the database, so never claim one.
        status: "PROCESSING",
      };
    });

    return {
      success: true,
      workspace: {
        profile: refProfile
          ? {
              licenseNumber: refProfile.licenseNumber,
              category: refProfile.category.replace(/_/g, " "),
              stateAffiliation: refProfile.stateAffiliation,
              totalMeetsJudged: refProfile.totalMeetsJudged,
              isActive: refProfile.isActive,
              licenseValidUntil: refProfile.licenseValidUntil.toISOString(),
            }
          : null,
        nextAssignment: primaryAssignment
          ? {
              id: primaryAssignment.id,
              eventId: primaryAssignment.eventId,
              title: primaryAssignment.event.title,
              location: primaryAssignment.event.location,
              platformName: primaryAssignment.platformName,
              role: primaryAssignment.role.replace(/_/g, " "),
              flightGroup: primaryAssignment.flightGroup || "Flight A",
              shiftDateIso: primaryAssignment.shiftDate.toISOString(),
              status: primaryAssignment.status,
              eventStatus: primaryAssignment.event.status,
            }
          : null,
        checklist,
        sessionReport,
        availabilityDays,
        availabilityMonth,
        honorariumEntries,
      },
    };
  } catch (err) {
    console.error("Failed to load referee workspace data:", err);
    return { success: false, error: "Could not load referee workspace." };
  }
}

const checklistSchema = z.object({
  eventId: z.string().optional(),
  inspectorName: z.string().trim().min(1).max(120),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        checked: z.boolean(),
        notes: z.string().max(400),
      })
    )
    .min(1)
    .max(30),
});

export async function savePreMatchChecklistAction(
  input: z.infer<typeof checklistSchema>
): Promise<{ success: boolean; error?: string; certifiedAt?: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id || !isOfficialRole(session.user.role)) {
      return { success: false, error: "Unauthorized official access." };
    }

    const parsed = checklistSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Invalid checklist data." };
    }

    const certifiedAt = new Date().toISOString();
    const payload: SavedChecklistPayload = {
      inspectorName: parsed.data.inspectorName,
      certifiedAt,
      items: parsed.data.items,
    };

    await prisma.auditLog.create({
      data: {
        adminId: session.user.id,
        action: "REFEREE_CHECKLIST_SIGN_OFF",
        entityType: "EVENT",
        entityId: parsed.data.eventId || "platform-1",
        details: JSON.stringify(payload),
      },
    });

    revalidatePath("/referee/dashboard");
    return { success: true, certifiedAt };
  } catch (err) {
    console.error("Failed to save checklist:", err);
    return { success: false, error: "Failed to persist checklist sign-off." };
  }
}

const reportSchema = z.object({
  eventId: z.string().optional(),
  sessionTitle: z.string().trim().min(1).max(200),
  platform: z.string().trim().min(1).max(100),
  juryPresident: z.string().trim().max(120),
  chiefReferee: z.string().trim().max(120),
  totalAttempts: z.number().int().min(0).max(2000),
  goodLifts: z.number().int().min(0).max(2000),
  noLifts: z.number().int().min(0).max(2000),
  stateRecordsWitnessed: z.string().max(1000),
  disciplinaryIncidents: z.string().max(2000),
  equipmentMalfunctions: z.string().max(2000),
  generalRemarks: z.string().max(4000),
});

export async function submitSessionReportAction(
  input: z.infer<typeof reportSchema>
): Promise<{ success: boolean; error?: string; submittedAt?: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id || !isOfficialRole(session.user.role)) {
      return { success: false, error: "Unauthorized official access." };
    }

    const parsed = reportSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Invalid session report fields." };
    }

    const submittedAt = new Date().toISOString();
    const payload: SavedSessionReportPayload = {
      sessionTitle: parsed.data.sessionTitle,
      platform: parsed.data.platform,
      juryPresident: parsed.data.juryPresident,
      chiefReferee: parsed.data.chiefReferee,
      totalAttempts: parsed.data.totalAttempts,
      goodLifts: parsed.data.goodLifts,
      noLifts: parsed.data.noLifts,
      stateRecordsWitnessed: parsed.data.stateRecordsWitnessed,
      disciplinaryIncidents: parsed.data.disciplinaryIncidents,
      equipmentMalfunctions: parsed.data.equipmentMalfunctions,
      generalRemarks: parsed.data.generalRemarks,
      submittedAt,
    };

    await prisma.auditLog.create({
      data: {
        adminId: session.user.id,
        action: "REFEREE_SESSION_REPORT",
        entityType: "EVENT",
        entityId: parsed.data.eventId || "session-report",
        details: JSON.stringify(payload),
      },
    });

    revalidatePath("/referee/dashboard");
    return { success: true, submittedAt };
  } catch (err) {
    console.error("Failed to submit session report:", err);
    return { success: false, error: "Failed to persist session report." };
  }
}

const availabilitySchema = z.object({
  monthKey: z.string().trim().min(1).max(32),
  days: z.record(z.string(), z.enum(["AVAILABLE", "UNAVAILABLE", "PARTIAL"])),
});

export async function saveRefereeAvailabilityAction(input: {
  monthKey: string;
  days: Record<number, "AVAILABLE" | "UNAVAILABLE" | "PARTIAL">;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id || !isOfficialRole(session.user.role)) {
      return { success: false, error: "Unauthorized official access." };
    }

    const parsed = availabilitySchema.safeParse({
      monthKey: input.monthKey,
      days: Object.fromEntries(
        Object.entries(input.days).map(([k, v]) => [String(k), v])
      ),
    });
    if (!parsed.success) {
      return { success: false, error: "Invalid availability roster." };
    }

    await prisma.auditLog.create({
      data: {
        adminId: session.user.id,
        action: "REFEREE_AVAILABILITY",
        entityType: "REFEREE_PROFILE",
        entityId: session.user.id,
        details: JSON.stringify(parsed.data),
      },
    });

    revalidatePath("/referee/dashboard");
    return { success: true };
  } catch (err) {
    console.error("Failed to save referee availability:", err);
    return { success: false, error: "Failed to persist availability schedule." };
  }
}
