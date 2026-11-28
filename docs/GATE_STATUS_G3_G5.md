# Gate Status — G3 to G5

Last reviewed: 2026-11-29

## Current architecture
- Production UI: mobile-first web application.
- Authoritative storage: Neon PostgreSQL.
- Only database gateway: Cloudflare Worker `toko-sakala`.
- Browser-side transaction database/offline write queue: not part of the production architecture.
- Payments: cash only. Non-cash payment capture is intentionally out of scope.

## Gate status

| Gate | Scope | Status | Evidence / remaining work |
|---|---|---|---|
| G3 | Screen blueprint and user task structure | Implemented in source; review remains open | Verify against current production flows |
| G4 | Visual system | Toko Mode is the selected and implemented direction | `src/styles.css` and `DESIGN.md`; complete viewport and contrast QA remains |
| G5 | Production implementation | Deployed and operational for login and confirmed transaction save | Full transaction-type E2E and period-close/correction flow remain to be verified |

## Locked visual direction — TOKO MODE

- Warm paper/canvas surfaces, charcoal ink, orange primary action, lime selected/high-signal accent, blue information/secondary action.
- No Field Ledger, Deep Teal, Warm Ivory, violet, or alternate visual theme.
- Use the existing tokens in `src/styles.css`; `DESIGN.md` is the visual source of truth.
- Five primary destinations remain: Beranda, Catat, Stok, Setoran, Lainnya.
- Keep task-first layout, compact Indonesian microcopy, explicit units, and honest financial states.

## Verified production facts

- Owner login was confirmed by the user.
- A real transaction save was confirmed by the user and verified in the production ledger.
- Production event/receipt/audit integrity was checked after the duplicate marker operation.
- Production data must not be used for test setup, cleanup, or destructive QA.

## Remaining work

1. Align the setoran detail breakdown with the financial engine.
2. Implement period close snapshots and correction workflow with immutable history.
3. Replace stale IndexedDB/Supabase/offline-first tests with tests for the current Worker/Neon architecture.
4. Complete responsive browser QA and accessibility checks.
5. Verify restoration of historical values and idempotent retry behavior in an isolated test environment.

## Test policy

- Unit tests validate domain and event projection behavior.
- Integration tests must target a dedicated Neon test branch and Worker environment.
- Playwright tests must not write to production.
- Do not claim integration, accessibility, visual, or end-to-end gates passed without captured evidence.
