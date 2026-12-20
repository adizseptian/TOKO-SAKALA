import { motion, useReducedMotion } from 'motion/react';
import { getEnterTransition, getStaggerDelay } from '@/utils/motion';

export interface BerandaLoadingSkeletonProps {
  /** Include greeting bar and period bar placeholders (used during App bundle Suspense) */
  includeHeader?: boolean;
  className?: string;
}

const BENTO_TONES = ['tone-1', 'tone-2', 'tone-3', 'tone-4'] as const;

export function BerandaLoadingSkeleton({
  includeHeader = false,
  className = '',
}: BerandaLoadingSkeletonProps) {
  const prefersReduced = Boolean(useReducedMotion());

  const makeRevealProps = (slot: number, yOffset = 8) => {
    if (prefersReduced) {
      return {
        initial: { opacity: 0.72 },
        animate: { opacity: 1 },
        transition: getEnterTransition(true),
      };
    }
    return {
      initial: { opacity: 0, y: yOffset, scale: 0.985 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: getEnterTransition(false, getStaggerDelay(slot, 4)),
    };
  };

  return (
    <div
      className={`sakala-beranda-skeleton ${className}`.trim()}
      role="status"
      aria-busy="true"
      aria-label="Memuat ringkasan beranda TOKO SAKALA"
    >
      <span className="sakala-sr-only">Memuat ringkasan beranda toko...</span>

      {includeHeader && (
        <div className="sakala-beranda-sk-header-group" aria-hidden="true">
          <div className="sakala-beranda-sk-greeting">
            <div className="sakala-beranda-sk-greeting-left">
              <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-avatar" />
              <div className="sakala-beranda-sk-greeting-copy">
                <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-line is-kicker" />
                <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-line is-brand" />
              </div>
            </div>
            <div className="sakala-beranda-sk-actions-right">
              <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-search" />
              <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-bell" />
            </div>
          </div>

          <div className="sakala-beranda-sk-period-bar">
            <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-period-tabs" />
            <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-date-pill" />
          </div>
        </div>
      )}

      {/* Band 1: Platinum ATM Hero Card Skeleton */}
      <motion.section
        className="sakala-beranda-sk-hero sakala-beranda-sk-shimmer is-hero"
        aria-hidden="true"
        {...makeRevealProps(0, 10)}
      >
        <div className="sakala-beranda-sk-hero-top">
          <div className="sakala-beranda-sk-hero-issuer">
            <span className="sakala-beranda-sk-hero-block is-crest" />
            <span className="sakala-beranda-sk-hero-block is-issuer" />
          </div>
          <span className="sakala-beranda-sk-hero-block is-status" />
        </div>

        <div className="sakala-beranda-sk-hero-stage">
          <div className="sakala-beranda-sk-hero-balance">
            <span className="sakala-beranda-sk-hero-block is-label" />
            <span className="sakala-beranda-sk-hero-block is-amount" />
          </div>
          <span className="sakala-beranda-sk-hero-block is-cta" />
        </div>

        <div className="sakala-beranda-sk-hero-footer">
          <div className="sakala-beranda-sk-hero-meta">
            <span className="sakala-beranda-sk-hero-block is-meta-label" />
            <span className="sakala-beranda-sk-hero-block is-meta-val" />
          </div>
          <div className="sakala-beranda-sk-hero-meta is-right">
            <span className="sakala-beranda-sk-hero-block is-meta-label" />
            <span className="sakala-beranda-sk-hero-block is-meta-val" />
          </div>
        </div>
      </motion.section>

      {/* Band 2: 3-Pill Quick Actions Row Skeleton */}
      <motion.div
        className="sakala-beranda-sk-actions"
        aria-hidden="true"
        {...makeRevealProps(1, 8)}
      >
        <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-action-pill is-featured" />
        <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-action-pill" />
        <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-action-pill" />
      </motion.div>

      {/* Band 3: "Hari ini" Header + 2x2 Pastel Bento Grid Skeleton */}
      <motion.div aria-hidden="true" {...makeRevealProps(2, 10)}>
        <div className="sakala-beranda-sk-section-head">
          <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-line is-section-title" />
          <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-line is-section-meta" />
        </div>

        <div className="sakala-beranda-sk-bento-grid">
          {BENTO_TONES.map((tone, index) => (
            <div
              key={tone}
              className={`sakala-beranda-sk-bento-card sakala-beranda-sk-shimmer ${tone} is-phase-${index + 1}`}
            >
              <span className="sakala-beranda-sk-bento-icon" />
              <span className="sakala-beranda-sk-bento-line is-label" />
              <span className="sakala-beranda-sk-bento-line is-value" />
              <span className="sakala-beranda-sk-bento-line is-sub" />
            </div>
          ))}
        </div>
      </motion.div>

      {/* Band 4: Aktivitas Terbaru Card Skeleton */}
      <motion.div className="sakala-beranda-sk-activity-wrap" aria-hidden="true" {...makeRevealProps(3, 12)}>
        <div className="sakala-beranda-sk-section-head is-activity">
          <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-line is-activity-title" />
          <span className="sakala-beranda-sk-shimmer sakala-beranda-sk-line is-section-meta" />
        </div>

        <div className="sakala-beranda-sk-activity-card sakala-beranda-sk-shimmer is-phase-2">
          {[0, 1, 2].map((rowIndex) => (
            <div key={rowIndex} className="sakala-beranda-sk-activity-row">
              <span className="sakala-beranda-sk-activity-dot" />
              <div className="sakala-beranda-sk-activity-copy">
                <span className="sakala-beranda-sk-bento-line is-row-title" />
                <span className="sakala-beranda-sk-bento-line is-row-meta" />
              </div>
              <span className="sakala-beranda-sk-bento-line is-row-amount" />
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
