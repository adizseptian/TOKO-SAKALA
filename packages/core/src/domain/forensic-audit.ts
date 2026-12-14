import type { LedgerEvent } from '@/domain/eventMapper';
import type { CatalogProduct } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage/types';

export type ForensicSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export type ForensicFindingCode =
  | 'CHECKSUM_MISMATCH'
  | 'DUPLICATE_ID'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_NUMBER'
  | 'MATH_MISMATCH'
  | 'NEAR_DUPLICATE'
  | 'ORPHAN_PRODUCT'
  | 'BROKEN_CORRECTION_LINK'
  | 'CLOSED_PERIOD_ANOMALY'
  | 'MIXED_SAMPLE_DATA'
  | 'STOCK_EXCESS'
  | 'LOSS_EXCEEDS_STOCK'
  | 'UNMATCHED_IN_PURCHASE'
  | 'SALES_STOCK_MISMATCH'
  | 'SEQUENCE_GAP';

export type ForensicCollectionName =
  | 'products'
  | 'purchaseRecords'
  | 'stockMovements'
  | 'salesRecords'
  | 'expenses'
  | 'deposits'
  | 'ownerWithdrawals'
  | 'otherIncomes'
  | 'closedPeriods'
  | 'corrections'
  | 'ledgerEvents'
  | 'document';

export interface ForensicFinding {
  id: string;
  code: ForensicFindingCode;
  severity: ForensicSeverity;
  collection: ForensicCollectionName;
  recordId?: string;
  recordIndex?: number;
  occurredAt?: string | null;
  title: string;
  message: string;
  quarantined: boolean;
}

export interface ForensicAuditReport {
  auditedAt: string;
  status: 'BERSIH' | 'PERLU_DIPERIKSA' | 'ANOMALI_KRITIS';
  checksumStatus: 'VALID' | 'CORRUPT' | 'UNCHECKED';
  totalRecordsChecked: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  quarantinedCount: number;
  findings: ForensicFinding[];
  findingsByRecordId: Map<string, ForensicFinding[]>;
  quarantinedIndices: Record<
    | 'products'
    | 'purchaseRecords'
    | 'stockMovements'
    | 'salesRecords'
    | 'expenses'
    | 'deposits'
    | 'ownerWithdrawals'
    | 'otherIncomes'
    | 'closedPeriods',
    Set<number>
  >;
  adjustedSalesSoldUnits?: Record<number, number>;
}

const NEAR_DUPLICATE_WINDOW_MS = 5_000;

function isValidIso(iso: unknown): iso is string {
  if (typeof iso !== 'string' || !iso.trim()) return false;
  return Number.isFinite(Date.parse(iso));
}

function isNonNegSafeInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isSafeInteger(val) && val >= 0;
}

function isPosSafeInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isSafeInteger(val) && val > 0;
}

function isFiniteInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isSafeInteger(val);
}

/**
 * Audit forensik menyeluruh atas payload transaksi, catatan, stok, tutup periode, koreksi, dan integritas ledger.
 */
export function runForensicAudit(
  payload: TokoSakalaPayload,
  catalog?: readonly CatalogProduct[],
  ledgerEvents?: readonly LedgerEvent[],
  options?: { checksumStatus?: 'VALID' | 'CORRUPT' | 'UNCHECKED'; auditedAt?: string }
): ForensicAuditReport {
  const findings: ForensicFinding[] = [];
  const findingsByRecordId = new Map<string, ForensicFinding[]>();
  const quarantinedIndices: ForensicAuditReport['quarantinedIndices'] = {
    products: new Set(),
    purchaseRecords: new Set(),
    stockMovements: new Set(),
    salesRecords: new Set(),
    expenses: new Set(),
    deposits: new Set(),
    ownerWithdrawals: new Set(),
    otherIncomes: new Set(),
    closedPeriods: new Set(),
  };

  let seqCounter = 0;
  const pushFinding = (finding: Omit<ForensicFinding, 'id'>) => {
    seqCounter += 1;
    const full: ForensicFinding = { id: `forensic-${seqCounter}-${finding.code}`, ...finding };
    findings.push(full);
    if (full.recordId) {
      const existing = findingsByRecordId.get(full.recordId);
      if (existing) existing.push(full);
      else findingsByRecordId.set(full.recordId, [full]);
    }
    if (
      full.quarantined &&
      full.recordIndex !== undefined &&
      full.collection in quarantinedIndices
    ) {
      quarantinedIndices[full.collection as keyof typeof quarantinedIndices].add(full.recordIndex);
    }
  };

  const checksumStatus = options?.checksumStatus ?? 'UNCHECKED';
  if (checksumStatus === 'CORRUPT') {
    pushFinding({
      code: 'CHECKSUM_MISMATCH',
      severity: 'CRITICAL',
      collection: 'document',
      title: 'Checksum dokumen tidak cocok',
      message: 'SHA-256 dokumen tidak sesuai dengan isi catatan. Periksa keutuhan data sebelum menutup periode.',
      quarantined: false,
    });
  }

  const effectiveProducts = payload.products || [];
  const effectiveCatalog = catalog && catalog.length > 0 ? catalog : effectiveProducts;
  const knownProductIds = new Set<string>();
  for (const p of effectiveProducts) {
    if (p?.id) knownProductIds.add(p.id);
  }
  for (const p of effectiveCatalog) {
    if (p?.id) knownProductIds.add(p.id);
  }

  let totalRecordsChecked = 0;

  // 1. Produk
  const seenProductIds = new Set<string>();
  effectiveProducts.forEach((prod, idx) => {
    totalRecordsChecked += 1;
    if (!prod?.id || typeof prod.id !== 'string') {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'products',
        recordIndex: idx,
        title: 'Produk tanpa ID valid',
        message: 'Entri produk tidak memiliki ID dan dikarantina.',
        quarantined: true,
      });
      return;
    }
    if (seenProductIds.has(prod.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'products',
        recordId: prod.id,
        recordIndex: idx,
        title: `ID produk ganda (${prod.name || prod.id})`,
        message: 'Terdapat duplikasi ID produk; salinan ganda dikarantina.',
        quarantined: true,
      });
    }
    seenProductIds.add(prod.id);

    if (!isPosSafeInt(prod.packSize) || !isNonNegSafeInt(prod.sellingPricePerUnit)) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'products',
        recordId: prod.id,
        recordIndex: idx,
        title: `Angka produk tidak valid (${prod.name || prod.id})`,
        message: 'Ukuran kemasan atau harga jual produk bernilai tidak valid/negatif.',
        quarantined: true,
      });
    }
  });

  // 2. Pembelian (purchaseRecords)
  const seenPurchaseIds = new Set<string>();
  const validPurchases: Array<{ id: string; productId: string; occurredAt: string; ms: number; qty: number; totalCost: number }> = [];
  (payload.purchaseRecords || []).forEach((purch, idx) => {
    totalRecordsChecked += 1;
    if (!purch?.id || seenPurchaseIds.has(purch.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'purchaseRecords',
        recordId: purch?.id,
        recordIndex: idx,
        occurredAt: purch?.occurredAt,
        title: 'Belanja dengan ID ganda atau kosong',
        message: 'Catatan belanja duplikat dikarantina agar modal tidak terhitung ganda.',
        quarantined: true,
      });
      return;
    }
    seenPurchaseIds.add(purch.id);

    if (!isValidIso(purch.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'purchaseRecords',
        recordId: purch.id,
        recordIndex: idx,
        occurredAt: purch.occurredAt,
        title: 'Waktu belanja tidak valid',
        message: 'Timestamp belanja rusak/tidak terbaca sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (!isPosSafeInt(purch.packs) || !isPosSafeInt(purch.unitsPerPack) || !isNonNegSafeInt(purch.totalCost)) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'purchaseRecords',
        recordId: purch.id,
        recordIndex: idx,
        occurredAt: purch.occurredAt,
        title: 'Nominal atau qty belanja tidak valid',
        message: 'Jumlah kemasan, isi per kemasan, atau total biaya belanja rusak/negatif dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (!knownProductIds.has(purch.productId)) {
      pushFinding({
        code: 'ORPHAN_PRODUCT',
        severity: 'WARNING',
        collection: 'purchaseRecords',
        recordId: purch.id,
        recordIndex: idx,
        occurredAt: purch.occurredAt,
        title: 'Belanja merujuk produk tidak dikenal',
        message: `Produk ${purch.productId} tidak ditemukan di katalog aktif.`,
        quarantined: false,
      });
    }

    validPurchases.push({
      id: purch.id,
      productId: purch.productId,
      occurredAt: purch.occurredAt,
      ms: Date.parse(purch.occurredAt),
      qty: purch.packs * purch.unitsPerPack,
      totalCost: purch.totalCost,
    });
  });

  // Near-duplicate check for purchases
  const sortedPurchasesForDup = [...validPurchases].sort((a, b) => a.ms - b.ms);
  for (let i = 1; i < sortedPurchasesForDup.length; i++) {
    const prev = sortedPurchasesForDup[i - 1];
    const cur = sortedPurchasesForDup[i];
    if (
      prev.productId === cur.productId &&
      prev.qty === cur.qty &&
      prev.totalCost === cur.totalCost &&
      cur.ms - prev.ms <= NEAR_DUPLICATE_WINDOW_MS
    ) {
      pushFinding({
        code: 'NEAR_DUPLICATE',
        severity: 'WARNING',
        collection: 'purchaseRecords',
        recordId: cur.id,
        occurredAt: cur.occurredAt,
        title: 'Potensi belanja tercatat dua kali',
        message: `Belanja identik (${cur.qty} pcs, Rp ${cur.totalCost.toLocaleString('id-ID')}) tercatat dalam jeda <= 5 detik.`,
        quarantined: false,
      });
    }
  }

  // 3. Pergerakan Stok (stockMovements)
  const seenMovementIds = new Set<string>();
  const validMovements: Array<{
    id: string;
    productId: string;
    type: string;
    quantity: number;
    occurredAt: string;
    ms: number;
  }> = [];

  (payload.stockMovements || []).forEach((mov, idx) => {
    totalRecordsChecked += 1;
    if (!mov?.id || seenMovementIds.has(mov.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'stockMovements',
        recordId: mov?.id,
        recordIndex: idx,
        occurredAt: mov?.occurredAt,
        title: 'Mutasi stok dengan ID ganda',
        message: 'Catatan pergerakan stok duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenMovementIds.add(mov.id);

    if (!isValidIso(mov.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'stockMovements',
        recordId: mov.id,
        recordIndex: idx,
        occurredAt: mov.occurredAt,
        title: 'Waktu mutasi stok tidak valid',
        message: 'Timestamp mutasi stok rusak/tidak terbaca sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    const qtyValid =
      mov.type === 'CHECK_ADJUSTMENT' ? isNonNegSafeInt(mov.quantity) : isPosSafeInt(mov.quantity);
    const discValid =
      mov.discountSoldUnits === undefined ||
      mov.discountSoldUnits === null ||
      isNonNegSafeInt(mov.discountSoldUnits);

    if (!qtyValid || !discValid) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'stockMovements',
        recordId: mov.id,
        recordIndex: idx,
        occurredAt: mov.occurredAt,
        title: 'Kuantitas mutasi stok tidak valid',
        message: 'Angka stok/diskon rusak atau negatif dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (!knownProductIds.has(mov.productId)) {
      pushFinding({
        code: 'ORPHAN_PRODUCT',
        severity: 'WARNING',
        collection: 'stockMovements',
        recordId: mov.id,
        recordIndex: idx,
        occurredAt: mov.occurredAt,
        title: 'Mutasi stok merujuk produk tidak dikenal',
        message: `Produk ${mov.productId} tidak terdaftar di katalog.`,
        quarantined: false,
      });
    }

    validMovements.push({
      id: mov.id,
      productId: mov.productId,
      type: mov.type,
      quantity: mov.quantity,
      occurredAt: mov.occurredAt,
      ms: Date.parse(mov.occurredAt),
    });
  });

  // Simulasi kronologis stok untuk mendeteksi UNMATCHED_IN_PURCHASE, STOCK_EXCESS, LOSS_EXCEEDS_STOCK
  const purchaseMatchCounts = new Map<string, number>();
  for (const p of validPurchases) {
    const key = `${p.productId}|${p.ms}|${p.qty}`;
    purchaseMatchCounts.set(key, (purchaseMatchCounts.get(key) || 0) + 1);
  }

  const timelineByProduct = new Map<
    string,
    Array<{ ms: number; order: number; kind: 'purchase' | 'stock_in' | 'check' | 'loss'; id: string; qty: number; occurredAt: string }>
  >();

  for (const p of validPurchases) {
    const list = timelineByProduct.get(p.productId) ?? [];
    list.push({ ms: p.ms, order: 1, kind: 'purchase', id: p.id, qty: p.qty, occurredAt: p.occurredAt });
    timelineByProduct.set(p.productId, list);
  }
  for (const m of [...validMovements].sort((a, b) => a.ms - b.ms)) {
    const list = timelineByProduct.get(m.productId) ?? [];
    if (m.type === 'IN_PURCHASE') {
      const key = `${m.productId}|${m.ms}|${m.quantity}`;
      const matches = purchaseMatchCounts.get(key) || 0;
      if (matches > 0) {
        purchaseMatchCounts.set(key, matches - 1);
      } else {
        pushFinding({
          code: 'UNMATCHED_IN_PURCHASE',
          severity: 'WARNING',
          collection: 'stockMovements',
          recordId: m.id,
          occurredAt: m.occurredAt,
          title: 'Stok masuk tanpa catatan belanja modal',
          message: `Stok masuk ${m.quantity} pcs belum berpasangan dengan catatan belanja bermodal.`,
          quarantined: false,
        });
        list.push({ ms: m.ms, order: 2, kind: 'stock_in', id: m.id, qty: m.quantity, occurredAt: m.occurredAt });
      }
    } else if (m.type === 'CHECK_ADJUSTMENT') {
      list.push({ ms: m.ms, order: 4, kind: 'check', id: m.id, qty: m.quantity, occurredAt: m.occurredAt });
    } else if (m.type === 'LOSS_DAMAGE' || m.type === 'LOSS_UNKNOWN') {
      list.push({ ms: m.ms, order: 3, kind: 'loss', id: m.id, qty: m.quantity, occurredAt: m.occurredAt });
    }
    timelineByProduct.set(m.productId, list);
  }

  const stockSoldByProduct = new Map<string, number>();

  for (const [productId, events] of timelineByProduct.entries()) {
    events.sort((a, b) => (a.ms !== b.ms ? a.ms - b.ms : a.order - b.order));
    let available = 0;
    let baselineSeen = false;
    for (const ev of events) {
      if (ev.kind === 'purchase' || ev.kind === 'stock_in') {
        available += ev.qty;
        baselineSeen = true;
      } else if (ev.kind === 'loss') {
        if (ev.qty > available) {
          pushFinding({
            code: 'LOSS_EXCEEDS_STOCK',
            severity: 'WARNING',
            collection: 'stockMovements',
            recordId: ev.id,
            occurredAt: ev.occurredAt,
            title: 'Barang rusak/hilang melebihi stok catatan',
            message: `Produk ${productId}: keluar ${ev.qty} pcs sementara stok tersedia ${available} pcs.`,
            quarantined: false,
          });
        }
        available = Math.max(0, available - ev.qty);
      } else if (ev.kind === 'check') {
        if (!baselineSeen) {
          available = ev.qty;
          baselineSeen = true;
        } else if (ev.qty > available) {
          pushFinding({
            code: 'STOCK_EXCESS',
            severity: 'WARNING',
            collection: 'stockMovements',
            recordId: ev.id,
            occurredAt: ev.occurredAt,
            title: 'Sisa fisik lebih besar daripada stok catatan',
            message: `Cek sisa ${ev.qty} pcs melebihi catatan ${available} pcs; tidak dihitung sebagai penjualan negatif.`,
            quarantined: false,
          });
        } else {
          const soldHere = Math.max(0, available - ev.qty);
          stockSoldByProduct.set(productId, (stockSoldByProduct.get(productId) || 0) + soldHere);
          available = ev.qty;
        }
      }
    }
  }

  // 4. Sales Records (plus cross-check against real stock deductions)
  const seenSaleIds = new Set<string>();
  const validSalesChronological: Array<{
    idx: number;
    ms: number;
    sale: NonNullable<TokoSakalaPayload['salesRecords']>[number];
  }> = [];
  (payload.salesRecords || []).forEach((sale, idx) => {
    totalRecordsChecked += 1;
    if (!sale?.id || seenSaleIds.has(sale.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'salesRecords',
        recordId: sale?.id,
        recordIndex: idx,
        occurredAt: sale?.occurredAt,
        title: 'Catatan penjualan dengan ID ganda',
        message: 'Catatan penjualan duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenSaleIds.add(sale.id);

    if (!isValidIso(sale.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'salesRecords',
        recordId: sale.id,
        recordIndex: idx,
        occurredAt: sale.occurredAt,
        title: 'Waktu penjualan tidak valid',
        message: 'Timestamp catatan penjualan rusak sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (
      !isNonNegSafeInt(sale.soldUnits) ||
      !isNonNegSafeInt(sale.unitSellingPrice) ||
      !isNonNegSafeInt(sale.totalSalesValue)
    ) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'salesRecords',
        recordId: sale.id,
        recordIndex: idx,
        occurredAt: sale.occurredAt,
        title: 'Angka catatan penjualan tidak valid',
        message: 'Unit atau nominal penjualan tidak valid dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (sale.soldUnits * sale.unitSellingPrice !== sale.totalSalesValue) {
      pushFinding({
        code: 'MATH_MISMATCH',
        severity: 'WARNING',
        collection: 'salesRecords',
        recordId: sale.id,
        recordIndex: idx,
        occurredAt: sale.occurredAt,
        title: 'Total penjualan tidak cocok dengan unit × harga',
        message: `Tercatat Rp ${sale.totalSalesValue.toLocaleString('id-ID')}, seharusnya Rp ${(sale.soldUnits * sale.unitSellingPrice).toLocaleString('id-ID')}.`,
        quarantined: false,
      });
    }

    if (!knownProductIds.has(sale.productId)) {
      pushFinding({
        code: 'ORPHAN_PRODUCT',
        severity: 'WARNING',
        collection: 'salesRecords',
        recordId: sale.id,
        recordIndex: idx,
        occurredAt: sale.occurredAt,
        title: 'Penjualan merujuk produk tidak dikenal',
        message: `Produk ${sale.productId} tidak terdaftar di katalog.`,
        quarantined: false,
      });
    }

    validSalesChronological.push({ idx, ms: Date.parse(sale.occurredAt), sale });
  });

  const adjustedSalesSoldUnits: Record<number, number> = {};
  const claimedSalesUsedByProduct = new Map<string, number>();
  validSalesChronological
    .sort((a, b) => a.ms - b.ms || a.idx - b.idx)
    .forEach(({ idx, sale }) => {
      const stockAllowed = stockSoldByProduct.get(sale.productId) ?? 0;
      const used = claimedSalesUsedByProduct.get(sale.productId) ?? 0;
      const remaining = Math.max(0, stockAllowed - used);
      if (sale.soldUnits > remaining) {
        const excess = sale.soldUnits - remaining;
        if (remaining === 0) {
          pushFinding({
            code: 'SALES_STOCK_MISMATCH',
            severity: 'WARNING',
            collection: 'salesRecords',
            recordId: sale.id,
            recordIndex: idx,
            occurredAt: sale.occurredAt,
            title: 'Penjualan melebihi mutasi stok riil',
            message: `Penjualan tercatat ${sale.soldUnits} pcs tidak memiliki mutasi stok keluar riil (selisih ${excess} pcs dikarantina).`,
            quarantined: true,
          });
        } else {
          adjustedSalesSoldUnits[idx] = remaining;
          claimedSalesUsedByProduct.set(sale.productId, used + remaining);
          pushFinding({
            code: 'SALES_STOCK_MISMATCH',
            severity: 'WARNING',
            collection: 'salesRecords',
            recordId: sale.id,
            recordIndex: idx,
            occurredAt: sale.occurredAt,
            title: 'Penjualan disesuaikan ke stok riil',
            message: `Penjualan tercatat ${sale.soldUnits} pcs melebihi mutasi stok riil ${remaining} pcs (selisih ${excess} pcs tidak valid dikoreksi ke ${remaining} pcs).`,
            quarantined: false,
          });
        }
      } else {
        claimedSalesUsedByProduct.set(sale.productId, used + sale.soldUnits);
      }
    });

  // 5. Expenses
  const seenExpenseIds = new Set<string>();
  const validExpenses: Array<{ id: string; desc: string; amount: number; source: string; ms: number; occurredAt: string }> = [];
  (payload.expenses || []).forEach((exp, idx) => {
    totalRecordsChecked += 1;
    if (!exp?.id || seenExpenseIds.has(exp.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'expenses',
        recordId: exp?.id,
        recordIndex: idx,
        occurredAt: exp?.occurredAt,
        title: 'Biaya dengan ID ganda',
        message: 'Catatan biaya operasional duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenExpenseIds.add(exp.id);

    if (!isValidIso(exp.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'expenses',
        recordId: exp.id,
        recordIndex: idx,
        occurredAt: exp.occurredAt,
        title: 'Waktu biaya tidak valid',
        message: 'Timestamp biaya operasional rusak sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (!isPosSafeInt(exp.amount)) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'expenses',
        recordId: exp.id,
        recordIndex: idx,
        occurredAt: exp.occurredAt,
        title: 'Nominal biaya tidak valid',
        message: 'Nominal biaya nol/negatif/rusak dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    validExpenses.push({
      id: exp.id,
      desc: (exp.description || '').trim().toLowerCase(),
      amount: exp.amount,
      source: String(exp.sourceMoney || 'LACI'),
      ms: Date.parse(exp.occurredAt),
      occurredAt: exp.occurredAt,
    });
  });

  const sortedExpDup = [...validExpenses].sort((a, b) => a.ms - b.ms);
  for (let i = 1; i < sortedExpDup.length; i++) {
    const prev = sortedExpDup[i - 1];
    const cur = sortedExpDup[i];
    if (
      prev.desc === cur.desc &&
      prev.amount === cur.amount &&
      prev.source === cur.source &&
      cur.ms - prev.ms <= NEAR_DUPLICATE_WINDOW_MS
    ) {
      pushFinding({
        code: 'NEAR_DUPLICATE',
        severity: 'WARNING',
        collection: 'expenses',
        recordId: cur.id,
        occurredAt: cur.occurredAt,
        title: 'Potensi biaya tercatat ganda',
        message: `Biaya identik Rp ${cur.amount.toLocaleString('id-ID')} tercatat dalam jeda <= 5 detik.`,
        quarantined: false,
      });
    }
  }

  // 6. Other Incomes
  const seenIncomeIds = new Set<string>();
  const validIncomes: Array<{ id: string; name: string; totalAmount: number; ms: number; occurredAt: string }> = [];
  (payload.otherIncomes || []).forEach((inc, idx) => {
    totalRecordsChecked += 1;
    if (!inc?.id || seenIncomeIds.has(inc.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'otherIncomes',
        recordId: inc?.id,
        recordIndex: idx,
        occurredAt: inc?.occurredAt,
        title: 'Pemasukan lain dengan ID ganda',
        message: 'Catatan pemasukan duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenIncomeIds.add(inc.id);

    if (!isValidIso(inc.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'otherIncomes',
        recordId: inc.id,
        recordIndex: idx,
        occurredAt: inc.occurredAt,
        title: 'Waktu pemasukan tidak valid',
        message: 'Timestamp pemasukan rusak sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (!isPosSafeInt(inc.nominal) || !isPosSafeInt(inc.quantity) || !isNonNegSafeInt(inc.totalAmount)) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'otherIncomes',
        recordId: inc.id,
        recordIndex: idx,
        occurredAt: inc.occurredAt,
        title: 'Nominal pemasukan tidak valid',
        message: 'Nominal/jumlah pemasukan rusak atau negatif dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    const expectedTotal = inc.nominal * inc.quantity;
    if (inc.totalAmount !== expectedTotal) {
      pushFinding({
        code: 'MATH_MISMATCH',
        severity: 'WARNING',
        collection: 'otherIncomes',
        recordId: inc.id,
        recordIndex: idx,
        occurredAt: inc.occurredAt,
        title: `Selisih hitung pemasukan (${inc.name})`,
        message: `Total tercatat Rp ${inc.totalAmount.toLocaleString('id-ID')}, dinormalisasi ke nominal × jumlah = Rp ${expectedTotal.toLocaleString('id-ID')}.`,
        quarantined: false,
      });
    }

    validIncomes.push({
      id: inc.id,
      name: (inc.name || '').trim().toLowerCase(),
      totalAmount: expectedTotal,
      ms: Date.parse(inc.occurredAt),
      occurredAt: inc.occurredAt,
    });
  });

  const sortedIncDup = [...validIncomes].sort((a, b) => a.ms - b.ms);
  for (let i = 1; i < sortedIncDup.length; i++) {
    const prev = sortedIncDup[i - 1];
    const cur = sortedIncDup[i];
    if (
      prev.name === cur.name &&
      prev.totalAmount === cur.totalAmount &&
      cur.ms - prev.ms <= NEAR_DUPLICATE_WINDOW_MS
    ) {
      pushFinding({
        code: 'NEAR_DUPLICATE',
        severity: 'WARNING',
        collection: 'otherIncomes',
        recordId: cur.id,
        occurredAt: cur.occurredAt,
        title: 'Potensi pemasukan tercatat ganda',
        message: `Pemasukan identik Rp ${cur.totalAmount.toLocaleString('id-ID')} tercatat dalam jeda <= 5 detik.`,
        quarantined: false,
      });
    }
  }

  // 7. Deposits
  const seenDepositIds = new Set<string>();
  const validDeposits: Array<{ id: string; received: number; ms: number; occurredAt: string }> = [];
  (payload.deposits || []).forEach((dep, idx) => {
    totalRecordsChecked += 1;
    if (!dep?.id || seenDepositIds.has(dep.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'deposits',
        recordId: dep?.id,
        recordIndex: idx,
        occurredAt: dep?.occurredAt,
        title: 'Setoran mitra dengan ID ganda',
        message: 'Catatan setoran duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenDepositIds.add(dep.id);

    if (!isValidIso(dep.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'deposits',
        recordId: dep.id,
        recordIndex: idx,
        occurredAt: dep.occurredAt,
        title: 'Waktu setoran tidak valid',
        message: 'Timestamp setoran rusak sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (
      !isNonNegSafeInt(dep.expectedAmount) ||
      !isNonNegSafeInt(dep.receivedAmount) ||
      !isFiniteInt(dep.discrepancy)
    ) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'deposits',
        recordId: dep.id,
        recordIndex: idx,
        occurredAt: dep.occurredAt,
        title: 'Nominal setoran tidak valid',
        message: 'Angka setoran rusak/negatif dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (dep.discrepancy !== dep.receivedAmount - dep.expectedAmount) {
      pushFinding({
        code: 'MATH_MISMATCH',
        severity: 'WARNING',
        collection: 'deposits',
        recordId: dep.id,
        recordIndex: idx,
        occurredAt: dep.occurredAt,
        title: 'Selisih setoran tersimpan tidak konsisten',
        message: `Selisih tersimpan (${dep.discrepancy}) berbeda dengan diterima − target (${dep.receivedAmount - dep.expectedAmount}).`,
        quarantined: false,
      });
    }

    validDeposits.push({
      id: dep.id,
      received: dep.receivedAmount,
      ms: Date.parse(dep.occurredAt),
      occurredAt: dep.occurredAt,
    });
  });

  const sortedDepDup = [...validDeposits].sort((a, b) => a.ms - b.ms);
  for (let i = 1; i < sortedDepDup.length; i++) {
    const prev = sortedDepDup[i - 1];
    const cur = sortedDepDup[i];
    if (prev.received === cur.received && cur.ms - prev.ms <= NEAR_DUPLICATE_WINDOW_MS) {
      pushFinding({
        code: 'NEAR_DUPLICATE',
        severity: 'WARNING',
        collection: 'deposits',
        recordId: cur.id,
        occurredAt: cur.occurredAt,
        title: 'Potensi setoran tercatat ganda',
        message: `Setoran identik Rp ${cur.received.toLocaleString('id-ID')} tercatat dalam jeda <= 5 detik.`,
        quarantined: false,
      });
    }
  }

  // 8. Owner Withdrawals
  const seenWithdrawalIds = new Set<string>();
  const validWithdrawals: Array<{ id: string; amount: number; ms: number; occurredAt: string }> = [];
  (payload.ownerWithdrawals || []).forEach((w, idx) => {
    totalRecordsChecked += 1;
    if (!w?.id || seenWithdrawalIds.has(w.id)) {
      pushFinding({
        code: 'DUPLICATE_ID',
        severity: 'CRITICAL',
        collection: 'ownerWithdrawals',
        recordId: w?.id,
        recordIndex: idx,
        occurredAt: w?.occurredAt,
        title: 'Prive pemilik dengan ID ganda',
        message: 'Catatan pengambilan pemilik duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenWithdrawalIds.add(w.id);

    if (!isValidIso(w.occurredAt)) {
      pushFinding({
        code: 'INVALID_TIMESTAMP',
        severity: 'CRITICAL',
        collection: 'ownerWithdrawals',
        recordId: w.id,
        recordIndex: idx,
        occurredAt: w.occurredAt,
        title: 'Waktu pengambilan pemilik tidak valid',
        message: 'Timestamp pengambilan pemilik rusak sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    if (!isPosSafeInt(w.amount)) {
      pushFinding({
        code: 'INVALID_NUMBER',
        severity: 'CRITICAL',
        collection: 'ownerWithdrawals',
        recordId: w.id,
        recordIndex: idx,
        occurredAt: w.occurredAt,
        title: 'Nominal pengambilan pemilik tidak valid',
        message: 'Nominal pengambilan pemilik nol/negatif/rusak dan dikarantina.',
        quarantined: true,
      });
      return;
    }

    validWithdrawals.push({
      id: w.id,
      amount: w.amount,
      ms: Date.parse(w.occurredAt),
      occurredAt: w.occurredAt,
    });
  });

  const sortedWithdrawDup = [...validWithdrawals].sort((a, b) => a.ms - b.ms);
  for (let i = 1; i < sortedWithdrawDup.length; i++) {
    const prev = sortedWithdrawDup[i - 1];
    const cur = sortedWithdrawDup[i];
    if (prev.amount === cur.amount && cur.ms - prev.ms <= NEAR_DUPLICATE_WINDOW_MS) {
      pushFinding({
        code: 'NEAR_DUPLICATE',
        severity: 'WARNING',
        collection: 'ownerWithdrawals',
        recordId: cur.id,
        occurredAt: cur.occurredAt,
        title: 'Potensi prive tercatat ganda',
        message: `Pengambilan pemilik identik Rp ${cur.amount.toLocaleString('id-ID')} tercatat dalam jeda <= 5 detik.`,
        quarantined: false,
      });
    }
  }

  // 9. Closed Periods
  const validClosedForSort: Array<{ id: string; startMs: number; endMs: number; label?: string; idx: number }> = [];
  const seenClosedIds = new Set<string>();
  (payload.closedPeriods || []).forEach((cp, idx) => {
    totalRecordsChecked += 1;
    if (!cp?.id || seenClosedIds.has(cp.id)) {
      pushFinding({
        code: 'CLOSED_PERIOD_ANOMALY',
        severity: 'CRITICAL',
        collection: 'closedPeriods',
        recordId: cp?.id,
        recordIndex: idx,
        title: 'ID periode tertutup ganda',
        message: 'Periode tertutup duplikat dikarantina.',
        quarantined: true,
      });
      return;
    }
    seenClosedIds.add(cp.id);

    if (!isValidIso(cp.periodStart) || !isValidIso(cp.periodEnd) || !isValidIso(cp.closedAt)) {
      pushFinding({
        code: 'CLOSED_PERIOD_ANOMALY',
        severity: 'CRITICAL',
        collection: 'closedPeriods',
        recordId: cp.id,
        recordIndex: idx,
        title: 'Timestamp tutup periode tidak valid',
        message: 'Tanggal awal, akhir, atau waktu kunci periode rusak sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }

    const startMs = Date.parse(cp.periodStart);
    const endMs = Date.parse(cp.periodEnd);
    const closedMs = Date.parse(cp.closedAt);
    if (startMs >= endMs) {
      pushFinding({
        code: 'CLOSED_PERIOD_ANOMALY',
        severity: 'CRITICAL',
        collection: 'closedPeriods',
        recordId: cp.id,
        recordIndex: idx,
        occurredAt: cp.periodEnd,
        title: 'Rentang periode tertutup terbalik',
        message: 'Akhir periode lebih awal atau sama dengan awal periode sehingga dikarantina.',
        quarantined: true,
      });
      return;
    }
    if (closedMs < endMs) {
      pushFinding({
        code: 'CLOSED_PERIOD_ANOMALY',
        severity: 'WARNING',
        collection: 'closedPeriods',
        recordId: cp.id,
        recordIndex: idx,
        occurredAt: cp.closedAt,
        title: 'Periode dikunci sebelum tanggal akhir',
        message: 'Waktu kunci berada sebelum waktu akhir periode.',
        quarantined: false,
      });
    }
    validClosedForSort.push({ id: cp.id, startMs, endMs, label: cp.label, idx });
  });

  validClosedForSort.sort((a, b) => a.startMs - b.startMs);
  for (let i = 1; i < validClosedForSort.length; i++) {
    const prev = validClosedForSort[i - 1];
    const cur = validClosedForSort[i];
    if (cur.startMs <= prev.endMs) {
      pushFinding({
        code: 'CLOSED_PERIOD_ANOMALY',
        severity: 'CRITICAL',
        collection: 'closedPeriods',
        recordId: cur.id,
        recordIndex: cur.idx,
        title: 'Periode tertutup tumpang-tindih',
        message: `Periode "${cur.label || cur.id}" bertumpang-tindih dengan periode sebelumnya dan dikarantina dari batas isolasi.`,
        quarantined: true,
      });
    }
  }

  // 10. Corrections & Ledger link verification
  const allActiveTargetIds = new Set<string>([
    ...seenPurchaseIds,
    ...seenExpenseIds,
    ...seenDepositIds,
    ...seenMovementIds,
    ...seenIncomeIds,
    ...seenWithdrawalIds,
  ]);
  for (const log of payload.deletionLogs || []) {
    if (log.targetId) allActiveTargetIds.add(log.targetId);
  }
  const ledgerEventById = new Map((ledgerEvents || []).map((ev) => [ev.id, ev]));

  (payload.corrections || []).forEach((corr, idx) => {
    totalRecordsChecked += 1;
    const hasSourceId = Boolean(corr.sourceEventId);
    const hasSourceSeq = corr.sourceSeq !== undefined;
    if (hasSourceId !== hasSourceSeq) {
      pushFinding({
        code: 'BROKEN_CORRECTION_LINK',
        severity: 'WARNING',
        collection: 'corrections',
        recordId: corr.id,
        recordIndex: idx,
        occurredAt: corr.occurredAt,
        title: 'Tautan koreksi tidak lengkap',
        message: `Koreksi ${corr.id} tidak memiliki pasangan sourceEventId dan sourceSeq.`,
        quarantined: false,
      });
    }
    if (!allActiveTargetIds.has(corr.targetId)) {
      pushFinding({
        code: 'BROKEN_CORRECTION_LINK',
        severity: 'WARNING',
        collection: 'corrections',
        recordId: corr.id,
        recordIndex: idx,
        occurredAt: corr.occurredAt,
        title: 'Target koreksi tidak ditemukan',
        message: `Koreksi merujuk catatan ${corr.targetId} yang sudah tidak ada di riwayat maupun log hapus.`,
        quarantined: false,
      });
    }
    if (ledgerEvents && ledgerEvents.length > 0 && corr.sourceEventId) {
      const ev = ledgerEventById.get(corr.sourceEventId);
      if (!ev || (corr.sourceSeq !== undefined && ev.seq !== corr.sourceSeq)) {
        pushFinding({
          code: 'BROKEN_CORRECTION_LINK',
          severity: 'WARNING',
          collection: 'corrections',
          recordId: corr.id,
          recordIndex: idx,
          occurredAt: corr.occurredAt,
          title: 'Urutan event sumber koreksi berbeda',
          message: `Referensi event ${corr.sourceEventId} tidak cocok dengan ledger aktif.`,
          quarantined: false,
        });
      }
    }
  });

  // 11. Mixed Sample Data Check
  const transactionalRows: Array<{ isSample?: boolean }> = [
    ...(payload.purchaseRecords || []),
    ...(payload.stockMovements || []),
    ...(payload.salesRecords || []),
    ...(payload.expenses || []),
    ...(payload.deposits || []),
    ...(payload.ownerWithdrawals || []),
    ...(payload.otherIncomes || []),
  ];
  const hasSample = transactionalRows.some((r) => Boolean(r?.isSample));
  const hasLive = transactionalRows.some((r) => !r?.isSample);
  if (hasSample && hasLive) {
    pushFinding({
      code: 'MIXED_SAMPLE_DATA',
      severity: 'WARNING',
      collection: 'document',
      title: 'Data contoh tercampur dengan transaksi asli',
      message: 'Ditemukan transaksi isSample bersama data operasional asli. Bersihkan data contoh jika tidak diperlukan.',
      quarantined: false,
    });
  }

  // 12. Ledger Event Sequence Gaps (if provided)
  if (ledgerEvents && ledgerEvents.length > 1) {
    const seqs = ledgerEvents.map((e) => e.seq).sort((a, b) => a - b);
    for (let i = 1; i < seqs.length; i++) {
      if (seqs[i] !== seqs[i - 1] + 1) {
        pushFinding({
          code: 'SEQUENCE_GAP',
          severity: 'WARNING',
          collection: 'ledgerEvents',
          recordId: ledgerEvents[i]?.id,
          title: 'Celah urutan event ledger',
          message: `Urutan ledger melompat dari seq ${seqs[i - 1]} ke ${seqs[i]}.`,
          quarantined: false,
        });
        break;
      }
    }
  }

  const criticalCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length;
  const infoCount = findings.filter((f) => f.severity === 'INFO').length;
  const quarantinedCount = Object.values(quarantinedIndices).reduce((sum, set) => sum + set.size, 0);

  const status: ForensicAuditReport['status'] =
    criticalCount > 0 ? 'ANOMALI_KRITIS' : warningCount > 0 ? 'PERLU_DIPERIKSA' : 'BERSIH';

  return {
    auditedAt: options?.auditedAt || new Date().toISOString(),
    status,
    checksumStatus,
    totalRecordsChecked,
    criticalCount,
    warningCount,
    infoCount,
    quarantinedCount,
    findings,
    findingsByRecordId,
    quarantinedIndices,
    adjustedSalesSoldUnits,
  };
}

/**
 * Membersihkan payload dari catatan korup/ganda hasil karantina forensik dan menormalisasi
 * rumus turunan (mis. totalAmount pemasukan lain = nominal * quantity) tanpa memutasi state React.
 */
export function sanitizePayloadForCalculation(
  payload: TokoSakalaPayload,
  catalog?: readonly CatalogProduct[],
  precomputedReport?: ForensicAuditReport
): { sanitized: TokoSakalaPayload; report: ForensicAuditReport } {
  const report = precomputedReport ?? runForensicAudit(payload, catalog);
  const q = report.quarantinedIndices;
  const adjSales = report.adjustedSalesSoldUnits || {};

  const filterIdx = <T>(arr: readonly T[] | undefined, bad: Set<number>): T[] =>
    (arr || []).filter((_, idx) => !bad.has(idx));

  const otherIncomes = filterIdx(payload.otherIncomes, q.otherIncomes).map((inc) => ({
    ...inc,
    totalAmount: inc.nominal * inc.quantity,
  }));

  const deposits = filterIdx(payload.deposits, q.deposits).map((dep) => ({
    ...dep,
    discrepancy: dep.receivedAmount - dep.expectedAmount,
  }));

  const salesRecords = (payload.salesRecords || []).flatMap((sale, origIdx) => {
    if (q.salesRecords.has(origIdx)) return [];
    const correctedUnits = adjSales[origIdx];
    if (correctedUnits !== undefined) {
      return [
        {
          ...sale,
          soldUnits: correctedUnits,
          totalSalesValue: correctedUnits * sale.unitSellingPrice,
        },
      ];
    }
    return [sale];
  });

  const sanitized: TokoSakalaPayload = {
    ...payload,
    products: filterIdx(payload.products, q.products),
    purchaseRecords: filterIdx(payload.purchaseRecords, q.purchaseRecords),
    stockMovements: filterIdx(payload.stockMovements, q.stockMovements),
    salesRecords,
    expenses: filterIdx(payload.expenses, q.expenses),
    otherIncomes,
    deposits,
    ownerWithdrawals: filterIdx(payload.ownerWithdrawals, q.ownerWithdrawals),
    closedPeriods: filterIdx(payload.closedPeriods, q.closedPeriods),
  };

  return { sanitized, report };
}
