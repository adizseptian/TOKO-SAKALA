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
          discountSoldUnits: 2, // 2 x 2000 = 4.000 diskon manual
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
    // barangTerjual = 70.000
    // pemasukan = 10.000
    // biayaOperasional = 6.000
    // diskonManual = 4.000
    // expensesTotal = 6.000 + 4.000 = 10.000
    // barangRusak = 10.000
    // sisaBarang = 20.000
    // omzetBersih = 70.000 + 10.000 - 6.000 - 4.000 - 10.000 - 20.000 = 40.000

    // Scenario A: Mitra surplus setoran (setor 50.000 > omzetBersih 40.000 -> saldoAkhirToko = -10.000)
    const surplusPayload: TokoSakalaPayload = {
      ...basePayload,
      deposits: [
        {
          id: 'dep-surplus',
          occurredAt: '2026-12-07T20:00:00.000Z',
          expectedAmount: 40000,
          receivedAmount: 50000,
          discrepancy: 10000,
        },
      ],
    };
    const surplusSummary = runStoreFinancialEngine(surplusPayload, catalog, '2026-12-07T23:59:59.999Z');
    expect(surplusSummary.grossSales.min).toBe(70000);
    expect(surplusSummary.otherIncomeTotal).toBe(10000);
    expect(surplusSummary.expensesOperational).toBe(6000);
    expect(surplusSummary.manualDiscountTotal).toBe(4000);
    expect(surplusSummary.expensesTotal).toBe(10000);
    expect(surplusSummary.damageLossRetailTotal).toBe(10000);
    expect(surplusSummary.sisaBarangRetail).toBe(20000);
    expect(surplusSummary.omzetBersih.min).toBe(40000);
    expect(surplusSummary.saldoAkhirToko).toBe(-10000);

    // Scenario B: Mitra kurang setor (setor 25.000 < omzetBersih 40.000 -> saldoAkhirToko = +15.000)
    const shortagePayload: TokoSakalaPayload = {
      ...basePayload,
      deposits: [
        {
          id: 'dep-short',
          occurredAt: '2026-12-07T20:00:00.000Z',
          expectedAmount: 40000,
          receivedAmount: 25000,
          discrepancy: -15000,
        },
      ],
    };
    const shortageSummary = runStoreFinancialEngine(shortagePayload, catalog, '2026-12-07T23:59:59.999Z');
    expect(shortageSummary.omzetBersih.min).toBe(40000);
    expect(shortageSummary.saldoAkhirToko).toBe(15000);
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
          quantity: 5, // sold 5 (50.000), sisa 5 (50.000) -> omzetBersih = 0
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
          expectedAmount: 0,
          receivedAmount: 20000, // +20.000 surplus on cycle 1
          discrepancy: 20000,
        },
      ],
    };

    const cycles = buildDepositCycles(payload, catalog, '2026-12-02T23:59:59.999Z');
    expect(cycles).toHaveLength(2);
    expect(cycles[0].discrepancy).toBe(20000);
    // Cycle 2 must NOT subtract cycle 1's +20.000 surplus
    expect(cycles[1].priorSurplusCredit).toBe(0);
    expect(cycles[1].priorShortageCarried).toBe(0);
    expect(cycles[1].omzetBersih).toBe(50000);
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
    // Period 2 starts with 5 pcs physical stock (50.000 -> sold all -> 50.000, 0 sisa), deposit 20.000 from closed period is isolated!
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
    expect(day2.expensesOperational).toBe(8000);
    expect(day2.sisaBarangUnits).toBe(5);
    expect(day2.sisaBarangRetail).toBe(50000);
    // 20.000 - 8.000 - 50.000 = -38.000
    expect(day2.omzetBersih.min).toBe(-38000);
  });
});
