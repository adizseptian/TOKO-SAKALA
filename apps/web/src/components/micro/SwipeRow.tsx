import { SolarPen2Linear } from '../icons/SolarFocusIcons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check } from 'lucide-react';
import { AnimatedTrash } from '../ui/animated-icons';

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

const FLICK_VELOCITY_THRESHOLD = 0.35;
const FLICK_MIN_TRAVEL_PX = 24;
const ACTION_COMMIT_DISTANCE_PX = 64;
const HOLD_DELAY_MS = 420;
const HOLD_MOVE_CANCEL_PX = 8;

/**
 * Asymptotic iOS rubber-band damping beyond natural track bounds.
 */
function applyRubberBand(value: number, min: number, max: number, span = 120): number {
  if (value > max) {
    const over = value - max;
    return max + (over * 0.42 * span) / (span + over * 0.42);
  }
  if (value < min) {
    const over = min - value;
    return min - (over * 0.42 * span) / (span + over * 0.42);
  }
  return value;
}

/**
 * SwipeRow: iOS UISwipeActionsConfiguration-grade row gesture built on @use-gesture/react.
 * - Stationary 420ms hold initiated on pointerDownCapture (works with 0px movement)
 * - Zero deadzone jump on horizontal axis lock (subtracts lock origin cleanly)
 * - Velocity-aware flick commit/reveal (vx >= 0.35 px/ms)
 * - Asymptotic rubber-band boundary resistance
 * - Single-tap dismissal of revealed action tray + scoped ghost-click suppression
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
  const fgRef = useRef<HTMLDivElement | null>(null);
  const bgRightRef = useRef<HTMLDivElement | null>(null);
  const bgLeftRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef(0);
  const [revealDirection, setRevealDirection] = useState<'none' | 'right' | 'left'>('none');
  const [actionsRevealed, setActionsRevealed] = useState(false);
  const [trashArmed, setTrashArmed] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSettling, setIsSettling] = useState(false);

  const hasPulsedRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressNextClickRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const lockOffsetRef = useRef(0);
  const axisLockedRef = useRef<'x' | 'y' | null>(null);

  const hasDrawerActions = Boolean(onQuickEdit || onQuickDelete);
  const drawerActionCount = (onQuickEdit ? 1 : 0) + (onQuickDelete ? 1 : 0);
  const revealedWidth = drawerActionCount * 68 + (drawerActionCount > 1 ? 6 : 0) + 10;
  const hasLeftSwipe = Boolean(onDirectSwipeLeft || hasDrawerActions);
  const hasRightAction = Boolean(onSwipeRight);
  const canDrag = !disabled && (hasLeftSwipe || hasRightAction);

  const clearTimers = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (pressDelayTimerRef.current) {
      clearTimeout(pressDelayTimerRef.current);
      pressDelayTimerRef.current = null;
    }
  }, []);

  const armScopedClickSuppression = useCallback(() => {
    suppressNextClickRef.current = true;
    if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => {
      suppressNextClickRef.current = false;
      suppressTimerRef.current = null;
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
    };
  }, [clearTimers]);

  const syncBackgroundFeedback = useCallback((x: number) => {
    if (bgRightRef.current && x > 0) {
      const ratio = Math.min(1, x / ACTION_COMMIT_DISTANCE_PX);
      bgRightRef.current.style.opacity = String(0.35 + ratio * 0.65);
    }
    if (bgLeftRef.current && x < 0) {
      const targetSpan = onDirectSwipeLeft ? ACTION_COMMIT_DISTANCE_PX : Math.max(revealedWidth, 64);
      const ratio = Math.min(1, Math.abs(x) / targetSpan);
      bgLeftRef.current.style.opacity = String(0.35 + ratio * 0.65);
    }
  }, [onDirectSwipeLeft, revealedWidth]);

  const applyTransform = useCallback((x: number, settling: boolean) => {
    offsetRef.current = x;
    const el = fgRef.current;
    if (el) {
      el.style.transform = `translate3d(${x}px, 0, 0)`;
    }
    syncBackgroundFeedback(x);

    if (settling) {
      setIsSettling(true);
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      settleTimerRef.current = setTimeout(() => {
        setIsSettling(false);
        if (offsetRef.current === 0 && fgRef.current) {
          fgRef.current.style.transform = '';
        }
      }, 340);
    }
  }, [syncBackgroundFeedback]);

  const syncRevealState = useCallback((x: number, keepOpen: boolean) => {
    const nextDir: 'none' | 'right' | 'left' =
      x > 4 ? 'right' : x < -4 || keepOpen ? 'left' : 'none';
    setRevealDirection((prev) => (prev === nextDir ? prev : nextDir));
    const nextArmed = x <= -36 || keepOpen;
    setTrashArmed((prev) => (prev === nextArmed ? prev : nextArmed));
  }, []);

  const closeActions = useCallback(() => {
    hasPulsedRef.current = false;
    setIsDragging(false);
    setActionsRevealed(false);
    syncRevealState(0, false);
    applyTransform(0, true);
  }, [applyTransform, syncRevealState]);

  const startHoldWatch = useCallback((clientX: number, clientY: number) => {
    if (disabled) return;
    clearTimers();
    pointerDownPosRef.current = { x: clientX, y: clientY };

    if (!onHold || actionsRevealed) return;
    pressDelayTimerRef.current = setTimeout(() => {
      pressDelayTimerRef.current = null;
      if (axisLockedRef.current === null && pointerDownPosRef.current) {
        setIsPressing(true);
      }
    }, 70);

    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      pressDelayTimerRef.current = null;
      setIsPressing(false);
      armScopedClickSuppression();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
      onHold();
    }, HOLD_DELAY_MS);
  }, [actionsRevealed, armScopedClickSuppression, clearTimers, disabled, onHold]);

  const cancelHoldWatch = useCallback(() => {
    clearTimers();
    pointerDownPosRef.current = null;
    setIsPressing(false);
  }, [clearTimers]);

  const bind = useDrag(
    ({ first, last, active, movement: [mx, my], velocity: [vx], direction: [dirX], cancel }) => {
      if (first) {
        axisLockedRef.current = null;
        lockOffsetRef.current = 0;
      }

      const absX = Math.abs(mx);
      const absY = Math.abs(my);

      if (absX > HOLD_MOVE_CANCEL_PX || absY > HOLD_MOVE_CANCEL_PX) {
        clearTimers();
        setIsPressing(false);
      }

      if (!axisLockedRef.current && (absX > 10 || absY > 10)) {
        if (absX > absY * 1.4 && canDrag) {
          axisLockedRef.current = 'x';
          // Subtract threshold crossing so drag begins smoothly from 0px without jump
          lockOffsetRef.current = mx;
          setIsPressing(false);
          setIsDragging(true);
          setIsSettling(false);
        } else {
          axisLockedRef.current = 'y';
          setIsPressing(false);
          cancel();
        }
      }

      if (axisLockedRef.current === 'x' && active) {
        const effectiveMx = mx - lockOffsetRef.current;
        const base = actionsRevealed && !onDirectSwipeLeft ? -revealedWidth : 0;
        const raw = base + effectiveMx;

        const softMin = hasLeftSwipe ? -(Math.max(revealedWidth, 92) + 8) : 0;
        const softMax = hasRightAction || actionsRevealed ? 92 : 0;
        const damped = applyRubberBand(raw, softMin, softMax, 96);

        if (damped <= -ACTION_COMMIT_DISTANCE_PX && !hasPulsedRef.current && hasLeftSwipe) {
          hasPulsedRef.current = true;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
          }
        } else if (damped >= ACTION_COMMIT_DISTANCE_PX && !hasPulsedRef.current && hasRightAction) {
          hasPulsedRef.current = true;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(10);
          }
        } else if (damped > -48 && damped < 48) {
          hasPulsedRef.current = false;
        }

        applyTransform(damped, false);
        syncRevealState(damped, actionsRevealed && !onDirectSwipeLeft);
      }

      if (last) {
        clearTimers();
        setIsPressing(false);
        setIsDragging(false);

        if (axisLockedRef.current === 'x') {
          armScopedClickSuppression();
          const effectiveMx = mx - lockOffsetRef.current;
          const base = actionsRevealed && !onDirectSwipeLeft ? -revealedWidth : 0;
          const totalX = base + effectiveMx;
          const isFastRightFlick = dirX > 0 && vx >= FLICK_VELOCITY_THRESHOLD && effectiveMx >= FLICK_MIN_TRAVEL_PX;
          const isFastLeftFlick = dirX < 0 && vx >= FLICK_VELOCITY_THRESHOLD && effectiveMx <= -FLICK_MIN_TRAVEL_PX;

          if (totalX >= ACTION_COMMIT_DISTANCE_PX || (isFastRightFlick && totalX > 16)) {
            if (actionsRevealed) {
              closeActions();
            } else if (onSwipeRight) {
              onSwipeRight();
              closeActions();
            } else {
              closeActions();
            }
          } else if ((totalX <= -ACTION_COMMIT_DISTANCE_PX || isFastLeftFlick) && hasLeftSwipe) {
            hasPulsedRef.current = false;
            if (onDirectSwipeLeft) {
              closeActions();
              onDirectSwipeLeft();
            } else if (hasDrawerActions) {
              setActionsRevealed(true);
              syncRevealState(-revealedWidth, true);
              applyTransform(-revealedWidth, true);
            } else {
              closeActions();
            }
          } else {
            hasPulsedRef.current = false;
            const target = actionsRevealed && totalX < -revealedWidth * 0.45 ? -revealedWidth : 0;
            if (target === 0) setActionsRevealed(false);
            syncRevealState(target, target !== 0);
            applyTransform(target, true);
          }
        }
        axisLockedRef.current = null;
      }
    },
    {
      enabled: !disabled && (canDrag || Boolean(onHold)),
      pointer: { touch: true },
      filterTaps: true,
      threshold: 4,
    }
  );

  const showRightBg = hasRightAction && revealDirection === 'right';
  const showDirectLeftBg = Boolean(onDirectSwipeLeft) && revealDirection === 'left';
  const showDrawerLeftBg = !onDirectSwipeLeft && hasDrawerActions && (revealDirection === 'left' || actionsRevealed);

  return (
    <div className="swipe-card-shell">
      {showRightBg && (
        <div ref={bgRightRef} className="swipe-bg-right" aria-hidden="true">
          <Check size={16} strokeWidth={2.8} />
          <span>{rightLabel}</span>
        </div>
      )}

      {showDirectLeftBg && (
        <div ref={bgLeftRef} className="swipe-bg-left" aria-hidden="true">
          <div className="swipe-action-btn delete">
            <AnimatedTrash size={17} isOpen={trashArmed} />
            <span>{leftHintLabel}</span>
          </div>
        </div>
      )}

      {showDrawerLeftBg && (
        <div ref={bgLeftRef} className="swipe-bg-left">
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
              <SolarPen2Linear size={16} />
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
              <AnimatedTrash size={17} isOpen={trashArmed || actionsRevealed} />
              <span>{deleteLabel}</span>
            </button>
          )}
        </div>
      )}

      <div
        ref={fgRef}
        {...bind()}
        onPointerDownCapture={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          // Clear stale ghost-click suppression as soon as a fresh touch/click starts
          if (suppressTimerRef.current) {
            clearTimeout(suppressTimerRef.current);
            suppressTimerRef.current = null;
          }
          suppressNextClickRef.current = false;
          startHoldWatch(e.clientX, e.clientY);
        }}
        onPointerMoveCapture={(e) => {
          if (!pointerDownPosRef.current) return;
          const dist = Math.hypot(
            e.clientX - pointerDownPosRef.current.x,
            e.clientY - pointerDownPosRef.current.y,
          );
          if (dist > HOLD_MOVE_CANCEL_PX) {
            cancelHoldWatch();
          }
        }}
        onPointerUpCapture={cancelHoldWatch}
        onPointerCancelCapture={cancelHoldWatch}
        onTransitionEnd={(e) => {
          if (e.target !== fgRef.current) return;
          if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
          setIsSettling(false);
          if (offsetRef.current === 0 && fgRef.current) {
            fgRef.current.style.transform = '';
          }
        }}
        onClickCapture={(e) => {
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (actionsRevealed) {
            e.preventDefault();
            e.stopPropagation();
            closeActions();
          }
        }}
        onContextMenu={(e) => {
          if (onHold && (isPressing || suppressNextClickRef.current)) {
            e.preventDefault();
          }
        }}
        className={`swipe-foreground ${isDragging ? 'is-dragging' : ''} ${isSettling ? 'is-settling' : ''} ${
          isPressing && !isDragging && offsetRef.current === 0 ? 'is-pressing' : ''
        }`.trim()}
        style={{
          touchAction: 'pan-y',
        }}
      >
        {children}
      </div>
    </div>
  );
}
