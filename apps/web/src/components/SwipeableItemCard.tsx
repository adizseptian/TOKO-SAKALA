import { useRef, useState, type ReactNode } from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';

export interface SwipeableItemCardProps {
  children: ReactNode;
  onSwipeRight?: () => void;
  rightLabel?: string;
  onQuickEdit?: () => void;
  onQuickDelete?: () => void;
  deleteLabel?: string;
  disabled?: boolean;
}

/**
 * Mobile touch/pointer swipe wrapper with clean left/right actions and vertical-scroll lock.
 * Never adds role="button" to containers so keyboard users use inner native controls cleanly.
 */
export function SwipeableItemCard({
  children,
  onSwipeRight,
  rightLabel = 'Sudah Dicek ✓',
  onQuickEdit,
  onQuickDelete,
  deleteLabel = 'Hapus',
  disabled = false,
}: SwipeableItemCardProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [actionsRevealed, setActionsRevealed] = useState(false);
  const startRef = useRef<{ x: number; y: number; active: boolean; lockedAxis: 'x' | 'y' | null }>({
    x: 0,
    y: 0,
    active: false,
    lockedAxis: null,
  });

  const hasLeftActions = Boolean(onQuickEdit || onQuickDelete);
  const hasRightAction = Boolean(onSwipeRight);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || (!hasLeftActions && !hasRightAction)) return;
    const touch = e.touches[0];
    if (!touch) return;
    startRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      active: true,
      lockedAxis: null,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!startRef.current.active) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dx = touch.clientX - startRef.current.x;
    const dy = touch.clientY - startRef.current.y;

    if (!startRef.current.lockedAxis) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        startRef.current.lockedAxis = 'y';
        startRef.current.active = false;
        return;
      }
      if (Math.abs(dx) > 14) {
        startRef.current.lockedAxis = 'x';
      } else {
        return;
      }
    }

    if (startRef.current.lockedAxis === 'x') {
      const base = actionsRevealed ? -116 : 0;
      const raw = base + dx;
      const minX = hasLeftActions ? -132 : 0;
      const maxX = hasRightAction ? 96 : 0;
      setOffsetX(Math.max(minX, Math.min(maxX, raw)));
    }
  };

  const handleTouchEnd = () => {
    if (!startRef.current.active) {
      if (offsetX !== 0 && !actionsRevealed) setOffsetX(0);
      return;
    }
    startRef.current.active = false;

    if (offsetX >= 62 && onSwipeRight) {
      onSwipeRight();
      setOffsetX(0);
      setActionsRevealed(false);
      return;
    }

    if (offsetX <= -54 && hasLeftActions) {
      setOffsetX(-116);
      setActionsRevealed(true);
      return;
    }

    setOffsetX(0);
    setActionsRevealed(false);
  };

  const closeActions = () => {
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

      {hasLeftActions && (offsetX < -6 || actionsRevealed) && (
        <div className="swipe-bg-left">
          {onQuickEdit && (
            <button
              type="button"
              className="swipe-action-btn edit"
              onClick={() => {
                closeActions();
                onQuickEdit();
              }}
              aria-label="Ubah cepat"
            >
              <Pencil size={15} />
              <span>Ubah</span>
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
              <Trash2 size={15} />
              <span>{deleteLabel}</span>
            </button>
          )}
        </div>
      )}

      <div
        className="swipe-foreground"
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
}
