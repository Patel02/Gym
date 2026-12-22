export interface OpsAlertEvent {
  key: string;
  severity: "WARNING" | "CRITICAL";
  title: string;
  summary: string;
  context?: Record<string, string | number | boolean | null | undefined>;
  cooldownMs?: number;
  nowMs?: number;
}

export type OpsAlertDispatchResult =
  | { sent: true; recipient: string; key: string }
  | {
      sent: false;
      key: string;
      reason: "ALERT_EMAIL_UNSET" | "THROTTLED" | "DELIVERY_FAILED";
    };

export type OpsEmailSender = (input: {
  to: string;
  subject: string;
  html: string;
}) => Promise<unknown>;

const DEFAULT_COOLDOWN_MS = 5 * 60_000;
const lastSentByKey = new Map<string, number>();

export function resetOpsAlertCooldownsForTest(): void {
  lastSentByKey.clear();
}

export function getHealthLatencyThresholdMs(): number {
  const raw = Number(process.env.HEALTH_LATENCY_ALERT_MS || "2000");
  if (!Number.isFinite(raw) || raw < 250) {
    return 2000;
  }
  return Math.round(raw);
}

export function shouldSendOpsAlert(
  key: string,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  nowMs = Date.now()
): boolean {
  const prev = lastSentByKey.get(key);
  if (typeof prev === "number" && nowMs - prev < cooldownMs) {
    return false;
  }
  lastSentByKey.set(key, nowMs);
  return true;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function defaultEmailSender(input: {
  to: string;
  subject: string;
  html: string;
}): Promise<unknown> {
  const { sendTransactionalEmail } = await import("@/lib/email");
  return sendTransactionalEmail(input);
}

export async function dispatchOpsAlert(
  event: OpsAlertEvent,
  sender?: OpsEmailSender
): Promise<OpsAlertDispatchResult> {
  const recipient = process.env.OPS_ALERT_EMAIL?.trim() || "";
  if (!recipient || !isValidEmail(recipient)) {
    return { sent: false, key: event.key, reason: "ALERT_EMAIL_UNSET" };
  }

  const cooldown = event.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  const nowMs = event.nowMs ?? Date.now();
  if (!shouldSendOpsAlert(event.key, cooldown, nowMs)) {
    return { sent: false, key: event.key, reason: "THROTTLED" };
  }

  const safeTitle = escapeHtml(event.title.replace(/[\r\n]+/g, " ").slice(0, 140));
  const safeSummary = escapeHtml(event.summary.slice(0, 1000));
  const contextEntries = Object.entries(event.context ?? {}).filter(
    ([, val]) => val !== undefined
  );
  const contextRows = contextEntries
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 8px;border:1px solid #e5e7eb;font-weight:600">${escapeHtml(
          k
        )}</td><td style="padding:4px 8px;border:1px solid #e5e7eb;font-family:monospace">${escapeHtml(
          String(v)
        )}</td></tr>`
    )
    .join("");

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:600px;color:#111827">
      <h2 style="margin:0 0 8px">[${event.severity}] ${safeTitle}</h2>
      <p style="margin:0 0 12px">${safeSummary}</p>
      ${
        contextRows
          ? `<table style="border-collapse:collapse;width:100%;font-size:13px">${contextRows}</table>`
          : ""
      }
      <p style="margin-top:16px;font-size:12px;color:#6b7280">Timestamp: ${new Date(
        nowMs
      ).toISOString()}</p>
    </div>
  `.trim();

  const subject = `[Federation OS ${event.severity}] ${event.title
    .replace(/[\r\n]+/g, " ")
    .slice(0, 120)}`;

  try {
    const send = sender ?? defaultEmailSender;
    await send({ to: recipient, subject, html });
    return { sent: true, recipient, key: event.key };
  } catch {
    return { sent: false, key: event.key, reason: "DELIVERY_FAILED" };
  }
}
