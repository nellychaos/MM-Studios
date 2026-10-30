// node tools/sw.test.js: the games' service workers share one origin (mmstudios.games) and so one cache list. On activate each one
// deletes only its own old caches (its prefix: smash-, sixes-, swing-), never another game's offline files or a cache it does not own.
// Each sw.js runs in a small fake service worker scope, as written ('<game>-dev') and as the builds stamp it (the sed lines of
// smash/tools/build_playtest.sh, sixes/tools/make_dist_share.sh and, for Swing, tools/build_site.sh, which must still find the VERSION line).
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

const GAMES = [{ id: 'smash', file: 'smash/sw.js', build: 'smash/tools/build_playtest.sh' }, { id: 'sixes', file: 'sixes/prototype/sw.js', build: 'sixes/tools/make_dist_share.sh' },
  { id: 'swing', file: 'golf-v3/sw.js', build: 'tools/build_site.sh' }];
const src = g => fs.readFileSync(path.join(ROOT, g.file), 'utf8');
// the build's stamp: its sed line replaces const VERSION = '<game>-dev' with the commit's version
const stamp = (g, v) => { const line = `const VERSION = '${g.id}-dev'`, s = src(g); return s.includes(line) ? s.replace(line, `const VERSION = '${v}'`) : null; };

// one origin's cache list, shared by every worker that runs on it
const cacheList = names => { const set = new Set(names); return { set,
  keys: async () => [...set], delete: async k => set.delete(k), open: async k => { set.add(k); return { match: async () => undefined, put: async () => {} }; }, match: async () => undefined }; };
// run a sw.js in a fake scope on that cache list and fire activate
async function activate(code, caches) {
  const on = {}, self = { addEventListener: (t, f) => { on[t] = f; }, skipWaiting: () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(code, { self, caches, location: { origin: 'https://mmstudios.games' }, URL, fetch: async () => { throw new Error('offline'); }, Response: { error: () => null }, Promise });
  let done = null; on.activate({ waitUntil: p => { done = p; } }); await done;
}

(async () => {
  for (const g of GAMES) {
    const build = fs.readFileSync(path.join(ROOT, g.build), 'utf8');
    ok(build.includes(`s/const VERSION = '${g.id}-dev'/`), `${g.id}: the build stamps the line const VERSION = '${g.id}-dev'`);
    ok(stamp(g, `${g.id}-abc1234`) !== null, `${g.id}: sw.js keeps that line, so the stamp finds it`);
  }
  for (const g of GAMES) for (const v of [`${g.id}-dev`, `${g.id}-abc1234`, `${g.id}-abc1234-dirty`]) {
    const os = GAMES.map(x => x.id).filter(id => id !== g.id), o = os.join(' and '), mine = [`${v}-code`, `${v}-art`], old = [`${g.id}-0ld0ld0-code`, `${g.id}-0ld0ld0-art`, `${g.id}-dev-code`].filter(k => !k.startsWith(v + '-'));
    const theirs = os.flatMap(x => [`${x}-abc1234-code`, `${x}-abc1234-art`, `${x}-0ld0ld0-art`]), others = ['mms-shared', 'workbox-precache-v2'];
    const C = cacheList([...mine, ...old, ...theirs, ...others]);
    await activate(stamp(g, v), C);
    ok(mine.every(k => C.set.has(k)), `${g.id} at ${v}: keeps its own caches`);
    ok(old.every(k => !C.set.has(k)), `${g.id} at ${v}: deletes its own old caches (${old.join(', ')})`);
    ok(theirs.every(k => C.set.has(k)), `${g.id} at ${v}: keeps every ${o} cache, old or new (each game cleans its own)`);
    ok(others.every(k => C.set.has(k)), `${g.id} at ${v}: keeps caches it does not own (${others.join(', ')})`);
  }
  // the three games on one origin, one after the other: each keeps its offline files, and each old version is gone
  const C = cacheList(['smash-0ld0ld0-art', 'sixes-0ld0ld0-art', 'swing-0ld0ld0-art', 'smash-abc1234-code', 'smash-abc1234-art', 'sixes-def5678-code', 'sixes-def5678-art', 'swing-9a8b7c6-code', 'swing-9a8b7c6-art']);
  await activate(stamp(GAMES[0], 'smash-abc1234'), C); await activate(stamp(GAMES[1], 'sixes-def5678'), C); await activate(stamp(GAMES[2], 'swing-9a8b7c6'), C); await activate(stamp(GAMES[0], 'smash-abc1234'), C);
  ok([...C.set].sort().join() === 'sixes-def5678-art,sixes-def5678-code,smash-abc1234-art,smash-abc1234-code,swing-9a8b7c6-art,swing-9a8b7c6-code', `one origin, Smash then Sixes then Swing then Smash: every game keeps its current caches, the old ones are gone (${[...C.set].sort().join(', ')})`);
  console.log(`\n${pass} passed, ${fail} failed (service workers: each game deletes only its own caches)`);
  process.exitCode = fail ? 1 : 0;
})();
