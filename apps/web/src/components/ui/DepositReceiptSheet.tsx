import { SolarCopyLinear, SolarDownloadMinimalisticLinear, SolarPrinterLinear } from '../icons/SolarFocusIcons';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { ResponsiveSheet } from '../ResponsiveSheet';
import { MoneyDisplay } from './MoneyDisplay';
import { SakalaBrandLogo } from './SakalaBrandLogo';

export interface DepositReceiptData {
  depositNumber: number;
  occurredAt: string;
  expectedAmount: number;
  receivedAmount: number;
  discrepancy: number;
  totalCycleRetailPotential?: number;
  grossSalesAfterDiscount?: number;
  otherIncomeTotal?: number;
  expensesLaci?: number;
  expensesOperational?: number;
  discountManual?: number;
  sisaBarangRetail?: number;
  omzetBersih?: number;
  saldoAkhirToko?: number;
  damageUnits?: number;
  damageLossRetail?: number;
  priorShortageCarried?: number;
  priorSurplusCredit?: number;
  surplusAboveNetOpsDamage?: number;
  notes?: string;
}

export interface DepositReceiptSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receipt: DepositReceiptData | null;
  onToast?: (msg: string) => void;
}

export function DepositReceiptSheet({
  open,
  onOpenChange,
  receipt,
  onToast,
}: DepositReceiptSheetProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  if (!receipt) return null;

  const statusTone =
    receipt.discrepancy === 0 ? 'match' : receipt.discrepancy < 0 ? 'short' : 'over';
  const statusLabel =
    receipt.discrepancy === 0 ? 'Cocok' : receipt.discrepancy < 0 ? 'Kurang Setor' : 'Lebih Setor';

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(receipt.occurredAt));

  const fmt = (n: number) => new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(n)));

  const handleCopy = async () => {
    const lines = [
      `STRUK SERAH-TERIMA SETORAN #${receipt.depositNumber}`,
      `TOKO SAKALA • ${formattedDate} WIB`,
      `Status: ${statusLabel}`,
      receipt.totalCycleRetailPotential !== undefined
        ? `Potensi Jual Total Stok Siklus: Rp ${fmt(receipt.totalCycleRetailPotential)}`
        : '',
      receipt.grossSalesAfterDiscount !== undefined
        ? `Penjualan Bersih Siklus: Rp ${fmt(receipt.grossSalesAfterDiscount)}`
        : '',
      receipt.otherIncomeTotal ? `Pemasukan Lain: +Rp ${fmt(receipt.otherIncomeTotal)}` : '',
      receipt.expensesLaci ? `Biaya Laci: -Rp ${fmt(receipt.expensesLaci)}` : '',
      receipt.discountManual ? `Diskon Manual: -Rp ${fmt(receipt.discountManual)}` : '',
      receipt.sisaBarangRetail ? `Sisa Barang: -Rp ${fmt(receipt.sisaBarangRetail)}` : '',
      receipt.omzetBersih !== undefined ? `Omzet Bersih / Seharusnya: ${receipt.omzetBersih < 0 ? '-' : ''}Rp ${fmt(receipt.omzetBersih)}` : '',
      `Uang Siap Setoran: Rp ${fmt(receipt.expectedAmount)}`,
      `Setoran Mitra Diterima: Rp ${fmt(receipt.receivedAmount)}`,
      `Selisih (Informasional): ${receipt.discrepancy < 0 ? '-' : receipt.discrepancy > 0 ? '+' : ''}Rp ${fmt(receipt.discrepancy)}`,
      receipt.saldoAkhirToko !== undefined ? `Saldo Akhir Toko: ${receipt.saldoAkhirToko < 0 ? '-' : ''}Rp ${fmt(receipt.saldoAkhirToko)}` : '',
      receipt.damageUnits ? `Barang Rusak (${receipt.damageUnits} pcs): -Rp ${fmt(receipt.damageLossRetail ?? 0)}` : '',
      receipt.notes ? `Catatan: ${receipt.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(lines);
        setCopied(true);
        onToast?.('Ringkasan struk setoran disalin.');
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      onToast?.('Ringkasan siap dicetak.');
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const { exportDepositReceiptPdf } = await import('@/utils/exportReports');
      await exportDepositReceiptPdf(receipt);
      onToast?.(`PDF Struk Setoran #${receipt.depositNumber} berhasil diunduh.`);
    } catch {
      onToast?.('Gagal mengunduh PDF struk setoran.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Struk Serah-Terima Digital"
      description={`Setoran ke-${receipt.depositNumber} • ${formattedDate}`}
      snapPoints={[0.78, 1]}
    >
      <div className="deposit-receipt-paper">
        <div className="deposit-receipt-head">
          <div>
            <div className="deposit-receipt-brand">
              <SakalaBrandLogo variant="compact" size="sm" />
            </div>
            <strong className="deposit-receipt-num">Setoran #{receipt.depositNumber}</strong>
            <span className="deposit-receipt-time">{formattedDate} WIB</span>
          </div>
          <span className={`deposit-receipt-badge ${statusTone}`}>{statusLabel}</span>
        </div>

        <div className="deposit-receipt-rows">
          {receipt.totalCycleRetailPotential !== undefined && (
            <div className="deposit-receipt-row">
              <span>Potensi jual total stok siklus</span>
              <MoneyDisplay amount={receipt.totalCycleRetailPotential} size="sm" />
            </div>
          )}
          {receipt.grossSalesAfterDiscount !== undefined && (
            <div className="deposit-receipt-row">
              <span>Penjualan bersih siklus</span>
              <MoneyDisplay amount={receipt.grossSalesAfterDiscount} size="sm" />
            </div>
          )}
          {receipt.otherIncomeTotal !== undefined && receipt.otherIncomeTotal > 0 && (
            <div className="deposit-receipt-row">
              <span>Pemasukan lain / jasa</span>
              <MoneyDisplay amount={receipt.otherIncomeTotal} size="sm" showPlus />
            </div>
          )}
          {receipt.expensesLaci !== undefined && receipt.expensesLaci > 0 && (
            <div className="deposit-receipt-row">
              <span>Potongan biaya laci</span>
              <MoneyDisplay amount={-receipt.expensesLaci} size="sm" />
            </div>
          )}
          {receipt.discountManual !== undefined && receipt.discountManual > 0 && (
            <div className="deposit-receipt-row">
              <span>Diskon manual</span>
              <MoneyDisplay amount={-receipt.discountManual} size="sm" />
            </div>
          )}
          {receipt.sisaBarangRetail !== undefined && receipt.sisaBarangRetail > 0 && (
            <div className="deposit-receipt-row">
              <span>Sisa barang</span>
              <MoneyDisplay amount={-receipt.sisaBarangRetail} size="sm" />
            </div>
          )}
          {receipt.omzetBersih !== undefined && (
            <div className="deposit-receipt-row">
              <span>Omzet bersih</span>
              <MoneyDisplay amount={receipt.omzetBersih} size="sm" />
            </div>
          )}
          <div className="deposit-receipt-row">
            <span>Uang siap setoran</span>
            <MoneyDisplay amount={receipt.expectedAmount} size="sm" />
          </div>
          <div className="deposit-receipt-row is-total">
            <span>Setoran mitra diterima</span>
            <MoneyDisplay amount={receipt.receivedAmount} size="lg" />
          </div>
          <div className="deposit-receipt-row">
            <span>Selisih serah-terima (informasional)</span>
            <span className={`deposit-receipt-diff ${statusTone}`}>
              <MoneyDisplay amount={receipt.discrepancy} size="sm" showPlus={receipt.discrepancy > 0} />
            </span>
          </div>
          {receipt.saldoAkhirToko !== undefined && (
            <div className="deposit-receipt-row">
              <span>Saldo akhir toko</span>
              <MoneyDisplay amount={receipt.saldoAkhirToko} size="sm" />
            </div>
          )}
          {receipt.damageUnits !== undefined && receipt.damageUnits > 0 && (
            <div className="deposit-receipt-row">
              <span>Barang rusak ({receipt.damageUnits} pcs)</span>
              <MoneyDisplay amount={-(receipt.damageLossRetail ?? 0)} size="sm" />
            </div>
          )}
        </div>

        {receipt.discrepancy !== 0 && (
          <div className="deposit-receipt-notes">
            <span>Keterangan Selisih:</span>
            <p>
              {receipt.discrepancy > 0
                ? `Kelebihan Rp ${fmt(receipt.discrepancy)} hanya dicatat sebagai informasi pada transaksi ini dan tidak mengurangi target siklus berikutnya.`
                : `Kekurangan Rp ${fmt(receipt.discrepancy)} hanya dicatat sebagai informasi pada transaksi ini dan tidak terbawa ke target siklus berikutnya.`}
            </p>
          </div>
        )}

        {receipt.notes && (
          <div className="deposit-receipt-notes">
            <span>Catatan:</span>
            <p>{receipt.notes}</p>
          </div>
        )}

        <div className="deposit-receipt-actions">
          <button
            type="button"
            className="btn btn-primary deposit-receipt-pdf-btn"
            onClick={() => void handleDownloadPdf()}
            disabled={downloadingPdf}
            aria-busy={downloadingPdf}
          >
            <SolarDownloadMinimalisticLinear size={16} />
            <span>{downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF Struk'}</span>
          </button>
          <button type="button" className="btn btn-paper" onClick={handleCopy}>
            {copied ? <Check size={15} aria-hidden="true" /> : <SolarCopyLinear size={16} />}
            <span>{copied ? 'Tersalin' : 'Salin Teks'}</span>
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => window.print()}
          >
            <SolarPrinterLinear size={16} />
            <span>Cetak</span>
          </button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
