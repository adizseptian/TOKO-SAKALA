import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  evaluateDirectionalLock,
  GESTURE_DIRECTION_LOCK_PX,
  GESTURE_FLICK_MIN_DISTANCE_PX,
  GESTURE_FLICK_VELOCITY_PX_MS,
  GESTURE_HOLD_CANCEL_PX,
  GESTURE_HOLD_DELAY_MS,
  GESTURE_HORIZONTAL_BIAS,
  resolveSwipeOutcome,
  shouldCancelHoldOnMove,
  triggerHaptic,
} from '@/hooks/useNativeGestures';

describe('useNativeGestures pure directional lock & hold threshold helpers', () => {
  it('enforces exact native timing and movement thresholds', () => {
    expect(GESTURE_HOLD_DELAY_MS).toBe(420);
    expect(GESTURE_HOLD_CANCEL_PX).toBe(8);
    expect(GESTURE_DIRECTION_LOCK_PX).toBe(12);
    expect(GESTURE_HORIZONTAL_BIAS).toBe(1.5);
    expect(GESTURE_FLICK_VELOCITY_PX_MS).toBe(0.35);
    expect(GESTURE_FLICK_MIN_DISTANCE_PX).toBe(24);
  });

  it('activates horizontal lock only when |dx| > 12px and |dx| > |dy| * 1.5', () => {
    expect(evaluateDirectionalLock(12, 0, null)).toBeNull();
    expect(evaluateDirectionalLock(-12, 0, null)).toBeNull();
    expect(evaluateDirectionalLock(15, 11, null)).toBeNull(); // 15 <= 11 * 1.5 (16.5)

    expect(evaluateDirectionalLock(13, 4, null)).toBe('x'); // 13 > 12 && 13 > 6
    expect(evaluateDirectionalLock(-24, 10, null)).toBe('x'); // 24 > 12 && 24 > 15
  });

  it('locks to vertical scroll immediately when vertical drift dominates past 8px', () => {
    expect(evaluateDirectionalLock(3, 10, null)).toBe('y');
    expect(evaluateDirectionalLock(-8, -14, null)).toBe('y');
  });

  it('preserves an already-locked axis for the rest of the gesture', () => {
    expect(evaluateDirectionalLock(2, 40, 'x')).toBe('x');
    expect(evaluateDirectionalLock(80, 2, 'y')).toBe('y');
  });

  it('resolves swipe outcomes using both distance threshold and fast iOS flick velocity', () => {
    expect(resolveSwipeOutcome(32, 0.12, 64)).toBeNull();
    expect(resolveSwipeOutcome(-32, 0.12, 64)).toBeNull();
    expect(resolveSwipeOutcome(64, 0.1, 64)).toBe('right');
    expect(resolveSwipeOutcome(-64, 0.1, 64)).toBe('left');

    // Fast short flick past min distance commits even below 64px
    expect(resolveSwipeOutcome(28, 0.42, 64)).toBe('right');
    expect(resolveSwipeOutcome(-30, 0.48, 64)).toBe('left');
    // Micro twitch below min flick distance does not misfire
    expect(resolveSwipeOutcome(18, 0.65, 64)).toBeNull();
  });

  it('cancels hold timer automatically only when finger moves > 8px', () => {
    expect(shouldCancelHoldOnMove(0, 0)).toBe(false);
    expect(shouldCancelHoldOnMove(4, 4)).toBe(false); // hypot ~5.66 <= 8
    expect(shouldCancelHoldOnMove(8, 0)).toBe(false);

    expect(shouldCancelHoldOnMove(6, 6)).toBe(true); // hypot ~8.49 > 8
    expect(shouldCancelHoldOnMove(0, 9)).toBe(true);
    expect(shouldCancelHoldOnMove(-9, 1)).toBe(true);
  });

  it('calls navigator.vibrate safely when available', () => {
    const vibrateMock = vi.fn();
    vi.stubGlobal('navigator', { vibrate: vibrateMock });
    triggerHaptic(12);
    expect(vibrateMock).toHaveBeenCalledWith(12);
    vi.unstubAllGlobals();
  });

  it('preserves native touch hygiene & reduced motion CSS rules', () => {
    const cssSource = readFileSync(resolve(process.cwd(), 'apps/web/src/styles.css'), 'utf8');
    expect(cssSource).toContain('touch-action: pan-y');
    expect(cssSource).toContain('-webkit-touch-callout: none');
    expect(cssSource).toContain('prefers-reduced-motion: reduce');
    expect(cssSource).toContain('scale(0.97)');
    expect(cssSource).toContain('160ms cubic-bezier(0.22, 1, 0.36, 1)');
  });
});
