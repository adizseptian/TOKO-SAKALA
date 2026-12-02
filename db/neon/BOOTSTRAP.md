# Neon PostgreSQL Bootstrap Guide — TOKO SAKALA

This guide documents how to initialize a **dedicated development/test Neon branch** before connecting the Node.js backend. Never run initial migrations against an unverified or production database, and never commit credentials or passwords to Git.

## 1. Prerequisites

- Confirm in Neon Console that your target connection points to an isolated **development/test branch**.
- Connect as the Neon administrative/owner role (for example, `neondb_owner`) to run DDL migrations.
- Never store passwords in SQL files, `.env.example`, documentation, or source code.

## 2. Migration Order (`db/neon/migrations/`)

Apply all migrations strictly in numerical order:

1. `0000_database_roles.sql` — Creates restricted runtime role `toko_sakala_api` (`LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`, no embedded password).
2. `0001_event_ledger_foundation.sql` — Creates schema `toko_sakala`, core tables (`stores`, `command_receipts`, `events`, `period_snapshots`, `audit_log`), append-only triggers, revokes `PUBLIC` access, and grants `USAGE` on schema `toko_sakala` plus `SELECT` on `stores` and `events` to `toko_sakala_api`.
3. `0002_payload_event_contract.sql` — Adds `stores.last_seq`, allows nullable `occurred_at`, and expands `events_kind_check`.
4. `0003_atomic_event_append.sql` — Creates `SECURITY DEFINER` function `toko_sakala.append_event(...)` and grants `EXECUTE` to `toko_sakala_api`.
5. `0004_record_removal_events.sql` — Adds `record_removed` to `events_kind_check`.
6. `0005_atomic_batch_and_event_contract.sql` — Adds `NOT_APPLICABLE` precision, `duplicate_marked` kind, `potential_duplicate_events` view, and `SECURITY DEFINER` function `toko_sakala.append_events_batch(...)` with `EXECUTE` granted to `toko_sakala_api`.
7. `0006_expand_atomic_batch_limit.sql` — Expands `append_events_batch(...)` batch limit from 50 to 200 and grants `EXECUTE` to `toko_sakala_api`.
8. `0007_hide_reviewed_duplicate_candidates.sql` — Filters reviewed `duplicate_marked` events from `potential_duplicate_events`.
9. `0008_cash_only_and_period_integrity.sql` — Enforces cash-only event kinds and period/correction integrity trigger.
10. `0009_correction_source_link_open_periods.sql` — Requires immutable `sourceEventId`/`sourceSeq` + `supersedes_event_id` links and supports open-period corrections.
11. `0010_seed_default_store.sql` — Idempotently inserts the canonical store (`toko-sakala-main`, `TOKO SAKALA`, `Asia/Jakarta`) via `ON CONFLICT (store_key) DO NOTHING`.

## 3. Runtime Role Password & Secrets Setup

After migrations `0000`–`0010` complete using the administrative role:

1. Assign a strong password to `toko_sakala_api` directly in **Neon Console** or an administrative `psql` session (for example: `ALTER ROLE toko_sakala_api WITH LOGIN PASSWORD '<new-generated-password>';`). Never paste that password into source files or chat logs.
2. If any prior database password was exposed during setup, rotate that Neon credential immediately.
3. Configure server-only runtime secrets in Google Cloud Run Secret Manager / AI Studio Secrets:
   - `NEON_DATABASE_URL`: PostgreSQL connection string for the `toko_sakala_api` role (never the admin role in normal runtime).
   - `TOKO_OWNER_API_KEY`: Owner access secret used to sign and verify owner sessions.
4. Never prefix either variable with `VITE_`.
5. Verify readiness via `GET /api/ready` (`dependencies.neon: "connected"`, `dependencies.schema: "ready"`).
