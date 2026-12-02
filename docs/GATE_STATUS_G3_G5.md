# Gate Status — G3 to G5

Last reviewed: 2026-12-02

## Target stack

- Development and testing: Google AI Studio Build Mode.
- Hosting: Google Cloud Run Starter Tier (when account eligible).
- Frontend: React + TypeScript + Vite, mobile-first.
- Backend: Node.js + TypeScript API.
- Business logic: `packages/core`.
- Database: Neon PostgreSQL Free as single source of transaction data.
- Source control: GitHub Free.
- Backend runtime: Node.js + TypeScript on Google Cloud Run.

## Consolidation state

- [x] PR #1, #5, #7, #8 and #9 merged to `main` in dependency-safe order.
- [x] PR #6 audited, not merged raw.
- [x] Selected P0/P1 from PR #6 ported: Moving Average/known-vs-unknown cost, unpaid deposit carry-forward, ambiguous write recovery/read-back, safe diagnostics and period-close confirmation.
- [x] Root source modularized into `apps/web`, `apps/server`, `packages/core`.
- [x] Retired deployment configuration and provider-specific automation removed from the active branch.
- [x] Node API target and web manifest are configured; browser does not run a background script.

| Gate | Scope | Current status |
|---|---|---|
| G3 | Screen blueprint/task flow | Existing UI flow retained; full owner review pending |
| G4 | TOKO MODE visual system | Active direction retained; complete responsive/accessibility QA pending |
| G5 | Production implementation | Consolidation branch under CI; Neon test-branch integration and Cloud Run validation pending |

## Verification required before production

1. Regenerate the Bun lockfile against the new dependencies.
2. Pass typecheck, lint, unit/domain/API tests, production build, contrast and Playwright.
3. Exercise the complete migration chain on a dedicated Neon test branch.
4. Verify auth, event append/read-back, idempotency, sequence conflict, correction source links and period immutability.
5. Deploy an isolated Cloud Run test service with test-only secrets.
6. Complete backup/restore and authenticated screen QA.

The consolidation has not deployed Cloud Run and has not changed the Neon production database or live transaction data.
