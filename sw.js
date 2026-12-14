const CACHE = 'xw-v2';
const IMG = 'xw-img-v1';
const SHELL = ['./', 'index.html', 'app.js?v=2', 'glossar.js?v=2', 'regeln.js?v=2', 'data/cards.json?v=1', 'data/sets.json?v=1', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  // Nur eigene Caches (Präfix xw-) aufräumen – andere Apps teilen sich den Origin!
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('xw-') && k !== CACHE && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    // netzwerk-zuerst, Rückfall auf Cache
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match('index.html'))));
    return;
  }
  if (/\.(png|jpe?g|webp)$/i.test(u.pathname)) {
    // Kartenbilder: Cache zuerst
    e.respondWith(caches.open(IMG).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }))));
  }
});
