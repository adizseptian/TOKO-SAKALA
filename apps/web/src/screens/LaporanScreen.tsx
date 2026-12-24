import { Suspense, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react';
import {
  SolarShareLinear,
  SolarShieldCheckLinear,
  SolarWalletMoneyBoldDuotone,
} from '@/components/icons/SolarFocusIcons';
import type { ApiEvent } from '@/api/client';
import type { ForensicAuditReport } from '@/domain/forensic-audit';
import type { DateRangePeriodSummary, StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ClosedPeriodRecord, TokoSakalaPayload } from '@/storage';
import { SolarCalendarIcon } from '@/components/icons/SolarIcons';
import { KPIStateIcon } from '@/components/ui/animated-icons';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import { scrollToTopSafe } from '@/utils/motion';
import type { SetoranScreenProps } from '@/screens/SetoranScreen';
import {
  type DetailModalState,
  type ProductItem,
  type UnifiedHistoryItem,
} from '@/screens/appShared';

const ReportsChartCard = lazyWithRetry(() =>
  import('@/components/ui/ReportsChartCard').then((m) => ({ default: m.ReportsChartCard }))
);
const PeriodManagementPanel = lazyWithRetry(() =>
  import('@/components/PeriodManagementPanel').then((m) => ({ default: m.PeriodManagementPanel }))
);
const SetoranScreen = lazyWithRetry(() =>
  import('@/screens/SetoranScreen').then((m) => ({ default: m.SetoranScreen }))
);

export interface LaporanScreenProps {
  laporanTab: 'RINGKASAN' | 'SETORAN_MITRA';
  setLaporanTab: Dispatch<SetStateAction<'RINGKASAN' | 'SETORAN_MITRA'>>;
  showTutupKoreksi?: boolean;
  setShowTutupKoreksi?: Dispatch<SetStateAction<boolean>>;
  ringkasanPeriod: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN';
  setRingkasanPeriod: Dispatch<SetStateAction<'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN'>>;
  ringkasanAnchorDate: string;
  setRingkasanAnchorDate: Dispatch<SetStateAction<string>>;
  computeSteppedAnchorDate: (direction: -1 | 1) => string;
  canStepForwardAnchorDate: boolean;
  laporanPeriodCapsuleLabel: string;
  setShowRingkasanDatePicker: Dispatch<SetStateAction<boolean>>;
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  ledgerEvents: ApiEvent[];
  ringkasanRange?: { start: string; end: string };
  ringkasanData: DateRangePeriodSummary;
  laporanAsOfEngine: StoreFinancialSummary;
  historyInLaporanRange: UnifiedHistoryItem[];
  privacyHidden: boolean;
  serverDataLoaded: boolean;
  hasRecordedStock: (productId: string) => boolean;
  handleShareReport: () => void | Promise<void>;
  onOpenExport?: () => void;
  onNavigateToRiwayat?: () => void;
  setDetailModal: Dispatch<SetStateAction<DetailModalState | null>>;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  onPeriodClosed?: (closedPeriod: ClosedPeriodRecord) => void;
  onNavigateToStockCheck?: () => void;
  forensicReport?: ForensicAuditReport;
  setoranProps?: Omit<SetoranScreenProps, 'onOpenTutupKoreksi' | 'tutupKoreksiButtonRef'>;
}

const fmtIdr = (value: number) => new Intl.NumberFormat('id-ID').format(Math.round(value));

export function LaporanScreen({
  laporanTab,
  setLaporanTab,
  showTutupKoreksi,
  setShowTutupKoreksi,
  ringkasanPeriod,
  setRingkasanPeriod,
  ringkasanAnchorDate,
  setRingkasanAnchorDate,
  computeSteppedAnchorDate,
  canStepForwardAnchorDate,
  laporanPeriodCapsuleLabel,
  setShowRingkasanDatePicker,
  docPayload,
  catalogList,
  ledgerEvents,
  ringkasanRange,
  ringkasanData,
  laporanAsOfEngine,
  historyInLaporanRange,
  privacyHidden,
  serverDataLoaded,
  hasRecordedStock,
  handleShareReport,
  onNavigateToRiwayat,
  setDetailModal,
  executeSaveTransaction,
  onPeriodClosed,
  onNavigateToStockCheck,
  forensicReport,
  setoranProps,
}: LaporanScreenProps) {
  const [showSlab1, setShowSlab1] = useState(false);
  const [showSlab2, setShowSlab2] = useState(false);
  const [showSlab3, setShowSlab3] = useState(false);
  const [showModalDivision, setShowModalDivision] = useState(false);
  const [showTransactionsSection, setShowTransactionsSection] = useState(false);
  const [showForensicSection, setShowForensicSection] = useState(false);
  const [showAllRangeTransactions, setShowAllRangeTransactions] = useState(false);
  const [internalShowTutupKoreksi, setInternalShowTutupKoreksi] = useState(false);
  const tutupKoreksiTriggerRef = useRef<HTMLButtonElement | null>(null);

  const isTutupKoreksiOpen = showTutupKoreksi ?? internalShowTutupKoreksi;
  const updateShowTutupKoreksi = (next: boolean) => {
    if (setShowTutupKoreksi) {
      setShowTutupKoreksi(next);
    } else {
      setInternalShowTutupKoreksi(next);
    }
  };

  const openTutupKoreksi = () => {
    updateShowTutupKoreksi(true);
    scrollToTopSafe();
  };

  const closeTutupKoreksi = () => {
    updateShowTutupKoreksi(false);
    scrollToTopSafe();
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        tutupKoreksiTriggerRef.current?.focus();
      });
    }
  };

  useEffect(() => {
    if (laporanTab !== 'SETORAN_MITRA' || !isTutupKoreksiOpen || typeof window === 'undefined') {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      closeTutupKoreksi();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const rangeStartMs = ringkasanRange ? Date.parse(ringkasanRange.start) : null;
  const rangeEndMs = ringkasanRange ? Date.parse(ringkasanRange.end) : null;
  const rangeOtherIncomes = (docPayload.otherIncomes || []).filter((inc) => {
    if (rangeStartMs === null || rangeEndMs === null) return true;
    const t = Date.parse(inc.occurredAt);
    return t >= rangeStartMs && t <= rangeEndMs;
  });

  const periodHasCashActivity = ringkasanData.depositsTotal > 0 || ringkasanData.ownerWithdrawalsTotal > 0;
  const periodHasAnyActivity =
    historyInLaporanRange.length > 0 ||
    ringkasanData.depositsTotal > 0 ||
    ringkasanData.omzetBersih.min !== 0 ||
    ringkasanData.saldoAkhirToko !== 0;
  const hasKnownCogs = laporanAsOfEngine.cogsKnown > 0;
  const ownerProfitEstimation =
    hasKnownCogs && laporanAsOfEngine.labaSetelahModal ? laporanAsOfEngine.labaSetelahModal : null;

  const saldoStatusLabel =
    laporanAsOfEngine.depositCertainty !== 'PASTI'
      ? 'Perlu cek'
      : !periodHasAnyActivity
      ? 'Kosong'
      : 'Pasti';
  const saldoStatusTone =
    laporanAsOfEngine.depositCertainty !== 'PASTI'
      ? 'warning'
      : !periodHasAnyActivity
      ? ''
      : 'success';

  const depositStatusSummary =
    !periodHasCashActivity && ringkasanData.expectedDeposit === 0
      ? 'Belum ada setor'
      : ringkasanData.depositDiscrepancy === 0
      ? 'Cocok'
      : ringkasanData.depositDiscrepancy < 0
      ? `Kurang Rp ${fmtIdr(Math.abs(ringkasanData.depositDiscrepancy))}`
      : `Lebih Rp ${fmtIdr(ringkasanData.depositDiscrepancy)}`;

  const depositStatusShort =
    !periodHasCashActivity && ringkasanData.expectedDeposit === 0
      ? 'Belum setor'
      : ringkasanData.depositDiscrepancy === 0
      ? 'Cocok'
      : ringkasanData.depositDiscrepancy < 0
      ? 'Kurang'
      : 'Lebih';

  const depositStatusTone =
    !periodHasCashActivity && ringkasanData.expectedDeposit === 0
      ? (periodHasAnyActivity ? 'warning' : '')
      : ringkasanData.depositDiscrepancy === 0
      ? 'success'
      : ringkasanData.depositDiscrepancy < 0
      ? 'danger'
      : 'info';

  return (
    <div className="screen-reveal laporan-screen-stack is-compact">
      {/* Sub-tab Laporan: Ringkasan vs Setoran Mitra */}
      <div className="segmented-tabs-bar laporan-main-tabs">
        <button
          type="button"
          className={`segmented-tab-btn ${laporanTab === 'RINGKASAN' ? 'active' : ''}`}
          aria-pressed={laporanTab === 'RINGKASAN'}
          onClick={() => {
            updateShowTutupKoreksi(false);
            setLaporanTab('RINGKASAN');
          }}
        >
          Ringkasan
        </button>
        <button
          type="button"
          className={`segmented-tab-btn ${laporanTab === 'SETORAN_MITRA' ? 'active' : ''}`}
          aria-pressed={laporanTab === 'SETORAN_MITRA'}
          onClick={() => {
            updateShowTutupKoreksi(false);
            setLaporanTab('SETORAN_MITRA');
          }}
        >
          Setoran Mitra
        </button>
      </div>

      {laporanTab === 'RINGKASAN' ? (
        <>
          {/* Compact Period & Scale Panel */}
          <div className="laporan-top-panel is-compact">
            <div className="laporan-period-capsule" role="group" aria-label="Navigasi periode laporan">
              <button
                type="button"
                className="laporan-period-arrow"
                aria-label="Periode sebelumnya"
                onClick={() => setRingkasanAnchorDate(computeSteppedAnchorDate(-1))}
              >
                <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="laporan-period-center-btn"
                onClick={() => setShowRingkasanDatePicker(true)}
                aria-label="Pilih tanggal acuan ringkasan"
              >
                <SolarCalendarIcon size={15} color="var(--brand-tint-text)" />
                <span className="laporan-period-center-text">{laporanPeriodCapsuleLabel}</span>
              </button>
              <button
                type="button"
                className="laporan-period-arrow"
                aria-label="Periode berikutnya"
                disabled={!canStepForwardAnchorDate}
                onClick={() => setRingkasanAnchorDate(computeSteppedAnchorDate(1))}
              >
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="segmented-tabs-bar laporan-scale-tabs">
              {(['HARI', 'MINGGU', 'BULAN', 'TAHUN'] as const).map((p) => {
                const label = p === 'HARI' ? 'Hari' : p === 'MINGGU' ? 'Minggu' : p === 'BULAN' ? 'Bulan' : 'Tahun';
                return (
                  <button
                    key={p}
                    type="button"
                    className={`segmented-tab-btn laporan-scale-tab-btn ${ringkasanPeriod === p ? 'active' : ''}`}
                    aria-pressed={ringkasanPeriod === p}
                    onClick={() => setRingkasanPeriod(p)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Head Bar (PDF/Excel lives once in top app header) */}
          <div className="laporan-head-bar is-compact">
            <h2 className="laporan-laba-title">Ringkasan</h2>
            <div className="laporan-head-actions">
              <button
                type="button"
                className="laporan-guide-inline-btn"
                onClick={() => setDetailModal({
                  title: 'Cara Baca Angka Laporan',
                  formula: 'Murni transaksi Mitra ↔ Owner, terpisah dari analisa modal',
                  rows: [
                    { label: 'Potensi jual total stok', value: 'Stok berjalan pada periode × harga jual satuan' },
                    { label: 'Omzet bersih', value: 'Potensi jual total stok + Pemasukan − Biaya − Diskon manual − Rusak − Sisa' },
                    { label: 'Saldo Akhir Toko', value: 'Omzet bersih − Setoran mitra (boleh positif maupun minus)' },
                    { label: 'Diskon manual', value: 'Ditampilkan terpisah; dihitung dari Biaya / Pengeluaran (berlaku kapan saja)' },
                    { label: 'Uang Kas di Tangan', value: 'Setoran mitra − pengambilan pribadi (prive)' },
                    { label: 'Tutup & Selisih Periode', value: 'Selesai per siklus/periode, tidak terbawa ke periode berikutnya' },
                  ],
                  note: 'Modal pembelian barang tidak pernah dicampur ke target setoran mitra maupun Uang Kas di Tangan.',
                })}
              >
                <Info size={14} strokeWidth={1.75} color="var(--brand-tint-text)" aria-hidden="true" />
                <span>Panduan</span>
              </button>
              <button
                type="button"
                className="laporan-bagikan-btn laporan-bagikan-compact-btn"
                onClick={handleShareReport}
              >
                <SolarShareLinear size={14} strokeWidth={1.85} />
                <span>Bagikan</span>
              </button>
            </div>
          </div>

          {/* HERO KPI DECK: Beranda Pastel Bento KPI Style (Pure Mitra ↔ Owner) */}
          <div className="pastel-bento-grid laporan-kpi-grid">
            <button
              type="button"
              className="pastel-bento-card tone-1 laporan-kpi-card"
              onClick={() => setDetailModal({
                title: 'Saldo Akhir Toko',
                formula: 'Omzet bersih − Setoran mitra',
                rows: [
                  { label: 'Potensi jual total stok', value: `+Rp ${fmtIdr(ringkasanData.totalStockRetailPotential)}` },
                  ...(ringkasanData.otherIncomeTotal > 0
                    ? [{ label: 'Pemasukan tambahan', value: `+Rp ${fmtIdr(ringkasanData.otherIncomeTotal)}` }]
                    : []),
                  { label: 'Biaya operasional', value: `-Rp ${fmtIdr(ringkasanData.expensesOperational)}`, isNegative: ringkasanData.expensesOperational > 0 },
                  ...(ringkasanData.discountTotal.max > 0
                    ? [{ label: 'Diskon manual', value: `-Rp ${fmtIdr(ringkasanData.discountTotal.max)}`, isNegative: true }]
                    : []),
                  ...(ringkasanData.damageLossRetailTotal > 0
                    ? [{ label: 'Barang rusak', value: `-Rp ${fmtIdr(ringkasanData.damageLossRetailTotal)}`, isNegative: true }]
                    : []),
                  { label: 'Sisa barang', value: `-Rp ${fmtIdr(ringkasanData.sisaBarangRetail)}`, isNegative: ringkasanData.sisaBarangRetail > 0 },
                  { label: 'Omzet bersih', value: `Rp ${fmtIdr(ringkasanData.omzetBersih.min)}` },
                  { label: 'Setoran mitra (periode)', value: `-Rp ${fmtIdr(ringkasanData.depositsTotal)}`, isNegative: ringkasanData.depositsTotal > 0 },
                  { label: 'Saldo Akhir Toko (Omzet − Setoran)', value: `${ringkasanData.saldoAkhirToko < 0 ? '−' : ''}Rp ${fmtIdr(Math.abs(ringkasanData.saldoAkhirToko))}`, isHighlight: true, isNegative: ringkasanData.saldoAkhirToko < 0 },
                ],
                note: 'Saldo akhir toko = Omzet bersih − Setoran mitra (boleh positif maupun minus) dan tidak terbawa ke periode berikutnya.',
              })}
            >
              <div className="laporan-kpi-top">
                <span className={`pastel-bento-icon-pill ${ringkasanData.saldoAkhirToko < 0 ? 'is-rose' : laporanAsOfEngine.depositCertainty !== 'PASTI' ? 'is-attention' : 'is-indigo'}`}>
                  <KPIStateIcon
                    kind="revenue"
                    active={ringkasanData.saldoAkhirToko > 0}
                    size={16}
                  />
                </span>
                <span className={`laporan-kpi-badge ${saldoStatusTone ? `is-${saldoStatusTone}` : ''}`}>
                  {saldoStatusLabel}
                </span>
              </div>
              <span className="pastel-bento-label">Saldo Akhir Toko</span>
              <div className={`pastel-bento-value ${ringkasanData.saldoAkhirToko > 0 ? 'is-positive' : ringkasanData.saldoAkhirToko < 0 ? 'is-negative' : ''}`}>
                {!privacyHidden && ringkasanData.omzetBersih.min !== ringkasanData.omzetBersih.max ? '≈ ' : ''}
                <MoneyDisplay amount={ringkasanData.saldoAkhirToko} size="lg" privacyHidden={privacyHidden} />
              </div>
              <span className="pastel-bento-sub tabular-nums">
                Omzet: <MoneyDisplay amount={ringkasanData.omzetBersih.min} size="inline" privacyHidden={privacyHidden} />
              </span>
            </button>

            <button
              type="button"
              className="pastel-bento-card tone-4 laporan-kpi-card"
              onClick={() => setDetailModal({
                title: 'Uang Kas di Tangan (Periode)',
                formula: 'Setoran Mitra (periode) − Pengambilan pribadi (prive)',
                rows: [
                  { label: 'Setoran Mitra (periode)', value: `+Rp ${fmtIdr(ringkasanData.depositsTotal)}` },
                  { label: 'Pengambilan pribadi (prive)', value: `-Rp ${fmtIdr(ringkasanData.ownerWithdrawalsTotal)}`, isNegative: ringkasanData.ownerWithdrawalsTotal > 0 },
                  { label: 'Uang Kas di Tangan', value: `Rp ${fmtIdr(ringkasanData.cashInHandPure)}`, isHighlight: true },
                ],
                note: 'Murni arus kas Mitra → Owner pada periode terpilih. Modal belanja barang tidak dipotongkan di sini (lihat Analisa Modal di bawah).',
              })}
            >
              <div className="laporan-kpi-top">
                <span className={`pastel-bento-icon-pill ${ringkasanData.depositDiscrepancy < 0 ? 'is-attention' : 'is-emerald'}`}>
                  <SolarWalletMoneyBoldDuotone size={16} />
                </span>
                <span className={`laporan-kpi-badge ${depositStatusTone ? `is-${depositStatusTone}` : ''}`}>
                  {depositStatusShort}
                </span>
              </div>
              <span className="pastel-bento-label">Uang Kas di Tangan</span>
              <div className="pastel-bento-value">
                <MoneyDisplay amount={ringkasanData.cashInHandPure} size="lg" privacyHidden={privacyHidden} />
              </div>
              <span className="pastel-bento-sub tabular-nums">
                Setoran: <MoneyDisplay amount={ringkasanData.depositsTotal} size="inline" privacyHidden={privacyHidden} />
              </span>
            </button>
          </div>

          {/* Chart Card (collapses to 1 compact strip when no transactions exist) */}
          <Suspense fallback={<div className="laporan-chart-strip-skeleton" />}>
            <ReportsChartCard
              docPayload={docPayload}
              catalog={catalogList}
              anchorDateKey={ringkasanAnchorDate}
              period={ringkasanPeriod}
              range={ringkasanRange}
              privacyHidden={privacyHidden}
            />
          </Suspense>

          {/* Compact Collapsible Detail Accordions */}
          <div className="laporan-accordion-stack">
            {/* SLAB 1: Omzet & Saldo */}
            <section className={`laporan-group-slab laporan-accordion-slab ${showSlab1 ? 'is-expanded' : ''}`} aria-label="Ringkasan omzet dan saldo akhir toko">
              <button
                type="button"
                className="laporan-accordion-trigger"
                aria-expanded={showSlab1}
                aria-controls="laporan-slab-1-body"
                onClick={() => setShowSlab1((prev) => !prev)}
              >
                <span className="laporan-accordion-title-wrap">
                  <span className="laporan-accordion-title">1. Omzet &amp; Saldo</span>
                </span>
                <span className="laporan-accordion-right">
                  <span className={`laporan-accordion-summary tabular-nums ${ringkasanData.saldoAkhirToko > 0 ? 'green' : ringkasanData.saldoAkhirToko < 0 ? 'red' : 'muted'}`}>
                    <MoneyDisplay amount={ringkasanData.saldoAkhirToko} size="inline" privacyHidden={privacyHidden} />
                  </span>
                  <ChevronDown size={16} className={`laporan-accordion-chevron ${showSlab1 ? 'is-open' : ''}`} aria-hidden="true" />
                </span>
              </button>

              {showSlab1 && (
                <div id="laporan-slab-1-body" className="laporan-accordion-body">
                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Potensi Jual Total Stok',
                      formula: 'Σ (total stok berjalan pada periode × harga jual satuan)',
                      rows: [
                        { label: 'Total unit stok berjalan', value: `${fmtIdr(ringkasanData.totalStockUnits)} pcs` },
                        { label: 'Potensi jual total stok', value: `Rp ${fmtIdr(ringkasanData.totalStockRetailPotential)}`, isHighlight: true },
                      ],
                      note: 'Mencakup stok bawaan awal periode ditambah stok masuk / belanja pada rentang waktu terpilih.',
                    })}
                  >
                    <span className="laporan-row-name">Potensi Jual Total Stok</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num green">
                        {ringkasanData.totalStockUnits > 0 ? `${fmtIdr(ringkasanData.totalStockUnits)} pcs · ` : ''}
                        <MoneyDisplay amount={ringkasanData.totalStockRetailPotential} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  {ringkasanData.discountTotal.max > 0 && (
                    <button
                      type="button"
                      className="laporan-row-btn"
                      onClick={() => setDetailModal({
                        title: 'Diskon Manual',
                        formula: 'Σ (catatan diskon di Biaya / Pengeluaran)',
                        rows: [
                          {
                            label: 'Total potongan diskon',
                            value: ringkasanData.discountTotal.min !== ringkasanData.discountTotal.max
                              ? `Rp ${fmtIdr(ringkasanData.discountTotal.min)} – Rp ${fmtIdr(ringkasanData.discountTotal.max)}`
                              : `Rp ${fmtIdr(ringkasanData.discountTotal.min)}`,
                            isHighlight: true,
                          },
                        ],
                        note: 'Diskon manual dicatat di menu Biaya / Pengeluaran (berlaku kapan saja, pilihan hari opsional) dan ditampilkan terpisah dari biaya operasional.',
                      })}
                    >
                      <span className="laporan-row-name">Diskon Manual</span>
                      <div className="laporan-row-value-group">
                        <span className="laporan-row-num red">
                          <MoneyDisplay amount={-ringkasanData.discountTotal.max} size="sm" privacyHidden={privacyHidden} />
                        </span>
                        <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Biaya Operasional',
                      formula: 'Biaya dari laci kasir + Biaya luar laci / pribadi',
                      rows: [
                        { label: 'Biaya dari laci kasir', value: `Rp ${fmtIdr(ringkasanData.expensesLaciTotal)}` },
                        { label: 'Biaya luar laci / pribadi', value: `Rp ${fmtIdr(Math.max(0, ringkasanData.expensesOperational - ringkasanData.expensesLaciTotal))}` },
                        { label: 'Total biaya operasional', value: `Rp ${fmtIdr(ringkasanData.expensesOperational)}`, isHighlight: true },
                      ],
                      note: 'Menampilkan biaya operasional toko saja. Diskon manual ditampilkan pada baris tersendiri.',
                    })}
                  >
                    <span className="laporan-row-name">Biaya Operasional</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ringkasanData.expensesOperational > 0 ? 'red' : 'muted'}`}>
                        <MoneyDisplay amount={ringkasanData.expensesOperational > 0 ? -ringkasanData.expensesOperational : 0} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  {ringkasanData.otherIncomeTotal > 0 && (
                    <button
                      type="button"
                      className="laporan-row-btn"
                      onClick={() => setDetailModal({
                        title: 'Pemasukan Lain',
                        formula: 'Σ (nominal × jumlah kali) pada periode terpilih',
                        rows: rangeOtherIncomes.map((inc) => ({
                          label: `${inc.name} (${inc.quantity}x)`,
                          value: `+Rp ${fmtIdr(inc.totalAmount)}`,
                        })),
                        note: 'Pemasukan tambahan seperti jasa seduh mie, titipan, dll yang masuk ke kas toko.',
                      })}
                    >
                      <span className="laporan-row-name">Pemasukan Sampingan</span>
                      <div className="laporan-row-value-group">
                        <span className="laporan-row-num green">
                          <MoneyDisplay amount={ringkasanData.otherIncomeTotal} size="sm" showPlus privacyHidden={privacyHidden} />
                        </span>
                        <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Barang Rusak',
                      formula: 'Jumlah barang rusak pada periode × harga jual satuan',
                      rows: [
                        { label: 'Jumlah barang rusak (periode)', value: `${ringkasanData.damageUnits} pcs` },
                        { label: 'Nilai barang rusak', value: `Rp ${fmtIdr(ringkasanData.damageLossRetailTotal)}`, isHighlight: true },
                      ],
                      note: 'Mengurangi stok fisik rak dan dikurangkan dalam perhitungan omzet bersih.',
                    })}
                  >
                    <span className="laporan-row-name">Barang Rusak</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ringkasanData.damageUnits > 0 ? 'red' : 'muted'}`}>
                        {ringkasanData.damageUnits > 0 ? `${ringkasanData.damageUnits} pcs · ` : ''}
                        <MoneyDisplay amount={ringkasanData.damageLossRetailTotal > 0 ? -ringkasanData.damageLossRetailTotal : 0} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Sisa Barang (Akhir Rentang)',
                      formula: 'Σ (sisa stok fisik pada akhir rentang × harga jual satuan)',
                      rows: [
                        { label: 'Total sisa fisik', value: `${ringkasanData.sisaBarangUnits} pcs` },
                        { label: 'Nilai sisa barang', value: `-Rp ${fmtIdr(ringkasanData.sisaBarangRetail)}`, isHighlight: true, isNegative: ringkasanData.sisaBarangRetail > 0 },
                      ],
                      note: 'Nilai jual sisa barang yang belum terjual pada akhir rentang waktu terpilih.',
                    })}
                  >
                    <span className="laporan-row-name">Sisa Barang</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ringkasanData.sisaBarangRetail > 0 ? 'red' : 'muted'}`}>
                        {ringkasanData.sisaBarangUnits > 0 ? `${ringkasanData.sisaBarangUnits} pcs · ` : ''}
                        <MoneyDisplay amount={ringkasanData.sisaBarangRetail > 0 ? -ringkasanData.sisaBarangRetail : 0} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn highlight-row"
                    onClick={() => {
                      const breakdown = catalogList
                        .filter(
                          (item) =>
                            item.active !== false ||
                            hasRecordedStock(item.id) ||
                            Boolean(ringkasanData.soldUnitsByProduct[item.id]?.soldUnits) ||
                            Boolean(ringkasanData.soldUnitsByProduct[item.id]?.checkCount)
                        )
                        .map((item) => {
                          const prodRange = ringkasanData.soldUnitsByProduct[item.id];
                          const sold = prodRange?.soldUnits || 0;
                          const checkCount = prodRange?.checkCount || 0;
                          const prodGross = prodRange?.grossSales || 0;
                          const hasStock = hasRecordedStock(item.id);

                          let calculation = 'Belum dicek';
                          let total = 'Belum dicek';

                          if (!hasStock && checkCount === 0) {
                            calculation = 'Belum dicek';
                            total = 'Belum dicek';
                          } else if (sold === 0 && checkCount === 0) {
                            calculation = 'Tidak ada penjualan pada periode ini';
                            total = 'Rp 0';
                          } else if (checkCount === 1 && sold === 0) {
                            calculation = '1× cek fisik, 0 pcs terjual';
                            total = 'Rp 0';
                          } else {
                            calculation = `terjual ${sold} pcs × Rp ${fmtIdr(item.sellingPricePerUnit)}`;
                            total = `Rp ${fmtIdr(prodGross)}`;
                          }

                          return {
                            name: item.name,
                            calculation,
                            total,
                          };
                        });

                      setDetailModal({
                        title: 'Omzet Bersih / Setoran Seharusnya',
                        formula: 'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                        rows: [
                          { label: 'Potensi jual total stok', value: `+Rp ${fmtIdr(ringkasanData.totalStockRetailPotential)}` },
                          { label: 'Pemasukan tambahan', value: `+Rp ${fmtIdr(ringkasanData.otherIncomeTotal)}` },
                          { label: 'Biaya operasional', value: `-Rp ${fmtIdr(ringkasanData.expensesOperational)}`, isNegative: ringkasanData.expensesOperational > 0 },
                          { label: 'Diskon manual', value: `-Rp ${fmtIdr(ringkasanData.discountTotal.max)}`, isNegative: ringkasanData.discountTotal.max > 0 },
                          { label: 'Barang rusak', value: `-Rp ${fmtIdr(ringkasanData.damageLossRetailTotal)}`, isNegative: ringkasanData.damageLossRetailTotal > 0 },
                          { label: 'Sisa barang', value: `-Rp ${fmtIdr(ringkasanData.sisaBarangRetail)}`, isNegative: ringkasanData.sisaBarangRetail > 0 },
                          { label: 'Omzet Bersih', value: `Rp ${fmtIdr(ringkasanData.omzetBersih.min)}`, isHighlight: true, isNegative: ringkasanData.omzetBersih.min < 0 },
                        ],
                        showItemsLink: breakdown.length > 0,
                        itemsBreakdown: breakdown,
                      });
                    }}
                  >
                    <span className="laporan-row-name bold">Omzet Bersih</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ringkasanData.omzetBersih.min >= 0 ? 'green' : 'red'}`}>
                        {!privacyHidden && ringkasanData.omzetBersih.min !== ringkasanData.omzetBersih.max ? '≈ ' : ''}
                        <MoneyDisplay amount={ringkasanData.omzetBersih.min} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Setoran Mitra (Periode)',
                      formula: 'Total setoran mitra pada rentang periode terpilih',
                      rows: [
                        { label: 'Omzet bersih', value: `Rp ${fmtIdr(ringkasanData.omzetBersih.min)}` },
                        { label: 'Setoran mitra (periode)', value: `−Rp ${fmtIdr(ringkasanData.depositsTotal)}`, isNegative: ringkasanData.depositsTotal > 0 },
                        { label: 'Saldo Akhir Toko (Omzet − Setoran)', value: `${ringkasanData.saldoAkhirToko < 0 ? '−' : ''}Rp ${fmtIdr(Math.abs(ringkasanData.saldoAkhirToko))}`, isHighlight: true, isNegative: ringkasanData.saldoAkhirToko < 0 },
                      ],
                      note: 'Mengurangi Saldo Akhir Toko pada periode berjalan. Selisih setoran tidak terbawa ke periode berikutnya.',
                    })}
                  >
                    <span className="laporan-row-name">Setoran Mitra (Periode)</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ringkasanData.depositsTotal > 0 ? 'blue' : 'muted'}`}>
                        <MoneyDisplay amount={ringkasanData.depositsTotal > 0 ? -ringkasanData.depositsTotal : 0} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn highlight-row"
                    onClick={() => setDetailModal({
                      title: 'Saldo Akhir Toko',
                      formula: 'Omzet bersih − Setoran mitra',
                      rows: [
                        { label: 'Potensi jual total stok', value: `+Rp ${fmtIdr(ringkasanData.totalStockRetailPotential)}` },
                        { label: 'Pemasukan tambahan', value: `+Rp ${fmtIdr(ringkasanData.otherIncomeTotal)}` },
                        { label: 'Biaya operasional', value: `-Rp ${fmtIdr(ringkasanData.expensesOperational)}`, isNegative: ringkasanData.expensesOperational > 0 },
                        { label: 'Diskon manual', value: `-Rp ${fmtIdr(ringkasanData.discountTotal.max)}`, isNegative: ringkasanData.discountTotal.max > 0 },
                        { label: 'Barang rusak', value: `-Rp ${fmtIdr(ringkasanData.damageLossRetailTotal)}`, isNegative: ringkasanData.damageLossRetailTotal > 0 },
                        { label: 'Sisa barang', value: `-Rp ${fmtIdr(ringkasanData.sisaBarangRetail)}`, isNegative: ringkasanData.sisaBarangRetail > 0 },
                        { label: 'Omzet bersih', value: `Rp ${fmtIdr(ringkasanData.omzetBersih.min)}` },
                        { label: 'Setoran mitra (periode)', value: `-Rp ${fmtIdr(ringkasanData.depositsTotal)}`, isNegative: ringkasanData.depositsTotal > 0 },
                        { label: 'Saldo Akhir Toko (Omzet − Setoran)', value: `${ringkasanData.saldoAkhirToko < 0 ? '−' : ''}Rp ${fmtIdr(Math.abs(ringkasanData.saldoAkhirToko))}`, isHighlight: true, isNegative: ringkasanData.saldoAkhirToko < 0 },
                      ],
                      note: 'Saldo akhir toko = Omzet bersih − Setoran mitra (boleh positif maupun minus) dan tidak terbawa ke periode berikutnya.',
                    })}
                  >
                    <span className="laporan-row-name bold">Saldo Akhir Toko</span>
                    <div className="laporan-row-value-group">
                      <strong className={`laporan-row-num ${ringkasanData.saldoAkhirToko >= 0 ? 'green' : 'red'}`}>
                        {!privacyHidden && ringkasanData.omzetBersih.min !== ringkasanData.omzetBersih.max ? '≈ ' : ''}
                        <MoneyDisplay amount={ringkasanData.saldoAkhirToko} size="sm" privacyHidden={privacyHidden} />
                      </strong>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>
                </div>
              )}
            </section>

            {/* SLAB 2: Setoran & Kasir (Pure Mitra ↔ Owner) */}
            <section className={`laporan-group-slab laporan-accordion-slab ${showSlab2 ? 'is-expanded' : ''}`} aria-label="Rekonsiliasi kasir dan setoran">
              <button
                type="button"
                className="laporan-accordion-trigger"
                aria-expanded={showSlab2}
                aria-controls="laporan-slab-2-body"
                onClick={() => setShowSlab2((prev) => !prev)}
              >
                <span className="laporan-accordion-title-wrap">
                  <span className="laporan-accordion-title">2. Setoran &amp; Kasir</span>
                </span>
                <span className="laporan-accordion-right">
                  <span className={`laporan-accordion-summary tabular-nums ${ringkasanData.depositDiscrepancy < 0 ? 'red' : ringkasanData.depositDiscrepancy > 0 ? 'blue' : periodHasCashActivity ? 'green' : 'muted'}`}>
                    {depositStatusSummary}
                  </span>
                  <ChevronDown size={16} className={`laporan-accordion-chevron ${showSlab2 ? 'is-open' : ''}`} aria-hidden="true" />
                </span>
              </button>

              {showSlab2 && (
                <div id="laporan-slab-2-body" className="laporan-accordion-body">
                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Setoran Seharusnya',
                      formula: 'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                      rows: [
                        { label: 'Omzet bersih (target periode)', value: `Rp ${fmtIdr(ringkasanData.omzetBersih.min)}` },
                        { label: 'Setoran seharusnya (periode)', value: `Rp ${fmtIdr(ringkasanData.expectedDeposit)}`, isHighlight: true },
                        { label: 'Sisa kewajiban siklus aktif', value: `Rp ${fmtIdr(laporanAsOfEngine.remainingDeposit)}` },
                      ],
                      note: 'Selisih setoran periode sebelumnya atau periode berstatus Tutup Periode tidak terbawa ke periode berikutnya.',
                    })}
                  >
                    <span className="laporan-row-name">Setoran Seharusnya</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num">
                        <MoneyDisplay amount={ringkasanData.expectedDeposit} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Setoran Mitra',
                      formula: 'Total uang setoran yang diterima pada periode terpilih',
                      rows: [
                        { label: 'Setoran Mitra (periode)', value: `Rp ${fmtIdr(ringkasanData.depositsTotal)}`, isHighlight: true },
                        { label: 'Sisa belum disetor saat ini', value: `Rp ${fmtIdr(laporanAsOfEngine.remainingDeposit)}` },
                      ],
                      note: 'Kelebihan atau kekurangan setoran hanya bersifat informasional pada periode berjalan.',
                    })}
                  >
                    <span className="laporan-row-name">Setoran Mitra</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num">
                        <MoneyDisplay amount={ringkasanData.depositsTotal} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Selisih Setoran (Periode)',
                      formula: 'Setoran Mitra (periode) − Setoran Seharusnya (periode)',
                      rows: [
                        { label: 'Setoran Mitra (periode)', value: `Rp ${fmtIdr(ringkasanData.depositsTotal)}` },
                        { label: 'Setoran seharusnya (periode)', value: `-Rp ${fmtIdr(ringkasanData.expectedDeposit)}`, isNegative: true },
                        {
                          label: 'Selisih periode (informasional)',
                          value: `${ringkasanData.depositDiscrepancy < 0 ? 'Kurang' : ringkasanData.depositDiscrepancy > 0 ? 'Lebih' : 'Cocok'} Rp ${fmtIdr(Math.abs(ringkasanData.depositDiscrepancy))}`,
                          isHighlight: true,
                          isNegative: ringkasanData.depositDiscrepancy < 0,
                        },
                      ],
                      note: 'Selisih lebih maupun kurang tidak memengaruhi setoran periode berikutnya.',
                    })}
                  >
                    <span className="laporan-row-name">Selisih Setoran</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ringkasanData.depositDiscrepancy < 0 ? 'red' : ringkasanData.depositDiscrepancy > 0 ? 'blue' : 'green'}`}>
                        {ringkasanData.depositDiscrepancy < 0
                          ? `Kurang Rp ${fmtIdr(Math.abs(ringkasanData.depositDiscrepancy))}`
                          : ringkasanData.depositDiscrepancy > 0
                          ? `Lebih Rp ${fmtIdr(ringkasanData.depositDiscrepancy)}`
                          : 'Rp 0 (Cocok)'}
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  {ringkasanData.ownerWithdrawalsTotal > 0 && (
                    <button
                      type="button"
                      className="laporan-row-btn"
                      onClick={() => setDetailModal({
                        title: 'Pengambilan Pribadi (Prive)',
                        formula: 'Total penarikan kas oleh pemilik pada periode terpilih',
                        rows: [
                          { label: 'Prive pemilik (periode)', value: `-Rp ${fmtIdr(ringkasanData.ownerWithdrawalsTotal)}`, isHighlight: true, isNegative: true },
                        ],
                      })}
                    >
                      <span className="laporan-row-name">Pengambilan Pribadi (Prive)</span>
                      <div className="laporan-row-value-group">
                        <span className="laporan-row-num red">
                          <MoneyDisplay amount={-ringkasanData.ownerWithdrawalsTotal} size="sm" privacyHidden={privacyHidden} />
                        </span>
                        <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    className="laporan-row-btn highlight-row"
                    onClick={() => setDetailModal({
                      title: 'Uang Kas di Tangan (Periode)',
                      formula: 'Setoran diterima (periode) − Pengambilan pribadi (prive)',
                      rows: [
                        { label: 'Setoran diterima (periode)', value: `+Rp ${fmtIdr(ringkasanData.depositsTotal)}` },
                        { label: 'Pengambilan pribadi (prive)', value: `-Rp ${fmtIdr(ringkasanData.ownerWithdrawalsTotal)}`, isNegative: ringkasanData.ownerWithdrawalsTotal > 0 },
                        { label: 'Uang Kas di Tangan', value: `Rp ${fmtIdr(ringkasanData.cashInHandPure)}`, isHighlight: true },
                      ],
                      note: 'Murni uang kas dari Mitra ke Owner pada periode terpilih. Belanja modal stok dicatat terpisah di Analisa Modal.',
                    })}
                  >
                    <span className="laporan-row-name bold">Uang Kas di Tangan</span>
                    <div className="laporan-row-value-group">
                      <strong className="laporan-row-num">
                        <MoneyDisplay amount={ringkasanData.cashInHandPure} size="sm" privacyHidden={privacyHidden} />
                      </strong>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>
                </div>
              )}
            </section>

            {/* SLAB 3: Stok Rak (Physical & Retail Value — Zero Modal) */}
            <section className={`laporan-group-slab laporan-accordion-slab ${showSlab3 ? 'is-expanded' : ''}`} aria-label="Posisi fisik stok barang">
              <button
                type="button"
                className="laporan-accordion-trigger"
                aria-expanded={showSlab3}
                aria-controls="laporan-slab-3-body"
                onClick={() => setShowSlab3((prev) => !prev)}
              >
                <span className="laporan-accordion-title-wrap">
                  <span className="laporan-accordion-title">3. Stok Rak</span>
                </span>
                <span className="laporan-accordion-right">
                  <span className="laporan-accordion-summary tabular-nums green">
                    {laporanAsOfEngine.totalAvailableUnits} pcs ·{' '}
                    <MoneyDisplay amount={laporanAsOfEngine.totalRetailInventoryValue} size="sm" privacyHidden={privacyHidden} />
                  </span>
                  <ChevronDown size={16} className={`laporan-accordion-chevron ${showSlab3 ? 'is-open' : ''}`} aria-hidden="true" />
                </span>
              </button>

              {showSlab3 && (
                <div id="laporan-slab-3-body" className="laporan-accordion-body">
                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Total Fisik Tersedia',
                      formula: 'Akumulasi sisa stok seluruh barang toko',
                      rows: [
                        { label: 'Total stok barang', value: `${laporanAsOfEngine.totalAvailableUnits} pcs`, isHighlight: true },
                      ],
                    })}
                  >
                    <span className="laporan-row-name">Total Fisik Tersedia</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num">{laporanAsOfEngine.totalAvailableUnits} pcs</span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn highlight-row"
                    onClick={() => setDetailModal({
                      title: 'Nilai Jual Stok di Toko',
                      formula: 'Σ (sisa stok per barang × harga jual satuan)',
                      rows: [
                        { label: 'Total fisik tersedia', value: `${laporanAsOfEngine.totalAvailableUnits} pcs` },
                        { label: 'Nilai jual jika habis terjual', value: `Rp ${fmtIdr(laporanAsOfEngine.totalRetailInventoryValue)}`, isHighlight: true },
                      ],
                      note: 'Nilai jual stok otomatis menyesuaikan setiap kali stok bertambah atau terjual.',
                    })}
                  >
                    <span className="laporan-row-name bold">Nilai Jual Stok di Toko</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num green">
                        <MoneyDisplay amount={laporanAsOfEngine.totalRetailInventoryValue} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>
                </div>
              )}
            </section>

            {/* Analisa Modal (Terpisah total dari Mitra ↔ Owner) */}
            <section className={`laporan-group-slab laporan-accordion-slab ${showModalDivision ? 'is-expanded' : ''}`} aria-label="Analisa modal terpisah">
              <button
                type="button"
                className="laporan-accordion-trigger"
                aria-expanded={showModalDivision}
                aria-controls="laporan-modal-division-body"
                onClick={() => setShowModalDivision((prev) => !prev)}
              >
                <span className="laporan-accordion-title-wrap">
                  <span className="laporan-accordion-title">Analisa Modal</span>
                </span>
                <span className="laporan-accordion-right">
                  <span className="laporan-group-tag">Terpisah</span>
                  <ChevronDown size={16} className={`laporan-accordion-chevron ${showModalDivision ? 'is-open' : ''}`} aria-hidden="true" />
                </span>
              </button>

              {showModalDivision && (
                <div id="laporan-modal-division-body" className="laporan-accordion-body">
                  <div className="laporan-group-head">
                    <h3 className="laporan-group-title">Divisi Analisa Untung by Modal (Khusus)</h3>
                  </div>
                  <p className="sakala-prose-note sakala-prose-note--inset">
                    Terpisah · Tidak memengaruhi transaksi harian maupun target setoran mitra.
                  </p>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Belanja / Restok (Periode)',
                      formula: 'Total belanja stok pada periode terpilih (kas toko + uang pribadi)',
                      rows: [
                        { label: 'Belanja dari kas toko', value: `Rp ${fmtIdr(ringkasanData.purchasesFromSetoran)}` },
                        { label: 'Belanja uang pribadi', value: `Rp ${fmtIdr(ringkasanData.purchasesTotal - ringkasanData.purchasesFromSetoran)}` },
                        { label: 'Total belanja periode', value: `Rp ${fmtIdr(ringkasanData.purchasesTotal)}`, isHighlight: true },
                      ],
                      note: 'Catatan modal pembelian terpisah dan tidak memotong hitungan Uang Kas di Tangan pada ringkasan Mitra ↔ Owner.',
                    })}
                  >
                    <span className="laporan-row-name">Belanja / Restok (Periode)</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num muted">
                        <MoneyDisplay amount={ringkasanData.purchasesTotal} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Nilai Modal Persediaan',
                      formula: 'Σ stok tersedia × modal rata-rata per barang',
                      rows: [
                        { label: 'Nilai modal persediaan', value: laporanAsOfEngine.knownInventoryValue > 0 ? `Rp ${fmtIdr(laporanAsOfEngine.knownInventoryValue)}` : 'Belum diisi (opsional)', isHighlight: true },
                      ],
                    })}
                  >
                    <span className="laporan-row-name">Nilai Modal Persediaan</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num">
                        <MoneyDisplay amount={laporanAsOfEngine.knownInventoryValue} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Modal Barang Terjual (Kumulatif)',
                      formula: 'Σ unit terjual × modal per pcs yang diketahui',
                      rows: [
                        {
                          label: 'Modal barang terjual',
                          value: hasKnownCogs ? `Rp ${fmtIdr(laporanAsOfEngine.cogsKnown)}` : 'Belum diisi (opsional)',
                          isHighlight: true,
                        },
                        {
                          label: 'Nilai modal barang rusak',
                          value: laporanAsOfEngine.damageLossTotal > 0 ? `Rp ${fmtIdr(laporanAsOfEngine.damageLossTotal)}` : 'Rp 0',
                        },
                      ],
                    })}
                  >
                    <span className="laporan-row-name">Modal Barang Terjual</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${hasKnownCogs ? 'red' : 'muted'}`}>
                        {hasKnownCogs ? (
                          <MoneyDisplay amount={-laporanAsOfEngine.cogsKnown} size="sm" privacyHidden={privacyHidden} />
                        ) : (
                          'Belum diisi'
                        )}
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Belanja dari Kas Toko (Kumulatif)',
                      formula: 'Saldo Akhir Toko kumulatif − Belanja bersumber kas toko',
                      rows: [
                        { label: 'Belanja dari kas toko', value: `-Rp ${fmtIdr(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                        { label: 'Belanja uang pribadi', value: `Rp ${fmtIdr(laporanAsOfEngine.totalPurchases - laporanAsOfEngine.purchasesFromSetoran)}` },
                        { label: 'Sisa dana belanja setelah saldo akhir', value: `Rp ${fmtIdr(laporanAsOfEngine.sisaDanaBelanjaUntung)}`, isHighlight: true },
                      ],
                      note: 'Khusus melacak pemakaian kas untuk restok di luar perhitungan setoran mitra.',
                    })}
                  >
                    <span className="laporan-row-name">Belanja Kas Toko (Kumulatif)</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num muted">
                        <MoneyDisplay amount={laporanAsOfEngine.purchasesFromSetoran} size="sm" privacyHidden={privacyHidden} />
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="laporan-row-btn highlight-row"
                    onClick={() => setDetailModal({
                      title: 'Estimasi Keuntungan Pemilik (Opsional)',
                      formula: 'Saldo Akhir Toko kumulatif − modal barang terjual (bila diisi)',
                      rows: [
                        { label: 'Saldo Akhir Toko periode aktif', value: `${laporanAsOfEngine.saldoAkhirToko < 0 ? '−' : '+'}Rp ${fmtIdr(Math.abs(laporanAsOfEngine.saldoAkhirToko))}` },
                        {
                          label: 'Modal barang terjual (opsional)',
                          value: hasKnownCogs
                            ? `-Rp ${fmtIdr(laporanAsOfEngine.cogsKnown)}`
                            : 'Belum diisi (opsional)',
                          isNegative: hasKnownCogs,
                        },
                        {
                          label: 'Estimasi keuntungan pemilik',
                          value: ownerProfitEstimation
                            ? `Rp ${fmtIdr(ownerProfitEstimation.min)}`
                            : 'Belum dapat dihitung',
                          isHighlight: true,
                        },
                      ],
                      note: 'Modal barang boleh tidak diisi dan tidak pernah digabungkan ke setoran mitra.',
                    })}
                  >
                    <span className="laporan-row-name bold">Estimasi Keuntungan Pemilik (Opsional)</span>
                    <div className="laporan-row-value-group">
                      <span className={`laporan-row-num ${ownerProfitEstimation && ownerProfitEstimation.min < 0 ? 'red' : ownerProfitEstimation ? 'green' : 'muted'}`}>
                        {ownerProfitEstimation ? (
                          <MoneyDisplay amount={ownerProfitEstimation.min} size="sm" privacyHidden={privacyHidden} />
                        ) : (
                          'Belum diisi (opsional)'
                        )}
                      </span>
                      <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                    </div>
                  </button>
                </div>
              )}
            </section>

            {/* Transaksi Periode Terpilih */}
            <section className={`laporan-group-slab laporan-accordion-slab ${showTransactionsSection ? 'is-expanded' : ''}`} aria-label="Transaksi periode terpilih">
              <button
                type="button"
                className="laporan-accordion-trigger"
                aria-expanded={showTransactionsSection}
                aria-controls="laporan-range-tx-body"
                onClick={() => setShowTransactionsSection((prev) => !prev)}
              >
                <span className="laporan-accordion-title-wrap">
                  <span className="laporan-accordion-title">Transaksi</span>
                </span>
                <span className="laporan-accordion-right">
                  <span className="laporan-group-tag tabular-nums">
                    {historyInLaporanRange.length} catatan
                  </span>
                  <ChevronDown size={16} className={`laporan-accordion-chevron ${showTransactionsSection ? 'is-open' : ''}`} aria-hidden="true" />
                </span>
              </button>

              {showTransactionsSection && (
                <div id="laporan-range-tx-body" className="laporan-accordion-body">
                  <p className="sakala-prose-note sakala-prose-note--inset">
                    Hanya menampilkan catatan pada rentang {laporanPeriodCapsuleLabel} (di luar periode yang sudah ditutup).
                  </p>

                  {historyInLaporanRange.length === 0 ? (
                    <div className="laporan-empty-range-msg">
                      Belum ada transaksi pada rentang waktu ini.
                    </div>
                  ) : (
                    <>
                      {(showAllRangeTransactions ? historyInLaporanRange : historyInLaporanRange.slice(0, 8)).map((item) => {
                        const timeFormatted = Number.isFinite(item.timeMs)
                          ? new Intl.DateTimeFormat('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(item.timeMs))
                          : '';
                        const isExpenseLike =
                          item.type === 'biaya' || item.type === 'prive' || item.type === 'rusak' || item.type === 'belanja';
                        const isPositiveLike =
                          item.type === 'jasa' || item.type === 'setoran' || item.type === 'cek stok';
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="laporan-row-btn"
                            onClick={() =>
                              setDetailModal({
                                title: item.detailTitle,
                                formula: item.detailFormula || 'Catatan transaksi periode terpilih',
                                rows: item.detailRows,
                                note: item.detailNote,
                              })
                            }
                          >
                            <div className="laporan-tx-main">
                              <span className="laporan-row-name laporan-tx-title">
                                {item.summary}
                              </span>
                              <span className="laporan-tx-sub tabular-nums">
                                {item.typeLabel}{timeFormatted ? ` · ${timeFormatted}` : ''}
                              </span>
                            </div>
                            <div className="laporan-row-value-group">
                              <span className={`laporan-row-num ${isExpenseLike ? 'red' : isPositiveLike ? 'green' : ''}`}>
                                {privacyHidden && item.nominal > 0 ? 'Rp ••••••' : item.nominalText}
                              </span>
                              <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                            </div>
                          </button>
                        );
                      })}

                      {(historyInLaporanRange.length > 8 || onNavigateToRiwayat) && (
                        <div className="laporan-range-tx-footer">
                          {historyInLaporanRange.length > 8 && (
                            <button
                              type="button"
                              className="laporan-bagikan-btn laporan-tx-footer-btn"
                              onClick={() => setShowAllRangeTransactions((prev) => !prev)}
                            >
                              <span>
                                {showAllRangeTransactions
                                  ? 'Ringkas daftar'
                                  : `Lihat semua (${historyInLaporanRange.length})`}
                              </span>
                            </button>
                          )}
                          {onNavigateToRiwayat && (
                            <button
                              type="button"
                              className="laporan-bagikan-btn laporan-tx-footer-btn"
                              onClick={onNavigateToRiwayat}
                            >
                              <span>Buka Riwayat →</span>
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Audit Data */}
            {forensicReport && (
              <>
                {forensicReport.findings.length > 0 && !showForensicSection && (
                  <SakalaCompanionSpot
                    variant="strip"
                    mood="nudge"
                    tone="warning"
                    size={38}
                    kicker="Pemberitahu Audit"
                    tips={[
                      `SAKA menemukan ${forensicReport.findings.length} catatan audit data (${forensicReport.criticalCount > 0 ? `${forensicReport.criticalCount} kritis` : 'perlu cek'}) agar pembukuan tetap konsisten.`,
                      'Ketuk Buka Temuan di sebelah kanan untuk meninjau daftarnya.',
                    ]}
                    action={
                      <button
                        type="button"
                        className="sakala-companion-strip-btn"
                        onClick={() => setShowForensicSection(true)}
                      >
                        Buka Temuan
                      </button>
                    }
                  />
                )}
                <section className={`laporan-group-slab laporan-accordion-slab ${showForensicSection ? 'is-expanded' : ''}`} aria-label="Audit forensik data">
                  <button
                    type="button"
                    className="laporan-accordion-trigger"
                    aria-expanded={showForensicSection}
                    aria-controls="laporan-audit-body"
                    onClick={() => setShowForensicSection((prev) => !prev)}
                  >
                    <span className="laporan-accordion-title-wrap">
                      {forensicReport.findings.length === 0 ? (
                        <SolarShieldCheckLinear size={15} strokeWidth={2} style={{ color: 'var(--green)' }} />
                      ) : (
                        <AlertTriangle
                          size={15}
                          color={forensicReport.criticalCount > 0 ? 'var(--red)' : 'var(--amber)'}
                          aria-hidden="true"
                        />
                      )}
                      <span className="laporan-accordion-title">Audit Data</span>
                    </span>
                    <span className="laporan-accordion-right">
                      <span className={`laporan-group-tag tabular-nums ${forensicReport.status === 'BERSIH' ? 'is-clean' : ''}`}>
                        {forensicReport.status === 'BERSIH'
                          ? `Bersih (${forensicReport.totalRecordsChecked})`
                          : forensicReport.status === 'ANOMALI_KRITIS'
                          ? `${forensicReport.criticalCount} Kritis`
                          : `${forensicReport.warningCount} Perlu Cek`}
                      </span>
                      <ChevronDown size={16} className={`laporan-accordion-chevron ${showForensicSection ? 'is-open' : ''}`} aria-hidden="true" />
                    </span>
                  </button>

                  {showForensicSection && (
                    <div id="laporan-audit-body" className="laporan-accordion-body">
                      <p className="laporan-audit-note">
                        {forensicReport.totalRecordsChecked} catatan diperiksa
                        {forensicReport.findings.length === 0 ? ' · semua catatan konsisten' : ''}
                        {forensicReport.quarantinedCount > 0 ? ` · ${forensicReport.quarantinedCount} dikarantina dari kalkulasi` : ''}.
                      </p>
                      {forensicReport.findings.length > 0 && (
                        <div className="laporan-audit-list">
                          {forensicReport.findings.map((finding) => (
                            <div key={finding.id} className="laporan-audit-item">
                              <div className={`laporan-audit-item-title ${finding.severity === 'CRITICAL' ? 'is-critical' : ''}`}>
                                [{finding.code}] {finding.title}{finding.quarantined ? ' (Dikarantina)' : ''}
                              </div>
                              <div className="laporan-audit-item-msg">{finding.message}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </>
      ) : isTutupKoreksiOpen || !setoranProps ? (
        <ScrollReveal yOffset={10}>
          <div className="laporan-subview-stack">
            {setoranProps && (
              <div className="laporan-subview-bar">
                <button
                  type="button"
                  className="laporan-subview-back-btn"
                  onClick={closeTutupKoreksi}
                >
                  <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Kembali ke Setoran Mitra</span>
                </button>
                <span className="laporan-subview-badge">Tutup dan Koreksi</span>
              </div>
            )}
            <Suspense fallback={<BentoCardSkeleton minHeight={180} lines={4} />}>
              <PeriodManagementPanel
                payload={docPayload}
                ledgerEvents={ledgerEvents}
                catalog={catalogList}
                serverDataLoaded={serverDataLoaded}
                onSave={executeSaveTransaction}
                onPeriodClosed={onPeriodClosed}
                onNavigateToStockCheck={onNavigateToStockCheck}
              />
            </Suspense>
          </div>
        </ScrollReveal>
      ) : (
        <Suspense fallback={<BentoCardSkeleton minHeight={240} lines={4} />}>
          <SetoranScreen
            {...setoranProps}
            onOpenTutupKoreksi={openTutupKoreksi}
            tutupKoreksiButtonRef={tutupKoreksiTriggerRef}
          />
        </Suspense>
      )}
    </div>
  );
}
