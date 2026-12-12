import { z } from 'zod';
import { PRODUCT_CATEGORIES } from '@/storage/types';

export const ReceiptOcrProviderSchema = z.enum([
  'ppocrv5',
  'gemini',
  'groq',
  'ocrspace',
  'hybrid',
  'tesseract',
  'text',
]);
export type ReceiptOcrProvider = z.infer<typeof ReceiptOcrProviderSchema>;

export const ReceiptExtractionSourceSchema = z.enum([
  'ppocrv5',
  'free-tier-fallback',
  'hybrid',
  'local-offline',
]);
export type ReceiptExtractionSource = z.infer<typeof ReceiptExtractionSourceSchema>;

export const OcrAdapterItemSchema = z.object({
  rawName: z.string().trim().min(1),
  cleanName: z.string().trim().optional(),
  suggestedCategory: z.string().nullable().optional(),
  packagingUnit: z.string().nullable().optional(),
  jumlahKemasanDibeli: z.number().finite().positive().nullable().optional(),
  isiPerKemasanPcs: z.number().finite().positive().nullable().optional(),
  isPackSizeExplicit: z.boolean().optional(),
  extraLoosePcs: z.number().finite().nonnegative().nullable().optional(),
  isFreeBonus: z.boolean().optional(),
  needsThousandsSuggestion: z.boolean().optional(),
  shorthandDecimalModal: z.number().finite().positive().nullable().optional(),
  modalPerKemasan: z.number().finite().nonnegative().nullable().optional(),
  rowSubtotal: z.number().finite().nonnegative().nullable().optional(),
  confidenceScore: z.number().min(0).max(1).optional(),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
  needsReview: z.boolean().optional(),
  mathMismatchReason: z.string().nullable().optional(),
});

export const OcrAdapterResponseSchema = z.object({
  provider: ReceiptOcrProviderSchema.optional(),
  extractionSource: ReceiptExtractionSourceSchema.optional(),
  modelUsed: z.string().optional(),
  supplierName: z.string().nullable().optional(),
  receiptDate: z.string().nullable().optional(),
  grandTotal: z.number().finite().nonnegative().nullable().optional(),
  discountTotal: z.number().finite().nonnegative().nullable().optional(),
  extraFeeTotal: z.number().finite().nonnegative().nullable().optional(),
  averageConfidence: z.number().min(0).max(1).optional(),
  hasValidNumericLines: z.boolean().optional(),
  fallbackTriggered: z.boolean().optional(),
  fallbackReason: z.string().nullable().optional(),
  parseNotice: z.string().nullable().optional(),
  rawText: z.string().nullable().optional(),
  items: z.array(OcrAdapterItemSchema),
});

export const ReceiptDraftItemSchema = z.object({
  id: z.string().min(1),
  rawLine: z.string(),
  mode: z.enum(['RESTOCK', 'NEW_PRODUCT']),
  matchedProductId: z.string().nullable(),
  namaProduk: z.string(),
  kategori: z.enum(PRODUCT_CATEGORIES),
  ikonEmoji: z.string(),
  kemasanPreset: z.enum([
    'Dus',
    'Pack',
    'Toples',
    'Renceng',
    'Ball',
    'Karton',
    'Eceran (1 pcs)',
  ]),
  jumlahKemasanDibeli: z.number().int().min(1),
  isiPerKemasanPcs: z.number().int().min(1),
  extraLoosePcs: z.number().int().min(0),
  needsPackSizeCheck: z.boolean(),
  needsThousandsSuggestion: z.boolean(),
  shorthandRawModal: z.number().nullable(),
  isFreeBonus: z.boolean(),
  modalPerKemasan: z.number().int().nonnegative().nullable(),
  isCostUnknown: z.boolean(),
  subtotalDariNota: z.number().int().nonnegative().nullable(),
  hargaJualPerPcs: z.number().int().positive().nullable(),
  discountDay: z
    .enum(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'])
    .nullable(),
  discountPerUnit: z.number().int().positive().nullable(),
  confidenceScore: z.number().min(0).max(1),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  needsReview: z.boolean(),
  mathMismatchReason: z.string().nullable(),
});

export const ParsedReceiptDraftClientSchema = z.object({
  sourceProvider: ReceiptOcrProviderSchema,
  extractionSource: ReceiptExtractionSourceSchema,
  averageConfidence: z.number().min(0).max(1),
  fallbackTriggered: z.boolean(),
  fallbackReason: z.string().nullable(),
  parseNotice: z.string().nullable(),
  supplierName: z.string(),
  receiptDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceMoney: z.enum(['SETORAN', 'PRIBADI']).nullable(),
  grandTotalNota: z.number().int().nonnegative().nullable(),
  discountNota: z.number().int().nonnegative().nullable(),
  extraFeeNota: z.number().int().nonnegative().nullable(),
  items: z.array(ReceiptDraftItemSchema),
});

export const ReceiptSavePayloadContractSchema = z.object({
  sourceMoney: z.enum(['SETORAN', 'PRIBADI']),
  receiptDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(ReceiptDraftItemSchema).min(1),
});
