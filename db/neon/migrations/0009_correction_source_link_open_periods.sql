-- TOKO SAKALA: require immutable source-event links while allowing corrections
-- for past date ranges that have not been closed.
-- Apply to a dedicated Neon test branch first. Do not apply to production without a reviewed release.

BEGIN;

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
  v_source_kind text;
  v_target_occurred_at timestamptz;
  v_target_type text;
  v_target_id text;
  v_period_id text;
  v_source_event_id text;
  v_source_target_id text;
  v_source_movement_type text;
  v_source_seq bigint;
  v_payload_source_seq bigint;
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
    v_period_id := NULLIF(NEW.payload->>'closedPeriodId', '');
    v_source_event_id := NULLIF(NEW.payload->>'sourceEventId', '');

    IF COALESCE(NEW.payload->>'id', '') = ''
       OR COALESCE(v_target_type, '') = ''
       OR COALESCE(v_target_id, '') = ''
       OR COALESCE(v_source_event_id, '') = ''
       OR COALESCE(NEW.payload->>'reason', '') !~ '.*[^[:space:]].*'
       OR length(trim(COALESCE(NEW.payload->>'reason', ''))) < 3
       OR COALESCE(NEW.payload->>'sourceSeq', '') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_REQUIRED';
    END IF;

    BEGIN
      v_payload_source_seq := (NEW.payload->>'sourceSeq')::bigint;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_REQUIRED';
    END;

    IF NEW.supersedes_event_id IS NULL
       OR NEW.supersedes_event_id <> v_source_event_id THEN
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_LINK_MISMATCH';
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
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_TARGET_MISMATCH';
    END IF;

    SELECT e.kind, e.occurred_at, e.payload->>'id', e.payload->>'type', e.seq
    INTO v_source_kind, v_target_occurred_at, v_source_target_id, v_source_movement_type, v_source_seq
    FROM toko_sakala.events e
    WHERE e.store_id = NEW.store_id
      AND e.id = v_source_event_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_EVENT_NOT_FOUND';
    END IF;

    IF v_source_kind <> v_target_kind
       OR v_source_target_id <> v_target_id
       OR (v_target_type = 'STOCK_COUNT' AND v_source_movement_type <> 'CHECK_ADJUSTMENT')
       OR v_target_occurred_at IS NULL THEN
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_TARGET_MISMATCH';
    END IF;

    IF v_source_seq <> v_payload_source_seq THEN
      RAISE EXCEPTION 'TS_CORRECTION_SOURCE_SEQUENCE_MISMATCH';
    END IF;

    IF EXISTS (
      SELECT 1 FROM toko_sakala.events e
      WHERE e.store_id = NEW.store_id
        AND e.kind = 'correction'
        AND e.supersedes_event_id = v_source_event_id
    ) THEN
      RAISE EXCEPTION 'TS_CORRECTION_DUPLICATE_SOURCE';
    END IF;

    -- A closed-period correction must name the exact immutable snapshot.
    IF v_period_id IS NOT NULL THEN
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

      IF v_target_occurred_at < v_period_start
         OR v_target_occurred_at > v_period_end THEN
        RAISE EXCEPTION 'TS_CORRECTION_TARGET_OUTSIDE_PERIOD';
      END IF;
    ELSE
      -- Past does not mean closed. Permit an omitted closedPeriodId only when
      -- the source event is not covered by any immutable closed-period snapshot.
      IF EXISTS (
        SELECT 1 FROM toko_sakala.events e
        WHERE e.store_id = NEW.store_id
          AND e.kind = 'period_closed'
          AND v_target_occurred_at >= (e.payload->>'periodStart')::timestamptz
          AND v_target_occurred_at <= (e.payload->>'periodEnd')::timestamptz
      ) THEN
        RAISE EXCEPTION 'TS_CORRECTION_CLOSED_PERIOD_REFERENCE_REQUIRED';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;
