import { errorMessage } from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { dispatchOpsAlert } from "@/lib/ops-alerts";
import type { MembershipPlan, SubscriptionPlan } from "@prisma/client";
import crypto from "crypto";

interface StripeSessionObject {
  id?: string;
  amount_total?: number | null;
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
  metadata?: {
    userId?: string;
    paymentType?: string;
    planType?: string;
    eventId?: string;
  } | null;
}

interface StripeSubscriptionObject {
  id?: string;
  status?: string;
  customer_email?: string | null;
}

interface StripeInvoiceObject {
  customer_email?: string | null;
}

interface StripeWebhookPayload {
  type?: string;
  data?: {
    object?: StripeSessionObject & StripeSubscriptionObject & StripeInvoiceObject;
  };
}

export const dynamic = "force-dynamic";

// ─────────────────────────────────────────────────────────────────────────────
// STRIPE PRODUCTION WEBHOOK — Stripe-Signature HMAC-SHA256 Verification
// ─────────────────────────────────────────────────────────────────────────────

const STRIPE_WEBHOOK_SECRET =
  process.env.STRIPE_WEBHOOK_SECRET || "";

/**
 * Stripe uses a timestamp-based signature to prevent replay attacks.
 * Format: "t=TIMESTAMP,v1=SIGNATURE"
 */
function verifyStripeSignature(rawBody: string, sigHeader: string, secret: string): boolean {
  if (!secret) {
    return process.env.NODE_ENV !== "production"; // Allow unsigned only when no secret is configured in dev
  }
  if (!sigHeader) {
    return false;
  }

  try {
    const parts = sigHeader.split(",").reduce<Record<string, string>>((acc, part) => {
      const [key, val] = part.split("=");
      acc[key] = val;
      return acc;
    }, {});

    const timestamp = parts["t"];
    const v1Sig = parts["v1"];

    if (!timestamp || !v1Sig) return false;

    // Replay attack guard — reject if webhook is older than 5 minutes
    const webhookAge = Math.abs(Date.now() / 1000 - parseInt(timestamp));
    if (webhookAge > 300) {
      console.warn(`[Stripe Webhook] ⚠️ Stale webhook rejected (age: ${webhookAge}s)`);
      return false;
    }

    const signedPayload = `${timestamp}.${rawBody}`;
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(signedPayload)
      .digest("hex");

    return crypto.timingSafeEqual(
      Buffer.from(expectedSig, "hex"),
      Buffer.from(v1Sig, "hex")
    );
  } catch {
    return false;
  }
}

function generateWpiCardNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `WPI-${year}-${rand}`;
}

export async function POST(req: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: "Cannot read request body" }, { status: 400 });
  }

  // ── 1. Signature Verification ────────────────────────────────────────────
  const sigHeader = req.headers.get("stripe-signature") || "";
  if (!verifyStripeSignature(rawBody, sigHeader, STRIPE_WEBHOOK_SECRET)) {
    console.error("[Stripe Webhook] ❌ Invalid or missing signature");
    void dispatchOpsAlert({
      key: "WEBHOOK_STRIPE_REJECTED",
      severity: "CRITICAL",
      title: "Stripe webhook rejected (invalid or missing signature)",
      summary: "Stripe-Signature HMAC or 5-minute replay check failed on /api/webhooks/stripe.",
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let stripeEvent: StripeWebhookPayload;
  try {
    stripeEvent = JSON.parse(rawBody) as StripeWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType: string = stripeEvent?.type || "";
  const dataObject = stripeEvent?.data?.object || {};

  console.log(`[Stripe Webhook] ✅ Received event: ${eventType}`);

  // ── 2. Route by Stripe event type ────────────────────────────────────────
  try {
    if (eventType === "checkout.session.completed") {
      await handleCheckoutCompleted(dataObject);
    } else if (eventType === "customer.subscription.updated") {
      await handleSubscriptionUpdated(dataObject);
    } else if (eventType === "customer.subscription.deleted") {
      await handleSubscriptionCancelled(dataObject);
    } else if (eventType === "invoice.payment_succeeded") {
      await handleInvoicePaid(dataObject);
    }
  } catch (err: unknown) {
    const msg = errorMessage(err);
    console.error(`[Stripe Webhook] ❌ Handler error for ${eventType}:`, msg);
    void dispatchOpsAlert({
      key: "WEBHOOK_STRIPE_ERROR",
      severity: "CRITICAL",
      title: `Stripe webhook handler error (${eventType || "unknown"})`,
      summary: msg || "Unhandled error in /api/webhooks/stripe.",
      context: { eventType },
    });
    return NextResponse.json({ error: "Internal handler error" }, { status: 500 });
  }

  return NextResponse.json({ success: true, eventType });
}

// ─────────────────────────────────────────────────────────────────────────────
// STRIPE EVENT HANDLERS
// ─────────────────────────────────────────────────────────────────────────────

async function handleCheckoutCompleted(session: StripeSessionObject) {
  const email = session?.customer_details?.email || session?.customer_email || "";
  const metadata = session?.metadata || {};
  const metadataUserId = typeof metadata?.userId === "string" ? metadata.userId.trim() : "";
  const paymentType = metadata?.paymentType || "membership";
  const planType = metadata?.planType || "MONTHLY";
  const eventId = metadata?.eventId || "";
  const stripeSessionId = session?.id || "";
  const amountTotal = (session?.amount_total || 0) / 100; // cents → INR equivalent

  if (stripeSessionId) {
    const existingAudit = await prisma.auditLog.findFirst({
      where: { entityType: "PAYMENT_WEBHOOK", entityId: `stripe:${stripeSessionId}` },
      select: { id: true },
    });
    if (existingAudit) {
      console.log(`[Stripe Webhook] ⏭️ Idempotent skip — session already processed: ${stripeSessionId}`);
      return;
    }
  }

  const user = metadataUserId
    ? await prisma.user.findUnique({ where: { id: metadataUserId } })
    : email
      ? await prisma.user.findUnique({ where: { email: email.toLowerCase() } })
      : null;
  if (!user) {
    console.warn(`[Stripe Webhook] ⚠️ User not found for metadata.userId / email`);
    return;
  }

  if (paymentType === "membership") {
    if (amountTotal < 1499) {
      throw new Error(`Underpaid Stripe membership: ${amountTotal}`);
    }
    await activateMembership(user.id, stripeSessionId, amountTotal);
  } else if (paymentType === "meet_registration" && eventId) {
    await approveMeetRegistration(user.id, eventId, stripeSessionId, amountTotal);
  } else if (paymentType === "saas_subscription") {
    await activateSaasSubscription(user.id, stripeSessionId, planType, amountTotal);
  }

  if (stripeSessionId) {
    await prisma.auditLog.create({
      data: {
        adminId: user.id,
        action: "STRIPE_CHECKOUT_COMPLETED",
        entityType: "PAYMENT_WEBHOOK",
        entityId: `stripe:${stripeSessionId}`,
        details: JSON.stringify({ paymentType, eventId, planType, amountTotal }),
      },
    }).catch(() => {});
  }

  revalidateTag("memberships", "max");
  revalidateTag("admin-dashboard", "max");
  revalidateTag("events", "max");
  revalidateTag("live-arena", "max");
  revalidatePath("/dashboard");
  revalidatePath("/admin/memberships");
  revalidatePath("/admin");
}

async function handleSubscriptionUpdated(subscription: StripeSubscriptionObject) {
  const status = subscription?.status || "";
  const email = subscription?.customer_email || "";

  if (!email || status !== "active") return;

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) return;

  await prisma.federationSubscription.updateMany({
    where: { userId: user.id },
    data: { status: "ACTIVE" },
  });
}

async function handleSubscriptionCancelled(subscription: StripeSubscriptionObject) {
  const email = subscription?.customer_email || "";
  if (!email) return;

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) return;

  await prisma.federationSubscription.updateMany({
    where: { userId: user.id, status: "ACTIVE" },
    data: { status: "EXPIRED" },
  });
  console.log(`[Stripe Webhook] ⚠️ Subscription expired for ${email}`);
}

async function handleInvoicePaid(invoice: StripeInvoiceObject) {
  // Subscription renewal — extend endDate
  const email = invoice?.customer_email || "";
  if (!email) return;

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) return;

  const sub = await prisma.federationSubscription.findUnique({ where: { userId: user.id } });
  if (!sub) return;

  const now = new Date();
  let endDate: Date;
  switch (sub.planType) {
    case "YEARLY":
      endDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      break;
    case "SIX_MONTH":
      endDate = new Date(now.getTime() + 183 * 24 * 60 * 60 * 1000);
      break;
    default:
      endDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  }

  await prisma.federationSubscription.update({
    where: { userId: user.id },
    data: { status: "ACTIVE", endDate },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED FULFILLMENT HELPERS
// ─────────────────────────────────────────────────────────────────────────────

async function activateMembership(userId: string, paymentId: string, amount: number) {
  const pending = await prisma.membership.findFirst({
    where: { userId, status: "PENDING" },
  });

  if (pending) {
    await prisma.membership.update({
      where: { id: pending.id },
      data: { status: "ACTIVE" },
    });
  } else {
    const plan = amount >= 5000 ? "LIFETIME" : amount >= 2000 ? "COACH_OFFICIAL" : "ANNUAL_ATHLETE";
    const endDate =
      plan === "LIFETIME"
        ? new Date("2099-12-31")
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    let cardNumber = generateWpiCardNumber();
    for (let i = 0; i < 5; i++) {
      const exists = await prisma.membership.findUnique({ where: { cardNumber } });
      if (!exists) break;
      cardNumber = generateWpiCardNumber();
    }

    await prisma.membership.create({
      data: {
        userId,
        planType: plan as MembershipPlan,
        amountPaid: amount,
        status: "ACTIVE",
        cardNumber,
        startDate: new Date(),
        endDate,
      },
    });
  }
}

async function approveMeetRegistration(
  userId: string,
  eventId: string,
  paymentId: string,
  amount: number
) {
  const ev = await prisma.event.findUnique({
    where: { id: eventId },
    select: { entryFee: true },
  });
  if (ev && ev.entryFee > 0 && amount < ev.entryFee) {
    throw new Error(`Underpaid meet registration: paid ${amount}, expected ${ev.entryFee}`);
  }

  const existingReg = await prisma.meetRegistration.findUnique({
    where: { userId_eventId: { userId, eventId } },
  });

  let parsedMeta: Record<string, unknown> = {};
  try {
    if (existingReg?.paymentRef?.startsWith("{")) {
      parsedMeta = JSON.parse(existingReg.paymentRef) as Record<string, unknown>;
    }
  } catch {}

  const count = await prisma.meetRegistration.count({
    where: { eventId, status: "APPROVED" },
  });
  const lotNumber = existingReg?.lotNumber ?? count + 1;

  await prisma.$transaction(async (tx) => {
    await tx.meetRegistration.upsert({
      where: { userId_eventId: { userId, eventId } },
      update: {
        status: "APPROVED",
        paymentRef: JSON.stringify({ ...parsedMeta, paymentTxnId: paymentId, amountPaid: amount, lotNumber }),
        lotNumber,
      },
      create: {
        userId,
        eventId,
        status: "APPROVED",
        division: "OPEN",
        equipment: "RAW",
        paymentRef: JSON.stringify({ paymentTxnId: paymentId, amountPaid: amount, lotNumber }),
        lotNumber,
      },
    });

    await tx.result.upsert({
      where: { userId_eventId: { userId, eventId } },
      update: {},
      create: {
        userId,
        eventId,
        version: 1,
        squat1: typeof parsedMeta.squatOpener === "number" ? parsedMeta.squatOpener : null,
        bench1: typeof parsedMeta.benchOpener === "number" ? parsedMeta.benchOpener : null,
        deadlift1: typeof parsedMeta.deadliftOpener === "number" ? parsedMeta.deadliftOpener : null,
        total: 0,
        ipfGlPoints: 0,
      },
    });
  });
}

async function activateSaasSubscription(
  userId: string,
  paymentId: string,
  planType: string,
  amount: number
) {
  const minRequired = planType === "YEARLY" ? 26999 : planType === "SIX_MONTH" ? 14999 : 2999;
  if (amount < minRequired) {
    throw new Error(`Underpaid SaaS subscription for ${planType}: paid ${amount}, expected ${minRequired}`);
  }
  const now = new Date();
  const endDate =
    planType === "YEARLY"
      ? new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
      : planType === "SIX_MONTH"
      ? new Date(now.getTime() + 183 * 24 * 60 * 60 * 1000)
      : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const eventQuota = planType === "YEARLY" ? 48 : planType === "SIX_MONTH" ? 24 : 4;

  const normalizedPlan: SubscriptionPlan =
    planType === "YEARLY" || planType === "SIX_MONTH" || planType === "MONTHLY" || planType === "ENTERPRISE" || planType === "FREE"
      ? planType
      : "MONTHLY";

  await prisma.federationSubscription.upsert({
    where: { userId },
    update: {
      status: "ACTIVE",
      planType: normalizedPlan,
      endDate,
      pricePaid: amount,
      paymentUtr: paymentId,
      monthlyEventQuota: eventQuota,
    },
    create: {
      userId,
      planType: normalizedPlan,
      status: "ACTIVE",
      startDate: now,
      endDate,
      pricePaid: amount,
      currency: "INR",
      paymentUtr: paymentId,
      monthlyEventQuota: eventQuota,
    },
  });
}
