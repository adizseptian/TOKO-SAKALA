import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { SakalaClayMascot, type SakalaMascotMood } from '@/components/ui/SakalaClayMascot';
import { SAKALA_EASE_OUT } from '@/utils/motion';

export type SakalaCompanionVariant = 'empty' | 'strip' | 'celebration' | 'hub' | 'recovery';

export interface SakalaCompanionSpotProps {
  variant: SakalaCompanionVariant;
  mood?: SakalaMascotMood;
  size?: number;
  /** Rotating speech/tip messages shown interactively on mascot tap */
  tips?: readonly string[];
  /** Static label/overline above copy (for strip & hub variants) */
  kicker?: string;
  /** Main heading / title (for empty / strip / recovery) */
  title?: string;
  /** Supporting subtitle / explanation */
  description?: string;
  /** Optional tone modifier for strip or celebration */
  tone?: 'neutral' | 'warning' | 'ready' | 'success';
  /** Optional action slot (single CTA button or reset button) */
  action?: ReactNode;
  className?: string;
  ariaLabel?: string;
  mascotAriaLabel?: string;
  /** Optional callback when mascot is tapped in addition to bouncing & cycling tip */
  onMascotTap?: () => void;
}

/**
 * Interactive SAKA Mascot Companion container.
 * Gives every in-app SAKA placement natural pointer gaze tracking,
 * soft clay squish-bounce on tap, cycling contextual Indonesian micro-tips,
 * and WCAG-compliant keyboard/touch accessibility without blur filters.
 */
export function SakalaCompanionSpot({
  variant,
  mood = 'curious',
  size,
  tips,
  kicker,
  title,
  description,
  tone = 'neutral',
  action,
  className = '',
  ariaLabel,
  mascotAriaLabel,
  onMascotTap,
}: SakalaCompanionSpotProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const [tapKey, setTapKey] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [pageHidden, setPageHidden] = useState(false);
  const idleTimerRef = useRef<number | null>(null);

  const rawLookX = useMotionValue(0);
  const rawLookY = useMotionValue(0);
  const gazeX = useSpring(rawLookX, { stiffness: 120, damping: 18, mass: 0.7 });
  const gazeY = useSpring(rawLookY, { stiffness: 120, damping: 18, mass: 0.7 });

  const resolvedSize =
    size ??
    (variant === 'empty'
      ? 76
      : variant === 'recovery'
      ? 92
      : variant === 'hub'
      ? 60
      : 52);

  const firstTip = tips?.[0];
  const activeTip = tips && tips.length > 0 ? tips[tipIndex % tips.length] : null;

  useEffect(() => {
    setTipIndex(0);
  }, [firstTip]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const handleVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, []);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2.2));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2.2));
    rawLookX.set(nx * 7.5);
    rawLookY.set(ny * 5.2);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      rawLookX.set(0);
      rawLookY.set(0);
    }, 1500);
  };

  const handlePointerLeave = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    rawLookX.set(0);
    rawLookY.set(0);
  };

  const handleTap = () => {
    setTapKey((k) => k + 1);
    if (tips && tips.length > 1) {
      setTipIndex((prev) => (prev + 1) % tips.length);
    }
    onMascotTap?.();
  };

  const mascotEl = (
    <SakalaClayMascot
      size={resolvedSize}
      mood={mood}
      paused={pageHidden}
      reducedMotion={reducedMotion}
      gazeX={reducedMotion ? undefined : gazeX}
      gazeY={reducedMotion ? undefined : gazeY}
      bubbleKey={activeTip ?? tipIndex}
      tapKey={tapKey}
      ariaLabel={
        mascotAriaLabel ??
        (tips && tips.length > 1
          ? 'Ketuk SAKA untuk melihat tips berikutnya'
          : 'Sapa SAKA, pendamping TOKO SAKALA')
      }
      onTap={handleTap}
    />
  );

  if (variant === 'empty') {
    return (
      <div
        className={`sakala-companion-empty ${className}`.trim()}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {activeTip && (
          <div className="sakala-companion-bubble-slot" aria-live="polite">
            {reducedMotion ? (
              <div className="sakala-companion-bubble">{activeTip}</div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTip}
                  className="sakala-companion-bubble"
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: SAKALA_EASE_OUT }}
                >
                  <span>{activeTip}</span>
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        )}
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
        {title && <div className="sakala-companion-empty-title">{title}</div>}
        {description && <p className="sakala-companion-empty-desc">{description}</p>}
        {action && <div className="sakala-companion-empty-action">{action}</div>}
      </div>
    );
  }

  if (variant === 'recovery') {
    return (
      <div
        className={`sakala-companion-recovery ${className}`.trim()}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {activeTip && (
          <div className="sakala-companion-bubble-slot" aria-live="polite">
            <div className="sakala-companion-bubble is-soft">{activeTip}</div>
          </div>
        )}
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
      </div>
    );
  }

  if (variant === 'celebration') {
    return (
      <div
        className={`sakala-companion-celebration is-${tone} ${className}`.trim()}
        aria-label={ariaLabel}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
        <div className="sakala-companion-copy" aria-live="polite">
          {title && <strong className="sakala-companion-title">{title}</strong>}
          {activeTip && (
            reducedMotion ? (
              <span className="sakala-companion-desc">{activeTip}</span>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={activeTip}
                  className="sakala-companion-desc"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: SAKALA_EASE_OUT }}
                >
                  {activeTip}
                </motion.span>
              </AnimatePresence>
            )
          )}
        </div>
        {action && <div className="sakala-companion-action">{action}</div>}
      </div>
    );
  }

  if (variant === 'hub') {
    return (
      <section
        className={`sakala-companion-hub bento-card ${className}`.trim()}
        aria-label={ariaLabel ?? 'Sapa SAKA, pendamping toko'}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
        <div className="sakala-companion-copy">
          <div className="sakala-companion-head-row">
            <span className="sakala-companion-kicker">{kicker ?? 'SAKA · Pendamping Toko'}</span>
            {tips && tips.length > 1 && (
              <span className="sakala-companion-step tabular-nums">
                {tipIndex + 1}/{tips.length}
              </span>
            )}
          </div>
          {title && <strong className="sakala-companion-title">{title}</strong>}
          <div aria-live="polite">
            {activeTip ? (
              reducedMotion ? (
                <p className="sakala-companion-desc">{activeTip}</p>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={activeTip}
                    className="sakala-companion-desc"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: SAKALA_EASE_OUT }}
                  >
                    {activeTip}
                  </motion.p>
                </AnimatePresence>
              )
            ) : (
              description && <p className="sakala-companion-desc">{description}</p>
            )}
          </div>
        </div>
        {tips && tips.length > 1 && (
          <button
            type="button"
            className="sakala-companion-next-btn"
            onClick={handleTap}
          >
            Tips lain
          </button>
        )}
      </section>
    );
  }

  // Default: 'strip' (contextual Beranda companion)
  return (
    <section
      className={`sakala-companion-strip is-${tone} ${className}`.trim()}
      aria-label={ariaLabel ?? 'Pendamping SAKA'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
      <div className="sakala-companion-copy" aria-live="polite">
        {kicker && <span className="sakala-companion-kicker">{kicker}</span>}
        {title && <strong className="sakala-companion-title">{title}</strong>}
        {activeTip ? (
          reducedMotion ? (
            <span className="sakala-companion-desc">{activeTip}</span>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={activeTip}
                className="sakala-companion-desc"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: SAKALA_EASE_OUT }}
              >
                {activeTip}
              </motion.span>
            </AnimatePresence>
          )
        ) : (
          description && <span className="sakala-companion-desc">{description}</span>
        )}
      </div>
      {action && <div className="sakala-companion-action">{action}</div>}
    </section>
  );
}
