import { SolarBanknote2Linear, SolarBillListBoldDuotone, SolarBillListLinear } from './icons/SolarFocusIcons';
import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { InteractiveDeleteIcon } from '@/components/icons/SolarIcons';
import { CurrencyInput } from './micro';
import {
  runStoreFinancialEngine,
  type CatalogProduct,
  type StoreFinancialSummary,
} from '@/engine/v1/engineBridge';
import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import type { DepositCycleSummary } from '@/domain/deposit-cycles';
import type { TokoSakalaPayload } from '@/storage/types';
import { getEnterTransition, getExitTransition } from '@/utils/motion';
import { AnimatedSaveButton } from './ui/AnimatedSaveButton';
import { MoneyDisplay } from './ui/MoneyDisplay';

type CausalWeekday = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';
const CAUSAL_WEEKDAYS: readonly CausalWeekday[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export interface SetoranCausalPanelProps {
  activeCycle: DepositCycleSummary | null;
  storeSummary: StoreFinancialSummary;
  docPayload: TokoSakalaPayload;
  catalog: CatalogProduct[];
  canMutate: boolean;
  isSyncing: boolean;
  onOpenCekStok: () => void;
  onOpenBiayaScreen: (tab: 'PENGELUARAN' | 'PEMASUKAN') => void;
  onQuickSaveExpense: (params: {
    description: string;
    amount: number;
    sourceMoney: 'LACI' | 'PRIBADI';
    expenseCategory?: 'OPERASIONAL' | 'DISKON';
    discountDay?: CausalWeekday | null;
  }) => Promise<boolean>;
  onQuickSaveIncome: (params: {
    name: string;
    nominal: number;
    quantity: number;
  }) => Promise<boolean>;
  onRequestCancelRecord: (
    targetType: 'EXPENSE' | 'OTHER_INCOME',
    targetId: string,
    label: string,
    occurredAt: string,
  ) => void;
  defaultExpanded?: boolean;
}

const fmt = (n: number): string => new Intl.NumberFormat('id-ID').format(Math.trunc(n));

function formatRupiahDigits(val: string): string {
  const clean = val.replace(/\D/g, '');
  if (!clean) return '';
  return new Intl.NumberFormat('id-ID').format(Number(clean));
}

function parseRupiahDigits(val: string): number {
  return Number(val.replace(/\D/g, '')) || 0;
}

export function SetoranCausalPanel({
  activeCycle,
  storeSummary,
  docPayload,
  catalog,
  canMutate,
  isSyncing,
  onOpenCekStok,
  onOpenBiayaScreen,
  onQuickSaveExpense,
  onQuickSaveIncome,
  onRequestCancelRecord,
  defaultExpanded = false,
}: SetoranCausalPanelProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [activeDrawer, setActiveDrawer] = useState<'NONE' | 'BIAYA' | 'JASA'>('NONE');
  const [showCycleItems, setShowCycleItems] = useState(false);

  // Inline Biaya Draft
  const [expDesc, setExpDesc] = useState('');
  const [expAmountStr, setExpAmountStr] = useState('');
  const [expSource, setExpSource] = useState<'LACI' | 'PRIBADI'>('LACI');
  const [expCategory, setExpCategory] = useState<'OPERASIONAL' | 'DISKON'>('OPERASIONAL');
  const [expDiscountDay, setExpDiscountDay] = useState<CausalWeekday | null>(null);

  // Inline Pemasukan / Jasa Draft
  const [incName, setIncName] = useState('');
  const [incNominalStr, setIncNominalStr] = useState('');
  const [incQty, setIncQty] = useState(1);

  const cycleRetailPotential = activeCycle?.totalCycleRetailPotential ?? storeSummary.totalStockRetailPotential;
  const cycleExpenses = activeCycle?.expensesList ?? [];
  const cycleOperationalExpensesList = cycleExpenses.filter((e) => e.expenseCategory !== 'DISKON');
  const cycleIncomes = activeCycle?.otherIncomesList ?? [];
  const operationalEntryCount = cycleExpenses.length + cycleIncomes.length;
  const stockChecksCount = activeCycle?.stockChecksCount ?? 0;
  const otherIncomeTotal = activeCycle?.otherIncomeTotal ?? storeSummary.otherIncomeTotal;
  const expensesOperationalTotal = activeCycle?.expensesOperational ?? storeSummary.expensesOperational;
  const cycleDiscountMax = activeCycle?.discountTotal.max ?? storeSummary.discountTotal.max;
  const cycleDamageUnits = activeCycle?.damageUnits ?? storeSummary.damageUnits;
  const cycleDamageLoss = activeCycle?.damageLossRetail ?? storeSummary.damageLossRetailTotal;
  const cycleEndingUnits = activeCycle?.endingUnits ?? storeSummary.totalAvailableUnits;
  const cycleEndingRetail = activeCycle?.endingRetailValue ?? storeSummary.sisaBarangRetail;
  const cycleAvailableUnits = activeCycle
    ? (activeCycle.openingUnits ?? 0) + (activeCycle.totalPurchaseUnits ?? 0) + (activeCycle.openingStockCheckedUnits ?? 0)
    : storeSummary.totalStockUnits;

  // Live causal preview using the authoritative calculation engine (zero parallel formulas)
  const previewAfterExpense = useMemo(() => {
    const amount = parseRupiahDigits(expAmountStr);
    if (activeDrawer !== 'BIAYA' || amount <= 0) return null;
    const simulatedPayload: TokoSakalaPayload = {
      ...docPayload,
      expenses: [
        {
          id: 'preview-exp',
          occurredAt: new Date().toISOString(),
          description: expDesc || (expCategory === 'DISKON' ? 'Pratinjau diskon' : 'Pratinjau biaya'),
          amount,
          sourceMoney: expSource,
          expenseCategory: expCategory,
          discountDay: expCategory === 'DISKON' ? expDiscountDay : null,
        },
        ...(docPayload.expenses || []),
      ],
    };
    return runStoreFinancialEngine(simulatedPayload, catalog);
  }, [activeDrawer, expAmountStr, expDesc, expSource, expCategory, expDiscountDay, docPayload, catalog]);

  const previewAfterIncome = useMemo(() => {
    const nominal = parseRupiahDigits(incNominalStr);
    if (activeDrawer !== 'JASA' || nominal <= 0) return null;
    const qty = Math.max(1, incQty);
    const simulatedPayload: TokoSakalaPayload = {
      ...docPayload,
      otherIncomes: [
        {
          id: 'preview-inc',
          occurredAt: new Date().toISOString(),
          name: incName || 'Pratinjau jasa',
          nominal,
          quantity: qty,
          totalAmount: nominal * qty,
        },
        ...(docPayload.otherIncomes || []),
      ],
    };
    return runStoreFinancialEngine(simulatedPayload, catalog);
  }, [activeDrawer, incNominalStr, incQty, incName, docPayload, catalog]);

  const handleSubmitExpense = async () => {
    const trimmed = expDesc.trim();
    const amount = parseRupiahDigits(expAmountStr);
    if (!trimmed || amount <= 0) return;
    const ok = await onQuickSaveExpense({
      description: trimmed,
      amount,
      sourceMoney: expSource,
      expenseCategory: expCategory,
      discountDay: expCategory === 'DISKON' ? expDiscountDay : null,
    });
    if (ok) {
      setExpDesc('');
      setExpAmountStr('');
      setExpCategory('OPERASIONAL');
      setExpDiscountDay(null);
      setActiveDrawer('NONE');
    }
  };

  const handleSubmitIncome = async () => {
    const trimmed = incName.trim();
    const nominal = parseRupiahDigits(incNominalStr);
    if (!trimmed || nominal <= 0) return;
    const ok = await onQuickSaveIncome({
      name: trimmed,
      nominal,
      quantity: Math.max(1, incQty),
    });
    if (ok) {
      setIncName('');
      setIncNominalStr('');
      setIncQty(1);
      setActiveDrawer('NONE');
    }
  };

  const toggleDrawer = (target: 'BIAYA' | 'JASA') => {
    setActiveDrawer((prev) => (prev === target ? 'NONE' : target));
  };

  const cycleOmzetDisplay = activeCycle?.omzetBersih ?? storeSummary.omzetBersih.min;
  const formattedOmzetSummary =
    cycleOmzetDisplay < 0
      ? `−Rp ${fmt(Math.abs(cycleOmzetDisplay))}`
      : `Rp ${fmt(cycleOmzetDisplay)}`;

  return (
    <section className={`setoran-causal-panel bento-card ${isExpanded ? 'is-expanded' : 'is-collapsed'}`} aria-label="Rincian hitungan kas laci">
      <button
        type="button"
        className="setoran-causal-accordion-trigger"
        aria-expanded={isExpanded}
        aria-controls="setoran-causal-body"
        onClick={() => setIsExpanded((prev) => !prev)}
      >
        <span className="setoran-causal-heading">
          <span className="setoran-accordion-icon-halo tone-brand" aria-hidden="true">
            <SolarBillListBoldDuotone size={19} className="setoran-causal-icon" />
          </span>
          <span className="setoran-causal-title">Hitungan Kas Laci</span>
          {operationalEntryCount > 0 && (
            <span className="setoran-causal-count-badge tabular-nums">{operationalEntryCount}</span>
          )}
        </span>
        <span className="setoran-causal-summary-right">
          <span className={`setoran-causal-summary-val tabular-nums ${cycleOmzetDisplay < 0 ? 'is-negative' : cycleOmzetDisplay > 0 ? 'is-positive' : 'is-muted'}`}>
            Omzet {formattedOmzetSummary}
          </span>
          <ChevronDown
            size={16}
            className={`setoran-accordion-chevron ${isExpanded ? 'is-open' : ''}`}
            aria-hidden="true"
          />
        </span>
      </button>

      {isExpanded && (
        <div id="setoran-causal-body" className="setoran-causal-body">
          <div className="setoran-causal-subhead">
            <span className="setoran-causal-subhint">
              {stockChecksCount === 0 && cycleAvailableUnits > 0 ? (
                <button
                  type="button"
                  className="setoran-causal-inline-text-link"
                  onClick={onOpenCekStok}
                >
                  Belum cek stok · Cek sekarang →
                </button>
              ) : (
                'Alur kas laci siklus berjalan'
              )}
            </span>
            <button
              type="button"
              className="setoran-causal-link"
              onClick={() => onOpenBiayaScreen(activeDrawer === 'JASA' ? 'PEMASUKAN' : 'PENGELUARAN')}
            >
              <span>Kelola Biaya</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>

          {/* Single-surface ledger rows: transparent equation without nested card clutter */}
          <div className="setoran-ledger-list">
            <div className="setoran-ledger-row">
              <div className="setoran-ledger-meta">
                <span>Potensi jual total stok</span>
              </div>
              <strong className="tabular-nums is-neutral">
                <MoneyDisplay amount={cycleRetailPotential} size="sm" showPlus={cycleRetailPotential > 0} />
              </strong>
            </div>

        <div className="setoran-ledger-row">
          <div className="setoran-ledger-meta">
            <span>
              Pemasukan lain{cycleIncomes.length > 0 ? ` (${cycleIncomes.length})` : ''}
            </span>
          </div>
          <strong className={`tabular-nums ${otherIncomeTotal > 0 ? 'is-positive' : 'is-muted'}`}>
            <MoneyDisplay amount={otherIncomeTotal} size="sm" showPlus={otherIncomeTotal > 0} />
          </strong>
        </div>

        <div className="setoran-ledger-row">
          <div className="setoran-ledger-meta">
            <span>
              Biaya operasional{cycleOperationalExpensesList.length > 0 ? ` (${cycleOperationalExpensesList.length})` : ''}
            </span>
          </div>
          <strong className={`tabular-nums ${expensesOperationalTotal > 0 ? 'is-negative' : 'is-muted'}`}>
            <MoneyDisplay amount={expensesOperationalTotal > 0 ? -expensesOperationalTotal : 0} size="sm" />
          </strong>
        </div>

        {cycleDiscountMax > 0 && (
          <div className="setoran-ledger-row is-info">
            <div className="setoran-ledger-meta">
              <span>Diskon manual</span>
            </div>
            <span className="tabular-nums is-negative">
              −Rp {fmt(cycleDiscountMax)}
            </span>
          </div>
        )}

        {cycleDamageUnits > 0 && (
          <div className="setoran-ledger-row is-info">
            <div className="setoran-ledger-meta">
              <span>Barang rusak ({cycleDamageUnits} pcs)</span>
            </div>
            <span className="tabular-nums is-negative">
              −Rp {fmt(cycleDamageLoss)}
            </span>
          </div>
        )}

        {cycleEndingRetail > 0 && (
          <div className="setoran-ledger-row is-info">
            <div className="setoran-ledger-meta">
              <span>Sisa barang ({cycleEndingUnits} pcs)</span>
            </div>
            <span className="tabular-nums is-negative">
              −Rp {fmt(cycleEndingRetail)}
            </span>
          </div>
        )}

        {activeCycle && (
          <>
            <div className="setoran-ledger-row">
              <div className="setoran-ledger-meta">
                <span>Omzet bersih siklus</span>
              </div>
              <strong className={`tabular-nums ${activeCycle.omzetBersih < 0 ? 'is-negative' : 'is-positive'}`}>
                {activeCycle.omzetBersih < 0 ? `−Rp ${fmt(Math.abs(activeCycle.omzetBersih))}` : `Rp ${fmt(activeCycle.omzetBersih)}`}
              </strong>
            </div>
            {activeCycle.receivedAmount !== null && (
              <div className="setoran-ledger-row">
                <div className="setoran-ledger-meta">
                  <span>Saldo akhir toko (Omzet − Setoran)</span>
                </div>
                <strong className={`tabular-nums ${activeCycle.saldoAkhirToko < 0 ? 'is-negative' : 'is-positive'}`}>
                  {activeCycle.saldoAkhirToko < 0 ? `−Rp ${fmt(Math.abs(activeCycle.saldoAkhirToko))}` : `Rp ${fmt(activeCycle.saldoAkhirToko)}`}
                </strong>
              </div>
            )}
          </>
        )}
      </div>

      {/* Unified Quick-Add Bar + Recorded Operational Items Expander */}
      <div className="setoran-causal-toolbar">
        <button
          type="button"
          className={`setoran-causal-inline-chip ${activeDrawer === 'BIAYA' ? 'active' : ''}`}
          aria-pressed={activeDrawer === 'BIAYA'}
          onClick={() => toggleDrawer('BIAYA')}
        >
          <Plus size={13} aria-hidden="true" />
          <span>Biaya Laci</span>
        </button>

        <button
          type="button"
          className={`setoran-causal-inline-chip ${activeDrawer === 'JASA' ? 'active' : ''}`}
          aria-pressed={activeDrawer === 'JASA'}
          onClick={() => toggleDrawer('JASA')}
        >
          <SolarBanknote2Linear size={13} />
          <span>Pemasukan Jasa</span>
        </button>

        {operationalEntryCount > 0 && (
          <button
            type="button"
            className={`setoran-causal-inline-chip is-count ${showCycleItems ? 'active' : ''}`}
            aria-expanded={showCycleItems}
            onClick={() => setShowCycleItems((prev) => !prev)}
          >
            <span>Catatan ({operationalEntryCount})</span>
            {showCycleItems ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
          </button>
        )}
      </div>

      {/* Inline Quick Entry: Biaya Operasional */}
      <AnimatePresence initial={false}>
        {activeDrawer === 'BIAYA' && (
          <motion.div
            key="drawer-biaya"
            className="setoran-causal-inline-form"
            initial={{ opacity: 0, y: prefersReduced ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReduced ? 0 : -4, transition: getExitTransition(prefersReduced) }}
            transition={getEnterTransition(prefersReduced)}
          >
            <div className="slip-drawer-header">
              <div className="drawer-header-left">
                <SolarBillListLinear size={14}  style={{ color: "var(--amber)" }}/>
                <span className="drawer-header-title">Catat Biaya Operasional</span>
              </div>
              <button
                type="button"
                className="drawer-btn-close"
                onClick={() => setActiveDrawer('NONE')}
              >
                Tutup
              </button>
            </div>

            <div className="setoran-source-toggle" style={{ marginBottom: '8px' }} role="group" aria-label="Kategori biaya atau diskon">
              <button
                type="button"
                className={`setoran-source-pill ${expCategory === 'OPERASIONAL' ? 'active' : ''}`}
                aria-pressed={expCategory === 'OPERASIONAL'}
                onClick={() => setExpCategory('OPERASIONAL')}
              >
                Biaya Rutin
              </button>
              <button
                type="button"
                className={`setoran-source-pill ${expCategory === 'DISKON' ? 'active' : ''}`}
                aria-pressed={expCategory === 'DISKON'}
                onClick={() => {
                  setExpCategory('DISKON');
                  if (!expDesc.trim()) setExpDesc('Diskon Pelanggan');
                }}
              >
                Diskon
              </button>
            </div>

            <div className="quick-chips-row" style={{ marginBottom: '8px' }}>
              {(expCategory === 'DISKON'
                ? ['Diskon', 'Berkah Jumat', 'Promo Harian', 'Diskon Belanja']
                : ['Kantong Plastik', 'Gas Elpiji', 'Es Batu', 'Listrik / Token']
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`quick-chip-btn ${expDesc === preset ? 'active' : ''}`}
                  aria-pressed={expDesc === preset}
                  onClick={() => {
                    if (preset === 'Diskon') {
                      setExpCategory('DISKON');
                    }
                    setExpDesc(preset);
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>

            {expCategory === 'DISKON' && (
              <div style={{ marginBottom: '8px' }}>
                <div className="quick-chips-row" style={{ marginBottom: '4px' }}>
                  <button
                    type="button"
                    className={`quick-chip-btn ${expDiscountDay === null ? 'active' : ''}`}
                    aria-pressed={expDiscountDay === null}
                    onClick={() => setExpDiscountDay(null)}
                  >
                    Semua Hari
                  </button>
                  {CAUSAL_WEEKDAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      className={`quick-chip-btn ${expDiscountDay === day ? 'active' : ''}`}
                      aria-pressed={expDiscountDay === day}
                      onClick={() => setExpDiscountDay(day)}
                    >
                      {day}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                  Pilih hari penanda (opsional · diskon berlaku kapan saja).
                </span>
              </div>
            )}

            <div className="form-row-pair" style={{ marginBottom: '8px' }}>
              <div className="field-group">
                <label htmlFor="setoran-exp-desc" className="field-label">
                  {expCategory === 'DISKON' ? 'Keterangan Diskon' : 'Keperluan'}
                </label>
                <input
                  id="setoran-exp-desc"
                  type="text"
                  className="field-input"
                  placeholder={expCategory === 'DISKON' ? 'Misal: Diskon pelanggan, promo' : 'Misal: Kresek, token listrik'}
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="setoran-exp-amt" className="field-label">Nominal (Rp)</label>
                <CurrencyInput
                  id="setoran-exp-amt"
                  value={expAmountStr.replace(/\D/g, '')}
                  placeholder="Rp 0"
                  className="field-input tabular-nums"
                  onValueChange={(raw) => setExpAmountStr(raw ? formatRupiahDigits(raw) : '')}
                />
              </div>
            </div>

            <div className="quick-nominal-row" style={{ marginTop: 0, marginBottom: '8px' }} role="group" aria-label="Pilih cepat nominal biaya">
              {(expCategory === 'DISKON' ? [1_000, 2_000, 5_000, 10_000] : [5_000, 10_000, 20_000, 50_000]).map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`quick-nominal-chip ${parseRupiahDigits(expAmountStr) === amt ? 'active' : ''}`}
                  onClick={() => setExpAmountStr(formatRupiahDigits(String(amt)))}
                >
                  {amt / 1000} rb
                </button>
              ))}
            </div>

            <div className="setoran-source-toggle" role="group" aria-label="Sumber dana biaya">
              <button
                type="button"
                className={`setoran-source-pill ${expSource === 'LACI' ? 'active' : ''}`}
                aria-pressed={expSource === 'LACI'}
                onClick={() => setExpSource('LACI')}
              >
                Uang Laci (Potong Setoran)
              </button>
              <button
                type="button"
                className={`setoran-source-pill ${expSource === 'PRIBADI' ? 'active' : ''}`}
                aria-pressed={expSource === 'PRIBADI'}
                onClick={() => setExpSource('PRIBADI')}
              >
                Uang Pribadi (Tanpa Potong)
              </button>
            </div>

            {previewAfterExpense !== null && (
              <div className={`setoran-preview-banner ${expSource === 'LACI' ? 'impact' : 'neutral'}`}>
                <span>
                  {expSource !== 'LACI'
                    ? 'Target setoran tetap (biaya pribadi):'
                    : !previewAfterExpense.hasNewDepositDue && previewAfterExpense.previousExpectedTotal > 0
                    ? 'Kewajiban baru Rp 0 (acuan terakhir):'
                    : 'Target setoran akan menjadi:'}
                </span>
                <strong className="tabular-nums">
                  <MoneyDisplay amount={previewAfterExpense.expectedDeposit} size="inline" animate />
                </strong>
              </div>
            )}

            {(() => {
              const missingExpDesc = !expDesc.trim();
              const missingExpAmt = parseRupiahDigits(expAmountStr) <= 0;
              const isExpInvalid = canMutate && !isSyncing && (missingExpDesc || missingExpAmt);
              const expInvalidLabel =
                missingExpDesc && missingExpAmt
                  ? 'Belum lengkap · Ada yang belum terisi'
                  : missingExpDesc
                    ? 'Belum lengkap · Isi keperluan biaya'
                    : missingExpAmt
                      ? 'Belum lengkap · Isi nominal'
                      : null;
              return (
                <AnimatedSaveButton
                  isInvalid={isExpInvalid}
                  invalidLabel={expInvalidLabel}
                  validLabel="Simpan Biaya ke Setoran"
                  isSyncing={isSyncing}
                  disabled={!canMutate || isSyncing}
                  onClick={() => {
                    if (isExpInvalid) {
                      const focusTarget = document.getElementById(
                        missingExpDesc ? 'setoran-exp-desc' : 'setoran-exp-amt',
                      ) as HTMLElement | null;
                      focusTarget?.focus();
                      focusTarget?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
                      return;
                    }
                    void handleSubmitExpense();
                  }}
                />
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inline Quick Entry: Pemasukan Lain / Jasa */}
      <AnimatePresence initial={false}>
        {activeDrawer === 'JASA' && (
          <motion.div
            key="drawer-jasa"
            className="setoran-causal-inline-form"
            initial={{ opacity: 0, y: prefersReduced ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReduced ? 0 : -4, transition: getExitTransition(prefersReduced) }}
            transition={getEnterTransition(prefersReduced)}
          >
            <div className="slip-drawer-header">
              <div className="drawer-header-left">
                <SolarBanknote2Linear size={14}  style={{ color: "var(--green)" }}/>
                <span className="drawer-header-title">Catat Pemasukan / Jasa</span>
              </div>
              <button
                type="button"
                className="drawer-btn-close"
                onClick={() => setActiveDrawer('NONE')}
              >
                Tutup
              </button>
            </div>

            <div className="quick-chips-row" style={{ marginBottom: '8px' }}>
              {['Jasa seduh mie', 'Titip jual', 'Komisi', 'Kardus bekas'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`quick-chip-btn ${incName === preset ? 'active' : ''}`}
                  aria-pressed={incName === preset}
                  onClick={() => setIncName(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="field-group" style={{ marginBottom: '8px' }}>
              <label htmlFor="setoran-inc-name" className="field-label">Nama Pemasukan</label>
              <input
                id="setoran-inc-name"
                type="text"
                className="field-input"
                placeholder="Contoh: Jasa seduh mie"
                value={incName}
                onChange={(e) => setIncName(e.target.value)}
              />
            </div>

            <div className="form-row-pair" style={{ marginBottom: '8px' }}>
              <div className="field-group">
                <label htmlFor="setoran-inc-nom" className="field-label">Tarif / Kali (Rp)</label>
                <CurrencyInput
                  id="setoran-inc-nom"
                  value={incNominalStr.replace(/\D/g, '')}
                  placeholder="Rp 0"
                  className="field-input tabular-nums"
                  onValueChange={(raw) => setIncNominalStr(raw ? formatRupiahDigits(raw) : '')}
                />
              </div>
              <div className="field-group">
                <label htmlFor="setoran-inc-qty" className="field-label">Jumlah Kali</label>
                <input
                  id="setoran-inc-qty"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  className="field-input tabular-nums"
                  value={incQty}
                  onChange={(e) => setIncQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                />
              </div>
            </div>

            <div className="quick-nominal-row" style={{ marginTop: 0, marginBottom: '8px' }} role="group" aria-label="Pilih cepat tarif pemasukan">
              {[2_000, 5_000, 10_000, 20_000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`quick-nominal-chip ${parseRupiahDigits(incNominalStr) === amt ? 'active' : ''}`}
                  onClick={() => setIncNominalStr(formatRupiahDigits(String(amt)))}
                >
                  {amt / 1000} rb
                </button>
              ))}
            </div>

            {previewAfterIncome !== null && (
              <div className="setoran-preview-banner positive">
                <span>Target setoran akan menjadi:</span>
                <strong className="tabular-nums">
                  <MoneyDisplay amount={previewAfterIncome.expectedDeposit} size="inline" animate />
                </strong>
              </div>
            )}

            {(() => {
              const missingIncName = !incName.trim();
              const missingIncAmt = parseRupiahDigits(incNominalStr) <= 0;
              const isIncInvalid = canMutate && !isSyncing && (missingIncName || missingIncAmt);
              const incInvalidLabel =
                missingIncName && missingIncAmt
                  ? 'Belum lengkap · Ada yang belum terisi'
                  : missingIncName
                    ? 'Belum lengkap · Isi nama pemasukan'
                    : missingIncAmt
                      ? 'Belum lengkap · Isi tarif pemasukan'
                      : null;
              return (
                <AnimatedSaveButton
                  isInvalid={isIncInvalid}
                  invalidLabel={incInvalidLabel}
                  validLabel="Simpan Pemasukan ke Setoran"
                  isSyncing={isSyncing}
                  disabled={!canMutate || isSyncing}
                  onClick={() => {
                    if (isIncInvalid) {
                      const focusTarget = document.getElementById(
                        missingIncName ? 'setoran-inc-name' : 'setoran-inc-nom',
                      ) as HTMLElement | null;
                      focusTarget?.focus();
                      focusTarget?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
                      return;
                    }
                    void handleSubmitIncome();
                  }}
                />
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recorded operational entries in current cycle with instant cancel/void */}
      <AnimatePresence initial={false}>
        {operationalEntryCount > 0 && showCycleItems && (
          <motion.div
            key="causal-entry-list"
            className="setoran-causal-entry-list"
            initial={{ opacity: 0, y: prefersReduced ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReduced ? 0 : -4, transition: getExitTransition(prefersReduced) }}
            transition={getEnterTransition(prefersReduced)}
          >
            {cycleIncomes.map((inc) => {
              const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, inc.occurredAt));
              return (
                <div key={inc.id} className="recorded-entry-row">
                  <div className="recorded-entry-meta">
                    <strong>{inc.name} ({inc.quantity}x)</strong>
                    <span className="recorded-entry-sub tabular-nums">
                      Pemasukan Jasa · +Rp {fmt(inc.totalAmount)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="recorded-entry-cancel-btn"
                    disabled={!canMutate || isSyncing || isClosed}
                    title={isClosed ? 'Terkunci di periode yang ditutup' : 'Batalkan catatan pemasukan'}
                    onClick={() => onRequestCancelRecord('OTHER_INCOME', inc.id, `${inc.name} (+Rp ${fmt(inc.totalAmount)})`, inc.occurredAt)}
                  >
                    <InteractiveDeleteIcon size={14} />
                    <span>{isClosed ? 'Terkunci' : 'Batalkan'}</span>
                  </button>
                </div>
              );
            })}

            {cycleExpenses.map((exp) => {
              const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, exp.occurredAt));
              return (
                <div key={exp.id} className="recorded-entry-row">
                  <div className="recorded-entry-meta">
                    <strong>{exp.description}</strong>
                    <span className="recorded-entry-sub tabular-nums">
                      {exp.sourceMoney === 'LACI' ? 'Uang Laci' : 'Uang Pribadi'} · −Rp {fmt(exp.amount)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="recorded-entry-cancel-btn"
                    disabled={!canMutate || isSyncing || isClosed}
                    title={isClosed ? 'Terkunci di periode yang ditutup' : 'Batalkan catatan biaya'}
                    onClick={() => onRequestCancelRecord('EXPENSE', exp.id, `${exp.description} (−Rp ${fmt(exp.amount)})`, exp.occurredAt)}
                  >
                    <InteractiveDeleteIcon size={14} />
                    <span>{isClosed ? 'Terkunci' : 'Batalkan'}</span>
                  </button>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
        </div>
      )}
    </section>
  );
}
