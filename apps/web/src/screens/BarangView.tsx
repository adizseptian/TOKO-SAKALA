import type { ReactNode } from 'react';
import { LiveStockIntelligenceStrip } from '@/components/LiveStockIntelligenceStrip';
import { OnboardingEmptyCard } from '@/components/OnboardingEmptyCard';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import type { StockIntelligenceBucket, StockIntelligenceSnapshot } from '@/domain/stock-intelligence';
import type { ProductItem, SyncStatusState } from '@/screens/appShared';

export interface BarangViewProps {
  activeCatalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  katalogStockFilter: 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF';
  selectedAsOfIso: string | null;
  stockIntelligence: StockIntelligenceSnapshot;
  stockIntelBucket: StockIntelligenceBucket | null;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  onChangeAsOfIso: (nextIso: string | null) => void;
  onSelectBucket: (bucket: StockIntelligenceBucket | null) => void;
  onShowArchive: () => void;
  onOpenAddProduct: () => void;
  onLoadSampleData: () => void;
  renderCatalogSection: () => ReactNode;
}

export function BarangView({
  activeCatalogList,
  inactiveCatalogList,
  katalogStockFilter,
  selectedAsOfIso,
  stockIntelligence,
  stockIntelBucket,
  serverDataLoaded,
  syncStatus,
  onChangeAsOfIso,
  onSelectBucket,
  onShowArchive,
  onOpenAddProduct,
  onLoadSampleData,
  renderCatalogSection,
}: BarangViewProps) {
  return (
    <div className="screen-reveal">
      {activeCatalogList.length === 0 && katalogStockFilter !== 'NONAKTIF' ? (
        inactiveCatalogList.length > 0 ? (
          <div className="katalog-archive-notice">
            <SakalaCompanionSpot
              variant="empty"
              mood="calm"
              size={72}
              tips={[
                `${inactiveCatalogList.length} barang lagi disimpan di arsip nonaktif.`,
                'Bisa diaktifkan lagi kapan aja atau tambah baru.',
              ]}
              action={
                <div className="katalog-archive-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={onShowArchive}
                    style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
                  >
                    Kelola {inactiveCatalogList.length} Produk Nonaktif
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={onOpenAddProduct}
                    style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 800 }}
                  >
                    + Tambah Produk Baru
                  </button>
                </div>
              }
            />
          </div>
        ) : (
          <OnboardingEmptyCard
            onAddFirstProduct={onOpenAddProduct}
            onLoadSampleData={onLoadSampleData}
            isBusy={syncStatus.isSyncing}
            canMutate={serverDataLoaded && syncStatus.isOnline}
          />
        )
      ) : (
        <>
          <TemporalHeadlineBar
            selectedAsOfIso={selectedAsOfIso}
            onChangeAsOfIso={onChangeAsOfIso}
            contextLabel="Posisi Katalog & Harga"
          />
          <LiveStockIntelligenceStrip
            snapshot={stockIntelligence}
            activeBucket={stockIntelBucket}
            onSelectBucket={onSelectBucket}
          />
          {renderCatalogSection()}
        </>
      )}
    </div>
  );
}
