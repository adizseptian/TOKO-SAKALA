-- Run ONLY after the P0-P2 application and Worker version supporting duplicate_marked
-- are active in production. This appends a review marker; it never edits or deletes
-- either historical source event.
--
-- Canonical event: sequence 8
-- Duplicate event: sequence 10
-- The candidate was verified by identical store, kind, entity id, payload and occurred_at.
SELECT toko_sakala.append_event(
  'toko-sakala-main',
  'duplicate_marked:other_income:inc-1795883080163:seq10',
  'duplicate_marked',
  NULL,
  'NOT_APPLICABLE',
  'ts:duplicate-marker-other-income-inc-1795883080163-seq10',
  '{
    "duplicateEventId": "other_income:inc-1795883080163:d458860abc5be45b",
    "canonicalEventId": "other_income:inc-1795883080163:63782e93683ae40b",
    "reason": "Duplicate historical event confirmed by exact kind, entity id, payload and occurred_at; preserve original ledger rows."
  }'::jsonb,
  '2974fe2dabbb9a5f104324b86ae34e16305c58dce9c0cf8e2684bc266f90084d',
  NULL
);
