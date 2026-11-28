# Decision Register Addendum — Cloudflare + Neon

> **Status:** This addendum records the transition to the current production architecture. For the canonical, latest decisions use `docs/DECISION_REGISTER.md` (DR-017 and DR-018). Any earlier statements in this file saying that transaction routes are disabled are historical and superseded.

## Active architecture

- Platform: online mobile-first web application.
- Frontend: React + Vite + TypeScript.
- Database: Neon PostgreSQL; the only source of truth for transactions.
- Database gateway: Cloudflare Worker `toko-sakala`; browser accesses same-origin API only.
- Auth: owner key exchanged for a secure `HttpOnly; Secure; SameSite=Strict` session cookie.
- Browser transaction storage: no IndexedDB ledger, offline write queue, or Supabase sync.
- Payments: cash only.

## Active Worker capabilities

- Public health and readiness checks.
- Owner session create, inspect, and revoke.
- Owner-session-protected event read and append.
- Atomic event batch append with sequence checks and idempotency.
- Authoritative ledger reload after confirmed write.

## Security boundary

`NEON_DATABASE_URL` and `TOKO_OWNER_API_KEY` are Worker secrets only. Never expose them in frontend bundles, `VITE_*` variables, source code, or Git.

## Test and release boundary

Integration tests must use a dedicated Worker environment and Neon test branch. Production transaction data is never used as a fixture. Changes are reviewed and deployed separately; a passing CI run does not itself authorize production deployment.
