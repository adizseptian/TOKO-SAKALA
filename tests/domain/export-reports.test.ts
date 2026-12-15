import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildDepositCycles } from '@/domain/deposit-cycles';
import { calculatePeriodSummary, runStoreFinancialEngine, type CatalogProduct } from '@/engine/v1/engineBridge';
import { migrateLegacyPayload, type TokoSakalaPayload } from '@/storage/types';
import type { ProductItem, UnifiedHistoryItem } from '@/screens/appShared';
import {
  buildDepositReceiptPdfBytes,
  buildLaporanPdfBytes,
  buildLaporanXlsxBuffer,
  buildRiwayatPdfBytes,
  buildRiwayatXlsxBuffer,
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

  it('builds a multi-sheet XLSX workbook with real Excel formulas, Rupiah formatting, unknown-cost preservation, and sanitized names', async () => {
    const fixture = buildFixture();
    const xlsxBytes = await buildLaporanXlsxBuffer({
      periodLabel: 'Desember 2026',
      periodKind: 'BULAN',
      ringkasanData: fixture.ringkasanData,
      laporanAsOfEngine: fixture.laporanAsOfEngine,
      catalogList: fixture.catalog,
      depositCycles: fixture.depositCycles,
      historyItems: fixture.historyItems,
      hasRecordedStock: fixture.hasRecordedStock,
      exportedAt: new Date('2026-12-08T10:00:00.000Z'),
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxBytes.buffer as ArrayBuffer);

    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      'Ringkasan Keuangan',
      'Siklus Setoran',
      'Stok & Nilai Barang',
      'Riwayat Catatan',
    ]);

    const summarySheet = wb.getWorksheet('Ringkasan Keuangan')!;
    const omzetCell = summarySheet.getCell('C13');
    const saldoAkhirTokoCell = summarySheet.getCell('C15');
    const barangRusakCell = summarySheet.getCell('C11');
    const selisihSetoranCell = summarySheet.getCell('C21');
    const mitraCashInHandCell = summarySheet.getCell('C23');
    const sisaSaldoBelanjaCell = summarySheet.getCell('C30');
    const estimasiKeuntunganCell = summarySheet.getCell('C33');
    expect((omzetCell.value as ExcelJS.CellFormulaValue).formula).toBe('C6+C7-C8-C9-C11-C12');
    expect((saldoAkhirTokoCell.value as ExcelJS.CellFormulaValue).formula).toBe('C6+C7-C8-C9-C11-C12');
    expect((saldoAkhirTokoCell.value as ExcelJS.CellFormulaValue).result).toBe(
      (omzetCell.value as ExcelJS.CellFormulaValue).result
    );
    expect(summarySheet.getCell('A15').value).toBe('Saldo Akhir Toko');
    expect(summarySheet.getCell('A11').value).toBe('Barang Rusak (Harga Jual)');
    expect(barangRusakCell.value).toBe(0);
    expect(summarySheet.getCell('C15').font?.name).toBe('Arial');
    expect(summarySheet.pageSetup.fitToWidth).toBe(1);
    expect((selisihSetoranCell.value as ExcelJS.CellFormulaValue).formula).toBe('C20-C19');
    expect(summarySheet.getCell('A23').value).toBe('Uang Kas di Tangan Pemilik (Mitra -> Owner)');
    expect((mitraCashInHandCell.value as ExcelJS.CellFormulaValue).formula).toBe('C20-C22');
    expect((mitraCashInHandCell.value as ExcelJS.CellFormulaValue).result).toBe(58000);
    expect(summarySheet.getCell('A30').value).toBe('Sisa Saldo Setelah Belanja Toko');
    expect(typeof sisaSaldoBelanjaCell.value).toBe('number');
    expect((estimasiKeuntunganCell.value as ExcelJS.CellFormulaValue).formula).toBe('C31-C32');
    expect(omzetCell.numFmt).toContain('"Rp "');

    const depositSheet = wb.getWorksheet('Siklus Setoran')!;
    expect(depositSheet.pageSetup.orientation).toBe('landscape');
    expect(depositSheet.getCell('B5').value).toBe('Berjalan (Menunggu Setor)');
    expect(depositSheet.getCell('I5').value).toBeNull();
    expect(depositSheet.getCell('J5').value).toBeNull();

    const stockSheet = wb.getWorksheet('Stok & Nilai Barang')!;
    expect(stockSheet.getCell('B5').value).toBe('Mie Suksess Ayam Kecap');
    expect(stockSheet.getCell('B6').value).toBe(`'=HYPERLINK("https://example.com","Kopi")`);
    expect(stockSheet.getCell('G6').value).toBe('Belum diketahui');
    expect(stockSheet.getCell('I6').value).toBe('Belum diketahui');
    expect((stockSheet.getCell('J7').value as ExcelJS.CellFormulaValue).formula).toBe('SUM(J5:J6)');

    const historySheet = wb.getWorksheet('Riwayat Catatan')!;
    expect(historySheet.getCell('G5').value).toBe("'+Notes aman");
  });

  it('orders Riwayat XLSX sheets according to viewMode', async () => {
    const fixture = buildFixture();
    const siklusFirst = await buildRiwayatXlsxBuffer({
      viewMode: 'siklus',
      filterLabel: 'Semua',
      searchQuery: '',
      depositCycles: fixture.depositCycles,
      historyItems: fixture.historyItems,
    });
    const wb1 = new ExcelJS.Workbook();
    await wb1.xlsx.load(siklusFirst.buffer as ArrayBuffer);
    expect(wb1.worksheets.map((ws) => ws.name)).toEqual(['Siklus Setoran', 'Riwayat Catatan']);

    const tabelFirst = await buildRiwayatXlsxBuffer({
      viewMode: 'tabel',
      filterLabel: 'Setoran',
      searchQuery: 'kasir',
      depositCycles: fixture.depositCycles,
      historyItems: fixture.historyItems,
    });
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(tabelFirst.buffer as ArrayBuffer);
    expect(wb2.worksheets.map((ws) => ws.name)).toEqual(['Riwayat Catatan', 'Siklus Setoran']);
  });

  it('generates valid PDF documents for Laporan, Riwayat, and Deposit Receipt', async () => {
    const fixture = buildFixture();

    const laporanPdf = await buildLaporanPdfBytes({
      periodLabel: 'Desember 2026',
      periodKind: 'BULAN',
      ringkasanData: fixture.ringkasanData,
      laporanAsOfEngine: fixture.laporanAsOfEngine,
      catalogList: fixture.catalog,
      depositCycles: fixture.depositCycles,
      historyItems: fixture.historyItems,
      hasRecordedStock: fixture.hasRecordedStock,
    });
    expect(Buffer.from(laporanPdf.slice(0, 5)).toString('ascii')).toBe('%PDF-');
    expect(laporanPdf.byteLength).toBeGreaterThan(1500);

    const riwayatPdf = await buildRiwayatPdfBytes({
      viewMode: 'tabel',
      filterLabel: 'Semua',
      searchQuery: '',
      depositCycles: fixture.depositCycles,
      historyItems: fixture.historyItems,
    });
    expect(Buffer.from(riwayatPdf.slice(0, 5)).toString('ascii')).toBe('%PDF-');
    expect(riwayatPdf.byteLength).toBeGreaterThan(1200);

    const receiptPdf = await buildDepositReceiptPdfBytes({
      depositNumber: 1,
      occurredAt: '2026-12-02T20:00:00.000Z',
      expectedAmount: 78000,
      receivedAmount: 78000,
      discrepancy: 0,
      grossSalesAfterDiscount: 90000,
      otherIncomeTotal: 10000,
      expensesLaci: 22000,
      notes: 'Cocok',
    });
    expect(Buffer.from(receiptPdf.slice(0, 5)).toString('ascii')).toBe('%PDF-');
    expect(receiptPdf.byteLength).toBeGreaterThan(1000);
  });
});
