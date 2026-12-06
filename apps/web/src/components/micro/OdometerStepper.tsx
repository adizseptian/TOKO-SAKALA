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
}

/**
 * Mobile-native Odometer Stepper (- 48 +):
 * - 44x44px hitboxes on - and + buttons
 * - Rolling digit feedback when stepped via +/-
 * - Direct numeric keyboard input when tapped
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
}: OdometerStepperProps) {
  const [isEditing, setIsEditing] = useState(false);
  const prevValueRef = useRef<number>(value ?? 0);
  const direction = (value ?? 0) >= prevValueRef.current ? 1 : -1;

  useEffect(() => {
    if (value !== null) prevValueRef.current = value;
  }, [value]);

  const numericDisplay = value !== null ? String(value) : '';
  const stepDown = () => {
    if (onStepByButton) {
      onStepByButton(-step);
      return;
    }
    const base = value ?? Number(placeholder || 0);
    onChange(Math.max(min, base - step));
  };

  const stepUp = () => {
    if (onStepByButton) {
      onStepByButton(step);
      return;
    }
    const base = value ?? Number(placeholder || 0);
    onChange(Math.min(max, base + step));
  };

  return (
    <div className={`stepper-capsule stepper-control odometer-stepper ${className}`.trim()}>
      <button
        type="button"
        className="stepper-capsule-btn minus stepper-btn"
        aria-label={decrementAriaLabel}
        onClick={stepDown}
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
          onFocus={() => setIsEditing(true)}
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
        onClick={stepUp}
      >
        +
      </button>
    </div>
  );
}
