import { describe, expect, it } from "vitest";
import { TokoSakalaPayloadSchema } from "@/storage/types";
import { eventsToPayload, payloadToEvents } from "@/domain/eventMapper";

describe("Authoritative event projection", () => {
  it("round-trips the current cash-only transaction payload through the ledger mapper", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      products: [{
        id: "mie", name: "Mie", category: "Makanan", unit: "Dus (24 pcs)",
        packSize: 24, costPerPack: 96000, sellingPricePerUnit: 7000,
      }],
      purchaseRecords: [{
        id: "purchase-1", occurredAt: "2026-11-28T10:00:00.000Z",
        productId: "mie", packs: 1, unitsPerPack: 24, totalCost: 96000, sourceMoney: "SETORAN",
      }],
      expenses: [{
        id: "expense-1", occurredAt: "2026-11-28T11:00:00.000Z",
        description: "Gas", amount: 25000, sourceMoney: "LACI",
      }],
      deposits: [{
        id: "deposit-1", occurredAt: "2026-11-28T12:00:00.000Z",
        expectedAmount: 100000, receivedAmount: 100000, discrepancy: 0,
      }],
    });

    const events = payloadToEvents(payload).map((event, index) => ({ ...event, seq: index + 1 }));
    const projected = eventsToPayload(events);

    expect(projected.products).toHaveLength(1);
    expect(projected.purchaseRecords[0].totalCost).toBe(96000);
    expect(projected.expenses[0].amount).toBe(25000);
    expect(projected.deposits[0].receivedAmount).toBe(100000);
  });

  it("keeps closed-period and correction history as append-only collections", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      closedPeriods: [{
        id: "close-1",
        periodStart: "2026-11-23T00:00:00.000Z",
        periodEnd: "2026-11-29T23:59:59.999Z",
        closedAt: "2026-11-30T00:00:00.000Z",
        totalSales: 100000,
        totalExpenses: 10000,
        totalDeposits: 90000,
        finalCashBalance: 0,
        isLocked: true,
      }],
      corrections: [{
        id: "correction-1", occurredAt: "2026-12-01T08:00:00.000Z",
        targetType: "EXPENSE", targetId: "expense-1", closedPeriodId: "close-1", reason: "Nominal salah",
        previousValueJson: "{\"amount\":10000}", newValueJson: "{\"amount\":12000}",
      }],
    });
    const events = payloadToEvents(payload).map((event, index) => ({ ...event, seq: index + 1 }));
    const projected = eventsToPayload(events);
    expect(projected.closedPeriods[0].isLocked).toBe(true);
    expect(projected.corrections[0].reason).toBe("Nominal salah");
  });
});
