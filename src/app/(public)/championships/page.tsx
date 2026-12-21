import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { readSiteContent } from "@/lib/site-content";
import ChampionshipsView from "@/components/championships/ChampionshipsView";
import type { MeetItem } from "@/components/admin/EventsManager";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "2027 Championship Calendar | WPI Association of Gujarat",
  description: "Official 2027 State & National Powerlifting Championships calendar, weight classes, divisions, and athlete entry registration.",
  alternates: { canonical: "/championships" },
};

const getMeets = unstable_cache(
  async (): Promise<MeetItem[]> => {
    try {
      const parsed = await readSiteContent<{ events?: MeetItem[] }>("events", { events: [] });
      return parsed.events || [];
    } catch (error) {
      console.error("Failed to load federation events:", error);
      return [];
    }
  },
  ["public-championships-meets"],
  { revalidate: 60, tags: ["events"] }
);

export default async function ChampionshipsPage() {
  const meets = await getMeets();

  return <ChampionshipsView initialMeets={meets} />;
}
