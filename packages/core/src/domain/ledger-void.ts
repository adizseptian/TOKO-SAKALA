import { findClosedPeriodForDate } from "@/domain/correction-helpers";
import {
  findPairedPurchaseMovement,
  getStockCheckContext,
  syncOpenProductDerivedSales,
  type CatalogProduct,
} from "@/engine/v1/engineBridge";
import type { TokoSakalaPayload } from "@/storage/types";

export type LedgerActionResult =
  | {
      ok: true;
      nextPayload: TokoSakalaPayload;
      removedCount: number;
      removedSaleCount?: number;
    }
  | {
      ok: false;
      error: string;
    };

export interface ProductRemovalImpact {
  productId: string;
  purchaseCount: number;
  movementCount: number;
  saleCount: number;
  totalLinkedCount: number;
  hasClosedPeriodHistory: boolean;
}

/**
 * Membatalkan catatan cek sisa stok (`CHECK_ADJUSTMENT`) beserta catatan penjualan
 * turunannya (`SalesRecord` dengan `productId` & `occurredAt` yang sama)
 * pada periode yang masih terbuka melalui transisi payload append-only (`record_removed`).
 */
export function cancelStockCheckMovements(
  payload: TokoSakalaPayload,
  movementIds: readonly string[],
): LedgerActionResult {
  const uniqueIds = Array.from(new Set(movementIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, error: "Pilih minimal satu catatan cek stok yang akan dibatalkan." };
  }

  const targetIdSet = new Set(uniqueIds);
  const targets = (payload.stockMovements || []).filter(
    (m) => targetIdSet.has(m.id) && m.type === "CHECK_ADJUSTMENT",
  );

  if (targets.length === 0) {
    return { ok: false, error: "Catatan cek sisa stok tidak ditemukan." };
  }

  for (const mov of targets) {
    const closedPeriod = findClosedPeriodForDate(payload.closedPeriods, mov.occurredAt);
    if (closedPeriod) {
      return {
        ok: false,
        error:
          "Catatan cek stok ini berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.",
      };
    }
  }

  const derivedKeys = new Set(targets.map((m) => `${m.productId}|${m.occurredAt}`));
  const nextMovements = (payload.stockMovements || []).filter((m) => !targetIdSet.has(m.id));
  const nextSales = (payload.salesRecords || []).filter(
    (s) => !derivedKeys.has(`${s.productId}|${s.occurredAt}`),
  );
  const removedSaleCount = (payload.salesRecords || []).length - nextSales.length;

  return {
    ok: true,
    nextPayload: {
      ...payload,
      stockMovements: nextMovements,
      salesRecords: nextSales,
    },
    removedCount: targets.length,
    removedSaleCount,
  };
}

/**
 * Membatalkan catatan biaya operasional (`EXPENSE`) atau pemasukan lain (`OTHER_INCOME`)
 * pada periode yang masih terbuka agar setoran & kas bersih langsung tersinkron.
 */
export function cancelOperationalRecord(
  payload: TokoSakalaPayload,
  targetType: "EXPENSE" | "OTHER_INCOME",
  targetId: string,
): LedgerActionResult {
  if (!targetId.trim()) {
    return { ok: false, error: "Catatan yang akan dibatalkan tidak valid." };
  }

  if (targetType === "EXPENSE") {
    const target = (payload.expenses || []).find((e) => e.id === targetId);
    if (!target) {
      return { ok: false, error: "Catatan biaya tidak ditemukan." };
    }
    if (findClosedPeriodForDate(payload.closedPeriods, target.occurredAt)) {
      return {
        ok: false,
        error: "Catatan biaya ini berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.",
      };
    }
    return {
      ok: true,
      nextPayload: {
        ...payload,
        expenses: (payload.expenses || []).filter((e) => e.id !== targetId),
      },
      removedCount: 1,
    };
  }

  const target = (payload.otherIncomes || []).find((i) => i.id === targetId);
  if (!target) {
    return { ok: false, error: "Catatan pemasukan tidak ditemukan." };
  }
  if (findClosedPeriodForDate(payload.closedPeriods, target.occurredAt)) {
    return {
      ok: false,
      error:
        "Catatan pemasukan ini berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.",
    };
  }
  return {
    ok: true,
    nextPayload: {
      ...payload,
      otherIncomes: (payload.otherIncomes || []).filter((i) => i.id !== targetId),
    },
    removedCount: 1,
  };
}

/**
 * Mengubah status aktif/nonaktif produk di katalog tanpa menghapus riwayat transaksi.
 */
export function setProductsActiveState(
  payload: TokoSakalaPayload,
  productIds: readonly string[],
  active: boolean,
): LedgerActionResult {
  const idSet = new Set(productIds.filter(Boolean));
  if (idSet.size === 0) {
    return { ok: false, error: "Belum ada produk yang dipilih." };
  }
  let changed = 0;
  const nextProducts = (payload.products || []).map((p) => {
    if (!idSet.has(p.id)) return p;
    if ((p.active ?? true) === active) return p;
    changed++;
    return { ...p, active };
  });

  if (changed === 0) {
    return { ok: false, error: "Status produk sudah sesuai." };
  }

  return {
    ok: true,
    nextPayload: {
      ...payload,
      products: nextProducts,
    },
    removedCount: changed,
  };
}

/**
 * Menghitung dampak penghapusan produk terhadap belanja, mutasi stok, penjualan,
 * dan memeriksa apakah produk terikat pada periode yang sudah ditutup.
 */
export function getProductRemovalImpact(
  payload: TokoSakalaPayload,
  productId: string,
): ProductRemovalImpact {
  const purchases = (payload.purchaseRecords || []).filter((p) => p.productId === productId);
  const movements = (payload.stockMovements || []).filter((m) => m.productId === productId);
  const sales = (payload.salesRecords || []).filter((s) => s.productId === productId);

  const hasClosedPeriodHistory = [...purchases, ...movements, ...sales].some((item) =>
    Boolean(findClosedPeriodForDate(payload.closedPeriods, item.occurredAt)),
  );

  return {
    productId,
    purchaseCount: purchases.length,
    movementCount: movements.length,
    saleCount: sales.length,
    totalLinkedCount: purchases.length + movements.length + sales.length,
    hasClosedPeriodHistory,
  };
}

/**
 * Menghapus produk beserta catatan belanja/stok/penjualan terbukanya dari proyeksi aktif
 * melalui `record_removed` append-only sehingga mesin hitung tidak mengalami produk yatim.
 * Menolak penghapusan jika ada riwayat pada periode yang sudah ditutup.
 */
export function removeProductsCleanly(
  payload: TokoSakalaPayload,
  productIds: readonly string[],
): LedgerActionResult {
  const idSet = new Set(productIds.filter(Boolean));
  if (idSet.size === 0) {
    return { ok: false, error: "Belum ada produk yang dipilih untuk dihapus." };
  }

  const existingProducts = (payload.products || []).filter((p) => idSet.has(p.id));
  if (existingProducts.length === 0) {
    return { ok: false, error: "Produk tidak ditemukan di daftar katalog." };
  }

  for (const id of idSet) {
    const impact = getProductRemovalImpact(payload, id);
    if (impact.hasClosedPeriodHistory) {
      return {
        ok: false,
        error:
          "Produk memiliki catatan pada periode yang sudah ditutup sehingga tidak boleh dihapus. Gunakan Nonaktifkan agar laporan periode tetap utuh.",
      };
    }
  }

  const nextProducts = (payload.products || []).filter((p) => !idSet.has(p.id));
  const nextPurchases = (payload.purchaseRecords || []).filter((p) => !idSet.has(p.productId));
  const nextMovements = (payload.stockMovements || []).filter((m) => !idSet.has(m.productId));
  const nextSales = (payload.salesRecords || []).filter((s) => !idSet.has(s.productId));

  return {
    ok: true,
    nextPayload: {
      ...payload,
      products: nextProducts,
      purchaseRecords: nextPurchases,
      stockMovements: nextMovements,
      salesRecords: nextSales,
    },
    removedCount: existingProducts.length,
    removedSaleCount: (payload.salesRecords || []).length - nextSales.length,
  };
}

export type HistoryRecordKind =
  | 'purchase'
  | 'stock'
  | 'sale'
  | 'expense'
  | 'otherIncome'
  | 'deposit'
  | 'ownerWithdrawal';

export interface HistoryCancellationTarget {
  id: string;
  recordType: HistoryRecordKind;
}

export interface RemovedHistoryEntries {
  purchases: TokoSakalaPayload['purchaseRecords'];
  stockMovements: TokoSakalaPayload['stockMovements'];
  salesRecords: TokoSakalaPayload['salesRecords'];
  expenses: TokoSakalaPayload['expenses'];
  otherIncomes: NonNullable<TokoSakalaPayload['otherIncomes']>;
  deposits: TokoSakalaPayload['deposits'];
  ownerWithdrawals: TokoSakalaPayload['ownerWithdrawals'];
}

export type HistoryCancellationResult =
  | {
      ok: true;
      nextPayload: TokoSakalaPayload;
      removedCount: number;
      removedEntries: RemovedHistoryEntries;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Membatalkan satu atau beberapa catatan transaksi di periode terbuka secara bersih
 * dan terintegrasi (misal: membatalkan belanja ikut menghapus stok masuknya,
 * membatalkan cek stok ikut menghapus penjualan turunannya) lewat proyeksi `record_removed`.
 */
export function cancelHistoryEntriesCleanly(
  payload: TokoSakalaPayload,
  targets: readonly HistoryCancellationTarget[],
  catalog?: CatalogProduct[],
): HistoryCancellationResult {
  if (targets.length === 0) {
    return { ok: false, error: 'Pilih minimal satu catatan riwayat yang akan dihapus.' };
  }

  const purchaseRemoveIds = new Set<string>();
  const movementRemoveIds = new Set<string>();
  const saleRemoveIds = new Set<string>();
  const expenseRemoveIds = new Set<string>();
  const incomeRemoveIds = new Set<string>();
  const depositRemoveIds = new Set<string>();
  const withdrawalRemoveIds = new Set<string>();
  const derivedSaleKeys = new Set<string>();
  const affectedStockProductIds = new Set<string>();

  const removedPurchases: TokoSakalaPayload['purchaseRecords'] = [];
  const removedMovements: TokoSakalaPayload['stockMovements'] = [];
  const removedExplicitSales: TokoSakalaPayload['salesRecords'] = [];
  const removedExpenses: TokoSakalaPayload['expenses'] = [];
  const removedOtherIncomes: NonNullable<TokoSakalaPayload['otherIncomes']> = [];
  const removedDeposits: TokoSakalaPayload['deposits'] = [];
  const removedOwnerWithdrawals: TokoSakalaPayload['ownerWithdrawals'] = [];

  for (const target of targets) {
    if (!target.id) continue;

    if (target.recordType === 'purchase') {
      if (purchaseRemoveIds.has(target.id)) continue;
      const purchase = (payload.purchaseRecords || []).find((p) => p.id === target.id);
      if (!purchase) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, purchase.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan belanja berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      purchaseRemoveIds.add(purchase.id);
      removedPurchases.push(purchase);
      affectedStockProductIds.add(purchase.productId);
      const linkedMove = findPairedPurchaseMovement(
        (payload.stockMovements || []).filter((m) => !movementRemoveIds.has(m.id)),
        purchase,
      );
      if (linkedMove) {
        movementRemoveIds.add(linkedMove.id);
        removedMovements.push(linkedMove);
      }
      continue;
    }

    if (target.recordType === 'stock') {
      if (movementRemoveIds.has(target.id)) continue;
      const mov = (payload.stockMovements || []).find((m) => m.id === target.id);
      if (!mov) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, mov.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan stok berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      movementRemoveIds.add(mov.id);
      removedMovements.push(mov);
      affectedStockProductIds.add(mov.productId);
      if (mov.type === 'CHECK_ADJUSTMENT') {
        derivedSaleKeys.add(`${mov.productId}|${mov.occurredAt}`);
      }
      continue;
    }

    if (target.recordType === 'sale') {
      if (saleRemoveIds.has(target.id)) continue;
      const sale = (payload.salesRecords || []).find((s) => s.id === target.id);
      if (!sale) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, sale.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan penjualan berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      saleRemoveIds.add(sale.id);
      removedExplicitSales.push(sale);
      continue;
    }

    if (target.recordType === 'expense') {
      if (expenseRemoveIds.has(target.id)) continue;
      const exp = (payload.expenses || []).find((e) => e.id === target.id);
      if (!exp) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, exp.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan biaya berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      expenseRemoveIds.add(exp.id);
      removedExpenses.push(exp);
      continue;
    }

    if (target.recordType === 'otherIncome') {
      if (incomeRemoveIds.has(target.id)) continue;
      const inc = (payload.otherIncomes || []).find((i) => i.id === target.id);
      if (!inc) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, inc.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan pemasukan berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      incomeRemoveIds.add(inc.id);
      removedOtherIncomes.push(inc);
      continue;
    }

    if (target.recordType === 'deposit') {
      if (depositRemoveIds.has(target.id)) continue;
      const dep = (payload.deposits || []).find((d) => d.id === target.id);
      if (!dep) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, dep.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan setoran berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      depositRemoveIds.add(dep.id);
      removedDeposits.push(dep);
      continue;
    }

    if (target.recordType === 'ownerWithdrawal') {
      if (withdrawalRemoveIds.has(target.id)) continue;
      const w = (payload.ownerWithdrawals || []).find((o) => o.id === target.id);
      if (!w) continue;
      if (findClosedPeriodForDate(payload.closedPeriods, w.occurredAt)) {
        return {
          ok: false,
          error: 'Catatan prive berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.',
        };
      }
      withdrawalRemoveIds.add(w.id);
      removedOwnerWithdrawals.push(w);
    }
  }

  const removedCount =
    removedPurchases.length +
    removedMovements.length +
    removedExplicitSales.length +
    removedExpenses.length +
    removedOtherIncomes.length +
    removedDeposits.length +
    removedOwnerWithdrawals.length;

  if (removedCount === 0) {
    return { ok: false, error: 'Catatan riwayat tidak ditemukan atau tidak dapat dibatalkan.' };
  }

  const removedSales = (payload.salesRecords || []).filter(
    (s) => saleRemoveIds.has(s.id) || derivedSaleKeys.has(`${s.productId}|${s.occurredAt}`),
  );

  let nextPayload: TokoSakalaPayload = {
    ...payload,
    purchaseRecords: (payload.purchaseRecords || []).filter((p) => !purchaseRemoveIds.has(p.id)),
    stockMovements: (payload.stockMovements || []).filter((m) => !movementRemoveIds.has(m.id)),
    salesRecords: (payload.salesRecords || []).filter(
      (s) => !saleRemoveIds.has(s.id) && !derivedSaleKeys.has(`${s.productId}|${s.occurredAt}`),
    ),
    expenses: (payload.expenses || []).filter((e) => !expenseRemoveIds.has(e.id)),
    otherIncomes: (payload.otherIncomes || []).filter((i) => !incomeRemoveIds.has(i.id)),
    deposits: (payload.deposits || []).filter((d) => !depositRemoveIds.has(d.id)),
    ownerWithdrawals: (payload.ownerWithdrawals || []).filter((w) => !withdrawalRemoveIds.has(w.id)),
  };

  if (catalog && affectedStockProductIds.size > 0) {
    for (const productId of affectedStockProductIds) {
      const synced = syncOpenProductDerivedSales(nextPayload, catalog, productId);
      nextPayload = { ...nextPayload, salesRecords: synced.salesRecords };
    }
  }

  return {
    ok: true,
    nextPayload,
    removedCount:
      removedPurchases.length +
      removedMovements.filter(
        (m) => !removedPurchases.some((p) => p.productId === m.productId && p.occurredAt === m.occurredAt && m.type === 'IN_PURCHASE'),
      ).length +
      removedExplicitSales.length +
      removedExpenses.length +
      removedOtherIncomes.length +
      removedDeposits.length +
      removedOwnerWithdrawals.length,
    removedEntries: {
      purchases: removedPurchases,
      stockMovements: removedMovements,
      salesRecords: removedSales,
      expenses: removedExpenses,
      otherIncomes: removedOtherIncomes,
      deposits: removedDeposits,
      ownerWithdrawals: removedOwnerWithdrawals,
    },
  };
}

export interface ReversibleZeroStockCheckInfo {
  movementId: string;
  productId: string;
  occurredAt: string;
  availableBeforeCheck: number;
  recordedSoldUnits: number;
  sellingPricePerUnit: number;
}

/**
 * Mencari catatan cek stok `Habis` (0 pcs) terbaru milik produk pada periode terbuka
 * yang masih dapat dikoreksi sebagian menjadi barang rusak/hama.
 */
export function findLatestReversibleZeroStockCheck(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  productId: string,
): ReversibleZeroStockCheckInfo | null {
  const candidates = (payload.stockMovements || [])
    .filter((m) => m.productId === productId && m.type === "CHECK_ADJUSTMENT" && m.quantity === 0)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

  for (const mov of candidates) {
    if (findClosedPeriodForDate(payload.closedPeriods, mov.occurredAt)) {
      continue;
    }
    const ctx = getStockCheckContext(payload, catalog, mov.id);
    if (!ctx || ctx.isOpeningStock || ctx.availableBeforeCheck <= 0) {
      continue;
    }
    return {
      movementId: mov.id,
      productId,
      occurredAt: mov.occurredAt,
      availableBeforeCheck: ctx.availableBeforeCheck,
      recordedSoldUnits: ctx.soldUnits,
      sellingPricePerUnit: ctx.sellingPricePerUnit,
    };
  }
  return null;
}

export interface ZeroCheckDamageFixParams {
  productId: string;
  stockCheckMovementId: string;
  damageQty: number;
  reason: string;
}

export type ZeroCheckDamageFixResult =
  | {
      ok: true;
      nextPayload: TokoSakalaPayload;
      damageQty: number;
      previousSoldUnits: number;
      nextSoldUnits: number;
      salesReductionAmount: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Mengoreksi catatan cek stok `Habis` (0 pcs) yang terlanjur tercatat terjual semua
 * saat sebagian unit sebenarnya rusak/dimakan hama, tanpa melanggar integritas append-only ledger:
 * 1) Membatalkan `CHECK_ADJUSTMENT` (0 pcs) dan `SalesRecord` turunannya
 * 2) Mencatat `LOSS_DAMAGE` untuk jumlah unit rusak/hama
 * 3) Mencatat ulang `CHECK_ADJUSTMENT` (0 pcs) beserta penjualan aktual yang tersisa
 */
export function reconcileZeroStockCheckWithDamage(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  params: ZeroCheckDamageFixParams,
): ZeroCheckDamageFixResult {
  const target = (payload.stockMovements || []).find(
    (m) =>
      m.id === params.stockCheckMovementId &&
      m.productId === params.productId &&
      m.type === "CHECK_ADJUSTMENT" &&
      m.quantity === 0,
  );
  if (!target) {
    return { ok: false, error: "Catatan cek Habis tidak ditemukan." };
  }

  if (findClosedPeriodForDate(payload.closedPeriods, target.occurredAt)) {
    return {
      ok: false,
      error: "Catatan berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.",
    };
  }

  const ctx = getStockCheckContext(payload, catalog, target.id);
  if (!ctx || ctx.isOpeningStock || ctx.availableBeforeCheck <= 0) {
    return { ok: false, error: "Stok sebelum cek habis tidak memiliki selisih yang dapat dikoreksi." };
  }

  const damageQty = Math.floor(params.damageQty);
  if (!Number.isSafeInteger(damageQty) || damageQty < 1) {
    return { ok: false, error: "Jumlah barang rusak minimal 1 pcs." };
  }
  if (damageQty > ctx.availableBeforeCheck) {
    return {
      ok: false,
      error: `Jumlah rusak (${damageQty} pcs) melebihi stok sebelum cek habis (${ctx.availableBeforeCheck} pcs).`,
    };
  }

  const voidResult = cancelStockCheckMovements(payload, [target.id]);
  if (!voidResult.ok) {
    return { ok: false, error: voidResult.error };
  }

  const baseMs = Date.parse(target.occurredAt);
  if (!Number.isFinite(baseMs)) {
    return { ok: false, error: "Waktu catatan cek habis tidak valid." };
  }

  const damageOccurredAt = new Date(baseMs + 1).toISOString();
  const recheckOccurredAt = new Date(baseMs + 2).toISOString();
  if (
    findClosedPeriodForDate(payload.closedPeriods, damageOccurredAt) ||
    findClosedPeriodForDate(payload.closedPeriods, recheckOccurredAt)
  ) {
    return {
      ok: false,
      error: "Rentang waktu koreksi menyentuh periode yang sudah ditutup.",
    };
  }

  const cleanReason = params.reason.trim() || "Hama / Jamur";
  const nextSoldUnits = Math.max(0, ctx.availableBeforeCheck - damageQty);
  const nextSalesValue = nextSoldUnits * ctx.sellingPricePerUnit;
  const previousSalesValue = ctx.soldUnits * ctx.sellingPricePerUnit;
  const salesReductionAmount = Math.max(0, previousSalesValue - nextSalesValue);

  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const damageMovement = {
    id: `mov-loss-fix-${uniqueSuffix}`,
    occurredAt: damageOccurredAt,
    productId: params.productId,
    type: "LOSS_DAMAGE" as const,
    quantity: damageQty,
    unit: "pcs" as const,
    notes: `Barang rusak (koreksi Habis): ${cleanReason}`,
  };
  const recheckMovement = {
    id: `mov-stock-fix-${uniqueSuffix}`,
    occurredAt: recheckOccurredAt,
    productId: params.productId,
    type: "CHECK_ADJUSTMENT" as const,
    quantity: 0,
    unit: "pcs" as const,
    notes: `Koreksi cek Habis: ${nextSoldUnits} pcs terjual, ${damageQty} pcs rusak (${cleanReason})`,
  };
  const nextSale =
    nextSoldUnits > 0
      ? [
          {
            id: `sale-fix-${uniqueSuffix}`,
            occurredAt: recheckOccurredAt,
            productId: params.productId,
            soldUnits: nextSoldUnits,
            unitSellingPrice: ctx.sellingPricePerUnit,
            totalSalesValue: nextSalesValue,
            isCalculatedFromStockCheck: true,
          },
        ]
      : [];

  let nextPayload: TokoSakalaPayload = {
    ...voidResult.nextPayload,
    stockMovements: [recheckMovement, damageMovement, ...voidResult.nextPayload.stockMovements],
    salesRecords: [...nextSale, ...voidResult.nextPayload.salesRecords],
  };

  const synced = syncOpenProductDerivedSales(nextPayload, catalog, params.productId);
  nextPayload = { ...nextPayload, salesRecords: synced.salesRecords };

  return {
    ok: true,
    nextPayload,
    damageQty,
    previousSoldUnits: ctx.soldUnits,
    nextSoldUnits,
    salesReductionAmount,
  };
}


