import { describe, expect, it } from "vitest";
import { runStoreFinancialEngine, type CatalogProduct } from "@/engine/v1/engineBridge";
import { createDefaultPayload } from "@/storage/storageAdapter";

const catalog: CatalogProduct[] = [{
  id: "mie", name: "Mie", category: "Makanan", unit: "Dus (24 pcs)",
  packSize: 24, costPerPack: 96000, sellingPricePerUnit: 7000, icon: "📦", active: true,
}];

describe("setoran breakdown after prior deposits", () => {
  it("uses the last deposit only as a reference when no new obligation exists", () => {
    const payload = {
      ...createDefaultPayload(),
      purchaseRecords: [{
        id: "purchase-1", occurredAt: "2026-11-28T08:00:00.000Z",
        productId: "mie", packs: 1, unitsPerPack: 24, totalCost: 96000, sourceMoney: "PRIBADI" as const,
      }],
      stockMovements: [
        { id: "check-1", occurredAt: "2026-11-28T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT" as const, quantity: 4, unit: "pcs" },
      ],
      deposits: [{
        id: "deposit-1", occurredAt: "2026-11-28T12:00:00.000Z",
        expectedAmount: 140000, receivedAmount: 140000, discrepancy: 0,
      }],
    };
    const summary = runStoreFinancialEngine(payload, catalog, "2026-11-29T23:59:59.999Z");
    expect(summary.runningExpectedDeposit).toBe(0);
    expect(summary.hasNewDepositDue).toBe(false);
    expect(summary.expectedDeposit).toBe(140000);
    expect(summary.lastDepositExpectedAmount).toBe(140000);
  });

  it("shows only the new cash obligation after subtracting prior expected deposits", () => {
    const payload = {
      ...createDefaultPayload(),
      purchaseRecords: [{
        id: "purchase-1", occurredAt: "2026-11-28T08:00:00.000Z",
        productId: "mie", packs: 1, unitsPerPack: 24, totalCost: 96000, sourceMoney: "PRIBADI" as const,
      }],
      stockMovements: [
        { id: "check-1", occurredAt: "2026-11-28T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT" as const, quantity: 4, unit: "pcs" },
        { id: "check-2", occurredAt: "2026-11-29T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT" as const, quantity: 2, unit: "pcs" },
      ],
      deposits: [{
        id: "deposit-1", occurredAt: "2026-11-28T12:00:00.000Z",
        expectedAmount: 140000, receivedAmount: 140000, discrepancy: 0,
      }],
    };

    const summary = runStoreFinancialEngine(payload, catalog, "2026-11-30T00:00:00.000Z");

    // Siklus 1: 24 pcs (168.000) - 4 pcs sisa (28.000) = 140.000
    // Siklus 2: sisa awal 4 pcs (28.000) - 2 pcs sisa (14.000) = 14.000; kumulatif = 154.000
    expect(summary.cumulativeExpectedDeposit).toBe(154000);
    expect(summary.previousExpectedTotal).toBe(140000);
    expect(summary.runningExpectedDeposit).toBe(14000);
    expect(summary.expectedDeposit).toBe(14000);
    expect(summary.lastDepositExpectedAmount).toBe(140000);
    expect(summary.hasNewDepositDue).toBe(true);
  });
});
