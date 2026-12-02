import { describe, expect, it } from "vitest";
import {
  findActiveCorrectionSourceEvent,
  findActiveRelatedSaleEvent,
  type CorrectionSourceEvent,
} from "@/domain/correction-source";
import { CorrectionRecordSchema } from "@/storage/types";

const source = (overrides: Partial<CorrectionSourceEvent> = {}): CorrectionSourceEvent => ({
  id: "purchase-event-1",
  seq: 1,
  kind: "purchase",
  payload: { id: "purchase-1" },
  supersedes_event_id: null,
  ...overrides,
});

describe("correction source references", () => {
  it("returns the active source event and ignores superseded history", () => {
    const events = [
      source(),
      source({
        id: "purchase-event-2",
        seq: 2,
        payload: { id: "purchase-1", totalCost: 25000 },
        supersedes_event_id: "purchase-event-1",
      }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "PURCHASE", "purchase-1")?.id)
      .toBe("purchase-event-2");
  });

  it("resolves the correct source kind for expenses and deposits", () => {
    const events = [
      source({ id: "expense-event", kind: "expense", payload: { id: "expense-1" } }),
      source({ id: "deposit-event", kind: "deposit", payload: { id: "deposit-1" } }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "EXPENSE", "expense-1")?.id)
      .toBe("expense-event");
    expect(findActiveCorrectionSourceEvent(events, "DEPOSIT", "deposit-1")?.id)
      .toBe("deposit-event");
  });

  it("does not return a missing, mismatched, or fully superseded source", () => {
    const events = [
      source(),
      source({
        id: "record-removal",
        seq: 2,
        kind: "record_removed",
        payload: { targetType: "purchase", id: "purchase-1" },
        supersedes_event_id: "purchase-event-1",
      }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "PURCHASE", "purchase-1")).toBeNull();
    expect(findActiveCorrectionSourceEvent(events, "PURCHASE", "other-id")).toBeNull();
  });

  it("resolves stock-count corrections only to CHECK_ADJUSTMENT movements", () => {
    const events = [
      source({ id: "stock-loss", kind: "stock_movement", payload: { id: "stock-1", type: "LOSS_DAMAGE" } }),
      source({ id: "stock-check", kind: "stock_movement", payload: { id: "stock-1", type: "CHECK_ADJUSTMENT" } }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "STOCK_COUNT", "stock-1")?.id)
      .toBe("stock-check");
  });

  it("returns an active related sale event only when it exists", () => {
    const sale = source({
      id: "sale-event-1",
      seq: 4,
      kind: "sale",
      payload: { id: "sale-1" },
    });
    expect(findActiveRelatedSaleEvent([sale], "sale-1")?.id).toBe("sale-event-1");
    expect(findActiveRelatedSaleEvent([sale], "missing")).toBeNull();
  });
});

describe("correction source schema references", () => {
  it("preserves source event identity, sequence and related event links", () => {
    const correction = CorrectionRecordSchema.parse({
      id: "correction-1",
      occurredAt: "2026-12-01T10:00:00.000Z",
      targetType: "STOCK_COUNT",
      targetId: "stock-movement-1",
      sourceEventId: "stock-event-7",
      sourceSeq: 7,
      relatedSourceEventIds: ["sale-event-8"],
      reason: "Salah hitung stok",
      previousValueJson: JSON.stringify({ targetRecord: { quantity: 8 } }),
      newValueJson: JSON.stringify({ targetRecord: { quantity: 6 } }),
    });
    expect(correction.sourceEventId).toBe("stock-event-7");
    expect(correction.sourceSeq).toBe(7);
    expect(correction.relatedSourceEventIds).toEqual(["sale-event-8"]);
  });

  it("continues to accept legacy correction records without source metadata", () => {
    const correction = CorrectionRecordSchema.parse({
      id: "correction-legacy",
      occurredAt: "2026-11-01T10:00:00.000Z",
      targetType: "EXPENSE",
      targetId: "expense-1",
      reason: "Koreksi lama",
      previousValueJson: JSON.stringify({ targetRecord: { amount: 10000 } }),
      newValueJson: JSON.stringify({ targetRecord: { amount: 9000 } }),
    });
    expect(correction.sourceEventId).toBeUndefined();
    expect(correction.sourceSeq).toBeUndefined();
  });
});
