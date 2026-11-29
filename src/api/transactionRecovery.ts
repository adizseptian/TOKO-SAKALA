export interface PendingTransactionEvent {
  id: string;
  kind: string;
  idempotencyKey: string;
  occurredAt: string | null;
  payload: Record<string, unknown>;
  supersedesEventId?: string | null;
}

export interface PersistedTransactionEvent {
  id: string;
  kind: string;
  idempotency_key: string;
  occurred_at: string | null;
  payload: Record<string, unknown>;
  supersedes_event_id?: string | null;
}

export type TransactionRecoveryStatus = "COMMITTED" | "NOT_COMMITTED" | "PARTIAL_OR_CONFLICT";

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    // JSON.stringify serializes undefined array slots as null.
    return `[${value.map((item) => item === undefined ? "null" : canonical(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    // JSON.stringify omits object properties whose value is undefined.
    const keys = Object.keys(record).filter((key) => record[key] !== undefined).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sameTimestamp(left: string | null, right: string | null): boolean {
  if (left === null || right === null) return left === right;
  const leftMs = Date.parse(left);
  const rightMs = Date.parse(right);
  return Number.isFinite(leftMs) && Number.isFinite(rightMs) && leftMs === rightMs;
}

/**
 * Resolve an ambiguous write response using only the authoritative event stream.
 * A commit is confirmed only when every attempted event matches on identity,
 * idempotency key, kind, timestamp, payload and superseded-event relation.
 * Partial or conflicting matches are unsafe and must never be retried automatically.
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
    const candidate = sameId ?? sameKey;
    const exact =
      candidate !== undefined &&
      candidate.id === expected.id &&
      candidate.kind === expected.kind &&
      candidate.idempotency_key === expected.idempotencyKey &&
      sameTimestamp(candidate.occurred_at, expected.occurredAt) &&
      canonical(candidate.payload) === canonical(expected.payload) &&
      (candidate.supersedes_event_id ?? null) === (expected.supersedesEventId ?? null);

    if (exact && (!sameKey || sameKey.id === expected.id)) {
      exactMatches += 1;
    } else if (sameId || sameKey) {
      conflictingMatches += 1;
    }
  }

  if (exactMatches === pending.length) return "COMMITTED";
  if (exactMatches === 0 && conflictingMatches === 0) return "NOT_COMMITTED";
  return "PARTIAL_OR_CONFLICT";
}
