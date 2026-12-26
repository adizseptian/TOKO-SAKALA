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
import {
  OcrAdapterResponseSchema,
  ParsedReceiptDraftClientSchema,
  ReceiptSavePayloadContractSchema,
  type ReceiptExtractionSource,
  type ReceiptOcrProvider,
} from '@/utils/receiptSchemas';

export type { ReceiptExtractionSource, ReceiptOcrProvider };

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
  extraLoosePcs?: number | null;
  isFreeBonus?: boolean;
  needsThousandsSuggestion?: boolean;
  shorthandDecimalModal?: number | null;
  modalPerKemasan?: number | null;
  rowSubtotal?: number | null;
  confidenceScore?: number;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  needsReview?: boolean;
  mathMismatchReason?: string | null;
}

export interface ReceiptOcrRawResponse {
  provider?: ReceiptOcrProvider;
  extractionSource?: ReceiptExtractionSource;
  modelUsed?: string;
  supplierName?: string | null;
  receiptDate?: string | null;
  grandTotal?: number | null;
  discountTotal?: number | null;
  extraFeeTotal?: number | null;
  averageConfidence?: number;
  hasValidNumericLines?: boolean;
  fallbackTriggered?: boolean;
  fallbackReason?: string | null;
  parseNotice?: string | null;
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
  extraLoosePcs: number;
  needsPackSizeCheck: boolean;
  needsThousandsSuggestion: boolean;
  shorthandRawModal: number | null;
  isFreeBonus: boolean;
  modalPerKemasan: number | null;
  isCostUnknown: boolean;
  subtotalDariNota: number | null;
  hargaJualPerPcs: number | null;
  discountDay: ReceiptWeekday | null;
  discountPerUnit: number | null;
  confidenceScore: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  needsReview: boolean;
  mathMismatchReason: string | null;
}

export interface ReceiptReviewDraft {
  sourceProvider: ReceiptOcrProvider;
  extractionSource: ReceiptExtractionSource;
  averageConfidence: number;
  fallbackTriggered: boolean;
  fallbackReason: string | null;
  parseNotice: string | null;
  supplierName: string;
  receiptDateKey: string;
  sourceMoney: ReceiptSourceMoney | null;
  grandTotalNota: number | null;
  discountNota: number | null;
  extraFeeNota: number | null;
  items: ReceiptDraftItem[];
}

export interface ReceiptSaveResult {
  nextPayload: TokoSakalaPayload;
  newProductsCount: number;
  purchasesCount: number;
  totalPiecesAdded: number;
  totalCost: number;
}

const WHOLESALE_ABBR_REWRITES: ReadonlyArray<[RegExp, string]> = [
  [/\bindm\b/gi, 'Indomie'],
  [/\bidm\b/gi, 'Indomie'],
  [/\bsdp\b/gi, 'Mie Sedaap'],
  [/\bsks\b/gi, 'Mie Suksess'],
  [/\bmie?\s*grg\b/gi, 'Mie Goreng'],
  [/\bmyk\s*grg\b/gi, 'Minyak Goreng'],
  [/\b(?:myk|mg)\b/gi, 'Minyak Goreng'],
  [/\bgl\s*psr\b/gi, 'Gula Pasir'],
  [/\bglp\b/gi, 'Gula Pasir'],
  [/\btrg\b/gi, 'Terigu'],
  [/\btlr\b/gi, 'Telur'],
  [/\bkcp\b/gi, 'Kecap'],
  [/\bkpl\s*api\b/gi, 'Kapal Api'],
  [/\bkpi\b/gi, 'Kopi'],
  [/\bskm\b/gi, 'Susu Kental Manis'],
  [/\bamdk\b/gi, 'Air Mineral'],
  [/\bg\.?\s*garam\b/gi, 'Gudang Garam'],
  [/\bgg\s*surya\b/gi, 'Gudang Garam Surya'],
  [/\bsmp\b/gi, 'Sampoerna'],
  [/\bth\s*pck\b/gi, 'Teh Pucuk'],
  [/\brkk\b/gi, 'Rokok'],
  [/\bftr\b/gi, 'Filter'],
  [/\bkrtk\b/gi, 'Kretek'],
  [/\bmld\b/gi, 'Mild'],
  [/\bsbn\b/gi, 'Sabun'],
  [/\bdtr\b/gi, 'Deterjen'],
  [/\bshp\b/gi, 'Shampoo'],
  [/\bpsg\b/gi, 'Pasta Gigi'],
  [/\btsu\b/gi, 'Tisu'],
  [/\bgrg\b/gi, 'Goreng'],
  [/\brbs\b/gi, 'Rebus'],
  [/\bbwg\b/gi, 'Bawang'],
  [/\baym\b/gi, 'Ayam'],
  [/\brnd\b/gi, 'Rendang'],
  [/\bpds\b/gi, 'Pedas'],
  [/\bcklt\b/gi, 'Cokelat'],
  [/\bkju\b/gi, 'Keju'],
  [/\bsrbk\b/gi, 'Serbuk'],
  [/\brfl\b/gi, 'Refill'],
  [/\bpch\b/gi, 'Pouch'],
  [/\bbtl\b/gi, 'Botol'],
  [/\bsach\b/gi, 'Sachet'],
  [/\bkcl\b/gi, 'Kecil'],
  [/\bsdg\b/gi, 'Sedang'],
  [/\bbsr\b/gi, 'Besar'],
  [/\bjmb\b/gi, 'Jumbo'],
];

const BULK_PACKAGING_PRESETS = new Set<ReceiptPackagingLabel>(['Dus', 'Karton', 'Ball', 'Pack']);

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
    /\b(indomie|sarimi|sedaap|sedap|suksess|mie|mi\s+instan|beras|minyak\s*goreng|bimoli|sania|tropical|gula|gulaku|terigu|segitiga|kecap|saos|saus|telur|sarden|tepung|royco|masako|garam|bumbu|santan)\b/i.test(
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
  explicitFixed?: boolean;
}> = [
  { aliases: /^(?:dsn|dus|ds)$/i, preset: 'Dus', unitLabel: 'Dus', defaultSize: 24 },
  { aliases: /^(?:gros|grs)$/i, preset: 'Karton', unitLabel: 'Karton', defaultSize: 144, fixedSize: 144, explicitFixed: true },
  { aliases: /^(?:krtn|karton|krt|ctn|box|bx|ktn|crt)$/i, preset: 'Karton', unitLabel: 'Karton', defaultSize: 40 },
  { aliases: /^(?:lsn|lusin|dz)$/i, preset: 'Pack', unitLabel: 'Pack', defaultSize: 12, fixedSize: 12, explicitFixed: true },
  { aliases: /^(?:kdi|kodi)$/i, preset: 'Pack', unitLabel: 'Pack', defaultSize: 20, fixedSize: 20, explicitFixed: true },
  { aliases: /^(?:slp)$/i, preset: 'Pack', unitLabel: 'Pack', defaultSize: 10, fixedSize: 10, explicitFixed: true },
  { aliases: /^(?:pak|pack|slop|pck|pk)$/i, preset: 'Pack', unitLabel: 'Pack', defaultSize: 12 },
  { aliases: /^(?:tpl|toples|top)$/i, preset: 'Toples', unitLabel: 'Toples', defaultSize: 20 },
  { aliases: /^(?:rcg|renceng|rtg|renc)$/i, preset: 'Renceng', unitLabel: 'Renceng', defaultSize: 10 },
  { aliases: /^(?:bal|ball|bl|sak|zak|krg)$/i, preset: 'Ball', unitLabel: 'Ball', defaultSize: 10 },
  {
    aliases: /^(?:pcs|btr|bks|btl|bh|sch|sach|sachet|klg|pch|tb|gls|lbr|jrg|gln|ecer|eceran|biji|buah|satuan|pc|kg|gr|g|ml|l|ltr)$/i,
    preset: 'Eceran (1 pcs)',
    unitLabel: 'Pcs',
    defaultSize: 1,
    fixedSize: 1,
    explicitFixed: true,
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
      return {
        preset: rule.preset,
        unitLabel: rule.unitLabel,
        isiPerKemasanPcs: resolvedSize,
        needsPackSizeCheck: !rule.explicitFixed && !isPackSizeExplicit && !validExplicit,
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

/**
 * 4.1 OCR Character Confusion Matrix:
 * Converts visually confused letters inside numeric tokens while protecting words & weights (e.g. 85G, 220ml).
 */
export function recoverOcrNumericToken(rawToken: string): string {
  let token = rawToken.trim();
  if (!token) return '';

  // Strip table cell border '|'
  token = token.replace(/\|+/g, '');
  // Strip damaged currency prefixes (Rp, Kp, 8p, Bp, IDR)
  token = token.replace(/^(?:rp|kp|8p|bp|idr)\.?\s*/i, '');

  // Preserve optional k/rb/ribu unit suffix at end
  const suffixMatch = /^(.*?)\s*(rb|ribu|k)$/i.exec(token);
  const suffix = suffixMatch ? suffixMatch[2] : '';
  let core = suffixMatch ? suffixMatch[1] : token;

  // Map visually confused OCR characters inside numbers
  core = core
    .replace(/[ODQC]/gi, (ch) => (ch === ch.toUpperCase() || /[^a-zA-Z]/.test(ch) ? '0' : '0'))
    .replace(/[Il!\]]/g, '1')
    .replace(/[B&]/g, '8')
    .replace(/[Ss]/g, '5')
    .replace(/[Zz]/g, '2')
    .replace(/[Gb]/g, '6');

  // Trim right-most zero-cent decimal portion (.00 or ,00) when preceded by >=3 integer digits
  if (/^\d{1,3}(?:\.\d{3})+,00$/.test(core) || /^\d{4,},00$/.test(core)) {
    core = core.slice(0, -3);
  } else if (/^\d{1,3}(?:,\d{3})+\.00$/.test(core) || /^\d{4,}\.00$/.test(core)) {
    core = core.slice(0, -3);
  }

  return `${core}${suffix}`;
}

export function recoverOcrDigitsInLine(rawLine: string): string {
  // Normalize table cell pipes, glued qty+unit ("3PCS" -> "3 PCS"), and damaged currency prefixes
  let line = rawLine
    .replace(/\|(?=\s*[\dODQCIl!\]B&SsZzGb])/g, ' ')
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\b(?:kp|8p|bp)\b\.?\s*(?=\d|[ODQCIl!\]B&Ss])/gi, 'Rp ')
    .replace(new RegExp(`\\b(\\d{1,4})(${UNIT_PATTERN_STR})\\b`, 'gi'), '$1 $2')
    .replace(/\b(\d{1,4})(kg|gr|g|ml|l|ltr)(?=\s*(?:@|x|×|=))/gi, '$1 $2');

  // Fix confused numeric tokens while guarding weights/volumes (85G, 20gr, 220ml, 1L, 1kg) and alphanumeric SKUs
  line = line
    .split(/(\s+)/)
    .map((segment) => {
      if (!segment || /^\s+$/.test(segment)) return segment;
      if (/^\d+(?:gr|g|kg|ml|lt|ltr|l|oz|cm|mm)$/i.test(segment)) return segment;

      // Handle leading punctuation like '@', '=', '(', 'x' before numeric body
      const leadMatch = /^([@x×=(+\-]*)(.+?)([)=]*)$/i.exec(segment);
      if (!leadMatch) return segment;
      const [, pre, body, post] = leadMatch;

      const hasDigit = /\d/.test(body);
      const hasCorruptiblePattern =
        /^(?:rp\.?)?[\dODQCIl!\]B&SsZzGb.,]+(?:rb|ribu|k)?$/i.test(body) &&
        (/[.,]\d{2,3}|[ODQCIl!\]B&SsZzGb]/.test(body));

      // Require at least one real digit inside body (prevents altering pure words like 'BOS', 'GOLD', 'SOLO')
      if (!hasDigit || !hasCorruptiblePattern) return segment;
      // Avoid altering product version words like 'AE7' unless punctuation/decimal separator is present
      if (/^[A-Z]{2,}\d$/i.test(body)) return segment;

      return `${pre}${recoverOcrNumericToken(body)}${post}`;
    })
    .join('');

  return line.replace(/\s+/g, ' ').trim();
}

export function cleanReceiptProductName(raw: string): string {
  let text = raw
    .replace(/^\s*(?:[-*•]+|\d{1,2}[.)])\s*/, '')
    .replace(/\|/g, ' ')
    .replace(/\b(?:F\.?O\.?C|BNS|BONUS|GRATIS)\b/gi, ' ')
    .replace(/\bdisc(?:ount|k|on)?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(?:@|isi)\s*\d+\s*(?:pcs|bks|btl|btr)?/gi, ' ')
    .replace(/\b\d+\s*(?:dsn|dus|ds|gros|grs|krtn|karton|krt|ctn|box|bx|lsn|lusin|dz|kdi|kodi|slp|pak|pack|pck|slop|pk|tpl|toples|top|rcg|renceng|rtg|renc|bal|ball|bl|sak|zak|krg|pcs|pc|btr|bks|btl|bh|sch|sach|sachet|klg|pch|tb|gls|lbr|jrg|gln|ecer|eceran)\b/gi, ' ')
    .replace(/\b(?:dsn|dus|ds|gros|grs|krtn|karton|krt|ctn|box|bx|lsn|lusin|dz|kdi|kodi|slp|pak|pack|pck|slop|pk|tpl|toples|top|rcg|renceng|rtg|renc|bal|ball|bl|sak|zak|krg|pcs|pc|btr|bks|btl|bh|sch|sach|sachet|klg|pch|tb|gls|lbr|jrg|gln|ecer|eceran)\b/gi, ' ')
    .trim();

  for (const [pattern, replacement] of WHOLESALE_ABBR_REWRITES) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/\s{2,}/g, ' ').replace(/^[-x×*/\d.,:\s]+/, '').trim();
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
  const cleaned = recoverOcrNumericToken(token);
  if (!cleaned) return null;

  const groupedThousandsUnitMatch = /^(\d{1,3}(?:\.\d{3})+)\s*(?:rb|ribu|k)\b/i.exec(cleaned);
  if (groupedThousandsUnitMatch) {
    const val = Number(groupedThousandsUnitMatch[1].replace(/\./g, '')) * 1000;
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  const thousandsUnitMatch = /^(\d+(?:[.,]\d{1,2})?)\s*(?:rb|ribu|k)\b/i.exec(cleaned);
  if (thousandsUnitMatch) {
    const normalizedFloat = thousandsUnitMatch[1].replace(',', '.');
    const val = Math.round(Number(normalizedFloat) * 1000);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  // Handle decimal shorthand like "4,5" or "4.5" (< 500) -> return float temporarily when explicitly decimal
  if (/^\d{1,3}[.,]\d{1,2}$/.test(cleaned)) {
    const asFloat = Number(cleaned.replace(',', '.'));
    if (Number.isFinite(asFloat) && asFloat > 0) {
      return asFloat;
    }
  }

  // Handle thousand-dot notation like 72.000 or 1.250.000 vs 72,000
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(cleaned)) {
    const intPart = cleaned.split(',')[0].replace(/\./g, '');
    const val = Number(intPart);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(cleaned)) {
    const intPart = cleaned.split('.')[0].replace(/,/g, '');
    const val = Number(intPart);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  const digitsOnly = cleaned.replace(/[^\d]/g, '');
  if (!digitsOnly) return null;
  const val = Number(digitsOnly);
  return Number.isSafeInteger(val) && val > 0 ? val : null;
}

export function applyCascadingDiscounts(baseAmount: number, percents: readonly number[]): number {
  let result = baseAmount;
  for (const pct of percents) {
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) continue;
    result *= 1 - pct / 100;
  }
  return Math.max(0, Math.round(result));
}

function extractCascadingDiscountPercents(line: string): number[] {
  const discMatch = /\bdisc(?:ount|k|on)?\s*[:=]?\s*(\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*)/i.exec(line);
  if (!discMatch) {
    // Also detect standalone "-5%-2%" or "5%+2%"
    const plusPctMatch = /(?:^|\s)(-?\d+(?:[.,]\d+)?\s*%(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%)+)/i.exec(line);
    if (!plusPctMatch) return [];
    return (plusPctMatch[1].match(/\d+(?:[.,]\d+)?/g) ?? [])
      .map((s) => Number(s.replace(',', '.')))
      .filter((n) => n > 0 && n < 100);
  }
  return (discMatch[1].match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((s) => Number(s.replace(',', '.')))
    .filter((n) => n > 0 && n < 100);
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

const ADMIN_FOOTER_RE =
  /^(?:total|grand\s*total|sub\s*total|subtotal|tunai|cash|transfer|tf\b|tempo|jt\b|dp\b|dpp\b|ppn|pajak|ongkir|ongkos\s*kirim|biaya\s*(?:kuli|bongkar|kirim|tambahan)|pembulatan|kembali|kembalian|bayar|diskon|potongan|terbilang|sj\b|no\.?\s*sj|po\b|no\.?\s*po|hormat\s*kami|kasir|admin|terima\s*kasih|trima\s*kasih|matur\s*nuwun|no\.?\s*nota|faktur|tgl|tanggal|jl\.|jalan|telp|hp|wa|ig)\b/i;

const ITEM_DISCOUNT_LINE_RE =
  /^(?:diskon\s*item|disc(?:ount)?\s*(?:item)?|potongan(?:\s*item)?|hemat)\s*[:=]?\s*\(?\s*-?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)\s*\)?$/i;

const UNIT_PATTERN_STR =
  'dsn|dus|ds|gros|grs|krtn|karton|krt|ctn|box|bx|lsn|lusin|dz|kdi|kodi|slp|pak|pack|pck|slop|pk|tpl|toples|top|rcg|renceng|rtg|renc|bal|ball|bl|sak|zak|krg|pcs|pc|btr|bks|btl|bh|sch|sach|sachet|klg|pch|tb|gls|lbr|jrg|gln|ecer|eceran';
const WEIGHT_QTY_UNIT_STR = 'kg|gr|g|ml|l|ltr';

/**
 * 4.4 Deterministic Indonesian Receipt & WA Text Parser:
 * Supports Matrix recovery, 5 layouts (Tabular, Thermal 2-line, 3-line item discount,
 * Freeform handwritten + shorthand, and WhatsApp agent lists).
 */
export function parseReceiptText(rawText: string): ReceiptOcrRawResponse {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => recoverOcrDigitsInLine(line.replace(/^\s*(?:[-*•]+|\d{1,2}[.)])\s*/, '')))
    .filter(Boolean);

  let supplierName: string | null = null;
  let receiptDate: string | null = null;
  let grandTotal: number | null = null;
  let discountTotal: number | null = null;
  let extraFeeTotal: number | null = null;
  const items: ReceiptOcrRawItem[] = [];

  for (let i = 0; i < Math.min(4, lines.length); i += 1) {
    const candidate = lines[i];
    if (
      !supplierName &&
      candidate.length >= 3 &&
      !ADMIN_FOOTER_RE.test(candidate) &&
      !new RegExp(`\\d+\\s*(?:${UNIT_PATTERN_STR})\\b`, 'i').test(candidate) &&
      !/@\s*\d|rp\.?\s*\d|\d\s*[x×]\s*(?:rp\.?\s*)?\d|\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)\b/i.test(candidate)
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
    const totalMatch = /(?:grand\s*total|total\s*(?:belanja|bayar|akhir|nota)?)\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/i.exec(line);
    if (totalMatch) {
      const parsedTotal = parseIndonesianMoneyNumber(totalMatch[1]);
      if (parsedTotal) grandTotal = parsedTotal;
    }
    if (!ITEM_DISCOUNT_LINE_RE.test(line)) {
      const notaDiscMatch = /^(?:diskon|potongan)(?:\s*nota)?\s*[:=]?\s*\(?\s*-?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)\s*\)?/i.exec(line);
      if (notaDiscMatch) {
        const val = parseIndonesianMoneyNumber(notaDiscMatch[1]);
        if (val) discountTotal = (discountTotal ?? 0) + Math.round(val);
      }
      const feeMatch = /^(?:ongkir|ongkos\s*kirim|biaya\s*(?:kuli|bongkar|kirim|tambahan))\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/i.exec(line);
      if (feeMatch) {
        const val = parseIndonesianMoneyNumber(feeMatch[1]);
        if (val) extraFeeTotal = (extraFeeTotal ?? 0) + Math.round(val);
      }
    }
  }

  const unitRegex = new RegExp(`\\b(${UNIT_PATTERN_STR})\\b`, 'i');
  const explicitSizeRe =
    /\bisi\s*(\d{1,3})(?:\s*(?:pcs|bks|btl|btr|biji))?\b(?![.,]\d)|@\s*(\d{1,3})\s*(?:pcs|bks|btl|btr|biji)\b|\b(\d{1,3})\s*(?:pcs|bks|btl|btr)\s*\/\s*(?:dus|pak|pack|krtn|karton|rcg|renceng)\b/i;

  for (let i = 0; i < lines.length; i += 1) {
    const rawCurrentLine = lines[i];

    // Pola C: Handle 3-line item discount row attaching directly to previous item
    const itemDiscMatch = ITEM_DISCOUNT_LINE_RE.exec(rawCurrentLine);
    if (itemDiscMatch && items.length > 0) {
      const discVal = parseIndonesianMoneyNumber(itemDiscMatch[1]);
      if (discVal && discVal > 0) {
        const lastItem = items[items.length - 1];
        const qtyPrev = Math.max(1, lastItem.jumlahKemasanDibeli ?? 1);
        const currentSubtotal = lastItem.rowSubtotal ?? (lastItem.modalPerKemasan ? lastItem.modalPerKemasan * qtyPrev : null);
        if (currentSubtotal && currentSubtotal > discVal) {
          const nextSubtotal = Math.round(currentSubtotal - discVal);
          lastItem.rowSubtotal = nextSubtotal;
          lastItem.modalPerKemasan = Math.round(nextSubtotal / qtyPrev);
        }
      }
      continue;
    }

    if (ADMIN_FOOTER_RE.test(rawCurrentLine)) continue;
    if (supplierName && rawCurrentLine.toLowerCase().includes(supplierName.toLowerCase()) && !/\d/.test(rawCurrentLine)) continue;

    // Strip SKU/barcode codes at the left of tabular lines (Layout A: 8-14 digits or SKU00123)
    const line = rawCurrentLine
      .replace(/^\s*(?:\d{6,14}|[A-Z]{1,4}-?\d{5,})\s+/i, '')
      .trim();

    // Pola B: Merge two-line Thermal POS 58mm rows (Line A = product name or "3 PCS", Line B = "2 DUS x 112.000 = 224.000" or "@5.000")
    let combinedLine = line;
    const nextLine = lines[i + 1];
    const hasPriceOnLine =
      /(?:@|x|×|=|\s)(?:@\s*)?(?:rp\.?\s*)?(?:\d{1,3}(?:[.,]\d{3})+|\d{4,}|\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)|rp\.?\s*\d{1,3})\b/i.test(
        line,
      );
    if (
      nextLine &&
      !ADMIN_FOOTER_RE.test(nextLine) &&
      !ITEM_DISCOUNT_LINE_RE.test(nextLine) &&
      (
        (!hasPriceOnLine && /^\d+(?:\s*\/\s*\d+)?\s*(?:[a-z]+\s*)?(?:x|×|@)/i.test(nextLine)) ||
        (!hasPriceOnLine && /^(?:@|rp\.?)\s*[\d.,]+/i.test(nextLine)) ||
        (new RegExp(`^\\d{1,4}\\s*(?:${UNIT_PATTERN_STR}|${WEIGHT_QTY_UNIT_STR})$`, 'i').test(line) &&
          /(?:@|x|×|=|rp\.?)\s*[\d.,]+/i.test(nextLine))
      )
    ) {
      combinedLine = `${line} ${nextLine}`;
      i += 1;
    }

    // Check Pola C item discount on the subsequent line right after merged item
    let inlineNextLineDiscount = 0;
    if (lines[i + 1] && ITEM_DISCOUNT_LINE_RE.test(lines[i + 1])) {
      const mDisc = ITEM_DISCOUNT_LINE_RE.exec(lines[i + 1]);
      const val = mDisc ? parseIndonesianMoneyNumber(mDisc[1]) : null;
      if (val && val > 0) {
        inlineNextLineDiscount = Math.round(val);
        i += 1;
      }
    }

    // Extract bonus items notation: "10+1", "F.O.C", "BNS", "GRATIS", or "Rp 0"
    const plusBonusMatch = /\b(\d{1,3})\s*\+\s*(\d{1,2})\s*(?:dus|dsn|pak|pack|krtn|karton|rcg|bal|pcs)?\b/i.exec(combinedLine);
    const hasFreeMarker = /\b(?:f\.?o\.?c|bns|bonus|gratis)\b|\brp\.?\s*0\b|@\s*0\b|=\s*0\b/i.test(combinedLine);

    // Extract fractional packaging: "2/6 dus" or "2 dsn + 6 pcs"
    let extraLoosePcs = 0;
    let workingLine = combinedLine;
    const fracUnitMatch = new RegExp(`(?:^|\\s)(\\d{1,3})\\/(\\d{1,3})\\s*(${UNIT_PATTERN_STR})?\\b`, 'i').exec(combinedLine);
    const plusLoosePcsMatch = new RegExp(`\\b(\\d{1,3})\\s*(${UNIT_PATTERN_STR})\\s*\\+\\s*(\\d{1,3})\\s*pcs\\b`, 'i').exec(combinedLine);

    if (plusLoosePcsMatch) {
      extraLoosePcs = Number(plusLoosePcsMatch[3]);
      workingLine = combinedLine.replace(plusLoosePcsMatch[0], `${plusLoosePcsMatch[1]} ${plusLoosePcsMatch[2]}`);
    } else if (fracUnitMatch && !/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(fracUnitMatch[0]) && Number(fracUnitMatch[2]) < 100) {
      extraLoosePcs = Number(fracUnitMatch[2]);
      const unitPart = fracUnitMatch[3] ? ` ${fracUnitMatch[3]}` : '';
      workingLine = combinedLine.replace(fracUnitMatch[0], ` ${fracUnitMatch[1]}${unitPart}`);
    }

    const sizeMatch = explicitSizeRe.exec(workingLine);
    const explicitPackSize = sizeMatch ? Number(sizeMatch[1] || sizeMatch[2] || sizeMatch[3]) : null;
    const lineWithoutExplicitSize = sizeMatch
      ? workingLine.replace(sizeMatch[0], ' ')
      : workingLine;

    const qtyUnitMatch =
      new RegExp(`(?:^|\\s)(\\d{1,4})\\s*(${UNIT_PATTERN_STR})\\b`, 'i').exec(lineWithoutExplicitSize) ??
      new RegExp(`(?:^|\\s)(\\d{1,4})\\s*(${WEIGHT_QTY_UNIT_STR})(?=\\s*(?:@|x|×|=))`, 'i').exec(lineWithoutExplicitSize);

    const rawQtyTimesPriceMatch =
      /(?:^|\s)(\d{1,4})\s*[x×]\s*(?:@\s*)?(?:rp\.?\s*)?(\d+(?:[.,]\d{1,3})*(?:\s*(?:rb|ribu|k))?)/i.exec(
        lineWithoutExplicitSize,
      );
    const qtyTimesPriceVal = rawQtyTimesPriceMatch
      ? parseIndonesianMoneyNumber(rawQtyTimesPriceMatch[2])
      : null;
    const qtyTimesPriceMatch =
      rawQtyTimesPriceMatch && qtyTimesPriceVal && qtyTimesPriceVal > 0
        ? rawQtyTimesPriceMatch
        : null;

    let qty = qtyUnitMatch
      ? Math.max(1, Number(qtyUnitMatch[1]))
      : qtyTimesPriceMatch
        ? Math.max(1, Number(qtyTimesPriceMatch[1]))
        : 1;

    let bonusCount = 0;
    if (plusBonusMatch) {
      qty = Math.max(1, Number(plusBonusMatch[1]));
      bonusCount = Math.max(1, Number(plusBonusMatch[2]));
    }

    const unitTokenMatch = unitRegex.exec(lineWithoutExplicitSize);
    const unitToken = qtyUnitMatch?.[2] || unitTokenMatch?.[1] || null;
    const normalizedPackPreview = normalizeReceiptPackaging(unitToken, explicitPackSize, Boolean(explicitPackSize));
    const isBulkPack = BULK_PACKAGING_PRESETS.has(normalizedPackPreview.preset);

    // Strip cascading discount tokens and weights before money extraction
    const cascPercents = extractCascadingDiscountPercents(lineWithoutExplicitSize);
    let strippedForMoney = lineWithoutExplicitSize
      .replace(/\bdisc(?:ount|k|on)?\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*\b/gi, ' ')
      .replace(/\b\d+\s*\+\s*\d+\b/g, ' ')
      .replace(/\b\d+\s*(?:gr|g|ml|kg|l|ltr)\b(?!\s*(?:@|x|×|=))/gi, ' ')
      .replace(qtyUnitMatch?.[0] ?? '__none__', ' ');
    if (qtyTimesPriceMatch && !qtyUnitMatch) {
      strippedForMoney = strippedForMoney.replace(qtyTimesPriceMatch[0], ` x${qtyTimesPriceMatch[2]} `);
    }

    // Check dual price notation first: "@ 2.800 / 112.000"
    const dualPriceMatch = /@\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)\s*\/\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/i.exec(
      lineWithoutExplicitSize,
    );
    const dualPriceA = dualPriceMatch ? parseIndonesianMoneyNumber(dualPriceMatch[1]) : null;
    const dualPriceB = dualPriceMatch ? parseIndonesianMoneyNumber(dualPriceMatch[2]) : null;

    const moneyCandidates: number[] = [];
    const moneyRe = /(?:(?:@\s*|[x×]\s*|=\s*|\s)(?:@\s*)?(?:rp\.?\s*)?|rp\.?\s*)([\d.,]+(?:\s*(?:rb|ribu|k))?)/gi;
    let m: RegExpExecArray | null;
    while ((m = moneyRe.exec(strippedForMoney)) !== null) {
      const val = parseIndonesianMoneyNumber(m[1]);
      if (val && val > 0) {
        // Keep values >= 200 OR shorthand values (< 500) on explicit '@', '=', 'Rp' markers or explicit bulk unit rows
        const prefixSlice = strippedForMoney.slice(Math.max(0, m.index - 2), m.index + 3);
        const isExplicitMoneyMarker = /[@=]|rp/i.test(prefixSlice) || /[.,]\d{1,2}$/.test(m[1]);
        if (val >= 200 || (val >= 1 && val < 500 && (isExplicitMoneyMarker || (isBulkPack && unitToken !== null)))) {
          moneyCandidates.push(val);
        }
      }
    }

    if (!qtyUnitMatch && !qtyTimesPriceMatch && moneyCandidates.length === 0 && !hasFreeMarker && !plusBonusMatch) {
      continue;
    }

    let modalPerKemasan: number | null = null;
    let rowSubtotal: number | null = null;
    let needsThousandsSuggestion = false;
    let shorthandDecimalModal: number | null = null;

    if (hasFreeMarker && bonusCount === 0 && moneyCandidates.length === 0) {
      modalPerKemasan = 0;
      rowSubtotal = 0;
    } else if (dualPriceA && dualPriceB) {
      const rightMostTotal = moneyCandidates.length >= 3 ? moneyCandidates[moneyCandidates.length - 1] : null;
      if (rightMostTotal && Math.abs(qty * dualPriceB - rightMostTotal) <= Math.max(500, Math.round(rightMostTotal * 0.05))) {
        modalPerKemasan = dualPriceB;
        rowSubtotal = rightMostTotal;
      } else if (rightMostTotal && Math.abs(qty * dualPriceA - rightMostTotal) <= Math.max(500, Math.round(rightMostTotal * 0.05))) {
        modalPerKemasan = dualPriceA;
        rowSubtotal = rightMostTotal;
      } else {
        modalPerKemasan = Math.max(dualPriceA, dualPriceB);
        rowSubtotal = rightMostTotal ?? qty * modalPerKemasan;
      }
    } else if (moneyCandidates.length >= 2) {
      const first = moneyCandidates[moneyCandidates.length - 2];
      const second = moneyCandidates[moneyCandidates.length - 1];
      if (Math.abs(qty * first - second) <= Math.max(1, Math.round(second * 0.05))) {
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
      const hasAtSymbol = /@\s*(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/i.test(lineWithoutExplicitSize);
      const timesWithUnitPriceMatch =
        /(?:^|\s|\d|[a-z]+)\s*[x×]\s*(?:@\s*)?(?:rp\.?\s*)?(\d+(?:[.,]\d{1,3})*(?:\s*(?:rb|ribu|k))?)/i.exec(
          lineWithoutExplicitSize,
        );
      const hasTimesUnitPrice = Boolean(
        timesWithUnitPriceMatch && (parseIndonesianMoneyNumber(timesWithUnitPriceMatch[1]) ?? 0) > 0,
      );
      if (hasAtSymbol || hasTimesUnitPrice || qty === 1) {
        modalPerKemasan = singleVal;
        rowSubtotal = qty * singleVal;
      } else {
        rowSubtotal = singleVal;
        modalPerKemasan = Math.round(singleVal / qty);
      }
    }

    // Apply shorthand thousands suggestion if bulk pack unit price < 500 (e.g. 2 dsn @ 112 = 224 or @ 4,5)
    if (
      modalPerKemasan !== null &&
      modalPerKemasan > 0 &&
      modalPerKemasan < 500 &&
      (isBulkPack || !Number.isInteger(modalPerKemasan))
    ) {
      needsThousandsSuggestion = true;
      shorthandDecimalModal = modalPerKemasan;
      modalPerKemasan = Math.round(modalPerKemasan);
      if (rowSubtotal !== null) rowSubtotal = Math.round(rowSubtotal);
    } else if (modalPerKemasan !== null) {
      modalPerKemasan = Math.round(modalPerKemasan);
      if (rowSubtotal !== null) rowSubtotal = Math.round(rowSubtotal);
    }

    // Apply cascading discount (e.g. Disc 5% + 2%) or Pola C line discount
    if (cascPercents.length > 0 && rowSubtotal && rowSubtotal > 0) {
      const discountedTotal = applyCascadingDiscounts(rowSubtotal, cascPercents);
      rowSubtotal = discountedTotal;
      modalPerKemasan = Math.round(discountedTotal / qty);
    }
    if (inlineNextLineDiscount > 0 && rowSubtotal && rowSubtotal > inlineNextLineDiscount) {
      rowSubtotal -= inlineNextLineDiscount;
      modalPerKemasan = Math.round(rowSubtotal / qty);
    }

    let nameCandidate = lineWithoutExplicitSize
      .replace(/@\s*(?:rp\.?\s*)?[\d.,]+\s*\/\s*(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, ' ')
      .replace(/(?:^|\s)\d{1,4}\s*[x×]\s*(?:@\s*)?(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, ' ')
      .replace(/(?:@|x|×|=)\s*(?:@\s*)?(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, ' ')
      .replace(/\b\d{1,3}\s*\+\s*\d{1,2}\b/g, ' ')
      .replace(/\bdisc(?:ount|k|on)?\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*\b/gi, ' ')
      .replace(/(?:rp\.?\s*)?\b\d{1,3}(?:\.\d{3})+\s*(?:rb|ribu|k)\b/gi, ' ')
      .replace(/(?:rp\.?\s*)?\b\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)\b/gi, ' ')
      .replace(/(?:rp\.?\s*)?\b\d{1,3}(?:[.,]\d{3})+\b/gi, ' ')
      .replace(/\b\d{4,}\b/g, ' ')
      .trim();

    for (const numToken of new Set([rowSubtotal, modalPerKemasan, shorthandDecimalModal].filter((n): n is number => Boolean(n && n > 0)))) {
      const escaped = String(numToken).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      nameCandidate = nameCandidate.replace(new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, 'g'), ' ').trim();
    }

    const cleanName = cleanReceiptProductName(nameCandidate || line);
    if (!cleanName || cleanName.length < 2) continue;

    items.push({
      rawName: rawCurrentLine,
      cleanName,
      suggestedCategory: mapReceiptCategory(cleanName),
      packagingUnit: unitToken,
      jumlahKemasanDibeli: qty,
      isiPerKemasanPcs: explicitPackSize,
      isPackSizeExplicit: Boolean(explicitPackSize),
      ...(extraLoosePcs > 0 ? { extraLoosePcs } : {}),
      ...(hasFreeMarker && bonusCount === 0 && (modalPerKemasan ?? 0) === 0 ? { isFreeBonus: true } : {}),
      ...(needsThousandsSuggestion ? { needsThousandsSuggestion: true, shorthandDecimalModal } : {}),
      modalPerKemasan,
      rowSubtotal,
      confidence: modalPerKemasan !== null ? 'HIGH' : 'MEDIUM',
    });

    if (bonusCount > 0) {
      items.push({
        rawName: `${rawCurrentLine} (Bonus +${bonusCount})`,
        cleanName,
        suggestedCategory: mapReceiptCategory(cleanName),
        packagingUnit: unitToken,
        jumlahKemasanDibeli: bonusCount,
        isiPerKemasanPcs: explicitPackSize,
        isPackSizeExplicit: Boolean(explicitPackSize),
        isFreeBonus: true,
        modalPerKemasan: 0,
        rowSubtotal: 0,
        confidence: 'HIGH',
      });
    }
  }

  return {
    provider: 'text',
    supplierName,
    receiptDate: receiptDate || toLocalDateKey(),
    grandTotal,
    ...(discountTotal ? { discountTotal } : {}),
    ...(extraFeeTotal ? { extraFeeTotal } : {}),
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
  isFreeBonus = false,
): string | null {
  if (isFreeBonus) return null;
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
  discountNota: number | null = null,
  extraFeeNota: number | null = null,
): boolean {
  if (!grandTotalNota || grandTotalNota <= 0 || items.length === 0) return false;
  const itemSum = items.reduce((sum, item) => {
    if (item.isCostUnknown || item.isFreeBonus || !item.modalPerKemasan || item.modalPerKemasan <= 0) return sum;
    return sum + Math.max(1, item.jumlahKemasanDibeli) * item.modalPerKemasan;
  }, 0);
  if (itemSum <= 0) return false;
  const computedSum = itemSum - (discountNota ?? 0) + (extraFeeNota ?? 0);
  const tolerance = Math.max(500, Math.round(grandTotalNota * 0.01));
  return Math.abs(computedSum - grandTotalNota) > tolerance;
}

export function computeModalPerPcsWithCore(
  modalPerKemasan: number | null,
  isiPerKemasanPcs: number,
  hargaJualPerPcs: number | null = 0,
): { modalPerPcs: number | null; unitProfit: number | null } {
  if (modalPerKemasan === null || modalPerKemasan < 0 || isiPerKemasanPcs < 1) {
    return { modalPerPcs: null, unitProfit: null };
  }
  if (modalPerKemasan === 0) {
    return {
      modalPerPcs: 0,
      unitProfit: hargaJualPerPcs && hargaJualPerPcs > 0 ? Math.trunc(hargaJualPerPcs) : null,
    };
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
  const extraLoosePcs = Math.max(0, Math.trunc(raw.extraLoosePcs || 0));
  const isFreeBonus = Boolean(raw.isFreeBonus) || raw.modalPerKemasan === 0;

  let modalPerKemasan: number | null = isFreeBonus
    ? 0
    : raw.modalPerKemasan && raw.modalPerKemasan > 0
      ? Math.round(raw.modalPerKemasan)
      : raw.rowSubtotal && raw.rowSubtotal > 0
        ? Math.round(raw.rowSubtotal / jumlahKemasanDibeli)
        : null;
  if (!isFreeBonus && modalPerKemasan !== null && modalPerKemasan <= 0) modalPerKemasan = null;

  const subtotalDariNota = isFreeBonus
    ? 0
    : raw.rowSubtotal && raw.rowSubtotal > 0
      ? Math.round(raw.rowSubtotal)
      : modalPerKemasan
        ? jumlahKemasanDibeli * modalPerKemasan
        : null;

  const isBulk = BULK_PACKAGING_PRESETS.has(packInfo.preset);
  const needsThousandsSuggestion = Boolean(
    !isFreeBonus &&
    (raw.needsThousandsSuggestion ||
      (modalPerKemasan !== null && modalPerKemasan > 0 && modalPerKemasan < 500 && isBulk)),
  );

  const confidenceScore =
    typeof raw.confidenceScore === 'number' && Number.isFinite(raw.confidenceScore)
      ? Math.min(1, Math.max(0, raw.confidenceScore))
      : raw.confidence === 'HIGH'
        ? 0.9
        : raw.confidence === 'LOW'
          ? 0.55
          : modalPerKemasan !== null
            ? 0.78
            : 0.52;
  const mathMismatchReason = computeRowMathMismatch(
    jumlahKemasanDibeli,
    modalPerKemasan,
    subtotalDariNota,
    isFreeBonus,
  );
  const needsReview = Boolean(
    raw.needsReview ||
    confidenceScore < 0.65 ||
    mathMismatchReason !== null ||
    needsThousandsSuggestion ||
    (!isFreeBonus && modalPerKemasan === null),
  );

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
    extraLoosePcs,
    needsPackSizeCheck: packInfo.needsPackSizeCheck && !matchedProduct,
    needsThousandsSuggestion,
    shorthandRawModal: needsThousandsSuggestion ? (raw.shorthandDecimalModal ?? modalPerKemasan) : null,
    isFreeBonus,
    modalPerKemasan,
    isCostUnknown: !isFreeBonus && modalPerKemasan === null,
    subtotalDariNota,
    hargaJualPerPcs: matchedProduct?.sellingPricePerUnit ?? null,
    discountDay: matchedProduct?.discountDay ?? null,
    discountPerUnit: matchedProduct?.discountPerUnit ?? null,
    confidenceScore,
    confidence: raw.confidence ?? (modalPerKemasan !== null ? 'MEDIUM' : 'LOW'),
    needsReview,
    mathMismatchReason,
  };
}

export function buildReceiptReviewDraft(
  ocrResponse: ReceiptOcrRawResponse,
  catalog: readonly ReceiptCatalogProduct[],
): ReceiptReviewDraft {
  const checkedAdapter = OcrAdapterResponseSchema.safeParse(ocrResponse);
  const safeResponse = checkedAdapter.success ? checkedAdapter.data : ocrResponse;

  const parsedItems = safeResponse.items.map((item, idx) =>
    createDraftItemFromRaw(item, catalog, idx),
  );
  const sourceProvider: ReceiptOcrProvider = safeResponse.provider ?? 'text';
  const extractionSource: ReceiptExtractionSource =
    safeResponse.extractionSource ??
    (sourceProvider === 'ppocrv5'
      ? 'ppocrv5'
      : sourceProvider === 'hybrid'
        ? 'hybrid'
        : sourceProvider === 'tesseract' || sourceProvider === 'text'
          ? 'local-offline'
          : 'free-tier-fallback');
  const averageConfidence =
    typeof safeResponse.averageConfidence === 'number'
      ? safeResponse.averageConfidence
      : parsedItems.length > 0
        ? Number(
            (
              parsedItems.reduce((sum, item) => sum + item.confidenceScore, 0) /
              parsedItems.length
            ).toFixed(3),
          )
        : 0;

  return ParsedReceiptDraftClientSchema.parse({
    sourceProvider,
    extractionSource,
    averageConfidence,
    fallbackTriggered: Boolean(safeResponse.fallbackTriggered),
    fallbackReason: safeResponse.fallbackReason ?? null,
    parseNotice: safeResponse.parseNotice ?? null,
    supplierName: (safeResponse.supplierName || '').trim(),
    receiptDateKey: parseReceiptDateToKey(safeResponse.receiptDate),
    sourceMoney: null,
    grandTotalNota: safeResponse.grandTotal && safeResponse.grandTotal > 0 ? Math.round(safeResponse.grandTotal) : null,
    discountNota: safeResponse.discountTotal && safeResponse.discountTotal > 0 ? Math.round(safeResponse.discountTotal) : null,
    extraFeeNota: safeResponse.extraFeeTotal && safeResponse.extraFeeTotal > 0 ? Math.round(safeResponse.extraFeeTotal) : null,
    items: parsedItems,
  });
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
    extraLoosePcs: 0,
    needsPackSizeCheck: false,
    needsThousandsSuggestion: false,
    shorthandRawModal: null,
    isFreeBonus: false,
    modalPerKemasan: null,
    isCostUnknown: false,
    subtotalDariNota: null,
    hargaJualPerPcs: null,
    discountDay: null,
    discountPerUnit: null,
    confidenceScore: 1,
    confidence: 'HIGH',
    needsReview: false,
    mathMismatchReason: null,
  };
}

const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/+esm';

export async function recognizeReceiptImageWithTesseract(
  imageBlob: Blob,
): Promise<ReceiptOcrRawResponse> {
  const mod = (await import(
    /* @vite-ignore */ TESSERACT_CDN_URL
  )) as import('@/types/external-parsers').TesseractModule;
  const createWorker = mod.createWorker ?? mod.default?.createWorker;
  if (typeof createWorker !== 'function') {
    throw new Error('Modul OCR Tesseract tidak dapat dimuat dari CDN.');
  }
  let worker: import('@/types/external-parsers').TesseractWorker | null = null;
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
  const checkedSaveContract = ReceiptSavePayloadContractSchema.safeParse({
    sourceMoney: confirmedSourceMoney,
    receiptDateKey: draft.receiptDateKey,
    items: draft.items,
  });
  if (!checkedSaveContract.success) {
    throw new Error('RECEIPT_SAVE_CONTRACT_INVALID');
  }

  const newProducts: StorageProduct[] = [];
  const newPurchases: PurchaseRecord[] = [];
  const newMovements: StockMovementRecord[] = [];
  const seenNewProductNames = new Set(catalog.map((p) => p.name.trim().toLowerCase()));
  const batchCreatedProductIdByName = new Map<string, string>();
  const supplierRef = draft.supplierName.trim().slice(0, 48);
  let totalPiecesAdded = 0;
  let totalCost = 0;

  draft.items.forEach((item, index) => {
    const qty = Math.max(1, Math.trunc(item.jumlahKemasanDibeli));
    const isi = item.kemasanPreset === 'Eceran (1 pcs)' ? 1 : Math.max(1, Math.trunc(item.isiPerKemasanPcs));
    const extraPcs = item.kemasanPreset === 'Eceran (1 pcs)' ? 0 : Math.max(0, Math.trunc(item.extraLoosePcs || 0));
    const bulkPieces = qty * isi;
    const pieces = bulkPieces + extraPcs;
    const isKnownModal = !item.isCostUnknown && (item.isFreeBonus || (item.modalPerKemasan !== null && item.modalPerKemasan > 0));
    const bulkCost = item.isFreeBonus
      ? 0
      : !item.isCostUnknown && item.modalPerKemasan && item.modalPerKemasan > 0
        ? qty * Math.round(item.modalPerKemasan)
        : 0;
    const looseCost = item.isFreeBonus
      ? 0
      : extraPcs > 0 && !item.isCostUnknown && item.modalPerKemasan && item.modalPerKemasan > 0
        ? Math.round((item.modalPerKemasan / isi) * extraPcs)
        : 0;
    const itemTotalCost = bulkCost + looseCost;

    let targetProductId = item.matchedProductId;

    if (item.mode === 'NEW_PRODUCT') {
      const cleanName = item.namaProduk.trim();
      if (!cleanName) {
        throw new Error(`EMPTY_PRODUCT_NAME:${index + 1}`);
      }
      const lowerName = cleanName.toLowerCase();
      const sameBatchProductId = batchCreatedProductIdByName.get(lowerName);
      if (item.isFreeBonus && sameBatchProductId) {
        targetProductId = sameBatchProductId;
      } else {
        if (seenNewProductNames.has(lowerName)) {
          throw new Error(`DUPLICATE_PRODUCT_NAME:${cleanName}`);
        }
        const sellPrice = item.hargaJualPerPcs ? Math.trunc(item.hargaJualPerPcs) : 0;
        if (sellPrice <= 0) {
          throw new Error(`MISSING_SELLING_PRICE:${cleanName}`);
        }
        if (item.discountDay && (!item.discountPerUnit || item.discountPerUnit <= 0)) {
          throw new Error(`INVALID_DISCOUNT_AMOUNT:${cleanName}`);
        }

        seenNewProductNames.add(lowerName);
        const presetOpt = RECEIPT_PACKAGING_OPTIONS.find((opt) => opt.label === item.kemasanPreset) ?? RECEIPT_PACKAGING_OPTIONS[0];
        const normalizedUnit = isi === 1
          ? 'Pcs'
          : buildNormalizedUnitString(presetOpt.unit, isi);

        const newProductId = `prod-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 6)}`;
        targetProductId = newProductId;
        batchCreatedProductIdByName.set(lowerName, newProductId);

        newProducts.push({
          id: newProductId,
          name: cleanName,
          category: item.kategori,
          unit: normalizedUnit,
          packSize: isi,
          costPerPack: item.isFreeBonus
            ? 0
            : !item.isCostUnknown && item.modalPerKemasan && item.modalPerKemasan > 0
              ? Math.round(item.modalPerKemasan)
              : null,
          sellingPricePerUnit: sellPrice,
          icon: item.ikonEmoji || getDefaultEmojiForCategory(item.kategori),
          active: true,
          discountDay: item.discountDay ?? null,
          discountPerUnit: item.discountDay && item.discountPerUnit ? Math.trunc(item.discountPerUnit) : null,
        });
      }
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
    const extraSuffix = extraPcs > 0 ? ` + ${extraPcs} pcs` : '';
    const bonusSuffix = item.isFreeBonus ? ' (Bonus / Gratis)' : '';

    if (isKnownModal) {
      newPurchases.push({
        id: `purch-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        occurredAt: occurredAtIso,
        productId: targetProductId,
        packs: qty,
        unitsPerPack: isi,
        totalCost: bulkCost,
        sourceMoney: confirmedSourceMoney,
        ...(supplierRef ? { receiptRef: supplierRef.slice(0, 60) } : {}),
      });
      if (extraPcs > 0) {
        newPurchases.push({
          id: `purch-${Date.now()}-${index}-loose-${Math.random().toString(36).slice(2, 5)}`,
          occurredAt: occurredAtIso,
          productId: targetProductId,
          packs: extraPcs,
          unitsPerPack: 1,
          totalCost: looseCost,
          sourceMoney: confirmedSourceMoney,
          ...(supplierRef ? { receiptRef: supplierRef.slice(0, 60) } : {}),
        });
      }
    }

    newMovements.push({
      id: `mov-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      occurredAt: occurredAtIso,
      productId: targetProductId,
      type: 'IN_PURCHASE',
      quantity: bulkPieces,
      unit: 'pcs',
      notes: isKnownModal
        ? `Nota${supplierSuffix}: ${qty} ${unitLabelForNote}${bonusSuffix}`
        : `Nota${supplierSuffix}: ${qty} ${unitLabelForNote} (modal belum diketahui)`,
    });

    if (extraPcs > 0) {
      newMovements.push({
        id: `mov-${Date.now()}-${index}-loose-${Math.random().toString(36).slice(2, 5)}`,
        occurredAt: occurredAtIso,
        productId: targetProductId,
        type: 'IN_PURCHASE',
        quantity: extraPcs,
        unit: 'pcs',
        notes: `Nota${supplierSuffix}: pecahan ${extraSuffix.trim()}${bonusSuffix}`,
      });
    }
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
