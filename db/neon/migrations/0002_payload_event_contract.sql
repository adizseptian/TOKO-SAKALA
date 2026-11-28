BEGIN;
ALTER TABLE toko_sakala.stores ADD COLUMN IF NOT EXISTS last_seq bigint NOT NULL DEFAULT 0 CHECK (last_seq >= 0);
ALTER TABLE toko_sakala.events ALTER COLUMN occurred_at DROP NOT NULL;
ALTER TABLE toko_sakala.events DROP CONSTRAINT IF EXISTS events_kind_check;
ALTER TABLE toko_sakala.events ADD CONSTRAINT events_kind_check CHECK (kind IN (
 'opening_stock','purchase','stock_check','loss','expense','other_income','deposit','cash_adjustment',
 'price_change','no_sales_statement','discount','non_cash_sale','correction',
 'product_upsert','product_removed','stock_movement','sale','owner_withdrawal','period_closed','settings_updated'
));
UPDATE toko_sakala.stores s SET last_seq = COALESCE((SELECT MAX(e.seq) FROM toko_sakala.events e WHERE e.store_id=s.id),0);
COMMIT;
