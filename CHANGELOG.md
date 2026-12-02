# Changelog

## 2026-12-02 — Cloud Run + Neon architecture consolidation

- Consolidated reviewed PRs #1, #5, #7, #8 and #9 into `main` in dependency-safe order.
- Audited PR #6 and selectively ported validated P0/P1 work instead of merging its stale UI/Worker preview changes.
- Established `apps/web`, `apps/server`, and `packages/core` workspace boundaries.
- Replaced the Cloudflare Worker runtime target with a Node.js + TypeScript API for Google Cloud Run.
- Kept Neon PostgreSQL as the single transaction/history database.
- Added PWA manifest and static-shell service worker; all API paths remain uncached/network-only.
- Added Cloud Run Dockerfile, server-only environment contract, architecture docs and QA gates.
- Archived historical Cloudflare decision documents and removed Wrangler/Worker runtime files from the consolidation branch.

This entry describes the consolidation branch. Cloud Run deployment and Neon production migration are not included in this change.

## v0.5.1 — QA corrections (2026-10-28)
- Corrected stale README heading and active design identity to TOKO MODE.
- Changed browser theme-color metadata to the light TOKO MODE paper token.
- Replaced sidebar labels with TOKO MODE.
- Applied higher-contrast orange/lime styling and maintained mobile touch targets.
- Replaced mixed-unit total values with per-unit remaining stock.
- Guarded line-preview calculations against unsafe values and added unit-specific tests.

## v0.5.0
- Applied TOKO MODE bright retail visual layer to the React/Vite starter.
