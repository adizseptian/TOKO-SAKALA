import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface OdometerCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  format?: (val: number) => string;
  className?: string;
}

/**
 * Tabular vertical-rolling numeric counter inspired by UI Moments / fintech balance displays.
 */
export function OdometerCounter({
  value,
  prefix = '',
  suffix = '',
  format = (v) => new Intl.NumberFormat('id-ID').format(v),
  className = '',
}: OdometerCounterProps) {
  const prevRef = useRef(value);
  const direction = value >= prevRef.current ? 1 : -1;

  useEffect(() => {
    prevRef.current = value;
  }, [value]);

  const formatted = `${prefix}${format(value)}${suffix}`;

  return (
    <span className={`odometer-counter tabular-nums ${className}`.trim()}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={formatted}
          initial={{ y: direction * 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: direction * -8, opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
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
 * - Optional quick popover (-5, -1, +1, +5, Pas, Habis) + direct numeric input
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
  const [isEditing, setIsEditing] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const prevValueRef = useRef<number>(value ?? 0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const direction = (value ?? 0) >= prevValueRef.current ? 1 : -1;

  useEffect(() => {
    if (value !== null) prevValueRef.current = value;
  }, [value]);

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
    <div ref={containerRef} className={`stepper-capsule stepper-control odometer-stepper ${className}`.trim()}>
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
                initial={{ y: direction * 9, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: direction * -9, opacity: 0 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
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

      {enableQuickPopover && popoverOpen && (
        <div className="odometer-quick-popover" role="group" aria-label={`Ubah cepat ${ariaLabel}`}>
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
        </div>
      )}
    </div>
  );
}
