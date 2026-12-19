import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { readSiteContent } from "@/lib/site-content";
import { MatchDayPlatformConsole } from "@/components/admin/MatchDayPlatformConsole";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PageNavigation } from "@/components/ui/PageNavigation";
import {
  ensureEventsSeeded,
  autoEnrollActiveLiftersAction,
  type LiveScoringMeetDto,
  type LiveScoringResultDto,
} from "@/actions/scoring.actions";

export const revalidate = 10;

let hasSeededEventsCheck = false;

async function loadLiveScoringData(): Promise<{
  initialMeets: LiveScoringMeetDto[];
  initialResults: LiveScoringResultDto[];
}> {
  try {
    // Check default championship meets exist once per process to avoid heavy repeating upserts
    if (!hasSeededEventsCheck) {
      await ensureEventsSeeded().catch(() => {});
      hasSeededEventsCheck = true;
    }

    // 1. Fetch all championship meets
    const events = await prisma.event.findMany({
      orderBy: { date: "desc" },
      take: 20,
      include: {
        _count: {
          select: { results: true },
        },
      },
    });

    const initialMeets: LiveScoringMeetDto[] = events.map((ev) => ({
      id: ev.id,
      title: ev.title,
      dates: ev.date.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      city: ev.location,
      status: ev.status,
      liftersCount: ev._count.results,
    }));

    const initialSelectedMeetId = initialMeets.length > 0 ? initialMeets[0].id : "";

    // 2. Fetch initial results and registrations concurrently for primary meet
    let initialResults: LiveScoringResultDto[] = [];
    if (initialSelectedMeetId) {
      const [rawResults, registrations] = await Promise.all([
        prisma.result.findMany({
          where: { eventId: initialSelectedMeetId },
          include: {
            user: {
              select: {
                name: true,
                email: true,
                image: true,
                profile: {
                  select: {
                    weightClass: true,
                    gender: true,
                  },
                },
              },
            },
          },
          orderBy: [{ total: "desc" }, { ipfGlPoints: "desc" }],
          take: 50,
        }),
        prisma.meetRegistration.findMany({
          where: { eventId: initialSelectedMeetId },
          select: { userId: true, bodyweight: true },
          take: 50,
        }),
      ]);

      if (rawResults.length === 0) {
        autoEnrollActiveLiftersAction(initialSelectedMeetId).catch(() => {});
      }

      const bwMap = new Map<string, number>();
      registrations.forEach((r) => {
        if (r.bodyweight) bwMap.set(r.userId, r.bodyweight);
      });

      initialResults = rawResults.map((r, idx) => ({
        id: r.id,
        userId: r.userId,
        eventId: r.eventId,
        version: r.version,
        bodyweight: bwMap.get(r.userId) || 82.5,
        squat1: r.squat1,
        squat2: r.squat2,
        squat3: r.squat3,
        bestSquat: r.bestSquat,
        bench1: r.bench1,
        bench2: r.bench2,
        bench3: r.bench3,
        bestBench: r.bestBench,
        deadlift1: r.deadlift1,
        deadlift2: r.deadlift2,
        deadlift3: r.deadlift3,
        bestDeadlift: r.bestDeadlift,
        total: r.total,
        ipfGlPoints: r.ipfGlPoints,
        rank: idx + 1,
        user: r.user,
      }));
    }

    return { initialMeets, initialResults };
  } catch (err: unknown) {
    // Never put invented meets or lifters in front of officials: they could
    // be scored. Rethrow so the error page asks them to retry.
    console.error("Could not load live scoring data:", errorMessage(err));
    throw err;
  }
}

export default async function LiveScoringPage() {
  const session = await auth();
  const role = session?.user?.role;

  if (
    role !== "ADMIN" &&
    role !== "SUPER_ADMIN" &&
    role !== "REFEREE" &&
    role !== "MEET_DIRECTOR"
  ) {
    redirect("/dashboard");
  }

  const { initialMeets, initialResults } = await loadLiveScoringData();

  return (
    <div className="min-h-screen bg-gym-black px-4 sm:px-6 lg:px-8 pt-32 sm:pt-36 lg:pt-40 pb-16">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Back Link and Navigation */}
        <PageNavigation
          backHref="/admin"
          backLabel="Back to Command Center"
          breadcrumbs={[
            { label: "Admin Hub", href: "/admin" },
            { label: "Live Scoring Platform" },
          ]}
          badge={`Mode: ${role}`}
        />

        {/* Master Match Day Console Component */}
        <MatchDayPlatformConsole
          initialMeets={initialMeets}
          initialResults={initialResults}
        />
      </div>
    </div>
  );
}
