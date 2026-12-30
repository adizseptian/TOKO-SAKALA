import type { Dispatch, SetStateAction } from 'react';
import { motion } from 'motion/react';
import { Check, CheckSquare, ChevronRight, Plus, Square } from 'lucide-react';
import { OnboardingEmptyCard } from '@/components/OnboardingEmptyCard';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { LeafTabs } from '@/components/micro/LeafTabs';
import { BerandaLoadingSkeleton } from '@/components/ui/BerandaLoadingSkeleton';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { HeroBankCardShell, SakalaCardMark, SakalaCardWaves } from '@/components/ui/PlatinumCardChrome';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import { AnimatedEye, KineticHeroTrendIcon, KPIStateIcon } from '@/components/ui/animated-icons';
import { SolarCalendarIcon } from '@/components/icons/SolarIcons';
import {
  SolarBagCheckBoldDuotone,
  SolarBillListBoldDuotone,
  SolarBoxBoldDuotone,
  SolarClipboardCheckBoldDuotone,
  SolarClockCircleLinear,
  SolarDangerTriangleBoldDuotone,
  SolarDangerTriangleLinear,
  SolarHistoryBoldDuotone,
  SolarWadOfMoneyBoldDuotone,
  SolarWalletMoneyBoldDuotone,
} from '@/components/icons/SolarFocusIcons';
import type { HistoryCancellationTarget } from '@/domain/ledger-void';
import {
  findActiveCutoffClosedPeriod,
  type DateRangePeriodSummary,
  type StoreFinancialSummary,
} from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import { parseLocalDateKey } from '@/utils/localDate';
import { getEnterTransition, getStaggerDelay } from '@/utils/motion';
import { formatRelativeTime } from '@/utils/relativeTime';
import type {
  DetailModalState,
  ProductItem,
  Screen,
  SyncStatusState,
  UnifiedHistoryItem,
} from '@/screens/appShared';

export interface BerandaViewProps {
  catalogList: ProductItem[];
  docPayload: TokoSakalaPayload;
  storeSummary: StoreFinancialSummary;
  laporanAsOfEngine: StoreFinancialSummary;
  ringkasanRange: { start: string; end: string };
  ringkasanData: DateRangePeriodSummary;
  ringkasanPeriod: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN';
  setRingkasanPeriod: (p: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN') => void;
  ringkasanAnchorDate: string;
  allHistoryItems: UnifiedHistoryItem[];
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  privacyHidden: boolean;
  setPrivacyHidden: Dispatch<SetStateAction<boolean>>;
  prefersReduced: boolean;
  homeActivityMultiSelect: boolean;
  setHomeActivityMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedHomeHistoryIds: Set<string>;
  setSelectedHomeHistoryIds: Dispatch<SetStateAction<Set<string>>>;
  hasRecordedStock: (productId: string) => boolean;
  setDetailModal: (modal: DetailModalState | null) => void;
  onOpenDatePicker: () => void;
  onOpenAddProduct: () => void;
  onLoadSampleData: () => void;
  onOpenReviewChecklist: () => void;
  onOpenCatatSheet: (mode: 'BELANJA' | 'BIAYA') => void;
  onOpenCekStok: () => void;
  onNavigate: (screen: Screen) => void;
  onManualRefresh: () => void;
  requestVoidHistoryTargets: (targets: HistoryCancellationTarget[], label?: string, direct?: boolean) => void;
}

export function BerandaView({
  catalogList,
  docPayload,
  storeSummary,
  laporanAsOfEngine,
  ringkasanRange,
  ringkasanData,
  ringkasanPeriod,
  setRingkasanPeriod,
  ringkasanAnchorDate,
  allHistoryItems,
  serverDataLoaded,
  syncStatus,
  privacyHidden,
  setPrivacyHidden,
  prefersReduced,
  homeActivityMultiSelect,
  setHomeActivityMultiSelect,
  selectedHomeHistoryIds,
  setSelectedHomeHistoryIds,
  hasRecordedStock,
  setDetailModal,
  onOpenDatePicker,
  onOpenAddProduct,
  onLoadSampleData,
  onOpenReviewChecklist,
  onOpenCatatSheet,
  onOpenCekStok,
  onNavigate,
  onManualRefresh,
  requestVoidHistoryTargets,
}: BerandaViewProps) {
  const recordedCount = catalogList.filter((p) => hasRecordedStock(p.id)).length;
  const totalCount = catalogList.length;
  const needsReview = storeSummary.depositCertainty !== 'PASTI';
  const hasOutstandingHandover = storeSummary.remainingDeposit > 0;
  const heroStatusLabel = needsReview
    ? 'Perlu Dicek'
    : hasOutstandingHandover
    ? 'Siap Disetor'
    : 'Semua Cocok';

  const rangeStartMs = Date.parse(ringkasanRange.start);
  const rangeEndMs = Date.parse(ringkasanRange.end);
  const cutoffClosed = findActiveCutoffClosedPeriod(docPayload.closedPeriods, rangeEndMs);
  const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;
  const effectiveRangeStartMs = Number.isFinite(cutoffMs)
    ? Math.max(rangeStartMs, cutoffMs + 1)
    : rangeStartMs;
  const historyInSelectedRange = allHistoryItems.filter(
    (item) => Number.isFinite(item.timeMs) && item.timeMs >= effectiveRangeStartMs && item.timeMs <= rangeEndMs
  );
  const rangeSoldUnits = ringkasanData.soldUnits;
  const anchorDateObj = parseLocalDateKey(ringkasanAnchorDate) ?? new Date();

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
          onClick={onOpenDatePicker}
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

      {!serverDataLoaded ? (
        <BerandaLoadingSkeleton />
      ) : (
        <>
          {catalogList.length === 0 && (
            <OnboardingEmptyCard
              onAddFirstProduct={onOpenAddProduct}
              onLoadSampleData={onLoadSampleData}
              isBusy={syncStatus.isSyncing}
              canMutate={serverDataLoaded && syncStatus.isOnline}
            />
          )}

          {/* TOKO SAKALA Authentic Platinum Bank ATM Card */}
          {(() => {
            const fmt = (n: number) => new Intl.NumberFormat('id-ID').format(n);
            const actualSaldoAkhir = ringkasanData.saldoAkhirToko;
            const surplusAmount = Math.max(0, ringkasanData.depositDiscrepancy);
            const saldoTrendVariant: 'up' | 'down' | 'pending' | null =
              actualSaldoAkhir < 0
                ? 'down'
                : surplusAmount > 0
                ? 'up'
                : storeSummary.remainingDeposit > 0
                ? 'pending'
                : null;
            const setoranMitraTrendVariant: 'up' | 'pending' | null =
              ringkasanData.depositsTotal > 0
                ? ringkasanData.depositDiscrepancy < 0
                  ? 'pending'
                  : 'up'
                : ringkasanData.expectedDeposit > 0
                ? 'pending'
                : null;
            const surplusTrendVariant: 'up' | 'down' | 'pending' | null =
              surplusAmount > 0
                ? 'up'
                : storeSummary.remainingDeposit > 0
                ? 'pending'
                : null;

            const openOmzetModal = () =>
              setDetailModal({
                title: 'Saldo Akhir Toko & Setoran',
                formula:
                  'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                rows: [
                  { label: 'Potensi jual total stok', value: `+Rp ${fmt(ringkasanData.totalStockRetailPotential)}` },
                  ...(ringkasanData.otherIncomeTotal > 0
                    ? [{ label: 'Pemasukan tambahan', value: `+Rp ${fmt(ringkasanData.otherIncomeTotal)}` }]
                    : []),
                  {
                    label: 'Biaya operasional',
                    value: `-Rp ${fmt(ringkasanData.expensesOperational)}`,
                    isNegative: ringkasanData.expensesOperational > 0,
                  },
                  ...(ringkasanData.discountTotal.max > 0
                    ? [{ label: 'Diskon manual', value: `-Rp ${fmt(ringkasanData.discountTotal.max)}`, isNegative: true }]
                    : []),
                  ...(ringkasanData.damageLossRetailTotal > 0
                    ? [{ label: 'Barang rusak', value: `-Rp ${fmt(ringkasanData.damageLossRetailTotal)}`, isNegative: true }]
                    : []),
                  {
                    label: 'Sisa barang di toko',
                    value: `-Rp ${fmt(ringkasanData.sisaBarangRetail)}`,
                    isNegative: ringkasanData.sisaBarangRetail > 0,
                  },
                  { label: 'Omzet bersih', value: `Rp ${fmt(ringkasanData.omzetBersih.min)}` },
                  {
                    label: 'Setoran mitra tercatat (periode)',
                    value: `-Rp ${fmt(ringkasanData.depositsTotal)}`,
                    isNegative: ringkasanData.depositsTotal > 0,
                  },
                  {
                    label: 'Saldo akhir toko (Omzet − Setoran)',
                    value: `${actualSaldoAkhir < 0 ? '−' : ''}Rp ${fmt(Math.abs(actualSaldoAkhir))}`,
                    isHighlight: true,
                    isNegative: actualSaldoAkhir < 0,
                  },
                ],
                note: 'Saldo akhir toko = Omzet bersih − Setoran mitra (boleh positif maupun minus). Selisih setoran mitra bersifat informasional dan tidak terbawa ke periode berikutnya.',
              });

            return (
              <motion.div
                className="home-hero-motion-wrap"
                initial={prefersReduced ? { opacity: 0.72 } : { opacity: 0, y: 12, scale: 0.975 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={getEnterTransition(prefersReduced, 0)}
              >
                <HeroBankCardShell
                  statusClass={needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'}
                  ariaLabelledBy="home-priority-title"
                  prefersReduced={Boolean(prefersReduced)}
                >
                  <SakalaCardWaves />

                  {/* Band 1: Store Mark + Unified [Status | Eye] Capsule */}
                  <div className="platinum-card-header">
                    <div className="platinum-issuer-group">
                      <SakalaCardMark size={18} />
                      <span className="platinum-crest-divider" aria-hidden="true" />
                      <span className="platinum-issuer-name">TOKO SAKALA</span>
                    </div>

                    <div className="platinum-status-eye-capsule">
                      <span
                        className={`home-hero-inline-status home-priority-status ${
                          needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'
                        }`}
                      >
                        {needsReview ? (
                          <SolarDangerTriangleLinear size={13} strokeWidth={1.9} />
                        ) : hasOutstandingHandover ? (
                          <SolarClockCircleLinear size={13} strokeWidth={1.85} />
                        ) : (
                          <span className="platinum-status-check-dot" aria-hidden="true">
                            <Check size={12} strokeWidth={2.5} />
                          </span>
                        )}
                        <span>{heroStatusLabel}</span>
                      </span>
                      <button
                        type="button"
                        className="home-hero-eye-btn"
                        aria-pressed={privacyHidden}
                        aria-label={privacyHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                        onClick={() => setPrivacyHidden((p) => !p)}
                      >
                        <AnimatedEye hidden={privacyHidden} size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  {/* Band 2: Saldo Akhir Toko + Primary CTA */}
                  <div className="home-hero-stage platinum-card-stage">
                    <div className="home-hero-balance-block">
                      <div className="home-hero-label-row">
                        <span id="home-priority-title" className="home-hero-label home-priority-label">
                          {needsReview ? 'Perkiraan Saldo Akhir Toko' : 'Saldo Akhir Toko'}
                        </span>
                        {saldoTrendVariant && <KineticHeroTrendIcon variant={saldoTrendVariant} size={14} />}
                      </div>
                      <div className="home-hero-amount home-priority-amount">
                        {!privacyHidden && needsReview ? (
                          <span className="home-hero-approx" aria-hidden="true">≈</span>
                        ) : null}
                        <MoneyDisplay amount={actualSaldoAkhir} size="hero" privacyHidden={privacyHidden} />
                      </div>
                    </div>

                    <div className="home-hero-actions">
                      <button
                        type="button"
                        className={`home-hero-cta ${
                          needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'
                        }`}
                        onClick={() => {
                          if (needsReview) {
                            onOpenReviewChecklist();
                          } else {
                            onNavigate('setoran');
                          }
                        }}
                      >
                        <span>{needsReview ? 'Periksa Data' : hasOutstandingHandover ? 'Proses Setoran' : 'Lihat Setoran'}</span>
                        <span className="home-hero-cta-arrow" aria-hidden="true">
                          <ChevronRight size={13} strokeWidth={2} />
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Band 3: 2-Column Left-Aligned Footer — Setoran Mitra & Setoran Lebih */}
                  <div className="home-hero-footer-bar">
                    <button type="button" className="home-hero-footer-item" onClick={openOmzetModal}>
                      <span className="home-hero-footer-label-row">
                        {setoranMitraTrendVariant && (
                          <KineticHeroTrendIcon variant={setoranMitraTrendVariant} size={14} />
                        )}
                        <span className="home-priority-meta-label">Setoran Mitra</span>
                      </span>
                      <strong className="home-priority-meta-val tabular-nums">
                        <MoneyDisplay amount={ringkasanData.depositsTotal} size="sm" privacyHidden={privacyHidden} />
                      </strong>
                    </button>

                    <button
                      type="button"
                      className="home-hero-footer-item is-right"
                      onClick={() => onNavigate('setoran')}
                    >
                      <span className="home-hero-footer-label-row">
                        {surplusTrendVariant && <KineticHeroTrendIcon variant={surplusTrendVariant} size={14} />}
                        <span className="home-priority-meta-label">Setoran Lebih</span>
                      </span>
                      <strong className="home-priority-meta-val tabular-nums">
                        <MoneyDisplay
                          amount={surplusAmount}
                          size="sm"
                          showPlus={surplusAmount > 0}
                          privacyHidden={privacyHidden}
                        />
                      </strong>
                    </button>
                  </div>
                </HeroBankCardShell>
              </motion.div>
            );
          })()}

          {/* Stadium-Pill Operational Action Bar under Hero (spotlight strictly on urgent task) */}
          <motion.div
            className="home-quick-actions-row"
            initial={prefersReduced ? { opacity: 0.72 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={getEnterTransition(prefersReduced, getStaggerDelay(1, 4))}
          >
            <button
              type="button"
              className="home-quick-pill-surface"
              onClick={onOpenCekStok}
            >
              <SolarClipboardCheckBoldDuotone size={16} />
              <span>Cek Stok</span>
              {recordedCount < totalCount && (
                <span
                  className="home-quick-pill-badge"
                  title={`${totalCount - recordedCount} barang belum diisi stok awal`}
                >
                  {totalCount - recordedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              className="home-quick-pill-surface"
              onClick={() => onNavigate('setoran')}
            >
              <SolarWalletMoneyBoldDuotone size={16} />
              <span>Setoran</span>
            </button>

            <button
              type="button"
              className="home-quick-pill-surface"
              onClick={() => onOpenCatatSheet('BIAYA')}
            >
              <SolarBillListBoldDuotone size={16} />
              <span>Biaya</span>
            </button>
          </motion.div>

          {catalogList.length > 0 && (() => {
            const isOfflineOrError = !syncStatus.isOnline || (Boolean(syncStatus.lastError) && !serverDataLoaded);
            if (isOfflineOrError) {
              return (
                <SakalaCompanionSpot
                  variant="strip"
                  mood="calm"
                  tone="warning"
                  size={48}
                  kicker="SAKA · Offline"
                  tips={[
                    'Sinyal lagi putus nih, coba lagi pelan-pelan ya.',
                    'Tenang, catatan yang udah masuk aman.',
                  ]}
                  action={
                    <button
                      type="button"
                      className="sakala-companion-strip-btn"
                      onClick={onManualRefresh}
                      disabled={syncStatus.isSyncing}
                    >
                      {syncStatus.isSyncing ? 'Mencoba...' : 'Coba Lagi'}
                    </button>
                  }
                  mascotAriaLabel="Ketuk SAKA buat lihat info offline"
                />
              );
            }
            if (needsReview || recordedCount < totalCount) {
              return (
                <SakalaCompanionSpot
                  variant="strip"
                  mood="nudge"
                  tone="warning"
                  size={48}
                  kicker="SAKA"
                  tips={[
                    recordedCount < totalCount
                      ? `${totalCount - recordedCount} barang belum dicatat stoknya nih, cek yuk.`
                      : 'Ada sisa rak belum dicek nih, cek sebentar yuk.',
                    'Ketuk Cek Stok di kanan ya.',
                  ]}
                  action={
                    <button
                      type="button"
                      className="sakala-companion-strip-btn"
                      onClick={onOpenCekStok}
                    >
                      Cek Stok
                    </button>
                  }
                  mascotAriaLabel="Ketuk SAKA buat pengingat cek stok"
                />
              );
            }
            if (hasOutstandingHandover) {
              return (
                <SakalaCompanionSpot
                  variant="strip"
                  mood="curious"
                  tone="ready"
                  size={48}
                  kicker="SAKA"
                  tips={[
                    'Stok beres, tinggal setoran kas hari ini.',
                    'Ketuk Setoran di kanan buat cocokkan kas.',
                  ]}
                  action={
                    <button
                      type="button"
                      className="sakala-companion-strip-btn"
                      onClick={() => onNavigate('setoran')}
                    >
                      Setoran
                    </button>
                  }
                  mascotAriaLabel="Ketuk SAKA buat info setoran hari ini"
                />
              );
            }
            return null;
          })()}

          {/* Section Header ("Hari ini") & 2x2 Bento Grid */}
          <ScrollReveal yOffset={10} staggerIndex={2} immediate>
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
                onClick={() =>
                  setDetailModal({
                    title: 'Omzet Bersih',
                    formula:
                      'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                    rows: [
                      {
                        label: 'Potensi jual total stok',
                        value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.totalStockRetailPotential)}`,
                      },
                      ...(ringkasanData.otherIncomeTotal > 0
                        ? [
                            {
                              label: 'Pemasukan tambahan',
                              value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}`,
                            },
                          ]
                        : []),
                      {
                        label: 'Biaya operasional',
                        value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesOperational)}`,
                        isNegative: ringkasanData.expensesOperational > 0,
                      },
                      {
                        label: 'Diskon manual',
                        value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`,
                        isNegative: ringkasanData.discountTotal.max > 0,
                      },
                      ...(ringkasanData.damageLossRetailTotal > 0
                        ? [
                            {
                              label: 'Barang rusak',
                              value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.damageLossRetailTotal)}`,
                              isNegative: true,
                            },
                          ]
                        : []),
                      {
                        label: 'Sisa barang',
                        value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.sisaBarangRetail)}`,
                        isNegative: ringkasanData.sisaBarangRetail > 0,
                      },
                      {
                        label: 'Omzet bersih',
                        value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.omzetBersih.min)}`,
                        isHighlight: true,
                        isNegative: ringkasanData.omzetBersih.min < 0,
                      },
                    ],
                    note: 'Menjadi acuan Setoran Seharusnya. Saldo akhir toko = Omzet bersih − Setoran mitra.',
                  })
                }
              >
                <span className="pastel-bento-icon-pill is-indigo">
                  <KPIStateIcon kind="revenue" active={ringkasanData.omzetBersih.min > 0} />
                </span>
                <span className="pastel-bento-label">Omzet Bersih</span>
                <div className="pastel-bento-value">
                  <MoneyDisplay amount={ringkasanData.omzetBersih.min} size="lg" privacyHidden={privacyHidden} />
                </div>
                <span className="pastel-bento-sub">Setelah biaya &amp; diskon</span>
              </button>

              <button
                type="button"
                className="pastel-bento-card tone-2"
                onClick={() =>
                  setDetailModal({
                    title: 'Biaya Operasional',
                    formula: 'Pengeluaran operasional toko (laci + luar laci)',
                    rows: [
                      {
                        label: 'Biaya dari uang laci',
                        value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}`,
                      },
                      {
                        label: 'Biaya luar laci / pribadi',
                        value: `Rp ${new Intl.NumberFormat('id-ID').format(Math.max(0, ringkasanData.expensesOperational - ringkasanData.expensesLaciTotal))}`,
                      },
                      {
                        label: 'Total biaya operasional',
                        value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesOperational)}`,
                        isHighlight: true,
                      },
                    ],
                    note: 'Hanya menampilkan biaya operasional toko (tanpa diskon manual). Modal pembelian barang dipisahkan di menu Laporan.',
                  })
                }
              >
                <span className="pastel-bento-icon-pill is-rose">
                  <KPIStateIcon kind="expense" active={ringkasanData.expensesOperational > 0} />
                </span>
                <span className="pastel-bento-label">Biaya Operasional</span>
                <div className="pastel-bento-value">
                  <MoneyDisplay amount={ringkasanData.expensesOperational} size="lg" privacyHidden={privacyHidden} />
                </div>
                <span className="pastel-bento-sub">Operasional toko</span>
              </button>

              <button
                type="button"
                className="pastel-bento-card tone-3"
                onClick={() =>
                  setDetailModal({
                    title: 'Nilai Stok Toko',
                    formula: 'Σ (sisa stok per barang × harga jual satuan)',
                    rows: [
                      {
                        label: 'Total fisik tersedia',
                        value: `${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalAvailableUnits)} pcs`,
                      },
                      {
                        label: 'Potensi jual jika habis terjual',
                        value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalRetailInventoryValue)}`,
                        isHighlight: true,
                      },
                    ],
                    note: 'Nilai jual fisik stok di toko pada akhir rentang tanggal terpilih. Analisa modal persediaan terpisah di divisi modal pada menu Laporan.',
                  })
                }
              >
                <span
                  className={`pastel-bento-icon-pill is-amber${
                    laporanAsOfEngine.depositCertainty !== 'PASTI' ? ' is-attention' : ''
                  }`}
                >
                  <KPIStateIcon
                    kind="stock"
                    needsAttention={laporanAsOfEngine.depositCertainty !== 'PASTI'}
                    active={laporanAsOfEngine.totalAvailableUnits > 0}
                  />
                </span>
                <span className="pastel-bento-label">Nilai Stok Toko</span>
                <div className="pastel-bento-value">
                  <MoneyDisplay
                    amount={laporanAsOfEngine.totalRetailInventoryValue}
                    size="lg"
                    privacyHidden={privacyHidden}
                  />
                </div>
                <span className="pastel-bento-sub tabular-nums">
                  {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalAvailableUnits)} pcs · Potensi jual
                </span>
              </button>

              <button type="button" className="pastel-bento-card tone-4" onClick={onOpenCekStok}>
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
          </ScrollReveal>

          {/* Aktivitas Terbaru (Single Card with Dividers + Swipe/Multi-Select Void) */}
          <ScrollReveal yOffset={12} staggerIndex={3} immediate>
            <div className="home-activity-head">
              <div className="home-activity-title-group">
                <h3 className="home-activity-title">Aktivitas Terbaru</h3>
                <span
                  className="home-activity-count-meta tabular-nums"
                  aria-label={`${historyInSelectedRange.length} catatan`}
                >
                  · {historyInSelectedRange.length}
                </span>
              </div>
              <div className="home-activity-head-actions">
                {historyInSelectedRange.some((it) => Boolean(it.rawId && it.recordType)) && (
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
                  onClick={() => onNavigate('riwayat')}
                  aria-label={`Lihat semua aktivitas (${allHistoryItems.length})`}
                >
                  <span>Semua</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="home-activity-card bento-card">
              {historyInSelectedRange.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--muted)' }}>
                  <SakalaCompanionSpot
                    variant="empty"
                    mood="curious"
                    size={72}
                    tips={[
                      'Belum ada transaksi di tanggal ini.',
                      'Ketuk tombol di bawah untuk mulai mencatat.',
                    ]}
                    action={
                      <button
                        type="button"
                        className="btn btn-primary home-empty-cta"
                        onClick={() => onOpenCatatSheet('BELANJA')}
                      >
                        <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
                        <span>Catat Transaksi</span>
                      </button>
                    }
                  />
                </div>
              ) : (
                historyInSelectedRange.slice(0, 3).map((item) => {
                  const isLockedByPeriod = Boolean(item.isLockedByPeriod);
                  const voidTarget: HistoryCancellationTarget | null =
                    !isLockedByPeriod && item.rawId && item.recordType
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
                            correctionTarget: isLockedByPeriod ? undefined : item.correctionTarget,
                            cancelEntryAction: isLockedByPeriod
                              ? undefined
                              : voidTarget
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
                          <span
                            className={`home-activity-dot ${
                              item.type === 'cek stok' || item.type === 'jasa' || item.type === 'setoran'
                                ? 'in'
                                : item.type === 'biaya' || item.type === 'rusak'
                                ? 'out'
                                : 'neutral'
                            }`}
                          >
                            {item.type === 'belanja' && <SolarBagCheckBoldDuotone size={16} />}
                            {item.type === 'cek stok' && <SolarBoxBoldDuotone size={16} />}
                            {item.type === 'setoran' && <SolarWalletMoneyBoldDuotone size={16} />}
                            {item.type === 'jasa' && <SolarWadOfMoneyBoldDuotone size={16} />}
                            {item.type === 'biaya' && <SolarBillListBoldDuotone size={16} />}
                            {item.type === 'rusak' && <SolarDangerTriangleBoldDuotone size={16} />}
                            {item.type !== 'belanja' &&
                              item.type !== 'cek stok' &&
                              item.type !== 'setoran' &&
                              item.type !== 'jasa' &&
                              item.type !== 'biaya' &&
                              item.type !== 'rusak' && <SolarHistoryBoldDuotone size={16} />}
                          </span>
                          <span className="home-activity-info">
                            <span className="home-activity-name">{item.summary}</span>
                            <span className="home-activity-meta">
                              {item.typeLabel}
                              {item.isSample ? ' · Contoh' : ''} · {formatRelativeTime(item.time)}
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
                              {privacyHidden && item.nominalText.includes('Rp')
                                ? 'Rp ••••••'
                                : item.nominalText}
                            </strong>
                          );
                        })()}
                      </button>
                    </SwipeableItemCard>
                  );
                })
              )}
            </div>
          </ScrollReveal>
        </>
      )}
    </div>
  );
}
