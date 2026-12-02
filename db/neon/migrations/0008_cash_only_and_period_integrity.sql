-- TOKO SAKALA: cash-only event contract and server-enforced period/correction integrity.
-- Apply to a dedicated Neon test branch first. Never run this migration directly on production without a reviewed release.

BEGIN;

-- Non-cash payment capture is explicitly outside the active product scope.
ALTER TABLE toko_sakala.events
  DROP CONSTRAINT IF EXISTS events_kind_check;
ALTER TABLE toko_sakala.events
  ADD CONSTRAINT events_kind_check CHECK (kind IN (
    'opening_stock','purchase','stock_check','loss','expense','other_income','deposit','cash_adjustment',
    'price_change','no_sales_statement','discount','correction',
    'product_upsert','product_removed','record_removed','stock_movement','sale','owner_withdrawal',
    'period_closed','settings_updated','duplicate_marked'
  ));

CREATE OR REPLACE FUNCTION toko_sakala.enforce_period_and_correction_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, toko_sakala
AS $function$
DECLARE
  v_period_start timestamptz;
  v_period_end timestamptz;
  v_closed_at timestamptz;
  v_target_kind text;
  v_target_occurred_at timestamptz;
  v_target_type text;
  v_target_id text;
  v_period_id text;
BEGIN
  IF NEW.kind = 'period_closed' THEN
    IF COALESCE(NEW.payload->>'id', '') = ''
       OR NEW.payload->>'isLocked' IS DISTINCT FROM 'true'
       OR COALESCE(NEW.payload->>'periodStart', '') = ''
       OR COALESCE(NEW.payload->>'periodEnd', '') = ''
       OR COALESCE(NEW.payload->>'closedAt', '') = '' THEN
      RAISE EXCEPTION 'TS_CLOSED_PERIOD_INVALID';
    END IF;

    BEGIN
      v_period_start := (NEW.payload->>'periodStart')::timestamptz;
      v_period_end := (NEW.payload->>'periodEnd')::timestamptz;
      v_closed_at := (NEW.payload->>'closedAt')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'TS_CLOSED_PERIOD_INVALID';
    END;

    IF v_period_end <= v_period_start OR v_closed_at < v_period_end THEN
      RAISE EXCEPTION 'TS_CLOSED_PERIOD_INVALID_RANGE';
    END IF;

    IF EXISTS (
      SELECT 1 FROM toko_sakala.events e
      WHERE e.store_id = NEW.store_id
        AND e.kind = 'period_closed'
        AND e.payload->>'id' = NEW.payload->>'id'
    ) THEN
      RAISE EXCEPTION 'TS_CLOSED_PERIOD_IMMUTABLE';
    END IF;

    IF EXISTS (
      SELECT 1 FROM toko_sakala.events e
      WHERE e.store_id = NEW.store_id
        AND e.kind = 'period_closed'
        AND v_period_start <= (e.payload->>'periodEnd')::timestamptz
        AND v_period_end >= (e.payload->>'periodStart')::timestamptz
    ) THEN
      RAISE EXCEPTION 'TS_CLOSED_PERIOD_OVERLAP';
    END IF;
  ELSIF NEW.kind = 'correction' THEN
    v_target_type := NEW.payload->>'targetType';
    v_target_id := NEW.payload->>'targetId';
    v_period_id := NEW.payload->>'closedPeriodId';

    IF COALESCE(NEW.payload->>'id', '') = ''
       OR COALESCE(v_target_type, '') = ''
       OR COALESCE(v_target_id, '') = ''
       OR COALESCE(v_period_id, '') = ''
       OR length(trim(COALESCE(NEW.payload->>'reason', ''))) < 3 THEN
      RAISE EXCEPTION 'TS_CORRECTION_PERIOD_REQUIRED';
    END IF;

    IF EXISTS (
      SELECT 1 FROM toko_sakala.events e
      WHERE e.store_id = NEW.store_id
        AND e.kind = 'correction'
        AND e.payload->>'id' = NEW.payload->>'id'
    ) THEN
      RAISE EXCEPTION 'TS_CORRECTION_HISTORY_IMMUTABLE';
    END IF;

    SELECT
      (e.payload->>'periodStart')::timestamptz,
      (e.payload->>'periodEnd')::timestamptz
    INTO v_period_start, v_period_end
    FROM toko_sakala.events e
    WHERE e.store_id = NEW.store_id
      AND e.kind = 'period_closed'
      AND e.payload->>'id' = v_period_id
    ORDER BY e.seq DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TS_CORRECTION_PERIOD_NOT_FOUND';
    END IF;

    v_target_kind := CASE v_target_type
      WHEN 'PURCHASE' THEN 'purchase'
      WHEN 'EXPENSE' THEN 'expense'
      WHEN 'DEPOSIT' THEN 'deposit'
      WHEN 'OTHER_INCOME' THEN 'other_income'
      WHEN 'OWNER_WITHDRAWAL' THEN 'owner_withdrawal'
      WHEN 'STOCK_COUNT' THEN 'stock_movement'
      ELSE NULL
    END;

    IF v_target_kind IS NULL THEN
      RAISE EXCEPTION 'TS_CORRECTION_TARGET_NOT_FOUND';
    END IF;

    SELECT e.occurred_at INTO v_target_occurred_at
    FROM toko_sakala.events e
    WHERE e.store_id = NEW.store_id
      AND e.kind = v_target_kind
      AND e.payload->>'id' = v_target_id
      AND (v_target_type <> 'STOCK_COUNT' OR e.payload->>'type' = 'CHECK_ADJUSTMENT')
    ORDER BY e.seq DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TS_CORRECTION_TARGET_NOT_FOUND';
    END IF;

    IF v_target_occurred_at IS NULL
       OR v_target_occurred_at < v_period_start
       OR v_target_occurred_at > v_period_end THEN
      RAISE EXCEPTION 'TS_CORRECTION_TARGET_OUTSIDE_PERIOD';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS events_period_correction_integrity ON toko_sakala.events;
CREATE TRIGGER events_period_correction_integrity
  BEFORE INSERT ON toko_sakala.events
  FOR EACH ROW
  EXECUTE FUNCTION toko_sakala.enforce_period_and_correction_integrity();

COMMIT;
