# Build Status — Cloud Run + Neon Workspace

Last updated: 2026-12-02

## Implemented in consolidation branch

- [x] React frontend moved to `apps/web`.
- [x] Node.js + TypeScript API added under `apps/server`.
- [x] Shared domain/engine moved to `packages/core`.
- [x] Neon PostgreSQL migrations retained under `db/neon/migrations`.
- [x] Cloudflare Worker, Wrangler configuration and Worker-only workflows removed from the target branch.
- [x] PWA manifest and static-shell service worker added; API paths are excluded from caching.
- [x] Selected PR #6 P0/P1 logic and tests ported.
- [x] Cloud Run Dockerfile and same-origin static/API runtime added.

## Verification pending

- [ ] Bun lockfile regenerated for the new dependency graph.
- [ ] Typecheck, lint, all unit/domain/API tests, production build and contrast gate pass.
- [ ] Playwright smoke tests on local Node + Vite.
- [ ] Neon migration/API tests on a dedicated test branch.
- [ ] Non-production Cloud Run service test with secret injection and health/readiness.
- [ ] Backup/restore rehearsal and authenticated responsive/accessibility QA.

## Release boundary

No Cloud Run deployment, Neon production migration, secret rotation or live transaction-data migration was performed by this repository work.
