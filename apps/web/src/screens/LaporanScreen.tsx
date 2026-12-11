import { lazy, Suspense, type Dispatch, type SetStateAction } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Info,
  Share2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ApiEvent } from '@/api/client';
import type { DateRangePeriodSummary, StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ClosedPeriodRecord, TokoSakalaPayload } from '@/storage';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import {
  handleRoleButtonKeyDown,
  type DetailModalState,
  type ProductItem,
} from '@/screens/appShared';

const ReportsChartCard = lazy(() =>
  import('@/components/ui/ReportsChartCard').then((m) => ({ default: m.ReportsChartCard }))
);
const PeriodManagementPanel = lazy(() =>
  import('@/components/PeriodManagementPanel').then((m) => ({ default: m.PeriodManagementPanel }))
);

export interface LaporanScreenProps {
  laporanTab: 'RINGKASAN' | 'KELOLA';
  setLaporanTab: Dispatch<SetStateAction<'RINGKASAN' | 'KELOLA'>>;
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
  ringkasanData: DateRangePeriodSummary;
  laporanAsOfEngine: StoreFinancialSummary;
  privacyHidden: boolean;
  serverDataLoaded: boolean;
  hasRecordedStock: (productId: string) => boolean;
  handleShareReport: () => void | Promise<void>;
  onOpenExport?: () => void;
  setDetailModal: Dispatch<SetStateAction<DetailModalState | null>>;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  onPeriodClosed?: (closedPeriod: ClosedPeriodRecord) => void;
  onNavigateToStockCheck?: () => void;
}

export function LaporanScreen({
  laporanTab,
  setLaporanTab,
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
  ringkasanData,
  laporanAsOfEngine,
  privacyHidden,
  serverDataLoaded,
  hasRecordedStock,
  handleShareReport,
  onOpenExport,
  setDetailModal,
  executeSaveTransaction,
  onPeriodClosed,
  onNavigateToStockCheck,
}: LaporanScreenProps) {
  return (
    <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Sub-tab Laporan: Ringkasan vs Tutup & Koreksi */}
      <div className="segmented-tabs-bar" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 0 }}>
        <button
          type="button"
          className={`segmented-tab-btn ${laporanTab === 'RINGKASAN' ? 'active' : ''}`}
          aria-pressed={laporanTab === 'RINGKASAN'}
          onClick={() => setLaporanTab('RINGKASAN')}
        >
          Ringkasan
        </button>
        <button
          type="button"
          className={`segmented-tab-btn ${laporanTab === 'KELOLA' ? 'active' : ''}`}
          aria-pressed={laporanTab === 'KELOLA'}
          onClick={() => setLaporanTab('KELOLA')}
        >
          Tutup &amp; Koreksi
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

          <ScrollReveal immediate yOffset={8}>
            <Suspense fallback={<div className="reports-chart-card bento-card sakala-skeleton" style={{ minHeight: '220px' }} aria-hidden="true" />}>
              <ReportsChartCard
                docPayload={docPayload}
                catalog={catalogList}
                anchorDateKey={ringkasanAnchorDate}
                privacyHidden={privacyHidden}
              />
            </Suspense>
          </ScrollReveal>

          <div className="laporan-head-bar">
            <div className="laporan-head-title-group">
              <h2 className="laporan-laba-title">Laba rugi</h2>
              <button
                type="button"
                className="laporan-guide-inline-btn"
                onClick={() => setDetailModal({
                  title: 'Cara Baca Angka Laporan',
                  formula: 'Pemisahan penjualan harian, setoran mitra, dan catatan modal opsional',
                  rows: [
                    { label: 'Omzet bersih', value: 'Penjualan riil − diskon promosi' },
                    { label: 'Saldo Akhir Toko', value: 'Omzet bersih − biaya + pemasukan lain' },
                    { label: 'Target Setoran', value: 'Omzet bersih − biaya laci + pemasukan lain' },
                    { label: 'Uang Kas di Tangan', value: 'Setoran mitra − belanja kas − prive' },
                    { label: 'Catatan Modal (Opsional)', value: 'Info pemilik saja · bukan potongan setoran' },
                  ],
                  note: 'Modal barang tidak pernah digabungkan ke hitungan setoran mitra ke pemilik.',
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

          {/* HERO DECK: 2 Executive Anchor Cards */}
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
                formula: 'Omzet bersih − biaya operasional + pemasukan lain',
                rows: [
                  { label: 'Omzet bersih', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                  { label: 'Biaya operasional', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isNegative: true },
                  { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                  { label: 'Saldo Akhir Toko', value: ringkasanData.untungBersih ? `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung', isHighlight: true },
                ],
                note: 'Belum dipotong modal beli barang. Modal barang bersifat opsional untuk info pemilik dan tidak mengubah setoran.',
              })}
              style={{ cursor: 'pointer' }}
            >
              <div className="laporan-hero-top">
                <span className="laporan-hero-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <TrendingUp size={13} strokeWidth={1.75} color="var(--green)" />
                  <span>Saldo Akhir Toko</span>
                </span>
                <span className={`laporan-hero-badge ${laporanAsOfEngine.certainty === 'PASTI' ? 'success' : 'warning'}`}>
                  {laporanAsOfEngine.certainty === 'PASTI' ? 'Pasti' : 'Perlu cek'}
                </span>
              </div>
              <div className={`laporan-hero-val ${ringkasanData.untungBersih.min >= 0 ? 'green' : ''}`}>
                {ringkasanData.untungBersih ? (
                  <>
                    {!privacyHidden && ringkasanData.untungBersih.min !== ringkasanData.untungBersih.max ? '≈ ' : ''}
                    <MoneyDisplay amount={ringkasanData.untungBersih.min} size="lg" privacyHidden={privacyHidden} />
                  </>
                ) : (
                  'Belum pasti'
                )}
              </div>
              <div className="laporan-hero-meta">
                <span>
                  Omzet: <strong><MoneyDisplay amount={ringkasanData.untungKotor.min} size="sm" privacyHidden={privacyHidden} /></strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Biaya: <strong><MoneyDisplay amount={-ringkasanData.expensesTotal} size="sm" privacyHidden={privacyHidden} /></strong>
                </span>
              </div>
            </div>

            {/* Hero 2: Uang Kas di Tangan */}
            <div
              className="laporan-hero-card bento-card"
              onKeyDown={handleRoleButtonKeyDown}
              role="button"
              tabIndex={0}
              onClick={() => setDetailModal({
                title: 'Uang Kas di Tangan',
                formula: 'Setoran Mitra − Belanja dari setoran − Pengambilan pribadi',
                rows: [
                  { label: 'Setoran Mitra', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}` },
                  { label: 'Belanja dari setoran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                  { label: 'Pengambilan pribadi', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.ownerWithdrawalsTotal)}`, isNegative: true },
                  { label: 'Uang Kas di Tangan', value: laporanAsOfEngine.isCashInHandCalculable ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cashInHand)}` : 'Belum bisa dihitung', isHighlight: true },
                ],
                note: laporanAsOfEngine.isCashInHandCalculable ? undefined : 'Belum ada setoran kas yang diterima dari mitra.',
              })}
              style={{ cursor: 'pointer' }}
            >
              <div className="laporan-hero-top">
                <span className="laporan-hero-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Wallet size={13} strokeWidth={1.75} color="var(--blue)" />
                  <span>Uang Kas di Tangan</span>
                </span>
                <span className="laporan-hero-badge">
                  {!laporanAsOfEngine.isCashInHandCalculable
                    ? 'Belum ada setor'
                    : laporanAsOfEngine.depositDiscrepancy === 0
                    ? 'Cocok'
                    : laporanAsOfEngine.depositDiscrepancy < 0
                    ? 'Kurang'
                    : `Lebih Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.depositDiscrepancy)}`}
                </span>
              </div>
              <div className="laporan-hero-val">
                {laporanAsOfEngine.isCashInHandCalculable ? (
                  <MoneyDisplay amount={laporanAsOfEngine.cashInHand} size="lg" privacyHidden={privacyHidden} />
                ) : (
                  'Belum dihitung'
                )}
              </div>
              <div className="laporan-hero-meta">
                <span>
                  Setoran Mitra: <strong><MoneyDisplay amount={ringkasanData.depositsTotal} size="sm" privacyHidden={privacyHidden} /></strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Selisih: <strong>{laporanAsOfEngine.depositDiscrepancy === 0 ? (privacyHidden ? 'Rp ••••••' : 'Rp 0') : `${laporanAsOfEngine.depositDiscrepancy > 0 ? '+' : '−'}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(laporanAsOfEngine.depositDiscrepancy))}`}</strong>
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

            {/* Penjualan */}
            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => {
                const breakdown = catalogList.map(item => {
                  const prodStock = laporanAsOfEngine.stockByProduct.get(item.id);
                  const sold = prodStock?.unitsSold || 0;
                  const checkCount = prodStock?.checkCount || 0;
                  const hasStock = hasRecordedStock(item.id);

                  let calculation = 'Belum dicek';
                  let total = 'Belum dicek';

                  if (!hasStock || checkCount === 0) {
                    calculation = 'Belum dicek';
                    total = 'Belum dicek';
                  } else if (checkCount === 1 && sold === 0) {
                    calculation = 'Stok awal, belum ada pembanding';
                    total = 'Stok awal';
                  } else {
                    calculation = `terjual ${sold} pcs × Rp ${new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}`;
                    total = `Rp ${new Intl.NumberFormat('id-ID').format(sold * item.sellingPricePerUnit)}`;
                  }

                  return {
                    name: item.name,
                    calculation,
                    total,
                  };
                });

                setDetailModal({
                  title: 'Penjualan',
                  formula: 'Σ (terjual × harga jual)',
                  rows: [
                    { label: 'Penjualan terhitung', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}`, isHighlight: true },
                  ],
                  note: 'Dihitung dari selisih cek sisa fisik barang.',
                  showItemsLink: breakdown.length > 0,
                  itemsBreakdown: breakdown,
                });
              }}
            >
              <span className="laporan-row-name">Penjualan Kotor</span>
              <div className="laporan-row-value-group">
                <span className="laporan-row-num">
                  {!privacyHidden && ringkasanData.grossSales.min !== ringkasanData.grossSales.max ? '≈ ' : ''}
                  <MoneyDisplay amount={ringkasanData.grossSales.min} size="sm" privacyHidden={privacyHidden} />
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>

            {/* Diskon */}
            {ringkasanData.discountTotal.max > 0 && (
              <button
                type="button"
                className="laporan-row-btn"
                onClick={() => setDetailModal({
                  title: 'Diskon Hari Tertentu',
                  formula: 'Σ (pcs terjual saat diskon × potongan)',
                  rows: [
                    {
                      label: 'Total potongan diskon',
                      value: ringkasanData.discountTotal.min !== ringkasanData.discountTotal.max
                        ? `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.min)} – Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`
                        : `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.min)}`,
                      isHighlight: true,
                    },
                  ],
                  note: laporanAsOfEngine.hasDiscountReview
                    ? 'Kolom terjual saat diskon belum diisi pada saat cek sisa; diskon dihitung sebagai kisaran dengan status Perlu diperiksa.'
                    : 'Potongan harga khusus hari promosi toko.',
                })}
              >
                <span className="laporan-row-name">Diskon Promosi</span>
                <div className="laporan-row-value-group">
                  <span className="laporan-row-num red">
                    <MoneyDisplay amount={-ringkasanData.discountTotal.min} size="sm" privacyHidden={privacyHidden} />
                  </span>
                  <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
                </div>
              </button>
            )}

            {/* Omzet Bersih */}
            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Omzet Bersih',
                formula: 'Σ (terjual × harga jual) − Diskon',
                rows: [
                  { label: 'Penjualan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
                  { label: 'Diskon', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: true },
                  { label: 'Omzet bersih', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}`, isHighlight: true },
                ],
              })}
            >
              <span className="laporan-row-name bold">Omzet Bersih</span>
              <div className="laporan-row-value-group">
                <span className={`laporan-row-num ${ringkasanData.untungKotor.min >= 0 ? 'green' : 'red'}`}>
                  {!privacyHidden && ringkasanData.untungKotor.min !== ringkasanData.untungKotor.max ? '≈ ' : ''}
                  <MoneyDisplay amount={ringkasanData.untungKotor.min} size="sm" privacyHidden={privacyHidden} />
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>

            {/* Biaya Toko */}
            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Biaya Toko',
                formula: 'Total biaya operasional toko',
                rows: [
                  { label: 'Biaya dari laci kasir', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}` },
                  { label: 'Biaya lain / pribadi', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal - ringkasanData.expensesLaciTotal)}` },
                  { label: 'Total biaya toko', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isHighlight: true },
                ],
              })}
            >
              <span className="laporan-row-name">Biaya Operasional</span>
              <div className="laporan-row-value-group">
                <span className={`laporan-row-num ${ringkasanData.expensesTotal > 0 ? 'red' : 'muted'}`}>
                  <MoneyDisplay amount={ringkasanData.expensesTotal > 0 ? -ringkasanData.expensesTotal : 0} size="sm" privacyHidden={privacyHidden} />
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
                  formula: 'Σ (nominal × jumlah kali)',
                  rows: (docPayload.otherIncomes || []).map(inc => ({
                    label: `${inc.name} (${inc.quantity}x)`,
                    value: `+Rp ${new Intl.NumberFormat('id-ID').format(inc.totalAmount)}`,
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

            {/* Barang Rusak (Info Harga Jual) */}
            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Barang Rusak (Harga Jual)',
                formula: 'Jumlah barang rusak × harga jual satuan',
                rows: [
                  { label: 'Jumlah barang rusak', value: `${laporanAsOfEngine.damageUnits} pcs` },
                  { label: 'Nilai harga jual barang rusak', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.damageLossRetailTotal)}`, isHighlight: true },
                  { label: 'Nilai modal (jika diisi)', value: laporanAsOfEngine.damageLossTotal > 0 ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.damageLossTotal)}` : 'Opsional (belum diisi)' },
                ],
                note: 'Mengurangi stok fisik rak dan dihitung senilai harga jual sebagai pengurang acuan setelah biaya. Tidak otomatis menghapus selisih setoran kecuali mitra menyetor sesuai sisa penjualan.',
              })}
            >
              <span className="laporan-row-name">Barang Rusak (Info Harga Jual)</span>
              <div className="laporan-row-value-group">
                <span className={`laporan-row-num ${laporanAsOfEngine.damageUnits > 0 ? 'red' : 'muted'}`}>
                  {laporanAsOfEngine.damageUnits > 0 ? `${laporanAsOfEngine.damageUnits} pcs · ` : ''}
                  <MoneyDisplay amount={laporanAsOfEngine.damageLossRetailTotal > 0 ? -laporanAsOfEngine.damageLossRetailTotal : 0} size="sm" privacyHidden={privacyHidden} />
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
                formula: 'Omzet bersih − biaya operasional + pemasukan lain',
                rows: [
                  { label: 'Omzet bersih', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                  { label: 'Biaya operasional', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isNegative: true },
                  { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                  { label: 'Saldo Akhir Toko', value: ringkasanData.untungBersih ? `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung', isHighlight: true },
                ],
                note: 'Belum dipotong modal beli barang. Modal barang bersifat opsional untuk info keuntungan pemilik.',
              })}
            >
              <span className="laporan-row-name bold" style={{ fontSize: '13px' }}>Saldo Akhir Toko</span>
              <div className="laporan-row-value-group">
                <strong className={`laporan-row-num ${ringkasanData.untungBersih ? (ringkasanData.untungBersih.min >= 0 ? 'green' : 'red') : 'muted'}`} style={{ fontSize: '13.5px' }}>
                  {ringkasanData.untungBersih ? (
                    <>
                      {!privacyHidden && ringkasanData.untungBersih.min !== ringkasanData.untungBersih.max ? '≈ ' : ''}
                      <MoneyDisplay amount={ringkasanData.untungBersih.min} size="sm" privacyHidden={privacyHidden} />
                    </>
                  ) : (
                    'Belum pasti'
                  )}
                </strong>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>
          </div>
          </ScrollReveal>

          {/* SLAB 2: Kasir & Setoran */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">2. Rekonsiliasi Kasir &amp; Setoran</h3>
              <span className="laporan-group-tag">Arus Kas</span>
            </div>

            {/* Setoran Seharusnya */}
            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Setoran Seharusnya',
                formula: 'Kewajiban setoran kumulatif − setoran seharusnya sebelumnya',
                rows: [
                  { label: 'Penjualan sebelum diskon', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
                  { label: 'Potongan diskon (batas atas)', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: true },
                  { label: 'Omzet bersih (setelah diskon)', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                  { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                  { label: 'Pengeluaran uang laci', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}`, isNegative: true },
                  { label: 'Kewajiban setoran kumulatif', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cumulativeExpectedDeposit)}` },
                  { label: 'Setoran seharusnya sebelumnya', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.previousExpectedTotal)}`, isNegative: true },
                  { label: 'Kewajiban baru periode berjalan', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.runningExpectedDeposit)}` },
                  ...(laporanAsOfEngine.hasNewDepositDue || laporanAsOfEngine.previousExpectedTotal === 0
                    ? [{ label: 'Setoran seharusnya saat ini', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expectedDeposit)}`, isHighlight: true }]
                    : [{ label: 'Acuan setoran terakhir (tidak ada kewajiban baru)', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.lastDepositExpectedAmount)}`, isHighlight: true }]),
                ],
                note: 'Setoran periode berjalan adalah kewajiban kumulatif setelah dikurangi nilai seharusnya pada setoran sebelumnya.',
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
                formula: 'Total uang setoran yang telah diserahkan',
                rows: [
                  { label: 'Setoran Mitra', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}`, isHighlight: true },
                  { label: 'Sisa belum disetor', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.remainingDeposit)}` },
                ],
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
                title: 'Selisih Setoran',
                formula: 'Diterima − Seharusnya',
                rows: [
                  { label: 'Setoran Mitra', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}` },
                  { label: 'Setoran seharusnya', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cumulativeExpectedDeposit)}`, isNegative: true },
                  {
                    label: 'Selisih',
                    value: `${laporanAsOfEngine.depositDiscrepancy < 0 ? 'Kurang' : laporanAsOfEngine.depositDiscrepancy > 0 ? 'Lebih' : 'Cocok'} Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(laporanAsOfEngine.depositDiscrepancy))}`,
                    isHighlight: true,
                    isNegative: laporanAsOfEngine.depositDiscrepancy < 0,
                  },
                ],
              })}
            >
              <span className="laporan-row-name">Selisih Setoran</span>
              <div className="laporan-row-value-group">
                <span className={`laporan-row-num ${laporanAsOfEngine.depositDiscrepancy < 0 ? 'red' : laporanAsOfEngine.depositDiscrepancy > 0 ? 'blue' : 'green'}`}>
                  {laporanAsOfEngine.depositDiscrepancy < 0
                    ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(laporanAsOfEngine.depositDiscrepancy))}`
                    : laporanAsOfEngine.depositDiscrepancy > 0
                    ? `Lebih Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.depositDiscrepancy)}`
                    : 'Rp 0 (Cocok)'}
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>

            {/* Uang Kas di Tangan Row */}
            <button
              type="button"
              className="laporan-row-btn highlight-row"
              onClick={() => setDetailModal({
                title: 'Uang Kas di Tangan',
                formula: 'Setoran diterima − Belanja dari setoran − Pengambilan pribadi',
                rows: [
                  { label: 'Setoran diterima', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}` },
                  { label: 'Belanja dari setoran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                  { label: 'Pengambilan pribadi', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.ownerWithdrawalsTotal)}`, isNegative: true },
                  { label: 'Uang Kas di Tangan', value: laporanAsOfEngine.isCashInHandCalculable ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cashInHand)}` : 'Belum bisa dihitung', isHighlight: true },
                ],
                note: laporanAsOfEngine.isCashInHandCalculable ? undefined : 'Belum ada setoran kas yang diterima dari mitra.',
              })}
            >
              <span className="laporan-row-name bold" style={{ fontSize: '13px' }}>Uang Kas di Tangan</span>
              <div className="laporan-row-value-group">
                <strong className="laporan-row-num" style={{ fontSize: '13.5px' }}>
                  {laporanAsOfEngine.isCashInHandCalculable ? (
                    <MoneyDisplay amount={laporanAsOfEngine.cashInHand} size="sm" privacyHidden={privacyHidden} />
                  ) : (
                    'Belum dihitung'
                  )}
                </strong>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>
          </div>
          </ScrollReveal>

          {/* SLAB 3: Persediaan & Modal Belanja */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">3. Persediaan &amp; Modal Belanja</h3>
              <span className="laporan-group-tag">Stok &amp; Belanja</span>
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
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Modal Persediaan Barang',
                formula: 'Σ stok tersedia × modal rata-rata per barang',
                rows: [
                  { label: 'Nilai modal persediaan', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.knownInventoryValue)}`, isHighlight: true },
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
              className="laporan-row-btn highlight-row"
              onClick={() => setDetailModal({
                title: 'Nilai Jual Stok di Toko',
                formula: 'Σ (sisa stok per barang × harga jual satuan)',
                rows: [
                  { label: 'Total fisik tersedia', value: `${laporanAsOfEngine.totalAvailableUnits} pcs` },
                  { label: 'Nilai modal diketahui', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.knownInventoryValue)}` },
                  { label: 'Nilai jual jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalRetailInventoryValue)}`, isHighlight: true },
                ],
                note: 'Nilai jual stok otomatis menyesuaikan setiap kali Anda belanja restok atau menambah barang baru.',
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

            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Belanja dari Kas Toko',
                formula: 'Σ Belanja dengan sumber dana uang setoran toko',
                rows: [
                  { label: 'Total belanja kas toko', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isHighlight: true },
                ],
              })}
            >
              <span className="laporan-row-name">Belanja dari Kas Toko</span>
              <div className="laporan-row-value-group">
                <span className="laporan-row-num muted">
                  <MoneyDisplay amount={laporanAsOfEngine.purchasesFromSetoran > 0 ? -laporanAsOfEngine.purchasesFromSetoran : 0} size="sm" privacyHidden={privacyHidden} />
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              className="laporan-row-btn highlight-row"
              onClick={() => setDetailModal({
                title: 'Sisa Saldo Setelah Belanja Toko',
                formula: 'Saldo Akhir Toko − Belanja bersumber kas toko',
                rows: [
                  { label: 'Saldo Akhir Toko', value: ringkasanData.untungBersih ? `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung' },
                  { label: 'Belanja dari kas toko', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                  { label: 'Sisa saldo', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.sisaDanaBelanjaUntung)}`, isHighlight: true, isNegative: laporanAsOfEngine.sisaDanaBelanjaUntung < 0 },
                ],
                note: laporanAsOfEngine.sisaDanaBelanjaUntung < 0 ? 'Belanja toko melebihi saldo yang tersedia.' : undefined,
              })}
            >
              <span className="laporan-row-name bold">Sisa Saldo Setelah Belanja Toko</span>
              <div className="laporan-row-value-group">
                <span className={`laporan-row-num ${laporanAsOfEngine.sisaDanaBelanjaUntung < 0 ? 'red' : ''}`}>
                  <MoneyDisplay amount={laporanAsOfEngine.sisaDanaBelanjaUntung} size="sm" privacyHidden={privacyHidden} />
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Belanja dari Uang Pribadi',
                formula: 'Total belanja − Belanja dari uang toko',
                rows: [
                  { label: 'Belanja uang pribadi', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalPurchases - laporanAsOfEngine.purchasesFromSetoran)}`, isHighlight: true },
                ],
                note: 'Belanja yang ditalangi uang pribadi pemilik toko.',
              })}
            >
              <span className="laporan-row-name" style={{ color: 'var(--muted)' }}>Belanja Uang Pribadi (Info)</span>
              <div className="laporan-row-value-group">
                <span className="laporan-row-num muted">
                  <MoneyDisplay amount={laporanAsOfEngine.totalPurchases - laporanAsOfEngine.purchasesFromSetoran} size="sm" privacyHidden={privacyHidden} />
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>
          </div>
          </ScrollReveal>

          {/* SLAB 4: Catatan Modal & Keuntungan Pemilik (Opsional · Terpisah dari Setoran) */}
          <ScrollReveal yOffset={12}>
          <div className="laporan-group-slab">
            <div className="laporan-group-head">
              <h3 className="laporan-group-title">4. Catatan Modal &amp; Keuntungan Pemilik</h3>
              <span className="laporan-group-tag">Opsional</span>
            </div>
            <p style={{ margin: '10px 18px 4px', fontSize: '12px', color: 'var(--muted)', lineHeight: 1.45 }}>
              Pelengkap untuk info keuntungan pemilik saja. Tidak memengaruhi transaksi harian maupun target setoran mitra.
            </p>
            <button
              type="button"
              className="laporan-row-btn"
              onClick={() => setDetailModal({
                title: 'Estimasi Keuntungan Pemilik (Opsional)',
                formula: 'Saldo Akhir Toko kumulatif − modal barang terjual (bila diisi)',
                rows: [
                  { label: 'Saldo Akhir Toko kumulatif', value: `+Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.untungBersih?.min ?? 0)}` },
                  {
                    label: 'Modal barang terjual (opsional)',
                    value: laporanAsOfEngine.cogsKnown > 0
                      ? `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cogsKnown)}`
                      : 'Belum diisi (opsional)',
                    isNegative: laporanAsOfEngine.cogsKnown > 0,
                  },
                  {
                    label: 'Estimasi keuntungan pemilik',
                    value: laporanAsOfEngine.labaSetelahModal
                      ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.labaSetelahModal.min)}`
                      : 'Belum dapat dihitung',
                    isHighlight: true,
                  },
                ],
                note: 'Modal barang boleh tidak diisi dan tidak pernah digabungkan ke setoran mitra.',
              })}
            >
              <span className="laporan-row-name">Estimasi Keuntungan Pemilik (Opsional)</span>
              <div className="laporan-row-value-group">
                <span className={`laporan-row-num ${laporanAsOfEngine.labaSetelahModal && laporanAsOfEngine.labaSetelahModal.min < 0 ? 'red' : laporanAsOfEngine.labaSetelahModal ? 'green' : 'muted'}`}>
                  {laporanAsOfEngine.labaSetelahModal ? (
                    <MoneyDisplay amount={laporanAsOfEngine.labaSetelahModal.min} size="sm" privacyHidden={privacyHidden} />
                  ) : (
                    'Belum diisi (opsional)'
                  )}
                </span>
                <ChevronRight size={14} className="laporan-row-chevron" aria-hidden="true" />
              </div>
            </button>
          </div>
          </ScrollReveal>
        </>
      ) : (
        <ScrollReveal yOffset={10}>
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
        </ScrollReveal>
      )}
    </div>
  );
}
