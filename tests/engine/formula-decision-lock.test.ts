import { describe, expect, it } from 'vitest';
import { calculate } from '@/engine/v1/calculate';
import {
  calculateCartRetailSummary,
  calculatePurchasePreview,
} from '@/engine/v1/purchase-preview';
import {
  calculateStockCheckLineValue,
  calculateStockCheckPreview,
} from '@/engine/v1/stock-check-preview';
import {
  calculatePeriodSummary,
  getProductAverageUnitCost,
  hasDayInInterval,
  runStoreFinancialEngine,
  type CatalogProduct,
} from '@/engine/v1/engineBridge';
import { computeStockIntelligenceSnapshot } from '@/domain/stock-intelligence';
import {
  CorrectionRecordSchema,
  DepositRecordSchema,
  PurchaseRecordSchema,
  StorageProductSchema,
  migrateLegacyPayload,
  type TokoSakalaPayload,
} from '@/storage/types';

function makeProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: 'prod-mie',
    name: 'Indomie Goreng',
    category: 'Makanan',
    unit: 'Dus (24 pcs)',
    packSize: 24,
    costPerPack: 72000,
    sellingPricePerUnit: 3500,
    icon: '🍜',
    active: true,
    discountDay: null,
    discountPerUnit: null,
    ...overrides,
  };
}

function makeBasePayload(overrides: Partial<TokoSakalaPayload> = {}): TokoSakalaPayload {
  return {
    ...migrateLegacyPayload(null),
    ...overrides,
  };
}

describe('FASE 1 Formula & Decision Lock — Business Invariants', () => {
  it('locks purchase pack-to-unit conversion and moving-average separation from unknown opening stock', () => {
    const preview = calculatePurchasePreview({
      packs: 2,
      unitsPerPack: 24,
      costPerPack: 72000,
      sellingPricePerUnit: 3500,
    });
    expect(preview).toEqual({
      totalUnits: 48,
      totalCost: 144000,
      unitCostRounded: 3000,
      sellingPricePerUnit: 3500,
      unitPriceDifference: 500,
    });

    const invalidPreview = calculatePurchasePreview({
      packs: 0,
      unitsPerPack: 24,
      costPerPack: 72000,
      sellingPricePerUnit: 3500,
    });
    expect(invalidPreview).toBeNull();

    const cartSummary = calculateCartRetailSummary([
      { totalUnits: 48, totalCost: 144000, sellingPricePerUnit: 3500 },
      { totalUnits: 12, totalCost: 24000, sellingPricePerUnit: 3000 },
    ]);
    expect(cartSummary).toEqual({
      totalUnits: 60,
      totalCost: 168000,
      totalRetailValue: 48 * 3500 + 12 * 3000,
      estimatedGrossMargin: 48 * 3500 + 12 * 3000 - 168000,
    });

    // Opening stock without cost must stay unknown-cost and never fake 0 modal
    const out = calculate({
      asOf: '2026-10-10T18:00:00.000Z',
      products: [{ id: 'p1', name: 'Kopi', sellingPrice: 2000, active: true }],
      events: [
        { id: 'e1', seq: 1, occurredAt: '2026-10-08T08:00:00.000Z', type: 'opening_stock', productId: 'p1', units: 10 },
        { id: 'e2', seq: 2, occurredAt: '2026-10-09T09:00:00.000Z', type: 'purchase', productId: 'p1', packs: 1, unitsPerPack: 10, totalCost: 12000, sourceMoney: 'SETORAN' },
        { id: 'e3', seq: 3, occurredAt: '2026-10-10T17:00:00.000Z', type: 'stock_check', productId: 'p1', observedUnits: 15 },
      ],
    });

    // Sold = (10 unknown + 10 known) - 15 = 5 pcs -> consumed from older unknown pool first
    expect(out.products[0].unitsSold).toBe(5);
    expect(out.products[0].unknownCostUnits).toBe(5);
    expect(out.products[0].knownCostUnits).toBe(10);
    expect(out.products[0].latestUnitCost).toBe(1200);
    expect(out.totals.certainty).toBe('BELUM_DIKETAHUI');
    expect(out.totals.profit).toBeNull();
  });

  it('locks stock-check unit separation (never adds unlike units) and line value math', () => {
    expect(calculateStockCheckLineValue(15, 3500)).toBe(52500);
    expect(() => calculateStockCheckLineValue(-1, 3500)).toThrow();

    const preview = calculateStockCheckPreview([
      { id: 1, name: 'Mie', category: 'Makanan', unit: 'pcs', remaining: 10, sellingPrice: 3500 },
      { id: 2, name: 'Gula', category: 'Makanan', unit: 'kg', remaining: 4, sellingPrice: 18000 },
      { id: 3, name: 'Kopi', category: 'Seduhan', unit: 'pcs', remaining: 6, sellingPrice: 2000 },
      { id: 4, name: 'Draft', category: 'Snack', unit: 'pcs', remaining: null, sellingPrice: 1000 },
    ]);

    expect(preview.completeItemTypes).toBe(3);
    expect(preview.incompleteRowIds).toEqual([4]);
    expect(preview.remainingByUnit).toEqual({ pcs: 16, kg: 4 });
    expect(preview.totalRetailValueOfRemainingStock).toBe(10 * 3500 + 4 * 18000 + 6 * 2000);
  });

  it('locks stock_check vs STOCK_EXCESS vs discount range vs LOSS_DAMAGE & deposit deficit carry-forward', () => {
    const product = makeProduct({
      id: 'mie',
      discountDay: 'Jumat',
      discountPerUnit: 500,
    });
    const catalog = [product];
    const payload = makeBasePayload({
      products: [{ ...product, active: product.active ?? true }],
      purchaseRecords: [
        {
          id: 'pur-1',
          occurredAt: '2026-10-08T08:00:00.000Z',
          productId: 'mie',
          packs: 1,
          unitsPerPack: 24,
          totalCost: 60000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        // Jumat check with explicit 4 discounted units sold (total sold = 24 - 14 = 10 pcs)
        {
          id: 'chk-1',
          occurredAt: '2026-10-09T18:00:00.000Z', // Friday
          productId: 'mie',
          type: 'CHECK_ADJUSTMENT',
          quantity: 14,
          unit: 'Dus (24 pcs)',
          discountSoldUnits: 4,
        },
        // 2 damaged units logged afterward -> must reduce inventory & labaSetelahModalDanRusak, NOT expectedDeposit
        {
          id: 'loss-1',
          occurredAt: '2026-10-09T19:00:00.000Z',
          productId: 'mie',
          type: 'LOSS_DAMAGE',
          quantity: 2,
          unit: 'Dus (24 pcs)',
        },
      ],
      expenses: [
        {
          id: 'exp-1',
          occurredAt: '2026-10-09T15:00:00.000Z',
          description: 'Plastik',
          amount: 5000,
          sourceMoney: 'LACI',
        },
      ],
      otherIncomes: [
        {
          id: 'inc-1',
          occurredAt: '2026-10-09T16:00:00.000Z',
          name: 'Seduh Mie',
          nominal: 2000,
          quantity: 3,
          totalAmount: 6000,
        },
      ],
      deposits: [
        // Partial deposit leaving deficit: expected before = 35000 - 2000 + 6000 - 5000 = 34000; received = 20000 -> 14000 deficit carried forward
        {
          id: 'dep-1',
          occurredAt: '2026-10-09T20:00:00.000Z',
          expectedAmount: 34000,
          receivedAmount: 20000,
          discrepancy: -14000,
        },
      ],
    });

    expect(hasDayInInterval('2026-10-08T08:00:00.000Z', '2026-10-09T18:00:00.000Z', 'Jumat')).toBe(true);

    const summary = runStoreFinancialEngine(payload, catalog, '2026-10-09T23:59:59.000Z');
    expect(summary.grossSales).toEqual({ min: 35000, max: 35000 });
    expect(summary.discountTotal).toEqual({ min: 2000, max: 2000 });
    expect(summary.untungKotor).toEqual({ min: 33000, max: 33000 });
    expect(summary.untungBersih).toEqual({ min: 34000, max: 34000 });
    expect(summary.cumulativeExpectedDeposit).toBe(34000);
    expect(summary.totalDeposits).toBe(20000);
    // Deficit carries forward!
    expect(summary.runningExpectedDeposit).toBe(14000);
    expect(summary.depositDiscrepancy).toBe(-14000);
    expect(summary.damageLossTotal).toBe(5000); // 2 pcs * 2500 cost
    expect(summary.labaSetelahModalDanRusak?.min).toBe(34000 - 25000 - 5000);
    expect(getProductAverageUnitCost('mie', payload, catalog)).toBe(2500);

    const period = calculatePeriodSummary(payload, catalog, '2026-10-09T00:00:00.000Z', '2026-10-09T23:59:59.000Z');
    expect(period.grossSales.min).toBe(35000);
    expect(period.depositsTotal).toBe(20000);
  });

  it('locks Zod schemas rejecting negative Rupiah, zero packs, or unpaired correction source references', () => {
    expect(
      StorageProductSchema.safeParse({
        id: 'p1',
        name: 'Aqua',
        category: 'Minuman',
        unit: 'Dus',
        packSize: 0,
        sellingPricePerUnit: 3000,
      }).success,
    ).toBe(false);

    expect(
      PurchaseRecordSchema.safeParse({
        id: 'pur-bad',
        occurredAt: '2026-10-10T10:00:00.000Z',
        productId: 'p1',
        packs: 1,
        unitsPerPack: 12,
        totalCost: -500,
      }).success,
    ).toBe(false);

    expect(
      DepositRecordSchema.safeParse({
        id: 'dep-bad',
        occurredAt: '2026-10-10T10:00:00.000Z',
        expectedAmount: 10000,
        receivedAmount: -1,
        discrepancy: -10001,
      }).success,
    ).toBe(false);

    expect(
      CorrectionRecordSchema.safeParse({
        id: 'cor-bad',
        occurredAt: '2026-10-10T10:00:00.000Z',
        targetType: 'EXPENSE',
        targetId: 'exp-1',
        sourceEventId: 'ev-1', // missing sourceSeq pair
        reason: 'Salah ketik angka',
        previousValueJson: '{}',
        newValueJson: '{}',
      }).success,
    ).toBe(false);
  });

  it('computes point-in-time Live Stock Intelligence snapshot accurately without mutating engine output', () => {
    const prodA = makeProduct({ id: 'a', name: 'Teh Pucuk', category: 'Minuman', sellingPricePerUnit: 4000 });
    const prodB = makeProduct({ id: 'b', name: 'Chitato', category: 'Snack', sellingPricePerUnit: 2500 });
    const prodC = makeProduct({ id: 'c', name: 'Kopi Sachet', category: 'Seduhan', sellingPricePerUnit: 2000 });
    const catalog = [prodA, prodB, prodC];

    const payload = makeBasePayload({
      products: catalog.map((p) => ({ ...p, active: p.active ?? true })),
      purchaseRecords: [
        {
          id: 'pur-a1',
          occurredAt: '2026-10-08T08:00:00.000Z',
          productId: 'a',
          packs: 1,
          unitsPerPack: 24,
          totalCost: 60000,
          sourceMoney: 'SETORAN',
        },
        {
          id: 'pur-a2',
          occurredAt: '2026-10-10T09:30:00.000Z',
          productId: 'a',
          packs: 1,
          unitsPerPack: 24,
          totalCost: 60000,
          sourceMoney: 'SETORAN',
        },
        {
          id: 'pur-b1',
          occurredAt: '2026-10-08T08:00:00.000Z',
          productId: 'b',
          packs: 1,
          unitsPerPack: 20,
          totalCost: 30000,
          sourceMoney: 'SETORAN',
        },
        {
          id: 'pur-c1',
          occurredAt: '2026-10-08T08:00:00.000Z',
          productId: 'c',
          packs: 1,
          unitsPerPack: 10,
          totalCost: 12000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'chk-a1',
          occurredAt: '2026-10-09T18:00:00.000Z',
          productId: 'a',
          type: 'CHECK_ADJUSTMENT',
          quantity: 14, // 10 sold
          unit: 'Dus',
        },
        {
          id: 'chk-b1',
          occurredAt: '2026-10-09T18:00:00.000Z',
          productId: 'b',
          type: 'CHECK_ADJUSTMENT',
          quantity: 18, // 2 sold
          unit: 'Pack',
        },
        {
          id: 'chk-c1',
          occurredAt: '2026-10-09T18:00:00.000Z',
          productId: 'c',
          type: 'CHECK_ADJUSTMENT',
          quantity: 10, // 0 sold
          unit: 'Renceng',
        },
      ],
    });

    // Time travel BEFORE restock on Oct 10
    const beforeRestock = computeStockIntelligenceSnapshot(
      payload,
      catalog,
      '2026-10-09T20:00:00.000Z',
      '2026-10-09T00:00:00.000Z',
    );
    expect(beforeRestock.engineSummary.stockByProduct.get('a')?.availableUnits).toBe(14);
    expect(beforeRestock.unsoldItems.map((i) => i.productId)).toEqual(['c']);
    expect(beforeRestock.leastSoldItems.map((i) => i.productId)).toEqual(['b', 'a']);

    // Time travel AFTER restock on Oct 10
    const afterRestock = computeStockIntelligenceSnapshot(
      payload,
      catalog,
      '2026-10-10T10:00:00.000Z',
      '2026-10-10T00:00:00.000Z',
    );
    expect(afterRestock.recentRestocked).toHaveLength(1);
    expect(afterRestock.recentRestocked[0].productId).toBe('a');
    expect(afterRestock.recentRestocked[0].isRestock).toBe(true);
    expect(afterRestock.recentRestocked[0].unitsAdded).toBe(24);
    expect(afterRestock.engineSummary.stockByProduct.get('a')?.availableUnits).toBe(38);
  });
});
