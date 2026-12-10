import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { triggerHaptic } from '@/hooks/useNativeGestures';

export const PULL_REFRESH_TRIGGER_PX = 64;
export const PULL_REFRESH_HOLD_PX = 54;
export const PULL_REFRESH_MAX_PX = 104;
export const PULL_AXIS_LOCK_PX = 8;
export const PULL_VERTICAL_BIAS = 1.35;

export type PullRefreshPhase = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done';
export type PullAxis = 'x' | 'y' | null;

/**
 * Smooth exponential rubber-band resistance for downward pull gesture.
 * Pure function exported for deterministic unit testing.
 */
export function applyPullResistance(
  dy: number,
  maxPull: number = PULL_REFRESH_MAX_PX,
): number {
  if (!Number.isFinite(dy) || dy <= 0) return 0;
  const effectiveMax = Math.max(1, maxPull);
  return Math.round(effectiveMax * (1 - Math.exp(-dy / 165)) * 10) / 10;
}

/**
 * Evaluates directional intent from initial touch movement.
 * Only locks to vertical pull ('y') when moving downward past threshold and clearly steeper than horizontal swipe.
 */
export function evaluatePullAxis(
  dx: number,
  dy: number,
  currentAxis: PullAxis,
): PullAxis {
  if (currentAxis) return currentAxis;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (dy <= 0 && absY >= PULL_AXIS_LOCK_PX) {
    return 'x';
  }
  if (absX >= PULL_AXIS_LOCK_PX && absX >= absY) {
    return 'x';
  }
  if (dy >= PULL_AXIS_LOCK_PX && dy > absX * PULL_VERTICAL_BIAS) {
    return 'y';
  }
  return null;
}

/**
 * Guards against hijacking touches inside bottom sheets, dialogs, inputs, or opt-out regions.
 */
export function isPullBlockedTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const el = target as Element;
  return Boolean(
    el.closest(
      '[data-vaul-drawer], [role="dialog"], [aria-modal="true"], [data-no-ptr], input, textarea, select, [contenteditable="true"]'
    )
  );
}

export interface UsePullToRefreshOptions {
  containerRef: RefObject<HTMLElement | null>;
  onRefresh: () => Promise<void> | void;
  isRefreshing: boolean;
  disabled?: boolean;
  triggerPx?: number;
}

export interface UsePullToRefreshReturn {
  pullDistance: number;
  progress: number;
  phase: PullRefreshPhase;
  isDragging: boolean;
  statusMessage: string;
}

export function usePullToRefresh({
  containerRef,
  onRefresh,
  isRefreshing,
  disabled = false,
  triggerPx = PULL_REFRESH_TRIGGER_PX,
}: UsePullToRefreshOptions): UsePullToRefreshReturn {
  const [pullDistance, setPullDistance] = useState(0);
  const [phase, setPhase] = useState<PullRefreshPhase>('idle');
  const [isDragging, setIsDragging] = useState(false);

  const phaseRef = useRef<PullRefreshPhase>('idle');
  const setPhaseSynced = useCallback((next: PullRefreshPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const isRefreshingRef = useRef(isRefreshing);
  isRefreshingRef.current = isRefreshing;

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const gestureRef = useRef<{
    active: boolean;
    touchId: number | null;
    startX: number;
    startY: number;
    axis: PullAxis;
    pullPx: number;
    readyPulsed: boolean;
  }>({
    active: false,
    touchId: null,
    startX: 0,
    startY: 0,
    axis: null,
    pullPx: 0,
    readyPulsed: false,
  });

  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevSyncingRef = useRef(isRefreshing);

  useEffect(() => {
    return () => {
      if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    };
  }, []);

  const completeToDone = useCallback(() => {
    if (phaseRef.current === 'done' || phaseRef.current === 'idle') return;
    setPhaseSynced('done');
    setPullDistance(PULL_REFRESH_HOLD_PX);
    triggerHaptic(8);
    if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    doneTimerRef.current = setTimeout(() => {
      setPhaseSynced('idle');
      setPullDistance(0);
      doneTimerRef.current = null;
    }, 620);
  }, [setPhaseSynced]);

  // Keep UI synchronized if an external sync starts/completes
  useEffect(() => {
    const wasSyncing = prevSyncingRef.current;
    prevSyncingRef.current = isRefreshing;

    if (isRefreshing && phaseRef.current === 'ready') {
      setPhaseSynced('refreshing');
      setPullDistance(PULL_REFRESH_HOLD_PX);
      return;
    }

    if (wasSyncing && !isRefreshing && phaseRef.current === 'refreshing') {
      completeToDone();
    }
  }, [completeToDone, isRefreshing, setPhaseSynced]);

  const resetDragState = useCallback(() => {
    const g = gestureRef.current;
    g.active = false;
    g.touchId = null;
    g.axis = null;
    g.pullPx = 0;
    g.readyPulsed = false;
    setIsDragging(false);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;

    const getScrollTop = (): number => {
      return Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabledRef.current || isRefreshingRef.current) return;
      if (e.touches.length !== 1) {
        resetDragState();
        return;
      }
      if (getScrollTop() > 1) return;
      if (isPullBlockedTarget(e.target)) return;
      if (typeof document !== 'undefined' && document.querySelector('[data-vaul-drawer], [role="dialog"], [aria-modal="true"]')) {
        return;
      }

      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }

      const touch = e.touches[0];
      const g = gestureRef.current;
      g.active = true;
      g.touchId = touch.identifier;
      g.startX = touch.clientX;
      g.startY = touch.clientY;
      g.axis = null;
      g.pullPx = 0;
      g.readyPulsed = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (!g.active || disabledRef.current || isRefreshingRef.current) return;

      const touch = Array.from(e.touches).find((t) => t.identifier === g.touchId);
      if (!touch) return;

      // If page was scrolled away before locking vertical pull, abort immediately
      if (g.axis !== 'y' && getScrollTop() > 1) {
        resetDragState();
        return;
      }

      const dx = touch.clientX - g.startX;
      const dy = touch.clientY - g.startY;
      const nextAxis = evaluatePullAxis(dx, dy, g.axis);

      if (nextAxis === 'x') {
        resetDragState();
        if (phaseRef.current === 'pulling' || phaseRef.current === 'ready') {
          setPhaseSynced('idle');
        }
        setPullDistance(0);
        return;
      }

      if (nextAxis !== 'y') return;

      if (g.axis !== 'y') {
        g.axis = 'y';
        setIsDragging(true);
      }

      if (dy <= 0) {
        g.pullPx = 0;
        setPullDistance(0);
        setPhaseSynced('idle');
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = applyPullResistance(dy, PULL_REFRESH_MAX_PX);
      g.pullPx = damped;
      setPullDistance(damped);

      if (damped >= triggerPx) {
        setPhaseSynced('ready');
        if (!g.readyPulsed) {
          g.readyPulsed = true;
          triggerHaptic(12);
        }
      } else {
        g.readyPulsed = false;
        setPhaseSynced('pulling');
      }
    };

    const finishTouch = async () => {
      const g = gestureRef.current;
      if (!g.active) return;

      const shouldTrigger = g.axis === 'y' && g.pullPx >= triggerPx && !disabledRef.current && !isRefreshingRef.current;
      resetDragState();

      if (!shouldTrigger) {
        setPullDistance(0);
        if (phaseRef.current === 'pulling' || phaseRef.current === 'ready') {
          setPhaseSynced('idle');
        }
        return;
      }

      setPhaseSynced('refreshing');
      setPullDistance(PULL_REFRESH_HOLD_PX);

      try {
        await onRefreshRef.current();
      } finally {
        if (!isRefreshingRef.current && phaseRef.current === 'refreshing') {
          completeToDone();
        }
      }
    };

    const handleTouchCancel = () => {
      if (!gestureRef.current.active) return;
      resetDragState();
      setPullDistance(0);
      if (phaseRef.current === 'pulling' || phaseRef.current === 'ready') {
        setPhaseSynced('idle');
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', finishTouch, { passive: true });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', finishTouch);
      el.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [completeToDone, containerRef, resetDragState, setPhaseSynced, triggerPx]);

  const progress = Math.min(1, Math.max(0, pullDistance / triggerPx));

  const statusMessage =
    phase === 'ready'
      ? 'Lepas untuk muat ulang'
      : phase === 'refreshing'
      ? 'Memperbarui data toko...'
      : phase === 'done'
      ? 'Data toko diperbarui'
      : 'Tarik untuk perbarui';

  return {
    pullDistance,
    progress,
    phase,
    isDragging,
    statusMessage,
  };
}
