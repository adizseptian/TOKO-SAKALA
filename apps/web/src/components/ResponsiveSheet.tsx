import { lazy, Suspense, useEffect, useState } from 'react';
import type { ResponsiveSheetProps } from './ResponsiveSheetImpl';

export type { ResponsiveSheetProps };

const LazyResponsiveSheet = lazy(() =>
  import('./ResponsiveSheetImpl').then((m) => ({ default: m.ResponsiveSheetImpl }))
);

/**
 * Lazy-gated ResponsiveSheet wrapper: avoids downloading and executing Vaul
 * until a bottom sheet is actually opened.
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

  return (
    <Suspense fallback={null}>
      <LazyResponsiveSheet {...props} />
    </Suspense>
  );
}
