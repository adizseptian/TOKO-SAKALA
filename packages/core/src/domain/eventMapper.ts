import {
  TokoSakalaPayloadSchema,
  StorageProductSchema, StockMovementSchema, PurchaseRecordSchema,
  SalesRecordSchema, ExpenseRecordSchema, DepositRecordSchema,
  OwnerWithdrawalRecordSchema, OtherIncomeRecordSchema, ClosedPeriodSchema,
  CorrectionRecordSchema, AppSettingsSchema,
  type DeletionCategory,
  type DeletionLogEntry,
  type DeletionTargetType,
  type PeriodAuditEntry,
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

interface EventAuditMeta {
  action: "UNDO_RESTORE";
  occurredAt: string;
  reason?: string;
  closedPeriodId?: string | null;
  category?: DeletionCategory;
  label?: string;
  quantity?: number | null;
  amount?: number | null;
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
function canonicalEventPayload(payload: Record<string, unknown>): Record<string, unknown> {
  if (!("_auditMeta" in payload)) return payload;
  const copy = { ...payload };
  delete copy._auditMeta;
  return copy;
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

function deriveDeletionDescriptor(
  targetType: DeletionTargetType,
  record: Record<string, unknown>,
  productsById: ReadonlyMap<string, { name?: string; category?: string }>,
): {
  category: DeletionCategory;
  label: string;
  quantity: number | null;
  amount: number | null;
  originalOccurredAt: string | null;
} {
  const occurredAt = typeof record.occurredAt === "string" ? record.occurredAt : null;
  const productId = typeof record.productId === "string" ? record.productId : "";
  const productName = productsById.get(productId)?.name || productId || "Barang";

  if (targetType === "product") {
    return {
      category: "produk",
      label: `Produk ${String(record.name || record.id || "Tanpa Nama")}`,
      quantity: null,
      amount: typeof record.sellingPricePerUnit === "number" ? record.sellingPricePerUnit : null,
      originalOccurredAt: null,
    };
  }
  if (targetType === "purchase") {
    const packs = Number(record.packs || 0);
    const unitsPerPack = Number(record.unitsPerPack || 1);
    const qty = packs * unitsPerPack;
    return {
      category: "belanja_barang",
      label: `Belanja ${productName}`,
      quantity: Number.isFinite(qty) && qty > 0 ? qty : null,
      amount: typeof record.totalCost === "number" ? record.totalCost : null,
      originalOccurredAt: occurredAt,
    };
  }
  if (targetType === "sale") {
    return {
      category: "barang_terjual",
      label: `Terjual ${productName}`,
      quantity: typeof record.soldUnits === "number" ? record.soldUnits : null,
      amount: typeof record.totalSalesValue === "number" ? record.totalSalesValue : null,
      originalOccurredAt: occurredAt,
    };
  }
  if (targetType === "expense") {
    const isDiscount = record.expenseCategory === "DISKON";
    const baseDesc = String(record.description || (isDiscount ? "Diskon Toko" : "Biaya Operasional"));
    return {
      category: "operasional",
      label: isDiscount && !baseDesc.toLowerCase().startsWith("diskon") ? `Diskon: ${baseDesc}` : baseDesc,
      quantity: null,
      amount: typeof record.amount === "number" ? record.amount : null,
      originalOccurredAt: occurredAt,
    };
  }
  if (targetType === "otherIncome") {
    return {
      category: "pemasukan",
      label: String(record.name || "Pemasukan Lain"),
      quantity: typeof record.quantity === "number" ? record.quantity : null,
      amount: typeof record.totalAmount === "number" ? record.totalAmount : null,
      originalOccurredAt: occurredAt,
    };
  }
  if (targetType === "deposit") {
    return {
      category: "setoran",
      label: "Setoran Mitra",
      quantity: null,
      amount: typeof record.receivedAmount === "number" ? record.receivedAmount : null,
      originalOccurredAt: occurredAt,
    };
  }
  if (targetType === "ownerWithdrawal") {
    return {
      category: "prive",
      label: String(record.notes || "Pengambilan Pemilik (Prive)"),
      quantity: null,
      amount: typeof record.amount === "number" ? record.amount : null,
      originalOccurredAt: occurredAt,
    };
  }

  // stockMovement
  const movType = String(record.type || "");
  const qty = typeof record.quantity === "number" ? record.quantity : null;
  if (movType === "IN_PURCHASE") {
    return {
      category: "restok",
      label: `Stok Masuk ${productName}`,
      quantity: qty,
      amount: null,
      originalOccurredAt: occurredAt,
    };
  }
  if (movType === "LOSS_DAMAGE" || movType === "LOSS_UNKNOWN") {
    return {
      category: "barang_rusak",
      label: `Barang Rusak ${productName}`,
      quantity: qty,
      amount: null,
      originalOccurredAt: occurredAt,
    };
  }
  return {
    category: "cek_stok",
    label: `Cek Sisa ${productName}`,
    quantity: qty,
    amount: null,
    originalOccurredAt: occurredAt,
  };
}

/** Converts all 11 payload groups to append-only ledger events.
 * Product/settings records have no source timestamp in the legacy schema; occurredAt stays null.
 */
export function payloadToEvents(input: TokoSakalaPayload, previous?: TokoSakalaPayload): LedgerEvent[] {
  const p = TokoSakalaPayloadSchema.parse(input);
  const out: LedgerEvent[] = [];

  const prevAuditIds = new Set((previous?.periodAuditLogs || []).map(a => a.id));
  const newlyAddedUndoByKey = new Map<string, PeriodAuditEntry>();
  const newlyAddedRedoByKey = new Map<string, PeriodAuditEntry>();
  if (previous) {
    for (const audit of p.periodAuditLogs || []) {
      if (prevAuditIds.has(audit.id)) continue;
      const key = `${audit.targetType}:${audit.targetId}`;
      if (audit.action === "UNDO_RESTORE" && !newlyAddedUndoByKey.has(key)) {
        newlyAddedUndoByKey.set(key, audit);
      } else if (audit.action === "REDO_DELETE" && !newlyAddedRedoByKey.has(key)) {
        newlyAddedRedoByKey.set(key, audit);
      }
    }
  }

  const withAudit = (targetType: DeletionTargetType, id: string, parsedPayload: Record<string, unknown>) => {
    const undoAudit = newlyAddedUndoByKey.get(`${targetType}:${id}`);
    if (!undoAudit) return parsedPayload;
    const _auditMeta: EventAuditMeta = {
      action: "UNDO_RESTORE",
      occurredAt: undoAudit.occurredAt,
      ...(undoAudit.reason ? { reason: undoAudit.reason } : {}),
      closedPeriodId: undoAudit.closedPeriodId ?? null,
      category: undoAudit.category,
      label: undoAudit.label,
      quantity: undoAudit.quantity ?? null,
      amount: undoAudit.amount ?? null,
    };
    return { ...parsedPayload, _auditMeta };
  };

  for (const x of p.products) out.push(make("product_upsert", x.id, withAudit("product", x.id, StorageProductSchema.parse(x)), null));
  for (const x of p.stockMovements) out.push(make("stock_movement", x.id, withAudit("stockMovement", x.id, StockMovementSchema.parse(x)), x.occurredAt));
  for (const x of p.purchaseRecords) out.push(make("purchase", x.id, withAudit("purchase", x.id, PurchaseRecordSchema.parse(x)), x.occurredAt));
  for (const x of p.salesRecords) out.push(make("sale", x.id, withAudit("sale", x.id, SalesRecordSchema.parse(x)), x.occurredAt));
  for (const x of p.expenses) out.push(make("expense", x.id, withAudit("expense", x.id, ExpenseRecordSchema.parse(x)), x.occurredAt));
  for (const x of p.deposits) out.push(make("deposit", x.id, withAudit("deposit", x.id, DepositRecordSchema.parse(x)), x.occurredAt));
  for (const x of p.ownerWithdrawals) out.push(make("owner_withdrawal", x.id, withAudit("ownerWithdrawal", x.id, OwnerWithdrawalRecordSchema.parse(x)), x.occurredAt));
  for (const x of p.otherIncomes) out.push(make("other_income", x.id, withAudit("otherIncome", x.id, OtherIncomeRecordSchema.parse(x)), x.occurredAt));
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
    const productsById = new Map<string, { name?: string; category?: string }>();
    for (const prod of previous.products || []) productsById.set(prod.id, prod);
    for (const prod of p.products || []) productsById.set(prod.id, prod);

    const deletionLogByKey = new Map<string, DeletionLogEntry>();
    for (const log of p.deletionLogs || []) {
      deletionLogByKey.set(`${log.targetType}:${log.targetId}`, log);
    }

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
          const key = `${targetType}:${item.id}`;
          const matchedLog = deletionLogByKey.get(key);
          const matchedRedo = newlyAddedRedoByKey.get(key);
          const descriptor = deriveDeletionDescriptor(
            targetType,
            item as unknown as Record<string, unknown>,
            productsById,
          );
          const occurredAt = matchedRedo?.occurredAt || matchedLog?.deletedAt || new Date().toISOString();
          const closedMatch = descriptor.originalOccurredAt
            ? closedPeriodsSorted.find(cp => {
                const t = Date.parse(descriptor.originalOccurredAt!);
                return t >= Date.parse(cp.periodStart) && t <= Date.parse(cp.periodEnd);
              })
            : undefined;
          const removalPayload: Record<string, unknown> = {
            targetType,
            id: item.id,
            action: matchedRedo ? "REDO_DELETE" : "DELETE",
            category: matchedRedo?.category || matchedLog?.category || descriptor.category,
            label: matchedRedo?.label || matchedLog?.label || descriptor.label,
            quantity: matchedRedo?.quantity ?? matchedLog?.quantity ?? descriptor.quantity,
            amount: matchedRedo?.amount ?? matchedLog?.amount ?? descriptor.amount,
            originalOccurredAt: matchedLog?.originalOccurredAt ?? descriptor.originalOccurredAt,
            reason: matchedRedo?.reason || matchedLog?.reason || "Dihapus dari riwayat aktif",
            closedPeriodId: matchedRedo?.closedPeriodId ?? matchedLog?.closedPeriodId ?? closedMatch?.id ?? null,
            entrySnapshotJson: matchedLog?.entrySnapshotJson || JSON.stringify(item),
          };
          out.push(make("record_removed", key, removalPayload, occurredAt));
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
  const targetTypeByKind: Record<string, DeletionTargetType> = {
    product_upsert: "product",
    stock_movement: "stockMovement",
    purchase: "purchase",
    sale: "sale",
    expense: "expense",
    deposit: "deposit",
    owner_withdrawal: "ownerWithdrawal",
    other_income: "otherIncome",
  };
  const latestEntitySnapshotByKey = new Map<string, { eventId: string; value: Record<string, unknown> }>();
  const productNamesById = new Map<string, { name?: string; category?: string }>();
  const deletionLogsByKey = new Map<string, DeletionLogEntry>();
  const periodAuditLogs: PeriodAuditEntry[] = [];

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
      const targetType = String(e.payload.targetType) as DeletionTargetType;
      const id = String(e.payload.id);
      const targetMap = ({
        product: "products", stockMovement: "stockMovements", purchase: "purchaseRecords",
        sale: "salesRecords", expense: "expenses", deposit: "deposits",
        ownerWithdrawal: "ownerWithdrawals", otherIncome: "otherIncomes",
      } as Record<string,string>)[targetType];
      if (!targetMap || !collections[targetMap]) throw new Error(`INVALID_RECORD_REMOVAL_TARGET:${targetType}`);

      const entityKey = `${targetType}:${id}`;
      const priorRecord = (collections[targetMap].get(id) as Record<string, unknown> | undefined)
        ?? latestEntitySnapshotByKey.get(entityKey)?.value;
      const priorLog = deletionLogsByKey.get(entityKey);
      collections[targetMap].delete(id);

      const snapshotJson = typeof e.payload.entrySnapshotJson === "string" && e.payload.entrySnapshotJson.length > 0
        ? e.payload.entrySnapshotJson
        : priorRecord
        ? JSON.stringify(priorRecord)
        : priorLog?.entrySnapshotJson || "";

      if (snapshotJson) {
        let parsedSnap: Record<string, unknown> = {};
        try {
          parsedSnap = JSON.parse(snapshotJson) as Record<string, unknown>;
        } catch {
          parsedSnap = priorRecord ?? {};
        }
        const derived = deriveDeletionDescriptor(targetType, parsedSnap, productNamesById);
        const deletedAt = e.occurredAt || e.recordedAt || new Date(0).toISOString();
        const category = (typeof e.payload.category === "string" ? e.payload.category : priorLog?.category || derived.category) as DeletionCategory;
        const label = typeof e.payload.label === "string" && e.payload.label.trim() ? e.payload.label : priorLog?.label || derived.label;
        const quantity = typeof e.payload.quantity === "number" ? e.payload.quantity : (priorLog?.quantity ?? derived.quantity);
        const amount = typeof e.payload.amount === "number" ? e.payload.amount : (priorLog?.amount ?? derived.amount);
        const originalOccurredAt = typeof e.payload.originalOccurredAt === "string"
          ? e.payload.originalOccurredAt
          : (priorLog?.originalOccurredAt ?? derived.originalOccurredAt);
        const reason = typeof e.payload.reason === "string" && e.payload.reason.trim()
          ? e.payload.reason.trim()
          : (priorLog?.reason || "Dihapus dari riwayat aktif");
        const closedPeriodId = typeof e.payload.closedPeriodId === "string" && e.payload.closedPeriodId.trim()
          ? e.payload.closedPeriodId
          : (priorLog?.closedPeriodId ?? null);
        const sourceEventId = priorLog?.sourceEventId || latestEntitySnapshotByKey.get(entityKey)?.eventId || e.supersedesEventId || e.id;

        const entry: DeletionLogEntry = {
          id: `del:${targetType}:${id}`,
          targetType,
          targetId: id,
          category,
          label,
          quantity: quantity ?? null,
          amount: amount ?? null,
          originalOccurredAt: originalOccurredAt ?? null,
          deletedAt,
          restoredAt: null,
          status: "DELETED",
          reason,
          closedPeriodId,
          sourceEventId,
          latestEventId: e.id,
          entrySnapshotJson: snapshotJson,
        };
        deletionLogsByKey.set(entityKey, entry);

        const auditAction = e.payload.action === "REDO_DELETE" ? "REDO_DELETE" : "DELETE";
        periodAuditLogs.push({
          id: `audit:${e.id}`,
          action: auditAction,
          occurredAt: deletedAt,
          targetType,
          targetId: id,
          category,
          label,
          quantity: quantity ?? null,
          amount: amount ?? null,
          reason,
          closedPeriodId,
          sourceEventId,
          supersedesEventId: e.supersedesEventId ?? null,
        });
      }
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
      const rawAuditMeta = (e.payload as { _auditMeta?: EventAuditMeta })._auditMeta;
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

      const entityTargetType = targetTypeByKind[e.kind];
      if (entityTargetType) {
        const entityKey = `${entityTargetType}:${key}`;
        const recordObj = value as Record<string, unknown>;
        if (entityTargetType === "product") {
          productNamesById.set(key, {
            name: typeof recordObj.name === "string" ? recordObj.name : undefined,
            category: typeof recordObj.category === "string" ? recordObj.category : undefined,
          });
        }
        latestEntitySnapshotByKey.set(entityKey, { eventId: e.id, value: recordObj });

        const existingDeletion = deletionLogsByKey.get(entityKey);
        const superseded = e.supersedesEventId ? eventById.get(e.supersedesEventId) : undefined;
        const isRestoringDeleted =
          rawAuditMeta?.action === "UNDO_RESTORE" ||
          superseded?.kind === "record_removed" ||
          existingDeletion?.status === "DELETED";

        if (isRestoringDeleted && existingDeletion) {
          const restoredAt = rawAuditMeta?.occurredAt || e.recordedAt || e.occurredAt || existingDeletion.deletedAt;
          const restoreReason = rawAuditMeta?.reason || "Dipulihkan setelah tutup periode (Undo)";
          const closedPeriodId = rawAuditMeta?.closedPeriodId ?? existingDeletion.closedPeriodId ?? null;
          deletionLogsByKey.set(entityKey, {
            ...existingDeletion,
            status: "RESTORED",
            restoredAt,
            reason: restoreReason,
            closedPeriodId,
            latestEventId: e.id,
            entrySnapshotJson: JSON.stringify(recordObj),
          });
          periodAuditLogs.push({
            id: `audit:${e.id}`,
            action: "UNDO_RESTORE",
            occurredAt: restoredAt,
            targetType: entityTargetType,
            targetId: key,
            category: rawAuditMeta?.category || existingDeletion.category,
            label: rawAuditMeta?.label || existingDeletion.label,
            quantity: rawAuditMeta?.quantity ?? existingDeletion.quantity ?? null,
            amount: rawAuditMeta?.amount ?? existingDeletion.amount ?? null,
            reason: restoreReason,
            closedPeriodId,
            sourceEventId: existingDeletion.sourceEventId,
            supersedesEventId: e.supersedesEventId ?? null,
          });
        }
      }
    }
  }
  return TokoSakalaPayloadSchema.parse({
    products:[...collections.products.values()], stockMovements:[...collections.stockMovements.values()],
    purchaseRecords:[...collections.purchaseRecords.values()], salesRecords:[...collections.salesRecords.values()],
    expenses:[...collections.expenses.values()], deposits:[...collections.deposits.values()],
    ownerWithdrawals:[...collections.ownerWithdrawals.values()], otherIncomes:[...collections.otherIncomes.values()],
    closedPeriods:[...collections.closedPeriods.values()], corrections:[...collections.corrections.values()],
    deletionLogs: [...deletionLogsByKey.values()].sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt)),
    periodAuditLogs: [...periodAuditLogs].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)),
    settings,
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
    const candidateHasAuditMeta = "_auditMeta" in candidate.payload;

    if (!existingIds.has(candidate.id)) {
      if (
        !candidateHasAuditMeta &&
        latest &&
        latest.kind === candidate.kind &&
        stable(canonicalEventPayload(latest.payload)) === stable(canonicalEventPayload(candidate.payload)) &&
        latest.occurredAt === candidate.occurredAt
      ) {
        continue;
      }
      const next = latest && !(latest.kind === candidate.kind &&
        stable(canonicalEventPayload(latest.payload)) === stable(canonicalEventPayload(candidate.payload)) &&
        latest.occurredAt === candidate.occurredAt)
        ? { ...candidate, supersedesEventId: latest.id }
        : candidate;
      outgoing.push(next);
      existingIds.add(next.id);
      latestByEntity.set(key, next);
      continue;
    }

    if (latest && latest.kind === candidate.kind &&
      stable(canonicalEventPayload(latest.payload)) === stable(canonicalEventPayload(candidate.payload)) &&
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
