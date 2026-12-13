import {
  lazy,
  Suspense,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SetStateAction,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  ArrowRight,
  Boxes,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  History,
  Package,
  Plus,
  Search,
  Square,
} from 'lucide-react';
import { CategoryBadge25D } from '@/components/DuotoneIcons';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { LiveStockIntelligenceStrip } from '@/components/LiveStockIntelligenceStrip';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { SolarFilterIcon } from '@/components/icons/SolarIcons';
import { LeafTabs } from '@/components/micro/LeafTabs';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import type { VirtualizedCardStackProps } from '@/components/micro/VirtualizedCardStack';
import { ProductSemanticIcon } from '@/components/ui/animated-icons';
import { BentoCardSkeleton, BentoListSkeleton, BentoSheetSkeleton } from '@/components/ui/BentoSkeleton';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import type { computeStockIntelligenceSnapshot, StockIntelligenceBucket } from '@/domain/stock-intelligence';
import { hasDayInInterval, type StoreFinancialSummary } from '@/engine/v1/engineBridge';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import type { TokoSakalaPayload } from '@/storage';
import { formatCatalogUnitDisplay, extractPackUnitLabel } from '@/utils/catalogUnits';
import type { ProductItem, Screen, SyncStatusState } from './appShared';

const OnboardingEmptyCard = lazy(() =>
  import('@/components/OnboardingEmptyCard').then((m) => ({ default: m.OnboardingEmptyCard }))
);
const VirtualizedCardStack = lazy(() =>
  import('@/components/micro/VirtualizedCardStack').then((m) => ({ default: m.VirtualizedCardStack }))
) as unknown as <T>(props: VirtualizedCardStackProps<T>) => ReactNode;
const TideProgress = lazy(() =>
  import('@/components/micro/StrokeChecklist').then((m) => ({ default: m.TideProgress }))
);
const StrokeChecklist = lazy(() =>
  import('@/components/micro/StrokeChecklist').then((m) => ({ default: m.StrokeChecklist }))
);
const OdometerStepper = lazy(() =>
  import('@/components/micro/OdometerStepper').then((m) => ({ default: m.OdometerStepper }))
);

interface SharedCatalogSectionProps {
  source: 'stok' | 'barang';
  activeCatalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  activeStoreSummary: StoreFinancialSummary;
  stockIntelligence: ReturnType<typeof computeStockIntelligenceSnapshot>;
  stockIntelBucket: StockIntelligenceBucket | null;
  setStockIntelBucket: Dispatch<SetStateAction<StockIntelligenceBucket | null>>;
  stokCategory: string;
  setStokCategory: Dispatch<SetStateAction<string>>;
  barangCategory: string;
  setBarangCategory: Dispatch<SetStateAction<string>>;
  stokSearch: string;
  setStokSearch: Dispatch<SetStateAction<string>>;
  katalogSearch: string;
  setKatalogSearch: Dispatch<SetStateAction<string>>;
  stokSearchExpanded: boolean;
  setStokSearchExpanded: Dispatch<SetStateAction<boolean>>;
  katalogSearchExpanded: boolean;
  setKatalogSearchExpanded: Dispatch<SetStateAction<boolean>>;
  katalogStockFilter: 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF';
  setKatalogStockFilter: Dispatch<SetStateAction<'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF'>>;
  hasClosedPeriod?: boolean;
  katalogSort: 'default' | 'alphabetical' | 'stock-desc';
  setKatalogSort: Dispatch<SetStateAction<'default' | 'alphabetical' | 'stock-desc'>>;
  showKatalogFilterSheet: boolean;
  setShowKatalogFilterSheet: Dispatch<SetStateAction<boolean>>;
  katalogMultiSelect: boolean;
  setKatalogMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedKatalogIds: Set<string>;
  setSelectedKatalogIds: Dispatch<SetStateAction<Set<string>>>;
  isCategoryCollapsed: (scopeKey: string, catName: string) => boolean;
  toggleCategoryAccordion: (scopeKey: string, catName?: string) => void;
  hasRecordedStock: (productId: string) => boolean;
  quickCheckProductWithUndo: (productId: string, productName: string, currentAvailable: number) => void;
  openEditProductModal: (prod: ProductItem) => void;
  requestReactivateProducts: (productIds: string[], label?: string) => void;
  requestRemoveProducts: (productIds: string[], label?: string) => void;
  setSelectedCatalogProductDetail: Dispatch<SetStateAction<ProductItem | null>>;
  showToast: (message: string) => void;
}

function filterByIntelBucket(
  items: ProductItem[],
  stockIntelBucket: StockIntelligenceBucket | null,
  stockIntelligence: ReturnType<typeof computeStockIntelligenceSnapshot>,
  activeStoreSummary: StoreFinancialSummary
): ProductItem[] {
  if (!stockIntelBucket) return items;
  if (stockIntelBucket === 'RESTOCKED') {
    const rank = new Map<string, number>();
    stockIntelligence.recentRestocked.forEach((r, idx) => rank.set(r.productId, idx));
    return items
      .filter((p) => stockIntelligence.restockedProductIds.has(p.id))
      .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  }
  if (stockIntelBucket === 'LATEST_STOCK') {
    return items
      .filter((p) => (activeStoreSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0)
      .sort((a, b) => {
        const avA = activeStoreSummary.stockByProduct.get(a.id)?.availableUnits ?? 0;
        const avB = activeStoreSummary.stockByProduct.get(b.id)?.availableUnits ?? 0;
        return avB - avA || a.name.localeCompare(b.name, 'id-ID');
      });
  }
  if (stockIntelBucket === 'UNSOLD') {
    return items.filter((p) => stockIntelligence.unsoldProductIds.has(p.id));
  }
  const leastRank = new Map<string, number>();
  stockIntelligence.leastSoldItems.forEach((l, idx) => leastRank.set(l.productId, idx));
  return items
    .filter((p) => stockIntelligence.leastSoldProductIds.has(p.id))
    .sort((a, b) => (leastRank.get(a.id) ?? 999) - (leastRank.get(b.id) ?? 999));
}

function UnifiedCatalogSection(props: SharedCatalogSectionProps) {
  const {
    source,
    activeCatalogList,
    inactiveCatalogList,
    activeStoreSummary,
    stockIntelligence,
    stockIntelBucket,
    setStockIntelBucket,
    stokCategory,
    setStokCategory,
    barangCategory,
    setBarangCategory,
    stokSearch,
    setStokSearch,
    katalogSearch,
    setKatalogSearch,
    stokSearchExpanded,
    setStokSearchExpanded,
    katalogSearchExpanded,
    setKatalogSearchExpanded,
    katalogStockFilter,
    setKatalogStockFilter,
    hasClosedPeriod = false,
    katalogSort,
    setKatalogSort,
    showKatalogFilterSheet,
    setShowKatalogFilterSheet,
    katalogMultiSelect,
    setKatalogMultiSelect,
    selectedKatalogIds,
    setSelectedKatalogIds,
    isCategoryCollapsed,
    toggleCategoryAccordion,
    hasRecordedStock,
    quickCheckProductWithUndo,
    openEditProductModal,
    requestReactivateProducts,
    requestRemoveProducts,
    setSelectedCatalogProductDetail,
    showToast,
  } = props;

  const activeCat = source === 'stok' ? stokCategory : barangCategory;
  const setActiveCat = source === 'stok' ? setStokCategory : setBarangCategory;
  const activeSearch = source === 'stok' ? stokSearch : katalogSearch;
  const setActiveSearch = source === 'stok' ? setStokSearch : setKatalogSearch;

  const totalPotentialSales = activeCatalogList.reduce((acc, prod) => {
    const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    return acc + avail * prod.sellingPricePerUnit;
  }, 0);
  const stockedItemCount = activeCatalogList.filter(
    (prod) => (activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0) > 0
  ).length;
  const emptyItemCount = activeCatalogList.length - stockedItemCount;

  const isViewingArchive = katalogStockFilter === 'NONAKTIF';
  const baseCatalogPool = isViewingArchive
    ? inactiveCatalogList
    : filterByIntelBucket(activeCatalogList, stockIntelBucket, stockIntelligence, activeStoreSummary);

  const filteredProducts = baseCatalogPool
    .filter((prod) => {
      const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
      const matchCat = activeCat === 'Semua' || prod.category === activeCat;
      const q = activeSearch.trim().toLowerCase();
      const matchQuery = !q || prod.name.toLowerCase().includes(q) || prod.category.toLowerCase().includes(q);
      const matchStock =
        katalogStockFilter === 'SEMUA' || katalogStockFilter === 'NONAKTIF'
          ? true
          : katalogStockFilter === 'TERSEDIA'
          ? avail > 0
          : avail <= 0;
      return matchCat && matchQuery && matchStock;
    })
    .sort((a, b) => {
      if (katalogSort === 'alphabetical') return a.name.localeCompare(b.name, 'id-ID');
      if (katalogSort === 'stock-desc') {
        const avA = activeStoreSummary.stockByProduct.get(a.id)?.availableUnits ?? 0;
        const avB = activeStoreSummary.stockByProduct.get(b.id)?.availableUnits ?? 0;
        return avB - avA || a.name.localeCompare(b.name, 'id-ID');
      }
      return 0;
    });

  const defaultCatalogStockFilter = hasClosedPeriod ? 'TERSEDIA' : 'SEMUA';
  const showOutOfStockInCatalog = katalogStockFilter === 'SEMUA' || katalogStockFilter === 'HABIS';
  const activeFilterCount =
    (katalogStockFilter !== defaultCatalogStockFilter ? 1 : 0) +
    (activeCat !== 'Semua' ? 1 : 0) +
    (katalogSort !== 'default' ? 1 : 0) +
    (stockIntelBucket && !isViewingArchive ? 1 : 0);

  const isSearchExpanded = source === 'stok' ? stokSearchExpanded : katalogSearchExpanded;
  const setSearchExpanded = source === 'stok' ? setStokSearchExpanded : setKatalogSearchExpanded;

  const groupedByCategory = new Map<string, ProductItem[]>();
  filteredProducts.forEach((prod) => {
    const list = groupedByCategory.get(prod.category) ?? [];
    list.push(prod);
    groupedByCategory.set(prod.category, list);
  });

  type CatalogVirtualRow =
    | { kind: 'header'; key: string; catName: string; count: number; isCollapsed: boolean; accordionKey: string }
    | { kind: 'item'; key: string; prod: ProductItem };

  const flatCatalogRows: CatalogVirtualRow[] = [];
  groupedByCategory.forEach((catItems, catName) => {
    const accordionKey = `katalog-${catName}`;
    const isCollapsed = isCategoryCollapsed(accordionKey, catName);
    flatCatalogRows.push({
      kind: 'header',
      key: `cat-${catName}`,
      catName,
      count: catItems.length,
      isCollapsed,
      accordionKey,
    });
    if (!isCollapsed) {
      catItems.forEach((prod) => {
        flatCatalogRows.push({ kind: 'item', key: prod.id, prod });
      });
    }
  });

  const renderCatalogCard = (prod: ProductItem) => {
    const stockPool = activeStoreSummary.stockByProduct.get(prod.id);
    const avail = stockPool?.availableUnits ?? 0;
    const hasBaseline = hasRecordedStock(prod.id);
    const unitClean = formatCatalogUnitDisplay(prod.unit, prod.packSize);
    const isSelected = selectedKatalogIds.has(prod.id);
    const isRestockedItem = stockIntelligence.restockedProductIds.has(prod.id);
    const isInactive = prod.active === false;

    const toggleRowSelect = () => {
      setSelectedKatalogIds((prev) => {
        const next = new Set(prev);
        if (next.has(prod.id)) next.delete(prod.id);
        else next.add(prod.id);
        return next;
      });
    };

    return (
      <SwipeableItemCard
        key={prod.id}
        onSwipeRight={
          !isInactive
            ? () => quickCheckProductWithUndo(prod.id, prod.name, avail)
            : undefined
        }
        rightLabel="Sudah dicek"
        onQuickEdit={() => openEditProductModal(prod)}
        onQuickDelete={() =>
          isInactive
            ? requestReactivateProducts([prod.id], prod.name)
            : requestRemoveProducts([prod.id], prod.name)
        }
        deleteLabel={isInactive ? 'Aktifkan' : 'Hapus'}
        onHold={() => {
          setKatalogMultiSelect(true);
          setSelectedKatalogIds((prev) => new Set(prev).add(prod.id));
          showToast(`Mode pilih aktif (${prod.name})`);
        }}
      >
        <article className={`katalog-card ${isInactive ? 'is-archived' : ''}`}>
          {katalogMultiSelect && (
            <TriStateCheckbox
              checked={isSelected}
              ariaLabel={`Pilih ${prod.name}`}
              onChange={toggleRowSelect}
            />
          )}
          <button
            type="button"
            className="katalog-row-main-btn"
            onClick={() => {
              if (katalogMultiSelect) {
                toggleRowSelect();
              } else {
                setSelectedCatalogProductDetail(prod);
              }
            }}
          >
            <div className="katalog-card-identity">
              <div className="product-medallion product-thumb-image" aria-hidden="true">
                <ProductSemanticIcon name={prod.name} category={prod.category} size={18} />
              </div>
              <div className="stock-card-meta">
                <div className="stock-card-title-row">
                  <strong className="stock-product-name">{prod.name}</strong>
                  {isInactive && (
                    <span className="katalog-inactive-badge">Nonaktif</span>
                  )}
                  {!isInactive && isRestockedItem && (
                    <span className="intel-restok-badge">+Restok</span>
                  )}
                  {prod.isSample && (
                    <span className="tag-chip-contoh" style={{ fontSize: '12px', fontWeight: 600, padding: '1px 6px', borderRadius: '6px', flexShrink: 0 }}>
                      Contoh
                    </span>
                  )}
                </div>
                <div className="stock-product-specs">
                  <span>{prod.category}</span>
                  <span style={{ opacity: 0.4 }}>·</span>
                  <span>{unitClean}</span>
                </div>
              </div>
            </div>

            <div className="katalog-row-right">
              <span className={`katalog-stock-badge tabular-nums ${!hasBaseline ? 'unrecorded' : avail > 0 ? 'ready' : 'empty'}`}>
                {!hasBaseline ? 'Belum ada stok' : avail > 0 ? `${avail} pcs` : 'Habis'}
              </span>
              <span className="katalog-row-rp tabular-nums">
                Rp {new Intl.NumberFormat('id-ID').format(prod.sellingPricePerUnit)}
              </span>
            </div>
          </button>
        </article>
      </SwipeableItemCard>
    );
  };

  return (
    <div className="screen-reveal">
      {source === 'barang' && (
        <div className="katalog-summary-strip">
          <div className="katalog-summary-cell">
            <span className="katalog-summary-label">Produk</span>
            <strong className="katalog-summary-val tabular-nums">{activeCatalogList.length} jenis</strong>
          </div>
          <div className="katalog-summary-cell">
            <span className="katalog-summary-label">Tersedia</span>
            <strong className="katalog-summary-val tabular-nums">
              {stockedItemCount} <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: '12px' }}>({emptyItemCount} habis)</span>
            </strong>
          </div>
          <div className="katalog-summary-cell">
            <span className="katalog-summary-label">Potensi Jual</span>
            <strong className="katalog-summary-val tabular-nums" style={{ color: 'var(--green)' }}>
              Rp {new Intl.NumberFormat('id-ID').format(totalPotentialSales)}
            </strong>
          </div>
        </div>
      )}

      <div className={`native-utility-toolbar ${isSearchExpanded ? 'is-search-expanded' : ''}`}>
        <ExpandableSearch
          value={activeSearch}
          onChange={(val) => setActiveSearch(val)}
          onExpandedChange={setSearchExpanded}
          placeholder="Cari produk di katalog..."
          ariaLabel="Cari produk di katalog"
        />
        <button
          type="button"
          className={`utility-filter-btn ${activeFilterCount > 0 ? 'active' : ''}`}
          aria-pressed={showKatalogFilterSheet || activeFilterCount > 0}
          onClick={() => setShowKatalogFilterSheet(true)}
          aria-label={`Buka filter katalog (${activeFilterCount} aktif)`}
        >
          <SolarFilterIcon size={15} active={activeFilterCount > 0} />
          <span>Filter</span>
          {activeFilterCount > 0 && (
            <span className="utility-filter-badge tabular-nums">{activeFilterCount}</span>
          )}
        </button>
        <button
          type="button"
          className={`utility-filter-btn ${katalogMultiSelect ? 'active' : ''}`}
          aria-pressed={katalogMultiSelect}
          onClick={() => {
            setKatalogMultiSelect((prev) => !prev);
            setSelectedKatalogIds(new Set());
          }}
          style={{ marginLeft: 'auto' }}
        >
          {katalogMultiSelect ? <CheckSquare size={15} /> : <Square size={15} />}
          <span>{katalogMultiSelect ? 'Selesai' : 'Pilih'}</span>
        </button>
      </div>

      {hasClosedPeriod && emptyItemCount > 0 && !isViewingArchive && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '12px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className={`utility-filter-btn ${showOutOfStockInCatalog ? 'active' : ''}`}
            aria-pressed={showOutOfStockInCatalog}
            onClick={() => {
              setKatalogStockFilter((prev) => (prev === 'TERSEDIA' ? 'SEMUA' : 'TERSEDIA'));
            }}
            style={{ minHeight: '44px' }}
          >
            <span>Stok Habis ({emptyItemCount})</span>
            <span style={{ fontSize: '12px', fontWeight: 700, opacity: 0.85 }}>
              {showOutOfStockInCatalog ? 'ON' : 'OFF'}
            </span>
          </button>
          <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
            {katalogStockFilter === 'TERSEDIA'
              ? `Hanya tampilkan ${stockedItemCount} barang berstok`
              : `${stockedItemCount} tersedia · ${emptyItemCount} habis`}
          </span>
        </div>
      )}

      {filteredProducts.length === 0 ? (
        <div className="stock-empty-state">
          <Package size={36} strokeWidth={1.6} style={{ opacity: 0.65 }} />
          <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
            {isViewingArchive
              ? 'Belum Ada Produk Nonaktif'
              : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
              ? 'Belum Ada Stok Tersisa (0 pcs)'
              : 'Produk Tidak Ditemukan'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--muted)', maxWidth: '250px', lineHeight: 1.45 }}>
            {isViewingArchive
              ? 'Produk yang Anda nonaktifkan akan tersimpan aman di sini dan bisa diaktifkan kembali kapan saja.'
              : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
              ? `Semua ${emptyItemCount} produk saat ini bersaldo 0 pcs. Aktifkan "Stok Habis" atau restok barang untuk menampilkannya lagi.`
              : 'Tidak ada produk yang cocok dengan filter atau pencarian saat ini.'}
          </div>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => {
              setActiveSearch('');
              setActiveCat('Semua');
              setKatalogStockFilter(
                hasClosedPeriod && stockedItemCount === 0 && emptyItemCount > 0 && katalogStockFilter === 'TERSEDIA'
                  ? 'SEMUA'
                  : defaultCatalogStockFilter
              );
              setKatalogSort('default');
              setStockIntelBucket(null);
            }}
            style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700, padding: '4px 14px', marginTop: '4px' }}
          >
            {isViewingArchive
              ? 'Kembali ke Produk Aktif'
              : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
              ? 'Tampilkan Stok Habis'
              : 'Reset Filter'}
          </button>
        </div>
      ) : (
        <Suspense fallback={<BentoListSkeleton rows={5} />}>
          <VirtualizedCardStack
            items={flatCatalogRows}
            getKey={(row) => row.key}
            estimateSize={76}
            gap={8}
            className="katalog-card-list"
            renderItem={(row) => {
              if (row.kind === 'header') {
                return (
                  <button
                    type="button"
                    className="category-accordion-header"
                    aria-expanded={!row.isCollapsed}
                    onClick={() => toggleCategoryAccordion(row.accordionKey, row.catName)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <Suspense fallback={<span style={{ width: '22px', height: '22px', display: 'inline-block' }} />}>
                        <CategoryBadge25D category={row.catName} size={22} />
                      </Suspense>
                      <span>{row.catName}</span>
                    </span>
                    <span className="category-accordion-meta tabular-nums">
                      <span>{row.count} item</span>
                      {row.isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </span>
                  </button>
                );
              }
              return renderCatalogCard(row.prod);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export interface StokScreenProps extends Omit<SharedCatalogSectionProps, 'source'> {
  docPayload: TokoSakalaPayload;
  privacyHidden: boolean;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  stokTab: 'KATALOG' | 'CEK';
  setStokTab: Dispatch<SetStateAction<'KATALOG' | 'CEK'>>;
  selectedAsOfIso: string | null;
  setSelectedAsOfIso: Dispatch<SetStateAction<string | null>>;
  liveClockIso: string;
  stokStatusFilter: 'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK';
  setStokStatusFilter: Dispatch<SetStateAction<'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK'>>;
  stokSort: 'default' | 'alphabetical' | 'stock-desc';
  setStokSort: Dispatch<SetStateAction<'default' | 'alphabetical' | 'stock-desc'>>;
  showStokFilterSheet: boolean;
  setShowStokFilterSheet: Dispatch<SetStateAction<boolean>>;
  stokMultiSelect: boolean;
  setStokMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedStokIds: Set<string>;
  setSelectedStokIds: Dispatch<SetStateAction<Set<string>>>;
  stockCounts: Record<string, number | null>;
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  discountCounts: Record<string, number | null>;
  setDiscountCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  checkedTodayIds: Set<string>;
  setCheckedTodayIds: Dispatch<SetStateAction<Set<string>>>;
  setShowSavedChecksSheet: Dispatch<SetStateAction<boolean>>;
  setShowFabActionSheet: Dispatch<SetStateAction<boolean>>;
  openAddProductModal: () => void;
  handleLoadSampleData: () => Promise<void> | void;
  openQuickRestokModal: (prod: ProductItem, prefillQty?: number) => void;
  handleSaveStockCheck: () => Promise<void> | void;
  navigateToScreen: (screen: Screen) => void;
}

export function StokScreen(props: StokScreenProps) {
  const {
    docPayload,
    activeCatalogList,
    inactiveCatalogList,
    activeStoreSummary,
    stockIntelligence,
    stockIntelBucket,
    setStockIntelBucket,
    privacyHidden,
    serverDataLoaded,
    syncStatus,
    stokTab,
    setStokTab,
    selectedAsOfIso,
    setSelectedAsOfIso,
    liveClockIso,
    stokCategory,
    setStokCategory,
    stokSearch,
    setStokSearch,
    stokSearchExpanded,
    setStokSearchExpanded,
    stokStatusFilter,
    setStokStatusFilter,
    stokSort,
    setStokSort,
    showStokFilterSheet,
    setShowStokFilterSheet,
    stokMultiSelect,
    setStokMultiSelect,
    selectedStokIds,
    setSelectedStokIds,
    stockCounts,
    setStockCounts,
    discountCounts,
    setDiscountCounts,
    checkedTodayIds,
    setCheckedTodayIds,
    isCategoryCollapsed,
    toggleCategoryAccordion,
    hasRecordedStock,
    quickCheckProductWithUndo,
    openEditProductModal,
    requestRemoveProducts,
    setSelectedCatalogProductDetail,
    setShowSavedChecksSheet,
    setShowFabActionSheet,
    openAddProductModal,
    handleLoadSampleData,
    openQuickRestokModal,
    handleSaveStockCheck,
    setKatalogStockFilter,
    navigateToScreen,
    showToast,
  } = props;

  const tabSwipeGestures = useNativeGestures({
    swipeThresholdPx: 56,
    onSwipeLeft: () => {
      if (stokTab === 'KATALOG') setStokTab('CEK');
    },
    onSwipeRight: () => {
      if (stokTab === 'CEK') setStokTab('KATALOG');
    },
  });

  const guardedTabSwipeProps = {
    ...tabSwipeGestures.gestureProps,
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '.swipe-card-shell, .temporal-headline-bar, .intel-strip-grid, .stock-draft-dock-bar, .bulk-floating-bar, input, textarea, select',
        )
      ) {
        return;
      }
      tabSwipeGestures.gestureProps.onTouchStart(e);
    },
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '.swipe-card-shell, .temporal-headline-bar, .intel-strip-grid, .stock-draft-dock-bar, .bulk-floating-bar, input, textarea, select',
        )
      ) {
        return;
      }
      tabSwipeGestures.gestureProps.onPointerDown(e);
    },
  };

  const draftDockGestures = useNativeGestures({
    onHold: () => {
      setShowFabActionSheet(true);
    },
  });

  if (activeCatalogList.length === 0) {
    if (inactiveCatalogList.length > 0) {
      return (
        <div>
          <div className="katalog-archive-notice">
            <Package size={34} strokeWidth={1.6} color="var(--blue)" />
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)' }}>
              Semua Produk Sedang Nonaktif
            </div>
            <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: 0, maxWidth: '290px', lineHeight: 1.45 }}>
              Terdapat {inactiveCatalogList.length} produk di arsip nonaktif. Aktifkan kembali dari Katalog atau tambahkan produk baru.
            </p>
            <div className="katalog-archive-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setKatalogStockFilter('NONAKTIF');
                  navigateToScreen('barang');
                }}
                style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
              >
                Lihat {inactiveCatalogList.length} Produk Nonaktif
              </button>
              <button
                type="button"
                className="btn btn-paper"
                onClick={openAddProductModal}
                style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
              >
                + Tambah Produk Baru
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div>
        <Suspense fallback={<BentoCardSkeleton minHeight={120} />}>
          <OnboardingEmptyCard
            onAddFirstProduct={openAddProductModal}
            onLoadSampleData={handleLoadSampleData}
            isBusy={syncStatus.isSyncing}
            canMutate={serverDataLoaded && syncStatus.isOnline}
          />
        </Suspense>
      </div>
    );
  }

  const needCheckTotal = activeCatalogList.filter((item) => {
    const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
    const filled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
    return hasRecordedStock(item.id) && avail > 0 && !filled && !checkedTodayIds.has(item.id);
  }).length;

  const stokFilterCount =
    (stokStatusFilter !== 'SEMUA' ? 1 : 0) +
    (stokCategory !== 'Semua' ? 1 : 0) +
    (stokSort !== 'default' ? 1 : 0) +
    (stockIntelBucket ? 1 : 0);

  const checkedEntries = Object.entries(stockCounts).filter(([, value]) => value !== null && value !== undefined);
  const checkedCount = checkedEntries.length;
  const totalCount = activeCatalogList.length;
  const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;
  const hasSalesComputableItem = checkedEntries.some(([productId]) => hasRecordedStock(productId));
  const stockActionLabel = hasSalesComputableItem ? 'Simpan & Hitung Penjualan' : 'Simpan Stok Awal';

  const untouchedStockedItems = activeCatalogList.filter((item) => {
    const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
    const val = stockCounts[item.id];
    return hasRecordedStock(item.id) && avail > 0 && (val === null || val === undefined);
  });

  const lastDepositTimeMs = Math.max(
    0,
    ...(docPayload.deposits || []).map((d) => Date.parse(d.occurredAt) || 0)
  );
  const cycleCheckMovements = (docPayload.stockMovements || [])
    .filter((m) => m.type === 'CHECK_ADJUSTMENT' && Date.parse(m.occurredAt) > lastDepositTimeMs)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

  const filteredCatalog = filterByIntelBucket(
    activeCatalogList,
    stockIntelBucket,
    stockIntelligence,
    activeStoreSummary
  )
    .filter((item) => {
      const matchCat = stokCategory === 'Semua' || item.category === stokCategory;
      const q = stokSearch.trim().toLowerCase();
      const matchSearch = !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
      const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
      const isFilled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
      const hasStock = hasRecordedStock(item.id);
      const matchStatus =
        stokStatusFilter === 'SEMUA'
          ? true
          : stokStatusFilter === 'PERLU_DICEK'
          ? hasStock && avail > 0 && !isFilled && !checkedTodayIds.has(item.id)
          : stokStatusFilter === 'STOK_KOSONG'
          ? !hasStock || avail <= 0
          : isFilled || checkedTodayIds.has(item.id);
      return matchCat && matchSearch && matchStatus;
    })
    .sort((a, b) => {
      if (stokSort === 'alphabetical') return a.name.localeCompare(b.name, 'id-ID');
      if (stokSort === 'stock-desc') {
        const avA = activeStoreSummary.stockByProduct.get(a.id)?.availableUnits ?? 0;
        const avB = activeStoreSummary.stockByProduct.get(b.id)?.availableUnits ?? 0;
        return avB - avA || a.name.localeCompare(b.name, 'id-ID');
      }
      return 0;
    });

  const groupedStokByCategory = new Map<string, ProductItem[]>();
  filteredCatalog.forEach((it) => {
    const list = groupedStokByCategory.get(it.category) ?? [];
    list.push(it);
    groupedStokByCategory.set(it.category, list);
  });

  type StokVirtualRow =
    | { kind: 'header'; key: string; catName: string; count: number; isCollapsed: boolean; accKey: string }
    | { kind: 'item'; key: string; item: ProductItem };

  const flatStokRows: StokVirtualRow[] = [];
  groupedStokByCategory.forEach((catItems, catName) => {
    const accKey = `stok-${catName}`;
    const isCollapsed = isCategoryCollapsed(accKey, catName);
    flatStokRows.push({
      kind: 'header',
      key: `cat-${catName}`,
      catName,
      count: catItems.length,
      isCollapsed,
      accKey,
    });
    if (!isCollapsed) {
      catItems.forEach((item) => {
        flatStokRows.push({ kind: 'item', key: item.id, item });
      });
    }
  });

  const markSingleItemChecked = (prod: ProductItem) => {
    const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    const alreadyChecked = checkedTodayIds.has(prod.id);
    if (alreadyChecked) {
      setCheckedTodayIds((prev) => {
        const next = new Set(prev);
        next.delete(prod.id);
        return next;
      });
      setStockCounts((prev) => {
        const next = { ...prev };
        delete next[prod.id];
        return next;
      });
      showToast(`${prod.name} dikembalikan ke status belum dicek.`);
    } else {
      setCheckedTodayIds((prev) => {
        const next = new Set(prev);
        next.add(prod.id);
        return next;
      });
      setStockCounts((prev) => ({
        ...prev,
        [prod.id]: prev[prod.id] ?? avail,
      }));
      showToast(`${prod.name} ditandai sudah dicek.`);
    }
  };

  const renderStockCheckCard = (item: ProductItem) => {
    const currentAvailable = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
    const count = stockCounts[item.id];
    const isFilled = count !== null && count !== undefined;
    let previewSold = 0;
    let previewRevenue = 0;

    if (isFilled) {
      const numCount = Number(count);
      if (numCount < currentAvailable) {
        previewSold = currentAvailable - numCount;
        previewRevenue = previewSold * item.sellingPricePerUnit;
      }
    }

    const hasStock = hasRecordedStock(item.id);
    const isStokAwal = !hasStock;
    const isCheckedToday = checkedTodayIds.has(item.id);
    const physicalVal = isFilled ? Number(count) : (isStokAwal ? 0 : currentAvailable);
    const extraUnits = !isStokAwal && isFilled && physicalVal > currentAvailable
      ? physicalVal - currentAvailable
      : 0;
    const isExactMatch = !isStokAwal && isFilled && physicalVal === currentAvailable;
    const packLabel = extractPackUnitLabel(item.unit);
    const isRestockedItem = stockIntelligence.restockedProductIds.has(item.id);
    const isSelected = selectedStokIds.has(item.id);
    const needsAttentionCheck = !isStokAwal && currentAvailable > 0 && !isFilled && !isCheckedToday;

    return (
      <SwipeableItemCard
        key={item.id}
        onSwipeRight={() => quickCheckProductWithUndo(item.id, item.name, currentAvailable)}
        rightLabel="Sudah dicek"
        onQuickEdit={() => openEditProductModal(item)}
        onQuickDelete={() => requestRemoveProducts([item.id], item.name)}
        deleteLabel="Hapus"
        onHold={() => {
          setStokMultiSelect(true);
          setSelectedStokIds((prev) => new Set(prev).add(item.id));
          showToast(`Mode pilih aktif (${item.name})`);
        }}
      >
        <div className={`stock-check-card ${extraUnits > 0 ? 'has-excess' : isExactMatch ? 'is-pas' : ''} ${needsAttentionCheck ? 'is-attention' : ''}`.trim()}>
          <div className="stock-card-row1">
            {stokMultiSelect && (
              <TriStateCheckbox
                checked={isSelected}
                ariaLabel={`Pilih ${item.name}`}
                onChange={() => {
                  setSelectedStokIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(item.id)) next.delete(item.id);
                    else next.add(item.id);
                    return next;
                  });
                }}
              />
            )}
            <button
              type="button"
              className="stock-card-head-btn"
              onClick={() => setSelectedCatalogProductDetail(item)}
            >
              <div className="product-medallion product-thumb-image" aria-hidden="true">
                <ProductSemanticIcon name={item.name} category={item.category} size={18} />
              </div>
              <div className="stock-card-meta">
                <div className="stock-card-title-row">
                  <span className="stock-product-name">{item.name}</span>
                  {needsAttentionCheck && (
                    <span className="stock-attention-badge">Perlu cek</span>
                  )}
                  {isRestockedItem && (
                    <span className="intel-restok-badge">+Restok</span>
                  )}
                </div>
                <span className="stock-card-inline-sub">
                  {isStokAwal ? 'Belum ada stok (0 pcs)' : `Sisa ${currentAvailable} pcs`} · Rp {new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}/pcs
                </span>
              </div>
            </button>

            <Suspense fallback={<div style={{ width: '92px', height: '36px' }} />}>
              <StrokeChecklist
                checked={isCheckedToday}
                label="Dicek"
                checkedLabel="Sudah dicek"
                onClick={() => markSingleItemChecked(item)}
              />
            </Suspense>
          </div>

          <div className="stock-card-divider" aria-hidden="true" />

          <div className="stock-card-row2">
            <div className="stock-card-status-zone">
              {!isStokAwal && isFilled && previewSold > 0 ? (
                <>
                  <span className="stock-status-kicker is-sold tabular-nums">
                    Terjual {previewSold} pcs
                  </span>
                  <strong className="stock-status-val is-sold tabular-nums">
                    +Rp {new Intl.NumberFormat('id-ID').format(previewRevenue)}
                  </strong>
                </>
              ) : extraUnits > 0 ? (
                <>
                  <span className="stock-status-kicker is-excess tabular-nums">
                    Lebih +{extraUnits} pcs
                  </span>
                  <span className="stock-status-sub">Catat sebagai restok</span>
                </>
              ) : isExactMatch ? (
                <>
                  <span className="stock-status-kicker is-pas">Cocok · 0 terjual</span>
                  <span className="stock-status-sub tabular-nums">
                    Sisa {currentAvailable} pcs
                  </span>
                </>
              ) : isStokAwal ? (
                <>
                  <span className="stock-status-kicker">Stok awal fisik</span>
                  <span className="stock-status-sub">Isi sisa di rak</span>
                </>
              ) : (
                <>
                  <span className="stock-status-kicker">Sisa fisik di rak</span>
                  <span className="stock-status-sub tabular-nums">
                    Tercatat {currentAvailable} pcs
                  </span>
                </>
              )}
            </div>

            <Suspense fallback={<div style={{ width: '132px', height: '44px' }} />}>
              <OdometerStepper
                value={isFilled ? count : (isStokAwal ? null : currentAvailable)}
                placeholder={isStokAwal ? '0' : String(currentAvailable)}
                min={0}
                pasValue={isStokAwal ? undefined : currentAvailable}
                enableQuickPopover
                ariaLabel={`Sisa fisik ${item.name}`}
                decrementAriaLabel={`Kurangi ${item.name}`}
                incrementAriaLabel={`Tambah ${item.name}`}
                onStepByButton={(delta) => {
                  setStockCounts((prev) => ({
                    ...prev,
                    [item.id]: Math.max(0, (prev[item.id] ?? (isStokAwal ? 0 : currentAvailable)) + delta),
                  }));
                }}
                onChange={(nextVal) => {
                  setStockCounts((prev) => ({ ...prev, [item.id]: nextVal }));
                }}
              />
            </Suspense>
          </div>

          <div className="stock-card-quick-row">
            {!isStokAwal && currentAvailable > 0 ? (
              <>
                <button
                  type="button"
                  className={`stock-quick-chip ${isExactMatch ? 'active-pas' : ''}`}
                  aria-label={`Pas (${currentAvailable} pcs)`}
                  onClick={() => {
                    setStockCounts((prev) => ({ ...prev, [item.id]: currentAvailable }));
                  }}
                >
                  <Check size={12} strokeWidth={2.8} />
                  <span>Pas</span>
                </button>
                <button
                  type="button"
                  className={`stock-quick-chip ${isFilled && Number(count) === 0 ? 'active-zero' : ''}`}
                  onClick={() => {
                    setStockCounts((prev) => ({ ...prev, [item.id]: 0 }));
                  }}
                >
                  Habis
                </button>
                <button
                  type="button"
                  className="stock-quick-chip restok"
                  onClick={() => openQuickRestokModal(item, extraUnits > 0 ? extraUnits : undefined)}
                >
                  <Plus size={12} strokeWidth={2.8} />
                  <span>Restok</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`stock-quick-chip ${isFilled && Number(count) === 0 ? 'active-pas' : ''}`}
                  onClick={() => setStockCounts((prev) => ({ ...prev, [item.id]: 0 }))}
                >
                  Isi 0
                </button>
                {item.packSize > 1 && (
                  <button
                    type="button"
                    className="stock-quick-chip"
                    aria-label={`Tambah 1 ${packLabel} (${item.packSize} pcs)`}
                    onClick={() => setStockCounts((prev) => ({
                      ...prev,
                      [item.id]: (prev[item.id] ?? 0) + item.packSize,
                    }))}
                  >
                    +1 {packLabel}
                  </button>
                )}
                <button
                  type="button"
                  className="stock-quick-chip restok"
                  onClick={() => openQuickRestokModal(item)}
                >
                  <Plus size={12} strokeWidth={2.8} />
                  <span>Restok</span>
                </button>
              </>
            )}
          </div>

          {extraUnits > 0 && (
            <div className="stock-excess-bridge">
              <div className="stock-excess-copy">
                <strong>Ada tambahan +{extraUnits} pcs?</strong>
                <span>Catat sebagai restok agar stok bertambah sah &amp; modal ikut terhitung.</span>
              </div>
              <div className="stock-excess-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openQuickRestokModal(item, extraUnits)}
                  style={{ minHeight: '44px', flex: 1, fontSize: '12.5px', fontWeight: 700 }}
                >
                  + Catat Restok (+{extraUnits} pcs)
                </button>
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => setStockCounts((prev) => ({ ...prev, [item.id]: currentAvailable }))}
                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '12px', fontWeight: 700 }}
                >
                  Pas ({currentAvailable})
                </button>
              </div>
            </div>
          )}

          {(() => {
            if (!item.discountDay || !item.discountPerUnit) return null;
            const prodChecks = (docPayload.stockMovements || [])
              .filter((m) => m.productId === item.id && m.type === 'CHECK_ADJUSTMENT')
              .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
            const prevCheckTime = prodChecks[0]?.occurredAt || (docPayload.purchaseRecords || []).filter((pr) => pr.productId === item.id)[0]?.occurredAt || new Date(Date.now() - 86400000).toISOString();
            const crossedDiscountDay = hasDayInInterval(prevCheckTime, new Date().toISOString(), item.discountDay);

            if (!crossedDiscountDay) return null;

            return (
              <div className="perforated-ticket-row">
                <span style={{ fontSize: '12px', color: 'var(--ink)', fontWeight: 600 }}>
                  Terjual saat diskon Hari {item.discountDay} <span style={{ color: 'var(--muted)', fontSize: '12px' }}>(−Rp {new Intl.NumberFormat('id-ID').format(item.discountPerUnit)}/pcs)</span>
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  className="stepper-input"
                  style={{ width: '72px', height: '44px', textAlign: 'center', fontSize: '14px', borderRadius: '10px', border: 'none', background: 'var(--surface-inset)' }}
                  placeholder="0"
                  aria-label={`Terjual saat diskon ${item.name}`}
                  value={discountCounts[item.id] !== undefined && discountCounts[item.id] !== null ? discountCounts[item.id]! : ''}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    if (val === '') {
                      setDiscountCounts((prev) => ({ ...prev, [item.id]: null }));
                    } else if (/^\d+$/.test(val)) {
                      setDiscountCounts((prev) => ({ ...prev, [item.id]: Number(val) }));
                    }
                  }}
                />
              </div>
            );
          })()}
        </div>
      </SwipeableItemCard>
    );
  };

  return (
    <div>
      <TemporalHeadlineBar
        selectedAsOfIso={selectedAsOfIso}
        onChangeAsOfIso={setSelectedAsOfIso}
        contextLabel="Posisi Stok & Harga"
        liveNowIso={liveClockIso}
        compact={stokTab === 'CEK'}
      />

      {stokTab === 'KATALOG' && (
        <div className="stok-bento-summary-strip" role="region" aria-label="Ringkasan stok toko">
          <button
            type="button"
            className={`stok-bento-stat-card tone-stok ${stockIntelBucket === 'LATEST_STOCK' ? 'active' : ''}`}
            aria-pressed={stockIntelBucket === 'LATEST_STOCK'}
            onClick={() => {
              setStockIntelBucket((prev) => (prev === 'LATEST_STOCK' ? null : 'LATEST_STOCK'));
            }}
          >
            <span className="stok-bento-stat-label">Total Stok</span>
            <strong className="stok-bento-stat-val tabular-nums">
              {new Intl.NumberFormat('id-ID').format(activeStoreSummary.totalAvailableUnits)} pcs
            </strong>
          </button>
          <button
            type="button"
            className="stok-bento-stat-card tone-potensi"
            onClick={() => {
              setStokTab('KATALOG');
              setStockIntelBucket(null);
            }}
          >
            <span className="stok-bento-stat-label">Potensi Jual</span>
            <strong className="stok-bento-stat-val tabular-nums" style={{ color: 'var(--green)' }}>
              <MoneyDisplay amount={activeStoreSummary.totalRetailInventoryValue} size="sm" privacyHidden={privacyHidden} />
            </strong>
          </button>
          <button
            type="button"
            className={`stok-bento-stat-card tone-rak ${stockIntelBucket === 'UNSOLD' ? 'active' : ''}`}
            aria-pressed={stockIntelBucket === 'UNSOLD'}
            onClick={() => {
              setStockIntelBucket((prev) => (prev === 'UNSOLD' ? null : 'UNSOLD'));
            }}
          >
            <span className="stok-bento-stat-label">Belum Terjual</span>
            <strong className="stok-bento-stat-val tabular-nums">
              {stockIntelligence.unsoldItems.length} barang
            </strong>
          </button>
        </div>
      )}

      <div style={{ marginBottom: '10px' }}>
        <LeafTabs
          variant="segmented"
          layoutId="stok-hub-leaf"
          ariaLabel="Menu Katalog dan Cek Stok"
          value={stokTab}
          onChange={setStokTab}
          options={[
            {
              id: 'KATALOG',
              label: `Katalog (${activeCatalogList.length})`,
              icon: <Package size={15} />,
            },
            {
              id: 'CEK',
              label: 'Cek Sisa Stok',
              icon: <Boxes size={15} />,
              badge: needCheckTotal > 0 ? needCheckTotal : undefined,
            },
          ]}
        />
      </div>

      <div style={{ touchAction: 'pan-y' }} {...guardedTabSwipeProps}>
        {stokTab === 'KATALOG' ? (
          <UnifiedCatalogSection {...props} source="stok" hasClosedPeriod={(docPayload.closedPeriods?.length ?? 0) > 0} />
        ) : (
          <>
            <div className={`native-utility-toolbar ${stokSearchExpanded ? 'is-search-expanded' : ''}`}>
              <ExpandableSearch
                value={stokSearch}
                onChange={(val) => setStokSearch(val)}
                onExpandedChange={setStokSearchExpanded}
                placeholder="Cari barang cek stok..."
                ariaLabel="Cari barang stok"
              />
              <button
                type="button"
                className={`utility-filter-btn ${stokFilterCount > 0 ? 'active' : ''}`}
                aria-pressed={showStokFilterSheet || stokFilterCount > 0}
                onClick={() => setShowStokFilterSheet(true)}
                aria-label={`Buka filter stok (${stokFilterCount} aktif)`}
              >
                <SolarFilterIcon size={15} active={stokFilterCount > 0} />
                <span>Filter</span>
                {stokFilterCount > 0 && (
                  <span className="utility-filter-badge tabular-nums">{stokFilterCount}</span>
                )}
              </button>
              <button
                type="button"
                className={`utility-filter-btn ${stokMultiSelect ? 'active' : ''}`}
                aria-pressed={stokMultiSelect}
                onClick={() => {
                  setStokMultiSelect((prev) => !prev);
                  setSelectedStokIds(new Set());
                }}
                style={{ marginLeft: 'auto' }}
              >
                {stokMultiSelect ? <CheckSquare size={15} /> : <Square size={15} />}
                <span>{stokMultiSelect ? 'Selesai' : 'Pilih'}</span>
              </button>
            </div>

            <div className="audit-status-strip is-compact">
              <div className="audit-compact-top">
                <div className="audit-compact-progress-wrap">
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      flexShrink: 0,
                      background: pct === 100 ? 'var(--green)' : 'var(--cta-accent)',
                    }}
                  />
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink)', whiteSpace: 'nowrap' }}>
                    Pemeriksaan Sisa
                  </span>
                </div>
                <span className="tabular-nums" style={{ fontSize: '12px', fontWeight: 700, color: pct === 100 ? 'var(--green)' : 'var(--muted)', whiteSpace: 'nowrap' }}>
                  {checkedCount}/{totalCount} ({pct}%)
                </span>
              </div>

              <Suspense fallback={<div style={{ height: '6px' }} />}>
                <TideProgress
                  value={checkedCount}
                  max={totalCount}
                  ariaLabel={`Kemajuan pemeriksaan ${pct}%`}
                />
              </Suspense>

              <div className="audit-compact-actions">
                <button
                  type="button"
                  className="audit-compact-btn primary"
                  disabled={!serverDataLoaded || !syncStatus.isOnline || checkedCount === 0}
                  onClick={handleSaveStockCheck}
                  aria-label={`${stockActionLabel}. ${checkedCount} dari ${totalCount} item telah diisi.`}
                >
                  <span>{stockActionLabel}</span>
                </button>
                {untouchedStockedItems.length > 0 && (
                  <button
                    type="button"
                    className="audit-compact-btn"
                    onClick={() => {
                      setStockCounts((prev) => {
                        const next = { ...prev };
                        untouchedStockedItems.forEach((item) => {
                          next[item.id] = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                        });
                        return next;
                      });
                      showToast(`${untouchedStockedItems.length} barang berstok ditandai pas (0 terjual).`);
                    }}
                  >
                    <Check size={13} strokeWidth={2.5} />
                    <span>Semua Pas ({untouchedStockedItems.length})</span>
                  </button>
                )}
                {checkedCount > 0 && (
                  <button
                    type="button"
                    className="audit-compact-btn"
                    onClick={() => setStockCounts({})}
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  className="audit-compact-btn"
                  onClick={() => setShowSavedChecksSheet(true)}
                  aria-label={`Lihat cek tersimpan (${cycleCheckMovements.length})`}
                >
                  <History size={13} />
                  <span className="tabular-nums">Cek tersimpan ({cycleCheckMovements.length})</span>
                </button>
              </div>
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="stock-empty-state">
                <Search size={42} strokeWidth={1.6} style={{ opacity: 0.65, color: 'var(--brand-tint-text)' }} />
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>Barang Tidak Ditemukan</div>
                <div style={{ fontSize: '12px', color: 'var(--muted)', maxWidth: '240px', lineHeight: 1.4 }}>
                  Tidak ada barang yang cocok dengan kata kunci atau filter terpilih.
                </div>
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => {
                    setStokSearch('');
                    setStokCategory('Semua');
                    setStokStatusFilter('SEMUA');
                    setStokSort('default');
                    setStockIntelBucket(null);
                  }}
                  style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700, padding: '4px 14px', marginTop: '4px' }}
                >
                  Reset Filter Pencarian
                </button>
              </div>
            ) : (
              <Suspense fallback={<BentoListSkeleton rows={5} />}>
                <VirtualizedCardStack
                  items={flatStokRows}
                  getKey={(row) => row.key}
                  estimateSize={156}
                  gap={10}
                  className="stock-check-list"
                  renderItem={(row) => {
                    if (row.kind === 'header') {
                      return (
                        <button
                          type="button"
                          className="category-accordion-header"
                          aria-expanded={!row.isCollapsed}
                          onClick={() => toggleCategoryAccordion(row.accKey, row.catName)}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <Suspense fallback={<span style={{ width: '22px', height: '22px', display: 'inline-block' }} />}>
                              <CategoryBadge25D category={row.catName} size={22} />
                            </Suspense>
                            <span>{row.catName}</span>
                          </span>
                          <span className="category-accordion-meta tabular-nums">
                            <span>{row.count} item</span>
                            {row.isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                          </span>
                        </button>
                      );
                    }
                    return renderStockCheckCard(row.item);
                  }}
                />
              </Suspense>
            )}

            {checkedCount > 0 && !stokMultiSelect && (
              <div
                className="stock-draft-dock-bar"
                role="region"
                aria-label="Simpan draft cek sisa stok"
                {...draftDockGestures.gestureProps}
              >
                <div className="stock-draft-dock-meta">
                  <strong className="tabular-nums">{checkedCount} barang terisi</strong>
                  <span>Tahan untuk opsi draft</span>
                </div>
                <button
                  type="button"
                  className="stock-draft-dock-cta"
                  disabled={!serverDataLoaded || !syncStatus.isOnline || checkedCount === 0}
                  onClick={handleSaveStockCheck}
                  aria-label={`${stockActionLabel}. ${checkedCount} dari ${totalCount} item telah diisi.`}
                >
                  <span>{stockActionLabel}</span>
                  <ArrowRight size={15} strokeWidth={2.5} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export interface BarangScreenProps extends Omit<SharedCatalogSectionProps, 'source'> {
  selectedAsOfIso: string | null;
  setSelectedAsOfIso: Dispatch<SetStateAction<string | null>>;
  liveClockIso: string;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  openAddProductModal: () => void;
  handleLoadSampleData: () => Promise<void> | void;
}

export function BarangScreen(props: BarangScreenProps) {
  const {
    activeCatalogList,
    inactiveCatalogList,
    katalogStockFilter,
    setKatalogStockFilter,
    openAddProductModal,
    handleLoadSampleData,
    syncStatus,
    serverDataLoaded,
    selectedAsOfIso,
    setSelectedAsOfIso,
    liveClockIso,
    stockIntelligence,
    stockIntelBucket,
    setStockIntelBucket,
  } = props;

  return (
    <div className="screen-reveal">
      {activeCatalogList.length === 0 && katalogStockFilter !== 'NONAKTIF' ? (
        inactiveCatalogList.length > 0 ? (
          <div className="katalog-archive-notice">
            <Package size={34} strokeWidth={1.6} color="var(--blue)" />
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)' }}>
              Semua Produk Sedang Nonaktif
            </div>
            <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: 0, maxWidth: '290px', lineHeight: 1.45 }}>
              Terdapat {inactiveCatalogList.length} produk di arsip nonaktif. Aktifkan kembali atau hapus permanen dari arsip.
            </p>
            <div className="katalog-archive-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setKatalogStockFilter('NONAKTIF')}
                style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
              >
                Kelola {inactiveCatalogList.length} Produk Nonaktif
              </button>
              <button
                type="button"
                className="btn btn-paper"
                onClick={openAddProductModal}
                style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
              >
                + Tambah Produk Baru
              </button>
            </div>
          </div>
        ) : (
          <Suspense fallback={<BentoSheetSkeleton />}>
            <OnboardingEmptyCard
              onAddFirstProduct={openAddProductModal}
              onLoadSampleData={handleLoadSampleData}
              isBusy={syncStatus.isSyncing}
              canMutate={serverDataLoaded && syncStatus.isOnline}
            />
          </Suspense>
        )
      ) : (
        <>
          <TemporalHeadlineBar
            selectedAsOfIso={selectedAsOfIso}
            onChangeAsOfIso={setSelectedAsOfIso}
            contextLabel="Posisi Katalog & Harga"
            liveNowIso={liveClockIso}
          />
          <LiveStockIntelligenceStrip
            snapshot={stockIntelligence}
            activeBucket={stockIntelBucket}
            onSelectBucket={(bucket) => {
              setStockIntelBucket(bucket);
            }}
          />
          <UnifiedCatalogSection {...props} source="barang" />
        </>
      )}
    </div>
  );
}
