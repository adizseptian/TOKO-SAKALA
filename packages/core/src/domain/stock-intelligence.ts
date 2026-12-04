import type { CatalogProduct, StoreFinancialSummary } from '@/engine/v1/engineBridge';
import { runStoreFinancialEngine } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage/types';

export type StockIntelligenceBucket =
  | 'RESTOCKED'
  | 'LATEST_STOCK'
  | 'UNSOLD'
  | 'LEAST_SOLD';

export interface RestockedItemInsight {
  productId: string;
  name: string;
  category: string;
  unit: string;
  packsAdded: number;
  unitsAdded: number;
  totalCost: number;
  latestOccurredAt: string;
  currentAvailableUnits: number;
  isRestock: boolean;
}

export interface ProductStockInsight {
  productId: string;
  name: string;
  category: string;
  unit: string;
  availableUnits: number;
  lastObservedUnits: number | null;
  unitsSold: number;
  hasBaseline: boolean;
  latestUnitCost: number | null;
  sellingPricePerUnit: number;
}

export interface StockIntelligenceSnapshot {
  asOfIso: string;
  windowStartIso: string;
  engineSummary: StoreFinancialSummary;
  recentRestocked: RestockedItemInsight[];
  recentRestockedTotalUnits: number;
  latestStock: ProductStockInsight[];
  totalAvailableUnits: number;
  unsoldItems: ProductStockInsight[];
  leastSoldItems: ProductStockInsight[];
  restockedProductIds: Set<string>;
  unsoldProductIds: Set<string>;
  leastSoldProductIds: Set<string>;
}

/**
 * Pure point-in-time intelligence projection for Katalog & Cek Sisa Stok.
 * Delegates all stock quantities, costs, and sales counts directly to `runStoreFinancialEngine`.
 * Never alters any financial formula or ledger state.
 */
export function computeStockIntelligenceSnapshot(
  payload: TokoSakalaPayload,
  catalog: CatalogProduct[],
  asOfIso: string,
  windowStartIso?: string,
): StockIntelligenceSnapshot {
  const parsedAsOf = Date.parse(asOfIso);
  const safeAsOfMs = Number.isFinite(parsedAsOf) ? parsedAsOf : Date.now();
  const effectiveAsOfIso = new Date(safeAsOfMs).toISOString();

  // Default restock lookback window: start of local calendar day at `asOfIso`
  let effectiveStartMs: number;
  if (windowStartIso && Number.isFinite(Date.parse(windowStartIso))) {
    effectiveStartMs = Date.parse(windowStartIso);
  } else {
    const d = new Date(safeAsOfMs);
    d.setHours(0, 0, 0, 0);
    effectiveStartMs = d.getTime();
  }
  const effectiveWindowStartIso = new Date(effectiveStartMs).toISOString();

  const engineSummary = runStoreFinancialEngine(payload, catalog, effectiveAsOfIso);
  const catalogById = new Map<string, CatalogProduct>();
  for (const item of catalog) {
    catalogById.set(item.id, item);
  }

  // 1. Recent purchases / restocks active by `effectiveAsOfIso`
  const restockMap = new Map<string, RestockedItemInsight>();
  const priorPurchaseProductIds = new Set<string>();

  for (const purch of payload.purchaseRecords || []) {
    const t = Date.parse(purch.occurredAt);
    if (!Number.isFinite(t) || t > safeAsOfMs) continue;
    if (t < effectiveStartMs) {
      priorPurchaseProductIds.add(purch.productId);
    }
  }

  for (const mov of payload.stockMovements || []) {
    const t = Date.parse(mov.occurredAt);
    if (!Number.isFinite(t) || t >= effectiveStartMs) continue;
    if (mov.type === 'IN_PURCHASE' || mov.type === 'CHECK_ADJUSTMENT') {
      priorPurchaseProductIds.add(mov.productId);
    }
  }

  for (const purch of payload.purchaseRecords || []) {
    const t = Date.parse(purch.occurredAt);
    if (!Number.isFinite(t) || t < effectiveStartMs || t > safeAsOfMs) continue;
    const prod = catalogById.get(purch.productId);
    if (!prod || prod.active === false) continue;

    const unitsAdded = purch.packs * purch.unitsPerPack;
    const stockRow = engineSummary.stockByProduct.get(prod.id);
    const existing = restockMap.get(prod.id);
    if (existing) {
      existing.packsAdded += purch.packs;
      existing.unitsAdded += unitsAdded;
      existing.totalCost += purch.totalCost;
      if (Date.parse(purch.occurredAt) > Date.parse(existing.latestOccurredAt)) {
        existing.latestOccurredAt = purch.occurredAt;
      }
    } else {
      restockMap.set(prod.id, {
        productId: prod.id,
        name: prod.name,
        category: prod.category,
        unit: prod.unit,
        packsAdded: purch.packs,
        unitsAdded,
        totalCost: purch.totalCost,
        latestOccurredAt: purch.occurredAt,
        currentAvailableUnits: stockRow?.availableUnits ?? 0,
        isRestock: priorPurchaseProductIds.has(prod.id),
      });
    }
  }

  // Fallback: if no purchase window hit today, still surface the most recent restock batch up to asOfIso
  if (restockMap.size === 0) {
    const validPurchases = (payload.purchaseRecords || [])
      .filter((p) => {
        const t = Date.parse(p.occurredAt);
        const prod = catalogById.get(p.productId);
        return Number.isFinite(t) && t <= safeAsOfMs && prod && prod.active !== false;
      })
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

    if (validPurchases.length > 0) {
      const latestDay = new Date(Date.parse(validPurchases[0].occurredAt));
      latestDay.setHours(0, 0, 0, 0);
      const dayStart = latestDay.getTime();
      const dayEnd = dayStart + 86_400_000 - 1;

      for (const purch of validPurchases) {
        const t = Date.parse(purch.occurredAt);
        if (t < dayStart || t > Math.min(dayEnd, safeAsOfMs)) continue;
        const prod = catalogById.get(purch.productId)!;
        const unitsAdded = purch.packs * purch.unitsPerPack;
        const stockRow = engineSummary.stockByProduct.get(prod.id);
        const priorExists = (payload.purchaseRecords || []).some(
          (other) => other.productId === prod.id && Date.parse(other.occurredAt) < dayStart,
        );
        const existing = restockMap.get(prod.id);
        if (existing) {
          existing.packsAdded += purch.packs;
          existing.unitsAdded += unitsAdded;
          existing.totalCost += purch.totalCost;
        } else {
          restockMap.set(prod.id, {
            productId: prod.id,
            name: prod.name,
            category: prod.category,
            unit: prod.unit,
            packsAdded: purch.packs,
            unitsAdded,
            totalCost: purch.totalCost,
            latestOccurredAt: purch.occurredAt,
            currentAvailableUnits: stockRow?.availableUnits ?? 0,
            isRestock: priorExists,
          });
        }
      }
    }
  }

  const recentRestocked = [...restockMap.values()].sort(
    (a, b) => Date.parse(b.latestOccurredAt) - Date.parse(a.latestOccurredAt),
  );
  const recentRestockedTotalUnits = recentRestocked.reduce((sum, item) => sum + item.unitsAdded, 0);

  // 2. Active product stock insights from engine output
  const activeProducts = catalog.filter((p) => p.active !== false);
  const insights: ProductStockInsight[] = activeProducts.map((prod) => {
    const stockRow = engineSummary.stockByProduct.get(prod.id);
    const availableUnits = stockRow?.availableUnits ?? 0;
    const lastObservedUnits = stockRow?.lastObservedUnits ?? null;
    const unitsSold = stockRow?.unitsSold ?? 0;
    return {
      productId: prod.id,
      name: prod.name,
      category: prod.category,
      unit: prod.unit,
      availableUnits,
      lastObservedUnits,
      unitsSold,
      hasBaseline: lastObservedUnits !== null || availableUnits > 0,
      latestUnitCost: stockRow?.latestUnitCost ?? null,
      sellingPricePerUnit: prod.sellingPricePerUnit,
    };
  });

  // Sort Stok Terbaru descending by availableUnits (non-zero first)
  const latestStock = insights
    .filter((i) => i.availableUnits > 0 || i.lastObservedUnits !== null)
    .sort((a, b) => b.availableUnits - a.availableUnits || a.name.localeCompare(b.name));

  // Unsold items: items that have stock or baseline and recorded 0 units sold up to asOfIso
  const unsoldItems = insights
    .filter((i) => i.unitsSold === 0 && (i.availableUnits > 0 || i.lastObservedUnits !== null))
    .sort((a, b) => b.availableUnits - a.availableUnits || a.name.localeCompare(b.name));

  // Least sold items: items with > 0 units sold sorted ascending (slow-moving top)
  const leastSoldItems = insights
    .filter((i) => i.unitsSold > 0)
    .sort((a, b) => a.unitsSold - b.unitsSold || b.availableUnits - a.availableUnits);

  return {
    asOfIso: effectiveAsOfIso,
    windowStartIso: effectiveWindowStartIso,
    engineSummary,
    recentRestocked,
    recentRestockedTotalUnits,
    latestStock,
    totalAvailableUnits: insights.reduce((sum, i) => sum + i.availableUnits, 0),
    unsoldItems,
    leastSoldItems,
    restockedProductIds: new Set(recentRestocked.map((r) => r.productId)),
    unsoldProductIds: new Set(unsoldItems.map((u) => u.productId)),
    leastSoldProductIds: new Set(leastSoldItems.map((l) => l.productId)),
  };
}
