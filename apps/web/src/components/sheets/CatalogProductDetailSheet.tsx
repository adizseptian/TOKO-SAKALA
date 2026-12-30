import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { ProductSemanticIcon } from '@/components/ui/animated-icons';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { getProductRemovalImpact } from '@/domain/ledger-void';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import { formatCatalogUnitDisplay } from '@/utils/catalogUnits';
import { formatPhysicalBreakdown, type ProductItem, type SyncStatusState } from '@/screens/appShared';

export interface CatalogProductDetailSheetProps {
  selectedProduct: ProductItem | null;
  catalogList: ProductItem[];
  selectedAsOfIso: string | null;
  activeStoreSummary: StoreFinancialSummary;
  docPayload: TokoSakalaPayload;
  stockCounts: Record<string, number | null>;
  reversibleZeroCheckProductIds: Set<string>;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  onClose: () => void;
  onOpenRiwayatForProduct: (productName: string) => void;
  onQuickRestok: (product: ProductItem) => void;
  onCheckStock: (product: ProductItem) => void;
  onEditProduct: (product: ProductItem) => void;
  onOpenDamageSheet: () => void;
  onOpenZeroCheckDamageFix: (productId: string) => void;
  onRequestReactivate: (productId: string, name: string) => void;
  onRequestArchive: (productId: string, name: string) => void;
  onRequestRemove: (productId: string, name: string) => void;
}

export function CatalogProductDetailSheet({
  selectedProduct,
  catalogList,
  selectedAsOfIso,
  activeStoreSummary,
  docPayload,
  stockCounts,
  reversibleZeroCheckProductIds,
  serverDataLoaded,
  syncStatus,
  onClose,
  onOpenRiwayatForProduct,
  onQuickRestok,
  onCheckStock,
  onEditProduct,
  onOpenDamageSheet,
  onOpenZeroCheckDamageFix,
  onRequestReactivate,
  onRequestArchive,
  onRequestRemove,
}: CatalogProductDetailSheetProps) {
  const detailProd = selectedProduct
    ? catalogList.find((p) => p.id === selectedProduct.id) ?? selectedProduct
    : null;
  const asOfCutoffMs = selectedAsOfIso ? Date.parse(selectedAsOfIso) : Infinity;
  const detailStockInfo = detailProd ? activeStoreSummary.stockByProduct.get(detailProd.id) : undefined;
  const avail = detailStockInfo?.availableUnits ?? 0;
  const avgCost = detailStockInfo?.latestUnitCost ?? null;
  const breakdown = detailProd ? formatPhysicalBreakdown(avail, detailProd.packSize, detailProd.unit) : null;
  const unitProfit = detailProd && avgCost !== null ? detailProd.sellingPricePerUnit - avgCost : null;
  const retailTotal = detailProd ? avail * detailProd.sellingPricePerUnit : 0;
  const impact = detailProd ? getProductRemovalImpact(docPayload, detailProd.id) : null;
  const isProdActive = detailProd ? detailProd.active !== false : true;
  const draftCount = detailProd ? stockCounts[detailProd.id] : null;
  const hasDraftCount = draftCount !== null && draftCount !== undefined;

  const productHistoryEntries = detailProd
    ? [
        ...(docPayload.purchaseRecords || [])
          .filter((r) => r.productId === detailProd.id)
          .map((r) => {
            const timeMs = Date.parse(r.occurredAt);
            const totalUnits = Math.max(0, r.packs) * Math.max(1, r.unitsPerPack);
            const kindLabel = r.totalCost === 0 ? 'Bonus' : 'Belanja';
            return {
              id: `p-${r.id}`,
              timeMs,
              kindLabel,
              tone: 'in' as const,
              summary: `+${totalUnits} pcs · ${r.totalCost === null ? 'Modal ?' : `Rp ${new Intl.NumberFormat('id-ID').format(r.totalCost)}`}`,
            };
          }),
        ...(docPayload.stockMovements || [])
          .filter((m) => m.productId === detailProd.id && m.type !== 'IN_PURCHASE')
          .map((m) => {
            const timeMs = Date.parse(m.occurredAt);
            const kindLabel =
              m.type === 'CHECK_ADJUSTMENT'
                ? 'Cek Stok'
                : m.type === 'LOSS_DAMAGE'
                ? 'Rusak'
                : m.type === 'LOSS_UNKNOWN'
                ? 'Susut'
                : m.type === 'OUT_SALE'
                ? 'Terjual'
                : 'Mutasi';
            const tone =
              m.type === 'LOSS_DAMAGE' || m.type === 'LOSS_UNKNOWN' || m.type === 'OUT_SALE'
                ? ('out' as const)
                : ('check' as const);
            const summary =
              m.type === 'CHECK_ADJUSTMENT'
                ? `Sisa tercatat ${m.quantity} pcs`
                : m.type === 'LOSS_DAMAGE'
                ? `−${m.quantity} pcs rusak`
                : m.type === 'LOSS_UNKNOWN'
                ? `−${m.quantity} pcs susut`
                : `−${m.quantity} pcs terjual`;
            return {
              id: `m-${m.id}`,
              timeMs,
              kindLabel,
              tone,
              summary,
            };
          }),
      ]
        .filter((entry) => Number.isFinite(entry.timeMs) && entry.timeMs <= asOfCutoffMs)
        .sort((a, b) => b.timeMs - a.timeMs)
    : [];

  const recentProductHistory = productHistoryEntries.slice(0, 3);
  const asOfBadgeText = selectedAsOfIso
    ? `Posisi ${new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(selectedAsOfIso))}`
    : 'Stok Live';
  const idrFmt = new Intl.NumberFormat('id-ID');
  const profitLabel =
    unitProfit === null
      ? 'Menunggu modal'
      : unitProfit === 0
      ? 'Impas (Rp 0/pcs)'
      : unitProfit > 0
      ? `Untung +Rp ${idrFmt.format(unitProfit)}/pcs`
      : `Rugi −Rp ${idrFmt.format(Math.abs(unitProfit))}/pcs`;

  return (
    <ResponsiveSheet
      open={Boolean(detailProd)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={detailProd?.name || 'Detail Produk'}
      description={detailProd ? `${detailProd.category || 'Toko'} · ${formatCatalogUnitDisplay(detailProd.unit, detailProd.packSize)}` : undefined}
      snapPoints={[0.78, 0.94]}
    >
      {detailProd && (
        <div className="katalog-detail-stack">
          <div className="katalog-detail-meta-strip">
            <div className="product-medallion katalog-detail-icon">
              <ProductSemanticIcon name={detailProd.name} category={detailProd.category} size={18} />
            </div>
            <div className="katalog-detail-chips">
              <span className={`katalog-detail-chip ${isProdActive ? 'is-active' : 'is-archived'}`}>
                {isProdActive ? 'Aktif' : 'Nonaktif'}
              </span>
              <span className={`katalog-detail-chip ${selectedAsOfIso ? 'is-history' : 'is-live'}`}>
                {asOfBadgeText}
              </span>
              {hasDraftCount && (
                <span className="katalog-detail-chip">
                  Draft: {draftCount} pcs
                </span>
              )}
              {avail <= 0 && (
                <span className="katalog-detail-chip is-empty">Habis</span>
              )}
            </div>
          </div>

          <div className="katalog-detail-grid">
            <div className="katalog-detail-cell">
              <span className="katalog-detail-label">Stok Nyata</span>
              <strong className={`katalog-detail-val tabular-nums ${avail <= 0 ? 'is-danger' : ''}`}>
                {avail} pcs
              </strong>
              {breakdown && (
                <span className="katalog-detail-sub">{breakdown}</span>
              )}
            </div>
            <div className="katalog-detail-cell">
              <span className="katalog-detail-label">Harga Jual</span>
              <strong className="katalog-detail-val tabular-nums">
                Rp {idrFmt.format(detailProd.sellingPricePerUnit)}/pcs
              </strong>
            </div>
            <div className="katalog-detail-cell">
              <span className="katalog-detail-label">Potensi Jual</span>
              <strong className={`katalog-detail-val tabular-nums ${retailTotal > 0 ? 'is-positive' : ''}`}>
                Rp {idrFmt.format(retailTotal)}
              </strong>
              <span className={`katalog-detail-sub tabular-nums ${unitProfit !== null && unitProfit < 0 ? 'is-danger' : ''}`}>
                {profitLabel}
              </span>
            </div>
            <div className="katalog-detail-cell is-optional">
              <span className="katalog-detail-label">
                <span>Modal/pcs</span>
                <span className="katalog-detail-opt-tag">opsional</span>
              </span>
              <strong className={`katalog-detail-val tabular-nums ${avgCost === null ? 'is-muted' : ''}`}>
                {avgCost !== null ? `Rp ${idrFmt.format(avgCost)}` : 'Belum diisi'}
              </strong>
              {detailStockInfo && detailStockInfo.unitsSold > 0 && (
                <span className="katalog-detail-sub tabular-nums">
                  {detailStockInfo.unitsSold} pcs terjual
                </span>
              )}
            </div>
          </div>

          <div className="katalog-detail-history">
            <div className="katalog-detail-history-head">
              <span className="katalog-detail-history-title">
                Riwayat Produk ({productHistoryEntries.length})
              </span>
              {productHistoryEntries.length > 0 && (
                <button
                  type="button"
                  className="katalog-detail-history-link"
                  onClick={() => {
                    const targetName = detailProd.name;
                    onClose();
                    onOpenRiwayatForProduct(targetName);
                  }}
                >
                  {productHistoryEntries.length > 3
                    ? `Lihat semua (${productHistoryEntries.length}) →`
                    : 'Lihat di Riwayat →'}
                </button>
              )}
            </div>
            {recentProductHistory.length === 0 ? (
              <SakalaCompanionSpot
                variant="strip"
                mood="curious"
                size={40}
                kicker="SAKA"
                tips={[
                  selectedAsOfIso
                    ? 'Belum ada catatan barang ini sampai jam tersebut.'
                    : 'Barang ini belum ada riwayat belanja atau cek stok.',
                  'Ketuk + Belanja di bawah buat mulai nyatat.',
                ]}
              />
            ) : (
              <div className="katalog-detail-history-list">
                {recentProductHistory.map((item) => (
                  <div key={item.id} className="katalog-detail-history-row">
                    <div className="katalog-detail-history-top">
                      <span className={`katalog-detail-history-kind is-${item.tone}`}>
                        {item.kindLabel}
                      </span>
                      <span className="katalog-detail-history-summary tabular-nums">
                        {item.summary}
                      </span>
                    </div>
                    <span className="katalog-detail-history-date tabular-nums">
                      {new Intl.DateTimeFormat('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(item.timeMs))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="katalog-detail-actions">
            <button
              type="button"
              className="btn btn-primary katalog-detail-action-btn"
              onClick={() => {
                const target = detailProd;
                onClose();
                onQuickRestok(target);
              }}
            >
              + Belanja
            </button>
            <button
              type="button"
              className="btn btn-paper katalog-detail-action-btn"
              onClick={() => {
                const target = detailProd;
                onClose();
                onCheckStock(target);
              }}
            >
              Cek Stok
            </button>
            <button
              type="button"
              className="btn btn-paper katalog-detail-action-btn"
              onClick={() => {
                const target = detailProd;
                onClose();
                onEditProduct(target);
              }}
            >
              Ubah
            </button>
            {avail > 0 ? (
              <button
                type="button"
                className="btn btn-paper katalog-detail-action-btn"
                onClick={() => {
                  onClose();
                  onOpenDamageSheet();
                }}
              >
                Rusak
              </button>
            ) : reversibleZeroCheckProductIds.has(detailProd.id) ? (
              <button
                type="button"
                className="btn btn-paper katalog-detail-action-btn"
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                onClick={() => {
                  const targetId = detailProd.id;
                  onClose();
                  onOpenZeroCheckDamageFix(targetId);
                }}
              >
                Koreksi Rusak
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-paper katalog-detail-action-btn"
                disabled
              >
                Rusak
              </button>
            )}
          </div>

          <div className="katalog-detail-footer-action">
            <button
              type="button"
              className={`katalog-detail-status-btn ${isProdActive ? 'is-danger' : ''}`}
              disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
              onClick={() => {
                const target = detailProd;
                onClose();
                if (!isProdActive) {
                  onRequestReactivate(target.id, target.name);
                } else if (impact?.hasClosedPeriodHistory) {
                  onRequestArchive(target.id, target.name);
                } else {
                  onRequestRemove(target.id, target.name);
                }
              }}
            >
              {!isProdActive
                ? 'Aktifkan produk'
                : impact?.hasClosedPeriodHistory
                ? 'Nonaktifkan produk'
                : 'Hapus produk'}
            </button>
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}
