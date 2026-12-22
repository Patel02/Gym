"use server";

import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readSiteContent, writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";
import type { MeetItem, AnnouncementItem } from "@/components/admin/EventsManager";
import { parseMeetStartDate } from "@/lib/meet-dates";
import { assertTenantCanCreateEvent } from "@/lib/saas-quota-guard";

export async function saveFederationEventsAction(
  events: MeetItem[],
  announcements?: AnnouncementItem[]
) {
  const session = await auth();

  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "SUPER_ADMIN" && session?.user?.role !== "MEET_DIRECTOR") {
    return { success: false, error: "Unauthorized. Admin credentials required." };
  }

  if (!Array.isArray(events)) {
    return { success: false, error: "Invalid events list." };
  }

  // Every meet needs a real start date: it drives countdowns, ordering,
  // registration windows and ticket codes.
  const undated = events.filter((ev) => !parseMeetStartDate(ev.startDate, ev.dates));
  if (undated.length > 0) {
    return {
      success: false,
      error: `Set a start date for: ${undated.map((ev) => ev.title || ev.id).join(", ")}.`,
    };
  }

  // ── SaaS Subscription & Monthly Quota Guard ──
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();
  const currentMonthEventsCount = events.filter((ev) => {
    const d = parseMeetStartDate(ev.startDate, ev.dates);
    return Boolean(d && d.getUTCFullYear() === currentYear && d.getUTCMonth() === currentMonth);
  }).length;

  const quotaDecision = await assertTenantCanCreateEvent({
    ownerUserId: session.user.id,
    role: session.user.role,
    proposedCurrentMonthCount: currentMonthEventsCount,
    now,
  });

  if (!quotaDecision.allowed) {
    const errorMsg =
      quotaDecision.reason === "SUBSCRIPTION_EXPIRED"
        ? "Subscription Expired: Your Federation Plan has expired. Please contact the platform owner to reactivate your access."
        : quotaDecision.reason === "SUBSCRIPTION_INACTIVE"
          ? "Subscription Inactive: Your Federation Plan is suspended or awaiting approval. Contact the platform owner."
          : `Monthly Event Limit Exceeded: Your plan allows ${quotaDecision.limit} events this month, but ${currentMonthEventsCount} events are scheduled for ${now.toLocaleString("default", { month: "long" })}. Please purchase Extra Event Top-up credits to create additional events.`;
    return { success: false, error: errorMsg };
  }

  const orgNameFallback = quotaDecision.organizationName || "State Powerlifting Association";


  try {
    // If announcements wasn't passed, read existing ones from site content / DB
    let existingAnnouncements: AnnouncementItem[] = announcements || [];
    if (!announcements) {
      const currentData = await readSiteContent<{ announcements?: AnnouncementItem[] }>("events", {});
      existingAnnouncements = currentData.announcements || [];
    }

    // Tag events with tenant details. daysLeft is never stored: it is computed on read.
    const enrichedEvents = events.map((ev) => ({
      ...ev,
      daysLeft: 0,
      tenantId: ev.tenantId || session.user.id,
      organizationName: ev.organizationName || orgNameFallback,
    }));

    const payload = {
      events: enrichedEvents,
      announcements: existingAnnouncements,
    };

    await writeSiteContent("events", payload);

    // Synchronize directly with PostgreSQL prisma.event table
    try {
      for (const ev of enrichedEvents) {
        const numericFee = parseFloat((ev.entryFee || "0").replace(/[^0-9.]/g, "")) || 0;
        const meetDate = parseMeetStartDate(ev.startDate, ev.dates) as Date;
        await prisma.event.upsert({
          where: { id: ev.id },
          update: {
            title: ev.title,
            date: meetDate,
            registrationClose: meetDate,
            location: `${ev.city || "National"}, ${ev.venue || "Arena"}`,
            status: ev.status,
            entryFee: numericFee,
            meetDirector: ev.organizationName || orgNameFallback || "Federation Technical Committee",
          },
          create: {
            id: ev.id,
            title: ev.title,
            date: meetDate,
            location: `${ev.city || "National"}, ${ev.venue || "Arena"}`,
            status: ev.status,
            entryFee: numericFee,
            registrationOpen: new Date(),
            registrationClose: meetDate,
            maxAthletes: 120,
            meetDirector: ev.organizationName || orgNameFallback || "Federation Technical Committee",
          },
        });
      }
    } catch (dbSyncErr) {
      console.warn("Prisma event DB sync note:", dbSyncErr);
    }

    // Optional audit log for dashboard visibility
    if (session.user?.id) {
      try {
        await prisma.auditLog.create({
          data: {
            adminId: session.user.id,
            action: "MANAGE_EVENTS",
            entityType: "EVENT",
            entityId: "federation-events",
            details: JSON.stringify({ count: events.length, timestamp: new Date().toISOString() }),
          },
        });
      } catch (logErr) {
        console.warn("Audit log creation skipped:", logErr);
      }
    }

    // Revalidate all pages consuming events
    revalidateTag("events", "max");
    revalidateTag("live-arena", "max");
    revalidatePath("/championships");
    revalidatePath("/");
    revalidatePath("/admin/events");
    revalidatePath("/admin");

    return { 
      success: true, 
      message: "Events successfully published to live website!", 
      events: payload.events,
      announcements: payload.announcements
    };
  } catch (error: unknown) {
    console.error("Failed to save federation events:", error);
    return { success: false, error: errorMessage(error) || "Failed to persist events." };
  }
}
