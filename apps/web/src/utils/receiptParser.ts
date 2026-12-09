import { calculatePurchasePreview } from '@/engine/v1/purchase-preview';
import {
  PRODUCT_CATEGORIES,
  type ProductCategory,
  type PurchaseRecord,
  type StockMovementRecord,
  type StorageProduct,
  type TokoSakalaPayload,
} from '@/storage/types';
import { buildNormalizedUnitString } from '@/utils/catalogUnits';
import { toLocalDateKey } from '@/utils/localDate';

export const RECEIPT_PACKAGING_OPTIONS = [
  { label: 'Dus', unit: 'Dus', defaultSize: 24 },
  { label: 'Pack', unit: 'Pack', defaultSize: 12 },
  { label: 'Toples', unit: 'Toples', defaultSize: 20 },
  { label: 'Renceng', unit: 'Renceng', defaultSize: 10 },
  { label: 'Ball', unit: 'Ball', defaultSize: 10 },
  { label: 'Karton', unit: 'Karton', defaultSize: 40 },
  { label: 'Eceran (1 pcs)', unit: 'Pcs', defaultSize: 1 },
] as const;

export type ReceiptPackagingLabel = (typeof RECEIPT_PACKAGING_OPTIONS)[number]['label'];
export type ReceiptItemMode = 'RESTOCK' | 'NEW_PRODUCT';
export type ReceiptSourceMoney = 'SETORAN' | 'PRIBADI';
export type ReceiptWeekday = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';

export interface ReceiptCatalogProduct {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string;
  packSize: number;
  costPerPack?: number | null;
  sellingPricePerUnit: number;
  icon?: string;
  active?: boolean;
  discountDay?: ReceiptWeekday | null;
  discountPerUnit?: number | null;
}

export interface ReceiptOcrRawItem {
  rawName: string;
  cleanName?: string;
  suggestedCategory?: string | null;
  packagingUnit?: string | null;
  jumlahKemasanDibeli?: number | null;
  isiPerKemasanPcs?: number | null;
  isPackSizeExplicit?: boolean;
  modalPerKemasan?: number | null;
  rowSubtotal?: number | null;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface ReceiptOcrRawResponse {
  provider?: 'gemini' | 'tesseract' | 'text';
  supplierName?: string | null;
  receiptDate?: string | null;
  grandTotal?: number | null;
  rawText?: string | null;
  items: ReceiptOcrRawItem[];
}

export interface ReceiptDraftItem {
  id: string;
  rawLine: string;
  mode: ReceiptItemMode;
  matchedProductId: string | null;
  namaProduk: string;
  kategori: ProductCategory;
  ikonEmoji: string;
  kemasanPreset: ReceiptPackagingLabel;
  jumlahKemasanDibeli: number;
  isiPerKemasanPcs: number;
  needsPackSizeCheck: boolean;
  modalPerKemasan: number | null;
  isCostUnknown: boolean;
  subtotalDariNota: number | null;
  hargaJualPerPcs: number | null;
  discountDay: ReceiptWeekday | null;
  discountPerUnit: number | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  mathMismatchReason: string | null;
}

export interface ReceiptReviewDraft {
  sourceProvider: 'gemini' | 'tesseract' | 'text';
  supplierName: string;
  receiptDateKey: string;
  sourceMoney: ReceiptSourceMoney | null;
  grandTotalNota: number | null;
  items: ReceiptDraftItem[];
}

export interface ReceiptSaveProductInput {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string;
  packSize: number;
  costPerPack: number | null;
  sellingPricePerUnit: number;
  icon: string;
  active?: boolean;
  discountDay?: ReceiptWeekday | null;
  discountPerUnit?: number | null;
}

export interface ReceiptSaveResult {
  nextPayload: TokoSakalaPayload;
  newProductsCount: number;
  purchasesCount: number;
  totalPiecesAdded: number;
  totalCost: number;
}

const WHOLESALE_ABBR_REWRITES: ReadonlyArray<[RegExp, string]> = [
  [/\bmie?\s*grg\b/gi, 'Mie Goreng'],
  [/\bindm\b/gi, 'Indomie'],
  [/\bsks\b/gi, 'Suksess'],
  [/\bkpl\s*api\b/gi, 'Kapal Api'],
  [/\bg\.?\s*garam\b/gi, 'Gudang Garam'],
  [/\bgg\s*surya\b/gi, 'Gudang Garam Surya'],
  [/\bsmp\b/gi, 'Sampoerna'],
  [/\brkk\b/gi, 'Rokok'],
  [/\bth\s*pck\b/gi, 'Teh Pucuk'],
  [/\bmyk\s*grg\b/gi, 'Minyak Goreng'],
  [/\bgl\s*psr\b/gi, 'Gula Pasir'],
  [/\bsrbk\b/gi, 'Serbuk'],
  [/\bbtl\b/gi, 'Botol'],
  [/\bkcl\b/gi, 'Kecil'],
  [/\bbsr\b/gi, 'Besar'],
];

export function getDefaultEmojiForCategory(category: ProductCategory): string {
  switch (category) {
    case 'Makanan':
      return '🍜';
    case 'Minuman':
      return '💧';
    case 'Snack':
      return '🍿';
    case 'Seduhan':
      return '🧋';
    case 'Rokok':
      return '🚬';
    default:
      return '📦';
  }
}

export function mapReceiptCategory(
  productName: string,
  aiCategory?: string | null,
): ProductCategory {
  let expanded = productName;
  for (const [pattern, replacement] of WHOLESALE_ABBR_REWRITES) {
    expanded = expanded.replace(pattern, replacement);
  }
  const normalizedName = expanded.toLowerCase();

  // Keyword taxonomy matches Indonesian warung inventory accurately.
  if (
    /\b(rokok|surya|gudang\s*garam|sampoerna|mild|djarum|marlboro|esse|magnum|camel|la\s*bold|kretek|filter|slop)\b/i.test(
      normalizedName,
    )
  ) {
    return 'Rokok';
  }
  if (
    /\b(kopi|kapal\s*api|good\s*day|torabika|indocafe|luwak|energen|pop\s*ice|nutrisari|sachet|saset|seduh|teh\s*celup|susu\s*bubuk|dancow|milo|cereal)\b/i.test(
      normalizedName,
    )
  ) {
    return 'Seduhan';
  }
  if (
    /\b(aqua|le\s*minerale|teh\s*pucuk|teh\s*botol|fruit\s*tea|ultramilk|uht|floridina|mizone|pocari|sprite|fanta|cola|golda|galon|sirup|air\s*mineral|botol|jus)\b/i.test(
      normalizedName,
    )
  ) {
    return 'Minuman';
  }
  if (
    /\b(chitato|taro|nabati|saltchees|malkist|oreo|tango|beng[\s-]*beng|silverqueen|snack|keripik|wafer|biskuit|permen|cokelat|kacang|roti|pillows|pocky)\b/i.test(
      normalizedName,
    )
  ) {
    return 'Snack';
  }
  if (
    /\b(indomie|sarimi|sedaap|sedap|suksess|mie|mi\s+instan|beras|minyak\s*goreng|bimoli|sania|tropical|gula|gulaku|kecap|saos|saus|telur|sarden|tepung|royco|masako|garam|bumbu|santan)\b/i.test(
      normalizedName,
    )
  ) {
    return 'Makanan';
  }

  if (aiCategory) {
    const cleaned = aiCategory.trim().toLowerCase();
    const directMatch = PRODUCT_CATEGORIES.find((cat) => cat.toLowerCase() === cleaned);
    if (directMatch) return directMatch;
  }

  return 'Lainnya';
}

export interface NormalizedPackagingResult {
  preset: ReceiptPackagingLabel;
  unitLabel: string;
  isiPerKemasanPcs: number;
  needsPackSizeCheck: boolean;
}

const PACKAGING_LOOKUP: ReadonlyArray<{
  aliases: RegExp;
  preset: ReceiptPackagingLabel;
  unitLabel: string;
  defaultSize: number;
  fixedSize?: number;
}> = [
  { aliases: /^(?:dsn|dus)$/i, preset: 'Dus', unitLabel: 'Dus', defaultSize: 24 },
  { aliases: /^(?:lsn|lusin)$/i, preset: 'Pack', unitLabel: 'Pack', defaultSize: 12, fixedSize: 12 },
  { aliases: /^(?:pak|pack|slop|pk)$/i, preset: 'Pack', unitLabel: 'Pack', defaultSize: 12 },
  { aliases: /^(?:tpl|toples)$/i, preset: 'Toples', unitLabel: 'Toples', defaultSize: 20 },
  { aliases: /^(?:rcg|renceng|rtg)$/i, preset: 'Renceng', unitLabel: 'Renceng', defaultSize: 10 },
  { aliases: /^(?:bal|ball)$/i, preset: 'Ball', unitLabel: 'Ball', defaultSize: 10 },
  { aliases: /^(?:krtn|karton|box|ktn|crt)$/i, preset: 'Karton', unitLabel: 'Karton', defaultSize: 40 },
  {
    aliases: /^(?:pcs|btr|bks|btl|bh|ecer|eceran|biji|buah|satuan|pc)$/i,
    preset: 'Eceran (1 pcs)',
    unitLabel: 'Pcs',
    defaultSize: 1,
    fixedSize: 1,
  },
];

export function normalizeReceiptPackaging(
  rawUnit?: string | null,
  explicitPackSize?: number | null,
  isPackSizeExplicit = false,
): NormalizedPackagingResult {
  const token = (rawUnit || '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]/g, '');

  const directPreset = RECEIPT_PACKAGING_OPTIONS.find(
    (opt) => opt.label.toLowerCase() === (rawUnit || '').trim().toLowerCase(),
  );
  if (directPreset) {
    if (directPreset.label === 'Eceran (1 pcs)') {
      return {
        preset: 'Eceran (1 pcs)',
        unitLabel: 'Pcs',
        isiPerKemasanPcs: 1,
        needsPackSizeCheck: false,
      };
    }
    const validExplicit = Number.isFinite(explicitPackSize) && (explicitPackSize ?? 0) >= 1
      ? Math.trunc(explicitPackSize as number)
      : null;
    return {
      preset: directPreset.label,
      unitLabel: directPreset.unit,
      isiPerKemasanPcs: validExplicit ?? directPreset.defaultSize,
      needsPackSizeCheck: !isPackSizeExplicit && !validExplicit,
    };
  }

  for (const rule of PACKAGING_LOOKUP) {
    if (rule.aliases.test(token)) {
      if (rule.preset === 'Eceran (1 pcs)') {
        return {
          preset: 'Eceran (1 pcs)',
          unitLabel: 'Pcs',
          isiPerKemasanPcs: 1,
          needsPackSizeCheck: false,
        };
      }
      const validExplicit = Number.isFinite(explicitPackSize) && (explicitPackSize ?? 0) >= 1
        ? Math.trunc(explicitPackSize as number)
        : null;
      const resolvedSize = validExplicit ?? rule.fixedSize ?? rule.defaultSize;
      const fromLusin = /^(?:lsn|lusin)$/i.test(token);
      return {
        preset: rule.preset,
        unitLabel: rule.unitLabel,
        isiPerKemasanPcs: resolvedSize,
        needsPackSizeCheck: !fromLusin && !isPackSizeExplicit && !validExplicit,
      };
    }
  }

  const validExplicit = Number.isFinite(explicitPackSize) && (explicitPackSize ?? 0) >= 1
    ? Math.trunc(explicitPackSize as number)
    : null;
  if (validExplicit === 1) {
    return {
      preset: 'Eceran (1 pcs)',
      unitLabel: 'Pcs',
      isiPerKemasanPcs: 1,
      needsPackSizeCheck: false,
    };
  }
  return {
    preset: 'Pack',
    unitLabel: 'Pack',
    isiPerKemasanPcs: validExplicit ?? 12,
    needsPackSizeCheck: !isPackSizeExplicit && !validExplicit,
  };
}

export function cleanReceiptProductName(raw: string): string {
  let text = raw
    .replace(/\s+/g, ' ')
    .replace(/(?:@|isi)\s*\d+\s*(?:pcs|bks|btl|btr)?/gi, ' ')
    .replace(/\b\d+\s*(?:dsn|dus|lsn|lusin|pak|pack|slop|tpl|toples|rcg|renceng|rtg|bal|ball|krtn|karton|box|pcs|btr|bks|btl|bh|ecer)\b/gi, ' ')
    .replace(/\b(?:dsn|dus|lsn|lusin|pak|pack|slop|tpl|toples|rcg|renceng|rtg|bal|ball|krtn|karton|box|ecer)\b/gi, ' ')
    .trim();

  for (const [pattern, replacement] of WHOLESALE_ABBR_REWRITES) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/\s{2,}/g, ' ').replace(/^[-x×*\d.,:\s]+/, '').trim();
  if (!text) return raw.trim();

  return text
    .split(' ')
    .map((word) => {
      if (/^\d+(?:ml|gr|g|kg|l)$/i.test(word)) return word.toLowerCase();
      if (word.length <= 2 && /^[A-Z0-9]+$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function parseIndonesianMoneyNumber(token: string): number | null {
  const trimmed = token.trim().replace(/^rp\.?\s*/i, '');
  if (!trimmed) return null;

  const thousandsUnitMatch = /^(\d+(?:[.,]\d{1,2})?)\s*(?:rb|ribu|k)\b/i.exec(trimmed);
  if (thousandsUnitMatch) {
    const normalizedFloat = thousandsUnitMatch[1].replace(',', '.');
    const val = Math.round(Number(normalizedFloat) * 1000);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  // Handle thousand-dot notation like 72.000 or 1.250.000 vs plain 72000 or 72,000
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(trimmed)) {
    const intPart = trimmed.split(',')[0].replace(/\./g, '');
    const val = Number(intPart);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(trimmed)) {
    const intPart = trimmed.split('.')[0].replace(/,/g, '');
    const val = Number(intPart);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  const digitsOnly = trimmed.replace(/[^\d]/g, '');
  if (!digitsOnly) return null;
  const val = Number(digitsOnly);
  return Number.isSafeInteger(val) && val > 0 ? val : null;
}

function parseReceiptDateToKey(raw: string | null | undefined): string {
  if (!raw) return toLocalDateKey();
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const dmyMatch = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const rawYear = Number(dmyMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const candidate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const todayKey = toLocalDateKey();
      return candidate > todayKey ? todayKey : candidate;
    }
  }

  const monthNames: Record<string, number> = {
    jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3, apr: 4, april: 4,
    mei: 5, may: 5, jun: 6, juni: 6, jul: 7, juli: 7, agt: 8, agu: 8, agustus: 8, aug: 8,
    sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10,
    nov: 11, november: 11, des: 12, desember: 12, dec: 12,
  };
  const namedMatch = /\b(\d{1,2})\s+([a-zA-Z]+)\s+(\d{2,4})\b/.exec(trimmed);
  if (namedMatch) {
    const month = monthNames[namedMatch[2].toLowerCase()];
    const day = Number(namedMatch[1]);
    const rawYear = Number(namedMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month && day >= 1 && day <= 31) {
      const candidate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const todayKey = toLocalDateKey();
      return candidate > todayKey ? todayKey : candidate;
    }
  }

  return toLocalDateKey();
}

const FOOTER_NOISE_RE = /^(?:total|grand\s*total|sub\s*total|subtotal|tunai|cash|kembali|kembalian|bayar|diskon|potongan|ppn|pajak|kasir|admin|terima\s*kasih|trima\s*kasih|matur\s*nuwun|no\.?\s*nota|faktur|tgl|tanggal|jl\.|jalan|telp|hp|wa|ig)\b/i;

export function parseReceiptText(rawText: string): ReceiptOcrRawResponse {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let supplierName: string | null = null;
  let receiptDate: string | null = null;
  let grandTotal: number | null = null;
  const items: ReceiptOcrRawItem[] = [];

  for (let i = 0; i < Math.min(4, lines.length); i += 1) {
    const candidate = lines[i];
    if (
      !supplierName &&
      candidate.length >= 3 &&
      !/\d+\s*(?:dsn|dus|pak|pack|rcg|renceng|lsn|lusin|pcs|btl|bks|krtn|karton)/i.test(candidate) &&
      !/@\s*\d|rp\s*\d/i.test(candidate) &&
      !/^(?:jl\.|telp|wa|no\.?\s*nota|tgl)/i.test(candidate)
    ) {
      supplierName = candidate.replace(/^[:\-\s]+|[:\-\s]+$/g, '').slice(0, 60);
      break;
    }
  }

  for (const line of lines) {
    if (!receiptDate) {
      const dateMatch = /(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}\s+(?:jan|feb|mar|apr|mei|jun|jul|agt|agu|sep|sept|okt|nov|des)[a-z]*\s+\d{2,4})/i.exec(line);
      if (dateMatch) receiptDate = parseReceiptDateToKey(dateMatch[1]);
    }
    const totalMatch = /(?:grand\s*total|total\s*(?:belanja|bayar|akhir|nota)?)\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+)/i.exec(line);
    if (totalMatch) {
      const parsedTotal = parseIndonesianMoneyNumber(totalMatch[1]);
      if (parsedTotal) grandTotal = parsedTotal;
    }
  }

  const unitRegex = /(dsn|dus|lsn|lusin|pak|pack|slop|tpl|toples|rcg|renceng|rtg|bal|ball|krtn|karton|box|pcs|btr|bks|btl|bh|ecer)/i;
  const explicitSizeRe =
    /\bisi\s*(\d{1,3})(?:\s*(?:pcs|bks|btl|btr|biji))?\b(?![.,]\d)|@\s*(\d{1,3})\s*(?:pcs|bks|btl|btr|biji)\b|\b(\d{1,3})\s*(?:pcs|bks|btl|btr)\s*\/\s*(?:dus|pak|pack|krtn|karton|rcg|renceng)\b/i;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (FOOTER_NOISE_RE.test(line)) continue;
    if (supplierName && line.toLowerCase().includes(supplierName.toLowerCase()) && !/\d/.test(line)) continue;

    // Look ahead for two-line POS format: Line A = "INDOMIE GORENG 85G", Line B = "2 DUS x 112.000 = 224.000"
    let combinedLine = line;
    const nextLine = lines[i + 1];
    const hasPriceOnLine = /(?:@|x|×|=|\s)(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,})\b/i.test(line);
    if (
      !hasPriceOnLine &&
      nextLine &&
      !FOOTER_NOISE_RE.test(nextLine) &&
      /^\d+\s*(?:[a-z]+\s*)?(?:x|×|@)/i.test(nextLine)
    ) {
      combinedLine = `${line} ${nextLine}`;
      i += 1;
    }

    const sizeMatch = explicitSizeRe.exec(combinedLine);
    const explicitPackSize = sizeMatch ? Number(sizeMatch[1] || sizeMatch[2] || sizeMatch[3]) : null;
    const lineWithoutExplicitSize = sizeMatch
      ? combinedLine.replace(sizeMatch[0], ' ')
      : combinedLine;

    const qtyUnitMatch =
      /(?:^|\s)(\d{1,4})\s*(dsn|dus|lsn|lusin|pak|pack|slop|tpl|toples|rcg|renceng|rtg|bal|ball|krtn|karton|box|pcs|btr|bks|btl|bh|ecer)\b/i.exec(
        lineWithoutExplicitSize,
      );
    const qtyTimesPriceMatch =
      /(?:^|\s)(\d{1,4})\s*[x×]\s*(?:rp\.?\s*)?([\d.,]{3,})/i.exec(lineWithoutExplicitSize);

    const qty = qtyUnitMatch
      ? Math.max(1, Number(qtyUnitMatch[1]))
      : qtyTimesPriceMatch
        ? Math.max(1, Number(qtyTimesPriceMatch[1]))
        : 1;

    const unitTokenMatch = unitRegex.exec(lineWithoutExplicitSize);
    const unitToken = qtyUnitMatch?.[2] || unitTokenMatch?.[1] || null;

    // Extract money tokens from the remainder of the line (exclude quantities/sizes)
    const strippedForMoney = lineWithoutExplicitSize
      .replace(/\b\d+\s*(?:gr|g|ml|kg|l)\b/gi, ' ')
      .replace(qtyUnitMatch?.[0] ?? '__none__', ' ');

    const moneyCandidates: number[] = [];
    const moneyRe = /(?:@\s*|rp\.?\s*|x\s*|×\s*|=\s*|\s)(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/gi;
    let m: RegExpExecArray | null;
    while ((m = moneyRe.exec(strippedForMoney)) !== null) {
      const val = parseIndonesianMoneyNumber(m[1]);
      if (val && val >= 200) {
        moneyCandidates.push(val);
      }
    }

    if (!qtyUnitMatch && moneyCandidates.length === 0) continue;

    let modalPerKemasan: number | null = null;
    let rowSubtotal: number | null = null;

    if (moneyCandidates.length >= 2) {
      const first = moneyCandidates[moneyCandidates.length - 2];
      const second = moneyCandidates[moneyCandidates.length - 1];
      if (Math.abs(qty * first - second) <= Math.max(500, Math.round(second * 0.05))) {
        modalPerKemasan = first;
        rowSubtotal = second;
      } else if (qty === 1) {
        modalPerKemasan = second;
        rowSubtotal = second;
      } else {
        modalPerKemasan = first;
        rowSubtotal = second;
      }
    } else if (moneyCandidates.length === 1) {
      const singleVal = moneyCandidates[0];
      const hasAtSymbol = /@\s*(?:rp\.?\s*)?[\d.,]+/i.test(lineWithoutExplicitSize);
      if (hasAtSymbol || qty === 1) {
        modalPerKemasan = singleVal;
        rowSubtotal = qty * singleVal;
      } else {
        rowSubtotal = singleVal;
        modalPerKemasan = Math.round(singleVal / qty);
      }
    }

    const nameCandidate = lineWithoutExplicitSize
      .replace(/(?:@|x|×|=)\s*(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, ' ')
      .replace(/(?:rp\.?\s*)?\b\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)\b/gi, ' ')
      .replace(/(?:rp\.?\s*)?\b\d{1,3}(?:[.,]\d{3})+\b/gi, ' ')
      .replace(/\b\d{4,}\b/g, ' ')
      .trim();

    const cleanName = cleanReceiptProductName(nameCandidate || line);
    if (!cleanName || cleanName.length < 2) continue;

    items.push({
      rawName: line,
      cleanName,
      suggestedCategory: mapReceiptCategory(cleanName),
      packagingUnit: unitToken,
      jumlahKemasanDibeli: qty,
      isiPerKemasanPcs: explicitPackSize,
      isPackSizeExplicit: Boolean(explicitPackSize),
      modalPerKemasan,
      rowSubtotal,
      confidence: modalPerKemasan ? 'HIGH' : 'MEDIUM',
    });
  }

  return {
    provider: 'text',
    supplierName,
    receiptDate: receiptDate || toLocalDateKey(),
    grandTotal,
    rawText,
    items,
  };
}

function tokenizeProductName(name: string): string[] {
  return cleanReceiptProductName(name)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !/^(?:pcs|dus|pack|box|renceng|toples|ball|karton)$/.test(token));
}

export function findBestCatalogMatch(
  itemName: string,
  catalog: readonly Pick<ReceiptCatalogProduct, 'id' | 'name' | 'active'>[],
): string | null {
  const queryTokens = tokenizeProductName(itemName);
  if (queryTokens.length === 0) return null;
  const queryJoined = queryTokens.join(' ');

  let bestId: string | null = null;
  let bestScore = 0;

  for (const prod of catalog) {
    if (prod.active === false) continue;
    const prodTokens = tokenizeProductName(prod.name);
    if (prodTokens.length === 0) continue;
    const prodJoined = prodTokens.join(' ');

    if (prodJoined === queryJoined) return prod.id;

    let overlap = 0;
    for (const qt of queryTokens) {
      if (prodTokens.some((pt) => pt === qt || (qt.length >= 4 && (pt.startsWith(qt) || qt.startsWith(pt))))) {
        overlap += 1;
      }
    }

    const unionSize = new Set([...queryTokens, ...prodTokens]).size;
    const jaccard = unionSize > 0 ? overlap / unionSize : 0;
    const queryCoverage = overlap / queryTokens.length;
    const score = jaccard * 0.6 + queryCoverage * 0.4;

    if (score >= 0.58 && overlap >= 1 && score > bestScore) {
      bestScore = score;
      bestId = prod.id;
    }
  }

  return bestId;
}

export function computeRowMathMismatch(
  jumlahKemasanDibeli: number,
  modalPerKemasan: number | null,
  subtotalDariNota: number | null,
): string | null {
  if (!modalPerKemasan || modalPerKemasan <= 0 || !subtotalDariNota || subtotalDariNota <= 0) {
    return null;
  }
  const expected = Math.max(1, jumlahKemasanDibeli) * modalPerKemasan;
  const diff = Math.abs(expected - subtotalDariNota);
  const tolerance = Math.max(100, Math.round(subtotalDariNota * 0.01));
  if (diff > tolerance) {
    const fmt = new Intl.NumberFormat('id-ID');
    return `Hitungan ${jumlahKemasanDibeli} × Rp ${fmt.format(modalPerKemasan)} = Rp ${fmt.format(expected)}, beda dari nota Rp ${fmt.format(subtotalDariNota)}`;
  }
  return null;
}

export function computeDraftGrandTotalMismatch(
  items: readonly ReceiptDraftItem[],
  grandTotalNota: number | null,
): boolean {
  if (!grandTotalNota || grandTotalNota <= 0 || items.length === 0) return false;
  const computedSum = items.reduce((sum, item) => {
    if (item.isCostUnknown || !item.modalPerKemasan || item.modalPerKemasan <= 0) return sum;
    return sum + Math.max(1, item.jumlahKemasanDibeli) * item.modalPerKemasan;
  }, 0);
  if (computedSum <= 0) return false;
  const tolerance = Math.max(500, Math.round(grandTotalNota * 0.01));
  return Math.abs(computedSum - grandTotalNota) > tolerance;
}

export function computeModalPerPcsWithCore(
  modalPerKemasan: number | null,
  isiPerKemasanPcs: number,
  hargaJualPerPcs: number | null = 0,
): { modalPerPcs: number | null; unitProfit: number | null } {
  if (modalPerKemasan === null || modalPerKemasan <= 0 || isiPerKemasanPcs < 1) {
    return { modalPerPcs: null, unitProfit: null };
  }
  const preview = calculatePurchasePreview({
    packs: 1,
    unitsPerPack: Math.max(1, Math.trunc(isiPerKemasanPcs)),
    costPerPack: Math.max(0, Math.trunc(modalPerKemasan)),
    sellingPricePerUnit: Math.max(0, Math.trunc(hargaJualPerPcs ?? 0)),
  });
  if (!preview) return { modalPerPcs: null, unitProfit: null };
  return {
    modalPerPcs: preview.unitCostRounded,
    unitProfit: hargaJualPerPcs && hargaJualPerPcs > 0 ? preview.unitPriceDifference : null,
  };
}

export function createDraftItemFromRaw(
  raw: ReceiptOcrRawItem,
  catalog: readonly ReceiptCatalogProduct[],
  index: number,
): ReceiptDraftItem {
  const namaProduk = (raw.cleanName || cleanReceiptProductName(raw.rawName)).trim() || `Item Nota ${index + 1}`;
  const matchedProductId = findBestCatalogMatch(namaProduk, catalog);
  const matchedProduct = matchedProductId ? catalog.find((p) => p.id === matchedProductId) ?? null : null;

  const packInfo = normalizeReceiptPackaging(
    raw.packagingUnit || matchedProduct?.unit,
    raw.isiPerKemasanPcs ?? (matchedProduct && !raw.packagingUnit ? matchedProduct.packSize : null),
    Boolean(raw.isPackSizeExplicit || (!raw.packagingUnit && matchedProduct)),
  );

  const kategori = matchedProduct?.category ?? mapReceiptCategory(namaProduk, raw.suggestedCategory);
  const jumlahKemasanDibeli = Math.max(1, Math.trunc(raw.jumlahKemasanDibeli || 1));

  let modalPerKemasan =
    raw.modalPerKemasan && raw.modalPerKemasan > 0
      ? Math.round(raw.modalPerKemasan)
      : raw.rowSubtotal && raw.rowSubtotal > 0
        ? Math.round(raw.rowSubtotal / jumlahKemasanDibeli)
        : null;
  if (modalPerKemasan !== null && modalPerKemasan <= 0) modalPerKemasan = null;

  const subtotalDariNota =
    raw.rowSubtotal && raw.rowSubtotal > 0
      ? Math.round(raw.rowSubtotal)
      : modalPerKemasan
        ? jumlahKemasanDibeli * modalPerKemasan
        : null;

  return {
    id: `rcpt-row-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 5)}`,
    rawLine: raw.rawName,
    mode: matchedProduct ? 'RESTOCK' : 'NEW_PRODUCT',
    matchedProductId: matchedProduct?.id ?? null,
    namaProduk: matchedProduct?.name ?? namaProduk,
    kategori,
    ikonEmoji: matchedProduct?.icon || getDefaultEmojiForCategory(kategori),
    kemasanPreset: packInfo.preset,
    jumlahKemasanDibeli,
    isiPerKemasanPcs: packInfo.isiPerKemasanPcs,
    needsPackSizeCheck: packInfo.needsPackSizeCheck && !matchedProduct,
    modalPerKemasan,
    isCostUnknown: modalPerKemasan === null,
    subtotalDariNota,
    hargaJualPerPcs: matchedProduct?.sellingPricePerUnit ?? null,
    discountDay: matchedProduct?.discountDay ?? null,
    discountPerUnit: matchedProduct?.discountPerUnit ?? null,
    confidence: raw.confidence ?? (modalPerKemasan ? 'MEDIUM' : 'LOW'),
    mathMismatchReason: computeRowMathMismatch(jumlahKemasanDibeli, modalPerKemasan, subtotalDariNota),
  };
}

export function buildReceiptReviewDraft(
  ocrResponse: ReceiptOcrRawResponse,
  catalog: readonly ReceiptCatalogProduct[],
): ReceiptReviewDraft {
  const parsedItems = ocrResponse.items.map((item, idx) =>
    createDraftItemFromRaw(item, catalog, idx),
  );
  return {
    sourceProvider: ocrResponse.provider ?? 'text',
    supplierName: (ocrResponse.supplierName || '').trim(),
    receiptDateKey: parseReceiptDateToKey(ocrResponse.receiptDate),
    sourceMoney: null,
    grandTotalNota: ocrResponse.grandTotal && ocrResponse.grandTotal > 0 ? Math.round(ocrResponse.grandTotal) : null,
    items: parsedItems,
  };
}

export function createBlankReceiptDraftItem(index = 0): ReceiptDraftItem {
  return {
    id: `rcpt-manual-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 5)}`,
    rawLine: '',
    mode: 'NEW_PRODUCT',
    matchedProductId: null,
    namaProduk: '',
    kategori: 'Makanan',
    ikonEmoji: '🍜',
    kemasanPreset: 'Dus',
    jumlahKemasanDibeli: 1,
    isiPerKemasanPcs: 24,
    needsPackSizeCheck: false,
    modalPerKemasan: null,
    isCostUnknown: false,
    subtotalDariNota: null,
    hargaJualPerPcs: null,
    discountDay: null,
    discountPerUnit: null,
    confidence: 'HIGH',
    mathMismatchReason: null,
  };
}

export async function recognizeReceiptImageWithTesseract(
  imageBlob: Blob,
): Promise<ReceiptOcrRawResponse> {
  const { createWorker } = await import('tesseract.js');
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    try {
      worker = await createWorker('ind+eng');
    } catch {
      worker = await createWorker('eng');
    }
    const result = await worker.recognize(imageBlob);
    const extractedText = result?.data?.text || '';
    const parsed = parseReceiptText(extractedText);
    return {
      ...parsed,
      provider: 'tesseract',
    };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => undefined);
    }
  }
}

export function buildReceiptSavePayload(params: {
  draft: ReceiptReviewDraft;
  currentPayload: TokoSakalaPayload;
  catalog: readonly ReceiptCatalogProduct[];
  occurredAtIso: string;
}): ReceiptSaveResult {
  const { draft, currentPayload, catalog, occurredAtIso } = params;
  if (!draft.sourceMoney) {
    throw new Error('SOURCE_MONEY_REQUIRED');
  }
  const confirmedSourceMoney: ReceiptSourceMoney = draft.sourceMoney;
  if (draft.items.length === 0) {
    throw new Error('RECEIPT_ITEMS_EMPTY');
  }

  const newProducts: StorageProduct[] = [];
  const newPurchases: PurchaseRecord[] = [];
  const newMovements: StockMovementRecord[] = [];
  const seenNewProductNames = new Set(catalog.map((p) => p.name.trim().toLowerCase()));
  const supplierRef = draft.supplierName.trim().slice(0, 48);
  let totalPiecesAdded = 0;
  let totalCost = 0;

  draft.items.forEach((item, index) => {
    const qty = Math.max(1, Math.trunc(item.jumlahKemasanDibeli));
    const isi = item.kemasanPreset === 'Eceran (1 pcs)' ? 1 : Math.max(1, Math.trunc(item.isiPerKemasanPcs));
    const pieces = qty * isi;
    const itemTotalCost = !item.isCostUnknown && item.modalPerKemasan && item.modalPerKemasan > 0
      ? qty * Math.round(item.modalPerKemasan)
      : 0;

    let targetProductId = item.matchedProductId;

    if (item.mode === 'NEW_PRODUCT') {
      const cleanName = item.namaProduk.trim();
      if (!cleanName) {
        throw new Error(`EMPTY_PRODUCT_NAME:${index + 1}`);
      }
      if (seenNewProductNames.has(cleanName.toLowerCase())) {
        throw new Error(`DUPLICATE_PRODUCT_NAME:${cleanName}`);
      }
      const sellPrice = item.hargaJualPerPcs ? Math.trunc(item.hargaJualPerPcs) : 0;
      if (sellPrice <= 0) {
        throw new Error(`MISSING_SELLING_PRICE:${cleanName}`);
      }
      if (item.discountDay && (!item.discountPerUnit || item.discountPerUnit <= 0)) {
        throw new Error(`INVALID_DISCOUNT_AMOUNT:${cleanName}`);
      }

      seenNewProductNames.add(cleanName.toLowerCase());
      const presetOpt = RECEIPT_PACKAGING_OPTIONS.find((opt) => opt.label === item.kemasanPreset) ?? RECEIPT_PACKAGING_OPTIONS[0];
      const normalizedUnit = isi === 1
        ? 'Pcs'
        : buildNormalizedUnitString(presetOpt.unit, isi);

      const newProductId = `prod-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 6)}`;
      targetProductId = newProductId;

      newProducts.push({
        id: newProductId,
        name: cleanName,
        category: item.kategori,
        unit: normalizedUnit,
        packSize: isi,
        costPerPack: !item.isCostUnknown && item.modalPerKemasan && item.modalPerKemasan > 0
          ? Math.round(item.modalPerKemasan)
          : null,
        sellingPricePerUnit: sellPrice,
        icon: item.ikonEmoji || getDefaultEmojiForCategory(item.kategori),
        active: true,
        discountDay: item.discountDay ?? null,
        discountPerUnit: item.discountDay && item.discountPerUnit ? Math.trunc(item.discountPerUnit) : null,
      });
    } else {
      if (!targetProductId || !catalog.some((p) => p.id === targetProductId)) {
        throw new Error(`MISSING_MATCHED_PRODUCT:${item.namaProduk || index + 1}`);
      }
    }

    totalPiecesAdded += pieces;
    totalCost += itemTotalCost;

    const unitLabelForNote = item.kemasanPreset === 'Eceran (1 pcs)'
      ? 'pcs'
      : `${RECEIPT_PACKAGING_OPTIONS.find((opt) => opt.label === item.kemasanPreset)?.unit ?? item.kemasanPreset} (@${isi} pcs)`;
    const supplierSuffix = supplierRef ? ` · ${supplierRef}` : '';

    if (itemTotalCost > 0) {
      newPurchases.push({
        id: `purch-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        occurredAt: occurredAtIso,
        productId: targetProductId,
        packs: qty,
        unitsPerPack: isi,
        totalCost: itemTotalCost,
        sourceMoney: confirmedSourceMoney,
        ...(supplierRef ? { receiptRef: supplierRef.slice(0, 60) } : {}),
      });
    }

    newMovements.push({
      id: `mov-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      occurredAt: occurredAtIso,
      productId: targetProductId,
      type: 'IN_PURCHASE',
      quantity: pieces,
      unit: 'pcs',
      notes: itemTotalCost > 0
        ? `Nota${supplierSuffix}: ${qty} ${unitLabelForNote}`
        : `Nota${supplierSuffix}: ${qty} ${unitLabelForNote} (modal belum diketahui)`,
    });
  });

  const nextPayload: TokoSakalaPayload = {
    ...currentPayload,
    products: [...(currentPayload.products || []), ...newProducts],
    purchaseRecords: [...newPurchases, ...(currentPayload.purchaseRecords || [])],
    stockMovements: [...newMovements, ...(currentPayload.stockMovements || [])],
  };

  return {
    nextPayload,
    newProductsCount: newProducts.length,
    purchasesCount: draft.items.length,
    totalPiecesAdded,
    totalCost,
  };
}
