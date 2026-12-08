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

const THUMB_SIZE = 44;
const TRACK_PADDING = 4;

/**
 * SwipeToConfirm (iOS Slide-to-Act Settlement Slider):
 * Drag the thumb to the right (>= 76% of track or brisk flick past 52%) or press
 * Enter/Space when focused to confirm and save the deposit cleanly.
 *
 * Performance: Measures track width once on mount/resize/drag-start — zero per-frame
 * clientWidth layout reads, purely composited `translate3d` and `opacity` during drag.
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
  const metricsRef = useRef<{ trackWidth: number; maxTravel: number }>({
    trackWidth: 300,
    maxTravel: 248,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const measureTrack = useCallback(() => {
    const width = trackRef.current?.clientWidth || 300;
    const maxTravel = Math.max(80, width - THUMB_SIZE - TRACK_PADDING * 2);
    metricsRef.current = { trackWidth: width, maxTravel };
    return metricsRef.current;
  }, []);

  const applyVisualProgress = useCallback((dragX: number) => {
    const { trackWidth, maxTravel } = metricsRef.current;
    const pct = Math.min(1, Math.max(0, dragX / maxTravel));
    // Slide fill layer using translate3d so pill radius never stretches horizontally
    const visibleTail = THUMB_SIZE + TRACK_PADDING * 2 + dragX;
    const fillOffsetPx = Math.min(0, visibleTail - trackWidth);

    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${dragX}px, 0, 0)`;
    }
    if (fillRef.current) {
      fillRef.current.style.transform = `translate3d(${fillOffsetPx}px, 0, 0)`;
    }
    if (labelRef.current) {
      labelRef.current.style.opacity = String(Math.max(0.14, 1 - pct * 1.25));
    }
  }, []);

  useEffect(() => {
    measureTrack();
    applyVisualProgress(0);

    const track = trackRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' && track
        ? new ResizeObserver(() => {
            measureTrack();
            if (!isDragging && !confirmed) {
              applyVisualProgress(0);
            }
          })
        : null;
    if (ro && track) ro.observe(track);

    return () => {
      ro?.disconnect();
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, [applyVisualProgress, confirmed, isDragging, measureTrack]);

  const bind = useDrag(
    ({ first, active, last, movement: [mx], velocity: [vx], direction: [dirX] }) => {
      if (disabled || isBusy || confirmed) return;

      if (first) {
        measureTrack();
        setIsDragging(true);
      }

      const { maxTravel } = metricsRef.current;
      // Micro rubber-band resistance only if pulled slightly left of start
      const clamped =
        mx < 0
          ? Math.max(-8, mx * 0.18)
          : Math.min(maxTravel, mx);

      if (active) {
        applyVisualProgress(clamped);
      }

      if (last) {
        setIsDragging(false);
        const projected = clamped + (dirX > 0 ? vx * 90 : 0);
        const passedDistance = clamped >= maxTravel * 0.76;
        const passedFlick = dirX > 0 && vx >= 0.4 && clamped >= maxTravel * 0.52 && projected >= maxTravel * 0.76;

        if (passedDistance || passedFlick) {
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
      {/* Progressive Sovereign Emerald Reveal Fill (GPU translate3d, undistorted pill radius) */}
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
