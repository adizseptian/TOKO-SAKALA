import type {
  AutoTableCellHookData,
  AutoTableFn,
  ExcelCellFormulaValue,
  ExcelJsStatic,
  ExcelRowLike,
  ExcelWorkbookLike,
  ExcelWorksheetLike,
  JsPdfConstructor,
  JsPdfLike,
} from '@/types/external-parsers';
import type { DepositCycleSummary } from '@/domain/deposit-cycles';
import type { ForensicAuditReport } from '@/domain/forensic-audit';
import type { DateRangePeriodSummary, StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import type { ProductItem, UnifiedHistoryItem } from '@/screens/appShared';
import {
  SAKALA_REPORT_LOGO_BASE64,
  SAKALA_REPORT_LOGO_DATA_URL,
} from './sakalaLogoBase64';

const workbookLogoImageCache = new WeakMap<ExcelWorkbookLike, number>();

function getWorkbookLogoImageId(workbook: ExcelWorkbookLike): number | null {
  const existing = workbookLogoImageCache.get(workbook);
  if (existing !== undefined) return existing;
  if (typeof workbook.addImage !== 'function') return null;
  const imageId = workbook.addImage({
    base64: SAKALA_REPORT_LOGO_BASE64,
    extension: 'png',
  });
  workbookLogoImageCache.set(workbook, imageId);
  return imageId;
}

const IDR_NUM_FMT = '"Rp "#,##0;-"Rp "#,##0;"Rp 0"';
const QTY_NUM_FMT = '#,##0" pcs"';
const INT_NUM_FMT = '#,##0';

const EMERALD_DARK = 'FF064E3B';
const EMERALD_HEADER = 'FF047857';
const EMERALD_TINT = 'FFECFDF5';
const SLATE_HEAD_BG = 'FFF1F5F9';
const SLATE_TEXT = 'FF0F172A';
const BORDER_HEX = 'FFCBD5E1';

const PDF_EMERALD: [number, number, number] = [4, 120, 87];
const PDF_EMERALD_DARK: [number, number, number] = [6, 78, 59];
const PDF_SLATE: [number, number, number] = [15, 23, 42];
const PDF_MUTED: [number, number, number] = [71, 85, 105];
const PDF_TINT_BG: [number, number, number] = [240, 253, 244];
const PDF_ALT_BG: [number, number, number] = [248, 250, 252];
const PDF_RED: [number, number, number] = [185, 28, 28];

interface JsPdfWithAutoTable extends JsPdfLike {
  lastAutoTable?: { finalY?: number };
}

export interface LaporanExportInput {
  periodLabel: string;
  periodKind: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN';
  ringkasanData: DateRangePeriodSummary;
  laporanAsOfEngine: StoreFinancialSummary;
  catalogList: ProductItem[];
  depositCycles: DepositCycleSummary[];
  historyItems: UnifiedHistoryItem[];
  hasRecordedStock: (productId: string) => boolean;
  forensicReport?: ForensicAuditReport;
  exportedAt?: Date;
}

export interface RiwayatExportInput {
  viewMode: 'siklus' | 'kartu' | 'tabel';
  filterLabel: string;
  searchQuery: string;
  depositCycles: DepositCycleSummary[];
  historyItems: UnifiedHistoryItem[];
  forensicReport?: ForensicAuditReport;
  exportedAt?: Date;
}

/**
 * Guards text strings against spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function sanitizeSpreadsheetText(raw: string | null | undefined): string {
  const value = String(raw ?? '');
  if (!value) return '';
  if (/^[\t\r ]*[=+\-@]/.test(value) || /^[\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function sanitizeFilenamePart(raw: string): string {
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'laporan';
}

export function formatIdrText(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(safe));
  return safe < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

export function formatDateWib(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

function getDateStamp(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d);
  return parts;
}

const EXCELJS_CDN_URL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/+esm';

async function loadExcelJs(): Promise<ExcelJsStatic> {
  const mod = (await import(/* @vite-ignore */ EXCELJS_CDN_URL)) as {
    default?: ExcelJsStatic;
    Workbook?: ExcelJsStatic['Workbook'];
  };
  const candidate =
    mod.default ??
    (typeof mod.Workbook === 'function' ? (mod as ExcelJsStatic) : undefined) ??
    (globalThis as unknown as { ExcelJS?: ExcelJsStatic }).ExcelJS;
  if (!candidate || typeof candidate.Workbook !== 'function') {
    throw new Error('Modul ExcelJS tidak dapat dimuat dari CDN.');
  }
  return candidate;
}

const JSPDF_CDN_URL = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm';
const JSPDF_AUTOTABLE_CDN_URL = 'https://cdn.jsdelivr.net/npm/jspdf-autotable@5.0.9/+esm';

async function loadPdfTools(): Promise<{ JsPDF: JsPdfConstructor; autoTable: AutoTableFn }> {
  const [jspdfMod, autoTableMod] = await Promise.all([
    import(/* @vite-ignore */ JSPDF_CDN_URL) as Promise<{
      jsPDF?: JsPdfConstructor;
      default?: JsPdfConstructor | { jsPDF?: JsPdfConstructor };
    }>,
    import(/* @vite-ignore */ JSPDF_AUTOTABLE_CDN_URL) as Promise<{
      default?: AutoTableFn;
      autoTable?: AutoTableFn;
    }>,
  ]);
  const JsPDF =
    jspdfMod.jsPDF ??
    (typeof jspdfMod.default === 'function' ? jspdfMod.default : jspdfMod.default?.jsPDF);
  const autoTable = autoTableMod.default ?? autoTableMod.autoTable;
  if (typeof JsPDF !== 'function' || typeof autoTable !== 'function') {
    throw new Error('Modul PDF tidak dapat dimuat dari CDN.');
  }
  return { JsPDF, autoTable };
}

export function triggerBlobDownload(bytes: Uint8Array | ArrayBuffer, filename: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Unduhan file hanya tersedia di browser.');
  }
  const normalizedBytes = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);
  const blob = new Blob([normalizedBytes.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}

const AMBER_TINT = 'FFFFFBEB';
const AMBER_TEXT = 'FF92400E';

function applySheetPageSetup(
  sheet: ExcelWorksheetLike,
  orientation: 'portrait' | 'landscape'
): void {
  sheet.pageSetup = {
    paperSize: 9,
    orientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.4,
      right: 0.4,
      top: 0.5,
      bottom: 0.5,
      header: 0.25,
      footer: 0.25,
    },
  };
}

function styleBannerRow(
  sheet: ExcelWorksheetLike,
  rowIndex: number,
  colCount: number,
  title: string,
  subtitle?: string
): void {
  const lastColLetter = sheet.getColumn(colCount).letter;
  sheet.mergeCells(`A${rowIndex}:${lastColLetter}${rowIndex}`);
  const row = sheet.getRow(rowIndex);
  row.height = 34;
  const cell = row.getCell(1);
  cell.value = sanitizeSpreadsheetText(title);
  cell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EMERALD_DARK } };

  const logoImageId = getWorkbookLogoImageId(sheet.workbook);
  if (logoImageId !== null && typeof sheet.addImage === 'function') {
    sheet.addImage(logoImageId, {
      tl: { col: 0.14, row: rowIndex - 1 + 0.18 },
      ext: { width: 28, height: 28 },
    });
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 5 };
  } else {
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  }

  if (subtitle) {
    const subRowIdx = rowIndex + 1;
    sheet.mergeCells(`A${subRowIdx}:${lastColLetter}${subRowIdx}`);
    const subRow = sheet.getRow(subRowIdx);
    subRow.height = 20;
    const subCell = subRow.getCell(1);
    subCell.value = sanitizeSpreadsheetText(subtitle);
    subCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: EMERALD_DARK } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EMERALD_TINT } };
    subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  }
}

function styleTableHeaderRow(row: ExcelRowLike): void {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EMERALD_HEADER } };
    cell.border = {
      top: { style: 'thin', color: { argb: BORDER_HEX } },
      bottom: { style: 'thin', color: { argb: BORDER_HEX } },
      left: { style: 'thin', color: { argb: BORDER_HEX } },
      right: { style: 'thin', color: { argb: BORDER_HEX } },
    };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
}

function styleSectionRow(sheet: ExcelWorksheetLike, rowIdx: number, colCount: number, title: string): void {
  const lastCol = sheet.getColumn(colCount).letter;
  sheet.mergeCells(`A${rowIdx}:${lastCol}${rowIdx}`);
  const row = sheet.getRow(rowIdx);
  row.height = 22;
  const cell = row.getCell(1);
  cell.value = sanitizeSpreadsheetText(title);
  cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: SLATE_TEXT } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SLATE_HEAD_BG } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
}

function applyDataRowBorder(
  row: ExcelRowLike,
  isBold = false,
  isHighlight = false,
  isInfoNote = false
): void {
  row.height = 21;
  row.eachCell((cell) => {
    cell.font = {
      name: 'Arial',
      size: 10,
      bold: isBold,
      color: { argb: isHighlight ? EMERALD_DARK : isInfoNote ? AMBER_TEXT : SLATE_TEXT },
    };
    if (isHighlight) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EMERALD_TINT } };
    } else if (isInfoNote) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AMBER_TINT } };
    }
    cell.border = {
      top: { style: 'thin', color: { argb: BORDER_HEX } },
      bottom: { style: 'thin', color: { argb: BORDER_HEX } },
      left: { style: 'thin', color: { argb: BORDER_HEX } },
      right: { style: 'thin', color: { argb: BORDER_HEX } },
    };
    if (!cell.alignment?.horizontal) {
      cell.alignment = { vertical: 'middle' };
    }
  });
}

function appendDepositCyclesSheet(
  workbook: ExcelWorkbookLike,
  depositCycles: DepositCycleSummary[],
  subtitle: string
): void {
  const sheet = workbook.addWorksheet('Siklus Setoran', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  applySheetPageSetup(sheet, 'landscape');
  sheet.columns = [
    { width: 22 }, // 1: Siklus
    { width: 24 }, // 2: Status
    { width: 28 }, // 3: Periode
    { width: 14 }, // 4: Terjual
    { width: 19 }, // 5: Penjualan Kotor
    { width: 18 }, // 6: Jasa / Lainnya
    { width: 18 }, // 7: Biaya Laci
    { width: 20 }, // 8: Seharusnya
    { width: 20 }, // 9: Setoran Mitra
    { width: 19 }, // 10: Selisih
    { width: 22 }, // 11: Barang Rusak (Harga Jual)
    { width: 15 }, // 12: Sisa Stok
    { width: 20 }, // 13: Nilai Jual Stok
    { width: 32 }, // 14: Catatan
  ];
  styleBannerRow(sheet, 1, 14, 'TOKO SAKALA — RINGKASAN SIKLUS SETORAN', subtitle);

  const headRow = sheet.getRow(4);
  headRow.values = [
    'Siklus Setoran',
    'Status',
    'Rentang Waktu',
    'Terjual (pcs)',
    'Penjualan Kotor',
    'Pemasukan Lain',
    'Biaya Laci',
    'Setoran Seharusnya',
    'Setoran Mitra',
    'Selisih',
    'Barang Rusak (Harga Jual)',
    'Sisa Stok',
    'Nilai Jual Stok',
    'Catatan',
  ];
  styleTableHeaderRow(headRow);
  for (let c = 4; c <= 13; c += 1) {
    headRow.getCell(c).alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
  }

  const ordered = [...depositCycles].reverse();
  const startRow = 5;
  ordered.forEach((cycle, index) => {
    const r = startRow + index;
    const row = sheet.getRow(r);
    const statusLabel =
      cycle.depositStatus === 'BERJALAN'
        ? 'Berjalan (Menunggu Setor)'
        : cycle.depositStatus === 'COCOK'
          ? 'Cocok'
          : cycle.depositStatus === 'KURANG'
            ? 'Kurang Setor'
            : 'Lebih Setor';
    const rangeLabel = `${cycle.startAt ? formatDateWib(cycle.startAt) : 'Awal toko'} - ${cycle.endAt ? formatDateWib(cycle.endAt) : 'Sekarang'}`;

    row.getCell(1).value = sanitizeSpreadsheetText(
      cycle.isCurrent ? `Siklus Berjalan (#${cycle.cycleNumber})` : `Setoran #${cycle.cycleNumber}`
    );
    row.getCell(2).value = statusLabel;
    row.getCell(3).value = sanitizeSpreadsheetText(rangeLabel);
    row.getCell(4).value = cycle.soldUnits;
    row.getCell(4).numFmt = QTY_NUM_FMT;
    row.getCell(5).value = cycle.grossSales;
    row.getCell(5).numFmt = IDR_NUM_FMT;
    row.getCell(6).value = cycle.otherIncomeTotal;
    row.getCell(6).numFmt = IDR_NUM_FMT;
    row.getCell(7).value = cycle.expensesLaci;
    row.getCell(7).numFmt = IDR_NUM_FMT;
    row.getCell(8).value = cycle.expectedDeposit;
    row.getCell(8).numFmt = IDR_NUM_FMT;
    row.getCell(9).value = cycle.receivedAmount !== null ? cycle.receivedAmount : null;
    row.getCell(9).numFmt = IDR_NUM_FMT;
    row.getCell(10).value =
      cycle.receivedAmount !== null
        ? {
            formula: `I${r}-H${r}`,
            result: cycle.discrepancy ?? 0,
          }
        : null;
    row.getCell(10).numFmt = IDR_NUM_FMT;
    row.getCell(11).value = cycle.damageLossRetail;
    row.getCell(11).numFmt = IDR_NUM_FMT;
    row.getCell(12).value = cycle.endingUnits;
    row.getCell(12).numFmt = QTY_NUM_FMT;
    row.getCell(13).value = cycle.endingRetailValue;
    row.getCell(13).numFmt = IDR_NUM_FMT;
    row.getCell(14).value = sanitizeSpreadsheetText(cycle.depositNotes || '-');

    applyDataRowBorder(row, false, cycle.isCurrent);
    for (let c = 4; c <= 13; c += 1) {
      row.getCell(c).alignment = { vertical: 'middle', horizontal: 'right' };
    }
  });

  if (ordered.length > 0) {
    const endRow = startRow + ordered.length - 1;
    const totalRow = sheet.getRow(endRow + 1);
    totalRow.getCell(1).value = 'TOTAL SELURUH SIKLUS';
    totalRow.getCell(4).value = { formula: `SUM(D${startRow}:D${endRow})` };
    totalRow.getCell(4).numFmt = QTY_NUM_FMT;
    totalRow.getCell(5).value = { formula: `SUM(E${startRow}:E${endRow})` };
    totalRow.getCell(5).numFmt = IDR_NUM_FMT;
    totalRow.getCell(6).value = { formula: `SUM(F${startRow}:F${endRow})` };
    totalRow.getCell(6).numFmt = IDR_NUM_FMT;
    totalRow.getCell(7).value = { formula: `SUM(G${startRow}:G${endRow})` };
    totalRow.getCell(7).numFmt = IDR_NUM_FMT;
    totalRow.getCell(8).value = { formula: `SUM(H${startRow}:H${endRow})` };
    totalRow.getCell(8).numFmt = IDR_NUM_FMT;
    totalRow.getCell(9).value = { formula: `SUM(I${startRow}:I${endRow})` };
    totalRow.getCell(9).numFmt = IDR_NUM_FMT;
    totalRow.getCell(10).value = { formula: `SUM(J${startRow}:J${endRow})` };
    totalRow.getCell(10).numFmt = IDR_NUM_FMT;
    totalRow.getCell(11).value = { formula: `SUM(K${startRow}:K${endRow})` };
    totalRow.getCell(11).numFmt = IDR_NUM_FMT;
    applyDataRowBorder(totalRow, true, true);
    for (let c = 4; c <= 13; c += 1) {
      totalRow.getCell(c).alignment = { vertical: 'middle', horizontal: 'right' };
    }
  }
}

function appendHistorySheet(
  workbook: ExcelWorkbookLike,
  historyItems: UnifiedHistoryItem[],
  subtitle: string
): void {
  const sheet = workbook.addWorksheet('Riwayat Catatan', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  applySheetPageSetup(sheet, 'landscape');
  sheet.columns = [
    { width: 22 }, // Waktu
    { width: 16 }, // Jenis
    { width: 38 }, // Ringkasan
    { width: 20 }, // Nilai Text
    { width: 18 }, // Nominal (Rp)
    { width: 34 }, // Rumus / Detail
    { width: 32 }, // Catatan
  ];
  styleBannerRow(sheet, 1, 7, 'TOKO SAKALA — ARSIP RIWAYAT CATATAN', subtitle);

  const headRow = sheet.getRow(4);
  headRow.values = ['Waktu (WIB)', 'Jenis', 'Ringkasan Transaksi', 'Status / Tampilan Nilai', 'Nominal (Rp)', 'Rumus / Keterangan', 'Catatan'];
  styleTableHeaderRow(headRow);
  headRow.getCell(5).alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };

  const startRow = 5;
  historyItems.forEach((item, index) => {
    const r = startRow + index;
    const row = sheet.getRow(r);
    const hasMoney = item.nominalText.includes('Rp') && Number.isFinite(item.nominal) && item.nominal !== 0;

    row.getCell(1).value = sanitizeSpreadsheetText(formatDateWib(item.time));
    row.getCell(2).value = sanitizeSpreadsheetText(item.typeLabel);
    row.getCell(3).value = sanitizeSpreadsheetText(item.summary);
    row.getCell(4).value = sanitizeSpreadsheetText(item.nominalText);
    if (hasMoney) {
      row.getCell(5).value = item.nominal;
      row.getCell(5).numFmt = IDR_NUM_FMT;
    } else {
      row.getCell(5).value = '-';
    }
    row.getCell(6).value = sanitizeSpreadsheetText(item.detailFormula || item.detailTitle || '-');
    row.getCell(7).value = sanitizeSpreadsheetText(item.detailNote || '-');

    applyDataRowBorder(row, false, false);
    row.getCell(5).alignment = { vertical: 'middle', horizontal: hasMoney ? 'right' : 'center' };
  });
}

function appendForensicSheet(
  workbook: ExcelWorkbookLike,
  report: ForensicAuditReport,
  subtitle: string
): void {
  const sheet = workbook.addWorksheet('Audit Forensik', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  applySheetPageSetup(sheet, 'landscape');
  sheet.columns = [
    { width: 12 }, // Tingkat
    { width: 24 }, // Kode
    { width: 18 }, // Koleksi
    { width: 22 }, // ID Catatan
    { width: 32 }, // Judul Temuan
    { width: 52 }, // Penjelasan
    { width: 16 }, // Karantina
  ];
  styleBannerRow(
    sheet,
    1,
    7,
    `TOKO SAKALA — AUDIT FORENSIK DATA (${report.status})`,
    `${subtitle} · Diperiksa: ${report.totalRecordsChecked} catatan · Kritis: ${report.criticalCount} · Peringatan: ${report.warningCount} · Karantina: ${report.quarantinedCount}`
  );

  const headRow = sheet.getRow(4);
  headRow.values = ['Tingkat', 'Kode Anomali', 'Koleksi', 'ID Catatan', 'Temuan', 'Keterangan', 'Karantina'];
  styleTableHeaderRow(headRow);

  if (report.findings.length === 0) {
    const cleanRow = sheet.getRow(5);
    cleanRow.getCell(1).value = 'BERSIH';
    cleanRow.getCell(2).value = '-';
    cleanRow.getCell(3).value = 'Seluruh Ledger';
    cleanRow.getCell(4).value = '-';
    cleanRow.getCell(5).value = 'Tidak ditemukan anomali atau duplikasi';
    cleanRow.getCell(6).value = `Seluruh ${report.totalRecordsChecked} catatan lolos pemeriksaan integritas dan rumus.`;
    cleanRow.getCell(7).value = 'Tidak';
    applyDataRowBorder(cleanRow, true, true);
    return;
  }

  report.findings.forEach((f, idx) => {
    const row = sheet.getRow(5 + idx);
    row.getCell(1).value = f.severity;
    row.getCell(2).value = f.code;
    row.getCell(3).value = f.collection;
    row.getCell(4).value = sanitizeSpreadsheetText(f.recordId || '-');
    row.getCell(5).value = sanitizeSpreadsheetText(f.title);
    row.getCell(6).value = sanitizeSpreadsheetText(f.message);
    row.getCell(7).value = f.quarantined ? 'Dikarantina' : 'Ditandai';
    applyDataRowBorder(row, f.severity === 'CRITICAL', false, f.severity === 'WARNING');
  });
}

export async function buildLaporanXlsxBuffer(input: LaporanExportInput): Promise<Uint8Array> {
  const Excel = await loadExcelJs();
  const exportedAt = input.exportedAt ?? new Date();
  const stamp = formatDateWib(exportedAt);
  const workbook = new Excel.Workbook();
  workbook.creator = 'TOKO SAKALA';
  workbook.created = exportedAt;

  // Sheet 1: Ringkasan Keuangan
  const summarySheet = workbook.addWorksheet('Ringkasan Keuangan', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  applySheetPageSetup(summarySheet, 'portrait');
  summarySheet.columns = [
    { width: 38 },
    { width: 32 },
    { width: 22 },
    { width: 48 },
  ];

  const certaintyText =
    input.laporanAsOfEngine.certainty === 'PASTI'
      ? 'Pasti'
      : input.laporanAsOfEngine.reviewReason || 'Perlu diperiksa';

  styleBannerRow(
    summarySheet,
    1,
    4,
    'TOKO SAKALA — LAPORAN KEUANGAN & POSISI KAS',
    `Periode: ${input.periodLabel} (${input.periodKind}) · Dicetak: ${stamp} WIB · Status: ${certaintyText}`
  );

  styleSectionRow(summarySheet, 4, 4, `1. PENJUALAN, BIAYA & SALDO AKHIR TOKO (${input.periodLabel})`);
  const h1 = summarySheet.getRow(5);
  h1.values = ['Komponen', 'Cakupan', 'Nilai (Rp)', 'Rumus / Penjelasan'];
  styleTableHeaderRow(h1);
  h1.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };

  const p1Rows: Array<{
    row: number;
    label: string;
    scope: string;
    value: number | ExcelCellFormulaValue;
    note: string;
    fmt?: string;
    bold?: boolean;
    highlight?: boolean;
    infoNote?: boolean;
  }> = [
    {
      row: 6,
      label: 'Potensi Jual Total Stok',
      scope: 'Periode Terpilih',
      value: input.ringkasanData.totalStockRetailPotential,
      note: `${input.ringkasanData.totalStockUnits} pcs stok berjalan x harga jual satuan`,
    },
    {
      row: 7,
      label: 'Pemasukan Lain / Jasa',
      scope: 'Periode Terpilih',
      value: input.ringkasanData.otherIncomeTotal,
      note: 'Jasa seduh & pemasukan sampingan',
    },
    {
      row: 8,
      label: 'Biaya Operasional Murni',
      scope: 'Periode Terpilih',
      value: input.ringkasanData.expensesOperational,
      note: `Termasuk biaya laci ${formatIdrText(input.ringkasanData.expensesLaciTotal)}`,
    },
    {
      row: 9,
      label: 'Diskon Manual (Masuk Biaya)',
      scope: 'Periode Terpilih',
      value: input.ringkasanData.discountTotal.max,
      note: 'Digabungkan ke total pengeluaran operasional',
    },
    {
      row: 10,
      label: 'Total Pengeluaran (+ Diskon)',
      scope: 'Periode Terpilih',
      value: { formula: 'C8+C9', result: input.ringkasanData.expensesTotal },
      note: '= Biaya Operasional Murni + Diskon Manual',
      bold: true,
    },
    {
      row: 11,
      label: 'Barang Rusak (Harga Jual)',
      scope: 'Periode Terpilih',
      value: input.ringkasanData.damageLossRetailTotal,
      note: `${input.ringkasanData.damageUnits} pcs x harga jual satuan`,
      infoNote: true,
    },
    {
      row: 12,
      label: 'Sisa Barang di Toko',
      scope: 'Akhir Periode',
      value: input.ringkasanData.sisaBarangRetail,
      note: `${input.ringkasanData.sisaBarangUnits} pcs sisa stok x harga jual satuan`,
    },
    {
      row: 13,
      label: 'Omzet Bersih / Setoran Seharusnya',
      scope: 'Periode Terpilih',
      value: { formula: 'C6+C7-C8-C9-C11-C12', result: input.ringkasanData.omzetBersih.min },
      note: '= Potensi Jual Total Stok + Pemasukan - Biaya - Diskon - Barang Rusak - Sisa Barang',
      bold: true,
    },
    {
      row: 14,
      label: 'Setoran Mitra (Periode)',
      scope: 'Periode Terpilih',
      value: input.ringkasanData.depositsTotal,
      note: 'Uang fisik diterima pemilik dari mitra pada periode terpilih',
    },
    {
      row: 15,
      label: 'Saldo Akhir Toko',
      scope: 'Periode Terpilih',
      value: { formula: 'C13-C14', result: input.ringkasanData.saldoAkhirToko },
      note: '= Omzet Bersih - Setoran Mitra (boleh positif/surplus maupun negatif/minus)',
      bold: true,
      highlight: true,
    },
  ];

  for (const item of p1Rows) {
    const r = summarySheet.getRow(item.row);
    r.getCell(1).value = item.label;
    r.getCell(2).value = item.scope;
    r.getCell(3).value = item.value;
    r.getCell(3).numFmt = item.fmt ?? IDR_NUM_FMT;
    r.getCell(4).value = sanitizeSpreadsheetText(item.note);
    applyDataRowBorder(r, Boolean(item.bold), Boolean(item.highlight), Boolean(item.infoNote));
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
  }

  styleSectionRow(summarySheet, 17, 4, '2. REKONSILIASI SETORAN MITRA, KAS DI TANGAN & PERSEDIAAN');
  const h2 = summarySheet.getRow(18);
  h2.values = ['Komponen', 'Cakupan', 'Nilai', 'Rumus / Penjelasan'];
  styleTableHeaderRow(h2);
  h2.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };

  const p2Rows: Array<{
    row: number;
    label: string;
    scope: string;
    value: number | string | ExcelCellFormulaValue;
    fmt: string;
    note: string;
    bold?: boolean;
    highlight?: boolean;
  }> = [
    {
      row: 19,
      label: 'Setoran Seharusnya (Periode Aktif)',
      scope: 'Periode Aktif',
      value: input.laporanAsOfEngine.cumulativeExpectedDeposit,
      fmt: IDR_NUM_FMT,
      note: 'max(0, Omzet Bersih periode aktif)',
    },
    {
      row: 20,
      label: 'Setoran Mitra',
      scope: 'Periode Aktif',
      value: input.laporanAsOfEngine.totalDeposits,
      fmt: IDR_NUM_FMT,
      note: 'Akumulasi uang diterima pemilik dari mitra di periode aktif',
    },
    {
      row: 21,
      label: 'Selisih Setoran (Diterima - Seharusnya)',
      scope: 'Informasional Periode Ini',
      value: { formula: 'C20-C19', result: input.laporanAsOfEngine.depositDiscrepancy },
      fmt: IDR_NUM_FMT,
      note: 'Informasional saja — tidak memengaruhi periode/siklus berikutnya',
      bold: true,
    },
    {
      row: 22,
      label: 'Pengambilan Pribadi (Prive)',
      scope: 'Periode Aktif',
      value: input.laporanAsOfEngine.ownerWithdrawalsTotal,
      fmt: IDR_NUM_FMT,
      note: 'Penarikan pribadi pemilik dari kas toko',
    },
    {
      row: 23,
      label: 'Uang Kas di Tangan Pemilik (Mitra -> Owner)',
      scope: 'Periode Aktif',
      value: input.laporanAsOfEngine.isMitraCashInHandCalculable
        ? { formula: 'C20-C22', result: input.laporanAsOfEngine.mitraCashInHand }
        : 'Belum dihitung',
      fmt: IDR_NUM_FMT,
      note: input.laporanAsOfEngine.isMitraCashInHandCalculable
        ? '= Setoran Mitra - Prive (tidak tercampur modal belanja barang)'
        : 'Belum ada setoran kas yang diterima',
      bold: true,
      highlight: true,
    },
    {
      row: 24,
      label: 'Total Stok Tersedia (Fisik)',
      scope: 'Posisi Saat Ini',
      value: input.laporanAsOfEngine.totalAvailableUnits,
      fmt: QTY_NUM_FMT,
      note: 'Akumulasi unit seluruh produk aktif',
    },
    {
      row: 25,
      label: 'Potensi Nilai Jual Stok',
      scope: 'Posisi Saat Ini',
      value: input.laporanAsOfEngine.totalRetailInventoryValue,
      fmt: IDR_NUM_FMT,
      note: 'Total sisa stok x harga jual satuan',
      bold: true,
    },
  ];

  for (const item of p2Rows) {
    const r = summarySheet.getRow(item.row);
    r.getCell(1).value = item.label;
    r.getCell(2).value = item.scope;
    r.getCell(3).value = item.value;
    if (typeof item.value !== 'string') {
      r.getCell(3).numFmt = item.fmt;
    }
    r.getCell(4).value = sanitizeSpreadsheetText(item.note);
    applyDataRowBorder(r, Boolean(item.bold), Boolean(item.highlight));
    r.getCell(3).alignment = {
      vertical: 'middle',
      horizontal: typeof item.value === 'string' ? 'center' : 'right',
    };
  }

  styleSectionRow(summarySheet, 27, 4, '3. DIVISI ANALISA UNTUNG BY MODAL (KHUSUS · TERPISAH DARI SETORAN)');
  const h3 = summarySheet.getRow(28);
  h3.values = ['Komponen', 'Cakupan', 'Nilai (Rp)', 'Rumus / Penjelasan'];
  styleTableHeaderRow(h3);
  h3.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };

  const cumSaldoAkhir = input.laporanAsOfEngine.saldoAkhirToko;
  const hasKnownCogs = input.laporanAsOfEngine.cogsKnown > 0;
  const hasKnownStockModal = input.laporanAsOfEngine.knownInventoryValue > 0;
  const labaSetelahModalVal = input.laporanAsOfEngine.labaSetelahModal?.min ?? 0;

  const p3Rows: Array<{
    row: number;
    label: string;
    scope: string;
    value: number | string | ExcelCellFormulaValue;
    note: string;
    bold?: boolean;
  }> = [
    {
      row: 29,
      label: 'Belanja / Restok dari Kas Toko',
      scope: 'Terpisah · Analisa Modal',
      value: input.laporanAsOfEngine.purchasesFromSetoran,
      note: 'Restok barang sumber kas toko · terpisah dari Uang Kas di Tangan',
    },
    {
      row: 30,
      label: 'Sisa Saldo Setelah Belanja Toko',
      scope: 'Terpisah · Analisa Modal',
      value: input.laporanAsOfEngine.sisaDanaBelanjaUntung,
      note: '= Omzet Bersih - Belanja dari Kas Toko',
      bold: true,
    },
    {
      row: 31,
      label: 'Saldo Akhir Toko Periode Aktif',
      scope: 'Terpisah · Analisa Modal',
      value: cumSaldoAkhir,
      note: 'Acuan sebelum potongan modal barang opsional',
    },
    {
      row: 32,
      label: 'Modal Barang Terjual (Opsional)',
      scope: 'Terpisah · Analisa Modal',
      value: hasKnownCogs ? input.laporanAsOfEngine.cogsKnown : 'Belum diisi (opsional)',
      note: 'Info pemilik saja · tidak memotong setoran mitra',
    },
    {
      row: 33,
      label: 'Estimasi Keuntungan Pemilik (Opsional)',
      scope: 'Terpisah · Analisa Modal',
      value:
        hasKnownCogs && input.laporanAsOfEngine.labaSetelahModal
          ? { formula: 'C31-C32', result: labaSetelahModalVal }
          : 'Belum diisi (opsional)',
      note: '= Omzet Bersih - Modal Barang Terjual',
      bold: true,
    },
    {
      row: 34,
      label: 'Nilai Modal Stok Diketahui (Opsional)',
      scope: 'Posisi Saat Ini · Modal',
      value: hasKnownStockModal ? input.laporanAsOfEngine.knownInventoryValue : 'Belum diisi (opsional)',
      note: 'Stok dengan modal belum diisi tidak ditaksir nol',
    },
  ];

  for (const item of p3Rows) {
    const r = summarySheet.getRow(item.row);
    r.getCell(1).value = item.label;
    r.getCell(2).value = item.scope;
    r.getCell(3).value = item.value;
    if (typeof item.value !== 'string') {
      r.getCell(3).numFmt = IDR_NUM_FMT;
    }
    r.getCell(4).value = sanitizeSpreadsheetText(item.note);
    applyDataRowBorder(r, Boolean(item.bold), false);
    r.getCell(3).alignment = {
      vertical: 'middle',
      horizontal: typeof item.value === 'string' ? 'center' : 'right',
    };
  }

  // Sheet 2: Siklus Setoran
  appendDepositCyclesSheet(
    workbook,
    input.depositCycles,
    `Periode laporan: ${input.periodLabel} · Dicetak: ${stamp} WIB`
  );

  // Sheet 3: Stok & Nilai Barang
  const stockSheet = workbook.addWorksheet('Stok & Nilai Barang', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  applySheetPageSetup(stockSheet, 'landscape');
  stockSheet.columns = [
    { width: 6 },
    { width: 32 },
    { width: 16 },
    { width: 18 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 20 },
  ];
  styleBannerRow(
    stockSheet,
    1,
    10,
    'TOKO SAKALA — STOK & VALUASI BARANG',
    `Posisi stok s/d ${input.periodLabel} · Dicetak: ${stamp} WIB`
  );
  const stockHead = stockSheet.getRow(4);
  stockHead.values = [
    'No',
    'Nama Barang',
    'Kategori',
    'Status',
    'Sisa (pcs)',
    'Terjual (pcs)',
    'Modal/pcs',
    'Harga Jual',
    'Total Modal Stok',
    'Nilai Jual Stok',
  ];
  styleTableHeaderRow(stockHead);
  for (let c = 5; c <= 10; c += 1) {
    stockHead.getCell(c).alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
  }

  const activeProducts = input.catalogList.filter((p) => p.active !== false);
  const stockStartRow = 5;
  activeProducts.forEach((prod, idx) => {
    const r = stockStartRow + idx;
    const row = stockSheet.getRow(r);
    const pool = input.laporanAsOfEngine.stockByProduct.get(prod.id);
    const hasStock = input.hasRecordedStock(prod.id);
    const avail = pool?.availableUnits ?? 0;
    const sold = pool?.unitsSold ?? 0;
    const unitCost = pool?.latestUnitCost ?? null;
    const statusLabel = !hasStock ? 'Belum dicek' : avail > 0 ? 'Tersedia' : 'Habis';

    row.getCell(1).value = idx + 1;
    row.getCell(1).numFmt = INT_NUM_FMT;
    row.getCell(2).value = sanitizeSpreadsheetText(prod.name);
    row.getCell(3).value = sanitizeSpreadsheetText(prod.category);
    row.getCell(4).value = statusLabel;
    row.getCell(5).value = avail;
    row.getCell(5).numFmt = QTY_NUM_FMT;
    row.getCell(6).value = sold;
    row.getCell(6).numFmt = QTY_NUM_FMT;

    if (unitCost !== null) {
      row.getCell(7).value = Math.round(unitCost);
      row.getCell(7).numFmt = IDR_NUM_FMT;
    } else {
      row.getCell(7).value = 'Belum diketahui';
    }

    row.getCell(8).value = prod.sellingPricePerUnit;
    row.getCell(8).numFmt = IDR_NUM_FMT;

    if (unitCost !== null) {
      row.getCell(9).value = {
        formula: `E${r}*G${r}`,
        result: Math.round(avail * unitCost),
      };
      row.getCell(9).numFmt = IDR_NUM_FMT;
    } else {
      row.getCell(9).value = 'Belum diketahui';
    }

    row.getCell(10).value = {
      formula: `E${r}*H${r}`,
      result: avail * prod.sellingPricePerUnit,
    };
    row.getCell(10).numFmt = IDR_NUM_FMT;

    applyDataRowBorder(row, false, false);
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    for (let c = 5; c <= 10; c += 1) {
      const isTextCost = (c === 7 || c === 9) && unitCost === null;
      row.getCell(c).alignment = { vertical: 'middle', horizontal: isTextCost ? 'center' : 'right' };
    }
  });

  if (activeProducts.length > 0) {
    const stockEndRow = stockStartRow + activeProducts.length - 1;
    const totalRow = stockSheet.getRow(stockEndRow + 1);
    totalRow.getCell(2).value = 'TOTAL STOK AKTIF';
    totalRow.getCell(5).value = { formula: `SUM(E${stockStartRow}:E${stockEndRow})` };
    totalRow.getCell(5).numFmt = QTY_NUM_FMT;
    totalRow.getCell(6).value = { formula: `SUM(F${stockStartRow}:F${stockEndRow})` };
    totalRow.getCell(6).numFmt = QTY_NUM_FMT;
    totalRow.getCell(9).value = { formula: `SUM(I${stockStartRow}:I${stockEndRow})` };
    totalRow.getCell(9).numFmt = IDR_NUM_FMT;
    totalRow.getCell(10).value = { formula: `SUM(J${stockStartRow}:J${stockEndRow})` };
    totalRow.getCell(10).numFmt = IDR_NUM_FMT;
    applyDataRowBorder(totalRow, true, true);
    for (let c = 5; c <= 10; c += 1) {
      totalRow.getCell(c).alignment = { vertical: 'middle', horizontal: 'right' };
    }
  }

  // Sheet 4: Riwayat Catatan
  appendHistorySheet(
    workbook,
    input.historyItems,
    `Total catatan: ${input.historyItems.length} · Dicetak: ${stamp} WIB`
  );

  // Sheet 5 (opsional): Audit Forensik
  if (input.forensicReport) {
    appendForensicSheet(workbook, input.forensicReport, `Periode: ${input.periodLabel}`);
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(rawBuffer);
}

export async function buildRiwayatXlsxBuffer(input: RiwayatExportInput): Promise<Uint8Array> {
  const Excel = await loadExcelJs();
  const exportedAt = input.exportedAt ?? new Date();
  const stamp = formatDateWib(exportedAt);
  const workbook = new Excel.Workbook();
  workbook.creator = 'TOKO SAKALA';
  workbook.created = exportedAt;

  const filterNote = [
    `Filter: ${input.filterLabel}`,
    input.searchQuery.trim() ? `Pencarian: "${input.searchQuery.trim()}"` : '',
    `Dicetak: ${stamp} WIB`,
  ]
    .filter(Boolean)
    .join(' · ');

  if (input.viewMode === 'siklus') {
    appendDepositCyclesSheet(workbook, input.depositCycles, filterNote);
    appendHistorySheet(workbook, input.historyItems, filterNote);
  } else {
    appendHistorySheet(workbook, input.historyItems, filterNote);
    appendDepositCyclesSheet(workbook, input.depositCycles, filterNote);
  }

  if (input.forensicReport) {
    appendForensicSheet(workbook, input.forensicReport, filterNote);
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(rawBuffer);
}

function addPdfFooterToAllPages(doc: JsPdfWithAutoTable, printedAtText: string): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);
    if (typeof doc.addImage === 'function') {
      doc.addImage(SAKALA_REPORT_LOGO_DATA_URL, 'PNG', 14, pageHeight - 11.4, 4.6, 4.6);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_MUTED);
    doc.text(`TOKO SAKALA · Dicetak ${printedAtText} WIB`, 20, pageHeight - 8);
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

function drawPdfHeader(
  doc: JsPdfWithAutoTable,
  title: string,
  subtitle: string,
  badgeText?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...PDF_EMERALD_DARK);
  doc.roundedRect(14, 12, pageWidth - 28, 22, 3, 3, 'F');

  // Official TOKO SAKALA emblem on warm cream tile for crisp print/screen contrast
  doc.setFillColor(250, 248, 245);
  doc.roundedRect(18, 16, 14, 14, 3, 3, 'F');
  if (typeof doc.addImage === 'function') {
    doc.addImage(SAKALA_REPORT_LOGO_DATA_URL, 'PNG', 19.1, 17.1, 11.8, 11.8);
  }

  const textStartX = 36;
  const maxTextWidth = badgeText ? pageWidth - textStartX - 66 : pageWidth - textStartX - 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text('TOKO SAKALA', textStartX, 20.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(209, 250, 229);
  doc.text(title, textStartX, 26.2, { maxWidth: maxTextWidth });
  doc.text(subtitle, textStartX, 31.1, { maxWidth: maxTextWidth });

  if (badgeText) {
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(pageWidth - 62, 16, 44, 9, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_EMERALD_DARK);
    doc.text(badgeText, pageWidth - 40, 21.8, { align: 'center' });
  }

  return 39;
}

export async function buildLaporanPdfBytes(input: LaporanExportInput): Promise<Uint8Array> {
  const { JsPDF, autoTable } = await loadPdfTools();
  const exportedAt = input.exportedAt ?? new Date();
  const stamp = formatDateWib(exportedAt);
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;

  const badgeText = input.laporanAsOfEngine.certainty === 'PASTI' ? 'Status: Pasti' : 'Perlu diperiksa';
  let cursorY = drawPdfHeader(
    doc,
    `Laporan Keuangan (${input.periodKind})`,
    `Periode: ${input.periodLabel} · Dicetak ${stamp} WIB`,
    badgeText
  );

  // Executive Summary Strip (Pure Mitra & Pemilik)
  const omzetBersihLabel = formatIdrText(input.ringkasanData.omzetBersih.min);
  const saldoAkhirLabel = formatIdrText(input.ringkasanData.saldoAkhirToko);
  const periodCashLabel = formatIdrText(input.ringkasanData.cashInHandPure);
  const mitraCashInHandLabel = input.laporanAsOfEngine.isMitraCashInHandCalculable
    ? formatIdrText(input.laporanAsOfEngine.mitraCashInHand)
    : 'Belum dihitung';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    head: [['Omzet Bersih (Periode)', 'Saldo Akhir Toko (Periode)', 'Kas di Tangan Mitra & Pemilik']],
    body: [[omzetBersihLabel, saldoAkhirLabel, periodCashLabel]],
    headStyles: {
      fillColor: PDF_TINT_BG,
      textColor: PDF_EMERALD_DARK,
      fontSize: 8.5,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 11,
      fontStyle: 'bold',
      textColor: PDF_SLATE,
      halign: 'center',
      cellPadding: 3.5,
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 20) + 6;

  // Section 1: Penjualan, Biaya & Saldo Akhir Toko (PERIODE TERPILIH)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(...PDF_SLATE);
  doc.text(`1. Penjualan, Biaya & Saldo Akhir Toko — Periode Terpilih (${input.periodLabel})`, 14, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: 14, right: 14 },
    theme: 'striped',
    head: [['Komponen', 'Cakupan', 'Nilai']],
    body: [
      [`Potensi Jual Total Stok (${input.ringkasanData.totalStockUnits} pcs)`, 'Periode Terpilih', formatIdrText(input.ringkasanData.totalStockRetailPotential)],
      ['Pemasukan Lain / Jasa', 'Periode Terpilih', formatIdrText(input.ringkasanData.otherIncomeTotal)],
      ['Biaya Operasional Murni', 'Periode Terpilih', formatIdrText(-input.ringkasanData.expensesOperational)],
      ['Diskon Manual (Masuk Biaya)', 'Periode Terpilih', formatIdrText(-input.ringkasanData.discountTotal.max)],
      [`Barang Rusak (${input.ringkasanData.damageUnits} pcs)`, 'Periode Terpilih', formatIdrText(-input.ringkasanData.damageLossRetailTotal)],
      [`Sisa Barang (${input.ringkasanData.sisaBarangUnits} pcs)`, 'Akhir Periode', formatIdrText(-input.ringkasanData.sisaBarangRetail)],
      ['Omzet Bersih / Setoran Seharusnya', 'Periode Terpilih', omzetBersihLabel],
      ['Setoran Mitra (Periode)', 'Informasional', formatIdrText(input.ringkasanData.depositsTotal)],
      ['Saldo Akhir Toko', 'Periode Terpilih', saldoAkhirLabel],
    ],
    headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.8, textColor: PDF_SLATE },
    alternateRowStyles: { fillColor: PDF_ALT_BG },
    columnStyles: {
      1: { cellWidth: 38, textColor: PDF_MUTED },
      2: { halign: 'right', fontStyle: 'bold', cellWidth: 42 },
    },
    didParseCell: (data: AutoTableCellHookData) => {
      if (data.section === 'body' && (data.row.index === 6 || data.row.index === 8)) {
        data.cell.styles.fillColor = PDF_TINT_BG;
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.section === 'body' && data.row.index === 8 && data.column.index === 2 && input.ringkasanData.saldoAkhirToko < 0) {
        data.cell.styles.textColor = PDF_RED;
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 40) + 3.5;

  // Formula & period-isolation notice
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(14, cursorY, 182, 12.5, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(146, 64, 14);
  doc.text(
    `Total Pengeluaran (+ Diskon): ${formatIdrText(input.ringkasanData.expensesTotal)} · Sisa Barang: ${input.ringkasanData.sisaBarangUnits} pcs`,
    17.5,
    cursorY + 5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  doc.setTextColor(120, 53, 15);
  doc.text(
    'Diskon manual digabungkan ke pengeluaran; selisih setoran maupun Tutup Periode tidak terbawa ke periode berikutnya.',
    17.5,
    cursorY + 9.8
  );

  cursorY += 17.5;

  // Section 2: Rekonsiliasi Setoran Mitra & Persediaan (PERIODE AKTIF)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(...PDF_SLATE);
  doc.text('2. Rekonsiliasi Setoran Mitra & Persediaan (Periode Aktif)', 14, cursorY);

  const discrepancyVal = input.laporanAsOfEngine.depositDiscrepancy;
  const discrepancyText =
    discrepancyVal < 0
      ? `Kurang ${formatIdrText(Math.abs(discrepancyVal))}`
      : discrepancyVal > 0
        ? `Lebih ${formatIdrText(discrepancyVal)}`
        : 'Rp 0 (Cocok)';

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: 14, right: 14 },
    theme: 'striped',
    head: [['Indikator Kas & Stok', 'Cakupan', 'Nilai']],
    body: [
      ['Setoran Seharusnya', 'Periode Aktif', formatIdrText(input.laporanAsOfEngine.cumulativeExpectedDeposit)],
      ['Setoran Mitra Diterima', 'Periode Aktif', formatIdrText(input.laporanAsOfEngine.totalDeposits)],
      ['Selisih Setoran (Informasional)', 'Periode Aktif', discrepancyText],
      ['Pengambilan Pribadi (Prive)', 'Periode Aktif', formatIdrText(input.laporanAsOfEngine.ownerWithdrawalsTotal)],
      ['Uang Kas di Tangan Pemilik', 'Periode Aktif', mitraCashInHandLabel],
      ['Total Fisik Stok Tersedia', 'Posisi Saat Ini', `${new Intl.NumberFormat('id-ID').format(input.laporanAsOfEngine.totalAvailableUnits)} pcs`],
      ['Potensi Nilai Jual Stok', 'Posisi Saat Ini', formatIdrText(input.laporanAsOfEngine.totalRetailInventoryValue)],
    ],
    headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.8, textColor: PDF_SLATE },
    alternateRowStyles: { fillColor: PDF_ALT_BG },
    columnStyles: {
      1: { cellWidth: 38, textColor: PDF_MUTED },
      2: { halign: 'right', fontStyle: 'bold', cellWidth: 46 },
    },
    didParseCell: (data: AutoTableCellHookData) => {
      if (data.section === 'body' && data.row.index === 2 && data.column.index === 2 && discrepancyVal < 0) {
        data.cell.styles.textColor = PDF_RED;
      }
      if (data.section === 'body' && (data.row.index === 4 || data.row.index === 6)) {
        data.cell.styles.fillColor = PDF_TINT_BG;
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 40) + 6;
  if (cursorY > 245) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(...PDF_SLATE);
  doc.text('3. Divisi Analisa Untung by Modal (Khusus · Terpisah dari Setoran Mitra)', 14, cursorY);

  const hasKnownCogs = input.laporanAsOfEngine.cogsKnown > 0;
  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: 14, right: 14 },
    theme: 'striped',
    head: [['Komponen Divisi Modal (Khusus)', 'Cakupan', 'Nilai']],
    body: [
      ['Belanja / Restok dari Kas Toko', 'Terpisah · Analisa Modal', formatIdrText(input.laporanAsOfEngine.purchasesFromSetoran)],
      ['Sisa Saldo Setelah Belanja Toko', 'Terpisah · Analisa Modal', formatIdrText(input.laporanAsOfEngine.sisaDanaBelanjaUntung)],
      ['Saldo Akhir Toko Periode Aktif', 'Terpisah · Analisa Modal', formatIdrText(input.laporanAsOfEngine.saldoAkhirToko)],
      [
        'Modal Barang Terjual (Opsional)',
        'Terpisah · Analisa Modal',
        hasKnownCogs ? formatIdrText(-input.laporanAsOfEngine.cogsKnown) : 'Belum diisi (opsional)',
      ],
      [
        'Estimasi Keuntungan Pemilik (Opsional)',
        'Terpisah · Analisa Modal',
        hasKnownCogs && input.laporanAsOfEngine.labaSetelahModal
          ? formatIdrText(input.laporanAsOfEngine.labaSetelahModal.min)
          : 'Belum diisi (opsional)',
      ],
      [
        'Nilai Modal Stok Diketahui (Opsional)',
        'Posisi Saat Ini · Modal',
        input.laporanAsOfEngine.knownInventoryValue > 0
          ? formatIdrText(input.laporanAsOfEngine.knownInventoryValue)
          : 'Belum diisi (opsional)',
      ],
    ],
    headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.8, textColor: PDF_SLATE },
    alternateRowStyles: { fillColor: PDF_ALT_BG },
    columnStyles: {
      1: { cellWidth: 42, textColor: PDF_MUTED },
      2: { halign: 'right', fontStyle: 'bold', cellWidth: 46 },
    },
  });

  // Section 4: Stok Barang Saat Ini (ringkasan item aktif)
  const activeProducts = input.catalogList.filter((p) => p.active !== false);
  if (activeProducts.length > 0) {
    cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 40) + 6;
    if (cursorY > 245) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(...PDF_SLATE);
    doc.text(`4. Daftar Stok Barang Aktif — Posisi Saat Ini (${activeProducts.length} produk)`, 14, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      head: [['Nama Barang', 'Kategori', 'Sisa', 'Harga Jual', 'Nilai Jual Stok']],
      body: activeProducts.map((prod) => {
        const pool = input.laporanAsOfEngine.stockByProduct.get(prod.id);
        const hasStock = input.hasRecordedStock(prod.id);
        const avail = pool?.availableUnits ?? 0;
        return [
          prod.name,
          prod.category,
          !hasStock ? 'Belum dicek' : `${avail} pcs`,
          formatIdrText(prod.sellingPricePerUnit),
          formatIdrText(avail * prod.sellingPricePerUnit),
        ];
      }),
      headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 8.8 },
      bodyStyles: { fontSize: 8.5, textColor: PDF_SLATE },
      alternateRowStyles: { fillColor: PDF_ALT_BG },
      columnStyles: {
        2: { halign: 'right', cellWidth: 26 },
        3: { halign: 'right', cellWidth: 30 },
        4: { halign: 'right', fontStyle: 'bold', cellWidth: 34 },
      },
    });
  }

  if (input.forensicReport && input.forensicReport.findings.length > 0) {
    cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 40) + 6;
    if (cursorY > 245) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(...PDF_SLATE);
    doc.text(
      `5. Audit Forensik Data (${input.forensicReport.findings.length} temuan · ${input.forensicReport.quarantinedCount} dikarantina)`,
      14,
      cursorY
    );
    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      head: [['Tingkat', 'Temuan', 'Keterangan', 'Status']],
      body: input.forensicReport.findings.slice(0, 30).map((f) => [
        f.severity,
        f.title,
        f.message,
        f.quarantined ? 'Dikarantina' : 'Ditandai',
      ]),
      headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.1, textColor: PDF_SLATE },
      alternateRowStyles: { fillColor: PDF_ALT_BG },
    });
  }

  addPdfFooterToAllPages(doc, stamp);
  return new Uint8Array(doc.output('arraybuffer'));
}

export async function buildRiwayatPdfBytes(input: RiwayatExportInput): Promise<Uint8Array> {
  const { JsPDF, autoTable } = await loadPdfTools();
  const exportedAt = input.exportedAt ?? new Date();
  const stamp = formatDateWib(exportedAt);
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;

  const filterSummary = [
    `Filter: ${input.filterLabel}`,
    input.searchQuery.trim() ? `Cari: "${input.searchQuery.trim()}"` : '',
    `Dicetak ${stamp} WIB`,
  ]
    .filter(Boolean)
    .join(' · ');

  let cursorY = drawPdfHeader(
    doc,
    'Arsip Riwayat Transaksi & Siklus Setoran',
    filterSummary,
    `${input.historyItems.length} Catatan`
  );

  if (input.depositCycles.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PDF_SLATE);
    doc.text('Ringkasan Siklus Setoran', 14, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      head: [['Siklus', 'Status', 'Terjual', 'Penjualan', 'Rusak (Jual)', 'Biaya Laci', 'Seharusnya', 'Setoran']],
      body: [...input.depositCycles].reverse().map((cycle) => [
        cycle.isCurrent ? `Berjalan (#${cycle.cycleNumber})` : `Setoran #${cycle.cycleNumber}`,
        cycle.depositStatus === 'BERJALAN'
          ? 'Berjalan'
          : cycle.depositStatus === 'COCOK'
            ? 'Cocok'
            : cycle.depositStatus === 'KURANG'
              ? 'Kurang'
              : 'Lebih',
        `${cycle.soldUnits} pcs`,
        formatIdrText(cycle.grossSales),
        formatIdrText(cycle.damageLossRetail),
        formatIdrText(cycle.expensesLaci),
        formatIdrText(cycle.expectedDeposit),
        cycle.receivedAmount !== null ? formatIdrText(cycle.receivedAmount) : 'Menunggu',
      ]),
      headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 8.2 },
      bodyStyles: { fontSize: 8.0, textColor: PDF_SLATE },
      alternateRowStyles: { fillColor: PDF_ALT_BG },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
        7: { halign: 'right', fontStyle: 'bold' },
      },
    });
    cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 30) + 6;
  }

  if (cursorY > 245) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PDF_SLATE);
  doc.text(`Daftar Catatan Transaksi (${input.historyItems.length})`, 14, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: 14, right: 14 },
    theme: 'striped',
    head: [['Waktu (WIB)', 'Jenis', 'Ringkasan', 'Nilai']],
    body:
      input.historyItems.length > 0
        ? input.historyItems.map((item) => [
            formatDateWib(item.time),
            item.typeLabel,
            item.summary,
            item.nominalText,
          ])
        : [['-', '-', 'Tidak ada catatan pada filter ini', '-']],
    headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 8.8 },
    bodyStyles: { fontSize: 8.5, textColor: PDF_SLATE },
    alternateRowStyles: { fillColor: PDF_ALT_BG },
    columnStyles: {
      0: { cellWidth: 32, textColor: PDF_MUTED },
      1: { cellWidth: 24, fontStyle: 'bold' },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 34 },
    },
  });

  if (input.forensicReport && input.forensicReport.findings.length > 0) {
    cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 30) + 6;
    if (cursorY > 245) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PDF_SLATE);
    doc.text(
      `Audit Forensik Data (${input.forensicReport.findings.length} temuan · ${input.forensicReport.quarantinedCount} dikarantina)`,
      14,
      cursorY
    );
    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      head: [['Tingkat', 'Temuan', 'Keterangan', 'Status']],
      body: input.forensicReport.findings.slice(0, 30).map((f) => [
        f.severity,
        f.title,
        f.message,
        f.quarantined ? 'Dikarantina' : 'Ditandai',
      ]),
      headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.1, textColor: PDF_SLATE },
      alternateRowStyles: { fillColor: PDF_ALT_BG },
    });
  }

  addPdfFooterToAllPages(doc, stamp);
  return new Uint8Array(doc.output('arraybuffer'));
}

export async function buildDepositReceiptPdfBytes(
  receipt: DepositReceiptData,
  exportedAt: Date = new Date()
): Promise<Uint8Array> {
  const { JsPDF, autoTable } = await loadPdfTools();
  const stamp = formatDateWib(exportedAt);
  const occurredWib = formatDateWib(receipt.occurredAt);
  const statusLabel =
    receipt.discrepancy === 0
      ? 'Cocok'
      : receipt.discrepancy < 0
        ? 'Kurang Setor'
        : 'Lebih Setor';

  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  let cursorY = drawPdfHeader(
    doc,
    `Struk Serah-Terima Setoran #${receipt.depositNumber}`,
    `Waktu Setoran: ${occurredWib} WIB`,
    statusLabel
  );

  const rows: Array<[string, string]> = [];
  if (receipt.totalCycleRetailPotential !== undefined) {
    rows.push(['Potensi jual total stok siklus', formatIdrText(receipt.totalCycleRetailPotential)]);
  }
  if (receipt.grossSalesAfterDiscount !== undefined) {
    rows.push(['Penjualan bersih siklus', formatIdrText(receipt.grossSalesAfterDiscount)]);
  }
  if (receipt.otherIncomeTotal !== undefined && receipt.otherIncomeTotal > 0) {
    rows.push(['Pemasukan lain / jasa', `+${formatIdrText(receipt.otherIncomeTotal)}`]);
  }
  if (receipt.expensesLaci !== undefined && receipt.expensesLaci > 0) {
    rows.push(['Potongan biaya laci', formatIdrText(-receipt.expensesLaci)]);
  }
  if (receipt.discountManual !== undefined && receipt.discountManual > 0) {
    rows.push(['Diskon manual (masuk biaya)', formatIdrText(-receipt.discountManual)]);
  }
  if (receipt.sisaBarangRetail !== undefined && receipt.sisaBarangRetail > 0) {
    rows.push(['Sisa barang', formatIdrText(-receipt.sisaBarangRetail)]);
  }
  if (receipt.omzetBersih !== undefined) {
    rows.push(['Omzet bersih / Setoran seharusnya', formatIdrText(receipt.omzetBersih)]);
  }
  rows.push(['Uang siap setoran', formatIdrText(receipt.expectedAmount)]);
  rows.push(['Setoran mitra diterima', formatIdrText(receipt.receivedAmount)]);
  rows.push([
    'Selisih serah-terima (informasional)',
    receipt.discrepancy > 0
      ? `+${formatIdrText(receipt.discrepancy)}`
      : formatIdrText(receipt.discrepancy),
  ]);
  if (receipt.saldoAkhirToko !== undefined) {
    rows.push(['Saldo akhir toko', formatIdrText(receipt.saldoAkhirToko)]);
  }
  if (receipt.damageUnits !== undefined && receipt.damageUnits > 0) {
    rows.push([
      `Barang rusak (${receipt.damageUnits} pcs · harga jual)`,
      formatIdrText(-(receipt.damageLossRetail ?? 0)),
    ]);
  }
  if (
    receipt.discrepancy > 0 &&
    receipt.surplusAboveNetOpsDamage !== undefined &&
    receipt.surplusAboveNetOpsDamage > 0
  ) {
    rows.push([
      'Lebih di atas hitungan bersih & rusak',
      `+${formatIdrText(receipt.surplusAboveNetOpsDamage)}`,
    ]);
  }

  const receivedRowIdx = rows.findIndex((r) => r[0] === 'Setoran mitra diterima');
  const diffRowIdx = rows.findIndex((r) => r[0].startsWith('Selisih serah-terima'));

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    head: [['Rincian Serah-Terima Kas', 'Nominal']],
    body: rows,
    headStyles: { fillColor: PDF_EMERALD, textColor: 255, fontSize: 10 },
    bodyStyles: { fontSize: 9.5, textColor: PDF_SLATE, cellPadding: 3.6 },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold', cellWidth: 58 },
    },
    didParseCell: (data: AutoTableCellHookData) => {
      if (data.section === 'body' && data.row.index === receivedRowIdx) {
        data.cell.styles.fillColor = PDF_TINT_BG;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 10.5;
      }
      if (data.section === 'body' && data.row.index === diffRowIdx && data.column.index === 1) {
        if (receipt.discrepancy < 0) data.cell.styles.textColor = PDF_RED;
        if (receipt.discrepancy === 0) data.cell.styles.textColor = PDF_EMERALD;
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 48) + 8;

  if (receipt.discrepancy !== 0) {
    doc.setFillColor(...PDF_TINT_BG);
    doc.roundedRect(14, cursorY, 182, 14, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...PDF_EMERALD_DARK);
    doc.text(
      receipt.discrepancy > 0
        ? `Kelebihan setoran (+${formatIdrText(receipt.discrepancy)}) bersifat informasional pada siklus ini dan tidak memotong target siklus berikutnya.`
        : `Kekurangan setoran (${formatIdrText(receipt.discrepancy)}) bersifat informasional pada siklus ini dan tidak terbawa ke siklus berikutnya.`,
      18,
      cursorY + 8.5,
      { maxWidth: 174 }
    );
    cursorY += 18;
  }

  if (receipt.notes) {
    doc.setFillColor(...PDF_ALT_BG);
    doc.roundedRect(14, cursorY, 182, 18, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...PDF_MUTED);
    doc.text('Catatan Setoran:', 18, cursorY + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_SLATE);
    doc.text(receipt.notes, 18, cursorY + 12, { maxWidth: 174 });
    cursorY += 26;
  }

  // Signature block
  const sigY = Math.max(cursorY + 6, 150);
  doc.setDrawColor(203, 213, 225);
  doc.line(24, sigY + 18, 86, sigY + 18);
  doc.line(124, sigY + 18, 186, sigY + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_MUTED);
  doc.text('Diserahkan oleh (Mitra)', 55, sigY + 23, { align: 'center' });
  doc.text('Diterima oleh (Pemilik)', 155, sigY + 23, { align: 'center' });

  addPdfFooterToAllPages(doc, stamp);
  return new Uint8Array(doc.output('arraybuffer'));
}

export async function exportLaporanPdf(input: LaporanExportInput): Promise<string> {
  const bytes = await buildLaporanPdfBytes(input);
  const stamp = getDateStamp(input.exportedAt ?? new Date());
  const filename = `TOKO-SAKALA-Laporan-${sanitizeFilenamePart(input.periodLabel)}-${stamp}.pdf`;
  triggerBlobDownload(bytes, filename, 'application/pdf');
  return filename;
}

export async function exportLaporanXlsx(input: LaporanExportInput): Promise<string> {
  const bytes = await buildLaporanXlsxBuffer(input);
  const stamp = getDateStamp(input.exportedAt ?? new Date());
  const filename = `TOKO-SAKALA-Laporan-${sanitizeFilenamePart(input.periodLabel)}-${stamp}.xlsx`;
  triggerBlobDownload(
    bytes,
    filename,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return filename;
}

export async function exportRiwayatPdf(input: RiwayatExportInput): Promise<string> {
  const bytes = await buildRiwayatPdfBytes(input);
  const stamp = getDateStamp(input.exportedAt ?? new Date());
  const filename = `TOKO-SAKALA-Riwayat-${sanitizeFilenamePart(input.filterLabel)}-${stamp}.pdf`;
  triggerBlobDownload(bytes, filename, 'application/pdf');
  return filename;
}

export async function exportRiwayatXlsx(input: RiwayatExportInput): Promise<string> {
  const bytes = await buildRiwayatXlsxBuffer(input);
  const stamp = getDateStamp(input.exportedAt ?? new Date());
  const filename = `TOKO-SAKALA-Riwayat-${sanitizeFilenamePart(input.filterLabel)}-${stamp}.xlsx`;
  triggerBlobDownload(
    bytes,
    filename,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return filename;
}

export async function exportDepositReceiptPdf(receipt: DepositReceiptData): Promise<string> {
  const bytes = await buildDepositReceiptPdfBytes(receipt);
  const filename = `TOKO-SAKALA-Struk-Setoran-${receipt.depositNumber}.pdf`;
  triggerBlobDownload(bytes, filename, 'application/pdf');
  return filename;
}
