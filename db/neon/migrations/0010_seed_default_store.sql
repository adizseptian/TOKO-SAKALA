-- TOKO SAKALA: idempotent store workspace initialization.
-- Inserts only the canonical store identity; creates no ledger events or balances.

BEGIN;

INSERT INTO toko_sakala.stores (store_key, display_name, timezone)
VALUES ('toko-sakala-main', 'TOKO SAKALA', 'Asia/Jakarta')
ON CONFLICT (store_key) DO NOTHING;

COMMIT;
