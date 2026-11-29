import { describe, expect, it } from "vitest";
import { runStoreFinancialEngine, type CatalogProduct } from "@/engine/v1/engineBridge";
import { createDefaultPayload } from "@/storage/storageAdapter";

const catalog: CatalogProduct[] = [{
  id: "mie", name: "Mie", category: "Makanan", unit: "Dus (24 pcs)",
  packSize: 24, costPerPack: 96000, sellingPricePerUnit: 7000, icon: "📦", active: true,
}];

describe("barang rusak stock integrity", () => {
  it("allows one damaged piece when stock consists of two cartons plus 24 loose pieces", () => {
    const payload = {
      ...createDefaultPayload(),
      purchaseRecords: [
        {
          id: "purchase-2-dus", occurredAt: "2026-11-28T08:00:00.000Z",
          productId: "mie", packs: 2, unitsPerPack: 24, totalCost: 192000, sourceMoney: "PRIBADI" as const,
        },
        {
          id: "purchase-24-pcs", occurredAt: "2026-11-28T09:00:00.000Z",
          productId: "mie", packs: 24, unitsPerPack: 1, totalCost: 96000, sourceMoney: "PRIBADI" as const,
        },
      ],
      stockMovements: [{
        id: "damage-1", occurredAt: "2026-11-28T10:00:00.000Z",
        productId: "mie", type: "LOSS_DAMAGE" as const, quantity: 1, unit: "pcs",
        notes: "Barang rusak: kemasan sobek",
      }],
    };

    const summary = runStoreFinancialEngine(payload, catalog, "2026-11-28T23:59:59.999Z");
    expect(summary.stockByProduct.get("mie")?.availableUnits).toBe(71);
    expect(summary.damageLossTotal).toBe(4000);
  });
});
