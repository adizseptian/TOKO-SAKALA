import { lazy, Suspense, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileDown,
  Info,
  Share2,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ApiEvent } from '@/api/client';
import type { ForensicAuditReport } from '@/domain/forensic-audit';
import type { DateRangePeriodSummary, StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ClosedPeriodRecord, TokoSakalaPayload } from '@/storage';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import { scrollToTopSafe } from '@/utils/motion';
import type { SetoranScreenProps } from '@/screens/SetoranScreen';
import {
  handleRoleButtonKeyDown,
  type DetailModalState,
  type ProductItem,
  type UnifiedHistoryItem,
} from '@/screens/appShared';

const ReportsChartCard = lazy(() =>
  import('@/components/ui/ReportsChartCard').then((m) => ({ default: m.ReportsChartCard }))
);
const PeriodManagementPanel = lazy(() =>
  import('@/components/PeriodManagementPanel').then((m) => ({ default: m.PeriodManagementPanel }))
);
const SetoranScreen = lazy(() =>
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
  onOpenExport,
  onNavigateToRiwayat,
  setDetailModal,
  executeSaveTransaction,
  onPeriodClosed,
  onNavigateToStockCheck,
  forensicReport,
  setoranProps,
}: LaporanScreenProps) {
  const [showModalDivision, setShowModalDivision] = useState(false);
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
  const hasKnownCogs = laporanAsOfEngine.cogsKnown > 0;
  const ownerProfitEstimation =
    hasKnownCogs && laporanAsOfEngine.labaSetelahModal ? laporanAsOfEngine.labaSetelahModal : null;

  return (
    <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Sub-tab Laporan: Ringkasan vs Setoran Mitra */}
      <div className="segmented-tabs-bar" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 0 }}>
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
          {/* Unified Period & Scale Panel */}
          <div className="laporan-top-panel">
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
                <Calendar size={15} strokeWidth={1.75} color="var(--brand-tint-text)" aria-hidden="true" />
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {laporanPeriodCapsuleLabel}
                </span>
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

            <div className="segmented-tabs-bar" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 0 }}>
              {(['HARI', 'MINGGU', 'BULAN', 'TAHUN'] as const).map((p) => {
                const label = p === 'HARI' ? 'Hari' : p === 'MINGGU' ? 'Minggu' : p === 'BULAN' ? 'Bulan' : 'Tahun';
                return (
                  <button
                    key={p}
                    type="button"
                    className={`segmented-tab-btn ${ringkasanPeriod === p ? 'active' : ''}`}
                    aria-pressed={ringkasanPeriod === p}
                    onClick={() => setRingkasanPeriod(p)}
                    style={{ padding: '6px 4px', fontSize: '12px', minHeight: '44px' }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {!serverDataLoaded ? (
            <div aria-busy="true" aria-label="Memuat ringkasan laporan" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="reports-chart-card bento-card sakala-skeleton" style={{ minHeight: '220px' }} aria-hidden="true" />
              <div className="laporan-hero-deck" style={{ marginBottom: 0 }}>
                <div className="sakala-skeleton sakala-skeleton-bento" style={{ minHeight: '112px' }} />
                <div className="sakala-skeleton sakala-skeleton-bento" style={{ minHeight: '112px' }} />
              </div>
              <div className="sakala-skeleton sakala-skeleton-card" style={{ minHeight: '180px' }} />
            </div>
          ) : (
            <>
          <ScrollReveal immediate yOffset={8}>
            <Suspense fallback={<div className="reports-chart-card bento-card sakala-skeleton" style={{ minHeight: '220px' }} aria-hidden="true" />}>
              <ReportsChartCard
                docPayload={docPayload}
                catalog={catalogList}
                anchorDateKey={ringkasanAnchorDate}
                period={ringkasanPeriod}
                range={ringkasanRange}
                privacyHidden={privacyHidden}
              />
            </Suspense>
          </ScrollReveal>

          <div className="laporan-head-bar">
            <div className="laporan-head-title-group">
              <h2 className="laporan-laba-title">Ringkasan Operasional</h2>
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
            </div>
            <div className="laporan-head-actions">
              {onOpenExport && (
                <button
                  type="button"
                  className="laporan-bagikan-btn"
                  onClick={onOpenExport}
                  aria-label="Ekspor laporan PDF atau Excel"
                >
                  <FileDown size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>PDF / Excel</span>
                </button>
              )}
              <button
                type="button"
                className="laporan-bagikan-btn"
                onClick={handleShareReport}
              >
                <Share2 size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Bagikan</span>
              </button>
            </div>
          </div>

          {/* HERO DECK: 2 Executive Anchor Cards (Pure Mitra ↔ Owner) */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-hero-deck" style={{ marginBottom: 0 }}>
            {/* Hero 1: Saldo Akhir Toko */}
            <div
              className="laporan-hero-card bento-card"
              onKeyDown={handleRoleButtonKeyDown}
              role="button"
              tabIndex={0}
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
              style={{ cursor: 'pointer' }}
            >
              <div className="laporan-hero-top">
                <span className="laporan-hero-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <TrendingUp size={13} strokeWidth={1.75} color={ringkasanData.saldoAkhirToko < 0 ? 'var(--red)' : 'var(--green)'} />
                  <span>Saldo Akhir Toko</span>
                </span>
                <span className={`laporan-hero-badge ${laporanAsOfEngine.depositCertainty === 'PASTI' ? 'success' : 'warning'}`}>
                  {laporanAsOfEngine.depositCertainty === 'PASTI' ? 'Pasti' : 'Perlu cek'}
                </span>
              </div>
              <div className={`laporan-hero-val ${ringkasanData.saldoAkhirToko > 0 ? 'green' : ringkasanData.saldoAkhirToko < 0 ? 'red' : ''}`}>
                {!privacyHidden && ringkasanData.omzetBersih.min !== ringkasanData.omzetBersih.max ? '≈ ' : ''}
                <MoneyDisplay amount={ringkasanData.saldoAkhirToko} size="lg" privacyHidden={privacyHidden} />
              </div>
              <div className="laporan-hero-meta">
                <span>
                  Omzet: <strong><MoneyDisplay amount={ringkasanData.omzetBersih.min} size="sm" privacyHidden={privacyHidden} /></strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Setoran: <strong><MoneyDisplay amount={ringkasanData.depositsTotal} size="sm" privacyHidden={privacyHidden} /></strong>
                </span>
              </div>
            </div>

            {/* Hero 2: Uang Kas di Tangan (Pure Range Mitra -> Owner, Zero Modal) */}
            <div
              className="laporan-hero-card bento-card"
              onKeyDown={handleRoleButtonKeyDown}
              role="button"
              tabIndex={0}
              onClick={() => setDetailModal({
                title: 'Uang Kas di Tangan (Periode)',
                formula: 'Setoran Mitra (periode) − Pengambilan pribadi (prive)',
                rows: [
                  { label: 'Setoran Mitra (periode)', value: `+Rp ${fmtIdr(ringkasanData.depositsTotal)}` },
                  { label: 'Pengambilan pribadi (prive)', value: `-Rp ${fmtIdr(ringkasanData.ownerWithdrawalsTotal)}`, isNegative: ringkasanData.ownerWithdrawalsTotal > 0 },
                  { label: 'Uang Kas di Tangan', value: `Rp ${fmtIdr(ringkasanData.cashInHandPure)}`, isHighlight: true },
                ],
                note: 'Murni arus kas Mitra → Owner pada periode terpilih. Modal belanja barang tidak dipotongkan di sini (lihat Divisi Analisa Modal di bawah).',
              })}
              style={{ cursor: 'pointer' }}
            >
              <div className="laporan-hero-top">
                <span className="laporan-hero-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Wallet size={13} strokeWidth={1.75} color="var(--blue)" />
                  <span>Uang Kas di Tangan</span>
                </span>
                <span className="laporan-hero-badge">
                  {!periodHasCashActivity && ringkasanData.expectedDeposit === 0
                    ? 'Belum ada setor'
                    : ringkasanData.depositDiscrepancy === 0
                    ? 'Cocok'
                    : ringkasanData.depositDiscrepancy < 0
                    ? 'Kurang'
                    : `Lebih Rp ${fmtIdr(ringkasanData.depositDiscrepancy)}`}
                </span>
              </div>
              <div className="laporan-hero-val">
                <MoneyDisplay amount={ringkasanData.cashInHandPure} size="lg" privacyHidden={privacyHidden} />
              </div>
              <div className="laporan-hero-meta">
                <span>
                  Setoran Mitra: <strong><MoneyDisplay amount={ringkasanData.depositsTotal} size="sm" privacyHidden={privacyHidden} /></strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Selisih: <strong>{ringkasanData.depositDiscrepancy === 0 ? (privacyHidden ? 'Rp ••••••' : 'Rp 0') : `${ringkasanData.depositDiscrepancy > 0 ? '+' : '−'}Rp ${fmtIdr(Math.abs(ringkasanData.depositDiscrepancy))}`}</strong>
                </span>
              </div>
            </div>
          </div>
          </ScrollReveal>

          {/* SLAB 1: Penjualan & Saldo Akhir Toko */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">1. Penjualan &amp; Saldo Akhir Toko</h3>
              <span className="laporan-group-tag">Omzet &amp; Biaya</span>
            </div>

            {/* Potensi Jual Total Stok (basis omzet bersih & saldo akhir periode) */}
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

            {/* Diskon Manual */}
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

            {/* Biaya Operasional Murni */}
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

            {/* Pemasukan Lain */}
            {ringkasanData.otherIncomeTotal > 0 && (
              <button
                type="button"
                className="laporan-row-btn"
                onClick={() => setDetailModal({
                  title: 'Pemasukan Lain',
                  formula: 'Σ (nominal × jumlah kali) pada periode terpilih',
                  rows: rangeOtherIncomes.map(inc => ({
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

            {/* Barang Rusak */}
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

            {/* Sisa Barang */}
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

            {/* Omzet Bersih / Setoran Seharusnya */}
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

            {/* Setoran Mitra (Periode) */}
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

            {/* Saldo Akhir Toko Row */}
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
              <span className="laporan-row-name bold" style={{ fontSize: '13px' }}>Saldo Akhir Toko</span>
              <div className="laporan-row-value-group">
                <strong className={`laporan-row-num ${ringkasanData.saldoAkhirToko >= 0 ? 'green' : 'red'}`} style={{ fontSize: '13.5px' }}>
                  {!privacyHidden && ringkasanData.omzetBersih.min !== ringkasanData.omzetBersih.max ? '≈ ' : ''}
                  <MoneyDisplay amount={ringkasanData.saldoAkhirToko} size="sm" privacyHidden={privacyHidden} />
                </strong>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>
          </div>
          </ScrollReveal>

          {/* SLAB 2: Rekonsiliasi Kasir & Setoran (Pure Mitra ↔ Owner) */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">2. Rekonsiliasi Kasir &amp; Setoran</h3>
              <span className="laporan-group-tag">Mitra ↔ Owner</span>
            </div>

            {/* Setoran Seharusnya */}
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

            {/* Setoran Mitra */}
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

            {/* Selisih */}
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

            {/* Pengambilan Pribadi (Prive) */}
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

            {/* Uang Kas di Tangan Row (Pure Mitra -> Owner, Zero Modal) */}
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
                note: 'Murni uang kas dari Mitra ke Owner pada periode terpilih. Belanja modal stok dicatat terpisah di Divisi Analisa Modal.',
              })}
            >
              <span className="laporan-row-name bold" style={{ fontSize: '13px' }}>Uang Kas di Tangan</span>
              <div className="laporan-row-value-group">
                <strong className="laporan-row-num" style={{ fontSize: '13.5px' }}>
                  <MoneyDisplay amount={ringkasanData.cashInHandPure} size="sm" privacyHidden={privacyHidden} />
                </strong>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>
          </div>
          </ScrollReveal>

          {/* SLAB 3: Posisi Fisik Stok Barang (Pure Physical & Retail Stock Value — Zero Modal) */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">3. Posisi Fisik Stok Barang</h3>
              <span className="laporan-group-tag">Stok Rak</span>
            </div>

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
          </ScrollReveal>

          {/* DIVISI ANALISA UNTUNG BY MODAL (KHUSUS — TERPISAH TOTAL DARI MITRA ↔ OWNER) */}
          <ScrollReveal>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">Divisi Analisa Untung by Modal (Khusus)</h3>
              <span className="laporan-group-tag">Terpisah</span>
            </div>
            <p style={{ margin: '12px 18px 10px', fontSize: '12px', color: 'var(--muted)', lineHeight: 1.45 }}>
              Terpisah · Tidak memengaruhi transaksi harian maupun target setoran mitra.
            </p>
            <div style={{ padding: '0 18px 14px' }}>
              <button
                type="button"
                className="laporan-bagikan-btn"
                aria-expanded={showModalDivision}
                onClick={() => setShowModalDivision((prev) => !prev)}
                style={{ width: '100%', justifyContent: 'space-between', minHeight: '44px' }}
              >
                <span>{showModalDivision ? 'Tutup Analisa Modal' : 'Buka Analisa Modal'}</span>
                {showModalDivision ? (
                  <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>

            {showModalDivision && (
              <>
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
              </>
            )}
          </div>
          </ScrollReveal>

          {/* SLAB 4: Transaksi Periode Terpilih (Strictly scoped & excluding closed periods) */}
          <ScrollReveal yOffset={12}>
            <section className="laporan-group-slab" aria-label="Transaksi periode terpilih">
              <div className="laporan-group-head">
                <h3 className="laporan-group-title">4. Transaksi Periode Terpilih</h3>
                <span className="laporan-group-tag tabular-nums">
                  {historyInLaporanRange.length} catatan
                </span>
              </div>
              <p style={{ margin: '10px 18px 8px', fontSize: '12px', color: 'var(--muted)', lineHeight: 1.45 }}>
                Hanya menampilkan catatan pada rentang {laporanPeriodCapsuleLabel} (di luar periode yang sudah ditutup).
              </p>

              {historyInLaporanRange.length === 0 ? (
                <div style={{ padding: '14px 18px 18px', fontSize: '12.5px', color: 'var(--muted)' }}>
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
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <span className="laporan-row-name" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.summary}
                          </span>
                          <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', display: 'block', marginTop: '2px' }}>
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
                          className="laporan-bagikan-btn"
                          style={{ minHeight: '44px' }}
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
                          className="laporan-bagikan-btn"
                          style={{ minHeight: '44px' }}
                          onClick={onNavigateToRiwayat}
                        >
                          <span>Buka Riwayat →</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          </ScrollReveal>

          {forensicReport && (
            <ScrollReveal>
              <div className="laporan-group-slab">
                <div className="laporan-group-head">
                  <h3 className="laporan-group-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {forensicReport.findings.length === 0 ? (
                      <ShieldCheck size={15} color="var(--green)" aria-hidden="true" />
                    ) : (
                      <AlertTriangle
                        size={15}
                        color={forensicReport.criticalCount > 0 ? 'var(--red)' : 'var(--amber)'}
                        aria-hidden="true"
                      />
                    )}
                    <span>Audit Forensik Data</span>
                  </h3>
                  <span className="laporan-group-tag">
                    {forensicReport.status === 'BERSIH'
                      ? 'Bersih'
                      : forensicReport.status === 'ANOMALI_KRITIS'
                      ? `${forensicReport.criticalCount} Kritis`
                      : `${forensicReport.warningCount} Perlu Cek`}
                  </span>
                </div>
                <p style={{ margin: '12px 18px 10px', fontSize: '12px', color: 'var(--muted)', lineHeight: 1.45 }}>
                  {forensicReport.totalRecordsChecked} catatan diperiksa · {forensicReport.findings.length} temuan
                  {forensicReport.quarantinedCount > 0 ? ` · ${forensicReport.quarantinedCount} dikarantina dari kalkulasi` : ''}.
                </p>
                {forensicReport.findings.length > 0 && (
                  <>
                    <div style={{ padding: '0 18px 14px' }}>
                      <button
                        type="button"
                        className="laporan-bagikan-btn"
                        aria-expanded={showForensicSection}
                        onClick={() => setShowForensicSection((prev) => !prev)}
                        style={{ width: '100%', justifyContent: 'space-between', minHeight: '44px' }}
                      >
                        <span>{showForensicSection ? 'Tutup Rincian Audit' : `Lihat ${forensicReport.findings.length} Temuan Audit`}</span>
                        {showForensicSection ? (
                          <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {showForensicSection && (
                      <div style={{ padding: '0 18px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {forensicReport.findings.map((finding) => (
                          <div
                            key={finding.id}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '12px',
                              background: 'var(--surface-subtle)',
                              border: '1px solid var(--border-hairline)',
                              fontSize: '12px',
                              lineHeight: 1.4,
                            }}
                          >
                            <div style={{ fontWeight: 700, color: finding.severity === 'CRITICAL' ? 'var(--red)' : 'var(--ink)' }}>
                              [{finding.code}] {finding.title}{finding.quarantined ? ' (Dikarantina)' : ''}
                            </div>
                            <div style={{ color: 'var(--muted)', marginTop: '3px' }}>{finding.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </ScrollReveal>
          )}
            </>
          )}
        </>
      ) : isTutupKoreksiOpen || !setoranProps ? (
        <ScrollReveal yOffset={10}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
            <Suspense fallback={<div className="bento-card sakala-skeleton" style={{ minHeight: '180px' }} aria-hidden="true" />}>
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
        <Suspense fallback={<div className="bento-card sakala-skeleton" style={{ minHeight: '260px' }} aria-hidden="true" />}>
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
