const CACHE = 'xbj-portfolio-shell-v40';
const SHELL = [
  './',
  './index.html',
  './styles.css?v=sequence-16',
  './assets.js?v=sequence-2',
  './vendor/anime-4.5.0.umd.min.js',
  './vendor/three-0.160.1.min.js',
  './chapter-objects.js?v=sequence-15',
  './app.js?v=sequence-16',
  ...['aigc', 'three-d', 'shop', 'brand-ip', 'profile'].map(id => `./media/chapter-icons/${id}.webp?v=blue-glass-3`)
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  if (request.destination === 'video') return;

  // Always check the network first for HTML so new deployments appear
  // immediately instead of being trapped behind an old cached page.
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request).then(response => {
        if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
        return response;
      }).catch(() => caches.match(request).then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok && ['document', 'script', 'style', 'image'].includes(request.destination)) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }))
  );
});
