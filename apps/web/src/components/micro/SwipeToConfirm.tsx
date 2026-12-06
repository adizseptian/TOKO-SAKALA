import { useRef, useState } from 'react';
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
  const [dragX, setDragX] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  const THUMB_SIZE = 44;
  const PADDING = 4;

  const getMaxTravel = () => {
    const width = trackRef.current?.clientWidth ?? 300;
    return Math.max(80, width - THUMB_SIZE - PADDING * 2);
  };

  const bind = useDrag(
    ({ active, last, movement: [mx] }) => {
      if (disabled || isBusy || confirmed) return;
      const maxTravel = getMaxTravel();
      const clamped = Math.max(0, Math.min(maxTravel, mx));

      if (active) {
        setDragX(clamped);
      }

      if (last) {
        if (clamped >= maxTravel * 0.76) {
          setDragX(maxTravel);
          setConfirmed(true);
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(16);
          }
          onConfirm();
          setTimeout(() => {
            setConfirmed(false);
            setDragX(0);
          }, 650);
        } else {
          setDragX(0);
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

  const maxTravel = trackRef.current ? getMaxTravel() : 220;
  const pct = maxTravel > 0 ? Math.min(1, dragX / maxTravel) : 0;

  return (
    <div
      ref={trackRef}
      className={`swipe-to-confirm-track btn-save-deposit ${disabled ? 'is-disabled' : ''} ${isBusy ? 'is-busy' : ''} ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      {/* Progressive Sovereign Emerald Reveal Fill */}
      <div
        className="swipe-to-confirm-fill"
        style={{ width: `${Math.max(48, dragX + THUMB_SIZE + PADDING)}px` }}
        aria-hidden="true"
      />

      {/* Centered Instruction Label */}
      <span
        className="swipe-to-confirm-label"
        style={{ opacity: Math.max(0.2, 1 - pct * 1.1) }}
      >
        <InteractiveSaveIcon size={17} active={isBusy || confirmed} />
        <span>{isBusy ? busyLabel : confirmed ? 'Terkonfirmasi!' : label}</span>
      </span>

      {/* Interactive Thumb (Drag or Keyboard Enter/Space) */}
      <button
        type="button"
        disabled={disabled || isBusy}
        aria-label={isBusy ? busyLabel : label}
        className={`swipe-to-confirm-thumb ${confirmed ? 'is-confirmed' : ''}`}
        style={{
          touchAction: 'none',
          transform: `translate3d(${dragX}px, 0, 0)`,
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
