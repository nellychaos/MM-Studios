// node core/progress-test.js: the rules of mm-studios-progress.js for any game (PROGRESSION.md). Same PASS/FAIL style as
// conformance.js, in its own file so the two never collide. The Smash content has its own checks in smash/test.js.
const path = require('path'), fs = require('fs');
const PG = require('./mm-studios-progress.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const mem = () => { const m = new Map(); const fn = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; fn.map = m; return fn; };
let t = Date.parse('2026-10-22T00:00:00Z'); const now = () => (t += 1000);
const J = x => JSON.stringify(x);

// ---- a toy game: three stops, two achievements, five unlocks ----
const defs = { stops: [{ id: 'a' }, { id: 'b' }, { id: 'f', final: true }],
  achievements: [{ id: 'six', name: 'Six', text: 'x', on: 'ball', test: c => c.runs === 6 }, { id: 'any', name: 'Any', text: 'x', test: c => c.n > 2 }],
  unlocks: [{ id: 'base', slot: 'bat', from: { start: true } }, { id: 'sticker', slot: 'bat', from: { ach: 'six' } }, { id: 'cap', slot: 'head', from: { stop: 'a' } }, { id: 'gold', slot: 'head', from: { titles: 1 } }, { id: 'week', slot: 'head', from: { streak: 7 } }] };
const be = mem(), P = PG.create({ game: 'sixes', backend: be, defs, now });

// ---- the tour, achievements, unlocks, wear, save ----
ok(P.stopState('a') === 'next' && P.stopState('b') === 'locked' && P.recordStop('b', { won: true }).gained === 0, 'the first stop is open; a locked stop earns nothing');
const r = P.recordStop('a', { won: true, goal: true }); ok(r.gained === 2 && r.opened.id === 'b' && P.recordStop('a', { won: false }).gained === 0 && P.stars('a') === 2, 'stars only go up, and a win opens the next stop');
const ach = l => l.filter(x => !x.unlock).map(x => x.id).join();
ok(ach(P.check('ball', { runs: 4 })) === '' && ach(P.check('innings', { runs: 6 })) === '' && P.check('ball', { runs: 6 }).map(x => x.id).join() === 'six,sticker' && P.check('ball', { runs: 6 }).length === 0, 'an achievement runs only at its own event, once, and earns its unlock');
ok(P.check('ball', {}).length === 0 && P.check('innings', { n: 3 }).some(x => x.id === 'any'), 'an achievement with no event runs at every event');
ok(P.unlocked('cap') && P.refresh({ streak: 6 }).length === 0 && P.refresh({ streak: 7 }).map(x => x.id).join() === 'week', 'unlocks from a stop and a daily streak');
P.recordStop('b', { won: true }); const f = P.recordStop('f', { won: true }); ok(f.champion && P.refresh().some(x => x.id === 'gold') && P.newSeason() === 2 && P.stopState('a') === 'next', 'the final makes a champion, and a new season starts the stops again');
ok(!P.wear('head', 'nope') && P.wear('head', 'cap') && PG.create({ game: 'sixes', backend: be, defs, now }).wearing('head') === 'cap' && P.wearing('bat') === null, 'only an unlocked item is worn, and the save is read back by a new page');
ok([...be.map.keys()].join() === 'mms.progress.sixes', 'one save key per game (mms.progress.<game>)');

// ---- merge: pure, the same whichever device comes first, so the server can use it unchanged ----
{ const A = PG.create({ game: 'sixes', backend: mem(), defs, now }), B = PG.create({ game: 'sixes', backend: mem(), defs, now });
  A.recordStop('a', { won: true, pro: true, best: '20' }); A.award('six'); B.recordStop('a', { won: true, goal: true, best: '24' }); B.award('six'); B.wear('bat', 'base'); A.bump('sixes', 'mcg', 3); B.bump('sixes', 'mcg', 5); B.bump('sixes', 'nw8');
  const a = A.state(), b = B.state(), ca = J(a), cb = J(b), m1 = PG.merge(a, b), m2 = PG.merge(b, a);
  ok(J(m1.tour.stops.a['1'].stars) === '[1,1,1]' && m1.tour.stops.a['1'].best === '20' && m1.ach.six.at === a.ach.six.at && m1.seen.sixes.mcg === 5 && m1.seen.sixes.nw8 === 1 && m1.wear.bat === 'base', 'merge joins stars, keeps the earlier date and its score, takes the higher counters and the newer worn items');
  ok(J(m1) === J(m2), 'merge(a, b) equals merge(b, a), the updated time included');
  ok(J(PG.merge(a, a)) === J(a) && J(PG.merge(m1, m1)) === J(m1) && J(PG.merge(m1, a)) === J(m1), 'merge(a, a) equals a, and merging a copy that is already in changes nothing');
  ok(J(a) === ca && J(b) === cb, 'merge never changes the copies it is given');
  // a tie: the same dates, different contents. The answer must still not depend on the order
  const x = PG.blank('sixes'), y = PG.blank('sixes'); x.ach.q = { at: '2026-10-22T00:00:00.000Z', on: 'ball' }; y.ach.q = { at: '2026-10-22T00:00:00.000Z', on: 'award' };
  x.wear = { at: '2026-10-22T00:00:01.000Z', head: 'cap' }; y.wear = { at: '2026-10-22T00:00:01.000Z', head: 'gold' };
  x.tour.stops.a = { 1: { stars: [1, 0, 0], best: '10', at: '2026-10-22T00:00:02.000Z' } }; y.tour.stops.a = { 1: { stars: [1, 1, 0], best: '12', at: '2026-10-22T00:00:02.000Z' } };
  ok(J(PG.merge(x, y)) === J(PG.merge(y, x)), 'a tie on the date still merges the same both ways');
  ok(J(PG.merge(null, a).tour) === J(PG.merge(a, PG.blank('sixes')).tour) && J(PG.merge(a, {})) === J(PG.merge({}, a)), 'an empty or missing copy changes nothing'); }

// ---- the size limit: a save cannot grow without end ----
{ const big = PG.blank('smash'), at = i => new Date(Date.parse('2026-01-01T00:00:00Z') + i * 6e4).toISOString();
  for (let i = 0; i < 600; i++) { big.ach['a' + i] = { at: at(i), on: 'match' }; big.have['u' + i] = { at: at(i), from: 'ach:a' + i }; big.tour.titles.push({ season: i + 1, at: at(i) }); }
  for (let s = 1; s <= 300; s++) for (let k = 0; k < 12; k++) (big.tour.stops['s' + k] = big.tour.stops['s' + k] || {})[s] = { stars: [1, 1, 1], best: '7-6 6-7 7-6', at: at(s) };
  for (let c = 0; c < 60; c++) { big.seen['c' + c] = {}; for (let k = 0; k < 300; k++) big.seen['c' + c]['k' + k] = k; }
  big.tour.season = 300;
  const L = PG.clean(big, 'smash'), n = J(L).length, M = PG.merge(big, PG.blank('smash'));
  ok(Object.keys(L.ach).length === PG.LIMITS.ach && Object.keys(L.have).length === PG.LIMITS.have && L.tour.titles.length === PG.LIMITS.titles && Object.keys(L.seen).length === PG.LIMITS.counters && Object.keys(L.seen.c0).length === PG.LIMITS.keys, `the limits hold: ${PG.LIMITS.ach} achievements, ${PG.LIMITS.have} unlocks, ${PG.LIMITS.titles} titles, ${PG.LIMITS.counters} counters of ${PG.LIMITS.keys}`);
  ok(Object.keys(L.tour.stops.s0).join() === Array.from({ length: 20 }, (_, i) => String(281 + i)).join() && L.ach.a0 && !L.ach.a599 && L.tour.season === 300, 'the stop records of the last 20 seasons stay, and the earliest achievements stay');
  ok(n < PG.LIMITS.bytes && J(M) === J(L) && J(PG.merge(L, L)) === J(L), `a save at every limit is ${(n / 1024).toFixed(0)} KB, under ${PG.LIMITS.bytes / 1024} KB; a merge keeps the limit`); }

// ---- the hand-over: a save that moved from an old address before this module loaded waits in mms.pending.progress.<game> ----
{ const here = mem(), old = PG.create({ game: 'sixes', backend: mem(), defs, now }), mine = PG.create({ game: 'sixes', backend: here, defs, now });
  old.recordStop('a', { won: true, goal: true }); old.award('six'); mine.award('any'); mine.wear('bat', 'base');
  here(PG.PENDING('sixes'), J(old.state())); const want = J(PG.merge(mine.state(), old.state()));
  const P2 = PG.create({ game: 'sixes', backend: here, defs, now });
  ok(PG.PENDING('sixes') === 'mms.pending.progress.sixes' && J(P2.state()) === want && here(PG.PENDING('sixes')) === null && J(JSON.parse(here('mms.progress.sixes'))) === want, 'a waiting save merges into this one at start with merge(), is saved, and its key is removed');
  ok(P2.has('six') && P2.has('any') && P2.stars('a') === 2 && P2.wearing('bat') === 'base', 'after the hand-over: both copies\' achievements and stars, and this device\'s worn items');
  const fresh = mem(); fresh(PG.PENDING('sixes'), J(old.state())); const P3 = PG.create({ game: 'sixes', backend: fresh, defs, now });
  ok(P3.has('six') && P3.stars('a') === 2 && fresh(PG.PENDING('sixes')) === null, 'a waiting save on a device with no save becomes the save');
  const bad = mem(); bad('mms.progress.sixes', J(mine.state())); bad(PG.PENDING('sixes'), '{not json'); const P4 = PG.create({ game: 'sixes', backend: bad, defs, now });
  ok(J(P4.state()) === J(PG.clean(mine.state(), 'sixes')) && bad(PG.PENDING('sixes')) === null, 'an unreadable waiting save is dropped, and this save stays as it was');
  const none = mem(); PG.create({ game: 'sixes', backend: none, defs, now }); ok(none.map.size === 0, 'with nothing waiting, starting writes nothing'); }

// ---- the fair daily, and the UI parts ----
const src = fs.readFileSync(path.join(__dirname, 'mm-studios-progress.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
ok(!/\.(start|progress|save|leave)\(|serverStore|mms\.daily|Sim\b/.test(src), 'the module never calls the daily store or a sim, so the daily stays the same for everyone');
const ui = fs.readFileSync(path.join(__dirname, 'mm-studios-ui.js'), 'utf8'), exp = (ui.match(/MMStudiosUI = \{([^}]*)\}/) || [, ''])[1].split(',').map(x => x.trim());
ok(['ladder', 'achievements', 'locker', 'earned'].every(n => new RegExp(`function ${n}\\(`).test(ui)) && J(exp.slice(-4)) === J(['ladder', 'achievements', 'locker', 'earned']), 'the UI parts ladder, achievements, locker and earned are at the end of the MMStudiosUI export');

console.log(`\n${pass} passed, ${fail} failed (mm-studios-progress ${PG.VERSION})`);
process.exitCode = fail ? 1 : 0;
