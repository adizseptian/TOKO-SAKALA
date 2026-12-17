import { lazy, type ComponentType } from 'react';

const RETRY_DELAYS_MS = [250, 600, 1200, 2000] as const;

export function isDynamicImportFetchError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
      ? error
      : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('chunkloaderror') ||
    (error instanceof TypeError && lower.includes('fetch'))
  );
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

/**
 * Dynamically imports a module with transient-failure retries.
 * In Vite dev mode, subsequent retries append a cache-busting query param to the
 * explicit `devModulePath` (when provided) so browsers do not replay a memoized
 * rejected ESM fetch after a dev-server restart or brief proxy drop.
 */
export async function importWithRetry<T>(
  loader: () => Promise<T>,
  devModulePath?: string,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      if (attempt > 0 && !import.meta.env.PROD && devModulePath) {
        const separator = devModulePath.includes('?') ? '&' : '?';
        const bustedUrl = `${devModulePath}${separator}retry=${attempt}-${Date.now()}`;
        return (await import(/* @vite-ignore */ bustedUrl)) as T;
      }
      return await loader();
    } catch (error) {
      lastError = error;
      const canRetry = attempt < RETRY_DELAYS_MS.length && isDynamicImportFetchError(error);
      if (!canRetry) {
        throw error;
      }
      await waitMs(RETRY_DELAYS_MS[attempt]);
    }
  }
  throw lastError;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  devModulePath?: string,
) {
  return lazy(() => importWithRetry(loader, devModulePath));
}
