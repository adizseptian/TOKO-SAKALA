import { type ComponentType, Suspense, useEffect, useState } from 'react';
import { importWithRetry, lazyWithRetry } from '@/lib/lazyWithRetry';
import type { ResponsiveSheetProps } from './ResponsiveSheetImpl';

export type { ResponsiveSheetProps };

let cachedImpl: ComponentType<ResponsiveSheetProps> | null = null;
let preloadPromise: Promise<ComponentType<ResponsiveSheetProps>> | null = null;

export function preloadResponsiveSheet(): Promise<ComponentType<ResponsiveSheetProps>> {
  if (cachedImpl) return Promise.resolve(cachedImpl);
  if (!preloadPromise) {
    preloadPromise = importWithRetry(
      () => import('./ResponsiveSheetImpl'),
      '/src/components/ResponsiveSheetImpl.tsx',
    )
      .then((m) => {
        cachedImpl = m.ResponsiveSheetImpl;
        return m.ResponsiveSheetImpl;
      })
      .catch((error) => {
        preloadPromise = null;
        throw error;
      });
  }
  return preloadPromise;
}

const LazyResponsiveSheet = lazyWithRetry(() =>
  preloadResponsiveSheet().then((Impl) => ({ default: Impl }))
);

/**
 * Lazy-gated ResponsiveSheet wrapper: avoids downloading Vaul at cold boot,
 * while preloading eagerly before/on trigger so tapping + opens smoothly on 1 frame.
 */
export function ResponsiveSheet(props: ResponsiveSheetProps) {
  const [hasOpened, setHasOpened] = useState<boolean>(props.open);

  useEffect(() => {
    if (props.open && !hasOpened) {
      setHasOpened(true);
    }
  }, [props.open, hasOpened]);

  if (!hasOpened && !props.open) {
    return null;
  }

  if (cachedImpl) {
    const Impl = cachedImpl;
    return <Impl {...props} />;
  }

  return (
    <Suspense fallback={null}>
      <LazyResponsiveSheet {...props} />
    </Suspense>
  );
}
