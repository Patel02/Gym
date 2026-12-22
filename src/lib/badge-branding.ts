import { prisma } from "@/lib/prisma";
import { ORG } from "@/lib/org";
import { resolveTenantContext } from "@/lib/tenant-context";
import { isValidHexColor } from "@/lib/tenant-helpers";

export type BadgeBranding = {
  organizationName: string;
  logoUrl: string;
  primaryColor: string;
  sealText: string;
  source: "tenant" | "fallback";
  rejectedDraftRequested: boolean;
};

function sanitizeHex(input?: string | null): string {
  if (input && isValidHexColor(input)) {
    return input.trim();
  }
  return "#e6501b";
}

/**
 * Resolves only approved & active tenant branding for SVG badges.
 * Unapproved drafts never leak onto public or shared badge assets.
 */
export async function resolveApprovedBadgeBranding(
  explicitTenantId?: string | null
): Promise<BadgeBranding> {
  const ctx = await resolveTenantContext();
  const targetId = explicitTenantId?.trim() || ctx.tenantId;

  if (targetId) {
    try {
      const row = await prisma.tenantBranding.findFirst({
        where: {
          id: targetId,
          isApproved: true,
          user: { isActive: true },
        },
        select: {
          organizationName: true,
          logoUrl: true,
          primaryColor: true,
          sealText: true,
        },
      });

      if (row) {
        return {
          organizationName: row.organizationName || ORG.name,
          logoUrl: row.logoUrl || "/images/wpi-logo-transparent.webp",
          primaryColor: sanitizeHex(row.primaryColor),
          sealText: row.sealText || "APPROVED TENANT",
          source: "tenant",
          rejectedDraftRequested: false,
        };
      }
    } catch {
      // Fall back to safe ORG defaults
    }
  }

  return {
    organizationName: ORG.name,
    logoUrl: "/images/wpi-logo-transparent.webp",
    primaryColor: "#e6501b",
    sealText: "FEDERATION RATIFIED",
    source: "fallback",
    rejectedDraftRequested: Boolean(explicitTenantId?.trim()),
  };
}
