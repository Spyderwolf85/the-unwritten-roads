const RELEASE = '5c5e7a5af52dc7060e85';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './live-update.js', './icon-192.png', './icon-512.png', './roads/scene3d.js', './roads/rules.js', './roads/art.js', './roads/game.js', './roads/companions/catalog.mjs', './roads/companions/progress.mjs', './roads/companions/battle.mjs', './roads/companions/spell-cards.mjs', './roads/companions/evolution.mjs', './roads/companions/evolution-beats.mjs', './roads/companions/evolution-ui.mjs', './roads/companions/cocoon.mjs', './roads/companions/emberfin-beats.mjs', './roads/town.js', './roads/interiors.js', './rookback-renderer.js', './assets/rookback.glb'];
const CACHE_PREFIX = 'spyder-net-pwa:' + self.registration.scope + ':';
const CACHE = CACHE_PREFIX + RELEASE;
const ENTRY = new URL('./index.html', self.registration.scope).href;

self.addEventListener('install', event => {
  const requests = ASSETS.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // The game reads opening mode from the URL; all modes use the same HTML.
    const url = new URL(request.url);
    const isEntry = request.mode === 'navigate' &&
      (url.href.split('?')[0] === self.registration.scope || url.href.split('?')[0] === ENTRY);
    const cached = await cache.match(isEntry ? ENTRY : request);
    return cached || fetch(request);
  })());
});
