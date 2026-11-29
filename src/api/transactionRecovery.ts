export interface PendingTransactionEvent {
  id: string;
  kind: string;
  idempotencyKey: string;
}

export interface PersistedTransactionEvent {
  id: string;
  kind: string;
  idempotency_key: string;
}

export type TransactionRecoveryStatus = "COMMITTED" | "NOT_COMMITTED" | "PARTIAL_OR_CONFLICT";

/**
 * Resolve an ambiguous write response using only the authoritative event stream.
 * A commit is confirmed only when every attempted event matches on ID, kind and
 * idempotency key. Partial matches are unsafe and must not be retried automatically.
 */
export function classifyTransactionRecovery(
  pending: readonly PendingTransactionEvent[],
  persisted: readonly PersistedTransactionEvent[],
): TransactionRecoveryStatus {
  if (pending.length === 0) return "NOT_COMMITTED";

  const byId = new Map(persisted.map((event) => [event.id, event]));
  const byIdempotency = new Map(persisted.map((event) => [event.idempotency_key, event]));

  let exactMatches = 0;
  let conflictingMatches = 0;

  for (const expected of pending) {
    const sameId = byId.get(expected.id);
    const sameKey = byIdempotency.get(expected.idempotencyKey);
    if (
      sameId &&
      sameId.kind === expected.kind &&
      sameId.idempotency_key === expected.idempotencyKey &&
      (!sameKey || sameKey.id === expected.id)
    ) {
      exactMatches += 1;
    } else if (sameId || sameKey) {
      conflictingMatches += 1;
    }
  }

  if (exactMatches === pending.length) return "COMMITTED";
  if (exactMatches === 0 && conflictingMatches === 0) return "NOT_COMMITTED";
  return "PARTIAL_OR_CONFLICT";
}
