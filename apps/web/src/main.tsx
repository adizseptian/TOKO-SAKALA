import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import App from './App';
import { appQueryClient } from './lib/queryClient';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('ROOT_ELEMENT_NOT_FOUND');

createRoot(rootElement).render(
  <React.StrictMode>
    <QueryClientProvider client={appQueryClient}>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </QueryClientProvider>
  </React.StrictMode>
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/service-worker.js").catch(() => {
      // Installation is optional; transaction reads/writes still require the live API.
    });
  });
}
