export interface StoredEventRow {
  id: string;
  seq: number;
  kind: string;
  occurred_at: string | null;
  occurred_precision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
  recorded_at: string;
  payload: Record<string, unknown>;
  payload_sha256: string;
  supersedes_event_id: string | null;
  idempotency_key: string;
}

export interface AppendEventInput {
  id: string;
  kind: string;
  occurredAt: string | null;
  occurredPrecision: "INSTANT" | "DATE_ONLY" | "KNOWN_INTERVAL" | "NOT_APPLICABLE";
  idempotencyKey: string;
  payload: Record<string, unknown>;
  payloadSha256: string;
  supersedesEventId: string | null;
}

interface ReceiptRecord {
  idempotencyKey: string;
  payloadSha256: string;
  eventId: string;
}

export class InMemoryLedgerStore {
  private lastSeq = 0;
  private events: StoredEventRow[] = [];
  private receipts = new Map<string, ReceiptRecord>();
  private eventsById = new Map<string, StoredEventRow>();

  readEvents(afterSeq: number, limit: number): StoredEventRow[] {
    return this.events
      .filter((event) => event.seq > afterSeq)
      .slice(0, limit);
  }

  appendEvent(input: AppendEventInput): {
    ok: true;
    duplicate: boolean;
    event: StoredEventRow;
  } {
    const existingReceipt = this.receipts.get(input.idempotencyKey);
    if (existingReceipt) {
      if (existingReceipt.payloadSha256 !== input.payloadSha256) {
        throw new Error("TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD");
      }
      const existingEvent = this.eventsById.get(existingReceipt.eventId);
      if (!existingEvent) {
        throw new Error("TS_COMMITTED_RECEIPT_WITHOUT_EVENT");
      }
      return { ok: true, duplicate: true, event: existingEvent };
    }

    if (this.eventsById.has(input.id)) {
      throw new Error("EVENT_ID_ALREADY_EXISTS");
    }

    if (input.supersedesEventId && !this.eventsById.has(input.supersedesEventId)) {
      throw new Error("TS_CORRECTION_SOURCE_EVENT_NOT_FOUND");
    }

    const closedPeriods = this.events.filter((event) => event.kind === "period_closed");

    if (input.kind === "period_closed") {
      const pId = typeof input.payload.id === "string" ? input.payload.id : "";
      const pStart = typeof input.payload.periodStart === "string" ? Date.parse(input.payload.periodStart) : NaN;
      const pEnd = typeof input.payload.periodEnd === "string" ? Date.parse(input.payload.periodEnd) : NaN;
      const pClosedAt = typeof input.payload.closedAt === "string" ? Date.parse(input.payload.closedAt) : NaN;
      if (!pId || input.payload.isLocked !== true || !Number.isFinite(pStart) || !Number.isFinite(pEnd) || !Number.isFinite(pClosedAt)) {
        throw new Error("TS_CLOSED_PERIOD_INVALID");
      }
      if (pEnd <= pStart || pClosedAt < pEnd) {
        throw new Error("TS_CLOSED_PERIOD_INVALID_RANGE");
      }
      if (closedPeriods.some((cp) => cp.payload.id === pId)) {
        throw new Error("TS_CLOSED_PERIOD_IMMUTABLE");
      }
      if (
        closedPeriods.some((cp) => {
          const a = Date.parse(String(cp.payload.periodStart || ""));
          const b = Date.parse(String(cp.payload.periodEnd || ""));
          return pStart <= b && pEnd >= a;
        })
      ) {
        throw new Error("TS_CLOSED_PERIOD_OVERLAP");
      }
    }

    const DATED_LEDGER_KINDS = new Set([
      "purchase",
      "stock_movement",
      "sale",
      "expense",
      "deposit",
      "owner_withdrawal",
      "other_income",
    ]);

    if (DATED_LEDGER_KINDS.has(input.kind) && input.occurredAt) {
      const occurredMs = Date.parse(input.occurredAt);
      const insideClosed = closedPeriods.some((cp) => {
        const a = Date.parse(String(cp.payload.periodStart || ""));
        const b = Date.parse(String(cp.payload.periodEnd || ""));
        return Number.isFinite(occurredMs) && occurredMs >= a && occurredMs <= b;
      });
      if (insideClosed) {
        const superseded = input.supersedesEventId ? this.eventsById.get(input.supersedesEventId) : undefined;
        const isPostCloseUndoRestore = superseded?.kind === "record_removed";
        if (!isPostCloseUndoRestore) {
          throw new Error("TS_CLOSED_PERIOD_MUTATION_BLOCKED");
        }
      }
    }

    if (input.kind === "record_removed" && input.supersedesEventId) {
      const superseded = this.eventsById.get(input.supersedesEventId);
      const targetOccurredMs = superseded?.occurred_at ? Date.parse(superseded.occurred_at) : NaN;
      const insideClosed = Number.isFinite(targetOccurredMs) && closedPeriods.some((cp) => {
        const a = Date.parse(String(cp.payload.periodStart || ""));
        const b = Date.parse(String(cp.payload.periodEnd || ""));
        return targetOccurredMs >= a && targetOccurredMs <= b;
      });
      if (insideClosed) {
        const priorToTarget = superseded?.supersedes_event_id
          ? this.eventsById.get(superseded.supersedes_event_id)
          : undefined;
        const isPostCloseRedoDelete =
          input.payload.action === "REDO_DELETE" && priorToTarget?.kind === "record_removed";
        if (!isPostCloseRedoDelete) {
          throw new Error("TS_CLOSED_PERIOD_MUTATION_BLOCKED");
        }
      }
    }

    this.lastSeq += 1;
    const row: StoredEventRow = {
      id: input.id,
      seq: this.lastSeq,
      kind: input.kind,
      occurred_at: input.occurredAt,
      occurred_precision: input.occurredAt === null ? "NOT_APPLICABLE" : input.occurredPrecision,
      recorded_at: new Date().toISOString(),
      payload: input.payload,
      payload_sha256: input.payloadSha256,
      supersedes_event_id: input.supersedesEventId,
      idempotency_key: input.idempotencyKey,
    };

    this.events.push(row);
    this.eventsById.set(row.id, row);
    this.receipts.set(input.idempotencyKey, {
      idempotencyKey: input.idempotencyKey,
      payloadSha256: input.payloadSha256,
      eventId: row.id,
    });

    return { ok: true, duplicate: false, event: row };
  }

  appendEventsBatch(
    expectedLastSeq: number,
    inputs: AppendEventInput[],
  ): {
    ok: true;
    duplicate: boolean;
    events: StoredEventRow[];
    lastSeq: number;
  } {
    const newCount = inputs.filter((item) => !this.receipts.has(item.idempotencyKey)).length;
    if (newCount > 0 && this.lastSeq !== expectedLastSeq) {
      throw new Error("TS_SEQUENCE_CONFLICT");
    }

    // Snapshot for atomic rollback if any item in the batch fails validation.
    const prevLastSeq = this.lastSeq;
    const prevEventsLen = this.events.length;
    const addedKeys: string[] = [];
    const addedIds: string[] = [];

    try {
      const results: StoredEventRow[] = [];
      let allDuplicates = true;

      for (const item of inputs) {
        const res = this.appendEvent(item);
        if (!res.duplicate) {
          allDuplicates = false;
          addedKeys.push(item.idempotencyKey);
          addedIds.push(item.id);
        }
        results.push(res.event);
      }

      return {
        ok: true,
        duplicate: allDuplicates,
        events: results,
        lastSeq: this.lastSeq,
      };
    } catch (error) {
      this.lastSeq = prevLastSeq;
      this.events.length = prevEventsLen;
      for (const key of addedKeys) this.receipts.delete(key);
      for (const id of addedIds) this.eventsById.delete(id);
      throw error;
    }
  }
}
