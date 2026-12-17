"use client";

import { useState } from "react";
import { CheckCircle2, CreditCard, Loader2, MessageCircle, Scale, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { submitManualMembershipUtrAction } from "@/actions/membership.actions";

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
  const [isLoading, setIsLoading] = useState(false);
  const [utr, setUtr] = useState("");
  const [showManualUpi, setShowManualUpi] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const supportText = encodeURIComponent(
    `Hello WPI Gujarat Federation Support, I would like to activate my Annual Federation Pass (₹1,500/year).${userEmail ? ` Account Email: ${userEmail}` : ""}`,
  );
  const whatsappHref = `https://wa.me/${FEDERATION_WHATSAPP_NUMBER}?text=${supportText}`;

  const handleOnlineCheckout = async () => {
    setIsLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentType: "membership" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Checkout initialization failed." });
        return;
      }

      if (data.provider === "stripe" && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      if (data.provider === "razorpay" && data.orderId) {
        setFeedback({
          type: "success",
          text: `Razorpay order ${data.orderId} initialized (₹${data.amountInr}). Complete payment or submit your UTR below.`,
        });
        setShowManualUpi(true);
        return;
      }

      setShowManualUpi(true);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error starting checkout. Please try UPI UTR submission or WhatsApp support.",
      });
      setShowManualUpi(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFeedback(null);
    const res = await submitManualMembershipUtrAction({ utrReference: utr });
    setIsLoading(false);
    if (res.success) {
      setFeedback({
        type: "success",
        text: res.message || "UTR submitted for admin verification.",
      });
      setUtr("");
    } else {
      setFeedback({
        type: "error",
        text: res.error || "Could not submit UTR.",
      });
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#151515] to-[#0a0a0a] p-6 shadow-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold uppercase tracking-wider text-white">
          Activate Federation Pass
        </h2>

        <span className="rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-400">
          Annual
        </span>
      </div>

      <p className="text-sm text-gray-400">
        ₹1,500 / year. Official athlete sanctioning, state rankings &amp; digital federation ID card.
      </p>

      {isReferee && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <p className="font-semibold text-amber-300">Official Referee Account</p>
          <p className="mt-1 leading-5 text-amber-100/80">
            Technical officials do not need an Athlete Pass to officiate meets. Use the Referee Console for officiating duties.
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

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-300"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}

      <button
        type="button"
        disabled={isLoading}
        onClick={handleOnlineCheckout}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gym-primary to-orange-600 px-4 py-3 text-xs font-black uppercase tracking-widest text-black shadow-lg transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer"
      >
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
        <span>{isLoading ? "Initializing Checkout..." : "Pay ₹1,500 & Activate Pass"}</span>
      </button>

      {showManualUpi && (
        <form onSubmit={handleSubmitUtr} className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Submit UPI / Bank UTR Reference</span>
          </div>
          <input
            type="text"
            value={utr}
            onChange={(e) => setUtr(e.target.value)}
            placeholder="e.g. 429108475123 (min 6 chars)"
            required
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-gray-500 focus:border-gym-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || utr.trim().length < 6}
            className="w-full rounded-lg bg-white/10 hover:bg-white/20 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            Submit UTR for Admin Approval
          </button>
        </form>
      )}

      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-bold uppercase tracking-widest text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-black"
      >
        <MessageCircle className="h-4 w-4" />
        <span>Contact Federation Support</span>
      </a>
    </div>
  );
}
