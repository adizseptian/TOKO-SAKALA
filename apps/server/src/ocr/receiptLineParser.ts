import { z } from "zod";

export const RECEIPT_CATEGORIES = [
  "Makanan",
  "Minuman",
  "Snack",
  "Seduhan",
  "Rokok",
  "Lainnya",
] as const;

export type ReceiptCategory = (typeof RECEIPT_CATEGORIES)[number];

export const OcrExtractionSourceSchema = z.enum([
  "ppocrv5",
  "free-tier-fallback",
  "hybrid",
]);
export type OcrExtractionSource = z.infer<typeof OcrExtractionSourceSchema>;

export const OcrBoundingBoxSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().nonnegative(),
  height: z.number().finite().nonnegative(),
});

export const OcrRawLineSchema = z.object({
  rawText: z.string().trim().min(1),
  confidence: z.number().min(0).max(1),
  boundingBox: OcrBoundingBoxSchema.nullable().optional(),
  sortOrder: z.number().int().nonnegative().optional(),
});
export type OcrRawLine = z.infer<typeof OcrRawLineSchema>;

export const ParsedReceiptItemSchema = z.object({
  rawName: z.string().min(1),
  cleanName: z.string().min(1),
  suggestedCategory: z.enum(RECEIPT_CATEGORIES),
  packagingUnit: z.string().nullable(),
  jumlahKemasanDibeli: z.number().int().min(1),
  isiPerKemasanPcs: z.number().int().min(1).nullable(),
  isPackSizeExplicit: z.boolean(),
  extraLoosePcs: z.number().int().min(1).optional(),
  isFreeBonus: z.boolean().optional(),
  needsThousandsSuggestion: z.boolean().optional(),
  shorthandDecimalModal: z.number().positive().nullable().optional(),
  modalPerKemasan: z.number().int().nonnegative().nullable(),
  rowSubtotal: z.number().int().nonnegative().nullable(),
  confidenceScore: z.number().min(0).max(1),
  confidence: z.enum(["HIGH", "MEDIUM", "LOW"]),
  needsReview: z.boolean(),
  mathMismatchReason: z.string().nullable(),
});
export type ParsedReceiptItem = z.infer<typeof ParsedReceiptItemSchema>;

export const ParsedReceiptDraftSchema = z.object({
  extractionSource: OcrExtractionSourceSchema,
  provider: z.enum(["ppocrv5", "gemini", "groq", "ocrspace", "hybrid"]),
  modelUsed: z.string().optional(),
  supplierName: z.string().nullable(),
  receiptDate: z.string().nullable(),
  grandTotal: z.number().int().positive().nullable(),
  discountTotal: z.number().int().positive().nullable().optional(),
  extraFeeTotal: z.number().int().positive().nullable().optional(),
  averageConfidence: z.number().min(0).max(1),
  hasValidNumericLines: z.boolean(),
  fallbackTriggered: z.boolean(),
  fallbackReason: z.string().nullable().optional(),
  parseNotice: z.string().nullable().optional(),
  rawText: z.string().nullable().optional(),
  items: z.array(ParsedReceiptItemSchema),
});
export type ParsedReceiptDraft = z.infer<typeof ParsedReceiptDraftSchema>;

export const SHOP_WHOLESALE_ABBREVIATIONS: ReadonlyArray<[RegExp, string]> = [
  [/\bindm\b/gi, "Indomie"],
  [/\bidm\b/gi, "Indomie"],
  [/\bsdp\b/gi, "Mie Sedaap"],
  [/\bsks\b/gi, "Mie Suksess"],
  [/\bmie?\s*grg\b/gi, "Mie Goreng"],
  [/\bmyk\s*grg\b/gi, "Minyak Goreng"],
  [/\b(?:myk|mg)\b/gi, "Minyak Goreng"],
  [/\bgl\s*psr\b/gi, "Gula Pasir"],
  [/\bglp\b/gi, "Gula Pasir"],
  [/\btrg\b/gi, "Terigu"],
  [/\btlr\b/gi, "Telur"],
  [/\bkcp\b/gi, "Kecap"],
  [/\bkpl\s*api\b/gi, "Kapal Api"],
  [/\bkpi\b/gi, "Kopi"],
  [/\bskm\b/gi, "Susu Kental Manis"],
  [/\bamdk\b/gi, "Air Mineral"],
  [/\bg\.?\s*garam\b/gi, "Gudang Garam"],
  [/\bgg\s*surya\b/gi, "Gudang Garam Surya"],
  [/\bsmp\b/gi, "Sampoerna"],
  [/\bth\s*pck\b/gi, "Teh Pucuk"],
  [/\brkk\b/gi, "Rokok"],
  [/\bftr\b/gi, "Filter"],
  [/\bkrtk\b/gi, "Kretek"],
  [/\bmld\b/gi, "Mild"],
  [/\bsbn\b/gi, "Sabun"],
  [/\bdtr\b/gi, "Deterjen"],
  [/\bshp\b/gi, "Shampoo"],
  [/\bpsg\b/gi, "Pasta Gigi"],
  [/\btsu\b/gi, "Tisu"],
  [/\bgrg\b/gi, "Goreng"],
  [/\brbs\b/gi, "Rebus"],
  [/\bbwg\b/gi, "Bawang"],
  [/\baym\b/gi, "Ayam"],
  [/\brnd\b/gi, "Rendang"],
  [/\bpds\b/gi, "Pedas"],
  [/\bcklt\b/gi, "Cokelat"],
  [/\bkju\b/gi, "Keju"],
  [/\bsrbk\b/gi, "Serbuk"],
  [/\brfl\b/gi, "Refill"],
  [/\bpch\b/gi, "Pouch"],
  [/\bbtl\b/gi, "Botol"],
  [/\bsach\b/gi, "Sachet"],
  [/\bkcl\b/gi, "Kecil"],
  [/\bsdg\b/gi, "Sedang"],
  [/\bbsr\b/gi, "Besar"],
  [/\bjmb\b/gi, "Jumbo"],
];

const UNIT_ALIAS_MAP: ReadonlyArray<{
  pattern: RegExp;
  canonicalUnit: string;
  explicitSize?: number;
  isBulk: boolean;
}> = [
  { pattern: /^(?:dsn|dus|ds)$/i, canonicalUnit: "Dus", isBulk: true },
  { pattern: /^(?:gros|grs)$/i, canonicalUnit: "Karton", explicitSize: 144, isBulk: true },
  { pattern: /^(?:krtn|karton|krt|ctn|box|bx|ktn|crt)$/i, canonicalUnit: "Karton", isBulk: true },
  { pattern: /^(?:lsn|lusin|dz)$/i, canonicalUnit: "Pack", explicitSize: 12, isBulk: true },
  { pattern: /^(?:kdi|kodi)$/i, canonicalUnit: "Pack", explicitSize: 20, isBulk: true },
  { pattern: /^(?:slp)$/i, canonicalUnit: "Pack", explicitSize: 10, isBulk: true },
  { pattern: /^(?:pak|pack|slop|pck|pk)$/i, canonicalUnit: "Pack", isBulk: true },
  { pattern: /^(?:tpl|toples|top)$/i, canonicalUnit: "Toples", isBulk: true },
  { pattern: /^(?:rcg|renceng|rtg|renc)$/i, canonicalUnit: "Renceng", isBulk: true },
  { pattern: /^(?:bal|ball|bl|sak|zak|krg)$/i, canonicalUnit: "Ball", isBulk: true },
  {
    pattern: /^(?:pcs|pc|btr|bks|btl|bh|sch|sach|sachet|klg|pch|tb|gls|lbr|jrg|gln|ecer|eceran|kg|gr|g|ml|l|ltr)$/i,
    canonicalUnit: "Eceran (1 pcs)",
    explicitSize: 1,
    isBulk: false,
  },
];

const SHOP_PACK_UNIT_PATTERN =
  "dsn|dus|ds|gros|grs|krtn|karton|krt|ctn|box|bx|ktn|crt|lsn|lusin|dz|kdi|kodi|slp|pak|pack|pck|slop|pk|tpl|toples|top|rcg|renceng|rtg|renc|bal|ball|bl|sak|zak|krg|pcs|pc|btr|bks|btl|bh|sch|sach|sachet|klg|pch|tb|gls|lbr|jrg|gln|ecer|eceran";
const WEIGHT_AS_QTY_UNIT_PATTERN = "kg|gr|g|ml|l|ltr";

const ADMIN_METADATA_LINE_RE =
  /^(?:total|grand\s*total|sub\s*total|subtotal|tunai|cash|qris|debit|kredit|transfer|tf\b|tempo|jt\b|dp\b|dpp\b|ppn|pajak|ongkir|ongkos\s*kirim|biaya\s*(?:kuli|bongkar|kirim|tambahan)|pembulatan|kembali|kembalian|bayar|diskon|potongan|terbilang|sj\b|no\.?\s*sj|po\b|no\.?\s*po|hormat\s*kami|kasir|admin|operator|terima\s*kasih|trima\s*kasih|matur\s*nuwun|no\.?\s*(?:nota|bon|struk)|faktur|invoice|tgl|tanggal|waktu|jam|jl\.|jalan|telp|hp|wa|ig|npwp|struk)\b/i;

const ITEM_DISCOUNT_LINE_RE =
  /^(?:diskon\s*item|disc(?:ount)?\s*(?:item)?|potongan(?:\s*item)?|hemat)\s*[:=]?\s*\(?\s*-?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)\s*\)?$/i;

export function recoverNumericTokenArtifacts(rawToken: string): string {
  let token = rawToken.trim();
  if (!token) return "";

  token = token.replace(/\|+/g, "");
  token = token.replace(/^(?:rp|kp|8p|bp|idr)\.?\s*/i, "");

  const suffixMatch = /^(.*?)\s*(rb|ribu|k)$/i.exec(token);
  const suffix = suffixMatch ? suffixMatch[2] : "";
  let core = suffixMatch ? suffixMatch[1] : token;

  core = core
    .replace(/[ODQC]/gi, "0")
    .replace(/[Il!\]]/g, "1")
    .replace(/[B&]/g, "8")
    .replace(/[Ss]/g, "5")
    .replace(/[Zz]/g, "2")
    .replace(/[Gb]/g, "6");

  if (/^\d{1,3}(?:\.\d{3})+,00$/.test(core) || /^\d{4,},00$/.test(core)) {
    core = core.slice(0, -3);
  } else if (/^\d{1,3}(?:,\d{3})+\.00$/.test(core) || /^\d{4,}\.00$/.test(core)) {
    core = core.slice(0, -3);
  }

  return `${core}${suffix}`;
}

export function cleanReceiptLineArtifacts(rawLine: string): string {
  let line = rawLine
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\|(?=\s*[\dODQCIl!\]B&SsZzGb])/g, " ")
    .replace(/\s*\|\s*/g, " ")
    .replace(/[~`^*_]+/g, " ")
    .replace(/\b(?:kp|8p|bp)\b\.?\s*(?=\d|[ODQCIl!\]B&Ss])/gi, "Rp ")
    .replace(/\bidr\b\.?\s*(?=\d)/gi, "Rp ")
    // Split glued quantity+unit tokens like "3PCS" -> "3 PCS" while sparing weights unless followed by @/x
    .replace(new RegExp(`\\b(\\d{1,4})(${SHOP_PACK_UNIT_PATTERN})\\b`, "gi"), "$1 $2")
    .replace(
      new RegExp(`\\b(\\d{1,4})(${WEIGHT_AS_QTY_UNIT_PATTERN})(?=\\s*(?:@|x|×|=))`, "gi"),
      "$1 $2",
    );

  line = line
    .split(/(\s+)/)
    .map((segment) => {
      if (!segment || /^\s+$/.test(segment)) return segment;
      if (/^\d+(?:gr|g|kg|ml|lt|ltr|l|oz|cm|mm)$/i.test(segment)) return segment;

      const leadMatch = /^([@x×=(+\-]*)(.+?)([)=]*)$/i.exec(segment);
      if (!leadMatch) return segment;
      const [, pre, body, post] = leadMatch;

      const hasDigit = /\d/.test(body);
      const hasCorruptible =
        /^(?:rp\.?)?[\dODQCIl!\]B&SsZzGb.,]+(?:rb|ribu|k)?$/i.test(body) &&
        (/[.,]\d{2,3}|[ODQCIl!\]B&SsZzGb]/.test(body));

      if (!hasDigit || !hasCorruptible) return segment;
      if (/^[A-Z]{2,}\d$/i.test(body)) return segment;

      return `${pre}${recoverNumericTokenArtifacts(body)}${post}`;
    })
    .join("");

  return line.replace(/\s+/g, " ").trim();
}

export function parseIndonesianMoneyAmount(token: string): number | null {
  const cleaned = recoverNumericTokenArtifacts(token);
  if (!cleaned) return null;

  const groupedThousandsMatch = /^(\d{1,3}(?:\.\d{3})+)\s*(?:rb|ribu|k)\b/i.exec(cleaned);
  if (groupedThousandsMatch) {
    const val = Number(groupedThousandsMatch[1].replace(/\./g, "")) * 1000;
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  const thousandsMatch = /^(\d+(?:[.,]\d{1,2})?)\s*(?:rb|ribu|k)\b/i.exec(cleaned);
  if (thousandsMatch) {
    const val = Math.round(Number(thousandsMatch[1].replace(",", ".")) * 1000);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  if (/^\d{1,3}[.,]\d{1,2}$/.test(cleaned)) {
    const asFloat = Number(cleaned.replace(",", "."));
    if (Number.isFinite(asFloat) && asFloat > 0) return asFloat;
  }

  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(cleaned)) {
    const intPart = cleaned.split(",")[0].replace(/\./g, "");
    const val = Number(intPart);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(cleaned)) {
    const intPart = cleaned.split(".")[0].replace(/,/g, "");
    const val = Number(intPart);
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }

  const digitsOnly = cleaned.replace(/[^\d]/g, "");
  if (!digitsOnly) return null;
  const val = Number(digitsOnly);
  return Number.isSafeInteger(val) && val > 0 ? val : null;
}

export function expandWholesaleProductName(raw: string): string {
  let text = raw
    .replace(/^\s*(?:[-*•]+|\d{1,2}[.)])\s*/, "")
    .replace(/\|/g, " ")
    .replace(/\b(?:F\.?O\.?C|BNS|BONUS|GRATIS)\b/gi, " ")
    .replace(/\bdisc(?:ount|k|on)?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*\b/gi, " ")
    .replace(/(?:@|isi)\s*\d+\s*(?:pcs|bks|btl|btr)?/gi, " ")
    .replace(new RegExp(`\\b\\d+\\s*(?:${SHOP_PACK_UNIT_PATTERN})\\b`, "gi"), " ")
    .replace(new RegExp(`\\b(?:${SHOP_PACK_UNIT_PATTERN})\\b`, "gi"), " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const [pattern, replacement] of SHOP_WHOLESALE_ABBREVIATIONS) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/\s{2,}/g, " ").replace(/^[-x×*/\d.,:\s]+/, "").trim();
  if (!text) return raw.trim();

  return text
    .split(" ")
    .map((word) => {
      if (/^\d+(?:ml|gr|g|kg|l)$/i.test(word)) return word.toLowerCase();
      if (word.length <= 2 && /^[A-Z0-9]+$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function mapProductCategory(name: string): ReceiptCategory {
  let expanded = name;
  for (const [pattern, replacement] of SHOP_WHOLESALE_ABBREVIATIONS) {
    expanded = expanded.replace(pattern, replacement);
  }
  const n = expanded.toLowerCase();

  if (/\b(rokok|surya|gudang\s*garam|sampoerna|mild|djarum|marlboro|esse|magnum|camel|la\s*bold|kretek|filter|slop)\b/i.test(n)) {
    return "Rokok";
  }
  if (/\b(kopi|kapal\s*api|good\s*day|torabika|indocafe|luwak|energen|pop\s*ice|nutrisari|sachet|saset|seduh|teh\s*celup|susu\s*bubuk|dancow|milo|cereal)\b/i.test(n)) {
    return "Seduhan";
  }
  if (/\b(aqua|le\s*minerale|teh\s*pucuk|teh\s*botol|fruit\s*tea|ultramilk|uht|floridina|mizone|pocari|sprite|fanta|cola|golda|galon|sirup|air\s*mineral|botol|jus)\b/i.test(n)) {
    return "Minuman";
  }
  if (/\b(chitato|taro|nabati|saltchees|malkist|oreo|tango|beng[\s-]*beng|silverqueen|snack|keripik|wafer|biskuit|permen|cokelat|kacang|roti|pillows|pocky)\b/i.test(n)) {
    return "Snack";
  }
  if (/\b(indomie|sarimi|sedaap|sedap|suksess|mie|mi\s+instan|beras|minyak\s*goreng|bimoli|sania|tropical|gula|gulaku|terigu|segitiga|kecap|saos|saus|telur|sarden|tepung|royco|masako|garam|bumbu|santan)\b/i.test(n)) {
    return "Makanan";
  }
  return "Lainnya";
}

function classifyUnitToken(unitToken: string | null): {
  canonicalUnit: string | null;
  explicitSize: number | null;
  isBulk: boolean;
} {
  if (!unitToken) return { canonicalUnit: null, explicitSize: null, isBulk: false };
  const cleaned = unitToken.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const rule of UNIT_ALIAS_MAP) {
    if (rule.pattern.test(cleaned)) {
      return {
        canonicalUnit: rule.canonicalUnit,
        explicitSize: rule.explicitSize ?? null,
        isBulk: rule.isBulk,
      };
    }
  }
  return { canonicalUnit: unitToken, explicitSize: null, isBulk: false };
}

function parseReceiptDateString(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const isoMatch = /(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const dmyMatch = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const rawYear = Number(dmyMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return null;
}

export function computeServerMathMismatch(
  qty: number,
  unitPrice: number | null,
  lineTotal: number | null,
  isFreeBonus = false,
): string | null {
  if (isFreeBonus) return null;
  if (!unitPrice || unitPrice <= 0 || !lineTotal || lineTotal <= 0) return null;
  const expected = Math.max(1, qty) * unitPrice;
  const diff = Math.abs(expected - lineTotal);
  const tolerance = Math.max(100, Math.round(lineTotal * 0.01));
  if (diff > tolerance) {
    const fmt = new Intl.NumberFormat("id-ID");
    return `Hitungan ${qty} × Rp ${fmt.format(unitPrice)} = Rp ${fmt.format(expected)}, beda dari nota Rp ${fmt.format(lineTotal)}`;
  }
  return null;
}

function normalizeConfidenceLabel(score: number): "HIGH" | "MEDIUM" | "LOW" {
  if (score >= 0.8) return "HIGH";
  if (score >= 0.65) return "MEDIUM";
  return "LOW";
}

function applyCascadingPercents(baseAmount: number, percents: readonly number[]): number {
  let result = baseAmount;
  for (const pct of percents) {
    if (Number.isFinite(pct) && pct > 0 && pct < 100) {
      result *= 1 - pct / 100;
    }
  }
  return Math.max(0, Math.round(result));
}

function extractDiscountPercents(line: string): number[] {
  const m = /\bdisc(?:ount|k|on)?\s*[:=]?\s*(\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*)/i.exec(line);
  if (!m) return [];
  return (m[1].match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((s) => Number(s.replace(",", ".")))
    .filter((n) => n > 0 && n < 100);
}

/**
 * Deterministic parser converting raw OCR lines (from PP-OCRv5 or plain text) into
 * Zod-validated ParsedReceiptDraft with metadata/item separation and per-row math checks.
 */
export function parseOcrLinesToDraft(
  rawLinesInput: readonly OcrRawLine[],
  options: {
    extractionSource?: OcrExtractionSource;
    provider?: ParsedReceiptDraft["provider"];
    modelUsed?: string;
    confidenceThreshold?: number;
    fallbackTriggered?: boolean;
    fallbackReason?: string | null;
    parseNotice?: string | null;
  } = {},
): ParsedReceiptDraft {
  const confidenceThreshold = options.confidenceThreshold ?? 0.65;
  const cleanedLines = rawLinesInput
    .map((entry) => ({
      text: cleanReceiptLineArtifacts(entry.rawText.replace(/^\s*(?:[-*•]+|\d{1,2}[.)])\s*/, "")),
      confidence: Math.min(1, Math.max(0, entry.confidence)),
    }))
    .filter((entry) => entry.text.length > 0);

  let supplierName: string | null = null;
  let receiptDate: string | null = null;
  let grandTotal: number | null = null;
  let discountTotal: number | null = null;
  let extraFeeTotal: number | null = null;

  for (let i = 0; i < Math.min(4, cleanedLines.length); i += 1) {
    const candidate = cleanedLines[i].text;
    if (
      !supplierName &&
      candidate.length >= 3 &&
      !ADMIN_METADATA_LINE_RE.test(candidate) &&
      !new RegExp(`\\d+\\s*(?:${SHOP_PACK_UNIT_PATTERN})\\b`, "i").test(candidate) &&
      !/@\s*\d|rp\.?\s*\d|\d\s*[x×]\s*(?:rp\.?\s*)?\d|\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)\b/i.test(candidate)
    ) {
      supplierName = candidate.replace(/^[:\-\s]+|[:\-\s]+$/g, "").slice(0, 60);
      break;
    }
  }

  for (const entry of cleanedLines) {
    const line = entry.text;
    if (!receiptDate) {
      const dm = /(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i.exec(line);
      if (dm) receiptDate = parseReceiptDateString(dm[1]);
    }
    const totalMatch = /(?:grand\s*total|total\s*(?:belanja|bayar|akhir|nota)?)\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/i.exec(line);
    if (totalMatch) {
      const parsedTotal = parseIndonesianMoneyAmount(totalMatch[1]);
      if (parsedTotal) grandTotal = Math.round(parsedTotal);
    }
    if (!ITEM_DISCOUNT_LINE_RE.test(line)) {
      const discMatch = /^(?:diskon|potongan)(?:\s*nota)?\s*[:=]?\s*\(?\s*-?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)\s*\)?/i.exec(line);
      if (discMatch) {
        const val = parseIndonesianMoneyAmount(discMatch[1]);
        if (val) discountTotal = (discountTotal ?? 0) + Math.round(val);
      }
      const feeMatch = /^(?:ongkir|ongkos\s*kirim|biaya\s*(?:kuli|bongkar|kirim|tambahan))\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/i.exec(line);
      if (feeMatch) {
        const val = parseIndonesianMoneyAmount(feeMatch[1]);
        if (val) extraFeeTotal = (extraFeeTotal ?? 0) + Math.round(val);
      }
    }
  }

  const allUnitsPattern = `${SHOP_PACK_UNIT_PATTERN}|${WEIGHT_AS_QTY_UNIT_PATTERN}`;
  const unitRegex = new RegExp(`\\b(${SHOP_PACK_UNIT_PATTERN})\\b`, "i");
  const explicitSizeRe =
    /\bisi\s*(\d{1,3})(?:\s*(?:pcs|bks|btl|btr|biji))?\b(?![.,]\d)|@\s*(\d{1,3})\s*(?:pcs|bks|btl|btr|biji)\b|\b(\d{1,3})\s*(?:pcs|bks|btl|btr)\s*\/\s*(?:dus|pak|pack|krtn|karton|rcg|renceng)\b/i;

  const items: ParsedReceiptItem[] = [];

  for (let i = 0; i < cleanedLines.length; i += 1) {
    const rawCurrent = cleanedLines[i].text;
    let lineConf = cleanedLines[i].confidence;

    const itemDiscMatch = ITEM_DISCOUNT_LINE_RE.exec(rawCurrent);
    if (itemDiscMatch && items.length > 0) {
      const discVal = parseIndonesianMoneyAmount(itemDiscMatch[1]);
      if (discVal && discVal > 0) {
        const lastItem = items[items.length - 1];
        const qtyPrev = Math.max(1, lastItem.jumlahKemasanDibeli);
        const curSub = lastItem.rowSubtotal ?? (lastItem.modalPerKemasan ? lastItem.modalPerKemasan * qtyPrev : null);
        if (curSub && curSub > discVal) {
          const nextSub = Math.round(curSub - discVal);
          lastItem.rowSubtotal = nextSub;
          lastItem.modalPerKemasan = Math.round(nextSub / qtyPrev);
          lastItem.mathMismatchReason = computeServerMathMismatch(
            qtyPrev,
            lastItem.modalPerKemasan,
            lastItem.rowSubtotal,
            Boolean(lastItem.isFreeBonus),
          );
        }
      }
      continue;
    }

    if (ADMIN_METADATA_LINE_RE.test(rawCurrent)) continue;
    if (supplierName && rawCurrent.toLowerCase().includes(supplierName.toLowerCase()) && !/\d/.test(rawCurrent)) {
      continue;
    }

    const line = rawCurrent.replace(/^\s*(?:\d{6,14}|[A-Z]{1,4}-?\d{5,})\s+/i, "").trim();
    let combinedLine = line;
    const nextEntry = cleanedLines[i + 1];
    const hasPriceOnLine =
      /(?:@|x|×|=|\s)(?:@\s*)?(?:rp\.?\s*)?(?:\d{1,3}(?:[.,]\d{3})+|\d{4,}|\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)|rp\.?\s*\d{1,3})\b/i.test(
        line,
      );

    // Adjacent line merge:
    // Case 1: Product name on line A, qty/price formula on line B (e.g. "2 DUS x 112.000 = 224.000" or "2 x 12.500 = 25.000")
    // Case 2: Standalone quantity/unit on line A ("3 PCS"), price on line B ("@5.000") or vice versa
    if (
      nextEntry &&
      !ADMIN_METADATA_LINE_RE.test(nextEntry.text) &&
      !ITEM_DISCOUNT_LINE_RE.test(nextEntry.text) &&
      (
        (!hasPriceOnLine && /^\d+(?:\s*\/\s*\d+)?\s*(?:[a-z]+\s*)?(?:x|×|@)/i.test(nextEntry.text)) ||
        (!hasPriceOnLine && /^(?:@|rp\.?)\s*[\d.,]+/i.test(nextEntry.text)) ||
        (new RegExp(`^\\d{1,4}\\s*(?:${allUnitsPattern})$`, "i").test(line) &&
          /(?:@|x|×|=|rp\.?)\s*[\d.,]+/i.test(nextEntry.text))
      )
    ) {
      combinedLine = `${line} ${nextEntry.text}`;
      lineConf = Math.min(lineConf, nextEntry.confidence);
      i += 1;
    }

    let inlineNextLineDiscount = 0;
    if (cleanedLines[i + 1] && ITEM_DISCOUNT_LINE_RE.test(cleanedLines[i + 1].text)) {
      const mDisc = ITEM_DISCOUNT_LINE_RE.exec(cleanedLines[i + 1].text);
      const val = mDisc ? parseIndonesianMoneyAmount(mDisc[1]) : null;
      if (val && val > 0) {
        inlineNextLineDiscount = Math.round(val);
        i += 1;
      }
    }

    const plusBonusMatch = /\b(\d{1,3})\s*\+\s*(\d{1,2})\s*(?:dus|dsn|pak|pack|krtn|karton|rcg|bal|pcs)?\b/i.exec(combinedLine);
    const hasFreeMarker = /\b(?:f\.?o\.?c|bns|bonus|gratis)\b|\brp\.?\s*0\b|@\s*0\b|=\s*0\b/i.test(combinedLine);

    let extraLoosePcs = 0;
    let workingLine = combinedLine;
    const fracUnitMatch = new RegExp(`(?:^|\\s)(\\d{1,3})\\/(\\d{1,3})\\s*(${SHOP_PACK_UNIT_PATTERN})?\\b`, "i").exec(combinedLine);
    const plusLoosePcsMatch = new RegExp(`\\b(\\d{1,3})\\s*(${SHOP_PACK_UNIT_PATTERN})\\s*\\+\\s*(\\d{1,3})\\s*pcs\\b`, "i").exec(combinedLine);

    if (plusLoosePcsMatch) {
      extraLoosePcs = Number(plusLoosePcsMatch[3]);
      workingLine = combinedLine.replace(plusLoosePcsMatch[0], `${plusLoosePcsMatch[1]} ${plusLoosePcsMatch[2]}`);
    } else if (fracUnitMatch && !/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(fracUnitMatch[0]) && Number(fracUnitMatch[2]) < 100) {
      extraLoosePcs = Number(fracUnitMatch[2]);
      const unitPart = fracUnitMatch[3] ? ` ${fracUnitMatch[3]}` : "";
      workingLine = combinedLine.replace(fracUnitMatch[0], ` ${fracUnitMatch[1]}${unitPart}`);
    }

    const sizeMatch = explicitSizeRe.exec(workingLine);
    const explicitPackSize = sizeMatch ? Number(sizeMatch[1] || sizeMatch[2] || sizeMatch[3]) : null;
    const lineWithoutExplicitSize = sizeMatch ? workingLine.replace(sizeMatch[0], " ") : workingLine;

    const qtyUnitMatch =
      new RegExp(`(?:^|\\s)(\\d{1,4})\\s*(${SHOP_PACK_UNIT_PATTERN})\\b`, "i").exec(lineWithoutExplicitSize) ??
      new RegExp(`(?:^|\\s)(\\d{1,4})\\s*(${WEIGHT_AS_QTY_UNIT_PATTERN})(?=\\s*(?:@|x|×|=))`, "i").exec(
        lineWithoutExplicitSize,
      );

    const rawQtyTimesPriceMatch =
      /(?:^|\s)(\d{1,4})\s*[x×]\s*(?:@\s*)?(?:rp\.?\s*)?(\d+(?:[.,]\d{1,3})*(?:\s*(?:rb|ribu|k))?)/i.exec(
        lineWithoutExplicitSize,
      );
    const qtyTimesPriceVal = rawQtyTimesPriceMatch
      ? parseIndonesianMoneyAmount(rawQtyTimesPriceMatch[2])
      : null;
    const qtyTimesPriceMatch =
      rawQtyTimesPriceMatch && qtyTimesPriceVal && qtyTimesPriceVal > 0 ? rawQtyTimesPriceMatch : null;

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
    const unitInfo = classifyUnitToken(unitToken);

    const cascPercents = extractDiscountPercents(lineWithoutExplicitSize);
    let strippedForMoney = lineWithoutExplicitSize
      .replace(/\bdisc(?:ount|k|on)?\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*\b/gi, " ")
      .replace(/\b\d+\s*\+\s*\d+\b/g, " ")
      .replace(/\b\d+\s*(?:gr|g|ml|kg|l)\b(?!\s*(?:@|x|×|=))/gi, " ")
      .replace(qtyUnitMatch?.[0] ?? "__none__", " ");
    if (qtyTimesPriceMatch && !qtyUnitMatch) {
      strippedForMoney = strippedForMoney.replace(qtyTimesPriceMatch[0], ` x${qtyTimesPriceMatch[2]} `);
    }

    const dualPriceMatch = /@\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)\s*\/\s*(?:rp\.?\s*)?([\d.,]+(?:\s*(?:rb|ribu|k))?)/i.exec(
      lineWithoutExplicitSize,
    );
    const dualPriceA = dualPriceMatch ? parseIndonesianMoneyAmount(dualPriceMatch[1]) : null;
    const dualPriceB = dualPriceMatch ? parseIndonesianMoneyAmount(dualPriceMatch[2]) : null;

    const moneyCandidates: number[] = [];
    const moneyRe = /(?:(?:@\s*|[x×]\s*|=\s*|\s)(?:@\s*)?(?:rp\.?\s*)?|rp\.?\s*)([\d.,]+(?:\s*(?:rb|ribu|k))?)/gi;
    let m: RegExpExecArray | null;
    while ((m = moneyRe.exec(strippedForMoney)) !== null) {
      const val = parseIndonesianMoneyAmount(m[1]);
      if (val && val > 0) {
        const prefixSlice = strippedForMoney.slice(Math.max(0, m.index - 2), m.index + 3);
        const isExplicitMoneyMarker = /[@=]|rp/i.test(prefixSlice) || /[.,]\d{1,2}$/.test(m[1]);
        if (val >= 200 || (val >= 1 && val < 500 && (isExplicitMoneyMarker || (unitInfo.isBulk && unitToken !== null)))) {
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
        timesWithUnitPriceMatch && (parseIndonesianMoneyAmount(timesWithUnitPriceMatch[1]) ?? 0) > 0,
      );
      if (hasAtSymbol || hasTimesUnitPrice || qty === 1) {
        modalPerKemasan = singleVal;
        rowSubtotal = qty * singleVal;
      } else {
        rowSubtotal = singleVal;
        modalPerKemasan = Math.round(singleVal / qty);
      }
    }

    if (
      modalPerKemasan !== null &&
      modalPerKemasan > 0 &&
      modalPerKemasan < 500 &&
      (unitInfo.isBulk || !Number.isInteger(modalPerKemasan))
    ) {
      needsThousandsSuggestion = true;
      shorthandDecimalModal = modalPerKemasan;
      modalPerKemasan = Math.round(modalPerKemasan);
      if (rowSubtotal !== null) rowSubtotal = Math.round(rowSubtotal);
    } else if (modalPerKemasan !== null) {
      modalPerKemasan = Math.round(modalPerKemasan);
      if (rowSubtotal !== null) rowSubtotal = Math.round(rowSubtotal);
    }

    if (cascPercents.length > 0 && rowSubtotal && rowSubtotal > 0) {
      const discounted = applyCascadingPercents(rowSubtotal, cascPercents);
      rowSubtotal = discounted;
      modalPerKemasan = Math.round(discounted / qty);
    }
    if (inlineNextLineDiscount > 0 && rowSubtotal && rowSubtotal > inlineNextLineDiscount) {
      rowSubtotal -= inlineNextLineDiscount;
      modalPerKemasan = Math.round(rowSubtotal / qty);
    }

    let nameCandidate = lineWithoutExplicitSize
      .replace(/@\s*(?:rp\.?\s*)?[\d.,]+\s*\/\s*(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, " ")
      .replace(/(?:^|\s)\d{1,4}\s*[x×]\s*(?:@\s*)?(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, " ")
      .replace(/(?:@|x|×|=)\s*(?:@\s*)?(?:rp\.?\s*)?[\d.,]+(?:\s*(?:rb|ribu|k))?/gi, " ")
      .replace(/\b\d{1,3}\s*\+\s*\d{1,2}\b/g, " ")
      .replace(/\bdisc(?:ount|k|on)?\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)*\b/gi, " ")
      .replace(/(?:rp\.?\s*)?\b\d{1,3}(?:\.\d{3})+\s*(?:rb|ribu|k)\b/gi, " ")
      .replace(/(?:rp\.?\s*)?\b\d+(?:[.,]\d{1,2})?\s*(?:rb|ribu|k)\b/gi, " ")
      .replace(/(?:rp\.?\s*)?\b\d{1,3}(?:[.,]\d{3})+\b/gi, " ")
      .replace(/\b\d{4,}\b/g, " ")
      .trim();

    for (const numToken of new Set([rowSubtotal, modalPerKemasan, shorthandDecimalModal].filter((n): n is number => Boolean(n && n > 0)))) {
      const escaped = String(numToken).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      nameCandidate = nameCandidate.replace(new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, "g"), " ").trim();
    }

    const cleanName = expandWholesaleProductName(nameCandidate || line);
    if (!cleanName || cleanName.length < 2) continue;

    const isFree = hasFreeMarker && bonusCount === 0 && (modalPerKemasan ?? 0) === 0;
    const resolvedIsi = unitInfo.explicitSize ?? explicitPackSize ?? null;
    const mathMismatchReason = computeServerMathMismatch(qty, modalPerKemasan, rowSubtotal, isFree);
    const needsReview = Boolean(
      lineConf < confidenceThreshold ||
      mathMismatchReason !== null ||
      needsThousandsSuggestion ||
      (!isFree && modalPerKemasan === null),
    );

    items.push({
      rawName: rawCurrent,
      cleanName,
      suggestedCategory: mapProductCategory(cleanName),
      packagingUnit: unitInfo.canonicalUnit,
      jumlahKemasanDibeli: qty,
      isiPerKemasanPcs: resolvedIsi,
      isPackSizeExplicit: Boolean(unitInfo.explicitSize || explicitPackSize),
      ...(extraLoosePcs > 0 ? { extraLoosePcs } : {}),
      ...(isFree ? { isFreeBonus: true } : {}),
      ...(needsThousandsSuggestion ? { needsThousandsSuggestion: true, shorthandDecimalModal } : {}),
      modalPerKemasan,
      rowSubtotal,
      confidenceScore: Number(lineConf.toFixed(3)),
      confidence: normalizeConfidenceLabel(lineConf),
      needsReview,
      mathMismatchReason,
    });

    if (bonusCount > 0) {
      items.push({
        rawName: `${rawCurrent} (Bonus +${bonusCount})`,
        cleanName,
        suggestedCategory: mapProductCategory(cleanName),
        packagingUnit: unitInfo.canonicalUnit,
        jumlahKemasanDibeli: bonusCount,
        isiPerKemasanPcs: resolvedIsi,
        isPackSizeExplicit: Boolean(unitInfo.explicitSize || explicitPackSize),
        isFreeBonus: true,
        modalPerKemasan: 0,
        rowSubtotal: 0,
        confidenceScore: Number(lineConf.toFixed(3)),
        confidence: normalizeConfidenceLabel(lineConf),
        needsReview: lineConf < confidenceThreshold,
        mathMismatchReason: null,
      });
    }
  }

  const averageConfidence =
    cleanedLines.length > 0
      ? Number(
          (
            cleanedLines.reduce((sum, l) => sum + l.confidence, 0) / cleanedLines.length
          ).toFixed(3),
        )
      : 0;
  const hasValidNumericLines = items.some(
    (item) => Boolean(item.isFreeBonus) || (item.modalPerKemasan !== null && item.modalPerKemasan > 0),
  );

  return ParsedReceiptDraftSchema.parse({
    extractionSource: options.extractionSource ?? "ppocrv5",
    provider: options.provider ?? "ppocrv5",
    ...(options.modelUsed ? { modelUsed: options.modelUsed } : {}),
    supplierName,
    receiptDate,
    grandTotal,
    ...(discountTotal ? { discountTotal } : {}),
    ...(extraFeeTotal ? { extraFeeTotal } : {}),
    averageConfidence,
    hasValidNumericLines,
    fallbackTriggered: Boolean(options.fallbackTriggered),
    fallbackReason: options.fallbackReason ?? null,
    parseNotice: options.parseNotice ?? null,
    rawText: cleanedLines.map((l) => l.text).join("\n") || null,
    items,
  });
}
