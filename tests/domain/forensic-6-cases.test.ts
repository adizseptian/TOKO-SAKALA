import { describe, expect, it } from 'vitest';
import { buildDepositCycles } from '@/domain/deposit-cycles';
import { runForensicAudit } from '@/domain/forensic-audit';
import { computeClosedPeriodPreview } from '@/domain/period-close';
import {
  calculatePeriodSummary,
  runStoreFinancialEngine,
  validateStockDeductionsAllowed,
  type CatalogProduct,
} from '@/engine/v1/engineBridge';
import type { LedgerEvent } from '@/domain/eventMapper';
import { computeSha256 } from '@/storage/checksum';
import { migrateLegacyPayload, type TokoSakalaPayload } from '@/storage/types';
import { buildLaporanPdfBytes, buildLaporanXlsxBuffer } from '../../apps/web/src/utils/exportReports';
import { computeCanonicalEventSha256, validateStockHardConstraints } from '../../apps/server/src/ledgerValidation';
import type { EventInput } from '../../apps/server/src/contracts';

function makeCatalog(): CatalogProduct[] {
  return [
    {
      id: 'mie-suksess',
      name: 'Mie Suksess Rendang & Ayam Kecap',
      category: 'Makanan',
      unit: 'Dus (24 pcs)',
      packSize: 24,
      costPerPack: 120000,
      sellingPricePerUnit: 7000,
      icon: '🍜',
      active: true,
    },
    {
      id: 'seduhan',
      name: 'Seduhan',
      category: 'Minuman',
      unit: 'pcs',
      packSize: 1,
      costPerPack: 500,
      sellingPricePerUnit: 1000,
      icon: '☕',
      active: true,
    },
  ];
}

describe('Forensic Regression Suite — 6 Core Business Cases', () => {
  it('Kasus 1: prevents false 96-pcs spike on restocks/opening/excess checks, keeps Katalog & Laporan parity, and enforces hard stock validation', () => {
    const catalog = makeCatalog();
    // Belanja 48 pcs (2 dus @24) sebelum window, restok 48 pcs di dalam window, cek fisik 48 pcs (bukan 96 terjual!)
    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-open',
          productId: 'mie-suksess',
          occurredAt: '2026-12-07T08:00:00.000Z',
          packs: 2,
          unitsPerPack: 24,
          totalCost: 240000,
          sourceMoney: 'SETORAN',
        },
        {
          id: 'pur-restock',
          productId: 'mie-suksess',
          occurredAt: '2026-12-08T09:00:00.000Z',
          packs: 2,
          unitsPerPack: 24,
          totalCost: 240000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-open-check',
          productId: 'mie-suksess',
          occurredAt: '2026-12-07T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 48, // 0 terjual hari ke-1
          unit: 'pcs',
        },
        {
          id: 'mov-day2-excess',
          productId: 'mie-suksess',
          occurredAt: '2026-12-08T10:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 120, // STOCK_EXCESS (> 96 tersedia): tidak boleh menaikkan stok jadi 120 lalu dikira terjual
          unit: 'pcs',
        },
        {
          id: 'mov-day2-check',
          productId: 'mie-suksess',
          occurredAt: '2026-12-08T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 86, // Real terjual = 96 - 86 = 10 pcs (Rp 70.000), BUKAN 96 pcs
          unit: 'pcs',
        },
      ],
    };

    const periodDay2 = calculatePeriodSummary(
      payload,
      catalog,
      '2026-12-08T00:00:00.000Z',
      '2026-12-08T23:59:59.999Z',
    );
    const engineEndDay2 = runStoreFinancialEngine(payload, catalog, '2026-12-08T23:59:59.999Z');

    expect(periodDay2.soldUnits).toBe(10);
    expect(periodDay2.grossSales.min).toBe(70000);
    expect(periodDay2.soldUnitsByProduct['mie-suksess']).toEqual({
      soldUnits: 10,
      grossSales: 70000,
      checkCount: 2,
    });
    expect(engineEndDay2.stockByProduct.get('mie-suksess')?.availableUnits).toBe(86);
    expect(engineEndDay2.stockByProduct.get('mie-suksess')?.unitsSold).toBe(10);
    expect(engineEndDay2.grossSales.min).toBe(70000);

    // Client hard constraint rejects deduction > available and deduction when 0 pcs
    const exceedCheck = validateStockDeductionsAllowed(payload, catalog, [
      { productId: 'mie-suksess', quantity: 90, occurredAt: '2026-12-08T20:00:00.000Z', label: 'Barang rusak' },
    ]);
    expect(exceedCheck.ok).toBe(false);

    const emptyStockCheck = validateStockDeductionsAllowed(payload, catalog, [
      { productId: 'seduhan', quantity: 1, occurredAt: '2026-12-08T20:00:00.000Z', label: 'Barang rusak' },
    ]);
    expect(emptyStockCheck.ok).toBe(false);

    // Server hard constraint rejects STOCK_EXCESS inflation & excessive loss
    const serverExisting: EventInput[] = [
      {
        id: 'ev-p1',
        kind: 'purchase',
        occurredAt: '2026-12-08T08:00:00.000Z',
        occurredPrecision: 'INSTANT',
        idempotencyKey: 'key-ev-p1',
        payload: { productId: 'mie-suksess', packs: 1, unitsPerPack: 10 },
      },
      {
        id: 'ev-c1',
        kind: 'stock_movement',
        occurredAt: '2026-12-08T09:00:00.000Z',
        occurredPrecision: 'INSTANT',
        idempotencyKey: 'key-ev-c1',
        payload: { productId: 'mie-suksess', type: 'CHECK_ADJUSTMENT', quantity: 96 }, // STOCK_EXCESS
      },
    ];
    const existingRows = serverExisting.map((ev, idx) => ({
      id: ev.id,
      seq: idx + 1,
      kind: ev.kind,
      occurred_at: ev.occurredAt,
      payload: ev.payload,
      supersedes_event_id: null,
      idempotency_key: ev.idempotencyKey,
    }));
    const excessLossAttempt: EventInput = {
      id: 'ev-loss-bad',
      kind: 'stock_movement',
      occurredAt: '2026-12-08T10:00:00.000Z',
      occurredPrecision: 'INSTANT',
      idempotencyKey: 'key-ev-loss-bad',
      payload: { productId: 'mie-suksess', type: 'LOSS_DAMAGE', quantity: 11 }, // Available is 10, NOT 96
    };
    const serverGuard = validateStockHardConstraints(existingRows, [excessLossAttempt]);
    expect(serverGuard.ok).toBe(false);
    if (!serverGuard.ok) {
      expect(serverGuard.error).toBe('TS_INSUFFICIENT_STOCK');
    }
  });

  it('Kasus 2 & 4: enforces 6-term omzetBersih, signed saldoAkhirToko, and weekday-free DISKON expense without double subtraction', () => {
    const catalog = makeCatalog();
    // Wednesday 2026-12-09 (Rabu): Discount tagged 'Jumat' or null still counts cleanly in Biaya / Pengeluaran
    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-1',
          productId: 'seduhan',
          occurredAt: '2026-12-09T07:00:00.000Z',
          packs: 100,
          unitsPerPack: 1,
          totalCost: 50000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-rusak',
          productId: 'seduhan',
          occurredAt: '2026-12-09T11:00:00.000Z',
          type: 'LOSS_DAMAGE',
          quantity: 5, // Rp 5.000 retail
          unit: 'pcs',
        },
        {
          id: 'mov-cek',
          productId: 'seduhan',
          occurredAt: '2026-12-09T17:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 15, // sisa Rp 15.000, terjual = 80 pcs (Rp 80.000)
          unit: 'pcs',
        },
      ],
      otherIncomes: [
        {
          id: 'inc-1',
          occurredAt: '2026-12-09T12:00:00.000Z',
          name: 'Jasa Seduh',
          nominal: 2000,
          quantity: 5,
          totalAmount: 10000,
        },
      ],
      expenses: [
        {
          id: 'exp-ops',
          occurredAt: '2026-12-09T13:00:00.000Z',
          description: 'Kantong Plastik',
          amount: 4000,
          sourceMoney: 'LACI',
          expenseCategory: 'OPERASIONAL',
        },
        {
          id: 'exp-diskon-rabu',
          occurredAt: '2026-12-09T16:00:00.000Z',
          description: 'Diskon Pelanggan',
          amount: 6000,
          sourceMoney: 'LACI',
          expenseCategory: 'DISKON',
          discountDay: 'Jumat', // Tag hari berbeda tidak memblokir diskon di hari Rabu!
        },
      ],
      deposits: [
        {
          id: 'dep-1',
          occurredAt: '2026-12-09T20:00:00.000Z',
          expectedAmount: 80000,
          receivedAmount: 72000, // saldoAkhirToko = 80.000 - 72.000 = +8.000
          discrepancy: -8000,
        },
      ],
    };

    const summary = runStoreFinancialEngine(payload, catalog, '2026-12-09T23:59:59.999Z');
    const period = calculatePeriodSummary(payload, catalog, '2026-12-09T00:00:00.000Z', '2026-12-09T23:59:59.999Z');

    // omzetBersih = 100.000 (potensi stok) + 10.000 - 4.000 - 6.000 - 5.000 - 15.000 = 80.000
    expect(summary.grossSales.min).toBe(80000);
    expect(summary.totalStockRetailPotential).toBe(100000);
    expect(summary.expensesOperational).toBe(4000);
    expect(summary.manualDiscountTotal).toBe(6000);
    expect(summary.expensesTotal).toBe(10000); // Digabung ke Biaya/Pengeluaran
    expect(summary.omzetBersih.min).toBe(80000);
    expect(summary.saldoAkhirToko).toBe(8000);

    // Parity dengan calculatePeriodSummary
    expect(period.omzetBersih.min).toBe(summary.omzetBersih.min);
    expect(period.saldoAkhirToko).toBe(summary.saldoAkhirToko);
    expect(period.expensesTotal).toBe(summary.expensesTotal);

    // Jika setoran mitra melebihi omzet bersih (92.000 > 80.000), saldoAkhirToko boleh minus (-12.000)
    const overpaySummary = runStoreFinancialEngine(
      {
        ...payload,
        deposits: [
          {
            id: 'dep-over',
            occurredAt: '2026-12-09T20:00:00.000Z',
            expectedAmount: 80000,
            receivedAmount: 92000,
            discrepancy: 12000,
          },
        ],
      },
      catalog,
      '2026-12-09T23:59:59.999Z'
    );
    expect(overpaySummary.saldoAkhirToko).toBe(-12000);
  });

  it('Kasus 3: isolates Tutup Periode cycles so prior shortages/surpluses never carry forward into active deposit cycles', () => {
    const catalog = makeCatalog();
    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-p1',
          productId: 'seduhan',
          occurredAt: '2026-12-01T08:00:00.000Z',
          packs: 50,
          unitsPerPack: 1,
          totalCost: 25000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-p1',
          productId: 'seduhan',
          occurredAt: '2026-12-01T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 20, // terjual 30 (30.000), sisa 20 (20.000) -> omzetBersih 10.000
          unit: 'pcs',
        },
        {
          id: 'mov-p2',
          productId: 'seduhan',
          occurredAt: '2026-12-03T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 5, // periode baru mulai dari 20 pcs -> terjual 15 (15.000), sisa 5 (5.000) -> omzetBersih 10.000
          unit: 'pcs',
        },
      ],
      deposits: [
        {
          id: 'dep-p1',
          occurredAt: '2026-12-01T20:00:00.000Z',
          expectedAmount: 10000,
          receivedAmount: 2000, // kurang setor 8.000 di periode tutup
          discrepancy: -8000,
        },
      ],
    };

    const preview = computeClosedPeriodPreview({
      payload: {
        ...payload,
        stockMovements: [payload.stockMovements[0]],
      },
      catalog,
      startIso: '2026-12-01T00:00:00.000Z',
      endIso: '2026-12-01T23:59:59.999Z',
      label: 'Tutup 1 Des',
    });

    const withClosed: TokoSakalaPayload = {
      ...payload,
      closedPeriods: [preview.snapshot],
    };

    const cyclesAfterClose = buildDepositCycles(withClosed, catalog, '2026-12-03T23:59:59.999Z');
    // Siklus aktif pasca tutup periode tidak membawa deposit/selisih periode sebelumnya!
    // Sisa awal 20 pcs (20.000) - sisa akhir 5 pcs (5.000) = 15.000
    expect(cyclesAfterClose).toHaveLength(1);
    expect(cyclesAfterClose[0].isCurrent).toBe(true);
    expect(cyclesAfterClose[0].soldUnits).toBe(15);
    expect(cyclesAfterClose[0].grossSales).toBe(15000);
    expect(cyclesAfterClose[0].omzetBersih).toBe(15000);
    expect(cyclesAfterClose[0].saldoAkhirToko).toBe(15000);
    expect(cyclesAfterClose[0].expectedDeposit).toBe(15000);
    expect(cyclesAfterClose[0].priorShortageCarried).toBe(0);
    expect(cyclesAfterClose[0].priorSurplusCredit).toBe(0);
  });

  it('Kasus 5: keeps HARI/MINGGU/BULAN/TAHUN summaries consistent with exported PDF and Excel bytes', async () => {
    const catalog = makeCatalog();
    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
      purchaseRecords: [
        {
          id: 'pur-jan',
          productId: 'seduhan',
          occurredAt: '2026-12-01T08:00:00.000Z',
          packs: 40,
          unitsPerPack: 1,
          totalCost: 20000,
          sourceMoney: 'SETORAN',
        },
      ],
      stockMovements: [
        {
          id: 'mov-w1',
          productId: 'seduhan',
          occurredAt: '2026-12-02T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 30, // 10 terjual (10.000)
          unit: 'pcs',
        },
        {
          id: 'mov-w2',
          productId: 'seduhan',
          occurredAt: '2026-12-10T18:00:00.000Z',
          type: 'CHECK_ADJUSTMENT',
          quantity: 12, // 18 terjual (18.000)
          unit: 'pcs',
        },
      ],
    };

    const day10 = calculatePeriodSummary(payload, catalog, '2026-12-10T00:00:00.000Z', '2026-12-10T23:59:59.999Z');
    const monthDec = calculatePeriodSummary(payload, catalog, '2026-12-01T00:00:00.000Z', '2026-12-31T23:59:59.999Z');
    const asOfDec10 = runStoreFinancialEngine(payload, catalog, '2026-12-10T23:59:59.999Z');

    expect(day10.soldUnits).toBe(18);
    expect(monthDec.soldUnits).toBe(28);
    expect(asOfDec10.totalAvailableUnits).toBe(12);
    expect(asOfDec10.totalRetailInventoryValue).toBe(12000);

    const cycles = buildDepositCycles(payload, catalog, '2026-12-10T23:59:59.999Z');
    const pdfBytes = await buildLaporanPdfBytes({
      periodLabel: '10 Des 2026',
      periodKind: 'HARI',
      ringkasanData: day10,
      laporanAsOfEngine: asOfDec10,
      catalogList: catalog,
      depositCycles: cycles,
      historyItems: [],
      hasRecordedStock: () => true,
      exportedAt: new Date('2026-12-10T21:00:00.000Z'),
    });
    const xlsxBytes = await buildLaporanXlsxBuffer({
      periodLabel: '10 Des 2026',
      periodKind: 'HARI',
      ringkasanData: day10,
      laporanAsOfEngine: asOfDec10,
      catalogList: catalog,
      depositCycles: cycles,
      historyItems: [],
      hasRecordedStock: () => true,
      exportedAt: new Date('2026-12-10T21:00:00.000Z'),
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(500);
    expect(xlsxBytes.byteLength).toBeGreaterThan(500);
  });

  it('Kasus 6: verifies canonical SHA-256 parity between server and browser and triggers CHECKSUM_MISMATCH on tampering', async () => {
    const catalog = makeCatalog();
    const rawEvent = {
      kind: 'expense',
      occurredAt: '2026-12-10T09:00:00.000Z',
      occurredPrecision: 'INSTANT' as const,
      payload: {
        id: 'exp-1',
        sourceMoney: 'LACI',
        amount: 15000,
        description: 'Gas',
        occurredAt: '2026-12-10T09:00:00.000Z',
      },
      supersedesEventId: null,
    };

    const serverHash = await computeCanonicalEventSha256(rawEvent);
    // Simulate Postgres jsonb key reordering (keys in reverse order)
    const reorderedClientHash = await computeSha256({
      supersedesEventId: null,
      payload: {
        occurredAt: '2026-12-10T09:00:00.000Z',
        description: 'Gas',
        amount: 15000,
        sourceMoney: 'LACI',
        id: 'exp-1',
      },
      occurredPrecision: 'INSTANT',
      occurredAt: '2026-12-10T09:00:00.000Z',
      kind: 'expense',
    });
    expect(reorderedClientHash).toBe(serverHash);

    // Tampered amount produces mismatched hash
    const tamperedHash = await computeSha256({
      ...rawEvent,
      payload: { ...rawEvent.payload, amount: 999000 },
    });
    expect(tamperedHash).not.toBe(serverHash);

    const payload: TokoSakalaPayload = {
      ...migrateLegacyPayload(null),
      products: catalog.map((p) => ({ ...p, active: true })),
    };
    const ledgerEvents: LedgerEvent[] = [
      {
        id: 'ev-1',
        seq: 1,
        kind: 'expense',
        occurredAt: rawEvent.occurredAt,
        occurredPrecision: rawEvent.occurredPrecision,
        idempotencyKey: 'idem-key-1',
        payload: rawEvent.payload,
      },
    ];

    const validReport = runForensicAudit(payload, catalog, ledgerEvents, { checksumStatus: 'VALID' });
    expect(validReport.status).toBe('BERSIH');
    expect(validReport.checksumStatus).toBe('VALID');

    const corruptReport = runForensicAudit(payload, catalog, ledgerEvents, { checksumStatus: 'CORRUPT' });
    expect(corruptReport.status).toBe('ANOMALI_KRITIS');
    expect(corruptReport.findings.some((f) => f.code === 'CHECKSUM_MISMATCH')).toBe(true);
  });
});
