import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { getProductAverageUnitCost } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import { parseRupiahInput, type ProductItem, type SyncStatusState } from '@/screens/appShared';

export interface QuickPriceSheetProps {
  target: ProductItem | null;
  priceInput: string;
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  onClose: () => void;
  onChangeInput: (val: string) => void;
  onSave: () => void;
}

export function QuickPriceSheet({
  target,
  priceInput,
  docPayload,
  catalogList,
  serverDataLoaded,
  syncStatus,
  onClose,
  onChangeInput,
  onSave,
}: QuickPriceSheetProps) {
  return (
    <ResponsiveSheet
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={target ? `Harga Jual: ${target.name}` : 'Isi Harga Jual'}
      description="Nominal penjualan langsung dihitung setelah harga jual disimpan."
      snapPoints={[0.52, 0.72]}
    >
      {target && (() => {
        const modalPerPcs = getProductAverageUnitCost(target.id, docPayload, catalogList);
        const parsedPrice = Math.max(0, parseRupiahInput(priceInput));
        const estMargin = modalPerPcs !== null && parsedPrice > 0 ? parsedPrice - modalPerPcs : null;
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {modalPerPcs !== null && (
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--muted)' }}>
                Modal rata-rata: <strong className="tabular-nums" style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(modalPerPcs)}/pcs</strong>
              </div>
            )}
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--ink)' }}>
                Harga jual per pcs (Rp)
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                autoFocus
                className="field-input tabular-nums"
                placeholder="Contoh: 3000"
                value={priceInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  onChangeInput(digits);
                }}
              />
            </label>
            {modalPerPcs !== null && modalPerPcs > 0 && (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[500, 1000, 1500].map((marginStep) => {
                  const suggested = Math.ceil((modalPerPcs + marginStep) / 500) * 500;
                  return (
                    <button
                      key={marginStep}
                      type="button"
                      className="stock-quick-chip"
                      onClick={() => onChangeInput(String(suggested))}
                    >
                      Rp {new Intl.NumberFormat('id-ID').format(suggested)}
                    </button>
                  );
                })}
              </div>
            )}
            {estMargin !== null && (
              <div style={{ fontSize: '12px', fontWeight: 700, color: estMargin >= 0 ? 'var(--green)' : 'var(--red)' }}>
                {estMargin >= 0
                  ? `Untung +Rp ${new Intl.NumberFormat('id-ID').format(estMargin)}/pcs`
                  : `Rugi Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(estMargin))}/pcs`}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={parsedPrice <= 0 || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
              onClick={onSave}
            >
              Simpan Harga Jual
            </button>
          </div>
        );
      })()}
    </ResponsiveSheet>
  );
}
