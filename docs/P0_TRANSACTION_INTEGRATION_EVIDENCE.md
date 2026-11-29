# P0 Transaction Integrity — Preview Integration Evidence

Date: 2026-11-29 (Asia/Jakarta)  
Scope: isolated Neon test branches only. Neon Production and the production Cloudflare Worker were not modified.

## 1. Environment isolation

- Project: `dawn-sky-51797312`
- Clean Preview branch: `pr5-worker-preview-clean` (`br-jolly-frog-bidkcg9q`)
- Disposable database integration branch: `p0-transaction-integration-20261129` (`br-tiny-firefly-bi3nolfi`), parented to the clean Preview branch.
- Separate empty UI Preview branch: `toko-sakala-ui-preview-20261129` (`br-withered-tree-binu6edw`), parented to the clean Preview branch.
- Both Preview branches are non-default and not the Production branch.
- The separate UI Preview branch remains empty: 0 events, 0 receipts, and 0 audit rows; its guard row matches its own branch ID.
- Preview guard table and matching `PREVIEW` branch identity were verified on the clean Preview branch and UI Preview branch.
- Before integration testing, the clean UI Preview branch had 0 events, 0 command receipts, and 0 audit rows.

## 2. Database transaction integration tests

Executed the real `toko_sakala.append_events_batch` database function on the disposable integration branch.

| Scenario | Result |
|---|---|
| Append first expense event | Accepted at sequence 1 |
| Retry identical event with same idempotency key and stale expected sequence | Returned `duplicate: true`; no second event |
| Reuse idempotency key with different payload hash | Rejected: `TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD` |
| Reuse an existing event primary key with a different idempotency key | Rejected by PostgreSQL unique constraint (`SQLSTATE 23505`); Worker maps it to HTTP 409 `EVENT_ID_ALREADY_EXISTS` |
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
- Duplicate event primary-key collisions return a specific HTTP 409 conflict instead of a generic database 503.
- Ambiguous-response recovery compares payloads using JSON transport semantics: undefined object properties are omitted and undefined array slots become null, avoiding false conflicts after serialization.
- Payloads are normalized through their event schema before persistence.
- SHA-256 idempotency fingerprints use canonical JSON ordering so equivalent object key order does not change the hash.
- Request body limits use UTF-8 byte length, not JavaScript character count.
- Owner login payload is capped at 8 KiB before JSON parsing.
- Preview database guard remains fail-closed when the explicit branch ID or matching guard row is absent.

## 4. Automated test evidence

Latest executable PR head verified by CI: `912dea8c36f682693e1891fad98fae23e99de8c5`. GitHub Verify, TOKO SAKALA Quality Gate, and TOKO SAKALA Preview Readiness all completed successfully.

- GitHub Verify workflow: passed.
- TOKO SAKALA Quality Gate: passed.
- Vitest: 143 tests passed across 26 files.
- Worker contract/security suite: 17 passed; Worker API integration suite: 17 passed.
- Local Playwright suite: 5 passed, including the purchase UI flow, reload/read-back, and ambiguous-response recovery against a mocked Worker contract.
- Live Preview Playwright suite: 5 passed, covering readiness, unauthenticated ledger denial, invalid/overlong login payloads, cross-origin rejection, and mobile login-screen layout.
- TypeScript check, production build, contrast check, and secret scan: passed.

## 5. Live UI-to-Worker Preview — verified boundary

Cloudflare Preview is now isolated and ready against the dedicated Neon Preview branch.

- Worker Preview name: `fix/p0-p1-stock-deposit-ux`
- Preview alias: `https://fix-p0-p1-stock-deposit-ux-toko-sakala.adizseptian.workers.dev`
- Latest deployment: `#28`, commit tag `83e4be5`
- Preview-only branch guard: `br-jolly-frog-bidkcg9q` (`pr5-worker-preview-clean`)
- Live deployment has `APP_ENV=preview` and `PREVIEW_NEON_BRANCH_ID=br-jolly-frog-bidkcg9q`.
- The Preview runtime contains its own `NEON_DATABASE_URL` and `TOKO_OWNER_API_KEY` secret bindings. Their values remain write-only and are not copied into Git, logs, or this report.
- `GET /api/ready` returned HTTP 200 through the Preview readiness workflow. Because the Worker fails closed unless the connected database guard row matches the configured branch ID, this verifies the live Preview connection is Neon Preview and the schema is ready.
- On that Neon branch, `last_seq=0`, `events=0`, and `command_receipts=0` after readiness and browser QA.

### Live Preview browser evidence

The GitHub Actions workflow `TOKO SAKALA Preview Readiness` passed. Its browser suite passed 5/5 tests against the live Cloudflare Preview URL:

1. Health and Neon readiness are HTTP 200.
2. No owner session is exposed before authentication.
3. Ledger reads are rejected with HTTP 401 without an owner session.
4. Invalid owner credentials return HTTP 401, and cross-origin login returns HTTP 403.
5. Login screen content remains contained at 320, 360, 390, and 430 px widths; transaction screens are not rendered before login.

These are real Preview API and browser tests, not a Worker mock.

### P0 items still open

The valid Preview owner key is stored as a write-only Cloudflare secret and is not available to the test runner. It must not be copied into source, CI output, or this report. Therefore these steps are **not yet claimed as complete**:

- Successful owner login using the valid Preview-only key.
- Record a transaction through the authenticated live Preview UI.
- Verify the matching event, receipt, and audit row on the same Neon Preview branch.
- Reload the authenticated UI and confirm the transaction remains visible.
- Perform an HTTP-level duplicate retry and sequence-conflict test through the live Preview Worker.

Database-level append, idempotency, sequence, period, correction, collision, and atomic rollback tests already passed on the separate disposable integration branch described above. No writes were made to the active UI Preview branch.

## 6. Release safety

- PR remains Draft and unmerged.
- No production deployment was initiated.
- No SQL write or schema migration was run on Neon Production.
- The disposable integration branch contains clearly named P0 test events and is separate from both Production and the clean UI Preview branch.
