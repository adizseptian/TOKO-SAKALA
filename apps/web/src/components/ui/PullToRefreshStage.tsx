import type { ReactNode, RefObject } from 'react';
import { ArrowDown, Check } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import {
  PULL_REFRESH_TRIGGER_PX,
  usePullToRefresh,
} from '@/hooks/usePullToRefresh';

const RING_RADIUS = 8.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export interface PullToRefreshStageProps {
  containerRef: RefObject<HTMLElement | null>;
  onRefresh: () => Promise<void> | void;
  isRefreshing: boolean;
  disabled?: boolean;
  children: ReactNode;
}

/**
 * PullToRefreshStage:
 * Tactile native-mobile swipe-down refresh surface placed inside <main id="main">.
 * - Zero layout/margin/height thrashing: indicator & content shift strictly via transform translate3d + opacity
 * - Smooth SVG circular progress arc morphing into active spinner and completion checkmark
 * - Leaves transform unset when idle so sticky children & normal scroll stay unaffected
 */
export function PullToRefreshStage({
  containerRef,
  onRefresh,
  isRefreshing,
  disabled = false,
  children,
}: PullToRefreshStageProps) {
  const prefersReduced = useReducedMotion();
  const { pullDistance, progress, phase, isDragging, statusMessage } = usePullToRefresh({
    containerRef,
    onRefresh,
    isRefreshing,
    disabled,
    triggerPx: PULL_REFRESH_TRIGGER_PX,
  });

  const isVisible = phase !== 'idle' || pullDistance > 2;
  const effectiveOffset = prefersReduced
    ? (phase === 'refreshing' || phase === 'done' ? 44 : pullDistance > 0 ? Math.min(28, pullDistance * 0.45) : 0)
    : pullDistance;

  const pillY = prefersReduced
    ? (isVisible ? 6 : -36)
    : Math.max(-38, Math.min(14, effectiveOffset - 38));

  const pillOpacity =
    phase === 'refreshing' || phase === 'done'
      ? 1
      : isVisible
      ? Math.min(1, progress * 1.18)
      : 0;

  const dashOffset =
    phase === 'refreshing'
      ? RING_CIRCUMFERENCE * 0.28
      : RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div className={`ptr-stage ${isDragging ? 'is-dragging' : ''}`}>
      <div
        className="ptr-indicator-track no-print"
        aria-hidden={!isVisible}
        style={{
          opacity: pillOpacity,
          transform: `translate3d(0, ${pillY}px, 0) scale(${isVisible ? 0.94 + progress * 0.06 : 0.92})`,
        }}
      >
        <div
          className={`ptr-pill is-${phase}`}
          data-ptr-phase={phase}
        >
          <span className="ptr-icon-ring" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" className={phase === 'refreshing' ? 'ptr-svg-spinning' : undefined}>
              <circle
                cx="12"
                cy="12"
                r={RING_RADIUS}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeOpacity="0.16"
              />
              <circle
                cx="12"
                cy="12"
                r={RING_RADIUS}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 12 12)"
              />
            </svg>
            <span className="ptr-center-glyph">
              {phase === 'done' ? (
                <Check size={12} strokeWidth={2.75} />
              ) : phase === 'refreshing' ? null : (
                <ArrowDown
                  size={12}
                  strokeWidth={2.5}
                  style={{
                    transform: phase === 'ready' ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: prefersReduced ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              )}
            </span>
          </span>
          <span className="ptr-label">{statusMessage}</span>
        </div>
      </div>

      <span className="sr-only" role="status" aria-live="polite">
        {phase === 'refreshing'
          ? 'Memperbarui data toko'
          : phase === 'done'
          ? 'Data toko diperbarui'
          : ''}
      </span>

      <div
        className={`ptr-content-shift ${isDragging ? 'is-dragging' : ''}`}
        style={
          effectiveOffset > 0
            ? { transform: `translate3d(0, ${effectiveOffset}px, 0)` }
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
}
