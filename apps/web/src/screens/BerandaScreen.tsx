import { lazy, Suspense, type Dispatch, type SetStateAction } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  Coins,
  History,
  Package,
  Receipt,
  ShoppingBag,
  Square,
  Wallet,
} from 'lucide-react';
import {
  AnimatedEye,
  KPIStateIcon,
  KineticAlertPulseIcon,
  KineticStatusClockIcon,
  KineticStockTrendIcon,
} from '@/components/ui/animated-icons';
import { PlatinumContactlessMark, PlatinumEmvChip } from '@/components/ui/PlatinumCardChrome';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { LeafTabs } from '@/components/micro/LeafTabs';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { SolarCalendarIcon } from '@/components/icons/SolarIcons';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import type { HistoryCancellationTarget } from '@/domain/ledger-void';
import type { DateRangePeriodSummary, StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import { parseLocalDateKey } from '@/utils/localDate';
import type {
  DetailModalState,
  ProductItem,
  Screen,
  SyncStatusState,
  UnifiedHistoryItem,
} from './appShared';

const OnboardingEmptyCard = lazy(() =>
  import('@/components/OnboardingEmptyCard').then((m) => ({ default: m.OnboardingEmptyCard }))
);

export interface BerandaScreenProps {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  ringkasanRange: { start: string; end: string };
  ringkasanData: DateRangePeriodSummary;
  ringkasanPeriod: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN';
  setRingkasanPeriod: Dispatch<SetStateAction<'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN'>>;
  ringkasanAnchorDate: string;
  setShowRingkasanDatePicker: Dispatch<SetStateAction<boolean>>;
  privacyHidden: boolean;
  setPrivacyHidden: Dispatch<SetStateAction<boolean>>;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  allHistoryItems: UnifiedHistoryItem[];
  homeActivityMultiSelect: boolean;
  setHomeActivityMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedHomeHistoryIds: Set<string>;
  setSelectedHomeHistoryIds: Dispatch<SetStateAction<Set<string>>>;
  hasRecordedStock: (productId: string) => boolean;
  openAddProductModal: () => void;
  handleLoadSampleData: () => Promise<void> | void;
  navigateToScreen: (screen: Screen) => void;
  setStokTab: Dispatch<SetStateAction<'KATALOG' | 'CEK'>>;
  openCatatSheet: (nextMode: CatatSheetMode, productId?: string | null) => void;
  setDetailModal: Dispatch<SetStateAction<DetailModalState | null>>;
  activeTheme?: BentoThemeId;
  requestVoidHistoryTargets: (
    targets: readonly HistoryCancellationTarget[],
    summaryLabel?: string,
    directWithoutConfirm?: boolean
  ) => void;
}

export function BerandaScreen({
  docPayload,
  catalogList,
  storeSummary,
  ringkasanRange,
  ringkasanData,
  ringkasanPeriod,
  setRingkasanPeriod,
  ringkasanAnchorDate,
  setShowRingkasanDatePicker,
  privacyHidden,
  setPrivacyHidden,
  serverDataLoaded,
  syncStatus,
  allHistoryItems,
  homeActivityMultiSelect,
  setHomeActivityMultiSelect,
  selectedHomeHistoryIds,
  setSelectedHomeHistoryIds,
  hasRecordedStock,
  openAddProductModal,
  handleLoadSampleData,
  navigateToScreen,
  setStokTab,
  openCatatSheet,
  setDetailModal,
  activeTheme = 'emerald',
  requestVoidHistoryTargets,
}: BerandaScreenProps) {
  const recordedCount = catalogList.filter((p) => hasRecordedStock(p.id)).length;
  const totalCount = catalogList.length;
  const needsReview = storeSummary.certainty !== 'PASTI';
  const hasOutstandingHandover = storeSummary.remainingDeposit > 0;
  const statusPillText = needsReview
    ? 'Perlu Dicek · Sisa belum lengkap'
    : hasOutstandingHandover
    ? 'Menunggu Setoran'
    : 'Semua Cocok';

  const rangeStartMs = Date.parse(ringkasanRange.start);
  const rangeEndMs = Date.parse(ringkasanRange.end);
  const rangePurchasesTotal = (docPayload.purchaseRecords || []).reduce((acc, p) => {
    const t = Date.parse(p.occurredAt);
    return t >= rangeStartMs && t <= rangeEndMs ? acc + p.totalCost : acc;
  }, 0);
  const rangeSoldUnits = (docPayload.salesRecords || []).reduce((acc, s) => {
    const t = Date.parse(s.occurredAt);
    return t >= rangeStartMs && t <= rangeEndMs ? acc + s.soldUnits : acc;
  }, 0);
  const totalExpenseAndPurchase = ringkasanData.expensesTotal + rangePurchasesTotal;
  const anchorDateObj = parseLocalDateKey(ringkasanAnchorDate) ?? new Date();

  const formatRelativeTime = (isoTime: string) => {
    const diffMin = Math.max(0, Math.floor((Date.now() - Date.parse(isoTime)) / 60000));
    if (diffMin < 1) return 'Baru saja';
    if (diffMin < 60) return `${diffMin} mnt lalu`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} jam lalu`;
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(isoTime));
  };

  return (
    <div>
      {/* Compact Periode Strip & Tanggal */}
      <div className="home-period-bar">
        <h2 className="sr-only">Ringkasan Toko</h2>
        <LeafTabs
          variant="time-filter"
          layoutId="beranda-time-leaf"
          ariaLabel="Pilih periode ringkasan"
          value={ringkasanPeriod}
          onChange={setRingkasanPeriod}
          options={[
            { id: 'HARI', label: 'Hari' },
            { id: 'MINGGU', label: 'Minggu' },
            { id: 'BULAN', label: 'Bulan' },
            { id: 'TAHUN', label: 'Tahun' },
          ]}
        />
        <button
          type="button"
          className="home-date-pill"
          onClick={() => setShowRingkasanDatePicker(true)}
          aria-label={`Pilih tanggal ringkasan (${new Intl.DateTimeFormat('id-ID', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }).format(anchorDateObj)})`}
        >
          <SolarCalendarIcon size={14} color="var(--brand-tint-text)" />
          <span>
            {new Intl.DateTimeFormat('id-ID', {
              day: 'numeric',
              month: 'short',
            }).format(anchorDateObj)}
          </span>
        </button>
      </div>

      {catalogList.length === 0 && (
        <Suspense fallback={<BentoCardSkeleton minHeight={120} />}>
          <OnboardingEmptyCard
            onAddFirstProduct={openAddProductModal}
            onLoadSampleData={handleLoadSampleData}
            isBusy={syncStatus.isSyncing}
            canMutate={serverDataLoaded && syncStatus.isOnline}
          />
        </Suspense>
      )}

      {/* Platinum Bank Card Hero Panel (Theme-Reactive, Zero Card Numbers) */}
      <section
        className={`home-priority-panel platinum-bank-card ${needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'}`}
        aria-labelledby="home-priority-title"
      >
        <div className="platinum-card-header">
          <div className="platinum-issuer-group">
            <SakalaMonogramMark size={24} className="platinum-issuer-seal" />
            <span className="platinum-issuer-name">TOKO SAKALA</span>
          </div>
          <div className="platinum-hardware-group">
            <PlatinumEmvChip theme={activeTheme} />
            <PlatinumContactlessMark />
            <button
              type="button"
              className="home-hero-eye-btn"
              aria-pressed={privacyHidden}
              aria-label={privacyHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              onClick={() => setPrivacyHidden((p) => !p)}
            >
              <AnimatedEye hidden={privacyHidden} size={18} />
            </button>
          </div>
        </div>

        <div className="home-hero-balance-block">
          <div id="home-priority-title" className="home-hero-label home-priority-label">
            {needsReview ? 'Perkiraan sisa setoran' : 'Sisa setoran perlu diterima'}
          </div>
          <div className="home-hero-amount home-priority-amount">
            {!privacyHidden && needsReview ? <span style={{ marginRight: '4px', opacity: 0.85 }}>≈</span> : null}
            <MoneyDisplay
              amount={storeSummary.remainingDeposit}
              size="hero"
              privacyHidden={privacyHidden}
            />
          </div>
          <div className="home-hero-caption">
            {privacyHidden
              ? 'Mode privasi aktif'
              : needsReview
              ? 'Ada cek stok atau harga yang perlu dilengkapi'
              : hasOutstandingHandover
              ? 'Siap diserahkan ke pemilik toko'
              : storeSummary.totalDeposits > 0
              ? 'Semua kewajiban setoran sudah diterima'
              : 'Belum ada kewajiban setoran baru'}
          </div>
        </div>

        <div className="home-hero-actions">
          <span
            className={`home-hero-pill home-priority-status ${
              needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'
            }`}
          >
            {needsReview ? (
              <KineticAlertPulseIcon size={13} />
            ) : hasOutstandingHandover ? (
              <KineticStatusClockIcon size={13} />
            ) : (
              <KineticStockTrendIcon trend="pas" size={13} />
            )}
            <span>{statusPillText}</span>
          </span>
          <button
            type="button"
            className={`home-hero-cta ${
              needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'
            }`}
            onClick={() => navigateToScreen(needsReview ? 'stok' : 'setoran')}
          >
            <span>{needsReview ? 'Periksa Data' : hasOutstandingHandover ? 'Proses Setoran' : 'Lihat Setoran'}</span>
            <span className="home-hero-cta-arrow" aria-hidden="true">
              <ArrowRight size={14} />
            </span>
          </button>
        </div>

        <div className="home-hero-footer-grid">
          <button
            type="button"
            className="home-hero-footer-item"
            style={{ textAlign: 'left', background: 'transparent' }}
            onClick={() => setDetailModal({
              title: 'Kas Bersih Toko',
              formula: 'Omzet bersih − pengeluaran + pemasukan lain',
              rows: [
                { label: 'Omzet bersih', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                { label: 'Pengeluaran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isNegative: true },
                { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                { label: 'Kas bersih toko', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}`, isHighlight: true },
              ],
              note: 'Belum dipotong modal beli barang.',
            })}
          >
            <span className="home-hero-footer-badge" aria-hidden="true">
              <ArrowDownLeft size={16} strokeWidth={2.3} />
            </span>
            <span className="home-hero-footer-copy">
              <span className="home-priority-meta-label">Kas Bersih</span>
              <strong className="home-priority-meta-val tabular-nums">
                <MoneyDisplay
                  amount={ringkasanData.untungBersih.min}
                  size="sm"
                  privacyHidden={privacyHidden}
                />
              </strong>
            </span>
          </button>

          <button
            type="button"
            className="home-hero-footer-item"
            style={{ textAlign: 'left', background: 'transparent' }}
            onClick={() => navigateToScreen('setoran')}
          >
            <span className="home-hero-footer-badge" aria-hidden="true">
              <ArrowUpRight size={16} strokeWidth={2.3} />
            </span>
            <span className="home-hero-footer-copy">
              <span className="home-priority-meta-label">Sudah Disetor</span>
              <strong className="home-priority-meta-val tabular-nums">
                <MoneyDisplay
                  amount={storeSummary.totalDeposits}
                  size="sm"
                  privacyHidden={privacyHidden}
                />
              </strong>
            </span>
          </button>
        </div>
      </section>

      {/* Stadium-Pill Operational Action Bar under Hero (spotlight strictly on urgent task) */}
      <div className="home-quick-actions-row">
        <button
          type="button"
          className={
            needsReview
              ? 'home-quick-pill-featured is-spotlight is-warning'
              : 'home-quick-pill-surface'
          }
          onClick={() => {
            setStokTab('CEK');
            navigateToScreen('stok');
          }}
        >
          <ClipboardCheck size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>Cek Stok</span>
        </button>

        <button
          type="button"
          className={
            !needsReview && hasOutstandingHandover
              ? 'home-quick-pill-featured is-spotlight is-primary'
              : 'home-quick-pill-surface'
          }
          onClick={() => navigateToScreen('setoran')}
        >
          <Wallet size={16} strokeWidth={2.1} aria-hidden="true" />
          <span>Setoran</span>
        </button>

        <button
          type="button"
          className="home-quick-pill-surface"
          onClick={() => openCatatSheet('BIAYA')}
        >
          <Receipt size={16} strokeWidth={2.1} aria-hidden="true" />
          <span>Biaya</span>
        </button>
      </div>

      {/* Chip ringan jika belum isi stok awal */}
      {recordedCount < totalCount && (
        <div style={{ marginBottom: '14px' }}>
          <button
            type="button"
            onClick={() => {
              setStokTab('CEK');
              navigateToScreen('stok');
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              minHeight: '44px',
              padding: '6px 14px',
              borderRadius: '14px',
              background: 'var(--amber-pale)',
              border: '1px solid rgba(180, 83, 9, 0.22)',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--amber)',
            }}
          >
            <Package size={15} />
            <span>Belum isi stok awal ({recordedCount}/{totalCount} barang)</span>
            <ChevronRight size={14} />
          </button>
        </div>
      )}

      {/* Section Header ("Hari ini") */}
      <div className="home-today-header">
        <h2 className="home-today-title">
          {ringkasanPeriod === 'HARI'
            ? 'Hari ini'
            : ringkasanPeriod === 'MINGGU'
            ? 'Minggu ini'
            : ringkasanPeriod === 'BULAN'
            ? 'Bulan ini'
            : 'Tahun ini'}
        </h2>
        <span className="home-today-date tabular-nums">
          {(() => {
            if (ringkasanPeriod === 'HARI') return 'Total harian';
            if (ringkasanPeriod === 'TAHUN') return `Tahun ${anchorDateObj.getFullYear()}`;
            if (ringkasanPeriod === 'BULAN') {
              return new Intl.DateTimeFormat('id-ID', {
                month: 'long',
                year: 'numeric',
              }).format(anchorDateObj);
            }
            const weekStart = new Date(rangeStartMs);
            const weekEnd = new Date(rangeEndMs);
            const sameMonth =
              weekStart.getFullYear() === weekEnd.getFullYear() &&
              weekStart.getMonth() === weekEnd.getMonth();
            if (sameMonth) {
              const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(weekEnd);
              return `${weekStart.getDate()}–${weekEnd.getDate()} ${monthLabel}`;
            }
            const startLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(weekStart);
            const endLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(weekEnd);
            return `${startLabel} – ${endLabel}`;
          })()}
        </span>
      </div>

      {/* Grid 2x2 Kartu Pastel Bento */}
      <div className="pastel-bento-grid">
        <button
          type="button"
          className="pastel-bento-card tone-1"
          onClick={() => setDetailModal({
            title: 'Omzet Bersih',
            formula: 'Σ (terjual × harga jual) − Diskon',
            rows: [
              { label: 'Penjualan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
              { label: 'Diskon', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: true },
              { label: 'Omzet bersih', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}`, isHighlight: true },
            ],
            note: 'Total penjualan setelah diskon, sebelum dipotong biaya dan modal beli.',
          })}
        >
          <span className="pastel-bento-icon-pill is-indigo">
            <KPIStateIcon kind="revenue" active={ringkasanData.untungKotor.min > 0} />
          </span>
          <span className="pastel-bento-label">Omzet Bersih</span>
          <div className="pastel-bento-value">
            <MoneyDisplay amount={ringkasanData.untungKotor.min} size="lg" privacyHidden={privacyHidden} />
          </div>
          <span className="pastel-bento-sub">Penjualan − diskon</span>
        </button>

        <button
          type="button"
          className="pastel-bento-card tone-2"
          onClick={() => setDetailModal({
            title: 'Belanja & Biaya',
            formula: 'Total belanja stok + pengeluaran operasional periode ini',
            rows: [
              { label: 'Belanja barang', value: `Rp ${new Intl.NumberFormat('id-ID').format(rangePurchasesTotal)}` },
              { label: 'Biaya operasional', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}` },
              { label: 'Total belanja & biaya', value: `Rp ${new Intl.NumberFormat('id-ID').format(totalExpenseAndPurchase)}`, isHighlight: true },
            ],
            note: 'Akumulasi catatan pembelian restok dan biaya operasional toko.',
          })}
        >
          <span className="pastel-bento-icon-pill is-rose">
            <KPIStateIcon kind="expense" active={totalExpenseAndPurchase > 0} />
          </span>
          <span className="pastel-bento-label">Belanja &amp; Biaya</span>
          <div className="pastel-bento-value">
            <MoneyDisplay amount={totalExpenseAndPurchase} size="lg" privacyHidden={privacyHidden} />
          </div>
          <span className="pastel-bento-sub">Stok &amp; operasional</span>
        </button>

        <button
          type="button"
          className="pastel-bento-card tone-3"
          onClick={() => setDetailModal({
            title: 'Nilai Stok Toko',
            formula: 'Σ (sisa stok per barang × harga jual satuan)',
            rows: [
              { label: 'Total fisik tersedia', value: `${new Intl.NumberFormat('id-ID').format(storeSummary.totalAvailableUnits)} pcs` },
              { label: 'Nilai modal diketahui', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.knownInventoryValue)}` },
              { label: 'Potensi jual jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.totalRetailInventoryValue)}`, isHighlight: true },
            ],
            note: 'Otomatis diperbarui setiap kali Anda belanja restok, tambah barang baru, atau cek sisa stok.',
          })}
        >
          <span className={`pastel-bento-icon-pill is-amber${needsReview ? ' is-attention' : ''}`}>
            <KPIStateIcon
              kind="stock"
              needsAttention={needsReview}
              active={storeSummary.totalAvailableUnits > 0}
            />
          </span>
          <span className="pastel-bento-label">Nilai Stok Toko</span>
          <div className="pastel-bento-value">
            <MoneyDisplay amount={storeSummary.totalRetailInventoryValue} size="lg" privacyHidden={privacyHidden} />
          </div>
          <span className="pastel-bento-sub tabular-nums">
            {new Intl.NumberFormat('id-ID').format(storeSummary.totalAvailableUnits)} pcs · Potensi jual
          </span>
        </button>

        <button
          type="button"
          className="pastel-bento-card tone-4"
          onClick={() => {
            setStokTab('CEK');
            navigateToScreen('stok');
          }}
        >
          <span className="pastel-bento-icon-pill is-emerald">
            <KPIStateIcon kind="sold" active={rangeSoldUnits > 0} />
          </span>
          <span className="pastel-bento-label">Item Terjual</span>
          <strong className="pastel-bento-value pastel-bento-count tabular-nums">
            {new Intl.NumberFormat('id-ID').format(rangeSoldUnits)} pcs
          </strong>
          <span className="pastel-bento-sub">Cek fisik terjual</span>
        </button>
      </div>

      {/* Aktivitas Terbaru (Single Card with Dividers + Swipe/Multi-Select Void) */}
      <div className="home-activity-head">
        <div className="home-activity-title-group">
          <h3 className="home-activity-title">Aktivitas Terbaru</h3>
          <span className="home-activity-count-meta tabular-nums" aria-label={`${allHistoryItems.length} catatan`}>
            · {allHistoryItems.length}
          </span>
        </div>
        <div className="home-activity-head-actions">
          {allHistoryItems.some((it) => Boolean(it.rawId && it.recordType)) && (
            <button
              type="button"
              className={`home-activity-select-btn ${homeActivityMultiSelect ? 'active' : ''}`}
              aria-pressed={homeActivityMultiSelect}
              onClick={() => {
                setHomeActivityMultiSelect((prev) => !prev);
                setSelectedHomeHistoryIds(new Set());
              }}
            >
              {homeActivityMultiSelect ? 'Selesai' : 'Pilih'}
            </button>
          )}
          <button
            type="button"
            className="home-activity-link"
            onClick={() => navigateToScreen('riwayat')}
            aria-label={`Lihat semua aktivitas (${allHistoryItems.length})`}
          >
            <span>Semua</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="home-activity-card bento-card">
        {allHistoryItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--muted)' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>Belum ada aktivitas kasir</div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>Aktivitas belanja, stok, dan setoran akan tampil di sini.</div>
          </div>
        ) : (
          allHistoryItems.slice(0, 3).map((item) => {
            const voidTarget: HistoryCancellationTarget | null =
              item.rawId && item.recordType
                ? { id: item.rawId, recordType: item.recordType }
                : null;
            const isChecked = selectedHomeHistoryIds.has(item.id);
            const toggleHomeItem = () => {
              if (!voidTarget) return;
              setSelectedHomeHistoryIds((prev) => {
                const next = new Set(prev);
                if (next.has(item.id)) next.delete(item.id);
                else next.add(item.id);
                return next;
              });
            };

            return (
              <SwipeableItemCard
                key={item.id}
                disabled={!voidTarget || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                onDirectSwipeLeft={
                  voidTarget
                    ? () => requestVoidHistoryTargets([voidTarget], item.summary, true)
                    : undefined
                }
                leftHintLabel="Hapus"
                onHold={
                  voidTarget
                    ? () => {
                        setHomeActivityMultiSelect(true);
                        setSelectedHomeHistoryIds((prev) => new Set(prev).add(item.id));
                      }
                    : undefined
                }
              >
                <button
                  type="button"
                  className="home-activity-row"
                  onClick={() => {
                    if (homeActivityMultiSelect && voidTarget) {
                      toggleHomeItem();
                      return;
                    }
                    setDetailModal({
                      title: item.detailTitle,
                      formula: item.detailFormula || '',
                      rows: item.detailRows,
                      note: item.detailNote,
                      correctionTarget: item.correctionTarget,
                      cancelEntryAction: voidTarget
                        ? {
                            label: 'Hapus Riwayat Catatan',
                            onTrigger: () => requestVoidHistoryTargets([voidTarget], item.summary),
                          }
                        : item.cancelEntryAction,
                    });
                  }}
                >
                  <div className="home-activity-row-left">
                    {homeActivityMultiSelect && voidTarget && (
                      <span
                        className={`history-checkbox-pill ${isChecked ? 'checked' : ''}`}
                        aria-hidden="true"
                      >
                        {isChecked ? <CheckSquare size={18} /> : <Square size={18} />}
                      </span>
                    )}
                    <span className={`home-activity-dot ${
                      item.type === 'cek stok' || item.type === 'jasa' || item.type === 'setoran'
                        ? 'in'
                        : item.type === 'biaya' || item.type === 'rusak'
                        ? 'out'
                        : 'neutral'
                    }`}>
                      {item.type === 'belanja' && <ShoppingBag size={16} />}
                      {item.type === 'cek stok' && <Boxes size={16} />}
                      {item.type === 'setoran' && <Wallet size={16} />}
                      {item.type === 'jasa' && <Coins size={16} />}
                      {item.type === 'biaya' && <Receipt size={16} />}
                      {item.type === 'rusak' && <AlertCircle size={16} />}
                      {item.type !== 'belanja' && item.type !== 'cek stok' && item.type !== 'setoran' && item.type !== 'jasa' && item.type !== 'biaya' && item.type !== 'rusak' && <History size={16} />}
                    </span>
                    <span className="home-activity-info">
                      <span className="home-activity-name">{item.summary}</span>
                      <span className="home-activity-meta">
                        {item.typeLabel}{item.isSample ? ' · Contoh' : ''} · {formatRelativeTime(item.time)}
                      </span>
                    </span>
                  </div>
                  {(() => {
                    const isMutedStatus =
                      !item.nominalText.startsWith('+') &&
                      !item.nominalText.startsWith('-') &&
                      !item.nominalText.includes('Rp');
                    return (
                      <strong
                        className={`home-activity-amount tabular-nums${isMutedStatus ? ' is-muted' : ''}`}
                        style={
                          item.nominalText.startsWith('+')
                            ? { color: 'var(--green)' }
                            : item.nominalText.startsWith('-')
                            ? { color: 'var(--red)' }
                            : undefined
                        }
                      >
                        {privacyHidden && item.nominalText.includes('Rp') ? 'Rp ••••••' : item.nominalText}
                      </strong>
                    );
                  })()}
                </button>
              </SwipeableItemCard>
            );
          })
        )}
      </div>
    </div>
  );
}
