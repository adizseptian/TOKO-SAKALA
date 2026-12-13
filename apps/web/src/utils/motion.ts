export interface LenisScrollController {
  scrollTo: (
    target: number | string | HTMLElement,
    options?: { immediate?: boolean; lock?: boolean }
  ) => void;
}

let activeLenisController: LenisScrollController | null = null;

export function registerLenisController(controller: LenisScrollController): void {
  activeLenisController = controller;
}

export function unregisterLenisController(controller?: LenisScrollController): void {
  if (!controller || activeLenisController === controller) {
    activeLenisController = null;
  }
}

export function getActiveLenisController(): LenisScrollController | null {
  return activeLenisController;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function scrollToTopSafe(): void {
  if (typeof window === 'undefined') return;
  const reduced = prefersReducedMotion();
  if (activeLenisController) {
    activeLenisController.scrollTo(0, { immediate: reduced });
    return;
  }
  window.scrollTo({
    top: 0,
    behavior: reduced ? 'auto' : 'smooth',
  });
}

export const SAKALA_EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const SAKALA_EASE_EXIT = [0.4, 0, 1, 1] as const;

export const SAKALA_TIMING = {
  enterMs: 200,
  exitMs: 130,
  staggerMs: 35,
  tapMs: 120,
  fadeMs: 130,
} as const;

export const SAKALA_DURATIONS = {
  enter: SAKALA_TIMING.enterMs / 1000,
  exit: SAKALA_TIMING.exitMs / 1000,
  stagger: SAKALA_TIMING.staggerMs / 1000,
  tap: SAKALA_TIMING.tapMs / 1000,
  fade: SAKALA_TIMING.fadeMs / 1000,
} as const;

export const SAKALA_SPRING = {
  sheet: {
    type: 'spring' as const,
    stiffness: 420,
    damping: 34,
    mass: 0.8,
  },
  micro: {
    type: 'spring' as const,
    stiffness: 460,
    damping: 32,
    mass: 0.72,
  },
  sharedPill: {
    type: 'spring' as const,
    stiffness: 460,
    damping: 34,
    mass: 0.75,
  },
} as const;

export function getStaggerDelay(index: number, maxSlots = 4): number {
  return Math.min(Math.max(0, index), maxSlots) * SAKALA_DURATIONS.stagger;
}

export function getEnterTransition(reduced: boolean, delay = 0) {
  if (reduced) {
    return {
      duration: SAKALA_DURATIONS.fade,
      ease: 'easeOut' as const,
      delay: 0,
    };
  }
  return {
    duration: SAKALA_DURATIONS.enter,
    ease: SAKALA_EASE_OUT,
    delay,
  };
}

export function getExitTransition(reduced: boolean) {
  return {
    duration: reduced ? 0.09 : SAKALA_DURATIONS.exit,
    ease: SAKALA_EASE_EXIT,
  };
}

export function getSharedLayoutTransition(reduced: boolean) {
  if (reduced) {
    return {
      duration: SAKALA_DURATIONS.fade,
      ease: 'easeOut' as const,
    };
  }
  return SAKALA_SPRING.sharedPill;
}

