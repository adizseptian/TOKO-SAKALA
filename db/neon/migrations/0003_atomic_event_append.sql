-- Atomic event append: receipt, sequence, event, completion, and audit are one transaction.
CREATE OR REPLACE FUNCTION toko_sakala.append_event(
  p_store_key text,
  p_event_id text,
  p_kind text,
  p_occurred_at timestamptz,
  p_occurred_precision text,
  p_idempotency_key text,
  p_payload jsonb,
  p_payload_sha256 text,
  p_supersedes_event_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, toko_sakala
AS $function$
DECLARE
  v_store_id uuid;
  v_receipt toko_sakala.command_receipts%ROWTYPE;
  v_event toko_sakala.events%ROWTYPE;
  v_result jsonb;
BEGIN
  -- Serialize appends for this store before checking idempotency or allocating a sequence.
  SELECT s.id INTO v_store_id
  FROM toko_sakala.stores AS s
  WHERE s.store_key = p_store_key
  FOR UPDATE;

  IF v_store_id IS NULL THEN
    RAISE EXCEPTION 'TS_STORE_NOT_INITIALIZED';
  END IF;

  SELECT r.* INTO v_receipt
  FROM toko_sakala.command_receipts AS r
  WHERE r.store_id = v_store_id
    AND r.idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF FOUND THEN
    IF v_receipt.payload_sha256 <> p_payload_sha256 THEN
      RAISE EXCEPTION 'TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD';
    END IF;

    SELECT e.* INTO v_event
    FROM toko_sakala.events AS e
    WHERE e.store_id = v_store_id
      AND e.idempotency_key = p_idempotency_key;

    IF FOUND THEN
      -- Safe repair for legacy rows: an immutable matching event already exists.
      v_result := jsonb_build_object('eventId', v_event.id, 'seq', v_event.seq);
      UPDATE toko_sakala.command_receipts
      SET status = 'COMMITTED',
          result = v_result,
          completed_at = COALESCE(completed_at, now())
      WHERE store_id = v_store_id
        AND idempotency_key = p_idempotency_key;

      RETURN jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'event', jsonb_build_object(
          'id', v_event.id,
          'seq', v_event.seq,
          'kind', v_event.kind,
          'occurred_at', v_event.occurred_at,
          'occurred_precision', v_event.occurred_precision,
          'recorded_at', v_event.recorded_at,
          'payload', v_event.payload,
          'supersedes_event_id', v_event.supersedes_event_id,
          'idempotency_key', v_event.idempotency_key,
          'result', v_result
        )
      );
    END IF;

    IF v_receipt.status = 'COMMITTED' THEN
      RAISE EXCEPTION 'TS_COMMITTED_RECEIPT_WITHOUT_EVENT';
    END IF;
    IF v_receipt.status = 'REJECTED' THEN
      RAISE EXCEPTION 'TS_IDEMPOTENCY_KEY_ALREADY_REJECTED';
    END IF;
  ELSE
    INSERT INTO toko_sakala.command_receipts
      (store_id, idempotency_key, command_type, payload_sha256, status)
    VALUES
      (v_store_id, p_idempotency_key, p_kind, p_payload_sha256, 'RECEIVED');
  END IF;

  UPDATE toko_sakala.stores
  SET last_seq = last_seq + 1
  WHERE id = v_store_id
  RETURNING last_seq INTO v_event.seq;

  INSERT INTO toko_sakala.events
    (id, store_id, seq, kind, occurred_at, occurred_precision,
     idempotency_key, payload, supersedes_event_id)
  VALUES
    (p_event_id, v_store_id, v_event.seq, p_kind, p_occurred_at,
     p_occurred_precision, p_idempotency_key, p_payload, p_supersedes_event_id)
  RETURNING * INTO v_event;

  v_result := jsonb_build_object('eventId', v_event.id, 'seq', v_event.seq);

  UPDATE toko_sakala.command_receipts
  SET status = 'COMMITTED',
      result = v_result,
      completed_at = now()
  WHERE store_id = v_store_id
    AND idempotency_key = p_idempotency_key;

  INSERT INTO toko_sakala.audit_log
    (store_id, action, entity_type, entity_id, details)
  VALUES
    (v_store_id, 'EVENT_CREATED', 'event', v_event.id,
     jsonb_build_object('seq', v_event.seq, 'kind', v_event.kind));

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'event', jsonb_build_object(
      'id', v_event.id,
      'seq', v_event.seq,
      'kind', v_event.kind,
      'occurred_at', v_event.occurred_at,
      'occurred_precision', v_event.occurred_precision,
      'recorded_at', v_event.recorded_at,
      'payload', v_event.payload,
      'supersedes_event_id', v_event.supersedes_event_id,
      'idempotency_key', v_event.idempotency_key,
      'result', v_result
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION toko_sakala.append_event(text, text, text, timestamptz, text, text, jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION toko_sakala.append_event(text, text, text, timestamptz, text, text, jsonb, text, text) TO toko_sakala_worker;
