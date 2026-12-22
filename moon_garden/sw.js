const cacheName = 'moon-garden-v1';
const assets = ['./', 'index.html', 'styles.css', 'main.js', 'manifest.json', 'icon.svg'];
self.oninstall = event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
self.onfetch = event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request, {cacheName})));
};
