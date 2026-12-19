"use server";

import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";

export interface PlatformHighlight {
  id: string;
  title: string;
  subtitle: string;
  desc: string;
  tag?: string;
}

export interface PassOption {
  id: string;
  name: string;
  price: string;
  period: string;
  desc: string;
  features: string[];
  badge: string;
  popular: boolean;
  waMessage: string;
}

export interface FacilityData {
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    desc: string;
    location: string;
    hours: string;
  };
  highlights: PlatformHighlight[];
  passes: PassOption[];
  cta: {
    tag: string;
    title: string;
    desc: string;
    waMessage: string;
  };
}

export async function saveFacilityDataAction(data: FacilityData) {
  const session = await auth();
  const role = session?.user?.role;
  const adminId = session?.user?.id;

  if (!adminId || (role !== "ADMIN" && role !== "SUPER_ADMIN")) {
    return { success: false, error: "Unauthorized. Admin credentials required." };
  }

  if (!data || !Array.isArray(data.passes) || !Array.isArray(data.highlights)) {
    return { success: false, error: "Invalid facility data format." };
  }

  try {
    await writeSiteContent("facility", data);

    try {
      await prisma.auditLog.create({
        data: {
          adminId,
          action: "MANAGE_FACILITY",
          entityType: "FACILITY",
          entityId: "federation-facility",
          details: JSON.stringify({
            passes: data.passes.length,
            highlights: data.highlights.length,
            timestamp: new Date().toISOString(),
          }),
        },
      });
    } catch (logErr) {
      console.warn("Audit log creation skipped:", logErr);
    }

    revalidateTag("facility", "max");
    revalidatePath("/facility");
    revalidatePath("/admin/facility");
    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: "Facility and passes data successfully published live to website!",
      data,
    };
  } catch (error: unknown) {
    console.error("Failed to save facility data:", error);
    return { success: false, error: errorMessage(error) || "Failed to persist facility data." };
  }
}
