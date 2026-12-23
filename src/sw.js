/* Keeps a copy of the app on the phone so it opens without internet. The build fills in the two values below.
 * The page itself always comes from the internet when there is any, so new versions show up straight away. */
const VERSION = '__VERSION__', FILES = __FILES__, NAME = `marathon-${VERSION}`;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== NAME && /^(marathon|roadbook)-/.test(k)) await caches.delete(k); await self.clients.claim(); })()));
async function page(url) {
  const kept = await caches.match('./', { ignoreSearch: true, ignoreVary: true }); const live = fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw r.status; return r; });
  if (!kept) return live; live.catch(() => {});
  return Promise.race([live, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => kept);
}
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  if (r.mode === 'navigate') e.respondWith(page(r.url));
  else if (r.cache !== 'no-cache') e.respondWith(caches.match(r, { ignoreVary: true }).then(k => k ?? fetch(r)));
});
