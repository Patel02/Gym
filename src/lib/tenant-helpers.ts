export const RESERVED_TENANT_SLUGS = new Set([
  "www",
  "api",
  "admin",
  "super-admin",
  "app",
  "default",
  "static",
  "assets",
  "cdn",
  "mail",
  "auth",
  "vercel",
]);

export class TenantScopeError extends Error {
  constructor(message = "Tenant scope violation: missing or invalid tenant owner ID.") {
    super(message);
    this.name = "TenantScopeError";
  }
}

export function normalizeHostToSlug(rawHost: string | null, rootDomain?: string): string | null {
  if (!rawHost) return null;
  const host = rawHost.split(":")[0]?.toLowerCase().trim();
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1") return null;

  if (rootDomain) {
    const cleanRoot = rootDomain.split(":")[0]?.toLowerCase().trim();
    if (!cleanRoot) return null;
    if (host.endsWith(`.${cleanRoot}`)) {
      const sub = host.slice(0, -(cleanRoot.length + 1));
      if (sub && !sub.includes(".") && !RESERVED_TENANT_SLUGS.has(sub)) {
        return sub;
      }
    }
    return null;
  }

  // Skip Vercel preview / default hostnames when NEXT_PUBLIC_ROOT_DOMAIN is not set
  if (host.endsWith(".vercel.app")) return null;

  const parts = host.split(".");
  if (parts.length >= 3 && !RESERVED_TENANT_SLUGS.has(parts[0])) {
    return parts[0];
  }
  return null;
}

export function sanitizeTenantSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export function validateTenantSlug(rawSlug: string): { ok: true; slug: string } | { ok: false; error: string } {
  const slug = sanitizeTenantSlug(rawSlug);
  if (slug.length < 3 || slug.length > 48) {
    return { ok: false, error: "Tenant slug must be between 3 and 48 characters." };
  }
  if (RESERVED_TENANT_SLUGS.has(slug)) {
    return { ok: false, error: `The slug "${slug}" is reserved and cannot be assigned.` };
  }
  return { ok: true, slug };
}

export function isValidHexColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

export function validateCustomDomainHost(
  rawDomain: string
): { ok: true; domain: string } | { ok: false; error: string } {
  const cleaned = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .split(":")[0];

  if (!cleaned || cleaned.length > 253) {
    return { ok: false, error: "Enter a valid domain name (e.g., gujarat.wpigujarat.in)." };
  }
  if (
    cleaned === "localhost" ||
    cleaned.endsWith(".local") ||
    cleaned.endsWith(".internal") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)
  ) {
    return { ok: false, error: "Localhost and raw IP addresses cannot be verified as custom domains." };
  }
  if (!/^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(cleaned)) {
    return { ok: false, error: "Invalid DNS hostname format." };
  }
  return { ok: true, domain: cleaned };
}

/**
 * Enforces an explicit tenant owner (`userId`) on Prisma/DB queries so one
 * tenant's white-label branding or subscription data cannot leak to another.
 */
export function withTenantScope<T extends Record<string, unknown>>(
  ownerUserId: string | null | undefined,
  extraWhere?: T
): Omit<T, "userId"> & { userId: string } {
  const cleanId = typeof ownerUserId === "string" ? ownerUserId.trim() : "";
  if (!cleanId) {
    throw new TenantScopeError();
  }
  const rest = { ...(extraWhere ?? ({} as T)) } as Record<string, unknown>;
  delete rest.userId;
  return {
    ...(rest as Omit<T, "userId">),
    userId: cleanId,
  };
}

export function hasSuperAdminAccess(
  session: { user?: { id?: string | null; role?: string | null; isActive?: boolean | null } | null } | null | undefined
): boolean {
  if (!session?.user?.id) return false;
  if (session.user.isActive === false) return false;
  return session.user.role === "SUPER_ADMIN";
}

export function computeBrandingDiff<T extends Record<string, unknown>>(
  before: Partial<T> | null | undefined,
  after: Partial<T>,
  trackedKeys: readonly (keyof T)[]
): Record<string, { before: unknown; after: unknown }> {
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  for (const key of trackedKeys) {
    const prevVal = before?.[key] ?? null;
    const nextVal = after?.[key] ?? null;
    if (prevVal !== nextVal) {
      diff[String(key)] = { before: prevVal, after: nextVal };
    }
  }
  return diff;
}
