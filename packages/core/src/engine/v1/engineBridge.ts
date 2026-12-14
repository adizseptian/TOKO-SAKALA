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
  /** Nilai penjualan dari cek sisa stok (Sebelum diskon) */
  grossSales: { min: number; max: number };
  /** Penjualan setelah diskon: Σ terjual × harga jual − Diskon */
  untungKotor: { min: number; max: number };
  /** Omzet Bersih / Setoran Seharusnya = barangTerjual + pemasukan - biayaOperasional - diskonManual - barangRusak - sisaBarang */
  omzetBersih: { min: number; max: number };
  /** Saldo Akhir Toko = omzetBersih - setoranMitra (bisa positif/surplus atau negatif/minus) */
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
  /** Saldo Akhir Toko (signed: omzetBersih − setoranMitra) */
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

function findActiveCutoffClosedPeriod(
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

function slicePayloadWindow(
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
  catalog: readonly CatalogProduct[],
  minExclusiveMs: number,
  maxInclusiveMs: number
): { min: number; max: number; hasDiscountReview: boolean } {
  let discountMin = 0;
  let discountMax = 0;
  let hasDiscountReview = false;

  const purchaseMatchPool = new Map<string, number>();
  for (const pr of sanitized.purchaseRecords || []) {
    if (Date.parse(pr.occurredAt) > maxInclusiveMs) continue;
    const key = `${pr.productId}|${Date.parse(pr.occurredAt)}|${pr.packs * pr.unitsPerPack}`;
    purchaseMatchPool.set(key, (purchaseMatchPool.get(key) || 0) + 1);
  }

  catalog.forEach((prod) => {
    if (!prod.discountDay || !prod.discountPerUnit || prod.discountPerUnit <= 0) return;

    const checks = (sanitized.stockMovements || [])
      .filter((m) => m.productId === prod.id && m.type === 'CHECK_ADJUSTMENT' && Date.parse(m.occurredAt) <= maxInclusiveMs)
      .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));

    const prodPurchases = (sanitized.purchaseRecords || [])
      .filter((p) => p.productId === prod.id && Date.parse(p.occurredAt) <= maxInclusiveMs)
      .map((p) => ({
        ms: Date.parse(p.occurredAt),
        iso: p.occurredAt,
        qty: p.packs * p.unitsPerPack,
      }));

    const prodUnmatchedStockIns: Array<{ ms: number; iso: string; qty: number }> = [];
    for (const m of sanitized.stockMovements || []) {
      if (m.productId !== prod.id || m.type !== 'IN_PURCHASE' || Date.parse(m.occurredAt) > maxInclusiveMs) continue;
      const key = `${m.productId}|${Date.parse(m.occurredAt)}|${m.quantity}`;
      const matchCount = purchaseMatchPool.get(key) || 0;
      if (matchCount > 0) {
        purchaseMatchPool.set(key, matchCount - 1);
      } else if (m.quantity > 0) {
        prodUnmatchedStockIns.push({ ms: Date.parse(m.occurredAt), iso: m.occurredAt, qty: m.quantity });
      }
    }

    const prodLosses = (sanitized.stockMovements || [])
      .filter(
        (m) =>
          m.productId === prod.id &&
          (m.type === 'LOSS_DAMAGE' || m.type === 'LOSS_UNKNOWN') &&
          Date.parse(m.occurredAt) <= maxInclusiveMs
      )
      .map((m) => ({ ms: Date.parse(m.occurredAt), qty: Math.max(1, m.quantity) }));

    for (let i = 0; i < checks.length; i++) {
      const curCheck = checks[i];
      const curMs = Date.parse(curCheck.occurredAt);
      if (curMs <= minExclusiveMs || curMs > maxInclusiveMs) continue;

      const prevCheck = i > 0 ? checks[i - 1] : null;
      const prevMs = prevCheck ? Date.parse(prevCheck.occurredAt) : -Infinity;

      let startDate = prevCheck ? prevCheck.occurredAt : curCheck.occurredAt;
      let soldInInterval = 0;

      if (prevCheck) {
        const addedBetween =
          prodPurchases.filter((p) => p.ms > prevMs && p.ms <= curMs).reduce((s, p) => s + p.qty, 0) +
          prodUnmatchedStockIns.filter((m) => m.ms > prevMs && m.ms <= curMs).reduce((s, m) => s + m.qty, 0);
        const lostBetween = prodLosses
          .filter((l) => l.ms > prevMs && l.ms <= curMs)
          .reduce((s, l) => s + l.qty, 0);
        soldInInterval = Math.max(0, prevCheck.quantity + addedBetween - lostBetween - curCheck.quantity);
      } else {
        const initialEntries = [
          ...prodPurchases.filter((p) => p.ms <= curMs),
          ...prodUnmatchedStockIns.filter((m) => m.ms <= curMs),
        ].sort((a, b) => a.ms - b.ms);

        if (initialEntries.length > 0) {
          startDate = initialEntries[0].iso;
          const totalInBeforeCur = initialEntries.reduce((s, e) => s + e.qty, 0);
          const totalLossBeforeCur = prodLosses
            .filter((l) => l.ms <= curMs)
            .reduce((s, l) => s + l.qty, 0);
          soldInInterval = Math.max(0, totalInBeforeCur - totalLossBeforeCur - curCheck.quantity);
        }
      }

      const crossed = hasDayInInterval(startDate, curCheck.occurredAt, prod.discountDay);

      if (crossed) {
        if (curCheck.discountSoldUnits !== null && curCheck.discountSoldUnits !== undefined) {
          const pot = curCheck.discountSoldUnits * prod.discountPerUnit;
          discountMin += pot;
          discountMax += pot;
        } else if (soldInInterval > 0) {
          discountMin += 0;
          discountMax += soldInInterval * prod.discountPerUnit;
          hasDiscountReview = true;
        }
      }
    }
  });

  return { min: discountMin, max: discountMax, hasDiscountReview };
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
  const expensesOperational = engineOutput.totals.expenses;
  const otherIncomeTotal = engineOutput.totals.otherIncome;
  const damageLossTotal = engineOutput.totals.damageLossKnown;
  const damageUnits = engineOutput.totals.damageUnits;
  const damageLossRetailTotal = engineOutput.totals.damageLossRetail;

  // Hitung Diskon hari tertentu strictly untuk cek sisa di dalam jendela aktif
  const discRes = computeDiscountInWindow(sanitized, catalog, cutoffMs, asOfMs);
  const discountTotal = { min: discRes.min, max: discRes.max };
  const manualDiscountTotal = discountTotal.min;
  const hasDiscountReview = discRes.hasDiscountReview;

  // Penjualan setelah diskon
  const untungKotor = {
    min: Math.max(0, grossSales.min - discountTotal.max),
    max: Math.max(0, grossSales.max - discountTotal.min),
  };

  // Biaya laci & luar laci dalam jendela aktif
  let expensesLaci = 0;
  (activePayload.expenses || []).forEach((e) => {
    if (Date.parse(e.occurredAt) <= asOfMs) {
      if (e.sourceMoney === 'LACI' || String(e.sourceMoney) === 'STORE') {
        expensesLaci += e.amount;
      }
    }
  });
  const expensesOther = Math.max(0, expensesOperational - expensesLaci);

  // Aturan 2: Gabungkan nilai diskon manual ke biaya operasional / pengeluaran
  const expensesTotal = expensesOperational + manualDiscountTotal;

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

  const sisaBarangRetail = totalRetailInventoryValue;

  // Aturan 1: omzetBersih = barangTerjual + pemasukan - biayaOperasional - diskonManual - barangRusak - sisaBarang
  // (tanpa mengurangi diskon dua kali)
  const omzetBersih = {
    min:
      grossSales.min +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.max -
      damageLossRetailTotal -
      sisaBarangRetail,
    max:
      grossSales.max +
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

  // Aturan 3: saldoAkhirToko = omzetBersih - setoranMitra (bisa positif/surplus maupun negatif/minus)
  const saldoAkhirToko = omzetBersih.min - totalDeposits;
  const untungBersih = {
    min: omzetBersih.min - totalDeposits,
    max: omzetBersih.max - totalDeposits,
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
    const postDepDiscount = computeDiscountInWindow(sanitized, catalog, lastDepositMs, asOfMs);
    let postDepEndingRetail = 0;
    postDepEngine.products.forEach((p) => {
      postDepEndingRetail += p.availableUnits * (sellingPriceById.get(p.productId) ?? 0);
    });
    const postDepOmzet =
      postDepEngine.totals.salesRevenue.min +
      postDepEngine.totals.otherIncome -
      postDepEngine.totals.expenses -
      postDepDiscount.max -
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
  let certainty = engineOutput.totals.certainty;
  let reviewReason: string | null = null;
  if (hasDiscountReview || discountTotal.min !== discountTotal.max) {
    if (certainty === 'PASTI') certainty = 'PERLU_DIPERIKSA';
    reviewReason = 'Perlu diperiksa (diskon hari tertentu)';
  }

  if (certainty !== 'PASTI' && !reviewReason) {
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
  let depositCertainty = engineOutput.totals.depositCertainty;
  let depositReviewReason: string | null = null;
  if (hasDiscountReview || discountTotal.min !== discountTotal.max) {
    if (depositCertainty === 'PASTI') depositCertainty = 'PERLU_DIPERIKSA';
    depositReviewReason = 'Perlu diperiksa (diskon hari tertentu)';
  }

  if (depositCertainty !== 'PASTI' && !depositReviewReason) {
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
 * Menghitung ringkasan keuangan toko strictly untuk rentang waktu spesifik (Hari, Minggu, Bulan, Tahun).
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

  // 1. Setoran dalam rentang
  const deps = (sanitized.deposits || []).filter((d) => {
    const t = Date.parse(d.occurredAt);
    return t >= startMs && t <= endMs;
  });
  const depositsCount = deps.length;
  const depositsTotal = deps.reduce((sum, d) => {
    const legacyDeposit = d as typeof d & { amount?: number };
    return sum + (d.receivedAmount ?? legacyDeposit.amount ?? 0);
  }, 0);

  // 2. Biaya pengeluaran operasional murni dalam rentang
  const exps = (sanitized.expenses || []).filter((e) => {
    const t = Date.parse(e.occurredAt);
    return t >= startMs && t <= endMs;
  });
  const expensesOperational = exps.reduce((sum, e) => sum + e.amount, 0);
  const expensesLaciTotal = exps
    .filter((e) => e.sourceMoney === 'LACI' || String(e.sourceMoney) === 'STORE')
    .reduce((sum, e) => sum + e.amount, 0);

  // 3. Pemasukan lain dalam rentang
  const incs = (sanitized.otherIncomes || []).filter((i) => {
    const t = Date.parse(i.occurredAt);
    return t >= startMs && t <= endMs;
  });
  const otherIncomeTotal = incs.reduce((sum, i) => sum + i.totalAmount, 0);

  // 3b. Pengambilan pribadi (prive) dalam rentang
  const ownerWithdrawalsTotal = (sanitized.ownerWithdrawals || []).reduce((sum, w) => {
    const t = Date.parse(w.occurredAt);
    return t >= startMs && t <= endMs ? sum + w.amount : sum;
  }, 0);

  // 3c. Belanja / modal dalam rentang
  let purchasesTotal = 0;
  let purchasesFromSetoran = 0;
  (sanitized.purchaseRecords || []).forEach((p) => {
    const t = Date.parse(p.occurredAt);
    if (t >= startMs && t <= endMs) {
      purchasesTotal += p.totalCost;
      if (p.sourceMoney === 'SETORAN' || String(p.sourceMoney) === 'STORE') {
        purchasesFromSetoran += p.totalCost;
      }
    }
  });

  // 4. Penjualan, Barang Rusak (Harga Jual), Diskon & Sisa Barang dalam rentang
  let rangeGrossSales = 0;
  let rangeSoldUnits = 0;
  let rangeDiscountMin = 0;
  let rangeDiscountMax = 0;
  let rangeDamageUnits = 0;
  let rangeDamageLossRetail = 0;
  let sisaBarangUnits = 0;
  let sisaBarangRetail = 0;
  const soldUnitsByProduct: Record<string, { soldUnits: number; grossSales: number; checkCount: number }> = {};

  const purchaseMatchPool = new Map<string, number>();
  for (const pr of sanitized.purchaseRecords || []) {
    const key = `${pr.productId}|${Date.parse(pr.occurredAt)}|${pr.packs * pr.unitsPerPack}`;
    purchaseMatchPool.set(key, (purchaseMatchPool.get(key) || 0) + 1);
  }

  catalog.forEach((prod) => {
    const prodsPurchases = (sanitized.purchaseRecords || []).filter((p) => p.productId === prod.id);

    let available = 0;
    let baselineSeen = false;
    let firstStockInTime: string | null = null;
    let prodSoldInRange = 0;
    let prodGrossSalesInRange = 0;
    let prodChecksInRange = 0;

    type MovEv = { time: number; type: string; qty: number; discountSoldUnits?: number | null; occurredAt: string };
    const movs: MovEv[] = [];

    prodsPurchases.forEach((p) => {
      movs.push({
        time: Date.parse(p.occurredAt),
        type: 'purchase',
        qty: p.packs * p.unitsPerPack,
        occurredAt: p.occurredAt,
      });
    });

    (sanitized.stockMovements || [])
      .filter((m) => m.productId === prod.id)
      .forEach((m) => {
        if (m.type === 'IN_PURCHASE') {
          const key = `${m.productId}|${Date.parse(m.occurredAt)}|${m.quantity}`;
          const matched = purchaseMatchPool.get(key) || 0;
          if (matched > 0) {
            purchaseMatchPool.set(key, matched - 1);
            return;
          }
        }
        movs.push({
          time: Date.parse(m.occurredAt),
          type: m.type,
          qty: m.quantity,
          discountSoldUnits: m.discountSoldUnits,
          occurredAt: m.occurredAt,
        });
      });

    movs.sort((a, b) => a.time - b.time);

    let prevCheckTime: string | null = null;

    for (const ev of movs) {
      if (ev.time > endMs) break;

      if (ev.type === 'purchase' || ev.type === 'IN_PURCHASE') {
        available += ev.qty;
        baselineSeen = true;
        if (!firstStockInTime) firstStockInTime = ev.occurredAt;
      } else if (ev.type === 'LOSS_DAMAGE' || ev.type === 'LOSS_UNKNOWN') {
        const lost = Math.min(available, Math.max(0, ev.qty));
        available = Math.max(0, available - ev.qty);
        if (ev.type === 'LOSS_DAMAGE' && ev.time >= startMs && ev.time <= endMs) {
          rangeDamageUnits += lost;
          rangeDamageLossRetail += lost * prod.sellingPricePerUnit;
        }
      } else if (ev.type === 'CHECK_ADJUSTMENT') {
        const inRange = ev.time >= startMs && ev.time <= endMs;
        if (inRange) prodChecksInRange += 1;
        if (!baselineSeen && prodsPurchases.every((p) => Date.parse(p.occurredAt) > ev.time)) {
          baselineSeen = true;
          available = ev.qty;
          prevCheckTime = ev.occurredAt;
        } else {
          baselineSeen = true;
          const sold = Math.max(0, available - ev.qty);
          available = ev.qty;

          if (inRange) {
            const saleVal = sold * prod.sellingPricePerUnit;
            rangeSoldUnits += sold;
            rangeGrossSales += saleVal;
            prodSoldInRange += sold;
            prodGrossSalesInRange += saleVal;

            if (prod.discountDay && prod.discountPerUnit) {
              const startDateStr = prevCheckTime || firstStockInTime || ev.occurredAt;
              const crossed = hasDayInInterval(startDateStr, ev.occurredAt, prod.discountDay);
              if (crossed) {
                if (ev.discountSoldUnits !== null && ev.discountSoldUnits !== undefined) {
                  const pot = ev.discountSoldUnits * prod.discountPerUnit;
                  rangeDiscountMin += pot;
                  rangeDiscountMax += pot;
                } else if (sold > 0) {
                  rangeDiscountMax += sold * prod.discountPerUnit;
                }
              }
            }
          }

          prevCheckTime = ev.occurredAt;
        }
      }
    }

    sisaBarangUnits += available;
    sisaBarangRetail += available * prod.sellingPricePerUnit;

    soldUnitsByProduct[prod.id] = {
      soldUnits: prodSoldInRange,
      grossSales: prodGrossSalesInRange,
      checkCount: prodChecksInRange,
    };
  });

  if (rangeGrossSales === 0 && rangeSoldUnits === 0) {
    const salesInRange = (sanitized.salesRecords || []).filter((s) => {
      const t = Date.parse(s.occurredAt);
      return t >= startMs && t <= endMs;
    });
    if (salesInRange.length > 0) {
      rangeGrossSales = salesInRange.reduce((sum, s) => sum + s.totalSalesValue, 0);
      rangeSoldUnits = salesInRange.reduce((sum, s) => sum + s.soldUnits, 0);
      for (const s of salesInRange) {
        const cur = soldUnitsByProduct[s.productId] ?? { soldUnits: 0, grossSales: 0, checkCount: 0 };
        soldUnitsByProduct[s.productId] = {
          soldUnits: cur.soldUnits + s.soldUnits,
          grossSales: cur.grossSales + s.totalSalesValue,
          checkCount: Math.max(cur.checkCount, 2),
        };
      }
    }
  }

  const grossSales = { min: rangeGrossSales, max: rangeGrossSales };
  const discountTotal = { min: rangeDiscountMin, max: rangeDiscountMax };
  const manualDiscountTotal = discountTotal.min;

  // Gabungkan diskon manual ke biaya operasional / pengeluaran
  const expensesTotal = expensesOperational + manualDiscountTotal;

  const untungKotor = {
    min: Math.max(0, grossSales.min - discountTotal.max),
    max: Math.max(0, grossSales.max - discountTotal.min),
  };

  // Aturan 1: omzetBersih = barangTerjual + pemasukan - biayaOperasional - diskonManual - barangRusak - sisaBarang
  const omzetBersih = {
    min:
      grossSales.min +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.max -
      rangeDamageLossRetail -
      sisaBarangRetail,
    max:
      grossSales.max +
      otherIncomeTotal -
      expensesOperational -
      discountTotal.min -
      rangeDamageLossRetail -
      sisaBarangRetail,
  };

  // Aturan 3: saldoAkhirToko = omzetBersih - setoranMitra (bisa positif/surplus maupun negatif/minus)
  const saldoAkhirToko = omzetBersih.min - depositsTotal;
  const untungBersih = {
    min: omzetBersih.min - depositsTotal,
    max: omzetBersih.max - depositsTotal,
  };

  const expectedDeposit = Math.max(0, omzetBersih.min);
  const netAfterOpsAndDamage = expectedDeposit;
  const depositDiscrepancy = depositsTotal - expectedDeposit;
  const cashInHandPure = depositsTotal - ownerWithdrawalsTotal;

  return {
    grossSales,
    soldUnits: rangeSoldUnits,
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
