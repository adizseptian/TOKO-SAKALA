import { describe, expect, it } from 'vitest';
import { createDefaultPayload, type StorageProduct, type TokoSakalaPayload } from '../../apps/web/src/storage';
import { runStoreFinancialEngine } from '../../packages/core/src/engine/v1/engineBridge';
import { buildDepositCycles } from '../../packages/core/src/domain/deposit-cycles';
import type { ProductItem, UnifiedHistoryItem } from '../../apps/web/src/screens/appShared';
import {
  buildProductNameSuggestions,
  buildPureProductNameSuggestions,
  resolveNonBlockingProductSaveTarget,
} from '../../apps/web/src/utils/productNameSuggestions';
import {
  buildCommandPaletteIndex,
  searchCommandPaletteIndex,
} from '../../apps/web/src/utils/commandPaletteIndex';
import {
  DEFAULT_QUICK_COMMANDS,
  getOrderedQuickCommands,
  moveQuickCommand,
  sanitizeCommandPalettePrefs,
  togglePinQuickCommand,
} from '../../apps/web/src/utils/commandPalettePrefs';

function createCrossPeriodFixture() {
  const piaProduct: StorageProduct & ProductItem = {
    id: 'prod-pia',
    name: 'PIA',
    category: 'Snack',
    unit: 'Toples (20 pcs)',
    packSize: 20,
    costPerPack: 40_000,
    sellingPricePerUnit: 3_000,
    icon: '🥟',
    active: false, // archived after selling out in earlier periods
  };

  const aquaProduct: StorageProduct & ProductItem = {
    id: 'prod-aqua',
    name: 'Aqua 600ml',
    category: 'Minuman',
    unit: 'Dus (24 pcs)',
    packSize: 24,
    costPerPack: 48_000,
    sellingPricePerUnit: 3_000,
    icon: '🥤',
    active: true,
  };

  const payload: TokoSakalaPayload = {
    ...createDefaultPayload(),
    products: [piaProduct, aquaProduct],
    purchaseRecords: [
      {
        id: 'purch-pia-1',
        occurredAt: '2026-10-02T08:00:00.000Z',
        productId: 'prod-pia',
        packs: 1,
        unitsPerPack: 20,
        totalCost: 40_000,
        sourceMoney: 'SETORAN',
      },
      {
        id: 'purch-pia-2',
        occurredAt: '2026-11-05T08:00:00.000Z',
        productId: 'prod-pia',
        packs: 1,
        unitsPerPack: 20,
        totalCost: 42_000,
        sourceMoney: 'SETORAN',
      },
    ],
    stockMovements: [
      {
        id: 'mov-pia-in-1',
        occurredAt: '2026-10-02T08:00:00.000Z',
        productId: 'prod-pia',
        type: 'IN_PURCHASE',
        quantity: 20,
        unit: 'pcs',
      },
      {
        id: 'mov-pia-chk-1',
        occurredAt: '2026-10-10T18:00:00.000Z',
        productId: 'prod-pia',
        type: 'CHECK_ADJUSTMENT',
        quantity: 0,
        unit: 'pcs',
      },
      {
        id: 'mov-pia-in-2',
        occurredAt: '2026-11-05T08:00:00.000Z',
        productId: 'prod-pia',
        type: 'IN_PURCHASE',
        quantity: 20,
        unit: 'pcs',
      },
      {
        id: 'mov-pia-chk-2',
        occurredAt: '2026-11-12T18:00:00.000Z',
        productId: 'prod-pia',
        type: 'CHECK_ADJUSTMENT',
        quantity: 0,
        unit: 'pcs',
      },
    ],
    salesRecords: [
      {
        id: 'sale-pia-1',
        occurredAt: '2026-10-10T18:00:00.000Z',
        productId: 'prod-pia',
        soldUnits: 20,
        unitSellingPrice: 3_000,
        totalSalesValue: 60_000,
        isCalculatedFromStockCheck: true,
      },
      {
        id: 'sale-pia-2',
        occurredAt: '2026-11-12T18:00:00.000Z',
        productId: 'prod-pia',
        soldUnits: 20,
        unitSellingPrice: 3_000,
        totalSalesValue: 60_000,
        isCalculatedFromStockCheck: true,
      },
    ],
    expenses: [
      {
        id: 'exp-diskon-pia',
        occurredAt: '2026-11-08T10:00:00.000Z',
        description: 'Diskon PIA Akhir Pekan',
        amount: 5_000,
        sourceMoney: 'LACI',
        expenseCategory: 'DISKON',
        discountDay: 'Minggu',
      },
    ],
    closedPeriods: [
      {
        id: 'cp-1',
        periodStart: '2026-10-01T00:00:00.000Z',
        periodEnd: '2026-10-31T23:59:59.000Z',
        closedAt: '2026-11-01T01:00:00.000Z',
        label: 'Periode Oktober 2026',
        totalSales: 60_000,
        totalExpenses: 0,
        totalDeposits: 0,
        finalCashBalance: 60_000,
        isLocked: true,
      },
      {
        id: 'cp-2',
        periodStart: '2026-11-01T00:00:00.000Z',
        periodEnd: '2026-11-30T23:59:59.000Z',
        closedAt: '2026-12-01T01:00:00.000Z',
        label: 'Periode November 2026',
        totalSales: 60_000,
        totalExpenses: 5_000,
        totalDeposits: 0,
        finalCashBalance: 55_000,
        isLocked: true,
      },
    ],
  };

  const catalogList: ProductItem[] = [piaProduct, aquaProduct];
  const storeSummary = runStoreFinancialEngine(payload, catalogList);
  const depositCycles = buildDepositCycles(payload, catalogList);

  const historyItems: UnifiedHistoryItem[] = [
    {
      id: 'purch-pia-2',
      rawId: 'purch-pia-2',
      recordType: 'purchase',
      isLockedByPeriod: true,
      time: '2026-11-05T08:00:00.000Z',
      timeMs: Date.parse('2026-11-05T08:00:00.000Z'),
      type: 'belanja',
      typeLabel: 'Belanja',
      summary: 'PIA (1 kemasan)',
      nominal: 42_000,
      nominalText: '-Rp 42.000',
      detailTitle: 'Rincian Belanja: PIA',
      detailRows: [],
    },
    {
      id: 'exp-diskon-pia',
      rawId: 'exp-diskon-pia',
      recordType: 'expense',
      isLockedByPeriod: true,
      time: '2026-11-08T10:00:00.000Z',
      timeMs: Date.parse('2026-11-08T10:00:00.000Z'),
      type: 'biaya',
      typeLabel: 'Diskon',
      summary: 'Diskon PIA Akhir Pekan',
      nominal: 5_000,
      nominalText: '-Rp 5.000',
      detailTitle: 'Rincian Diskon',
      detailRows: [],
    },
  ];

  return { payload, catalogList, storeSummary, depositCycles, historyItems, piaProduct };
}

describe('Non-blocking product name suggestions across closed periods', () => {
  it('surfaces previously created products (including archived 0-pcs closed-period items) from first character', () => {
    const { payload, catalogList, storeSummary } = createCrossPeriodFixture();

    const suggestions = buildProductNameSuggestions({
      query: 'PI',
      catalogList,
      docPayload: payload,
      storeSummary,
    });

    expect(suggestions.length).toBe(1);
    expect(suggestions[0].product.name).toBe('PIA');
    expect(suggestions[0].availableUnits).toBe(0);
    expect(suggestions[0].isArchived).toBe(true);
    expect(suggestions[0].hasClosedPeriodHistory).toBe(true);
    expect(suggestions[0].closedPeriodLabels).toEqual([
      'Periode Oktober 2026',
      'Periode November 2026',
    ]);
  });

  it('returns 0 suggestions on empty/whitespace/non-matching queries and instant deduplicated prefix matches for PI and MI', () => {
    const { catalogList, storeSummary, piaProduct } = createCrossPeriodFixture();
    const mieGemez: ProductItem = {
      id: 'prod-mie-gemez',
      name: 'Mie Gemez',
      category: 'Snack',
      unit: 'Pack (10 pcs)',
      packSize: 10,
      costPerPack: 15_000,
      sellingPricePerUnit: 2_000,
      icon: '🍜',
      active: false,
    };
    const mieSukses: ProductItem = {
      id: 'prod-mie-sukses',
      name: 'Mie Sukses',
      category: 'Makanan',
      unit: 'Dus (40 pcs)',
      packSize: 40,
      costPerPack: 100_000,
      sellingPricePerUnit: 3_000,
      icon: '🍜',
      active: true,
    };
    const keripikPita: ProductItem = {
      id: 'prod-keripik-pita',
      name: 'Keripik Pita',
      category: 'Snack',
      unit: 'Pcs',
      packSize: 1,
      costPerPack: 1_500,
      sellingPricePerUnit: 2_500,
      icon: '🥨',
      active: true,
    };

    const duplicatedCatalog: ProductItem[] = [
      piaProduct,
      { ...piaProduct, id: 'prod-pia-active-copy', name: 'pia ', active: true },
      mieGemez,
      mieSukses,
      keripikPita,
      ...catalogList.filter((p) => p.id !== 'prod-pia'),
    ];

    expect(
      buildPureProductNameSuggestions({
        query: '',
        catalogList: duplicatedCatalog,
        storeSummary,
      }),
    ).toEqual([]);

    expect(
      buildPureProductNameSuggestions({
        query: '   ',
        catalogList: duplicatedCatalog,
        storeSummary,
      }),
    ).toEqual([]);

    expect(
      buildPureProductNameSuggestions({
        query: 'ZZZ',
        catalogList: duplicatedCatalog,
        storeSummary,
      }),
    ).toEqual([]);

    const tPi0 = performance.now();
    const piSuggestions = buildPureProductNameSuggestions({
      query: 'PI',
      catalogList: duplicatedCatalog,
      storeSummary,
    });
    expect(performance.now() - tPi0).toBeLessThan(400);
    // Exact/prefix "pia" first, word-prefix "Keripik Pita" second, deduplicated once
    expect(piSuggestions.map((s) => s.name)).toEqual(['pia', 'Keripik Pita']);
    expect(piSuggestions[0].primaryProduct.id).toBe('prod-pia-active-copy');

    const tMi0 = performance.now();
    const miSuggestions = buildPureProductNameSuggestions({
      query: 'MI',
      catalogList: duplicatedCatalog,
      storeSummary,
    });
    expect(performance.now() - tMi0).toBeLessThan(400);
    expect(miSuggestions.map((s) => s.name).sort()).toEqual(['Mie Gemez', 'Mie Sukses']);
  });

  it('allows reusing or creating a same-named product in active period without modifying closedPeriods', () => {
    const { payload, piaProduct } = createCrossPeriodFixture();

    const reusePlan = resolveNonBlockingProductSaveTarget({
      editingProductId: null,
      trimmedName: 'pia',
      catalogProducts: payload.products,
      mode: 'reuse_existing',
      buildUpdatedProduct: (existing) => ({
        ...(existing ?? piaProduct),
        id: existing?.id || 'prod-new',
        name: 'PIA',
        category: 'Snack',
        unit: 'Toples (20 pcs)',
        packSize: 20,
        costPerPack: 44_000,
        sellingPricePerUnit: 3_500,
        icon: '🥟',
        active: true,
      }),
    });

    expect(reusePlan.isReusingExisting).toBe(true);
    expect(reusePlan.wasReactivated).toBe(true);
    expect(reusePlan.targetProduct.id).toBe('prod-pia');
    expect(reusePlan.targetProduct.active).toBe(true);

    const newEntryPlan = resolveNonBlockingProductSaveTarget({
      editingProductId: null,
      trimmedName: 'PIA',
      catalogProducts: payload.products,
      mode: 'create_new',
      buildUpdatedProduct: (existing) => ({
        ...(existing ?? {}),
        id: existing?.id || 'prod-pia-active-2',
        name: 'PIA',
        category: 'Snack',
        unit: 'Toples (20 pcs)',
        packSize: 20,
        costPerPack: 44_000,
        sellingPricePerUnit: 3_500,
        icon: '🥟',
        active: true,
      }),
    });

    expect(newEntryPlan.isReusingExisting).toBe(false);
    expect(newEntryPlan.targetProduct.id).toBe('prod-pia-active-2');
    // Closed periods snapshot count stays isolated & unchanged
    expect(payload.closedPeriods).toHaveLength(2);
  });
});

describe('Command Palette multi-group running predictions & quick-command customization', () => {
  it('returns "PIA" predictions grouped by location from "PI" in well under 400ms', () => {
    const { payload, catalogList, storeSummary, depositCycles, historyItems } = createCrossPeriodFixture();

    const index = buildCommandPaletteIndex({
      catalogList,
      docPayload: payload,
      storeSummary,
      allHistoryItems: historyItems,
      depositCycles,
      quickCommands: DEFAULT_QUICK_COMMANDS,
    });

    const t0 = performance.now();
    const res = searchCommandPaletteIndex(index, 'PI', 4);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(400);
    const groupIds = res.groups.map((g) => g.id);
    expect(groupIds).toContain('KATALOG_STOK');
    expect(groupIds).toContain('BELANJA_BATCH');
    expect(groupIds).toContain('BIAYA_DISKON');
    expect(groupIds).toContain('RIWAYAT');
    expect(groupIds).toContain('SIKLUS_PERIODE');

    expect(res.groups.find((g) => g.id === 'KATALOG_STOK')?.items[0].title).toBe('PIA');
    expect(res.groups.find((g) => g.id === 'BIAYA_DISKON')?.items[0].title).toContain('PIA');
  });

  it('pins, unpins, and reorders quick commands cleanly', () => {
    let prefs = sanitizeCommandPalettePrefs(null);
    prefs = togglePinQuickCommand(prefs, 'cmd-riwayat');
    expect(prefs.pinnedIds).toContain('cmd-riwayat');

    prefs = togglePinQuickCommand(prefs, 'cmd-riwayat');
    expect(prefs.pinnedIds).not.toContain('cmd-riwayat');

    const movedUp = moveQuickCommand(prefs, 'cmd-riwayat', 'up');
    expect(movedUp.orderIds.indexOf('cmd-riwayat')).toBeLessThan(
      prefs.orderIds.indexOf('cmd-riwayat'),
    );

    const ordered = getOrderedQuickCommands(movedUp);
    expect(ordered.allOrdered.length).toBe(DEFAULT_QUICK_COMMANDS.length);
  });
});
