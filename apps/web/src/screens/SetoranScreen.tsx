import { Suspense, type Dispatch, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type SetStateAction, type TouchEvent as ReactTouchEvent } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coins,
  Pencil,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { KineticAlertPulseIcon, KineticCashFlowIcon } from '@/components/ui/animated-icons';
import { InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import { showSakalaToast } from '@/components/ui/SakalaToast';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import type { CorrectionType } from '@/domain/correction-helpers';
import { buildReceiptDataForDepositCycle, type buildDepositCycles, type getDepositReadinessStatus } from '@/domain/deposit-cycles';
import { getLatestClosedPeriodDepositNotice } from '@/domain/period-close';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import { toLocalDateKey } from '@/utils/localDate';
import { prefersReducedMotion } from '@/utils/motion';
import {
  InfoButton,
  type DetailModalState,
  type ProductItem,
  type RiwayatFilter,
  type Screen,
  type SyncStatusState,
} from './appShared';

const SetoranCausalPanel = lazyWithRetry(() =>
  import('@/components/SetoranCausalPanel').then((m) => ({ default: m.SetoranCausalPanel }))
);
const CurrencyInput = lazyWithRetry(() =>
  import('@/components/micro/CurrencyInput').then((m) => ({ default: m.CurrencyInput }))
);
const SwipeToConfirm = lazyWithRetry(() =>
  import('@/components/micro/SwipeToConfirm').then((m) => ({ default: m.SwipeToConfirm }))
);
const OdometerCounter = lazyWithRetry(() =>
  import('@/components/micro/OdometerStepper').then((m) => ({ default: m.OdometerCounter }))
);

function HoldableQuickChip({
  active,
  onSelect,
  onHoldReset,
  children,
}: {
  active?: boolean;
  onSelect: () => void;
  onHoldReset: () => void;
  children: ReactNode;
}) {
  const { isPressed, isHolding, gestureProps } = useNativeGestures({
    onHold: onHoldReset,
  });

  return (
    <button
      type="button"
      className={`quick-amount-chip native-touch-surface ${active ? 'active' : ''} ${isPressed ? 'is-pressing' : ''} ${isHolding ? 'is-holding' : ''}`}
      onClick={onSelect}
      {...gestureProps}
    >
      {children}
    </button>
  );
}

export interface SetoranScreenProps {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  depositCycles: ReturnType<typeof buildDepositCycles>;
  depositReadiness: ReturnType<typeof getDepositReadinessStatus>;
  expectedAmount: number;
  receivedAmountInput: number | null;
  setReceivedAmountInput: Dispatch<SetStateAction<number | null>>;
  depositDate: string;
  depositDateIso: string;
  selectedDateTab: 'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL';
  setCustomDateInput: (val: string) => void;
  setShowDateModal: (open: boolean) => void;
  showDepositNoteInput: boolean;
  setShowDepositNoteInput: (open: boolean) => void;
  depositNote: string;
  setShowWithdrawModal: (open: boolean) => void;
  privacyHidden: boolean;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  setStokTab: (tab: 'KATALOG' | 'CEK') => void;
  setBiayaTab: (tab: 'PENGELUARAN' | 'PEMASUKAN') => void;
  setRiwayatFilter: (filter: RiwayatFilter) => void;
  navigateToScreen: (screen: Screen) => void;
  setDetailModal: (modal: DetailModalState | null) => void;
  openDirectCorrection: (target: { type: CorrectionType; targetId: string; title: string }) => void;
  saveExpenseRecord: (params: {
    description: string;
    amount: number;
    sourceMoney: 'LACI' | 'PRIBADI';
    occurredAt?: string;
    expenseCategory?: 'OPERASIONAL' | 'DISKON';
    discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  }) => Promise<boolean>;
  saveOtherIncomeRecord: (params: {
    name: string;
    nominal: number;
    quantity: number;
    notes?: string;
    occurredAt?: string;
  }) => Promise<boolean>;
  requestVoidOperationalEntry: (
    kind: 'EXPENSE' | 'OTHER_INCOME',
    id: string,
    label: string,
    occurredAt: string
  ) => void;
  handleSaveDeposit: () => void;
  setActiveReceiptData: (data: DepositReceiptData | null) => void;
  setShowReceiptSheet: (open: boolean) => void;
  onOpenReviewChecklist?: () => void;
  onOpenTutupKoreksi?: () => void;
  tutupKoreksiButtonRef?: Ref<HTMLButtonElement>;
  showToast: (msg: string) => void;
}

export function SetoranScreen({
  docPayload,
  catalogList,
  storeSummary,
  depositCycles,
  depositReadiness,
  expectedAmount,
  receivedAmountInput,
  setReceivedAmountInput,
  depositDate,
  depositDateIso,
  selectedDateTab,
  setCustomDateInput,
  setShowDateModal,
  showDepositNoteInput,
  setShowDepositNoteInput,
  depositNote,
  setShowWithdrawModal,
  privacyHidden,
  serverDataLoaded,
  syncStatus,
  setStokTab,
  setBiayaTab,
  setRiwayatFilter,
  navigateToScreen,
  setDetailModal,
  openDirectCorrection,
  saveExpenseRecord,
  saveOtherIncomeRecord,
  requestVoidOperationalEntry,
  handleSaveDeposit,
  setActiveReceiptData,
  setShowReceiptSheet,
  onOpenReviewChecklist,
  onOpenTutupKoreksi,
  tutupKoreksiButtonRef,
  showToast,
}: SetoranScreenProps) {
  const setoranNominalHoldGestures = useNativeGestures({
    onHold: () => {
      const targetNominal = receivedAmountInput ?? expectedAmount;
      const formatted = new Intl.NumberFormat('id-ID').format(targetNominal);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(String(targetNominal)).catch(() => {});
      }
      showSakalaToast(`Nominal Rp ${formatted} disalin ke papan klip.`, {
        tone: 'success',
        duration: 5500,
        action: {
          label: 'Reset 0',
          onClick: () => setReceivedAmountInput(0),
        },
      });
    },
  });

  const guardedSetoranHoldProps = {
    ...setoranNominalHoldGestures.gestureProps,
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, button')) return;
      setoranNominalHoldGestures.gestureProps.onTouchStart(e);
    },
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, button')) return;
      setoranNominalHoldGestures.gestureProps.onPointerDown(e);
    },
  };

  const isCashCounted = receivedAmountInput !== null;
  const actualReceived = receivedAmountInput ?? 0;
  const discrepancy = actualReceived - expectedAmount;

  const sortedDeposits = [...(docPayload.deposits || [])].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
  );
  const activeDepositCycle =
    depositCycles.find((c) => c.isCurrent) ?? depositCycles[depositCycles.length - 1] ?? null;
  const salesStockChecksCount = activeDepositCycle?.stockChecksCount ?? 0;
  const hasOnlyOpeningStock =
    salesStockChecksCount === 0 && depositReadiness.stockedProductsCount > 0;
  const needsSalesCheckBeforeDeposit =
    depositReadiness.needsStockCheck || hasOnlyOpeningStock;
  const cycleNetSalesAfterDiscount = activeDepositCycle
    ? Math.max(0, activeDepositCycle.grossSales - activeDepositCycle.discountTotal.max)
    : Math.max(0, storeSummary.untungKotor.min);
  const cycleOtherIncome = activeDepositCycle?.otherIncomeTotal ?? storeSummary.otherIncomeTotal;
  const cycleExpensesLaci = activeDepositCycle?.expensesLaci ?? storeSummary.expensesLaci;
  const cycleNetCashDelta = cycleNetSalesAfterDiscount + cycleOtherIncome - cycleExpensesLaci;
  const cycleDamageRetail = activeDepositCycle?.damageLossRetail ?? 0;
  const cycleNetAfterOpsAndDamage =
    activeDepositCycle?.netAfterOpsAndDamage ?? Math.max(0, cycleNetCashDelta - cycleDamageRetail);
  const hasLaciDeficit = cycleNetCashDelta < 0;
  const cycleByDepositId = new Map(
    depositCycles.filter((c) => Boolean(c.depositId)).map((c) => [c.depositId as string, c])
  );
  const canConfirmDeposit =
    serverDataLoaded && syncStatus.isOnline && !syncStatus.isSyncing && isCashCounted;
  const awaitingInitialSalesCheck =
    needsSalesCheckBeforeDeposit && expectedAmount === 0 && actualReceived === 0;
  const closedDepositNotice = getLatestClosedPeriodDepositNotice(docPayload);

  let statusTag = 'MENUNGGU SETORAN';
  let statusColor = 'var(--muted)';
  let statusBg = 'var(--surface-subtle)';

  if (isCashCounted) {
    if (awaitingInitialSalesCheck || storeSummary.depositCertainty !== 'PASTI') {
      statusTag = 'PERLU DIPERIKSA';
      statusColor = 'var(--amber)';
      statusBg = 'var(--amber-pale)';
    } else if (actualReceived === expectedAmount) {
      statusTag = 'COCOK';
      statusColor = 'var(--green)';
      statusBg = 'var(--green-pale)';
    } else if (actualReceived > expectedAmount) {
      statusTag = 'BELUM COCOK';
      statusColor = 'var(--blue)';
      statusBg = 'var(--blue-pale)';
    } else {
      statusTag = 'BELUM COCOK';
      statusColor = 'var(--red)';
      statusBg = 'var(--red-pale)';
    }
  }

  const reconciliationDescription = !isCashCounted
    ? 'Isi nominal uang fisik diterima pemilik untuk mencocokkan.'
    : awaitingInitialSalesCheck
    ? 'Belum ada cek jual. Cek sisa stok dulu sebelum terima Rp 0.'
    : storeSummary.depositCertainty !== 'PASTI'
    ? 'Selisih belum pasti. Cek data stok dan catatan terkait.'
    : actualReceived === expectedAmount
    ? 'Uang diterima cocok dengan target setoran.'
    : actualReceived < expectedAmount
    ? `Uang diterima kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - actualReceived)}.`
    : `Uang diterima lebih Rp ${new Intl.NumberFormat('id-ID').format(actualReceived - expectedAmount)}.`;

  const compactDepositDateLabel = (() => {
    const d = depositDateIso ? new Date(depositDateIso) : new Date();
    if (Number.isNaN(d.getTime())) return depositDate;
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(d);
  })();

  return (
    <div className="setoran-v2-root screen-reveal">
      <div className="master-settlement-slip">
        <div className="slip-header-bar">
          <div className="slip-docket-title">
            <span className="slip-docket-dot" />
            <div>
              <span>Catatan Setoran ke-{(docPayload.deposits?.length || 0) + 1}</span>
              <span className="slip-docket-sub">
                {salesStockChecksCount > 0
                  ? `Siklus berjalan · ${salesStockChecksCount}× cek jual`
                  : 'Siklus berjalan · Belum ada cek jual'}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="slip-date-trigger"
            onClick={() => {
              setCustomDateInput(toLocalDateKey(depositDateIso));
              setShowDateModal(true);
            }}
            title="Ubah Tanggal Setoran"
          >
            <Calendar size={14} color="var(--brand-tint-text)" aria-hidden="true" />
            <span>{compactDepositDateLabel}</span>
            {selectedDateTab !== 'HARI_INI' && <span className="slip-date-badge-modified">Kustom</span>}
            <ChevronDown size={14} style={{ opacity: 0.6 }} aria-hidden="true" />
          </button>
        </div>

        {isCashCounted && storeSummary.depositCertainty !== 'PASTI' && (
          <div className="warning-callout" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <KineticAlertPulseIcon size={16} />
              <div style={{ fontSize: '12px', lineHeight: 1.4 }}>
                Perhatian: {storeSummary.depositReviewReason || 'Angka penjualan belum final'}. Cek data penjualan atau sisa stok terlebih dahulu.
              </div>
            </div>
            {onOpenReviewChecklist && (
              <button
                type="button"
                className="setoran-clear-btn"
                style={{ flexShrink: 0 }}
                onClick={onOpenReviewChecklist}
              >
                Lihat
              </button>
            )}
          </div>
        )}

        {closedDepositNotice && (
          <section
            aria-label="Status setoran periode sebelumnya"
            style={{
              marginBottom: '12px',
              padding: '12px',
              borderRadius: '14px',
              border:
                closedDepositNotice.varianceStatus === 'SHORTAGE'
                  ? '1px solid rgba(220, 38, 38, 0.25)'
                  : closedDepositNotice.varianceStatus === 'SURPLUS'
                  ? '1px solid rgba(37, 99, 235, 0.22)'
                  : '1px solid rgba(22, 163, 74, 0.22)',
              background:
                closedDepositNotice.varianceStatus === 'SHORTAGE'
                  ? 'var(--red-pale)'
                  : closedDepositNotice.varianceStatus === 'SURPLUS'
                  ? 'var(--blue-pale)'
                  : 'var(--green-pale)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '12.5px', color: 'var(--ink)' }}>
                Status Setoran Periode Sebelumnya
              </strong>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '8px',
                  background: 'var(--paper)',
                  color:
                    closedDepositNotice.varianceStatus === 'SHORTAGE'
                      ? 'var(--red)'
                      : closedDepositNotice.varianceStatus === 'SURPLUS'
                      ? 'var(--blue)'
                      : 'var(--green)',
                }}
              >
                {closedDepositNotice.varianceStatus === 'SHORTAGE'
                  ? 'Kurang Setor'
                  : closedDepositNotice.varianceStatus === 'SURPLUS'
                  ? 'Lebih Setor'
                  : 'Selesai'}
              </span>
            </div>
            <div className="tabular-nums" style={{ fontSize: '12px', color: 'var(--ink)', lineHeight: 1.45 }}>
              Periode <strong>{closedDepositNotice.periodLabel}</strong>:{' '}
              {closedDepositNotice.varianceStatus === 'SHORTAGE'
                ? `kurang setor ${privacyHidden ? 'Rp ••••••' : `Rp ${new Intl.NumberFormat('id-ID').format(closedDepositNotice.varianceAmount)}`} (riwayat periode tertutup · tidak terbawa ke siklus baru).`
                : closedDepositNotice.varianceStatus === 'SURPLUS'
                ? `lebih setor ${privacyHidden ? 'Rp ••••••' : `+Rp ${new Intl.NumberFormat('id-ID').format(closedDepositNotice.varianceAmount)}`} (riwayat periode tertutup · tidak memengaruhi siklus baru).`
                : 'setoran lunas sesuai target.'}
            </div>
            {closedDepositNotice.varianceNote && (
              <div style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                Catatan selisih: {closedDepositNotice.varianceNote}
              </div>
            )}
          </section>
        )}

        <section className="setoran-hero-sheet" aria-label="Target uang siap setoran">
          <div className="setoran-hero-top">
            <span className="setoran-hero-overline">Uang siap setoran</span>

            {depositReadiness.stockedProductsCount > 0 && (
              needsSalesCheckBeforeDeposit ? (
                <button
                  type="button"
                  className="setoran-readiness-pill is-warning"
                  onClick={() => {
                    setStokTab('CEK');
                    navigateToScreen('stok');
                  }}
                >
                  <span>
                    {hasOnlyOpeningStock
                      ? 'Belum cek jual · Cek Stok →'
                      : `Cek stok (${depositReadiness.checkedProductsCount}/${depositReadiness.stockedProductsCount}) →`}
                  </span>
                </button>
              ) : (
                <span className="setoran-readiness-pill is-ready">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  <span>
                    Stok dicek ({depositReadiness.checkedProductsCount}/{depositReadiness.stockedProductsCount})
                  </span>
                </span>
              )
            )}
          </div>

          <button
            type="button"
            className="setoran-target-row chromatic-pocket-card"
            aria-label="Lihat rincian Uang siap setoran"
            onClick={() => {
              const breakdown = catalogList.map(item => {
                const sold = storeSummary.stockByProduct.get(item.id)?.unitsSold || 0;
                return {
                  name: item.name,
                  calculation: `${sold} pcs × Rp ${new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}`,
                  total: `Rp ${new Intl.NumberFormat('id-ID').format(sold * item.sellingPricePerUnit)}`,
                };
              }).filter(i => !i.total.includes('Rp 0'));

              setDetailModal({
                title: 'Uang Siap Setoran',
                formula: 'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                rows: [
                  { label: 'Potensi jual total stok', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.totalStockRetailPotential)}` },
                  { label: 'Pemasukan tambahan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}` },
                  { label: 'Biaya operasional', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.expensesOperational)}`, isNegative: storeSummary.expensesOperational > 0 },
                  { label: 'Diskon manual', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.discountTotal.max)}`, isNegative: storeSummary.discountTotal.max > 0 },
                  { label: 'Barang rusak', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.damageLossRetailTotal)}`, isNegative: storeSummary.damageLossRetailTotal > 0 },
                  { label: 'Sisa barang', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.sisaBarangRetail)}`, isNegative: storeSummary.sisaBarangRetail > 0 },
                  { label: 'Omzet bersih (target periode)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.omzetBersih.min)}` },
                  { label: 'Setoran mitra (periode)', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.totalDeposits)}`, isNegative: storeSummary.totalDeposits > 0 },
                  { label: 'Saldo akhir toko (Omzet − Setoran)', value: `${storeSummary.saldoAkhirToko < 0 ? '−' : ''}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(storeSummary.saldoAkhirToko))}`, isHighlight: true, isNegative: storeSummary.saldoAkhirToko < 0 },
                  ...(storeSummary.hasNewDepositDue || storeSummary.previousExpectedTotal === 0
                    ? [{ label: 'Uang siap setoran saat ini', value: `Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount)}`, isHighlight: true }]
                    : [{ label: 'Acuan setoran terakhir (tidak ada kewajiban baru)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.lastDepositExpectedAmount)}`, isHighlight: true }]),
                ],
                note: 'Selisih setoran siklus sebelumnya maupun periode berstatus Tutup Periode tidak memengaruhi kewajiban setoran periode berikutnya.',
                showItemsLink: breakdown.length > 0,
                itemsBreakdown: breakdown,
              });
            }}
          >
            <div className="setoran-hero-amount-row">
              <div className="slip-target-amount tabular-nums">
                <Suspense fallback={<MoneyDisplay amount={expectedAmount} size="hero" privacyHidden={privacyHidden} />}>
                  {privacyHidden ? (
                    <MoneyDisplay amount={expectedAmount} size="hero" privacyHidden />
                  ) : (
                    <OdometerCounter prefix="Rp " value={expectedAmount} />
                  )}
                </Suspense>
              </div>
              <span className="setoran-hero-audit-cue">
                <span>Rincian</span>
                <ChevronRight size={14} aria-hidden="true" />
              </span>
            </div>

            {!storeSummary.hasNewDepositDue && storeSummary.previousExpectedTotal > 0 && (
              <p className="setoran-pocket-sub">
                Tidak ada kewajiban baru. Nilai terakhir sebagai acuan.
              </p>
            )}
          </button>

          <div className="slip-sales-reference">
            <div className="slip-sales-ref-copy">
              <span>Penjualan kotor terhitung</span>
              <small>Dari cek stok siklus ini, sebelum diskon</small>
            </div>
            <strong className="tabular-nums">
              {(() => {
                if (privacyHidden) return 'Rp ••••••';
                const cycleGross = activeDepositCycle?.grossSales ?? 0;
                const cycleDiscMin = activeDepositCycle?.discountTotal.min ?? 0;
                const cycleDiscMax = activeDepositCycle?.discountTotal.max ?? 0;
                const prefix = cycleDiscMin !== cycleDiscMax ? '≈ ' : '';
                return `${prefix}Rp ${new Intl.NumberFormat('id-ID').format(cycleGross)}`;
              })()}
            </strong>
          </div>

          {hasLaciDeficit && (
            <div className="setoran-deficit-note" role="note">
              <span>
                Biaya laci ({`−Rp ${new Intl.NumberFormat('id-ID').format(cycleExpensesLaci)}`}) melebihi penjualan siklus ini.
                Target setoran saat ini <strong>Rp 0</strong>, selisih{' '}
                <strong className="tabular-nums">
                  −Rp {new Intl.NumberFormat('id-ID').format(Math.abs(cycleNetCashDelta))}
                </strong>{' '}
                otomatis diperhitungkan saat penjualan masuk.
              </span>
            </div>
          )}
        </section>

        {statusTag !== 'COCOK' && (
          <SakalaCompanionSpot
            variant="whisper"
            mood={
              hasLaciDeficit
                ? 'surprised'
                : salesStockChecksCount === 0
                ? 'curious'
                : isCashCounted && actualReceived < expectedAmount
                ? 'sad'
                : 'nudge'
            }
            emote={
              hasLaciDeficit
                ? 'exclaim'
                : salesStockChecksCount === 0
                ? 'question'
                : isCashCounted && actualReceived < expectedAmount
                ? 'tear'
                : 'exclaim'
            }
            size={34}
            tone={hasLaciDeficit || (isCashCounted && actualReceived < expectedAmount) ? 'warning' : 'ready'}
            tips={
              hasLaciDeficit
                ? [
                    'Biaya laci lebih besar dari jual — nanti otomatis kebayar pas ada penjualan.',
                    'Target setoran tetap Rp 0 sampai penjualan nutup selisih.',
                  ]
                : salesStockChecksCount === 0
                ? [
                    'Cek sisa stok dulu biar target setoran keitung pas.',
                    'Ada barang rusak? Catat Rusak dulu sebelum klik Habis.',
                  ]
                : isCashCounted && actualReceived < expectedAmount
                ? [
                    `Uang masih kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - actualReceived)}, coba cek lagi ya.`,
                    'Selisih kurang otomatis jadi catatan buat periode berikutnya.',
                  ]
                : [
                    'Target setoran udah dihitung dari cek stok & biaya laci.',
                    'Ketuk nominal di atas buat lihat asal angkanya.',
                  ]
            }
          />
        )}

        <ScrollReveal yOffset={10}>
        <Suspense fallback={<BentoCardSkeleton minHeight={140} />}>
          <SetoranCausalPanel
            activeCycle={activeDepositCycle}
            storeSummary={storeSummary}
            docPayload={docPayload}
            catalog={catalogList}
            canMutate={serverDataLoaded && syncStatus.isOnline}
            isSyncing={syncStatus.isSyncing}
            onOpenCekStok={() => {
              setStokTab('CEK');
              navigateToScreen('stok');
            }}
            onOpenBiayaScreen={(tab) => {
              setBiayaTab(tab);
              navigateToScreen('biaya');
            }}
            onQuickSaveExpense={saveExpenseRecord}
            onQuickSaveIncome={saveOtherIncomeRecord}
            onRequestCancelRecord={requestVoidOperationalEntry}
          />
        </Suspense>
        </ScrollReveal>

        <ScrollReveal yOffset={12}>
        <div className="setoran-focus-stack">
          <div
            className={`setoran-nominal-card bento-card native-touch-surface ${setoranNominalHoldGestures.isPressed ? 'is-pressing' : ''} ${setoranNominalHoldGestures.isHolding ? 'is-holding' : ''}`}
            {...guardedSetoranHoldProps}
          >
            <div className="setoran-counter-head">
              <label htmlFor="dep-received-amount" className="slip-metric-label" style={{ marginBottom: 0 }}>
                <span>Uang diterima pemilik</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {isCashCounted && (
                  <span
                    className={`setoran-diff-pill ${
                      discrepancy === 0 ? 'pas' : discrepancy < 0 ? 'kurang' : 'lebih'
                    }`}
                  >
                    {discrepancy === 0 ? 'Pas' : discrepancy < 0 ? 'Kurang' : 'Lebih'}
                  </span>
                )}
                {receivedAmountInput !== null && (
                  <button
                    type="button"
                    className="setoran-clear-btn"
                    onClick={() => setReceivedAmountInput(null)}
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="slip-inline-input-box">
              <span className="slip-inline-prefix">Rp</span>
              <Suspense fallback={<input id="dep-received-amount" type="text" inputMode="numeric" className="slip-inline-input tabular-nums" disabled placeholder="Ketik nominal..." />}>
                <CurrencyInput
                  id="dep-received-amount"
                  prefix=""
                  className="slip-inline-input tabular-nums"
                  placeholder="Ketik nominal..."
                  value={receivedAmountInput ?? ''}
                  onValueChange={(raw) => {
                    setReceivedAmountInput(raw === '' ? null : Number(raw));
                  }}
                  onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                />
              </Suspense>
            </div>

            <div className="quick-amount-strip" role="group" aria-label="Pilih nominal cepat">
              <HoldableQuickChip
                active={isCashCounted && receivedAmountInput === expectedAmount}
                onSelect={() => setReceivedAmountInput(expectedAmount)}
                onHoldReset={() => {
                  setReceivedAmountInput(0);
                  showToast('Nominal setoran direset ke Rp 0');
                }}
              >
                {expectedAmount > 0 ? 'Pas Target' : 'Nol (Rp 0)'}
              </HoldableQuickChip>
              <HoldableQuickChip
                onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 10_000)}
                onHoldReset={() => {
                  setReceivedAmountInput(0);
                  showToast('Nominal setoran direset ke Rp 0');
                }}
              >
                +10 rb
              </HoldableQuickChip>
              <HoldableQuickChip
                onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 50_000)}
                onHoldReset={() => {
                  setReceivedAmountInput(0);
                  showToast('Nominal setoran direset ke Rp 0');
                }}
              >
                +50 rb
              </HoldableQuickChip>
              <HoldableQuickChip
                onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 100_000)}
                onHoldReset={() => {
                  setReceivedAmountInput(0);
                  showToast('Nominal setoran direset ke Rp 0');
                }}
              >
                +100 rb
              </HoldableQuickChip>
            </div>

            <button
              type="button"
              className={`setoran-note-row ${showDepositNoteInput || depositNote ? 'active' : ''}`}
              aria-pressed={showDepositNoteInput || Boolean(depositNote)}
              onClick={() => setShowDepositNoteInput(true)}
            >
              <span className="setoran-note-row-left">
                <Pencil size={14} aria-hidden="true" />
                <span className="setoran-note-row-text">
                  {depositNote ? `Catatan: ${depositNote}` : 'Tambah catatan serah terima (opsional)'}
                </span>
              </span>
              <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} aria-hidden="true" />
            </button>

            <div className={`slip-reconcile-card ${!isCashCounted ? 'neutral' : awaitingInitialSalesCheck || storeSummary.depositCertainty !== 'PASTI' ? 'review' : actualReceived === expectedAmount ? 'match' : actualReceived > expectedAmount ? 'over' : 'short'}`}>
              <div className="slip-reconcile-content">
                <span className="slip-status-label" style={{ color: statusColor, background: statusBg }}>
                  {statusTag}
                </span>
                <span className="slip-reconcile-description">{reconciliationDescription}</span>
                {awaitingInitialSalesCheck && (
                  <button
                    type="button"
                    className="setoran-reconcile-action-link"
                    onClick={() => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    }}
                  >
                    Cek Sisa Stok dulu →
                  </button>
                )}
              </div>

              {isCashCounted && (
                <InfoButton
                  size={11}
                  onClick={() => setDetailModal({
                    title: 'Selisih Setoran',
                    formula: 'Uang diterima − Uang siap setoran',
                    rows: [
                      { label: 'Uang diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(actualReceived)}` },
                      { label: 'Uang siap setoran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount)}`, isNegative: true },
                      {
                        label: 'Selisih penyerahan',
                        value: `${discrepancy < 0 ? 'Kurang' : discrepancy > 0 ? 'Lebih' : 'Cocok'} Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(discrepancy))}`,
                        isHighlight: true,
                        isNegative: discrepancy < 0,
                      },
                    ],
                    note: 'Selisih disimpan apa adanya dan tidak mengubah catatan penjualan barang.',
                  })}
                  label="Rincian Selisih"
                />
              )}
            </div>

            {isCashCounted && storeSummary.depositCertainty === 'PASTI' && !awaitingInitialSalesCheck && actualReceived === expectedAmount && (
              <SakalaCompanionSpot
                variant="celebration"
                mood="celebrate"
                emote="heart"
                size={50}
                tone="success"
                title="Pas! Uang setoran cocok"
                tips={[
                  'Klop! Uangnya pas sesuai target setoran.',
                  'Tinggal geser konfirmasi di bawah buat simpan.',
                ]}
                mascotAriaLabel="Ketuk SAKA buat rayakan setoran cocok"
              />
            )}

            {isCashCounted && (discrepancy > 0 || actualReceived > cycleNetAfterOpsAndDamage) && (
              <div className="setoran-surplus-card" role="note">
                <div className="setoran-surplus-head">
                  <span>Analisis Lebih Setor</span>
                  <strong className="tabular-nums">
                    +Rp {new Intl.NumberFormat('id-ID').format(Math.max(0, discrepancy))}
                  </strong>
                </div>
                <div className="setoran-surplus-rows">
                  <div className="setoran-surplus-row">
                    <span>Target setoran (sesudah biaya laci)</span>
                    <strong className="tabular-nums">
                      Rp {new Intl.NumberFormat('id-ID').format(expectedAmount)}
                    </strong>
                  </div>
                  {cycleDamageRetail > 0 && (
                    <div className="setoran-surplus-row">
                      <span>Sesudah dikurangi barang rusak (harga jual)</span>
                      <strong className="tabular-nums">
                        Rp {new Intl.NumberFormat('id-ID').format(cycleNetAfterOpsAndDamage)}
                      </strong>
                    </div>
                  )}
                  <div className="setoran-surplus-row">
                    <span>Selisih di atas hitungan laci &amp; rusak</span>
                    <strong className="tabular-nums" style={{ color: 'var(--blue)' }}>
                      +Rp {new Intl.NumberFormat('id-ID').format(Math.max(0, actualReceived - cycleNetAfterOpsAndDamage))}
                    </strong>
                  </div>
                </div>
                <p className="setoran-surplus-note">
                  Kelebihan setoran bersifat informasional untuk siklus ini dan tidak mengurangi kewajiban setoran siklus berikutnya.
                </p>
                {needsSalesCheckBeforeDeposit && (
                  <button
                    type="button"
                    className="btn btn-paper"
                    style={{ alignSelf: 'flex-start', minHeight: '44px', padding: '0 12px', fontSize: '12px', fontWeight: 700 }}
                    onClick={() => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    }}
                  >
                    Cek Stok Terjual →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        </ScrollReveal>
      </div>

      <ScrollReveal yOffset={12}>
      <div className="setoran-sticky-confirm">
        {!isCashCounted && (
          <p className="setoran-confirm-hint" role="status">
            {expectedAmount === 0
              ? 'Ketuk “Nol (Rp 0)” atau ketik nominal uang fisik untuk mengaktifkan simpan.'
              : 'Ketuk “Pas Target” atau ketik nominal uang fisik untuk mengaktifkan simpan.'}
          </p>
        )}

        <Suspense fallback={<div style={{ height: '54px' }} />}>
          <SwipeToConfirm
            label={
              isCashCounted
                ? `Geser Simpan (Rp ${new Intl.NumberFormat('id-ID').format(actualReceived)})`
                : 'Geser untuk Simpan Setoran'
            }
            busyLabel="Menyimpan Setoran..."
            isBusy={syncStatus.isSyncing}
            disabled={!canConfirmDeposit}
            onConfirm={handleSaveDeposit}
          />
        </Suspense>

        {isCashCounted && (
          <button
            type="button"
            className="btn-subtle-save"
            disabled={!canConfirmDeposit}
            onClick={handleSaveDeposit}
          >
            <InteractiveSaveIcon size={15} active={syncStatus.isSyncing} />
            <span>Simpan Setoran Langsung</span>
          </button>
        )}
      </div>
      </ScrollReveal>

      {sortedDeposits.length > 0 && (
        <ScrollReveal yOffset={12}>
        <section aria-label="Riwayat setoran terakhir" style={{ marginBottom: '16px' }}>
          <div className="section-label-luxury" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span>Riwayat Setoran Terakhir</span>
            <button
              type="button"
              onClick={() => {
                setRiwayatFilter('setoran');
                navigateToScreen('riwayat');
              }}
              style={{ fontSize: '12px', fontWeight: 800, color: 'var(--blue)', minHeight: '44px', padding: '0 4px' }}
            >
              Lihat Semua →
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sortedDeposits.slice(0, 3).map((dep, idx) => {
              const matchedCycle = cycleByDepositId.get(dep.id);
              const authExpected = matchedCycle?.expectedDeposit ?? dep.expectedAmount;
              const authDiscrepancy = dep.receivedAmount - authExpected;
              const depositNum = matchedCycle?.cycleNumber ?? (sortedDeposits.length - idx);
              return (
              <SwipeableItemCard
                key={dep.id}
                editLabel="Detail"
                onQuickEdit={() =>
                  setDetailModal({
                    title: `Rincian Setoran #${depositNum}`,
                    formula: 'Selisih = Diterima − Seharusnya',
                    rows: [
                      { label: 'Omzet bersih / Setoran seharusnya', value: `Rp ${new Intl.NumberFormat('id-ID').format(authExpected)}` },
                      { label: 'Uang fisik diterima (Setoran mitra)', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.receivedAmount)}`, isHighlight: true },
                      { label: 'Selisih penyerahan (informasional)', value: `${authDiscrepancy > 0 ? '+' : ''}Rp ${new Intl.NumberFormat('id-ID').format(authDiscrepancy)}`, isNegative: authDiscrepancy < 0 },
                      ...(matchedCycle
                        ? [{ label: 'Saldo akhir toko siklus', value: `Rp ${new Intl.NumberFormat('id-ID').format(matchedCycle.saldoAkhirToko)}`, isNegative: matchedCycle.saldoAkhirToko < 0 }]
                        : []),
                    ],
                    note: dep.notes || 'Penyerahan uang tunai dari mitra ke pemilik toko (selisih tidak memengaruhi periode berikutnya).',
                    correctionTarget: {
                      type: 'DEPOSIT',
                      targetId: dep.id,
                      title: `Setoran #${depositNum}`,
                    },
                  })
                }
                deleteLabel="Koreksi"
                onQuickDelete={() =>
                  openDirectCorrection({
                    type: 'DEPOSIT',
                    targetId: dep.id,
                    title: `Setoran #${depositNum}`,
                  })
                }
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '14px',
                    background: 'var(--paper)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '13px', display: 'block' }}>
                      Setoran #{depositNum}
                    </strong>
                    <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {new Intl.DateTimeFormat('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(dep.occurredAt))}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <div style={{ textAlign: 'right' }}>
                      <strong className="tabular-nums" style={{ fontSize: '13.5px', display: 'block' }}>
                        <MoneyDisplay amount={dep.receivedAmount} size="sm" privacyHidden={privacyHidden} />
                      </strong>
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: authDiscrepancy === 0 ? 'var(--green)' : authDiscrepancy < 0 ? 'var(--red)' : 'var(--blue)',
                        }}
                      >
                        {authDiscrepancy === 0
                          ? 'Pas'
                          : authDiscrepancy < 0
                          ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(authDiscrepancy))}`
                          : `Lebih Rp ${new Intl.NumberFormat('id-ID').format(authDiscrepancy)}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-paper"
                      aria-label={`Buka struk Setoran #${depositNum}`}
                      style={{ minHeight: '44px', padding: '0 10px', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveReceiptData(
                          matchedCycle
                            ? buildReceiptDataForDepositCycle(matchedCycle)
                            : {
                                depositNumber: depositNum,
                                occurredAt: dep.occurredAt,
                                expectedAmount: authExpected,
                                receivedAmount: dep.receivedAmount,
                                discrepancy: authDiscrepancy,
                                notes: dep.notes,
                              }
                        );
                        setShowReceiptSheet(true);
                      }}
                    >
                      <Printer size={13} aria-hidden="true" />
                      <span>Struk</span>
                    </button>
                  </div>
                </div>
              </SwipeableItemCard>
            );
            })}
          </div>
        </section>
        </ScrollReveal>
      )}

      <ScrollReveal yOffset={10}>
      <button
        type="button"
        className="setoran-owner-prive-card bento-card"
        onClick={() => setShowWithdrawModal(true)}
      >
        <span className="setoran-owner-prive-left">
          <span className="setoran-owner-prive-icon">
            <Coins size={16} aria-hidden="true" />
          </span>
          <span>
            <strong>Ambil Uang Pribadi (Prive)</strong>
            <small>Pakai uang pribadi pemilik, bukan uang setoran kasir</small>
          </span>
        </span>
        <KineticCashFlowIcon direction="out" size={16} />
      </button>
      </ScrollReveal>

      {onOpenTutupKoreksi && (
        <ScrollReveal yOffset={10}>
          <section className="setoran-tutup-koreksi-section" aria-label="Pengelolaan tutup periode dan koreksi">
            <div className="section-label-luxury" style={{ marginBottom: '8px' }}>
              <span>Penutupan &amp; Koreksi Periode</span>
            </div>
            <button
              ref={tutupKoreksiButtonRef}
              type="button"
              className="setoran-tutup-koreksi-card bento-card"
              onClick={onOpenTutupKoreksi}
            >
              <span className="setoran-tutup-koreksi-left">
                <span className="setoran-tutup-koreksi-icon" aria-hidden="true">
                  <ShieldCheck size={18} strokeWidth={1.85} />
                </span>
                <span>
                  <strong>Tutup dan Koreksi</strong>
                  <small>Kunci periode berjalan, audit forensik, atau koreksi catatan</small>
                </span>
              </span>
              <ChevronRight size={18} className="setoran-tutup-koreksi-chevron" aria-hidden="true" />
            </button>
          </section>
        </ScrollReveal>
      )}
    </div>
  );
}
