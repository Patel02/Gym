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
    const parsed = await readSiteContent("services", { hero: {}, services: [], cta: {} });
    return NextResponse.json(parsed, {
      headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
    });
  } catch {
    return NextResponse.json({ hero: {}, services: [], cta: {} });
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
        services: z.array(z.record(z.string(), z.unknown())).max(100),
      })
      .passthrough()
      .safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid services format." }, { status: 400 });
    }
    const payload = parsed.data;

    await writeSiteContent("services", payload);

    await prisma.auditLog.create({
      data: {
        adminId: admin.id,
        action: "MANAGE_SERVICES",
        entityType: "SERVICES",
        entityId: "federation-services",
        details: JSON.stringify({ count: payload.services.length, timestamp: new Date().toISOString() }),
      },
    });

    revalidateTag("services", "max");
    revalidatePath("/services");
    revalidatePath("/admin/services");
    revalidatePath("/admin");
    revalidatePath("/");

    return NextResponse.json(
      {
        success: true,
        message: "Services data successfully updated and revalidated.",
        data: payload,
      },
      {
        headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
      }
    );
  } catch (error: unknown) {
    console.error("Error saving services:", error);
    return NextResponse.json({ error: "Failed to save services data." }, { status: 500 });
  }
}
