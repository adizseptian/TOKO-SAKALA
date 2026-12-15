import { lazy, Suspense } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Pencil,
  SlidersHorizontal,
  Trash2,
  Wallet,
} from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { CurrencyInput } from '@/components/micro/CurrencyInput';
import { HoldToConfirm } from '@/components/micro/HoldToConfirm';
import { BentoSheetSkeleton } from '@/components/ui/BentoSkeleton';
import {
  findClosedPeriodForDate,
  findTargetRecord,
  formatCorrectionFieldValue,
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  getCorrectionValueLabel,
} from '@/domain/correction-helpers';
import { findActiveCorrectionSourceEvent } from '@/domain/correction-source';
import { PRODUCT_CATEGORIES } from '@/storage/types';
import { toLocalDateKey, yesterdayLocalDateKey, parseLocalDateKey, localDateKeyToIso } from '@/utils/localDate';
import { prefersReducedMotion } from '@/utils/motion';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import {
  formatRupiahInput,
  handleRoleButtonKeyDown,
  parseRupiahInput,
  RIWAYAT_FILTER_ORDER,
  TIMELINE_FILTER_ORDER,
} from './appShared';
import { ProductModals } from './modals/ProductModals';
import type { AppModalsProps, CurrentPeriodData } from './modals/modalTypes';

export type { AppModalsProps, CurrentPeriodData };

const FilterBottomSheet = lazy(() =>
  import('@/components/FilterBottomSheet').then((m) => ({ default: m.FilterBottomSheet }))
);
const PackTypePickerSheet = lazy(() =>
  import('@/components/PackTypePickerSheet').then((m) => ({ default: m.PackTypePickerSheet }))
);

export function AppModals(props: AppModalsProps) {
  const {
    currentScreen,
    docPayload,
    catalogList,
    inactiveCatalogList,
    ledgerEvents,
    storeSummary,
    stockIntelligence,
    currentPeriodData,
    serverDataLoaded,
    syncStatus,
    showToast,
    navigateToScreen,
    showDateModal,
    setShowDateModal,
    selectedDateTab,
    setSelectedDateTab,
    setDepositDate,
    setDepositDateIso,
    customDateInput,
    setCustomDateInput,
    bentoPeekBucket,
    setBentoPeekBucket,
    setStockIntelBucket,
    setStokPage,
    setKatalogPage,
    showPurchaseDateModal,
    setShowPurchaseDateModal,
    purchaseDateTab,
    setPurchaseDateTab,
    purchaseDateKey,
    setPurchaseDateKey,
    customPurchaseDateInput,
    setCustomPurchaseDateInput,
    purchaseDateShortLabel,
    showAmountModal,
    setShowAmountModal,
    customAmountInput,
    setCustomAmountInput,
    expectedAmount,
    receivedAmount,
    setReceivedAmountInput,
    showDiscrepancyModal,
    setShowDiscrepancyModal,
    showCalculationWhyModal,
    setShowCalculationWhyModal,
    saveResultModal,
    setSaveResultModal,
    detailModal,
    setDetailModal,
    showItemsBreakdownModal,
    setShowItemsBreakdownModal,
    onInspectHistoryItem,
    openDirectCorrection,
    showWithdrawModal,
    setShowWithdrawModal,
    withdrawAmountStr,
    setWithdrawAmountStr,
    withdrawNote,
    setWithdrawNote,
    handleSaveWithdrawal,
    directCorrectionTarget,
    setDirectCorrectionTarget,
    directCorrectionValue,
    setDirectCorrectionValue,
    directCorrectionSecondaryValue,
    setDirectCorrectionSecondaryValue,
    directCorrectionReason,
    setDirectCorrectionReason,
    directCorrectionError,
    setDirectCorrectionError,
    handleSaveDirectCorrection,
    showRingkasanDatePicker,
    setShowRingkasanDatePicker,
    ringkasanAnchorDate,
    setRingkasanAnchorDate,
    showDeleteSampleModal,
    setShowDeleteSampleModal,
    handleConfirmDeleteSample,
    showCartSheet,
    setShowCartSheet,
    purchaseCart,
    cartSummary,
    cartTotalCost,
    handleOpenProductCard,
    requestRemoveCartItems,
    handleSaveAllCartPurchases,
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
    confirmActionSheet,
    setConfirmActionSheet,
    showDepositNoteInput,
    setShowDepositNoteInput,
    depositNote,
    setDepositNote,
    showTimelineSheet,
    setShowTimelineSheet,
    expandedDays,
    setExpandedDays,
  } = props;

  return (
    <>
      <ProductModals {...props} />
      {/* Sheet: Pilih Tanggal Setoran */}
      <ResponsiveSheet
        open={showDateModal}
        onOpenChange={setShowDateModal}
        title="Pilih Tanggal Setoran"
        description="Pilih tanggal laporan serah-terima uang fisik kasir."
        snapPoints={[0.62, 0.90]}
      >
        <div className="date-preset-grid">
          <button
            type="button"
            className={`date-preset-card ${selectedDateTab === 'HARI_INI' ? 'active' : ''}`}
            onClick={() => {
              setSelectedDateTab('HARI_INI');
              const today = new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(new Date());
              setDepositDate(today);
              setDepositDateIso(new Date().toISOString());
              setShowDateModal(false);
              showToast(`Tanggal diatur: ${today}`);
            }}
          >
            <div className="date-preset-title">
              <span>Hari ini</span>
              {selectedDateTab === 'HARI_INI' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())}
            </div>
          </button>

          <button
            type="button"
            className={`date-preset-card ${selectedDateTab === 'KEMARIN' ? 'active' : ''}`}
            onClick={() => {
              setSelectedDateTab('KEMARIN');
              const d = new Date();
              d.setDate(d.getDate() - 1);
              const yesterday = new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(d);
              setDepositDate(yesterday);
              setDepositDateIso(d.toISOString());
              setShowDateModal(false);
              showToast(`Tanggal diatur: ${yesterday}`);
            }}
          >
            <div className="date-preset-title">
              <span>Kemarin</span>
              {selectedDateTab === 'KEMARIN' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {(() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
              })()}
            </div>
          </button>
        </div>

        <div style={{ marginBottom: '16px', background: 'var(--surface-subtle)', padding: '10px 12px', borderRadius: '12px', border: '1px solid var(--line)' }}>
          <label htmlFor="custom-date" className="field-label" style={{ marginBottom: '6px', display: 'block', fontSize: '12px', fontWeight: 700 }}>
            Atau pilih tanggal kalender kustom:
          </label>
          <input
            id="custom-date"
            type="date"
            max={toLocalDateKey()}
            className="field-input"
            value={customDateInput}
            onChange={(e) => setCustomDateInput(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', minHeight: '46px' }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const parsed = customDateInput ? parseLocalDateKey(customDateInput) : null;
              const iso = customDateInput ? localDateKeyToIso(customDateInput) : null;
              if (parsed && iso) {
                const isToday = customDateInput === toLocalDateKey();
                setSelectedDateTab(isToday ? 'HARI_INI' : customDateInput === yesterdayLocalDateKey() ? 'KEMARIN' : 'PILIH_TANGGAL');
                const formatted = new Intl.DateTimeFormat('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }).format(parsed);
                setDepositDate(formatted);
                setDepositDateIso(iso);
              }
              setShowDateModal(false);
            }}
            style={{ minHeight: '44px', fontWeight: 600 }}
          >
            Terapkan
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowDateModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Bento Live Intelligence Quick-Peek Bottom Sheet (Hold on Bento Card) */}
      {(() => {
        const peekTitle =
          bentoPeekBucket === 'RESTOCKED'
            ? 'Baru Dibelanja / Restok'
            : bentoPeekBucket === 'LATEST_STOCK'
            ? 'Stok Terbaru Tersedia'
            : bentoPeekBucket === 'UNSOLD'
            ? 'Barang Tidak Terjual (0 Terjual)'
            : 'Terjual Paling Sedikit';

        const peekRows: Array<{ id: string; name: string; sub: string; right: string }> =
          bentoPeekBucket === 'RESTOCKED'
            ? stockIntelligence.recentRestocked.map((r) => ({
                id: r.productId,
                name: r.name,
                sub: `${r.category} · Stok kini ${r.currentAvailableUnits} pcs`,
                right: `+${new Intl.NumberFormat('id-ID').format(r.unitsAdded)} pcs`,
              }))
            : bentoPeekBucket === 'LATEST_STOCK'
            ? stockIntelligence.latestStock.map((i) => ({
                id: i.productId,
                name: i.name,
                sub: `${i.category} · Jual Rp ${new Intl.NumberFormat('id-ID').format(i.sellingPricePerUnit)}/pcs`,
                right: `${new Intl.NumberFormat('id-ID').format(i.availableUnits)} pcs`,
              }))
            : bentoPeekBucket === 'UNSOLD'
            ? stockIntelligence.unsoldItems.map((i) => ({
                id: i.productId,
                name: i.name,
                sub: `${i.category} · 0 terjual`,
                right: `${new Intl.NumberFormat('id-ID').format(i.availableUnits)} pcs`,
              }))
            : bentoPeekBucket === 'LEAST_SOLD'
            ? stockIntelligence.leastSoldItems.map((i) => ({
                id: i.productId,
                name: i.name,
                sub: `${i.category} · Sisa ${new Intl.NumberFormat('id-ID').format(i.availableUnits)} pcs`,
                right: `${new Intl.NumberFormat('id-ID').format(i.unitsSold)} terjual`,
              }))
            : [];

        return (
          <ResponsiveSheet
            open={Boolean(bentoPeekBucket)}
            onOpenChange={(open) => {
              if (!open) setBentoPeekBucket(null);
            }}
            title={peekTitle}
            description={`Intip cepat ${peekRows.length} barang tanpa mengubah filter layar utama.`}
            footer={
              bentoPeekBucket ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => setBentoPeekBucket(null)}
                    style={{ minHeight: '44px' }}
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setStockIntelBucket(bentoPeekBucket);
                      setStokPage(1);
                      setKatalogPage(1);
                      setBentoPeekBucket(null);
                    }}
                    style={{ minHeight: '44px' }}
                  >
                    Filter di Layar
                  </button>
                </div>
              ) : undefined
            }
          >
            <div className="bento-peek-list">
              {peekRows.length === 0 ? (
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)', padding: '12px 0' }}>
                  Belum ada barang dalam kategori ini pada waktu terpilih.
                </p>
              ) : (
                peekRows.map((row) => (
                  <div key={row.id} className="bento-peek-row">
                    <div className="bento-peek-meta">
                      <span className="bento-peek-name">{row.name}</span>
                      <span className="bento-peek-sub">{row.sub}</span>
                    </div>
                    <strong className="tabular-nums" style={{ fontSize: '12.5px', flexShrink: 0 }}>
                      {row.right}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </ResponsiveSheet>
        );
      })()}



      {/* Sheet: Pilih Tanggal Nota Belanja */}
      <ResponsiveSheet
        open={showPurchaseDateModal}
        onOpenChange={setShowPurchaseDateModal}
        title="Pilih Tanggal Belanja"
        description="Pilih tanggal nota belanja agar masuk ke siklus dan hari yang tepat."
        snapPoints={[0.62, 0.90]}
      >
        <div className="date-preset-grid">
          <button
            type="button"
            className={`date-preset-card ${purchaseDateTab === 'HARI_INI' ? 'active' : ''}`}
            onClick={() => {
              const key = toLocalDateKey();
              setPurchaseDateTab('HARI_INI');
              setPurchaseDateKey(key);
              setShowPurchaseDateModal(false);
              showToast('Tanggal nota diatur: Hari ini');
            }}
          >
            <div className="date-preset-title">
              <span>Hari ini</span>
              {purchaseDateTab === 'HARI_INI' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())}
            </div>
          </button>

          <button
            type="button"
            className={`date-preset-card ${purchaseDateTab === 'KEMARIN' ? 'active' : ''}`}
            onClick={() => {
              const key = yesterdayLocalDateKey();
              setPurchaseDateTab('KEMARIN');
              setPurchaseDateKey(key);
              setShowPurchaseDateModal(false);
              showToast('Tanggal nota diatur: Kemarin');
            }}
          >
            <div className="date-preset-title">
              <span>Kemarin</span>
              {purchaseDateTab === 'KEMARIN' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {(() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
              })()}
            </div>
          </button>
        </div>

        <div style={{ marginBottom: '16px', background: 'var(--surface-subtle)', padding: '10px 12px', borderRadius: '12px', border: '1px solid var(--line)' }}>
          <label htmlFor="custom-purchase-date" className="field-label" style={{ marginBottom: '6px', display: 'block', fontSize: '12px', fontWeight: 600 }}>
            Atau pilih tanggal kalender kustom:
          </label>
          <input
            id="custom-purchase-date"
            type="date"
            max={toLocalDateKey()}
            className="field-input"
            value={customPurchaseDateInput}
            onChange={(e) => setCustomPurchaseDateInput(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', minHeight: '46px' }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const parsed = customPurchaseDateInput ? parseLocalDateKey(customPurchaseDateInput) : null;
              if (parsed) {
                const todayKey = toLocalDateKey();
                const yestKey = yesterdayLocalDateKey();
                setPurchaseDateTab(
                  customPurchaseDateInput === todayKey
                    ? 'HARI_INI'
                    : customPurchaseDateInput === yestKey
                      ? 'KEMARIN'
                      : 'PILIH_TANGGAL'
                );
                setPurchaseDateKey(customPurchaseDateInput);
              }
              setShowPurchaseDateModal(false);
            }}
            style={{ minHeight: '44px', fontWeight: 600 }}
          >
            Terapkan
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowPurchaseDateModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Sheet: Ubah Nominal Diterima */}
      <ResponsiveSheet
        open={showAmountModal}
        onOpenChange={setShowAmountModal}
        title="Ubah Uang Diterima"
        snapPoints={[0.58, 0.88]}
      >
        <div style={{ marginBottom: '14px' }}>
          <label htmlFor="custom-amount" className="field-label" style={{ marginBottom: '4px', display: 'block' }}>
            Nominal Uang Fisik dari Mitra (Rp)
          </label>
          <input
            id="custom-amount"
            type="number"
            min="0"
            step="1000"
            className="field-input tabular-nums"
            value={customAmountInput}
            onChange={(e) => setCustomAmountInput(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', fontSize: '16px', fontWeight: 700 }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginBottom: '16px' }}>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setCustomAmountInput(String((Number(customAmountInput) || 0) + 10000))}
            style={{ minHeight: '44px', fontSize: '12px', padding: '4px 6px' }}
          >
            +10.000
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setCustomAmountInput(String((Number(customAmountInput) || 0) + 50000))}
            style={{ minHeight: '44px', fontSize: '12px', padding: '4px 6px' }}
          >
            +50.000
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setCustomAmountInput(String(expectedAmount))}
            style={{ minHeight: '44px', fontSize: '12px', padding: '4px 6px' }}
          >
            Setel Pas
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const val = Number(customAmountInput);
              if (!isNaN(val) && val >= 0) {
                setReceivedAmountInput(val);
                showToast(`Uang diterima diubah menjadi Rp ${new Intl.NumberFormat('id-ID').format(val)}`);
              }
              setShowAmountModal(false);
            }}
            style={{ minHeight: '44px' }}
          >
            Simpan Nominal
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowAmountModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Sheet: Penjelasan Selisih Setoran */}
      <ResponsiveSheet
        open={showDiscrepancyModal}
        onOpenChange={setShowDiscrepancyModal}
        title="Penjelasan Selisih Setoran"
        snapPoints={[0.58, 0.88]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
          <div className="summary-box-row">
            <span>Uang Seharusnya Diserahkan:</span>
            <strong className="tabular-nums">Rp {new Intl.NumberFormat('id-ID').format(expectedAmount)}</strong>
          </div>
          <div className="summary-box-row">
            <span>Uang Fisik yang Diterima:</span>
            <strong className="tabular-nums">Rp {new Intl.NumberFormat('id-ID').format(receivedAmount)}</strong>
          </div>
          <div className="summary-box-row" style={{ paddingTop: '8px', borderTop: '1px dashed var(--line)' }}>
            <span style={{ fontWeight: 600 }}>Status Selisih:</span>
            <strong className="tabular-nums" style={{ color: receivedAmount < expectedAmount ? 'var(--red)' : receivedAmount > expectedAmount ? 'var(--blue)' : 'var(--green)', fontSize: '14px' }}>
              {receivedAmount < expectedAmount
                ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - receivedAmount)}`
                : receivedAmount > expectedAmount
                ? `Lebih Rp ${new Intl.NumberFormat('id-ID').format(receivedAmount - expectedAmount)}`
                : 'Rp 0 (Pas)'}
            </strong>
          </div>
        </div>

        <div style={{ padding: '10px 12px', background: 'var(--amber-pale)', borderRadius: '10px', border: '1px solid rgba(180, 83, 9, 0.35)', fontSize: '12px', color: 'var(--ink)', marginBottom: '16px' }}>
          <strong>Langkah Pemeriksaan Pemilik:</strong>
          <p style={{ marginTop: '4px' }}>
            Jika ada selisih kurang, tanyakan kepada mitra apakah terdapat nota belanja darurat, uang kembalian pelanggan di laci kasir, atau transaksi piutang. Catat alasan tersebut di kolom <em>Keterangan</em> sebelum menekan Simpan.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowDiscrepancyModal(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Mengerti & Kembali
        </button>
      </ResponsiveSheet>



      {/* Sheet: Rincian Hitungan Kas Toko & Setoran */}
      <ResponsiveSheet
        open={showCalculationWhyModal}
        onOpenChange={setShowCalculationWhyModal}
        title="Rincian Hitungan Kas Toko"
        description="Perhitungan transparan kas yang seharusnya ada di laci kasir dan siap disetorkan mitra."
        snapPoints={[0.65, 0.92]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
          <div className="summary-box-row">
            <span>1. Potensi jual total stok:</span>
            <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
              +Rp {new Intl.NumberFormat('id-ID').format(storeSummary.totalStockRetailPotential)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>2. Pemasukan tambahan:</span>
            <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
              +Rp {new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>3. Biaya operasional:</span>
            <strong className="tabular-nums" style={{ color: 'var(--red)' }}>
              -Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesOperational)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>4. Diskon manual:</span>
            <strong className="tabular-nums" style={{ color: 'var(--red)' }}>
              -Rp {new Intl.NumberFormat('id-ID').format(storeSummary.discountTotal.max)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>5. Barang rusak:</span>
            <strong className="tabular-nums" style={{ color: 'var(--red)' }}>
              -Rp {new Intl.NumberFormat('id-ID').format(storeSummary.damageLossRetailTotal)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>6. Sisa barang:</span>
            <strong className="tabular-nums" style={{ color: 'var(--red)' }}>
              -Rp {new Intl.NumberFormat('id-ID').format(storeSummary.sisaBarangRetail)}
            </strong>
          </div>
          <div className="summary-box-row" style={{ paddingTop: '8px', borderTop: '1px solid var(--border-hairline)' }}>
            <span style={{ fontWeight: 700 }}>Omzet Bersih Periode:</span>
            <strong className="tabular-nums" style={{ fontSize: '15px', color: storeSummary.omzetBersih.min < 0 ? 'var(--red)' : 'var(--blue)' }}>
              = {storeSummary.omzetBersih.min < 0 ? '−' : ''}Rp {new Intl.NumberFormat('id-ID').format(Math.abs(storeSummary.omzetBersih.min))}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>7. Setoran mitra tercatat:</span>
            <strong className="tabular-nums" style={{ color: 'var(--red)' }}>
              -Rp {new Intl.NumberFormat('id-ID').format(storeSummary.totalDeposits)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span style={{ fontWeight: 700 }}>Saldo Akhir Toko (Omzet − Setoran):</span>
            <strong className="tabular-nums" style={{ fontSize: '15px', color: storeSummary.saldoAkhirToko < 0 ? 'var(--red)' : 'var(--green)' }}>
              = {storeSummary.saldoAkhirToko < 0 ? '−' : ''}Rp {new Intl.NumberFormat('id-ID').format(Math.abs(storeSummary.saldoAkhirToko))}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>Uang Kas Siap Setor Saat Ini:</span>
            <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
              Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expectedDeposit)}
            </strong>
          </div>
        </div>

        <div style={{ padding: '10px 12px', background: 'var(--paper)', borderRadius: '10px', border: '1px solid var(--border-hairline)', fontSize: '12px', color: 'var(--ink)', marginBottom: '16px' }}>
          <strong>Prinsip:</strong>
          <p style={{ marginTop: '2px', color: 'var(--muted)' }}>
            Jika mitra menyerahkan nominal yang berbeda dengan angka di atas, selisihnya akan dicatat secara jujur sebagai Kurang atau Lebih tanpa mengubah catatan penjualan riil.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowCalculationWhyModal(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Tutup Rincian
        </button>
      </ResponsiveSheet>

      {/* Sheet: Hasil transaksi disimpan */}
      <ResponsiveSheet
        open={Boolean(saveResultModal?.isOpen)}
        onOpenChange={(open) => {
          if (!open) setSaveResultModal(null);
        }}
        title={saveResultModal?.title || 'Hasil Disimpan'}
        description={saveResultModal?.notes}
        snapPoints={[0.60, 0.90]}
      >
        {saveResultModal && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {saveResultModal.itemsChecked !== undefined && (
                <div className="summary-box-row">
                  <span>Barang diperiksa:</span>
                  <strong className="tabular-nums">{saveResultModal.itemsChecked} item</strong>
                </div>
              )}
              {saveResultModal.unitsSold !== undefined && (
                <div className="summary-box-row">
                  <span>Total terjual:</span>
                  <strong className="tabular-nums" style={{ color: 'var(--green)' }}>{saveResultModal.unitsSold} pcs</strong>
                </div>
              )}
              {saveResultModal.salesRevenue !== undefined && (
                <div className="summary-box-row">
                  <span>Nilai penjualan terhitung:</span>
                  <strong className="tabular-nums">Rp {new Intl.NumberFormat('id-ID').format(saveResultModal.salesRevenue)}</strong>
                </div>
              )}
              {saveResultModal.cogsKnown !== undefined && saveResultModal.cogsKnown > 0 && (
                <div className="summary-box-row">
                  <span>Modal barang terjual:</span>
                  <strong className="tabular-nums" style={{ color: 'var(--muted)' }}>Rp {new Intl.NumberFormat('id-ID').format(saveResultModal.cogsKnown)}</strong>
                </div>
              )}
              {saveResultModal.grossProfit !== undefined && saveResultModal.grossProfit !== null && saveResultModal.grossProfit > 0 && (
                <div className="summary-box-row" style={{ paddingTop: '6px', borderTop: '1px dashed var(--line)' }}>
                  <span style={{ fontWeight: 600 }}>Estimasi laba kotor:</span>
                  <strong className="tabular-nums" style={{ color: 'var(--green)', fontSize: '14px' }}>
                    +Rp {new Intl.NumberFormat('id-ID').format(saveResultModal.grossProfit)}
                  </strong>
                </div>
              )}
              {saveResultModal.certainty && (
                <div className="summary-box-row">
                  <span>Tingkat kepastian:</span>
                  <span
                    className={saveResultModal.certainty === 'PASTI' ? 'tag-chip-stok' : 'tag-chip-contoh'}
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '8px',
                    }}
                  >
                    {saveResultModal.certainty === 'PASTI' ? '✓ Pasti' : 'Perlu Diperiksa'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSaveResultModal(null)}
              style={{ minHeight: '44px', width: '100%' }}
            >
              Selesai
            </button>
          </>
        )}
      </ResponsiveSheet>

      {/* Sheet: Rincian Angka Keuangan */}
      <ResponsiveSheet
        open={Boolean(detailModal)}
        onOpenChange={(open) => {
          if (!open) setDetailModal(null);
        }}
        title={detailModal?.title || 'Rincian Angka'}
        snapPoints={[0.68, 0.94]}
      >
        {detailModal && (
          <>
            <div style={{ padding: '10px 12px', background: 'var(--surface-subtle)', borderRadius: '10px', border: '1px solid var(--border-hairline)', marginBottom: '12px', fontSize: '12px', color: 'var(--muted)' }}>
              <strong style={{ color: 'var(--ink)' }}>Rumus: </strong>
              <span>{detailModal.formula}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
              {detailModal.rows.map((row, idx) => (
                <div
                  key={idx}
                  className="summary-box-row"
                  style={{
                    paddingTop: row.isHighlight ? '8px' : '4px',
                    borderTop: row.isHighlight ? '1px solid var(--border-hairline)' : 'none',
                    fontWeight: row.isHighlight ? 700 : 500,
                  }}
                >
                  <span>{row.label}</span>
                  <strong style={{ color: row.isNegative ? 'var(--red)' : row.isHighlight ? 'var(--ink)' : undefined }}>
                    {row.value}
                  </strong>
                </div>
              ))}
            </div>

            {detailModal.note && (
              <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
                {detailModal.note}
              </p>
            )}

            {detailModal.showItemsLink && detailModal.itemsBreakdown && detailModal.itemsBreakdown.length > 0 && (
              <button
                type="button"
                className="btn btn-paper"
                style={{ width: '100%', minHeight: '44px', fontSize: '12px', marginBottom: '10px' }}
                onClick={() => {
                  setShowItemsBreakdownModal(detailModal.itemsBreakdown || []);
                }}
              >
                Lihat rincian barang ({detailModal.itemsBreakdown.length} item) →
              </button>
            )}

            {detailModal.correctionTarget && (
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => openDirectCorrection(detailModal.correctionTarget!)}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ width: '100%', minHeight: '44px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Pencil size={15} />
                <span>Koreksi Nilai Catatan</span>
              </button>
            )}

            {detailModal.cancelEntryAction && (
              <button
                type="button"
                className="btn btn-paper katalog-danger-remove-btn"
                onClick={() => detailModal.cancelEntryAction?.onTrigger()}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ width: '100%', minHeight: '44px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Trash2 size={15} />
                <span>{detailModal.cancelEntryAction.label}</span>
              </button>
            )}

            {detailModal.actionLink && (
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => detailModal.actionLink?.onTrigger()}
                style={{ width: '100%', minHeight: '44px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 700 }}
              >
                <span>{detailModal.actionLink.label}</span>
                <ArrowRight size={15} />
              </button>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setDetailModal(null)}
              style={{ minHeight: '44px', width: '100%' }}
            >
              Tutup
            </button>
          </>
        )}
      </ResponsiveSheet>

      {/* Sheet: Rincian Penjualan per Barang */}
      <ResponsiveSheet
        open={Boolean(showItemsBreakdownModal)}
        onOpenChange={(open) => {
          if (!open) setShowItemsBreakdownModal(null);
        }}
        title="Rincian Penjualan Barang"
        zIndex={12040}
        snapPoints={[0.70, 0.94]}
      >
        {showItemsBreakdownModal && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {showItemsBreakdownModal.map((item, idx) => (
                <div
                  key={idx}
                  className="summary-box-row"
                  style={{
                    alignItems: 'center',
                    gap: '10px',
                    minHeight: '44px',
                    padding: '6px 0',
                    borderBottom: idx < showItemsBreakdownModal.length - 1 ? '1px solid var(--border-hairline)' : 'none',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '12.5px' }}>{item.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{item.calculation}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <strong style={{ fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>{item.total}</strong>
                    {onInspectHistoryItem && (
                      <button
                        type="button"
                        className="btn btn-paper"
                        aria-label={`Lihat riwayat ${item.name}`}
                        onClick={() => onInspectHistoryItem(item.name)}
                        style={{
                          minHeight: '44px',
                          padding: '0 10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Riwayat
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowItemsBreakdownModal(null)}
              style={{ minHeight: '44px', width: '100%' }}
            >
              Kembali
            </button>
          </>
        )}
      </ResponsiveSheet>



      {/* Sheet: Catat Ambil Uang Pribadi */}
      <ResponsiveSheet
        open={showWithdrawModal}
        onOpenChange={setShowWithdrawModal}
        title="Ambil Uang Toko (Pribadi)"
        snapPoints={[0.84, 0.96]}
      >
        <div className="prive-intro-banner">
          <div className="prive-intro-title">
            <Wallet size={15} color="var(--amber)" />
            <span>Pengambilan Pribadi (Prive)</span>
          </div>
          <p className="prive-intro-desc">
            Dicatat terpisah dari modal dan operasional toko agar laba harian tetap akurat.
          </p>
        </div>

        <div style={{ marginBottom: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
          Pilih / Tambah Nominal Cepat
        </div>
        <div className="quick-amount-grid">
          {[50000, 100000, 200000, 500000].map(amt => (
            <button
              key={amt}
              type="button"
              className="quick-amount-chip"
              onClick={() => {
                const curr = parseRupiahInput(withdrawAmountStr) || 0;
                const nextVal = curr + amt;
                setWithdrawAmountStr(formatRupiahInput(String(nextVal)));
              }}
            >
              +{amt >= 1000000 ? `${amt / 1000000}jt` : `${amt / 1000}rb`}
            </button>
          ))}
        </div>

        <div className="field-group" style={{ marginBottom: '14px' }}>
          <label className="field-label" htmlFor="with-amount" style={{ fontSize: '12px', fontWeight: 700 }}>
            Nominal Ambil Uang (Rp)
          </label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <CurrencyInput
              id="with-amount"
              value={withdrawAmountStr.replace(/\D/g, '')}
              placeholder="Rp 0"
              className="field-input tabular-nums"
              onValueChange={(raw) => setWithdrawAmountStr(raw ? formatRupiahInput(raw) : '')}
              onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
            />
            {withdrawAmountStr && (
              <button
                type="button"
                aria-label="Hapus nominal"
                onClick={() => setWithdrawAmountStr('')}
                style={{ position: 'absolute', right: '2px', width: '44px', height: '44px', borderRadius: '10px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center', fontSize: '14px', fontWeight: 700, color: 'var(--muted)' }}
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div style={{ marginBottom: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
          Keperluan Cepat
        </div>
        <div className="quick-chips-row" style={{ marginBottom: '10px' }}>
          {['Rumah Tangga', 'Gaji Pemilik', 'Keperluan Darurat', 'Belanja Pribadi'].map(reason => (
            <button
              key={reason}
              type="button"
              className={`quick-chip-btn ${withdrawNote === reason ? 'active' : ''}`}
              aria-pressed={withdrawNote === reason}
              onClick={() => setWithdrawNote(reason)}
            >
              {reason}
            </button>
          ))}
        </div>

        <div className="field-group" style={{ marginBottom: '18px' }}>
          <label className="field-label" htmlFor="with-note" style={{ fontSize: '12px', fontWeight: 700 }}>
            Catatan / Keterangan Tambahan
          </label>
          <input
            id="with-note"
            type="text"
            className="field-input"
            placeholder="Contoh: Belanja dapur bulanan"
            value={withdrawNote}
            onChange={(e) => setWithdrawNote(e.target.value)}
            onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
            style={{ borderRadius: '12px' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSaveWithdrawal}
            disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
            style={{ minHeight: '48px', width: '100%', fontSize: '13.5px', fontWeight: 600, borderRadius: '14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
            <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Pengambilan Uang'}</span>
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowWithdrawModal(false)}
            style={{ minHeight: '44px', fontSize: '12.5px', borderRadius: '12px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Sheet: Koreksi Nilai Catatan Langsung dari Riwayat */}
      {(() => {
        const record = directCorrectionTarget
          ? findTargetRecord(docPayload, directCorrectionTarget.type, directCorrectionTarget.targetId)
          : undefined;
        const isPurchase = directCorrectionTarget?.type === 'PURCHASE';
        const fieldName = directCorrectionTarget
          ? getCorrectionFieldName(directCorrectionTarget.type, isPurchase ? 'packs' : 'totalCost')
          : 'amount';
        const currentValue = record?.[fieldName];
        const purchaseUnitsPerPack = Math.max(1, Number(record?.unitsPerPack || 1));
        const purchaseTotalCost = record?.totalCost;
        const parsedPacksPreview = isPurchase ? Math.max(0, Number(directCorrectionValue) || 0) : 0;
        const parsedTotalCostPreview = isPurchase ? Math.max(0, Number(directCorrectionSecondaryValue) || 0) : 0;
        const previewTotalPcs = parsedPacksPreview * purchaseUnitsPerPack;
        const previewUnitCost = previewTotalPcs > 0 && parsedTotalCostPreview > 0
          ? Math.round(parsedTotalCostPreview / previewTotalPcs)
          : null;
        const sourceEvent = directCorrectionTarget
          ? findActiveCorrectionSourceEvent(ledgerEvents, directCorrectionTarget.type, directCorrectionTarget.targetId)
          : undefined;
        const occurredAtIso = typeof record?.occurredAt === 'string' ? record.occurredAt : '';
        const closedPeriod = occurredAtIso ? findClosedPeriodForDate(docPayload.closedPeriods, occurredAtIso) : null;

        return (
          <ResponsiveSheet
            open={Boolean(directCorrectionTarget)}
            onOpenChange={(open) => {
              if (!open) setDirectCorrectionTarget(null);
            }}
            title={directCorrectionTarget ? `Koreksi ${getCorrectionTypeLabel(directCorrectionTarget.type)}` : 'Koreksi Catatan'}
            zIndex={12040}
            snapPoints={[0.84, 0.96]}
          >
            {directCorrectionTarget && (
              <>
                <div style={{ padding: '10px 12px', background: 'var(--surface-subtle)', border: '1px solid var(--line)', borderRadius: '10px', marginBottom: '12px', display: 'grid', gap: '6px', fontSize: '12px' }}>
                  <div className="summary-box-row">
                    <span>Catatan:</span>
                    <strong>{directCorrectionTarget.title}</strong>
                  </div>
                  <div className="summary-box-row">
                    <span>Nilai saat ini:</span>
                    <strong className="tabular-nums">
                      {isPurchase
                        ? `${formatCorrectionFieldValue('PURCHASE', currentValue, 'packs', purchaseUnitsPerPack)} · ${formatCorrectionFieldValue('PURCHASE', purchaseTotalCost)}`
                        : formatCorrectionFieldValue(directCorrectionTarget.type, currentValue)}
                    </strong>
                  </div>
                  <div className="summary-box-row">
                    <span>Periode:</span>
                    <strong>
                      {closedPeriod
                        ? `${new Date(closedPeriod.periodStart).toLocaleDateString('id-ID')} - ${new Date(closedPeriod.periodEnd).toLocaleDateString('id-ID')} (Tertutup)`
                        : 'Periode Berjalan'}
                    </strong>
                  </div>
                  <div className="summary-box-row">
                    <span>Tautan asal:</span>
                    <strong>{sourceEvent ? `Catatan sumber #${sourceEvent.seq}` : 'Referensi sumber belum tersedia'}</strong>
                  </div>
                </div>

                <form onSubmit={handleSaveDirectCorrection} style={{ display: 'grid', gap: '12px' }}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="dc-val">
                      {isPurchase
                        ? purchaseUnitsPerPack > 1
                          ? `Jumlah kemasan baru (@${purchaseUnitsPerPack} pcs)`
                          : 'Jumlah barang baru (pcs)'
                        : getCorrectionValueLabel(directCorrectionTarget.type)}
                    </label>
                    <input
                      id="dc-val"
                      type="number"
                      min={directCorrectionTarget.type === 'STOCK_COUNT' || directCorrectionTarget.type === 'DEPOSIT' ? '0' : '1'}
                      step="1"
                      inputMode="numeric"
                      className="field-input tabular-nums"
                      value={directCorrectionValue}
                      onChange={(e) => {
                        setDirectCorrectionValue(e.target.value);
                        setDirectCorrectionError(null);
                      }}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                      required
                    />
                    {isPurchase && previewTotalPcs > 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                        Total masuk stok: <strong className="tabular-nums">{new Intl.NumberFormat('id-ID').format(previewTotalPcs)} pcs</strong>
                        {previewUnitCost !== null ? ` · Modal ~Rp ${new Intl.NumberFormat('id-ID').format(previewUnitCost)}/pcs` : ''}
                      </div>
                    )}
                  </div>

                  {isPurchase && (
                    <div className="field-group">
                      <label className="field-label" htmlFor="dc-sec-val">
                        Total nota belanja baru (Rp)
                      </label>
                      <input
                        id="dc-sec-val"
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        className="field-input tabular-nums"
                        value={directCorrectionSecondaryValue}
                        onChange={(e) => {
                          setDirectCorrectionSecondaryValue(e.target.value);
                          setDirectCorrectionError(null);
                        }}
                        onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                        required
                      />
                    </div>
                  )}

                  <div>
                    <span className="field-label" style={{ display: 'block', marginBottom: '6px' }}>Alasan Cepat</span>
                    <div className="quick-chips-row">
                      {['Salah ketik angka', 'Sesuaikan nota fisik', 'Ubah jumlah barang'].map((quickReason) => (
                        <button
                          key={quickReason}
                          type="button"
                          className={`quick-chip-btn ${directCorrectionReason === quickReason ? 'active' : ''}`}
                          aria-pressed={directCorrectionReason === quickReason}
                          onClick={() => {
                            setDirectCorrectionReason(quickReason);
                            setDirectCorrectionError(null);
                          }}
                        >
                          {quickReason}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="dc-reason">Alasan perubahan</label>
                    <textarea
                      id="dc-reason"
                      rows={2}
                      className="field-input"
                      placeholder="Tulis alasan singkat perubahan..."
                      value={directCorrectionReason}
                      onChange={(e) => {
                        setDirectCorrectionReason(e.target.value);
                        setDirectCorrectionError(null);
                      }}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                      required
                      style={{ height: 'auto', paddingTop: '8px', paddingBottom: '8px' }}
                    />
                  </div>

                  {(directCorrectionError || !sourceEvent) && (
                    <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--red-pale)', color: 'var(--red)', border: '1px solid var(--red)', fontSize: '12px', fontWeight: 700 }}>
                      {directCorrectionError || 'Referensi catatan sumber belum ditemukan. Muat ulang data toko terlebih dahulu.'}
                    </div>
                  )}

                  <div style={{ display: 'grid', gap: '8px' }}>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || !sourceEvent}
                      style={{ minHeight: '44px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    >
                      <InteractiveSaveIcon size={16} active={syncStatus.isSyncing} />
                      <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Koreksi'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => setDirectCorrectionTarget(null)}
                      style={{ minHeight: '44px', width: '100%' }}
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </>
            )}
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Pilih Tanggal Acuan Ringkasan */}
      <ResponsiveSheet
        open={showRingkasanDatePicker}
        onOpenChange={setShowRingkasanDatePicker}
        title="Pilih Tanggal Acuan"
        snapPoints={[0.56, 0.86]}
      >
        <div className="field-group" style={{ marginBottom: '14px' }}>
          <label className="field-label" htmlFor="ringkasan-date-input">Tanggal Acuan</label>
          <input
            id="ringkasan-date-input"
            type="date"
            max={toLocalDateKey()}
            className="field-input"
            value={ringkasanAnchorDate}
            onChange={(e) => {
              if (e.target.value) setRingkasanAnchorDate(e.target.value);
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
          <button
            type="button"
            className="filter-chip"
            onClick={() => setRingkasanAnchorDate(toLocalDateKey())}
            style={{ fontSize: '12px', padding: '6px 12px', minHeight: '44px' }}
          >
            Hari Ini
          </button>
          <button
            type="button"
            className="filter-chip"
            onClick={() => setRingkasanAnchorDate(yesterdayLocalDateKey())}
            style={{ fontSize: '12px', padding: '6px 12px', minHeight: '44px' }}
          >
            Kemarin
          </button>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowRingkasanDatePicker(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Terapkan
        </button>
      </ResponsiveSheet>

      {/* Sheet: Konfirmasi Hapus Semua Data Contoh */}
      <ResponsiveSheet
        open={showDeleteSampleModal}
        onOpenChange={setShowDeleteSampleModal}
        title="Hapus Semua Data Contoh?"
        description="Tindakan ini hanya akan menghapus rekaman data contoh. Seluruh data asli toko Anda tetap aman dan tidak akan terhapus."
        snapPoints={[0.50, 0.80]}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowDeleteSampleModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirmDeleteSample}
            disabled={syncStatus.isSyncing}
            style={{ minHeight: '44px', background: 'var(--red)', borderColor: 'var(--red)', color: '#ffffff' }}
          >
            {syncStatus.isSyncing ? 'Menghapus...' : 'Ya, Hapus Contoh'}
          </button>
        </div>
      </ResponsiveSheet>

      {/* Cart Bottom Sheet Modal (Vaul ResponsiveSheet with Swipe-to-Delete + Confirmation) */}
      <ResponsiveSheet
        open={showCartSheet}
        onOpenChange={setShowCartSheet}
        title={`Keranjang Belanja (${purchaseCart.length})`}
        description="Periksa kembali item, kemasan, dan total nota sebelum disimpan ke stok."
        footer={
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ color: 'var(--muted)', fontSize: '12px', fontWeight: 700 }}>Tanggal nota belanja</span>
              <button
                type="button"
                onClick={() => {
                  setShowCartSheet(false);
                  setCustomPurchaseDateInput(purchaseDateKey || toLocalDateKey());
                  setShowPurchaseDateModal(true);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '4px',
                  minHeight: '44px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                <Calendar size={13} color="var(--blue)" />
                <span>{purchaseDateShortLabel}</span>
                <span style={{ color: 'var(--blue)', fontWeight: 600 }}>· Ubah</span>
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600 }}>Total nota ({cartSummary.totalUnits} pcs)</span>
              <span style={{ fontSize: '15.5px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                Rp{new Intl.NumberFormat('id-ID').format(cartTotalCost)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: 'var(--muted)', fontWeight: 500 }}>Jika terjual semua</span>
              <strong style={{ color: 'var(--green)', fontWeight: 700 }}>
                Rp{new Intl.NumberFormat('id-ID').format(cartSummary.totalRetailValue)} ({cartSummary.estimatedGrossMargin >= 0 ? '+' : ''}Rp{new Intl.NumberFormat('id-ID').format(cartSummary.estimatedGrossMargin)})
              </strong>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {purchaseCart.length > 1 && (
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => {
                    setShowCartSheet(false);
                    requestRemoveCartItems(purchaseCart.map((c) => c.productId));
                  }}
                  style={{ height: '48px', padding: '0 14px', fontSize: '13px', fontWeight: 600, color: 'var(--red)', borderColor: 'var(--red)', flexShrink: 0 }}
                >
                  Hapus Semua
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveAllCartPurchases}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ flex: 1, height: '48px', fontSize: '14px', fontWeight: 600, background: 'var(--cta-accent)', color: 'var(--cta-fg)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                <span>Simpan semua</span>
              </button>
            </div>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {purchaseCart.map((c) => {
            const prod = catalogList.find((p) => p.id === c.productId);
            const packUnit = c.packTypeLabel || (prod ? extractPackUnitLabel(prod.unit) : 'kemasan');
            const totalUnits = c.unit === 'pcs' ? c.qty : c.qty * (c.unitsPerPack ?? prod?.packSize ?? 1);
            const itemRetail = totalUnits * (prod?.sellingPricePerUnit ?? 0);
            return (
              <SwipeableItemCard
                key={c.productId}
                onQuickEdit={() => {
                  setShowCartSheet(false);
                  if (prod) handleOpenProductCard(prod);
                }}
                onQuickDelete={() => requestRemoveCartItems([c.productId], prod?.name)}
                deleteLabel="Hapus"
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0, marginRight: '8px' }}>
                    <strong style={{ fontSize: '13px', display: 'block' }}>{prod?.name || c.productId}</strong>
                    <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      ×{c.qty} {c.unit === 'pcs' ? 'Pcs' : packUnit} (+{totalUnits} pcs) · {c.sourceMoney === 'SETORAN' ? 'Uang toko' : 'Uang pribadi'}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '3px', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                      <strong style={{ color: 'var(--ink)' }}>Nota Rp{new Intl.NumberFormat('id-ID').format(c.totalCost)}</strong>
                      <span style={{ color: 'var(--green)', fontWeight: 700 }}>Jual Rp{new Intl.NumberFormat('id-ID').format(itemRetail)}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => {
                        setShowCartSheet(false);
                        if (prod) handleOpenProductCard(prod);
                      }}
                      style={{ minHeight: '44px', padding: '4px 10px', fontSize: '12px', fontWeight: 600 }}
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => requestRemoveCartItems([c.productId], prod?.name)}
                      aria-label={`Hapus ${prod?.name || c.productId} dari keranjang`}
                      style={{ minHeight: '44px', padding: '4px 10px', fontSize: '12px', fontWeight: 600, color: 'var(--red)', borderColor: 'var(--red)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </SwipeableItemCard>
            );
          })}
        </div>
      </ResponsiveSheet>

      {/* Vaul Filter Bottom Sheets (deferred until first open) */}
      <Suspense fallback={<BentoSheetSkeleton />}>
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

        {/* Vaul Pack Type Picker Sheet for Catat Belanja */}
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

      {/* Confirmation Sheet for Safe Single/Bulk Deletion & Archiving */}
      <ResponsiveSheet
        open={Boolean(confirmActionSheet)}
        onOpenChange={(open) => {
          if (!open) setConfirmActionSheet(null);
        }}
        title={confirmActionSheet?.title || 'Konfirmasi'}
      >
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--muted)', lineHeight: 1.5 }}>
          {confirmActionSheet?.message}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px' }}>
          <button
            type="button"
            className="btn btn-paper"
            disabled={syncStatus.isSyncing}
            onClick={() => setConfirmActionSheet(null)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
          {confirmActionSheet?.tone === 'primary' ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={syncStatus.isSyncing}
              onClick={() => confirmActionSheet?.onConfirm()}
              style={{ minHeight: '44px' }}
            >
              {syncStatus.isSyncing ? 'Menyimpan...' : confirmActionSheet?.confirmLabel || 'Lanjutkan'}
            </button>
          ) : (
            <HoldToConfirm
              label={syncStatus.isSyncing ? 'Menyimpan...' : confirmActionSheet?.confirmLabel || 'Lanjutkan'}
              holdingLabel="Tahan..."
              holdDurationMs={600}
              variant="danger"
              disabled={syncStatus.isSyncing}
              onConfirm={() => confirmActionSheet?.onConfirm()}
            />
          )}
        </div>
      </ResponsiveSheet>



      {/* Sheet: Catatan Penyerahan Kasir (Vaul Sheet) */}
      <ResponsiveSheet
        open={showDepositNoteInput}
        onOpenChange={setShowDepositNoteInput}
        title="Catatan Penyerahan Kasir"
        description="Tambahkan keterangan uang kembalian atau nota darurat untuk setoran ini."
        snapPoints={[0.55, 0.8]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="quick-chips-row">
            {[
              { label: 'Uang Pas', text: 'Uang fisik pas sesuai buku' },
              { label: 'Nota Darurat', text: 'Ada nota darurat di laci' },
              { label: 'Kembalian Modal', text: 'Sudah dipisah uang modal kembalian' },
              { label: 'Selisih Tercatat', text: 'Selisih sudah dicek ulang dan disetujui' },
            ].map(chip => (
              <button
                key={chip.label}
                type="button"
                className={`quick-chip-btn ${depositNote.includes(chip.text) ? 'active' : ''}`}
                aria-pressed={depositNote.includes(chip.text)}
                onClick={() => {
                  if (depositNote.includes(chip.text)) {
                    setDepositNote(depositNote.replace(chip.text, '').replace(/,\s*,/g, ',').replace(/^,\s*|,\s*$/g, '').trim());
                  } else {
                    setDepositNote(depositNote ? `${depositNote}, ${chip.text}` : chip.text);
                  }
                }}
              >
                + {chip.label}
              </button>
            ))}
          </div>

          <textarea
            id="deposit-notes"
            className="field-textarea"
            rows={3}
            placeholder="Contoh: uang kembalian kasir, ada nota darurat, dll."
            value={depositNote}
            onChange={(e) => setDepositNote(e.target.value)}
            style={{ borderRadius: '12px', border: '1px solid var(--border-hairline)', background: 'var(--surface-inset)', fontSize: '13px', padding: '10px 12px' }}
          />

          <div style={{ display: 'flex', gap: '8px' }}>
            {depositNote.trim() !== '' && (
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => setDepositNote('')}
                style={{ minHeight: '44px', padding: '0 14px' }}
              >
                Hapus Catatan
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowDepositNoteInput(false)}
              style={{ minHeight: '44px', flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <InteractiveSaveIcon size={17} />
              <span>Simpan Catatan</span>
            </button>
          </div>
        </div>
      </ResponsiveSheet>

      {/* Periode Berjalan Vaul Bottom Sheet */}
      {(() => {
        const filteredTimelineItems = currentPeriodData.items.filter(
          (it) => timelineFilter === 'semua' || it.type === timelineFilter
        );

        const groupsMap = new Map<string, { dateKey: string; dateTitle: string; items: typeof currentPeriodData.items }>();
        filteredTimelineItems.forEach((it) => {
          const d = new Date(it.time);
          const dateKey = toLocalDateKey(d);
          const dateTitle = new Intl.DateTimeFormat('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }).format(d);

          if (!groupsMap.has(dateKey)) {
            groupsMap.set(dateKey, { dateKey, dateTitle, items: [] });
          }
          groupsMap.get(dateKey)!.items.push(it);
        });

        const dayGroups = Array.from(groupsMap.values());
        const timelineFilterCount = timelineFilter !== 'semua' ? 1 : 0;

        return (
          <ResponsiveSheet
            open={showTimelineSheet}
            onOpenChange={setShowTimelineSheet}
            title={`Periode Berjalan (Setoran ke-${currentPeriodData.depositNumber})`}
            description={`Sejak ${currentPeriodData.lastDeposit ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(currentPeriodData.lastDeposit.occurredAt)) : 'awal buka toko'}`}
            snapPoints={[0.84, 0.96]}
            footer={
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div>
                  <strong style={{ fontSize: '13px', display: 'block' }}>Setoran ke-{currentPeriodData.depositNumber}</strong>
                  <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                    {storeSummary.remainingDeposit > 0
                      ? `Sisa disetor: Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)}`
                      : 'Setoran lengkap'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setShowTimelineSheet(false);
                    navigateToScreen('setoran');
                  }}
                  style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', fontWeight: 700 }}
                >
                  Setor Sekarang →
                </button>
              </div>
            }
          >
            <div className="native-utility-toolbar" style={{ marginBottom: '10px' }}>
              <button
                type="button"
                className={`utility-filter-btn ${timelineFilterCount > 0 ? 'active' : ''}`}
                aria-pressed={showTimelineFilterSheet || timelineFilterCount > 0}
                onClick={() => setShowTimelineFilterSheet(true)}
              >
                <SlidersHorizontal size={15} />
                <span>Filter</span>
                {timelineFilterCount > 0 && (
                  <span className="utility-filter-badge tabular-nums">{timelineFilterCount}</span>
                )}
              </button>
              <span className="tabular-nums" style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
                {filteredTimelineItems.length} aktivitas
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {dayGroups.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 0', fontSize: '12px', color: 'var(--muted)' }}>
                  Tidak ada aktivitas pada filter ini di periode berjalan.
                </div>
              ) : (
                dayGroups.map((group, gIdx) => {
                  const isExpanded = expandedDays[group.dateKey] !== undefined ? expandedDays[group.dateKey] : gIdx === dayGroups.length - 1;

                  return (
                    <div key={group.dateKey} style={{ border: '1px solid var(--border-hairline)', borderRadius: '14px', overflow: 'hidden', background: 'var(--paper)' }}>
                      <div
                        onKeyDown={handleRoleButtonKeyDown}
                        role="button"
                        tabIndex={0}
                        onClick={() => setExpandedDays((prev) => ({ ...prev, [group.dateKey]: !isExpanded }))}
                        aria-expanded={isExpanded}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          minHeight: '44px',
                          boxSizing: 'border-box',
                          padding: '10px 12px',
                          background: 'var(--paper)',
                          borderBottom: isExpanded ? '1px solid var(--border-hairline)' : 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <strong style={{ fontSize: '12px' }}>{group.dateTitle}</strong>
                        <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}>
                          {group.items.length} aktivitas {isExpanded ? '▲' : '▼'}
                        </span>
                      </div>

                      {isExpanded && (
                        <div style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {group.items.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '8px',
                                padding: '10px',
                                borderRadius: '12px',
                                background: 'var(--surface-subtle)',
                                border: '1px solid var(--border-hairline)',
                              }}
                            >
                              <span style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: 'var(--muted)',
                                marginTop: '2px',
                                minWidth: '42px',
                                fontVariantNumeric: 'tabular-nums',
                              }}>
                                {new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.time))}
                              </span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <strong style={{ fontSize: '12px' }}>{item.title}</strong>
                                  <span
                                    className={
                                      item.type === 'belanja' ? 'tag-chip-belanja' :
                                      item.type === 'cek stok' ? 'tag-chip-stok' :
                                      item.type === 'jasa' ? 'tag-chip-jasa' :
                                      item.type === 'rusak' ? 'tag-chip-rusak' : 'tag-chip-neutral'
                                    }
                                    style={{
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: '6px',
                                    }}
                                  >
                                    {item.type}
                                  </span>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--ink)', marginTop: '2px' }}>
                                  {item.desc}
                                </div>
                                {item.impactText && (
                                  <div style={{ fontSize: '12px', color: item.type === 'belanja' ? 'var(--blue)' : item.type === 'rusak' ? 'var(--red)' : 'var(--muted)', fontWeight: 600, marginTop: '2px' }}>
                                    {item.impactText}
                                  </div>
                                )}
                                {item.amountText && (
                                  <div className="tabular-nums" style={{ fontSize: '12px', fontWeight: 700, color: item.amountText.startsWith('+') ? 'var(--green)' : 'var(--red)', marginTop: '2px' }}>
                                    {item.amountText}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </ResponsiveSheet>
        );
      })()}
    </>
  );
}
