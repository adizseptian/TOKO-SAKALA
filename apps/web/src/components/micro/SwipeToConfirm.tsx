import { useCallback, useEffect, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { ArrowRight, Check } from 'lucide-react';
import { InteractiveSaveIcon } from '../icons/SolarIcons';

export interface SwipeToConfirmProps {
  label?: string;
  busyLabel?: string;
  isBusy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  className?: string;
}

/**
 * SwipeToConfirm (GoPay / Bank Jago Settlement Slider):
 * Drag the thumb to the right (>= 76% of track) or press Enter/Space when focused
 * to confirm and save the deposit without accidental taps.
 *
 * Performance: Animates `scaleX` on the fill bar and `translate3d` on the thumb
 * directly via refs so dragging stays strictly on the GPU compositor at 60fps+.
 */
export function SwipeToConfirm({
  label = 'Geser untuk Simpan Setoran',
  busyLabel = 'Menyimpan Setoran...',
  isBusy = false,
  disabled = false,
  onConfirm,
  className = '',
}: SwipeToConfirmProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLButtonElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const THUMB_SIZE = 44;
  const PADDING = 4;

  const getTrackWidth = () => trackRef.current?.clientWidth ?? 300;

  const getMaxTravel = () => {
    const width = getTrackWidth();
    return Math.max(80, width - THUMB_SIZE - PADDING * 2);
  };

  const applyVisualProgress = useCallback((dragX: number) => {
    const trackWidth = Math.max(1, getTrackWidth());
    const maxTravel = Math.max(80, trackWidth - THUMB_SIZE - PADDING * 2);
    const pct = Math.min(1, Math.max(0, dragX / maxTravel));
    const fillScale = Math.min(1, Math.max((THUMB_SIZE + PADDING) / trackWidth, (dragX + THUMB_SIZE + PADDING) / trackWidth));

    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${dragX}px, 0, 0)`;
    }
    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${fillScale})`;
    }
    if (labelRef.current) {
      labelRef.current.style.opacity = String(Math.max(0.2, 1 - pct * 1.1));
    }
  }, []);

  useEffect(() => {
    applyVisualProgress(0);
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, [applyVisualProgress]);

  const bind = useDrag(
    ({ first, active, last, movement: [mx] }) => {
      if (disabled || isBusy || confirmed) return;
      const maxTravel = getMaxTravel();
      const clamped = Math.max(0, Math.min(maxTravel, mx));

      if (first) {
        setIsDragging(true);
      }

      if (active) {
        applyVisualProgress(clamped);
      }

      if (last) {
        setIsDragging(false);
        if (clamped >= maxTravel * 0.76) {
          applyVisualProgress(maxTravel);
          setConfirmed(true);
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(16);
          }
          onConfirm();
          resetTimerRef.current = setTimeout(() => {
            setConfirmed(false);
            applyVisualProgress(0);
          }, 650);
        } else {
          applyVisualProgress(0);
        }
      }
    },
    {
      enabled: !disabled && !isBusy && !confirmed,
      axis: 'x',
      pointer: { touch: true },
      filterTaps: true,
    }
  );

  return (
    <div
      ref={trackRef}
      className={`swipe-to-confirm-track btn-save-deposit ${disabled ? 'is-disabled' : ''} ${isBusy ? 'is-busy' : ''} ${isDragging ? 'is-dragging' : ''} ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      {/* Progressive Sovereign Emerald Reveal Fill (GPU scaleX) */}
      <div
        ref={fillRef}
        className="swipe-to-confirm-fill"
        aria-hidden="true"
      />

      {/* Centered Instruction Label */}
      <span ref={labelRef} className="swipe-to-confirm-label">
        <InteractiveSaveIcon size={17} active={isBusy || confirmed} />
        <span>{isBusy ? busyLabel : confirmed ? 'Terkonfirmasi!' : label}</span>
      </span>

      {/* Interactive Thumb (Drag or Keyboard Enter/Space) */}
      <button
        ref={thumbRef}
        type="button"
        disabled={disabled || isBusy}
        aria-label={isBusy ? busyLabel : label}
        className={`swipe-to-confirm-thumb ${confirmed ? 'is-confirmed' : ''}`}
        style={{
          touchAction: 'none',
        }}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !isBusy) {
            e.preventDefault();
            onConfirm();
          }
        }}
        {...bind()}
      >
        {confirmed ? (
          <Check size={18} strokeWidth={2.8} />
        ) : (
          <ArrowRight size={18} strokeWidth={2.5} />
        )}
      </button>
    </div>
  );
}
