import React from 'react';
import { createRoot } from 'react-dom/client';
import { OwnerAuthShell } from './components/OwnerAuthShell';
import './auth-shell.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('ROOT_ELEMENT_NOT_FOUND');

createRoot(rootElement).render(
  <React.StrictMode>
    <OwnerAuthShell />
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/service-worker.js').catch(() => {
      // Installation is optional; transaction reads/writes still require the live API.
    });
  });
}
