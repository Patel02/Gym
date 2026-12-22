import { execSync } from "node:child_process";

const branches = [
  "origin/main",
  "origin/fix/full-project",
  "origin/fix/registration-and-smtp-email",
];

execSync("git fetch --all --prune", { stdio: "inherit" });

const resolvedHashes = new Map();

for (const branch of branches) {
  console.log(`\n=== ${branch} ===`);
  try {
    const hash = execSync(`git rev-parse ${branch}`, { encoding: "utf8" }).trim();
    const out = execSync(`git log ${branch} --oneline -n 3`, { encoding: "utf8" }).trim();
    resolvedHashes.set(branch, hash);
    console.log(out);
  } catch {
    console.log("Branch not found on remote.");
  }
}

const uniqueHashes = new Set(resolvedHashes.values());
if (uniqueHashes.size === 1 && resolvedHashes.size === branches.length) {
  console.log(`\n[OK] All ${branches.length} branches are synchronized at ${[...uniqueHashes][0].slice(0, 7)}.`);
} else {
  console.warn("\n[WARN] Branch drift detected across tracked branches:");
  for (const [branch, hash] of resolvedHashes.entries()) {
    console.warn(`  - ${branch}: ${hash.slice(0, 7)}`);
  }
}
