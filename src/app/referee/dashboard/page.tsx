import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { readSiteContent } from "@/lib/site-content";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  ensureEventsSeeded,
  autoEnrollActiveLiftersAction,
  type LiveScoringMeetDto,
  type LiveScoringResultDto,
} from "@/actions/scoring.actions";
import { getRefereeWorkspaceDataAction } from "@/actions/referee-saas.actions";
import { RefereeDashboardMaster } from "@/components/referee/RefereeDashboardMaster";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Home, Shield } from "lucide-react";
import { PageNavigation } from "@/components/ui/PageNavigation";

export const revalidate = 15;

export const metadata: Metadata = {
  title: "Official Technical Referee & Jury Command Dashboard | A&T Powerlifting",
  description:
    "Official 3-referee electronic switchboard, synthesized platform audio commands, real-time match arena broadcast sync, and Technical Jury VAR appeal desk.",
};

async function loadRefereeDashboardData(): Promise<{
  initialMeets: LiveScoringMeetDto[];
  initialResults: LiveScoringResultDto[];
}> {
  try {
    // Ensure default championship meets exist in DB if active
    await ensureEventsSeeded().catch(() => {});

    // Fetch all championship meets
    const events = await prisma.event.findMany({
      orderBy: { date: "desc" },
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

    // Auto-enroll active lifters if meet has no results yet
    if (initialSelectedMeetId) {
      try {
        const existingCount = await prisma.result.count({
          where: { eventId: initialSelectedMeetId },
        });
        if (existingCount === 0) {
          await autoEnrollActiveLiftersAction(initialSelectedMeetId);
        }
      } catch {}
    }

    // Fetch initial results
    let initialResults: LiveScoringResultDto[] = [];
    if (initialSelectedMeetId) {
      const rawResults = await prisma.result.findMany({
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
        take: 20,
      });

      const registrations = await prisma.meetRegistration.findMany({
        where: { eventId: initialSelectedMeetId },
        select: { userId: true, bodyweight: true },
      });
      const bwMap = new Map<string, number | null>(
        registrations.map((reg) => [reg.userId, reg.bodyweight])
      );

      initialResults = rawResults.map((r) => ({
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
        rank: r.rank,
        user: {
          name: r.user.name,
          email: r.user.email,
          image: r.user.image,
          profile: r.user.profile,
        },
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

export default async function RefereeDashboardPage() {
  const session = await auth();

  // Middleware already guards this, but double-check on the server
  if (!session?.user) {
    redirect("/referee/login");
  }
  if (
    session.user.role !== "REFEREE" &&
    session.user.role !== "ADMIN" &&
    session.user.role !== "SUPER_ADMIN"
  ) {
    redirect("/dashboard");
  }

  const userName = session.user.name || "Official Technical Official";
  const userRole = session.user.role || "REFEREE";

  const [{ initialMeets, initialResults }, workspaceRes] = await Promise.all([
    loadRefereeDashboardData(),
    getRefereeWorkspaceDataAction(),
  ]);

  return (
    <div className="min-h-screen bg-[#080201] text-white pt-32 sm:pt-36 lg:pt-40 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Breadcrumb & Navigation */}
        <PageNavigation
          backHref="/admin"
          backLabel="Back to Command Center"
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Technical Rules", href: "/rules" },
            { label: "Referee & Jury Command" },
          ]}
          badge={userRole || "Official"}
        />

        {/* Master Referee Dashboard Component */}
        <RefereeDashboardMaster
          initialMeets={initialMeets}
          initialResults={initialResults}
          initialWorkspace={workspaceRes.success ? workspaceRes.workspace : null}
          userName={userName}
          userRole={userRole}
        />
      </div>
    </div>
  );
}
