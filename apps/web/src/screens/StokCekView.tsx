import {
  Suspense,
  type Dispatch,
  type HTMLAttributes,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { ArrowRight, Check, CheckSquare, ChevronDown, ChevronLeft, Plus, Square } from 'lucide-react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { CategoryBadge25D } from '@/components/DuotoneIcons';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { OnboardingEmptyCard } from '@/components/OnboardingEmptyCard';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { LeafTabs } from '@/components/micro/LeafTabs';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import type { VirtualizedCardStackProps } from '@/components/micro/VirtualizedCardStack';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { KineticStockTrendIcon, ProductSemanticIcon } from '@/components/ui/animated-icons';
import { SolarFilterIcon } from '@/components/icons/SolarIcons';
import {
  SolarBoxLinear,
  SolarBoxMinimalisticLinear,
  SolarHistoryLinear,
} from '@/components/icons/SolarFocusIcons';
import type { StockIntelligenceBucket, StockIntelligenceSnapshot } from '@/domain/stock-intelligence';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { UseNativeGesturesReturn } from '@/hooks/useNativeGestures';
import type { TokoSakalaPayload } from '@/storage';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import type { ProductItem, SyncStatusState } from '@/screens/appShared';

const VirtualizedCardStack = lazyWithRetry(() =>
  import('@/components/micro/VirtualizedCardStack').then((m) => ({ default: m.VirtualizedCardStack }))
) as unknown as <T>(props: VirtualizedCardStackProps<T>) => ReactNode;
const TideProgress = lazyWithRetry(() =>
  import('@/components/micro/StrokeChecklist').then((m) => ({ default: m.TideProgress }))
);
const OdometerStepper = lazyWithRetry(() =>
  import('@/components/micro/OdometerStepper').then((m) => ({ default: m.OdometerStepper }))
);

export interface StokCekViewProps {
  activeCatalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  docPayload: TokoSakalaPayload;
  activeStoreSummary: StoreFinancialSummary;
  stockIntelligence: StockIntelligenceSnapshot;
  stockIntelBucket: StockIntelligenceBucket | null;
  setStockIntelBucket: Dispatch<SetStateAction<StockIntelligenceBucket | null>>;
  getFilteredByIntelBucket: (items: ProductItem[]) => ProductItem[];
  selectedAsOfIso: string | null;
  setSelectedAsOfIso: (iso: string | null) => void;
  stokTab: 'CEK' | 'KATALOG';
  setStokTab: (tab: 'CEK' | 'KATALOG') => void;
  stokSearch: string;
  deferredStokSearch: string;
  setStokSearch: (val: string) => void;
  stokCategory: string;
  setStokCategory: (cat: string) => void;
  stokStatusFilter: 'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK';
  setStokStatusFilter: (val: 'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK') => void;
  stokSort: 'default' | 'alphabetical' | 'stock-desc';
  setStokSort: (sort: 'default' | 'alphabetical' | 'stock-desc') => void;
  showOutOfStockInCek: boolean;
  setShowOutOfStockInCek: Dispatch<SetStateAction<boolean>>;
  showStokFilterSheet: boolean;
  setShowStokFilterSheet: (open: boolean) => void;
  stokMultiSelect: boolean;
  setStokMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedStokIds: Set<string>;
  setSelectedStokIds: Dispatch<SetStateAction<Set<string>>>;
  stockCounts: Record<string, number | null>;
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  checkedTodayIds: Set<string>;
  stokPage: number;
  setStokPage: Dispatch<SetStateAction<number>>;
  setKatalogPage: Dispatch<SetStateAction<number>>;
  itemsPerPage: number;
  privacyHidden: boolean;
  fabDocked: boolean;
  setFabDocked: (docked: boolean) => void;
  fabGestures: UseNativeGesturesReturn;
  guardedTabSwipeProps: HTMLAttributes<HTMLDivElement>;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  hasRecordedStock: (productId: string) => boolean;
  isCategoryCollapsed: (scopeKey: string, catName: string, totalVisibleCount?: number) => boolean;
  toggleCategoryAccordion: (scopeKey: string, catName?: string, totalVisibleCount?: number) => void;
  quickCheckProductWithUndo: (productId: string, productName: string, currentAvailable: number) => void;
  openEditProductModal: (prod: ProductItem) => void;
  openAddProductModal: () => void;
  openQuickRestokModal: (prod: ProductItem, suggestedPcs?: number) => void;
  openQuickPriceSheet: (prod: ProductItem) => void;
  requestRemoveProducts: (productIds: string[], label?: string) => void;
  setSelectedCatalogProductDetail: (prod: ProductItem | null) => void;
  onShowInactiveCatalog: () => void;
  onOpenSavedChecksSheet: () => void;
  onLoadSampleData: () => void;
  handleSaveStockCheck: () => void;
  handleSaveSingleStockCheck: (productId: string) => void;
  showToast: (msg: string) => void;
  renderCatalogSection: () => ReactNode;
}

export function StokCekView({
  activeCatalogList,
  inactiveCatalogList,
  docPayload,
  activeStoreSummary,
  stockIntelligence,
  stockIntelBucket,
  setStockIntelBucket,
  getFilteredByIntelBucket,
  selectedAsOfIso,
  setSelectedAsOfIso,
  stokTab,
  setStokTab,
  stokSearch,
  deferredStokSearch,
  setStokSearch,
  stokCategory,
  setStokCategory,
  stokStatusFilter,
  setStokStatusFilter,
  stokSort,
  setStokSort,
  showOutOfStockInCek,
  setShowOutOfStockInCek,
  showStokFilterSheet,
  setShowStokFilterSheet,
  stokMultiSelect,
  setStokMultiSelect,
  selectedStokIds,
  setSelectedStokIds,
  stockCounts,
  setStockCounts,
  checkedTodayIds,
  stokPage,
  setStokPage,
  setKatalogPage,
  itemsPerPage,
  privacyHidden,
  fabDocked,
  setFabDocked,
  fabGestures,
  guardedTabSwipeProps,
  serverDataLoaded,
  syncStatus,
  hasRecordedStock,
  isCategoryCollapsed,
  toggleCategoryAccordion,
  quickCheckProductWithUndo,
  openEditProductModal,
  openAddProductModal,
  openQuickRestokModal,
  openQuickPriceSheet,
  requestRemoveProducts,
  setSelectedCatalogProductDetail,
  onShowInactiveCatalog,
  onOpenSavedChecksSheet,
  onLoadSampleData,
  handleSaveStockCheck,
  handleSaveSingleStockCheck,
  showToast,
  renderCatalogSection,
}: StokCekViewProps) {
  return (
    <div>
      {activeCatalogList.length === 0 ? (
        inactiveCatalogList.length > 0 ? (
          <div className="katalog-archive-notice">
            <SakalaCompanionSpot
              variant="empty"
              mood="calm"
              size={72}
              tips={[
                `${inactiveCatalogList.length} barang lagi dinonaktifkan.`,
                'Bisa diaktifkan lagi kapan aja dari Katalog.',
              ]}
              action={
                <div className="katalog-archive-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={onShowInactiveCatalog}
                    style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
                  >
                    Lihat {inactiveCatalogList.length} Produk Nonaktif
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={openAddProductModal}
                    style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 800 }}
                  >
                    + Tambah Produk Baru
                  </button>
                </div>
              }
            />
          </div>
        ) : (
          <OnboardingEmptyCard
            onAddFirstProduct={openAddProductModal}
            onLoadSampleData={onLoadSampleData}
            isBusy={syncStatus.isSyncing}
            canMutate={serverDataLoaded && syncStatus.isOnline}
          />
        )
      ) : (
        <>
          {/* Temporal Headline Bar (WIB Date/Time + LIVE/Riwayat) */}
          <TemporalHeadlineBar
            selectedAsOfIso={selectedAsOfIso}
            onChangeAsOfIso={setSelectedAsOfIso}
            contextLabel="Posisi Stok & Harga"
          />

          {/* Compact 3-Column Pastel Stok Bento Summary Strip (only in Katalog tab so Cek Stok shows products above the fold) */}
          {stokTab === 'KATALOG' && (
            <div className="stok-bento-summary-strip" role="region" aria-label="Ringkasan stok toko">
              <button
                type="button"
                className={`stok-bento-stat-card tone-stok ${stockIntelBucket === 'LATEST_STOCK' ? 'active' : ''}`}
                aria-pressed={stockIntelBucket === 'LATEST_STOCK'}
                onClick={() => {
                  setStockIntelBucket((prev) => (prev === 'LATEST_STOCK' ? null : 'LATEST_STOCK'));
                  setStokPage(1);
                  setKatalogPage(1);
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
                  <MoneyDisplay
                    amount={activeStoreSummary.totalRetailInventoryValue}
                    size="sm"
                    privacyHidden={privacyHidden}
                  />
                </strong>
              </button>
              <button
                type="button"
                className={`stok-bento-stat-card tone-rak ${stockIntelBucket === 'UNSOLD' ? 'active' : ''}`}
                aria-pressed={stockIntelBucket === 'UNSOLD'}
                onClick={() => {
                  setStockIntelBucket((prev) => (prev === 'UNSOLD' ? null : 'UNSOLD'));
                  setStokPage(1);
                  setKatalogPage(1);
                }}
              >
                <span className="stok-bento-stat-label">Belum Terjual</span>
                <strong className="stok-bento-stat-val tabular-nums">
                  {stockIntelligence.unsoldItems.length} barang
                </strong>
              </button>
            </div>
          )}

          {/* Segmented Switch Hub: WAJIB URUTAN Katalog PERTAMA, Cek Sisa Stok KEDUA */}
          {(() => {
            const needCheckTotal = activeCatalogList.filter((item) => {
              const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
              const filled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
              return hasRecordedStock(item.id) && avail > 0 && !filled && !checkedTodayIds.has(item.id);
            }).length;

            return (
              <div style={{ marginBottom: '16px' }}>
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
                      icon: <SolarBoxLinear size={16} />,
                    },
                    {
                      id: 'CEK',
                      label: 'Cek Sisa Stok',
                      icon: <SolarBoxMinimalisticLinear size={16} />,
                      badge: needCheckTotal > 0 ? needCheckTotal : undefined,
                    },
                  ]}
                />
              </div>
            );
          })()}

          <div style={{ touchAction: 'pan-y' }} {...guardedTabSwipeProps}>
            {stokTab === 'KATALOG' ? (
              renderCatalogSection()
            ) : (
              <>
                {/* Compact Toolbar: ExpandableSearch + Badge Filter + Multi-Select */}
                {(() => {
                  const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
                  const cekEmptyCount = activeCatalogList.filter(
                    (item) => (activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0) <= 0
                  ).length;
                  const stokFilterCount =
                    (stokStatusFilter !== 'SEMUA' ? 1 : 0) +
                    (stokCategory !== 'Semua' ? 1 : 0) +
                    (stokSort !== 'default' ? 1 : 0) +
                    (stockIntelBucket ? 1 : 0);

                  return (
                    <>
                      <div className="native-utility-toolbar">
                        <ExpandableSearch
                          value={stokSearch}
                          onChange={(val) => {
                            setStokSearch(val);
                            setStokPage(1);
                          }}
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
                          <SolarFilterIcon size={16} active={stokFilterCount > 0} />
                          <span>Filter</span>
                          {stokFilterCount > 0 && (
                            <span key={stokFilterCount} className="utility-filter-badge tabular-nums">
                              {stokFilterCount}
                            </span>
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

                      {hasClosedPeriod && cekEmptyCount > 0 && stokStatusFilter !== 'STOK_KOSONG' && (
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
                            className={`utility-filter-btn ${showOutOfStockInCek ? 'active' : ''}`}
                            aria-pressed={showOutOfStockInCek}
                            onClick={() => {
                              setShowOutOfStockInCek((prev) => !prev);
                              setStokPage(1);
                            }}
                            style={{ minHeight: '44px' }}
                          >
                            <span>Stok Habis ({cekEmptyCount})</span>
                            <span style={{ fontSize: '12px', fontWeight: 700, opacity: 0.85 }}>
                              {showOutOfStockInCek ? 'ON' : 'OFF'}
                            </span>
                          </button>
                          <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                            {showOutOfStockInCek
                              ? `Menampilkan semua ${activeCatalogList.length} barang`
                              : `Fokus ${activeCatalogList.length - cekEmptyCount} barang berstok`}
                          </span>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Slim 1-Row Audit Strip + Progress Bar */}
                {(() => {
                  const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
                  const cekVisibleBaseList =
                    hasClosedPeriod && !showOutOfStockInCek && stokStatusFilter !== 'STOK_KOSONG'
                      ? activeCatalogList.filter(
                          (item) => (activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0) > 0
                        )
                      : activeCatalogList;
                  const draftCount = Object.values(stockCounts).filter(
                    (v) => v !== null && v !== undefined
                  ).length;
                  const totalCount = cekVisibleBaseList.length;
                  const lastDepositTimeMs = Math.max(
                    0,
                    ...(docPayload.deposits || []).map((d) => Date.parse(d.occurredAt) || 0)
                  );
                  const cycleCheckMovements = (docPayload.stockMovements || [])
                    .filter((m) => m.type === 'CHECK_ADJUSTMENT' && Date.parse(m.occurredAt) > lastDepositTimeMs)
                    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
                  const checkedCycleIds = new Set(cycleCheckMovements.map((m) => m.productId));
                  const doneCount = cekVisibleBaseList.filter((item) => {
                    const hasDraft = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                    return hasDraft || checkedTodayIds.has(item.id) || checkedCycleIds.has(item.id);
                  }).length;
                  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
                  const untouchedStockedItems = activeCatalogList.filter((item) => {
                    const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                    const val = stockCounts[item.id];
                    return (
                      hasRecordedStock(item.id) &&
                      avail > 0 &&
                      (val === null || val === undefined) &&
                      !checkedTodayIds.has(item.id)
                    );
                  });

                  return (
                    <div className="audit-status-strip is-compact">
                      <div className="audit-compact-top">
                        <div className="audit-compact-progress-wrap">
                          <span
                            className="tabular-nums"
                            style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--ink)' }}
                          >
                            {doneCount}/{totalCount} dicek
                          </span>

                          <div className="audit-compact-actions">
                            {untouchedStockedItems.length > 0 && (
                              <button
                                type="button"
                                className="audit-compact-btn primary"
                                onClick={() => {
                                  setStockCounts((prev) => {
                                    const next = { ...prev };
                                    untouchedStockedItems.forEach((item) => {
                                      next[item.id] =
                                        activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                                    });
                                    return next;
                                  });
                                  showToast(
                                    `${untouchedStockedItems.length} barang diisi pas (${
                                      untouchedStockedItems.length > 1 ? 'ketuk Simpan di bawah' : 'ketuk Simpan'
                                    }).`
                                  );
                                }}
                              >
                                <Check size={13} strokeWidth={2.5} />
                                <span>Semua Pas ({untouchedStockedItems.length})</span>
                              </button>
                            )}
                            {draftCount > 0 && (
                              <button
                                type="button"
                                className="audit-compact-btn"
                                onClick={() => setStockCounts({})}
                              >
                                Batal ({draftCount})
                              </button>
                            )}
                            <button
                              type="button"
                              className="audit-compact-btn"
                              onClick={onOpenSavedChecksSheet}
                              aria-label={`Lihat riwayat cek (${cycleCheckMovements.length})`}
                            >
                              <SolarHistoryLinear size={13} />
                              <span className="tabular-nums">{cycleCheckMovements.length}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                      <Suspense fallback={<div style={{ height: '6px' }} />}>
                        <TideProgress
                          value={doneCount}
                          max={totalCount}
                          ariaLabel={`Kemajuan pemeriksaan ${pct}%`}
                        />
                      </Suspense>
                    </div>
                  );
                })()}

                {/* Stock List with Collapsible Category Accordions, Pagination, Swipe & Streamlined 2-Row Card */}
                {(() => {
                  const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
                  const filteredCatalog = getFilteredByIntelBucket(activeCatalogList)
                    .filter((item) => {
                      const matchCat = stokCategory === 'Semua' || item.category === stokCategory;
                      const q = deferredStokSearch.trim().toLowerCase();
                      const matchSearch =
                        !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
                      const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                      const isFilled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                      const hasStock = hasRecordedStock(item.id);
                      if (
                        hasClosedPeriod &&
                        !showOutOfStockInCek &&
                        stokStatusFilter !== 'STOK_KOSONG' &&
                        avail <= 0
                      ) {
                        return false;
                      }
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

                  if (filteredCatalog.length === 0) {
                    const onlyHiddenByEmptyStock =
                      hasClosedPeriod &&
                      !showOutOfStockInCek &&
                      stokStatusFilter === 'SEMUA' &&
                      !stokSearch.trim() &&
                      stokCategory === 'Semua';
                    return (
                      <div className="stock-empty-state">
                        <SakalaCompanionSpot
                          variant="empty"
                          mood="curious"
                          size={74}
                          tips={[
                            onlyHiddenByEmptyStock
                              ? 'Semua barang lagi 0 pcs. Aktifkan Stok Habis ya.'
                              : 'Barang nggak ketemu, coba kata lain ya.',
                            'Tips cepat: geser kartu ke kanan buat tandai Pas.',
                          ]}
                          action={
                            <button
                              type="button"
                              className="btn btn-paper"
                              onClick={() => {
                                if (onlyHiddenByEmptyStock) {
                                  setShowOutOfStockInCek(true);
                                } else {
                                  setStokSearch('');
                                  setStokCategory('Semua');
                                  setStokStatusFilter('SEMUA');
                                  setStokSort('default');
                                  setStockIntelBucket(null);
                                  setShowOutOfStockInCek(false);
                                }
                                setStokPage(1);
                              }}
                              style={{
                                minHeight: '44px',
                                fontSize: '12px',
                                fontWeight: 800,
                                padding: '4px 14px',
                                marginTop: '4px',
                              }}
                            >
                              {onlyHiddenByEmptyStock ? 'Tampilkan Stok Habis' : 'Reset Filter Pencarian'}
                            </button>
                          }
                        />
                      </div>
                    );
                  }

                  const totalStokPages = Math.max(1, Math.ceil(filteredCatalog.length / itemsPerPage));
                  const safeStokPage = Math.min(stokPage, totalStokPages);
                  const stokPageStart = (safeStokPage - 1) * itemsPerPage;
                  const pagedStokCatalog = filteredCatalog.slice(stokPageStart, stokPageStart + itemsPerPage);

                  const groupedStokByCategory = new Map<string, ProductItem[]>();
                  pagedStokCatalog.forEach((it) => {
                    const list = groupedStokByCategory.get(it.category) ?? [];
                    list.push(it);
                    groupedStokByCategory.set(it.category, list);
                  });

                  const clearSingleDraft = (prodId: string) => {
                    setStockCounts((prev) => {
                      const next = { ...prev };
                      delete next[prodId];
                      return next;
                    });
                  };

                  const renderStockCheckCard = (item: ProductItem) => {
                    const currentAvailable =
                      activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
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
                    const physicalVal = isFilled ? Number(count) : isStokAwal ? 0 : currentAvailable;
                    const extraUnits =
                      !isStokAwal && isFilled && physicalVal > currentAvailable
                        ? physicalVal - currentAvailable
                        : 0;
                    const isExactMatch = !isStokAwal && isFilled && physicalVal === currentAvailable;
                    const packLabel = extractPackUnitLabel(item.unit);
                    const isRestockedItem = stockIntelligence.restockedProductIds.has(item.id);
                    const isSelected = selectedStokIds.has(item.id);
                    const needsAttentionCheck =
                      !isStokAwal && currentAvailable > 0 && !isFilled && !isCheckedToday;

                    return (
                      <SwipeableItemCard
                        key={item.id}
                        onSwipeRight={() => quickCheckProductWithUndo(item.id, item.name, currentAvailable)}
                        rightLabel="Pas & Simpan ✓"
                        onQuickEdit={() => openEditProductModal(item)}
                        onQuickDelete={() => requestRemoveProducts([item.id], item.name)}
                        deleteLabel="Hapus"
                        onHold={() => {
                          setStokMultiSelect(true);
                          setSelectedStokIds((prev) => new Set(prev).add(item.id));
                          showToast(`Mode pilih aktif (${item.name})`);
                        }}
                      >
                        <div
                          className={`stock-check-card ${
                            extraUnits > 0
                              ? 'has-excess'
                              : isExactMatch
                              ? 'is-pas'
                              : previewSold > 0
                              ? 'has-sold'
                              : ''
                          } ${needsAttentionCheck ? 'is-attention' : ''}`.trim()}
                        >
                          {/* ROW 1: Icon + Product Name + Inline Sisa & Harga + Single Smart Status Chip */}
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
                                </div>
                                <span className="stock-card-inline-sub">
                                  {isStokAwal ? 'Belum ada stok (0 pcs)' : `Sisa ${currentAvailable} pcs`}
                                  {item.sellingPricePerUnit > 0
                                    ? ` · Rp ${new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}/pcs`
                                    : ' · Harga jual Rp 0'}
                                  {needsAttentionCheck && (
                                    <span className="stock-inline-flag is-warning"> · Perlu cek</span>
                                  )}
                                  {isRestockedItem && (
                                    <span className="stock-inline-flag is-info"> · +Restok</span>
                                  )}
                                </span>
                              </div>
                            </button>

                            {/* Single Unified Status Pill (menggantikan tombol Tandai Pas + chip Pas ganda) */}
                            {!isStokAwal && previewSold > 0 ? (
                              <button
                                type="button"
                                className="stock-status-pill is-sold"
                                aria-pressed={true}
                                onClick={() => clearSingleDraft(item.id)}
                                title="Ketuk untuk batalkan perubahan"
                              >
                                <span>Terjual {previewSold}</span>
                              </button>
                            ) : extraUnits > 0 ? (
                              <button
                                type="button"
                                className="stock-status-pill is-excess"
                                aria-pressed={true}
                                onClick={() => clearSingleDraft(item.id)}
                              >
                                <span>+{extraUnits} lebih</span>
                              </button>
                            ) : !isStokAwal && isExactMatch ? (
                              <button
                                type="button"
                                className="stock-status-pill is-pas"
                                aria-pressed={true}
                                onClick={() => clearSingleDraft(item.id)}
                              >
                                <Check size={13} strokeWidth={2.6} />
                                <span>Pas</span>
                              </button>
                            ) : !isStokAwal && !isFilled && isCheckedToday ? (
                              <button
                                type="button"
                                className="stock-status-pill is-saved"
                                aria-pressed={true}
                                onClick={() =>
                                  setStockCounts((prev) => ({ ...prev, [item.id]: currentAvailable }))
                                }
                              >
                                <Check size={13} strokeWidth={2.6} />
                                <span>Dicek</span>
                              </button>
                            ) : !isStokAwal && currentAvailable > 0 ? (
                              <button
                                type="button"
                                className="stock-status-pill"
                                aria-pressed={false}
                                onClick={() =>
                                  setStockCounts((prev) => ({ ...prev, [item.id]: currentAvailable }))
                                }
                              >
                                <span>Pas</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`stock-status-pill ${isFilled ? 'is-pas' : ''}`}
                                aria-pressed={isFilled}
                                onClick={() => {
                                  if (isFilled) clearSingleDraft(item.id);
                                  else setStockCounts((prev) => ({ ...prev, [item.id]: 0 }));
                                }}
                              >
                                <span>{isFilled ? `Stok ${physicalVal}` : 'Isi stok'}</span>
                              </button>
                            )}
                          </div>

                          {/* ROW 2: OdometerStepper + 2 Neutral Actions (Habis & +Restok) */}
                          <div className="stock-card-row2">
                            <Suspense fallback={<div style={{ width: '132px', height: '44px' }} />}>
                              <OdometerStepper
                                value={isFilled ? count : isStokAwal ? null : currentAvailable}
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
                                    [item.id]: Math.max(
                                      0,
                                      (prev[item.id] ?? (isStokAwal ? 0 : currentAvailable)) + delta
                                    ),
                                  }));
                                }}
                                onChange={(nextVal) => {
                                  setStockCounts((prev) => ({ ...prev, [item.id]: nextVal }));
                                }}
                              />
                            </Suspense>

                            <div className="stock-card-quick-row">
                              {!isStokAwal && currentAvailable > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    className={`stock-quick-chip ${
                                      isFilled && Number(count) === 0 ? 'active-zero' : ''
                                    }`}
                                    onClick={() => {
                                      setStockCounts((prev) => ({ ...prev, [item.id]: 0 }));
                                    }}
                                  >
                                    Habis
                                  </button>
                                  <button
                                    type="button"
                                    className="stock-quick-chip restok"
                                    onClick={() =>
                                      openQuickRestokModal(item, extraUnits > 0 ? extraUnits : undefined)
                                    }
                                  >
                                    <Plus size={12} strokeWidth={2.6} />
                                    <span>Restok</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  {item.packSize > 1 ? (
                                    <button
                                      type="button"
                                      className="stock-quick-chip"
                                      aria-label={`Tambah 1 ${packLabel} (${item.packSize} pcs)`}
                                      onClick={() =>
                                        setStockCounts((prev) => ({
                                          ...prev,
                                          [item.id]: (prev[item.id] ?? 0) + item.packSize,
                                        }))
                                      }
                                    >
                                      +1 {packLabel}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className={`stock-quick-chip ${
                                        isFilled && Number(count) === 0 ? 'active-pas' : ''
                                      }`}
                                      onClick={() => setStockCounts((prev) => ({ ...prev, [item.id]: 0 }))}
                                    >
                                      Isi 0
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="stock-quick-chip restok"
                                    onClick={() => openQuickRestokModal(item)}
                                  >
                                    <Plus size={12} strokeWidth={2.6} />
                                    <span>Restok</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* ROW 3: Live Causal Meta + Instant 1-Tap Price Fix + Direct 1-Tap Simpan */}
                          {isFilled && ((!isStokAwal && (previewSold > 0 || isExactMatch)) || isStokAwal) && (
                            <div className="stock-card-live-meta tabular-nums">
                              {!isStokAwal && previewSold > 0 ? (
                                <>
                                  <div className="stock-live-left">
                                    <span
                                      style={{
                                        color: 'var(--red)',
                                        fontWeight: 700,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                      }}
                                    >
                                      <KineticStockTrendIcon trend="sold" size={14} />
                                      <span>Terjual {previewSold} pcs</span>
                                    </span>
                                    {item.sellingPricePerUnit > 0 ? (
                                      <span style={{ color: 'var(--green)', fontWeight: 800 }}>
                                        +Rp {new Intl.NumberFormat('id-ID').format(previewRevenue)}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        className="stock-inline-price-btn"
                                        onClick={() => openQuickPriceSheet(item)}
                                      >
                                        Isi harga jual →
                                      </button>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    className="stock-inline-save-btn"
                                    disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                                    onClick={() => handleSaveSingleStockCheck(item.id)}
                                  >
                                    Simpan
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span
                                    style={{
                                      color: 'var(--green)',
                                      fontWeight: 700,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                    }}
                                  >
                                    <KineticStockTrendIcon trend="pas" size={14} />
                                    <span>
                                      {isStokAwal
                                        ? `Stok awal ${physicalVal} pcs`
                                        : `Stok pas (${physicalVal} pcs)`}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    className="stock-inline-save-btn"
                                    disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                                    onClick={() => handleSaveSingleStockCheck(item.id)}
                                  >
                                    Simpan
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                          {/* Causal Restok Bridge when user steps '+' above currentAvailable */}
                          {extraUnits > 0 && (
                            <div className="stock-excess-bridge">
                              <div className="stock-excess-copy">
                                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                  <KineticStockTrendIcon trend="excess" size={14} />
                                  <span>Tambah +{extraUnits} pcs?</span>
                                </strong>
                                <span>Catat restok supaya stok &amp; modal ikut bertambah.</span>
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
                                  onClick={() =>
                                    setStockCounts((prev) => ({ ...prev, [item.id]: currentAvailable }))
                                  }
                                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '12px', fontWeight: 800 }}
                                >
                                  Pas ({currentAvailable})
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </SwipeableItemCard>
                    );
                  };

                  if (filteredCatalog.length > 36) {
                    return (
                      <Suspense fallback={null}>
                        <VirtualizedCardStack
                          items={filteredCatalog}
                          getKey={(item) => item.id}
                          estimateSize={132}
                          gap={10}
                          className="stock-check-list"
                          renderItem={renderStockCheckCard}
                        />
                      </Suspense>
                    );
                  }

                  return (
                    <>
                      <div
                        className="stock-check-list"
                        style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
                      >
                        {Array.from(groupedStokByCategory.entries()).map(([catName, catItems]) => {
                          const accKey = `stok-${catName}`;
                          const isCollapsed = isCategoryCollapsed(accKey, catName, pagedStokCatalog.length);
                          return (
                            <div key={catName} className="category-accordion-group">
                              <button
                                type="button"
                                className="category-accordion-header"
                                aria-expanded={!isCollapsed}
                                onClick={() =>
                                  toggleCategoryAccordion(accKey, catName, pagedStokCatalog.length)
                                }
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                  <Suspense
                                    fallback={
                                      <span style={{ width: '22px', height: '22px', display: 'inline-block' }} />
                                    }
                                  >
                                    <CategoryBadge25D category={catName} size={22} />
                                  </Suspense>
                                  <span>{catName}</span>
                                </span>
                                <span className="category-accordion-meta tabular-nums">
                                  <span>{catItems.length} item</span>
                                  <ChevronDown
                                    size={16}
                                    className={`accordion-chevron ${!isCollapsed ? 'is-open' : ''}`}
                                    aria-hidden="true"
                                  />
                                </span>
                              </button>

                              <div
                                className={`accordion-glide ${!isCollapsed ? 'is-open' : ''}`}
                                aria-hidden={isCollapsed}
                                inert={isCollapsed || undefined}
                              >
                                <div className="accordion-glide-inner">
                                  <div className="stock-check-grid">
                                    {catItems.map(renderStockCheckCard)}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Clean Pagination Bar */}
                      {filteredCatalog.length > itemsPerPage && (
                        <div className="pagination-bar" role="navigation" aria-label="Halaman cek sisa stok">
                          <span
                            className="tabular-nums"
                            style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}
                          >
                            {stokPageStart + 1}–
                            {Math.min(stokPageStart + itemsPerPage, filteredCatalog.length)} dari{' '}
                            {filteredCatalog.length} barang
                          </span>
                          <div className="pagination-pages">
                            {Array.from({ length: totalStokPages }, (_, idx) => idx + 1).map((pageNum) => (
                              <button
                                key={pageNum}
                                type="button"
                                className={`pagination-page-btn ${safeStokPage === pageNum ? 'active' : ''}`}
                                onClick={() => setStokPage(pageNum)}
                                aria-current={safeStokPage === pageNum ? 'page' : undefined}
                              >
                                {pageNum}
                              </button>
                            ))}
                            {safeStokPage < totalStokPages && (
                              <button
                                type="button"
                                className="btn btn-paper"
                                onClick={() => setStokPage((p) => Math.min(totalStokPages, p + 1))}
                                style={{
                                  minHeight: '44px',
                                  padding: '0 14px',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                }}
                              >
                                Muat Berikutnya
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Compact Subtle Corner Translucent FAB above Bottom Dock (Swipe Right to Dock, Hold for Sheet) */}
                {!stokMultiSelect && (() => {
                  const checkedEntries = Object.entries(stockCounts).filter(
                    ([, value]) => value !== null && value !== undefined
                  );
                  const checkedCount = checkedEntries.length;
                  const totalCount = activeCatalogList.length;
                  const hasSalesComputableItem = checkedEntries.some(([productId]) =>
                    hasRecordedStock(productId)
                  );
                  const stockActionLabel = hasSalesComputableItem
                    ? 'Simpan & Hitung Penjualan'
                    : 'Simpan Stok Awal';

                  if (fabDocked) {
                    return (
                      <button
                        type="button"
                        className="stock-corner-fab-docked native-touch-surface"
                        onClick={() => setFabDocked(false)}
                        aria-label={`Buka tombol ${stockActionLabel} (${checkedCount} diisi)`}
                      >
                        <ChevronLeft size={14} strokeWidth={2.5} />
                        <span className="stock-corner-fab-count tabular-nums">{checkedCount}</span>
                      </button>
                    );
                  }

                  return (
                    <button
                      type="button"
                      className={`stock-corner-fab native-touch-surface ${
                        fabGestures.isPressed ? 'is-pressing' : ''
                      } ${fabGestures.isHolding ? 'is-holding' : ''}`}
                      disabled={!serverDataLoaded || !syncStatus.isOnline || checkedCount === 0}
                      onClick={handleSaveStockCheck}
                      aria-label={`${stockActionLabel}. ${checkedCount} dari ${totalCount} item telah diisi.`}
                      {...fabGestures.gestureProps}
                    >
                      <span className="stock-corner-fab-count">{checkedCount}</span>
                      <span>{stockActionLabel}</span>
                      <ArrowRight size={15} strokeWidth={2.5} />
                    </button>
                  );
                })()}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
