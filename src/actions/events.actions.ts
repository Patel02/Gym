"use server";

import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readSiteContent, writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";
import type { MeetItem, AnnouncementItem } from "@/components/admin/EventsManager";
import { parseMeetStartDate } from "@/lib/meet-dates";
import { ensureAdminSubscription } from "@/lib/subscription";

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
  const sub = await ensureAdminSubscription(session.user.id);
  const now = new Date();

  if (sub.status === "EXPIRED" || new Date(sub.endDate) < now) {
    return {
      success: false,
      error: "Subscription Expired: Your Federation Plan has expired. Please contact the platform owner to reactivate your access.",
    };
  }

  // Check 4-event monthly quota limit (+ extra credits)
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentMonthEventsCount = events.filter((ev) => {
    const d = parseMeetStartDate(ev.startDate, ev.dates);
    return Boolean(d && d.getUTCFullYear() === currentYear && d.getUTCMonth() === currentMonth);
  }).length;

  const totalAllowed = (sub.monthlyEventQuota || 4) + (sub.extraEventCredits || 0);
  if (currentMonthEventsCount > totalAllowed) {
    return {
      success: false,
      error: `Monthly Event Limit Exceeded: Your plan allows ${totalAllowed} events this month (${sub.monthlyEventQuota} base + ${sub.extraEventCredits} extra credits), but ${currentMonthEventsCount} events are scheduled for ${now.toLocaleString('default', { month: 'long' })}. Please purchase Extra Event Top-up credits to create additional events.`,
    };
  }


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
      organizationName: ev.organizationName || sub.organizationName || "State Powerlifting Association",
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
            meetDirector: ev.organizationName || sub.organizationName || "Federation Technical Committee",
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
            meetDirector: ev.organizationName || sub.organizationName || "Federation Technical Committee",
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
