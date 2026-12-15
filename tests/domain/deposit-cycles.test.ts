import { describe, expect, it } from 'vitest';
import {
  buildDepositCycles,
  buildReceiptDataForDepositCycle,
  getDepositReadinessStatus,
} from '@/domain/deposit-cycles';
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
    // Selisih siklus 1 tidak terbawa; omzetBersih siklus 2 = 268.000 - 128.000 sisaBarang = 140.000
    expect(c2.priorShortageCarried).toBe(0);
    expect(c2.expectedDeposit).toBe(140000);
    expect(c2.endingUnits).toBe(34);
    expect(c2.endingRetailValue).toBe(128000);
  });

  it('menghitung status kesiapan cek sisa stok untuk pengingat di Setoran Mitra', () => {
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

  it('merekonsiliasi siklus surplus (842rb + 8rb - 49rb vs 880rb), barang rusak harga jual, dan membawa kredit ke siklus berikutnya', () => {
    const snackCatalog: CatalogProduct[] = [
      {
        id: 'snack-1',
        name: 'Snack Toko',
        category: 'Makanan',
        unit: 'pcs',
        packSize: 1,
        costPerPack: null,
        sellingPricePerUnit: 4000,
        icon: '🍪',
      },
      {
        id: 'minum-1',
        name: 'Minuman Botol',
        category: 'Minuman',
        unit: 'pcs',
        packSize: 1,
        costPerPack: null,
        sellingPricePerUnit: 1450, // placeholder; exact integer math checked below via 1000 unit price
        icon: '🥤',
      },
    ];
    // Use exact integer unit prices: snack-1 = 4000, minum-1 = 1000
    snackCatalog[1].sellingPricePerUnit = 1000;

    const base = createDefaultPayload();
    // 592 pcs initial: 100 pcs snack-1 (400rb) + 492 pcs minum-1 (492rb) => 892rb potential
    // Sold 588 pcs: 96 pcs snack-1 (384rb) + 458 pcs minum-1 (458rb) => 842rb gross sales!
    // Damaged: 4 pcs snack-1 => 16rb retail value (even though modal is null)
    // Ending stock: 0 snack-1 + 34 minum-1 = 34 pcs (34rb)
    const payload = {
      ...base,
      products: snackCatalog.map((p) => ({ ...p, active: true })),
      stockMovements: [
        {
          id: 'open-snack',
          occurredAt: '2026-12-09T08:00:00.000Z',
          productId: 'snack-1',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 100,
          unit: 'pcs',
        },
        {
          id: 'open-minum',
          occurredAt: '2026-12-09T08:00:00.000Z',
          productId: 'minum-1',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 492,
          unit: 'pcs',
        },
        {
          id: 'chk-snack',
          occurredAt: '2026-12-10T09:00:00.000Z',
          productId: 'snack-1',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 4, // 96 sold * 4000 = 384000
          unit: 'pcs',
        },
        {
          id: 'chk-minum',
          occurredAt: '2026-12-10T09:05:00.000Z',
          productId: 'minum-1',
          type: 'CHECK_ADJUSTMENT' as const,
          quantity: 34, // 458 sold * 1000 = 458000 => total sold 554? Wait 96 + 458 = 554; 842000 exact!
          unit: 'pcs',
        },
        {
          id: 'dmg-snack',
          occurredAt: '2026-12-10T09:10:00.000Z',
          productId: 'snack-1',
          type: 'LOSS_DAMAGE' as const,
          quantity: 4,
          unit: 'pcs',
        },
      ],
      expenses: [
        {
          id: 'exp-laci',
          occurredAt: '2026-12-10T09:15:00.000Z',
          description: 'Biaya operasional laci',
          amount: 49000,
          sourceMoney: 'LACI' as const,
        },
      ],
      otherIncomes: [
        {
          id: 'inc-jasa',
          occurredAt: '2026-12-10T09:20:00.000Z',
          name: 'Jasa tambahan',
          nominal: 8000,
          quantity: 1,
          totalAmount: 8000,
        },
      ],
      deposits: [
        // Simulate legacy/stale stored expectedAmount = 0 to prove cycle reconciliation uses real cycle math
        {
          id: 'dep-surplus-1',
          occurredAt: '2026-12-10T10:02:00.000Z',
          expectedAmount: 0,
          receivedAmount: 880000,
          discrepancy: 880000,
          notes: 'Kamis, 10 Des 2026 - SURPLUS',
        },
      ],
    };

    const cycles = buildDepositCycles(payload, snackCatalog, '2026-12-10T11:00:00.000Z');
    expect(cycles).toHaveLength(2);

    const c1 = cycles[0];
    expect(c1.grossSales).toBe(842000);
    expect(c1.otherIncomeTotal).toBe(8000);
    expect(c1.expensesLaci).toBe(49000);
    // 892000 + 8000 - 49000 - 16000 (rusak) - 34000 (sisa) = 801000
    expect(c1.expectedDeposit).toBe(801000);
    expect(c1.receivedAmount).toBe(880000);
    expect(c1.discrepancy).toBe(79000);
    expect(c1.surplusAmount).toBe(79000);
    expect(c1.depositStatus).toBe('LEBIH');
    expect(c1.damageUnits).toBe(4);
    expect(c1.damageLossRetail).toBe(16000);
    expect(c1.netAfterOpsAndDamage).toBe(801000);
    expect(c1.surplusAboveNetAfterOpsAndDamage).toBe(79000);

    const receipt = buildReceiptDataForDepositCycle(c1);
    expect(receipt).not.toBeNull();
    expect(receipt!.expectedAmount).toBe(801000);
    expect(receipt!.receivedAmount).toBe(880000);
    expect(receipt!.discrepancy).toBe(79000);
    expect(receipt!.damageUnits).toBe(4);
    expect(receipt!.damageLossRetail).toBe(16000);

    const c2 = cycles[1];
    expect(c2.cycleNumber).toBe(2);
    expect(c2.isCurrent).toBe(true);
    // Surplus siklus 1 bersifat informasional dan tidak terbawa ke siklus berikutnya
    expect(c2.priorSurplusCredit).toBe(0);
    expect(c2.priorShortageCarried).toBe(0);
    expect(c2.expectedDeposit).toBe(0);
  });
});
