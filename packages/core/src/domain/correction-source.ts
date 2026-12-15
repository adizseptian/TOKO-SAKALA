export type CorrectionSourceType =
  | "PURCHASE"
  | "EXPENSE"
  | "DEPOSIT"
  | "STOCK_COUNT"
  | "OTHER_INCOME"
  | "OWNER_WITHDRAWAL";

export interface CorrectionSourceEvent {
  id: string;
  seq: number;
  kind: string;
  payload: Record<string, unknown>;
  supersedes_event_id?: string | null;
}

const SOURCE_KIND: Record<CorrectionSourceType, string> = {
  PURCHASE: "purchase",
  EXPENSE: "expense",
  DEPOSIT: "deposit",
  STOCK_COUNT: "stock_movement",
  OTHER_INCOME: "other_income",
  OWNER_WITHDRAWAL: "owner_withdrawal",
};

/**
 * Finds the currently-active immutable ledger event for a business record.
 * A source is active only when no later event explicitly supersedes its ID.
 */
export function findActiveCorrectionSourceEvent(
  events: readonly CorrectionSourceEvent[],
  type: CorrectionSourceType,
  targetId: string,
): CorrectionSourceEvent | null {
  if (!targetId.trim()) return null;
  const kind = SOURCE_KIND[type];
  const supersededIds = new Set(
    events
      .map((event) => event.supersedes_event_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );

  const candidates = events
    .filter((event) =>
      event.kind === kind &&
      String(event.payload.id ?? "") === targetId &&
      (type !== "STOCK_COUNT" || event.payload.type === "CHECK_ADJUSTMENT") &&
      !supersededIds.has(event.id),
    )
    .sort((a, b) => b.seq - a.seq);

  return candidates[0] ?? null;
}

export function findActiveRelatedSaleEvent(
  events: readonly CorrectionSourceEvent[],
  saleId: string | null | undefined,
): CorrectionSourceEvent | null {
  if (!saleId) return null;
  const supersededIds = new Set(
    events
      .map((event) => event.supersedes_event_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  return events
    .filter((event) =>
      event.kind === "sale" &&
      String(event.payload.id ?? "") === saleId &&
      !supersededIds.has(event.id),
    )
    .sort((a, b) => b.seq - a.seq)[0] ?? null;
}

export function findActiveStockMovementEvent(
  events: readonly CorrectionSourceEvent[],
  movementId: string | null | undefined,
): CorrectionSourceEvent | null {
  if (!movementId) return null;
  const supersededIds = new Set(
    events
      .map((event) => event.supersedes_event_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  return events
    .filter((event) =>
      event.kind === "stock_movement" &&
      String(event.payload.id ?? "") === movementId &&
      !supersededIds.has(event.id),
    )
    .sort((a, b) => b.seq - a.seq)[0] ?? null;
}

