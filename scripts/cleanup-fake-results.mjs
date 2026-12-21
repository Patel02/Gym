// One-off cleanup for data written by the old homepage "sample attempts" seeder
// and the old auto-enroll (which enrolled any 20 users, admins included).
//
//   node scripts/cleanup-fake-results.mjs           -> dry run, prints what it would change
//   node scripts/cleanup-fake-results.mjs --apply   -> actually changes the database
//
// Take a database backup before running with --apply.
import { config as loadEnv } from "dotenv";

// Same order as Next.js and prisma.config.ts: .env.local first, then .env.
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const APPLY = process.argv.includes("--apply");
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

// The exact attempt sets the old seeder wrote (squat1..3, bench1..3, deadlift1..3).
const SAMPLE_ATTEMPTS = [
  [230, 245, -255, 155, 165, -170, 270, 285, 295],
  [215, 230, -240, 140, 150, 155, 250, 270, -280],
  [200, 210, 220, 135, -145, 145, 240, 255, 265],
  [145, 155, 162.5, 85, 92.5, -97.5, 175, 185, 195],
  [240, 255, 265, 160, 172.5, -177.5, 280, 300, -310],
];
const key = (r) =>
  [r.squat1, r.squat2, r.squat3, r.bench1, r.bench2, r.bench3, r.deadlift1, r.deadlift2, r.deadlift3].join(",");
const sampleKeys = new Set(SAMPLE_ATTEMPTS.map((a) => a.join(",")));

async function main() {
  const results = await prisma.result.findMany({
    include: { user: { select: { name: true, email: true, role: true } }, event: { select: { title: true } } },
  });

  const seeded = results.filter((r) => sampleKeys.has(key(r)));
  const staff = results.filter((r) => r.user.role !== "MEMBER");

  console.log(`\nResults with the old fake sample attempts: ${seeded.length}`);
  for (const r of seeded) console.log(`  - ${r.user.name} (${r.user.email}) @ ${r.event.title}: total ${r.total}`);

  console.log(`\nResults belonging to staff accounts (admin/referee/etc.): ${staff.length}`);
  for (const r of staff) console.log(`  - ${r.user.name} [${r.user.role}] @ ${r.event.title}`);

  // Old registration code copied planned openers into attempt 1 as if lifted.
  const regs = await prisma.meetRegistration.findMany({ select: { userId: true, eventId: true, paymentRef: true } });
  const openerMap = new Map();
  for (const r of regs) {
    try {
      const m = JSON.parse(r.paymentRef || "{}");
      if (m.squatOpener) openerMap.set(`${r.userId}:${r.eventId}`, m);
    } catch {}
  }
  const openerRows = results.filter((r) => {
    const m = openerMap.get(`${r.userId}:${r.eventId}`);
    return (
      m &&
      !sampleKeys.has(key(r)) &&
      r.squat1 === m.squatOpener && r.bench1 === m.benchOpener && r.deadlift1 === m.deadliftOpener &&
      [r.squat2, r.squat3, r.bench2, r.bench3, r.deadlift2, r.deadlift3].every((v) => v === null)
    );
  });
  console.log(`\nResults where planned openers were stored as lifts: ${openerRows.length}`);
  for (const r of openerRows) console.log(`  - ${r.user.name} @ ${r.event.title}`);

  // Records that were set from fake results (same athlete, meet and weight).
  const records = await prisma.nationalRecord.findMany();
  const fakeRecords = records.filter((rec) =>
    seeded.some(
      (r) =>
        r.userId === rec.athleteId &&
        r.eventId === rec.meetId &&
        [r.bestSquat, r.bestBench, r.bestDeadlift, r.total].includes(rec.weight),
    ),
  );
  console.log(`\nNational records set from fake results: ${fakeRecords.length}`);

  if (!APPLY) {
    console.log("\nDry run only. Re-run with --apply to clean these up.\n");
    return;
  }

  await prisma.$transaction(async (tx) => {
    // Seeded rows: reset attempts to empty (keeps the lifter's entry, removes invented lifts).
    for (const r of seeded) {
      await tx.result.update({
        where: { id: r.id },
        data: {
          squat1: null, squat2: null, squat3: null, bestSquat: null,
          bench1: null, bench2: null, bench3: null, bestBench: null,
          deadlift1: null, deadlift2: null, deadlift3: null, bestDeadlift: null,
          total: 0, ipfGlPoints: 0, rank: null, version: { increment: 1 },
        },
      });
    }
    for (const r of openerRows) {
      await tx.result.update({
        where: { id: r.id },
        data: {
          squat1: null, bench1: null, deadlift1: null,
          bestSquat: null, bestBench: null, bestDeadlift: null,
          total: 0, ipfGlPoints: 0, rank: null, version: { increment: 1 },
        },
      });
    }
    // Staff accounts should never have been entered as lifters.
    for (const r of staff) {
      await tx.result.delete({ where: { id: r.id } });
      await tx.meetRegistration.deleteMany({ where: { userId: r.userId, eventId: r.eventId } });
    }
    if (fakeRecords.length) {
      await tx.nationalRecord.deleteMany({ where: { id: { in: fakeRecords.map((r) => r.id) } } });
    }
  });

  console.log("\nCleanup applied.\n");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
