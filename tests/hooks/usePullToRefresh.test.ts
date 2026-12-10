import { describe, expect, it } from 'vitest';
import {
  applyPullResistance,
  evaluatePullAxis,
  isPullBlockedTarget,
  PULL_REFRESH_MAX_PX,
  PULL_REFRESH_TRIGGER_PX,
} from '@/hooks/usePullToRefresh';

describe('usePullToRefresh physics and directional guards', () => {
  it('applies monotonic damped rubber-band resistance capped below PULL_REFRESH_MAX_PX', () => {
    expect(applyPullResistance(0)).toBe(0);
    expect(applyPullResistance(-24)).toBe(0);
    expect(applyPullResistance(Number.NaN)).toBe(0);

    const soft = applyPullResistance(50);
    const medium = applyPullResistance(140);
    const extreme = applyPullResistance(900);

    expect(soft).toBeGreaterThan(0);
    expect(medium).toBeGreaterThan(soft);
    expect(medium).toBeGreaterThanOrEqual(PULL_REFRESH_TRIGGER_PX * 0.8);
    expect(extreme).toBeGreaterThan(medium);
    expect(extreme).toBeLessThanOrEqual(PULL_REFRESH_MAX_PX);
  });

  it('locks vertical downward pulls cleanly while yielding to horizontal swipes or upward scrolls', () => {
    // Minor jitter stays unlocked
    expect(evaluatePullAxis(2, 4, null)).toBeNull();

    // Downward pull steeper than horizontal bias locks to 'y'
    expect(evaluatePullAxis(3, 18, null)).toBe('y');

    // Horizontal gesture (e.g. SwipeRow) locks to 'x'
    expect(evaluatePullAxis(16, 4, null)).toBe('x');
    expect(evaluatePullAxis(-18, 6, null)).toBe('x');

    // Upward scroll yields immediately
    expect(evaluatePullAxis(0, -14, null)).toBe('x');

    // Existing axis lock is preserved
    expect(evaluatePullAxis(40, 5, 'y')).toBe('y');
    expect(evaluatePullAxis(2, 40, 'x')).toBe('x');
  });

  it('blocks pull-to-refresh inside dialogs, drawers, inputs, and opt-out nodes', () => {
    const mockClosest = (matches: string[]) => ({
      closest: (selector: string) =>
        matches.some((token) => selector.includes(token)) ? ({} as Element) : null,
    });

    expect(isPullBlockedTarget(null)).toBe(false);
    expect(isPullBlockedTarget({} as unknown as EventTarget)).toBe(false);
    expect(isPullBlockedTarget(mockClosest(['[data-vaul-drawer]']) as unknown as EventTarget)).toBe(true);
    expect(isPullBlockedTarget(mockClosest(['[role="dialog"]']) as unknown as EventTarget)).toBe(true);
    expect(isPullBlockedTarget(mockClosest(['input']) as unknown as EventTarget)).toBe(true);
    expect(isPullBlockedTarget(mockClosest(['[data-no-ptr]']) as unknown as EventTarget)).toBe(true);
    expect(isPullBlockedTarget(mockClosest([]) as unknown as EventTarget)).toBe(false);
  });
});
