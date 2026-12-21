import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import {
  SakalaClayMascot,
  type SakalaLookTarget,
  type SakalaMascotMood,
} from '@/components/ui/SakalaClayMascot';
import { SAKALA_EASE_OUT } from '@/utils/motion';

export type SakalaCompanionVariant = 'empty' | 'strip' | 'celebration' | 'hub' | 'recovery';

export interface SakalaFlowStep {
  label: string;
  detail: string;
}

export interface SakalaCompanionSpotProps {
  variant: SakalaCompanionVariant;
  mood?: SakalaMascotMood;
  size?: number;
  /** Rotating speech/tip messages shown interactively inside SAKA's speech bubble */
  tips?: readonly string[];
  /** Optional interactive workflow steps */
  steps?: readonly SakalaFlowStep[];
  /** Static label/overline inside speech bubble */
  kicker?: string;
  /** Optional fallback title only when distinct from speech bubble */
  title?: string;
  /** Optional fallback supporting explanation */
  description?: string;
  /** Optional tone modifier for strip or celebration */
  tone?: 'neutral' | 'warning' | 'ready' | 'success';
  /** Optional action slot (single CTA button or reset button) */
  action?: ReactNode;
  className?: string;
  ariaLabel?: string;
  mascotAriaLabel?: string;
  /** Optional callback when mascot or speech bubble is tapped */
  onMascotTap?: () => void;
}

/**
 * Interactive SAKA Mascot Companion container.
 * Uses SAKA's organic rounded speech-bubble dialog with curved SVG tails
 * across empty, recovery, strip, and celebration placements without blur filters.
 */
export function SakalaCompanionSpot({
  variant,
  mood = 'curious',
  size,
  tips,
  steps,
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
  const [selectedStepIdx, setSelectedStepIdx] = useState<number | null>(null);
  const [lookTarget, setLookTarget] = useState<SakalaLookTarget | null>(null);
  const [celebratePulse, setCelebratePulse] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);

  const idleTimerRef = useRef<number | null>(null);
  const lookTargetTimerRef = useRef<number | null>(null);
  const celebrateTimerRef = useRef<number | null>(null);

  const rawLookX = useMotionValue(0);
  const rawLookY = useMotionValue(0);
  const gazeX = useSpring(rawLookX, { stiffness: 120, damping: 18, mass: 0.7 });
  const gazeY = useSpring(rawLookY, { stiffness: 120, damping: 18, mass: 0.7 });

  const resolvedSize =
    size ??
    (variant === 'empty'
      ? 78
      : variant === 'recovery'
      ? 92
      : variant === 'hub'
      ? 60
      : 52);

  const firstTip = tips?.[0];
  const activeTip =
    steps && selectedStepIdx !== null && steps[selectedStepIdx]
      ? steps[selectedStepIdx].detail
      : tips && tips.length > 0
      ? tips[tipIndex % tips.length]
      : description ?? title ?? null;

  useEffect(() => {
    setTipIndex(0);
    setSelectedStepIdx(null);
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
    setSelectedStepIdx(null);
    if (tips && tips.length > 1) {
      setTipIndex((prev) => (prev + 1) % tips.length);
    }

    if (variant === 'empty' || variant === 'recovery') {
      aimMascotTemporarily({ x: -1.6, y: -4.8 }, 1350);
    } else if (variant === 'strip' || variant === 'celebration') {
      aimMascotTemporarily({ x: 5.8, y: action ? 1.8 : -1.0 }, 1400);
    } else {
      aimMascotTemporarily({ x: 5.4, y: -1.4 }, 1400);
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
          ? 'Ketuk SAKA untuk melihat tips berikutnya'
          : 'Sapa SAKA, pendamping TOKO SAKALA')
      }
      onTap={handleTap}
    />
  );

  const renderAnimatedTipText = (text: string, textClass = 'sakala-companion-bubble-text') =>
    reducedMotion ? (
      <span className={textClass}>{text}</span>
    ) : (
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={text}
          className={textClass}
          initial={{ opacity: 0, y: 4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.18, ease: SAKALA_EASE_OUT }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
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
            <button
              type="button"
              className="sakala-companion-bubble"
              aria-label="Lihat pesan SAKA berikutnya"
              onClick={handleTap}
            >
              {renderAnimatedTipText(activeTip)}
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
            <button
              type="button"
              className="sakala-companion-bubble is-soft"
              aria-label="Lihat panduan SAKA berikutnya"
              onClick={handleTap}
            >
              {renderAnimatedTipText(activeTip)}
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
      </div>
    );
  }

  if (variant === 'celebration') {
    return (
      <motion.div
        className={`sakala-companion-celebration is-${tone} is-bubble-row ${className}`.trim()}
        aria-label={ariaLabel}
        initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reducedMotion ? { duration: 0.08 } : { duration: 0.28, ease: SAKALA_EASE_OUT }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
        <div className="sakala-companion-side-bubble-wrap" aria-live="polite">
          <button
            type="button"
            className="sakala-companion-bubble is-side is-success"
            onClick={handleTap}
            aria-label="Ketuk dialog SAKA untuk tips berikutnya"
          >
            <svg
              className="sakala-companion-bubble-tail-left"
              viewBox="0 0 12 18"
              width="12"
              height="18"
              aria-hidden="true"
            >
              <path
                d="M12 2 L12 16 C7.4 13.8 3.6 12.2 0.8 11.4 C4.6 8.4 8.2 5.4 12 2 Z"
                className="sakala-companion-tail-fill"
              />
              <path
                d="M11 2.4 C7.8 5.4 4.4 8.3 1.2 11.2 C4.2 12.1 7.6 13.5 11 15.6"
                fill="none"
                className="sakala-companion-tail-stroke"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="sakala-companion-side-copy">
              {title && <strong className="sakala-companion-title">{title}</strong>}
              {activeTip && renderAnimatedTipText(activeTip, 'sakala-companion-desc')}
            </div>
          </button>
        </div>
        {action && <div className="sakala-companion-action">{action}</div>}
      </motion.div>
    );
  }

  // Default: 'strip' (contextual Beranda / offline companion using SAKA speech bubble model)
  return (
    <section
      className={`sakala-companion-strip is-${tone} is-bubble-row ${className}`.trim()}
      aria-label={ariaLabel ?? 'Pendamping SAKA'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
      <div className="sakala-companion-side-bubble-wrap" aria-live="polite">
        <button
          type="button"
          className={`sakala-companion-bubble is-side is-${tone}`}
          onClick={handleTap}
          aria-label="Ketuk dialog SAKA untuk tips berikutnya"
        >
          <svg
            className="sakala-companion-bubble-tail-left"
            viewBox="0 0 12 18"
            width="12"
            height="18"
            aria-hidden="true"
          >
            <path
              d="M12 2 L12 16 C7.4 13.8 3.6 12.2 0.8 11.4 C4.6 8.4 8.2 5.4 12 2 Z"
              className="sakala-companion-tail-fill"
            />
            <path
              d="M11 2.4 C7.8 5.4 4.4 8.3 1.2 11.2 C4.2 12.1 7.6 13.5 11 15.6"
              fill="none"
              className="sakala-companion-tail-stroke"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="sakala-companion-side-copy">
            {(kicker || (tips && tips.length > 1)) && (
              <div className="sakala-companion-head-row">
                {kicker ? <span className="sakala-companion-kicker">{kicker}</span> : <span />}
                {tips && tips.length > 1 && (
                  <span className="sakala-companion-step tabular-nums">
                    {tipIndex + 1}/{tips.length}
                  </span>
                )}
              </div>
            )}
            {title && <strong className="sakala-companion-title">{title}</strong>}
            {activeTip && renderAnimatedTipText(activeTip, 'sakala-companion-desc')}
          </div>
        </button>
      </div>
      {action && (
        <div
          className="sakala-companion-action"
          onPointerDown={() => aimMascotTemporarily({ x: 6.4, y: 1.4 }, 1100)}
        >
          {action}
        </div>
      )}
    </section>
  );
}
