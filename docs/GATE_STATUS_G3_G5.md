# Gate Status — G3 to G5

Last reviewed: 2026-11-29

## Current architecture
- Production UI: mobile-first web application.
- Authoritative storage: Neon PostgreSQL.
- Only database gateway: Cloudflare Worker `toko-sakala`.
- Browser-side transaction database/offline write queue: not part of production architecture.
- Payments: cash only. Non-cash payment capture is intentionally out of scope.

## Gate status

| Gate | Scope | Current branch status | Verification still required |
|---|---|---|---|
| G3 | Screen blueprint and task structure | Existing application flows retained | Full workflow review |
| G4 | Visual system | Toko Mode consolidated as the only active direction | Full authenticated-screen screenshots, accessibility and device QA |
| G5 | Production implementation | P1 changes implemented on isolated feature branch | CI and Neon SQL test-branch checks pass; Worker API E2E, review and deployment remain |

## P1 implementation record

| Item | Change on feature branch | Status |
|---|---|---|
| P1-01 | Setoran detail shows gross sales, discount, net sales, other income, drawer expenses, cumulative obligation, prior expected deposits, and current due | Implemented; cash-breakdown unit test passes |
| P1-02 | Reports screen includes immutable period snapshots, overlap protection, and linked corrections; migration 0007 enforces these rules server-side | Positive/negative SQL scenarios pass on isolated Neon test branch; Worker API E2E and owner acceptance pending |
| P1-03 | Replaced stale transaction-flow mock and offline-first Playwright assumptions; added ledger projection tests, secret scan, contrast gate, and CI workflow | 95 unit tests, TypeScript/build, secret scan, contrast gate, and 3 Playwright tests pass |
| P1-04 | Toko Mode is the only active visual system; conflicting Deep Teal prompt is archived | Owner-access responsive screenshots, overflow/touch-target checks pass at 320/360/390/430/768/1024/1440 px; token contrast gate passes; full authenticated-screen responsive and accessibility QA pending |
| P1-05 | Event append preparation distinguishes current projection from historical IDs and emits superseding revision events; closed-period and correction history are immutable | Mapper tests and isolated Neon SQL positive/negative scenarios pass; Worker API end-to-end verification pending |

## Locked visual direction — TOKO MODE

- Warm paper/canvas surfaces, charcoal ink, orange primary action, lime selected/high-signal accent, blue information/secondary action.
- No Field Ledger, Deep Teal, Warm Ivory, violet, or alternate visual theme.
- `src/styles.css` is the visual token source; `DESIGN.md` is the design reference.
- Five primary destinations remain: Beranda, Catat, Stok, Setoran, Lainnya.
- Keep task-first layout, compact Indonesian microcopy, explicit units, and honest financial states.

## Verified production facts

- Owner login was confirmed by the user.
- A real transaction save was confirmed by the user and verified in the production ledger.
- Production event/receipt/audit integrity was checked after the duplicate marker operation.
- Production data has not been changed by this feature branch.
- No production database writes are permitted for test setup, cleanup, or destructive QA.

## Remaining verification

1. Run authenticated Worker API integration tests against a dedicated test branch (not production); SQL migration behavior is already verified on `test-atomic-event-append`.
2. Test the full close-period and each correction type through the UI and Worker API.
3. Capture screenshots of every authenticated screen and perform keyboard, screen-reader, safe-area, reduced-motion, and physical Android Chrome checks.
4. Review the PR before merge and deploy only after all required checks pass.

## Evidence rule

“Implemented” is not “tested”. Do not claim integration, accessibility, visual, or end-to-end gates passed without reproducible evidence.
