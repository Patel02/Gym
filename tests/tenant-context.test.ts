// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeBrandingDiff,
  hasSuperAdminAccess,
  isValidHexColor,
  normalizeHostToSlug,
  TenantScopeError,
  validateTenantSlug,
  withTenantScope,
} from "../src/lib/tenant-helpers.ts";

test("normalizeHostToSlug: extracts valid tenant subdomains and skips localhost/reserved", () => {
  assert.equal(normalizeHostToSlug("gujarat.wpigym.in", "wpigym.in"), "gujarat");
  assert.equal(normalizeHostToSlug("SURAT.wpigym.in:3000", "wpigym.in"), "surat");
  assert.equal(normalizeHostToSlug("www.wpigym.in", "wpigym.in"), null);
  assert.equal(normalizeHostToSlug("admin.wpigym.in", "wpigym.in"), null);
  assert.equal(normalizeHostToSlug("a.b.wpigym.in", "wpigym.in"), null);
  assert.equal(normalizeHostToSlug("localhost:3000"), null);
  assert.equal(normalizeHostToSlug("gym-two-lyart.vercel.app"), null);
  assert.equal(normalizeHostToSlug("maharashtra.wpigym.in"), "maharashtra");
});

test("withTenantScope: prevents missing or cross-tenant userId overrides", () => {
  assert.throws(() => withTenantScope(null), TenantScopeError);
  assert.throws(() => withTenantScope("   "), TenantScopeError);

  const scoped = withTenantScope("owner-123", { isApproved: true, userId: "attacker-999" });
  assert.equal(scoped.userId, "owner-123");
  assert.equal(scoped.isApproved, true);
});

test("hasSuperAdminAccess: enforces strict SUPER_ADMIN + active session checks", () => {
  assert.equal(hasSuperAdminAccess(null), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u1", role: "MEMBER", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u2", role: "ADMIN", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u3", role: "MEET_DIRECTOR", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u4", role: "REFEREE", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u5", role: "SUPER_ADMIN", isActive: false } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u6", role: "SUPER_ADMIN", isActive: true } }), true);
});

test("validateTenantSlug & isValidHexColor: enforce safe subdomain slugs and hex colors", () => {
  assert.deepEqual(validateTenantSlug("WPI Gujarat 2027"), { ok: true, slug: "wpi-gujarat-2027" });
  assert.equal(validateTenantSlug("admin").ok, false);
  assert.equal(validateTenantSlug("ab").ok, false);
  assert.equal(isValidHexColor("#e6501b"), true);
  assert.equal(isValidHexColor("#FFF"), false);
  assert.equal(isValidHexColor("red"), false);
});

test("computeBrandingDiff: captures only changed fields for AuditLog", () => {
  const diff = computeBrandingDiff(
    { organizationName: "Old Org", primaryColor: "#111111", isApproved: false },
    { organizationName: "New Org", primaryColor: "#111111", isApproved: true },
    ["organizationName", "primaryColor", "isApproved"] as const
  );

  assert.deepEqual(diff, {
    organizationName: { before: "Old Org", after: "New Org" },
    isApproved: { before: false, after: true },
  });
  assert.equal("primaryColor" in diff, false);
});
