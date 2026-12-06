import { useRef, useState, type ReactNode } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Pencil } from 'lucide-react';
import { InteractiveDeleteIcon } from '../icons/SolarIcons';

export interface SwipeRowProps {
  children: ReactNode;
  onSwipeRight?: () => void;
  rightLabel?: string;
  onQuickEdit?: () => void;
  editLabel?: string;
  onQuickDelete?: () => void;
  deleteLabel?: string;
  /** Direct swipe-left triggers immediately with toast + Undo instead of opening an action tray */
  onDirectSwipeLeft?: () => void;
  leftHintLabel?: string;
  /** Fired on 420ms stationary press-and-hold (e.g., enter multi-select mode) */
  onHold?: () => void;
  disabled?: boolean;
}

/**
 * SwipeRow: Built on @use-gesture/react useDrag with strict directional axis lock
 * (|dx| > 10px & |dx| > |dy| * 1.5), touch-action: pan-y, 64px threshold,
 * haptic pulse on delete threshold, and 420ms long-press multi-select entry.
 */
export function SwipeRow({
  children,
  onSwipeRight,
  rightLabel = 'Sudah Dicek ✓',
  onQuickEdit,
  editLabel = 'Ubah',
  onQuickDelete,
  deleteLabel = 'Hapus',
  onDirectSwipeLeft,
  leftHintLabel = 'Hapus',
  onHold,
  disabled = false,
}: SwipeRowProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [actionsRevealed, setActionsRevealed] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const hasPulsedRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const axisLockedRef = useRef<'x' | 'y' | null>(null);

  const hasDrawerActions = Boolean(onQuickEdit || onQuickDelete);
  const drawerActionCount = (onQuickEdit ? 1 : 0) + (onQuickDelete ? 1 : 0);
  const revealedWidth = drawerActionCount * 68 + (drawerActionCount > 1 ? 6 : 0);
  const hasLeftSwipe = Boolean(onDirectSwipeLeft || hasDrawerActions);
  const hasRightAction = Boolean(onSwipeRight);
  const canDrag = !disabled && (hasLeftSwipe || hasRightAction);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const closeActions = () => {
    hasPulsedRef.current = false;
    setOffsetX(0);
    setActionsRevealed(false);
  };

  const bind = useDrag(
    ({ first, last, active, movement: [mx, my], cancel }) => {
      if (first) {
        axisLockedRef.current = null;
        setIsPressing(true);
        if (onHold && !disabled) {
          clearHoldTimer();
          holdTimerRef.current = setTimeout(() => {
            holdTimerRef.current = null;
            setIsPressing(false);
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(14);
            }
            onHold();
          }, 420);
        }
      }

      const absX = Math.abs(mx);
      const absY = Math.abs(my);

      if (absX > 8 || absY > 8) {
        clearHoldTimer();
      }

      if (!axisLockedRef.current && (absX > 10 || absY > 10)) {
        if (absX > absY * 1.5 && canDrag) {
          axisLockedRef.current = 'x';
        } else {
          axisLockedRef.current = 'y';
          cancel();
        }
      }

      if (axisLockedRef.current === 'x' && active) {
        const base = actionsRevealed && !onDirectSwipeLeft ? -revealedWidth : 0;
        const raw = base + mx;
        const minX = hasLeftSwipe ? -(Math.max(revealedWidth, 96) + 16) : 0;
        const maxX = hasRightAction || actionsRevealed ? 104 : 0;
        const clamped = Math.max(minX, Math.min(maxX, raw));

        if (clamped <= -64 && !hasPulsedRef.current) {
          hasPulsedRef.current = true;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
          }
        } else if (clamped > -48) {
          hasPulsedRef.current = false;
        }
        setOffsetX(clamped);
      }

      if (last) {
        clearHoldTimer();
        setIsPressing(false);

        if (axisLockedRef.current === 'x') {
          const base = actionsRevealed && !onDirectSwipeLeft ? -revealedWidth : 0;
          const totalX = base + mx;
          if (totalX >= 64) {
            if (actionsRevealed) {
              closeActions();
            } else if (onSwipeRight) {
              onSwipeRight();
              closeActions();
            } else {
              closeActions();
            }
          } else if (totalX <= -64 && hasLeftSwipe) {
            hasPulsedRef.current = false;
            if (onDirectSwipeLeft) {
              closeActions();
              onDirectSwipeLeft();
            } else if (hasDrawerActions) {
              setOffsetX(-revealedWidth);
              setActionsRevealed(true);
            } else {
              closeActions();
            }
          } else {
            hasPulsedRef.current = false;
            setOffsetX(actionsRevealed ? -revealedWidth : 0);
          }
        }
        axisLockedRef.current = null;
      }
    },
    {
      enabled: !disabled && (canDrag || Boolean(onHold)),
      pointer: { touch: true },
      filterTaps: true,
      threshold: 6,
    }
  );

  return (
    <div className="swipe-card-shell">
      {hasRightAction && offsetX > 6 && (
        <div className="swipe-bg-right" aria-hidden="true">
          <Check size={16} strokeWidth={2.8} />
          <span>{rightLabel}</span>
        </div>
      )}

      {onDirectSwipeLeft && offsetX < -6 && (
        <div className="swipe-bg-left" aria-hidden="true">
          <div className="swipe-action-btn delete">
            <InteractiveDeleteIcon size={17} active={offsetX <= -36} />
            <span>{leftHintLabel}</span>
          </div>
        </div>
      )}

      {!onDirectSwipeLeft && hasDrawerActions && (offsetX < -6 || actionsRevealed) && (
        <div className="swipe-bg-left">
          {onQuickEdit && (
            <button
              type="button"
              className="swipe-action-btn edit"
              onClick={() => {
                closeActions();
                onQuickEdit();
              }}
              aria-label={`${editLabel} cepat`}
            >
              <Pencil size={15} />
              <span>{editLabel}</span>
            </button>
          )}
          {onQuickDelete && (
            <button
              type="button"
              className="swipe-action-btn delete"
              onClick={() => {
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                  navigator.vibrate(12);
                }
                closeActions();
                onQuickDelete();
              }}
              aria-label={deleteLabel}
            >
              <InteractiveDeleteIcon size={17} active={offsetX <= -36 || actionsRevealed} />
              <span>{deleteLabel}</span>
            </button>
          )}
        </div>
      )}

      <div
        {...bind()}
        className={`swipe-foreground ${isPressing && offsetX === 0 ? 'is-pressing' : ''}`}
        style={{
          touchAction: 'pan-y',
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
