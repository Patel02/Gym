import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

const rawUrl = process.env.DATABASE_URL || "";

export function inspectPoolerUrl(urlStr) {
  if (!urlStr) return { ok: false, reason: "DATABASE_URL_MISSING" };
  try {
    const parsed = new URL(urlStr);
    const isPoolerPort = parsed.port === "6543";
    const hasPgBouncer = parsed.searchParams.get("pgbouncer") === "true";
    return {
      ok: isPoolerPort && hasPgBouncer,
      host: parsed.hostname,
      port: parsed.port || "default",
      pgbouncer: parsed.searchParams.get("pgbouncer"),
    };
  } catch {
    return { ok: false, reason: "INVALID_DATABASE_URL" };
  }
}

const report = inspectPoolerUrl(rawUrl);
console.log(JSON.stringify(report, null, 2));
if (!report.ok && process.argv.includes("--strict")) {
  process.exitCode = 1;
}
