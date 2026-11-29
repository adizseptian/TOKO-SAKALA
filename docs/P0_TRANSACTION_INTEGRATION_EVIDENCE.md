# P0 Transaction Integrity — Preview Integration Evidence

Date: 2026-11-29 (Asia/Jakarta)  
Scope: isolated Neon test branches only. Neon Production and the production Cloudflare Worker were not modified.

## 1. Environment isolation

- Project: `dawn-sky-51797312`
- Clean Preview branch: `pr5-worker-preview-clean` (`br-jolly-frog-bidkcg9q`)
- Disposable database integration branch: `p0-transaction-integration-20261129` (`br-tiny-firefly-bi3nolfi`), parented to the clean Preview branch.
- Separate empty UI Preview branch: `toko-sakala-ui-preview-20261129` (`br-withered-tree-binu6edw`), parented to the clean Preview branch.
- Both Preview branches are non-default and not the Production branch.
- Preview guard table and matching `PREVIEW` branch identity were verified on the clean Preview branch and UI Preview branch.
- Before integration testing, the clean UI Preview branch had 0 events, 0 command receipts, and 0 audit rows.

## 2. Database transaction integration tests

Executed the real `toko_sakala.append_events_batch` database function on the disposable integration branch.

| Scenario | Result |
|---|---|
| Append first expense event | Accepted at sequence 1 |
| Retry identical event with same idempotency key and stale expected sequence | Returned `duplicate: true`; no second event |
| Reuse idempotency key with different payload hash | Rejected: `TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD` |
| Append new event with stale expected sequence | Rejected: `TS_SEQUENCE_CONFLICT` |
| Close a valid period | Accepted at sequence 2 |
| Reuse closed-period identity | Rejected: `TS_CLOSED_PERIOD_IMMUTABLE` |
| Add correction targeting an event inside its closed period | Accepted at sequence 3 |
| Correction referencing a missing closed period | Rejected: `TS_CORRECTION_PERIOD_NOT_FOUND` |
| Close an overlapping period | Rejected: `TS_CLOSED_PERIOD_OVERLAP` |
| Correction targeting an event outside the closed period | Rejected: `TS_CORRECTION_TARGET_OUTSIDE_PERIOD` |
| Batch with a valid first event and invalid second correction | Entire batch rolled back: first event, receipt, audit row, and sequence increment were absent |

Final database state on the disposable integration branch:

- `last_seq = 4`
- `events = 4`
- `command_receipts = 4`
- `audit_log = 4`
- Every event has one matching `COMMITTED` receipt.
- Every receipt result points to the matching event ID.
- Every event has one matching `EVENT_CREATED` audit row.
- Failed operations did not increase event, receipt, audit, or sequence counts.
- An intentionally failing two-event batch rolled back its earlier valid event as well: `last_seq` stayed 4, event/receipt/audit counts stayed 4, and the first event of the failed batch was absent.

This validates the database transaction function, idempotent replay, optimistic sequence check, period immutability, correction references, and audit atomicity. It is a direct database integration test, not yet a UI-driven test.

## 3. Worker security hardening in this PR

- Strict Zod object contracts for event payloads and batch envelopes; unexpected fields are rejected rather than silently persisted.
- Payloads are normalized through their event schema before persistence.
- SHA-256 idempotency fingerprints use canonical JSON ordering so equivalent object key order does not change the hash.
- Request body limits use UTF-8 byte length, not JavaScript character count.
- Owner login payload is capped at 8 KiB before JSON parsing.
- Preview database guard remains fail-closed when the explicit branch ID or matching guard row is absent.

## 4. Automated test evidence

Latest PR head at time of verification: `b3da0812e9b79f1d5a41c3cd370876640caf68fe`.

- GitHub Verify workflow: passed.
- TOKO SAKALA Quality Gate: passed.
- Vitest: 139 tests passed across 26 files.
- Worker contract/security tests added: 15 passed.
- Existing Worker tests: 17 passed.
- Playwright browser smoke tests: 3 passed.
- TypeScript check and production build: passed.
- Secret scan: passed.

## 5. Remaining P0 gate — live UI-to-Worker Preview

The Cloudflare account currently has the production Worker script `toko-sakala` with production secret bindings. Its version-preview configuration has `APP_ENV=preview` but does not expose a dedicated `PREVIEW_NEON_BRANCH_ID` binding or a separate Preview `NEON_DATABASE_URL`. The Worker correctly fails closed when the Preview branch identity is missing.

Therefore the following have **not** been claimed as complete:

- Owner login through a dedicated Preview UI.
- Saving a transaction from that UI through the Preview Worker.
- Reloading the UI and verifying the event through the same Preview API.
- HTTP-level retry after a lost Worker response.

These require a separate Preview Worker with a Preview-only Neon connection and owner credential. The existing production Worker and its secrets must not be reused for this purpose.

## 6. Release safety

- PR remains Draft and unmerged.
- No production deployment was initiated.
- No SQL write or schema migration was run on Neon Production.
- The disposable integration branch contains clearly named P0 test events and is separate from both Production and the clean UI Preview branch.
