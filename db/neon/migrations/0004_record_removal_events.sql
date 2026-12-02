BEGIN;
ALTER TABLE toko_sakala.events DROP CONSTRAINT IF EXISTS events_kind_check;
ALTER TABLE toko_sakala.events ADD CONSTRAINT events_kind_check CHECK (kind IN (
 'opening_stock','purchase','stock_check','loss','expense','other_income','deposit','cash_adjustment',
 'price_change','no_sales_statement','discount','non_cash_sale','correction',
 'product_upsert','product_removed','record_removed','stock_movement','sale','owner_withdrawal','period_closed','settings_updated'
));
COMMIT;
