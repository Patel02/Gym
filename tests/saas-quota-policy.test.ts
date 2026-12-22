// Run with: npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canEnableWhiteLabelFeature,
  evaluateEventQuota,
  getDefaultMonthlyQuota,
} from "../src/lib/saas-quota-policy.ts";

describe("SaaS Quota & Feature Gate Policy", () => {
  it("allows event creation when within monthly quota + top-ups", () => {
    const res = evaluateEventQuota({
      planTier: "DISTRICT_STARTER",
      isActive: true,
      expiresAt: new Date("2027-12-31T00:00:00Z"),
      monthlyEventQuota: 5,
      bonusEventTopUps: 2,
      eventsUsedThisMonth: 6,
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(res.allowed, true);
    assert.equal(res.limit, 7);
    assert.equal(res.remaining, 1);
  });

  it("blocks inactive/suspended or expired subscriptions with 402", () => {
    const inactive = evaluateEventQuota({
      planTier: "MONTHLY",
      isActive: false,
      expiresAt: new Date("2027-12-31T00:00:00Z"),
      monthlyEventQuota: 4,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 0,
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(inactive.allowed, false);
    if (!inactive.allowed) {
      assert.equal(inactive.status, 402);
      assert.equal(inactive.reason, "SUBSCRIPTION_INACTIVE");
    }

    const expired = evaluateEventQuota({
      planTier: "STATE_PRO",
      isActive: true,
      expiresAt: new Date("2026-01-01T00:00:00Z"),
      monthlyEventQuota: 25,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 0,
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(expired.allowed, false);
    if (!expired.allowed) {
      assert.equal(expired.status, 402);
      assert.equal(expired.reason, "SUBSCRIPTION_EXPIRED");
    }
  });

  it("blocks creation when monthly quota is exceeded in ADD_ONE and TOTAL_COUNT modes", () => {
    const fullAddOne = evaluateEventQuota({
      planTier: "DISTRICT_STARTER",
      isActive: true,
      expiresAt: new Date("2027-12-31T00:00:00Z"),
      monthlyEventQuota: 5,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 5,
      mode: "ADD_ONE",
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(fullAddOne.allowed, false);
    if (!fullAddOne.allowed) {
      assert.equal(fullAddOne.status, 403);
      assert.equal(fullAddOne.reason, "MONTHLY_QUOTA_EXCEEDED");
    }

    const totalOk = evaluateEventQuota({
      planTier: "MONTHLY",
      isActive: true,
      expiresAt: new Date("2027-12-31T00:00:00Z"),
      monthlyEventQuota: 4,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 4,
      mode: "TOTAL_COUNT",
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(totalOk.allowed, true);
    assert.equal(totalOk.remaining, 0);

    const totalOver = evaluateEventQuota({
      planTier: "MONTHLY",
      isActive: true,
      expiresAt: new Date("2027-12-31T00:00:00Z"),
      monthlyEventQuota: 4,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 5,
      mode: "TOTAL_COUNT",
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(totalOver.allowed, false);
    if (!totalOver.allowed) {
      assert.equal(totalOver.status, 403);
    }
  });

  it("gates white-label modules across commercial & Prisma plan tiers", () => {
    assert.equal(getDefaultMonthlyQuota("MONTHLY"), 4);
    assert.equal(getDefaultMonthlyQuota("DISTRICT_STARTER"), 5);
    assert.equal(getDefaultMonthlyQuota("STATE_PRO"), 25);
    assert.equal(getDefaultMonthlyQuota("ENTERPRISE"), 999);

    assert.equal(canEnableWhiteLabelFeature("DISTRICT_STARTER", "OBS_OVERLAY"), false);
    assert.equal(canEnableWhiteLabelFeature("MONTHLY", "OBS_OVERLAY"), false);
    assert.equal(canEnableWhiteLabelFeature("STATE_PRO", "OBS_OVERLAY"), true);
    assert.equal(canEnableWhiteLabelFeature("YEARLY", "WHATSAPP_ALERTS"), true);
    assert.equal(canEnableWhiteLabelFeature("STATE_PRO", "CUSTOM_DOMAIN"), false);
    assert.equal(canEnableWhiteLabelFeature("NATIONAL_ENTERPRISE", "CUSTOM_DOMAIN"), true);
    assert.equal(canEnableWhiteLabelFeature("ENTERPRISE", "DCO_RANDOMIZER"), true);
  });
});
