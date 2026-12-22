"use server";

import dns from "node:dns/promises";
import { errorMessage } from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { DEFAULT_FEDERATION_LOGO, resolveBrandingLogo } from "@/lib/branding-logo";
import {
  computeBrandingDiff,
  isValidHexColor,
  requireSuperAdminSession,
  validateCustomDomainHost,
  validateTenantSlug,
  withTenantScope,
} from "@/lib/tenant-context";
import {
  attachVercelProjectDomain,
  verifyVercelProjectDomain,
  type VercelDomainResult,
} from "@/lib/vercel-domains";

export interface TenantBrandingData {
  id?: string;
  userId?: string;
  organizationName: string;
  tagline?: string | null;
  slug?: string | null;
  logoUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  sealText?: string | null;
  presidentName?: string | null;
  presidentSignUrl?: string | null;
  secretaryName?: string | null;
  secretarySignUrl?: string | null;
  isApproved?: boolean;
}

const DEFAULT_BRANDING: TenantBrandingData = {
  organizationName: "WPI Association of Gujarat",
  tagline: "Official State Powerlifting Federation & Academy",
  slug: "wpi-gujarat",
  logoUrl: DEFAULT_FEDERATION_LOGO,
  primaryColor: "#e6501b",
  secondaryColor: "#0a0a0a",
  sealText: "OFFICIAL RATIFIED SEAL • GUJARAT POWERLIFTING",
  presidentName: "Dr. Rakesh Patel",
  presidentSignUrl: null,
  secretaryName: "Sanjay Dave",
  secretarySignUrl: null,
  isApproved: true,
};

// 1. Get Branding for current Admin or specific user
export async function getTenantBrandingAction(targetUserId?: string): Promise<{
  success: boolean;
  branding: TenantBrandingData;
  isCustomized: boolean;
  error?: string;
}> {
  try {
    const session = await auth();
    const effectiveUserId = targetUserId || session?.user?.id;

    if (!effectiveUserId) {
      return {
        success: true,
        branding: DEFAULT_BRANDING,
        isCustomized: false,
      };
    }

    const brandingRecord = await prisma.tenantBranding.findFirst({
      where: withTenantScope(effectiveUserId),
    });

    if (!brandingRecord) {
      // Check if user has organizationName in their subscription
      const sub = await prisma.federationSubscription.findUnique({
        where: { userId: effectiveUserId },
      });

      return {
        success: true,
        branding: {
          ...DEFAULT_BRANDING,
          organizationName: sub?.organizationName || DEFAULT_BRANDING.organizationName,
        },
        isCustomized: false,
      };
    }

    return {
      success: true,
      branding: {
        id: brandingRecord.id,
        userId: brandingRecord.userId,
        organizationName: brandingRecord.organizationName,
        tagline: brandingRecord.tagline,
        slug: brandingRecord.slug,
        logoUrl: resolveBrandingLogo(brandingRecord.logoUrl),
        primaryColor: brandingRecord.primaryColor || "#e6501b",
        secondaryColor: brandingRecord.secondaryColor || "#0a0a0a",
        sealText: brandingRecord.sealText,
        presidentName: brandingRecord.presidentName,
        presidentSignUrl: brandingRecord.presidentSignUrl,
        secretaryName: brandingRecord.secretaryName,
        secretarySignUrl: brandingRecord.secretarySignUrl,
        isApproved: brandingRecord.isApproved,
      },
      isCustomized: true,
    };
  } catch (err: unknown) {
    console.error("Failed to load tenant branding:", err);
    return {
      success: false,
      branding: DEFAULT_BRANDING,
      isCustomized: false,
      error: errorMessage(err),
    };
  }
}

// 2. Save or Update Tenant Branding
export async function updateTenantBrandingAction(data: {
  userId?: string;
  organizationName: string;
  tagline?: string;
  slug?: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor?: string;
  sealText?: string;
  presidentName?: string;
  presidentSignUrl?: string;
  secretaryName?: string;
  secretarySignUrl?: string;
  isApproved?: boolean;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Authentication required." };
    }

    // Role check: must be ADMIN or SUPER_ADMIN
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPER_ADMIN") {
      return { success: false, error: "Only administrators can customize white-label branding." };
    }

    // If caller is normal ADMIN, they can only edit their own branding
    const isSuperAdmin = session.user.role === "SUPER_ADMIN";
    let targetUserId = session.user.id;
    if (data.userId && isSuperAdmin) {
      targetUserId = data.userId;
    } else if (data.userId && data.userId !== session.user.id && !isSuperAdmin) {
      return { success: false, error: "Cross-tenant branding edits require Super Admin privileges." };
    }

    const orgName = data.organizationName.trim();
    if (!orgName) {
      return { success: false, error: "Federation / Gym Name is required." };
    }

    const primaryColor = (data.primaryColor || "#e6501b").trim();
    const secondaryColor = (data.secondaryColor || "#0a0a0a").trim();
    if (!isValidHexColor(primaryColor) || !isValidHexColor(secondaryColor)) {
      return { success: false, error: "Primary and secondary colors must be valid 6-digit hex values (e.g. #e6501b)." };
    }

    // Validate tenant slug cleanly and protect reserved subdomains
    const slugCheck = validateTenantSlug(data.slug || orgName);
    if (!slugCheck.ok) {
      return { success: false, error: slugCheck.error };
    }
    const generatedSlug = slugCheck.slug;

    // Prevent slug collision with a different tenant
    const slugOwner = await prisma.tenantBranding.findUnique({
      where: { slug: generatedSlug },
      select: { id: true, userId: true },
    });
    if (slugOwner && slugOwner.userId !== targetUserId) {
      return { success: false, error: `The tenant slug "${generatedSlug}" is already assigned to another organization.` };
    }

    const scopedWhere = withTenantScope(targetUserId);
    const existing = await prisma.tenantBranding.findFirst({
      where: scopedWhere,
    });

    const nextApproval =
      isSuperAdmin && typeof data.isApproved === "boolean"
        ? data.isApproved
        : existing?.isApproved ?? true;

    const nextFields = {
      organizationName: orgName,
      tagline: data.tagline?.trim() || null,
      slug: generatedSlug,
      logoUrl: data.logoUrl?.trim() || null,
      primaryColor,
      secondaryColor,
      sealText: data.sealText?.trim() || null,
      presidentName: data.presidentName?.trim() || null,
      presidentSignUrl: data.presidentSignUrl?.trim() || null,
      secretaryName: data.secretaryName?.trim() || null,
      secretarySignUrl: data.secretarySignUrl?.trim() || null,
      isApproved: nextApproval,
    };

    const updated = await prisma.tenantBranding.upsert({
      where: { userId: scopedWhere.userId },
      update: nextFields,
      create: {
        userId: scopedWhere.userId,
        ...nextFields,
      },
    });

    // Sync organizationName with their FederationSubscription if present
    await prisma.federationSubscription.updateMany({
      where: withTenantScope(targetUserId),
      data: { organizationName: orgName },
    });

    // Record exact field-level AuditLog diff for compliance
    const diff = computeBrandingDiff(
      existing,
      nextFields,
      [
        "organizationName",
        "tagline",
        "slug",
        "logoUrl",
        "primaryColor",
        "secondaryColor",
        "sealText",
        "presidentName",
        "secretaryName",
        "isApproved",
      ] as const
    );

    if (Object.keys(diff).length > 0) {
      await prisma.auditLog.create({
        data: {
          adminId: session.user.id,
          action: existing ? "UPDATE_BRANDING" : "CREATE_BRANDING",
          entityType: "TENANT_BRANDING",
          entityId: updated.id,
          details: JSON.stringify({
            targetUserId,
            diff,
            timestamp: new Date().toISOString(),
          }),
        },
      });
    }

    revalidatePath("/admin/branding");
    revalidatePath("/admin");
    revalidatePath("/super-admin");
    revalidatePath("/super-admin/white-label");
    revalidatePath("/");

    return {
      success: true,
      message: "White-label branding saved and applied successfully!",
      branding: updated,
    };
  } catch (err: unknown) {
    console.error("Update tenant branding error:", err);
    return { success: false, error: errorMessage(err) || "Failed to save branding." };
  }
}

// 3. Super Admin Action: List all Tenant Brandings
export async function superAdminListAllTenantBrandingsAction() {
  try {
    const guard = await requireSuperAdminSession();
    if (!guard.ok) {
      return { success: false, error: "Exclusive Super Admin access required." };
    }

    const brandings = await prisma.tenantBranding.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            subscription: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return { success: true, brandings };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) || "Failed to list tenant brandings." };
  }
}

// 3B. Super Admin Action: Full White-Label Workspace Data (Brandings + Tenant Admins + Branding Audit Trail)
export async function superAdminGetWhiteLabelWorkspaceAction() {
  try {
    const guard = await requireSuperAdminSession();
    if (!guard.ok) {
      return { success: false, error: "Exclusive Super Admin access required." };
    }

    const [brandings, tenantAdmins, recentLogs] = await Promise.all([
      prisma.tenantBranding.findMany({
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              subscription: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.user.findMany({
        where: {
          role: { in: ["ADMIN", "MEET_DIRECTOR", "SUPER_ADMIN"] },
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          subscription: { select: { organizationName: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.findMany({
        where: { entityType: "TENANT_BRANDING" },
        include: { admin: { select: { name: true, email: true } } },
        orderBy: { timestamp: "desc" },
        take: 15,
      }),
    ]);

    return {
      success: true,
      brandings,
      tenantAdmins,
      recentLogs,
    };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) || "Failed to load white-label workspace." };
  }
}

// 4. Super Admin Action: Toggle Tenant Branding Approval
export async function superAdminToggleBrandingApprovalAction(
  brandingId: string,
  isApproved: boolean
) {
  try {
    const guard = await requireSuperAdminSession();
    if (!guard.ok) {
      return { success: false, error: "Exclusive Super Admin access required." };
    }

    const updated = await prisma.tenantBranding.update({
      where: { id: brandingId },
      data: { isApproved },
    });

    await prisma.auditLog.create({
      data: {
        adminId: guard.userId,
        action: isApproved ? "APPROVE_BRANDING" : "SUSPEND_BRANDING",
        entityType: "TENANT_BRANDING",
        entityId: brandingId,
        details: JSON.stringify({
          isApproved,
          organizationName: updated.organizationName,
          timestamp: new Date().toISOString(),
        }),
      },
    });

    revalidatePath("/super-admin");
    revalidatePath("/super-admin/white-label");
    revalidatePath("/admin/branding");
    revalidatePath("/championships");
    revalidatePath("/");

    return {
      success: true,
      message: `White-label branding for ${updated.organizationName} is now ${isApproved ? "Approved & Live" : "Suspended"}.`,
      branding: updated,
    };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) || "Failed to update branding approval." };
  }
}

// 5. Super Admin Action: Inspect CNAME / A DNS Readiness for Custom Domains
export async function superAdminVerifyDomainDnsAction(rawDomain: string): Promise<{
  success: boolean;
  domain?: string;
  cnameRecords?: string[];
  aRecords?: string[];
  vercelCnameConfigured?: boolean;
  rootDomainConfigured?: boolean;
  error?: string;
}> {
  try {
    const guard = await requireSuperAdminSession();
    if (!guard.ok) {
      return { success: false, error: "Exclusive Super Admin access required." };
    }

    const hostCheck = validateCustomDomainHost(rawDomain);
    if (!hostCheck.ok) {
      return { success: false, error: hostCheck.error };
    }
    const domain = hostCheck.domain;

    const withTimeout = <T>(promise: Promise<T>, fallback: T): Promise<T> =>
      Promise.race([
        promise.catch(() => fallback),
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), 3500)),
      ]);

    const [cnameRecords, aRecords] = await Promise.all([
      withTimeout(dns.resolveCname(domain), [] as string[]),
      withTimeout(dns.resolve4(domain), [] as string[]),
    ]);

    const vercelCnameConfigured = cnameRecords.some(
      (c) =>
        c.toLowerCase().includes("vercel-dns.com") ||
        c.toLowerCase().includes("vercel.app")
    );

    return {
      success: true,
      domain,
      cnameRecords,
      aRecords,
      vercelCnameConfigured,
      rootDomainConfigured: Boolean(process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim()),
    };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) || "DNS lookup failed." };
  }
}

// 6. Super Admin Action: Attach or Verify Custom Domain via Vercel Domains API
export async function superAdminSyncVercelDomainAction(params: {
  brandingId?: string | null;
  domain: string;
  mode: "ATTACH" | "VERIFY";
}): Promise<
  | (VercelDomainResult & { isApproved?: boolean })
  | { ok: false; domain: string; reason: string }
> {
  try {
    const guard = await requireSuperAdminSession();
    if (!guard.ok) {
      return { ok: false, domain: params.domain, reason: "FORBIDDEN_SUPER_ADMIN_ONLY" };
    }

    const hostCheck = validateCustomDomainHost(params.domain);
    if (!hostCheck.ok) {
      return { ok: false, domain: params.domain, reason: hostCheck.error };
    }
    const domain = hostCheck.domain;

    let existing: {
      id: string;
      organizationName: string;
      slug: string | null;
      isApproved: boolean;
    } | null = null;

    if (params.brandingId) {
      existing = await prisma.tenantBranding.findUnique({
        where: { id: params.brandingId },
        select: { id: true, organizationName: true, slug: true, isApproved: true },
      });
      if (!existing) {
        return { ok: false, domain, reason: "BRANDING_NOT_FOUND" };
      }
    }

    const apiResult =
      params.mode === "ATTACH"
        ? await attachVercelProjectDomain(domain)
        : await verifyVercelProjectDomain(domain);

    await prisma.auditLog.create({
      data: {
        adminId: guard.userId,
        action: apiResult.ok
          ? `VERCEL_DOMAIN_${params.mode}_OK`
          : `VERCEL_DOMAIN_${params.mode}_FAILED`,
        entityType: "TENANT_BRANDING",
        entityId: existing?.id ?? domain,
        details: JSON.stringify({
          organizationName: existing?.organizationName ?? null,
          slug: existing?.slug ?? null,
          isApproved: existing?.isApproved ?? false,
          targetDomain: domain,
          result: apiResult,
          timestamp: new Date().toISOString(),
        }),
      },
    });

    revalidatePath("/super-admin/white-label");
    return existing ? { ...apiResult, isApproved: existing.isApproved } : apiResult;
  } catch (err: unknown) {
    return {
      ok: false,
      domain: params.domain,
      reason: errorMessage(err) || "Vercel domain sync failed.",
    };
  }
}

