# TOKO SAKALA — Worker Preview Test Environment

## Isolation boundary

- Active Worker Preview branch: `fix/p0-p1-stock-deposit-ux`
- Stable Preview URL: `https://fix-p0-p1-stock-deposit-ux-toko-sakala.adizseptian.workers.dev`
- Latest verified deployment at this evidence update: `#32` (`386e03c`)
- Neon project: `dawn-sky-51797312`
- Neon Preview branch: `pr5-worker-preview-clean` (`br-jolly-frog-bidkcg9q`)
- Database: `neondb`
- Application schema: `toko_sakala`
- Store key: `toko-sakala-main`

This Neon branch is non-default and separate from Production. The active Worker Preview sets:

- `APP_ENV=preview`
- `PREVIEW_NEON_BRANCH_ID=br-jolly-frog-bidkcg9q`

The Worker fails closed if this branch ID does not exactly match the row in `toko_sakala.preview_environment_guard` on the connected database. The `/api/ready` endpoint returned HTTP 200 from the live Preview, proving the Neon connection, schema, and guard are ready.

At last verification after live readiness and unauthenticated browser QA:
- `last_seq = 0`
- `events = 0`
- `command_receipts = 0`

No transaction writes have been made to this active UI Preview branch.

## Preview runtime secrets

The active Preview deployment has its own `NEON_DATABASE_URL` and `TOKO_OWNER_API_KEY` secret bindings. Their values are intentionally write-only and are not retrievable through the API, copied to Git, or printed in logs.

Rules:
- `NEON_DATABASE_URL` must connect to `br-jolly-frog-bidkcg9q`, database `neondb`, role `toko_sakala_worker`.
- `TOKO_OWNER_API_KEY` must be a unique Preview-only owner key, never the Production key.
- Do not import Production secrets into Previews Base.
- Do not paste connection strings or owner keys into Git, CI logs, issues, pull requests, or chat.
- Preview URLs are public by default. Do not distribute the URL broadly.

## Automated live Preview checks

Workflow: `.github/workflows/preview-readiness.yml`

It waits for `GET /api/ready` to return HTTP 200 and then runs Playwright against the live Preview. The suite verifies:
1. Worker health and Neon readiness.
2. No owner session or transaction ledger is available without authentication.
3. Unauthenticated ledger reads return HTTP 401.
4. Invalid owner login returns HTTP 401.
5. Cross-origin login returns HTTP 403.
6. The owner login screen does not render business data before authentication.
7. The owner login screen fits 320, 360, 390, and 430 px viewports.

The live suite passed 5 Playwright tests after the Worker login payload schema was made strict. It intentionally does not test a valid owner login because the Preview owner key is a write-only secret. No event or receipt was written to the active UI Preview branch during these checks.

## Remaining authenticated integration sequence

The following must be completed with the valid Preview-only owner credential, never with the Production key:

- Successful login from the live Preview UI.
- Record one uniquely labelled test transaction through the UI.
- Verify one matching event, one committed receipt, and the corresponding audit trail in this Neon Preview branch.
- Reload the application and verify the transaction is restored from the authoritative event stream.
- Retry the same idempotency key and verify no duplicate event is created.
- Exercise a stale sequence conflict and confirm safe refresh/no automatic resubmit.
- Verify closed-period rejection and a valid correction-as-new-event path.

Until those checks are complete, the P0 live authenticated transaction gate remains open and PR #6 remains Draft.

## Safety rules

- All Preview writes must target this Preview URL and Neon branch `br-jolly-frog-bidkcg9q`.
- Never use the Production Worker URL or Production database for transaction tests.
- Cash-only: no non-cash event kinds, UI, or calculations.
- Verify event, receipt, audit, and sequence counts after each test.
- Keep PR #6 unmerged until authenticated UI-to-Worker-to-Neon tests and reload checks pass.
