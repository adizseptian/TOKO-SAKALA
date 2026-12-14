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
      stockMovements: [
        { id: "movement-2-dus", occurredAt: "2026-11-28T08:00:00.000Z", productId: "mie", type: "IN_PURCHASE" as const, quantity: 48, unit: "pcs" },
        { id: "movement-24-pcs", occurredAt: "2026-11-28T09:00:00.000Z", productId: "mie", type: "IN_PURCHASE" as const, quantity: 24, unit: "pcs" },
        {
          id: "damage-1", occurredAt: "2026-11-28T10:00:00.000Z",
          productId: "mie", type: "LOSS_DAMAGE" as const, quantity: 1, unit: "pcs",
          notes: "Barang rusak: kemasan sobek",
        },
      ],
    };

    const summary = runStoreFinancialEngine(payload, catalog, "2026-11-28T23:59:59.999Z");
    expect(summary.stockByProduct.get("mie")?.availableUnits).toBe(71);
    expect(summary.damageLossTotal).toBe(4000);
    expect(summary.expectedDeposit).toBe(0);
    // omzetBersih = -7.000 (rusak 1 pcs) - 497.000 (sisa 71 pcs) = -504.000
    expect(summary.omzetBersih.min).toBe(-504000);
    expect(summary.labaSetelahModal?.min).toBe(-504000);
    expect(summary.labaSetelahModalDanRusak?.min).toBe(-508000);
  });

  it("counts legacy IN_PURCHASE movements without inventing a modal", () => {
    const payload = {
      ...createDefaultPayload(),
      stockMovements: [
        { id: "in-2-dus", occurredAt: "2026-11-28T08:00:00.000Z", productId: "mie", type: "IN_PURCHASE" as const, quantity: 48, unit: "pcs" },
        { id: "in-24-pcs", occurredAt: "2026-11-28T09:00:00.000Z", productId: "mie", type: "IN_PURCHASE" as const, quantity: 24, unit: "pcs" },
        { id: "damage-1", occurredAt: "2026-11-28T10:00:00.000Z", productId: "mie", type: "LOSS_DAMAGE" as const, quantity: 1, unit: "pcs" },
      ],
    };

    const summary = runStoreFinancialEngine(payload, catalog, "2026-11-28T23:59:59.999Z");
    const stock = summary.stockByProduct.get("mie");
    expect(stock?.availableUnits).toBe(71);
    expect(summary.engineOutput.products.find(product => product.productId === "mie")?.unknownCostUnits).toBe(71);
    expect(summary.damageLossTotal).toBe(0);
    expect(summary.certainty).toBe("BELUM_DIKETAHUI");
  });

  it("does not reclassify older unknown-modal stock when a later priced purchase arrives", () => {
    const unknownModalCatalog: CatalogProduct[] = [{
      ...catalog[0], costPerPack: null,
    }];
    const payload = {
      ...createDefaultPayload(),
      stockMovements: [
        { id: "opening-24", occurredAt: "2026-11-27T08:00:00.000Z", productId: "mie", type: "CHECK_ADJUSTMENT" as const, quantity: 24, unit: "pcs" },
        { id: "in-priced-24", occurredAt: "2026-11-28T08:00:00.000Z", productId: "mie", type: "IN_PURCHASE" as const, quantity: 24, unit: "pcs" },
      ],
      purchaseRecords: [{
        id: "purchase-priced-24", occurredAt: "2026-11-28T08:00:00.000Z",
        productId: "mie", packs: 1, unitsPerPack: 24, totalCost: 96000, sourceMoney: "PRIBADI" as const,
      }],
    };

    const summary = runStoreFinancialEngine(payload, unknownModalCatalog, "2026-11-28T23:59:59.999Z");
    const stock = summary.engineOutput.products.find(product => product.productId === "mie");
    expect(stock?.availableUnits).toBe(48);
    expect(stock?.knownCostUnits).toBe(24);
    expect(stock?.unknownCostUnits).toBe(24);
    expect(stock?.knownInventoryValue).toBe(96000);
  });
});
