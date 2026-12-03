/* IZIMAT — one-time migration from the legacy 2.0.3 service worker.
 * This file intentionally replaces the old cache-first worker. The browser
 * updates this script independently of the worker's fetch handler.
 */
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Remove the legacy offline shell so it cannot serve v2.0.3 again.
    await Promise.all(
      (await caches.keys())
        .filter(key => key === 'izimat-shell-v2.0.3')
        .map(key => caches.delete(key))
    );

    // Retire this migration worker. The new app bootstrap will register
    // the Workbox worker (sw.js) after the page is fetched from the network.
    await self.registration.unregister();

    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });
    await self.clients.claim();

    // Reload open app tabs without the legacy fetch handler/cache.
    await Promise.all(clients.map(client => client.navigate(client.url)));
  })());
});
