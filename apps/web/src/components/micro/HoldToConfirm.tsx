import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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

const RING_RADIUS = 8;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SLIP_CANCEL_THRESHOLD_PX = 14;

/**
 * HoldToConfirm (600ms press-and-hold with radial SVG progress ring):
 * Zero React re-renders during hold — progress bar (`scaleX`) and SVG ring
 * (`stroke-dashoffset`) are driven directly via DOM refs at 60/120fps, with
 * asymmetric iOS retract easing when released early.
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
  const [isHolding, setIsHolding] = useState(false);
  const fillRef = useRef<HTMLSpanElement | null>(null);
  const circleRef = useRef<SVGCircleElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const isHoldingRef = useRef(false);

  const setVisualProgress = useCallback((pct: number) => {
    const clamped = Math.max(0, Math.min(1, pct));
    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${clamped})`;
    }
    if (circleRef.current) {
      circleRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - clamped));
    }
  }, []);

  const stopHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pointerStartRef.current = null;
    if (isHoldingRef.current) {
      isHoldingRef.current = false;
      setIsHolding(false);
    }
    setVisualProgress(0);
  }, [setVisualProgress]);

  useEffect(() => stopHold, [stopHold]);

  const startHold = useCallback(() => {
    if (disabled || isHoldingRef.current) return;
    isHoldingRef.current = true;
    setIsHolding(true);
    setVisualProgress(0);
    startTimeRef.current = performance.now();

    const step = (now: number) => {
      if (!isHoldingRef.current) return;
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(1, elapsed / holdDurationMs);
      setVisualProgress(pct);
      if (pct >= 1) {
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
  }, [disabled, holdDurationMs, onConfirm, setVisualProgress, stopHold]);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel || `${label} (tekan dan tahan 0,6 detik)`}
      className={`hold-confirm-btn ${variant} ${isHolding ? 'is-holding' : ''} ${className}`.trim()}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        pointerStartRef.current = { x: e.clientX, y: e.clientY };
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic events that lack active pointerId
        }
        startHold();
      }}
      onPointerMove={(e) => {
        if (!isHoldingRef.current || !pointerStartRef.current) return;
        const dist = Math.hypot(
          e.clientX - pointerStartRef.current.x,
          e.clientY - pointerStartRef.current.y,
        );
        if (dist > SLIP_CANCEL_THRESHOLD_PX) {
          stopHold();
        }
      }}
      onPointerUp={(e) => {
        try {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        stopHold();
      }}
      onPointerCancel={stopHold}
      onContextMenu={(e) => {
        if (isHoldingRef.current) e.preventDefault();
      }}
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
      onBlur={stopHold}
    >
      <span
        ref={fillRef}
        className="hold-confirm-fill"
        style={{ transform: 'scaleX(0)' }}
        aria-hidden="true"
      />
      <span className="hold-confirm-inner">
        <span className="hold-confirm-icon-slot" aria-hidden="true">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            className={`hold-confirm-ring ${isHolding ? 'is-visible' : ''}`}
          >
            <circle cx="10" cy="10" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2.4" />
            <circle
              ref={circleRef}
              cx="10"
              cy="10"
              r={RING_RADIUS}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE}
              transform="rotate(-90 10 10)"
            />
          </svg>
          <span className={`hold-confirm-idle-icon ${isHolding ? 'is-hidden' : ''}`}>
            {icon ?? <InteractiveDeleteIcon size={16} />}
          </span>
        </span>
        <span>{isHolding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}
