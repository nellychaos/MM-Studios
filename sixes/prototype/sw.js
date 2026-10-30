// Scout Sixes service worker (the Smash pattern, smash/sw.js): repeat visits load from the phone, and the game still opens on a weak or lost connection.
// Code and pages: network first (a new deploy shows at once), the cache when offline.
// Art (models, textures, icons, fonts) and the pinned three.js files: from the cache, refreshed in the background.
// The core stylesheet (core/brand/mm-studios.css) is code, so it goes network first like core/*.js (core/CORE.md); only its fonts and images are art.
// tools/make_dist_share.sh stamps VERSION with the commit, so each deploy starts fresh caches and deletes the old ones.
const VERSION = 'sixes-dev', CODE = VERSION + '-code', ART = VERSION + '-art';
// The games share one origin (mmstudios.games) and so one cache list: delete only this game's old caches (the prefix GAME),
// never another game's offline files (tools/sw.test.js)
const GAME = 'sixes-';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(GAME) && !k.startsWith(VERSION + '-')).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const isArt = u => /\/assets\//.test(u.pathname) || /\.(glb|webp|png|jpg|svg|woff2|mp3|ogg|m4a|wav)$/.test(u.pathname) || u.host === 'cdn.jsdelivr.net' || u.host === 'fonts.gstatic.com';

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin && u.pathname.startsWith('/api/')) return;     // the API is never cached
  if (u.origin !== location.origin && !isArt(u) && u.host !== 'fonts.googleapis.com') return;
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
