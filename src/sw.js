/* IZIMAT 3.0 PRO — Workbox injectManifest service worker. */
import { setCacheNameDetails } from 'workbox-core';
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';

// Keep caches isolated from the legacy 2.0.3 worker and make the app cache
// namespace explicit. Bump suffix when the application version changes.
setCacheNameDetails({
  prefix: 'izimat',
  precache: 'precache',
  suffix: '3.0.0'
});

// Vite injects every eligible production asset here, including hashed lazy JS/CSS
// chunks and local fonts. Only successful, build-generated assets enter precache.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
