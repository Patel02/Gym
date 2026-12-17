import { auth } from "@/auth";
import ServicesEditor from "@/components/admin/ServicesEditor";
import { PageNavigation } from "@/components/ui/PageNavigation";
import { readSiteContent } from "@/lib/site-content";
import { unstable_cache } from "next/cache";
import { redirect } from "next/navigation";
import type { ServicesData } from "@/actions/services.actions";

export const revalidate = 30;

const getServicesData = unstable_cache(
  async (): Promise<ServicesData> =>
    readSiteContent<ServicesData>("services", {
      hero: {
        badge: "Federation Governance & Portfolios",
        title: "Federation Services",
        subtitle: "& Accreditation",
        desc: "Supporting athletes and affiliated bodies.",
      },
      services: [],
      cta: { tag: "", title: "", desc: "", waMessage: "" },
    }),
  ["federation-services-cache"],
  { revalidate: 30, tags: ["services"] }
);

export default async function AdminServicesPage() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  const servicesData = await getServicesData();

  return (
    <div className="min-h-screen bg-gym-black px-6 pb-20 pt-32 sm:pt-36 lg:pt-40 text-white md:px-12">
      <div className="mx-auto max-w-6xl">
        {/* Navigation Breadcrumb */}
        <PageNavigation
          backHref="/admin"
          backLabel="Back to Command Center"
          breadcrumbs={[
            { label: "Admin Hub", href: "/admin" },
            { label: "Coaching & Services Editor" },
          ]}
          badge="Coaching Engine"
          className="mb-8"
        />

        {/* Interactive Services Editor */}
        <ServicesEditor initialData={servicesData} />
      </div>
    </div>
  );
}
