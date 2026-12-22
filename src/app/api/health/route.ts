import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dispatchOpsAlert, getHealthLatencyThresholdMs } from "@/lib/ops-alerts";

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
    const latencyMs = Date.now() - startedAt;
    const thresholdMs = getHealthLatencyThresholdMs();
    if (latencyMs > thresholdMs) {
      void dispatchOpsAlert({
        key: "HEALTH_LATENCY_SPIKE",
        severity: "WARNING",
        title: "Database health latency spike",
        summary: `Health probe exceeded ${thresholdMs}ms threshold (${latencyMs}ms).`,
        context: { latencyMs, thresholdMs, dbMode },
      });
    }
    return NextResponse.json(
      {
        status: "ok",
        db: "connected",
        dbMode,
        latencyMs,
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
    const latencyMs = Date.now() - startedAt;
    void dispatchOpsAlert({
      key: "HEALTH_DB_DEGRADED",
      severity: "CRITICAL",
      title: "Database health check failed (503)",
      summary: "PostgreSQL SELECT 1 probe failed in /api/health.",
      context: { latencyMs, dbMode },
    });
    return NextResponse.json(
      {
        status: "degraded",
        db: "disconnected",
        dbMode,
        latencyMs,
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
