// Scout Swing service worker (the Smash pattern, added by the port to main): repeat visits load from the phone, and the game still opens
// on a weak or lost connection. Code and pages (golf-v3/*.js, golf/audio.js, core/*.js, the core stylesheet): network first, so a new deploy
// shows at once; the cache when offline (core/CORE.md "Caching"). Art (the Scout model, the pinned three.js files under smash/assets/vendor/,
// sky photos, icons, fonts, sound): from the cache, refreshed in the background.
// tools/build_site.sh stamps VERSION with the commit, so each deploy starts fresh caches and deletes the old ones.
const VERSION = 'swing-dev', CODE = VERSION + '-code', ART = VERSION + '-art';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('swing-') && !k.startsWith(VERSION + '-')).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const isArt = u => /\/assets\//.test(u.pathname) || /\.(glb|webp|png|jpg|svg|woff2|mp3|ogg|m4a|wav)$/.test(u.pathname);

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname.startsWith('/api/')) return;     // the API is never cached
  if (isArt(u)) {
    e.respondWith(caches.open(ART).then(async c => {
      const hit = await c.match(r);
      const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  } else {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CODE).then(c => c.put(r, copy)); } return res; })
      .catch(() => caches.match(r).then(hit => hit || Response.error())));
  }
});
