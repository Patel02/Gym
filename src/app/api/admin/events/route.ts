import { requireUserRole } from "@/lib/authz";
import { readSiteContent, writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const parsed = await readSiteContent<{ events: unknown[]; announcements: unknown[] }>("events", {
      events: [],
      announcements: [],
    });
    return NextResponse.json(
      {
        events: parsed.events || [],
        announcements: parsed.announcements || [],
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("Failed to load federation events:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Failed to load federation events." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    if (!(await requireUserRole("ADMIN", "SUPER_ADMIN"))) {
      return NextResponse.json({ error: "Unauthorized. Admin role required." }, { status: 403 });
    }

    const parsed = z
      .object({
        events: z.array(z.record(z.string(), z.unknown())).max(1000),
        announcements: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
      })
      .safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid events format. Array expected." }, { status: 400 });
    }

    const payload = {
      events: parsed.data.events,
      announcements: parsed.data.announcements ?? [],
    };

    await writeSiteContent("events", payload);

    revalidateTag("events", "max");
    revalidateTag("live-arena", "max");
    revalidateTag("admin-dashboard", "max");
    revalidatePath("/championships");
    revalidatePath("/");
    revalidatePath("/admin/events");
    revalidatePath("/admin");

    return NextResponse.json(
      {
        success: true,
        message: "Events and circulars successfully persisted and revalidated.",
        events: payload.events,
        announcements: payload.announcements,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("Error saving federation events:", error);
    return NextResponse.json({ error: "Failed to save events." }, { status: 500 });
  }
}
