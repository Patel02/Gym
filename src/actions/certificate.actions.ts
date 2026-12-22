"use server";

import { getClassPlacing } from "@/lib/placings";
import { randomBytes } from "crypto";
import { getSiteUrl } from "@/lib/site";
import { ORG } from "@/lib/org";
import { errorMessage } from "@/lib/utils";
import { auth } from "@/auth";
import { generateQrDataUrl } from "@/lib/qr-generator";
import { prisma } from "@/lib/prisma";
import { DEFAULT_CLUB_LOGO, resolveBrandingLogo } from "@/lib/branding-logo";

export interface CompetitionCertificatePayload {
  certificateId: string;
  verificationCode: string;
  verificationUrl: string;
  qrDataUrl: string;
  athleteId: string;
  athleteName: string;
  email: string | null;
  gender: string;
  weightClass: string;
  bodyweight: number;
  division: string;
  equipment: string;
  meetId: string;
  meetTitle: string;
  meetLocation: string;
  meetDate: string;
  bestSquat: number;
  bestBench: number;
  bestDeadlift: number;
  total: number;
  ipfGlPoints: number;
  rank: number | null;
  totalLiftersInClass: number;
  medal: "GOLD" | "SILVER" | "BRONZE" | "PARTICIPATION";
  medalText: string;
  issueDate: string;
  federationName?: string;
  tagline?: string;
  logoUrl?: string | null;
  primaryColor?: string;
  sealText?: string;
  presidentName?: string;
  presidentSignUrl?: string | null;
  secretaryName?: string;
  secretarySignUrl?: string | null;
}

export interface AthleteIdCardPayload {
  cardNumber: string;
  athleteId: string;
  athleteName: string;
  email: string | null;
  image: string | null;
  role: string;
  planType: string;
  status: "ACTIVE" | "EXPIRED" | "SUSPENDED" | "PENDING";
  startDate: string;
  endDate: string;
  gender: string;
  weightClass: string;
  clubState: string;
  qrDataUrl: string;
  verificationUrl: string;
  isVerified: boolean;
  tenantOrganizationName?: string;
  tenantTagline?: string;
  tenantLogoUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  sealText?: string;
  presidentName?: string;
  secretaryName?: string;
}

/**
 * Get or auto-issue official competition certificates for an athlete's meets
 */
export async function getAthleteCertificatesAction(
  targetUserId?: string
): Promise<{
  success: boolean;
  certificates?: CompetitionCertificatePayload[];
  error?: string;
}> {
  try {
    const session = await auth();
    const callerId = session?.user?.id;
    const callerRole = session?.user?.role;
    const effectiveUserId = targetUserId || callerId;

    if (!callerId || !effectiveUserId) {
      return { success: false, error: "Authentication required" };
    }

    if (
      effectiveUserId !== callerId &&
      callerRole !== "ADMIN" &&
      callerRole !== "SUPER_ADMIN"
    ) {
      return { success: false, error: "Forbidden. Cannot access another athlete's certificates." };
    }

    const db = prisma;

    // Fetch user details
    const user = await db.user.findUnique({
      where: { id: effectiveUserId },
      include: {
        profile: {
          include: { club: true },
        },
      },
    });

    if (!user) {
      return { success: false, error: "Athlete record not found" };
    }

    // Fetch results for this athlete
    // Certificates exist only for finished meets (an admin marks a meet COMPLETED).
    const results = await db.result.findMany({
      where: { userId: effectiveUserId, event: { status: "COMPLETED" } },
      include: {
        event: true,
      },
      orderBy: {
        event: {
          date: "desc",
        },
      },
    });

    if (results.length === 0) {
      return { success: true, certificates: [] };
    }

    const certificates: CompetitionCertificatePayload[] = [];
    const appUrl = getSiteUrl();

    // Query active tenant branding if configured
    const activeBranding = await db.tenantBranding.findFirst({
      where: { isApproved: true },
      orderBy: { updatedAt: "desc" },
    });

    for (const r of results) {
      const event = r.event;

      // 1. Fetch or create Certificate record
      let certRecord = await db.certificate.findFirst({
        where: {
          userId: effectiveUserId,
          eventId: event.id,
        },
      });

      if (!certRecord) {
        // Unique, unguessable code issued by this association.
        const verificationCode = `WPIGJ-CERT-${new Date(event.date).getFullYear()}-${randomBytes(5).toString("hex").toUpperCase()}`;

        try {
          certRecord = await db.certificate.create({
            data: {
              verificationCode,
              userId: effectiveUserId,
              eventId: event.id,
              issueDate: new Date(),
            },
          });
        } catch {
          // If collision or concurrent insert, re-query
          certRecord = await db.certificate.findFirst({
            where: {
              userId: effectiveUserId,
              eventId: event.id,
            },
          });
        }
      }

      if (!certRecord) continue;
      const verificationCode = certRecord.verificationCode;
      const verificationUrl = `${appUrl}/verify/${verificationCode}`;

      // Generate dynamic QR Code for instant scanning
      const qrDataUrl = await generateQrDataUrl(verificationUrl, {
        width: 360,
        margin: 1,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
      });

      // 2. Fetch meet registration metadata for division & bodyweight
      const registration = await db.meetRegistration.findUnique({
        where: {
          userId_eventId: {
            userId: effectiveUserId,
            eventId: event.id,
          },
        },
      });

      // IPF placing within the lifter's gender + weight class (shared helper).
      const placing = await getClassPlacing(event.id, effectiveUserId);
      const rank = placing.place;
      const totalLiftersInClass = placing.classSize;
      const { medal, medalText } = placing;

      certificates.push({
        certificateId: certRecord?.id || r.id,
        verificationCode,
        verificationUrl,
        qrDataUrl,
        athleteId: effectiveUserId,
        athleteName: user.name || "Verified Athlete",
        email: user.email,
        gender: user.profile?.gender || "MALE",
        weightClass: user.profile?.weightClass?.replace("WC_", "") || "83",
        bodyweight: registration?.bodyweight || 0,
        division: registration?.division || "OPEN",
        equipment: registration?.equipment || "RAW",
        meetId: event.id,
        meetTitle: event.title,
        meetLocation: event.location,
        meetDate: event.date.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        bestSquat: r.bestSquat || 0,
        bestBench: r.bestBench || 0,
        bestDeadlift: r.bestDeadlift || 0,
        total: r.total || 0,
        ipfGlPoints: r.ipfGlPoints || 0,
        rank: rank || null,
        totalLiftersInClass,
        medal,
        medalText,
        issueDate: (certRecord?.issueDate || new Date()).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        federationName: activeBranding?.organizationName || ORG.name,
        tagline: activeBranding?.tagline || ORG.affiliation,
        logoUrl: resolveBrandingLogo(activeBranding?.logoUrl, DEFAULT_CLUB_LOGO),
        primaryColor: activeBranding?.primaryColor || "#b8860b",
        sealText: activeBranding?.sealText || ORG.shortName,
        presidentName: activeBranding?.presidentName || ORG.presidentName,
        presidentSignUrl: activeBranding?.presidentSignUrl || null,
        secretaryName: activeBranding?.secretaryName || ORG.secretaryName,
        secretarySignUrl: activeBranding?.secretarySignUrl || null,
      });
    }

    return {
      success: true,
      certificates,
    };
  } catch (error: unknown) {
    console.error("Failed to get athlete certificates:", error);
    return { success: false, error: errorMessage(error) || "Failed to load certificates" };
  }
}

/**
 * Get official Athlete Digital ID Card pass details
 */
export async function getAthleteIdCardAction(
  targetUserId?: string
): Promise<{
  success: boolean;
  idCard?: AthleteIdCardPayload;
  error?: string;
}> {
  try {
    const session = await auth();
    const callerId = session?.user?.id;
    const callerRole = session?.user?.role;
    const effectiveUserId = targetUserId || callerId;

    if (!callerId || !effectiveUserId) {
      return { success: false, error: "Authentication required" };
    }

    if (
      effectiveUserId !== callerId &&
      callerRole !== "ADMIN" &&
      callerRole !== "SUPER_ADMIN"
    ) {
      return { success: false, error: "Forbidden. Cannot access another athlete's ID card." };
    }

    const db = prisma;

    const user = await db.user.findUnique({
      where: { id: effectiveUserId },
      include: {
        profile: {
          include: { club: true },
        },
        memberships: {
          orderBy: { endDate: "desc" },
          take: 1,
        },
      },
    });

    if (!user) {
      return { success: false, error: "Athlete not found" };
    }

    const membership = user.memberships?.[0] || null;
    const cardNumber = membership?.cardNumber || `FED-2026-${effectiveUserId.slice(-4).toUpperCase()}`;
    const appUrl = getSiteUrl();
    const verificationUrl = `${appUrl}/verify/${cardNumber}`;

    const qrDataUrl = await generateQrDataUrl(verificationUrl, {
      width: 320,
      margin: 1,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });

    const isExpired = membership ? new Date(membership.endDate) < new Date() : false;
    const status = membership
      ? isExpired
        ? "EXPIRED"
        : (membership.status as AthleteIdCardPayload["status"])
      : "PENDING";

    // Query active approved tenant branding if configured
    const activeBranding = await db.tenantBranding.findFirst({
      where: { isApproved: true },
      orderBy: { updatedAt: "desc" },
    });

    const idCard: AthleteIdCardPayload = {
      cardNumber,
      athleteId: effectiveUserId,
      athleteName: user.name || "Federation Athlete",
      email: user.email,
      image: user.image || null,
      role: user.role || "MEMBER",
      planType: membership?.planType?.replace("_", " ") || "ANNUAL COMPETITIVE ATHLETE",
      status,
      startDate: (membership?.startDate || new Date()).toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      }),
      endDate: (
        membership?.endDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      ).toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      }),
      gender: user.profile?.gender || "MALE",
      weightClass: user.profile?.weightClass?.replace("WC_", "") ? `${user.profile.weightClass.replace("WC_", "")} KG` : "83 KG",
      clubState: user.profile?.club?.name || user.profile?.club?.state || "Independent",
      qrDataUrl,
      verificationUrl,
      isVerified: status === "ACTIVE",
      tenantOrganizationName: activeBranding?.organizationName || ORG.name,
      tenantTagline: activeBranding?.tagline || ORG.affiliation,
      tenantLogoUrl: activeBranding?.logoUrl || null,
      primaryColor: activeBranding?.primaryColor || "#e6501b",
      secondaryColor: activeBranding?.secondaryColor || "#0a0a0a",
      sealText: activeBranding?.sealText || ORG.shortName,
      presidentName: activeBranding?.presidentName || ORG.presidentName,
      secretaryName: activeBranding?.secretaryName || ORG.secretaryName,
    };

    return {
      success: true,
      idCard,
    };
  } catch (error: unknown) {
    console.error("Failed to fetch athlete ID card:", error);
    return { success: false, error: errorMessage(error) || "Failed to load ID card" };
  }
}
