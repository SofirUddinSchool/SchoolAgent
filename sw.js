/* My School — offline service worker
   Precaches the app shell; never caches API traffic (Supabase). */
const CACHE = 'my-school-v11';
const SHELL = [
  './', './index.html', './css/icons.css', './css/style.css',
  './js/config.js', './js/utils.js', './js/icons.js', './js/auth.js', './js/loading.js',
  './js/db.js', './js/app.js', './js/studio.js', './js/auth-ui.js', './js/teacher.js', './js/answers.js',
  './js/images.js', './js/editor.js',
  './vendor/visual-weaver/visual-weaver.css', './vendor/visual-weaver/visual-weaver.umd.js',
  './data/questions.json', './manifest.json',
  './assets/icon-192.png', './assets/icon-512.png',
  './assets/fonts/Mekholi-Regular.woff2', './assets/fonts/Mekholi-SemiBold.woff2',
  './assets/fonts/Mekholi-Bold.woff2', './assets/fonts/fa-solid-900.woff2',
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

  /* Navigations: network first so a new deploy is picked up immediately, cache
     only as the offline fallback. Static assets: cache first, then network. */
  const isDoc = req.mode === 'navigate' || (req.destination === 'document');
  if (isDoc) {
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
