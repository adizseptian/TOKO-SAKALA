import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import {
  SakalaClayMascot,
  type SakalaLookTarget,
  type SakalaMascotLocomotion,
  type SakalaMascotMood,
} from '@/components/ui/SakalaClayMascot';
import { SAKALA_EASE_OUT } from '@/utils/motion';

export type SakalaCompanionVariant = 'empty' | 'strip' | 'celebration' | 'recovery' | 'callout';

export interface SakalaCompanionSpotProps {
  variant: SakalaCompanionVariant;
  mood?: SakalaMascotMood;
  /** Controls whether SAKA walks/patrols, peeks toward a cue, or stays calmly settled */
  locomotion?: SakalaMascotLocomotion;
  size?: number;
  /** Rotating speech/tip messages shown interactively inside SAKA's speech bubble */
  tips?: readonly string[];
  /** Optional short label inside inline speech bubble (e.g. 'Pengingat', 'Siap Setor') */
  kicker?: string;
  /** Optional heading (only rendered when explicitly supplied and needed) */
  title?: string;
  /** Optional fallback subtitle when tips is empty */
  description?: string;
  /** Optional tone modifier for strip or celebration bubble */
  tone?: 'neutral' | 'warning' | 'ready' | 'success';
  /** Optional action slot (single CTA button or reset button) */
  action?: ReactNode;
  className?: string;
  ariaLabel?: string;
  mascotAriaLabel?: string;
  /** Optional callback when mascot or bubble is tapped */
  onMascotTap?: () => void;
}

/**
 * Interactive SAKA Mascot Companion container.
 * Uses organic speech bubbles with SVG tails across every SAKA placement,
 * natural pointer gaze tracking, mobile tap directional gaze toward bubbles/actions,
 * soft clay squish-bounce on tap, cycling contextual Indonesian micro-tips,
 * and WCAG-compliant button semantics without blur filters.
 */
export function SakalaCompanionSpot({
  variant,
  mood = 'curious',
  locomotion,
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
  const [lookTarget, setLookTarget] = useState<SakalaLookTarget | null>(null);
  const [celebratePulse, setCelebratePulse] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const [isSettledByInteraction, setIsSettledByInteraction] = useState(false);

  const idleTimerRef = useRef<number | null>(null);
  const lookTargetTimerRef = useRef<number | null>(null);
  const celebrateTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const rawLookX = useMotionValue(0);
  const rawLookY = useMotionValue(0);
  const gazeX = useSpring(rawLookX, { stiffness: 120, damping: 18, mass: 0.7 });
  const gazeY = useSpring(rawLookY, { stiffness: 120, damping: 18, mass: 0.7 });

  const resolvedSize =
    size ??
    (variant === 'empty'
      ? 74
      : variant === 'recovery'
      ? 86
      : variant === 'callout'
      ? 38
      : 50);

  const defaultLocomotion: SakalaMascotLocomotion =
    locomotion ??
    (variant === 'strip' || variant === 'celebration'
      ? mood === 'calm'
        ? 'settle'
        : 'patrol'
      : variant === 'callout'
      ? 'peek'
      : 'settle');

  const activeLocomotion: SakalaMascotLocomotion =
    reducedMotion || pageHidden || isSettledByInteraction ? 'settle' : defaultLocomotion;

  const firstTip = tips?.[0];
  const activeTip =
    tips && tips.length > 0
      ? tips[tipIndex % tips.length]
      : description ?? title ?? null;

  useEffect(() => {
    setTipIndex(0);
    setLookTarget(null);
  }, [firstTip]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const handleVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
      if (lookTargetTimerRef.current !== null) window.clearTimeout(lookTargetTimerRef.current);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const aimMascotTemporarily = (target: SakalaLookTarget, durationMs = 1550) => {
    if (reducedMotion) return;
    setLookTarget(target);
    if (lookTargetTimerRef.current !== null) {
      window.clearTimeout(lookTargetTimerRef.current);
    }
    lookTargetTimerRef.current = window.setTimeout(() => {
      setLookTarget(null);
    }, durationMs);
  };

  const settleTemporarily = (durationMs = 2400) => {
    setIsSettledByInteraction(true);
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      setIsSettledByInteraction(false);
    }, durationMs);
  };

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
    const nextTap = tapKey + 1;
    setTapKey(nextTap);
    settleTemporarily(2600);
    if (tips && tips.length > 1) {
      setTipIndex((prev) => (prev + 1) % tips.length);
    }

    if (variant === 'empty' || variant === 'recovery') {
      aimMascotTemporarily({ x: -1.6, y: -4.8 }, 1350);
    } else {
      aimMascotTemporarily({ x: 5.8, y: action ? 1.4 : -1.0 }, 1400);
    }

    if (nextTap % 3 === 0 && mood !== 'calm') {
      setCelebratePulse(true);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => setCelebratePulse(false), 1250);
    }

    onMascotTap?.();
  };

  const resolvedMood: SakalaMascotMood = celebratePulse ? 'celebrate' : mood;

  const mascotEl = (
    <SakalaClayMascot
      size={resolvedSize}
      mood={resolvedMood}
      locomotion={activeLocomotion}
      paused={pageHidden}
      reducedMotion={reducedMotion}
      gazeX={reducedMotion ? undefined : gazeX}
      gazeY={reducedMotion ? undefined : gazeY}
      lookTarget={lookTarget}
      bubbleKey={activeTip ?? tipIndex}
      tapKey={tapKey}
      ariaLabel={
        mascotAriaLabel ??
        (tips && tips.length > 1
          ? 'Ketuk SAKA untuk melihat pesan berikutnya'
          : 'Sapa SAKA, pendamping TOKO SAKALA')
      }
      onTap={handleTap}
    />
  );

  if (variant === 'empty' || variant === 'recovery') {
    const isRecovery = variant === 'recovery';
    return (
      <div
        className={`${isRecovery ? 'sakala-companion-recovery' : 'sakala-companion-empty'} ${className}`.trim()}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {activeTip && (
          <div className="sakala-companion-bubble-slot" aria-live="polite">
            <button
              type="button"
              className={`sakala-companion-bubble ${isRecovery ? 'is-soft' : ''}`}
              aria-label={tips && tips.length > 1 ? 'Lihat pesan SAKA berikutnya' : 'Pesan SAKA'}
              onClick={handleTap}
            >
              <span className="sakala-companion-bubble-inner">
                {reducedMotion ? (
                  <span className="sakala-companion-desc">{activeTip}</span>
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={activeTip}
                      className="sakala-companion-desc"
                      initial={{ opacity: 0, y: 5, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={{ duration: 0.2, ease: SAKALA_EASE_OUT }}
                    >
                      {activeTip}
                    </motion.span>
                  </AnimatePresence>
                )}
                {tips && tips.length > 1 && (
                  <span className="sakala-companion-step tabular-nums">
                    {(tipIndex % tips.length) + 1}/{tips.length}
                  </span>
                )}
              </span>
              <svg
                className="sakala-companion-bubble-tail"
                viewBox="0 0 20 12"
                width="20"
                height="12"
                aria-hidden="true"
              >
                <path
                  d="M1 0 L18 0 C15.2 4.2 15.2 8 18.8 11.2 C10.8 10.2 5 6.2 1 0 Z"
                  className="sakala-companion-tail-fill"
                />
                <path
                  d="M1.4 1.1 C5.2 6.2 10.8 9.9 18.4 10.9 C15.2 7.8 15.1 4.2 17.5 1.1"
                  fill="none"
                  className="sakala-companion-tail-stroke"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        )}
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
        {title && !isRecovery && <div className="sakala-companion-empty-title">{title}</div>}
        {description && !isRecovery && tips && tips.length > 0 && (
          <p className="sakala-companion-empty-desc">{description}</p>
        )}
        {action && <div className="sakala-companion-empty-action">{action}</div>}
      </div>
    );
  }

  // Inline Speech Bubble Dialog for 'strip', 'celebration', & 'callout'
  const variantClass =
    variant === 'celebration'
      ? 'sakala-companion-celebration'
      : variant === 'callout'
      ? 'sakala-companion-callout'
      : 'sakala-companion-strip';
  const stageClass = activeLocomotion === 'patrol' ? 'is-patrol-stage' : '';
  return (
    <motion.section
      className={`${variantClass} is-${tone} is-bubble-dialog ${stageClass} ${className}`.trim()}
      aria-label={ariaLabel ?? 'Dialog SAKA'}
      initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reducedMotion ? { duration: 0.08 } : { duration: 0.24, ease: SAKALA_EASE_OUT }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="sakala-companion-mascot-anchor">{mascotEl}</div>

      <button
        type="button"
        className={`sakala-companion-bubble is-inline is-${tone}`}
        aria-live="polite"
        aria-label={tips && tips.length > 1 ? 'Lihat pesan SAKA berikutnya' : 'Sapa SAKA'}
        onClick={handleTap}
      >
        <svg
          className="sakala-companion-bubble-tail-left"
          viewBox="0 0 12 20"
          width="12"
          height="20"
          aria-hidden="true"
        >
          <path
            d="M12 1 L12 19 C7.2 15.8 3.6 15.4 0.8 18.2 C2.2 11.4 5.8 5.2 12 1 Z"
            className="sakala-companion-tail-fill"
          />
          <path
            d="M11 1.5 C5.4 5.4 2.1 11.2 1.1 17.8 C3.8 15.2 7.3 15.6 11 18.4"
            fill="none"
            className="sakala-companion-tail-stroke"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {(kicker || (tips && tips.length > 1)) && (
          <span className="sakala-companion-head-row">
            {kicker ? <span className="sakala-companion-kicker">{kicker}</span> : <span />}
            {tips && tips.length > 1 && (
              <span className="sakala-companion-step tabular-nums">
                {(tipIndex % tips.length) + 1}/{tips.length}
              </span>
            )}
          </span>
        )}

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
      </button>

      {action && (
        <div
          className="sakala-companion-action"
          onPointerDown={() => aimMascotTemporarily({ x: 6.4, y: 1.4 }, 1100)}
        >
          {action}
        </div>
      )}
    </motion.section>
  );
}
