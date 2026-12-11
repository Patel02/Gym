import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function detectDbConnectionMode(): "pooler" | "direct" | "unknown" {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) return "unknown";
  try {
    const parsed = new URL(rawUrl);
    if (parsed.port === "6543" || parsed.searchParams.get("pgbouncer") === "true") {
      return "pooler";
    }
    return "direct";
  } catch {
    return "unknown";
  }
}

export async function GET() {
  const startedAt = Date.now();
  const dbMode = detectDbConnectionMode();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        status: "ok",
        db: "connected",
        dbMode,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        db: "disconnected",
        dbMode,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }
}
