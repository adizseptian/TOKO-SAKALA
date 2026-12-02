import { describe, expect, it } from "vitest";
import { runStoreFinancialEngine, type CatalogProduct } from "@/engine/v1/engineBridge";
import { createDefaultPayload } from "@/storage/storageAdapter";

const catalog: CatalogProduct[] = [{
  id: "mie", name: "Mie", category: "Makanan", unit: "Dus (24 pcs)",
  packSize: 24, costPerPack: 96000, sellingPricePerUnit: 7000, icon: "📦", active: true,
}];

function payloadWithFirstDeposit(receivedAmount: number) {
  return {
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
      expectedAmount: 140000, receivedAmount, discrepancy: receivedAmount - 140000,
    }],
  };
}

describe("setoran breakdown after prior deposits", () => {
  it("uses the last deposit only as a reference when all obligations are paid", () => {
    const summary = runStoreFinancialEngine(payloadWithFirstDeposit(140000), catalog, "2026-11-29T23:59:59.999Z");
    expect(summary.runningExpectedDeposit).toBe(0);
    expect(summary.hasNewDepositDue).toBe(false);
    expect(summary.expectedDeposit).toBe(140000);
    expect(summary.remainingDeposit).toBe(0);
    expect(summary.lastDepositExpectedAmount).toBe(140000);
  });

  it("carries an unpaid deposit deficit forward even when there are no new transactions", () => {
    const summary = runStoreFinancialEngine(payloadWithFirstDeposit(120000), catalog, "2026-11-29T23:59:59.999Z");
    expect(summary.runningExpectedDeposit).toBe(20000);
    expect(summary.hasNewDepositDue).toBe(true);
    expect(summary.expectedDeposit).toBe(20000);
    expect(summary.remainingDeposit).toBe(20000);
    expect(summary.depositDiscrepancy).toBe(-20000);
    expect(summary.lastDepositExpectedAmount).toBe(140000);
  });

  it("carries unpaid prior deposits forward together with new obligations", () => {
    const base = payloadWithFirstDeposit(120000);
    const payload = {
      ...base,
      stockMovements: [
        ...base.stockMovements,
        { id: "check-2", occurredAt: "2026-11-29T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT" as const, quantity: 2, unit: "pcs" },
      ],
    };
    const summary = runStoreFinancialEngine(payload, catalog, "2026-11-30T00:00:00.000Z");

    expect(summary.cumulativeExpectedDeposit).toBe(154000);
    expect(summary.previousExpectedTotal).toBe(140000);
    expect(summary.runningExpectedDeposit).toBe(34000);
    expect(summary.expectedDeposit).toBe(34000);
    expect(summary.remainingDeposit).toBe(34000);
    expect(summary.depositDiscrepancy).toBe(-34000);
    expect(summary.lastDepositExpectedAmount).toBe(140000);
    expect(summary.hasNewDepositDue).toBe(true);
  });
});
