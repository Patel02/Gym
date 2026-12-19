import crypto from "crypto";

// Weigh-in identity check.
//
// This app does NOT do automated face recognition. The marshal looks at the
// lifter, their registered photo and their photo ID, and records a decision.
// The decision and who made it are what gets stored and audited.

export interface IdentityCheckResult {
  isMatch: boolean;
  status: "MARSHAL_CONFIRMED" | "NO_REFERENCE_PHOTO_ID_CHECKED";
  proofHash: string;
  verifiedAt: string;
  verifiedBy: string;
}

export function recordMarshalIdentityCheck(input: {
  registrationId: string;
  athleteId: string;
  marshal: string;
  hasReferencePhoto: boolean;
}): IdentityCheckResult {
  const verifiedAt = new Date().toISOString();
  // Tamper-evidence for the audit log entry: hash of who confirmed whom, and when.
  const proofHash = crypto
    .createHash("sha256")
    .update(`${input.registrationId}|${input.athleteId}|${input.marshal}|${verifiedAt}`)
    .digest("hex");

  return {
    isMatch: true,
    status: input.hasReferencePhoto ? "MARSHAL_CONFIRMED" : "NO_REFERENCE_PHOTO_ID_CHECKED",
    proofHash,
    verifiedAt,
    verifiedBy: input.marshal,
  };
}
