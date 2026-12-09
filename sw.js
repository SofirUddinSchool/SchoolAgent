/* My School — offline service worker
   Precaches the app shell; never caches API traffic (Supabase). */
const CACHE = 'my-school-v2';
const SHELL = [
  './', './index.html', './css/style.css',
  './js/config.js', './js/utils.js', './js/db.js', './js/app.js', './js/studio.js',
  './data/questions.json', './manifest.json',
  './assets/icon-192.png', './assets/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;        // Supabase / fonts / CDN: straight to network
  if (url.pathname.includes('/rest/v1') || url.pathname.includes('/auth/v1')) return;

  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
