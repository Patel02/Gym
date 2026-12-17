import { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { readSiteContent } from "@/lib/site-content";
import FacilityView from "@/components/facility/FacilityView";
import type { FacilityData } from "@/actions/facility.actions";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "National High-Performance Training Facility & Platforms • Indian Powerlifting Federation",
  description:
    "8 IPF competition platforms, Eleiko & Rogue combo racks, calibrated steel discs, specialty bars, recovery cold plunge, and training access passes.",
  alternates: { canonical: "/facility" },
};

const DEFAULT_FACILITY_DATA: FacilityData = {
  hero: {
    badge: "High-Performance Platform Lab",
    title: "National Training",
    subtitle: "Facility & Platforms",
    desc: "India's premier strength destination designed specifically for Olympic-grade IPF powerlifting.",
    location: "Bengaluru & New Delhi Centers",
    hours: "Open Mon–Sat: 6:00 AM – 10:00 PM",
  },
  highlights: [],
  passes: [],
  cta: {
    tag: "Schedule A Visit & Platform Tour",
    title: "Want to Tour the Facility in Person?",
    desc: "Reach out on WhatsApp for a guided gym tour.",
    waMessage: "Hi Federation Team, I would like to schedule a tour of the training facility.",
  },
};

const getFacilityData = unstable_cache(
  async (): Promise<FacilityData> => {
    try {
      return await readSiteContent<FacilityData>("facility", DEFAULT_FACILITY_DATA);
    } catch {
      return DEFAULT_FACILITY_DATA;
    }
  },
  ["public-facility-data"],
  { revalidate: 60, tags: ["facility"] }
);

export default async function FacilityPage() {
  const facilityData = await getFacilityData();

  return <FacilityView initialData={facilityData} />;
}
