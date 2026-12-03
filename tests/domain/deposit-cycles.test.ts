import { describe, expect, it } from 'vitest';
import { buildDepositCycles, getDepositReadinessStatus } from '@/domain/deposit-cycles';
import { runStoreFinancialEngine, type CatalogProduct } from '@/engine/v1/engineBridge';
import { createDefaultPayload } from '@/storage/storageAdapter';

describe('buildDepositCycles (multi-cycle belanja, setoran, refill, barang baru)', () => {
  const catalog: CatalogProduct[] = [
    {
      id: 'mie',
      name: 'Mie Goreng',
      category: 'Makanan',
      unit: 'Dus (24 pcs)',
      packSize: 24,
      costPerPack: 96000,
      sellingPricePerUnit: 7000,
      icon: '🍜',
    },
    {
      id: 'tea',
      name: 'Tea Jus',
      category: 'Seduhan',
      unit: 'Renceng (10 pcs)',
      packSize: 10,
      costPerPack: 8000,
      sellingPricePerUnit: 1500,
      icon: '🧋',
    },
  ];

  it('memisahkan siklus #1, refill + barang baru di siklus #2, serta membawa sisa stok dan selisih setoran', () => {
    const base = createDefaultPayload();
    const payload = {
      ...base,
      purchaseRecords: [
        {
          id: 'p-1',
          occurredAt: '2026-12-01T08:00:00.000Z',
          productId: 'mie',
          packs: 2,
          unitsPerPack: 24,
          totalCost: 192000,
          sourceMoney: 'PRIBADI' as const,
        },
        {
          id: 'p-2',
          occurredAt: '2026-12-03T09:00:00.000Z',
          productId: 'mie',
          packs: 1,
          unitsPerPack: 24,
          totalCost: 96000,
          sourceMoney: 'SETORAN' as const,
        },
        {
          id: 'p-3',
          occurredAt: '2026-12-03T09:05:00.000Z',
          productId: 'tea',
          packs: 2,
          unitsPerPack: 10,
          totalCost: 16000,
          sourceMoney: 'SETORAN' as const,
        },
      ],
      stockMovements: [
        {
          id: 'm-1',
          occurredAt: '2026-12-01T08:00:00.000Z',
          productId: 'mie',
          type: 'IN_PURCHASE' as const,
          quantity: 48,
          unit: 'pcs',
        },
        {
          id: 'm-2',
          occurredAt: '2026-12-02T17:00:00.000Z',
          productId: 'mie',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 10,
          unit: 'pcs',
        },
        {
          id: 'm-3',
          occurredAt: '2026-12-03T09:00:00.000Z',
          productId: 'mie',
          type: 'IN_PURCHASE' as const,
          quantity: 24,
          unit: 'pcs',
        },
        {
          id: 'm-4',
          occurredAt: '2026-12-03T09:05:00.000Z',
          productId: 'tea',
          type: 'IN_PURCHASE' as const,
          quantity: 20,
          unit: 'pcs',
        },
        {
          id: 'm-5',
          occurredAt: '2026-12-03T18:00:00.000Z',
          productId: 'mie',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 14,
          unit: 'pcs',
        },
      ],
      expenses: [
        {
          id: 'e-1',
          occurredAt: '2026-12-02T14:00:00.000Z',
          description: 'Plastik',
          amount: 10000,
          sourceMoney: 'LACI' as const,
        },
      ],
      otherIncomes: [
        {
          id: 'i-1',
          occurredAt: '2026-12-02T15:00:00.000Z',
          name: 'Jasa seduh',
          nominal: 2000,
          quantity: 5,
          totalAmount: 10000,
        },
      ],
      deposits: [
        {
          id: 'd-1',
          occurredAt: '2026-12-02T20:00:00.000Z',
          expectedAmount: 266000,
          receivedAmount: 250000,
          discrepancy: -16000,
          notes: 'Kurang 16rb',
        },
      ],
    };

    const engineSummary = runStoreFinancialEngine(payload, catalog, '2026-12-03T20:00:00.000Z');
    // Sisa stok akhir: mie 14 pcs * 7000 (98000) + tea 20 pcs * 1500 (30000) = 128000
    expect(engineSummary.totalRetailInventoryValue).toBe(128000);

    const cycles = buildDepositCycles(payload, catalog, '2026-12-03T20:00:00.000Z');
    expect(cycles).toHaveLength(2);

    const c1 = cycles[0];
    expect(c1.cycleNumber).toBe(1);
    expect(c1.isCurrent).toBe(false);
    expect(c1.openingUnits).toBe(0);
    expect(c1.totalPurchaseUnits).toBe(48);
    expect(c1.totalCycleRetailPotential).toBe(336000);
    expect(c1.soldUnits).toBe(38);
    expect(c1.grossSales).toBe(266000);
    expect(c1.expensesLaci).toBe(10000);
    expect(c1.otherIncomeTotal).toBe(10000);
    expect(c1.expectedDeposit).toBe(266000);
    expect(c1.receivedAmount).toBe(250000);
    expect(c1.discrepancy).toBe(-16000);
    expect(c1.depositStatus).toBe('KURANG');
    expect(c1.endingUnits).toBe(10);
    expect(c1.endingRetailValue).toBe(70000);

    const c2 = cycles[1];
    expect(c2.cycleNumber).toBe(2);
    expect(c2.isCurrent).toBe(true);
    expect(c2.openingUnits).toBe(10);
    expect(c2.openingRetailValue).toBe(70000);
    expect(c2.totalPurchaseUnits).toBe(44);
    expect(c2.newProductsCount).toBe(1);
    expect(c2.refillProductsCount).toBe(1);
    expect(c2.purchases.find((p) => p.productId === 'tea')?.isNewProduct).toBe(true);
    expect(c2.purchases.find((p) => p.productId === 'mie')?.isRefill).toBe(true);
    // 70000 carry-over + (24*7000 = 168000) + (20*1500 = 30000) = 268000
    expect(c2.totalCycleRetailPotential).toBe(268000);
    // Sold in cycle 2: (10 + 24 - 14) = 20 pcs mie -> 140000
    expect(c2.soldUnits).toBe(20);
    expect(c2.grossSales).toBe(140000);
    // Expected deposit includes Rp 16.000 shortage carried forward from Cycle 1!
    expect(c2.expectedDeposit).toBe(156000);
    expect(c2.endingUnits).toBe(34);
    expect(c2.endingRetailValue).toBe(128000);
  });

  it('menghitung status kesiapan cek sisa stok untuk pengingat di Setoran Karyawan', () => {
    const emptyPayload = createDefaultPayload();
    expect(getDepositReadinessStatus(emptyPayload, catalog)).toMatchObject({
      stockedProductsCount: 0,
      checkedProductsCount: 0,
      needsStockCheck: false,
    });

    // Setelah belanja pertama, belum cek sisa stok -> harus mengingatkan
    const afterPurchase = {
      ...emptyPayload,
      purchaseRecords: [
        {
          id: 'p-1',
          occurredAt: '2026-12-01T08:00:00.000Z',
          productId: 'mie',
          packs: 1,
          unitsPerPack: 24,
          totalCost: 96000,
          sourceMoney: 'PRIBADI' as const,
        },
      ],
      stockMovements: [
        {
          id: 'm-1',
          occurredAt: '2026-12-01T08:00:00.000Z',
          productId: 'mie',
          type: 'IN_PURCHASE' as const,
          quantity: 24,
          unit: 'pcs',
        },
      ],
    };
    const r1 = getDepositReadinessStatus(afterPurchase, catalog);
    expect(r1.stockedProductsCount).toBe(1);
    expect(r1.checkedProductsCount).toBe(0);
    expect(r1.needsStockCheck).toBe(true);
    expect(r1.uncheckedProductNames).toEqual(['Mie Goreng']);

    // Setelah cek sisa stok -> siap setor
    const afterCheck = {
      ...afterPurchase,
      stockMovements: [
        ...afterPurchase.stockMovements,
        {
          id: 'm-2',
          occurredAt: '2026-12-01T17:00:00.000Z',
          productId: 'mie',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 10,
          unit: 'pcs',
        },
      ],
    };
    const r2 = getDepositReadinessStatus(afterCheck, catalog);
    expect(r2.stockedProductsCount).toBe(1);
    expect(r2.checkedProductsCount).toBe(1);
    expect(r2.needsStockCheck).toBe(false);

    // Setelah setoran disimpan -> siklus baru dengan stok sisa 10 pcs butuh cek ulang
    const afterDeposit = {
      ...afterCheck,
      deposits: [
        {
          id: 'd-1',
          occurredAt: '2026-12-01T19:00:00.000Z',
          expectedAmount: 98000,
          receivedAmount: 98000,
          discrepancy: 0,
        },
      ],
    };
    const r3 = getDepositReadinessStatus(afterDeposit, catalog);
    expect(r3.stockedProductsCount).toBe(1);
    expect(r3.checkedProductsCount).toBe(0);
    expect(r3.needsStockCheck).toBe(true);
  });
});
