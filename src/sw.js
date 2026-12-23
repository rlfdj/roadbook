/* Offline shell. The build replaces the two placeholders. User data lives in IndexedDB and is never touched here. */
const VERSION = '__SW_VERSION__'; const FILES = __SW_FILES__; const NAME = 'roadbook-' + VERSION;
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('roadbook-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location.href).pathname)) return;
  if (e.request.mode === 'navigate') { e.respondWith(caches.open(NAME).then(c => c.match('./index.html')).then(r => r || fetch(e.request))); return; }
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); const href = (e.notification.data && e.notification.data.href) || '#/'; e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs[0]; if (c) { c.focus(); return c.navigate(new URL('./' + href, self.registration.scope).href); } return self.clients.openWindow('./' + href); })); });
