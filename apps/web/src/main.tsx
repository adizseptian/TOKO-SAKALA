import React from 'react';
import { createRoot } from 'react-dom/client';
import { OwnerAuthShell } from './components/OwnerAuthShell';
import '@fontsource/onest/latin-400.css';
import '@fontsource/onest/latin-500.css';
import '@fontsource/onest/latin-600.css';
import '@fontsource/onest/latin-700.css';
import '@fontsource/onest/latin-800.css';
import '@fontsource/bricolage-grotesque/latin-600.css';
import '@fontsource/bricolage-grotesque/latin-700.css';
import '@fontsource/bricolage-grotesque/latin-800.css';
import './auth-shell.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('ROOT_ELEMENT_NOT_FOUND');

createRoot(rootElement).render(
  <React.StrictMode>
    <OwnerAuthShell />
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  if (!import.meta.env.PROD) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    const cleanupPromises: Promise<unknown>[] = [
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
        .catch(() => undefined),
    ];
    if ('caches' in window) {
      cleanupPromises.push(
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys.filter((key) => key.startsWith('toko-sakala-')).map((key) => caches.delete(key)),
            ),
          )
          .catch(() => undefined),
      );
    }
    void Promise.all(cleanupPromises).then(() => {
      if (!hadController) return;
      try {
        if (!window.sessionStorage.getItem('toko-sakala-dev-sw-cleaned')) {
          window.sessionStorage.setItem('toko-sakala-dev-sw-cleaned', '1');
          window.location.reload();
        }
      } catch {
        // Ignore sessionStorage access restrictions
      }
    });
  } else {
    window.addEventListener('load', () => {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });

      void navigator.serviceWorker
        .register('/service-worker.js', { updateViaCache: 'none' })
        .then((registration) => {
          void registration.update().catch(() => undefined);
        })
        .catch(() => {
          // Installation is optional; transaction reads/writes still require the live API.
        });
    });
  }
}
