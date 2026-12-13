import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  SAKALA_DURATIONS,
  SAKALA_EASE_EXIT,
  SAKALA_EASE_OUT,
} from '@/utils/motion';

export interface OdometerCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  format?: (val: number) => string;
  className?: string;
}

/**
 * Tabular vertical-rolling numeric counter inspired by UI Moments / fintech balance displays.
 * Display-only (never alters underlying value precision), exits faster than enters,
 * and falls back to opacity fade under prefers-reduced-motion.
 */
export function OdometerCounter({
  value,
  prefix = '',
  suffix = '',
  format = (v) => new Intl.NumberFormat('id-ID').format(v),
  className = '',
}: OdometerCounterProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [track, setTrack] = useState<{ current: number; dir: 1 | -1 }>({
    current: value,
    dir: 1,
  });

  if (track.current !== value) {
    setTrack({
      current: value,
      dir: value >= track.current ? 1 : -1,
    });
  }

  const formatted = `${prefix}${format(value)}${suffix}`;

  return (
    <span className={`odometer-counter tabular-nums ${className}`.trim()}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={formatted}
          initial={prefersReduced ? { opacity: 0 } : { y: track.dir * 8, opacity: 0 }}
          animate={{
            y: 0,
            opacity: 1,
            transition: prefersReduced
              ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' }
              : { duration: 0.18, ease: SAKALA_EASE_OUT },
          }}
          exit={
            prefersReduced
              ? { opacity: 0, transition: { duration: 0.08, ease: 'easeIn' } }
              : { y: track.dir * -8, opacity: 0, transition: { duration: 0.11, ease: SAKALA_EASE_EXIT } }
          }
          style={{ display: 'inline-block' }}
        >
          {formatted}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export interface OdometerStepperProps {
  id?: string;
  value: number | null;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  ariaLabel: string;
  decrementAriaLabel?: string;
  incrementAriaLabel?: string;
  onChange: (nextValue: number | null) => void;
  onStepByButton?: (delta: number) => void;
  className?: string;
  allowEmpty?: boolean;
  pasValue?: number;
  enableQuickPopover?: boolean;
}

/**
 * Mobile-native Odometer Stepper (- 48 +):
 * - 44x44px hitboxes on - and + buttons
 * - Rolling digit feedback when stepped via +/-
 * - Origin-aware animated quick popover (-5, -1, +1, +5, Pas, Habis) + direct numeric input
 */
export function OdometerStepper({
  id,
  value,
  placeholder = '0',
  min = 0,
  max = 999999,
  step = 1,
  ariaLabel,
  decrementAriaLabel = 'Kurangi',
  incrementAriaLabel = 'Tambah',
  onChange,
  onStepByButton,
  className = '',
  allowEmpty = true,
  pasValue,
  enableQuickPopover = false,
}: OdometerStepperProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [isEditing, setIsEditing] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const numericTrackVal = value ?? 0;
  const [track, setTrack] = useState<{ current: number; dir: 1 | -1 }>({
    current: numericTrackVal,
    dir: 1,
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  if (value !== null && track.current !== value) {
    setTrack({
      current: value,
      dir: value >= track.current ? 1 : -1,
    });
  }

  useEffect(() => {
    if (!popoverOpen) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [popoverOpen]);

  const numericDisplay = value !== null ? String(value) : '';
  const stepBy = (delta: number) => {
    if (onStepByButton) {
      onStepByButton(delta);
      return;
    }
    const base = value ?? Number(placeholder || 0);
    onChange(Math.min(max, Math.max(min, base + delta)));
  };

  return (
    <div ref={containerRef} className={`odometer-stepper-anchor ${className}`.trim()}>
      <div className="stepper-capsule stepper-control odometer-stepper">
        <button
          type="button"
          className="stepper-capsule-btn minus stepper-btn"
          aria-label={decrementAriaLabel}
          onClick={() => stepBy(-step)}
        >
          −
        </button>

        <div className="odometer-input-wrap">
          {!isEditing && value !== null && (
            <div className="odometer-roll-overlay tabular-nums" aria-hidden="true">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={value}
                  initial={prefersReduced ? { opacity: 0 } : { y: track.dir * 9, opacity: 0 }}
                  animate={{
                    y: 0,
                    opacity: 1,
                    transition: prefersReduced
                      ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' }
                      : { duration: 0.16, ease: SAKALA_EASE_OUT },
                  }}
                  exit={
                    prefersReduced
                      ? { opacity: 0, transition: { duration: 0.08, ease: 'easeIn' } }
                      : { y: track.dir * -9, opacity: 0, transition: { duration: 0.1, ease: SAKALA_EASE_EXIT } }
                  }
                  style={{ display: 'inline-block' }}
                >
                  {value}
                </motion.span>
              </AnimatePresence>
            </div>
          )}
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            className={`stepper-capsule-input stepper-input ${!isEditing && value !== null ? 'has-odometer-overlay' : ''}`}
            aria-label={ariaLabel}
            value={numericDisplay}
            placeholder={placeholder}
            onFocus={() => {
              setIsEditing(true);
              if (enableQuickPopover) setPopoverOpen(true);
            }}
            onBlur={() => setIsEditing(false)}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (raw === '') {
                onChange(allowEmpty ? null : min);
              } else if (/^\d+$/.test(raw)) {
                onChange(Math.min(max, Math.max(min, Number(raw))));
              }
            }}
          />
        </div>

        <button
          type="button"
          className="stepper-capsule-btn plus stepper-btn"
          aria-label={incrementAriaLabel}
          onClick={() => stepBy(step)}
        >
          +
        </button>
      </div>

      <AnimatePresence>
        {enableQuickPopover && popoverOpen && (
          <motion.div
            key="odometer-popover"
            className="odometer-quick-popover"
            data-lenis-prevent
            role="group"
            aria-label={`Ubah cepat ${ariaLabel}`}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -4 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: prefersReduced
                ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' }
                : { duration: 0.18, ease: SAKALA_EASE_OUT },
            }}
            exit={
              prefersReduced
                ? { opacity: 0, transition: { duration: 0.08, ease: 'easeIn' } }
                : { opacity: 0, scale: 0.96, y: -3, transition: { duration: 0.11, ease: SAKALA_EASE_EXIT } }
            }
            style={{ transformOrigin: 'top right' }}
          >
            <button type="button" className="odometer-pop-btn" onClick={() => stepBy(-5)}>
              −5
            </button>
            <button type="button" className="odometer-pop-btn" onClick={() => stepBy(-1)}>
              −1
            </button>
            <button type="button" className="odometer-pop-btn" onClick={() => stepBy(1)}>
              +1
            </button>
            <button type="button" className="odometer-pop-btn" onClick={() => stepBy(5)}>
              +5
            </button>
            {typeof pasValue === 'number' && (
              <button
                type="button"
                className="odometer-pop-btn is-accent"
                onClick={() => {
                  onChange(pasValue);
                  setPopoverOpen(false);
                }}
              >
                Pas ({pasValue})
              </button>
            )}
            <button
              type="button"
              className="odometer-pop-btn is-danger"
              onClick={() => {
                onChange(0);
                setPopoverOpen(false);
              }}
            >
              Habis
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
