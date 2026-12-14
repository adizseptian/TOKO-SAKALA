import { describe, expect, it } from 'vitest';
import { runForensicAudit, sanitizePayloadForCalculation } from '@/domain/forensic-audit';
import type { LedgerEvent } from '@/domain/eventMapper';
import type { CatalogProduct } from '@/engine/v1/engineBridge';
import { migrateLegacyPayload, type TokoSakalaPayload } from '@/storage/types';

function makeBasePayload(): { payload: TokoSakalaPayload; catalog: CatalogProduct[] } {
  const catalog: CatalogProduct[] = [
    {
      id: 'prod-1',
      name: 'Indomie Goreng',
      category: 'Makanan',
      unit: 'dus (40 pcs)',
      packSize: 40,
      costPerPack: 100000,
      sellingPricePerUnit: 3500,
      icon: '🍜',
      active: true,
    },
  ];
  const payload: TokoSakalaPayload = {
    ...migrateLegacyPayload(null),
    products: catalog.map((p) => ({ ...p, active: true })),
    purchaseRecords: [
      {
        id: 'pur-1',
        productId: 'prod-1',
        occurredAt: '2026-12-01T08:00:00.000Z',
        packs: 1,
        unitsPerPack: 40,
        totalCost: 100000,
        sourceMoney: 'SETORAN',
      },
    ],
    stockMovements: [
      {
        id: 'mov-1',
        productId: 'prod-1',
        occurredAt: '2026-12-01T18:00:00.000Z',
        type: 'CHECK_ADJUSTMENT',
        quantity: 30,
        unit: 'pcs',
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        occurredAt: '2026-12-01T12:00:00.000Z',
        description: 'Plastik',
        amount: 5000,
        sourceMoney: 'LACI',
      },
    ],
    otherIncomes: [
      {
        id: 'inc-1',
        occurredAt: '2026-12-01T13:00:00.000Z',
        name: 'Jasa Seduh',
        nominal: 2000,
        quantity: 2,
        totalAmount: 4000,
      },
    ],
  };
  return { payload, catalog };
}

describe('Forensic Audit & Quarantine Engine', () => {
  it('returns BERSIH for clean, internally consistent data', () => {
    const { payload, catalog } = makeBasePayload();
    const report = runForensicAudit(payload, catalog, [], { checksumStatus: 'VALID' });

    expect(report.status).toBe('BERSIH');
    expect(report.criticalCount).toBe(0);
    expect(report.warningCount).toBe(0);
    expect(report.quarantinedCount).toBe(0);
    expect(report.findings).toHaveLength(0);
  });

  it('quarantines duplicate IDs, invalid timestamps, and invalid numbers while normalizing math mismatches', () => {
    const { payload, catalog } = makeBasePayload();

    // Inject anomalies
    payload.expenses.push(
      {
        id: 'exp-1', // DUPLICATE_ID
        occurredAt: '2026-12-01T12:05:00.000Z',
        description: 'Plastik duplikat',
        amount: 5000,
        sourceMoney: 'LACI',
      },
      {
        id: 'exp-bad-time',
        occurredAt: 'bukan-tanggal',
        description: 'Tanggal rusak',
        amount: 4000,
        sourceMoney: 'LACI',
      },
      {
        id: 'exp-bad-num',
        occurredAt: '2026-12-01T14:00:00.000Z',
        description: 'Nominal negatif',
        amount: -1000,
        sourceMoney: 'LACI',
      }
    );

    // OtherIncome math mismatch (nominal 3000 x qty 3 = 9000, stored 7500)
    payload.otherIncomes.push({
      id: 'inc-mismatch',
      occurredAt: '2026-12-01T15:00:00.000Z',
      name: 'Titip Jual',
      nominal: 3000,
      quantity: 3,
      totalAmount: 7500,
    });

    // Deposit discrepancy math mismatch
    payload.deposits.push({
      id: 'dep-mismatch',
      occurredAt: '2026-12-01T20:00:00.000Z',
      expectedAmount: 20000,
      receivedAmount: 18000,
      discrepancy: 0, // should be -2000
      notes: 'Selisih salah simpan',
    });

    const { sanitized, report } = sanitizePayloadForCalculation(payload, catalog);

    expect(report.status).toBe('ANOMALI_KRITIS');
    expect(report.quarantinedCount).toBe(3);
    expect(report.findings.some((f) => f.code === 'DUPLICATE_ID' && f.quarantined)).toBe(true);
    expect(report.findings.some((f) => f.code === 'INVALID_TIMESTAMP' && f.quarantined)).toBe(true);
    expect(report.findings.some((f) => f.code === 'INVALID_NUMBER' && f.quarantined)).toBe(true);
    expect(report.findings.some((f) => f.code === 'MATH_MISMATCH' && f.recordId === 'inc-mismatch')).toBe(true);
    expect(report.findings.some((f) => f.code === 'MATH_MISMATCH' && f.recordId === 'dep-mismatch')).toBe(true);

    // Quarantined expenses removed
    expect(sanitized.expenses.map((e) => e.id)).toEqual(['exp-1']);
    // Math normalized cleanly
    const fixedIncome = sanitized.otherIncomes.find((i) => i.id === 'inc-mismatch');
    expect(fixedIncome?.totalAmount).toBe(9000);
    const fixedDeposit = sanitized.deposits.find((d) => d.id === 'dep-mismatch');
    expect(fixedDeposit?.discrepancy).toBe(-2000);
  });

  it('detects near-duplicates, orphan products, broken correction links, closed period overlap, mixed sample data, checksum mismatch, and sequence gaps', () => {
    const { payload, catalog } = makeBasePayload();

    // Near duplicate expense within 5 seconds
    payload.expenses.push({
      id: 'exp-near-dup',
      occurredAt: '2026-12-01T12:00:03.000Z',
      description: 'Plastik',
      amount: 5000,
      sourceMoney: 'LACI',
    });

    // Orphan product & loss exceeds stock & mixed sample data
    payload.stockMovements.push(
      {
        id: 'mov-orphan',
        productId: 'prod-missing',
        occurredAt: '2026-12-01T19:00:00.000Z',
        type: 'LOSS_DAMAGE',
        quantity: 2,
        unit: 'pcs',
        isSample: true,
      },
      {
        id: 'mov-excess-loss',
        productId: 'prod-1',
        occurredAt: '2026-12-01T19:10:00.000Z',
        type: 'LOSS_DAMAGE',
        quantity: 50,
        unit: 'pcs',
      }
    );

    // Overlapping closed periods
    payload.closedPeriods.push(
      {
        id: 'cp-1',
        label: 'Periode 1',
        periodStart: '2026-12-01T00:00:00.000Z',
        periodEnd: '2026-12-03T23:59:59.999Z',
        closedAt: '2026-12-04T00:00:00.000Z',
        openingCashBalance: 0,
        finalCashBalance: 0,
        totalSales: 0,
        totalExpenses: 0,
        totalDeposits: 0,
        carryoverStockUnits: 10,
        varianceStatus: 'SETTLED',
        varianceAmount: 0,
        isLocked: true,
      },
      {
        id: 'cp-2',
        label: 'Periode 2 Overlap',
        periodStart: '2026-12-03T12:00:00.000Z',
        periodEnd: '2026-12-05T23:59:59.999Z',
        closedAt: '2026-12-06T00:00:00.000Z',
        openingCashBalance: 0,
        finalCashBalance: 0,
        totalSales: 0,
        totalExpenses: 0,
        totalDeposits: 0,
        carryoverStockUnits: 10,
        varianceStatus: 'SETTLED',
        varianceAmount: 0,
        isLocked: true,
      }
    );

    // Broken correction link
    payload.corrections.push({
      id: 'corr-broken',
      targetType: 'EXPENSE',
      targetId: 'non-existent-id',
      sourceEventId: 'ev-missing',
      sourceSeq: 99,
      previousValueJson: '{}',
      newValueJson: '{}',
      reason: 'Uji',
      authorizedBy: 'Pemilik',
      occurredAt: '2026-12-02T10:00:00.000Z',
    });

    const ledgerEvents: LedgerEvent[] = [
      {
        id: 'ev-1',
        seq: 1,
        kind: 'expense',
        occurredAt: '2026-12-01T12:00:00.000Z',
        idempotencyKey: 'key-12345678',
        payload: {},
      },
      {
        id: 'ev-3',
        seq: 3, // gap!
        kind: 'expense',
        occurredAt: '2026-12-01T12:00:03.000Z',
        idempotencyKey: 'key-87654321',
        payload: {},
      },
    ];

    const report = runForensicAudit(payload, catalog, ledgerEvents, { checksumStatus: 'CORRUPT' });
    const codes = new Set(report.findings.map((f) => f.code));

    expect(codes.has('CHECKSUM_MISMATCH')).toBe(true);
    expect(codes.has('NEAR_DUPLICATE')).toBe(true);
    expect(codes.has('ORPHAN_PRODUCT')).toBe(true);
    expect(codes.has('LOSS_EXCEEDS_STOCK')).toBe(true);
    expect(codes.has('CLOSED_PERIOD_ANOMALY')).toBe(true);
    expect(codes.has('BROKEN_CORRECTION_LINK')).toBe(true);
    expect(codes.has('MIXED_SAMPLE_DATA')).toBe(true);
    expect(codes.has('SEQUENCE_GAP')).toBe(true);
    expect(report.findingsByRecordId.has('exp-near-dup')).toBe(true);
  });
});
