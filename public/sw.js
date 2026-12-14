/* My School (Vue + Vite) — offline service worker.
   Precaches the built shell (discovered from Vite's manifest) and serves
   same-origin GETs cache-first; navigations are network-first so a new deploy
   always wins when online, cache only as offline fallback.
   Cross-origin requests (Supabase, Font Awesome CDN) are never touched. */
const CACHE = 'my-school-vue-2';
const SHELL = self.__SHELL__ || ['/', '/manifest.webmanifest'];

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
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/rest/v1') || url.pathname.includes('/auth/v1')) return;

  const isDoc = req.mode === 'navigate' || req.destination === 'document';
  if (isDoc) {
    /* Pages are server-rendered; always go to the network first, keep the
       last good copy only for offline use. */
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./offline-shell', copy)); }
        return res;
      }).catch(() => caches.match('./offline-shell').then(hit => hit || caches.match('/')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match('/')))
  );
});
