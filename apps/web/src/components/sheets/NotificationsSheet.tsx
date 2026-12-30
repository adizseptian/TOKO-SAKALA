import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import {
  SolarClipboardCheckLinear,
  SolarWalletMoneyLinear,
} from '@/components/icons/SolarFocusIcons';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ProductItem } from '@/screens/appShared';

export interface NotificationsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  hasRecordedStock: (productId: string) => boolean;
  onOpenCekStok: () => void;
  onOpenSetoran: () => void;
}

export function NotificationsSheet({
  open,
  onOpenChange,
  catalogList,
  storeSummary,
  hasRecordedStock,
  onOpenCekStok,
  onOpenSetoran,
}: NotificationsSheetProps) {
  const recordedCount = catalogList.filter((p) => hasRecordedStock(p.id)).length;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Pengingat & Status Kas"
      description="Ringkasan cek rak dan setoran kasir saat ini."
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '12px' }}>
        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            onOpenCekStok();
          }}
          className="pastel-bento-card tone-4"
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '12px' }}
        >
          <span className="pastel-bento-icon-pill is-emerald" style={{ flexShrink: 0 }}>
            <SolarClipboardCheckLinear size={24} />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
            <strong style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
              Cek Rak ({recordedCount}/{catalogList.length} barang)
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
              {recordedCount === catalogList.length
                ? 'Semua barang punya catatan stok.'
                : 'Masih ada barang yang belum diisi stok fisiknya.'}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            onOpenSetoran();
          }}
          className="pastel-bento-card tone-3"
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '12px' }}
        >
          <span className="pastel-bento-icon-pill is-amber" style={{ flexShrink: 0 }}>
            <SolarWalletMoneyLinear size={24} />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
            <strong style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
              {storeSummary.remainingDeposit > 0 ? 'Menunggu Setoran Shift' : 'Semua Kas Cocok'}
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
              {storeSummary.remainingDeposit > 0
                ? `Ada Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} yang belum disetor ke pemilik.`
                : 'Semua uang setoran sudah diterima.'}
            </span>
          </span>
        </button>
      </div>
    </ResponsiveSheet>
  );
}
