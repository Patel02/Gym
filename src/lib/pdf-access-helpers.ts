import crypto from "crypto";

const PDF_STAFF_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "MEET_DIRECTOR"]);

export function getCredentialSigningSecret(overrideSecret?: string): string | null {
  const s =
    overrideSecret ??
    process.env.CREDENTIAL_SIGNING_SECRET ??
    process.env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET;
  const trimmed = typeof s === "string" ? s.trim() : "";
  return trimmed.length > 0 ? trimmed : null;
}

export function signCredentialHmac(code: string, overrideSecret?: string): string | null {
  const secret = getCredentialSigningSecret(overrideSecret);
  if (!secret || !code) return null;
  return crypto.createHmac("sha256", secret).update(code).digest("hex");
}

export function verifyHmacToken(
  code: string,
  providedToken?: string | null,
  overrideSecret?: string
): boolean {
  if (!code || !providedToken) return false;
  const expected = signCredentialHmac(code, overrideSecret);
  if (!expected) return false;

  const a = Buffer.from(providedToken.trim(), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function evaluateAthletePdfAccess(params: {
  sessionUserId?: string | null;
  sessionRole?: string | null;
  targetUserId?: string | null;
}):
  | { allowed: true; status: 200; reason: "OK" }
  | { allowed: false; status: 401 | 403; reason: "UNAUTHORIZED" | "IDOR_FORBIDDEN" } {
  if (!params.sessionUserId || !params.sessionRole) {
    return { allowed: false, status: 401, reason: "UNAUTHORIZED" };
  }

  const isStaff = PDF_STAFF_ROLES.has(params.sessionRole);
  if (!isStaff && params.sessionUserId !== params.targetUserId) {
    return { allowed: false, status: 403, reason: "IDOR_FORBIDDEN" };
  }

  return { allowed: true, status: 200, reason: "OK" };
}
