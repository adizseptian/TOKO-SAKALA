import { SolarDownloadMinimalisticLinear, SolarPrinterLinear, SolarShareLinear } from '../icons/SolarFocusIcons';
import { ChevronRight, FileSpreadsheet, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { ResponsiveSheet } from '../ResponsiveSheet';

export interface ExportReportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contextTitle: string;
  contextSubtitle: string;
  onExportPdf: () => Promise<string>;
  onExportXlsx: () => Promise<string>;
  onBrowserPrint?: () => void;
  onShareText?: () => void | Promise<void>;
  onToast?: (msg: string) => void;
}

type ExportBusyKind = 'pdf' | 'xlsx' | null;

export function ExportReportSheet({
  open,
  onOpenChange,
  contextTitle,
  contextSubtitle,
  onExportPdf,
  onExportXlsx,
  onBrowserPrint,
  onShareText,
  onToast,
}: ExportReportSheetProps) {
  const [busyKind, setBusyKind] = useState<ExportBusyKind>(null);
  const [liveStatus, setLiveStatus] = useState('');

  const handleRunExport = async (kind: 'pdf' | 'xlsx') => {
    if (busyKind) return;
    setBusyKind(kind);
    setLiveStatus(kind === 'pdf' ? 'Sedang menyiapkan berkas PDF...' : 'Sedang menyiapkan berkas Excel...');
    try {
      const filename = kind === 'pdf' ? await onExportPdf() : await onExportXlsx();
      const label = kind === 'pdf' ? 'PDF' : 'Excel (.xlsx)';
      const message = `${label} berhasil diunduh (${filename})`;
      setLiveStatus(message);
      onToast?.(`${label} berhasil diunduh.`);
      onOpenChange(false);
    } catch {
      const failMessage =
        kind === 'pdf'
          ? 'Gagal membuat file PDF. Periksa ruang penyimpanan lalu coba lagi.'
          : 'Gagal membuat file Excel (.xlsx). Coba lagi.';
      setLiveStatus(failMessage);
      onToast?.(failMessage);
    } finally {
      setBusyKind(null);
    }
  };

  const handleBrowserPrint = () => {
    onOpenChange(false);
    if (onBrowserPrint) {
      window.setTimeout(() => {
        onBrowserPrint();
      }, 240);
    }
  };

  const handleShare = async () => {
    onOpenChange(false);
    if (onShareText) {
      await onShareText();
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={contextTitle}
      description={contextSubtitle}
      snapPoints={[0.64, 0.92]}
    >
      <div className="export-sheet-list">
        <div className="sr-only" aria-live="polite">
          {liveStatus}
        </div>

        <button
          type="button"
          className="export-option-card is-primary group"
          onClick={() => void handleRunExport('pdf')}
          disabled={busyKind !== null}
          aria-busy={busyKind === 'pdf'}
        >
          <span
            className="export-option-icon is-emerald"
            data-motion={busyKind === 'pdf' ? 'drop' : undefined}
            data-hover-motion="hop"
            aria-hidden="true"
          >
            {busyKind === 'pdf' ? <Loader2 size={20} className="is-spinning" /> : <SolarDownloadMinimalisticLinear size={20} />}
          </span>
          <span className="export-option-copy">
            <strong>{busyKind === 'pdf' ? 'Menyiapkan Dokumen PDF...' : 'Unduh Dokumen PDF (.pdf)'}</strong>
            <span>A4 siap cetak · cakupan periode &amp; analisa modal terpisah jelas</span>
          </span>
          <ChevronRight size={17} className="export-option-chevron" aria-hidden="true" />
        </button>

        <button
          type="button"
          className="export-option-card group"
          onClick={() => void handleRunExport('xlsx')}
          disabled={busyKind !== null}
          aria-busy={busyKind === 'xlsx'}
        >
          <span
            className="export-option-icon is-blue"
            data-motion={busyKind === 'xlsx' ? 'drop' : undefined}
            data-hover-motion="hop"
            aria-hidden="true"
          >
            {busyKind === 'xlsx' ? <Loader2 size={20} className="is-spinning" /> : <FileSpreadsheet size={20} />}
          </span>
          <span className="export-option-copy">
            <strong>{busyKind === 'xlsx' ? 'Menyiapkan Workbook Excel...' : 'Unduh Spreadsheet Excel (.xlsx)'}</strong>
            <span>Ringkasan, Siklus Setoran, Stok &amp; Riwayat · rumus aktif &amp; siap cetak</span>
          </span>
          <ChevronRight size={17} className="export-option-chevron" aria-hidden="true" />
        </button>

        {onBrowserPrint && (
          <button
            type="button"
            className="export-option-card group"
            onClick={handleBrowserPrint}
            disabled={busyKind !== null}
          >
            <span
              className="export-option-icon is-slate"
              data-hover-motion="hop"
              aria-hidden="true"
            >
              <SolarPrinterLinear size={20} />
            </span>
            <span className="export-option-copy">
              <strong>Cetak Langsung lewat Browser</strong>
              <span>Buka dialog printer sistem atau simpan halaman aktif</span>
            </span>
            <ChevronRight size={17} className="export-option-chevron" aria-hidden="true" />
          </button>
        )}

        {onShareText && (
          <button
            type="button"
            className="export-option-card group"
            onClick={() => void handleShare()}
            disabled={busyKind !== null}
          >
            <span
              className="export-option-icon is-amber"
              data-hover-motion="hop"
              aria-hidden="true"
            >
              <SolarShareLinear size={20} />
            </span>
            <span className="export-option-copy">
              <strong>Bagikan Ringkasan Teks</strong>
              <span>Salin atau kirim cepat ringkasan angka ke pesan</span>
            </span>
            <ChevronRight size={17} className="export-option-chevron" aria-hidden="true" />
          </button>
        )}
      </div>
    </ResponsiveSheet>
  );
}
