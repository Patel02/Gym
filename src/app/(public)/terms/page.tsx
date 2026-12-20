import type { Metadata } from "next";
import Link from "next/link";
import { Scale, ArrowLeft } from "lucide-react";
import { ORG } from "@/lib/org";
import { getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Terms & Conditions | ${ORG.name}`,
  description: `Official terms of service, competition eligibility rules, and platform usage conditions for ${ORG.name}.`,
};

export default function TermsPage() {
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
            <Scale className="h-3.5 w-3.5" />
            Platform Rules &amp; Eligibility
          </div>
          <h1 className="font-heading text-3xl sm:text-5xl font-black uppercase tracking-tight text-white">
            Terms &amp; Conditions
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            Effective: December 2026 &bull; Operated by <span className="text-white font-semibold">{ORG.name}</span> ({siteUrl})
          </p>
        </div>

        <div className="space-y-8 rounded-3xl border border-white/10 bg-white/[0.02] p-8 sm:p-10 text-sm leading-relaxed text-gray-300">
          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              1. Acceptance &amp; Account Accuracy
            </h2>
            <p>
              By creating an account or registering for an event through {ORG.name}, you confirm that all personal details (full name, date of birth, gender, weight class, and club details) are accurate. Misrepresentation of age division, weight category, or identity may result in disqualification from sanctioned competitions.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              2. Competition &amp; Technical Governance
            </h2>
            <ul className="list-disc pl-6 space-y-1.5 text-gray-300">
              <li>All sanctioned meets follow published IPF technical lifting rules and approved equipment standards.</li>
              <li>Platform referee and jury decisions recorded during live competition are binding subject to official protest procedures at the venue.</li>
              <li>Athletes participate at their own physical risk and are advised to maintain medical fitness before maximum-effort competition.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              3. Coaching &amp; Wellness Disclaimer
            </h2>
            <p>
              Training splits, nutrition guidelines, and lifestyle wellness plans showcased through partner coaches are strictly for educational and athletic conditioning purposes. They do not constitute medical diagnosis, prescription, or clinical treatment. Always consult a qualified physician for medical or hormonal conditions.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              4. Verification Credentials &amp; Prohibited Use
            </h2>
            <p>
              Digital ID cards, competition certificates, and QR verification codes remain the official property of {ORG.name}. Forgery, unauthorized scraping, or interference with live broadcast endpoints is prohibited and may lead to permanent account suspension.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              5. Governing Law &amp; Contact
            </h2>
            <p>
              These terms are governed by the laws of India with jurisdiction in Gujarat. Questions regarding these terms may be directed to <strong className="text-white">{ORG.email}</strong> or <strong className="text-white">{ORG.whatsapp}</strong>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
