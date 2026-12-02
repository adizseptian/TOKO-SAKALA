import {
  TokoSakalaPayloadSchema,
  StorageProductSchema, StockMovementSchema, PurchaseRecordSchema,
  SalesRecordSchema, ExpenseRecordSchema, DepositRecordSchema,
  OwnerWithdrawalRecordSchema, OtherIncomeRecordSchema, ClosedPeriodSchema,
  CorrectionRecordSchema, AppSettingsSchema,
  type TokoSakalaPayload,
} from "@/storage/types";
import { z } from "zod";

export const EVENT_KINDS = [
  "product_upsert", "product_removed", "record_removed", "stock_movement", "purchase", "sale",
  "expense", "deposit", "owner_withdrawal", "other_income", "period_closed",
  "correction", "settings_updated", "duplicate_marked",
] as const;
export const LedgerEventSchema = z.object({
  id: z.string().min(1).max(128),
  seq: z.number().int().positive().safe(),
  kind: z.enum(EVENT_KINDS),
  occurredAt: z.string().datetime({ offset: true }).nullable(),
  occurredPrecision: z.enum(["INSTANT", "DATE_ONLY", "KNOWN_INTERVAL", "NOT_APPLICABLE"]).optional(),
  recordedAt: z.string().datetime({ offset: true }).optional(),
  payload: z.record(z.string(), z.unknown()),
  idempotencyKey: z.string().min(8).max(128),
  supersedesEventId: z.string().nullable().optional(),
});
export type LedgerEvent = z.infer<typeof LedgerEventSchema>;

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
function stableHash(value: unknown): string {
  const input = stable(value);
  // Identity fingerprint only; the Worker computes the authoritative SHA-256.
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ (code + i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
function make(kind: LedgerEvent["kind"], entityId: string, payload: unknown, occurredAt: string | null): LedgerEvent {
  const fingerprint = stableHash({ kind, entityId, payload, occurredAt });
  // Entity identity is retained in payload.id; each immutable version gets a distinct event ID.
  const id = `${kind}:${entityId}:${fingerprint}`;
  return LedgerEventSchema.parse({
    id, seq: 1, kind, occurredAt,
    occurredPrecision: occurredAt === null ? "NOT_APPLICABLE" : "INSTANT",
    idempotencyKey: `ts:${fingerprint}`, payload,
  });
}

/** Converts all 11 payload groups to append-only ledger events.
 * Product/settings records have no source timestamp in the legacy schema; occurredAt stays null.
 */
export function payloadToEvents(input: TokoSakalaPayload, previous?: TokoSakalaPayload): LedgerEvent[] {
  const p = TokoSakalaPayloadSchema.parse(input);
  const out: LedgerEvent[] = [];
  for (const x of p.products) out.push(make("product_upsert", x.id, StorageProductSchema.parse(x), null));
  for (const x of p.stockMovements) out.push(make("stock_movement", x.id, StockMovementSchema.parse(x), x.occurredAt));
  for (const x of p.purchaseRecords) out.push(make("purchase", x.id, PurchaseRecordSchema.parse(x), x.occurredAt));
  for (const x of p.salesRecords) out.push(make("sale", x.id, SalesRecordSchema.parse(x), x.occurredAt));
  for (const x of p.expenses) out.push(make("expense", x.id, ExpenseRecordSchema.parse(x), x.occurredAt));
  for (const x of p.deposits) out.push(make("deposit", x.id, DepositRecordSchema.parse(x), x.occurredAt));
  for (const x of p.ownerWithdrawals) out.push(make("owner_withdrawal", x.id, OwnerWithdrawalRecordSchema.parse(x), x.occurredAt));
  for (const x of p.otherIncomes) out.push(make("other_income", x.id, OtherIncomeRecordSchema.parse(x), x.occurredAt));
  for (const x of p.closedPeriods) out.push(make("period_closed", x.id, ClosedPeriodSchema.parse(x), x.closedAt));
  for (const x of p.corrections) {
    const correction = CorrectionRecordSchema.parse(x);
    const event = make("correction", correction.id, correction, correction.occurredAt);
    out.push(correction.sourceEventId
      ? { ...event, supersedesEventId: correction.sourceEventId }
      : event); // Legacy corrections remain readable; new corrections always carry a source link.
  }
  const closedPeriodsSorted = [...p.closedPeriods].sort((a, b) => Date.parse(a.periodStart) - Date.parse(b.periodStart));
  for (let i = 1; i < closedPeriodsSorted.length; i++) {
    if (Date.parse(closedPeriodsSorted[i].periodStart) <= Date.parse(closedPeriodsSorted[i - 1].periodEnd)) {
      throw new Error("CLOSED_PERIOD_OVERLAP: closed periods cannot overlap");
    }
  }
  if (previous) {
    const groups = [
      ["product", previous.products, p.products],
      ["stockMovement", previous.stockMovements, p.stockMovements],
      ["purchase", previous.purchaseRecords, p.purchaseRecords],
      ["sale", previous.salesRecords, p.salesRecords],
      ["expense", previous.expenses, p.expenses],
      ["deposit", previous.deposits, p.deposits],
      ["ownerWithdrawal", previous.ownerWithdrawals, p.ownerWithdrawals],
      ["otherIncome", previous.otherIncomes, p.otherIncomes],
    ] as const;
    for (const [targetType, before, after] of groups) {
      const currentIds = new Set(after.map(x => x.id));
      for (const item of before) {
        if (!currentIds.has(item.id)) {
          const occurredAt = new Date().toISOString();
          out.push(make("record_removed", `${targetType}:${item.id}`, { targetType, id: item.id }, occurredAt));
        }
      }
    }
    const currentClosed = new Map(p.closedPeriods.map(x => [x.id, x]));
    for (const prior of previous.closedPeriods) {
      const current = currentClosed.get(prior.id);
      if (!current || stable(current) !== stable(prior)) {
        throw new Error("CLOSED_PERIOD_IMMUTABLE: closed periods cannot be removed or changed");
      }
    }
    const currentCorrections = new Map(p.corrections.map(x => [x.id, x]));
    for (const prior of previous.corrections) {
      const current = currentCorrections.get(prior.id);
      if (!current || stable(current) !== stable(prior)) {
        throw new Error("CORRECTION_HISTORY_IMMUTABLE: corrections cannot be removed or changed");
      }
    }
  }
  out.push(make("settings_updated", "current", AppSettingsSchema.parse(p.settings), null));
  return out.map((event, index) => ({ ...event, seq: index + 1 }));
}

/** Rebuilds the complete app payload. Duplicate IDs with identical content collapse;
 * conflicting reuse of an event ID or sequence is rejected. Source events are never mutated.
 */
export function eventsToPayload(events: readonly LedgerEvent[]): TokoSakalaPayload {
  const checked = events.map(e => LedgerEventSchema.parse(e)).sort((a,b) => a.seq - b.seq);
  const eventById = new Map(checked.map(event => [event.id, event]));
  const sourceKindByCorrectionType: Record<string, string> = {
    PURCHASE: "purchase",
    EXPENSE: "expense",
    DEPOSIT: "deposit",
    STOCK_COUNT: "stock_movement",
    OTHER_INCOME: "other_income",
    OWNER_WITHDRAWAL: "owner_withdrawal",
  };
  for (const correctionEvent of checked.filter(event => event.kind === "correction")) {
    const correction = CorrectionRecordSchema.parse(correctionEvent.payload);
    if (!correction.sourceEventId) {
      if (correctionEvent.supersedesEventId) {
        throw new Error(`CORRECTION_SOURCE_LINK_MISMATCH:${correction.id}`);
      }
      continue; // Historical legacy correction without source metadata.
    }
    if (correctionEvent.supersedesEventId !== correction.sourceEventId) {
      throw new Error(`CORRECTION_SOURCE_LINK_MISMATCH:${correction.id}`);
    }
    const source = eventById.get(correction.sourceEventId);
    if (!source) throw new Error(`CORRECTION_SOURCE_EVENT_NOT_FOUND:${correction.sourceEventId}`);
    if (source.kind !== sourceKindByCorrectionType[correction.targetType] ||
        String(source.payload.id ?? "") !== correction.targetId ||
        (correction.targetType === "STOCK_COUNT" && source.payload.type !== "CHECK_ADJUSTMENT")) {
      throw new Error(`CORRECTION_SOURCE_TARGET_MISMATCH:${correction.id}`);
    }
    if (source.seq !== correction.sourceSeq) {
      throw new Error(`CORRECTION_SOURCE_SEQUENCE_MISMATCH:${correction.id}`);
    }
  }
  const seenIds = new Map<string, string>();
  const seenSeq = new Set<number>();
  const duplicateEventIds = new Set(
    checked.filter(e => e.kind === "duplicate_marked")
      .map(e => String(e.payload.duplicateEventId || "")).filter(Boolean)
  );
  const collections: Record<string, Map<string, unknown>> = {
    products: new Map(), stockMovements: new Map(), purchaseRecords: new Map(),
    salesRecords: new Map(), expenses: new Map(), deposits: new Map(),
    ownerWithdrawals: new Map(), otherIncomes: new Map(), closedPeriods: new Map(), corrections: new Map(),
  };
  let settings: unknown = AppSettingsSchema.parse({});
  for (const e of checked) {
    const fingerprint = stable({kind:e.kind,payload:e.payload,occurredAt:e.occurredAt,supersedesEventId:e.supersedesEventId ?? null});
    const prior = seenIds.get(e.id);
    if (prior) { if (prior !== fingerprint) throw new Error(e.kind === "period_closed" ? `CLOSED_PERIOD_IMMUTABLE:${e.id}` : `EVENT_ID_COLLISION:${e.id}`); continue; }
    if (seenSeq.has(e.seq)) throw new Error(`EVENT_SEQUENCE_COLLISION:${e.seq}`);
    seenIds.set(e.id, fingerprint); seenSeq.add(e.seq);
    if (e.kind === "duplicate_marked" || duplicateEventIds.has(e.id)) continue;
    const bucket = ({
      product_upsert:"products", stock_movement:"stockMovements", purchase:"purchaseRecords",
      sale:"salesRecords", expense:"expenses", deposit:"deposits", owner_withdrawal:"ownerWithdrawals",
      other_income:"otherIncomes", period_closed:"closedPeriods", correction:"corrections",
    } as Record<string,string>)[e.kind];
    if (e.kind === "product_removed") { collections.products.delete(String(e.payload.id)); continue; }
    if (e.kind === "record_removed") {
      const targetType = String(e.payload.targetType);
      const id = String(e.payload.id);
      const targetMap = ({
        product: "products", stockMovement: "stockMovements", purchase: "purchaseRecords",
        sale: "salesRecords", expense: "expenses", deposit: "deposits",
        ownerWithdrawal: "ownerWithdrawals", otherIncome: "otherIncomes",
      } as Record<string,string>)[targetType];
      if (!targetMap || !collections[targetMap]) throw new Error(`INVALID_RECORD_REMOVAL_TARGET:${targetType}`);
      collections[targetMap].delete(id);
      continue;
    }
    if (e.kind === "settings_updated") { settings = AppSettingsSchema.parse(e.payload); continue; }
    if (bucket) {
      const schemas: Record<string,z.ZodTypeAny> = {
        products:StorageProductSchema, stockMovements:StockMovementSchema, purchaseRecords:PurchaseRecordSchema,
        salesRecords:SalesRecordSchema, expenses:ExpenseRecordSchema, deposits:DepositRecordSchema,
        ownerWithdrawals:OwnerWithdrawalRecordSchema, otherIncomes:OtherIncomeRecordSchema,
        closedPeriods:ClosedPeriodSchema, corrections:CorrectionRecordSchema,
      };
      const value = schemas[bucket].parse(e.payload);
      const key = String((value as {id:string}).id);
      if (bucket === "closedPeriods" && collections.closedPeriods.has(key)) {
        if (stable(collections.closedPeriods.get(key)) !== stable(value)) throw new Error(`CLOSED_PERIOD_IMMUTABLE:${key}`);
        continue;
      }
      if (bucket === "corrections" && collections.corrections.has(key)) {
        if (stable(collections.corrections.get(key)) !== stable(value)) throw new Error(`CORRECTION_HISTORY_IMMUTABLE:${key}`);
        continue;
      }
      collections[bucket].set(key, value);
    }
  }
  return TokoSakalaPayloadSchema.parse({
    products:[...collections.products.values()], stockMovements:[...collections.stockMovements.values()],
    purchaseRecords:[...collections.purchaseRecords.values()], salesRecords:[...collections.salesRecords.values()],
    expenses:[...collections.expenses.values()], deposits:[...collections.deposits.values()],
    ownerWithdrawals:[...collections.ownerWithdrawals.values()], otherIncomes:[...collections.otherIncomes.values()],
    closedPeriods:[...collections.closedPeriods.values()], corrections:[...collections.corrections.values()], settings,
  });
}


/** Prepare immutable events for append. Historical IDs are skipped only when they
 * still represent the current projection. If a prior value is being restored after
 * a later version/removal, emit a new transition event that supersedes the latest
 * event for that entity. The transition key is deterministic for safe retries.
 */
export function prepareEventsForAppend(
  candidates: readonly LedgerEvent[],
  remoteEvents: readonly LedgerEvent[]
): LedgerEvent[] {
  const entityKey = (event: LedgerEvent): string => {
    if (event.kind === "record_removed") {
      return `record:${String(event.payload.targetType)}:${String(event.payload.id)}`;
    }
    if (event.kind === "product_removed") return `record:product:${String(event.payload.id)}`;
    if (event.kind === "settings_updated") return "settings:current";
    const entityId = event.payload.id;
    if (typeof entityId === "string") {
      const targetType: Record<string, string> = {
        product_upsert: "product", stock_movement: "stockMovement", purchase: "purchase",
        sale: "sale", expense: "expense", deposit: "deposit",
        owner_withdrawal: "ownerWithdrawal", other_income: "otherIncome",
        period_closed: "closedPeriod", correction: "correction",
      };
      return `record:${targetType[event.kind] || event.kind}:${entityId}`;
    }
    return `event:${event.id}`;
  };
  const existingIds = new Set(remoteEvents.map(event => event.id));
  const latestByEntity = new Map<string, LedgerEvent>();
  for (const event of [...remoteEvents].sort((a, b) => a.seq - b.seq)) {
    if (event.kind !== "duplicate_marked") latestByEntity.set(entityKey(event), event);
  }

  const outgoing: LedgerEvent[] = [];
  for (const candidate of candidates) {
    const key = entityKey(candidate);
    const latest = latestByEntity.get(key);
    if (!existingIds.has(candidate.id)) {
      const next = latest && !(latest.kind === candidate.kind &&
        stable(latest.payload) === stable(candidate.payload) &&
        latest.occurredAt === candidate.occurredAt)
        ? { ...candidate, supersedesEventId: latest.id }
        : candidate;
      outgoing.push(next);
      existingIds.add(next.id);
      latestByEntity.set(key, next);
      continue;
    }

    if (latest && latest.kind === candidate.kind &&
      stable(latest.payload) === stable(candidate.payload) &&
      latest.occurredAt === candidate.occurredAt) {
      continue;
    }

    // An old deterministic event ID is present, but it is no longer the current
    // projection (for example a price was changed and then restored).
    if (!latest) continue;
    const transition = stableHash({
      entity: key,
      supersedesEventId: latest.id,
      targetEventId: candidate.id,
      targetPayload: candidate.payload,
      occurredAt: candidate.occurredAt,
    });
    const revision: LedgerEvent = {
      ...candidate,
      id: `${candidate.kind}:revision:${transition}`,
      idempotencyKey: `ts:revision:${transition}`,
      supersedesEventId: latest.id,
    };
    if (existingIds.has(revision.id)) continue;
    outgoing.push(revision);
    existingIds.add(revision.id);
    latestByEntity.set(key, revision);
  }
  return outgoing;
}
