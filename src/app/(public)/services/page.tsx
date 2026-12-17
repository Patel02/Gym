import { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { readSiteContent } from "@/lib/site-content";
import ServicesView from "@/components/services/ServicesView";
import type { ServicesData } from "@/actions/services.actions";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Official Federation Services & Accreditation • Indian Powerlifting Federation",
  description: "Official athlete sanctioning, referee certification clinics, state affiliation, and championship equipment rental.",
  alternates: { canonical: "/services" },
};

const getServicesData = unstable_cache(
  async (): Promise<ServicesData> => {
    try {
      return await readSiteContent<ServicesData>("services", {
        hero: {
          badge: "Federation Governance & Portfolios",
          title: "Federation Services",
          subtitle: "& Accreditation",
          desc: "Supporting athletes, state bodies, certified officials, and strength gyms nationwide.",
        },
        services: [],
        cta: {
          tag: "Secretariat Helpdesk",
          title: "Need Assistance With Affiliation or Licenses?",
          desc: "Connect directly with the Federation Administration on WhatsApp.",
          waMessage: "Hi Federation Secretariat, I need assistance regarding federation services.",
        },
      });
    } catch {
      return {
        hero: {
          badge: "Federation Governance & Portfolios",
          title: "Federation Services",
          subtitle: "& Accreditation",
          desc: "Supporting athletes, state bodies, certified officials, and strength gyms nationwide.",
        },
        services: [],
        cta: {
          tag: "Secretariat Helpdesk",
          title: "Need Assistance With Affiliation or Licenses?",
          desc: "Connect directly with the Federation Administration on WhatsApp.",
          waMessage: "Hi Federation Secretariat, I need assistance regarding federation services.",
        },
      };
    }
  },
  ["public-services-data"],
  { revalidate: 60, tags: ["services"] }
);

export default async function ServicesPage() {
  const servicesData = await getServicesData();

  return <ServicesView initialData={servicesData} />;
}
