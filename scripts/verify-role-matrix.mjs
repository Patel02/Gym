// Read-only role & quota verification script against configured DB users & brandings.
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { evaluateEventQuota } from "../src/lib/saas-quota-policy.ts";
import { canMutateTenantBilling } from "../src/lib/webhook-idempotency.ts";
import { evaluateAthletePdfAccess } from "../src/lib/pdf-access-helpers.ts";
import { hasSuperAdminAccess } from "../src/lib/tenant-helpers.ts";

const rawConnectionString = process.env.DATABASE_URL;
if (!rawConnectionString) throw new Error("DATABASE_URL must be set.");

const databaseUrl = new URL(rawConnectionString);
const sslMode = (databaseUrl.searchParams.get("sslmode") || "").toLowerCase();
databaseUrl.searchParams.delete("sslmode");
const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname);
const useSsl = sslMode ? sslMode !== "disable" : !isLocalHost;

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: databaseUrl.toString(),
    ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "true" } : false,
  }),
});

async function main() {
  const [usersByRole, subs, brandings] = await Promise.all([
    prisma.user.groupBy({ by: ["role", "isActive"], _count: { _all: true } }),
    prisma.federationSubscription.findMany({
      select: { userId: true, planType: true, status: true, endDate: true, monthlyEventQuota: true, extraEventCredits: true },
    }),
    prisma.tenantBranding.findMany({
      select: { id: true, slug: true, isApproved: true, organizationName: true },
    }),
  ]);

  console.log("=== DB Role Inventory ===");
  for (const row of usersByRole) {
    console.log(`  ${row.role} (isActive=${row.isActive}): ${row._count._all}`);
  }

  console.log("\n=== Subscription Quota Checks ===");
  if (subs.length === 0) {
    console.log("  No FederationSubscription rows yet (starter quota applied cleanly on first Admin save).");
  }
  for (const sub of subs) {
    const decision = evaluateEventQuota({
      planTier: sub.planType,
      isActive: sub.status === "ACTIVE",
      expiresAt: sub.endDate,
      monthlyEventQuota: sub.monthlyEventQuota,
      bonusEventTopUps: sub.extraEventCredits,
      eventsUsedThisMonth: sub.monthlyEventQuota + sub.extraEventCredits,
      mode: "ADD_ONE",
    });
    console.log(
      `  userId=${sub.userId.slice(0, 8)}.. status=${sub.status} at-limit-decision=${decision.allowed ? "ALLOW" : decision.reason + " (" + decision.status + ")"}`
    );
  }

  console.log("\n=== Tenant Branding Approval Check ===");
  console.log(`  Total brandings: ${brandings.length} (approved: ${brandings.filter((b) => b.isApproved).length})`);

  console.log("\n=== Matrix Guard Assertions ===");
  const checks = [
    ["REFEREE blocked from Super Admin", !hasSuperAdminAccess({ user: { id: "r1", role: "REFEREE", isActive: true } })],
    ["REFEREE blocked from Billing mutation", !canMutateTenantBilling("REFEREE", "BILLING")],
    ["ADMIN blocked from Super Admin", !hasSuperAdminAccess({ user: { id: "a1", role: "ADMIN", isActive: true } })],
    ["ADMIN blocked from Billing mutation", !canMutateTenantBilling("ADMIN", "BILLING")],
    ["MEMBER blocked from cross-athlete PDF", evaluateAthletePdfAccess({ sessionUserId: "m1", sessionRole: "MEMBER", targetUserId: "m2" }).status === 403],
    ["SUPER_ADMIN allowed Billing + White-Label", hasSuperAdminAccess({ user: { id: "sa1", role: "SUPER_ADMIN", isActive: true } }) && canMutateTenantBilling("SUPER_ADMIN", "BILLING")],
  ];

  for (const [label, passed] of checks) {
    console.log(`  ${passed ? "PASS" : "FAIL"}: ${label}`);
    if (!passed) process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
