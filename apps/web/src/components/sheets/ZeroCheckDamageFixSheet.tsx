import type { Dispatch, SetStateAction } from 'react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import type { ReversibleZeroStockCheckInfo } from '@/domain/ledger-void';
import type { ProductItem, SyncStatusState } from '@/screens/appShared';

export interface ZeroCheckDamageFixState {
  product: ProductItem;
  info: ReversibleZeroStockCheckInfo;
  qty: number;
  reason: string;
}

export interface ZeroCheckDamageFixSheetProps {
  fix: ZeroCheckDamageFixState | null;
  setFix: Dispatch<SetStateAction<ZeroCheckDamageFixState | null>>;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  onCommit: () => void | Promise<void>;
}

const REASON_OPTIONS = ['Hama / Jamur', 'Kemasan Pecah', 'Kedaluwarsa', 'Cacat Fisik'] as const;

export function ZeroCheckDamageFixSheet({
  fix,
  setFix,
  serverDataLoaded,
  syncStatus,
  onCommit,
}: ZeroCheckDamageFixSheetProps) {
  const maxQty = fix ? fix.info.availableBeforeCheck : 1;
  const safeQty = fix ? Math.max(1, Math.min(maxQty, fix.qty)) : 1;
  const prevSold = fix ? fix.info.recordedSoldUnits : 0;
  const nextSold = fix ? Math.max(0, maxQty - safeQty) : 0;
  const pricePerUnit = fix ? fix.info.sellingPricePerUnit : 0;
  const reduceAmount = Math.max(0, (prevSold - nextSold) * pricePerUnit);
  const fmt = new Intl.NumberFormat('id-ID');

  return (
    <ResponsiveSheet
      open={Boolean(fix)}
      onOpenChange={(open) => {
        if (!open) setFix(null);
      }}
      title="Koreksi Habis → Ada Rusak"
      description={
        fix
          ? `${fix.product.name} · sebelum cek Habis ada ${maxQty} pcs`
          : undefined
      }
      snapPoints={[0.72, 0.9]}
      footer={
        fix ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
            onClick={() => {
              void onCommit();
            }}
            style={{ width: '100%', minHeight: '48px', fontSize: '13.5px', fontWeight: 800 }}
          >
            Simpan Koreksi ({safeQty} pcs Rusak)
          </button>
        ) : undefined
      }
    >
      {fix && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <SakalaCompanionSpot
            variant="whisper"
            mood="sad"
            emote="tear"
            size={34}
            tone="warning"
            tips={[
              'Tenang, cek Habis tadi dibatalin otomatis, lalu rusak & terjualnya dicatat ulang yang bener.',
              'Stok akhir tetap 0 pcs, tapi target setoran langsung turun sesuai barang rusak.',
            ]}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '12px 14px',
              borderRadius: '16px',
              background: 'var(--surface-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
              Jumlah rusak / hama
            </span>
            <div className="catat-stepper-inline" data-vaul-no-drag="true">
              <button
                type="button"
                className="catat-qty-circle-btn"
                aria-label="Kurangi jumlah rusak koreksi"
                disabled={safeQty <= 1}
                onClick={() =>
                  setFix((prev) =>
                    prev ? { ...prev, qty: Math.max(1, prev.qty - 1) } : null
                  )
                }
              >
                −
              </button>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label="Jumlah rusak koreksi (pcs)"
                className="catat-stepper-input tabular-nums"
                value={safeQty}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '');
                  const parsed = clean === '' ? 1 : Math.min(maxQty, Math.max(1, Number(clean)));
                  setFix((prev) => (prev ? { ...prev, qty: parsed } : null));
                }}
              />
              <button
                type="button"
                className="catat-qty-circle-btn"
                aria-label="Tambah jumlah rusak koreksi"
                disabled={safeQty >= maxQty}
                onClick={() =>
                  setFix((prev) =>
                    prev ? { ...prev, qty: Math.min(maxQty, prev.qty + 1) } : null
                  )
                }
              >
                +
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--muted)' }}>
              Alasan kerusakan
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {REASON_OPTIONS.map((opt) => {
                const active = fix.reason === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`catat-pill-chip ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    style={{ minHeight: '44px', padding: '0 14px' }}
                    onClick={() =>
                      setFix((prev) => (prev ? { ...prev, reason: opt } : null))
                    }
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            role="status"
            style={{
              padding: '12px 14px',
              borderRadius: '16px',
              background: 'var(--amber-pale)',
              border: '1px solid rgba(180, 83, 9, 0.24)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              fontSize: '12.5px',
              color: 'var(--ink)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Terjual tercatat</span>
              <strong className="tabular-nums">
                {prevSold} pcs → {nextSold} pcs
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Barang rusak</span>
              <strong className="tabular-nums">{safeQty} pcs ({fix.reason})</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Target setoran turun</span>
              <strong className="tabular-nums">
                {pricePerUnit > 0 ? `−Rp ${fmt.format(reduceAmount)}` : 'Menunggu harga jual'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Sisa stok akhir</span>
              <strong className="tabular-nums">0 pcs</strong>
            </div>
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}
