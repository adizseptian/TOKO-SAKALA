import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, scrollToTopSafe } from '@/utils/motion';

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectSourceFiles(full, acc);
    } else if (/\.(ts|tsx|js|jsx|css|html)$/.test(entry)) {
      acc.push(full);
    }
  }
  return acc;
}

describe('Native scroll & prefers-reduced-motion compliance (zero Lenis)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses native window.scrollTo cleanly and respects prefers-reduced-motion', () => {
    const windowScrollTo = vi.fn();
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
      scrollTo: windowScrollTo,
    });
    expect(prefersReducedMotion()).toBe(false);
    scrollToTopSafe();
    expect(windowScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    windowScrollTo.mockClear();
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
      scrollTo: windowScrollTo,
    });
    expect(prefersReducedMotion()).toBe(true);
    scrollToTopSafe();
    expect(windowScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('forbids Lenis dependency, hooks, data-lenis-prevent attributes, and .lenis CSS anywhere in apps/packages', () => {
    const root = process.cwd();
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.lenis).toBeUndefined();
    expect(pkg.devDependencies?.lenis).toBeUndefined();
    expect(existsSync(resolve(root, 'apps/web/src/hooks/useLenisSmoothScroll.ts'))).toBe(false);

    const files = [
      ...collectSourceFiles(resolve(root, 'apps')),
      ...collectSourceFiles(resolve(root, 'packages')),
    ];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content, `${file} must not reference lenis`).not.toMatch(/\blenis\b/i);
      expect(content, `${file} must not contain data-lenis-prevent`).not.toContain('data-lenis-prevent');
    }

    const cssSrc = readFileSync(resolve(root, 'apps/web/src/styles.css'), 'utf8');
    expect(cssSrc).toContain('prefers-reduced-motion: reduce');
    expect(cssSrc).toContain('overscroll-behavior: contain');
  });
});
