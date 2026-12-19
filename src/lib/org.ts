// Who this site belongs to. Used on every page, certificate, ID card, badge
// and email, so the organisation is named the same way everywhere.
//
// Set these in the environment (or in Admin → Branding for documents). Leave a
// value empty rather than putting in a claim you can't document: an empty
// affiliation line or signatory is simply not printed.

export const ORG = {
  /** Full legal / public name of the association. */
  name: process.env.NEXT_PUBLIC_ORG_NAME?.trim() || "WPI Association of Gujarat",
  /** Short name for tight spaces (badges, headers). */
  shortName: process.env.NEXT_PUBLIC_ORG_SHORT_NAME?.trim() || "WPI Gujarat",
  /**
   * Affiliation line printed under the name on documents, e.g.
   * "Affiliated to World Powerlifting India". Empty = not printed.
   */
  affiliation: process.env.NEXT_PUBLIC_ORG_AFFILIATION?.trim() || "",
  /** Public contact details. */
  email: process.env.NEXT_PUBLIC_ORG_EMAIL?.trim() || "contact@wpigujarat.in",
  whatsapp: process.env.NEXT_PUBLIC_ORG_WHATSAPP?.trim() || "+91 7043951377",
  /** Signatories printed on certificates. Empty = blank signature line. */
  presidentName: process.env.ORG_PRESIDENT_NAME?.trim() || "",
  secretaryName: process.env.ORG_SECRETARY_NAME?.trim() || "",
} as const;
