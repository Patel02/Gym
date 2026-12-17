import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CreateOrderSchema = z.object({
  paymentType: z.enum(["membership", "meet_registration", "saas_subscription"]),
  eventId: z.string().optional(),
  planType: z.enum(["MONTHLY", "SIX_MONTH", "YEARLY"]).optional(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON request." }, { status: 400 });
  }

  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid checkout parameters." }, { status: 400 });
  }

  const { paymentType, eventId, planType = "MONTHLY" } = parsed.data;
  let amountInr = 1500;
  let description = "WPI Gujarat Annual Athlete Federation Pass";

  if (paymentType === "meet_registration") {
    if (!eventId) {
      return NextResponse.json({ success: false, error: "Missing championship eventId." }, { status: 400 });
    }
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { title: true, entryFee: true },
    });
    if (!event) {
      return NextResponse.json({ success: false, error: "Selected meet not found." }, { status: 404 });
    }
    amountInr = Math.max(0, Math.round(event.entryFee || 0));
    description = `Meet Entry: ${event.title}`;
  } else if (paymentType === "saas_subscription") {
    amountInr = planType === "YEARLY" ? 26999 : planType === "SIX_MONTH" ? 14999 : 2999;
    description = `Federation SaaS License (${planType})`;
  }

  if (amountInr <= 0) {
    return NextResponse.json({
      success: true,
      provider: "free",
      amountInr: 0,
      description,
    });
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

  // 1. Prefer Razorpay Orders API when configured
  const rzpKey = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const rzpSecret = process.env.RAZORPAY_KEY_SECRET;
  if (rzpKey && rzpSecret) {
    try {
      const authHeader = Buffer.from(`${rzpKey}:${rzpSecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountInr * 100,
          currency: "INR",
          receipt: `${paymentType}_${session.user.id.slice(-8)}_${Date.now()}`,
          notes: {
            userId: session.user.id,
            paymentType,
            eventId: eventId || "",
            planType,
          },
        }),
      });
      if (rzpRes.ok) {
        const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };
        return NextResponse.json({
          success: true,
          provider: "razorpay",
          keyId: rzpKey,
          orderId: order.id,
          amountPaise: order.amount,
          currency: order.currency,
          amountInr,
          description,
        });
      }
    } catch (err) {
      console.warn("[Payments] Razorpay order creation failed, checking Stripe fallback:", err);
    }
  }

  // 2. Fallback to Stripe Checkout Session when configured
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (stripeKey) {
    try {
      const params = new URLSearchParams({
        mode: "payment",
        success_url: `${appUrl}/dashboard?payment=success`,
        cancel_url: `${appUrl}/dashboard?payment=cancelled`,
        "line_items[0][price_data][currency]": "inr",
        "line_items[0][price_data][product_data][name]": description,
        "line_items[0][price_data][unit_amount]": String(amountInr * 100),
        "line_items[0][quantity]": "1",
        "metadata[userId]": session.user.id,
        "metadata[paymentType]": paymentType,
        "metadata[planType]": planType,
      });
      if (eventId) params.set("metadata[eventId]", eventId);
      if (session.user.email) params.set("customer_email", session.user.email);

      const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      if (stripeRes.ok) {
        const stripeSession = (await stripeRes.json()) as { id: string; url?: string };
        if (stripeSession.url) {
          return NextResponse.json({
            success: true,
            provider: "stripe",
            sessionId: stripeSession.id,
            checkoutUrl: stripeSession.url,
            amountInr,
            description,
          });
        }
      }
    } catch (err) {
      console.warn("[Payments] Stripe session creation failed:", err);
    }
  }

  // 3. No online payment gateway keys configured -> clean manual UPI reference flow
  return NextResponse.json({
    success: true,
    provider: "manual_upi",
    amountInr,
    description,
    message:
      "Online gateway keys are not active yet. Submit your UPI transaction UTR below for admin verification.",
  });
}
