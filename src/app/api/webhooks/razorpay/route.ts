import { errorMessage } from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { dispatchOpsAlert } from "@/lib/ops-alerts";
import type { MembershipPlan, SubscriptionPlan } from "@prisma/client";
import crypto from "crypto";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        email?: string;
        amount?: number;
        error_description?: string;
        notes?: {
          userId?: string;
          paymentType?: string;
          eventId?: string;
          planType?: string;
        };
      };
    };
  };
}

export const dynamic = "force-dynamic";

// ─────────────────────────────────────────────────────────────────────────────
// RAZORPAY PRODUCTION WEBHOOK — HMAC-SHA256 Signature Verification
// ─────────────────────────────────────────────────────────────────────────────

const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;

function verifyRazorpaySignature(rawBody: string, signatureHeader: string): boolean {
  if (!RAZORPAY_WEBHOOK_SECRET || !signatureHeader) return false;
  const expectedSig = crypto
    .createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
  // Constant-time comparison to prevent timing attacks
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expectedSig, "hex"),
      Buffer.from(signatureHeader, "hex")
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
  const signatureHeader = req.headers.get("x-razorpay-signature") || "";

  if (!signatureHeader) {
    // In development, allow unsigned requests for testing
    if (process.env.NODE_ENV === "production" || RAZORPAY_WEBHOOK_SECRET) {
      console.error("[Razorpay Webhook] Missing signature header");
      void dispatchOpsAlert({
        key: "WEBHOOK_RAZORPAY_REJECTED",
        severity: "CRITICAL",
        title: "Razorpay webhook rejected (missing signature)",
        summary: "Received unsigned POST /api/webhooks/razorpay request.",
      });
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }
    console.warn("[Razorpay Webhook] ⚠️ No signature header — DEV mode, proceeding without verification");
  } else if (!verifyRazorpaySignature(rawBody, signatureHeader)) {
    console.error("[Razorpay Webhook] ❌ Invalid signature — possible forged request");
    void dispatchOpsAlert({
      key: "WEBHOOK_RAZORPAY_REJECTED",
      severity: "CRITICAL",
      title: "Razorpay webhook rejected (invalid signature)",
      summary: "HMAC-SHA256 verification failed on /api/webhooks/razorpay.",
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: RazorpayWebhookPayload;
  try {
    body = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const event = body?.event as string;
  const paymentEntity = body?.payload?.payment?.entity;
  const paymentId: string = paymentEntity?.id || "";
  const email: string = (paymentEntity?.email || "").toLowerCase().trim();
  const notes = paymentEntity?.notes || {};

  console.log(`[Razorpay Webhook] ✅ Received event: ${event} | paymentId: ${paymentId}`);

  // ── 2. Idempotency check across AuditLog & registrations ─────────────────
  if (paymentId) {
    const [existingAudit, alreadyProcessed] = await Promise.all([
      prisma.auditLog.findFirst({
        where: { entityType: "PAYMENT_WEBHOOK", entityId: `razorpay:${paymentId}` },
        select: { id: true },
      }),
      prisma.meetRegistration.findFirst({
        where: { paymentRef: paymentId },
        select: { id: true },
      }),
    ]);
    if (existingAudit || alreadyProcessed) {
      console.log(`[Razorpay Webhook] ⏭️ Idempotent skip — paymentId already processed: ${paymentId}`);
      return NextResponse.json({ success: true, skipped: true });
    }
  }

  // ── 3. Identify user via signed notes.userId first, then email ───────────
  const notesUserId = typeof notes?.userId === "string" ? notes.userId.trim() : "";
  const user = notesUserId
    ? await prisma.user.findUnique({ where: { id: notesUserId } })
    : email
      ? await prisma.user.findUnique({ where: { email } })
      : null;

  if (!user && event === "payment.captured") {
    console.warn(`[Razorpay Webhook] ⚠️ No user found for userId/email`);
    return NextResponse.json({ success: true, warning: "User not found" });
  }

  // ── 4. Route by event type ───────────────────────────────────────────────
  if (event === "payment.captured" && user) {
    const paymentType: string = notes?.paymentType || "membership";
    const eventId: string = notes?.eventId || "";
    const planType: string = notes?.planType || "MONTHLY";
    const amount: number = (paymentEntity?.amount || 0) / 100; // Razorpay sends paise

    try {
      if (paymentType === "membership") {
        if (amount < 1499) {
          void dispatchOpsAlert({
            key: "WEBHOOK_RAZORPAY_REJECTED",
            severity: "WARNING",
            title: "Razorpay underpaid membership rejected",
            summary: `Rejected membership payment below ₹1,499 (amount=${amount}).`,
            context: { paymentId, amount },
          });
          return NextResponse.json({ error: "Insufficient membership payment amount" }, { status: 400 });
        }
        await activateMembership(user.id, paymentId, amount);
      } else if (paymentType === "meet_registration" && eventId) {
        await approveMeetRegistration(user.id, eventId, paymentId, amount);
      } else if (paymentType === "saas_subscription") {
        await activateSaasSubscription(user.id, paymentId, planType, amount);
      }

      if (paymentId) {
        await prisma.auditLog.create({
          data: {
            adminId: user.id,
            action: "RAZORPAY_PAYMENT_CAPTURED",
            entityType: "PAYMENT_WEBHOOK",
            entityId: `razorpay:${paymentId}`,
            details: JSON.stringify({ paymentType, eventId, planType, amount }),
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
    } catch (fulfillError: unknown) {
      const msg = errorMessage(fulfillError);
      console.error("[Razorpay Webhook] ❌ Fulfillment error:", msg);
      void dispatchOpsAlert({
        key: "WEBHOOK_RAZORPAY_ERROR",
        severity: "CRITICAL",
        title: "Razorpay webhook fulfillment error (500)",
        summary: msg || "Fulfillment failed in /api/webhooks/razorpay.",
        context: { paymentId, paymentType, amount },
      });
      return NextResponse.json({ error: "Fulfillment failed" }, { status: 500 });
    }
  } else if (event === "payment.failed") {
    console.warn(`[Razorpay Webhook] ⚠️ Payment failed for ${email}: ${paymentEntity?.error_description}`);
    // Could update a payment attempt log here if needed
  } else if (event === "refund.created") {
    console.log(`[Razorpay Webhook] 🔄 Refund event received for ${paymentId}`);
  }

  return NextResponse.json({ success: true, event });
}

// ─────────────────────────────────────────────────────────────────────────────
// FULFILLMENT HELPERS
// ─────────────────────────────────────────────────────────────────────────────

async function activateMembership(userId: string, paymentId: string, amount: number) {
  // Check if there's a pending membership
  const pending = await prisma.membership.findFirst({
    where: { userId, status: "PENDING" },
  });

  if (pending) {
    await prisma.membership.update({
      where: { id: pending.id },
      data: { status: "ACTIVE" },
    });
  } else {
    // Create a new membership if none pending
    const plan =
      amount >= 5000 ? "LIFETIME" : amount >= 2000 ? "COACH_OFFICIAL" : "ANNUAL_ATHLETE";
    const endDate = plan === "LIFETIME"
      ? new Date("2099-12-31")
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    // Generate unique card number with collision check
    let cardNumber = generateWpiCardNumber();
    let attempts = 0;
    while (attempts < 5) {
      const existing = await prisma.membership.findUnique({ where: { cardNumber } });
      if (!existing) break;
      cardNumber = generateWpiCardNumber();
      attempts++;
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

async function approveMeetRegistration(userId: string, eventId: string, paymentId: string, amount: number) {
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

  const existingApprovedCount = await prisma.meetRegistration.count({
    where: { eventId, status: "APPROVED" },
  });
  const lotNumber = existingReg?.lotNumber ?? existingApprovedCount + 1;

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
  let endDate: Date;

  switch (planType) {
    case "YEARLY":
      endDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      break;
    case "SIX_MONTH":
      endDate = new Date(now.getTime() + 183 * 24 * 60 * 60 * 1000);
      break;
    default: // MONTHLY
      endDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  }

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
