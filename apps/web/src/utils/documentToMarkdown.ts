import type { ReceiptRotationDeg } from './receiptImageOptimizer';

export type SupportedDocumentFormat = 'xlsx' | 'csv' | 'pdf' | 'docx';

export interface DocumentMarkdownResult {
  text: string;
  format: SupportedDocumentFormat;
  pageOrSheetCount: number;
}

const EXCEL_EXT_RE = /\.(?:xlsx|xls|ods)$/i;
const CSV_EXT_RE = /\.(?:csv|tsv|txt)$/i;
const PDF_EXT_RE = /\.pdf$/i;
const DOCX_EXT_RE = /\.docx$/i;

export function detectReceiptDocumentFormat(
  fileName: string,
  mimeType = '',
): SupportedDocumentFormat | null {
  const lowerName = fileName.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();

  if (
    EXCEL_EXT_RE.test(lowerName) ||
    lowerMime.includes('spreadsheetml') ||
    lowerMime === 'application/vnd.ms-excel'
  ) {
    return 'xlsx';
  }
  if (CSV_EXT_RE.test(lowerName) || lowerMime === 'text/csv' || lowerMime === 'text/plain') {
    return 'csv';
  }
  if (PDF_EXT_RE.test(lowerName) || lowerMime === 'application/pdf') {
    return 'pdf';
  }
  if (
    DOCX_EXT_RE.test(lowerName) ||
    lowerMime.includes('wordprocessingml')
  ) {
    return 'docx';
  }
  return null;
}

export function isSupportedReceiptDocumentFile(file: { name?: string; type?: string }): boolean {
  return detectReceiptDocumentFormat(file.name || '', file.type || '') !== null;
}

function normalizeTabularRowsToLines(rows: unknown[][]): string[] {
  const lines: string[] = [];
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const cells = row
      .map((cell) => (cell === null || cell === undefined ? '' : String(cell).replace(/\s+/g, ' ').trim()))
      .filter((cell) => cell.length > 0);
    if (cells.length === 0) continue;
    lines.push(cells.join(' | '));
  }
  return lines;
}

function parseCsvTextToCleanLines(rawCsv: string): string {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      // Turn CSV/TSV separators cleanly into pipe-delimited tabular text when structured
      if (line.includes('\t')) {
        return line
          .split('\t')
          .map((c) => c.trim())
          .filter(Boolean)
          .join(' | ');
      }
      if (line.includes(';') || line.includes(',')) {
        const sep = line.includes(';') ? ';' : ',';
        const parts = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim()).filter(Boolean);
        if (parts.length >= 2) return parts.join(' | ');
      }
      return line;
    });
  return lines.join('\n');
}

async function readBlobArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Response(blob).arrayBuffer();
}

const PDFJS_CDN_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs';
const PDFJS_WORKER_CDN_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs';
const MAMMOTH_CDN_URL = 'https://cdn.jsdelivr.net/npm/mammoth@1.13.1/+esm';

function formatExcelCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (part && typeof part === 'object' ? String((part as { text?: unknown }).text ?? '') : ''))
        .join('');
    }
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return formatExcelCellValue(obj.result);
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text;
    }
  }
  return String(value);
}

export async function extractWorkbookRowsToText(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  sheetCount: number;
}> {
  const header = new Uint8Array(arrayBuffer.slice(0, 4));
  const isZipXlsx = header.length >= 2 && header[0] === 0x50 && header[1] === 0x4b;
  if (!isZipXlsx) {
    throw new Error('Format Excel lama (.xls/.ods) belum didukung langsung. Simpan ulang sebagai .xlsx atau .csv lalu unggah lagi.');
  }

  const EXCELJS_CDN_URL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/+esm';
  const excelMod = (await import(
    /* @vite-ignore */ EXCELJS_CDN_URL
  )) as {
    default?: import('@/types/external-parsers').ExcelJsStatic;
    Workbook?: import('@/types/external-parsers').ExcelJsStatic['Workbook'];
  };
  const ExcelJS =
    excelMod.default ??
    (typeof excelMod.Workbook === 'function'
      ? (excelMod as import('@/types/external-parsers').ExcelJsStatic)
      : undefined);
  if (!ExcelJS || typeof ExcelJS.Workbook !== 'function') {
    throw new Error('Modul ExcelJS tidak dapat dimuat dari CDN.');
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const sections: string[] = [];
  let sheetCount = 0;

  for (const worksheet of workbook.worksheets) {
    const rows: unknown[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const formatted = (() => {
          try {
            return cell.text || formatExcelCellValue(cell.value);
          } catch {
            return formatExcelCellValue(cell.value);
          }
        })();
        cells[colNumber - 1] = formatted;
      });
      if (cells.length > 0) rows.push(cells);
    });
    const cleanLines = normalizeTabularRowsToLines(rows);
    if (cleanLines.length > 0) {
      sheetCount += 1;
      sections.push(...cleanLines);
    }
  }

  return {
    text: sections.join('\n'),
    sheetCount: Math.max(1, sheetCount),
  };
}

let pdfWorkerConfigured = false;

async function ensurePdfWorkerConfigured(
  pdfjsLib: import('@/types/external-parsers').PdfJsModule,
): Promise<void> {
  if (pdfWorkerConfigured || typeof window === 'undefined') return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN_URL;
  pdfWorkerConfigured = true;
}

export async function extractPdfTextToMarkdown(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  pageCount: number;
}> {
  const pdfjsLib = (await import(
    /* @vite-ignore */ PDFJS_CDN_URL
  )) as import('@/types/external-parsers').PdfJsModule;
  await ensurePdfWorkerConfigured(pdfjsLib);

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useWorkerFetch: false,
  });
  const pdfDoc = await loadingTask.promise;
  const pageLines: string[] = [];

  for (let pageNo = 1; pageNo <= pdfDoc.numPages; pageNo += 1) {
    const page = await pdfDoc.getPage(pageNo);
    const content = await page.getTextContent();
    const rowBuckets: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];

    for (const rawItem of content.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
      const text = rawItem.str.trim();
      if (!text) continue;
      const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
      const x = Number(transform[4] ?? 0);
      const y = Number(transform[5] ?? 0);

      const existingRow = rowBuckets.find((row) => Math.abs(row.y - y) <= 4);
      if (existingRow) {
        existingRow.items.push({ x, text });
      } else {
        rowBuckets.push({ y, items: [{ x, text }] });
      }
    }

    rowBuckets.sort((a, b) => b.y - a.y);
    for (const row of rowBuckets) {
      row.items.sort((a, b) => a.x - b.x);
      const line = row.items.map((item) => item.text).join(' ').replace(/\s+/g, ' ').trim();
      if (line) pageLines.push(line);
    }
  }

  const joined = pageLines.join('\n').trim();
  if (joined.replace(/\s+/g, '').length < 12) {
    throw new Error(
      'PDF ini berupa gambar hasil scan tanpa teks digital. Screenshot atau foto halaman PDF lalu unggah lewat Pilih Galeri.',
    );
  }

  return {
    text: joined,
    pageCount: pdfDoc.numPages,
  };
}

export async function extractDocxToMarkdown(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
}> {
  const mammoth = (await import(
    /* @vite-ignore */ MAMMOTH_CDN_URL
  )) as import('@/types/external-parsers').MammothModule;
  const extractor = mammoth.extractRawText ?? mammoth.default?.extractRawText;
  if (typeof extractor !== 'function') {
    throw new Error('Pembaca file Word (.docx) tidak tersedia di browser ini.');
  }
  const result = await extractor({ arrayBuffer });
  const cleaned = (result.value || '')
    .split(/\r?\n/)
    .map((line: string) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

  if (!cleaned) {
    throw new Error('File Word (.docx) kosong atau tidak berisi teks nota.');
  }

  return { text: cleaned };
}

/**
 * 0-Token Client-Side Document Converter (ala MarkItDown):
 * Extracts Excel (.xlsx/.csv), digital PDF (.pdf), and Word (.docx) directly in browser RAM
 * without uploading documents to cloud storage or calling paid APIs.
 */
export async function convertReceiptDocumentToMarkdown(
  file: File | Blob,
  explicitName?: string,
): Promise<DocumentMarkdownResult> {
  const fileName = explicitName || ('name' in file ? file.name : '') || '';
  const format = detectReceiptDocumentFormat(fileName, file.type);
  if (!format) {
    throw new Error('Format file belum didukung. Gunakan Excel (.xlsx/.csv), PDF digital, atau Word (.docx).');
  }

  if (format === 'csv') {
    const rawText = typeof file.text === 'function'
      ? await file.text()
      : new TextDecoder('utf-8').decode(await readBlobArrayBuffer(file));
    const cleaned = parseCsvTextToCleanLines(rawText);
    if (!cleaned.trim()) {
      throw new Error('File CSV / teks kosong.');
    }
    return { text: cleaned, format: 'csv', pageOrSheetCount: 1 };
  }

  const arrayBuffer = await readBlobArrayBuffer(file);

  if (format === 'xlsx') {
    const { text, sheetCount } = await extractWorkbookRowsToText(arrayBuffer);
    if (!text.trim()) {
      throw new Error('Spreadsheet tidak berisi baris barang yang dapat dibaca.');
    }
    return { text, format: 'xlsx', pageOrSheetCount: sheetCount };
  }

  if (format === 'pdf') {
    const { text, pageCount } = await extractPdfTextToMarkdown(arrayBuffer);
    return { text, format: 'pdf', pageOrSheetCount: pageCount };
  }

  const { text } = await extractDocxToMarkdown(arrayBuffer);
  return { text, format: 'docx', pageOrSheetCount: 1 };
}

export type { ReceiptRotationDeg };
