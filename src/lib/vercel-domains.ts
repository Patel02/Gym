export type VercelDomainResult =
  | {
      ok: true;
      domain: string;
      verified: boolean;
      misconfigured: boolean;
    }
  | {
      ok: false;
      domain: string;
      reason:
        | "VERCEL_ENV_MISSING"
        | "INVALID_DOMAIN"
        | "VERCEL_UNAUTHORIZED"
        | "VERCEL_RATE_LIMITED"
        | `VERCEL_API_${number}`
        | "NETWORK_ERROR";
    };

function normalizeVercelDomain(rawDomain: string): string | null {
  const withoutSchemeAndPath = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0] ?? "";

  if (!withoutSchemeAndPath || withoutSchemeAndPath.includes(":") || withoutSchemeAndPath.length > 253) {
    return null;
  }
  const cleaned = withoutSchemeAndPath;
  if (
    cleaned === "localhost" ||
    cleaned.endsWith(".local") ||
    cleaned.endsWith(".internal") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)
  ) {
    return null;
  }
  if (!/^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function getVercelConfig() {
  const token = process.env.VERCEL_TOKEN?.trim();
  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  const teamId = process.env.VERCEL_TEAM_ID?.trim();
  if (!token || !projectId) return null;
  return { token, projectId, teamId };
}

function mapHttpError(
  status: number
): "VERCEL_UNAUTHORIZED" | "VERCEL_RATE_LIMITED" | `VERCEL_API_${number}` {
  if (status === 401 || status === 403) return "VERCEL_UNAUTHORIZED";
  if (status === 429) return "VERCEL_RATE_LIMITED";
  return `VERCEL_API_${status}`;
}

export async function attachVercelProjectDomain(rawDomain: string): Promise<VercelDomainResult> {
  const domain = normalizeVercelDomain(rawDomain);
  if (!domain) return { ok: false, domain: rawDomain, reason: "INVALID_DOMAIN" };

  const cfg = getVercelConfig();
  if (!cfg) return { ok: false, domain, reason: "VERCEL_ENV_MISSING" };

  const query = cfg.teamId ? `?teamId=${encodeURIComponent(cfg.teamId)}` : "";
  try {
    const res = await fetch(
      `https://api.vercel.com/v10/projects/${encodeURIComponent(cfg.projectId)}/domains${query}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: domain }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!res.ok) {
      return { ok: false, domain, reason: mapHttpError(res.status) };
    }

    const data = (await res.json()) as { verified?: boolean; misconfigured?: boolean };
    return {
      ok: true,
      domain,
      verified: Boolean(data.verified),
      misconfigured: Boolean(data.misconfigured),
    };
  } catch {
    return { ok: false, domain, reason: "NETWORK_ERROR" };
  }
}

export async function verifyVercelProjectDomain(rawDomain: string): Promise<VercelDomainResult> {
  const domain = normalizeVercelDomain(rawDomain);
  if (!domain) return { ok: false, domain: rawDomain, reason: "INVALID_DOMAIN" };

  const cfg = getVercelConfig();
  if (!cfg) return { ok: false, domain, reason: "VERCEL_ENV_MISSING" };

  const query = cfg.teamId ? `?teamId=${encodeURIComponent(cfg.teamId)}` : "";
  try {
    const res = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(domain)}/verify${query}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!res.ok) {
      return { ok: false, domain, reason: mapHttpError(res.status) };
    }

    const data = (await res.json()) as { verified?: boolean; misconfigured?: boolean };
    return {
      ok: true,
      domain,
      verified: Boolean(data.verified),
      misconfigured: Boolean(data.misconfigured),
    };
  } catch {
    return { ok: false, domain, reason: "NETWORK_ERROR" };
  }
}
