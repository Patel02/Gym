import { auth } from "@/auth";
import AboutEditor, { AboutData } from "@/components/admin/AboutEditor";
import { PageNavigation } from "@/components/ui/PageNavigation";
import { readSiteContent } from "@/lib/site-content";
import { unstable_cache } from "next/cache";
import { redirect } from "next/navigation";

export const revalidate = 30;

const getCachedAboutData = unstable_cache(
  async (): Promise<AboutData> => {
    return readSiteContent<AboutData>("about", {
      mission: "",
      vision: "",
      pillars: [],
      timeline: [],
      hallOfGlory: [],
      secretariat: [],
    } as unknown as AboutData);
  },
  ["federation-about-data-cache"],
  { revalidate: 30, tags: ["about"] }
);

export default async function AdminAboutPage() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  const aboutData = await getCachedAboutData();

  return (
    <div className="min-h-screen bg-gym-black px-6 pb-20 pt-32 sm:pt-36 lg:pt-40 text-white md:px-12">
      <div className="mx-auto max-w-5xl">
        {/* Navigation Breadcrumb */}
        <PageNavigation
          backHref="/admin"
          backLabel="Back to Command Center"
          breadcrumbs={[
            { label: "Admin Hub", href: "/admin" },
            { label: "About Page Editor" },
          ]}
          badge="CMS Content"
          className="mb-8"
        />

        {/* Interactive Editor */}
        <AboutEditor initialData={aboutData} />
      </div>
    </div>
  );
}
