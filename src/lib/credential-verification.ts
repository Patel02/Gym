import { prisma } from "@/lib/prisma";
import { ORG } from "@/lib/org";
import { resolveTenantContext } from "@/lib/tenant-context";
import { verifyHmacToken } from "@/lib/pdf-access-helpers";

export { verifyHmacToken, signCredentialHmac } from "@/lib/pdf-access-helpers";

export type ApprovedTenantPdfBranding = {
  organizationName: string;
  logoUrl: string | null;
  primaryColor: string;
  presidentName: string | null;
  secretaryName: string | null;
  source: "tenant" | "fallback";
};

export type VerifiedCredentialPayload = {
  valid: boolean;
  reason: "OK" | "NOT_FOUND" | "INVALID_SIGNATURE";
  code: string;
  branding: ApprovedTenantPdfBranding;
};

/**
 * Resolves approved tenant branding for PDF/verification views; never leaks draft/suspended tenant config.
 */
export async function resolveApprovedBrandingForCredential(): Promise<ApprovedTenantPdfBranding> {
  try {
    const tenantCtx = await resolveTenantContext();
    if (tenantCtx.tenantId) {
      const approved = await prisma.tenantBranding.findFirst({
        where: {
          id: tenantCtx.tenantId,
          isApproved: true,
          user: { isActive: true },
        },
        select: {
          organizationName: true,
          logoUrl: true,
          primaryColor: true,
          presidentName: true,
          secretaryName: true,
        },
      });
      if (approved) {
        return {
          organizationName: approved.organizationName,
          logoUrl: approved.logoUrl,
          primaryColor: approved.primaryColor || "#e6501b",
          presidentName: approved.presidentName,
          secretaryName: approved.secretaryName,
          source: "tenant",
        };
      }
    }
  } catch {
    // Fall back safely to default ORG configuration
  }

  return {
    organizationName: ORG.name,
    logoUrl: "/images/wpi-logo-transparent.webp",
    primaryColor: "#e6501b",
    presidentName: ORG.presidentName || null,
    secretaryName: ORG.secretaryName || null,
    source: "fallback",
  };
}

export async function resolveVerifiedCredential(
  code: string,
  token?: string | null
): Promise<VerifiedCredentialPayload> {
  const branding = await resolveApprovedBrandingForCredential();

  const cert = await prisma.certificate.findFirst({
    where: { verificationCode: code },
    select: { verificationCode: true },
  });

  if (!cert) {
    return { valid: false, reason: "NOT_FOUND", code, branding };
  }

  if (token !== undefined && token !== null && !verifyHmacToken(code, token)) {
    return { valid: false, reason: "INVALID_SIGNATURE", code, branding };
  }

  return { valid: true, reason: "OK", code, branding };
}
