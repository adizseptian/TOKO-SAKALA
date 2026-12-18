import { Suspense } from 'react';
import { BentoSheetSkeleton } from '@/components/ui/BentoSkeleton';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { PRODUCT_CATEGORIES } from '@/storage/types';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import { RIWAYAT_FILTER_ORDER, TIMELINE_FILTER_ORDER } from '../appShared';
import type { AppModalsProps } from './modalTypes';

const FilterBottomSheet = lazyWithRetry(() =>
  import('@/components/FilterBottomSheet').then((m) => ({ default: m.FilterBottomSheet }))
);
const PackTypePickerSheet = lazyWithRetry(() =>
  import('@/components/PackTypePickerSheet').then((m) => ({ default: m.PackTypePickerSheet }))
);

export function FilterModals({
  currentScreen,
  docPayload,
  catalogList,
  inactiveCatalogList,
  setStockIntelBucket,
  setStokPage,
  setKatalogPage,
  mountedLazySheets,
  showKatalogFilterSheet,
  setShowKatalogFilterSheet,
  katalogStockFilter,
  setKatalogStockFilter,
  barangCategory,
  setBarangCategory,
  stokCategory,
  setStokCategory,
  katalogSort,
  setKatalogSort,
  showStokFilterSheet,
  setShowStokFilterSheet,
  stokStatusFilter,
  setStokStatusFilter,
  stokSort,
  setStokSort,
  showCatatFilterSheet,
  setShowCatatFilterSheet,
  catatCategory,
  setCatatCategory,
  catatSort,
  setCatatSort,
  showRiwayatFilterSheet,
  setShowRiwayatFilterSheet,
  riwayatFilter,
  setRiwayatFilter,
  riwayatSort,
  setRiwayatSort,
  setRiwayatPageSize,
  showTimelineFilterSheet,
  setShowTimelineFilterSheet,
  timelineFilter,
  setTimelineFilter,
  showPackPickerSheet,
  setShowPackPickerSheet,
  cardDraftPackType,
  setCardDraftPackType,
  setCardDraftUnit,
  setCardDraftUnitsPerPack,
  openedCardId,
}: AppModalsProps) {
  const anyLazyFilterOpen =
    showKatalogFilterSheet ||
    showStokFilterSheet ||
    showCatatFilterSheet ||
    showRiwayatFilterSheet ||
    showTimelineFilterSheet ||
    showPackPickerSheet;

  return (
    <Suspense fallback={anyLazyFilterOpen ? <BentoSheetSkeleton /> : null}>
      {mountedLazySheets.katalogFilter && (
        <FilterBottomSheet
          open={showKatalogFilterSheet}
          onOpenChange={setShowKatalogFilterSheet}
          title="Filter Katalog Produk"
          statusTitle="Ketersediaan Stok"
          statusOptions={[
            { key: 'SEMUA', label: 'Semua' },
            { key: 'TERSEDIA', label: 'Ada Stok' },
            { key: 'HABIS', label: 'Habis / Kosong' },
            ...(inactiveCatalogList.length > 0 || katalogStockFilter === 'NONAKTIF'
              ? [{ key: 'NONAKTIF', label: `Nonaktif (${inactiveCatalogList.length})` }]
              : []),
          ]}
          selectedStatus={katalogStockFilter}
          onSelectStatus={(k) => {
            setKatalogStockFilter(k as 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF');
            setKatalogPage(1);
          }}
          categoryOptions={['Semua', ...PRODUCT_CATEGORIES]}
          selectedCategory={currentScreen === 'barang' ? barangCategory : stokCategory}
          onSelectCategory={(cat) => {
            if (currentScreen === 'barang') setBarangCategory(cat);
            else setStokCategory(cat);
            setKatalogPage(1);
          }}
          sortOptions={[
            { key: 'default', label: 'Urutan Asli' },
            { key: 'alphabetical', label: 'Nama A–Z' },
            { key: 'stock-desc', label: 'Stok Terbanyak' },
          ]}
          selectedSort={katalogSort}
          onSelectSort={(s) => {
            setKatalogSort(s as 'default' | 'alphabetical' | 'stock-desc');
            setKatalogPage(1);
          }}
          onReset={() => {
            if (currentScreen === 'barang') setBarangCategory('Semua');
            else setStokCategory('Semua');
            setKatalogStockFilter((docPayload.closedPeriods?.length ?? 0) > 0 ? 'TERSEDIA' : 'SEMUA');
            setKatalogSort('default');
            setStockIntelBucket(null);
            setKatalogPage(1);
          }}
        />
      )}

      {mountedLazySheets.stokFilter && (
        <FilterBottomSheet
          open={showStokFilterSheet}
          onOpenChange={setShowStokFilterSheet}
          title="Filter Cek Sisa Stok"
          statusTitle="Status Pemeriksaan"
          statusOptions={[
            { key: 'SEMUA', label: 'Semua' },
            { key: 'PERLU_DICEK', label: 'Perlu Dicek' },
            { key: 'STOK_KOSONG', label: 'Kosong / Awal' },
            { key: 'SUDAH_DICEK', label: 'Sudah Diisi' },
          ]}
          selectedStatus={stokStatusFilter}
          onSelectStatus={(k) => {
            setStokStatusFilter(k as 'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK');
            setStokPage(1);
          }}
          categoryOptions={['Semua', ...PRODUCT_CATEGORIES]}
          selectedCategory={stokCategory}
          onSelectCategory={(cat) => {
            setStokCategory(cat);
            setStokPage(1);
          }}
          sortOptions={[
            { key: 'default', label: 'Urutan Asli' },
            { key: 'alphabetical', label: 'Nama A–Z' },
            { key: 'stock-desc', label: 'Stok Terbanyak' },
          ]}
          selectedSort={stokSort}
          onSelectSort={(s) => {
            setStokSort(s as 'default' | 'alphabetical' | 'stock-desc');
            setStokPage(1);
          }}
          onReset={() => {
            setStokCategory('Semua');
            setStokStatusFilter('SEMUA');
            setStokSort('default');
            setStockIntelBucket(null);
            setStokPage(1);
          }}
        />
      )}

      {mountedLazySheets.catatFilter && (
        <FilterBottomSheet
          open={showCatatFilterSheet}
          onOpenChange={setShowCatatFilterSheet}
          title="Filter Catat Belanja"
          categoryOptions={['Semua', ...PRODUCT_CATEGORIES]}
          selectedCategory={catatCategory}
          onSelectCategory={setCatatCategory}
          sortOptions={[
            { key: 'default', label: 'Urutan Katalog' },
            { key: 'alphabetical', label: 'Nama A–Z' },
          ]}
          selectedSort={catatSort}
          onSelectSort={(s) => setCatatSort(s as 'default' | 'alphabetical')}
          onReset={() => {
            setCatatCategory('Semua');
            setCatatSort('default');
          }}
        />
      )}

      {mountedLazySheets.riwayatFilter && (
        <FilterBottomSheet
          open={showRiwayatFilterSheet}
          onOpenChange={setShowRiwayatFilterSheet}
          title="Filter Riwayat Catatan"
          statusTitle="Jenis Transaksi"
          statusOptions={RIWAYAT_FILTER_ORDER.map((f) => ({
            key: f,
            label:
              f === 'semua'
                ? 'Semua'
                : f === 'belanja'
                ? 'Belanja'
                : f === 'cek stok'
                ? 'Cek Stok'
                : f === 'biaya'
                ? 'Biaya'
                : f === 'jasa'
                ? 'Jasa'
                : f === 'rusak'
                ? 'Rusak'
                : f === 'setoran'
                ? 'Setoran'
                : f === 'prive'
                ? 'Prive'
                : 'Koreksi',
          }))}
          selectedStatus={riwayatFilter}
          onSelectStatus={(k) => {
            setRiwayatFilter(k as typeof riwayatFilter);
            setRiwayatPageSize(20);
          }}
          sortOptions={[
            { key: 'terbaru', label: 'Terbaru' },
            { key: 'terlama', label: 'Terlama' },
            { key: 'nominal', label: 'Nominal Tertinggi' },
          ]}
          selectedSort={riwayatSort}
          onSelectSort={(s) => {
            setRiwayatSort(s as typeof riwayatSort);
            setRiwayatPageSize(20);
          }}
          onReset={() => {
            setRiwayatFilter('semua');
            setRiwayatSort('terbaru');
            setRiwayatPageSize(20);
          }}
        />
      )}

      {mountedLazySheets.timelineFilter && (
        <FilterBottomSheet
          open={showTimelineFilterSheet}
          onOpenChange={setShowTimelineFilterSheet}
          title="Filter Garis Waktu"
          statusTitle="Jenis Aktivitas"
          statusOptions={TIMELINE_FILTER_ORDER.map((f) => ({
            key: f,
            label:
              f === 'semua'
                ? 'Semua'
                : f === 'belanja'
                ? 'Belanja'
                : f === 'cek stok'
                ? 'Cek Stok'
                : f === 'biaya'
                ? 'Biaya'
                : f === 'jasa'
                ? 'Jasa'
                : 'Rusak',
          }))}
          selectedStatus={timelineFilter}
          onSelectStatus={(k) => setTimelineFilter(k as typeof timelineFilter)}
          zIndex={12040}
          onReset={() => setTimelineFilter('semua')}
        />
      )}

      {mountedLazySheets.pack && (
        <PackTypePickerSheet
          open={showPackPickerSheet}
          onOpenChange={setShowPackPickerSheet}
          selectedPackType={cardDraftPackType}
          productDefaultLabel={openedCardId ? extractPackUnitLabel(catalogList.find((p) => p.id === openedCardId)?.unit || '') : undefined}
          productDefaultUnitsPerPack={openedCardId ? catalogList.find((p) => p.id === openedCardId)?.packSize : undefined}
          onSelect={(packType, suggestedUnitsPerPack) => {
            setCardDraftPackType(packType);
            const isPcsType = packType.toLowerCase() === 'pcs';
            setCardDraftUnit(isPcsType ? 'pcs' : 'kemasan');
            setCardDraftUnitsPerPack(isPcsType ? 1 : suggestedUnitsPerPack);
          }}
        />
      )}
    </Suspense>
  );
}
