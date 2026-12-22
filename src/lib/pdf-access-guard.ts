import { prisma } from "@/lib/prisma";
import { evaluateAthletePdfAccess } from "@/lib/pdf-access-helpers";

export { evaluateAthletePdfAccess } from "@/lib/pdf-access-helpers";

export async function canAccessAthletePdf(params: {
  sessionUserId?: string | null;
  sessionRole?: string | null;
  targetUserId: string;
  certificateCode?: string | null;
}): Promise<
  | { allowed: true; status: 200; reason: "OK" }
  | { allowed: false; status: 401 | 403 | 404; reason: string }
> {
  const baseCheck = evaluateAthletePdfAccess(params);
  if (!baseCheck.allowed) return baseCheck;

  const isStaff = ["SUPER_ADMIN", "ADMIN", "MEET_DIRECTOR"].includes(params.sessionRole || "");

  if (params.certificateCode) {
    const cert = await prisma.certificate.findFirst({
      where: { verificationCode: params.certificateCode },
      select: { userId: true },
    });
    if (!cert) {
      return { allowed: false, status: 404, reason: "NOT_FOUND" };
    }
    if (!isStaff && cert.userId !== params.sessionUserId) {
      return { allowed: false, status: 403, reason: "CERT_OWNER_MISMATCH" };
    }
  }

  return { allowed: true, status: 200, reason: "OK" };
}
