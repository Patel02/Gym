// Run with: npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canMutateTenantBilling, evaluateWebhookPayment } from "../src/lib/webhook-idempotency.ts";
import { getRouteCopy } from "../src/lib/i18n-routes.ts";
import { verifyTurnstileToken } from "../src/lib/turnstile-guard.ts";

describe("Webhook Replay, Role-Switch, Turnstile & i18n Guards", () => {
  it("ignores duplicate webhook replays idempotently", () => {
    const seen = new Set(["razorpay:evt_101"]);
    const res = evaluateWebhookPayment({
      provider: "razorpay",
      eventId: "evt_101",
      paidAmountPaise: 50000,
      expectedAmountPaise: 50000,
      alreadyProcessedEventIds: seen,
    });
    assert.equal(res.ok, true);
    assert.equal(res.idempotent, true);
    assert.equal(res.reason, "DUPLICATE_REPLAY_IGNORED");
  });

  it("rejects mismatched or invalid payment amounts", () => {
    const mismatch = evaluateWebhookPayment({
      provider: "stripe",
      eventId: "evt_202",
      paidAmountPaise: 100,
      expectedAmountPaise: 50000,
      alreadyProcessedEventIds: new Set(),
    });
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.status, 400);

    const zero = evaluateWebhookPayment({
      provider: "razorpay",
      eventId: "evt_203",
      paidAmountPaise: 0,
      expectedAmountPaise: 0,
      alreadyProcessedEventIds: new Set(),
    });
    assert.equal(zero.ok, false);
  });

  it("enforces role boundaries on billing vs referee mutations", () => {
    assert.equal(canMutateTenantBilling("ADMIN", "BILLING"), false);
    assert.equal(canMutateTenantBilling("SUPER_ADMIN", "BILLING"), true);
    assert.equal(canMutateTenantBilling("REFEREE", "REFEREE_DECISION"), true);
    assert.equal(canMutateTenantBilling("MEET_DIRECTOR", "REFEREE_DECISION"), true);
    assert.equal(canMutateTenantBilling("REFEREE", "BRANDING_DRAFT"), false);
    assert.equal(canMutateTenantBilling("ADMIN", "BRANDING_DRAFT"), true);
    assert.equal(canMutateTenantBilling("MEMBER", "REFEREE_DECISION"), false);
  });

  it("resolves EN, HI, GU route copy with safe EN fallback", () => {
    assert.equal(getRouteCopy("en").dashboardTitle, "Athlete Headquarters");
    assert.equal(getRouteCopy("hi").dashboardTitle, "एथलीट डैशबोर्ड");
    assert.equal(getRouteCopy("gu").dashboardTitle, "એથ્લીટ ડેશબોર્ડ");
    assert.equal(getRouteCopy("fr").dashboardTitle, "Athlete Headquarters");
    assert.equal(getRouteCopy(null).liveArenaTitle, "Live Competition Arena");
  });

  it("turnstile fails closed when token is missing while secret is set", async () => {
    const prevSecret = process.env.TURNSTILE_SECRET_KEY;
    process.env.TURNSTILE_SECRET_KEY = "dummy-turnstile-secret";
    const okMissing = await verifyTurnstileToken(null);
    assert.equal(okMissing, false);

    if (prevSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = prevSecret;
  });
});
