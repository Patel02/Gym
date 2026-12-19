"use server";

import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";

export interface ServiceItem {
  id: string;
  title: string;
  category: string;
  desc: string;
  features: string[];
  timeline: string;
  waMessage: string;
}

export interface ServicesData {
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    desc: string;
  };
  services: ServiceItem[];
  cta: {
    tag: string;
    title: string;
    desc: string;
    waMessage: string;
  };
}

export async function saveServicesDataAction(data: ServicesData) {
  const session = await auth();
  const role = session?.user?.role;
  const adminId = session?.user?.id;

  if (!adminId || (role !== "ADMIN" && role !== "SUPER_ADMIN")) {
    return { success: false, error: "Unauthorized. Admin credentials required." };
  }

  if (!data || !Array.isArray(data.services)) {
    return { success: false, error: "Invalid services data format." };
  }

  try {
    await writeSiteContent("services", data);

    try {
      await prisma.auditLog.create({
        data: {
          adminId,
          action: "MANAGE_SERVICES",
          entityType: "SERVICES",
          entityId: "federation-services",
          details: JSON.stringify({ count: data.services.length, timestamp: new Date().toISOString() }),
        },
      });
    } catch (logErr) {
      console.warn("Audit log creation skipped:", logErr);
    }

    revalidateTag("services", "max");
    revalidatePath("/services");
    revalidatePath("/admin/services");
    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: "Services data successfully published live to website!",
      data,
    };
  } catch (error: unknown) {
    console.error("Failed to save services data:", error);
    return { success: false, error: errorMessage(error) || "Failed to persist services data." };
  }
}
