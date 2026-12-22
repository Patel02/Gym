import { prisma } from "@/lib/prisma";
import { evaluateWebhookPayment } from "@/lib/webhook-idempotency";
import { dispatchOpsAlert } from "@/lib/ops-alerts";

/**
 * Checks AuditLog idempotency using actual Prisma AuditLog schema (`entityType`, `entityId`, `adminId`).
 * Only records an AuditLog row when a valid `actorUserId` is present (respecting FK `adminId -> User.id`).
 */
export async function processWebhookWithAudit(params: {
  provider: "razorpay" | "stripe";
  eventId: string;
  paidAmountPaise: number;
  expectedAmountPaise: number;
  actorUserId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const compositeEntityId = `${params.provider}:${params.eventId}`;
  const existing = await prisma.auditLog.findFirst({
    where: {
      entityType: "PAYMENT_WEBHOOK",
      entityId: compositeEntityId,
    },
    select: { id: true },
  });

  const seen = new Set<string>(existing ? [compositeEntityId] : []);
  const decision = evaluateWebhookPayment({
    provider: params.provider,
    eventId: params.eventId,
    paidAmountPaise: params.paidAmountPaise,
    expectedAmountPaise: params.expectedAmountPaise,
    alreadyProcessedEventIds: seen,
  });

  if (!decision.ok) {
    void dispatchOpsAlert({
      key: `WEBHOOK_${params.provider.toUpperCase()}_REJECTED`,
      severity: "CRITICAL",
      title: `${params.provider} webhook rejected (${decision.reason})`,
      summary: "A payment webhook payload failed validation in processWebhookWithAudit.",
      context: {
        provider: params.provider,
        eventId: params.eventId,
        reason: decision.reason,
        paidAmountPaise: params.paidAmountPaise,
        expectedAmountPaise: params.expectedAmountPaise,
      },
    });
    if (params.actorUserId) {
      await prisma.auditLog.create({
        data: {
          adminId: params.actorUserId,
          action: `WEBHOOK_${params.provider.toUpperCase()}_REJECTED`,
          entityType: "PAYMENT_WEBHOOK",
          entityId: compositeEntityId,
          details: JSON.stringify({
            reason: decision.reason,
            paidAmountPaise: params.paidAmountPaise,
            expectedAmountPaise: params.expectedAmountPaise,
            ...(params.metadata ?? {}),
          }),
        },
      });
    }
    return decision;
  }

  if (decision.idempotent) {
    return decision;
  }

  if (params.actorUserId) {
    await prisma.auditLog.create({
      data: {
        adminId: params.actorUserId,
        action: `WEBHOOK_${params.provider.toUpperCase()}_PROCESSED`,
        entityType: "PAYMENT_WEBHOOK",
        entityId: compositeEntityId,
        details: JSON.stringify({
          paidAmountPaise: params.paidAmountPaise,
          ...(params.metadata ?? {}),
        }),
      },
    });
  }

  return decision;
}
