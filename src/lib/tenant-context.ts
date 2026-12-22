import { headers } from "next/headers";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ORG } from "@/lib/org";
import {
  hasSuperAdminAccess,
  normalizeHostToSlug,
  withTenantScope,
} from "@/lib/tenant-helpers";

export {
  computeBrandingDiff,
  hasSuperAdminAccess,
  isValidHexColor,
  normalizeHostToSlug,
  RESERVED_TENANT_SLUGS,
  sanitizeTenantSlug,
  TenantScopeError,
  validateCustomDomainHost,
  validateTenantSlug,
  withTenantScope,
} from "@/lib/tenant-helpers";

export type ResolvedTenant = {
  tenantId: string | null;
  ownerUserId: string | null;
  slug: string;
  organizationName: string;
  tagline: string | null;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  sealText: string | null;
  source: "host" | "fallback";
};

function defaultTenantContext(): ResolvedTenant {
  return {
    tenantId: null,
    ownerUserId: null,
    slug: "default",
    organizationName: ORG.name,
    tagline: ORG.affiliation || null,
    logoUrl: null,
    primaryColor: "#e6501b",
    secondaryColor: "#0a0a0a",
    sealText: null,
    source: "fallback",
  };
}

/**
 * Resolves approved white-label branding from the incoming request host/subdomain.
 * Never throws on unknown domains, missing rows, or DB hiccups — falls back to ORG defaults.
 */
export async function resolveTenantContext(): Promise<ResolvedTenant> {
  try {
    const h = await headers();
    const rawHost = h.get("x-forwarded-host") ?? h.get("host");
    const slug = normalizeHostToSlug(rawHost, process.env.NEXT_PUBLIC_ROOT_DOMAIN);
    if (!slug) return defaultTenantContext();

    const branding = await prisma.tenantBranding.findFirst({
      where: {
        slug,
        isApproved: true,
        user: { isActive: true },
      },
      select: {
        id: true,
        userId: true,
        slug: true,
        organizationName: true,
        tagline: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
        sealText: true,
      },
    });

    if (!branding || !branding.slug) {
      return defaultTenantContext();
    }

    return {
      tenantId: branding.id,
      ownerUserId: branding.userId,
      slug: branding.slug,
      organizationName: branding.organizationName,
      tagline: branding.tagline,
      logoUrl: branding.logoUrl,
      primaryColor: branding.primaryColor,
      secondaryColor: branding.secondaryColor,
      sealText: branding.sealText,
      source: "host",
    };
  } catch (err) {
    console.warn("[TenantContext] Fallback to default ORG:", err instanceof Error ? err.message : err);
    return defaultTenantContext();
  }
}

/**
 * Server-side SUPER_ADMIN gate backed by live PostgreSQL verification.
 */
export async function requireSuperAdminSession() {
  const session = await auth();
  if (!hasSuperAdminAccess(session)) {
    return { ok: false as const, status: 403 as const, session: null, userId: null };
  }

  const user = await prisma.user.findUnique({
    where: { id: session!.user!.id },
    select: { id: true, role: true, isActive: true },
  });

  if (!user || !user.isActive || user.role !== "SUPER_ADMIN") {
    return { ok: false as const, status: 403 as const, session: null, userId: null };
  }

  return { ok: true as const, status: 200 as const, session: session!, userId: user.id };
}

/**
 * Loads a single tenant's branding strictly scoped by `ownerUserId`.
 */
export async function getScopedTenantBranding(ownerUserId: string) {
  return prisma.tenantBranding.findFirst({
    where: withTenantScope(ownerUserId),
  });
}
