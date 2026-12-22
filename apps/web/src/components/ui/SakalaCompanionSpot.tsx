import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import {
  SakalaClayMascot,
  type SakalaLookTarget,
  type SakalaMascotEmote,
  type SakalaMascotMood,
} from '@/components/ui/SakalaClayMascot';
import { SAKALA_EASE_OUT } from '@/utils/motion';

export type SakalaCompanionVariant = 'empty' | 'strip' | 'celebration' | 'hub' | 'recovery' | 'whisper';

export interface SakalaFlowStep {
  label: string;
  detail: string;
}

export interface SakalaCompanionSpotProps {
  variant: SakalaCompanionVariant;
  mood?: SakalaMascotMood;
  emote?: SakalaMascotEmote;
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
  emote = 'auto',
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
      : variant === 'whisper'
      ? 34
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
      emote={celebratePulse ? 'sparkle' : emote}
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
                viewBox="0 0 26 16"
                width="26"
                height="16"
                aria-hidden="true"
              >
                <circle
                  cx="9"
                  cy="4.5"
                  r="3.6"
                  className="sakala-companion-tail-fill sakala-companion-tail-stroke"
                  strokeWidth="1.3"
                />
                <circle
                  cx="17.5"
                  cy="11.5"
                  r="2.2"
                  className="sakala-companion-tail-fill sakala-companion-tail-stroke"
                  strokeWidth="1.2"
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
                viewBox="0 0 26 16"
                width="26"
                height="16"
                aria-hidden="true"
              >
                <circle
                  cx="9"
                  cy="4.5"
                  r="3.6"
                  className="sakala-companion-tail-fill sakala-companion-tail-stroke"
                  strokeWidth="1.3"
                />
                <circle
                  cx="17.5"
                  cy="11.5"
                  r="2.2"
                  className="sakala-companion-tail-fill sakala-companion-tail-stroke"
                  strokeWidth="1.2"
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
              viewBox="0 0 16 18"
              width="16"
              height="18"
              aria-hidden="true"
            >
              <circle
                cx="10.8"
                cy="7.5"
                r="3.2"
                className="sakala-companion-tail-fill sakala-companion-tail-stroke"
                strokeWidth="1.25"
              />
              <circle
                cx="3.5"
                cy="12.5"
                r="2"
                className="sakala-companion-tail-fill sakala-companion-tail-stroke"
                strokeWidth="1.2"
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

  if (variant === 'whisper') {
    return (
      <div
        className={`sakala-companion-whisper is-${tone} ${className}`.trim()}
        aria-label={ariaLabel ?? 'Catatan singkat SAKA'}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
        <button
          type="button"
          className={`sakala-companion-bubble is-side is-whisper is-${tone}`}
          onClick={handleTap}
          aria-label="Ketuk pesan SAKA"
        >
          <svg
            className="sakala-companion-bubble-tail-left is-whisper"
            viewBox="0 0 14 14"
            width="14"
            height="14"
            aria-hidden="true"
          >
            <circle
              cx="9.5"
              cy="6.5"
              r="2.6"
              className="sakala-companion-tail-fill sakala-companion-tail-stroke"
              strokeWidth="1.15"
            />
            <circle
              cx="3.2"
              cy="10"
              r="1.65"
              className="sakala-companion-tail-fill sakala-companion-tail-stroke"
              strokeWidth="1.05"
            />
          </svg>
          <span className="sakala-companion-whisper-text">
            {activeTip ? renderAnimatedTipText(activeTip, 'sakala-companion-desc') : null}
          </span>
        </button>
        {action && <div className="sakala-companion-whisper-action">{action}</div>}
      </div>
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
            viewBox="0 0 16 18"
            width="16"
            height="18"
            aria-hidden="true"
          >
            <circle
              cx="10.8"
              cy="7.5"
              r="3.2"
              className="sakala-companion-tail-fill sakala-companion-tail-stroke"
              strokeWidth="1.25"
            />
            <circle
              cx="3.5"
              cy="12.5"
              r="2"
              className="sakala-companion-tail-fill sakala-companion-tail-stroke"
              strokeWidth="1.2"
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
