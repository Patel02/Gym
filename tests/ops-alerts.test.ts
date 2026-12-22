import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  dispatchOpsAlert,
  getHealthLatencyThresholdMs,
  resetOpsAlertCooldownsForTest,
} from "../src/lib/ops-alerts.ts";

describe("Production Observability Alerts", () => {
  beforeEach(() => {
    resetOpsAlertCooldownsForTest();
  });

  it("fails closed when OPS_ALERT_EMAIL is unset or invalid", async () => {
    const prev = process.env.OPS_ALERT_EMAIL;
    delete process.env.OPS_ALERT_EMAIL;
    let called = false;
    try {
      const res = await dispatchOpsAlert(
        {
          key: "WEBHOOK_RAZORPAY_REJECTED",
          severity: "CRITICAL",
          title: "Invalid Razorpay signature",
          summary: "Rejected request",
        },
        async () => {
          called = true;
        }
      );
      assert.equal(res.sent, false);
      if (!res.sent) assert.equal(res.reason, "ALERT_EMAIL_UNSET");
      assert.equal(called, false);
    } finally {
      if (prev === undefined) delete process.env.OPS_ALERT_EMAIL;
      else process.env.OPS_ALERT_EMAIL = prev;
    }
  });

  it("sends sanitized alert emails and throttles duplicates within cooldown", async () => {
    const prev = process.env.OPS_ALERT_EMAIL;
    process.env.OPS_ALERT_EMAIL = "ops@example.org";
    const deliveries: Array<{ to: string; subject: string; html: string }> = [];

    try {
      const first = await dispatchOpsAlert(
        {
          key: "HEALTH_LATENCY_SPIKE",
          severity: "WARNING",
          title: "Slow DB\nProbe",
          summary: "Latency > 2000ms <script>bad</script>",
          context: { latencyMs: 2450, dbMode: "pooler" },
          cooldownMs: 60_000,
          nowMs: 1_000_000,
        },
        async (msg) => {
          deliveries.push(msg);
        }
      );
      assert.equal(first.sent, true);
      assert.equal(deliveries.length, 1);
      assert.equal(deliveries[0].to, "ops@example.org");
      assert.equal(deliveries[0].subject.includes("\n"), false);
      assert.equal(deliveries[0].html.includes("<script>"), false);

      const throttled = await dispatchOpsAlert(
        {
          key: "HEALTH_LATENCY_SPIKE",
          severity: "WARNING",
          title: "Slow DB Probe",
          summary: "Duplicate within cooldown",
          cooldownMs: 60_000,
          nowMs: 1_030_000,
        },
        async (msg) => {
          deliveries.push(msg);
        }
      );
      assert.equal(throttled.sent, false);
      if (!throttled.sent) assert.equal(throttled.reason, "THROTTLED");
      assert.equal(deliveries.length, 1);

      const afterCooldown = await dispatchOpsAlert(
        {
          key: "HEALTH_LATENCY_SPIKE",
          severity: "WARNING",
          title: "Slow DB Probe",
          summary: "Expired cooldown",
          cooldownMs: 60_000,
          nowMs: 1_070_000,
        },
        async (msg) => {
          deliveries.push(msg);
        }
      );
      assert.equal(afterCooldown.sent, true);
      assert.equal(deliveries.length, 2);
    } finally {
      if (prev === undefined) delete process.env.OPS_ALERT_EMAIL;
      else process.env.OPS_ALERT_EMAIL = prev;
    }
  });

  it("catches delivery failures and computes bounded latency threshold", async () => {
    const prevEmail = process.env.OPS_ALERT_EMAIL;
    const prevThresh = process.env.HEALTH_LATENCY_ALERT_MS;
    process.env.OPS_ALERT_EMAIL = "ops@example.org";
    process.env.HEALTH_LATENCY_ALERT_MS = "1500";

    try {
      assert.equal(getHealthLatencyThresholdMs(), 1500);
      process.env.HEALTH_LATENCY_ALERT_MS = "invalid";
      assert.equal(getHealthLatencyThresholdMs(), 2000);

      const failed = await dispatchOpsAlert(
        {
          key: "WEBHOOK_STRIPE_ERROR",
          severity: "CRITICAL",
          title: "Stripe failure",
          summary: "Provider unavailable",
        },
        async () => {
          throw new Error("SMTP down");
        }
      );
      assert.equal(failed.sent, false);
      if (!failed.sent) assert.equal(failed.reason, "DELIVERY_FAILED");
    } finally {
      if (prevEmail === undefined) delete process.env.OPS_ALERT_EMAIL;
      else process.env.OPS_ALERT_EMAIL = prevEmail;
      if (prevThresh === undefined) delete process.env.HEALTH_LATENCY_ALERT_MS;
      else process.env.HEALTH_LATENCY_ALERT_MS = prevThresh;
    }
  });
});
