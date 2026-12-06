import type { ComponentType } from 'react';
import {
  DuotoneLatestStockIcon,
  DuotoneLeastSoldIcon,
  DuotoneRestokIcon,
  DuotoneUnsoldIcon,
  type DuotoneIconProps,
} from './DuotoneIcons';
import type {
  StockIntelligenceBucket,
  StockIntelligenceSnapshot,
} from '@/domain/stock-intelligence';
import { useNativeGestures } from '@/hooks/useNativeGestures';

export interface LiveStockIntelligenceStripProps {
  snapshot: StockIntelligenceSnapshot;
  activeBucket: StockIntelligenceBucket | null;
  onSelectBucket: (bucket: StockIntelligenceBucket | null) => void;
  onHoldBucket?: (bucket: StockIntelligenceBucket) => void;
}

interface IntelCardMeta {
  key: StockIntelligenceBucket;
  title: string;
  value: string;
  sub: string;
  badge?: string;
  tone: 'emerald' | 'ink' | 'amber' | 'cobalt';
  icon: ComponentType<DuotoneIconProps>;
}

function BentoIntelCard({
  card,
  isActive,
  onSelect,
  onHold,
}: {
  card: IntelCardMeta;
  isActive: boolean;
  onSelect: () => void;
  onHold?: () => void;
}) {
  const Icon = card.icon;
  const { isPressed, isHolding, gestureProps } = useNativeGestures({
    onHold,
  });

  return (
    <button
      type="button"
      className={`intel-card native-touch-surface tone-${card.tone} ${isActive ? 'active' : ''} ${isPressed ? 'is-pressing' : ''} ${isHolding ? 'is-holding' : ''}`}
      aria-pressed={isActive}
      onClick={onSelect}
      {...gestureProps}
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
}

export function LiveStockIntelligenceStrip({
  snapshot,
  activeBucket,
  onSelectBucket,
  onHoldBucket,
}: LiveStockIntelligenceStripProps) {
  const toggleBucket = (bucket: StockIntelligenceBucket) => {
    onSelectBucket(activeBucket === bucket ? null : bucket);
  };

  const cards: IntelCardMeta[] = [
    {
      key: 'RESTOCKED',
      title: 'Baru Dibelanja / Restok',
      value: `${snapshot.recentRestocked.length} item`,
      sub:
        snapshot.recentRestockedTotalUnits > 0
          ? `+${new Intl.NumberFormat('id-ID').format(snapshot.recentRestockedTotalUnits)} pcs masuk`
          : 'Belum ada belanja',
      badge: snapshot.recentRestocked.length > 0 ? '+Restok' : undefined,
      tone: 'emerald',
      icon: DuotoneRestokIcon,
    },
    {
      key: 'LATEST_STOCK',
      title: 'Stok Terbaru',
      value: `${new Intl.NumberFormat('id-ID').format(snapshot.totalAvailableUnits)} pcs`,
      sub: `${snapshot.latestStock.length} jenis tersedia`,
      tone: 'ink',
      icon: DuotoneLatestStockIcon,
    },
    {
      key: 'UNSOLD',
      title: 'Tidak Terjual',
      value: `${snapshot.unsoldItems.length} item`,
      sub: '0 Terjual · Belum bergerak',
      tone: 'amber',
      icon: DuotoneUnsoldIcon,
    },
    {
      key: 'LEAST_SOLD',
      title: 'Terjual Paling Sedikit',
      value: `${snapshot.leastSoldItems.length} item`,
      sub:
        snapshot.leastSoldItems[0]
          ? `Terendah ${snapshot.leastSoldItems[0].unitsSold} pcs (${snapshot.leastSoldItems[0].name.split(' ')[0]})`
          : 'Belum ada penjualan',
      tone: 'cobalt',
      icon: DuotoneLeastSoldIcon,
    },
  ];

  return (
    <div className="intel-strip-grid" role="group" aria-label="Ringkasan stok real-time">
      {cards.map((card) => (
        <BentoIntelCard
          key={card.key}
          card={card}
          isActive={activeBucket === card.key}
          onSelect={() => toggleBucket(card.key)}
          onHold={onHoldBucket ? () => onHoldBucket(card.key) : undefined}
        />
      ))}
    </div>
  );
}
