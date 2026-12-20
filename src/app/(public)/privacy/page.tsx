import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Lock, Mail, ArrowLeft } from "lucide-react";
import { ORG } from "@/lib/org";
import { getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Privacy Policy | ${ORG.name}`,
  description: `How ${ORG.name} collects, stores, and protects athlete registration, meet entry, and verification data under applicable Indian data protection standards.`,
};

export default function PrivacyPolicyPage() {
  const siteUrl = getSiteUrl();

  return (
    <div className="min-h-screen bg-gym-bg pt-28 pb-20 text-white">
      <div className="mx-auto max-w-4xl px-4 sm:px-8">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-gym-primary transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>

        <div className="mb-10 rounded-3xl border border-white/10 bg-[#120402]/80 p-8 sm:p-10 shadow-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-gym-primary/30 bg-gym-primary/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-gym-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            Data Protection &amp; DPDP Compliance
          </div>
          <h1 className="font-heading text-3xl sm:text-5xl font-black uppercase tracking-tight text-white">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            Last updated: December 2026 &bull; Applies to <span className="text-white font-semibold">{ORG.name}</span> ({siteUrl})
          </p>
        </div>

        <div className="space-y-8 rounded-3xl border border-white/10 bg-white/[0.02] p-8 sm:p-10 text-sm leading-relaxed text-gray-300">
          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              1. Information We Collect
            </h2>
            <p className="mb-3">
              When you register as an athlete, official, or member on {ORG.name}, we collect only the information needed to administer memberships, championship entries, weigh-ins, and verified competition results:
            </p>
            <ul className="list-disc pl-6 space-y-1.5 text-gray-300">
              <li>Account &amp; identity details: full name, email address, phone/WhatsApp number, date of birth, gender, weight class, and club/district affiliation.</li>
              <li>Competition &amp; licensing records: meet entries, attempt weights, referee decisions, official totals, GL/DOTS points, and verification codes.</li>
              <li>Payment references: transaction IDs or UPI UTR numbers submitted for membership or championship fees (we never store raw card numbers or UPI PINs).</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              2. How We Use Your Data
            </h2>
            <ul className="list-disc pl-6 space-y-1.5 text-gray-300">
              <li>Authenticating your account via secure password hashing and email OTP verification.</li>
              <li>Generating digital athlete ID cards, competition certificates, and public QR verification pages for earned credentials.</li>
              <li>Running live meet scoring, flight sorting, weigh-in classification, and official state/club leaderboards.</li>
              <li>Sending essential account OTPs, meet confirmations, and administrative notices.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              3. Public vs. Private Information
            </h2>
            <p>
              Private contact details (email addresses, phone numbers, home addresses, and payment references) are never exposed on public leaderboards, live spectator broadcasts, or QR verification pages. Public results display only competitor name, division, weight class, lifted weights, and verified federation ID.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              4. Security &amp; Retention
            </h2>
            <p className="flex items-start gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-gym-primary mt-1" />
              <span>
                All passwords are hashed with bcrypt, admin and referee routes enforce server-side role verification, and database communication uses encrypted TLS connections. Competition historical records are retained for athletic ranking integrity unless removal is legally required.
              </span>
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              5. Your Rights &amp; Account Deletion
            </h2>
            <p className="mb-3">
              In alignment with India&apos;s Digital Personal Data Protection (DPDP) Act principles, registered users may review or update profile details from Dashboard Settings, or submit an account deletion request at any time.
            </p>
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-gray-300">
                <Mail className="h-4 w-4 text-gym-primary shrink-0" />
                <span>Grievance &amp; Privacy Desk: <strong className="text-white">{ORG.email}</strong> &bull; {ORG.whatsapp}</span>
              </div>
              <Link href="/refund-policy" className="text-xs font-bold uppercase tracking-wider text-gym-primary hover:underline">
                View Refund Policy &rarr;
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
