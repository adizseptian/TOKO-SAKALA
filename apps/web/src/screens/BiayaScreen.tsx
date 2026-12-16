import { useRef, useState } from 'react';
import { CheckCircle2, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { CurrencyInput } from '@/components/micro/CurrencyInput';
import { InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import { runStoreFinancialEngine, type StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import { prefersReducedMotion } from '@/utils/motion';
import {
  formatRupiahInput,
  parseRupiahInput,
  type ProductItem,
  type Screen,
  type SyncStatusState,
} from './appShared';

export type BiayaDiscountDay = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';

const DISCOUNT_WEEKDAYS: readonly BiayaDiscountDay[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

const OPERATIONAL_QUICK_PRESETS = [
  'Kantong Plastik',
  'Listrik / Token',
  'Gas Elpiji',
  'Diskon',
  'Parkir / Kurir',
  'Kebersihan',
] as const;

const DISCOUNT_QUICK_PRESETS = [
  'Diskon',
  'Diskon Gas / Token',
  'Diskon Pelanggan',
  'Promo Harian',
  'Potongan Nota',
  'Diskon Belanja',
] as const;

export interface BiayaScreenProps {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  expectedAmount: number;
  biayaTab: 'PENGELUARAN' | 'PEMASUKAN';
  setBiayaTab: (tab: 'PENGELUARAN' | 'PEMASUKAN') => void;
  expenseName: string;
  setExpenseName: (name: string) => void;
  expenseAmountStr: string;
  setExpenseAmountStr: (val: string) => void;
  expenseSourceMoney: 'LACI' | 'PRIBADI';
  setExpenseSourceMoney: (source: 'LACI' | 'PRIBADI') => void;
  expenseCategory: 'OPERASIONAL' | 'DISKON';
  setExpenseCategory: (cat: 'OPERASIONAL' | 'DISKON') => void;
  expenseDiscountDay: BiayaDiscountDay | null;
  setExpenseDiscountDay: (day: BiayaDiscountDay | null) => void;
  otherIncomeName: string;
  setOtherIncomeName: (name: string) => void;
  otherIncomeNominalStr: string;
  setOtherIncomeNominalStr: (val: string) => void;
  otherIncomeQty: number;
  setOtherIncomeQty: (qty: number) => void;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  navigateToScreen: (screen: Screen) => void;
  handleSaveExpense: () => void | Promise<void>;
  handleSaveOtherIncome: () => void | Promise<void>;
  requestVoidOperationalEntry: (
    kind: 'EXPENSE' | 'OTHER_INCOME',
    id: string,
    label: string,
    occurredAt: string
  ) => void;
}

export function BiayaScreen({
  docPayload,
  catalogList,
  storeSummary,
  expectedAmount,
  biayaTab,
  setBiayaTab,
  expenseName,
  setExpenseName,
  expenseAmountStr,
  setExpenseAmountStr,
  expenseSourceMoney,
  setExpenseSourceMoney,
  expenseCategory,
  setExpenseCategory,
  expenseDiscountDay,
  setExpenseDiscountDay,
  otherIncomeName,
  setOtherIncomeName,
  otherIncomeNominalStr,
  setOtherIncomeNominalStr,
  otherIncomeQty,
  setOtherIncomeQty,
  serverDataLoaded,
  syncStatus,
  navigateToScreen,
  handleSaveExpense,
  handleSaveOtherIncome,
  requestVoidOperationalEntry,
}: BiayaScreenProps) {
  const expenseSubmitLockRef = useRef(false);
  const incomeSubmitLockRef = useRef(false);
  const [submittingExpense, setSubmittingExpense] = useState(false);
  const [submittingIncome, setSubmittingIncome] = useState(false);

  const onSubmitExpenseSafe = async () => {
    if (expenseSubmitLockRef.current || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing) {
      return;
    }
    expenseSubmitLockRef.current = true;
    setSubmittingExpense(true);
    try {
      await handleSaveExpense();
    } finally {
      expenseSubmitLockRef.current = false;
      setSubmittingExpense(false);
    }
  };

  const onSubmitIncomeSafe = async () => {
    if (incomeSubmitLockRef.current || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing) {
      return;
    }
    incomeSubmitLockRef.current = true;
    setSubmittingIncome(true);
    try {
      await handleSaveOtherIncome();
    } finally {
      incomeSubmitLockRef.current = false;
      setSubmittingIncome(false);
    }
  };

  const expenseBusy = syncStatus.isSyncing || submittingExpense;
  const incomeBusy = syncStatus.isSyncing || submittingIncome;

  const draftExpenseNominal = parseRupiahInput(expenseAmountStr);
  const draftIncomeNominal = parseRupiahInput(otherIncomeNominalStr);
  const draftIncomeTotal = draftIncomeNominal * Math.max(1, otherIncomeQty);

  let simulatedExpected = expectedAmount;
  let isSimulating = false;
  if (biayaTab === 'PENGELUARAN' && draftExpenseNominal > 0) {
    isSimulating = true;
    simulatedExpected = runStoreFinancialEngine(
      {
        ...docPayload,
        expenses: [
          {
            id: 'sim-exp',
            occurredAt: new Date().toISOString(),
            description: expenseName || (expenseCategory === 'DISKON' ? 'Simulasi diskon' : 'Simulasi biaya'),
            amount: draftExpenseNominal,
            sourceMoney: expenseSourceMoney,
            expenseCategory,
            discountDay: expenseCategory === 'DISKON' ? expenseDiscountDay : null,
          },
          ...(docPayload.expenses || []),
        ],
      },
      catalogList
    ).expectedDeposit;
  } else if (biayaTab === 'PEMASUKAN' && draftIncomeTotal > 0) {
    isSimulating = true;
    simulatedExpected = runStoreFinancialEngine(
      {
        ...docPayload,
        otherIncomes: [
          {
            id: 'sim-inc',
            occurredAt: new Date().toISOString(),
            name: otherIncomeName || 'Simulasi jasa',
            nominal: draftIncomeNominal,
            quantity: Math.max(1, otherIncomeQty),
            totalAmount: draftIncomeTotal,
          },
          ...(docPayload.otherIncomes || []),
        ],
      },
      catalogList
    ).expectedDeposit;
  }

  const sortedExpenses = [...(docPayload.expenses || [])].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
  );
  const sortedOtherIncomes = [...(docPayload.otherIncomes || [])].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
  );

  return (
    <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Live Causal Bridge Banner linking Biaya & Pemasukan directly to Setoran */}
      <div className="biaya-causal-banner" role="region" aria-label="Dampak langsung ke setoran mitra">
        <div className="biaya-causal-metrics">
          <div className="biaya-causal-metric">
            <span className="biaya-causal-kicker">Uang Siap Setoran</span>
            <strong className="biaya-causal-val tabular-nums">
              Rp {new Intl.NumberFormat('id-ID').format(expectedAmount)}
            </strong>
            {isSimulating && (
              <span className="biaya-causal-sim tabular-nums">
                Simulasi input: Rp {new Intl.NumberFormat('id-ID').format(simulatedExpected)}
              </span>
            )}
          </div>
          <div className="biaya-causal-metric">
            <span className="biaya-causal-kicker">Saldo Akhir Toko</span>
            <strong className="biaya-causal-val tabular-nums">
              {storeSummary.saldoAkhirToko < 0 ? '−' : ''}Rp {new Intl.NumberFormat('id-ID').format(Math.abs(storeSummary.saldoAkhirToko))}
            </strong>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-paper biaya-causal-jump"
          onClick={() => navigateToScreen('setoran')}
        >
          Buka Setoran →
        </button>
      </div>

      {/* Segmented Switch: Biaya vs Pemasukan Lain */}
      <div className="segmented-tabs-bar" style={{ marginBottom: 0 }}>
        <button
          type="button"
          className={`segmented-tab-btn ${biayaTab === 'PENGELUARAN' ? 'active' : ''}`}
          aria-pressed={biayaTab === 'PENGELUARAN'}
          onClick={() => setBiayaTab('PENGELUARAN')}
        >
          <ReceiptText size={14} />
          <span>Biaya Operasional</span>
        </button>
        <button
          type="button"
          className={`segmented-tab-btn ${biayaTab === 'PEMASUKAN' ? 'active' : ''}`}
          aria-pressed={biayaTab === 'PEMASUKAN'}
          onClick={() => setBiayaTab('PEMASUKAN')}
        >
          <Plus size={14} />
          <span>Pemasukan Lain</span>
        </button>
      </div>

      {biayaTab === 'PENGELUARAN' ? (
        <>
          {/* Summary Ledger Strip */}
          <div className="biaya-hero-summary" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>
                Total Biaya &amp; Diskon Tercatat
              </span>
              <strong style={{ fontSize: '18px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
                Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesTotal)}
              </strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 10px', fontSize: '12px', color: 'var(--muted)', paddingTop: '8px', borderTop: '1px solid var(--border-hairline)' }}>
              <span>Operasional: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesOperational)}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Diskon: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(storeSummary.discountTotal.max)}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Laci: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}</strong></span>
            </div>
          </div>

          {/* Entry Form */}
          <ScrollReveal yOffset={10}>
          <div className="form-card" style={{ padding: '20px' }}>
            <div style={{ marginBottom: '14px' }}>
              <span className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                Jenis Pengeluaran
              </span>
              <div className="segmented-tabs-bar" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className={`segmented-tab-btn ${expenseCategory === 'OPERASIONAL' ? 'active' : ''}`}
                  aria-pressed={expenseCategory === 'OPERASIONAL'}
                  onClick={() => setExpenseCategory('OPERASIONAL')}
                >
                  <span>Biaya Rutin</span>
                </button>
                <button
                  type="button"
                  className={`segmented-tab-btn ${expenseCategory === 'DISKON' ? 'active' : ''}`}
                  aria-pressed={expenseCategory === 'DISKON'}
                  onClick={() => {
                    setExpenseCategory('DISKON');
                    if (!expenseName.trim()) setExpenseName('Diskon Pelanggan');
                  }}
                >
                  <span>Diskon</span>
                </button>
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <span className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                {expenseCategory === 'DISKON' ? 'Pilih Cepat Diskon' : 'Pilih Cepat'}
              </span>
              <div className="template-chip-row" style={{ marginBottom: 0 }}>
                {(expenseCategory === 'DISKON' ? DISCOUNT_QUICK_PRESETS : OPERATIONAL_QUICK_PRESETS).map((preset) => {
                  const isActivePreset =
                    preset === 'Diskon'
                      ? expenseCategory === 'DISKON' && (expenseName === 'Diskon' || !expenseName.trim())
                      : expenseName === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      className={`template-chip-btn ${isActivePreset ? 'active' : ''}`}
                      aria-pressed={isActivePreset}
                      onClick={() => {
                        if (preset === 'Diskon') {
                          setExpenseCategory('DISKON');
                        } else if (expenseCategory === 'DISKON' && (OPERATIONAL_QUICK_PRESETS as readonly string[]).includes(preset)) {
                          setExpenseCategory('OPERASIONAL');
                          setExpenseDiscountDay(null);
                        }
                        setExpenseName(preset);
                      }}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {expenseCategory === 'DISKON' && (
              <div style={{ marginBottom: '14px' }}>
                <span className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                  Pilih Hari Diskon (Opsional · Berlaku Kapan Saja)
                </span>
                <div className="template-chip-row" style={{ marginBottom: '4px' }}>
                  <button
                    type="button"
                    className={`template-chip-btn ${expenseDiscountDay === null ? 'active' : ''}`}
                    aria-pressed={expenseDiscountDay === null}
                    onClick={() => setExpenseDiscountDay(null)}
                  >
                    Semua Hari
                  </button>
                  {DISCOUNT_WEEKDAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      className={`template-chip-btn ${expenseDiscountDay === day ? 'active' : ''}`}
                      aria-pressed={expenseDiscountDay === day}
                      onClick={() => setExpenseDiscountDay(day)}
                    >
                      {day}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: '12px', color: 'var(--muted)', display: 'block', lineHeight: 1.4 }}>
                  Hari hanya untuk penanda catatan; nominal diskon tetap berlaku dan terhitung kapan saja.
                </span>
              </div>
            )}

            <div className="field-group" style={{ marginBottom: '14px' }}>
              <label htmlFor="b-name" className="field-label" style={{ fontWeight: 600 }}>
                {expenseCategory === 'DISKON' ? 'Keterangan Diskon' : 'Nama Pengeluaran'}
              </label>
              <input
                id="b-name"
                type="text"
                className="field-input"
                placeholder={expenseCategory === 'DISKON' ? 'Contoh: Diskon gas/token, pelanggan, promo' : 'Contoh: Listrik, gas, kantong kresek'}
                value={expenseName}
                onChange={(e) => setExpenseName(e.target.value)}
                onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
              />
            </div>

            <div className="field-group" style={{ marginBottom: '14px' }}>
              <label htmlFor="b-cost" className="field-label" style={{ fontWeight: 600 }}>Nominal (Rp)</label>
              <div className="template-chip-row">
                {(expenseCategory === 'DISKON' ? [1000, 2000, 5000, 10000, 20000] : [5000, 10000, 20000, 50000]).map((amt) => {
                  const formatted = formatRupiahInput(String(amt));
                  const active = parseRupiahInput(expenseAmountStr) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      className={`template-chip-btn tabular-nums ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setExpenseAmountStr(formatted)}
                    >
                      Rp {new Intl.NumberFormat('id-ID').format(amt)}
                    </button>
                  );
                })}
              </div>
              <CurrencyInput
                id="b-cost"
                value={expenseAmountStr.replace(/\D/g, '')}
                placeholder="Rp 0"
                className="field-input tabular-nums"
                onValueChange={(raw) => setExpenseAmountStr(raw ? formatRupiahInput(raw) : '')}
                onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
              />
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                Sumber Dana
              </label>
              <div className="biaya-source-grid">
                <button
                  type="button"
                  className={`biaya-source-btn ${expenseSourceMoney === 'LACI' ? 'active' : ''}`}
                  aria-pressed={expenseSourceMoney === 'LACI'}
                  onClick={() => setExpenseSourceMoney('LACI')}
                >
                  <span className="biaya-source-title">
                    <span>Uang Laci Kasir</span>
                    {expenseSourceMoney === 'LACI' && <CheckCircle2 size={14} color="var(--cta-accent)" />}
                  </span>
                  <span className="biaya-source-sub">Potong target setoran</span>
                </button>
                <button
                  type="button"
                  className={`biaya-source-btn ${expenseSourceMoney === 'PRIBADI' ? 'active' : ''}`}
                  aria-pressed={expenseSourceMoney === 'PRIBADI'}
                  onClick={() => setExpenseSourceMoney('PRIBADI')}
                >
                  <span className="biaya-source-title">
                    <span>Uang Pribadi / Lain</span>
                    {expenseSourceMoney === 'PRIBADI' && <CheckCircle2 size={14} color="var(--cta-accent)" />}
                  </span>
                  <span className="biaya-source-sub">Tanpa potong setoran</span>
                </button>
              </div>
            </div>

            {draftExpenseNominal > 0 && (
              <div className={`setoran-preview-banner ${expenseSourceMoney === 'LACI' ? 'impact' : 'neutral'}`} style={{ marginBottom: '14px' }}>
                <span>
                  {expenseCategory === 'DISKON'
                    ? 'Target setoran setelah diskon:'
                    : expenseSourceMoney === 'LACI'
                    ? 'Target setoran akan menjadi:'
                    : 'Target setoran tetap (uang pribadi):'}
                </span>
                <strong className="tabular-nums">
                  Rp {new Intl.NumberFormat('id-ID').format(simulatedExpected)}
                </strong>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              aria-busy={expenseBusy}
              onClick={onSubmitExpenseSafe}
              disabled={!serverDataLoaded || !syncStatus.isOnline || expenseBusy}
              style={{ minHeight: '46px', width: '100%', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <InteractiveSaveIcon size={17} active={expenseBusy} />
              <span>
                {expenseBusy
                  ? 'Menyimpan...'
                  : expenseCategory === 'DISKON'
                  ? 'Simpan Diskon ke Biaya'
                  : 'Simpan Biaya'}
              </span>
            </button>

            {sortedExpenses.length > 0 && (
              <div style={{ marginTop: '18px', borderTop: '1px solid var(--border-hairline)', paddingTop: '14px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)', display: 'block', marginBottom: '10px' }}>
                  Biaya &amp; Diskon Tercatat ({sortedExpenses.length})
                </span>
                <div className="recorded-entry-group">
                  {sortedExpenses.map((exp) => {
                    const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, exp.occurredAt));
                    const isDiscount = exp.expenseCategory === 'DISKON';
                    const dateStr = new Intl.DateTimeFormat('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(exp.occurredAt));
                    return (
                      <div key={exp.id} className="recorded-entry-row">
                        <div className="recorded-entry-meta">
                          <strong>
                            {exp.description}
                            {isDiscount ? (exp.discountDay ? ` · Diskon (${exp.discountDay})` : ' · Diskon') : ''}
                          </strong>
                          <span className="recorded-entry-sub tabular-nums">
                            {exp.sourceMoney === 'LACI' ? 'Uang Laci' : 'Uang Pribadi'} · {dateStr} · −Rp {new Intl.NumberFormat('id-ID').format(exp.amount)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="recorded-entry-cancel-btn"
                          disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || isClosed}
                          title={isClosed ? 'Terkunci di periode yang ditutup' : 'Batalkan catatan biaya'}
                          onClick={() =>
                            requestVoidOperationalEntry(
                              'EXPENSE',
                              exp.id,
                              `${exp.description} (−Rp ${new Intl.NumberFormat('id-ID').format(exp.amount)})`,
                              exp.occurredAt
                            )
                          }
                        >
                          <Trash2 size={13} />
                          <span>{isClosed ? 'Terkunci' : 'Batalkan'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          </ScrollReveal>
        </>
      ) : (
        <>
          {/* Section Pemasukan Lain */}
          <div className="biaya-hero-summary" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>
                Akumulasi Pemasukan Lain
              </span>
              <strong style={{ fontSize: '18px', fontWeight: 700, color: 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>
                +Rp {new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)', lineHeight: 1.45 }}>
              Jasa seduh mie, titipan barang, atau komisi sampingan yang menambah Saldo Akhir Toko dan Setoran Mitra.
            </p>
          </div>

          {/* Inline 1-Step Entry Form */}
          <ScrollReveal yOffset={10}>
          <div className="form-card" style={{ padding: '20px' }}>
            <div style={{ marginBottom: '14px' }}>
              <span className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                Pilih Cepat
              </span>
              <div className="template-chip-row" style={{ marginBottom: 0 }}>
                {['Jasa seduh mie', 'Titip jual', 'Kardus / Kemasan', 'Komisi'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`template-chip-btn ${otherIncomeName === preset ? 'active' : ''}`}
                    aria-pressed={otherIncomeName === preset}
                    onClick={() => setOtherIncomeName(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group" style={{ marginBottom: '14px' }}>
              <label className="field-label" htmlFor="inc-name" style={{ fontWeight: 600 }}>Nama Pemasukan</label>
              <input
                id="inc-name"
                type="text"
                className="field-input"
                placeholder="Contoh: Jasa seduh mie"
                value={otherIncomeName}
                onChange={(e) => setOtherIncomeName(e.target.value)}
                onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
              />
            </div>

            <div className="form-row-pair" style={{ marginBottom: '10px' }}>
              <div className="field-group">
                <label className="field-label" htmlFor="inc-nominal" style={{ fontWeight: 600 }}>Nominal (Rp / kali)</label>
                <CurrencyInput
                  id="inc-nominal"
                  value={otherIncomeNominalStr.replace(/\D/g, '')}
                  placeholder="Rp 0"
                  className="field-input tabular-nums"
                  onValueChange={(raw) => setOtherIncomeNominalStr(raw ? formatRupiahInput(raw) : '')}
                  onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="inc-qty" style={{ fontWeight: 600 }}>Jumlah kali</label>
                <input
                  id="inc-qty"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  className="field-input"
                  value={otherIncomeQty}
                  onChange={(e) => setOtherIncomeQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                />
              </div>
            </div>

            <div className="template-chip-row" style={{ marginBottom: '12px' }}>
              {[2000, 5000, 10000, 20000].map((amt) => {
                const active = parseRupiahInput(otherIncomeNominalStr) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    className={`template-chip-btn tabular-nums ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setOtherIncomeNominalStr(formatRupiahInput(String(amt)))}
                  >
                    Rp {new Intl.NumberFormat('id-ID').format(amt)}
                  </button>
                );
              })}
              {[1, 2, 5].map((q) => (
                <button
                  key={`qty-${q}`}
                  type="button"
                  className={`template-chip-btn tabular-nums ${otherIncomeQty === q ? 'active' : ''}`}
                  aria-pressed={otherIncomeQty === q}
                  onClick={() => setOtherIncomeQty(q)}
                >
                  {q}×
                </button>
              ))}
            </div>

            {draftIncomeTotal > 0 && (
              <div className="setoran-preview-banner positive" style={{ marginBottom: '14px' }}>
                <span>
                  Total pemasukan (+Rp {new Intl.NumberFormat('id-ID').format(draftIncomeTotal)}) · Target setoran:
                </span>
                <strong className="tabular-nums">
                  Rp {new Intl.NumberFormat('id-ID').format(simulatedExpected)}
                </strong>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              aria-busy={incomeBusy}
              onClick={onSubmitIncomeSafe}
              disabled={!serverDataLoaded || !syncStatus.isOnline || incomeBusy}
              style={{ minHeight: '46px', width: '100%', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <InteractiveSaveIcon size={17} active={incomeBusy} />
              <span>{incomeBusy ? 'Menyimpan...' : 'Simpan Pemasukan'}</span>
            </button>

            {sortedOtherIncomes.length > 0 && (
              <div style={{ marginTop: '18px', borderTop: '1px solid var(--border-hairline)', paddingTop: '14px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)', display: 'block', marginBottom: '10px' }}>
                  Pemasukan Tercatat ({sortedOtherIncomes.length})
                </span>
                <div className="recorded-entry-group">
                  {sortedOtherIncomes.map((inc) => {
                    const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, inc.occurredAt));
                    const dateStr = new Intl.DateTimeFormat('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(inc.occurredAt));
                    return (
                      <div key={inc.id} className="recorded-entry-row">
                        <div className="recorded-entry-meta">
                          <strong>{inc.name} ({inc.quantity} kali)</strong>
                          <span className="recorded-entry-sub tabular-nums">
                            {dateStr} · +Rp {new Intl.NumberFormat('id-ID').format(inc.totalAmount)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="recorded-entry-cancel-btn"
                          disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || isClosed}
                          title={isClosed ? 'Terkunci di periode yang ditutup' : 'Batalkan catatan pemasukan'}
                          onClick={() =>
                            requestVoidOperationalEntry(
                              'OTHER_INCOME',
                              inc.id,
                              `${inc.name} (+Rp ${new Intl.NumberFormat('id-ID').format(inc.totalAmount)})`,
                              inc.occurredAt
                            )
                          }
                        >
                          <Trash2 size={13} />
                          <span>{isClosed ? 'Terkunci' : 'Batalkan'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          </ScrollReveal>
        </>
      )}
    </div>
  );
}
