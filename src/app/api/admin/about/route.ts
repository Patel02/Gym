import { requireUserRole } from "@/lib/authz";
import { readSiteContent, writeSiteContent } from "@/lib/site-content";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

export async function GET() {
  try {
    const aboutData = await readSiteContent<Record<string, unknown>>("about", {});
    return NextResponse.json({ about: aboutData });
  } catch (error) {
    console.error("Failed to load about data:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Could not load about data" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    if (!(await requireUserRole("ADMIN", "SUPER_ADMIN"))) {
      return NextResponse.json({ error: "Unauthorized. Admin role required." }, { status: 403 });
    }

    const parsed = z
      .object({ about: z.record(z.string(), z.unknown()) })
      .safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid about data payload." }, { status: 400 });
    }

    await writeSiteContent("about", parsed.data.about);

    revalidateTag("about", "max");
    revalidatePath("/about");
    revalidatePath("/admin/about");

    return NextResponse.json({ success: true, about: parsed.data.about });
  } catch (error) {
    console.error("Error updating about data:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Failed to save about data." }, { status: 500 });
  }
}
