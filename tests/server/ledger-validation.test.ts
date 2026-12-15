import { describe, expect, it } from "vitest";
import { validateStockHardConstraints, type StockLedgerRow } from "../../apps/server/src/ledgerValidation";
import type { EventInput } from "../../apps/server/src/contracts";

describe("validateStockHardConstraints projection for entity revisions", () => {
  it("replaces superseded purchase, IN_PURCHASE, and sale rows without double-counting or false insufficient-stock rejection", () => {
    const existingRows: StockLedgerRow[] = [
      {
        id: "evt-pur-1",
        seq: 1,
        kind: "purchase",
        occurred_at: "2026-12-14T08:00:00.000Z",
        payload: { id: "pur-1", productId: "mie-1", packs: 4, unitsPerPack: 24, totalCost: 560000 },
        supersedes_event_id: null,
        idempotency_key: "k-pur-1",
      },
      {
        id: "evt-in-1",
        seq: 2,
        kind: "stock_movement",
        occurred_at: "2026-12-14T08:00:00.000Z",
        payload: { id: "in-1", productId: "mie-1", type: "IN_PURCHASE", quantity: 96 },
        supersedes_event_id: null,
        idempotency_key: "k-in-1",
      },
      {
        id: "evt-chk-1",
        seq: 3,
        kind: "stock_movement",
        occurred_at: "2026-12-14T20:00:00.000Z",
        payload: { id: "chk-1", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 0 },
        supersedes_event_id: null,
        idempotency_key: "k-chk-1",
      },
      {
        id: "evt-sale-1",
        seq: 4,
        kind: "sale",
        occurred_at: "2026-12-14T20:00:00.000Z",
        payload: { id: "sale-1", productId: "mie-1", soldUnits: 96, unitSellingPrice: 7000, totalSalesValue: 672000 },
        supersedes_event_id: null,
        idempotency_key: "k-sale-1",
      },
    ];

    const incomingRevisions: EventInput[] = [
      {
        id: "evt-pur-2",
        kind: "purchase",
        occurredAt: "2026-12-14T08:00:00.000Z",
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-pur-2",
        payload: { id: "pur-1", productId: "mie-1", packs: 2, unitsPerPack: 24, totalCost: 280000 },
        supersedesEventId: "evt-pur-1",
      },
      {
        id: "evt-in-2",
        kind: "stock_movement",
        occurredAt: "2026-12-14T08:00:00.000Z",
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-in-2",
        payload: { id: "in-1", productId: "mie-1", type: "IN_PURCHASE", quantity: 48 },
        supersedesEventId: "evt-in-1",
      },
      {
        id: "evt-sale-2",
        kind: "sale",
        occurredAt: "2026-12-14T20:00:00.000Z",
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-sale-2",
        payload: { id: "sale-1", productId: "mie-1", soldUnits: 48, unitSellingPrice: 7000, totalSalesValue: 336000 },
        supersedesEventId: "evt-sale-1",
      },
    ];

    const validRes = validateStockHardConstraints(existingRows, incomingRevisions);
    expect(validRes).toEqual({ ok: true });

    // Confirm a new over-claiming sale beyond 48 pcs after revisions is still blocked
    const excessiveSale: EventInput = {
      id: "evt-sale-extra",
      kind: "sale",
      occurredAt: "2026-12-14T20:00:00.000Z",
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-sale-extra",
      payload: { id: "sale-extra", productId: "mie-1", soldUnits: 1, unitSellingPrice: 7000, totalSalesValue: 7000 },
      supersedesEventId: null,
    };
    const rejected = validateStockHardConstraints(existingRows, [...incomingRevisions, excessiveSale]);
    expect(rejected.ok).toBe(false);
  });
});
