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
  /** Rotating speech/tip messages shown interactively on mascot tap */
  tips?: readonly string[];
  /** Optional interactive workflow steps (e.g. Belanja -> Cek Stok -> Setoran) for Hub card */
  steps?: readonly SakalaFlowStep[];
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
 * mobile tap directional gaze toward tapped steps/actions,
 * soft clay squish-bounce on tap, cycling contextual Indonesian micro-tips,
 * and WCAG-compliant button semantics without blur filters.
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
      : null;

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

    // Direction-aware mobile glance toward the bubble/copy/action zone
    if (variant === 'empty' || variant === 'recovery') {
      aimMascotTemporarily({ x: -1.6, y: -4.8 }, 1350);
    } else if (variant === 'strip' || variant === 'celebration') {
      aimMascotTemporarily({ x: 5.8, y: action ? 1.8 : -1.0 }, 1400);
    } else {
      aimMascotTemporarily({ x: 5.4, y: -1.4 }, 1400);
    }

    // Every 3rd consecutive tap, reward user with a cheerful squint pulse
    if (nextTap % 3 === 0 && mood !== 'calm') {
      setCelebratePulse(true);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => setCelebratePulse(false), 1250);
    }

    onMascotTap?.();
  };

  const handleStepSelect = (idx: number) => {
    setTapKey((k) => k + 1);
    setSelectedStepIdx((prev) => (prev === idx ? null : idx));

    // Aim gaze directly toward the tapped workflow step pill (left / center / right)
    const stepTarget: SakalaLookTarget =
      idx === 0 ? { x: -4.8, y: 4.8 } : idx === 1 ? { x: 0.4, y: 5.0 } : { x: 6.2, y: 4.8 };
    aimMascotTemporarily(stepTarget, 1650);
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
              {reducedMotion ? (
                <span>{activeTip}</span>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={activeTip}
                    initial={{ opacity: 0, y: 5, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={{ duration: 0.2, ease: SAKALA_EASE_OUT }}
                  >
                    {activeTip}
                  </motion.span>
                </AnimatePresence>
              )}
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
              <span>{activeTip}</span>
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
        className={`sakala-companion-celebration is-${tone} ${className}`.trim()}
        aria-label={ariaLabel}
        initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reducedMotion ? { duration: 0.08 } : { duration: 0.28, ease: SAKALA_EASE_OUT }}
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
      </motion.div>
    );
  }

  if (variant === 'hub') {
    return (
      <section
        className={`sakala-companion-hub bento-card ${className}`.trim()}
        aria-label={ariaLabel ?? 'Kenalan dengan SAKA, pendamping toko'}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div className="sakala-companion-hub-top">
          <div className="sakala-companion-mascot-anchor">{mascotEl}</div>
          <div className="sakala-companion-copy">
            <div className="sakala-companion-head-row">
              <span className="sakala-companion-kicker">{kicker ?? 'Kenalan dengan SAKA'}</span>
              {tips && tips.length > 1 && selectedStepIdx === null && (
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
        </div>

        {steps && steps.length > 0 && (
          <div className="sakala-companion-hub-steps" role="group" aria-label="Alur harian TOKO SAKALA">
            {steps.map((step, idx) => (
              <button
                key={step.label}
                type="button"
                className={`sakala-companion-step-pill ${selectedStepIdx === idx ? 'active' : ''}`}
                aria-pressed={selectedStepIdx === idx}
                onClick={() => handleStepSelect(idx)}
              >
                {step.label}
              </button>
            ))}
          </div>
        )}

        {(tips && tips.length > 1) || action ? (
          <div className="sakala-companion-hub-foot">
            {action}
            {tips && tips.length > 1 && (
              <button
                type="button"
                className="sakala-companion-next-btn"
                onClick={handleTap}
              >
                Tips lain
              </button>
            )}
          </div>
        ) : null}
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
