import { createHash } from "node:crypto";
import type { EventInput } from "./contracts.js";
import type { StoredEventRow } from "./inMemoryLedger.js";

function sortObjectKeys(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sortObjectKeys);
  }
  const obj = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = sortObjectKeys(obj[key]);
  }
  return sorted;
}

export function canonicalizeJson(data: unknown): string {
  return JSON.stringify(sortObjectKeys(data));
}

export async function sha256(value: string): Promise<string> {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export async function computeCanonicalEventSha256(input: {
  kind: string;
  occurredAt: unknown;
  occurredPrecision: string;
  payload: unknown;
  supersedesEventId?: string | null;
}): Promise<string> {
  const normalizedOccurredAt =
    input.occurredAt instanceof Date
      ? input.occurredAt.toISOString()
      : typeof input.occurredAt === "string"
        ? input.occurredAt
        : null;
  return sha256(
    canonicalizeJson({
      kind: input.kind,
      occurredAt: normalizedOccurredAt,
      occurredPrecision: input.occurredPrecision,
      payload: input.payload,
      supersedesEventId: input.supersedesEventId ?? null,
    }),
  );
}

export type StockLedgerRow = Pick<
  StoredEventRow,
  "id" | "seq" | "kind" | "occurred_at" | "payload" | "supersedes_event_id" | "idempotency_key"
>;

export function validateStockHardConstraints(
  existingRows: StockLedgerRow[],
  incomingEvents: EventInput[],
): { ok: true } | { ok: false; error: "TS_INSUFFICIENT_STOCK" | "TS_INVALID_STOCK_QUANTITY"; message: string } {
  const existingKeys = new Set(existingRows.map((row) => row.idempotency_key));
  const nonDuplicateIncoming = incomingEvents.filter((ev) => !existingKeys.has(ev.idempotencyKey));
  if (nonDuplicateIncoming.length === 0) return { ok: true };

  // Project active events in sequence order (honoring record_removed & undo restores).
  const activeById = new Map<string, StockLedgerRow>();
  const removedTargetIds = new Set<string>();
  const allRows: StockLedgerRow[] = [
    ...existingRows,
    ...nonDuplicateIncoming.map((ev, idx) => ({
      id: ev.id,
      seq: (existingRows.length > 0 ? existingRows[existingRows.length - 1].seq : 0) + idx + 1,
      kind: ev.kind,
      occurred_at: ev.occurredAt,
      payload: ev.payload,
      supersedes_event_id: ev.supersedesEventId ?? null,
      idempotency_key: ev.idempotencyKey,
    })),
  ];

  // Step 1: evaluate existing rows up to the point before incoming events, then validate each incoming event incrementally.
  const removalTargetKind: Record<string, string> = {
    purchase: "purchase",
    stockMovement: "stock_movement",
    sale: "sale",
    expense: "expense",
    deposit: "deposit",
    ownerWithdrawal: "owner_withdrawal",
    otherIncome: "other_income",
    product: "product_upsert",
  };

  const applyRowToProjection = (row: StockLedgerRow) => {
    if (row.kind === "record_removed") {
      if (row.supersedes_event_id) {
        removedTargetIds.add(row.supersedes_event_id);
        activeById.delete(row.supersedes_event_id);
      }
      const targetType = String(row.payload?.targetType || "");
      const targetId = String(row.payload?.id || "");
      const targetKind = removalTargetKind[targetType];
      if (targetKind && targetId) {
        for (const [activeId, activeRow] of activeById.entries()) {
          if (activeRow.kind === targetKind && String(activeRow.payload?.id || "") === targetId) {
            removedTargetIds.add(activeId);
            activeById.delete(activeId);
          }
        }
      }
      return;
    }
    if (row.kind === "correction") {
      activeById.set(row.id, row);
      return;
    }
    if (row.supersedes_event_id) {
      const target = activeById.get(row.supersedes_event_id);
      if (!target && removedTargetIds.has(row.supersedes_event_id)) {
        removedTargetIds.delete(row.supersedes_event_id);
      } else {
        activeById.delete(row.supersedes_event_id);
      }
    }
    activeById.set(row.id, row);
  };

  for (const row of existingRows) {
    applyRowToProjection(row);
  }

  const computeProductStockState = (productId: string, upToMs: number, excludeEventId?: string) => {
    const active = Array.from(activeById.values()).filter((r) => r.id !== excludeEventId);
    const purchases = active
      .filter((r) => r.kind === "purchase" && String(r.payload.productId || "") === productId)
      .map((r) => {
        const ms = r.occurred_at ? Date.parse(r.occurred_at) : 0;
        const packs = Number(r.payload.packs || 0);
        const unitsPerPack = Number(r.payload.unitsPerPack || 1);
        return { ms, qty: Math.max(0, Math.trunc(packs * unitsPerPack)), seq: r.seq };
      })
      .filter((p) => Number.isFinite(p.ms) && p.ms <= upToMs);

    const purchasePool = new Map<string, number>();
    for (const p of purchases) {
      const k = `${p.ms}|${p.qty}`;
      purchasePool.set(k, (purchasePool.get(k) || 0) + 1);
    }

    type Mov = { ms: number; seq: number; kind: string; qty: number };
    const timeline: Mov[] = purchases.map((p) => ({ ms: p.ms, seq: p.seq, kind: "purchase", qty: p.qty }));

    for (const r of active) {
      if (r.kind !== "stock_movement" || String(r.payload.productId || "") !== productId) continue;
      const ms = r.occurred_at ? Date.parse(r.occurred_at) : NaN;
      if (!Number.isFinite(ms) || ms > upToMs) continue;
      const mType = String(r.payload.type || "");
      const qty = Math.max(0, Math.trunc(Number(r.payload.quantity || 0)));
      if (mType === "IN_PURCHASE") {
        const k = `${ms}|${qty}`;
        const matches = purchasePool.get(k) || 0;
        if (matches > 0) {
          purchasePool.set(k, matches - 1);
          continue;
        }
      }
      timeline.push({ ms, seq: r.seq, kind: mType, qty });
    }

    const timelinePriority = (kind: string): number => {
      if (kind === "purchase" || kind === "IN_PURCHASE") return 1;
      if (kind === "LOSS_DAMAGE" || kind === "LOSS_UNKNOWN") return 2;
      return 3;
    };
    timeline.sort((a, b) => a.ms - b.ms || timelinePriority(a.kind) - timelinePriority(b.kind) || a.seq - b.seq);

    let available = 0;
    let baselineSeen = false;
    let totalSoldFromStock = 0;

    for (const ev of timeline) {
      if (ev.kind === "purchase" || ev.kind === "IN_PURCHASE") {
        available += ev.qty;
        baselineSeen = true;
      } else if (ev.kind === "LOSS_DAMAGE" || ev.kind === "LOSS_UNKNOWN") {
        available = Math.max(0, available - ev.qty);
      } else if (ev.kind === "CHECK_ADJUSTMENT") {
        if (!baselineSeen && purchases.every((p) => p.ms > ev.ms)) {
          available = ev.qty;
          baselineSeen = true;
        } else if (ev.qty > available) {
          // STOCK_EXCESS: jangan menaikkan stok tersedia dari cek sisa tanpa catatan belanja/restok.
          baselineSeen = true;
        } else {
          baselineSeen = true;
          const sold = Math.max(0, available - ev.qty);
          totalSoldFromStock += sold;
          available = ev.qty;
        }
      }
    }

    const totalClaimedSales = active
      .filter((r) => r.kind === "sale" && String(r.payload.productId || "") === productId)
      .reduce((sum, r) => {
        const ms = r.occurred_at ? Date.parse(r.occurred_at) : NaN;
        if (!Number.isFinite(ms) || ms > upToMs) return sum;
        return sum + Math.max(0, Math.trunc(Number(r.payload.soldUnits || 0)));
      }, 0);

    return { available, totalSoldFromStock, totalClaimedSales };
  };

  for (let i = existingRows.length; i < allRows.length; i++) {
    const row = allRows[i];
    if (row.kind === "purchase") {
      const packs = Number(row.payload.packs);
      const unitsPerPack = Number(row.payload.unitsPerPack ?? 1);
      if (!Number.isSafeInteger(packs) || packs <= 0 || !Number.isSafeInteger(unitsPerPack) || unitsPerPack <= 0) {
        return {
          ok: false,
          error: "TS_INVALID_STOCK_QUANTITY",
          message: "Jumlah kemasan dan isi per kemasan belanja harus berupa bilangan bulat positif.",
        };
      }
    } else if (row.kind === "stock_movement") {
      const mType = String(row.payload.type || "");
      const qty = Number(row.payload.quantity);
      const productId = String(row.payload.productId || "");
      const superseded = row.supersedes_event_id ? activeById.get(row.supersedes_event_id) : undefined;
      if (!Number.isSafeInteger(qty) || qty < 0 || ((mType === "LOSS_DAMAGE" || mType === "LOSS_UNKNOWN" || mType === "IN_PURCHASE") && qty <= 0)) {
        return {
          ok: false,
          error: "TS_INVALID_STOCK_QUANTITY",
          message: "Jumlah stok keluar/masuk harus berupa bilangan bulat yang valid.",
        };
      }
      if ((mType === "LOSS_DAMAGE" || mType === "LOSS_UNKNOWN") && productId) {
        const upToMs = row.occurred_at ? Date.parse(row.occurred_at) : Number.MAX_SAFE_INTEGER;
        const { available } = computeProductStockState(productId, upToMs, superseded?.id);
        if (qty > available) {
          return {
            ok: false,
            error: "TS_INSUFFICIENT_STOCK",
            message: `Transaksi stok keluar (${qty} pcs) ditolak karena melebihi stok tersedia (${available} pcs).`,
          };
        }
      }
    } else if (row.kind === "sale") {
      const soldUnits = Number(row.payload.soldUnits);
      const productId = String(row.payload.productId || "");
      const superseded = row.supersedes_event_id ? activeById.get(row.supersedes_event_id) : undefined;
      const isRestore = Boolean(row.supersedes_event_id && !superseded && removedTargetIds.has(row.supersedes_event_id));
      if (!Number.isSafeInteger(soldUnits) || soldUnits < 0) {
        return {
          ok: false,
          error: "TS_INVALID_STOCK_QUANTITY",
          message: "Jumlah unit penjualan harus bilangan bulat non-negatif.",
        };
      }
      if (!isRestore && soldUnits > 0 && productId) {
        const upToMs = row.occurred_at ? Date.parse(row.occurred_at) : Number.MAX_SAFE_INTEGER;
        const { totalSoldFromStock, totalClaimedSales } = computeProductStockState(productId, upToMs, superseded?.id);
        if (totalClaimedSales + soldUnits > totalSoldFromStock) {
          return {
            ok: false,
            error: "TS_INSUFFICIENT_STOCK",
            message: `Penjualan tercatat (${soldUnits} pcs) ditolak karena melebihi mutasi stok terjual riil (${Math.max(0, totalSoldFromStock - totalClaimedSales)} pcs tersisa).`,
          };
        }
      }
    }
    applyRowToProjection(row);
  }

  return { ok: true };
}
