import { describe, expect, it } from 'vitest';
import { buildDepositCycles } from '@/domain/deposit-cycles';
import { calculatePeriodSummary, runStoreFinancialEngine, type CatalogProduct } from '@/engine/v1/engineBridge';
import { migrateLegacyPayload, type TokoSakalaPayload } from '@/storage/types';
import type { ProductItem, UnifiedHistoryItem } from '@/screens/appShared';
import {
  formatDateWib,
  formatIdrText,
  sanitizeFilenamePart,
  sanitizeSpreadsheetText,
} from '@/utils/exportReports';

function buildFixture() {
  const catalog: ProductItem[] = [
    {
      id: 'prod-1',
      name: 'Mie Suksess Ayam Kecap',
      category: 'Makanan',
      unit: 'dus (24 pcs)',
      packSize: 24,
      costPerPack: 60000,
      sellingPricePerUnit: 7000,
      icon: '🍜',
      active: true,
    },
    {
      id: 'prod-evil',
      name: '=HYPERLINK("https://example.com","Kopi")',
      category: 'Minuman',
      unit: 'pcs',
      packSize: 1,
      costPerPack: null,
      sellingPricePerUnit: 5000,
      icon: '☕',
      active: true,
    },
  ];

  const payload: TokoSakalaPayload = {
    ...migrateLegacyPayload(null),
    products: catalog.map((p) => ({
      ...p,
      active: p.active ?? true,
    })),
    purchaseRecords: [
      {
        id: 'pur-1',
        productId: 'prod-1',
        occurredAt: '2026-12-01T08:00:00.000Z',
        packs: 2,
        unitsPerPack: 24,
        totalCost: 120000,
        sourceMoney: 'SETORAN',
      },
    ],
    stockMovements: [
      {
        id: 'mov-open-evil',
        productId: 'prod-evil',
        occurredAt: '2026-12-01T09:00:00.000Z',
        type: 'CHECK_ADJUSTMENT',
        quantity: 20,
        unit: 'pcs',
      },
      {
        id: 'mov-check-1',
        productId: 'prod-1',
        occurredAt: '2026-12-02T14:00:00.000Z',
        type: 'CHECK_ADJUSTMENT',
        quantity: 38,
        unit: 'pcs',
      },
      {
        id: 'mov-check-evil',
        productId: 'prod-evil',
        occurredAt: '2026-12-02T14:05:00.000Z',
        type: 'CHECK_ADJUSTMENT',
        quantity: 16,
        unit: 'pcs',
      },
    ],
    salesRecords: [],
    expenses: [
      {
        id: 'exp-1',
        occurredAt: '2026-12-02T10:00:00.000Z',
        description: 'Gas LPG',
        amount: 22000,
        sourceMoney: 'LACI',
      },
    ],
    otherIncomes: [
      {
        id: 'inc-1',
        occurredAt: '2026-12-02T12:00:00.000Z',
        name: 'Jasa Seduh',
        nominal: 2000,
        quantity: 5,
        totalAmount: 10000,
      },
    ],
    deposits: [
      {
        id: 'dep-1',
        occurredAt: '2026-12-02T20:00:00.000Z',
        expectedAmount: 78000,
        receivedAmount: 78000,
        discrepancy: 0,
        notes: 'Setoran hari pertama cocok',
      },
    ],
    ownerWithdrawals: [
      {
        id: 'wd-1',
        occurredAt: '2026-12-03T09:00:00.000Z',
        amount: 20000,
        notes: 'Keperluan pribadi',
      },
    ],
    closedPeriods: [],
    corrections: [],
  };

  const catalogForCore: CatalogProduct[] = catalog;
  const ringkasanData = calculatePeriodSummary(
    payload,
    catalogForCore,
    '2026-12-01T00:00:00.000Z',
    '2026-12-08T23:59:59.999Z'
  );
  const laporanAsOfEngine = runStoreFinancialEngine(payload, catalogForCore, '2026-12-08T23:59:59.999Z');
  const depositCycles = buildDepositCycles(payload, catalogForCore, '2026-12-08T23:59:59.999Z');
  const historyItems: UnifiedHistoryItem[] = [
    {
      id: 'hist-1',
      time: '2026-12-02T20:00:00.000Z',
      timeMs: Date.parse('2026-12-02T20:00:00.000Z'),
      type: 'setoran',
      typeLabel: 'Setoran',
      summary: 'Setoran #1 dari kasir',
      nominal: 78000,
      nominalText: 'Rp 78.000',
      detailTitle: 'Setoran #1',
      detailFormula: 'Seharusnya Rp 78.000 vs Diterima Rp 78.000',
      detailRows: [{ label: 'Selisih', value: 'Rp 0' }],
      detailNote: '+Notes aman',
    },
  ];

  return {
    catalog,
    ringkasanData,
    laporanAsOfEngine,
    depositCycles,
    historyItems,
    hasRecordedStock: () => true,
  };
}

describe('PDF & XLSX report export engine', () => {
  it('sanitizes formula-injection prefixes in spreadsheet text cells while leaving normal labels clean', () => {
    expect(sanitizeSpreadsheetText('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeSpreadsheetText('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeSpreadsheetText('-100')).toBe("'-100");
    expect(sanitizeSpreadsheetText('@SUM(1,2)')).toBe("'@SUM(1,2)");
    expect(sanitizeSpreadsheetText('  =1+1')).toBe("'  =1+1");
    expect(sanitizeSpreadsheetText('Mie Suksess 70g')).toBe('Mie Suksess 70g');
    expect(sanitizeFilenamePart('Desember 2026 / Minggu #1')).toBe('Desember-2026-Minggu-1');
  });

  it('formats IDR currency and WIB timestamps deterministically for reports', () => {
    expect(formatIdrText(78000)).toBe('Rp 78.000');
    expect(formatIdrText(-15000)).toBe('-Rp 15.000');
    expect(formatDateWib('2026-12-02T14:00:00.000Z')).toMatch(/2026/);
    expect(formatDateWib('2026-12-02T14:00:00.000Z')).toContain('21');
  });

  // Binary XLSX/PDF generation loads exceljs, jspdf, and jspdf-autotable dynamically from jsDelivr CDN ESM in the browser.
  it.skip('builds a multi-sheet XLSX workbook with real Excel formulas in browser runtime', () => {
    void buildFixture;
  });

  it.skip('orders Riwayat XLSX sheets according to viewMode in browser runtime', () => {
    void buildFixture;
  });

  it.skip('generates valid PDF documents for Laporan, Riwayat, and Deposit Receipt in browser runtime', () => {
    void buildFixture;
  });
});
