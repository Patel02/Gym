import { auth } from "@/auth";
import FacilityEditor from "@/components/admin/FacilityEditor";
import { PageNavigation } from "@/components/ui/PageNavigation";
import { readSiteContent } from "@/lib/site-content";
import { unstable_cache } from "next/cache";
import { redirect } from "next/navigation";
import type { FacilityData } from "@/actions/facility.actions";

export const revalidate = 30;

const getFacilityData = unstable_cache(
  async (): Promise<FacilityData> =>
    readSiteContent<FacilityData>("facility", {
      hero: {
        badge: "High-Performance Platform Lab",
        title: "National Training",
        subtitle: "Facility & Platforms",
        desc: "Official IPF competition platforms.",
        location: "Gujarat & National Centers",
        hours: "6:00 AM - 10:00 PM",
      },
      highlights: [],
      passes: [],
      cta: { tag: "", title: "", desc: "", waMessage: "" },
    }),
  ["federation-facility-cache"],
  { revalidate: 30, tags: ["facility"] }
);

export default async function AdminFacilityPage() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  const facilityData = await getFacilityData();

  return (
    <div className="min-h-screen bg-gym-black px-6 pb-20 pt-32 sm:pt-36 lg:pt-40 text-white md:px-12">
      <div className="mx-auto max-w-6xl">
        {/* Navigation Breadcrumb */}
        <PageNavigation
          backHref="/admin"
          backLabel="Back to Command Center"
          breadcrumbs={[
            { label: "Admin Hub", href: "/admin" },
            { label: "Facility & Passes Editor" },
          ]}
          badge="Gym Management"
          className="mb-8"
        />

        {/* Interactive Facility & Passes Editor */}
        <FacilityEditor initialData={facilityData} />
      </div>
    </div>
  );
}
