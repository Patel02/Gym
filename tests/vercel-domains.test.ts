import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  attachVercelProjectDomain,
  verifyVercelProjectDomain,
} from "../src/lib/vercel-domains.ts";

describe("Vercel Domains API Client", () => {
  it("fails closed when VERCEL_TOKEN or VERCEL_PROJECT_ID is missing", async () => {
    const prevToken = process.env.VERCEL_TOKEN;
    const prevProject = process.env.VERCEL_PROJECT_ID;
    delete process.env.VERCEL_TOKEN;
    delete process.env.VERCEL_PROJECT_ID;

    try {
      const res = await attachVercelProjectDomain("gujarat.example.org");
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.reason, "VERCEL_ENV_MISSING");
    } finally {
      if (prevToken !== undefined) process.env.VERCEL_TOKEN = prevToken;
      if (prevProject !== undefined) process.env.VERCEL_PROJECT_ID = prevProject;
    }
  });

  it("rejects invalid, localhost, port-qualified, or IPv4 hosts before any network call", async () => {
    for (const badHost of [
      "http://localhost:3000",
      "example.com:8080",
      "127.0.0.1",
      "tenant.local",
      "not_a_host",
    ]) {
      const res = await verifyVercelProjectDomain(badHost);
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.reason, "INVALID_DOMAIN");
    }
  });

  it("attaches and verifies domains cleanly with optional teamId and maps HTTP errors", async () => {
    const prevToken = process.env.VERCEL_TOKEN;
    const prevProject = process.env.VERCEL_PROJECT_ID;
    const prevTeam = process.env.VERCEL_TEAM_ID;
    const originalFetch = globalThis.fetch;

    process.env.VERCEL_TOKEN = "test-token";
    process.env.VERCEL_PROJECT_ID = "prj_test123";
    process.env.VERCEL_TEAM_ID = "team_abc";

    try {
      let calledUrl = "";
      globalThis.fetch = (async (input: string | URL | Request) => {
        calledUrl = typeof input === "string" ? input : input.toString();
        return new Response(JSON.stringify({ verified: true, misconfigured: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch;

      const attachRes = await attachVercelProjectDomain("https://Gujarat.Example.org/path");
      assert.equal(attachRes.ok, true);
      if (attachRes.ok) {
        assert.equal(attachRes.domain, "gujarat.example.org");
        assert.equal(attachRes.verified, true);
        assert.equal(attachRes.misconfigured, false);
      }
      assert.match(calledUrl, /\/v10\/projects\/prj_test123\/domains\?teamId=team_abc$/);

      globalThis.fetch = (async () => new Response("Unauthorized", { status: 401 })) as typeof fetch;
      const unauthRes = await verifyVercelProjectDomain("gujarat.example.org");
      assert.equal(unauthRes.ok, false);
      if (!unauthRes.ok) assert.equal(unauthRes.reason, "VERCEL_UNAUTHORIZED");

      globalThis.fetch = (async () => new Response("Too Many Requests", { status: 429 })) as typeof fetch;
      const rateRes = await verifyVercelProjectDomain("gujarat.example.org");
      assert.equal(rateRes.ok, false);
      if (!rateRes.ok) assert.equal(rateRes.reason, "VERCEL_RATE_LIMITED");
    } finally {
      globalThis.fetch = originalFetch;
      if (prevToken === undefined) delete process.env.VERCEL_TOKEN;
      else process.env.VERCEL_TOKEN = prevToken;
      if (prevProject === undefined) delete process.env.VERCEL_PROJECT_ID;
      else process.env.VERCEL_PROJECT_ID = prevProject;
      if (prevTeam === undefined) delete process.env.VERCEL_TEAM_ID;
      else process.env.VERCEL_TEAM_ID = prevTeam;
    }
  });
});
