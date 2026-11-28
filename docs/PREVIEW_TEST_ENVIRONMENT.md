# TOKO SAKALA — Worker Preview Test Environment

## Isolation boundary

- Worker Preview branch: `fix/p1-ui-transaction-integrity`
- Preview URL: `https://fix-p1-ui-transaction-integrity-toko-sakala.adizseptian.workers.dev`
- Neon project: `dawn-sky-51797312`
- Neon test branch: `pr5-worker-preview-clean` (`br-jolly-frog-bidkcg9q`)
- Database: `neondb`
- Application schema: `toko_sakala`
- Store key: `toko-sakala-main`

The Neon test branch is isolated from production and is a child of a previous test branch. The dedicated preview store is initialized. At last verification, events, command receipts, and period snapshots were all zero. Production and the parent test branch were not modified.

## Required Preview runtime secrets

Set these in Cloudflare **Previews Base** only; never put them in production settings, source files, Git, or chat:

- `NEON_DATABASE_URL`: connection string for the dedicated Neon test branch above, role `toko_sakala_worker`.
- `TOKO_OWNER_API_KEY`: a new, unique preview-only owner key.

Do not import production secrets. The active Preview URL is public by default; do not share it broadly while owner authentication is being tested.

## Mobile dashboard procedure (no terminal)

1. Open Cloudflare Dashboard on the phone and select **Workers & Pages** > **toko-sakala** > **Settings**.
2. Open **Variables and Secrets**. Switch the environment selector to **Previews Base** (not Production).
3. Add `NEON_DATABASE_URL` as a Secret. Obtain its value from the Neon dashboard for project `dawn-sky-51797312`, branch `pr-jolly-frog-bidkcg9q`, database `neondb`, role `toko_sakala_worker`. Do not use the production connection string.
4. Add `TOKO_OWNER_API_KEY` as a Secret. Generate a strong random value in a password manager; do not reuse the production owner key.
5. Save. Previews Base changes apply to newly created Previews, not already-active ones. Delete and recreate this branch Preview after saving so it inherits the test-only secrets. Do not delete the Worker or production deployment.
6. Open the Preview URL and verify `/api/ready` returns HTTP 200 before testing any write.

Cloudflare documents that Previews have their own secrets and settings, and that changing Previews Base affects new Previews. Individual Preview overrides are supported through Wrangler. See https://developers.cloudflare.com/workers/previews/configuration/.

## Test sequence

- Health: `GET /api/health` returns HTTP 200.
- Readiness: `GET /api/ready` returns HTTP 200 and Neon/schema are ready.
- Authentication: owner login succeeds using the Preview-only key.
- Transaction: save one cash-only test transaction from the UI.
- Persistence: verify one corresponding event and receipt in the Neon test branch.
- Reload: reload the Preview and confirm the transaction remains visible.
- Idempotency: retry the same command and confirm it does not create a second event.
- Conflict: submit with a stale sequence and confirm it is rejected safely.
- Period close/correction: verify immutable snapshot and correction-as-new-event behavior.

## Safety rules

- All writes target only this Preview URL and the dedicated Neon test branch.
- Never use the production Worker URL or production database for transaction tests.
- Cash-only: no non-cash event kinds, UI, or calculations.
- Verify event, receipt, audit, and sequence counts after each scenario.
- Keep PR #5 unmerged until authenticated UI-to-Worker-to-Neon tests and reload checks pass.
