# Dependency Security Audit — Track C (`v1.2.2` Baseline)

- **Date:** 2026-12-23
- **Baseline:** `main` @ `6e30530` (`v1.2.2`)
- **Branch:** `chore/deps-security-audit`
- **Command:** `npm audit --omit=dev` (local snapshot saved in ignored `.artifacts/audit/before.json`)
- **Status:** **Documented Deferral** — `0` non-breaking fixes available (`npm audit fix --omit=dev --dry-run` leaves all `11` high advisories unchanged). No forced overrides or breaking major/downgrade bumps applied, preserving Prisma CLI, UploadThing, NextAuth peer constraints, and Vercel `npm ci` stability.

## Summary of Deferred Advisories (`11` High)

| Root Package | Installed | Fixed Version | Affected Tree (audit count) | Why Safely Deferred | Codebase Mitigations Verified |
| --- | --- | --- | --- | --- | --- |
| `nodemailer` | `8.0.11` (max `8.x`) | `11.1.0` (major) | `nodemailer`, `@auth/core`, `next-auth` (3) | `@auth/core@0.41.3` (used by `next-auth@5.0.0-beta.32`, latest v5 beta) declares `peerDependencies.nodemailer: "^7.0.7 \|\| ^8.0.5"`. `@types/nodemailer` latest is `8.0.2` (though `11.1.0` ships built-in types). Bumping to `11.1.0` breaks `npm ci` peer resolution without `--legacy-peer-deps`. | Only imported in `src/lib/email.ts`. Recipient validated with `z.string().email()`; no `raw` option, no `attachments`, no `resolveContent()` calls, and SMTP host comes from server env (`SMTP_HOST` / default `smtp.gmail.com`). |
| `effect` / `@effect/platform` | `effect@3.20.0`, `@effect/platform@0.90.3` | `effect@3.22.6+` (`GHSA-7589-6fvf-x4pw`), `@effect/platform@0.97.4+` (`GHSA-chp3-j5qr-2vfr`) | `effect`, `@effect/platform`, `@prisma/config`, `prisma`, `@uploadthing/shared`, `uploadthing`, `@uploadthing/react` (7) | `uploadthing@7.7.4` (latest) pins `effect@3.17.7` and `@effect/platform@0.90.3`. `@prisma/config@7.10.1` pins `effect@3.20.0`. `npm audit fix --force` proposes downgrading `uploadthing` to `6.13.3` (breaking). Not force-overridden in this audit. | Zero references in `src/` to `makeCookie`, `@effect/platform`, or `Schema.TemplateLiteral`. |
| `mysql2` | `3.24.4` (via `prisma@7.10.1`) | `3.24.7+` (`3.26.1` in `prisma@8.0.1`) | `mysql2` (1; `prisma` already counted under `effect`) | `prisma@7.10.1` is the latest `7.x` release (`8.0.1` is a major jump). `npm audit fix --force` proposes downgrading `prisma` to `6.19.3` (breaking). | App uses PostgreSQL only (`pg` + `@prisma/adapter-pg`); zero `mysql2` references in `src/`. |

## Upstream Tracking & Safe Next Steps

1. **`nodemailer` (`3` advisories):** Re-test once `@auth/core` / `next-auth` expands `peerDependencies.nodemailer` to include `>=11` (and remove `@types/nodemailer` when adopting `nodemailer@11` built-in types). Verify registration OTP, password reset, and `src/lib/ops-alerts.ts` email delivery.
2. **`effect` / `@effect/platform` (`7` advisories):**
   - Preferred: Wait for upstream `uploadthing` and `prisma` releases bundling `effect >= 3.22.5` and `@effect/platform >= 0.97.4`.
   - Optional interim PR (only if explicitly approved): Test targeted overrides (`effect: "3.22.6"`, `@effect/platform: "0.97.4"`) on a dedicated branch against UploadThing uploads, `prisma validate`, `prisma generate`, and full E2E before merging.
3. **`mysql2` (`1` advisory):** Plan a dedicated `prisma@8` major-upgrade branch (which bundles `mysql2@3.26.1`), verifying schema validation, migrations, and pooler runtime against PostgreSQL staging.
