import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[a-zA-Z0-9_-]{8,100}$/.test(id)) {
    return NextResponse.json({ error: "Invalid asset ID." }, { status: 400 });
  }

  try {
    const record = await prisma.news.findUnique({
      where: { slug: `__circular_blob:${id}__` },
      select: { content: true },
    });

    if (!record?.content) {
      return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    }

    const parsed = JSON.parse(record.content) as {
      filename?: string;
      mimeType?: string;
      base64?: string;
    };

    if (!parsed.base64) {
      return NextResponse.json({ error: "Asset data missing." }, { status: 404 });
    }

    const buffer = Buffer.from(parsed.base64, "base64");
    const safeMime = parsed.mimeType || "application/pdf";
    const safeName = (parsed.filename || "circular.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": safeMime,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to load asset." }, { status: 500 });
  }
}
