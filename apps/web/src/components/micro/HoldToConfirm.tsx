import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { InteractiveDeleteIcon } from '../icons/SolarIcons';

export interface HoldToConfirmProps {
  label: string;
  holdingLabel?: string;
  holdDurationMs?: number;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  variant?: 'danger' | 'primary';
  icon?: ReactNode;
  ariaLabel?: string;
}

/**
 * HoldToConfirm (600ms press-and-hold with radial SVG progress ring):
 * Prevents accidental destructive taps (Hapus Riwayat / Hapus Permanen) while
 * giving immediate tactile visual progress and keyboard Space/Enter hold support.
 */
export function HoldToConfirm({
  label,
  holdingLabel = 'Tahan...',
  holdDurationMs = 600,
  onConfirm,
  disabled = false,
  className = '',
  variant = 'danger',
  icon,
  ariaLabel,
}: HoldToConfirmProps) {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const triggeredRef = useRef<boolean>(false);

  const stopHold = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsHolding(false);
    setProgress(0);
  };

  useEffect(() => stopHold, []);

  const startHold = () => {
    if (disabled || isHolding) return;
    triggeredRef.current = false;
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(1, elapsed / holdDurationMs);
      setProgress(pct);
      if (pct >= 1) {
        triggeredRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(18);
        }
        stopHold();
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <motion.button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel || `${label} (tekan dan tahan 0,6 detik)`}
      className={`hold-confirm-btn ${variant} ${isHolding ? 'is-holding' : ''} ${className}`.trim()}
      whileTap={{ scale: 0.97 }}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        startHold();
      }}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          stopHold();
        }
      }}
    >
      <span
        className="hold-confirm-fill"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />
      <span className="hold-confirm-inner">
        {isHolding ? (
          <svg width="20" height="20" viewBox="0 0 20 20" className="hold-confirm-ring" aria-hidden="true">
            <circle cx="10" cy="10" r={radius} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2.4" />
            <circle
              cx="10"
              cy="10"
              r={radius}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 10 10)"
            />
          </svg>
        ) : (
          icon ?? <InteractiveDeleteIcon size={16} />
        )}
        <span>{isHolding ? holdingLabel : label}</span>
      </span>
    </motion.button>
  );
}
