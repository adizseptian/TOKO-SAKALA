import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import { getProductAverageUnitCost, type StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ProductItem } from '@/screens/appShared';
import type { TokoSakalaPayload } from '@/storage';
import { extractPackUnitLabel } from '@/utils/catalogUnits';

export interface ProductNameSuggestion {
  product: ProductItem;
  matchRank: number;
  isExactMatch: boolean;
  availableUnits: number;
  isArchived: boolean;
  purchaseBatchCount: number;
  hasClosedPeriodHistory: boolean;
  closedPeriodLabels: string[];
  lastUnitCost: number | null;
  packLabel: string;
}

export function normalizeProductQuery(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getMatchScore(candidateRaw: string, queryNorm: string): number | null {
  if (!queryNorm) return null;
  const candidateNorm = normalizeProductQuery(candidateRaw);
  if (!candidateNorm) return null;
  if (candidateNorm === queryNorm) return 0;
  if (candidateNorm.startsWith(queryNorm)) return 1;
  const words = candidateNorm.split(' ');
  if (words.some((w) => w.startsWith(queryNorm))) return 2;
  if (candidateNorm.includes(queryNorm)) return 3;
  return null;
}

function formatClosedPeriodBadge(startIso: string, endIso: string, label?: string): string {
  if (label && label.trim()) return label.trim();
  const fmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  const startDate = new Date(startIso);
  const endDate = new Date(endIso);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return 'Periode tutup';
  }
  return `${fmt.format(startDate)}-${fmt.format(endDate)}`;
}

export interface PureProductNameSuggestion {
  name: string;
  primaryProduct: ProductItem;
  matchRank: number;
  isExactMatch: boolean;
}

/**
 * Generates instant (< 0.4s) strict query-driven, deduplicated, pure product-name suggestions
 * when at least 1 non-whitespace character is typed, spanning all active, archived,
 * sold-out, and closed-period catalog items without blocking creation.
 */
export function buildPureProductNameSuggestions(params: {
  query: string;
  catalogList: readonly ProductItem[];
  storeSummary?: StoreFinancialSummary;
  excludeProductId?: string | null;
  limit?: number;
}): PureProductNameSuggestion[] {
  const {
    query,
    catalogList,
    storeSummary,
    excludeProductId = null,
    limit = 8,
  } = params;

  const queryNorm = normalizeProductQuery(query);
  if (!queryNorm) return [];

  const byNormName = new Map<
    string,
    {
      name: string;
      primaryProduct: ProductItem;
      matchRank: number;
      isExactMatch: boolean;
      isActive: boolean;
      availableUnits: number;
    }
  >();

  for (const product of catalogList) {
    if (excludeProductId && product.id === excludeProductId) continue;
    const rawName = product.name.trim();
    if (!rawName) continue;
    const nameNorm = normalizeProductQuery(rawName);
    if (!nameNorm) continue;

    const score = getMatchScore(rawName, queryNorm);
    if (score === null) continue;
    const rank = score;
    const isExactMatch = score === 0;

    const isActive = product.active !== false;
    const availableUnits = storeSummary?.stockByProduct.get(product.id)?.availableUnits ?? 0;
    const existing = byNormName.get(nameNorm);

    if (!existing) {
      byNormName.set(nameNorm, {
        name: rawName,
        primaryProduct: product,
        matchRank: rank,
        isExactMatch,
        isActive,
        availableUnits,
      });
      continue;
    }

    // Deduplicate: keep canonical entry preferring active & higher available stock
    const shouldReplace =
      (isActive && !existing.isActive) ||
      (isActive === existing.isActive && availableUnits > existing.availableUnits);

    if (shouldReplace) {
      byNormName.set(nameNorm, {
        name: rawName,
        primaryProduct: product,
        matchRank: Math.min(existing.matchRank, rank),
        isExactMatch: existing.isExactMatch || isExactMatch,
        isActive,
        availableUnits,
      });
    }
  }

  const deduped = Array.from(byNormName.values());
  deduped.sort((a, b) => {
    if (a.matchRank !== b.matchRank) return a.matchRank - b.matchRank;
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    if (b.availableUnits !== a.availableUnits) return b.availableUnits - a.availableUnits;
    return a.name.localeCompare(b.name, 'id-ID');
  });

  return deduped.slice(0, Math.max(1, limit)).map((entry) => ({
    name: entry.name,
    primaryProduct: entry.primaryProduct,
    matchRank: entry.matchRank,
    isExactMatch: entry.isExactMatch,
  }));
}

/**
 * Generates ranked autocomplete suggestions from ALL previously recorded products
 * (active, sold-out 0 pcs, archived, and closed-period items) without ever blocking creation.
 */
export function buildProductNameSuggestions(params: {
  query: string;
  catalogList: readonly ProductItem[];
  docPayload: TokoSakalaPayload;
  storeSummary: StoreFinancialSummary;
  excludeProductId?: string | null;
  limit?: number;
}): ProductNameSuggestion[] {
  const {
    query,
    catalogList,
    docPayload,
    storeSummary,
    excludeProductId = null,
    limit = 6,
  } = params;

  const queryNorm = normalizeProductQuery(query);
  if (!queryNorm) return [];

  const closedPeriods = docPayload.closedPeriods || [];

  const batchCounts = new Map<string, number>();
  const closedPeriodsByProduct = new Map<string, Set<string>>();

  const trackDate = (productId: string, occurredAt: string) => {
    const cp = findClosedPeriodForDate(closedPeriods, occurredAt);
    if (!cp) return;
    let set = closedPeriodsByProduct.get(productId);
    if (!set) {
      set = new Set<string>();
      closedPeriodsByProduct.set(productId, set);
    }
    set.add(formatClosedPeriodBadge(cp.periodStart, cp.periodEnd, cp.label));
  };

  for (const p of docPayload.purchaseRecords || []) {
    batchCounts.set(p.productId, (batchCounts.get(p.productId) ?? 0) + 1);
    trackDate(p.productId, p.occurredAt);
  }
  for (const m of docPayload.stockMovements || []) {
    trackDate(m.productId, m.occurredAt);
  }
  for (const s of docPayload.salesRecords || []) {
    trackDate(s.productId, s.occurredAt);
  }

  const ranked: ProductNameSuggestion[] = [];
  for (const product of catalogList) {
    if (excludeProductId && product.id === excludeProductId) continue;
    const rank = getMatchScore(product.name, queryNorm);
    if (rank === null) continue;

    const availableUnits = storeSummary.stockByProduct.get(product.id)?.availableUnits ?? 0;
    const closedSet = closedPeriodsByProduct.get(product.id);
    const closedPeriodLabels = closedSet ? Array.from(closedSet) : [];

    ranked.push({
      product,
      matchRank: rank,
      isExactMatch: rank === 0,
      availableUnits,
      isArchived: product.active === false,
      purchaseBatchCount: batchCounts.get(product.id) ?? 0,
      hasClosedPeriodHistory: closedPeriodLabels.length > 0,
      closedPeriodLabels,
      lastUnitCost: getProductAverageUnitCost(product.id, docPayload, catalogList as ProductItem[]),
      packLabel: extractPackUnitLabel(product.unit),
    });
  }

  ranked.sort((a, b) => {
    if (a.matchRank !== b.matchRank) return a.matchRank - b.matchRank;
    if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1;
    if (b.availableUnits !== a.availableUnits) return b.availableUnits - a.availableUnits;
    return a.product.name.localeCompare(b.product.name, 'id-ID');
  });

  return ranked.slice(0, Math.max(1, limit));
}

export interface ProductSaveReusePlan<TOut = ProductItem> {
  targetProduct: TOut;
  isReusingExisting: boolean;
  wasReactivated: boolean;
}

/**
 * Resolves how a product form save maps to the active catalog without blocking on prior names
 * or finished/closed-period items. Closed-period snapshots & ledger history stay completely untouched.
 */
export function resolveNonBlockingProductSaveTarget<
  TIn extends { id: string; name: string; active?: boolean },
  TOut = TIn,
>(params: {
  editingProductId: string | null;
  trimmedName: string;
  catalogProducts: readonly TIn[];
  mode: 'reuse_existing' | 'create_new';
  preferredMatchId?: string | null;
  buildUpdatedProduct: (existing?: TIn) => TOut;
}): ProductSaveReusePlan<TOut> {
  const {
    editingProductId,
    trimmedName,
    catalogProducts,
    mode,
    preferredMatchId = null,
    buildUpdatedProduct,
  } = params;

  if (editingProductId) {
    const existing = catalogProducts.find((p) => p.id === editingProductId);
    const targetProduct = buildUpdatedProduct(existing);
    return {
      targetProduct,
      isReusingExisting: Boolean(existing),
      wasReactivated: false,
    };
  }

  if (mode === 'reuse_existing') {
    const queryNorm = normalizeProductQuery(trimmedName);
    const matched =
      (preferredMatchId ? catalogProducts.find((p) => p.id === preferredMatchId) : undefined) ??
      catalogProducts.find((p) => normalizeProductQuery(p.name) === queryNorm);

    if (matched) {
      const wasReactivated = matched.active === false;
      const targetProduct = buildUpdatedProduct({ ...matched, active: true });
      return {
        targetProduct,
        isReusingExisting: true,
        wasReactivated,
      };
    }
  }

  return {
    targetProduct: buildUpdatedProduct(undefined),
    isReusingExisting: false,
    wasReactivated: false,
  };
}
