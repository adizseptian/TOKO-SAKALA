import type { AppEvent, Product } from '@/domain/event';
import { sanitizePayloadForCalculation } from '@/domain/forensic-audit';
import type { EngineInput, EngineOutput, InitialProductPool } from '@/engine/contract';
import { calculate } from '@/engine/v1/calculate';
import type { ClosedPeriodRecord, TokoSakalaPayload, ProductCategory } from '@/storage/types';

export interface CatalogProduct {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string;
  packSize: number;
  costPerPack: number | null;
  sellingPricePerUnit: number;
  icon: string;
  active?: boolean;
  discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  discountPerUnit?: number | null;
}

/**
 * Cek apakah rentang tanggal [startDateStr, endDateStr] memuat nama hari tertentu (misal: "Jumat").
 */
export function hasDayInInterval(startDateStr: string, endDateStr: string, targetDayName: string): boolean {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const targetDayIdx = dayNames.indexOf(targetDayName);
  if (targetDayIdx === -1) return false;

  const diffDays = Math.abs(end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays >= 7) return true;

  const current = new Date(Math.min(start.getTime(), end.getTime()));
  const targetEnd = new Date(Math.max(start.getTime(), end.getTime()));
  current.setHours(0, 0, 0, 0);
  targetEnd.setHours(23, 59, 59, 999);

  while (current <= targetEnd) {
    if (current.getDay() === targetDayIdx) {
      return true;
    }
    current.setDate(current.getDate() + 1);
  }
  return false;
}

export interface StoreFinancialSummary {
  engineOutput: EngineOutput;
  /** Total unit seluruh stok yang tersedia/masuk pada periode berjalan (pcs) */
  totalStockUnits: number;
  /** Potensi Jual total stock pada periode yang berjalan */
  totalStockRetailPotential: number;
  /** Nilai penjualan dari cek sisa stok (Sebelum diskon) */
  grossSales: { min: number; max: number };
  /** Penjualan setelah diskon: Σ terjual × harga jual − Diskon */
  untungKotor: { min: number; max: number };
  /** Omzet Bersih Toko = Potensi Jual total stock pada periode berjalan + Pemasukan - Biaya Operasional - Barang Rusak - Diskon - Barang Sisa */
  omzetBersih: { min: number; max: number };
  /** Saldo Akhir Toko = Potensi Jual total stock pada periode berjalan + Pemasukan - Biaya Operasional - Barang Rusak - Diskon - Barang Sisa */
  saldoAkhirToko: number;
  /** Total potongan diskon hari tertentu */
  discountTotal: { min: number; max: number };
  /** Total diskon yang diisi manual pada cek stok */
  manualDiscountTotal: number;
  hasDiscountReview: boolean;
  /** Modal barang terjual (HPP dengan modal terbaru) */
  cogsKnown: number;
  modalKembali: number;
  /** Laba setelah modal = Omzet Bersih - modal barang terjual (hanya di Laporan) */
  labaSetelahModal: { min: number; max: number } | null;
  /** Laba setelah modal dan rugi barang rusak = Laba Setelah Modal - nilai modal barang rusak */
  labaSetelahModalDanRusak: { min: number; max: number } | null;
  grossProfit: { min: number; max: number } | null;
  /** Total seluruh biaya operasional + diskon manual toko */
  expensesTotal: number;
  /** Biaya operasional murni (tanpa diskon manual) */
  expensesOperational: number;
  /** Biaya dari laci kasir */
  expensesLaci: number;
  /** Biaya dari luar laci / uang pribadi */
  expensesOther: number;
  /** Total pemasukan lain (misal: jasa seduh mie) */
  otherIncomeTotal: number;
  /** Nilai modal rugi barang rusak */
  damageLossTotal: number;
  /** Jumlah fisik barang rusak (pcs) */
  damageUnits: number;
  /** Nilai barang rusak dihitung berdasarkan harga jual satuan (pcs × harga jual) */
  damageLossRetailTotal: number;
  /** Nilai jual seluruh sisa barang fisik (Σ stok tersedia × harga jual satuan) */
  sisaBarangRetail: number;
  /** Acuan setoran bersih setelah biaya operasional, diskon, barang rusak & sisa barang */
  netAfterOpsAndDamage: number;
  /** Kelebihan setoran dari target setoran (bersifat informasional saja, tidak mengurangi siklus berikutnya) */
  depositSurplus: number;
  /** Saldo Akhir Toko (sama dengan Omzet Bersih pada rumus periode berjalan) */
  untungBersih: { min: number; max: number } | null;
  netProfit: { min: number; max: number } | null;
  /** Setoran yang harus diserahkan pada siklus berjalan (tanpa membawa selisih periode/siklus sebelumnya). */
  expectedDeposit: number;
  /** Kewajiban setoran periode aktif = max(0, omzetBersih). */
  cumulativeExpectedDeposit: number;
  /** Akumulasi expectedAmount dari setoran yang sudah tercatat di periode aktif. */
  previousExpectedTotal: number;
  /** Kewajiban setoran baru sejak setoran sebelumnya pada periode aktif (tanpa carry-forward selisih lama). */
  runningExpectedDeposit: number;
  /** Nilai expectedAmount pada setoran terakhir, untuk acuan saat tidak ada kewajiban baru. */
  lastDepositExpectedAmount: number;
  /** True jika ada kewajiban setoran baru sejak setoran sebelumnya. */
  hasNewDepositDue: boolean;
  /** Total setoran yang sudah diterima dari mitra di periode aktif */
  totalDeposits: number;
  /** Sisa disetor pada siklus berjalan */
  remainingDeposit: number;
  /** Selisih setoran informasional (Diterima - Seharusnya) */
  depositDiscrepancy: number;
  /** Total belanja keseluruhan di periode aktif */
  totalPurchases: number;
  /** Belanja yang dibayar dari uang setoran ("Untung bersih toko") */
  purchasesFromSetoran: number;
  /** Pengambilan pribadi oleh pemilik */
  ownerWithdrawalsTotal: number;
  /** Uang di tangan (Setoran diterima - Belanja dari setoran - Pengambilan pribadi) */
  cashInHand: number;
  uangDiTangan: number;
  isCashInHandCalculable: boolean;
  /** Uang kas murni Mitra ke Owner tanpa potongan modal belanja (Setoran diterima - Pengambilan pribadi) */
  mitraCashInHand: number;
  isMitraCashInHandCalculable: boolean;
  /** Sisa dana belanja (Modal kembali - Total belanja) */
  remainingShoppingBudget: number;
  sisaDanaBelanjaUntung: number;
  sisaDanaBelanja: number;
  /** Status kepastian angka keuangan menyeluruh (termasuk modal & laba) */
  certainty: 'PASTI' | 'PERLU_DIPERIKSA' | 'BELUM_DIKETAHUI';
  /** Satu alasan utama badge/chip peringatan keuangan menyeluruh */
  reviewReason: string | null;
  /** Status kepastian nominal setoran mitra (tidak terpengaruh modal beli barang) */
  depositCertainty: 'PASTI' | 'PERLU_DIPERIKSA' | 'BELUM_DIKETAHUI';
  /** Alasan utama jika nominal setoran mitra perlu diperiksa */
  depositReviewReason: string | null;
  /** Total item barang fisik yang tersedia di toko menurut catatan */
  totalAvailableUnits: number;
  /** Nilai aset barang fisik di toko menurut modal yang diketahui */
  knownInventoryValue: number;
  /** Nilai jual seluruh stok tersedia jika habis terjual (Σ stok tersedia × harga jual satuan) */
  totalRetailInventoryValue: number;
  /** Map sisa stok per produk menurut catatan */
  stockByProduct: Map<string, {
    availableUnits: number;
    lastObservedUnits: number | null;
    unitsSold: number;
    latestUnitCost: number | null;
    checkCount: number;
  }>;
}

export interface BuildEngineInputOptions {
  initialPools?: InitialProductPool[];
  skipSanitize?: boolean;
}

export function findActiveCutoffClosedPeriod(
  closedPeriods: readonly ClosedPeriodRecord[] | undefined,
  asOfMs: number
): ClosedPeriodRecord | null {
  const sorted = [...(closedPeriods || [])]
    .filter((cp) => Number.isFinite(Date.parse(cp.periodStart)) && Number.isFinite(Date.parse(cp.periodEnd)))
    .sort((a, b) => Date.parse(a.periodEnd) - Date.parse(b.periodEnd));
  if (sorted.length === 0) return null;

  const enclosing = sorted.find(
    (cp) => asOfMs >= Date.parse(cp.periodStart) && asOfMs <= Date.parse(cp.periodEnd)
  );
  const limitMs = enclosing ? Date.parse(enclosing.periodStart) : asOfMs;
  const prior = sorted.filter((cp) => Date.parse(cp.periodEnd) < limitMs);
  return prior.length > 0 ? prior[prior.length - 1] : null;
}

export function slicePayloadWindow(
  payload: TokoSakalaPayload,
  minExclusiveMs: number,
  maxInclusiveMs: number
): TokoSakalaPayload {
  const inWindow = (iso: string) => {
    const t = Date.parse(iso);
    return Number.isFinite(t) && t > minExclusiveMs && t <= maxInclusiveMs;
  };
  return {
    ...payload,
    purchaseRecords: (payload.purchaseRecords || []).filter((r) => inWindow(r.occurredAt)),
    stockMovements: (payload.stockMovements || []).filter((r) => inWindow(r.occurredAt)),
    salesRecords: (payload.salesRecords || []).filter((r) => inWindow(r.occurredAt)),
    expenses: (payload.expenses || []).filter((r) => inWindow(r.occurredAt)),
    otherIncomes: (payload.otherIncomes || []).filter((r) => inWindow(r.occurredAt)),
    deposits: (payload.deposits || []).filter((r) => inWindow(r.occurredAt)),
    ownerWithdrawals: (payload.ownerWithdrawals || []).filter((r) => inWindow(r.occurredAt)),
  };
}

export function computeDiscountInWindow(
  sanitized: TokoSakalaPayload,
  _catalog: readonly CatalogProduct[],
  minExclusiveMs: number,
  maxInclusiveMs: number
): { min: number; max: number; hasDiscountReview: boolean } {
  let manualDiscountTotal = 0;

  (sanitized.expenses || []).forEach((exp) => {
    if (exp.expenseCategory !== 'DISKON') return;
    const ms = Date.parse(exp.occurredAt);
    if (!Number.isFinite(ms)) return;
    if (ms > minExclusiveMs && ms <= maxInclusiveMs) {
      manualDiscountTotal += Math.max(0, Math.trunc(exp.amount || 0));
    }
  });

  // Diskon terkonsolidasi ke Biaya/Pengeluaran dan berlaku kapan saja tanpa kunci hari tertentu
  return { min: manualDiscountTotal, max: manualDiscountTotal, hasDiscountReview: false };
}

export interface StockDeductionRequest {
  productId: string;
  quantity: number;
  occurredAt?: string;
  label?: string;
}

export type StockValidationResult =
  | { ok: true }
  | {
      ok: false;
      productId: string;
      productName: string;
      availableUnits: number;
      requestedUnits: number;
      message: string;
    };

/**
 * Validasi keras (hard constraint): menolak transaksi keluar/rusak/penjualan apabila melebihi stok tersedia yang valid.
 */
export function validateStockDeductionsAllowed(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  deductions: readonly StockDeductionRequest[],
): StockValidationResult {
  if (deductions.length === 0) return { ok: true };
  const catalogById = new Map(catalog.map((c) => [c.id, c]));
  const aggregated = new Map<string, { requested: number; asOfIso?: string; label?: string }>();

  for (const req of deductions) {
    const qty = Math.trunc(req.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      const name = catalogById.get(req.productId)?.name || 'Produk';
      return {
        ok: false,
        productId: req.productId,
        productName: name,
        availableUnits: 0,
        requestedUnits: qty,
        message: `Jumlah keluar untuk ${name} harus lebih dari 0 pcs.`,
      };
    }
    const prev = aggregated.get(req.productId);
    aggregated.set(req.productId, {
      requested: (prev?.requested ?? 0) + qty,
      asOfIso: req.occurredAt ?? prev?.asOfIso,
      label: req.label ?? prev?.label,
    });
  }

  for (const [productId, req] of aggregated.entries()) {
    const product = catalogById.get(productId);
    const productName = product?.name || productId;
    const summary = runStoreFinancialEngine(payload, catalog, req.asOfIso);
    const availableUnits = summary.stockByProduct.get(productId)?.availableUnits ?? 0;

    if (availableUnits <= 0) {
      return {
        ok: false,
        productId,
        productName,
        availableUnits: 0,
        requestedUnits: req.requested,
        message: `Stok ${productName} saat ini 0 pcs. ${req.label || 'Pengurangan stok'} ditolak karena stok kosong.`,
      };
    }

    if (req.requested > availableUnits) {
      return {
        ok: false,
        productId,
        productName,
        availableUnits,
        requestedUnits: req.requested,
        message: `Stok ${productName} tidak mencukupi: tersedia ${availableUnits} pcs, sedangkan tercatat ${req.requested} pcs keluar.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Mengubah payload hasil proyeksi event ledger Neon TOKO SAKALA
 * menjadi urutan kejadian domain (AppEvent[]) yang valid dan memanggil mesin hitung calculate().
 */
export function buildEngineInputFromPayload(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  asOfTime?: string,
  options?: BuildEngineInputOptions
): EngineInput {
  const effectivePayload = options?.skipSanitize
    ? payload
    : sanitizePayloadForCalculation(payload, catalog).sanitized;
  const asOf = asOfTime || new Date().toISOString();

  // 1. Daftar produk
  const products: Product[] = catalog.map((p) => ({
    id: p.id,
    name: p.name,
    sellingPrice: p.sellingPricePerUnit,
    active: p.active ?? true,
  }));

  const events: AppEvent[] = [];
  const productHasBaseline = new Set<string>();
  for (const initPool of options?.initialPools ?? []) {
    if (initPool.knownUnits + initPool.unknownUnits > 0 || initPool.lastObservedUnits !== null) {
      productHasBaseline.add(initPool.productId);
    }
  }

  // 2. Kumpulkan mutasi pembelian belanja (purchase)
  (effectivePayload.purchaseRecords || []).forEach((purch) => {
    const rawSource = String(purch.sourceMoney ?? 'SETORAN');
    const sourceMoney: 'SETORAN' | 'PRIBADI' =
      rawSource === 'PERSONAL' || rawSource === 'PRIBADI' ? 'PRIBADI' : 'SETORAN';

    events.push({
      id: purch.id,
      seq: 0,
      occurredAt: purch.occurredAt,
      type: 'purchase',
      productId: purch.productId,
      packs: Math.max(1, purch.packs),
      unitsPerPack: Math.max(1, purch.unitsPerPack),
      totalCost: purch.totalCost,
      sourceMoney,
    });
  });

  // 3. Kumpulkan mutasi sisa stok & susut (stockMovements)
  const sortedMovements = [...(effectivePayload.stockMovements || [])].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  );
  const purchaseMovementMatches = new Map<string, number>();
  for (const purchase of effectivePayload.purchaseRecords || []) {
    const key = `${purchase.productId}|${Date.parse(purchase.occurredAt)}|${purchase.packs * purchase.unitsPerPack}`;
    purchaseMovementMatches.set(key, (purchaseMovementMatches.get(key) || 0) + 1);
  }

  for (const mov of sortedMovements) {
    if (mov.type === 'IN_PURCHASE') {
      const key = `${mov.productId}|${Date.parse(mov.occurredAt)}|${mov.quantity}`;
      const matches = purchaseMovementMatches.get(key) || 0;
      const representedByPurchase = matches > 0;
      if (representedByPurchase) purchaseMovementMatches.set(key, matches - 1);
      productHasBaseline.add(mov.productId);
      if (!representedByPurchase && mov.quantity > 0) {
        events.push({
          id: mov.id,
          seq: 0,
          occurredAt: mov.occurredAt,
          type: 'stock_in',
          productId: mov.productId,
          units: mov.quantity,
        });
      }
    } else if (mov.type === 'CHECK_ADJUSTMENT') {
      const hasPurchasesBefore = (effectivePayload.purchaseRecords || []).some(
        (pr) => pr.productId === mov.productId && Date.parse(pr.occurredAt) <= Date.parse(mov.occurredAt)
      );

      if (!productHasBaseline.has(mov.productId) && !hasPurchasesBefore) {
        events.push({
          id: mov.id,
          seq: 0,
          occurredAt: mov.occurredAt,
          type: 'opening_stock',
          productId: mov.productId,
          units: mov.quantity,
        });
        productHasBaseline.add(mov.productId);
      } else {
        events.push({
          id: mov.id,
          seq: 0,
          occurredAt: mov.occurredAt,
          type: 'stock_check',
          productId: mov.productId,
          observedUnits: mov.quantity,
        });
        productHasBaseline.add(mov.productId);
      }
    } else if (mov.type === 'LOSS_DAMAGE') {
      events.push({
        id: mov.id,
        seq: 0,
        occurredAt: mov.occurredAt,
        type: 'loss',
        productId: mov.productId,
        reason: 'DAMAGE',
        units: Math.max(1, mov.quantity),
      });
    } else if (mov.type === 'LOSS_UNKNOWN') {
      events.push({
        id: mov.id,
        seq: 0,
        occurredAt: mov.occurredAt,
        type: 'loss',
        productId: mov.productId,
        reason: 'UNKNOWN',
        units: Math.max(1, mov.quantity),
      });
    }
  }

  // 4. Kumpulkan pengeluaran operasional toko (expense)
  (effectivePayload.expenses || []).forEach((exp) => {
    const rawSource = String(exp.sourceMoney ?? 'LACI');
    const sourceMoney: 'LACI' | 'PRIBADI' =
      rawSource === 'PERSONAL' || rawSource === 'PRIBADI' ? 'PRIBADI' : 'LACI';

    events.push({
      id: exp.id,
      seq: 0,
      occurredAt: exp.occurredAt,
      type: 'expense',
      description: exp.description,
      amount: exp.amount,
      sourceMoney,
    });
  });

  // 4b. Kumpulkan pemasukan lain (other_income)
  (effectivePayload.otherIncomes || []).forEach((inc) => {
    events.push({
      id: inc.id,
      seq: 0,
      occurredAt: inc.occurredAt,
      type: 'other_income',
      description: `${inc.name} (${inc.quantity}x)`,
      amount: inc.totalAmount,
    });
  });

  // 5. Kumpulkan setoran kas mitra (deposit)
  (effectivePayload.deposits || []).forEach((dep) => {
    const legacyDeposit = dep as typeof dep & { amount?: number };
    events.push({
      id: dep.id,
      seq: 0,
      occurredAt: dep.occurredAt,
      type: 'deposit',
      amount: dep.receivedAmount ?? legacyDeposit.amount ?? 0,
    });
  });

  // Urutkan seluruh kejadian secara kronologis dan berikan seq sekuensial
  events.sort((a, b) => {
    const diff = Date.parse(a.occurredAt) - Date.parse(b.occurredAt);
    if (diff !== 0) return diff;
    const priority = (type: string) => {
      switch (type) {
        case 'opening_stock': return 1;
        case 'purchase': return 2;
        case 'stock_in': return 3;
        case 'loss': return 4;
        case 'stock_check': return 5;
        case 'other_income': return 6;
        case 'expense': return 6;
        case 'deposit': return 7;
        default: return 9;
      }
    };
    return priority(a.type) - priority(b.type);
  });

  events.forEach((ev, idx) => {
    ev.seq = idx + 1;
  });

  return {
    products,
    events,
    asOf,
    ...(options?.initialPools ? { initialPools: options.initialPools } : {}),
  };
}

export function extractInitialPoolsFromEngine(output: EngineOutput): InitialProductPool[] {
  return output.products.map((p) => ({
    productId: p.productId,
    knownUnits: p.knownCostUnits,
    knownValue: p.knownInventoryValue,
    unknownUnits: p.unknownCostUnits,
    lastObservedUnits: p.lastObservedUnits,
  }));
}

/**
 * Menghitung ringkasan kondisi keuangan toko sesungguhnya dari event domain
 * dengan isolasi siklus Tutup Periode dan tanpa membawa selisih setoran ke periode berikutnya.
 */
export function runStoreFinancialEngine(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  asOfTime?: string
): StoreFinancialSummary {
  const { sanitized } = sanitizePayloadForCalculation(payload, catalog);
  const effectiveAsOfIso = asOfTime || new Date().toISOString();
  const asOfMs = asOfTime ? Date.parse(asOfTime) : Infinity;

  // Isolasi Tutup Periode: periode yang sudah ditutup tidak berjalan / memengaruhi periode berikutnya,
  // hanya stok fisik tersisa yang terbawa sebagai stok awal periode aktif.
  const cutoffClosed = findActiveCutoffClosedPeriod(sanitized.closedPeriods, asOfMs);
  const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;

  let initialPools: InitialProductPool[] | undefined;
  let activePayload = sanitized;
  if (Number.isFinite(cutoffMs)) {
    const preCutoffIso = new Date(cutoffMs).toISOString();
    const preEngine = calculate(
      buildEngineInputFromPayload(sanitized, catalog, preCutoffIso, { skipSanitize: true })
    );
    initialPools = extractInitialPoolsFromEngine(preEngine);
    activePayload = slicePayloadWindow(sanitized, cutoffMs, asOfMs);
  } else if (Number.isFinite(asOfMs)) {
    activePayload = slicePayloadWindow(sanitized, -Infinity, asOfMs);
  }

  const engineInput = buildEngineInputFromPayload(activePayload, catalog, effectiveAsOfIso, {
    initialPools,
    skipSanitize: true,
  });
  const engineOutput = calculate(engineInput);

  const grossSales = engineOutput.totals.salesRevenue;
  const cogsKnown = engineOutput.totals.costOfGoodsSoldKnown;
  const modalKembali = cogsKnown;
  const rawAllExpensesTotal = engineOutput.totals.expenses;
  const otherIncomeTotal = engineOutput.totals.otherIncome;
  const damageLossTotal = engineOutput.totals.damageLossKnown;
  const damageUnits = engineOutput.totals.damageUnits;
  const damageLossRetailTotal = engineOutput.totals.damageLossRetail;

  // Hitung Diskon dari Biaya / Pengeluaran (kategori DISKON, berlaku kapan saja tanpa tergantung hari)
  const discRes = computeDiscountInWindow(sanitized, catalog, cutoffMs, asOfMs);
  const discountTotal = { min: discRes.min, max: discRes.max };
  const manualDiscountTotal = discountTotal.min;
  const hasDiscountReview = false;
  const expensesOperational = Math.max(0, rawAllExpensesTotal - manualDiscountTotal);

  // Penjualan setelah diskon
  const untungKotor = {
    min: Math.max(0, grossSales.min - discountTotal.max),
    max: Math.max(0, grossSales.max - discountTotal.min),
  };

  // Biaya laci & luar laci dalam jendela aktif (mencakup operasional maupun diskon)
  let expensesLaci = 0;
  (activePayload.expenses || []).forEach((e) => {
    if (Date.parse(e.occurredAt) <= asOfMs) {
      if (e.sourceMoney === 'LACI' || String(e.sourceMoney) === 'STORE') {
        expensesLaci += e.amount;
      }
    }
  });

  // Aturan 2: Gabungkan nilai diskon manual ke biaya operasional / pengeluaran tanpa menghitung dua kali
  const expensesTotal = expensesOperational + manualDiscountTotal;
  const expensesOther = Math.max(0, expensesTotal - expensesLaci);

  // Hitung sisa stok fisik & nilai jualnya (sisaBarang)
  let totalAvailableUnits = 0;
  let knownInventoryValue = 0;
  let totalRetailInventoryValue = 0;
  const sellingPriceById = new Map(catalog.map((c) => [c.id, c.sellingPricePerUnit]));
  const stockByProduct = new Map<
    string,
    {
      availableUnits: number;
      lastObservedUnits: number | null;
      unitsSold: number;
      latestUnitCost: number | null;
      checkCount: number;
    }
  >();

  engineOutput.products.forEach((p) => {
    totalAvailableUnits += p.availableUnits;
    knownInventoryValue += p.knownInventoryValue;
    const unitSellPrice = sellingPriceById.get(p.productId) ?? 0;
    totalRetailInventoryValue += p.availableUnits * unitSellPrice;
    const checkCount = (activePayload.stockMovements || []).filter(
      (m) => m.productId === p.productId && m.type === 'CHECK_ADJUSTMENT'
    ).length;

    stockByProduct.set(p.productId, {
      availableUnits: p.availableUnits,
      lastObservedUnits: p.lastObservedUnits,
      unitsSold: p.unitsSold,
      latestUnitCost: p.latestUnitCost ?? null,
      checkCount,
    });
  });

  const totalStockUnits = engineOutput.totals.totalStockUnits;
  const totalStockRetailPotential = engineOutput.totals.totalStockRetailPotential;
  const sisaBarangRetail = totalRetailInventoryValue;

  // Rumus inti:
  // Omzet Bersih Toko = Potensi Jual total stock pada periode berjalan + Pemasukan - Biaya Operasional - Barang Rusak - Diskon - Barang Sisa
  const omzetBersih = {
    min:
      totalStockRetailPotential +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.max -
      damageLossRetailTotal -
      sisaBarangRetail,
    max:
      totalStockRetailPotential +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.min -
      damageLossRetailTotal -
      sisaBarangRetail,
  };

  const previousDeposits = (activePayload.deposits || [])
    .filter((d) => Date.parse(d.occurredAt) <= asOfMs)
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));

  const totalDeposits = engineOutput.totals.totalDeposits;

  // Saldo Akhir Toko = Omzet Bersih - Setoran Mitra (boleh positif/surplus maupun negatif/minus)
  const saldoAkhirToko = omzetBersih.min - totalDeposits;
  const untungBersih = {
    min: omzetBersih.min,
    max: omzetBersih.max,
  };

  // Laba Kotor Operasional = Penjualan - Modal Terjual
  const grossProfit =
    engineOutput.totals.profit !== null
      ? {
          min: grossSales.min - cogsKnown,
          max: grossSales.max - cogsKnown,
        }
      : null;

  const netProfit =
    grossProfit !== null
      ? {
          min: grossProfit.min - expensesOperational - discountTotal.max + otherIncomeTotal,
          max: grossProfit.max - expensesOperational - discountTotal.min + otherIncomeTotal,
        }
      : null;

  // Laba setelah modal = Omzet Bersih − modal barang terjual (hanya di Laporan)
  const labaSetelahModal = {
    min: omzetBersih.min - cogsKnown,
    max: omzetBersih.max - cogsKnown,
  };

  const labaSetelahModalDanRusak = {
    min: labaSetelahModal.min - damageLossTotal,
    max: labaSetelahModal.max - damageLossTotal,
  };

  // Aturan 4: Selisih lebih atau kurang pada setoran mitra bersifat informasional dan
  // TIDAK terbawa ke kewajiban setoran siklus berikutnya.
  const cumulativeExpectedDeposit = Math.max(0, omzetBersih.min);
  const previousExpectedTotal = previousDeposits.reduce((sum, d) => sum + (d.expectedAmount ?? 0), 0);
  const lastDepositExpectedAmount = previousDeposits.length
    ? previousDeposits[previousDeposits.length - 1].expectedAmount
    : 0;

  let runningExpectedDeposit = cumulativeExpectedDeposit;
  if (previousDeposits.length > 0) {
    const lastDeposit = previousDeposits[previousDeposits.length - 1];
    const lastDepositMs = Date.parse(lastDeposit.occurredAt);
    const atLastDepEngine = calculate(
      buildEngineInputFromPayload(
        slicePayloadWindow(sanitized, cutoffMs, lastDepositMs),
        catalog,
        lastDeposit.occurredAt,
        { initialPools, skipSanitize: true }
      )
    );
    const postDepPools = extractInitialPoolsFromEngine(atLastDepEngine);
    const postDepPayload = slicePayloadWindow(sanitized, lastDepositMs, asOfMs);
    const postDepEngine = calculate(
      buildEngineInputFromPayload(postDepPayload, catalog, effectiveAsOfIso, {
        initialPools: postDepPools,
        skipSanitize: true,
      })
    );
    let postDepEndingRetail = 0;
    postDepEngine.products.forEach((p) => {
      postDepEndingRetail += p.availableUnits * (sellingPriceById.get(p.productId) ?? 0);
    });
    // postDepEngine.totals.expenses sudah mencakup biaya operasional & kategori DISKON pada jendela pasca-setoran
    const postDepStockRetailPotential = postDepEngine.totals.totalStockRetailPotential;
    const postDepOmzet =
      postDepStockRetailPotential +
      postDepEngine.totals.otherIncome -
      postDepEngine.totals.expenses -
      postDepEngine.totals.damageLossRetail -
      postDepEndingRetail;
    runningExpectedDeposit = Math.max(0, postDepOmzet);
  }

  const hasNewDepositDue = runningExpectedDeposit > 0;
  const expectedDeposit = hasNewDepositDue
    ? runningExpectedDeposit
    : previousDeposits.length > 0
      ? lastDepositExpectedAmount
      : cumulativeExpectedDeposit;
  const remainingDeposit = runningExpectedDeposit;

  // Selisih setoran informasional: pada periode aktif = Diterima - Omzet Bersih Seharusnya
  const depositDiscrepancy =
    previousDeposits.length > 0 && !hasNewDepositDue
      ? previousDeposits[previousDeposits.length - 1].receivedAmount -
        previousDeposits[previousDeposits.length - 1].expectedAmount
      : totalDeposits - cumulativeExpectedDeposit;
  const depositSurplus = Math.max(0, totalDeposits - cumulativeExpectedDeposit);
  const netAfterOpsAndDamage = cumulativeExpectedDeposit;

  // Belanja (dalam jendela aktif)
  let totalPurchases = 0;
  let purchasesFromSetoran = 0;
  (activePayload.purchaseRecords || []).forEach((p) => {
    if (Date.parse(p.occurredAt) <= asOfMs) {
      totalPurchases += p.totalCost;
      if (p.sourceMoney === 'SETORAN' || String(p.sourceMoney) === 'STORE') {
        purchasesFromSetoran += p.totalCost;
      }
    }
  });

  // Pengambilan pribadi (dalam jendela aktif)
  let ownerWithdrawalsTotal = 0;
  (activePayload.ownerWithdrawals || []).forEach((w) => {
    if (Date.parse(w.occurredAt) <= asOfMs) {
      ownerWithdrawalsTotal += w.amount;
    }
  });

  // Uang di tangan = setoran diterima − belanja bersumber "Untung bersih toko" − pengambilan pribadi
  const cashInHand = totalDeposits - purchasesFromSetoran - ownerWithdrawalsTotal;
  const uangDiTangan = cashInHand;
  const isCashInHandCalculable = totalDeposits > 0;
  const mitraCashInHand = totalDeposits - ownerWithdrawalsTotal;
  const isMitraCashInHandCalculable = totalDeposits > 0 || ownerWithdrawalsTotal > 0;

  const remainingShoppingBudget = modalKembali - totalPurchases;
  const sisaDanaBelanjaUntung = omzetBersih.min - purchasesFromSetoran;
  const sisaDanaBelanja = sisaDanaBelanjaUntung;

  // Cari satu alasan utama bila kepastian keuangan menyeluruh bukan PASTI
  const certainty = engineOutput.totals.certainty;
  let reviewReason: string | null = null;

  if (certainty !== 'PASTI') {
    if (engineOutput.issues.some((i) => i.code === 'UNKNOWN_MODAL_SOLD')) {
      reviewReason = 'Modal belum diketahui';
    } else if (engineOutput.issues.some((i) => i.code === 'PRODUCT_NOT_CHECKED')) {
      reviewReason = 'Cek sisa belum lengkap';
    } else if (engineOutput.issues.some((i) => i.code === 'MIXED_SELLING_PRICE')) {
      reviewReason = 'Harga berubah';
    } else if (engineOutput.issues.some((i) => i.code === 'STOCK_EXCESS')) {
      reviewReason = 'Sisa melebihi catatan';
    } else if (engineOutput.issues.length > 0) {
      reviewReason = engineOutput.issues[0].message;
    }
  }

  // Kepastian setoran mitra terpisah dari kelengkapan modal beli barang
  const depositCertainty = engineOutput.totals.depositCertainty;
  let depositReviewReason: string | null = null;

  if (depositCertainty !== 'PASTI') {
    const depositIssues = engineOutput.issues.filter((i) => i.code !== 'UNKNOWN_MODAL_SOLD');
    if (depositIssues.some((i) => i.code === 'PRODUCT_NOT_CHECKED')) {
      depositReviewReason = 'Cek sisa belum lengkap';
    } else if (depositIssues.some((i) => i.code === 'MIXED_SELLING_PRICE')) {
      depositReviewReason = 'Harga berubah';
    } else if (depositIssues.some((i) => i.code === 'STOCK_EXCESS')) {
      depositReviewReason = 'Sisa melebihi catatan';
    } else if (depositIssues.length > 0) {
      depositReviewReason = depositIssues[0].message;
    } else {
      depositReviewReason = 'Ada penyesuaian kas atau data stok yang perlu diperiksa';
    }
  }

  return {
    engineOutput,
    totalStockUnits,
    totalStockRetailPotential,
    grossSales,
    untungKotor,
    omzetBersih,
    saldoAkhirToko,
    discountTotal,
    manualDiscountTotal,
    hasDiscountReview,
    cogsKnown,
    modalKembali,
    labaSetelahModal,
    labaSetelahModalDanRusak,
    grossProfit,
    expensesTotal,
    expensesOperational,
    expensesLaci,
    expensesOther,
    otherIncomeTotal,
    damageLossTotal,
    damageUnits,
    damageLossRetailTotal,
    sisaBarangRetail,
    netAfterOpsAndDamage,
    depositSurplus,
    untungBersih,
    netProfit,
    expectedDeposit,
    cumulativeExpectedDeposit,
    previousExpectedTotal,
    runningExpectedDeposit,
    lastDepositExpectedAmount,
    hasNewDepositDue,
    totalDeposits,
    remainingDeposit,
    depositDiscrepancy,
    totalPurchases,
    purchasesFromSetoran,
    ownerWithdrawalsTotal,
    cashInHand,
    uangDiTangan,
    isCashInHandCalculable,
    mitraCashInHand,
    isMitraCashInHandCalculable,
    remainingShoppingBudget,
    sisaDanaBelanjaUntung,
    sisaDanaBelanja,
    certainty,
    reviewReason,
    depositCertainty,
    depositReviewReason,
    totalAvailableUnits,
    knownInventoryValue,
    totalRetailInventoryValue,
    stockByProduct,
  };
}

/**
 * Mengambil biaya rata-rata bergerak per pcs dari ledger yang sama dengan ringkasan utama.
 * Nilai null berarti belum ada unit dengan modal yang dapat dibuktikan.
 */
export function getProductAverageUnitCost(
  productId: string,
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[]
): number | null {
  const { sanitized } = sanitizePayloadForCalculation(payload, catalog);
  const engine = calculate(buildEngineInputFromPayload(sanitized, catalog, undefined, { skipSanitize: true }));
  return engine.products.find((product) => product.productId === productId)?.latestUnitCost ?? null;
}

export interface DateRangePeriodSummary {
  totalStockUnits: number;
  totalStockRetailPotential: number;
  untungKotor: { min: number; max: number };
  omzetBersih: { min: number; max: number };
  saldoAkhirToko: number;
  grossSales: { min: number; max: number };
  soldUnits: number;
  soldUnitsByProduct: Record<string, { soldUnits: number; grossSales: number; checkCount: number }>;
  discountTotal: { min: number; max: number };
  manualDiscountTotal: number;
  depositsCount: number;
  depositsTotal: number;
  expensesTotal: number;
  expensesOperational: number;
  expensesLaciTotal: number;
  otherIncomeTotal: number;
  ownerWithdrawalsTotal: number;
  cashInHandPure: number;
  purchasesTotal: number;
  purchasesFromSetoran: number;
  damageUnits: number;
  damageLossRetailTotal: number;
  sisaBarangUnits: number;
  sisaBarangRetail: number;
  netAfterOpsAndDamage: number;
  expectedDeposit: number;
  depositDiscrepancy: number;
  untungBersih: { min: number; max: number };
}

/**
 * Menghitung ringkasan keuangan toko strictly untuk rentang waktu spesifik (Hari, Minggu, Bulan, Tahun)
 * menggunakan satu sumber kebenaran mesin hitung `calculate()` dan batas isolasi `Tutup Periode`.
 */
export function calculatePeriodSummary(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  startDate: string | Date,
  endDate: string | Date
): DateRangePeriodSummary {
  const { sanitized } = sanitizePayloadForCalculation(payload, catalog);
  const startMs = typeof startDate === 'string' ? Date.parse(startDate) : startDate.getTime();
  const endMs = typeof endDate === 'string' ? Date.parse(endDate) : endDate.getTime();

  const emptySoldByProduct: Record<string, { soldUnits: number; grossSales: number; checkCount: number }> = {};
  for (const prod of catalog) {
    emptySoldByProduct[prod.id] = { soldUnits: 0, grossSales: 0, checkCount: 0 };
  }

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return {
      totalStockUnits: 0,
      totalStockRetailPotential: 0,
      grossSales: { min: 0, max: 0 },
      soldUnits: 0,
      soldUnitsByProduct: emptySoldByProduct,
      discountTotal: { min: 0, max: 0 },
      manualDiscountTotal: 0,
      untungKotor: { min: 0, max: 0 },
      omzetBersih: { min: 0, max: 0 },
      saldoAkhirToko: 0,
      depositsCount: 0,
      depositsTotal: 0,
      expensesTotal: 0,
      expensesOperational: 0,
      expensesLaciTotal: 0,
      otherIncomeTotal: 0,
      ownerWithdrawalsTotal: 0,
      cashInHandPure: 0,
      purchasesTotal: 0,
      purchasesFromSetoran: 0,
      damageUnits: 0,
      damageLossRetailTotal: 0,
      sisaBarangUnits: 0,
      sisaBarangRetail: 0,
      netAfterOpsAndDamage: 0,
      expectedDeposit: 0,
      depositDiscrepancy: 0,
      untungBersih: { min: 0, max: 0 },
    };
  }

  // Isolasi Tutup Periode: abaikan transaksi di dalam/sebelum periode terkunci sebelumnya,
  // hanya bawa stok fisik akhir sebagai stok awal periode aktif.
  const cutoffClosed = findActiveCutoffClosedPeriod(sanitized.closedPeriods, endMs);
  const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;
  const startFloorExclusiveMs = startMs - 1;
  const effectiveExclusiveFloorMs = Number.isFinite(cutoffMs)
    ? Math.max(cutoffMs, startFloorExclusiveMs)
    : startFloorExclusiveMs;

  if (endMs <= effectiveExclusiveFloorMs) {
    return {
      totalStockUnits: 0,
      totalStockRetailPotential: 0,
      grossSales: { min: 0, max: 0 },
      soldUnits: 0,
      soldUnitsByProduct: emptySoldByProduct,
      discountTotal: { min: 0, max: 0 },
      manualDiscountTotal: 0,
      untungKotor: { min: 0, max: 0 },
      omzetBersih: { min: 0, max: 0 },
      saldoAkhirToko: 0,
      depositsCount: 0,
      depositsTotal: 0,
      expensesTotal: 0,
      expensesOperational: 0,
      expensesLaciTotal: 0,
      otherIncomeTotal: 0,
      ownerWithdrawalsTotal: 0,
      cashInHandPure: 0,
      purchasesTotal: 0,
      purchasesFromSetoran: 0,
      damageUnits: 0,
      damageLossRetailTotal: 0,
      sisaBarangUnits: 0,
      sisaBarangRetail: 0,
      netAfterOpsAndDamage: 0,
      expectedDeposit: 0,
      depositDiscrepancy: 0,
      untungBersih: { min: 0, max: 0 },
    };
  }

  let cutoffPools: InitialProductPool[] | undefined;
  if (Number.isFinite(cutoffMs)) {
    const preCutoffEngine = calculate(
      buildEngineInputFromPayload(sanitized, catalog, new Date(cutoffMs).toISOString(), {
        skipSanitize: true,
      })
    );
    cutoffPools = extractInitialPoolsFromEngine(preCutoffEngine);
  }

  let preStartPools: InitialProductPool[] | undefined = cutoffPools;
  if (effectiveExclusiveFloorMs > cutoffMs) {
    const preStartPayload = slicePayloadWindow(sanitized, cutoffMs, effectiveExclusiveFloorMs);
    const preStartEngine = calculate(
      buildEngineInputFromPayload(
        preStartPayload,
        catalog,
        new Date(effectiveExclusiveFloorMs).toISOString(),
        {
          initialPools: cutoffPools,
          skipSanitize: true,
        }
      )
    );
    preStartPools = extractInitialPoolsFromEngine(preStartEngine);
  }

  const rangePayload = slicePayloadWindow(sanitized, effectiveExclusiveFloorMs, endMs);
  const rangeEngine = calculate(
    buildEngineInputFromPayload(rangePayload, catalog, new Date(endMs).toISOString(), {
      initialPools: preStartPools,
      skipSanitize: true,
    })
  );

  const deps = rangePayload.deposits || [];
  const depositsCount = deps.length;
  const depositsTotal = rangeEngine.totals.totalDeposits;

  const exps = rangePayload.expenses || [];
  const manualDiscountTotal = computeDiscountInWindow(
    sanitized,
    catalog,
    effectiveExclusiveFloorMs,
    endMs
  ).min;
  const expensesOperational = Math.max(0, rangeEngine.totals.expenses - manualDiscountTotal);
  const expensesLaciTotal = exps
    .filter((e) => e.sourceMoney === 'LACI' || String(e.sourceMoney) === 'STORE')
    .reduce((sum, e) => sum + e.amount, 0);
  const expensesTotal = expensesOperational + manualDiscountTotal;

  const otherIncomeTotal = rangeEngine.totals.otherIncome;
  const ownerWithdrawalsTotal = (rangePayload.ownerWithdrawals || []).reduce(
    (sum, w) => sum + w.amount,
    0
  );

  let purchasesTotal = 0;
  let purchasesFromSetoran = 0;
  (rangePayload.purchaseRecords || []).forEach((p) => {
    purchasesTotal += p.totalCost;
    if (p.sourceMoney === 'SETORAN' || String(p.sourceMoney) === 'STORE') {
      purchasesFromSetoran += p.totalCost;
    }
  });

  const sellingPriceById = new Map(catalog.map((c) => [c.id, c.sellingPricePerUnit]));
  const rangeProdById = new Map(rangeEngine.products.map((p) => [p.productId, p]));
  const checkCountById = new Map<string, number>();
  (rangePayload.stockMovements || []).forEach((m) => {
    if (m.type === 'CHECK_ADJUSTMENT') {
      checkCountById.set(m.productId, (checkCountById.get(m.productId) ?? 0) + 1);
    }
  });

  let sisaBarangUnits = 0;
  let sisaBarangRetail = 0;
  rangeEngine.products.forEach((p) => {
    sisaBarangUnits += p.availableUnits;
    sisaBarangRetail += p.availableUnits * (sellingPriceById.get(p.productId) ?? 0);
  });

  const soldUnitsByProduct: Record<
    string,
    { soldUnits: number; grossSales: number; checkCount: number }
  > = {};
  catalog.forEach((prod) => {
    const pRes = rangeProdById.get(prod.id);
    soldUnitsByProduct[prod.id] = {
      soldUnits: pRes?.unitsSold ?? 0,
      grossSales: pRes?.salesRevenue.min ?? 0,
      checkCount: checkCountById.get(prod.id) ?? 0,
    };
  });

  const totalStockUnits = rangeEngine.totals.totalStockUnits;
  const totalStockRetailPotential = rangeEngine.totals.totalStockRetailPotential;
  const grossSales = rangeEngine.totals.salesRevenue;
  const discountTotal = { min: manualDiscountTotal, max: manualDiscountTotal };
  const rangeDamageUnits = rangeEngine.totals.damageUnits;
  const rangeDamageLossRetail = rangeEngine.totals.damageLossRetail;

  const untungKotor = {
    min: Math.max(0, grossSales.min - discountTotal.max),
    max: Math.max(0, grossSales.max - discountTotal.min),
  };

  // Rumus inti:
  // Omzet Bersih Toko = Potensi Jual total stock pada periode berjalan + Pemasukan - Biaya Operasional - Barang Rusak - Diskon - Barang Sisa
  const omzetBersih = {
    min:
      totalStockRetailPotential +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.max -
      rangeDamageLossRetail -
      sisaBarangRetail,
    max:
      totalStockRetailPotential +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.min -
      rangeDamageLossRetail -
      sisaBarangRetail,
  };

  // Saldo Akhir Toko = Omzet Bersih - Setoran Mitra (boleh positif/surplus maupun negatif/minus)
  const saldoAkhirToko = omzetBersih.min - depositsTotal;
  const untungBersih = {
    min: omzetBersih.min,
    max: omzetBersih.max,
  };

  const expectedDeposit = Math.max(0, omzetBersih.min);
  const netAfterOpsAndDamage = expectedDeposit;
  const depositDiscrepancy = depositsTotal - expectedDeposit;
  const cashInHandPure = depositsTotal - ownerWithdrawalsTotal;

  return {
    totalStockUnits,
    totalStockRetailPotential,
    grossSales,
    soldUnits: rangeEngine.totals.unitsSold,
    soldUnitsByProduct,
    discountTotal,
    manualDiscountTotal,
    untungKotor,
    omzetBersih,
    saldoAkhirToko,
    depositsCount,
    depositsTotal,
    expensesTotal,
    expensesOperational,
    expensesLaciTotal,
    otherIncomeTotal,
    ownerWithdrawalsTotal,
    cashInHandPure,
    purchasesTotal,
    purchasesFromSetoran,
    damageUnits: rangeDamageUnits,
    damageLossRetailTotal: rangeDamageLossRetail,
    sisaBarangUnits,
    sisaBarangRetail,
    netAfterOpsAndDamage,
    expectedDeposit,
    depositDiscrepancy,
    untungBersih,
  };
}

/**
 * Mencari mutasi `IN_PURCHASE` yang berpasangan tepat dengan catatan belanja (`PurchaseRecord`)
 * menggunakan aturan pasangan mesin hitung (`productId|occurredAt|packs*unitsPerPack`).
 */
export function findPairedPurchaseMovement<
  T extends { id: string; productId: string; occurredAt: string; type: string; quantity: number }
>(
  stockMovements: readonly T[] | undefined,
  purchase: { productId: string; occurredAt: string; packs: number; unitsPerPack: number }
): T | null {
  const targetMs = Date.parse(purchase.occurredAt);
  const targetQty = purchase.packs * purchase.unitsPerPack;
  if (!Number.isFinite(targetMs) || targetQty <= 0) return null;
  return (
    (stockMovements || []).find(
      (m) =>
        m.type === 'IN_PURCHASE' &&
        m.productId === purchase.productId &&
        Date.parse(m.occurredAt) === targetMs &&
        m.quantity === targetQty
    ) ?? null
  );
}

export interface StockCheckContext {
  isOpeningStock: boolean;
  availableBeforeCheck: number;
  observedUnits: number;
  soldUnits: number;
  sellingPricePerUnit: number;
}

/**
 * Menghitung konteks stok tepat sebelum satu catatan `CHECK_ADJUSTMENT` dievaluasi oleh engine `calculate()`,
 * termasuk pembelian/restok/rusak yang terjadi pada milidetik yang sama.
 */
export function getStockCheckContext(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  stockCheckMovementId: string
): StockCheckContext | null {
  const movement = (payload.stockMovements || []).find(
    (m) => m.id === stockCheckMovementId && m.type === 'CHECK_ADJUSTMENT'
  );
  if (!movement) return null;

  const { sanitized } = sanitizePayloadForCalculation(payload, catalog);
  const checkMs = Date.parse(movement.occurredAt);
  if (!Number.isFinite(checkMs)) return null;

  const cutoffClosed = findActiveCutoffClosedPeriod(sanitized.closedPeriods, checkMs);
  const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;

  let initialPools: InitialProductPool[] | undefined;
  let windowPayload = sanitized;
  if (Number.isFinite(cutoffMs) && checkMs > cutoffMs) {
    const preEngine = calculate(
      buildEngineInputFromPayload(sanitized, catalog, new Date(cutoffMs).toISOString(), { skipSanitize: true })
    );
    initialPools = extractInitialPoolsFromEngine(preEngine);
    windowPayload = slicePayloadWindow(sanitized, cutoffMs, checkMs);
  } else {
    windowPayload = slicePayloadWindow(sanitized, -Infinity, checkMs);
  }

  const engineInput = buildEngineInputFromPayload(windowPayload, catalog, movement.occurredAt, {
    initialPools,
    skipSanitize: true,
  });

  const idx = engineInput.events.findIndex((ev) => ev.id === stockCheckMovementId);
  if (idx === -1) return null;

  const targetEv = engineInput.events[idx];
  const sellingPricePerUnit = catalog.find((c) => c.id === movement.productId)?.sellingPricePerUnit ?? 0;

  if (targetEv.type === 'opening_stock') {
    return {
      isOpeningStock: true,
      availableBeforeCheck: 0,
      observedUnits: targetEv.units,
      soldUnits: 0,
      sellingPricePerUnit,
    };
  }

  if (targetEv.type !== 'stock_check') return null;

  const priorOutput = calculate({
    ...engineInput,
    events: engineInput.events.slice(0, idx),
  });
  const availableBeforeCheck =
    priorOutput.products.find((p) => p.productId === movement.productId)?.availableUnits ?? 0;
  const soldUnits =
    targetEv.observedUnits <= availableBeforeCheck
      ? Math.max(0, availableBeforeCheck - targetEv.observedUnits)
      : 0;

  return {
    isOpeningStock: false,
    availableBeforeCheck,
    observedUnits: targetEv.observedUnits,
    soldUnits,
    sellingPricePerUnit,
  };
}

/**
 * Menyinkronkan catatan `salesRecords` hasil hitung cek stok (`isCalculatedFromStockCheck`)
 * pada periode terbuka untuk satu produk setelah koreksi jumlah belanja atau cek stok sebelumnya.
 */
export function syncOpenProductDerivedSales(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  productId: string,
  excludeMovementId?: string
): {
  salesRecords: TokoSakalaPayload['salesRecords'];
  updatedSaleIds: string[];
} {
  const closedPeriods = payload.closedPeriods || [];
  const isClosed = (iso: string) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return false;
    return closedPeriods.some((cp) => {
      const s = Date.parse(cp.periodStart);
      const e = Date.parse(cp.periodEnd);
      return Number.isFinite(s) && Number.isFinite(e) && t >= s && t <= e;
    });
  };

  const openDerivedByKey = new Map<string, TokoSakalaPayload['salesRecords'][number]>();
  for (const sale of payload.salesRecords || []) {
    if (
      sale.productId === productId &&
      sale.isCalculatedFromStockCheck !== false &&
      !isClosed(sale.occurredAt)
    ) {
      openDerivedByKey.set(`${sale.productId}|${sale.occurredAt}`, sale);
    }
  }

  if (openDerivedByKey.size === 0) {
    return { salesRecords: payload.salesRecords, updatedSaleIds: [] };
  }

  const updatesBySaleId = new Map<string, TokoSakalaPayload['salesRecords'][number]>();
  for (const mov of payload.stockMovements || []) {
    if (mov.productId !== productId || mov.type !== 'CHECK_ADJUSTMENT' || mov.id === excludeMovementId) {
      continue;
    }
    if (isClosed(mov.occurredAt)) continue;
    const existingSale = openDerivedByKey.get(`${mov.productId}|${mov.occurredAt}`);
    if (!existingSale) continue;

    const ctx = getStockCheckContext(payload, catalog, mov.id);
    if (!ctx) continue;
    const nextSoldUnits = ctx.isOpeningStock ? 0 : ctx.soldUnits;
    const nextTotalSalesValue = nextSoldUnits * existingSale.unitSellingPrice;
    if (nextSoldUnits !== existingSale.soldUnits || nextTotalSalesValue !== existingSale.totalSalesValue) {
      updatesBySaleId.set(existingSale.id, {
        ...existingSale,
        soldUnits: nextSoldUnits,
        totalSalesValue: nextTotalSalesValue,
      });
    }
  }

  if (updatesBySaleId.size === 0) {
    return { salesRecords: payload.salesRecords, updatedSaleIds: [] };
  }

  return {
    salesRecords: (payload.salesRecords || []).map((s) => updatesBySaleId.get(s.id) ?? s),
    updatedSaleIds: Array.from(updatesBySaleId.keys()),
  };
}

