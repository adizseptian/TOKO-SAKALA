BEGIN;
CREATE SCHEMA IF NOT EXISTS toko_sakala;
CREATE TABLE IF NOT EXISTS toko_sakala.stores (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_key text NOT NULL UNIQUE,
 display_name text NOT NULL, timezone text NOT NULL DEFAULT 'Asia/Jakarta',
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (length(trim(store_key)) > 0), CHECK (length(trim(display_name)) > 0)
);
CREATE TABLE IF NOT EXISTS toko_sakala.command_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES toko_sakala.stores(id),
 idempotency_key text NOT NULL, command_type text NOT NULL,
 payload_sha256 char(64) NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
 status text NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','COMMITTED','REJECTED')),
 result jsonb, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 UNIQUE (store_id,idempotency_key), UNIQUE (store_id,id)
);
CREATE TABLE IF NOT EXISTS toko_sakala.events (
 id text NOT NULL, store_id uuid NOT NULL REFERENCES toko_sakala.stores(id),
 seq bigint NOT NULL CHECK (seq > 0),
 kind text NOT NULL CHECK (kind IN ('opening_stock','purchase','stock_check','loss','expense','other_income','deposit','cash_adjustment','price_change','no_sales_statement','discount','non_cash_sale','correction')),
 occurred_at timestamptz NOT NULL,
 occurred_precision text NOT NULL DEFAULT 'INSTANT' CHECK (occurred_precision IN ('INSTANT','DATE_ONLY','KNOWN_INTERVAL')),
 recorded_at timestamptz NOT NULL DEFAULT now(), idempotency_key text NOT NULL,
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'), supersedes_event_id text,
 PRIMARY KEY (store_id,id), UNIQUE (store_id,seq),
 FOREIGN KEY (store_id,idempotency_key) REFERENCES toko_sakala.command_receipts(store_id,idempotency_key),
 FOREIGN KEY (store_id,supersedes_event_id) REFERENCES toko_sakala.events(store_id,id)
);
CREATE INDEX IF NOT EXISTS events_store_occurred_seq_idx ON toko_sakala.events(store_id,occurred_at,seq);
CREATE TABLE IF NOT EXISTS toko_sakala.period_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES toko_sakala.stores(id),
 period_start timestamptz NOT NULL, period_end timestamptz NOT NULL, closed_at timestamptz NOT NULL DEFAULT now(),
 input_max_seq bigint NOT NULL CHECK (input_max_seq >= 0), engine_version text NOT NULL,
 completeness text NOT NULL CHECK (completeness IN ('COMPLETE','PARTIAL')),
 snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
 CHECK (period_end > period_start), UNIQUE (store_id,period_start,period_end)
);
CREATE TABLE IF NOT EXISTS toko_sakala.audit_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, store_id uuid NOT NULL REFERENCES toko_sakala.stores(id),
 action text NOT NULL, entity_type text NOT NULL, entity_id text,
 details jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION toko_sakala.reject_immutable_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'TS_APPEND_ONLY: % cannot be changed or deleted', TG_TABLE_NAME; END;
$$;
DROP TRIGGER IF EXISTS events_append_only ON toko_sakala.events;
CREATE TRIGGER events_append_only BEFORE UPDATE OR DELETE ON toko_sakala.events
 FOR EACH ROW EXECUTE FUNCTION toko_sakala.reject_immutable_mutation();
DROP TRIGGER IF EXISTS period_snapshots_append_only ON toko_sakala.period_snapshots;
CREATE TRIGGER period_snapshots_append_only BEFORE UPDATE OR DELETE ON toko_sakala.period_snapshots
 FOR EACH ROW EXECUTE FUNCTION toko_sakala.reject_immutable_mutation();
DROP TRIGGER IF EXISTS audit_log_append_only ON toko_sakala.audit_log;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON toko_sakala.audit_log
 FOR EACH ROW EXECUTE FUNCTION toko_sakala.reject_immutable_mutation();
REVOKE ALL ON SCHEMA toko_sakala FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA toko_sakala FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA toko_sakala FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA toko_sakala REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA toko_sakala REVOKE ALL ON SEQUENCES FROM PUBLIC;
GRANT USAGE ON SCHEMA toko_sakala TO toko_sakala_api;
GRANT SELECT ON TABLE toko_sakala.stores TO toko_sakala_api;
GRANT SELECT ON TABLE toko_sakala.events TO toko_sakala_api;
COMMIT;
