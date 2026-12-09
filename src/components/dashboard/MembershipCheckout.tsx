"use client";

import { CreditCard, MessageCircle, Scale } from "lucide-react";
import Link from "next/link";

type MembershipCheckoutProps = {
  userRole?: string;
  userEmail?: string | null;
};

const FEDERATION_WHATSAPP_NUMBER = "917043951377";

export function MembershipCheckout({
  userRole,
  userEmail,
}: MembershipCheckoutProps = {}) {
  const isReferee = userRole === "REFEREE";
  const supportText = encodeURIComponent(
    `Hello WPI Gujarat Federation Support, I would like to activate my Annual Federation Pass (₹1,500/year).${userEmail ? ` Account Email: ${userEmail}` : ""}`,
  );
  const whatsappHref = `https://wa.me/${FEDERATION_WHATSAPP_NUMBER}?text=${supportText}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#151515] to-[#0a0a0a] p-6 shadow-2xl">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-bold uppercase tracking-wider text-white">
          Activate Federation Pass
        </h2>

        <span className="rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-400">
          Annual
        </span>
      </div>

      <p className="mb-5 text-sm text-gray-400">
        ₹1,500 / year. Access to eligible federation membership benefits.
      </p>

      {isReferee && (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <p className="font-semibold text-amber-300">
            Official Referee Account
          </p>
          <p className="mt-1 leading-5 text-amber-100/80">
            Technical officials do not need an Athlete Pass to officiate meets.
            Use the Referee Console for officiating duties.
          </p>
          <Link
            href="/referee/dashboard"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200 transition-colors hover:bg-amber-400 hover:text-black"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Open Referee Console</span>
          </Link>
        </div>
      )}

      <div
        role="status"
        className="rounded-xl border border-white/10 bg-white/5 p-4"
      >
        <div className="mb-2 flex items-center gap-2 text-white">
          <CreditCard className="h-5 w-5 text-orange-400" />
          <span className="font-semibold">
            Online payment temporarily unavailable
          </span>
        </div>

        <p className="text-sm leading-6 text-gray-400">
          We are securing the membership payment process. No payment has been
          taken. Please contact federation support until secure checkout is
          available.
        </p>
      </div>

      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-bold uppercase tracking-widest text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-black"
      >
        <MessageCircle className="h-4 w-4" />
        <span>Contact Federation Support</span>
      </a>
    </div>
  );
}
