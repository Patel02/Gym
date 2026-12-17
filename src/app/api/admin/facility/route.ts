import { requireUserRole } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { readSiteContent, writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const parsed = await readSiteContent("facility", { hero: {}, highlights: [], passes: [], cta: {} });
    return NextResponse.json(parsed, {
      headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
    });
  } catch {
    return NextResponse.json({ hero: {}, highlights: [], passes: [], cta: {} });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireUserRole("ADMIN", "SUPER_ADMIN");
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized. Admin role required." }, { status: 403 });
    }

    const parsed = z
      .object({
        passes: z.array(z.record(z.string(), z.unknown())).max(100),
        highlights: z.array(z.record(z.string(), z.unknown())).max(100),
      })
      .passthrough()
      .safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid facility data format." }, { status: 400 });
    }
    const payload = parsed.data;

    await writeSiteContent("facility", payload);

    await prisma.auditLog.create({
      data: {
        adminId: admin.id,
        action: "MANAGE_FACILITY",
        entityType: "FACILITY",
        entityId: "federation-facility",
        details: JSON.stringify({
          passes: payload.passes.length,
          highlights: payload.highlights.length,
          timestamp: new Date().toISOString(),
        }),
      },
    });

    revalidateTag("facility", "max");
    revalidatePath("/facility");
    revalidatePath("/admin/facility");
    revalidatePath("/admin");
    revalidatePath("/");

    return NextResponse.json(
      {
        success: true,
        message: "Facility data successfully updated and revalidated.",
        data: payload,
      },
      {
        headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
      }
    );
  } catch (error: unknown) {
    console.error("Error saving facility:", error);
    return NextResponse.json({ error: "Failed to save facility data." }, { status: 500 });
  }
}
