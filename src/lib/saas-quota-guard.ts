import { prisma } from "@/lib/prisma";
import { ensureAdminSubscription } from "@/lib/subscription";
import {
  evaluateEventQuota,
  getDefaultMonthlyQuota,
  type QuotaDecision,
} from "@/lib/saas-quota-policy";

/**
 * Schema-matched server guard using `FederationSubscription` (`userId`, `planType`,
 * `status`, `endDate`, `monthlyEventQuota`, `extraEventCredits`) and `Event.date`.
 */
export async function assertTenantCanCreateEvent(params: {
  ownerUserId: string;
  role: string;
  proposedCurrentMonthCount?: number;
  now?: Date;
}): Promise<QuotaDecision & { organizationName?: string }> {
  if (params.role === "SUPER_ADMIN") {
    const sub = await prisma.federationSubscription
      .findUnique({
        where: { userId: params.ownerUserId },
        select: { organizationName: true },
      })
      .catch(() => null);
    return {
      allowed: true,
      remaining: 999,
      limit: 999,
      organizationName: sub?.organizationName,
    };
  }

  const now = params.now ?? new Date();
  const sub = await ensureAdminSubscription(params.ownerUserId);

  let eventsUsedThisMonth = params.proposedCurrentMonthCount;
  let mode: "ADD_ONE" | "TOTAL_COUNT" = "TOTAL_COUNT";

  if (typeof eventsUsedThisMonth !== "number") {
    mode = "ADD_ONE";
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    eventsUsedThisMonth = await prisma.event.count({
      where: {
        date: {
          gte: monthStart,
          lt: nextMonthStart,
        },
      },
    });
  }

  const decision = evaluateEventQuota({
    planTier: sub.planType,
    isActive: sub.status === "ACTIVE",
    expiresAt: sub.endDate,
    monthlyEventQuota:
      sub.monthlyEventQuota ?? getDefaultMonthlyQuota(sub.planType),
    bonusEventTopUps: sub.extraEventCredits ?? 0,
    eventsUsedThisMonth,
    mode,
    now,
  });

  return {
    ...decision,
    organizationName: sub.organizationName,
  };
}
