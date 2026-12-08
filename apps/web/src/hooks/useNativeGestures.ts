import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react';

export const GESTURE_HOLD_DELAY_MS = 420;
export const GESTURE_HOLD_CANCEL_PX = 8;
export const GESTURE_DIRECTION_LOCK_PX = 12;
export const GESTURE_HORIZONTAL_BIAS = 1.5;
export const GESTURE_FLICK_VELOCITY_PX_MS = 0.35;
export const GESTURE_FLICK_MIN_DISTANCE_PX = 24;

export interface GesturePoint {
  x: number;
  y: number;
}

export type GestureAxis = 'x' | 'y' | null;

/**
 * Pure directional-lock evaluator shared across touch/pointer handlers and unit tests.
 * Horizontal swipe only locks when |dx| > 12px and |dx| > |dy| * 1.5 so vertical scrolling stays smooth.
 */
export function evaluateDirectionalLock(
  dx: number,
  dy: number,
  currentAxis: GestureAxis,
): GestureAxis {
  if (currentAxis) return currentAxis;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absY > 8 && absY >= absX) {
    return 'y';
  }
  if (absX > GESTURE_DIRECTION_LOCK_PX && absX > absY * GESTURE_HORIZONTAL_BIAS) {
    return 'x';
  }
  return null;
}

/**
 * Returns true if finger moved beyond 8px threshold during hold detection,
 * automatically cancelling long-press while scrolling.
 */
export function shouldCancelHoldOnMove(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > GESTURE_HOLD_CANCEL_PX;
}

/**
 * Determines whether a horizontal release commits left, right, or cancels,
 * combining distance threshold and iOS flick velocity.
 */
export function resolveSwipeOutcome(
  dx: number,
  velocityPxMs: number,
  swipeThresholdPx: number,
): 'left' | 'right' | null {
  const isFlick =
    velocityPxMs >= GESTURE_FLICK_VELOCITY_PX_MS &&
    Math.abs(dx) >= GESTURE_FLICK_MIN_DISTANCE_PX;
  if (dx >= swipeThresholdPx || (isFlick && dx > 0)) {
    return 'right';
  }
  if (dx <= -swipeThresholdPx || (isFlick && dx < 0)) {
    return 'left';
  }
  return null;
}

export function triggerHaptic(durationMs = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore environments that restrict vibration
    }
  }
}

export interface UseNativeGesturesOptions {
  disabled?: boolean;
  /** Hold threshold in ms (default: 420ms) */
  holdDelayMs?: number;
  /** Horizontal threshold in px for swipe callbacks (default: 64px) */
  swipeThresholdPx?: number;
  /** Live drag callback when locked on horizontal axis */
  onSwipeMove?: (dx: number) => void;
  onSwipeLeft?: (dx: number) => void;
  onSwipeRight?: (dx: number) => void;
  onSwipeCancel?: () => void;
  /** Fired once when finger/pointer holds still for holdDelayMs */
  onHold?: () => void;
  /** Progressive auto-repeat callback fired after initial holdDelayMs while pressed */
  onHoldRepeat?: () => void;
}

export interface UseNativeGesturesReturn {
  isHolding: boolean;
  isPressed: boolean;
  gestureProps: {
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => void;
    onTouchMove: (e: ReactTouchEvent<HTMLElement>) => void;
    onTouchEnd: (e: ReactTouchEvent<HTMLElement>) => void;
    onTouchCancel: () => void;
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerCancel: () => void;
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => void;
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => void;
  };
  cancel: () => void;
}

/**
 * Unified Native Touch & Pointer Gesture Hook:
 * - Directional Lock: horizontal only activates if |dx| > 12px and |dx| > |dy| * 1.5
 * - Momentum Flick: recognizes fast iOS horizontal flicks (|vx| >= 0.35 px/ms)
 * - Multi-touch safe: locks to initial touch identifier / pointerId
 * - Hold / Long-Press: 420ms with automatic > 8px movement cancel
 * - Optional progressive auto-repeat for quantity +/- controls
 * - Haptic feedback via navigator.vibrate?.(12)
 */
export function useNativeGestures(options: UseNativeGesturesOptions): UseNativeGesturesReturn {
  const {
    disabled = false,
    holdDelayMs = GESTURE_HOLD_DELAY_MS,
    swipeThresholdPx = 64,
    onSwipeMove,
    onSwipeLeft,
    onSwipeRight,
    onSwipeCancel,
    onHold,
    onHoldRepeat,
  } = options;

  const [isPressed, setIsPressed] = useState(false);
  const [isHolding, setIsHolding] = useState(false);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const stateRef = useRef<{
    active: boolean;
    source: 'touch' | 'pointer' | null;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    instantVx: number;
    lastDx: number;
    lockedAxis: GestureAxis;
    holdTriggered: boolean;
    holdTimer: ReturnType<typeof setTimeout> | null;
    repeatTimer: ReturnType<typeof setTimeout> | null;
    clickSuppressTimer: ReturnType<typeof setTimeout> | null;
    clickSuppressHandler: ((e: MouseEvent) => void) | null;
    clickSuppressResetHandler: (() => void) | null;
    repeatCount: number;
    suppressNextClick: boolean;
  }>({
    active: false,
    source: null,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastTime: 0,
    instantVx: 0,
    lastDx: 0,
    lockedAxis: null,
    holdTriggered: false,
    holdTimer: null,
    repeatTimer: null,
    clickSuppressTimer: null,
    clickSuppressHandler: null,
    clickSuppressResetHandler: null,
    repeatCount: 0,
    suppressNextClick: false,
  });

  const disarmGlobalClickSuppression = useCallback(() => {
    const s = stateRef.current;
    if (s.clickSuppressTimer !== null) {
      clearTimeout(s.clickSuppressTimer);
      s.clickSuppressTimer = null;
    }
    if (typeof document !== 'undefined') {
      if (s.clickSuppressHandler) {
        document.removeEventListener('click', s.clickSuppressHandler, true);
        s.clickSuppressHandler = null;
      }
      if (s.clickSuppressResetHandler) {
        document.removeEventListener('touchstart', s.clickSuppressResetHandler, true);
        document.removeEventListener('pointerdown', s.clickSuppressResetHandler, true);
        s.clickSuppressResetHandler = null;
      }
    }
  }, []);

  const armGlobalClickSuppression = useCallback(() => {
    if (typeof document === 'undefined') return;
    disarmGlobalClickSuppression();
    const s = stateRef.current;
    const handler = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      s.suppressNextClick = false;
      disarmGlobalClickSuppression();
    };
    const resetOnNextPress = () => {
      if (!s.active) {
        s.suppressNextClick = false;
        disarmGlobalClickSuppression();
      }
    };
    s.clickSuppressHandler = handler;
    s.clickSuppressResetHandler = resetOnNextPress;
    document.addEventListener('click', handler, true);
    document.addEventListener('touchstart', resetOnNextPress, true);
    document.addEventListener('pointerdown', resetOnNextPress, true);
  }, [disarmGlobalClickSuppression]);

  const clearTimers = useCallback(() => {
    const s = stateRef.current;
    if (s.holdTimer !== null) {
      clearTimeout(s.holdTimer);
      s.holdTimer = null;
    }
    if (s.repeatTimer !== null) {
      clearTimeout(s.repeatTimer);
      s.repeatTimer = null;
    }
  }, []);

  const resetAll = useCallback(() => {
    clearTimers();
    disarmGlobalClickSuppression();
    const s = stateRef.current;
    const wasLockedX = s.lockedAxis === 'x';
    s.active = false;
    s.source = null;
    s.pointerId = null;
    s.lastDx = 0;
    s.instantVx = 0;
    s.lockedAxis = null;
    s.holdTriggered = false;
    s.repeatCount = 0;
    s.suppressNextClick = false;
    setIsPressed(false);
    setIsHolding(false);
    if (wasLockedX) {
      optionsRef.current.onSwipeCancel?.();
    }
  }, [clearTimers, disarmGlobalClickSuppression]);

  useEffect(() => {
    return () => {
      clearTimers();
      disarmGlobalClickSuppression();
    };
  }, [clearTimers, disarmGlobalClickSuppression]);

  const scheduleProgressiveRepeat = useCallback(() => {
    const s = stateRef.current;
    if (!s.active || !optionsRef.current.onHoldRepeat) return;
    const nextInterval = Math.max(65, 160 - s.repeatCount * 15);
    s.repeatTimer = setTimeout(() => {
      if (!stateRef.current.active) return;
      stateRef.current.repeatCount += 1;
      optionsRef.current.onHoldRepeat?.();
      scheduleProgressiveRepeat();
    }, nextInterval);
  }, []);

  const beginGesture = useCallback(
    (x: number, y: number, source: 'touch' | 'pointer', pointerId: number | null) => {
      if (disabled || stateRef.current.active) return;
      clearTimers();
      disarmGlobalClickSuppression();
      const now = performance.now();
      const s = stateRef.current;
      s.active = true;
      s.source = source;
      s.pointerId = pointerId;
      s.startX = x;
      s.startY = y;
      s.startTime = now;
      s.lastX = x;
      s.lastTime = now;
      s.instantVx = 0;
      s.lastDx = 0;
      s.lockedAxis = null;
      s.holdTriggered = false;
      s.repeatCount = 0;
      s.suppressNextClick = false;
      setIsPressed(true);
      setIsHolding(false);

      if (onHold || onHoldRepeat) {
        s.holdTimer = setTimeout(() => {
          if (!stateRef.current.active || stateRef.current.lockedAxis !== null) return;
          stateRef.current.holdTriggered = true;
          stateRef.current.suppressNextClick = true;
          armGlobalClickSuppression();
          setIsHolding(true);
          triggerHaptic(12);
          optionsRef.current.onHold?.();
          if (optionsRef.current.onHoldRepeat) {
            optionsRef.current.onHoldRepeat();
            scheduleProgressiveRepeat();
          }
        }, holdDelayMs);
      }
    },
    [armGlobalClickSuppression, clearTimers, disabled, disarmGlobalClickSuppression, holdDelayMs, onHold, onHoldRepeat, scheduleProgressiveRepeat],
  );

  const moveGesture = useCallback(
    (x: number, y: number) => {
      const s = stateRef.current;
      if (!s.active) return;

      const now = performance.now();
      const dt = now - s.lastTime;
      if (dt > 0) {
        const currentVx = Math.abs(x - s.lastX) / dt;
        // Exponential moving average filters jagged sample intervals cleanly
        s.instantVx = s.instantVx * 0.45 + currentVx * 0.55;
        s.lastX = x;
        s.lastTime = now;
      }

      const dx = x - s.startX;
      const dy = y - s.startY;

      if (shouldCancelHoldOnMove(dx, dy) && s.holdTimer !== null) {
        clearTimeout(s.holdTimer);
        s.holdTimer = null;
      }

      if (s.holdTriggered && !onHoldRepeat) {
        return;
      }

      const nextAxis = evaluateDirectionalLock(dx, dy, s.lockedAxis);
      if (nextAxis && !s.lockedAxis) {
        s.lockedAxis = nextAxis;
        if (nextAxis === 'y') {
          clearTimers();
          s.active = false;
          s.source = null;
          s.pointerId = null;
          setIsPressed(false);
          setIsHolding(false);
          return;
        }
      }

      if (s.lockedAxis === 'x') {
        s.lastDx = dx;
        onSwipeMove?.(dx);
      }
    },
    [clearTimers, onHoldRepeat, onSwipeMove],
  );

  const endGesture = useCallback(
    (suppressSwipe = false) => {
      const s = stateRef.current;
      if (!s.active) return;
      clearTimers();

      const dx = s.lastDx;
      const axis = s.lockedAxis;
      const held = s.holdTriggered;
      const totalElapsed = Math.max(1, performance.now() - s.startTime);
      const releaseVelocity = Math.max(s.instantVx, Math.abs(dx) / totalElapsed);

      s.active = false;
      s.source = null;
      s.pointerId = null;
      s.lastDx = 0;
      s.instantVx = 0;
      s.lockedAxis = null;
      s.holdTriggered = false;
      s.repeatCount = 0;
      setIsPressed(false);
      setIsHolding(false);

      if (held) {
        if (s.clickSuppressHandler) {
          s.clickSuppressTimer = setTimeout(() => {
            s.suppressNextClick = false;
            disarmGlobalClickSuppression();
          }, 450);
        }
        return;
      }

      if (!suppressSwipe && axis === 'x') {
        const outcome = resolveSwipeOutcome(dx, releaseVelocity, swipeThresholdPx);
        if (outcome === 'right' && onSwipeRight) {
          triggerHaptic(12);
          onSwipeRight(dx);
          return;
        }
        if (outcome === 'left' && onSwipeLeft) {
          triggerHaptic(12);
          onSwipeLeft(dx);
          return;
        }
      }

      if (axis === 'x') {
        onSwipeCancel?.();
      }
    },
    [clearTimers, disarmGlobalClickSuppression, onSwipeCancel, onSwipeLeft, onSwipeRight, swipeThresholdPx],
  );

  const onTouchStart = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const touch = e.touches[0];
      if (!touch) return;
      beginGesture(touch.clientX, touch.clientY, 'touch', touch.identifier);
    },
    [beginGesture],
  );

  const onTouchMove = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const s = stateRef.current;
      if (s.source !== 'touch') return;
      const touch = Array.from(e.touches).find((t) => t.identifier === s.pointerId) ?? e.touches[0];
      if (!touch) return;
      moveGesture(touch.clientX, touch.clientY);
    },
    [moveGesture],
  );

  const onTouchEnd = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const s = stateRef.current;
      if (s.source !== 'touch') return;
      if (s.pointerId !== null && Array.from(e.touches).some((t) => t.identifier === s.pointerId)) {
        return;
      }
      endGesture(false);
    },
    [endGesture],
  );

  const onTouchCancel = useCallback(() => {
    if (stateRef.current.source !== 'touch') return;
    endGesture(true);
  }, [endGesture]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      beginGesture(e.clientX, e.clientY, 'pointer', e.pointerId);
    },
    [beginGesture],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const s = stateRef.current;
      if (s.source !== 'pointer' || e.pointerType === 'touch') return;
      if (s.pointerId !== null && e.pointerId !== s.pointerId) return;
      moveGesture(e.clientX, e.clientY);
    },
    [moveGesture],
  );

  const onPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const s = stateRef.current;
      if (s.source !== 'pointer' || e.pointerType === 'touch') return;
      if (s.pointerId !== null && e.pointerId !== s.pointerId) return;
      endGesture(false);
    },
    [endGesture],
  );

  const onPointerCancel = useCallback(() => {
    if (stateRef.current.source !== 'pointer') return;
    endGesture(true);
  }, [endGesture]);

  const onContextMenu = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if ((onHold || onHoldRepeat) && (stateRef.current.holdTriggered || stateRef.current.suppressNextClick)) {
        e.preventDefault();
      }
    },
    [onHold, onHoldRepeat],
  );

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (stateRef.current.suppressNextClick) {
      stateRef.current.suppressNextClick = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return {
    isHolding,
    isPressed,
    gestureProps: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onContextMenu,
      onClickCapture,
    },
    cancel: resetAll,
  };
}
