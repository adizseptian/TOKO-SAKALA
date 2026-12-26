import { useEffect } from 'react';

const EDITABLE_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="hidden"]), textarea, select, [contenteditable="true"]';

/**
 * Tracks mobile soft-keyboard visibility via VisualViewport + editable focus.
 * Applies:
 * - `--visual-viewport-height` CSS var on `<html>`
 * - `data-keyboard-open="true"` on `<html>` when keyboard is open
 *
 * This lets fixed docks hide cleanly and forms/sheets reclaim vertical space
 * without jarring jumps or breaking desktop layouts.
 */
export function useKeyboardViewport(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const root = document.documentElement;
    let rafId = 0;
    let baselineHeight = window.innerHeight || root.clientHeight || 0;
    let lastOrientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';

    const isEditableFocused = (): boolean => {
      const el = document.activeElement as HTMLElement | null;
      return Boolean(el && el.matches(EDITABLE_SELECTOR));
    };

    const applyState = () => {
      rafId = 0;
      const vv = window.visualViewport;
      const innerH = window.innerHeight || root.clientHeight || 0;
      const orientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';

      // Reset baseline when device rotates or viewport expands back to full screen
      if (orientation !== lastOrientation) {
        lastOrientation = orientation;
        baselineHeight = innerH;
      } else if (innerH > baselineHeight) {
        baselineHeight = innerH;
      }

      const vvHeight = vv ? vv.height : innerH;
      const vvOffsetTop = vv ? vv.offsetTop : 0;
      const shrinkFromLayout = Math.max(0, innerH - (vvHeight + vvOffsetTop));
      const shrinkFromBaseline = Math.max(0, baselineHeight - vvHeight);
      const editableActive = isEditableFocused();

      // Treat viewport as keyboard-open when:
      // 1) Visual viewport shrinks >105px vs layout height (overlay keyboard mode), OR
      // 2) An editable field is focused AND viewport shrank >105px vs baseline (resizes-content mode)
      const keyboardOpen =
        shrinkFromLayout > 105 || (editableActive && shrinkFromBaseline > 105);

      root.style.setProperty('--visual-viewport-height', `${Math.max(240, Math.round(vvHeight))}px`);
      if (keyboardOpen) {
        root.setAttribute('data-keyboard-open', 'true');
      } else {
        root.removeAttribute('data-keyboard-open');
      }
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(applyState);
    };

    const handleFocusChange = () => {
      scheduleUpdate();
      window.setTimeout(scheduleUpdate, 140);
      window.setTimeout(scheduleUpdate, 320);
    };

    applyState();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleUpdate);
    vv?.addEventListener('scroll', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('orientationchange', scheduleUpdate);
    document.addEventListener('focusin', handleFocusChange);
    document.addEventListener('focusout', handleFocusChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', scheduleUpdate);
      vv?.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      document.removeEventListener('focusin', handleFocusChange);
      document.removeEventListener('focusout', handleFocusChange);
      root.removeAttribute('data-keyboard-open');
      root.style.removeProperty('--visual-viewport-height');
    };
  }, []);
}
