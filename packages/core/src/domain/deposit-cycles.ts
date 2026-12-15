import { sanitizePayloadForCalculation } from '@/domain/forensic-audit';
import type { EngineOutput, InitialProductPool } from '@/engine/contract';
import { calculate } from '@/engine/v1/calculate';
import {
  buildEngineInputFromPayload,
  computeDiscountInWindow,
  extractInitialPoolsFromEngine,
  findActiveCutoffClosedPeriod,
  runStoreFinancialEngine,
  slicePayloadWindow,
  type CatalogProduct,
  type StoreFinancialSummary,
} from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage/types';

export interface CycleStockItem {
  productId: string;
  productName: string;
  icon: string;
  units: number;
  sellingPricePerUnit: number;
  retailValue: number;
}

export interface CyclePurchaseItem {
  id: string;
  productId: string;
  productName: string;
  icon: string;
  occurredAt: string;
  packs: number;
  unitsPerPack: number;
  totalUnits: number;
  totalCost: number;
  retailValue: number;
  sourceMoney: 'LACI' | 'SETORAN' | 'PRIBADI';
  isNewProduct: boolean;
  isRefill: boolean;
}

export interface CycleExpenseItem {
  id: string;
  description: string;
  amount: number;
  sourceMoney: string;
  expenseCategory?: 'OPERASIONAL' | 'DISKON';
  discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  occurredAt: string;
}

export interface CycleOtherIncomeItem {
  id: string;
  name: string;
  quantity: number;
  totalAmount: number;
  occurredAt: string;
}

export interface CycleDamageItem {
  id: string;
  productId: string;
  productName: string;
  units: number;
  retailValue: number;
  notes?: string;
  occurredAt: string;
}

export interface DepositCycleSummary {
  cycleNumber: number;
  isCurrent: boolean;
  hasActivity: boolean;
  startAt: string | null;
  endAt: string | null;
  openingUnits: number;
  openingRetailValue: number;
  carryOverItems: CycleStockItem[];
  purchases: CyclePurchaseItem[];
  totalPurchaseCost: number;
  totalPurchaseUnits: number;
  totalPurchaseRetailValue: number;
  newProductsCount: number;
  refillProductsCount: number;
  openingStockCheckedUnits: number;
  openingStockCheckedRetailValue: number;
  totalCycleRetailPotential: number;
  stockChecksCount: number;
  soldUnits: number;
  grossSales: number;
  discountTotal: { min: number; max: number };
  damageUnits: number;
  damageLossKnown: number;
  damageLossRetail: number;
  expensesLaci: number;
  expensesOther: number;
  expensesOperational: number;
  expensesTotal: number;
  otherIncomeTotal: number;
  priorSurplusCredit: number;
  priorShortageCarried: number;
  omzetBersih: number;
  saldoAkhirToko: number;
  netAfterOpsAndDamage: number;
  surplusAboveNetAfterOpsAndDamage: number;
  surplusAmount: number;
  expectedDeposit: number;
  receivedAmount: number | null;
  discrepancy: number | null;
  depositStatus: 'COCOK' | 'KURANG' | 'LEBIH' | 'BERJALAN';
  depositNotes: string | null;
  depositId: string | null;
  endingUnits: number;
  endingRetailValue: number;
  endingStockItems: CycleStockItem[];
  expensesList: CycleExpenseItem[];
  otherIncomesList: CycleOtherIncomeItem[];
  damagesList: CycleDamageItem[];
}

function collectStockItemsFromEngine(
  output: EngineOutput | null,
  catalogById: Map<string, CatalogProduct>
): CycleStockItem[] {
  if (!output) return [];
  const items: CycleStockItem[] = [];
  for (const stock of output.products) {
    if (stock.availableUnits <= 0) continue;
    const prod = catalogById.get(stock.productId);
    const sellingPricePerUnit = prod?.sellingPricePerUnit ?? 0;
    items.push({
      productId: stock.productId,
      productName: prod?.name ?? stock.productId,
      icon: prod?.icon ?? '📦',
      units: stock.availableUnits,
      sellingPricePerUnit,
      retailValue: stock.availableUnits * sellingPricePerUnit,
    });
  }
  return items;
}

function findLatestTimestampMs(payload: TokoSakalaPayload): number {
  let maxMs = 0;
  const check = (iso?: string | null) => {
    if (!iso) return;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
  };
  for (const p of payload.purchaseRecords || []) check(p.occurredAt);
  for (const m of payload.stockMovements || []) check(m.occurredAt);
  for (const e of payload.expenses || []) check(e.occurredAt);
  for (const i of payload.otherIncomes || []) check(i.occurredAt);
  for (const d of payload.deposits || []) check(d.occurredAt);
  return maxMs;
}

/**
 * Mengelompokkan ledger TOKO SAKALA menjadi daftar Siklus Setoran berurutan
 * dengan isolasi penuh antar-setoran maupun Tutup Periode (hanya stok fisik tersisa yang terbawa).
 */
export function buildDepositCycles(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  asOfTime?: string
): DepositCycleSummary[] {
  const { sanitized } = sanitizePayloadForCalculation(payload, catalog);
  const catalogById = new Map(catalog.map((p) => [p.id, p]));
  const asOfLimitMs = asOfTime ? Date.parse(asOfTime) : Infinity;

  const cutoffClosed = findActiveCutoffClosedPeriod(sanitized.closedPeriods, asOfLimitMs);
  const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;

  const sortedDeposits = [...(sanitized.deposits || [])]
    .filter((d) => {
      const dMs = Date.parse(d.occurredAt);
      if (!Number.isFinite(dMs) || dMs > asOfLimitMs) return false;
      if (Number.isFinite(cutoffMs) && dMs <= cutoffMs) return false;
      return true;
    })
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const sortedPurchases = [...(sanitized.purchaseRecords || [])].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  );
  const sortedMovements = [...(sanitized.stockMovements || [])].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  );
  const sortedExpenses = [...(sanitized.expenses || [])].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  );
  const sortedIncomes = [...(sanitized.otherIncomes || [])].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  );

  // Track baseline existence per product chronologically so we can spot opening_stock counts
  const firstPurchaseMsByProduct = new Map<string, number>();
  for (const p of sortedPurchases) {
    const ms = Date.parse(p.occurredAt);
    const prev = firstPurchaseMsByProduct.get(p.productId);
    if (prev === undefined || ms < prev) firstPurchaseMsByProduct.set(p.productId, ms);
  }
  const openingStockMovementIds = new Set<string>();
  const baselineSeen = new Set<string>();
  for (const m of sortedMovements) {
    if (m.type === 'IN_PURCHASE') {
      baselineSeen.add(m.productId);
    } else if (m.type === 'CHECK_ADJUSTMENT') {
      const mMs = Date.parse(m.occurredAt);
      const firstPurchMs = firstPurchaseMsByProduct.get(m.productId);
      const hasPurchaseBefore = firstPurchMs !== undefined && firstPurchMs <= mMs;
      if (!baselineSeen.has(m.productId) && !hasPurchaseBefore) {
        openingStockMovementIds.add(m.id);
      }
      baselineSeen.add(m.productId);
    }
  }

  const latestPayloadMs = findLatestTimestampMs(sanitized);
  const finalAsOfIso = asOfTime || new Date(Math.max(latestPayloadMs + 1000, 1)).toISOString();

  const seenProductsBeforeCycle = new Set<string>();
  const cycles: DepositCycleSummary[] = [];

  const totalWindows = sortedDeposits.length + 1;
  let prevEngine: EngineOutput | null = null;
  let prevInitialPools: InitialProductPool[] | undefined;
  let prevEndMs = -Infinity;
  let prevEndIso: string | null = null;

  // Jika ada Tutup Periode aktif sebelum asOfTime, putus seluruh transaksi & setoran periode tertutup
  // dan bawa hanya stok fisik akhir pada titik cutoff sebagai saldo awal periode terbuka.
  if (cutoffClosed && Number.isFinite(cutoffMs)) {
    const preCutoffPayload = slicePayloadWindow(sanitized, -Infinity, cutoffMs);
    const cutoffEngine = calculate(
      buildEngineInputFromPayload(preCutoffPayload, catalog, cutoffClosed.periodEnd, {
        skipSanitize: true,
      })
    );
    for (const p of preCutoffPayload.purchaseRecords || []) seenProductsBeforeCycle.add(p.productId);
    for (const m of preCutoffPayload.stockMovements || []) seenProductsBeforeCycle.add(m.productId);
    prevEngine = cutoffEngine;
    prevInitialPools = extractInitialPoolsFromEngine(cutoffEngine);
    prevEndMs = cutoffMs;
    prevEndIso = cutoffClosed.periodEnd;
  }

  for (let idx = 0; idx < totalWindows; idx++) {
    const isCurrent = idx === sortedDeposits.length;
    const deposit = !isCurrent ? sortedDeposits[idx] : null;
    const endIso = deposit ? deposit.occurredAt : finalAsOfIso;
    const endMs = Date.parse(endIso);
    const cycleNumber = idx + 1;

    const inWindow = (iso: string): boolean => {
      const ms = Date.parse(iso);
      return Number.isFinite(ms) && ms > prevEndMs && ms <= endMs;
    };

    const windowPurchasesRaw = sortedPurchases.filter((p) => inWindow(p.occurredAt));
    const windowMovementsRaw = sortedMovements.filter((m) => inWindow(m.occurredAt));
    const windowExpensesRaw = sortedExpenses.filter((e) => inWindow(e.occurredAt));
    const windowIncomesRaw = sortedIncomes.filter((i) => inWindow(i.occurredAt));

    const windowPayload: TokoSakalaPayload = {
      ...sanitized,
      purchaseRecords: windowPurchasesRaw,
      stockMovements: windowMovementsRaw,
      salesRecords: (sanitized.salesRecords || []).filter((s) => inWindow(s.occurredAt)),
      expenses: windowExpensesRaw,
      otherIncomes: windowIncomesRaw,
      deposits: deposit ? [deposit] : [],
      ownerWithdrawals: (sanitized.ownerWithdrawals || []).filter((w) => inWindow(w.occurredAt)),
    };

    const cycleEngine = calculate(
      buildEngineInputFromPayload(windowPayload, catalog, endIso, {
        initialPools: prevInitialPools,
        skipSanitize: true,
      })
    );
    const discRes = computeDiscountInWindow(sanitized, catalog, prevEndMs, endMs);

    const newProductIdsInCycle = new Set<string>();
    const refillProductIdsInCycle = new Set<string>();
    const newlyIntroducedThisCycle = new Set<string>();

    const purchases: CyclePurchaseItem[] = windowPurchasesRaw.map((p) => {
      const prod = catalogById.get(p.productId);
      const totalUnits = p.packs * p.unitsPerPack;
      const sellPrice = prod?.sellingPricePerUnit ?? 0;
      const isNewProduct =
        cycleNumber > 1 &&
        !seenProductsBeforeCycle.has(p.productId) &&
        !newlyIntroducedThisCycle.has(p.productId);
      const isRefill =
        cycleNumber > 1 &&
        (seenProductsBeforeCycle.has(p.productId) || newlyIntroducedThisCycle.has(p.productId));

      if (isNewProduct) {
        newProductIdsInCycle.add(p.productId);
        newlyIntroducedThisCycle.add(p.productId);
      } else if (isRefill) {
        refillProductIdsInCycle.add(p.productId);
      }

      const rawSource = p.sourceMoney as string;
      const sourceMoney: 'LACI' | 'SETORAN' | 'PRIBADI' =
        rawSource === 'STORE'
          ? 'SETORAN'
          : rawSource === 'PERSONAL'
            ? 'PRIBADI'
            : (p.sourceMoney ?? 'SETORAN');

      return {
        id: p.id,
        productId: p.productId,
        productName: prod?.name ?? p.productId,
        icon: prod?.icon ?? '📦',
        occurredAt: p.occurredAt,
        packs: p.packs,
        unitsPerPack: p.unitsPerPack,
        totalUnits,
        totalCost: p.totalCost,
        retailValue: totalUnits * sellPrice,
        sourceMoney,
        isNewProduct,
        isRefill,
      };
    });

    let openingStockCheckedUnits = 0;
    let openingStockCheckedRetailValue = 0;
    let stockChecksCount = 0;
    const damagesList: CycleDamageItem[] = [];

    for (const mov of windowMovementsRaw) {
      const prod = catalogById.get(mov.productId);
      if (mov.type === 'CHECK_ADJUSTMENT') {
        if (openingStockMovementIds.has(mov.id)) {
          openingStockCheckedUnits += mov.quantity;
          openingStockCheckedRetailValue += mov.quantity * (prod?.sellingPricePerUnit ?? 0);
        } else {
          stockChecksCount += 1;
        }
      } else if (mov.type === 'LOSS_DAMAGE') {
        const unitSell = prod?.sellingPricePerUnit ?? 0;
        damagesList.push({
          id: mov.id,
          productId: mov.productId,
          productName: prod?.name ?? mov.productId,
          units: mov.quantity,
          retailValue: mov.quantity * unitSell,
          notes: mov.notes,
          occurredAt: mov.occurredAt,
        });
      }
    }

    const expensesList: CycleExpenseItem[] = windowExpensesRaw.map((e) => ({
      id: e.id,
      description: e.description,
      amount: e.amount,
      sourceMoney: e.sourceMoney,
      expenseCategory: e.expenseCategory,
      discountDay: e.discountDay,
      occurredAt: e.occurredAt,
    }));

    const otherIncomesList: CycleOtherIncomeItem[] = windowIncomesRaw.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      totalAmount: i.totalAmount,
      occurredAt: i.occurredAt,
    }));

    const carryOverItems = collectStockItemsFromEngine(prevEngine, catalogById);
    const endingStockItems = collectStockItemsFromEngine(cycleEngine, catalogById);

    const openingUnits = carryOverItems.reduce((sum, it) => sum + it.units, 0);
    const openingRetailValue = carryOverItems.reduce((sum, it) => sum + it.retailValue, 0);
    const endingUnits = endingStockItems.reduce((sum, it) => sum + it.units, 0);
    const endingRetailValue = endingStockItems.reduce((sum, it) => sum + it.retailValue, 0);

    const totalPurchaseCost = purchases.reduce((sum, p) => sum + p.totalCost, 0);
    const totalPurchaseUnits = purchases.reduce((sum, p) => sum + p.totalUnits, 0);
    const totalPurchaseRetailValue = purchases.reduce((sum, p) => sum + p.retailValue, 0);
    const totalCycleRetailPotential = cycleEngine.totals.totalStockRetailPotential;

    const soldUnits = cycleEngine.totals.unitsSold;
    const grossSales = cycleEngine.totals.salesRevenue.min;
    const discountMin = discRes.min;
    const discountMax = discRes.max;
    const damageUnits = cycleEngine.totals.damageUnits;
    const damageLossKnown = cycleEngine.totals.damageLossKnown;
    const damageLossRetail = cycleEngine.totals.damageLossRetail;

    const rawAllExpenses = cycleEngine.totals.expenses;
    const expensesOperational = Math.max(0, rawAllExpenses - discountMin);
    const expensesLaci = windowExpensesRaw
      .filter((e) => e.sourceMoney === 'LACI' || String(e.sourceMoney) === 'STORE')
      .reduce((sum, e) => sum + e.amount, 0);
    // Aturan 2: Gabungkan diskon manual (DISKON dalam Biaya/Pengeluaran) ke total pengeluaran
    const expensesTotal = expensesOperational + discountMin;
    const expensesOther = Math.max(0, expensesTotal - expensesLaci);
    const otherIncomeTotal = cycleEngine.totals.otherIncome;

    // Aturan 4 & 5: Selisih lebih/kurang setoran tidak memengaruhi siklus berikutnya
    const priorShortageCarried = 0;
    const priorSurplusCredit = 0;

    // Rumus inti:
    // omzetBersih = Potensi Jual total stock pada periode berjalan + Pemasukan - Biaya Operasional - Barang Rusak - Diskon - Barang Sisa
    const omzetBersih =
      totalCycleRetailPotential +
      otherIncomeTotal -
      expensesOperational -
      discountMax -
      damageLossRetail -
      endingRetailValue;

    const expectedDeposit = Math.max(0, omzetBersih);
    const netAfterOpsAndDamage = expectedDeposit;
    const receivedAmount = deposit ? deposit.receivedAmount : null;

    // saldoAkhirToko = omzetBersih - setoranMitra (boleh positif/surplus maupun negatif/minus)
    const saldoAkhirToko = omzetBersih - (receivedAmount ?? 0);

    const discrepancy = deposit && receivedAmount !== null ? receivedAmount - expectedDeposit : null;
    const surplusAmount = discrepancy !== null && discrepancy > 0 ? discrepancy : 0;
    const surplusAboveNetAfterOpsAndDamage =
      receivedAmount !== null ? Math.max(0, receivedAmount - netAfterOpsAndDamage) : 0;

    const depositStatus: DepositCycleSummary['depositStatus'] = !deposit
      ? 'BERJALAN'
      : discrepancy === 0
        ? 'COCOK'
        : (discrepancy ?? 0) < 0
          ? 'KURANG'
          : 'LEBIH';

    const hasActivity = Boolean(
      deposit ||
      openingUnits > 0 ||
      purchases.length > 0 ||
      windowMovementsRaw.length > 0 ||
      expensesList.length > 0 ||
      otherIncomesList.length > 0 ||
      expectedDeposit > 0
    );

    cycles.push({
      cycleNumber,
      isCurrent,
      hasActivity,
      startAt: prevEndIso,
      endAt: deposit ? deposit.occurredAt : null,
      openingUnits,
      openingRetailValue,
      carryOverItems,
      purchases,
      totalPurchaseCost,
      totalPurchaseUnits,
      totalPurchaseRetailValue,
      newProductsCount: newProductIdsInCycle.size,
      refillProductsCount: refillProductIdsInCycle.size,
      openingStockCheckedUnits,
      openingStockCheckedRetailValue,
      totalCycleRetailPotential,
      stockChecksCount,
      soldUnits,
      grossSales,
      discountTotal: { min: discountMin, max: discountMax },
      damageUnits,
      damageLossKnown,
      damageLossRetail,
      expensesLaci,
      expensesOther,
      expensesOperational,
      expensesTotal,
      otherIncomeTotal,
      priorSurplusCredit,
      priorShortageCarried,
      omzetBersih,
      saldoAkhirToko,
      netAfterOpsAndDamage,
      surplusAboveNetAfterOpsAndDamage,
      surplusAmount,
      expectedDeposit,
      receivedAmount,
      discrepancy,
      depositStatus,
      depositNotes: deposit?.notes ?? null,
      depositId: deposit?.id ?? null,
      endingUnits,
      endingRetailValue,
      endingStockItems,
      expensesList,
      otherIncomesList,
      damagesList,
    });

    for (const p of windowPurchasesRaw) seenProductsBeforeCycle.add(p.productId);
    for (const m of windowMovementsRaw) seenProductsBeforeCycle.add(m.productId);

    prevEngine = cycleEngine;
    prevInitialPools = extractInitialPoolsFromEngine(cycleEngine);
    prevEndMs = endMs;
    prevEndIso = deposit ? deposit.occurredAt : endIso;
  }

  return cycles;
}

export interface CanonicalDepositReceiptData {
  depositNumber: number;
  occurredAt: string;
  totalCycleRetailPotential?: number;
  grossSalesAfterDiscount: number;
  otherIncomeTotal: number;
  expensesLaci: number;
  expensesOperational?: number;
  discountManual?: number;
  sisaBarangRetail?: number;
  omzetBersih?: number;
  saldoAkhirToko?: number;
  damageUnits: number;
  damageLossRetail: number;
  priorShortageCarried: number;
  priorSurplusCredit: number;
  expectedAmount: number;
  receivedAmount: number;
  discrepancy: number;
  surplusAboveNetOpsDamage: number;
  notes?: string;
}

/**
 * Membangun data struk serah-terima kanonik langsung dari siklus hasil rekonsiliasi ledger
 * agar Struk & PDF Struk selalu 100% sinkron dengan hitungan Per Siklus.
 */
export function buildReceiptDataForDepositCycle(
  cycle: DepositCycleSummary
): CanonicalDepositReceiptData {
  const grossSalesAfterDiscount = Math.max(0, cycle.grossSales - cycle.discountTotal.max);
  const receivedAmount = cycle.receivedAmount ?? 0;
  const expectedAmount = cycle.expectedDeposit;
  return {
    depositNumber: cycle.cycleNumber,
    occurredAt: cycle.endAt ?? new Date().toISOString(),
    totalCycleRetailPotential: cycle.totalCycleRetailPotential,
    grossSalesAfterDiscount,
    otherIncomeTotal: cycle.otherIncomeTotal,
    expensesLaci: cycle.expensesLaci,
    expensesOperational: cycle.expensesOperational,
    discountManual: cycle.discountTotal.max,
    sisaBarangRetail: cycle.endingRetailValue,
    omzetBersih: cycle.omzetBersih,
    saldoAkhirToko: cycle.saldoAkhirToko,
    damageUnits: cycle.damageUnits,
    damageLossRetail: cycle.damageLossRetail,
    priorShortageCarried: 0,
    priorSurplusCredit: 0,
    expectedAmount,
    receivedAmount,
    discrepancy: receivedAmount - expectedAmount,
    surplusAboveNetOpsDamage: cycle.surplusAboveNetAfterOpsAndDamage,
    notes: cycle.depositNotes || undefined,
  };
}

export interface DepositReadinessStatus {
  stockedProductsCount: number;
  checkedProductsCount: number;
  uncheckedProductsCount: number;
  uncheckedProductNames: string[];
  needsStockCheck: boolean;
  lastDepositAt: string | null;
}

/**
 * Menghitung kesiapan cek sisa stok pada siklus setoran berjalan langsung dari ledger
 * agar tetap persisten setelah muat ulang halaman.
 */
export function getDepositReadinessStatus(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  summary?: StoreFinancialSummary
): DepositReadinessStatus {
  const effectiveSummary = summary ?? runStoreFinancialEngine(payload, catalog);
  const sortedDeposits = [...(payload.deposits || [])].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  );
  const lastDeposit = sortedDeposits.length > 0 ? sortedDeposits[sortedDeposits.length - 1] : null;
  const lastDepositMs = lastDeposit ? Date.parse(lastDeposit.occurredAt) : -Infinity;
  const latestClosedEndMs = (payload.closedPeriods || []).reduce((max, cp) => {
    const t = Date.parse(cp.periodEnd);
    return Number.isFinite(t) && t > max ? t : max;
  }, -Infinity);
  const boundaryMs = Math.max(lastDepositMs, latestClosedEndMs);

  const latestPurchaseByProduct = new Map<string, number>();
  for (const p of payload.purchaseRecords || []) {
    const ms = Date.parse(p.occurredAt);
    const prev = latestPurchaseByProduct.get(p.productId);
    if (prev === undefined || ms > prev) latestPurchaseByProduct.set(p.productId, ms);
  }

  const latestCheckByProduct = new Map<string, number>();
  for (const m of payload.stockMovements || []) {
    if (m.type !== 'CHECK_ADJUSTMENT') continue;
    const ms = Date.parse(m.occurredAt);
    const prev = latestCheckByProduct.get(m.productId);
    if (prev === undefined || ms > prev) latestCheckByProduct.set(m.productId, ms);
  }

  let stockedProductsCount = 0;
  let checkedProductsCount = 0;
  const uncheckedProductNames: string[] = [];

  for (const prod of catalog) {
    if (prod.active === false) continue;
    const availableUnits = effectiveSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    const latestPurchaseMs = latestPurchaseByProduct.get(prod.id) ?? -Infinity;
    const latestCheckMs = latestCheckByProduct.get(prod.id) ?? -Infinity;

    const hasRelevantCycleStock =
      availableUnits > 0 ||
      latestPurchaseMs > boundaryMs ||
      latestCheckMs > boundaryMs;

    if (!hasRelevantCycleStock) continue;

    stockedProductsCount += 1;

    const checkedAfterBoundary = latestCheckMs > boundaryMs;
    const checkedAfterLatestPurchase = latestPurchaseMs === -Infinity || latestCheckMs >= latestPurchaseMs;

    if (checkedAfterBoundary && checkedAfterLatestPurchase) {
      checkedProductsCount += 1;
    } else {
      uncheckedProductNames.push(prod.name);
    }
  }

  const uncheckedProductsCount = Math.max(0, stockedProductsCount - checkedProductsCount);
  return {
    stockedProductsCount,
    checkedProductsCount,
    uncheckedProductsCount,
    uncheckedProductNames,
    needsStockCheck: stockedProductsCount > 0 && uncheckedProductsCount > 0,
    lastDepositAt: lastDeposit?.occurredAt ?? null,
  };
}
