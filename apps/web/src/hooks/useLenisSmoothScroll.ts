import { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  prefersReducedMotion,
  registerLenisController,
  unregisterLenisController,
} from '@/utils/motion';

export interface UseLenisSmoothScrollOptions {
  enabled?: boolean;
  paused?: boolean;
}

function isTouchOnlyViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  const coarseNoHover = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const hasFinePointer = window.matchMedia('(any-pointer: fine)').matches;
  return coarseNoHover && !hasFinePointer;
}

/**
 * Integrates Lenis smooth wheel scrolling on the root viewport while:
 * - Dynamically respecting `prefers-reduced-motion` (never instantiates or destroys immediately)
 * - Preserving 100% compositor-threaded touch scrolling on mobile/touch-only devices
 *   (avoids Lenis's non-passive window touchstart/touchmove listeners on mobile)
 * - Using continuous exponential `lerp` damping so consecutive wheel ticks never stall
 * - Allowing internal scroll areas (`data-lenis-prevent`) and overlays (`paused`) to scroll independently
 */
export function useLenisSmoothScroll({
  enabled = true,
  paused = false,
}: UseLenisSmoothScrollOptions = {}): void {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [touchOnly, setTouchOnly] = useState<boolean>(() => isTouchOnlyViewport());
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const reducedMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMedia = window.matchMedia('(hover: none) and (pointer: coarse)');
    const fineMedia = window.matchMedia('(any-pointer: fine)');

    const syncPreferences = () => {
      setReducedMotion(reducedMedia.matches);
      setTouchOnly(coarseMedia.matches && !fineMedia.matches);
    };
    syncPreferences();

    const listeners: Array<{ mql: MediaQueryList; fn: () => void }> = [
      { mql: reducedMedia, fn: syncPreferences },
      { mql: coarseMedia, fn: syncPreferences },
      { mql: fineMedia, fn: syncPreferences },
    ];

    for (const { mql, fn } of listeners) {
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', fn);
      } else {
        const legacy = mql as MediaQueryList & {
          addListener?: (listener: () => void) => void;
        };
        legacy.addListener?.(fn);
      }
    }

    return () => {
      for (const { mql, fn } of listeners) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', fn);
        } else {
          const legacy = mql as MediaQueryList & {
            removeListener?: (listener: () => void) => void;
          };
          legacy.removeListener?.(fn);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled || reducedMotion || touchOnly) {
      if (lenisRef.current) {
        unregisterLenisController(lenisRef.current);
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
      return;
    }

    const lenis = new Lenis({
      lerp: 0.12,
      smoothWheel: true,
      syncTouch: false,
      autoRaf: true,
      respectReducedMotion: true,
      virtualScroll: (data) => !data.event.type.startsWith('touch'),
    });

    lenisRef.current = lenis;
    registerLenisController(lenis);

    return () => {
      unregisterLenisController(lenis);
      lenis.destroy();
      if (lenisRef.current === lenis) {
        lenisRef.current = null;
      }
    };
  }, [enabled, reducedMotion, touchOnly]);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (paused) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [paused, enabled, reducedMotion, touchOnly]);
}
