import { useRef, useState, type ReactNode } from 'react';
import { Check, Pencil } from 'lucide-react';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { InteractiveDeleteIcon } from './DuotoneIcons';

export interface SwipeableItemCardProps {
  children: ReactNode;
  onSwipeRight?: () => void;
  rightLabel?: string;
  onQuickEdit?: () => void;
  editLabel?: string;
  onQuickDelete?: () => void;
  deleteLabel?: string;
  /** Optional direct swipe-left action (e.g., instant remove with Undo toast) instead of revealing action tray */
  onDirectSwipeLeft?: () => void;
  leftHintLabel?: string;
  /** Fired on 420ms stationary long-press (e.g., enter multi-select mode) */
  onHold?: () => void;
  disabled?: boolean;
}

/**
 * Mobile touch/pointer swipe & hold wrapper powered by useNativeGestures.
 * Directional Lock (|dx| > 12px & |dx| > |dy| * 1.5), >64px swipe threshold,
 * 420ms hold detection with 8px scroll-cancel, and zero role="button" collisions.
 */
export function SwipeableItemCard({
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
}: SwipeableItemCardProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [actionsRevealed, setActionsRevealed] = useState(false);
  const hasPulsedRef = useRef(false);

  const hasDrawerActions = Boolean(onQuickEdit || onQuickDelete);
  const drawerActionCount = (onQuickEdit ? 1 : 0) + (onQuickDelete ? 1 : 0);
  const revealedWidth = drawerActionCount * 68 + (drawerActionCount > 1 ? 6 : 0);
  const hasLeftSwipe = Boolean(onDirectSwipeLeft || hasDrawerActions);
  const hasRightAction = Boolean(onSwipeRight);

  const { isPressed, gestureProps } = useNativeGestures({
    disabled: disabled || (!hasLeftSwipe && !hasRightAction && !onHold),
    swipeThresholdPx: 64,
    onSwipeMove: (dx) => {
      if (!hasLeftSwipe && !hasRightAction) return;
      const base = actionsRevealed && !onDirectSwipeLeft ? -revealedWidth : 0;
      const raw = base + dx;
      const minX = hasLeftSwipe ? -(Math.max(revealedWidth, 96) + 16) : 0;
      const maxX = hasRightAction || actionsRevealed ? 104 : 0;
      const next = Math.max(minX, Math.min(maxX, raw));
      if (next <= -64 && !hasPulsedRef.current) {
        hasPulsedRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(12);
        }
      } else if (next > -48) {
        hasPulsedRef.current = false;
      }
      setOffsetX(next);
    },
    onSwipeRight: () => {
      hasPulsedRef.current = false;
      if (actionsRevealed) {
        setOffsetX(0);
        setActionsRevealed(false);
        return;
      }
      if (onSwipeRight) {
        onSwipeRight();
      }
      setOffsetX(0);
      setActionsRevealed(false);
    },
    onSwipeLeft: () => {
      hasPulsedRef.current = false;
      if (onDirectSwipeLeft) {
        setOffsetX(0);
        setActionsRevealed(false);
        onDirectSwipeLeft();
        return;
      }
      if (hasDrawerActions) {
        setOffsetX(-revealedWidth);
        setActionsRevealed(true);
      } else {
        setOffsetX(0);
      }
    },
    onSwipeCancel: () => {
      hasPulsedRef.current = false;
      setOffsetX(actionsRevealed ? -revealedWidth : 0);
    },
    onHold,
  });

  const closeActions = () => {
    hasPulsedRef.current = false;
    setOffsetX(0);
    setActionsRevealed(false);
  };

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
        className={`swipe-foreground ${isPressed && offsetX === 0 ? 'is-pressing' : ''}`}
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
        }}
        {...gestureProps}
      >
        {children}
      </div>
    </div>
  );
}
