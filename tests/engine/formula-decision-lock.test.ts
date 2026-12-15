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
    expect(out.totals.depositCertainty).toBe('PASTI');
    expect(out.totals.profit).toBeNull();
  });

  it('keeps depositCertainty PASTI when modal is unknown while still flagging sales, price, discount, or stock issues', () => {
    const prodUnknownCost = makeProduct({
      id: 'kopi-unknown',
      name: 'Kopi Sachet',
      costPerPack: null,
      sellingPricePerUnit: 2000,
    });
    const prodKnownCost = makeProduct({
      id: 'kopi-known',
      name: 'Kopi Sachet',
      costPerPack: 12000,
      sellingPricePerUnit: 2000,
    });

    const basePayload = makeBasePayload({
      products: [{ ...prodUnknownCost, active: true }],
      stockMovements: [
        {
          id: 'open-1',
          occurredAt: '2026-10-08T08:00:00.000Z',
          productId: 'kopi-unknown',
          type: 'CHECK_ADJUSTMENT',
          quantity: 10,
          unit: 'Renceng',
        },
        {
          id: 'chk-1',
          occurredAt: '2026-10-09T18:00:00.000Z',
          productId: 'kopi-unknown',
          type: 'CHECK_ADJUSTMENT',
          quantity: 4, // 6 sold -> 12.000
          unit: 'Renceng',
        },
        {
          id: 'loss-unknown-1',
          occurredAt: '2026-10-09T19:00:00.000Z',
          productId: 'kopi-unknown',
          type: 'LOSS_DAMAGE',
          quantity: 1,
          unit: 'Renceng',
        },
      ],
    });

    const summaryUnknown = runStoreFinancialEngine(basePayload, [prodUnknownCost], '2026-10-09T23:59:59.000Z');
    const summaryKnown = runStoreFinancialEngine(
      {
        ...basePayload,
        products: [{ ...prodKnownCost, active: true }],
        stockMovements: basePayload.stockMovements.map((m) => ({ ...m, productId: 'kopi-known' })),
        purchaseRecords: [
          {
            id: 'pur-known',
            occurredAt: '2026-10-08T07:00:00.000Z',
            productId: 'kopi-known',
            packs: 1,
            unitsPerPack: 10,
            totalCost: 12000,
            sourceMoney: 'SETORAN',
          },
        ],
      },
      [prodKnownCost],
      '2026-10-09T23:59:59.000Z',
    );

    // Overall financial certainty reflects missing modal/profit, while employee deposit remains exact & PASTI
    expect(summaryUnknown.certainty).toBe('BELUM_DIKETAHUI');
    expect(summaryUnknown.reviewReason).toBe('Modal belum diketahui');
    expect(summaryUnknown.netProfit).toBeNull();
    expect(summaryUnknown.depositCertainty).toBe('PASTI');
    expect(summaryUnknown.depositReviewReason).toBeNull();
    // 20.000 potensi stok - 2.000 rusak - 6.000 sisa (3 pcs) = 12.000
    expect(summaryUnknown.omzetBersih.min).toBe(12000);
    expect(summaryUnknown.cumulativeExpectedDeposit).toBe(12000);
    expect(summaryUnknown.remainingDeposit).toBe(12000);
    expect(summaryUnknown.cumulativeExpectedDeposit).toBe(summaryKnown.cumulativeExpectedDeposit);

    // Unchecked product still flags depositCertainty
    const uncheckedSummary = runStoreFinancialEngine(
      basePayload,
      [prodUnknownCost, makeProduct({ id: 'extra-unchecked', name: 'Teh Celup' })],
      '2026-10-09T23:59:59.000Z',
    );
    expect(uncheckedSummary.depositCertainty).toBe('PERLU_DIPERIKSA');
    expect(uncheckedSummary.depositReviewReason).toBe('Cek sisa belum lengkap');

    // Consolidated DISKON expense keeps depositCertainty PASTI without blocking stock checks
    const prodDiscount = makeProduct({
      id: 'mie-disc',
      name: 'Mie Jumat',
      costPerPack: null,
      discountDay: 'Jumat',
      discountPerUnit: 500,
      sellingPricePerUnit: 3500,
    });
    const discountSummary = runStoreFinancialEngine(
      makeBasePayload({
        products: [{ ...prodDiscount, active: true }],
        stockMovements: [
          {
            id: 'd-open',
            occurredAt: '2026-10-08T08:00:00.000Z',
            productId: 'mie-disc',
            type: 'CHECK_ADJUSTMENT',
            quantity: 10,
            unit: 'Dus',
          },
          {
            id: 'd-fri',
            occurredAt: '2026-10-09T18:00:00.000Z',
            productId: 'mie-disc',
            type: 'CHECK_ADJUSTMENT',
            quantity: 6,
            unit: 'Dus',
          },
        ],
        expenses: [
          {
            id: 'exp-disc-fri',
            occurredAt: '2026-10-09T18:05:00.000Z',
            description: 'Diskon Mie Jumat',
            amount: 1000,
            sourceMoney: 'LACI',
            expenseCategory: 'DISKON',
            discountDay: 'Jumat',
          },
        ],
      }),
      [prodDiscount],
      '2026-10-09T23:59:59.000Z',
    );
    expect(discountSummary.depositCertainty).toBe('PASTI');
    expect(discountSummary.hasDiscountReview).toBe(false);
    expect(discountSummary.discountTotal).toEqual({ min: 1000, max: 1000 });

    // STOCK_EXCESS still flags depositCertainty
    const excessSummary = runStoreFinancialEngine(
      {
        ...basePayload,
        stockMovements: [
          ...basePayload.stockMovements,
          {
            id: 'chk-excess',
            occurredAt: '2026-10-09T20:00:00.000Z',
            productId: 'kopi-unknown',
            type: 'CHECK_ADJUSTMENT',
            quantity: 99,
            unit: 'Renceng',
          },
        ],
      },
      [prodUnknownCost],
      '2026-10-09T23:59:59.000Z',
    );
    expect(excessSummary.depositCertainty).toBe('PERLU_DIPERIKSA');
    expect(excessSummary.depositReviewReason).toBe('Sisa melebihi catatan');

    // MIXED_SELLING_PRICE still flags depositCertainty
    const mixedPriceOut = calculate({
      asOf: '2026-10-10T18:00:00.000Z',
      products: [{ id: 'p-mix', name: 'Snack', sellingPrice: 2000, active: true }],
      events: [
        { id: 'e1', seq: 1, occurredAt: '2026-10-08T08:00:00.000Z', type: 'opening_stock', productId: 'p-mix', units: 10 },
        { id: 'e2', seq: 2, occurredAt: '2026-10-09T10:00:00.000Z', type: 'price_change', productId: 'p-mix', sellingPrice: 2500 },
        { id: 'e3', seq: 3, occurredAt: '2026-10-09T18:00:00.000Z', type: 'stock_check', productId: 'p-mix', observedUnits: 5 },
      ],
    });
    expect(mixedPriceOut.totals.depositCertainty).toBe('PERLU_DIPERIKSA');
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
        // Check stock (total sold = 24 - 14 = 10 pcs)
        {
          id: 'chk-1',
          occurredAt: '2026-10-09T18:00:00.000Z', // Friday
          productId: 'mie',
          type: 'CHECK_ADJUSTMENT',
          quantity: 14,
          unit: 'Dus (24 pcs)',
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
        {
          id: 'exp-disc',
          occurredAt: '2026-10-09T18:05:00.000Z',
          description: 'Diskon Jumat',
          amount: 2000,
          sourceMoney: 'LACI',
          expenseCategory: 'DISKON',
          discountDay: 'Jumat',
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
    // omzetBersih = 84.000 (potensi stok 24 pcs * 3.500) + 6.000 - 5.000 - 2.000 - 7.000 (rusak) - 42.000 (sisa 12 pcs) = 34.000
    expect(summary.omzetBersih).toEqual({ min: 34000, max: 34000 });
    expect(summary.untungBersih).toEqual({ min: 34000, max: 34000 });
    // saldoAkhirToko = omzetBersih (34.000) - totalDeposits (20.000) = 14.000
    expect(summary.saldoAkhirToko).toBe(14000);
    expect(summary.cumulativeExpectedDeposit).toBe(34000);
    expect(summary.totalDeposits).toBe(20000);
    // Selisih tidak terbawa ke siklus berikutnya
    expect(summary.runningExpectedDeposit).toBe(0);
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

  it('values damaged goods at selling price even when optional modal is empty and reconciles DISKON expenses cleanly', () => {
    const miePromo = makeProduct({
      id: 'mie-promo',
      name: 'Indomie Goreng Promo',
      costPerPack: null,
      sellingPricePerUnit: 4000,
      discountDay: 'Jumat',
      discountPerUnit: 500,
    });
    const catalog = [miePromo];

    // Thursday stock-in without modal (IN_PURCHASE without PurchaseRecord) -> first check on Sunday
    const baseThursdayToSunday = makeBasePayload({
      products: [{ ...miePromo, active: true }],
      stockMovements: [
        {
          id: 'in-thu',
          occurredAt: '2026-10-08T08:00:00.000Z', // Thursday
          productId: 'mie-promo',
          type: 'IN_PURCHASE',
          quantity: 24,
          unit: 'pcs',
        },
        {
          id: 'chk-sun',
          occurredAt: '2026-10-11T17:00:00.000Z', // Sunday
          productId: 'mie-promo',
          type: 'CHECK_ADJUSTMENT',
          quantity: 14, // 10 pcs sold between Thu..Sun
          unit: 'pcs',
        },
        {
          id: 'dmg-sun',
          occurredAt: '2026-10-11T18:00:00.000Z',
          productId: 'mie-promo',
          type: 'LOSS_DAMAGE',
          quantity: 4,
          unit: 'pcs',
        },
      ],
    });

    const baseSummary = runStoreFinancialEngine(
      baseThursdayToSunday,
      catalog,
      '2026-10-11T23:59:59.000Z',
    );
    expect(baseSummary.depositCertainty).toBe('PASTI');
    expect(baseSummary.hasDiscountReview).toBe(false);
    // Even without modal, damaged goods are valued at 4 * 4000 = 16000 retail while modal loss stays 0
    expect(baseSummary.damageUnits).toBe(4);
    expect(baseSummary.damageLossRetailTotal).toBe(16000);
    expect(baseSummary.damageLossTotal).toBe(0);
    expect(baseSummary.discountTotal).toEqual({ min: 0, max: 0 });

    // Recording a Rp 3.000 DISKON expense resolves discount exact and keeps deposit PASTI despite null modal
    const confirmedPayload: TokoSakalaPayload = {
      ...baseThursdayToSunday,
      expenses: [
        {
          id: 'exp-disc-sun',
          occurredAt: '2026-10-11T18:05:00.000Z',
          description: 'Diskon Promo',
          amount: 3000,
          sourceMoney: 'LACI',
          expenseCategory: 'DISKON',
          discountDay: 'Jumat',
        },
      ],
      deposits: [
        {
          id: 'dep-surplus',
          occurredAt: '2026-10-11T20:00:00.000Z',
          expectedAmount: 37000,
          receivedAmount: 50000,
          discrepancy: 13000,
        },
      ],
    };

    const confirmedSummary = runStoreFinancialEngine(
      confirmedPayload,
      catalog,
      '2026-10-11T23:59:59.000Z',
    );
    expect(confirmedSummary.depositCertainty).toBe('PASTI');
    expect(confirmedSummary.grossSales).toEqual({ min: 40000, max: 40000 });
    expect(confirmedSummary.discountTotal).toEqual({ min: 3000, max: 3000 });
    // omzetBersih = 96.000 (potensi stok 24 pcs * 4.000) - 3.000 - 16.000 - 40.000 (sisa 10 pcs) = 37.000; saldoAkhirToko = 37.000 - 50.000 = -13.000
    expect(confirmedSummary.omzetBersih).toEqual({ min: 37000, max: 37000 });
    expect(confirmedSummary.untungBersih).toEqual({ min: 37000, max: 37000 });
    expect(confirmedSummary.saldoAkhirToko).toBe(-13000);
    expect(confirmedSummary.cumulativeExpectedDeposit).toBe(37000);
    expect(confirmedSummary.depositSurplus).toBe(13000);
    expect(confirmedSummary.netAfterOpsAndDamage).toBe(37000);
    expect(confirmedSummary.netProfit).toBeNull(); // optional modal unknown
  });
});
