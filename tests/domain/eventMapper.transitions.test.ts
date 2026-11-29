import { describe, expect, it } from "vitest";
import { TokoSakalaPayloadSchema } from "@/storage/types";
import { eventsToPayload, payloadToEvents, prepareEventsForAppend } from "@/domain/eventMapper";

const at = "2026-11-28T10:00:00.000Z";
const product = {
  id: "mie-aceh", name: "Mie Aceh", category: "Makanan" as const,
  unit: "Dus (24 pcs)", packSize: 24, costPerPack: 96000,
  sellingPricePerUnit: 7000, icon: "📦", active: true,
};

function withSeq(events: ReturnType<typeof payloadToEvents>, start = 1) {
  return events.map((event, index) => ({ ...event, seq: start + index }));
}

describe("append-only event identity transitions", () => {
  it("records restoring a previously used product value as a new event", () => {
    const original = TokoSakalaPayloadSchema.parse({ products: [product] });
    const changed = TokoSakalaPayloadSchema.parse({
      ...original,
      products: [{ ...product, sellingPricePerUnit: 8000 }],
    });

    const first = withSeq(payloadToEvents(original));
    const changedEvents = payloadToEvents(changed, original);
    const changedOut = prepareEventsForAppend(changedEvents, first);
    expect(changedOut.some(event => event.kind === "product_upsert")).toBe(true);
    expect(changedOut.find(event => event.kind === "product_upsert")?.supersedesEventId)
      .toBe(first.find(event => event.kind === "product_upsert")?.id);

    const second = [...first, ...withSeq(changedOut, first.length + 1)];
    const restoreEvents = payloadToEvents(original, changed);
    const restoreOut = prepareEventsForAppend(restoreEvents, second);
    const restoredProduct = restoreOut.find(event => event.kind === "product_upsert");

    expect(restoredProduct).toBeDefined();
    expect(restoredProduct?.id).not.toBe(first.find(event => event.kind === "product_upsert")?.id);
    expect(restoredProduct?.supersedesEventId).toBe(changedOut.find(event => event.kind === "product_upsert")?.id);

    const finalEvents = [...second, ...withSeq(restoreOut, second.length + 1)];
    expect(eventsToPayload(finalEvents).products[0].sellingPricePerUnit).toBe(7000);
    expect(prepareEventsForAppend(restoreEvents, finalEvents)).toHaveLength(0);
  });

  it("restores a removed record without reusing its historical event ID", () => {
    const original = TokoSakalaPayloadSchema.parse({
      purchaseRecords: [{
        id: "purchase-1", occurredAt: at, productId: "mie-aceh",
        packs: 1, unitsPerPack: 24, totalCost: 96000, sourceMoney: "SETORAN",
      }],
    });
    const removed = TokoSakalaPayloadSchema.parse({ ...original, purchaseRecords: [] });
    const first = withSeq(payloadToEvents(original));
    const removalOut = prepareEventsForAppend(payloadToEvents(removed, original), first);
    const second = [...first, ...withSeq(removalOut, first.length + 1)];

    const restoreOut = prepareEventsForAppend(payloadToEvents(original, removed), second);
    const restoredPurchase = restoreOut.find(event => event.kind === "purchase");
    expect(restoredPurchase).toBeDefined();
    expect(restoredPurchase?.id).not.toBe(first.find(event => event.kind === "purchase")?.id);
    expect(restoredPurchase?.supersedesEventId).toBe(removalOut.find(event => event.kind === "record_removed")?.id);

    const finalEvents = [...second, ...withSeq(restoreOut, second.length + 1)];
    expect(eventsToPayload(finalEvents).purchaseRecords).toHaveLength(1);
    expect(eventsToPayload(finalEvents).purchaseRecords[0].id).toBe("purchase-1");
  });

  it("rejects removal of a closed-period snapshot", () => {
    const closed = TokoSakalaPayloadSchema.parse({
      closedPeriods: [{
        id: "close-immutable", periodStart: "2026-11-23T00:00:00.000Z",
        periodEnd: "2026-11-29T23:59:59.999Z", closedAt: "2026-11-30T00:00:00.000Z",
        totalSales: 100000, totalExpenses: 10000, totalDeposits: 90000,
        finalCashBalance: 0, isLocked: true,
      }],
    });
    const opened = TokoSakalaPayloadSchema.parse({ ...closed, closedPeriods: [] });
    expect(() => payloadToEvents(opened, closed)).toThrow("CLOSED_PERIOD_IMMUTABLE");
  });

  it("rejects overlapping closed-period snapshots", () => {
    const overlapping = TokoSakalaPayloadSchema.parse({
      closedPeriods: [
        {
          id: "close-a", periodStart: "2026-11-23T00:00:00.000Z",
          periodEnd: "2026-11-29T23:59:59.999Z", closedAt: "2026-11-30T00:00:00.000Z",
          totalSales: 100000, totalExpenses: 10000, totalDeposits: 90000,
          finalCashBalance: 0, isLocked: true,
        },
        {
          id: "close-b", periodStart: "2026-11-29T00:00:00.000Z",
          periodEnd: "2026-12-06T23:59:59.999Z", closedAt: "2026-12-07T00:00:00.000Z",
          totalSales: 100000, totalExpenses: 10000, totalDeposits: 90000,
          finalCashBalance: 0, isLocked: true,
        },
      ],
    });
    expect(() => payloadToEvents(overlapping)).toThrow("CLOSED_PERIOD_OVERLAP");
  });

  it("rejects changes to a previously recorded correction", () => {
    const original = TokoSakalaPayloadSchema.parse({
      corrections: [{
        id: "correction-immutable", occurredAt: "2026-11-30T08:00:00.000Z",
        targetType: "EXPENSE", targetId: "expense-1", closedPeriodId: "closed-period-1", reason: "Nominal salah",
        previousValueJson: JSON.stringify({ amount: 10000 }), newValueJson: JSON.stringify({ amount: 12000 }),
      }],
    });
    const changed = TokoSakalaPayloadSchema.parse({
      ...original,
      corrections: [{ ...original.corrections[0], reason: "Alasan diubah" }],
    });
    expect(() => payloadToEvents(changed, original)).toThrow("CORRECTION_HISTORY_IMMUTABLE");
  });

  it("does not append an event when the exact candidate is already current", () => {
    const payload = TokoSakalaPayloadSchema.parse({ products: [product] });
    const remote = withSeq(payloadToEvents(payload));
    expect(prepareEventsForAppend(payloadToEvents(payload), remote)).toHaveLength(0);
  });
});
