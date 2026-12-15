import { describe, expect, it } from "vitest";
import { TokoSakalaPayloadSchema } from "@/storage/types";
import { calculatePeriodSummary, runStoreFinancialEngine } from "@/engine/v1/engineBridge";

describe("cash-only period reconciliation", () => {
  it("reconciles sales after discount, other income, drawer expenses, and received cash", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      stockMovements: [
        { id: "opening-1", occurredAt: "2026-11-23T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT", quantity: 24, unit: "pcs" },
        { id: "check-2", occurredAt: "2026-11-29T10:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT", quantity: 4, unit: "pcs" },
      ],
      expenses: [
        { id: "drawer-1", occurredAt: "2026-11-29T11:00:00.000Z", description: "Gas", amount: 5000, sourceMoney: "LACI" },
        { id: "personal-1", occurredAt: "2026-11-29T12:00:00.000Z", description: "Belanja pribadi", amount: 2000, sourceMoney: "PRIBADI" },
        { id: "discount-1", occurredAt: "2026-11-29T12:30:00.000Z", description: "Diskon Minggu", amount: 5000, sourceMoney: "PRIBADI", expenseCategory: "DISKON", discountDay: "Minggu" },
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
    // expensesOperational (7.000) + manualDiscountTotal (5.000) = 12.000
    expect(summary.expensesTotal).toBe(12000);
    expect(summary.expensesLaciTotal).toBe(5000);
    // omzetBersih = 168.000 (24 pcs * 7000) + 3.000 - 7.000 - 5.000 - 0 - 28.000 (sisa 4 pcs) = 131.000
    expect(summary.expectedDeposit).toBe(131000);
    // saldoAkhirToko = 131.000 - 10.000 setoran mitra = 121.000
    expect(summary.saldoAkhirToko).toBe(121000);
    expect(summary.depositsTotal).toBe(10000);
    expect(summary.depositDiscrepancy).toBe(-121000);
    expect(summary.soldUnits).toBe(20);
    expect(summary.cashInHandPure).toBe(10000);
  });

  it("keeps inactive day after prior period close at zero cashInHandPure and zero damageUnits while preserving surplus and pure mitraCashInHand", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      purchaseRecords: [
        {
          id: "pur-1",
          productId: "snack",
          occurredAt: "2026-12-10T08:00:00.000Z",
          packs: 10,
          unitsPerPack: 24,
          totalCost: 637600,
          sourceMoney: "SETORAN",
        },
      ],
      stockMovements: [
        { id: "dmg-1", occurredAt: "2026-12-11T10:00:00.000Z", productId: "snack", type: "LOSS_DAMAGE", quantity: 4, unit: "pcs" },
        { id: "chk-1", occurredAt: "2026-12-11T18:00:00.000Z", productId: "snack", type: "CHECK_ADJUSTMENT", quantity: 36, unit: "pcs" },
      ],
      deposits: [
        {
          id: "dep-1",
          occurredAt: "2026-12-11T20:00:00.000Z",
          expectedAmount: 801000,
          receivedAmount: 880000,
          discrepancy: 79000,
        },
      ],
    });
    const catalog = [{
      id: "snack", name: "Snack", category: "Makanan" as const, unit: "Dus (24 pcs)",
      packSize: 24, costPerPack: 63760, sellingPricePerUnit: 4005, icon: "🍪",
    }];

    // Inactive day: 12 Dec
    const daySummary = calculatePeriodSummary(
      payload, catalog, "2026-12-12T00:00:00.000Z", "2026-12-12T23:59:59.999Z",
    );
    expect(daySummary.soldUnits).toBe(0);
    expect(daySummary.grossSales.min).toBe(0);
    expect(daySummary.damageUnits).toBe(0);
    expect(daySummary.damageLossRetailTotal).toBe(0);
    expect(daySummary.depositsTotal).toBe(0);
    expect(daySummary.cashInHandPure).toBe(0);
    expect(daySummary.depositDiscrepancy).toBe(0);

    // Week view including 10-12 Dec: accurately captures range totals
    const weekSummary = calculatePeriodSummary(
      payload, catalog, "2026-12-07T00:00:00.000Z", "2026-12-13T23:59:59.999Z",
    );
    expect(weekSummary.soldUnits).toBe(200);
    expect(weekSummary.grossSales.min).toBe(801000);
    expect(weekSummary.damageUnits).toBe(4);
    expect(weekSummary.damageLossRetailTotal).toBe(16020);
    expect(weekSummary.depositsTotal).toBe(880000);
    expect(weekSummary.cashInHandPure).toBe(880000);
    expect(weekSummary.purchasesTotal).toBe(637600);

    // Store engine separates pure mitraCashInHand (880.000) and depositSurplus (880.000 - 801.000 = 79.000)
    const engine = runStoreFinancialEngine(payload, catalog, "2026-12-12T23:59:59.999Z");
    expect(engine.mitraCashInHand).toBe(880000);
    expect(engine.depositSurplus).toBe(79000);
    expect(engine.cashInHand).toBe(242400); // Legacy field preserved for backwards compatibility
  });
});
