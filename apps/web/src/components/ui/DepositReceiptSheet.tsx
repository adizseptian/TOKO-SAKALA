import { Check, Copy, FileDown, Printer } from 'lucide-react';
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
  grossSalesAfterDiscount?: number;
  otherIncomeTotal?: number;
  expensesLaci?: number;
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
      receipt.grossSalesAfterDiscount !== undefined
        ? `Penjualan Bersih Siklus: Rp ${fmt(receipt.grossSalesAfterDiscount)}`
        : '',
      receipt.otherIncomeTotal ? `Pemasukan Lain: +Rp ${fmt(receipt.otherIncomeTotal)}` : '',
      receipt.expensesLaci ? `Biaya Laci: -Rp ${fmt(receipt.expensesLaci)}` : '',
      receipt.priorSurplusCredit ? `Kredit Lebih Siklus Lalu: -Rp ${fmt(receipt.priorSurplusCredit)}` : '',
      receipt.priorShortageCarried ? `Kurang Siklus Lalu: +Rp ${fmt(receipt.priorShortageCarried)}` : '',
      `Uang Siap Setoran: Rp ${fmt(receipt.expectedAmount)}`,
      `Setoran Mitra Diterima: Rp ${fmt(receipt.receivedAmount)}`,
      `Selisih: ${receipt.discrepancy < 0 ? '-' : receipt.discrepancy > 0 ? '+' : ''}Rp ${fmt(receipt.discrepancy)}`,
      receipt.damageUnits ? `Info Barang Rusak (${receipt.damageUnits} pcs harga jual): Rp ${fmt(receipt.damageLossRetail ?? 0)}` : '',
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
      <div className="deposit-receipt-paper" data-lenis-prevent>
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
          {receipt.priorShortageCarried !== undefined && receipt.priorShortageCarried > 0 && (
            <div className="deposit-receipt-row">
              <span>Kurang setor siklus lalu</span>
              <MoneyDisplay amount={receipt.priorShortageCarried} size="sm" showPlus />
            </div>
          )}
          {receipt.priorSurplusCredit !== undefined && receipt.priorSurplusCredit > 0 && (
            <div className="deposit-receipt-row">
              <span>Kredit lebih siklus lalu</span>
              <MoneyDisplay amount={-receipt.priorSurplusCredit} size="sm" />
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
            <span>Selisih serah-terima</span>
            <span className={`deposit-receipt-diff ${statusTone}`}>
              <MoneyDisplay amount={receipt.discrepancy} size="sm" showPlus={receipt.discrepancy > 0} />
            </span>
          </div>
          {receipt.damageUnits !== undefined && receipt.damageUnits > 0 && (
            <div className="deposit-receipt-row">
              <span>Info barang rusak ({receipt.damageUnits} pcs · harga jual)</span>
              <MoneyDisplay amount={-(receipt.damageLossRetail ?? 0)} size="sm" />
            </div>
          )}
          {receipt.discrepancy > 0 && receipt.surplusAboveNetOpsDamage !== undefined && receipt.surplusAboveNetOpsDamage > 0 && (
            <div className="deposit-receipt-row">
              <span>Lebih di atas hitungan bersih &amp; rusak</span>
              <MoneyDisplay amount={receipt.surplusAboveNetOpsDamage} size="sm" showPlus />
            </div>
          )}
        </div>

        {receipt.discrepancy > 0 && (
          <div className="deposit-receipt-notes">
            <span>Keterangan Lebih Setor:</span>
            <p>
              Kelebihan Rp {fmt(receipt.discrepancy)} tercatat sebagai kredit setoran yang mengurangi target siklus berikutnya.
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
            <FileDown size={16} aria-hidden="true" />
            <span>{downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF Struk'}</span>
          </button>
          <button type="button" className="btn btn-paper" onClick={handleCopy}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            <span>{copied ? 'Tersalin' : 'Salin Teks'}</span>
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => window.print()}
          >
            <Printer size={15} aria-hidden="true" />
            <span>Cetak</span>
          </button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
