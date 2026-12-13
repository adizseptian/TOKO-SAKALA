import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getActiveLenisController,
  prefersReducedMotion,
  registerLenisController,
  scrollToTopSafe,
  unregisterLenisController,
  type LenisScrollController,
} from '@/utils/motion';

describe('Lenis motion controller & scrollToTopSafe integration', () => {
  afterEach(() => {
    unregisterLenisController();
    vi.unstubAllGlobals();
  });

  it('registers and unregisters active Lenis controller without clobbering newer instances', () => {
    const first: LenisScrollController = { scrollTo: vi.fn() };
    const second: LenisScrollController = { scrollTo: vi.fn() };

    registerLenisController(first);
    expect(getActiveLenisController()).toBe(first);

    registerLenisController(second);
    expect(getActiveLenisController()).toBe(second);

    // Unregistering a stale reference leaves the active controller intact
    unregisterLenisController(first);
    expect(getActiveLenisController()).toBe(second);

    unregisterLenisController(second);
    expect(getActiveLenisController()).toBeNull();
  });

  it('routes scrollToTopSafe to Lenis and respects prefers-reduced-motion', () => {
    const scrollTo = vi.fn();
    registerLenisController({ scrollTo });

    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
      scrollTo: vi.fn(),
    });
    expect(prefersReducedMotion()).toBe(false);
    scrollToTopSafe();
    expect(scrollTo).toHaveBeenCalledWith(0, { immediate: false });

    scrollTo.mockClear();
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
      scrollTo: vi.fn(),
    });
    expect(prefersReducedMotion()).toBe(true);
    scrollToTopSafe();
    expect(scrollTo).toHaveBeenCalledWith(0, { immediate: true });
  });

  it('falls back cleanly to window.scrollTo when Lenis is inactive or disabled by reduced motion', () => {
    const windowScrollTo = vi.fn();
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
      scrollTo: windowScrollTo,
    });
    scrollToTopSafe();
    expect(windowScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    windowScrollTo.mockClear();
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
      scrollTo: windowScrollTo,
    });
    scrollToTopSafe();
    expect(windowScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('enforces Lenis lifecycle cleanup, touch-only compositor guard, reduced-motion guard, and genuine scroll isolation', () => {
    const hookSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/hooks/useLenisSmoothScroll.ts'), 'utf8');
    expect(hookSrc).toContain('respectReducedMotion: true');
    expect(hookSrc).toContain('syncTouch: false');
    expect(hookSrc).toContain('lerp: 0.12');
    expect(hookSrc).toContain('isTouchOnlyViewport');
    expect(hookSrc).toContain("!data.event.type.startsWith('touch')");
    expect(hookSrc).toContain("addEventListener('change'");
    expect(hookSrc).toContain('lenis.destroy()');
    expect(hookSrc).toContain('lenis.stop()');
    expect(hookSrc).toContain('lenis.start()');

    const guardedFiles = [
      'apps/web/src/components/ResponsiveSheetImpl.tsx',
      'apps/web/src/components/ModalForm.tsx',
      'apps/web/src/components/FilterBottomSheet.tsx',
      'apps/web/src/components/micro/SearchableCombobox.tsx',
      'apps/web/src/components/PeriodManagementPanel.tsx',
      'apps/web/src/screens/RiwayatScreen.tsx',
      'apps/web/src/screens/AppModals.tsx',
    ];
    for (const rel of guardedFiles) {
      const src = readFileSync(resolve(process.cwd(), rel), 'utf8');
      expect(src).toContain('data-lenis-prevent');
    }

    // Non-scrolling main-page containers must NOT block Lenis wheel smoothing
    const berandaSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/screens/BerandaScreen.tsx'), 'utf8');
    const stokSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/screens/StokScreen.tsx'), 'utf8');
    expect(berandaSrc).not.toContain('data-lenis-prevent');
    expect(stokSrc).not.toContain('data-lenis-prevent');

    const cssSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/styles.css'), 'utf8');
    expect(cssSrc).toContain('html.lenis');
    expect(cssSrc).toContain('scroll-behavior: auto;');
    expect(cssSrc).toContain('[data-lenis-prevent]');
    expect(cssSrc).toContain('overscroll-behavior: contain');
  });
});
