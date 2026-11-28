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
| G4 | Visual system | Toko Mode consolidated as the only active direction | Browser screenshots, viewport and contrast QA |
| G5 | Production implementation | P1 changes implemented on isolated feature branch | CI, Worker/Neon integration tests, review and deployment |

## P1 implementation record

| Item | Change on feature branch | Status |
|---|---|---|
| P1-01 | Setoran detail now shows sales before discount, discount, sales after discount, other income, drawer expenses, and engine result | Implemented; CI pending |
| P1-02 | Reports screen now includes period snapshots, overlap protection, closed-period correction records, and linked source-record revisions | Implemented; full E2E and business acceptance pending |
| P1-03 | Removed obsolete offline-first/Supabase test assumptions; added ledger projection tests, owner-gate Playwright smoke tests, and a quality workflow | Implemented; CI pending; Worker/Neon integration suite still required |
| P1-04 | Toko Mode is the only active visual system; conflicting Deep Teal prompt is archived | Implemented; responsive visual QA pending |
| P1-05 | Event append preparation now distinguishes current projection from historical event IDs and emits superseding revision events | Implemented; transition tests added; CI pending |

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

1. Run CI unit tests and strict production build.
2. Run Playwright owner-gate smoke tests.
3. Run authenticated Worker/Neon integration tests against a dedicated test branch (not production).
4. Test close-period snapshots and each correction type against the test environment.
5. Capture responsive browser screenshots and perform accessibility/contrast checks.
6. Review the PR before merge and deploy only after all required checks pass.

## Evidence rule

“Implemented” is not “tested”. Do not claim integration, accessibility, visual, or end-to-end gates passed without reproducible evidence.
