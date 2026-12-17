import { NextRequest } from "next/server";
import { liveStreamHub } from "@/lib/live-stream-hub";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const meetId = searchParams.get("meetId") || "ALL";

  const clientId = `client-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const encoder = new TextEncoder();

  let unsubscribe: (() => void) | null = null;
  let heartbeatInterval: NodeJS.Timeout | null = null;
  let dbPollInterval: NodeJS.Timeout | null = null;
  let lastVersionSum: number | null = null;

  const cleanup = () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
    if (dbPollInterval) {
      clearInterval(dbPollInterval);
      dbPollInterval = null;
    }
  };

  const stream = new ReadableStream({
    start(controller) {
      // 1. Initial Connection Handshake event
      const initialMessage = `event: connected\ndata: ${JSON.stringify({
        clientId,
        meetId,
        message: "Real-Time Broadcast Stream Connected",
        timestamp: new Date().toISOString(),
      })}\n\n`;
      controller.enqueue(encoder.encode(initialMessage));

      // Push cached state immediately if available on this isolate
      const cached = liveStreamHub.getLastStageState(meetId);
      if (cached) {
        const cachedMsg = `event: stage_update\ndata: ${JSON.stringify(cached)}\n\n`;
        controller.enqueue(encoder.encode(cachedMsg));
      }

      // 2. Subscribe to in-process LiveStreamHub (instant same-isolate events)
      unsubscribe = liveStreamHub.subscribe(
        clientId,
        (payload) => {
          try {
            const sseData = `event: ${payload.event}\ndata: ${JSON.stringify(payload.data)}\n\n`;
            controller.enqueue(encoder.encode(sseData));
          } catch (err) {
            console.warn(`[SSE Stream] Enqueue error for ${clientId}:`, err);
          }
        },
        meetId
      );

      // 3. Distributed PostgreSQL version watcher for multi-instance serverless sync (every 3s while stream open)
      dbPollInterval = setInterval(async () => {
        try {
          const agg = await prisma.result.aggregate({
            where: meetId !== "ALL" ? { eventId: meetId } : undefined,
            _sum: { version: true },
          });
          const versionSum = agg._sum.version ?? 0;
          if (lastVersionSum !== null && versionSum !== lastVersionSum) {
            const msg = `event: score_update\ndata: ${JSON.stringify({
              meetId,
              source: "db_sync",
              versionSum,
              timestamp: new Date().toISOString(),
            })}\n\n`;
            controller.enqueue(encoder.encode(msg));
          }
          lastVersionSum = versionSum;
        } catch {
          // Transient DB hiccup on stream poll; keep stream alive
        }
      }, 3000);

      // 4. Heartbeat / Keepalive every 15 seconds
      heartbeatInterval = setInterval(() => {
        try {
          const ping = `: ping ${new Date().toISOString()}\n\n`;
          controller.enqueue(encoder.encode(ping));
        } catch {
          cleanup();
        }
      }, 15000);
    },
    cancel() {
      cleanup();
    },
  });

  req.signal.addEventListener("abort", cleanup);

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform, must-revalidate",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
