import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import {
  calculatePeriodSummary,
  runStoreFinancialEngine,
  type CatalogProduct,
  type DateRangePeriodSummary,
  type StoreFinancialSummary,
} from '@/engine/v1/engineBridge';
import {
  ClosedPeriodSchema,
  DepositRecordSchema,
  ExpenseRecordSchema,
  OtherIncomeRecordSchema,
  OwnerWithdrawalRecordSchema,
  PurchaseRecordSchema,
  SalesRecordSchema,
  StockMovementSchema,
  StorageProductSchema,
  type ClosedPeriodRecord,
  type DeletionCategory,
  type DeletionLogEntry,
  type DeletionTargetType,
  type PeriodAuditEntry,
  type TokoSakalaPayload,
} from '@/storage/types';

export interface PeriodRangeValidation {
  valid: boolean;
  rangeValid: boolean;
  periodComplete: boolean;
  overlap: boolean;
  overlappingPeriod: ClosedPeriodRecord | null;
  errorMessage: string | null;
}

export interface ClosedPeriodPreview {
  startIso: string;
  endIso: string;
  summary: DateRangePeriodSummary;
  endEngine: StoreFinancialSummary;
  openingCashBalance: number;
  finalCashBalance: number;
  carryoverStockUnits: number;
  carryoverRetailValue: number;
  varianceStatus: 'SHORTAGE' | 'SURPLUS' | 'SETTLED';
  varianceAmount: number;
  deletionsInRange: DeletionLogEntry[];
  auditEntriesInRange: PeriodAuditEntry[];
  snapshot: ClosedPeriodRecord;
}

export interface LatestClosedDepositNotice {
  period: ClosedPeriodRecord;
  varianceStatus: 'SHORTAGE' | 'SURPLUS' | 'SETTLED';
  varianceAmount: number;
  varianceNote: string | null;
  expectedDeposit: number;
  totalDeposits: number;
  periodLabel: string;
}

export type PostCloseMutationResult =
  | {
      ok: true;
      nextPayload: TokoSakalaPayload;
      entry: DeletionLogEntry;
      auditEntry: PeriodAuditEntry;
      autoRestoredProduct?: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export const DELETION_CATEGORY_LABELS: Record<DeletionCategory, string> = {
  belanja_barang: 'Belanja Barang',
  restok: 'Restok Barang',
  barang_terjual: 'Barang Terjual',
  operasional: 'Operasional',
  barang_rusak: 'Barang Rusak',
  pemasukan: 'Pemasukan Lain',
  setoran: 'Setoran Mitra',
  prive: 'Prive Pemilik',
  produk: 'Master Produk',
  cek_stok: 'Cek Sisa Stok',
};

export function formatDateTimeLocalInput(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function parseDateTimeLocalInput(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Support both YYYY-MM-DD and YYYY-MM-DDTHH:mm[:ss] in local timezone
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = new Date(dateOnly ? `${trimmed}T00:00:00` : trimmed);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function getLatestClosedPeriod(closedPeriods: readonly ClosedPeriodRecord[]): ClosedPeriodRecord | null {
  if (!closedPeriods || closedPeriods.length === 0) return null;
  return [...closedPeriods].sort((a, b) => Date.parse(b.periodEnd) - Date.parse(a.periodEnd))[0] ?? null;
}

function findEarliestTransactionMs(payload: TokoSakalaPayload): number | null {
  let minMs = Infinity;
  const check = (iso?: string | null) => {
    if (!iso) return;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms < minMs) minMs = ms;
  };
  for (const p of payload.purchaseRecords || []) check(p.occurredAt);
  for (const m of payload.stockMovements || []) check(m.occurredAt);
  for (const s of payload.salesRecords || []) check(s.occurredAt);
  for (const e of payload.expenses || []) check(e.occurredAt);
  for (const i of payload.otherIncomes || []) check(i.occurredAt);
  for (const d of payload.deposits || []) check(d.occurredAt);
  for (const w of payload.ownerWithdrawals || []) check(w.occurredAt);
  return Number.isFinite(minMs) ? minMs : null;
}

/**
 * Menghasilkan rentang default untuk Penutupan Periode Bebas.
 * Jika sudah ada periode ditutup sebelumnya, `start_at` otomatis disambung
 * tepat setelah `periodEnd` periode terakhir agar tidak bertumpang-tindih.
 */
export function suggestNextPeriodRange(
  payload: TokoSakalaPayload,
  nowDate: Date = new Date()
): { startLocal: string; endLocal: string; chainedFromClosedPeriod: ClosedPeriodRecord | null } {
  const flooredNowMs = Math.floor(nowDate.getTime() / 60_000) * 60_000;
  const latestClosed = getLatestClosedPeriod(payload.closedPeriods || []);

  if (latestClosed) {
    const prevEndMs = Date.parse(latestClosed.periodEnd);
    // Advance strictly past prevEnd at minute precision so periodStart > prev.periodEnd
    const nextStartMs = (Math.floor(prevEndMs / 60_000) + 1) * 60_000;
    const startDate = new Date(nextStartMs);
    const endDate = new Date(Math.max(flooredNowMs, nextStartMs));
    return {
      startLocal: formatDateTimeLocalInput(startDate),
      endLocal: formatDateTimeLocalInput(endDate),
      chainedFromClosedPeriod: latestClosed,
    };
  }

  const earliestMs = findEarliestTransactionMs(payload);
  let startDate: Date;
  if (earliestMs !== null) {
    startDate = new Date(Math.floor(earliestMs / 60_000) * 60_000);
  } else {
    startDate = new Date(nowDate);
    startDate.setHours(0, 0, 0, 0);
  }
  const endDate = new Date(Math.max(flooredNowMs, startDate.getTime()));
  return {
    startLocal: formatDateTimeLocalInput(startDate),
    endLocal: formatDateTimeLocalInput(endDate),
    chainedFromClosedPeriod: null,
  };
}

export function validatePeriodCloseRange(
  closedPeriods: readonly ClosedPeriodRecord[],
  startIso: string,
  endIso: string,
  nowMs: number = Date.now()
): PeriodRangeValidation {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  const rangeValid = Number.isFinite(startMs) && Number.isFinite(endMs) && startMs < endMs;
  const periodComplete = rangeValid && endMs <= nowMs;

  const overlappingPeriod = rangeValid
    ? (closedPeriods || []).find((period) => {
        const a = Date.parse(period.periodStart);
        const b = Date.parse(period.periodEnd);
        return startMs <= b && endMs >= a;
      }) ?? null
    : null;
  const overlap = Boolean(overlappingPeriod);

  let errorMessage: string | null = null;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    errorMessage = 'Isi waktu mulai dan akhir periode terlebih dahulu.';
  } else if (startMs >= endMs) {
    errorMessage = 'Waktu akhir periode harus lebih akhir daripada waktu mulai.';
  } else if (!periodComplete) {
    errorMessage = 'Periode hanya dapat ditutup setelah waktu akhirnya tercapai (tidak di masa depan).';
  } else if (overlap && overlappingPeriod) {
    const aStr = new Date(overlappingPeriod.periodStart).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    const bStr = new Date(overlappingPeriod.periodEnd).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    errorMessage = `Rentang waktu bertumpang-tindih dengan periode terkunci (${aStr} – ${bStr}).`;
  }

  return {
    valid: rangeValid && periodComplete && !overlap,
    rangeValid,
    periodComplete,
    overlap,
    overlappingPeriod,
    errorMessage,
  };
}

export function isTimestampInRange(iso: string | null | undefined, startIso: string, endIso: string): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(t) || !Number.isFinite(start) || !Number.isFinite(end)) return false;
  return t >= start && t <= end;
}

export function computeClosedPeriodPreview(params: {
  payload: TokoSakalaPayload;
  catalog: CatalogProduct[];
  startIso: string;
  endIso: string;
  label?: string;
  notes?: string;
  varianceNote?: string;
  closedAtIso?: string;
  periodId?: string;
}): ClosedPeriodPreview {
  const { payload, catalog, startIso, endIso } = params;
  const summary = calculatePeriodSummary(payload, catalog, startIso, endIso);
  const endEngine = runStoreFinancialEngine(payload, catalog, endIso);

  const startMs = Date.parse(startIso);
  const preStartIso = new Date(Math.max(0, startMs - 1)).toISOString();
  const hasBeforeStart = [
    ...(payload.purchaseRecords || []),
    ...(payload.stockMovements || []),
    ...(payload.expenses || []),
    ...(payload.otherIncomes || []),
    ...(payload.deposits || []),
  ].some((row) => Date.parse(row.occurredAt) < startMs);

  const openingCashBalance = hasBeforeStart
    ? (() => {
        const preEngine = runStoreFinancialEngine(payload, catalog, preStartIso);
        return preEngine.engineOutput.totals.storeCashAfterDeposits.min - preEngine.discountTotal.max;
      })()
    : 0;

  const finalCashBalance = endEngine.engineOutput.totals.storeCashAfterDeposits.min - endEngine.discountTotal.max;
  const carryoverStockUnits = endEngine.totalAvailableUnits;
  const carryoverRetailValue = endEngine.totalRetailInventoryValue;

  const varianceStatus: 'SHORTAGE' | 'SURPLUS' | 'SETTLED' =
    summary.depositDiscrepancy < 0
      ? 'SHORTAGE'
      : summary.depositDiscrepancy > 0
      ? 'SURPLUS'
      : 'SETTLED';
  const varianceAmount = Math.abs(summary.depositDiscrepancy);

  const endMs = Date.parse(endIso);
  const deletionsInRange = (payload.deletionLogs || []).filter((log) => {
    const delMs = Date.parse(log.deletedAt);
    const origMs = log.originalOccurredAt ? Date.parse(log.originalOccurredAt) : NaN;
    const deletedInWindow = Number.isFinite(delMs) && delMs >= startMs && delMs <= endMs;
    const origInWindow = Number.isFinite(origMs) && origMs >= startMs && origMs <= endMs;
    return deletedInWindow || origInWindow || log.closedPeriodId === params.periodId;
  });

  const auditEntriesInRange = (payload.periodAuditLogs || []).filter((entry) => {
    const t = Date.parse(entry.occurredAt);
    return Number.isFinite(t) && t >= startMs && t <= endMs;
  });

  const rawClosedAtMs = params.closedAtIso ? Date.parse(params.closedAtIso) : Date.now();
  const safeClosedAt = new Date(Math.max(rawClosedAtMs, endMs)).toISOString();

  const snapshot: ClosedPeriodRecord = ClosedPeriodSchema.parse({
    id: params.periodId || `close-${crypto.randomUUID()}`,
    periodStart: startIso,
    periodEnd: endIso,
    closedAt: safeClosedAt,
    ...(params.label?.trim() ? { label: params.label.trim() } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    totalSales: summary.grossSales.min,
    totalExpenses: summary.expensesTotal,
    totalDeposits: summary.depositsTotal,
    discountTotal: summary.discountTotal.max,
    salesAfterDiscount: summary.untungKotor.min,
    otherIncomeTotal: summary.otherIncomeTotal,
    expensesLaciTotal: summary.expensesLaciTotal,
    expectedDeposit: summary.expectedDeposit,
    depositDiscrepancy: summary.depositDiscrepancy,
    varianceStatus,
    varianceAmount,
    ...(params.varianceNote?.trim() ? { varianceNote: params.varianceNote.trim() } : {}),
    openingCashBalance,
    carryoverStockUnits,
    carryoverRetailValue,
    certainty: endEngine.certainty,
    finalCashBalance,
    isLocked: true as const,
  });

  return {
    startIso,
    endIso,
    summary,
    endEngine,
    openingCashBalance,
    finalCashBalance,
    carryoverStockUnits,
    carryoverRetailValue,
    varianceStatus,
    varianceAmount,
    deletionsInRange,
    auditEntriesInRange,
    snapshot,
  };
}

export function assertTransactionDateAllowed(
  closedPeriods: readonly ClosedPeriodRecord[] | undefined,
  occurredAtIso: string,
  actionLabel = 'Transaksi'
): { ok: true } | { ok: false; closedPeriod: ClosedPeriodRecord; message: string } {
  const locked = findClosedPeriodForDate([...(closedPeriods || [])], occurredAtIso);
  if (!locked) return { ok: true };
  const rangeLabel = `${new Date(locked.periodStart).toLocaleDateString('id-ID')} – ${new Date(locked.periodEnd).toLocaleDateString('id-ID')}`;
  const periodTitle = locked.label ? `"${locked.label}" (${rangeLabel})` : rangeLabel;
  return {
    ok: false,
    closedPeriod: locked,
    message: `${actionLabel} masuk dalam periode terkunci ${periodTitle}. Pilih tanggal periode berjalan atau gunakan Koreksi Catatan di menu Laporan.`,
  };
}

export function getAvailableStockProducts<T extends { id: string; active?: boolean }>(
  catalog: readonly T[],
  stockByProduct: ReadonlyMap<string, { availableUnits: number }>,
  options: { showOutOfStock: boolean }
): T[] {
  return catalog.filter((item) => {
    if (item.active === false) return false;
    if (options.showOutOfStock) return true;
    const avail = stockByProduct.get(item.id)?.availableUnits ?? 0;
    return avail > 0;
  });
}

export function getLatestClosedPeriodDepositNotice(
  payload: TokoSakalaPayload
): LatestClosedDepositNotice | null {
  const latest = getLatestClosedPeriod(payload.closedPeriods || []);
  if (!latest) return null;
  const discrepancy = latest.depositDiscrepancy ?? (latest.totalDeposits - (latest.expectedDeposit ?? latest.totalDeposits));
  const varianceStatus: 'SHORTAGE' | 'SURPLUS' | 'SETTLED' =
    latest.varianceStatus ??
    (discrepancy < 0 ? 'SHORTAGE' : discrepancy > 0 ? 'SURPLUS' : 'SETTLED');
  const varianceAmount = latest.varianceAmount ?? Math.abs(discrepancy);
  const startLabel = new Date(latest.periodStart).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  const endLabel = new Date(latest.periodEnd).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  return {
    period: latest,
    varianceStatus,
    varianceAmount,
    varianceNote: latest.varianceNote ?? null,
    expectedDeposit: latest.expectedDeposit ?? latest.totalDeposits,
    totalDeposits: latest.totalDeposits,
    periodLabel: latest.label || `${startLabel} – ${endLabel}`,
  };
}

function getCollectionKeyForTargetType(targetType: DeletionTargetType): keyof Pick<
  TokoSakalaPayload,
  'products' | 'stockMovements' | 'purchaseRecords' | 'salesRecords' | 'expenses' | 'deposits' | 'ownerWithdrawals' | 'otherIncomes'
> {
  switch (targetType) {
    case 'product':
      return 'products';
    case 'stockMovement':
      return 'stockMovements';
    case 'purchase':
      return 'purchaseRecords';
    case 'sale':
      return 'salesRecords';
    case 'expense':
      return 'expenses';
    case 'deposit':
      return 'deposits';
    case 'ownerWithdrawal':
      return 'ownerWithdrawals';
    case 'otherIncome':
      return 'otherIncomes';
  }
}

function parseSnapshotRecord(targetType: DeletionTargetType, snapshotJson: string): Record<string, unknown> {
  const raw = JSON.parse(snapshotJson) as unknown;
  switch (targetType) {
    case 'product':
      return StorageProductSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'stockMovement':
      return StockMovementSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'purchase':
      return PurchaseRecordSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'sale':
      return SalesRecordSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'expense':
      return ExpenseRecordSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'deposit':
      return DepositRecordSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'ownerWithdrawal':
      return OwnerWithdrawalRecordSchema.parse(raw) as unknown as Record<string, unknown>;
    case 'otherIncome':
      return OtherIncomeRecordSchema.parse(raw) as unknown as Record<string, unknown>;
  }
}

function extractSnapshotMeta(entry: DeletionLogEntry): {
  productId: string | null;
  productName: string | null;
  soldUnits: number | null;
} {
  try {
    const parsed = JSON.parse(entry.entrySnapshotJson) as Record<string, unknown>;
    const productId =
      entry.targetType === 'product'
        ? entry.targetId
        : typeof parsed.productId === 'string'
        ? parsed.productId
        : null;
    const productName =
      entry.targetType === 'product' && typeof parsed.name === 'string' ? parsed.name : null;
    const soldUnits =
      entry.targetType === 'sale' && typeof parsed.soldUnits === 'number' ? parsed.soldUnits : null;
    return { productId, productName, soldUnits };
  } catch {
    return { productId: null, productName: null, soldUnits: null };
  }
}

function cleanProductTitle(rawLabel: string): string {
  return rawLabel
    .replace(/^(Penjualan|Produk|Belanja|Cek Sisa|Stok Masuk|Barang Rusak)\s+/i, '')
    .trim();
}

export type DeletionGroupTypeFilter =
  | 'semua'
  | 'barang_terjual'
  | 'belanja_barang'
  | 'cek_stok'
  | 'operasional'
  | 'lainnya';

export type DeletionGroupDatePreset = 'semua' | 'hari_ini' | '7_hari' | '30_hari' | 'kustom';

export interface DeletionHistoryFilter {
  typeFilter?: DeletionGroupTypeFilter;
  statusFilter?: 'semua' | 'DELETED' | 'RESTORED';
  datePreset?: DeletionGroupDatePreset;
  startDateKey?: string;
  endDateKey?: string;
  searchQuery?: string;
  nowMs?: number;
}

export interface ConsolidatedDeletionGroup {
  groupId: string;
  entries: DeletionLogEntry[];
  deletionIds: string[];
  deletedEntryIds: string[];
  restoredEntryIds: string[];
  primaryCategory: DeletionCategory;
  primaryCategoryLabel: string;
  typeBucket: Exclude<DeletionGroupTypeFilter, 'semua'>;
  title: string;
  subtitle: string | null;
  amount: number | null;
  quantity: number | null;
  deletedAt: string;
  restoredAt: string | null;
  originalOccurredAt: string | null;
  reason: string;
  closedPeriodId: string | null;
  status: 'DELETED' | 'RESTORED' | 'PARTIAL';
}

const DELETION_CLUSTER_WINDOW_MS = 10_000;

function mapCategoryToTypeBucket(category: DeletionCategory): Exclude<DeletionGroupTypeFilter, 'semua'> {
  if (category === 'barang_terjual') return 'barang_terjual';
  if (category === 'belanja_barang' || category === 'restok') return 'belanja_barang';
  if (category === 'cek_stok') return 'cek_stok';
  if (category === 'operasional' || category === 'pemasukan' || category === 'setoran' || category === 'prive') {
    return 'operasional';
  }
  return 'lainnya';
}

/**
 * Menggabungkan entri penghapusan yang saling berkaitan (misal produk + cek stok + penjualan
 * dari satu barang/aksi yang sama) menjadi satu kartu utuh berorientasi hasil bisnis tertinggi
 * (prioritas tampilan "Terjual" bila ada penjualan, lalu "Belanja", lalu cek stok/master produk).
 */
export function buildConsolidatedDeletionGroups(payload: TokoSakalaPayload): ConsolidatedDeletionGroup[] {
  const logs = [...(payload.deletionLogs || [])].sort(
    (a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt)
  );
  if (logs.length === 0) return [];

  const prodNameById = new Map<string, string>();
  for (const p of payload.products || []) {
    prodNameById.set(p.id, p.name);
  }
  const metaById = new Map<string, ReturnType<typeof extractSnapshotMeta>>();
  for (const log of logs) {
    const meta = extractSnapshotMeta(log);
    metaById.set(log.id, meta);
    if (meta.productId && meta.productName) {
      prodNameById.set(meta.productId, meta.productName);
    }
  }

  // Union-Find clustering across related records
  const parent = logs.map((_, idx) => idx);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < logs.length; i++) {
    const logA = logs[i];
    const metaA = metaById.get(logA.id)!;
    if (!metaA.productId) continue;
    const delMsA = Date.parse(logA.deletedAt);

    for (let j = i + 1; j < logs.length; j++) {
      const logB = logs[j];
      const metaB = metaById.get(logB.id)!;
      if (metaB.productId !== metaA.productId) continue;

      const delMsB = Date.parse(logB.deletedAt);
      const sameDeleteBatch =
        Number.isFinite(delMsA) &&
        Number.isFinite(delMsB) &&
        Math.abs(delMsA - delMsB) <= DELETION_CLUSTER_WINDOW_MS;

      const sameOriginalMoment =
        Boolean(logA.originalOccurredAt && logB.originalOccurredAt) &&
        logA.originalOccurredAt === logB.originalOccurredAt &&
        ((logA.targetType === 'sale' && logB.targetType === 'stockMovement') ||
          (logB.targetType === 'sale' && logA.targetType === 'stockMovement') ||
          (logA.targetType === 'purchase' && logB.targetType === 'stockMovement') ||
          (logB.targetType === 'purchase' && logA.targetType === 'stockMovement'));

      if (sameDeleteBatch || sameOriginalMoment) {
        unite(i, j);
      }
    }
  }

  const buckets = new Map<number, DeletionLogEntry[]>();
  logs.forEach((log, idx) => {
    const root = find(idx);
    const list = buckets.get(root);
    if (list) list.push(log);
    else buckets.set(root, [log]);
  });

  const groups: ConsolidatedDeletionGroup[] = [];
  for (const entries of buckets.values()) {
    const ordered = [...entries].sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
    const saleEntries = ordered.filter((e) => e.category === 'barang_terjual' || e.targetType === 'sale');
    const purchaseEntries = ordered.filter((e) => e.category === 'belanja_barang' || e.targetType === 'purchase');
    const stockCheckEntries = ordered.filter((e) => e.category === 'cek_stok');
    const firstProductId = ordered.map((e) => metaById.get(e.id)?.productId).find(Boolean) ?? null;
    const resolvedProdName =
      (firstProductId ? prodNameById.get(firstProductId) : null) ||
      cleanProductTitle(saleEntries[0]?.label || purchaseEntries[0]?.label || ordered[0].label);

    let primaryCategory: DeletionCategory = ordered[0].category;
    let primaryCategoryLabel = DELETION_CATEGORY_LABELS[primaryCategory];
    let title = ordered[0].label;
    let amount: number | null = ordered[0].amount ?? null;
    let quantity: number | null = ordered[0].quantity ?? null;
    let primaryReason = ordered[0].reason || 'Dihapus dari riwayat aktif';
    let originalOccurredAt: string | null = ordered[0].originalOccurredAt ?? null;

    if (saleEntries.length > 0) {
      primaryCategory = 'barang_terjual';
      primaryCategoryLabel = 'Terjual';
      title = resolvedProdName ? `Terjual ${resolvedProdName}` : saleEntries[0].label;
      amount = saleEntries.reduce((sum, e) => sum + (e.amount ?? 0), 0);
      const totalSoldQty = saleEntries.reduce((sum, e) => {
        const meta = metaById.get(e.id);
        return sum + (e.quantity ?? meta?.soldUnits ?? 0);
      }, 0);
      quantity = totalSoldQty > 0 ? totalSoldQty : saleEntries[0].quantity ?? null;
      primaryReason = saleEntries[0].reason || primaryReason;
      originalOccurredAt = saleEntries[0].originalOccurredAt ?? originalOccurredAt;
    } else if (purchaseEntries.length > 0) {
      primaryCategory = 'belanja_barang';
      primaryCategoryLabel = 'Belanja Barang';
      title = resolvedProdName ? `Belanja ${resolvedProdName}` : purchaseEntries[0].label;
      amount = purchaseEntries.reduce((sum, e) => sum + (e.amount ?? 0), 0);
      const restokQty = ordered
        .filter((e) => e.category === 'restok')
        .reduce((sum, e) => sum + (e.quantity ?? 0), 0);
      quantity = restokQty > 0 ? restokQty : purchaseEntries.reduce((sum, e) => sum + (e.quantity ?? 0), 0) || null;
      primaryReason = purchaseEntries[0].reason || primaryReason;
      originalOccurredAt = purchaseEntries[0].originalOccurredAt ?? originalOccurredAt;
    } else if (ordered.length > 1 && stockCheckEntries.length > 0) {
      primaryCategory = 'cek_stok';
      primaryCategoryLabel = 'Cek Sisa Stok';
      title = resolvedProdName ? `Stok & Produk ${resolvedProdName}` : ordered[0].label;
      quantity = stockCheckEntries[0].quantity ?? null;
      amount = null;
    }

    const deletedEntryIds = ordered.filter((e) => e.status === 'DELETED').map((e) => e.id);
    const restoredEntryIds = ordered.filter((e) => e.status === 'RESTORED').map((e) => e.id);
    const status: ConsolidatedDeletionGroup['status'] =
      deletedEntryIds.length === ordered.length
        ? 'DELETED'
        : restoredEntryIds.length === ordered.length
        ? 'RESTORED'
        : 'PARTIAL';

    const latestRestoredAt = ordered
      .map((e) => e.restoredAt)
      .filter((v): v is string => Boolean(v))
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

    const partCounts: string[] = [];
    if (saleEntries.length > 0) partCounts.push(`${saleEntries.length} penjualan`);
    if (purchaseEntries.length > 0) partCounts.push(`${purchaseEntries.length} belanja`);
    if (stockCheckEntries.length > 0) partCounts.push(`${stockCheckEntries.length} cek stok`);
    if (ordered.some((e) => e.targetType === 'product')) partCounts.push('master produk');
    const restCount = ordered.length - saleEntries.length - purchaseEntries.length - stockCheckEntries.length - (ordered.some((e) => e.targetType === 'product') ? 1 : 0);
    if (restCount > 0) partCounts.push(`${restCount} lainnya`);

    const subtitle =
      ordered.length > 1
        ? `Gabungan ${ordered.length} catatan (${partCounts.join(' · ')})`
        : null;

    const closedPeriodId = ordered.find((e) => e.closedPeriodId)?.closedPeriodId ?? null;

    groups.push({
      groupId: ordered[0].id,
      entries: ordered,
      deletionIds: ordered.map((e) => e.id),
      deletedEntryIds,
      restoredEntryIds,
      primaryCategory,
      primaryCategoryLabel,
      typeBucket: mapCategoryToTypeBucket(primaryCategory),
      title,
      subtitle,
      amount,
      quantity,
      deletedAt: ordered[0].deletedAt,
      restoredAt: latestRestoredAt,
      originalOccurredAt,
      reason: primaryReason,
      closedPeriodId,
      status,
    });
  }

  return groups.sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
}

function localDayStartMs(dateKey: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const parsed = new Date(`${dateKey}T00:00:00`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function localDayEndMs(dateKey: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const parsed = new Date(`${dateKey}T23:59:59.999`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function filterConsolidatedDeletionGroups(
  groups: readonly ConsolidatedDeletionGroup[],
  filter: DeletionHistoryFilter
): ConsolidatedDeletionGroup[] {
  const typeFilter = filter.typeFilter ?? 'semua';
  const statusFilter = filter.statusFilter ?? 'semua';
  const datePreset = filter.datePreset ?? 'semua';
  const query = (filter.searchQuery ?? '').trim().toLowerCase();
  const nowMs = filter.nowMs ?? Date.now();

  let minMs: number | null = null;
  let maxMs: number | null = null;

  if (datePreset === 'hari_ini') {
    const d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    minMs = d.getTime();
    maxMs = nowMs + 60_000;
  } else if (datePreset === '7_hari') {
    minMs = nowMs - 7 * 86_400_000;
    maxMs = nowMs + 60_000;
  } else if (datePreset === '30_hari') {
    minMs = nowMs - 30 * 86_400_000;
    maxMs = nowMs + 60_000;
  } else if (datePreset === 'kustom') {
    if (filter.startDateKey) minMs = localDayStartMs(filter.startDateKey);
    if (filter.endDateKey) maxMs = localDayEndMs(filter.endDateKey);
  }

  return groups.filter((group) => {
    if (typeFilter !== 'semua' && group.typeBucket !== typeFilter) return false;

    if (statusFilter === 'DELETED' && group.status === 'RESTORED') return false;
    if (statusFilter === 'RESTORED' && group.status !== 'RESTORED') return false;

    if (minMs !== null || maxMs !== null) {
      const deletedMs = Date.parse(group.deletedAt);
      const origMs = group.originalOccurredAt ? Date.parse(group.originalOccurredAt) : NaN;
      const matchTimestamp = (ms: number) => {
        if (!Number.isFinite(ms)) return false;
        if (minMs !== null && ms < minMs) return false;
        if (maxMs !== null && ms > maxMs) return false;
        return true;
      };
      if (!matchTimestamp(deletedMs) && !matchTimestamp(origMs)) return false;
    }

    if (query) {
      const haystack = [
        group.title,
        group.primaryCategoryLabel,
        group.reason,
        group.subtitle ?? '',
        ...group.entries.map((e) => `${e.label} ${e.reason ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export type BatchPostCloseMutationResult =
  | {
      ok: true;
      nextPayload: TokoSakalaPayload;
      processedCount: number;
      entries: DeletionLogEntry[];
      auditEntries: PeriodAuditEntry[];
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Memulihkan secara manual HANYA catatan penghapusan yang dipilih eksplisit oleh user.
 * Nol keputusan otomatis: sistem tidak pernah memulihkan catatan tambahan di luar daftar pilihan.
 */
export function executeManualRestoreDeletions(
  payload: TokoSakalaPayload,
  deletionIds: readonly string[],
  reasonInput?: string,
  nowIsoInput?: string
): BatchPostCloseMutationResult {
  const uniqueIds = [...new Set(deletionIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Pilih minimal satu catatan terhapus untuk dipulihkan.' };
  }

  const logs = payload.deletionLogs || [];
  const logById = new Map(logs.map((entry) => [entry.id, entry]));
  const targets: DeletionLogEntry[] = [];

  for (const id of uniqueIds) {
    const found = logById.get(id);
    if (!found) continue;
    if (found.status === 'DELETED') {
      targets.push(found);
    }
  }

  if (targets.length === 0) {
    return { ok: false, error: 'Catatan yang dipilih sudah dalam keadaan dipulihkan.' };
  }

  const nowIso = nowIsoInput || new Date().toISOString();
  const reason = reasonInput?.trim() || 'Dipulihkan manual oleh pemilik';

  const collections: Record<
    ReturnType<typeof getCollectionKeyForTargetType>,
    Array<{ id: string }>
  > = {
    products: [...(payload.products || [])],
    stockMovements: [...(payload.stockMovements || [])],
    purchaseRecords: [...(payload.purchaseRecords || [])],
    salesRecords: [...(payload.salesRecords || [])],
    expenses: [...(payload.expenses || [])],
    deposits: [...(payload.deposits || [])],
    ownerWithdrawals: [...(payload.ownerWithdrawals || [])],
    otherIncomes: [...(payload.otherIncomes || [])],
  };

  const updatedEntryById = new Map<string, DeletionLogEntry>();
  const auditEntries: PeriodAuditEntry[] = [];

  for (const targetLog of targets) {
    let restoredRecord: Record<string, unknown>;
    try {
      restoredRecord = parseSnapshotRecord(targetLog.targetType, targetLog.entrySnapshotJson);
    } catch {
      return { ok: false, error: `Data asli "${targetLog.label}" tidak dapat dibaca utuh.` };
    }

    if (targetLog.targetType === 'product') {
      restoredRecord = { ...restoredRecord, active: true };
    }

    const colKey = getCollectionKeyForTargetType(targetLog.targetType);
    collections[colKey] = [
      restoredRecord as { id: string },
      ...collections[colKey].filter((item) => item.id !== targetLog.targetId),
    ];

    const closedPeriod = targetLog.originalOccurredAt
      ? findClosedPeriodForDate(payload.closedPeriods || [], targetLog.originalOccurredAt)
      : null;
    const closedPeriodId = targetLog.closedPeriodId ?? closedPeriod?.id ?? null;

    const updatedEntry: DeletionLogEntry = {
      ...targetLog,
      status: 'RESTORED',
      restoredAt: nowIso,
      reason,
      closedPeriodId,
    };
    updatedEntryById.set(targetLog.id, updatedEntry);

    auditEntries.push({
      id: `audit-${crypto.randomUUID()}`,
      action: 'UNDO_RESTORE',
      occurredAt: nowIso,
      targetType: targetLog.targetType,
      targetId: targetLog.targetId,
      category: targetLog.category,
      label: targetLog.label,
      quantity: targetLog.quantity ?? null,
      amount: targetLog.amount ?? null,
      reason,
      closedPeriodId,
      sourceEventId: targetLog.sourceEventId,
      supersedesEventId: targetLog.latestEventId ?? null,
    });
  }

  const nextLogs = logs.map((entry) => updatedEntryById.get(entry.id) ?? entry);
  const nextPayload: TokoSakalaPayload = {
    ...payload,
    products: collections.products as TokoSakalaPayload['products'],
    stockMovements: collections.stockMovements as TokoSakalaPayload['stockMovements'],
    purchaseRecords: collections.purchaseRecords as TokoSakalaPayload['purchaseRecords'],
    salesRecords: collections.salesRecords as TokoSakalaPayload['salesRecords'],
    expenses: collections.expenses as TokoSakalaPayload['expenses'],
    deposits: collections.deposits as TokoSakalaPayload['deposits'],
    ownerWithdrawals: collections.ownerWithdrawals as TokoSakalaPayload['ownerWithdrawals'],
    otherIncomes: collections.otherIncomes as TokoSakalaPayload['otherIncomes'],
    deletionLogs: nextLogs,
    periodAuditLogs: [...auditEntries, ...(payload.periodAuditLogs || [])],
  };

  return {
    ok: true,
    nextPayload,
    processedCount: targets.length,
    entries: [...updatedEntryById.values()],
    auditEntries,
  };
}

/**
 * Menghapus ulang (Redo) secara manual HANYA catatan yang dipilih eksplisit oleh user.
 */
export function executeManualRedoDeletions(
  payload: TokoSakalaPayload,
  deletionIds: readonly string[],
  reasonInput?: string,
  nowIsoInput?: string
): BatchPostCloseMutationResult {
  const uniqueIds = [...new Set(deletionIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Pilih minimal satu catatan untuk dihapus kembali (Redo).' };
  }

  const logs = payload.deletionLogs || [];
  const logById = new Map(logs.map((entry) => [entry.id, entry]));
  const targets = uniqueIds
    .map((id) => logById.get(id))
    .filter((entry): entry is DeletionLogEntry => Boolean(entry && entry.status === 'RESTORED'));

  if (targets.length === 0) {
    return { ok: false, error: 'Redo hanya berlaku untuk catatan pilihan yang sedang berstatus dipulihkan.' };
  }

  const nowIso = nowIsoInput || new Date().toISOString();
  const reason = reasonInput?.trim() || 'Dihapus kembali secara manual (Redo)';

  const collections: Record<
    ReturnType<typeof getCollectionKeyForTargetType>,
    Array<{ id: string }>
  > = {
    products: [...(payload.products || [])],
    stockMovements: [...(payload.stockMovements || [])],
    purchaseRecords: [...(payload.purchaseRecords || [])],
    salesRecords: [...(payload.salesRecords || [])],
    expenses: [...(payload.expenses || [])],
    deposits: [...(payload.deposits || [])],
    ownerWithdrawals: [...(payload.ownerWithdrawals || [])],
    otherIncomes: [...(payload.otherIncomes || [])],
  };

  const updatedEntryById = new Map<string, DeletionLogEntry>();
  const auditEntries: PeriodAuditEntry[] = [];

  for (const targetLog of targets) {
    const colKey = getCollectionKeyForTargetType(targetLog.targetType);
    const existingItem = collections[colKey].find((item) => item.id === targetLog.targetId);
    collections[colKey] = collections[colKey].filter((item) => item.id !== targetLog.targetId);

    const closedPeriod = targetLog.originalOccurredAt
      ? findClosedPeriodForDate(payload.closedPeriods || [], targetLog.originalOccurredAt)
      : null;
    const closedPeriodId = targetLog.closedPeriodId ?? closedPeriod?.id ?? null;

    const updatedEntry: DeletionLogEntry = {
      ...targetLog,
      status: 'DELETED',
      deletedAt: nowIso,
      restoredAt: null,
      reason,
      closedPeriodId,
      entrySnapshotJson: existingItem ? JSON.stringify(existingItem) : targetLog.entrySnapshotJson,
    };
    updatedEntryById.set(targetLog.id, updatedEntry);

    auditEntries.push({
      id: `audit-${crypto.randomUUID()}`,
      action: 'REDO_DELETE',
      occurredAt: nowIso,
      targetType: targetLog.targetType,
      targetId: targetLog.targetId,
      category: targetLog.category,
      label: targetLog.label,
      quantity: targetLog.quantity ?? null,
      amount: targetLog.amount ?? null,
      reason,
      closedPeriodId,
      sourceEventId: targetLog.sourceEventId,
      supersedesEventId: targetLog.latestEventId ?? null,
    });
  }

  const nextLogs = logs.map((entry) => updatedEntryById.get(entry.id) ?? entry);
  const nextPayload: TokoSakalaPayload = {
    ...payload,
    products: collections.products as TokoSakalaPayload['products'],
    stockMovements: collections.stockMovements as TokoSakalaPayload['stockMovements'],
    purchaseRecords: collections.purchaseRecords as TokoSakalaPayload['purchaseRecords'],
    salesRecords: collections.salesRecords as TokoSakalaPayload['salesRecords'],
    expenses: collections.expenses as TokoSakalaPayload['expenses'],
    deposits: collections.deposits as TokoSakalaPayload['deposits'],
    ownerWithdrawals: collections.ownerWithdrawals as TokoSakalaPayload['ownerWithdrawals'],
    otherIncomes: collections.otherIncomes as TokoSakalaPayload['otherIncomes'],
    deletionLogs: nextLogs,
    periodAuditLogs: [...auditEntries, ...(payload.periodAuditLogs || [])],
  };

  return {
    ok: true,
    nextPayload,
    processedCount: targets.length,
    entries: [...updatedEntryById.values()],
    auditEntries,
  };
}

/**
 * Memulihkan (Undo) satu catatan penghapusan yang dipilih secara eksplisit
 * tanpa mengubah snapshot periode terkunci (`closedPeriods` tetap immutable).
 */
export function executePostCloseUndoDeletion(
  payload: TokoSakalaPayload,
  deletionId: string,
  reasonInput?: string,
  nowIsoInput?: string
): PostCloseMutationResult {
  const res = executeManualRestoreDeletions(payload, [deletionId], reasonInput, nowIsoInput);
  if (!res.ok) return res;
  return {
    ok: true,
    nextPayload: res.nextPayload,
    entry: res.entries[0],
    auditEntry: res.auditEntries[0],
  };
}

/**
 * Mengulangi penghapusan (Redo) terhadap satu item yang dipulihkan lewat Undo,
 * sambil mencatat audit trail dan mempertahankan snapshot periode terkunci tetap immutable.
 */
export function executePostCloseRedoDeletion(
  payload: TokoSakalaPayload,
  deletionId: string,
  reasonInput?: string,
  nowIsoInput?: string
): PostCloseMutationResult {
  const res = executeManualRedoDeletions(payload, [deletionId], reasonInput, nowIsoInput);
  if (!res.ok) return res;
  return {
    ok: true,
    nextPayload: res.nextPayload,
    entry: res.entries[0],
    auditEntry: res.auditEntries[0],
  };
}

export interface PeriodCloseBlockerItem {
  productId: string;
  name: string;
  availableUnits: number;
  active: boolean;
  hasMovementHistory: boolean;
}

export interface PeriodCloseBlockers {
  readyToLock: boolean;
  uncheckedProducts: PeriodCloseBlockerItem[];
  excessStockProducts: PeriodCloseBlockerItem[];
  hasDiscountReview: boolean;
  hasPriceRange: boolean;
  depositCertainty: 'PASTI' | 'PERLU_DIPERIKSA' | 'BELUM_DIKETAHUI';
  depositReviewReason: string | null;
}

/**
 * Mengidentifikasi penyebab pasti mengapa periode belum berstatus PASTI untuk dikunci,
 * agar UI menampilkan daftar barang spesifik yang perlu dicek—bukan pesan umum tanpa arah.
 */
export function getPeriodCloseBlockers(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  endIso?: string
): PeriodCloseBlockers {
  const endEngine = runStoreFinancialEngine(payload, catalog, endIso);
  const endMs = endIso ? Date.parse(endIso) : Infinity;

  const prodById = new Map(catalog.map((p) => [p.id, p]));
  const movementsUpToEnd = (payload.stockMovements || []).filter((m) => Date.parse(m.occurredAt) <= endMs);
  const purchasesUpToEnd = (payload.purchaseRecords || []).filter((p) => Date.parse(p.occurredAt) <= endMs);

  const uncheckedProducts: PeriodCloseBlockerItem[] = [];
  const excessStockProducts: PeriodCloseBlockerItem[] = [];

  for (const prodResult of endEngine.engineOutput.products) {
    const meta = prodById.get(prodResult.productId);
    const hasHistory =
      movementsUpToEnd.some((m) => m.productId === prodResult.productId) ||
      purchasesUpToEnd.some((p) => p.productId === prodResult.productId);

    const item: PeriodCloseBlockerItem = {
      productId: prodResult.productId,
      name: prodResult.name,
      availableUnits: prodResult.availableUnits,
      active: meta?.active !== false,
      hasMovementHistory: hasHistory,
    };

    if (prodResult.lastObservedUnits === null) {
      uncheckedProducts.push(item);
    } else if (
      prodResult.certainty === 'PERLU_DIPERIKSA' &&
      prodResult.notes.some((n) => n.toLowerCase().includes('melebihi'))
    ) {
      excessStockProducts.push(item);
    }
  }

  return {
    readyToLock: endEngine.depositCertainty === 'PASTI',
    uncheckedProducts,
    excessStockProducts,
    hasDiscountReview: endEngine.hasDiscountReview,
    hasPriceRange: endEngine.grossSales.min !== endEngine.grossSales.max,
    depositCertainty: endEngine.depositCertainty,
    depositReviewReason: endEngine.depositReviewReason,
  };
}

