import { Suspense, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { CheckSquare, ChevronDown, Square } from 'lucide-react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { CategoryBadge25D } from '@/components/DuotoneIcons';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import { ProductSemanticIcon } from '@/components/ui/animated-icons';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { SolarFilterIcon } from '@/components/icons/SolarIcons';
import type { VirtualizedCardStackProps } from '@/components/micro/VirtualizedCardStack';
import type { StockIntelligenceBucket } from '@/domain/stock-intelligence';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import { formatCatalogUnitDisplay } from '@/utils/catalogUnits';
import type { ProductItem } from '@/screens/appShared';

const VirtualizedCardStack = lazyWithRetry(() =>
  import('@/components/micro/VirtualizedCardStack').then((m) => ({ default: m.VirtualizedCardStack }))
) as unknown as <T>(props: VirtualizedCardStackProps<T>) => ReactNode;

export interface UnifiedCatalogSectionProps {
  source: 'stok' | 'barang';
  activeCat: string;
  setActiveCat: (cat: string) => void;
  activeSearch: string;
  deferredActiveSearch: string;
  setActiveSearch: (val: string) => void;
  activeCatalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  activeStoreSummary: StoreFinancialSummary;
  hasClosedPeriod: boolean;
  katalogStockFilter: 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF';
  setKatalogStockFilter: Dispatch<SetStateAction<'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF'>>;
  katalogSort: 'default' | 'alphabetical' | 'stock-desc';
  setKatalogSort: (sort: 'default' | 'alphabetical' | 'stock-desc') => void;
  stockIntelBucket: StockIntelligenceBucket | null;
  setStockIntelBucket: (bucket: StockIntelligenceBucket | null) => void;
  getFilteredByIntelBucket: (items: ProductItem[]) => ProductItem[];
  katalogPage: number;
  setKatalogPage: Dispatch<SetStateAction<number>>;
  itemsPerPage: number;
  showKatalogFilterSheet: boolean;
  setShowKatalogFilterSheet: (open: boolean) => void;
  katalogMultiSelect: boolean;
  setKatalogMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedKatalogIds: Set<string>;
  setSelectedKatalogIds: Dispatch<SetStateAction<Set<string>>>;
  restockedProductIds: Set<string>;
  hasRecordedStock: (productId: string) => boolean;
  quickCheckProductWithUndo: (productId: string, productName: string, currentAvailable: number) => void;
  openEditProductModal: (prod: ProductItem) => void;
  requestReactivateProducts: (productIds: string[], label?: string) => void;
  requestRemoveProducts: (productIds: string[], label?: string) => void;
  setSelectedCatalogProductDetail: (prod: ProductItem | null) => void;
  isCategoryCollapsed: (scopeKey: string, catName: string, totalVisibleCount?: number) => boolean;
  toggleCategoryAccordion: (scopeKey: string, catName?: string, totalVisibleCount?: number) => void;
  showToast: (msg: string) => void;
}

export function UnifiedCatalogSection({
  source,
  activeCat,
  setActiveCat,
  activeSearch,
  deferredActiveSearch,
  setActiveSearch,
  activeCatalogList,
  inactiveCatalogList,
  activeStoreSummary,
  hasClosedPeriod,
  katalogStockFilter,
  setKatalogStockFilter,
  katalogSort,
  setKatalogSort,
  stockIntelBucket,
  setStockIntelBucket,
  getFilteredByIntelBucket,
  katalogPage,
  setKatalogPage,
  itemsPerPage,
  showKatalogFilterSheet,
  setShowKatalogFilterSheet,
  katalogMultiSelect,
  setKatalogMultiSelect,
  selectedKatalogIds,
  setSelectedKatalogIds,
  restockedProductIds,
  hasRecordedStock,
  quickCheckProductWithUndo,
  openEditProductModal,
  requestReactivateProducts,
  requestRemoveProducts,
  setSelectedCatalogProductDetail,
  isCategoryCollapsed,
  toggleCategoryAccordion,
  showToast,
}: UnifiedCatalogSectionProps) {
  const totalPotentialSales = activeCatalogList.reduce((acc, prod) => {
    const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    return acc + avail * prod.sellingPricePerUnit;
  }, 0);
  const stockedItemCount = activeCatalogList.filter(
    (prod) => (activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0) > 0
  ).length;
  const emptyItemCount = activeCatalogList.length - stockedItemCount;

  const isViewingArchive = katalogStockFilter === 'NONAKTIF';
  const defaultCatalogStockFilter = hasClosedPeriod ? 'TERSEDIA' : 'SEMUA';
  const showOutOfStockInCatalog = katalogStockFilter === 'SEMUA' || katalogStockFilter === 'HABIS';
  const baseCatalogPool = isViewingArchive ? inactiveCatalogList : getFilteredByIntelBucket(activeCatalogList);

  const filteredProducts = baseCatalogPool
    .filter((prod) => {
      const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
      const matchCat = activeCat === 'Semua' || prod.category === activeCat;
      const q = deferredActiveSearch.trim().toLowerCase();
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

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage));
  const safePage = Math.min(katalogPage, totalPages);
  const pageStart = (safePage - 1) * itemsPerPage;
  const pagedProducts = filteredProducts.slice(pageStart, pageStart + itemsPerPage);

  const activeFilterCount =
    (katalogStockFilter !== defaultCatalogStockFilter ? 1 : 0) +
    (activeCat !== 'Semua' ? 1 : 0) +
    (katalogSort !== 'default' ? 1 : 0) +
    (stockIntelBucket && !isViewingArchive ? 1 : 0);

  // Group paginated products by category for collapsible accordions
  const groupedByCategory = new Map<string, ProductItem[]>();
  pagedProducts.forEach((prod) => {
    const list = groupedByCategory.get(prod.category) ?? [];
    list.push(prod);
    groupedByCategory.set(prod.category, list);
  });

  return (
    <div className="screen-reveal">
      {/* Ringkasan Katalog 1 Baris 3 Kolom — tampil di halaman Katalog standalone saja agar tidak duplikat dengan ringkasan hub Stok */}
      {source !== 'stok' && (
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

      {/* Compact GoPay/DANA Toolbar: ExpandableSearch + Badge Filter + Multi-Select */}
      <div className="native-utility-toolbar">
        <ExpandableSearch
          value={activeSearch}
          onChange={(val) => {
            setActiveSearch(val);
            setKatalogPage(1);
          }}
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
          <SolarFilterIcon size={16} active={activeFilterCount > 0} />
          <span>Filter</span>
          {activeFilterCount > 0 && (
            <span key={activeFilterCount} className="utility-filter-badge tabular-nums">{activeFilterCount}</span>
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
              setKatalogPage(1);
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
          <SakalaCompanionSpot
            variant="empty"
            mood="sad"
            emote="question"
            size={74}
            tips={[
              isViewingArchive
                ? 'Arsip barang nonaktif masih kosong nih.'
                : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
                ? `Semua ${emptyItemCount} barang lagi 0 pcs. Aktifkan Stok Habis ya.`
                : 'Barang belum ketemu nih, coba kata lain ya.',
              'Mau tambah barang baru? Ketuk tombol + aja.',
            ]}
            action={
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
                  setKatalogPage(1);
                }}
                style={{ minHeight: '44px', fontSize: '12px', fontWeight: 800, padding: '4px 14px', marginTop: '4px' }}
              >
                {isViewingArchive
                  ? 'Kembali ke Produk Aktif'
                  : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
                  ? 'Tampilkan Stok Habis'
                  : 'Reset Filter'}
              </button>
            }
          />
        </div>
      ) : (() => {
        const renderCatalogCard = (prod: ProductItem) => {
          const stockPool = activeStoreSummary.stockByProduct.get(prod.id);
          const avail = stockPool?.availableUnits ?? 0;
          const hasBaseline = hasRecordedStock(prod.id);
          const unitClean = formatCatalogUnitDisplay(prod.unit, prod.packSize);
          const isSelected = selectedKatalogIds.has(prod.id);
          const isRestockedItem = restockedProductIds.has(prod.id);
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
              rightLabel="Sudah Dicek ✓"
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
                          <span className="tag-chip-contoh" style={{ fontSize: '12px', fontWeight: 700, padding: '1px 6px', borderRadius: '6px', flexShrink: 0 }}>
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

        if (filteredProducts.length > 36) {
          return (
            <Suspense fallback={null}>
              <VirtualizedCardStack
                items={filteredProducts}
                getKey={(prod) => prod.id}
                estimateSize={78}
                gap={8}
                className="katalog-card-list"
                renderItem={renderCatalogCard}
              />
            </Suspense>
          );
        }

        return (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {Array.from(groupedByCategory.entries()).map(([catName, catItems]) => {
                const accordionKey = `katalog-${catName}`;
                const isCollapsed = isCategoryCollapsed(accordionKey, catName);
                return (
                  <div key={catName} className="category-accordion-group">
                    <button
                      type="button"
                      className="category-accordion-header"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleCategoryAccordion(accordionKey, catName)}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <Suspense fallback={<span style={{ width: '22px', height: '22px', display: 'inline-block' }} />}>
                          <CategoryBadge25D category={catName} size={22} />
                        </Suspense>
                        <span>{catName}</span>
                      </span>
                      <span className="category-accordion-meta tabular-nums">
                        <span>{catItems.length} item</span>
                        <ChevronDown size={16} className={`accordion-chevron ${!isCollapsed ? 'is-open' : ''}`} aria-hidden="true" />
                      </span>
                    </button>

                    <div
                      className={`accordion-glide ${!isCollapsed ? 'is-open' : ''}`}
                      aria-hidden={isCollapsed}
                      inert={isCollapsed || undefined}
                    >
                      <div className="accordion-glide-inner">
                        <div className="katalog-card-list">
                          {catItems.map(renderCatalogCard)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Clean Pagination Bar */}
            {filteredProducts.length > itemsPerPage && (
              <div className="pagination-bar" role="navigation" aria-label="Halaman katalog">
                <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}>
                  {pageStart + 1}–{Math.min(pageStart + itemsPerPage, filteredProducts.length)} dari {filteredProducts.length} barang
                </span>
                <div className="pagination-pages">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      className={`pagination-page-btn ${safePage === pageNum ? 'active' : ''}`}
                      onClick={() => setKatalogPage(pageNum)}
                      aria-current={safePage === pageNum ? 'page' : undefined}
                    >
                      {pageNum}
                    </button>
                  ))}
                  {safePage < totalPages && (
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => setKatalogPage((p) => Math.min(totalPages, p + 1))}
                      style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', fontWeight: 800 }}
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
    </div>
  );
}
