import { findClosedPeriodForDate } from "@/domain/correction-helpers";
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
