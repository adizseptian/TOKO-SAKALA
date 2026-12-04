import {
  DuotoneLatestStockIcon,
  DuotoneLeastSoldIcon,
  DuotoneRestokIcon,
  DuotoneUnsoldIcon,
  type DuotoneIconProps,
} from './DuotoneIcons';
import type { ComponentType } from 'react';
import type {
  StockIntelligenceBucket,
  StockIntelligenceSnapshot,
} from '@/domain/stock-intelligence';

export interface LiveStockIntelligenceStripProps {
  snapshot: StockIntelligenceSnapshot;
  activeBucket: StockIntelligenceBucket | null;
  onSelectBucket: (bucket: StockIntelligenceBucket | null) => void;
}

export function LiveStockIntelligenceStrip({
  snapshot,
  activeBucket,
  onSelectBucket,
}: LiveStockIntelligenceStripProps) {
  const toggleBucket = (bucket: StockIntelligenceBucket) => {
    onSelectBucket(activeBucket === bucket ? null : bucket);
  };

  const cards: Array<{
    key: StockIntelligenceBucket;
    title: string;
    value: string;
    sub: string;
    badge?: string;
    tone: 'emerald' | 'ink' | 'amber' | 'orange';
    icon: ComponentType<DuotoneIconProps>;
  }> = [
    {
      key: 'RESTOCKED',
      title: 'Baru Belanja / Restok',
      value: `${snapshot.recentRestocked.length} item`,
      sub:
        snapshot.recentRestockedTotalUnits > 0
          ? `+${new Intl.NumberFormat('id-ID').format(snapshot.recentRestockedTotalUnits)} pcs masuk`
          : 'Belum ada belanja',
      badge: snapshot.recentRestocked.some((r) => r.isRestock) ? '+Restok' : undefined,
      tone: 'emerald',
      icon: DuotoneRestokIcon,
    },
    {
      key: 'LATEST_STOCK',
      title: 'Stok Terbaru',
      value: `${new Intl.NumberFormat('id-ID').format(snapshot.totalAvailableUnits)} pcs`,
      sub: `${snapshot.latestStock.length} jenis terdata`,
      tone: 'ink',
      icon: DuotoneLatestStockIcon,
    },
    {
      key: 'UNSOLD',
      title: 'Tidak Terjual',
      value: `${snapshot.unsoldItems.length} item`,
      sub: '0 pcs terjual',
      tone: 'amber',
      icon: DuotoneUnsoldIcon,
    },
    {
      key: 'LEAST_SOLD',
      title: 'Terjual Sedikit',
      value: `${snapshot.leastSoldItems.length} item`,
      sub:
        snapshot.leastSoldItems[0]
          ? `Min ${snapshot.leastSoldItems[0].unitsSold} pcs (${snapshot.leastSoldItems[0].name.split(' ')[0]})`
          : 'Belum ada cek jual',
      tone: 'orange',
      icon: DuotoneLeastSoldIcon,
    },
  ];

  return (
    <div className="intel-strip-grid" role="group" aria-label="Ringkasan stok real-time">
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive = activeBucket === card.key;
        return (
          <button
            key={card.key}
            type="button"
            className={`intel-card tone-${card.tone} ${isActive ? 'active' : ''}`}
            aria-pressed={isActive}
            onClick={() => toggleBucket(card.key)}
          >
            <div className="intel-card-head">
              <span className="intel-card-title">{card.title}</span>
              <Icon size={16} className="intel-card-icon" />
            </div>
            <div className="intel-card-val-row">
              <strong className="intel-card-val tabular-nums">{card.value}</strong>
              {card.badge && <span className="intel-restok-badge">{card.badge}</span>}
            </div>
            <span className="intel-card-sub tabular-nums">{card.sub}</span>
          </button>
        );
      })}
    </div>
  );
}
