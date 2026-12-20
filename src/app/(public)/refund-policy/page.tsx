import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, ArrowLeft } from "lucide-react";
import { ORG } from "@/lib/org";

export const metadata: Metadata = {
  title: `Refund & Cancellation Policy | ${ORG.name}`,
  description: `Clear refund and cancellation rules for athlete memberships, championship entry fees, and coaching plans on ${ORG.name}.`,
};

export default function RefundPolicyPage() {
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
            <CreditCard className="h-3.5 w-3.5" />
            Payments &amp; Settlements
          </div>
          <h1 className="font-heading text-3xl sm:text-5xl font-black uppercase tracking-tight text-white">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            Last updated: December 2026 &bull; {ORG.name}
          </p>
        </div>

        <div className="space-y-8 rounded-3xl border border-white/10 bg-white/[0.02] p-8 sm:p-10 text-sm leading-relaxed text-gray-300">
          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              1. Championship Entry Fees
            </h2>
            <ul className="list-disc pl-6 space-y-1.5 text-gray-300">
              <li>Cancellations requested at least 7 days prior to the published registration deadline are eligible for a full refund or transfer to the next sanctioned meet.</li>
              <li>Withdrawals after lot draw or weigh-in closure are non-refundable unless the event itself is postponed or cancelled by {ORG.name}.</li>
              <li>If a meet is cancelled by the organizing body, 100% of verified entry fees will be refunded within 7–10 business days.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              2. Annual Athlete Membership &amp; Licensing
            </h2>
            <p>
              Annual federation membership fees become active once your digital Federation ID is issued. Duplicate payments or failed payment captures (where your account was debited without activation) are refunded in full after verification of the payment gateway ID or UPI UTR reference.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              3. Coaching Plans
            </h2>
            <p>
              Monthly coaching subscriptions may be cancelled prior to the next billing cycle with no recurring lock-in. Already-delivered monthly programming cycles are non-refundable once personalized programming has started.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold uppercase text-white mb-3">
              4. How to Request a Refund
            </h2>
            <p>
              Share your registered email, Athlete ID, meet name, and Razorpay/Stripe payment ID or UPI UTR reference at <strong className="text-white">{ORG.email}</strong> or WhatsApp <strong className="text-white">{ORG.whatsapp}</strong>. Verified refunds are processed back to the original payment source within 7 business days.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
