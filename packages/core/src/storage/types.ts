import { z } from 'zod';
import { RupiahSchema, QuantitySchema } from '@/domain/event';

/**
 * TOKO SAKALA — Neon Event Projection Data Contract v1.1
 * 
 * Prinsip:
 * 1. Integer Rupiah only (non-negative).
 * 2. Kuantitas per satuan dipisahkan (pcs, kg, dus, botol).
 * 3. Modal tidak diketahui tetap unknown (null/undefined, bukan 0 palsu).
 * 4. Nilai penjualan, uang diterima, kas toko, dan estimasi setoran terpisah tegas.
 * 5. Checksum SHA-256 memverifikasi keutuhan data terhadap manipulasi atau kerusakan.
 */

export const PRODUCT_CATEGORIES = ['Makanan', 'Minuman', 'Snack', 'Seduhan', 'Rokok', 'Lainnya'] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const StorageProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  category: z.enum(PRODUCT_CATEGORIES),
  unit: z.string().trim().min(1).max(30),
  packSize: QuantitySchema.refine((v) => v > 0, 'Ukuran kemasan minimal 1'),
  costPerPack: RupiahSchema.nullable().optional(), // Nullable: modal tidak diketahui tetap null, bukan 0
  sellingPricePerUnit: RupiahSchema,
  icon: z.string().default('📦'),
  active: z.boolean().default(true),
  discountDay: z.enum(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']).nullable().optional(),
  discountPerUnit: RupiahSchema.nullable().optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const StockMovementSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  productId: z.string().min(1),
  type: z.enum(['IN_PURCHASE', 'OUT_SALE', 'CHECK_ADJUSTMENT', 'LOSS_DAMAGE', 'LOSS_UNKNOWN']),
  quantity: QuantitySchema,
  unit: z.string().trim().min(1),
  notes: z.string().max(200).optional(),
  discountSoldUnits: QuantitySchema.nullable().optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const OtherIncomeRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  name: z.string().trim().min(1).max(120),
  nominal: RupiahSchema.refine((v) => v > 0),
  quantity: QuantitySchema.refine((v) => v > 0),
  totalAmount: RupiahSchema,
  notes: z.string().max(250).optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const PurchaseRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  productId: z.string().min(1),
  packs: QuantitySchema.refine((v) => v > 0),
  unitsPerPack: QuantitySchema.refine((v) => v > 0),
  totalCost: RupiahSchema,
  sourceMoney: z.preprocess((val) => {
    if (val === 'STORE') return 'SETORAN';
    if (val === 'PERSONAL') return 'PRIBADI';
    return val;
  }, z.enum(['LACI', 'SETORAN', 'PRIBADI'])).default('SETORAN'),
  receiptRef: z.string().max(60).optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const SalesRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  productId: z.string().min(1),
  soldUnits: QuantitySchema,
  unitSellingPrice: RupiahSchema,
  totalSalesValue: RupiahSchema,
  isCalculatedFromStockCheck: z.boolean().default(true),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const ExpenseRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  description: z.string().trim().min(1).max(160),
  amount: RupiahSchema.refine((v) => v > 0),
  sourceMoney: z.preprocess((val) => {
    if (val === 'STORE') return 'LACI';
    if (val === 'PERSONAL') return 'PRIBADI';
    return val;
  }, z.enum(['LACI', 'SETORAN', 'PRIBADI'])).default('LACI'),
  expenseCategory: z.enum(['OPERASIONAL', 'DISKON']).optional(),
  discountDay: z.enum(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']).nullable().optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const OwnerWithdrawalRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  amount: RupiahSchema.refine((v) => v > 0),
  notes: z.string().max(250).optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const DepositRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  expectedAmount: RupiahSchema, // Estimasi yang seharusnya diserahkan
  receivedAmount: RupiahSchema, // Uang riil yang diterima dari mitra
  discrepancy: z.number().int().safe(), // Positif = lebih, Negatif = kurang
  notes: z.string().max(250).optional(),
  isSample: z.boolean().optional(),
  seedId: z.string().optional(),
});

export const ClosedPeriodSchema = z.object({
  id: z.string().min(1),
  periodStart: z.string().datetime({ offset: true }),
  periodEnd: z.string().datetime({ offset: true }),
  closedAt: z.string().datetime({ offset: true }),
  label: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(300).optional(),
  totalSales: RupiahSchema,
  totalExpenses: RupiahSchema,
  totalDeposits: RupiahSchema,
  discountTotal: RupiahSchema.optional(),
  salesAfterDiscount: RupiahSchema.optional(),
  otherIncomeTotal: RupiahSchema.optional(),
  expensesLaciTotal: RupiahSchema.optional(),
  expectedDeposit: RupiahSchema.optional(),
  depositDiscrepancy: z.number().int().safe().optional(),
  varianceStatus: z.enum(['SHORTAGE', 'SURPLUS', 'SETTLED']).optional(),
  varianceAmount: RupiahSchema.optional(),
  varianceNote: z.string().trim().max(300).optional(),
  openingCashBalance: z.number().int().safe().optional(),
  carryoverStockUnits: QuantitySchema.optional(),
  carryoverRetailValue: RupiahSchema.optional(),
  certainty: z.enum(["PASTI", "PERLU_DIPERIKSA", "BELUM_DIKETAHUI"]).optional(),
  finalCashBalance: z.number().int().safe(),
  isLocked: z.literal(true), // Periode yang ditutup tidak boleh diedit diam-diam
}).superRefine((period, ctx) => {
  const start = Date.parse(period.periodStart);
  const end = Date.parse(period.periodEnd);
  const closedAt = Date.parse(period.closedAt);
  if (start >= end) ctx.addIssue({ code: "custom", path: ["periodEnd"], message: "Akhir periode harus setelah awal periode." });
  if (closedAt < end) ctx.addIssue({ code: "custom", path: ["closedAt"], message: "Periode hanya dapat ditutup setelah tanggal akhirnya." });
});

export const DELETION_CATEGORY_VALUES = [
  'belanja_barang',
  'restok',
  'barang_terjual',
  'operasional',
  'barang_rusak',
  'pemasukan',
  'setoran',
  'prive',
  'produk',
  'cek_stok',
] as const;

export type DeletionCategory = (typeof DELETION_CATEGORY_VALUES)[number];

export const DeletionTargetTypeSchema = z.enum([
  'product',
  'stockMovement',
  'purchase',
  'sale',
  'expense',
  'deposit',
  'ownerWithdrawal',
  'otherIncome',
]);

export type DeletionTargetType = z.infer<typeof DeletionTargetTypeSchema>;

export const DeletionLogEntrySchema = z.object({
  id: z.string().min(1),
  targetType: DeletionTargetTypeSchema,
  targetId: z.string().min(1),
  category: z.enum(DELETION_CATEGORY_VALUES),
  label: z.string().min(1).max(200),
  quantity: QuantitySchema.nullable().optional(),
  amount: RupiahSchema.nullable().optional(),
  originalOccurredAt: z.string().datetime({ offset: true }).nullable().optional(),
  deletedAt: z.string().datetime({ offset: true }),
  restoredAt: z.string().datetime({ offset: true }).nullable().optional(),
  status: z.enum(['DELETED', 'RESTORED']),
  reason: z.string().max(300).optional(),
  closedPeriodId: z.string().min(1).nullable().optional(),
  sourceEventId: z.string().min(1).optional(),
  latestEventId: z.string().min(1).optional(),
  entrySnapshotJson: z.string(),
});

export const PeriodAuditEntrySchema = z.object({
  id: z.string().min(1),
  action: z.enum(['DELETE', 'UNDO_RESTORE', 'REDO_DELETE']),
  occurredAt: z.string().datetime({ offset: true }),
  targetType: DeletionTargetTypeSchema,
  targetId: z.string().min(1),
  category: z.enum(DELETION_CATEGORY_VALUES),
  label: z.string().min(1).max(200),
  quantity: QuantitySchema.nullable().optional(),
  amount: RupiahSchema.nullable().optional(),
  reason: z.string().max(300).optional(),
  closedPeriodId: z.string().min(1).nullable().optional(),
  sourceEventId: z.string().min(1).optional(),
  supersedesEventId: z.string().min(1).nullable().optional(),
});

export const CorrectionRecordSchema = z.object({
  id: z.string().min(1),
  occurredAt: z.string().datetime({ offset: true }),
  targetType: z.enum(['PURCHASE', 'EXPENSE', 'DEPOSIT', 'STOCK_COUNT', 'OTHER_INCOME', 'OWNER_WITHDRAWAL']),
  targetId: z.string().min(1),
  /** Immutable ledger event that currently represents the corrected source record. */
  sourceEventId: z.string().min(1).optional(),
  sourceSeq: z.number().int().positive().safe().optional(),
  /** Additional immutable events affected by one correction (for example derived stock sales). */
  relatedSourceEventIds: z.array(z.string().min(1)).optional(),
  closedPeriodId: z.string().min(1).optional(),
  reason: z.string().trim().min(3).max(300),
  previousValueJson: z.string(),
  newValueJson: z.string(),
  authorizedBy: z.string().default('owner'),
}).superRefine((correction, ctx) => {
  const hasSourceEventId = Boolean(correction.sourceEventId);
  const hasSourceSeq = correction.sourceSeq !== undefined;
  if (hasSourceEventId !== hasSourceSeq) {
    ctx.addIssue({
      code: "custom",
      path: ["sourceEventId"],
      message: "Referensi event sumber dan nomor urut sumber harus tersedia berpasangan.",
    });
  }
});

export const AppSettingsSchema = z.object({
  shopName: z.string().min(1).default('TOKO SAKALA'),
  ownerEmail: z.string().email().default('adizseptian@gmail.com'),
  currency: z.literal('IDR').default('IDR'),
  theme: z.enum(['light', 'dark']).default('light'),
  aiAssistantEnabled: z.boolean().default(false), // AI default OFF
});

/**
 * Payload data utama TOKO SAKALA
 */
export const TokoSakalaPayloadSchema = z.object({
  products: z.array(StorageProductSchema).default([]),
  stockMovements: z.array(StockMovementSchema).default([]),
  purchaseRecords: z.array(PurchaseRecordSchema).default([]),
  salesRecords: z.array(SalesRecordSchema).default([]),
  expenses: z.array(ExpenseRecordSchema).default([]),
  deposits: z.array(DepositRecordSchema).default([]),
  ownerWithdrawals: z.array(OwnerWithdrawalRecordSchema).default([]),
  otherIncomes: z.array(OtherIncomeRecordSchema).optional().default([]),
  closedPeriods: z.array(ClosedPeriodSchema).default([]),
  corrections: z.array(CorrectionRecordSchema).default([]),
  deletionLogs: z.array(DeletionLogEntrySchema).optional(),
  periodAuditLogs: z.array(PeriodAuditEntrySchema).optional(),
  settings: AppSettingsSchema.default({
    shopName: 'TOKO SAKALA',
    ownerEmail: 'adizseptian@gmail.com',
    currency: 'IDR',
    theme: 'light',
    aiAssistantEnabled: false,
  }),
});

/**
 * Dokumen penyimpanan utuh berversi dengan SHA-256 checksum
 */
export const TokoSakalaDocumentSchema = z.object({
  app: z.literal('toko-sakala'),
  schemaVersion: z.literal(1),
  dataVersion: z.number().int().nonnegative(),
  updatedAt: z.string().datetime({ offset: true }),
  checksum: z.string().length(64), // SHA-256 hex string 64 karakter
  payload: TokoSakalaPayloadSchema,
});

export type TokoSakalaPayload = z.infer<typeof TokoSakalaPayloadSchema>;
export type TokoSakalaDocument = z.infer<typeof TokoSakalaDocumentSchema>;
export type StorageProduct = z.infer<typeof StorageProductSchema>;
export type StockMovementRecord = z.infer<typeof StockMovementSchema>;
export type PurchaseRecord = z.infer<typeof PurchaseRecordSchema>;
export type ExpenseRecord = z.infer<typeof ExpenseRecordSchema>;
export type DepositRecord = z.infer<typeof DepositRecordSchema>;
export type OwnerWithdrawalRecord = z.infer<typeof OwnerWithdrawalRecordSchema>;
export type OtherIncomeRecord = z.infer<typeof OtherIncomeRecordSchema>;
export type ClosedPeriodRecord = z.infer<typeof ClosedPeriodSchema>;
export type DeletionLogEntry = z.infer<typeof DeletionLogEntrySchema>;
export type PeriodAuditEntry = z.infer<typeof PeriodAuditEntrySchema>;

/**
 * Migrasi data lama dari STORE | PERSONAL ke LACI | SETORAN | PRIBADI
 */
export function migrateLegacyPayload(raw: unknown): TokoSakalaPayload {
  if (!raw || typeof raw !== 'object') {
    return {
      products: [],
      stockMovements: [],
      purchaseRecords: [],
      salesRecords: [],
      expenses: [],
      deposits: [],
      ownerWithdrawals: [],
      otherIncomes: [],
      closedPeriods: [],
      corrections: [],
      deletionLogs: [],
      periodAuditLogs: [],
      settings: {
        shopName: 'TOKO SAKALA',
        ownerEmail: 'adizseptian@gmail.com',
        currency: 'IDR',
        theme: 'light',
        aiAssistantEnabled: false,
      },
    };
  }

  const rawObj = raw as Record<string, unknown>;
  const rawPurchases = Array.isArray(rawObj.purchaseRecords) ? rawObj.purchaseRecords : [];
  const purchases = rawPurchases.map((item) => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    let sourceMoney = typeof p.sourceMoney === 'string' ? p.sourceMoney : '';
    if (sourceMoney === 'STORE') sourceMoney = 'SETORAN';
    else if (sourceMoney === 'PERSONAL') sourceMoney = 'PRIBADI';
    else if (!sourceMoney) sourceMoney = 'SETORAN';
    return { ...p, sourceMoney } as PurchaseRecord;
  });

  const rawExpenses = Array.isArray(rawObj.expenses) ? rawObj.expenses : [];
  const expenses = rawExpenses.map((item) => {
    const e = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    let sourceMoney = typeof e.sourceMoney === 'string' ? e.sourceMoney : '';
    if (sourceMoney === 'STORE') sourceMoney = 'LACI';
    else if (sourceMoney === 'PERSONAL') sourceMoney = 'PRIBADI';
    else if (!sourceMoney) sourceMoney = 'LACI';
    return { ...e, sourceMoney } as ExpenseRecord;
  });

  const ownerWithdrawals = Array.isArray(rawObj.ownerWithdrawals)
    ? (rawObj.ownerWithdrawals as OwnerWithdrawalRecord[])
    : [];
  const otherIncomes = Array.isArray(rawObj.otherIncomes)
    ? (rawObj.otherIncomes as OtherIncomeRecord[])
    : [];

  const parsedSettings = AppSettingsSchema.safeParse(rawObj.settings);
  const settings: TokoSakalaPayload['settings'] = parsedSettings.success
    ? parsedSettings.data
    : {
        shopName: 'TOKO SAKALA',
        ownerEmail: 'adizseptian@gmail.com',
        currency: 'IDR',
        theme: 'light',
        aiAssistantEnabled: false,
      };

  return {
    ...(rawObj as Partial<TokoSakalaPayload>),
    purchaseRecords: purchases,
    expenses,
    ownerWithdrawals,
    otherIncomes,
    products: (Array.isArray(rawObj.products) ? rawObj.products : []) as StorageProduct[],
    stockMovements: (Array.isArray(rawObj.stockMovements) ? rawObj.stockMovements : []) as StockMovementRecord[],
    salesRecords: (Array.isArray(rawObj.salesRecords) ? rawObj.salesRecords : []) as TokoSakalaPayload['salesRecords'],
    deposits: (Array.isArray(rawObj.deposits) ? rawObj.deposits : []) as DepositRecord[],
    closedPeriods: (Array.isArray(rawObj.closedPeriods) ? rawObj.closedPeriods : []) as TokoSakalaPayload['closedPeriods'],
    corrections: (Array.isArray(rawObj.corrections) ? rawObj.corrections : []) as TokoSakalaPayload['corrections'],
    deletionLogs: (Array.isArray(rawObj.deletionLogs) ? rawObj.deletionLogs : []) as DeletionLogEntry[],
    periodAuditLogs: (Array.isArray(rawObj.periodAuditLogs) ? rawObj.periodAuditLogs : []) as PeriodAuditEntry[],
    settings,
  };
}

/**
 * Metadata Cadangan (Backup)
 */
export interface BackupMetadata {
  id: string; // Google Drive file ID atau local identifier
  fileName: string; // e.g. backup-2026-10-28-175642.json
  createdAt: string;
  dataVersion: number;
  schemaVersion: number;
  checksum: string;
  byteSize: number;
  label?: string;
}

/**
 * Status Adapter Penyimpanan
 */
export type StorageBackendType = 'google_drive' | 'in_memory' | 'offline_local' | 'indexeddb';

export interface StorageStatus {
  backend: StorageBackendType;
  isConnected: boolean;
  userEmail: string | null;
  lastSyncedAt: string | null;
  dataVersion: number;
  isDirty: boolean;
  checksumStatus: 'VALID' | 'CORRUPT' | 'UNCHECKED';
  errorMessage?: string | null;
}

export interface SaveResult {
  success: boolean;
  dataVersion: number;
  updatedAt: string;
  checksum: string;
  error?: string;
}

export interface RestoreResult {
  success: boolean;
  restoredVersion: number;
  backupId: string;
  preRestoreSnapshotId?: string;
  error?: string;
}
