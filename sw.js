/* Offline support: the app's own files, fresh from the network when there is one, from the cache when there isn't. */
const CACHE = 'budgetwise-v119';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'assets/icon-192.png', 'assets/ground.webp', 'assets/wall.webp',
  'assets/veil-silver.webp', 'assets/veil-emerald.webp', 'assets/veil-burgundy.webp', 'assets/veil-heather.webp', 'assets/veil-sand.webp',
  'vendor/nova/icons/icons.js', 'vendor/paper/noise.png',
  'js/i18n.js', 'js/vault.js', 'js/door.js', 'js/lock.js', 'js/model.js', 'js/store.js', 'js/morph.js', 'js/motion.js', 'js/light.js', 'js/app.js',
  'fonts/jost-latin-400-normal.woff2', 'fonts/jost-latin-500-normal.woff2', 'fonts/jost-latin-600-normal.woff2',
  'fonts/jost-latin-700-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
});
