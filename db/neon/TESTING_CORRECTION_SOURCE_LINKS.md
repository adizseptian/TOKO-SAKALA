# Correction Link Migration 0009 — Validation Checklist

**Environment:** Dedicated Neon test branch only. Do not run this checklist against the production database.

Apply migrations in order through `0009_correction_source_link_open_periods.sql`. Migration 0009 replaces the trigger function introduced by migration 0008; it does not add a new table or column.

## Required positive cases

1. A correction targets an existing `expense` event from a past date range that has no matching `period_closed` snapshot. The correction omits `closedPeriodId`, carries `sourceEventId` and `sourceSeq`, and sets `supersedes_event_id` to the same source event ID. The append succeeds.
2. A correction targets an event inside a closed snapshot, includes that exact snapshot ID in `closedPeriodId`, and uses the exact source ID/sequence. The append succeeds.
3. A stock-count correction targets a `stock_movement` event whose payload type is `CHECK_ADJUSTMENT`. The append succeeds.
4. A second correction targets the latest event version created by the first correction. The second append succeeds and links to that newer event, not to the older source.

## Required negative cases

1. A correction to an event inside a closed snapshot omits `closedPeriodId`. It is rejected with `TS_CORRECTION_CLOSED_PERIOD_REFERENCE_REQUIRED`.
2. `supersedes_event_id` differs from `payload.sourceEventId`. It is rejected with `TS_CORRECTION_SOURCE_LINK_MISMATCH`.
3. The source event does not exist in the same store. It is rejected by the source validation / composite foreign key.
4. The source event kind or `payload.id` does not match `targetType` / `targetId`. It is rejected with `TS_CORRECTION_SOURCE_TARGET_MISMATCH`.
5. `sourceSeq` differs from the referenced event sequence. It is rejected with `TS_CORRECTION_SOURCE_SEQUENCE_MISMATCH`.
6. A stock-count correction points to a loss/damage movement rather than `CHECK_ADJUSTMENT`. It is rejected with `TS_CORRECTION_SOURCE_TARGET_MISMATCH`.
7. A second correction tries to reuse the exact same source event ID. It is rejected with `TS_CORRECTION_DUPLICATE_SOURCE`.

## Post-append inspection

Inspect that each correction row has a non-null `supersedes_event_id`, and that the value equals `payload->>'sourceEventId'`. Verify the referenced event has the expected `kind`, `payload->>'id'`, `seq`, and store ID. Also verify that open-period corrections do not add a fabricated closed-period ID.

The browser must reload the authoritative event ledger after commit. A form success state or a correction-history label alone is not proof that the database relationship was written.
