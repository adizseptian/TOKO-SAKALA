import { SolarDangerTriangleLinear, SolarTuning2Linear, SolarWalletMoneyLinear } from '../../components/icons/SolarFocusIcons';
import { Check, ChevronDown } from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { CurrencyInput } from '@/components/micro/CurrencyInput';
import { toLocalDateKey, yesterdayLocalDateKey, parseLocalDateKey, localDateKeyToIso } from '@/utils/localDate';
import { prefersReducedMotion } from '@/utils/motion';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import { formatRupiahInput, parseRupiahInput } from '../appShared';
import type { AppModalsProps } from './modalTypes';

export function DepositAndDateModals({
  docPayload,
  storeSummary,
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
  showPurchaseDateModal,
  setShowPurchaseDateModal,
  purchaseDateTab,
  setPurchaseDateTab,
  setPurchaseDateKey,
  customPurchaseDateInput,
  setCustomPurchaseDateInput,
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
  showWithdrawModal,
  setShowWithdrawModal,
  withdrawAmountStr,
  setWithdrawAmountStr,
  withdrawNote,
  setWithdrawNote,
  handleSaveWithdrawal,
  showRingkasanDatePicker,
  setShowRingkasanDatePicker,
  ringkasanAnchorDate,
  setRingkasanAnchorDate,
  showDepositNoteInput,
  setShowDepositNoteInput,
  depositNote,
  setDepositNote,
  showTimelineSheet,
  setShowTimelineSheet,
  showTimelineFilterSheet,
  setShowTimelineFilterSheet,
  timelineFilter,
  expandedDays,
  setExpandedDays,
}: AppModalsProps) {
  return (
    <>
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
                const check = assertTransactionDateAllowed(docPayload.closedPeriods, iso, 'Tanggal setoran');
                if (!check.ok) {
                  showToast(check.message);
                  return;
                }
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
              const iso = customPurchaseDateInput ? localDateKeyToIso(customPurchaseDateInput) : null;
              if (parsed && iso) {
                const check = assertTransactionDateAllowed(docPayload.closedPeriods, iso, 'Tanggal nota belanja');
                if (!check.ok) {
                  showToast(check.message);
                  return;
                }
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
          <p className="sakala-prose-note sakala-prose-note--mt-xs" style={{ color: 'var(--ink)' }}>
            Jika ada selisih kurang, tanyakan kepada mitra apakah terdapat nota belanja darurat, uang kembalian pelanggan di laci kasir, atau transaksi piutang. Catat alasan tersebut di kolom <em>Keterangan</em> sebelum menekan Simpan.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowDiscrepancyModal(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Mengerti &amp; Kembali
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
            <span>Setoran Seharusnya Saat Ini:</span>
            <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
              Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expectedDeposit)}
            </strong>
          </div>
        </div>

        <div style={{ padding: '10px 12px', background: 'var(--paper)', borderRadius: '10px', border: '1px solid var(--border-hairline)', fontSize: '12px', color: 'var(--ink)', marginBottom: '16px' }}>
          <strong>Prinsip:</strong>
          <p className="sakala-prose-note sakala-prose-note--mt-xs">
            Diskon manual digabungkan ke pengeluaran. Selisih lebih/kurang maupun periode berstatus Tutup Periode bersifat selesai dan tidak memengaruhi setoran periode berikutnya.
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

      {/* Sheet: Catat Ambil Uang Pribadi */}
      <ResponsiveSheet
        open={showWithdrawModal}
        onOpenChange={setShowWithdrawModal}
        title="Ambil Uang Toko (Pribadi)"
        snapPoints={[0.84, 0.96]}
      >
        <div className="prive-intro-banner">
          <div className="prive-intro-title">
            <SolarWalletMoneyLinear size={16}  style={{ color: "var(--amber)" }}/>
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
          {[50000, 100000, 200000, 500000].map((amt) => (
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
          {['Rumah Tangga', 'Gaji Pemilik', 'Keperluan Darurat', 'Belanja Pribadi'].map((reason) => (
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
          {(() => {
            const withdrawIncomplete =
              serverDataLoaded &&
              syncStatus.isOnline &&
              !syncStatus.isSyncing &&
              parseRupiahInput(withdrawAmountStr) <= 0;
            return (
              <button
                type="button"
                className={`btn btn-primary biaya-submit-btn ${withdrawIncomplete ? 'is-incomplete' : ''}`}
                aria-disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing ? 'true' : undefined}
                data-incomplete={withdrawIncomplete ? 'true' : undefined}
                onClick={() => {
                  if (withdrawIncomplete) {
                    const input = document.getElementById('with-amount') as HTMLElement | null;
                    input?.focus();
                    input?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
                  }
                  handleSaveWithdrawal();
                }}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ minHeight: '48px', width: '100%', fontSize: '13.5px', fontWeight: 600, borderRadius: '14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                {withdrawIncomplete ? (
                  <SolarDangerTriangleLinear size={16} />
                ) : (
                  <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                )}
                <span>
                  {syncStatus.isSyncing
                    ? 'Menyimpan...'
                    : withdrawIncomplete
                    ? 'Belum lengkap · Isi nominal'
                    : 'Simpan Pengambilan Uang'}
                </span>
              </button>
            );
          })()}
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
            ].map((chip) => (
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
                <SolarTuning2Linear size={16} />
                <span>Filter</span>
                {timelineFilterCount > 0 && (
                  <span key={timelineFilterCount} className="utility-filter-badge tabular-nums">{timelineFilterCount}</span>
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
                      <button
                        type="button"
                        className="timeline-day-accordion-btn"
                        onClick={() => setExpandedDays((prev) => ({ ...prev, [group.dateKey]: !isExpanded }))}
                        aria-expanded={isExpanded}
                        style={{
                          borderBottom: isExpanded ? '1px solid var(--border-hairline)' : 'none',
                        }}
                      >
                        <strong style={{ fontSize: '12px' }}>{group.dateTitle}</strong>
                        <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span>{group.items.length} aktivitas</span>
                          <ChevronDown size={14} className={`accordion-chevron ${isExpanded ? 'is-open' : ''}`} aria-hidden="true" />
                        </span>
                      </button>

                      <div
                        className={`accordion-glide ${isExpanded ? 'is-open' : ''}`}
                        aria-hidden={!isExpanded}
                        inert={!isExpanded || undefined}
                      >
                        <div className="accordion-glide-inner">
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
                        </div>
                      </div>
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
