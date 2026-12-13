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
