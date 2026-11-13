// node api/field-test.js: the field at the same point (api/_lib/field.js, GET /daily/swing/field). End to end on a real Postgres,
// a database of its own for each run (tools/testdb.js; TEST_DATABASE_URL overrides).
const TDB = require('../tools/testdb.js')('mmstudios_field');
const M = require('../core/mm-studios-core.js');
const Games = require('../core/games.js');
const RU = require('../golf-v3/rules.js');
const HO = require('../golf-v3/holes.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T);
const throwsWith = async (fn, status, code) => { try { await fn(); return false; } catch (e) { return e.status === status && (!code || e.code === code); } };

(async () => {
  await TDB.ready;
  await db.query('select 1');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}/api/v1`;
  const device = () => M.connect({ base, backend: M.memoryBackend() });
  const player = async h => { const d = device(); await d.identity.ensure(); if (h) await d.identity.setHandle(h); return d; };
  const pid = d => d.identity.player().id;
  const g = Games.get('swing'), R = RU.round(T, 'daily'), holes = R.holes, pars = holes.map(id => HO.hole(id).par);
  // a Daily record after n holes (n < 3: a ranked round in progress, as its progress record; or left early)
  const rec = (strokes, o = {}) => { const n = strokes.length, total = strokes.reduce((a, b) => a + b, 0), par = pars.slice(0, n).reduce((a, b) => a + b, 0);
    return { key: T, mode: 'daily', holes, pars: pars.slice(0, n), strokes, putts: strokes.map(() => 1), total, par, toPar: total - par, puttsTotal: n, level: o.level || 'intermediate', ...(o.abandoned ? { abandoned: true } : {}) }; };
  const put = (d, r, status, day) => db.one(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ('swing', $1, $2, $3, $4, $5, $6, $7, now()) returning id`,
    [day || T, pid(d), status, Games.divisionOf('swing', r) || '', Math.round(g.rankKey(r)), g.summary(r), r]);
  const field = (d, qs) => d.request('GET', '/daily/swing/field?' + qs);

  // the field: A -1, B +1, C 0 (in progress after 2 holes), D left after hole 1 (+2), E yesterday, F at another level (Swing has one
  // board for every level, so F counts)
  const A = await player('Alba_Tross'), B = await player('Bogey_Man'), C = await player('Chip_Shot'), D = await player('Duff_Daddy'), E = await player('Early_Bird'), F = await player('Fore_Score');
  const P = await player('Pin_High'), Q = device(); await Q.identity.ensure();
  await put(A, rec([pars[0] - 1, pars[1], pars[2]]), 'verified');
  await put(B, rec([pars[0], pars[1] + 1, pars[2]]), 'submitted');
  await put(C, rec([pars[0] + 1, pars[1] - 1]), 'started');
  await put(D, rec([pars[0] + 2], { abandoned: true }), 'abandoned');
  await put(E, rec([pars[0] - 2, pars[1], pars[2]]), 'verified', Y);
  await put(F, rec([pars[0] - 3, pars[1], pars[2]], { level: 'elite' }), 'verified');
  await db.query('insert into friends (player_id, friend_id) values ($1, $2), ($1, $3)', [pid(P), pid(B), pid(C)]);

  // after hole 1
  let f = await field(P, 'through=1&toPar=0');
  ok(f.n === 5 && f.division === 'all', 'hole 1: five golfers through it today (A, B, C, D, F; not yesterday): ' + f.n);
  ok(JSON.stringify(f.hist) === JSON.stringify([{ toPar: -3, n: 1 }, { toPar: -1, n: 1 }, { toPar: 0, n: 1 }, { toPar: 1, n: 1 }, { toPar: 2, n: 1 }]), 'hole 1: the spread of scores to par ' + JSON.stringify(f.hist));
  ok(f.leader && f.leader.name === 'Fore_Score' && f.leader.toPar === -3 && f.leader.done, 'hole 1: the leader is F at -3, round finished');
  ok(f.me && f.me.place === 3 && f.me.tied === 1 && f.me.behind === 2 && f.me.percentile === 40, 'hole 1: level par is third, tied with one, two behind: ' + JSON.stringify(f.me));
  ok(f.avg.length === 1 && f.avg[0] === Math.round((pars[0] * 5 - 1) / 5 * 10) / 10, 'hole 1: the field average for the hole ' + f.avg);
  ok(f.friends.map(x => `${x.name}:${x.toPar}:${x.done}`).join() === 'Bogey_Man:0:true,Chip_Shot:1:false', 'hole 1: the two friends, best first, the one in progress marked: ' + JSON.stringify(f.friends));
  ok(f.friends.every(x => x.strokes.length === 1), 'hole 1: a friend row has only hole 1, no later hole');

  // after hole 2: D (left after hole 1) drops out; C (in progress) is through it
  f = await field(P, 'through=2&toPar=1');
  ok(f.n === 4 && f.leader.toPar === -3, 'hole 2: four through it (D left after hole 1); the leader still -3');
  ok(f.me.place === 4 && f.me.tied === 1, 'hole 2: +1 is fourth (F -3, A -1, C 0 ahead), tied with B');
  // after hole 3: only the finished rounds
  f = await field(P, 'through=3');
  ok(f.n === 3 && !f.me, 'hole 3: three finished rounds (C is still on hole 3); no place without toPar');

  // the asking player's own attempt
  ok((await field(Q, 'through=1')).n === 5, 'a player with no attempt today sees the same field');
  const own = await put(P, rec([pars[0] - 1]), 'started');
  f = await field(P, 'through=1&toPar=-1');
  ok(f.n === 5, 'a player in a round is not in his own field: ' + f.n);
  ok(own && f.me.place === 2 && f.me.tied === 1, 'the player at -1 is second, tied with A');

  // no token works (a page that has not signed in)
  const r = await fetch(base + '/daily/swing/field?through=1&toPar=0').then(x => x.json());
  ok(r.n === 6 && r.friends.length === 0, 'no token: the field without friends');
  // bad requests
  ok(await throwsWith(() => field(P, 'through=0'), 400, 'bad_through'), 'through 0 is refused');
  ok(await throwsWith(() => field(P, 'through=4'), 400, 'bad_through'), 'through past the last hole is refused');
  ok(await throwsWith(() => field(P, 'through=1&toPar=x'), 400, 'bad_to_par'), 'a toPar that is not a number is refused');
  ok(await throwsWith(() => field(P, 'through=1&division=pro_am'), 400, 'bad_division'), 'an unknown division is refused');
  ok(await throwsWith(() => field(P, 'through=1&key=today'), 400, 'bad_key'), 'a key that is not a day is refused');
  ok(await throwsWith(() => P.request('GET', '/daily/smash/field?through=1'), 404, 'no_field'), 'a game with no splitAt has no field');

  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(async e => { console.error(e); try { await db.end(); await TDB.drop(); } catch (x) {} process.exit(1); });
