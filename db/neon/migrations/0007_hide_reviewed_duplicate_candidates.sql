-- Hide only duplicate candidates that have an explicit append-only review marker.
-- The original event rows remain unchanged and queryable.
BEGIN;

CREATE OR REPLACE VIEW toko_sakala.potential_duplicate_events AS
SELECT
  e.store_id,
  e.kind,
  e.payload->>'id' AS entity_id,
  e.occurred_at,
  count(*) AS copies,
  array_agg(e.id ORDER BY e.seq) AS event_ids,
  array_agg(e.seq ORDER BY e.seq) AS sequences
FROM toko_sakala.events e
WHERE e.payload ? 'id'
  AND NOT EXISTS (
    SELECT 1
    FROM toko_sakala.events marker
    WHERE marker.store_id = e.store_id
      AND marker.kind = 'duplicate_marked'
      AND marker.payload->>'duplicateEventId' = e.id
  )
GROUP BY e.store_id, e.kind, e.payload, e.occurred_at
HAVING count(*) > 1;

COMMIT;
