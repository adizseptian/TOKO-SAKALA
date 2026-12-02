import { describe, expect, it } from "vitest";
import { TokoSakalaPayloadSchema } from "@/storage/types";
import { calculatePeriodSummary } from "@/engine/v1/engineBridge";

describe("cash-only period reconciliation", () => {
  it("reconciles sales after discount, other income, drawer expenses, and received cash", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      stockMovements: [
        { id: "opening-1", occurredAt: "2026-11-23T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT", quantity: 24, unit: "pcs" },
        { id: "check-2", occurredAt: "2026-11-29T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT", quantity: 4, unit: "pcs", discountSoldUnits: 5 },
      ],
      expenses: [
        { id: "drawer-1", occurredAt: "2026-11-29T11:00:00.000Z", description: "Gas", amount: 5000, sourceMoney: "LACI" },
        { id: "personal-1", occurredAt: "2026-11-29T12:00:00.000Z", description: "Belanja pribadi", amount: 2000, sourceMoney: "PRIBADI" },
      ],
      otherIncomes: [
        { id: "income-1", occurredAt: "2026-11-29T13:00:00.000Z", name: "Jasa seduh", nominal: 3000, quantity: 1, totalAmount: 3000 },
      ],
      deposits: [
        { id: "deposit-1", occurredAt: "2026-11-29T14:00:00.000Z", expectedAmount: 10000, receivedAmount: 10000, discrepancy: 0 },
      ],
    });
    const catalog = [{
      id: "mie", name: "Mie", category: "Makanan" as const, unit: "Dus (24 pcs)",
      packSize: 24, costPerPack: 96000, sellingPricePerUnit: 7000, icon: "📦",
      discountDay: "Minggu" as const, discountPerUnit: 1000,
    }];

    const summary = calculatePeriodSummary(
      payload, catalog, "2026-11-23T00:00:00.000Z", "2026-11-30T00:00:00.000Z",
    );

    expect(summary.grossSales.min).toBe(140000);
    expect(summary.discountTotal.max).toBe(5000);
    expect(summary.untungKotor.min).toBe(135000);
    expect(summary.otherIncomeTotal).toBe(3000);
    expect(summary.expensesTotal).toBe(7000);
    expect(summary.expensesLaciTotal).toBe(5000);
    expect(summary.expectedDeposit).toBe(133000);
    expect(summary.depositsTotal).toBe(10000);
    expect(summary.depositDiscrepancy).toBe(-123000);
  });
});
