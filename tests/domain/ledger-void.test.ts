import { describe, expect, it } from 'vitest';
import {
  cancelHistoryEntriesCleanly,
  cancelOperationalRecord,
  cancelStockCheckMovements,
  findLatestReversibleZeroStockCheck,
  getProductRemovalImpact,
  reconcileZeroStockCheckWithDamage,
  removeProductsCleanly,
  setProductsActiveState,
} from '@/domain/ledger-void';
import { runStoreFinancialEngine, type CatalogProduct } from '@/engine/v1/engineBridge';
import { createDefaultPayload } from '@/storage/storageAdapter';
import type { TokoSakalaPayload } from '@/storage/types';

function makePayloadWithProduct(): { payload: TokoSakalaPayload; catalog: CatalogProduct[] } {
  const base = createDefaultPayload();
  const product: TokoSakalaPayload['products'][number] = {
    id: 'prod-mie',
    name: 'Mie Goreng',
    category: 'Makanan',
    unit: 'Dus (24 pcs)',
    packSize: 24,
    costPerPack: 96000,
    sellingPricePerUnit: 7000,
    icon: '🍜',
    active: true,
    discountDay: null,
    discountPerUnit: null,
  };

  const payload: TokoSakalaPayload = {
    ...base,
    products: [product],
    purchaseRecords: [
      {
        id: 'pur-1',
        occurredAt: '2026-12-01T08:00:00.000Z',
        productId: 'prod-mie',
        packs: 1,
        unitsPerPack: 24,
        totalCost: 96000,
        sourceMoney: 'PRIBADI',
      },
    ],
    stockMovements: [
      {
        id: 'mov-buy-1',
        occurredAt: '2026-12-01T08:00:00.000Z',
        productId: 'prod-mie',
        type: 'IN_PURCHASE',
        quantity: 24,
        unit: 'pcs',
      },
      {
        id: 'mov-chk-1',
        occurredAt: '2026-12-02T17:00:00.000Z',
        productId: 'prod-mie',
        type: 'CHECK_ADJUSTMENT',
        quantity: 14,
        unit: 'pcs',
      },
    ],
    salesRecords: [
      {
        id: 'sale-1',
        occurredAt: '2026-12-02T17:00:00.000Z',
        productId: 'prod-mie',
        soldUnits: 10,
        unitSellingPrice: 7000,
        totalSalesValue: 70000,
        isCalculatedFromStockCheck: true,
      },
    ],
    expenses: [
      {
        id: 'exp-laci',
        occurredAt: '2026-12-02T12:00:00.000Z',
        description: 'Beli kresek',
        amount: 10000,
        sourceMoney: 'LACI',
      },
      {
        id: 'exp-pribadi',
        occurredAt: '2026-12-02T13:00:00.000Z',
        description: 'Parkir',
        amount: 5000,
        sourceMoney: 'PRIBADI',
      },
    ],
    otherIncomes: [
      {
        id: 'inc-jasa',
        occurredAt: '2026-12-02T14:00:00.000Z',
        name: 'Jasa seduh mie',
        nominal: 2000,
        quantity: 3,
        totalAmount: 6000,
      },
    ],
  };

  return {
    payload,
    catalog: [{ ...product, costPerPack: product.costPerPack ?? null, active: product.active ?? true }],
  };
}

describe('ledger-void domain helpers', () => {
  it('cancels open CHECK_ADJUSTMENT + derived sales and restores stock & expectedDeposit', () => {
    const { payload, catalog } = makePayloadWithProduct();
    const before = runStoreFinancialEngine(payload, catalog);
    expect(before.stockByProduct.get('prod-mie')?.availableUnits).toBe(14);
    // omzetBersih = 168.000 (24 pcs * 7000) + 6.000 - 15.000 - 98.000 (sisa 14 pcs) = 61.000
    expect(before.omzetBersih.min).toBe(61000);
    expect(before.saldoAkhirToko).toBe(61000);
    expect(before.expectedDeposit).toBe(61000);

    const result = cancelStockCheckMovements(payload, ['mov-chk-1']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.removedCount).toBe(1);
    expect(result.removedSaleCount).toBe(1);
    expect(result.nextPayload.stockMovements.some((m) => m.id === 'mov-chk-1')).toBe(false);
    expect(result.nextPayload.salesRecords).toHaveLength(0);

    const after = runStoreFinancialEngine(result.nextPayload, catalog);
    expect(after.stockByProduct.get('prod-mie')?.availableUnits).toBe(24);
    expect(after.expectedDeposit).toBe(0); // +6000 jasa - 10000 laci floored to 0
  });

  it('rejects cancelling CHECK_ADJUSTMENT inside closedPeriod', () => {
    const { payload } = makePayloadWithProduct();
    const withClosed: TokoSakalaPayload = {
      ...payload,
      closedPeriods: [
        {
          id: 'cp-1',
          periodStart: '2026-12-01T00:00:00.000Z',
          periodEnd: '2026-12-03T00:00:00.000Z',
          closedAt: '2026-12-03T01:00:00.000Z',
          totalSales: 70000,
          totalExpenses: 15000,
          totalDeposits: 0,
          finalCashBalance: 61000,
          isLocked: true,
        },
      ],
    };

    const result = cancelStockCheckMovements(withClosed, ['mov-chk-1']);
    expect(result.ok).toBe(false);
  });

  it('cancels open EXPENSE and OTHER_INCOME and synchronizes omzetBersih & expectedDeposit', () => {
    const { payload, catalog } = makePayloadWithProduct();

    const expRes = cancelOperationalRecord(payload, 'EXPENSE', 'exp-laci');
    expect(expRes.ok).toBe(true);
    if (!expRes.ok) return;
    const afterExp = runStoreFinancialEngine(expRes.nextPayload, catalog);
    // 168.000 + 6.000 - 5.000 (pribadi) - 98.000 (sisa) = 71.000
    expect(afterExp.omzetBersih.min).toBe(71000);
    expect(afterExp.expectedDeposit).toBe(71000);

    const incRes = cancelOperationalRecord(expRes.nextPayload, 'OTHER_INCOME', 'inc-jasa');
    expect(incRes.ok).toBe(true);
    if (!incRes.ok) return;
    const afterInc = runStoreFinancialEngine(incRes.nextPayload, catalog);
    // 168.000 - 5.000 - 98.000 = 65.000
    expect(afterInc.omzetBersih.min).toBe(65000);
    expect(afterInc.expectedDeposit).toBe(65000);
  });

  it('toggles active state and cleanly removes open products without orphaned engine issues', () => {
    const { payload } = makePayloadWithProduct();

    const archiveRes = setProductsActiveState(payload, ['prod-mie'], false);
    expect(archiveRes.ok).toBe(true);
    if (!archiveRes.ok) return;
    expect(archiveRes.nextPayload.products[0].active).toBe(false);

    const reactivateRes = setProductsActiveState(archiveRes.nextPayload, ['prod-mie'], true);
    expect(reactivateRes.ok).toBe(true);
    if (!reactivateRes.ok) return;
    expect(reactivateRes.nextPayload.products[0].active).toBe(true);

    const impact = getProductRemovalImpact(payload, 'prod-mie');
    expect(impact.purchaseCount).toBe(1);
    expect(impact.movementCount).toBe(2);
    expect(impact.saleCount).toBe(1);
    expect(impact.hasClosedPeriodHistory).toBe(false);

    const removeRes = removeProductsCleanly(payload, ['prod-mie']);
    expect(removeRes.ok).toBe(true);
    if (!removeRes.ok) return;

    expect(removeRes.nextPayload.products).toHaveLength(0);
    expect(removeRes.nextPayload.purchaseRecords).toHaveLength(0);
    expect(removeRes.nextPayload.stockMovements).toHaveLength(0);
    expect(removeRes.nextPayload.salesRecords).toHaveLength(0);

    const engineAfter = runStoreFinancialEngine(removeRes.nextPayload, []);
    expect(engineAfter.certainty).toBe('PASTI');
  });

  it('blocks permanent product removal when history lies inside a closed period', () => {
    const { payload } = makePayloadWithProduct();
    const withClosed: TokoSakalaPayload = {
      ...payload,
      closedPeriods: [
        {
          id: 'cp-1',
          periodStart: '2026-12-01T00:00:00.000Z',
          periodEnd: '2026-12-03T00:00:00.000Z',
          closedAt: '2026-12-03T01:00:00.000Z',
          totalSales: 70000,
          totalExpenses: 15000,
          totalDeposits: 0,
          finalCashBalance: 61000,
          isLocked: true,
        },
      ],
    };

    const impact = getProductRemovalImpact(withClosed, 'prod-mie');
    expect(impact.hasClosedPeriodHistory).toBe(true);

    const removeRes = removeProductsCleanly(withClosed, ['prod-mie']);
    expect(removeRes.ok).toBe(false);
  });

  it('cancels batch history entries cleanly including linked purchase IN_PURCHASE and blocks closed periods', () => {
    const { payload } = makePayloadWithProduct();
    const res = cancelHistoryEntriesCleanly(payload, [
      { id: 'pur-1', recordType: 'purchase' },
      { id: 'exp-laci', recordType: 'expense' },
    ]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.removedCount).toBe(2);
    expect(res.removedEntries.purchases).toHaveLength(1);
    expect(res.removedEntries.stockMovements.some((m) => m.id === 'mov-buy-1')).toBe(true);
    expect(res.nextPayload.purchaseRecords).toHaveLength(0);
    expect(res.nextPayload.stockMovements.some((m) => m.id === 'mov-buy-1')).toBe(false);
    expect(res.nextPayload.expenses.some((e) => e.id === 'exp-laci')).toBe(false);

    const withClosed: TokoSakalaPayload = {
      ...payload,
      closedPeriods: [
        {
          id: 'cp-1',
          periodStart: '2026-12-01T00:00:00.000Z',
          periodEnd: '2026-12-03T00:00:00.000Z',
          closedAt: '2026-12-03T01:00:00.000Z',
          totalSales: 70000,
          totalExpenses: 15000,
          totalDeposits: 0,
          finalCashBalance: 61000,
          isLocked: true,
        },
      ],
    };
    const blocked = cancelHistoryEntriesCleanly(withClosed, [{ id: 'pur-1', recordType: 'purchase' }]);
    expect(blocked.ok).toBe(false);
  });

  it('reconciles accidental Habis (0 pcs) check when 2 units were eaten by pests/damaged', () => {
    const { payload, catalog } = makePayloadWithProduct();
    const zeroCheckPayload: TokoSakalaPayload = {
      ...payload,
      expenses: [],
      otherIncomes: [],
      stockMovements: [
        {
          id: 'mov-buy-1',
          occurredAt: '2026-12-01T08:00:00.000Z',
          productId: 'prod-mie',
          type: 'IN_PURCHASE',
          quantity: 10,
          unit: 'pcs',
        },
        {
          id: 'mov-zero-1',
          occurredAt: '2026-12-02T17:00:00.000Z',
          productId: 'prod-mie',
          type: 'CHECK_ADJUSTMENT',
          quantity: 0,
          unit: 'pcs',
        },
      ],
      purchaseRecords: [
        {
          id: 'pur-1',
          occurredAt: '2026-12-01T08:00:00.000Z',
          productId: 'prod-mie',
          packs: 1,
          unitsPerPack: 10,
          totalCost: 40000,
          sourceMoney: 'PRIBADI',
        },
      ],
      salesRecords: [
        {
          id: 'sale-zero-1',
          occurredAt: '2026-12-02T17:00:00.000Z',
          productId: 'prod-mie',
          soldUnits: 10,
          unitSellingPrice: 7000,
          totalSalesValue: 70000,
          isCalculatedFromStockCheck: true,
        },
      ],
    };

    const before = runStoreFinancialEngine(zeroCheckPayload, catalog);
    expect(before.stockByProduct.get('prod-mie')?.availableUnits).toBe(0);
    expect(before.expectedDeposit).toBe(70000);

    const info = findLatestReversibleZeroStockCheck(zeroCheckPayload, catalog, 'prod-mie');
    expect(info).not.toBeNull();
    expect(info?.availableBeforeCheck).toBe(10);
    expect(info?.recordedSoldUnits).toBe(10);

    const fixRes = reconcileZeroStockCheckWithDamage(zeroCheckPayload, catalog, {
      productId: 'prod-mie',
      stockCheckMovementId: info!.movementId,
      damageQty: 2,
      reason: 'Hama / Jamur',
    });
    expect(fixRes.ok).toBe(true);
    if (!fixRes.ok) return;

    expect(fixRes.damageQty).toBe(2);
    expect(fixRes.previousSoldUnits).toBe(10);
    expect(fixRes.nextSoldUnits).toBe(8);
    expect(fixRes.salesReductionAmount).toBe(14000);

    const damageMov = fixRes.nextPayload.stockMovements.find((m) => m.type === 'LOSS_DAMAGE');
    expect(damageMov?.quantity).toBe(2);
    const recheckMov = fixRes.nextPayload.stockMovements.find((m) => m.type === 'CHECK_ADJUSTMENT');
    expect(recheckMov?.quantity).toBe(0);

    const after = runStoreFinancialEngine(fixRes.nextPayload, catalog);
    expect(after.stockByProduct.get('prod-mie')?.availableUnits).toBe(0);
    expect(after.expectedDeposit).toBe(56000); // 8 * 7000
    expect(fixRes.nextPayload.salesRecords.reduce((s, r) => s + r.soldUnits, 0)).toBe(8);

    // Closed period must block lookup and correction
    const withClosed: TokoSakalaPayload = {
      ...zeroCheckPayload,
      closedPeriods: [
        {
          id: 'cp-1',
          periodStart: '2026-12-01T00:00:00.000Z',
          periodEnd: '2026-12-03T00:00:00.000Z',
          closedAt: '2026-12-03T01:00:00.000Z',
          totalSales: 70000,
          totalExpenses: 0,
          totalDeposits: 0,
          finalCashBalance: 70000,
          isLocked: true,
        },
      ],
    };
    expect(findLatestReversibleZeroStockCheck(withClosed, catalog, 'prod-mie')).toBeNull();
    const blockedFix = reconcileZeroStockCheckWithDamage(withClosed, catalog, {
      productId: 'prod-mie',
      stockCheckMovementId: 'mov-zero-1',
      damageQty: 2,
      reason: 'Hama / Jamur',
    });
    expect(blockedFix.ok).toBe(false);
  });
});
