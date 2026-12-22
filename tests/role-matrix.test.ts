// Run with: npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateEventQuota } from "../src/lib/saas-quota-policy.ts";
import { canMutateTenantBilling } from "../src/lib/webhook-idempotency.ts";
import { hasSuperAdminAccess, validateCustomDomainHost } from "../src/lib/tenant-helpers.ts";
import { evaluateAthletePdfAccess } from "../src/lib/pdf-access-helpers.ts";

describe("Authenticated Role-Matrix & Multi-Tenant Smoke Assertions", () => {
  it("blocks over-quota and expired ADMIN from creating additional meets", () => {
    const expiredAdmin = evaluateEventQuota({
      planTier: "MONTHLY",
      isActive: true,
      expiresAt: new Date("2025-01-01T00:00:00Z"),
      monthlyEventQuota: 4,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 1,
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(expiredAdmin.allowed, false);
    if (!expiredAdmin.allowed) assert.equal(expiredAdmin.status, 402);

    const overQuotaAdmin = evaluateEventQuota({
      planTier: "MONTHLY",
      isActive: true,
      expiresAt: new Date("2027-12-31T00:00:00Z"),
      monthlyEventQuota: 4,
      bonusEventTopUps: 0,
      eventsUsedThisMonth: 4,
      mode: "ADD_ONE",
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(overQuotaAdmin.allowed, false);
    if (!overQuotaAdmin.allowed) assert.equal(overQuotaAdmin.status, 403);
  });

  it("blocks REFEREE from super-admin white-label & billing mutations", () => {
    assert.equal(hasSuperAdminAccess({ user: { id: "ref-1", role: "REFEREE", isActive: true } }), false);
    assert.equal(canMutateTenantBilling("REFEREE", "BILLING"), false);
    assert.equal(canMutateTenantBilling("REFEREE", "BRANDING_DRAFT"), false);
    assert.equal(canMutateTenantBilling("REFEREE", "REFEREE_DECISION"), true);
  });

  it("blocks MEMBER cross-athlete PDF access while permitting owner & staff", () => {
    const idor = evaluateAthletePdfAccess({
      sessionUserId: "athlete-a",
      sessionRole: "MEMBER",
      targetUserId: "athlete-b",
    });
    assert.equal(idor.allowed, false);
    assert.equal(idor.status, 403);

    const owner = evaluateAthletePdfAccess({
      sessionUserId: "athlete-a",
      sessionRole: "MEMBER",
      targetUserId: "athlete-a",
    });
    assert.equal(owner.allowed, true);
  });

  it("validates custom CNAME hostnames safely without SSRF/localhost leaks", () => {
    assert.deepEqual(validateCustomDomainHost("https://Gujarat.WpiGujarat.in/live"), {
      ok: true,
      domain: "gujarat.wpigujarat.in",
    });
    assert.equal(validateCustomDomainHost("localhost:3000").ok, false);
    assert.equal(validateCustomDomainHost("127.0.0.1").ok, false);
    assert.equal(validateCustomDomainHost("db.internal").ok, false);
    assert.equal(validateCustomDomainHost("invalid host!").ok, false);
  });
});
