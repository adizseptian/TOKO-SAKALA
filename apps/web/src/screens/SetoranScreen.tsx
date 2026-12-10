import { lazy, Suspense, type Dispatch, type PointerEvent as ReactPointerEvent, type ReactNode, type SetStateAction, type TouchEvent as ReactTouchEvent } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Pencil,
  Printer,
  Wallet,
} from 'lucide-react';
import { showSakalaToast } from '@/components/ui/SakalaToast';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import type { CorrectionType } from '@/domain/correction-helpers';
import type { buildDepositCycles, getDepositReadinessStatus } from '@/domain/deposit-cycles';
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

const SetoranCausalPanel = lazy(() =>
  import('@/components/SetoranCausalPanel').then((m) => ({ default: m.SetoranCausalPanel }))
);
const CurrencyInput = lazy(() =>
  import('@/components/micro/CurrencyInput').then((m) => ({ default: m.CurrencyInput }))
);
const SwipeToConfirm = lazy(() =>
  import('@/components/micro/SwipeToConfirm').then((m) => ({ default: m.SwipeToConfirm }))
);
const OdometerCounter = lazy(() =>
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

  let statusTag = 'MENUNGGU SETORAN';
  let statusColor = 'var(--muted)';
  let statusBg = 'var(--surface-subtle)';

  if (isCashCounted) {
    if (storeSummary.depositCertainty !== 'PASTI') {
      statusTag = 'PERLU DIPERIKSA';
      statusColor = 'var(--blue)';
      statusBg = 'var(--blue-pale)';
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
    : storeSummary.depositCertainty !== 'PASTI'
    ? 'Selisih belum pasti. Cek data stok dan catatan terkait.'
    : actualReceived === expectedAmount
    ? 'Uang diterima cocok dengan target setoran.'
    : actualReceived < expectedAmount
    ? `Uang diterima kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - actualReceived)}.`
    : `Uang diterima lebih Rp ${new Intl.NumberFormat('id-ID').format(actualReceived - expectedAmount)}.`;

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
  const hasLaciDeficit = cycleNetCashDelta < 0;
  const canConfirmDeposit =
    serverDataLoaded && syncStatus.isOnline && !syncStatus.isSyncing && isCashCounted;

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
                  ? `Siklus berjalan · ${salesStockChecksCount} cek jual`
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
            <span>{depositDate}</span>
            {selectedDateTab !== 'HARI_INI' && <span className="slip-date-badge-modified">Kustom</span>}
            <ChevronDown size={14} style={{ opacity: 0.6 }} aria-hidden="true" />
          </button>
        </div>

        {isCashCounted && storeSummary.depositCertainty !== 'PASTI' && (
          <div className="warning-callout" style={{ marginBottom: '12px' }}>
            <div className="warning-callout-icon">!</div>
            <div style={{ fontSize: '12px', lineHeight: 1.4 }}>
              Perhatian: {storeSummary.depositReviewReason || 'Angka penjualan belum final'}. Cek data penjualan atau sisa stok terlebih dahulu.
            </div>
          </div>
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
                formula: 'Kewajiban setoran kumulatif − nilai seharusnya pada setoran sebelumnya',
                rows: [
                  { label: 'Penjualan sebelum diskon', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.min)}` },
                  { label: 'Potongan diskon (batas atas)', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.discountTotal.max)}`, isNegative: true },
                  { label: 'Omzet bersih (setelah diskon)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.untungKotor.min)}` },
                  { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}` },
                  { label: 'Pengeluaran dari laci', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}`, isNegative: true },
                  { label: 'Kewajiban setoran kumulatif', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.cumulativeExpectedDeposit)}` },
                  { label: 'Uang siap setoran sebelumnya', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.previousExpectedTotal)}`, isNegative: true },
                  { label: 'Kewajiban baru periode berjalan', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.runningExpectedDeposit)}` },
                  ...(storeSummary.hasNewDepositDue || storeSummary.previousExpectedTotal === 0
                    ? [{ label: 'Uang siap setoran saat ini', value: `Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount)}`, isHighlight: true }]
                    : [{ label: 'Acuan setoran terakhir (tidak ada kewajiban baru)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.lastDepositExpectedAmount)}`, isHighlight: true }]),
                ],
                note: 'Setoran berjalan dihitung dari kewajiban kumulatif dikurangi nilai seharusnya pada setoran sebelumnya.',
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
              <small>Dari cek sisa stok, sebelum diskon</small>
            </div>
            <strong className="tabular-nums">
              {privacyHidden
                ? 'Rp ••••••'
                : `${storeSummary.grossSales.min !== storeSummary.grossSales.max ? '≈ ' : ''}Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.min)}${storeSummary.grossSales.min !== storeSummary.grossSales.max ? ` – Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.max)}` : ''}`}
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

            <div className={`slip-reconcile-card ${!isCashCounted ? 'neutral' : storeSummary.depositCertainty !== 'PASTI' ? 'review' : actualReceived === expectedAmount ? 'match' : actualReceived > expectedAmount ? 'over' : 'short'}`}>
              <div className="slip-reconcile-content">
                <span className="slip-status-label" style={{ color: statusColor, background: statusBg }}>
                  {statusTag}
                </span>
                <span className="slip-reconcile-description">{reconciliationDescription}</span>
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
          </div>
        </div>
      </div>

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
            className="setoran-tap-fallback-btn"
            disabled={!canConfirmDeposit}
            onClick={handleSaveDeposit}
          >
            Atau ketuk di sini untuk simpan setoran
          </button>
        )}
      </div>

      {sortedDeposits.length > 0 && (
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
            {sortedDeposits.slice(0, 3).map((dep, idx) => (
              <SwipeableItemCard
                key={dep.id}
                editLabel="Detail"
                onQuickEdit={() =>
                  setDetailModal({
                    title: `Rincian Setoran #${sortedDeposits.length - idx}`,
                    formula: 'Selisih = Diterima − Seharusnya',
                    rows: [
                      { label: 'Setoran seharusnya', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.expectedAmount)}` },
                      { label: 'Uang fisik diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.receivedAmount)}`, isHighlight: true },
                      { label: 'Selisih penyerahan', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.discrepancy)}`, isNegative: dep.discrepancy < 0 },
                    ],
                    note: dep.notes || 'Penyerahan uang tunai dari kasir ke pemilik toko.',
                    correctionTarget: {
                      type: 'DEPOSIT',
                      targetId: dep.id,
                      title: `Setoran #${sortedDeposits.length - idx}`,
                    },
                  })
                }
                deleteLabel="Koreksi"
                onQuickDelete={() =>
                  openDirectCorrection({
                    type: 'DEPOSIT',
                    targetId: dep.id,
                    title: `Setoran #${sortedDeposits.length - idx}`,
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
                      Setoran #{sortedDeposits.length - idx}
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
                          color: dep.discrepancy === 0 ? 'var(--green)' : dep.discrepancy < 0 ? 'var(--red)' : 'var(--blue)',
                        }}
                      >
                        {dep.discrepancy === 0
                          ? 'Pas'
                          : dep.discrepancy < 0
                          ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(dep.discrepancy))}`
                          : `Lebih Rp ${new Intl.NumberFormat('id-ID').format(dep.discrepancy)}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-paper"
                      aria-label={`Buka struk Setoran #${sortedDeposits.length - idx}`}
                      style={{ minHeight: '44px', padding: '0 10px', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveReceiptData({
                          depositNumber: sortedDeposits.length - idx,
                          occurredAt: dep.occurredAt,
                          expectedAmount: dep.expectedAmount,
                          receivedAmount: dep.receivedAmount,
                          discrepancy: dep.discrepancy,
                          notes: dep.notes,
                        });
                        setShowReceiptSheet(true);
                      }}
                    >
                      <Printer size={13} aria-hidden="true" />
                      <span>Struk</span>
                    </button>
                  </div>
                </div>
              </SwipeableItemCard>
            ))}
          </div>
        </section>
      )}

      <button
        type="button"
        className="setoran-owner-prive-card bento-card"
        onClick={() => setShowWithdrawModal(true)}
      >
        <span className="setoran-owner-prive-left">
          <span className="setoran-owner-prive-icon">
            <Wallet size={16} aria-hidden="true" />
          </span>
          <span>
            <strong>Ambil Uang Pribadi (Prive)</strong>
            <small>Diambil dari uang kas di tangan pemilik, bukan setoran kasir</small>
          </span>
        </span>
        <ArrowUpRight size={16} style={{ opacity: 0.6, flexShrink: 0 }} aria-hidden="true" />
      </button>
    </div>
  );
}
