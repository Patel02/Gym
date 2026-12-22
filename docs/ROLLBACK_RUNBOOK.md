# Federation OS — Production Rollback Runbook

## 1. Instant Vercel Rollback (App Code Only)
1. Open Vercel Project → **Deployments**.
2. Select the last known good deployment (e.g., tag `v1.0.0-p3` / commit `71533d5`).
3. Click **⋯ → Promote to Production**.

## 2. Git Tag Checkout (If Hotfix Needed)
```bash
git fetch --tags origin
git checkout -b hotfix/rollback-check v1.0.0-p3
```

## 3. Post-Rollback Verification
- Run `STAGING_URL="https://gym-two-lyart.vercel.app" node scripts/smoke-staging.mjs`
- Verify `/api/health` returns `"status":"ok"` and `"dbMode":"pooler"`.
- Run `node scripts/check-branch-drift.mjs` to ensure `main`, `fix/full-project`, and `fix/registration-and-smtp-email` match.
- Check `/admin/logs` (`AuditLog`) for any partial webhook (`WEBHOOK_*_REJECTED`), `CREATE_BRANDING` / `UPDATE_BRANDING` diffs, or suspension logs before re-enabling traffic.

## 4. Environment Secret Check (Manual in Vercel Dashboard)
- `CREDENTIAL_SIGNING_SECRET` (HMAC credential signing/verification)
- `TURNSTILE_SECRET_KEY` & `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (anonymous auth / bot protection)
- `DATABASE_URL` (Supabase transaction pooler `:6543?pgbouncer=true`)
- `NEXT_PUBLIC_ROOT_DOMAIN` (only if custom wildcard subdomains are live; otherwise default `ORG` fallback remains active)
