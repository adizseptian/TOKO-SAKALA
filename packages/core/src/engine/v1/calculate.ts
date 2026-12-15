import type { AppEvent, Product } from "@/domain/event";
import type { AmountRange, DepositCheck, EngineInput, EngineOutput, ProductCalculation } from "@/engine/contract";

interface Pool {
  knownUnits: number;
  knownValue: number;
  unknownUnits: number;
  latestUnitCost: number | null;
  currentPrice: number;
  intervalPrices: number[];
  lastObservedUnits: number | null;
  baselineSeen: boolean;
  unitsSold: number;
  totalStockUnits: number;
  totalStockRetailPotential: number;
  salesRevenue: AmountRange;
  costOfSoldKnown: number;
  damageLossKnown: number;
  damageUnits: number;
  damageLossRetail: number;
  usedLossKnown: number;
  unknownLossKnown: number;
  uncertainCostSold: boolean;
  notes: string[];
  certainty: ProductCalculation["certainty"];
}

const exact = (value: number): AmountRange => ({ min: value, max: value });
const addRange = (a: AmountRange, b: AmountRange): AmountRange => ({ min: a.min + b.min, max: a.max + b.max });
const subRangeFromNumber = (a: AmountRange, value: number): AmountRange => ({ min: a.min - value, max: a.max - value });
const roundHalfUp = (numerator: number, denominator: number): number => {
  if (denominator <= 0) return 0;
  return Math.floor(numerator / denominator + 0.5);
};

function orderedEvents(events: AppEvent[]): AppEvent[] {
  return [...events].sort((a, b) => {
    const timeA = Date.parse(a.occurredAt);
    const timeB = Date.parse(b.occurredAt);
    if (timeA < timeB) return -1;
    if (timeA > timeB) return 1;
    return a.seq - b.seq;
  });
}

function ensureSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) throw new Error(`ENGINE_UNSAFE_INTEGER:${label}`);
}

/** Allocate known inventory value proportionally; unknown-cost units remain a separate pool. */
function roundRatioHalfUp(value: number, numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0 || value <= 0) return 0;
  ensureSafeInteger(value, "allocationValue");
  ensureSafeInteger(numerator, "allocationNumerator");
  ensureSafeInteger(denominator, "allocationDenominator");
  const n = BigInt(value) * BigInt(numerator);
  const d = BigInt(denominator);
  return Number((n * 2n + d) / (d * 2n));
}

function removeUnits(pool: Pool, requested: number): { removed: number; knownValueRemoved: number; unknownUnitsRemoved: number } {
  const available = pool.knownUnits + pool.unknownUnits;
  const removed = Math.min(Math.max(0, requested), available);
  if (removed === 0 || available === 0) return { removed: 0, knownValueRemoved: 0, unknownUnitsRemoved: 0 };

  // Opening/legacy stock has no trustworthy modal and predates later priced purchases.
  // Consume the older unknown-cost pool first rather than assigning a later cost to it.
  const unknownOut = Math.min(pool.unknownUnits, removed);
  const knownOut = removed - unknownOut;
  const valueOut = pool.knownUnits > 0
    ? roundRatioHalfUp(pool.knownValue, knownOut, pool.knownUnits)
    : 0;

  pool.unknownUnits -= unknownOut;
  pool.knownUnits -= knownOut;
  pool.knownValue -= valueOut;
  pool.latestUnitCost = pool.knownUnits > 0 ? roundHalfUp(pool.knownValue, pool.knownUnits) : null;

  ensureSafeInteger(pool.knownUnits, "knownUnits");
  ensureSafeInteger(pool.unknownUnits, "unknownUnits");
  ensureSafeInteger(pool.knownValue, "knownValue");
  ensureSafeInteger(valueOut, "knownValueRemoved");
  return { removed, knownValueRemoved: valueOut, unknownUnitsRemoved: unknownOut };
}

function rangeFromIntervalPrices(sold: number, prices: number[]): AmountRange {
  const set = prices.length ? prices : [0];
  const min = Math.min(...set);
  const max = Math.max(...set);
  return { min: sold * min, max: sold * max };
}

function setReview(pool: Pool, note: string, defaultCertainty: ProductCalculation["certainty"] = "PERLU_DIPERIKSA"): void {
  if (!pool.notes.includes(note)) pool.notes.push(note);
  if (pool.certainty === "PASTI") pool.certainty = defaultCertainty;
  else if (defaultCertainty === "BELUM_DIKETAHUI") pool.certainty = "BELUM_DIKETAHUI";
}

/**
 * Pure calculation engine v1. Scope is deliberately the tested starter slice, not the full financial engine.
 * `asOf` is required so the caller passes time explicitly; this function does not call Date.now().
 */
export function calculate(input: EngineInput): EngineOutput {
  if (!input.asOf || !Number.isFinite(Date.parse(input.asOf))) throw new Error("ENGINE_INVALID_AS_OF");
  const productsById = new Map<string, Product>();
  const states = new Map<string, Pool>();
  for (const product of input.products) {
    productsById.set(product.id, product);
    states.set(product.id, {
      knownUnits: 0, knownValue: 0, unknownUnits: 0, latestUnitCost: null,
      currentPrice: product.sellingPrice, intervalPrices: [product.sellingPrice],
      lastObservedUnits: null, baselineSeen: false, unitsSold: 0, totalStockUnits: 0, totalStockRetailPotential: 0, salesRevenue: exact(0),
      costOfSoldKnown: 0, damageLossKnown: 0, damageUnits: 0, damageLossRetail: 0, usedLossKnown: 0, unknownLossKnown: 0,
      uncertainCostSold: false, notes: [], certainty: "PASTI"
    });
  }

  for (const initPool of input.initialPools ?? []) {
    const pool = states.get(initPool.productId);
    if (!pool) continue;
    const knownUnits = Math.max(0, Math.trunc(initPool.knownUnits));
    const knownValue = Math.max(0, Math.trunc(initPool.knownValue));
    const unknownUnits = Math.max(0, Math.trunc(initPool.unknownUnits));
    const openUnits = knownUnits + unknownUnits;
    const openPotential = openUnits * pool.currentPrice;
    ensureSafeInteger(openPotential, "openStockRetailPotential");
    pool.knownUnits = knownUnits;
    pool.knownValue = knownValue;
    pool.unknownUnits = unknownUnits;
    pool.totalStockUnits = openUnits;
    pool.totalStockRetailPotential = openPotential;
    pool.latestUnitCost = knownUnits > 0 ? roundHalfUp(knownValue, knownUnits) : null;
    pool.lastObservedUnits =
      initPool.lastObservedUnits !== undefined
        ? initPool.lastObservedUnits
        : openUnits > 0
          ? openUnits
          : null;
    pool.baselineSeen = openUnits > 0 || pool.lastObservedUnits !== null;
  }

  let otherIncome = 0;
  let expenses = 0;
  let damageLossKnown = 0;
  let damageUnits = 0;
  let damageLossRetail = 0;
  let usedLossKnown = 0;
  let unknownLossKnown = 0;
  let salesRevenue: AmountRange = exact(0);
  let storeCash: AmountRange = exact(0);
  let totalDeposits = 0;
  const depositChecks: DepositCheck[] = [];
  const issues: EngineOutput["issues"] = [];
  let globalCertainty: EngineOutput["totals"]["certainty"] = "PASTI";
  let depositCertainty: EngineOutput["totals"]["depositCertainty"] = "PASTI";

  const markGlobalReview = () => { if (globalCertainty === "PASTI") globalCertainty = "PERLU_DIPERIKSA"; };
  const markDepositReview = () => { if (depositCertainty === "PASTI") depositCertainty = "PERLU_DIPERIKSA"; };
  const events = orderedEvents(input.events);

  for (const event of events) {
    if (Date.parse(event.occurredAt) > Date.parse(input.asOf)) continue;

    if (event.type === "purchase") {
      const pool = states.get(event.productId);
      if (!pool) {
        issues.push({ code: "UNKNOWN_PRODUCT", message: "Belanja merujuk barang yang belum terdaftar.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      const purchasedUnits = event.packs * event.unitsPerPack;
      ensureSafeInteger(purchasedUnits, "purchaseUnits");
      // Moving-average cost is calculated only over units with known modal.
      // Unknown opening/legacy stock stays in its own pool and is never re-costed.
      pool.knownUnits += purchasedUnits;
      pool.knownValue += event.totalCost;
      pool.totalStockUnits += purchasedUnits;
      const purchaseRetail = purchasedUnits * pool.currentPrice;
      ensureSafeInteger(purchaseRetail, "purchaseRetailPotential");
      pool.totalStockRetailPotential += purchaseRetail;
      ensureSafeInteger(pool.totalStockRetailPotential, "totalStockRetailPotentialAfterPurchase");
      pool.latestUnitCost = pool.knownUnits > 0 ? roundHalfUp(pool.knownValue, pool.knownUnits) : null;
      ensureSafeInteger(pool.knownUnits, "knownUnitsAfterPurchase");
      ensureSafeInteger(pool.knownValue, "knownValueAfterPurchase");
      if (event.sourceMoney === "LACI" || event.sourceMoney === "STORE") storeCash = subRangeFromNumber(storeCash, event.totalCost);
      continue;
    }

    if (event.type === "stock_in") {
      const pool = states.get(event.productId);
      if (!pool) {
        issues.push({ code: "UNKNOWN_PRODUCT", message: "Stok masuk merujuk barang yang belum terdaftar.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      pool.unknownUnits += event.units;
      pool.totalStockUnits += event.units;
      const stockInRetail = event.units * pool.currentPrice;
      ensureSafeInteger(stockInRetail, "stockInRetailPotential");
      pool.totalStockRetailPotential += stockInRetail;
      ensureSafeInteger(pool.totalStockRetailPotential, "totalStockRetailPotentialAfterStockIn");
      pool.baselineSeen = true;
      ensureSafeInteger(pool.unknownUnits, "unknownUnitsAfterStockIn");
      continue;
    }

    if (event.type === "opening_stock") {
      const pool = states.get(event.productId);
      if (!pool) {
        issues.push({ code: "UNKNOWN_PRODUCT", message: "Cek sisa merujuk barang yang belum terdaftar.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      if (pool.baselineSeen || pool.knownUnits + pool.unknownUnits > 0) {
        setReview(pool, "Stok awal muncul setelah ada pergerakan stok; perlu diperiksa agar tidak menghitung ganda.");
        issues.push({ code: "OPENING_STOCK_ORDER", message: "Stok awal tercatat setelah pergerakan stok.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      if (event.unitCost === undefined) {
        pool.unknownUnits += event.units;
      } else {
        pool.knownUnits += event.units;
        pool.knownValue += event.units * event.unitCost;
        pool.latestUnitCost = pool.knownUnits > 0 ? pool.knownValue / pool.knownUnits : null;
      }
      pool.totalStockUnits += event.units;
      const openingRetail = event.units * pool.currentPrice;
      ensureSafeInteger(openingRetail, "openingStockRetailPotential");
      pool.totalStockRetailPotential += openingRetail;
      ensureSafeInteger(pool.totalStockRetailPotential, "totalStockRetailPotentialAfterOpening");
      pool.lastObservedUnits = event.units;
      pool.baselineSeen = true;
      continue;
    }

    if (event.type === "no_sales_statement") {
      const pool = states.get(event.productId);
      if (!pool) {
        issues.push({ code: "UNKNOWN_PRODUCT", message: "Pernyataan tidak ada penjualan merujuk barang yang belum terdaftar.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      if (!pool.baselineSeen) {
        setReview(pool, "Pernyataan tidak ada penjualan belum memiliki acuan stok.");
        issues.push({ code: "NO_SALES_WITHOUT_BASELINE", message: "Cek sisa perlu menjadi acuan sebelum pernyataan tidak ada penjualan.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      // The user's explicit statement closes the prior price interval without inventing a stock count.
      pool.intervalPrices = [pool.currentPrice];
      continue;
    }

    if (event.type === "price_change") {
      const pool = states.get(event.productId);
      if (!pool) { markGlobalReview(); markDepositReview(); continue; }
      pool.currentPrice = event.sellingPrice;
      pool.intervalPrices.push(event.sellingPrice);
      continue;
    }

    if (event.type === "stock_check") {
      const pool = states.get(event.productId);
      if (!pool) {
        issues.push({ code: "UNKNOWN_PRODUCT", message: "Cek sisa merujuk barang yang belum terdaftar.", eventId: event.id, productId: event.productId });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      const available = pool.knownUnits + pool.unknownUnits;
      if (event.observedUnits > available) {
        setReview(pool, `Sisa fisik (${event.observedUnits}) lebih banyak daripada stok yang dapat dijelaskan (${available}). Tidak dibuat penjualan negatif.`);
        issues.push({ code: "STOCK_EXCESS", message: "Sisa fisik lebih banyak daripada stok catatan.", productId: event.productId, eventId: event.id });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      const sold = available - event.observedUnits;
      const revenue = rangeFromIntervalPrices(sold, pool.intervalPrices);
      const removed = removeUnits(pool, sold);
      pool.unitsSold += sold;
      pool.salesRevenue = addRange(pool.salesRevenue, revenue);
      pool.costOfSoldKnown += removed.knownValueRemoved;
      salesRevenue = addRange(salesRevenue, revenue);
      storeCash = addRange(storeCash, revenue);
      if (removed.unknownUnitsRemoved > 0) {
        pool.uncertainCostSold = true;
        setReview(pool, `${removed.unknownUnitsRemoved} pcs terjual berasal dari stok yang modalnya belum diketahui.`, "BELUM_DIKETAHUI");
        issues.push({ code: "UNKNOWN_MODAL_SOLD", message: "Sebagian modal barang terjual belum diketahui.", productId: event.productId, eventId: event.id });
        globalCertainty = "BELUM_DIKETAHUI";
      }
      if (revenue.min !== revenue.max) {
        setReview(pool, "Harga jual berubah sebelum cek sisa; penjualan ditampilkan sebagai kisaran.");
        issues.push({ code: "MIXED_SELLING_PRICE", message: "Harga jual berubah di dalam interval cek sisa; penjualan belum pasti.", productId: event.productId, eventId: event.id });
        markGlobalReview();
        markDepositReview();
      }
      pool.lastObservedUnits = event.observedUnits;
      pool.baselineSeen = true;
      pool.intervalPrices = [pool.currentPrice];
      continue;
    }

    if (event.type === "loss") {
      const pool = states.get(event.productId);
      if (!pool) { markGlobalReview(); markDepositReview(); continue; }
      const available = pool.knownUnits + pool.unknownUnits;
      if (event.units > available) {
        setReview(pool, "Jumlah barang keluar melebihi stok yang dapat dijelaskan.");
        issues.push({ code: "LOSS_EXCEEDS_STOCK", message: "Jumlah barang keluar melebihi stok catatan.", productId: event.productId, eventId: event.id });
        markGlobalReview();
        markDepositReview();
        continue;
      }
      const removed = removeUnits(pool, event.units);
      if (event.reason === "DAMAGE") {
        pool.damageLossKnown += removed.knownValueRemoved;
        damageLossKnown += removed.knownValueRemoved;
        pool.damageUnits += removed.removed;
        damageUnits += removed.removed;
        const retailValue = removed.removed * pool.currentPrice;
        ensureSafeInteger(retailValue, "damageLossRetail");
        pool.damageLossRetail += retailValue;
        damageLossRetail += retailValue;
        ensureSafeInteger(damageLossRetail, "totalDamageLossRetail");
      }
      if (event.reason === "USED") {
        pool.usedLossKnown += removed.knownValueRemoved;
        usedLossKnown += removed.knownValueRemoved;
        pool.totalStockUnits = Math.max(0, pool.totalStockUnits - removed.removed);
        pool.totalStockRetailPotential = Math.max(0, pool.totalStockRetailPotential - removed.removed * pool.currentPrice);
      }
      if (event.reason === "UNKNOWN") {
        pool.unknownLossKnown += removed.knownValueRemoved;
        unknownLossKnown += removed.knownValueRemoved;
        pool.totalStockUnits = Math.max(0, pool.totalStockUnits - removed.removed);
        pool.totalStockRetailPotential = Math.max(0, pool.totalStockRetailPotential - removed.removed * pool.currentPrice);
      }
      if (removed.unknownUnitsRemoved > 0) {
        pool.uncertainCostSold = true;
        setReview(pool, `Modal ${removed.unknownUnitsRemoved} pcs barang keluar belum diketahui.`, "BELUM_DIKETAHUI");
        globalCertainty = "BELUM_DIKETAHUI";
      }
      continue;
    }

    if (event.type === "expense") {
      expenses += event.amount;
      if (event.sourceMoney === "LACI" || event.sourceMoney === "STORE") storeCash = subRangeFromNumber(storeCash, event.amount);
      continue;
    }
    if (event.type === "other_income") {
      otherIncome += event.amount;
      storeCash = addRange(storeCash, exact(event.amount));
      continue;
    }
    if (event.type === "cash_adjustment") {
      storeCash = addRange(storeCash, exact(event.amount));
      if (event.amount !== 0) {
        markGlobalReview();
        markDepositReview();
      }
      continue;
    }
    if (event.type === "deposit") {
      const expected = storeCash;
      const difference = { min: event.amount - expected.max, max: event.amount - expected.min };
      let certainty: DepositCheck["certainty"] = "PASTI";
      if (expected.min !== expected.max) certainty = "PERLU_DIPERIKSA";
      depositChecks.push({ eventId: event.id, actualAmount: event.amount, expectedBeforeDeposit: { ...expected }, difference, certainty });
      totalDeposits += event.amount;
      storeCash = subRangeFromNumber(storeCash, event.amount);
      continue;
    }
  }

  const productResults: ProductCalculation[] = [...states.entries()].map(([productId, pool]) => {
    const product = productsById.get(productId)!;
    return {
      productId, name: product.name,
      availableUnits: pool.knownUnits + pool.unknownUnits,
      knownCostUnits: pool.knownUnits,
      unknownCostUnits: pool.unknownUnits,
      knownInventoryValue: pool.knownValue,
      lastObservedUnits: pool.lastObservedUnits,
      unitsSold: pool.unitsSold,
      totalStockUnits: pool.totalStockUnits,
      totalStockRetailPotential: pool.totalStockRetailPotential,
      salesRevenue: pool.salesRevenue,
      costOfSoldKnown: pool.costOfSoldKnown,
      damageLossKnown: pool.damageLossKnown,
      damageUnits: pool.damageUnits,
      damageLossRetail: pool.damageLossRetail,
      usedLossKnown: pool.usedLossKnown,
      unknownLossKnown: pool.unknownLossKnown,
      certainty: pool.certainty,
      notes: pool.notes,
      latestUnitCost: pool.latestUnitCost,
    };
  });

  const allProductsChecked = productResults.every(p => p.lastObservedUnits !== null);
  const uncertainCostSold = [...states.values()].some(p => p.uncertainCostSold);
  const hasPriceRange = salesRevenue.min !== salesRevenue.max;
  const costOfGoodsSoldKnown = productResults.reduce((sum, p) => sum + p.costOfSoldKnown, 0);
  const knownProfitLower = salesRevenue.min + otherIncome - costOfGoodsSoldKnown - damageLossKnown - usedLossKnown - unknownLossKnown - expenses;
  const knownProfitUpper = salesRevenue.max + otherIncome - costOfGoodsSoldKnown - damageLossKnown - usedLossKnown - unknownLossKnown - expenses;
  const profit = uncertainCostSold ? null : { min: knownProfitLower, max: knownProfitUpper };

  if (uncertainCostSold) globalCertainty = "BELUM_DIKETAHUI";
  else if (hasPriceRange || !allProductsChecked || productResults.some(p => p.certainty !== "PASTI") || issues.length > 0) {
    if (globalCertainty === "PASTI") globalCertainty = "PERLU_DIPERIKSA";
  }
  if (hasPriceRange || storeCash.min !== storeCash.max || !allProductsChecked) {
    markDepositReview();
  }
  if (!allProductsChecked) issues.push({ code: "PRODUCT_NOT_CHECKED", message: "Ada barang yang belum memiliki cek sisa. Hasil keseluruhan belum final." });

  for (const range of [salesRevenue, storeCash]) {
    ensureSafeInteger(range.min, "range.min");
    ensureSafeInteger(range.max, "range.max");
  }

  return {
    products: productResults,
    totals: {
      unitsSold: productResults.reduce((sum, p) => sum + p.unitsSold, 0),
      totalStockUnits: productResults.reduce((sum, p) => sum + p.totalStockUnits, 0),
      totalStockRetailPotential: productResults.reduce((sum, p) => sum + p.totalStockRetailPotential, 0),
      salesRevenue,
      costOfGoodsSoldKnown,
      otherIncome,
      expenses,
      damageLossKnown,
      damageUnits,
      damageLossRetail,
      usedLossKnown,
      unknownLossKnown,
      profit,
      certainty: globalCertainty,
      depositCertainty,
      storeCashAfterDeposits: storeCash,
      totalDeposits
    },
    depositChecks,
    issues
  };
}
