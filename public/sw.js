/*
 * Brasshold Siege service worker — offline play + home-screen install.
 *
 * This is the SOURCE template: scripts/write-version.mjs stamps the built
 * copy in dist/ with the app version and the precache list (every file the
 * build emits), so each deploy gets its own cache and old caches are pruned.
 *
 * Strategy:
 *  - version.json is never cached (the update check must see the live file)
 *  - navigations are network-first (a new deploy is picked up on reload),
 *    falling back to the cache when offline
 *  - everything else is cache-first; the precache makes first paint offline
 *    safe, and late arrivals are stored on the fly
 */
const VERSION = '__BUILD_VERSION__';
const CACHE = `brasshold-${VERSION}`;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        // Per-URL add (review R13): addAll() fails the ENTIRE install if any
        // single URL 404s (partial deploy, stamped list ahead of the build),
        // and skipWaiting() then never runs — clients silently keep the old
        // cache. Failures are logged; the runtime cache-fill path below
        // repopulates any gap on demand.
        Promise.all(
          PRECACHE.map((url) =>
            cache.add(url).catch((err) => console.warn('[sw] precache failed:', url, err)),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});