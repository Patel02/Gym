export type PlanTier =
  | "FREE"
  | "MONTHLY"
  | "SIX_MONTH"
  | "YEARLY"
  | "ENTERPRISE"
  | "DISTRICT_STARTER"
  | "STATE_PRO"
  | "NATIONAL_ENTERPRISE";

export type QuotaSnapshot = {
  planTier: PlanTier | string;
  isActive: boolean;
  expiresAt: Date | null;
  monthlyEventQuota: number;
  bonusEventTopUps: number;
  eventsUsedThisMonth: number;
  /** "ADD_ONE" (default) blocks at used >= limit; "TOTAL_COUNT" blocks at used > limit for full-list saves. */
  mode?: "ADD_ONE" | "TOTAL_COUNT";
  now?: Date;
};

export type QuotaDecision =
  | { allowed: true; remaining: number; limit: number }
  | {
      allowed: false;
      status: 402 | 403;
      reason:
        | "SUBSCRIPTION_INACTIVE"
        | "SUBSCRIPTION_EXPIRED"
        | "MONTHLY_QUOTA_EXCEEDED";
      remaining: number;
      limit: number;
    };

export function getDefaultMonthlyQuota(planTier: string): number {
  switch (planTier) {
    case "ENTERPRISE":
    case "NATIONAL_ENTERPRISE":
      return 999;
    case "YEARLY":
    case "SIX_MONTH":
    case "STATE_PRO":
      return 25;
    case "FREE":
    case "MONTHLY":
      return 4;
    case "DISTRICT_STARTER":
    default:
      return 5;
  }
}

export function evaluateEventQuota(snapshot: QuotaSnapshot): QuotaDecision {
  const now = snapshot.now ?? new Date();
  const baseLimit =
    snapshot.monthlyEventQuota > 0
      ? snapshot.monthlyEventQuota
      : getDefaultMonthlyQuota(snapshot.planTier);
  const totalLimit = baseLimit + Math.max(0, snapshot.bonusEventTopUps);
  const used = Math.max(0, snapshot.eventsUsedThisMonth);
  const remaining = Math.max(0, totalLimit - used);

  if (!snapshot.isActive) {
    return {
      allowed: false,
      status: 402,
      reason: "SUBSCRIPTION_INACTIVE",
      remaining: 0,
      limit: totalLimit,
    };
  }

  if (snapshot.expiresAt && snapshot.expiresAt.getTime() < now.getTime()) {
    return {
      allowed: false,
      status: 402,
      reason: "SUBSCRIPTION_EXPIRED",
      remaining: 0,
      limit: totalLimit,
    };
  }

  const exceeded =
    snapshot.mode === "TOTAL_COUNT" ? used > totalLimit : used >= totalLimit;
  if (exceeded) {
    return {
      allowed: false,
      status: 403,
      reason: "MONTHLY_QUOTA_EXCEEDED",
      remaining: 0,
      limit: totalLimit,
    };
  }

  return { allowed: true, remaining, limit: totalLimit };
}

export function canEnableWhiteLabelFeature(
  planTier: string,
  feature: "CUSTOM_DOMAIN" | "OBS_OVERLAY" | "WHATSAPP_ALERTS" | "DCO_RANDOMIZER"
): boolean {
  if (planTier === "NATIONAL_ENTERPRISE" || planTier === "ENTERPRISE") {
    return true;
  }
  if (
    planTier === "STATE_PRO" ||
    planTier === "YEARLY" ||
    planTier === "SIX_MONTH"
  ) {
    return feature === "OBS_OVERLAY" || feature === "WHATSAPP_ALERTS";
  }
  return false;
}
