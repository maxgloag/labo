// Offline shell for /__SLUG__/. Every app shares one origin, so this worker only touches
// the caches whose name starts with "__SLUG__:" and only answers requests under /__SLUG__/.
// Network first, cache as a fallback: a new deploy shows up on the next load, no version to bump.
// shortcut: no network timeout (a very slow connection waits instead of using the cache), add one if it hurts.
const SCOPE = '/__SLUG__/';
const PREFIX = '__SLUG__:'; // ":" cannot be in a slug, so "dice:" never matches the caches of "dice-2"
const CACHE = PREFIX + 'files';
const FILES = [SCOPE, SCOPE + 'manifest.webmanifest', SCOPE + 'icon.svg', SCOPE + 'icon-192.png', SCOPE + 'icon-512.png', SCOPE + 'apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;
  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {}));
        }
        return response;
      })
      // Look in our own cache only, never in the caches of the other apps.
      .catch(() => caches.open(CACHE).then(cache => cache.match(request)).then(hit => hit || Response.error())),
  );
});
