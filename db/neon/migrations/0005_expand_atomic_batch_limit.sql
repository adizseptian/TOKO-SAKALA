-- Expand atomic business command batches to cover bulk sample imports and large stock checks.
BEGIN;

CREATE OR REPLACE FUNCTION toko_sakala.append_events_batch(
  p_store_key text,
  p_expected_last_seq bigint,
  p_events jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, toko_sakala
AS $function$
DECLARE
  v_store_id uuid;
  v_last_seq bigint;
  v_new_count integer;
  v_item jsonb;
  v_result jsonb;
  v_results jsonb := '[]'::jsonb;
  v_duplicate boolean := true;
BEGIN
  IF p_expected_last_seq IS NULL OR p_expected_last_seq < 0 THEN
    RAISE EXCEPTION 'TS_INVALID_EXPECTED_SEQUENCE';
  END IF;
  IF jsonb_typeof(p_events) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'TS_INVALID_BATCH_TYPE';
  END IF;
  IF jsonb_array_length(p_events) < 1 OR jsonb_array_length(p_events) > 200 THEN
    RAISE EXCEPTION 'TS_INVALID_BATCH_SIZE';
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(p_events) AS x(value))
     <> (SELECT count(DISTINCT value->>'idempotencyKey') FROM jsonb_array_elements(p_events) AS x(value)) THEN
    RAISE EXCEPTION 'TS_DUPLICATE_BATCH_IDEMPOTENCY_KEY';
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(p_events) AS x(value))
     <> (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(p_events) AS x(value)) THEN
    RAISE EXCEPTION 'TS_DUPLICATE_BATCH_EVENT_ID';
  END IF;

  SELECT s.id, s.last_seq INTO v_store_id, v_last_seq
  FROM toko_sakala.stores AS s
  WHERE s.store_key = p_store_key
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TS_STORE_NOT_INITIALIZED';
  END IF;

  SELECT count(*) INTO v_new_count
  FROM jsonb_array_elements(p_events) AS x(value)
  WHERE NOT EXISTS (
    SELECT 1 FROM toko_sakala.events e
    WHERE e.store_id = v_store_id
      AND e.idempotency_key = x.value->>'idempotencyKey'
  );

  IF v_new_count > 0 AND v_last_seq <> p_expected_last_seq THEN
    RAISE EXCEPTION 'TS_SEQUENCE_CONFLICT';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_events) AS x(value)
  LOOP
    IF COALESCE(v_item->>'id','') = ''
       OR COALESCE(v_item->>'kind','') = ''
       OR COALESCE(v_item->>'idempotencyKey','') = ''
       OR COALESCE(v_item->>'payloadSha256','') !~ '^[0-9a-f]{64}$'
       OR jsonb_typeof(v_item->'payload') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'TS_INVALID_BATCH_EVENT';
    END IF;

    v_result := toko_sakala.append_event(
      p_store_key,
      v_item->>'id',
      v_item->>'kind',
      NULLIF(v_item->>'occurredAt','')::timestamptz,
      v_item->>'occurredPrecision',
      v_item->>'idempotencyKey',
      v_item->'payload',
      v_item->>'payloadSha256',
      NULLIF(v_item->>'supersedesEventId','')
    );
    v_results := v_results || jsonb_build_array(v_result->'event');
    IF NOT COALESCE((v_result->>'duplicate')::boolean, false) THEN
      v_duplicate := false;
    END IF;
  END LOOP;

  SELECT last_seq INTO v_last_seq
  FROM toko_sakala.stores WHERE id = v_store_id;

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', v_duplicate,
    'events', v_results,
    'lastSeq', v_last_seq
  );
END;
$function$;

REVOKE ALL ON FUNCTION toko_sakala.append_events_batch(text, bigint, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION toko_sakala.append_events_batch(text, bigint, jsonb) TO toko_sakala_worker;

COMMIT;
