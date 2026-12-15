import { describe, expect, it } from 'vitest';
import { buildDepositCycles } from '@/domain/deposit-cycles';
import { computeClosedPeriodPreview } from '@/domain/period-close';
import { calculatePeriodSummary, runStoreFinancialEngine, type CatalogProduct } from '@/engine/v1/engineBridge';
import { migrateLegacyPayload, type TokoSakalaPayload } from '@/storage/types';

function createCatalog(): CatalogProduct[] {
  return [
    {
      id: 'prod-a',
      name: 'Kopi Susu',
      category: 'Minuman',
      unit: 'pcs',
      packSize: 1,
      costPerPack: 5000,
      sellingPricePerUnit: 10000,
      icon: '☕',
      active: true,
      discountDay: 'Senin',
      discountPerUnit: 2000,
    },
  ];
}

describe('Mandatory 6-term omzetBersih, signed saldoAkhirToko, cycle & Tutup Periode isolation, and strict date-range filtering', () => {
  it('computes exact 6-term omzetBersih, merges diskonManual into expensesTotal without double subtraction, and supports surplus & shortage saldoAkhirToko', () => {
    const catalog = createCatalog();
    // Monday 2026-12-07 is Senin (local & UTC)
    const basePayload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-1',
          productId: 'prod-a',
          occurredAt: '2026-12-07T08:00:00.000Z',
          packs: 10,
          unitsPerPack: 1,
          totalCost: 50000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-loss',
          productId: 'prod-a',
          occurredAt: '2026-12-07T12:00:00.000Z',
          type: 'LOSS_DAMAGE',
          quantity: 1, // 1 pcs rusak -> 10.000 harga jual
          unit: 'pcs',
        },
        {
          id: 'mov-check',
          productId: 'prod-a',
          occurredAt: '2026-12-07T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 2, // sisa 2 pcs -> 20.000 sisaBarang, terjual = 10 - 1 - 2 = 7 pcs (70.000)
          unit: 'pcs',
        },
      ],
      expenses: [
        {
          id: 'exp-1',
          occurredAt: '2026-12-07T10:00:00.000Z',
          description: 'Es Batu',
          amount: 6000,
          sourceMoney: 'LACI',
        },
        {
          id: 'exp-disc',
          occurredAt: '2026-12-07T18:05:00.000Z',
          description: 'Diskon Senin',
          amount: 4000,
          sourceMoney: 'LACI',
          expenseCategory: 'DISKON',
          discountDay: 'Senin',
        },
      ],
      otherIncomes: [
        {
          id: 'inc-1',
          occurredAt: '2026-12-07T11:00:00.000Z',
          name: 'Cup Tambahan',
          nominal: 5000,
          quantity: 2,
          totalAmount: 10000,
        },
      ],
    };

    // Expected:
    // totalStockRetailPotential = 10 pcs * 10.000 = 100.000
    // pemasukan = 10.000
    // biayaOperasional = 6.000
    // diskonManual = 4.000
    // expensesTotal = 6.000 + 4.000 = 10.000
    // barangRusak = 10.000
    // sisaBarang = 20.000
    // omzetBersih = saldoAkhirToko = 100.000 + 10.000 - 6.000 - 4.000 - 10.000 - 20.000 = 70.000

    // Scenario A: Mitra setor 50.000 -> omzetBersih 70.000, saldoAkhirToko = 70.000 - 50.000 = 20.000
    const surplusPayload: TokoSakalaPayload = {
      ...basePayload,
      deposits: [
        {
          id: 'dep-surplus',
          occurredAt: '2026-12-07T20:00:00.000Z',
          expectedAmount: 70000,
          receivedAmount: 50000,
          discrepancy: -20000,
        },
      ],
    };
    const surplusSummary = runStoreFinancialEngine(surplusPayload, catalog, '2026-12-07T23:59:59.999Z');
    expect(surplusSummary.grossSales.min).toBe(70000);
    expect(surplusSummary.totalStockRetailPotential).toBe(100000);
    expect(surplusSummary.otherIncomeTotal).toBe(10000);
    expect(surplusSummary.expensesOperational).toBe(6000);
    expect(surplusSummary.manualDiscountTotal).toBe(4000);
    expect(surplusSummary.expensesTotal).toBe(10000);
    expect(surplusSummary.damageLossRetailTotal).toBe(10000);
    expect(surplusSummary.sisaBarangRetail).toBe(20000);
    expect(surplusSummary.omzetBersih.min).toBe(70000);
    expect(surplusSummary.saldoAkhirToko).toBe(20000);

    // Scenario B: Mitra setor 25.000 -> omzetBersih tetap 70.000, saldoAkhirToko = 70.000 - 25.000 = 45.000
    const shortagePayload: TokoSakalaPayload = {
      ...basePayload,
      deposits: [
        {
          id: 'dep-short',
          occurredAt: '2026-12-07T20:00:00.000Z',
          expectedAmount: 70000,
          receivedAmount: 25000,
          discrepancy: -45000,
        },
      ],
    };
    const shortageSummary = runStoreFinancialEngine(shortagePayload, catalog, '2026-12-07T23:59:59.999Z');
    expect(shortageSummary.omzetBersih.min).toBe(70000);
    expect(shortageSummary.saldoAkhirToko).toBe(45000);

    // Scenario C: Mitra lebih setor 90.000 -> saldoAkhirToko boleh minus (-20.000)
    const overpayPayload: TokoSakalaPayload = {
      ...basePayload,
      deposits: [
        {
          id: 'dep-over',
          occurredAt: '2026-12-07T20:00:00.000Z',
          expectedAmount: 70000,
          receivedAmount: 90000,
          discrepancy: 20000,
        },
      ],
    };
    const overpaySummary = runStoreFinancialEngine(overpayPayload, catalog, '2026-12-07T23:59:59.999Z');
    expect(overpaySummary.omzetBersih.min).toBe(70000);
    expect(overpaySummary.saldoAkhirToko).toBe(-20000);
  });

  it('does NOT carry forward mitra deposit surplus or shortage across deposit cycles or after Tutup Periode', () => {
    const catalog = createCatalog();
    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-1',
          productId: 'prod-a',
          occurredAt: '2026-12-01T08:00:00.000Z',
          packs: 10,
          unitsPerPack: 1,
          totalCost: 50000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-c1',
          productId: 'prod-a',
          occurredAt: '2026-12-01T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 5, // sold 5 (50.000), sisa 5 (50.000) -> omzetBersih = 100.000 - 50.000 = 50.000
          unit: 'pcs',
        },
        {
          id: 'mov-c2',
          productId: 'prod-a',
          occurredAt: '2026-12-02T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 0, // sold 5 (50.000), sisa 0 -> omzetBersih = 50.000
          unit: 'pcs',
        },
      ],
      deposits: [
        {
          id: 'dep-1',
          occurredAt: '2026-12-01T20:00:00.000Z',
          expectedAmount: 50000,
          receivedAmount: 70000, // +20.000 surplus on cycle 1
          discrepancy: 20000,
        },
      ],
    };

    const cycles = buildDepositCycles(payload, catalog, '2026-12-02T23:59:59.999Z');
    expect(cycles).toHaveLength(2);
    expect(cycles[0].discrepancy).toBe(20000);
    expect(cycles[0].saldoAkhirToko).toBe(-20000);
    // Cycle 2 must NOT subtract cycle 1's +20.000 surplus or inherit its negative saldoAkhirToko
    expect(cycles[1].priorSurplusCredit).toBe(0);
    expect(cycles[1].priorShortageCarried).toBe(0);
    expect(cycles[1].omzetBersih).toBe(50000);
    expect(cycles[1].saldoAkhirToko).toBe(50000);
    expect(cycles[1].expectedDeposit).toBe(50000);

    // Now close period 1 (2026-12-01) with a shortage/surplus and verify period 2 only inherits physical stock
    const closedPreview = computeClosedPeriodPreview({
      payload: {
        ...payload,
        stockMovements: [payload.stockMovements[0]],
      },
      catalog,
      startIso: '2026-12-01T00:00:00.000Z',
      endIso: '2026-12-01T23:59:59.999Z',
      label: 'Tutup Hari 1',
    });
    const closedPayload: TokoSakalaPayload = {
      ...payload,
      closedPeriods: [closedPreview.snapshot],
    };
    const afterCloseSummary = runStoreFinancialEngine(closedPayload, catalog, '2026-12-02T23:59:59.999Z');
    // Period 2 starts with 5 pcs physical stock (50.000 -> sold all -> 50.000, 0 sisa), deposit 70.000 from closed period is isolated!
    expect(afterCloseSummary.totalDeposits).toBe(0);
    expect(afterCloseSummary.grossSales.min).toBe(50000);
    expect(afterCloseSummary.omzetBersih.min).toBe(50000);
    expect(afterCloseSummary.saldoAkhirToko).toBe(50000);
  });

  it('strictly filters calculatePeriodSummary to the selected single day without mixing adjacent dates', () => {
    const catalog = createCatalog();
    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-1',
          productId: 'prod-a',
          occurredAt: '2026-12-01T08:00:00.000Z',
          packs: 10,
          unitsPerPack: 1,
          totalCost: 50000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-day1',
          productId: 'prod-a',
          occurredAt: '2026-12-01T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 7, // sold 3 on Dec 1 (30.000)
          unit: 'pcs',
        },
        {
          id: 'mov-day2',
          productId: 'prod-a',
          occurredAt: '2026-12-02T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 5, // sold 2 on Dec 2 (20.000)
          unit: 'pcs',
        },
      ],
      expenses: [
        {
          id: 'exp-day1',
          occurredAt: '2026-12-01T10:00:00.000Z',
          description: 'Biaya Hari 1',
          amount: 5000,
          sourceMoney: 'LACI',
        },
        {
          id: 'exp-day2',
          occurredAt: '2026-12-02T10:00:00.000Z',
          description: 'Biaya Hari 2',
          amount: 8000,
          sourceMoney: 'LACI',
        },
      ],
    };

    const day2 = calculatePeriodSummary(
      payload,
      catalog,
      '2026-12-02T00:00:00.000Z',
      '2026-12-02T23:59:59.999Z'
    );
    expect(day2.soldUnits).toBe(2);
    expect(day2.grossSales.min).toBe(20000);
    expect(day2.totalStockRetailPotential).toBe(70000);
    expect(day2.expensesOperational).toBe(8000);
    expect(day2.sisaBarangUnits).toBe(5);
    expect(day2.sisaBarangRetail).toBe(50000);
    // 70.000 (bawaan awal hari ke-2) - 8.000 - 50.000 = 12.000
    expect(day2.omzetBersih.min).toBe(12000);
    expect(day2.saldoAkhirToko).toBe(12000);
  });

  it('keeps Dec 14 Mie sales at 48 pcs (Rp 336.000) from Dec 13 carryover and restores 48 pcs after removing an unmatched IN_PURCHASE', async () => {
    const { cancelHistoryEntriesCleanly } = await import('@/domain/ledger-void');
    const mieCatalog: CatalogProduct[] = [
      {
        id: 'mie-suksess',
        name: 'Mie Suksess Rendang & Ayam Kecap',
        category: 'Makanan',
        unit: '1 dus (24 pcs)',
        packSize: 24,
        costPerPack: 140000,
        sellingPricePerUnit: 7000,
        icon: '🍜',
        active: true,
      },
    ];

    const payloadWithDuplicateInPurchase: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: mieCatalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-dec13',
          productId: 'mie-suksess',
          occurredAt: '2026-12-13T08:00:00.000Z',
          packs: 2,
          unitsPerPack: 24, // 48 pcs carryover into Dec 14
          totalCost: 280000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'in-dec13',
          productId: 'mie-suksess',
          occurredAt: '2026-12-13T08:00:00.000Z',
          type: 'IN_PURCHASE',
          quantity: 48,
          unit: 'pcs',
        },
        {
          id: 'in-dec14-unmatched',
          productId: 'mie-suksess',
          occurredAt: '2026-12-14T09:00:00.000Z',
          type: 'IN_PURCHASE',
          quantity: 48, // unmatched extra stock-in pushing available stock to 96 pcs
          unit: 'pcs',
        },
        {
          id: 'chk-dec14',
          productId: 'mie-suksess',
          occurredAt: '2026-12-14T20:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 0,
          unit: 'pcs',
        },
      ],
      salesRecords: [
        {
          id: 'sale-dec14',
          productId: 'mie-suksess',
          occurredAt: '2026-12-14T20:00:00.000Z',
          soldUnits: 96,
          unitSellingPrice: 7000,
          totalSalesValue: 672000,
          isCalculatedFromStockCheck: true,
        },
      ],
    };

    const beforeVoid = calculatePeriodSummary(
      payloadWithDuplicateInPurchase,
      mieCatalog,
      '2026-12-14T00:00:00.000Z',
      '2026-12-14T23:59:59.999Z'
    );
    expect(beforeVoid.soldUnits).toBe(96);
    expect(beforeVoid.grossSales.min).toBe(672000);

    const cleaned = cancelHistoryEntriesCleanly(
      payloadWithDuplicateInPurchase,
      [{ id: 'in-dec14-unmatched', recordType: 'stock' }],
      mieCatalog
    );
    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;

    expect(cleaned.nextPayload.salesRecords[0].soldUnits).toBe(48);
    expect(cleaned.nextPayload.salesRecords[0].totalSalesValue).toBe(336000);

    const afterVoid = calculatePeriodSummary(
      cleaned.nextPayload,
      mieCatalog,
      '2026-12-14T00:00:00.000Z',
      '2026-12-14T23:59:59.999Z'
    );
    expect(afterVoid.soldUnits).toBe(48);
    expect(afterVoid.grossSales.min).toBe(336000);
  });

  it('keeps omzetBersih and saldoAkhirToko at 0 before first stock check (no negative sisaBarang) and enforces parity across engine, period summary, cycles, and period close', () => {
    const catalog = createCatalog();
    const preCheckPayload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-pre',
          productId: 'prod-a',
          occurredAt: '2026-12-01T08:00:00.000Z',
          packs: 10,
          unitsPerPack: 1,
          totalCost: 50000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-in-standalone',
          productId: 'prod-a',
          occurredAt: '2026-12-01T09:00:00.000Z',
          type: 'IN_PURCHASE',
          quantity: 10, // standalone stock_in (+10 pcs) + purchase pur-pre (+10 pcs) = 20 pcs (200.000)
          unit: 'pcs',
        },
      ],
    };

    const preEngine = runStoreFinancialEngine(preCheckPayload, catalog, '2026-12-01T12:00:00.000Z');
    const prePeriod = calculatePeriodSummary(
      preCheckPayload,
      catalog,
      '2026-12-01T00:00:00.000Z',
      '2026-12-01T12:00:00.000Z'
    );
    expect(preEngine.totalStockRetailPotential).toBe(200000);
    expect(preEngine.sisaBarangRetail).toBe(200000);
    expect(preEngine.omzetBersih.min).toBe(0);
    expect(preEngine.saldoAkhirToko).toBe(0);
    expect(prePeriod.omzetBersih.min).toBe(0);
    expect(prePeriod.saldoAkhirToko).toBe(0);

    // Add other income (+15.000) & expense (-5.000) before any stock check -> exactly +10.000!
    const withCashFlow: TokoSakalaPayload = {
      ...preCheckPayload,
      otherIncomes: [
        {
          id: 'inc-pre',
          occurredAt: '2026-12-01T10:00:00.000Z',
          name: 'Jasa',
          nominal: 15000,
          quantity: 1,
          totalAmount: 15000,
        },
      ],
      expenses: [
        {
          id: 'exp-pre',
          occurredAt: '2026-12-01T11:00:00.000Z',
          description: 'Es batu',
          amount: 5000,
          sourceMoney: 'LACI',
        },
      ],
    };
    const cashEngine = runStoreFinancialEngine(withCashFlow, catalog, '2026-12-01T12:00:00.000Z');
    const cashPeriod = calculatePeriodSummary(
      withCashFlow,
      catalog,
      '2026-12-01T00:00:00.000Z',
      '2026-12-01T12:00:00.000Z'
    );
    const cashCycles = buildDepositCycles(withCashFlow, catalog, '2026-12-01T12:00:00.000Z');
    const closedPreview = computeClosedPeriodPreview({
      payload: withCashFlow,
      catalog,
      startIso: '2026-12-01T00:00:00.000Z',
      endIso: '2026-12-01T12:00:00.000Z',
      label: 'Tutup Pre-Check',
    });

    expect(cashEngine.omzetBersih.min).toBe(10000);
    expect(cashEngine.saldoAkhirToko).toBe(10000);
    expect(cashPeriod.omzetBersih.min).toBe(10000);
    expect(cashPeriod.saldoAkhirToko).toBe(10000);
    expect(cashCycles[0].omzetBersih).toBe(10000);
    expect(cashCycles[0].saldoAkhirToko).toBe(10000);
    expect(closedPreview.snapshot.finalCashBalance).toBe(10000);
  });
});


