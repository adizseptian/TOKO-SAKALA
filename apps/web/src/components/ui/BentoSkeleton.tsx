import type { CSSProperties } from 'react';

export interface BentoCardSkeletonProps {
  minHeight?: number;
  lines?: number;
  className?: string;
}

export function BentoCardSkeleton({
  minHeight = 140,
  lines = 3,
  className = '',
}: BentoCardSkeletonProps) {
  return (
    <div
      className={`bento-card bento-skeleton-card ${className}`.trim()}
      style={{ minHeight: `${minHeight}px` }}
      aria-hidden="true"
    >
      <div className="bento-skeleton-row">
        <span className="bento-skeleton-bar is-title" />
        <span className="bento-skeleton-pill" />
      </div>
      {Array.from({ length: lines }, (_, idx) => (
        <span
          key={idx}
          className={`bento-skeleton-bar ${idx === lines - 1 ? 'is-short' : ''}`}
          style={{ '--sk-delay': `${idx * 90}ms` } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function BentoChartSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`reports-chart-card bento-card bento-skeleton-card ${className}`.trim()} aria-hidden="true">
      <div className="bento-skeleton-row">
        <span className="bento-skeleton-bar is-title" />
        <span className="bento-skeleton-pill" />
      </div>
      <div className="bento-skeleton-bars-row">
        {[46, 68, 54, 82, 64, 92].map((heightPct, idx) => (
          <div key={idx} className="bento-skeleton-bar-col">
            <span className="bento-skeleton-bar-stick" style={{ height: `${heightPct}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BentoListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bento-skeleton-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="bento-card bento-skeleton-list-item">
          <span className="bento-skeleton-avatar" />
          <div className="bento-skeleton-list-copy">
            <span className="bento-skeleton-bar is-title" />
            <span className="bento-skeleton-bar is-short" />
          </div>
          <span className="bento-skeleton-pill" />
        </div>
      ))}
    </div>
  );
}

export function BentoSheetSkeleton() {
  return (
    <div className="bento-skeleton-sheet" aria-hidden="true">
      <span className="bento-skeleton-bar is-title" />
      <span className="bento-skeleton-bar" />
      <span className="bento-skeleton-bar is-short" />
    </div>
  );
}
