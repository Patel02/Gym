export type WebhookReplayInput = {
  provider: "razorpay" | "stripe";
  eventId: string;
  paidAmountPaise: number;
  expectedAmountPaise: number;
  alreadyProcessedEventIds: Set<string>;
};

export function evaluateWebhookPayment(input: WebhookReplayInput) {
  if (
    !Number.isFinite(input.paidAmountPaise) ||
    !Number.isFinite(input.expectedAmountPaise) ||
    input.paidAmountPaise <= 0 ||
    input.paidAmountPaise !== input.expectedAmountPaise
  ) {
    return { ok: false as const, status: 400 as const, reason: "AMOUNT_MISMATCH" as const };
  }

  const key = `${input.provider}:${input.eventId}`;
  if (input.alreadyProcessedEventIds.has(key)) {
    return {
      ok: true as const,
      status: 200 as const,
      reason: "DUPLICATE_REPLAY_IGNORED" as const,
      idempotent: true as const,
    };
  }

  return {
    ok: true as const,
    status: 200 as const,
    reason: "ACCEPTED" as const,
    idempotent: false as const,
  };
}

export function canMutateTenantBilling(
  role: string | null | undefined,
  action: "BILLING" | "REFEREE_DECISION" | "BRANDING_DRAFT"
): boolean {
  if (!role) return false;
  if (action === "BILLING") return role === "SUPER_ADMIN";
  if (action === "REFEREE_DECISION") {
    return ["SUPER_ADMIN", "ADMIN", "MEET_DIRECTOR", "REFEREE"].includes(role);
  }
  if (action === "BRANDING_DRAFT") {
    return ["SUPER_ADMIN", "ADMIN"].includes(role);
  }
  return false;
}
