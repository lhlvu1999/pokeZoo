/* ============ sw.js — lets the game be installed as an app ============
 * - Game code (html, js, css): network first, so every update arrives
 *   immediately; when offline, the last cached copy.
 * - The Pokémon Park page (park.html and its bundle, styles and hand-made art under assets/park/) is game code too: network first, so a new
 *   art file or version always arrives, with the cached copy when offline.
 * - Sprites, icons and font: they never change, so they're served from the cache
 *   (cached as they're used: nothing is downloaded all at once).
 * - Firebase and other external services are left untouched.
 */
const CODE = 'ps-code-v1', ART = 'ps-art-v1';

self.addEventListener('install', e => {
  // Each file on its own: a build without the park page (--no-park) has no park.html, and one missing file must not empty the whole cache.
  const first = ['./', './index.html', './css/style.css', './manifest.webmanifest', './park.html', './css/park.css', './css/explore.css'];
  e.waitUntil(caches.open(CODE).then(c => Promise.all(first.map(u => c.add(u).catch(() => {})))).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CODE && k !== ART).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const art = /\/assets\/(pokemon|icons|fonts)\//.test(url.pathname);
  if (art) {
    e.respondWith(caches.open(ART).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CODE).then(c => c.put(req, copy)); }
    return res;
  }).catch(async () => {
    // Offline: the cached copy. The home page is only a fallback when
    // opening the site (never in place of a script or an image).
    const hit = await caches.match(req);
    if (hit) return hit;
    if (req.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
    return Response.error();
  }));
});
