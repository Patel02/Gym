"use server";

import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readSiteContent, writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";

export async function publishCircular(title: string, fileUrl: string) {
  const session = await auth();
  const adminId = session?.user?.id;
  const normalizedTitle = title.trim();

  if (!adminId || (session.user?.role !== "ADMIN" && session.user?.role !== "SUPER_ADMIN")) {
    return { success: false, error: "Unauthorized access. Admin privileges required." };
  }

  if (!normalizedTitle || normalizedTitle.length > 200) {
    return { success: false, error: "Provide a valid document title (up to 200 characters)." };
  }

  if (!fileUrl || (!fileUrl.startsWith("https://") && !fileUrl.startsWith("http://"))) {
    return { success: false, error: "Provide a valid uploaded file URL." };
  }

  try {
    const circular = await prisma.$transaction(async (transaction) => {
      const createdCircular = await transaction.circular.create({
        data: {
          title: normalizedTitle,
          fileUrl,
          publishedAt: new Date(),
        },
      });

      await transaction.auditLog.create({
        data: {
          adminId,
          action: "PUBLISHED_CIRCULAR",
          entityType: "CIRCULAR",
          entityId: createdCircular.id,
          details: JSON.stringify({ title: normalizedTitle, url: fileUrl }),
        },
      });

      return createdCircular;
    });

    // Also sync to events site content so Homepage announcements reflect it immediately
    try {
      const parsed = await readSiteContent<{
        events?: unknown[];
        announcements?: Array<{ id?: string; title?: string; [key: string]: unknown }>;
      }>("events", {});
      const newAnnouncements = [
        {
          id: circular.id,
          date: new Date().toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase(),
          title: normalizedTitle,
          type: "rule",
          fileUrl: fileUrl,
        },
        ...(parsed.announcements || []).filter((a) => a.title !== normalizedTitle),
      ];
      await writeSiteContent("events", { ...parsed, announcements: newAnnouncements });
    } catch (e) {
      console.warn("Could not sync to site content events:", e);
    }

    revalidateTag("events", "max");

    revalidateTag("circulars", "max");
    revalidatePath("/admin/cms");
    revalidatePath("/circulars");
    revalidatePath("/");
    revalidatePath("/admin/events");

    return { 
      success: true, 
      circular,
      message: "Circular published successfully! It is now live on /circulars and the Homepage." 
    };
  } catch (error: unknown) {
    console.error("Failed to publish circular:", error);
    return { success: false, error: errorMessage(error) || "Database error while publishing circular." };
  }
}

export async function deleteCircular(id: string) {
  const session = await auth();
  const adminId = session?.user?.id;

  if (!adminId || (session.user?.role !== "ADMIN" && session.user?.role !== "SUPER_ADMIN")) {
    return { success: false, error: "Unauthorized access." };
  }

  try {
    await prisma.circular.delete({ where: { id } });

    // Also remove from events site content if synced
    try {
      const parsed = await readSiteContent<{
        events?: unknown[];
        announcements?: Array<{ id?: string; [key: string]: unknown }>;
      }>("events", {});
      const newAnnouncements = (parsed.announcements || []).filter((a) => String(a.id) !== String(id));
      await writeSiteContent("events", { ...parsed, announcements: newAnnouncements });
    } catch (e) {
      console.warn("Could not sync deletion to site content events:", e);
    }

    revalidateTag("events", "max");

    revalidateTag("circulars", "max");
    revalidatePath("/admin/cms");
    revalidatePath("/circulars");
    revalidatePath("/");
    revalidatePath("/admin/events");

    return { success: true, message: "Circular permanently deleted." };
  } catch (error: unknown) {
    console.error("Failed to delete circular:", error);
    return { success: false, error: errorMessage(error) || "Failed to delete circular." };
  }
}