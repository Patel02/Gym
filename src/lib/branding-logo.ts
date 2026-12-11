export const DEFAULT_FEDERATION_LOGO = "/images/wpi-logo-transparent.webp";
export const DEFAULT_CLUB_LOGO = "/images/at-logo.webp";

const LEGACY_LOGO_MAP: Record<string, string> = {
  "/images/wpi-logo-transparent.png": DEFAULT_FEDERATION_LOGO,
  "/wpi-logo-transparent.png": DEFAULT_FEDERATION_LOGO,
  "/images/wpi-logo.png": DEFAULT_FEDERATION_LOGO,
  "/images/wpi-logo.jpeg": DEFAULT_FEDERATION_LOGO,
  "/wpi-logo.png": DEFAULT_FEDERATION_LOGO,
  "/images/at-logo.png": DEFAULT_CLUB_LOGO,
};

/**
 * Resolves branding logo URLs safely so legacy database PNG paths map to
 * the compressed WebP federation assets instead of returning 404.
 */
export function resolveBrandingLogo(logoUrl?: string | null, fallback = DEFAULT_FEDERATION_LOGO): string {
  const trimmed = logoUrl?.trim();
  if (!trimmed) return fallback;
  return LEGACY_LOGO_MAP[trimmed] ?? trimmed;
}
