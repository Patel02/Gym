// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeBrandingDiff,
  hasSuperAdminAccess,
  isValidHexColor,
  validateTenantSlug,
  withTenantScope,
} from "../src/lib/tenant-helpers.ts";
import {
  evaluateAthletePdfAccess,
  signCredentialHmac,
  verifyHmacToken,
} from "../src/lib/pdf-access-helpers.ts";
import { getRuntimeSecurityConfig } from "../src/lib/runtime-env-guard.ts";

test("white-label RBAC: rejects non-SUPER_ADMIN roles", () => {
  assert.equal(hasSuperAdminAccess(null), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u1", role: "ADMIN", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u2", role: "REFEREE", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u3", role: "MEMBER", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u4", role: "MEET_DIRECTOR", isActive: true } }), false);
  assert.equal(hasSuperAdminAccess({ user: { id: "u5", role: "SUPER_ADMIN", isActive: true } }), true);
});

test("white-label validation: blocks reserved slugs and invalid hex colors", () => {
  assert.equal(validateTenantSlug("admin").ok, false);
  assert.equal(validateTenantSlug("super-admin").ok, false);
  assert.equal(validateTenantSlug("api").ok, false);
  assert.equal(validateTenantSlug("wpi-gujarat").ok, true);

  assert.equal(isValidHexColor("#e6501b"), true);
  assert.equal(isValidHexColor("javascript:alert(1)"), false);
  assert.equal(isValidHexColor("red"), false);
});

test("tenant isolation: enforces non-overwritable userId scope and audit diffs", () => {
  const scoped = withTenantScope("owner_123", { userId: "attacker_999", isApproved: true });
  assert.equal(scoped.userId, "owner_123");
  assert.equal(scoped.isApproved, true);

  const diff = computeBrandingDiff(
    { organizationName: "Old Org", isApproved: false },
    { organizationName: "WPI Gujarat", isApproved: true },
    ["organizationName", "isApproved"] as const
  );
  assert.deepEqual(diff, {
    organizationName: { before: "Old Org", after: "WPI Gujarat" },
    isApproved: { before: false, after: true },
  });
});

test("PDF IDOR guard: blocks cross-athlete access and allows owner or staff", () => {
  const unauth = evaluateAthletePdfAccess({ sessionUserId: null, sessionRole: null, targetUserId: "athlete_1" });
  assert.equal(unauth.allowed, false);
  assert.equal(unauth.status, 401);

  const idor = evaluateAthletePdfAccess({
    sessionUserId: "athlete_1",
    sessionRole: "MEMBER",
    targetUserId: "athlete_2",
  });
  assert.equal(idor.allowed, false);
  assert.equal(idor.status, 403);

  const selfAccess = evaluateAthletePdfAccess({
    sessionUserId: "athlete_1",
    sessionRole: "MEMBER",
    targetUserId: "athlete_1",
  });
  assert.equal(selfAccess.allowed, true);
  assert.equal(selfAccess.status, 200);

  const adminAccess = evaluateAthletePdfAccess({
    sessionUserId: "admin_1",
    sessionRole: "ADMIN",
    targetUserId: "athlete_2",
  });
  assert.equal(adminAccess.allowed, true);
});

test("credential HMAC guard: timing-safe signature check fails closed when invalid", () => {
  const secret = "test-signing-secret-2026";
  const token = signCredentialHmac("WPI-CERT-001", secret);
  assert.ok(token && token.length === 64);

  assert.equal(verifyHmacToken("WPI-CERT-001", token, secret), true);
  assert.equal(verifyHmacToken("WPI-CERT-002", token, secret), false);
  assert.equal(verifyHmacToken("WPI-CERT-001", "tampered", secret), false);
  assert.equal(verifyHmacToken("WPI-CERT-001", token, ""), false);
});

test("runtime env guard: reports wildcard toggle and fallback org slug safely", () => {
  const prevRoot = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  const fallbackCfg = getRuntimeSecurityConfig();
  assert.equal(fallbackCfg.wildcardSubdomainsEnabled, false);
  assert.equal(fallbackCfg.fallbackOrgSlug, "ORG");
  assert.equal(fallbackCfg.dbPoolerPortExpected, "6543");

  process.env.NEXT_PUBLIC_ROOT_DOMAIN = "wpigujarat.in";
  const wildcardCfg = getRuntimeSecurityConfig();
  assert.equal(wildcardCfg.wildcardSubdomainsEnabled, true);
  assert.equal(wildcardCfg.rootDomain, "wpigujarat.in");

  if (prevRoot === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRoot;
});
