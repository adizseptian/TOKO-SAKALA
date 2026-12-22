const CACHE_NAME = "toko-sakala-shell-v17";
const APP_SHELL = [
  "/",
  "/favicon.ico?v=3",
  "/favicon-16x16.png?v=3",
  "/favicon-32x32.png?v=3",
  "/apple-touch-icon.png?v=3",
  "/android-chrome-192x192.png?v=3",
  "/android-chrome-512x512.png?v=3",
  "/icon-maskable-512x512.png?v=3",
  "/icons/sakala-emblem-256.png?v=3",
  "/icons/toko-sakala.svg?v=3",
  "/manifest.webmanifest?v=3",
  "/manifest.json",
  "/site.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Ledger, auth, and all API responses are strictly network-only and never cached.
  // Also skip Vite dev module transforms so preview dev server stays fresh.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/src/") ||
    url.pathname.startsWith("/node_modules/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
        }
        return response;
      }).catch(async () => (await caches.match("/")) || Response.error()),
    );
    return;
  }

  const isHashedBuildAsset = url.pathname.startsWith("/assets/");
  const isStaticIcon =
    url.pathname === "/favicon.ico" ||
    url.pathname === "/favicon-16x16.png" ||
    url.pathname === "/favicon-32x32.png" ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === "/android-chrome-192x192.png" ||
    url.pathname === "/android-chrome-512x512.png" ||
    url.pathname === "/icon-maskable-512x512.png" ||
    url.pathname === "/icons/sakala-emblem-256.png" ||
    url.pathname === "/icons/toko-sakala.svg" ||
    url.pathname === "/assets/aistudio/WhatsApp_Image_2026-12-22_at_15.30.53-fotor-bg-remover-20261222153430_6021c2e8.png";

  if (isHashedBuildAsset || isStaticIcon) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok && response.type === "basic") void cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (["script", "style", "image", "font", "manifest"].includes(request.destination)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response.ok && response.type === "basic") void cache.put(request, response.clone());
          return response;
        } catch {
          return (await cache.match(request)) || Response.error();
        }
      }),
    );
  }
});
