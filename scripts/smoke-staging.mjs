const baseUrl = (process.env.STAGING_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

async function check(path, expectedStatuses, label) {
  const res = await fetch(`${baseUrl}${path}`, { redirect: "manual" });
  const ok = expectedStatuses.includes(res.status);
  console.log(`${ok ? "PASS" : "FAIL"} [${label}] ${path} -> ${res.status}`);
  if (!ok) process.exitCode = 1;
}

await check("/api/health", [200], "Health");
await check("/api/pdf/id-card", [400, 401, 403], "ID Card Auth Guard");
await check("/api/pdf/certificate", [400, 401, 403], "Certificate Auth Guard");
await check("/verify/INVALID-CODE-CHECK", [200, 404], "Verify Lookup");
