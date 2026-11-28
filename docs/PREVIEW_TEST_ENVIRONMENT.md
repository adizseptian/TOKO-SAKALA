# TOKO SAKALA — Worker Preview Test Environment

## Isolation boundary

- Worker Preview branch: `fix/p1-ui-transaction-integrity`
- Neon project: `dawn-sky-51797312`
- Neon test branch: `pr5-worker-preview-clean` (`br-jolly-frog-bidkcg9q`)
- Database: `neondb`
- Application schema: `toko_sakala`
- Store key used by the Worker: `toko-sakala-main`

The Neon test branch is a child of the previously used test branch, not the production branch directly. Application ledger tables were cleared only on this new child branch and a dedicated preview store row was initialized. Production and the parent test branch were not modified.

## Required Preview runtime secrets

Set these as Worker Preview secrets only; never copy them into production settings, build logs, source files, or Git:

- `NEON_DATABASE_URL`: connection string for the dedicated Neon test branch above.
- `TOKO_OWNER_API_KEY`: a newly generated preview-only owner key.

Do not import production Worker secrets into this Preview.

## Required Preview settings

- Wrangler Preview command: `npx wrangler preview`
- Build command: `npm run check`
- Worker entry: `worker/index.ts`
- Static assets: `./dist`, binding `ASSETS`
- Preview variable: `APP_ENV=preview`

## Test safety

- All write tests must target this Preview URL and the dedicated Neon test branch.
- Never use the production Worker URL or production database for transaction tests.
- Keep payment behavior cash-only. Non-cash event kinds must remain rejected.
- Test data may be created only in the dedicated Neon test branch.
- Verify event, receipt, audit, and sequence counts after each scenario.
- Keep the PR in draft until authenticated UI-to-Worker-to-Neon tests and post-write reload checks pass.
