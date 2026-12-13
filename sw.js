// BODO service worker: keeps the app itself on the phone so it opens instantly (and without internet).
// Pages (index.html): network first, but only wait 1.5s, then use the saved copy.
// Everything else of the app (js, css, icons): saved copy first, refreshed quietly in the background.
const V = 'bodo-v14';
const SHELL = ['./', 'index.html', 'app.js?v=14', 'bodoApi.js?v=14', 'offline.js?v=14', 'sound.js?v=14', 'lyrics.js?v=14', 'art.js?v=14', 'library.js?v=14', 'styles.css?v=14', 'manifest.json', 'logo-64.png', 'icon-192.png'];

self.addEventListener('install', e => {
  // cache:'reload' skips the browser's own cache, so a fresh deploy never stores old files
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'bodo-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const timeout = ms => new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), ms));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(V);
      if (r.mode === 'navigate') {
        try {
          const n = await Promise.race([fetch(r), timeout(1500)]);
          if (n && n.ok) c.put(r, n.clone());
          return n;
        } catch { return (await c.match(r, { ignoreSearch: true })) || (await c.match('index.html')) || Response.error(); }
      }
      const hit = await c.match(r);
      const refresh = fetch(r).then(n => { if (n && n.ok) c.put(r, n.clone()); return n; });
      if (hit) { e.waitUntil(refresh.catch(() => {})); return hit; }
      try { return await refresh; } catch { return (await c.match(r, { ignoreSearch: true })) || Response.error(); }
    })());
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open('bodo-fonts'), m = await c.match(r); if (m) return m;
      try { const n = await fetch(r); c.put(r, n.clone()); return n; } catch { return Response.error(); }
    })());
  }
});
