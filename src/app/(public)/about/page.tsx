import { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { readSiteContent } from "@/lib/site-content";
import { ORG } from "@/lib/org";
import { Calendar, Landmark, Mail, MapPin, Medal, Phone, ShieldCheck, Target, Trophy, Users, Zap } from "lucide-react";
import type { AboutData } from "@/components/admin/AboutEditor";
import { PageNavigation } from "@/components/ui/PageNavigation";

export const metadata: Metadata = {
  title: `About | ${ORG.name}`,
  description: `About ${ORG.name}: meets, state records, referees and coaching for powerlifting in Gujarat.`,
  alternates: { canonical: "/about" },
};

// Everything on this page comes from Admin → About, so the association
// controls what is published. Sections with no content are not shown.
const EMPTY: AboutData = {
  hero: { badge: "", title: ORG.name, subtitle: "", description: "" },
  mission: { motto: "", missionStatement: "", visionStatement: "", pillars: [] },
  timeline: [],
  honors: [],
  governance: {
    headquarters: "",
    secretariatEmail: ORG.email,
    secretariatPhone: ORG.whatsapp,
    affiliatedUnitsCount: "",
    registeredAthletes: "",
    presidentOffice: "",
    secgenOffice: "",
  },
};

const getAboutData = unstable_cache(
  async (): Promise<AboutData> => {
    const data = await readSiteContent<Partial<AboutData>>("about", EMPTY);
    return {
      hero: { ...EMPTY.hero, ...(data.hero || {}) },
      mission: { ...EMPTY.mission, ...(data.mission || {}) },
      timeline: Array.isArray(data.timeline) ? data.timeline : [],
      honors: Array.isArray(data.honors) ? data.honors : [],
      governance: { ...EMPTY.governance, ...(data.governance || {}) },
    };
  },
  ["public-about-data"],
  { revalidate: 60, tags: ["about"] },
);

const PILLAR_ICONS: Record<string, typeof ShieldCheck> = { ShieldCheck, Zap, Trophy, Landmark, Target, Users };

export default async function AboutPage() {
  const about = await getAboutData();
  const g = about.governance;
  const office = [
    g.presidentOffice && { label: "President", value: g.presidentOffice },
    g.secgenOffice && { label: "General Secretary", value: g.secgenOffice },
  ].filter(Boolean) as { label: string; value: string }[];
  const figures = [
    g.affiliatedUnitsCount && { label: "Affiliated units", value: g.affiliatedUnitsCount },
    g.registeredAthletes && { label: "Registered athletes", value: g.registeredAthletes },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="min-h-screen bg-gym-black text-white">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-white/5 pb-16 pt-36 md:pb-20 md:pt-44">
        <div className="pointer-events-none absolute left-1/2 top-1/4 -z-10 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gym-primary/15 blur-[120px]" />
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center px-6 text-center md:px-12">
          <PageNavigation breadcrumbs={[{ label: "Home", href: "/" }, { label: "About" }]} />
          {about.hero.badge && (
            <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-gym-primary/35 bg-gym-primary/10 px-4 py-1.5">
              <Landmark className="h-4 w-4 shrink-0 text-gym-primary" />
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-gym-primary sm:text-sm">
                {about.hero.badge}
              </span>
            </div>
          )}
          <h1 className="font-heading text-4xl font-black uppercase leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">
            {about.hero.title || ORG.name}
          </h1>
          {about.hero.subtitle && (
            <p className="mt-5 max-w-3xl text-base font-semibold text-gray-200 sm:text-lg">{about.hero.subtitle}</p>
          )}
          {about.hero.description && (
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-gray-300 sm:text-base">{about.hero.description}</p>
          )}
        </div>
      </section>

      {/* Mission */}
      {(about.mission.missionStatement || about.mission.visionStatement || about.mission.pillars.length > 0) && (
        <section className="border-b border-white/5 py-16">
          <div className="mx-auto max-w-6xl px-6 md:px-12">
            {about.mission.motto && (
              <p className="mb-8 text-center font-heading text-2xl font-bold italic text-gray-100">
                &ldquo;{about.mission.motto}&rdquo;
              </p>
            )}
            <div className="grid gap-6 md:grid-cols-2">
              {about.mission.missionStatement && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
                  <h2 className="mb-2 font-heading text-xl font-bold uppercase">Our mission</h2>
                  <p className="text-sm leading-relaxed text-gray-300">{about.mission.missionStatement}</p>
                </div>
              )}
              {about.mission.visionStatement && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
                  <h2 className="mb-2 font-heading text-xl font-bold uppercase">Our vision</h2>
                  <p className="text-sm leading-relaxed text-gray-300">{about.mission.visionStatement}</p>
                </div>
              )}
            </div>
            {about.mission.pillars.length > 0 && (
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {about.mission.pillars.map((p) => {
                  const Icon = PILLAR_ICONS[p.icon] || ShieldCheck;
                  return (
                    <div key={p.id} className="rounded-2xl border border-white/10 bg-black/40 p-5">
                      <Icon className="mb-3 h-5 w-5 text-gym-primary" />
                      <h3 className="font-bold text-white">{p.title}</h3>
                      <p className="mt-1 text-sm text-gray-400">{p.desc}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* History */}
      {about.timeline.length > 0 && (
        <section id="timeline" className="border-b border-white/5 py-16">
          <div className="mx-auto max-w-4xl px-6 md:px-12">
            <h2 className="mb-8 flex items-center gap-2 font-heading text-2xl font-bold uppercase">
              <Calendar className="h-5 w-5 text-gym-primary" /> History
            </h2>
            <ol className="space-y-5 border-l border-white/10 pl-6">
              {about.timeline.map((t, i) => (
                <li key={`${t.year}-${i}`}>
                  <span className="font-mono text-sm font-bold text-gym-primary">{t.year}</span>
                  <h3 className="font-bold text-white">{t.title}</h3>
                  <p className="text-sm text-gray-400">{t.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* Honours */}
      {about.honors.length > 0 && (
        <section id="honors" className="border-b border-white/5 py-16">
          <div className="mx-auto max-w-6xl px-6 md:px-12">
            <h2 className="mb-8 flex items-center gap-2 font-heading text-2xl font-bold uppercase">
              <Medal className="h-5 w-5 text-gym-primary" /> Honours
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {about.honors.map((h) => (
                <div key={h.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                  <div className="font-heading text-3xl font-black text-gym-primary">{h.count}</div>
                  <h3 className="font-bold text-white">{h.title}</h3>
                  <p className="mt-1 text-sm text-gray-400">{h.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Governance & contact */}
      <section id="governance" className="py-16">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 md:grid-cols-2 md:px-12">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
            <h2 className="mb-4 font-heading text-xl font-bold uppercase">Contact</h2>
            <ul className="space-y-3 text-sm text-gray-300">
              {g.headquarters && (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 text-gym-primary" /> {g.headquarters}
                </li>
              )}
              {g.secretariatEmail && (
                <li className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-gym-primary" />
                  <a href={`mailto:${g.secretariatEmail}`} className="hover:text-white">{g.secretariatEmail}</a>
                </li>
              )}
              {g.secretariatPhone && (
                <li className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-gym-primary" />
                  <a href={`tel:${g.secretariatPhone.replace(/\s+/g, "")}`} className="hover:text-white">{g.secretariatPhone}</a>
                </li>
              )}
            </ul>
          </div>
          {(office.length > 0 || figures.length > 0) && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
              <h2 className="mb-4 font-heading text-xl font-bold uppercase">Office bearers</h2>
              <dl className="space-y-3 text-sm">
                {[...office, ...figures].map((row) => (
                  <div key={row.label} className="flex justify-between gap-4 border-b border-white/5 pb-2">
                    <dt className="text-gray-400">{row.label}</dt>
                    <dd className="text-right font-semibold text-white">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
