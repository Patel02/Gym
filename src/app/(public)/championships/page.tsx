import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { readSiteContent } from "@/lib/site-content";
import ChampionshipsView from "@/components/championships/ChampionshipsView";
import type { MeetItem } from "@/components/admin/EventsManager";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "National Championships 2026 | Indian Powerlifting Federation",
  description: "Official IPF-sanctioned National Powerlifting Championships 2026 calendar, weight classes, divisions, MQT qualifying totals, and WhatsApp entry registration.",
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
