import { auth } from "@/auth";
import { isMeetOfficial } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { MeetStatus } from "@prisma/client";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageNavigation } from "@/components/ui/PageNavigation";

import { AutomatedWeighInManager, WeighInAthleteItem } from "@/components/admin/AutomatedWeighInManager";

// The weigh-in desk shows live data: never serve a cached list.
export const dynamic = "force-dynamic";

// Nearest meet that hasn't finished (start date within the last 3 days or later).
function defaultWeighInMeet<T extends { date: Date }>(meets: T[]): T | undefined {
  const cutoff = Date.now() - 3 * 86_400_000;
  return meets.find((m) => new Date(m.date).getTime() >= cutoff) || meets[meets.length - 1];
}

type WeighInPageProps = {
  searchParams?: Promise<{ meet?: string }>;
};

interface WeighInPaymentMeta {
  weighedInAt?: string;
  squatOpener?: number | null;
  benchOpener?: number | null;
  deadliftOpener?: number | null;
  biometricVerified?: boolean;
  isProxyFlagged?: boolean;
  proxyReason?: string | null;
}

function parseMeta(paymentRef: string | null): WeighInPaymentMeta {
  if (!paymentRef || !paymentRef.startsWith("{")) return {};
  try {
    return JSON.parse(paymentRef) as WeighInPaymentMeta;
  } catch {
    return {};
  }
}

export default async function WeighInPage({ searchParams }: WeighInPageProps) {
  const session = await auth();

  if (!isMeetOfficial(session?.user?.role)) {
    redirect("/dashboard");
  }

  const sp = searchParams ? await searchParams : {};

  // Meets that have approved lifters, nearest date first.
  const meets = await prisma.event
    .findMany({
      where: { registrations: { some: { status: MeetStatus.APPROVED } } },
      select: { id: true, title: true, date: true },
      orderBy: { date: "asc" },
    })
    .catch(() => []);

  const activeMeet = meets.find((m) => m.id === sp.meet) || defaultWeighInMeet(meets);

  const registrations = activeMeet
    ? await prisma.meetRegistration
        .findMany({
          where: { status: MeetStatus.APPROVED, eventId: activeMeet.id },
          include: { user: { include: { profile: { include: { club: true } } } } },
          orderBy: [{ lotNumber: "asc" }, { user: { name: "asc" } }],
        })
        .catch(() => [])
    : [];

  const athletes: WeighInAthleteItem[] = registrations.map((r) => {
    const meta = parseMeta(r.paymentRef);
    const weighedIn = Boolean(meta.weighedInAt);
    return {
      id: r.id,
      userId: r.userId,
      name: r.user?.name || "Athlete",
      gender: (r.user?.profile?.gender as "MALE" | "FEMALE") || "MALE",
      clubName: r.user?.profile?.club?.name || "Independent",
      registeredWeightClass: r.user?.profile?.weightClass || "",
      division: r.division || "OPEN",
      // The registration only holds an estimate until the scale reading is recorded.
      bodyweight: weighedIn ? r.bodyweight : null,
      lotNumber: r.lotNumber,
      openingSquat: meta.squatOpener ?? null,
      openingBench: meta.benchOpener ?? null,
      openingDeadlift: meta.deadliftOpener ?? null,
      photoUrl: r.user?.image || null,
      biometricVerified: !!meta.biometricVerified,
      biometricConfidence: null,
      isProxyFlagged: !!meta.isProxyFlagged,
      proxyReason: meta.proxyReason || null,
    };
  });

  return (
    <div className="min-h-screen bg-gym-black px-4 pb-20 pt-32 sm:pt-36 lg:pt-40 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <PageNavigation href="/admin" label="Back to Command Center" badge="Weigh-In Desk" />

        {meets.length > 1 && (
          <nav aria-label="Choose meet" className="mb-6 flex flex-wrap gap-2">
            {meets.map((m) => (
              <Link
                key={m.id}
                href={`/admin/weigh-in?meet=${encodeURIComponent(m.id)}`}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  m.id === activeMeet?.id
                    ? "border-gym-primary bg-gym-primary/15 text-white"
                    : "border-white/10 text-gray-400 hover:text-white"
                }`}
              >
                {m.title} · {new Date(m.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </Link>
            ))}
          </nav>
        )}

        {activeMeet ? (
          <AutomatedWeighInManager
            key={activeMeet.id}
            eventId={activeMeet.id}
            eventTitle={activeMeet.title}
            initialAthletes={athletes}
          />
        ) : (
          <p className="rounded-2xl border border-white/10 bg-black/40 p-8 text-center text-sm text-gray-400">
            No meet has approved entries yet. Weigh-in opens once entries are approved.
          </p>
        )}
      </div>
    </div>
  );
}
