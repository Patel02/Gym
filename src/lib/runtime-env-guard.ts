export function getRuntimeSecurityConfig() {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim() || null;
  const hasSigningSecret = Boolean(
    process.env.CREDENTIAL_SIGNING_SECRET?.trim() ||
      process.env.AUTH_SECRET?.trim() ||
      process.env.NEXTAUTH_SECRET?.trim()
  );

  let dbPort: string | null = null;
  try {
    if (process.env.DATABASE_URL) {
      dbPort = new URL(process.env.DATABASE_URL).port || null;
    }
  } catch {
    dbPort = null;
  }

  return {
    wildcardSubdomainsEnabled: Boolean(rootDomain),
    rootDomain,
    fallbackOrgSlug: "ORG",
    hasSigningSecret,
    dbPoolerPortExpected: "6543",
    configuredDbPort: dbPort,
  };
}
