import dynamic from 'next/dynamic'
import { unstable_cache } from 'next/cache'
import Hero from '@/components/home/Hero'
import type { LeaderboardData } from '@/components/ui/Leaderboard'
import type { TickerMeet } from '@/components/home/LiveMeetCountdownTicker'
import { prisma } from '@/lib/prisma'
import { readSiteContent } from '@/lib/site-content'
import { getHomeLiveChampionshipDataAction } from '@/actions/scoring.actions'

const LiveMeetCountdownTicker = dynamic(() =>
  import('@/components/home/LiveMeetCountdownTicker').then((m) => m.LiveMeetCountdownTicker)
)
const WelcomeFederation = dynamic(() => import('@/components/ui/WelcomeFederation'))
const PowerStats = dynamic(() => import('@/components/ui/PowerStats'))
const AthleteSpotlight = dynamic(() =>
  import('@/components/home/AthleteSpotlight').then((m) => m.AthleteSpotlight)
)
const Philosophy = dynamic(() => import('@/components/ui/Philosophy'))
const Services = dynamic(() => import('@/components/ui/Services'))
const HomeLiveResultsWidget = dynamic(() =>
  import('@/components/home/HomeLiveResultsWidget').then((m) => m.HomeLiveResultsWidget)
)
const Leaderboard = dynamic(() => import('@/components/ui/Leaderboard'))
const Events = dynamic(() => import('@/components/ui/Events'))

// ISR cache home page for 60 seconds - renders instantly on WPI logo click
export const revalidate = 60;

type StatItem = { id: string; value: string; suffix: string; label: string }

// Numbers an admin set in Admin → Stats are shown as entered. Otherwise the
// homepage shows real counts from the database, never invented figures.
const getStats = unstable_cache(
  async (): Promise<StatItem[]> => {
    const configured = await readSiteContent<StatItem[]>('stats', []).catch(() => [] as StatItem[])
    if (Array.isArray(configured) && configured.length > 0) return configured
    const [athletes, meets, records, referees] = await Promise.all([
      prisma.user.count({ where: { role: 'MEMBER', isActive: true } }),
      prisma.event.count({ where: { status: 'COMPLETED' } }),
      prisma.nationalRecord.count(),
      prisma.refereeProfile.count({ where: { isActive: true } }),
    ]).catch(() => [0, 0, 0, 0])
    const fmt = (n: number) => n.toLocaleString('en-IN')
    return [
      { id: 'athletes', value: fmt(athletes), suffix: '', label: 'Registered Athletes' },
      { id: 'meets', value: fmt(meets), suffix: '', label: 'Meets Completed' },
      { id: 'records', value: fmt(records), suffix: '', label: 'State Records' },
      { id: 'referees', value: fmt(referees), suffix: '', label: 'Active Referees' },
    ]
  },
  ['home-site-stats'],
  { revalidate: 60, tags: ['stats'] }
);

type HomeSiteEvent = TickerMeet & {
  location?: string;
  daysLeft?: number;
  isFeaturedOnHome?: boolean;
};

interface HomeSiteAnnouncement {
  id: string | number;
  date: string;
  title: string;
  type: string;
  fileUrl?: string;
}

const fetchCachedSiteEvents = unstable_cache(
  async () =>
    readSiteContent<{ events?: HomeSiteEvent[]; announcements?: HomeSiteAnnouncement[] }>('events', {
      events: [],
      announcements: [],
    }),
  ['home-site-events'],
  { revalidate: 60, tags: ['events'] }
);

const fetchCachedCirculars = unstable_cache(
  async () => {
    return prisma.circular.findMany({
      orderBy: { publishedAt: 'desc' },
      take: 4,
      select: { id: true, title: true, publishedAt: true, fileUrl: true },
    });
  },
  ['home-db-circulars'],
  { revalidate: 60, tags: ['circulars'] }
);

const fetchCachedSpotlightResults = unstable_cache(
  async () => {
    return prisma.result.findMany({
      // Only lifters with a valid total (GL > 0 means good lifts in all three).
      where: { ipfGlPoints: { gt: 0 } },
      orderBy: [{ ipfGlPoints: 'desc' }, { total: 'desc' }],
      take: 6,
      include: {
        user: {
          include: {
            profile: {
              include: {
                club: true,
              },
            },
          },
        },
      },
    });
  },
  ['home-spotlight-athletes'],
  { revalidate: 60, tags: ['leaderboard', 'home-spotlight'] }
);

async function getEventsData() {
  let events: HomeSiteEvent[] = [];
  let announcements: HomeSiteAnnouncement[] = [];

  try {
    const parsed = await fetchCachedSiteEvents();
    events = parsed.events || [];
    announcements = [...(parsed.announcements || [])];
  } catch {}

  // Merge database circulars from CMS if present
  try {
    const dbCirculars = await fetchCachedCirculars();

    for (const c of dbCirculars) {
      if (!announcements.some((a) => a.title.toLowerCase() === c.title.toLowerCase())) {
        announcements.unshift({
          id: c.id,
          title: c.title,
          date: new Date(c.publishedAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).toUpperCase(),
          type: 'rule',
          fileUrl: c.fileUrl,
        });
      }
    }
  } catch (err) {
    console.warn("Could not query db circulars for home page:", err);
  }

  return { events, announcements }
}

// Homepage leaderboard: best valid total per lifter, top 5 per gender + class.
const getLeaderboardData = unstable_cache(
  async (): Promise<LeaderboardData> => {
    const rows = await prisma.result.findMany({
      where: { ipfGlPoints: { gt: 0 } },
      orderBy: { total: 'desc' },
      take: 500,
      select: {
        userId: true, bestSquat: true, bestBench: true, bestDeadlift: true, total: true,
        user: { select: { name: true, profile: { select: { gender: true, weightClass: true } } } },
      },
    })
    const out: LeaderboardData = { MEN: {}, WOMEN: {} }
    const seen = new Set<string>()
    for (const r of rows) {
      const g = r.user.profile?.gender === 'FEMALE' ? 'WOMEN' : 'MEN'
      const wc = (r.user.profile?.weightClass || '').replace('WC_', '').replace('_PLUS', '+') + 'KG'
      const key = `${r.userId}|${g}|${wc}`
      if (seen.has(key)) continue
      seen.add(key)
      const list = (out[g][wc] ||= [])
      if (list.length < 5) {
        list.push({
          rank: list.length + 1, name: r.user.name || 'Lifter',
          squat: r.bestSquat || 0, bench: r.bestBench || 0, deadlift: r.bestDeadlift || 0, total: r.total || 0,
        })
      }
    }
    return out
  },
  ['home-leaderboard'],
  { revalidate: 60, tags: ['leaderboard'] }
);

async function getSpotlightAthletesData() {
  try {
    const topResults = await fetchCachedSpotlightResults();

    if (topResults.length === 0) return undefined;

    return topResults.map((r) => {
      const gender = (r.user.profile?.gender === "FEMALE" ? "FEMALE" : "MALE") as "MALE" | "FEMALE";
      const isFemale = gender === "FEMALE";
      const category: "MEN_OPEN" | "WOMEN_OPEN" = isFemale ? "WOMEN_OPEN" : "MEN_OPEN";

      return {
        id: r.user.id,
        name: r.user.name || "State Champion",
        category,
        categoryLabel: isFemale ? "Women Open" : "Men Open",
        weightClass: (r.user.profile?.weightClass || "83 KG").replace("WC_", "") + (r.user.profile?.weightClass?.includes("KG") ? "" : " KG"),
        gender,
        club: r.user.profile?.club?.name || "Gujarat State Unit",
        state: r.user.profile?.club?.state || "Gujarat",
        squat: r.bestSquat || 0,
        bench: r.bestBench || 0,
        deadlift: r.bestDeadlift || 0,
        total: r.total || 0,
        dots: r.ipfGlPoints || 0,
        recordsHeld: [
          `Best total: ${r.total} KG`,
          `SQ ${r.bestSquat || 0} / BP ${r.bestBench || 0} / DL ${r.bestDeadlift || 0}`,
        ],
        honors: [],
        image: r.user.image || null,
        licenseNumber: "",
        isNationalChampion: false,
      };
    });
  } catch (err) {
    console.warn("Could not query spotlight athletes from DB:", err);
    return undefined; // Falls back to DEFAULT_SPOTLIGHT_ATHLETES inside AthleteSpotlight component
  }
}

export default async function Home() {
  const [stats, eventsData, liveChampionshipRes, spotlightAthletes, leaderboard] = await Promise.all([
    getStats(),
    getEventsData(),
    getHomeLiveChampionshipDataAction().catch(() => ({ success: false as const, data: undefined })),
    getSpotlightAthletesData(),
    getLeaderboardData().catch(() => ({ MEN: {}, WOMEN: {} }) as LeaderboardData),
  ])

  return (
    <main className="flex min-h-screen w-full flex-col items-center bg-gym-black relative">
      <Hero />
      <LiveMeetCountdownTicker initialEvents={eventsData.events} />
      <WelcomeFederation />
      <PowerStats initialStats={stats} />
      <AthleteSpotlight initialAthletes={spotlightAthletes} />
      <Philosophy />
      <Services />
      <HomeLiveResultsWidget initialData={liveChampionshipRes.success ? liveChampionshipRes.data : undefined} />
      <Leaderboard data={leaderboard} />
      <Events 
        initialEvents={eventsData.events} 
        initialAnnouncements={eventsData.announcements} 
      />
    </main>
  )
}
