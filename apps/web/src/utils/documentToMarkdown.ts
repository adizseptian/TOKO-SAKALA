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

export async function extractWorkbookRowsToText(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  sheetCount: number;
}> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
  const sections: string[] = [];
  let sheetCount = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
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

async function ensurePdfWorkerConfigured(pdfjsLib: typeof import('pdfjs-dist')): Promise<void> {
  if (pdfWorkerConfigured || typeof window === 'undefined') return;
  try {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    if (workerModule?.default) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      pdfWorkerConfigured = true;
    }
  } catch {
    // Fallback gracefully in test/non-Vite environments
  }
}

export async function extractPdfTextToMarkdown(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  pageCount: number;
}> {
  const pdfjsLib = await import('pdfjs-dist');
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
  const mammoth = await import('mammoth');
  const extractor = mammoth.extractRawText ?? (mammoth as unknown as { default?: typeof mammoth }).default?.extractRawText;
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
