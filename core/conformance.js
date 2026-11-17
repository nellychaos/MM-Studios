// node core/conformance.js: every rule a game must keep when it uses mm-studios-core (same PASS/FAIL style as the game tests).
// Also proves the core matches Scout Smash's daily.js today, so Smash can switch with no change for players.
const path = require('path');
const M = require('./mm-studios-core.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const mem = () => { const m = new Map(); const fn = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; m.set(k, String(v)); }; fn.map = m; return fn; };
const addDays = (key, n) => new Date(Date.parse(key) + n * 864e5).toISOString().slice(0, 10);

// ---- days ----
ok(M.dayNo('2026-10-20', '2026-10-20') === 1 && M.dayNo('2026-10-20', '2026-11-20') === 32, 'Daily #1 is the launch day; one month later is #32');
ok(M.prevKey('2027-01-01') === '2026-12-31' && M.prevKey('2028-03-01') === '2028-02-29', 'previous day crosses years and leap days');
ok(M.dateKey(new Date('2026-10-21T23:59:59Z')) === '2026-10-21' && M.dateKey(new Date('2026-10-22T00:00:00Z')) === '2026-10-22', 'the day turns at 00:00 UTC');
{ const a = M.daily({ game: 'sixes', launch: '2026-09-01' }).pick('2026-10-21'), b = M.daily({ game: 'smash', launch: '2026-10-20' }).pick('2026-10-21');
  ok(a.seed !== b.seed && a.h !== b.h, 'two games get different seeds on the same day'); }

// ---- the same results as Scout Smash today ----
let Smash = null, SmashSim = null, SmashC = null;
try { Smash = require(path.join(__dirname, '../smash/daily.js')); SmashC = require(path.join(__dirname, '../smash/config.js')); SmashSim = require(path.join(__dirname, '../smash/sim.js')); } catch (e) { console.log('SKIP Smash compatibility checks (smash/ not found)'); }
if (Smash) {
  let same = 0; for (let i = 0; i < 300; i++) { const s = 'x' + i + '-' + (i * 7919); if (M.hash(s) === Smash.hash(s)) same++; }
  ok(same === 300, `hash matches Smash daily.js (${same}/300)`);
  // Smash's own pools: a dated list once Smash adopts it, else its single pool from launch
  const smashPools = SmashC.daily.pools || [{ from: Smash.LAUNCH, pool: SmashC.daily.pool, surfaces: SmashC.daily.surfaces }];
  const D = M.daily({ game: 'smash', launch: Smash.LAUNCH, seedSalt: 'seed-' });
  let eq = 0; for (let i = 0; i < 400; i++) { const key = addDays('2026-10-20', i), a = Smash.pick(SmashC, key), P = D.pick(key);
    const sp = M.Games.datedPool(smashPools, key), b = { key, no: P.no, opp: sp.pool[P.h % sp.pool.length], surface: sp.surfaces[(P.h >>> 8) % sp.surfaces.length], seed: P.seed, firstServer: (P.h >>> 16) & 1 };
    if (JSON.stringify(a) === JSON.stringify(b)) eq++; }
  ok(eq === 400, `daily pick (number, opponent, surface, seed, first server) matches Smash for 400 days (${eq}/400)`);
  const r1 = M.rng(20261020), r2 = SmashSim.rng(20261020); let rs = 0; for (let i = 0; i < 1000; i++) if (r1() === r2()) rs++;
  ok(rs === 1000, `rng matches the Smash sim (${rs}/1000)`);
  // storage: Smash device records from before the platform move into the shared store once; old keys stay
  const be = mem(), rec = k => ({ key: k, no: Smash.pick(SmashC, k).no, won: true, score: [7, 4], log: [0, 0, 1, 0], oppName: 'Steffi Grass', surfaceLabel: 'Grass', helper: 'Off' });
  Smash.save(be, rec('2026-10-20')); Smash.save(be, rec('2026-10-21'));
  const L = M.localStore({ game: 'smash', backend: be });
  ok(L.record('2026-10-21') && L.record('2026-10-21').score[0] === 7 && L.streak('2026-10-21') === 2, 'Smash records from before the platform move into mms.daily.smash, streak 2');
  ok(be('sm_daily') && be('mms.migrated.smash'), 'the old sm_daily key stays in place and the move happens once');
  const r = rec('2026-10-21'), text = M.share.text({ title: 'Scout Smash', no: r.no, mode: 'Tiebreak', context: `${r.oppName} \u00B7 ${r.surfaceLabel}`, result: `Won ${r.score[0]}-${r.score[1]} \u00B7 helper ${r.helper}`, strip: M.share.strip(r.log), url: SmashC.daily.shareUrl });
  ok(text === Smash.shareText(SmashC, r), 'share text has the same shape as Smash today');
}

// ---- one ranked attempt: first-started (decided 2026-10-21) ----
(async () => {
  let t = Date.parse('2026-10-21T10:00:00Z'); const now = () => t;
  { const S = M.localStore({ game: 't1', backend: mem(), now });
    const a = await S.start('2026-10-21'), b = await S.start('2026-10-21');
    ok(a.ranked && !b.ranked && S.state('2026-10-21') === 'live', 'first-started: the first start is ranked, a second start is practice');
    await S.save({ key: '2026-10-21', won: false, score: [3, 7] }); await S.save({ key: '2026-10-21', won: true, score: [7, 0] });
    ok(S.record('2026-10-21').score[0] === 3 && S.state('2026-10-21') === 'done', 'a practice result never replaces the ranked one'); }
  { const S = M.localStore({ game: 't2', backend: mem(), now });
    await S.start('2026-10-21'); S.progress({ key: '2026-10-21', won: false, score: [2, 5] });
    t += 29 * 6e4; ok(S.state('2026-10-21') === 'live', 'an open attempt is still live after 29 minutes');
    t += 2 * 6e4; ok(S.state('2026-10-21') === 'done' && S.record('2026-10-21').abandoned && S.record('2026-10-21').score[1] === 5, 'after 30 minutes an abandoned attempt closes as it stood');
    ok(S.streak('2026-10-21') === 1, 'an abandoned daily still counts as a day played for the streak'); }
  { const S = M.localStore({ game: 't3', backend: mem(), now });
    await S.start('2026-10-21'); t += 31 * 6e4; ok(S.record('2026-10-21') && S.record('2026-10-21').abandoned, 'an attempt quit before any point closes as abandoned'); }
  // ---- first-completed (the old rule, still available) ----
  { const S = M.localStore({ game: 't4', backend: mem(), rule: 'first-completed', now });
    const a = await S.start('2026-10-21'), b = await S.start('2026-10-21');
    ok(a.ranked && b.ranked, 'first-completed: restarts stay ranked until one finishes');
    await S.save({ key: '2026-10-21', score: [7, 1] }); ok(!(await S.start('2026-10-21')).ranked, 'first-completed: after a finish, starts are practice'); }
  // ---- streaks ----
  { const S = M.localStore({ game: 't5', backend: mem(), now }), d0 = '2026-10-01';
    for (let i = 0; i < 5; i++) await S.save({ key: addDays(d0, i) });
    ok(S.streak(addDays(d0, 4)) === 5 && S.streak(addDays(d0, 5)) === 5, 'five days in a row: streak 5, still shown the next day');
    ok(S.streak(addDays(d0, 6)) === 0, 'a missed day shows streak 0');
    await S.save({ key: addDays(d0, 7) }); ok(S.streak(addDays(d0, 7)) === 1, 'playing after a gap starts again at 1');
    ok(S.history(3).map(r => r.key).join() === [addDays(d0, 7), addDays(d0, 4), addDays(d0, 3)].join(), 'history lists the newest day first'); }
  // ---- Sixes: the old streak carries into the platform ----
  { const be = mem(); be('ss_streak', '6'); be('ss_streak_day', '2026-10-20');
    const S = M.localStore({ game: 'sixes', backend: be, now });
    ok(S.streak('2026-10-21') === 6, 'a 6-day Sixes streak from before the platform still shows the next day');
    await S.save({ key: '2026-10-21', runs: 20, wkts: 0, balls: 12 });
    ok(S.streak('2026-10-21') === 7, 'playing today joins the old Sixes streak: 7');
    ok(S.streak('2026-10-23') === 0, 'a missed day ends it'); }
  // ---- one streak across all MM Studios games on the device ----
  { const be = mem(); await M.localStore({ game: 'smash', backend: be, now }).save({ key: '2026-10-19' });
    await M.localStore({ game: 'sixes', backend: be, now }).save({ key: '2026-10-20' }); await M.localStore({ game: 'smash', backend: be, now }).save({ key: '2026-10-21' });
    ok(M.studioStreak(be, '2026-10-21') === 3, 'the MM Studios streak counts days with any daily: 3'); }
  // ---- the game registry: one definition of rank, summary and checks ----
  { const G = M.Games.get('smash'), k = r => G.rankKey(r);
    const r74 = { won: true, score: [7, 4], log: [0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0], stats: { errors: 2 } }, r75 = { won: true, score: [7, 5], stats: { errors: 0 } }, r57 = { won: false, score: [5, 7] };
    ok(k({ won: true, score: [7, 1], log: [0], abandoned: true }) < k(r57) + 1e6 && k({ won: true, score: [7, 1], abandoned: true, log: [0] }) < 1e6, 'Smash: a go left early never ranks as a win, whatever its record says');
    ok(k(r74) > k(r75) && k(r75) > k(r57) && k({ abandoned: true }) === 0, 'Smash ranks wins, then the margin, then fewer errors; a quit with no point ranks last');
    ok(k({ won: true, score: [7, 5], stats: { errors: 1 } }) > k({ won: true, score: [7, 5], stats: { errors: 4 } }), 'Smash: with the same score, fewer unforced errors rank higher');
    ok(G.check(r74).length === 0 && G.check({ won: true, score: [7, 6] }).includes('not a finished tiebreak') && G.check({ won: true, score: [9, 7] }).length === 0, 'Smash checks: 7-4 and 9-7 are finished tiebreaks, 7-6 is not');
    ok(M.Games.divisionOf('smash', { helper: 'Off' }) === 'pro' && M.Games.divisionOf('smash', { helper: 'Coach' }) === 'assisted' && M.Games.divisionOf('sixes', { helper: 'Light' }) === 'pro' && M.Games.divisionOf('sixes', { helper: 'Hints' }) === 'assisted', 'helper levels map to the Pro and Assisted boards in both games');
    const X = M.Games.get('sixes'), x = { runs: 23, wkts: 1, balls: 12, log: [4, 6, 0, 1, 'W', 6, 0, 2, 0, 4, 0, 0] };
    ok(X.rankKey({ runs: 23, wkts: 1 }) > X.rankKey({ runs: 23, wkts: 2 }) && X.rankKey({ runs: 24, wkts: 3 }) > X.rankKey({ runs: 23, wkts: 0 }), 'Sixes ranks runs, then fewer wickets');
    ok(X.summary({ runs: 4, wkts: 0, balls: 1 }) === '4/0 off 1 ball' && X.subline({ runs: 4, wkts: 0, balls: 1 }) === 'off 1 ball' && X.result({ runs: 10, wkts: 1, balls: 12 }) === '10 for 1 off 12 balls', 'Sixes says 1 ball, 12 balls');
    ok(X.check(x).length === 0 && X.check(Object.assign({}, x, { runs: 30 })).length === 1 && X.check({ runs: 90, wkts: 0, balls: 12 }).length === 1, 'Sixes checks the ball log against the score');
    ok(X.check({ runs: 10, wkts: 1, balls: 7, log: [4, 0, 'W', 6, 0, 0, 0] }).includes('the innings is not finished') && X.check({ runs: 10, wkts: 3, balls: 7, log: [4, 'W', 'W', 6, 0, 0, 'W'] }).length === 0, 'Sixes: an innings ends at 12 balls or 3 wickets');
    const ro = { runs: 13, wkts: 1, balls: 12, log: [4, 0, 'W2', 6, 0, 0, 0, 1, 0, 0, 0, 0] }; // a run-out after 2 completed runs
    ok(X.check(ro).length === 0 && X.strip(ro) === '4 . W2 6 . . . 1 . . . .' && X.check(Object.assign({}, ro, { runs: 11 })).includes('the ball log does not match the score'), 'Sixes: a run-out "W2" keeps its 2 runs; the strip shows W2');
    ok(X.check({ runs: 12, wkts: 0, balls: 12, log: [12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }).length === 0 && X.check({ runs: 6, wkts: 0, balls: 12, log: ['x', 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }).includes('a ball in the log is not a score'), 'Sixes: a 12 off one ball is one entry; a bad entry is caught');
    const days = []; for (let i = 0; i < 60; i++) days.push(M.Games.today('sixes', addDays('2026-10-21', i)));
    ok(days.every(d => X.daily.grounds.includes(d.ground) && X.daily.attacks.includes(d.attack) && d.context === X.places[d.ground].label + ' ' + X.places[d.ground].format) && new Set(days.map(d => d.ground)).size === 3 && new Set(days.map(d => d.attack.join())).size === 5,
      `Sixes Daily Field: the date fixes the ground and the attack (today ${days[0].context}, ${days[0].attack.join(' and ')})`); }
  if (SmashC) { const g = M.Games.get('smash');
    const smashPools = SmashC.daily.pools || [{ from: g.launch, pool: SmashC.daily.pool, surfaces: SmashC.daily.surfaces }];
    const norm = ps => JSON.stringify(ps.map(p => [p.from, p.pool, p.surfaces]));
    ok(norm(g.daily.pools) === norm(smashPools), 'the registry daily pools (with their dates) match smash/config.js');
    ok(g.daily.pools.every((p, i) => i === 0 ? p.from <= g.launch : p.from > g.daily.pools[i - 1].from) && g.daily.pools.every(p => p.pool.every(id => g.cast[id])), 'Smash pools start on or before launch, run in date order, and name only cast members');
    { // a dated pool change never changes a day before its date
      const add = { from: '2026-10-26', pool: g.daily.pools[0].pool.concat(['furry', 'chewitt']), surfaces: g.daily.pools[0].surfaces };
      const g2 = Object.assign({}, g, { daily: { pools: g.daily.pools.concat([add]) }, cast: Object.assign({}, g.cast, { furry: 'New One', chewitt: 'New Two' }) });
      const D2 = M.daily('smash'); let sameBefore = 0, newAfter = 0, before = 0;
      for (let i = 0; i < 90; i++) { const key = addDays('2026-10-20', i), P = D2.pick(key), a = g.describe(P), b2 = g2.describe(P);
        if (key < add.from) { before++; if (JSON.stringify(a) === JSON.stringify(b2)) sameBefore++; } else if (['furry', 'chewitt'].includes(b2.opp)) newAfter++; }
      ok(sameBefore === before && newAfter > 0, `adding opponents from 2026-10-26 keeps all ${before} earlier dailies and brings the new ones in after (${newAfter} days in 84)`); }
    ok(Object.entries(g.cast).every(([id, n]) => SmashC.opponents[id] && SmashC.opponents[id].name === n) && Object.entries(g.places).every(([id, p]) => SmashC.surfaces[id].label === p.label && SmashC.surfaces[id].city === p.city), 'the registry names and places match smash/config.js');
    let same = 0; for (let i = 0; i < 100; i++) { const key = addDays('2026-10-20', i), a = Smash.pick(SmashC, key), b = M.Games.today('smash', key); if (a.opp === b.opp && a.surface === b.surface && a.seed === b.seed && a.firstServer === b.firstServer) same++; }
    ok(same === 100, `the registry describes the same Smash daily as daily.js (${same}/100): today ${M.Games.today('smash', '2026-10-21').headline}, ${M.Games.today('smash', '2026-10-21').context}`); }
  { // the Sixes bowler names match the game's own tables (sixes/prototype/src/formats.js); its venue ids map to the registry grounds
    let src = null; try { src = require('fs').readFileSync(path.join(__dirname, '../sixes/prototype/src/formats.js'), 'utf8'); } catch (e) { console.log('SKIP Sixes bowler names (sixes/ not found)'); }
    if (src) { const X = M.Games.get('sixes'), obj = name => { const m = new RegExp(name + ' = \\{([\\s\\S]*?)\\n\\};').exec(src); return m ? m[1] : ''; };
      const base = Object.fromEntries([...obj('BOWLER_PUNS').matchAll(/(\w+): '([^']+)'/g)].map(m => [m[1], m[2]]));
      const GROUND = { subcontinent: 'kolkata', english: 'nw8', aussie: 'mcg' }, at = {};
      for (const m of obj('VENUE_PUNS').matchAll(/(\w+): \{([^}]*)\}/g)) at[GROUND[m[1]]] = Object.fromEntries([...m[2].matchAll(/(\w+): '([^']+)'/g)].map(x => [x[1], x[2]]));
      const sorted = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k] && typeof o[k] === 'object' ? JSON.parse(sorted(o[k])) : o[k]])); // key order does not matter
      ok(sorted(base) === sorted(X.cast) && sorted(at) === sorted(X.castAt), 'the registry Sixes bowlers match sixes/prototype/src/formats.js (in any order)');
      const t = M.Games.today('sixes', '2026-10-22'); ok(t.bowlers.split(' and ').length === 2, `today's Sixes attack has names: ${t.context}, ${t.bowlers}`); } }
  { const M2 = Object.keys(M.Games.GAMES).every(id => { const g = M.Games.get(id); return ['rankKey', 'summary', 'context', 'result', 'strip', 'check', 'minSeconds', 'describe', 'headline', 'subline', 'dayState'].every(f => typeof g[f] === 'function') && g.launch && g.name && g.mode; });
    ok(M2, 'every game in the registry defines launch, name, mode, rankKey, summary, context, result, strip, check and minSeconds'); }
  // ---- a static build with no API: every rule runs on the device ----
  for (const [label, conn] of [
    ['local mode (base: false)', M.connect({ base: false, backend: mem() })],
    ['a static host (HTML 404 on /api)', M.connect({ backend: mem(), fetch: async () => ({ ok: false, status: 404, json: async () => { throw new Error('not JSON'); } }) })],
  ]) {
    const S = M.serverStore({ game: 'smash', conn, now }), key = '2026-10-21';
    const p = await conn.identity.ensure(), a = await S.start(key), b = await S.start(key);
    await S.save({ key, won: true, score: [7, 3], log: [0, 0, 1, 0, 1, 0, 1, 0, 0, 0] });
    const res = await S.result(key);
    ok(p === null && a.ranked && !b.ranked && S.record(key).score[0] === 7 && S.streak(key) === 1 && res === null && conn.noApi,
      `${label}: no player id, the first start is ranked, a second is practice, the result and streak stay on the device`);
    ok(!conn.backend('mms.outbox') || JSON.parse(conn.backend('mms.outbox')).length === 0, `${label}: nothing waits in the outbox`);
    ok(M.share.percentileLine(res, conn) === 'Saved on this device. Boards are not in this build yet.', `${label}: the result says ${M.share.percentileLine(res, conn)}`);
    let code = null; try { await conn.social.board('smash'); } catch (e) { code = e.code; } ok(code === 'no_api', `${label}: a board call says no_api, so the board screen can say so`);
  }
  { // after the first "no API" answer, a page stops asking (a static host is not probed on every screen)
    let calls = 0; const conn = M.connect({ backend: mem(), fetch: async () => { calls++; return { ok: false, status: 501, json: async () => { throw new Error('not JSON'); } }; } });
    await conn.identity.ensure(); const S = M.serverStore({ game: 'smash', conn, now }); await S.sync('2026-10-21'); await S.start('2026-10-21'); try { await conn.social.board('smash'); } catch (e) { /* no_api */ }
    ok(calls === 1 && conn.noApi, `a static host gets one probe per page, then none (${calls} request)`); }
  // ---- the server's answer is there in the same tick as save (a game may draw its result at once: Swing, social review 2026-11-17) ----
  { const sent = [], fake = async (url, init) => { const path = url.replace(/^\/api\/v1/, ''), m = init.method; sent.push(m + ' ' + path);
      const body = path === '/players' ? { id: 'p1', token: 'tok', friendCode: 'FC12ABCD' } : /\/start$/.test(path) ? { ranked: true, attemptId: 'att1' }
        : /\/submit$/.test(path) ? (await new Promise(r => setTimeout(r, 5)), { status: 'verified', rank: 2, total: 5, percentile: 75 }) : {};
      return { ok: true, status: 200, json: async () => body }; };
    for (const game of ['swing', 'smash', 'sixes']) {
      const conn = M.connect({ backend: mem(), fetch: fake }), S = M.serverStore({ game, conn, now }), key = '2026-10-21';
      const st = await S.start(key), rec = { key, won: true, score: [7, 3], total: 12, toPar: 0, log: [0, 1] };
      const saving = S.save(rec, { inputs: [{ t: 1 }], clientVersion: 'test' }); // not awaited: the result is drawn now
      const onDevice = !!S.record(key), drawn = S.result(key), res = await drawn; await saving;
      ok(st.ranked && onDevice && res && res.status === 'verified' && res.percentile === 75 && sent.filter(x => x === `POST /daily/${game}/submit`).length === 1,
        `${game}: a result drawn in the same tick as save gets the server's answer (${res ? 'beat ' + res.percentile + '%' : 'nothing'}), and the record is on the device in that tick`);
      ok(!/Saved on this device/.test(M.share.percentileLine(res, conn)), `${game}: the same-tick result line is the server's: ${M.share.percentileLine(res, conn)}`);
    }
    // offline: the same-tick result is still null and the go waits in the outbox, as before
    const be = mem(); let up = true; const flaky = async (url, init) => { if (!up && /submit$/.test(url)) throw new Error('down'); return fake(url, init); };
    const conn = M.connect({ backend: be, fetch: flaky }), S = M.serverStore({ game: 'swing', conn, now }), key = '2026-10-21';
    await S.start(key); up = false; const saving = S.save({ key, total: 12, toPar: 0 }, { inputs: [] }), r0 = await S.result(key); await saving;
    ok(r0 === null && JSON.parse(be('mms.outbox')).length === 1, 'offline: the same-tick result is null and the go waits in the outbox');
    // a practice round (no ranked go) has no server answer and stays on the device
    const S2 = M.serverStore({ game: 'swing', conn: M.connect({ backend: mem(), fetch: fake }), now }); const s2 = S2.save({ key, total: 13 }); ok((await S2.result(key)) === null && !!(await s2), 'a practice save has no server answer'); }
  // ---- leaving a ranked go ends it at once, as it stood (decided 2026-10-22) ----
  { const be = mem(), key = '2026-10-21';
    const S = M.serverStore({ game: 'smash', conn: M.connect({ base: false, backend: be }), now });
    await S.start(key); S.progress({ key, won: false, score: [2, 4], log: [0, 1, 1, 0, 1, 1] });
    ok(S.running(key) && S.state(key) === 'live', 'a ranked go started in this page is running');
    const S2 = M.serverStore({ game: 'smash', conn: M.connect({ base: false, backend: be }), now });
    ok(!S2.running(key) && S2.state(key) === 'live', 'after a reload the go is still live but not running in the new page');
    const rec = S2.leave(key);
    ok(rec.abandoned && rec.score.join('-') === '2-4' && S2.state(key) === 'done' && !S.running(key) === false, 'leaving ends it now, as it stood: ' + M.Games.get('smash').summary(rec));
    ok(!(await S2.start(key)).ranked && S2.streak(key) === 1, 'after leaving, a new go is practice and the day counts for the streak'); }
  // ---- touch input: the whole pointer stream with each sample's own time (mm-studios-input.js; tools/touch.test.js measures the games) ----
  { const MI = require('./mm-studios-input.js'), T = performance.now(), ev = (t, x, list) => Object.assign({ timeStamp: t, clientX: x, clientY: 0 }, list ? { getCoalescedEvents: () => list } : {});
    const P = [[T, 0, 0]], map = (c, t) => [t, c.clientX, c.clientY];
    const last = MI.append(P, ev(T + 16, 3, [ev(T + 8, 1), ev(T + 12, 2), ev(T + 16, 3)]), map);
    ok(P.length === 4 && P[1][0] === T + 8 && P[3][1] === 3 && last === T + 16, 'input: every coalesced sample is kept, each with its own time');
    MI.append(P, ev(T + 24, 4), map); ok(P.length === 5 && P[4][0] === T + 24, 'input: without getCoalescedEvents the event itself is the sample, with its own time');
    MI.append(P, ev(T + 20, 5, [ev(T + 20, 5), ev(T + 30, 6)]), map); ok(P[5][0] === T + 24 && P[6][0] === T + 30, 'input: times never run backwards');
    MI.append(P, ev(T + 900, 7), map, { keepMs: 100 }); ok(P[0][0] >= T + 800 || P.length === 2, 'input: the list keeps a time span, not a count');
    ok(Math.abs(MI.evTime({ timeStamp: 1e12 }) - performance.now()) < 50 && MI.upTime([[T + 50, 0, 0]], { timeStamp: T + 40 }) === T + 50, 'input: a time stamp on another clock falls back to the handler; the release is never before the last sample'); }
  // ---- the guided first match: the step runner (mm-studios-guide.js) ----
  { const Gd = require('./mm-studios-guide.js'), be = mem(), steps = [{ id: 'move', target: 2 }, { id: 'card', target: 0 }, { id: 'swing', target: 1 }];
    const R = Gd.runner({ key: 'mms.guide.test', steps, store: be }); // a core storage function works as the store
    ok(R.status() === 'new' && R.begin().id === 'move' && R.status() === 'part', 'a new guide starts at step 1 and is part done');
    R.mark(); ok(!R.met() && R.count() === 1, 'one mark of two is not enough'); R.mark(); ok(R.met() && !R.mark(), 'two marks meet the target; a third changes nothing');
    ok(R.next().id === 'card' && JSON.parse(be('mms.guide.test')).step === 1, 'the next step saves at once');
    const R2 = Gd.runner({ key: 'mms.guide.test', steps, store: be }); ok(R2.begin().id === 'card' && R2.index() === 1, 'after a reload the guide carries on from the saved step');
    ok(R2.skip().id === 'swing' && R2.state.skipped.includes('card'), 'a skipped step is recorded');
    for (let i = 0; i < 8; i++) R2.miss(); ok(R2.nudge(), 'after 8 misses the Skip button asks for attention');
    R2.mark(); ok(R2.next() === null && R2.status() === 'done', 'the last step finishes the guide');
    ok(R2.begin(true).id === 'move' && R2.status() === 'part', 'a replay starts again from step 1');
    be('mms.guide.bad', '{not json'); ok(Gd.runner({ key: 'mms.guide.bad', steps, store: be }).status() === 'new', 'a broken save starts fresh');
    ok(typeof Gd.ghost.swipe === 'function' && typeof Gd.card === 'function' && globalThis.MMStudiosGuide === globalThis.MMGuide, 'the ghost drawings and the card are there; MMGuide is an alias'); }
  // ---- daily stats (dailyStats, store.stats) ----
  { const be = mem(), S = M.localStore({ game: 'smash', backend: be, now }), sm = (k, w, ab) => ({ key: k, won: w, score: w ? [7, 3] : [4, 7], log: [0], abandoned: ab, stats: { errors: 2 } });
    for (const [k, w, ab] of [['2026-10-01', true], ['2026-10-02', false], ['2026-10-03', false, true], ['2026-10-05', true], ['2026-10-06', true], ['2026-10-07', false], ['2026-10-08', true]]) await S.save(sm(k, w, ab));
    const st = S.stats('2026-10-08');
    ok(st.played === 7 && st.wins === 4 && st.rate === 57 && st.current === 4 && st.longest === 4, `Smash stats: 7 played, 4 won (${st.rate}%), streak ${st.current}, longest ${st.longest}`);
    ok(st.cal.length === 30 && st.cal[29].key === '2026-10-08' && st.cal[29].state === 'won' && st.cal.find(c => c.key === '2026-10-03').state === 'left' && st.cal.find(c => c.key === '2026-10-04').state === 'none', 'the calendar runs 30 days to today: won, lost, left early, none');
    ok(st.best && st.best.key === '2026-10-01', 'the best go uses the registry rank: the first 7-3 (ties keep the earlier day)');
    const X = M.localStore({ game: 'sixes', backend: be, now }); await X.save({ key: '2026-10-08', runs: 30, wkts: 1, balls: 12 });
    const sx = X.stats('2026-10-08'); ok(sx.wins === null && sx.rate === null && sx.cal[29].state === 'played' && sx.best.runs === 30, 'Sixes stats: no wins in a solo innings, a day is played, best by runs');
    const be2 = mem(); be2('ss_streak', '9'); be2('ss_streak_day', '2026-10-07'); const X2 = M.localStore({ game: 'sixes', backend: be2, now }); await X2.save({ key: '2026-10-08', runs: 5, wkts: 3, balls: 6 });
    ok(X2.stats('2026-10-08').current === 10 && X2.stats('2026-10-08').longest === 10, 'stats carry the old Sixes streak, the same as the title screen'); }
  // ---- access settings (MMStudios.access) ----
  { const A = M.access, be = mem();
    ok(A.read(be, { motion: true, text: false, contrast: false }).reduceMotion && !A.read(be, {}).reduceMotion, 'access follows the device until the player picks');
    A.set(be, 'motion', false); ok(!A.read(be, { motion: true }).reduceMotion && A.read(be, {}).chosen.motion, "the player's Off beats the device");
    A.set(be, 'motion', null); ok(A.read(be, { motion: true }).reduceMotion, 'clearing the choice follows the device again');
    const old = mem(); old('sm_text', 'large'); const P = A.read(old, {}); ok(P.largeText && P.textScale === 1.25 && old('mms.access.text') === 'large', 'the old Smash setting moves to mms.access.text once'); }
  { // the design system keeps its contrast (WCAG 2.2) on the worst background: a white scene behind the scrim or the plate
    const A = M.access, css = require('fs').readFileSync(path.join(__dirname, 'brand/mm-studios.css'), 'utf8');
    const tok = n => { const m = new RegExp('--mms-' + n + ':\\s*([^;]+);').exec(css); return m && m[1].trim(); }, alpha = v => +/rgba\([^)]*,\s*([\d.]+)\)/.exec(v)[1];
    const W = '#ffffff', scrim = A.over('#0A0805', alpha(tok('scrim')), W), plate = A.over('#0A0805', alpha(tok('plate')), W), bug = A.over('#0A0805', alpha(tok('bug-plate')), W), cream = '#F2EBE8';
    const r = (f, b) => Math.round(A.ratio(f, b) * 100) / 100, ink3 = tok('ink-3'), BUG3 = '#A0938F';
    const list = [['ink-2 text on the scrim', r('#C2BAB8', scrim), 4.5], ['ink-3 text on a plate', r(ink3, plate), 4.5], ['cream text on a plate', r(cream, plate), 4.5], ['scorebug dim numbers', r(BUG3, bug), 4.5],
      ['Easter Brown on the orange button', r('#0A0805', '#FF5408'), 4.5], ['radio ring on paper', r('#877A78', cream), 3], ['gold star on paper', r('#A86A12', cream), 3], ['brown focus ring on paper', r('#0A0805', cream), 3], ['cocoa text on paper', r('#664D47', cream), 4.5]];
    const bad = list.filter(([, v, need]) => v < need);
    ok(!bad.length, 'contrast holds: ' + list.map(([n, v]) => `${n} ${v}`).join(', ') + (bad.length ? ' | TOO LOW: ' + bad.map(b => b[0]).join(', ') : '')); }
  { const g = M.Games.get('smash'), x = M.Games.get('sixes');
    ok(g.stripText({ log: [0, 1, 0, 0] }) === 'Scout won 3 of 4 points' && x.stripText({ log: [4, 6, 0, 'W', 1, 'W2'] }) === '6 balls: 1 four, 1 six, 2 wickets', 'the result strip has a sentence for screen readers in both games'); }
  // ---- hand-over from an old address (MMStudios.handover) ----
  { const H = M.handover, old = mem(); old('sm_daily', '{"2026-10-20":{"key":"2026-10-20","won":true}}'); old('mms.daily.smash', '{"2026-10-21":{"key":"2026-10-21"}}'); old('mms.player', '{"id":"x","token":"secret"}'); old('mms.outbox', '[1]'); old('ss_streak', '4'); old('other', 'no');
    const keys = [...old.map.keys()], url = H.link('https://mmstudios.games/smash/', H.pack(keys, old));
    const fresh = mem(), seen = {}; fresh('mms.daily.sixes', 'here already'); fresh('ss_streak', '9');
    const loc = { hash: url.slice(url.indexOf('#')), pathname: '/smash/', search: '' }, hist = { replaceState(a, b, u) { seen.url = u; } };
    const r = H.receive({ location: loc, history: hist, backend: fresh, referrer: 'https://scout-smash.vercel.app/' });
    ok(r.moved === 2 && r.kept === 1 && fresh('sm_daily') && fresh('mms.daily.smash') && fresh('ss_streak') === '9' && seen.url === '/smash/', `the hand-over moves the dailies and streaks (${r.moved} moved, ${r.kept} kept as they were) and cleans the address`);
    ok(fresh('mms.player') === null && fresh('mms.outbox') === null && fresh('other') === null, 'the hand-over never moves the player id, the outbox or other keys');
    const f2 = mem(), r2 = H.receive({ location: loc, history: hist, backend: f2, referrer: 'https://evil.example/' }); ok(r2.refused && f2.map.size === 0, 'a hand-over from an unknown address is refused');
    ok(H.receive({ location: { hash: '', pathname: '/', search: '' }, backend: mem() }) === null, 'a page with no hand-over does nothing');
    { const o = mem(); o('mms.audio', '{"vol":0.4,"sound":true,"music":false,"calls":true}'); o('mms_vol', '0.4'); const u = H.link('https://mmstudios.games/smash/', H.pack([...o.map.keys()], o)), n = mem();
      H.receive({ location: { hash: u.slice(u.indexOf('#')), pathname: '/smash/', search: '' }, history: hist, backend: n, referrer: 'https://scout-smash.vercel.app/' });
      ok(JSON.parse(n('mms.audio')).vol === 0.4 && n('mms_vol') === null, 'the hand-over moves the sound settings (mms.audio), and no other audio key'); }
    // the migrated flag never moves, so the new address imports the old sm_daily itself; a dailies map merges by day
    const o2 = mem(); o2('sm_daily', '{"2026-10-19":{"key":"2026-10-19","won":true}}'); o2('mms.migrated.smash', '2026-10-19'); o2('mms.daily.smash', '{"2026-10-20":{"key":"2026-10-20"}}');
    const u2 = H.link('https://mmstudios.games/smash/', H.pack([...o2.map.keys()], o2)), n2 = mem(); n2('mms.daily.smash', '{"2026-10-22":{"key":"2026-10-22"}}');
    H.receive({ location: { hash: u2.slice(u2.indexOf('#')), pathname: '/smash/', search: '' }, history: hist, backend: n2, referrer: 'https://scout-smash.vercel.app/' });
    const days = M.localStore({ game: 'smash', backend: n2, now }).history(10).map(r => r.key).sort().join(', ');
    ok(n2('mms.migrated.smash') !== '2026-10-19' && days === '2026-10-19, 2026-10-20, 2026-10-22', `after a move the new address has every day: ${days}`); }
  { // progress saves move too: on their own, merged with the progress module's merge(), or waiting for it
    const H = M.handover, src = mem(); src('mms.progress.smash', '{"v":1,"game":"smash","ach":{"first":{"at":"2026-10-01"}}}');
    const u = H.link('https://mmstudios.games/smash/', H.pack([...src.map.keys()], src)), loc = { hash: u.slice(u.indexOf('#')), pathname: '/smash/', search: '' }, hist = { replaceState() {} };
    const a = mem(); H.receive({ location: loc, history: hist, backend: a, referrer: 'https://scout-smash.vercel.app/' });
    ok(JSON.parse(a('mms.progress.smash')).ach.first, 'a progress save moves to a new address that has none');
    const b = mem(); b('mms.progress.smash', '{"v":1,"game":"smash","ach":{"other":{"at":"2026-10-02"}}}'); delete globalThis.MMStudiosProgress;
    H.receive({ location: loc, history: hist, backend: b, referrer: 'https://scout-smash.vercel.app/' });
    ok(b('mms.pending.progress.smash') && JSON.parse(b('mms.progress.smash')).ach.other, 'without the progress module, the old save waits in mms.pending.progress.smash');
    let PG = null; try { PG = require('./mm-studios-progress.js'); } catch (e) { /* not on this branch */ }
    if (PG) { globalThis.MMStudiosProgress = PG; const c = mem(); c('mms.progress.smash', '{"v":1,"game":"smash","ach":{"other":{"at":"2026-10-02"}}}');
      H.receive({ location: loc, history: hist, backend: c, referrer: 'https://scout-smash.vercel.app/' }); const m = JSON.parse(c('mms.progress.smash')).ach;
      ok(m.first && m.other && !c('mms.pending.progress.smash'), 'with the progress module loaded, the two saves merge'); } }
  // ---- open clubs (CLUBS.md): the approved list, the picker search, the share line ----
  { const C = M.clubs;
    ok(C.MAX === 3 && C.LIST.length >= 8 && C.LIST.every(c => C.SLUG.test(c.slug) && C.get(c.slug.toUpperCase()) === c), `the club list: ${C.LIST.length} clubs, at most ${C.MAX} each, slugs match ${C.SLUG}`);
    ok(['r-cricket', 'r-cricketgames', 'r-tennis', 'r-10s', 'r-webgames', 'r-playmygame', 'r-indiegaming', 'r-indiedev'].every(s => C.get(s)), 'every subreddit in the launch checklist has a club');
    ok(C.get('cricket') === null && C.get('r-politics') === null && C.get('') === null, 'anything not on the list is no club');
    ok(C.find('r/crick').map(c => c.slug).join() === 'r-cricket,r-cricketgames,r-indiacricket,r-englandcricket' && C.find('/r/10S')[0].slug === 'r-10s', 'the picker search takes "r/crick", "/r/10S" and case');
    const sx = C.find('', 'cricket'), sm = C.find('', 'tennis');
    ok(sx.length === C.LIST.length && sx.slice(0, C.LIST.filter(c => c.sport === 'cricket').length).every(c => c.sport === 'cricket') && sm[0].sport === 'tennis', 'with no search, the picker lists the game\'s sport first (cricket in Sixes, tennis in Smash)');
    ok([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(C.ordinal).join() === '1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,23rd,101st,111th,112th', 'ordinals: 1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 101st 111th 112th');
    const res = { status: 'verified', total: 50, percentile: 80, rank: 11, clubs: [{ slug: 'r-tennis', rank: 5, total: 9 }, { slug: 'r-cricket', rank: 3, total: 41 }, { slug: 'r-10s', rank: 1, total: 1 }, { slug: 'r-gone', rank: 1, total: 8 }] };
    ok(C.best(res).slug === 'r-cricket' && C.line(C.best(res)) === '3rd in r/Cricket today', 'the best club: the best rank among clubs of 2 or more on the list: ' + C.line(C.best(res)));
    ok(C.best({ clubs: [{ slug: 'r-tennis', rank: 2, total: 9 }, { slug: 'r-10s', rank: 2, total: 30 }] }).slug === 'r-10s' && C.best({}) === null && C.line(null) === '', 'a tie goes to the bigger club; no clubs, no line');
    const six = { key: '2026-10-25', no: 5, runs: 23, wkts: 1, balls: 12, venueLabel: 'Lords', log: [4, 6, 0, 1, 'W', 6, 0, 2, 0, 4, 0, 0] };
    const t = M.share.forGame('sixes', six, { result: res, url: 'https://mmstudios.games/sixes/?club=r-cricket' }).split('\n');
    ok(t.length === 5 && t[2] === '23 for 1 off 12 balls \u00B7 beat 80%' && !t.some(l => / in r\//.test(l)), 'the share text has no club line (the clubs left the menus on 2026-11-03):\n' + t.join('\n'));
    ok(!M.share.forGame('sixes', six, { result: Object.assign({}, res, { status: 'submitted' }) }).includes(' today'), 'an unverified result never has the club line');
    const conn = M.connect({ base: false, backend: mem() });
    ok(conn.social.link('https://mmstudios.games/sixes/', { club: 'r-cricket' }) === 'https://mmstudios.games/sixes/?club=r-cricket' && conn.social.myClubs().length === 0, 'a share link carries the club; a device with no API has no clubs'); }
  // ---- challenges (SOCIAL.md): the key moment, the margin and the head-to-head line ----
  { const X = M.challenge, six = log => ({ runs: log.reduce((n, b) => n + (/^W/.test(String(b)) ? +(String(b).slice(1) || 0) : +b), 0), /* 'W2': a run-out after 2 runs */ wkts: log.filter(b => /^W/.test(String(b))).length, log });
    const cases = [[six([4, 6, 1, 0, 6, 4, 'W', 6, 1, 4, 2, 6]), '4 sixes, one off the last ball'], [six([1, 1, 0, 2, 1, 6]), 'A six off the last ball'], [six([6, 1, 0, 1]), 'A six off ball 1'],
      [six([4, 1, 4, 0]), '2 fours'], [six([1, 0, 1, 2]), 'Not out after 4 balls'], [six(['W', 0, 'W2', 1]), '3 runs off 4 balls']];
    const bad = cases.filter(([r, want]) => X.moment('sixes', r) !== want);
    ok(!bad.length, 'Sixes key moments: ' + cases.map(([r]) => X.moment('sixes', r)).join(' | ') + (bad.length ? ' | WRONG: ' + bad.map(([r, w]) => `${X.moment('sixes', r)} (want ${w})`).join(', ') : ''));
    const sm = (log, won, st) => ({ log, won, score: [log.filter(x => x === 0).length, log.filter(x => x === 1).length], stats: st || {} });
    const sc = [[sm([1, 1, 1, 0, 0, 0, 0, 0, 0, 0], true), 'Came back from 0-3 down'], [sm([0, 0, 0, 0, 0, 0, 0], true), 'Won without dropping a point'], [sm([1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1], false), '4 points in a row'],
      [sm([0, 1, 0, 1, 1, 1, 1, 1], false, { aces: 2 }), '2 aces'], [sm([0, 1, 1, 0, 1, 1, 1, 1, 1], false, { winners: 1 }), '1 winner']];
    const bad2 = sc.filter(([r, want]) => X.moment('smash', r) !== want);
    ok(!bad2.length, 'Smash key moments: ' + sc.map(([r]) => X.moment('smash', r)).join(' | ') + (bad2.length ? ' | WRONG: ' + bad2.map(([r, w]) => `${X.moment('smash', r)} (want ${w})`).join(', ') : ''));
    ok(X.margin('sixes', { runs: 40, wkts: 1 }, { runs: 37, wkts: 2 }) === 'by 3 runs' && X.margin('sixes', { runs: 30, wkts: 0 }, { runs: 30, wkts: 2 }) === 'on wickets' && X.margin('sixes', { runs: 31 }, { runs: 30 }) === 'by 1 run', 'Sixes margins: by 3 runs, on wickets, by 1 run');
    ok(X.margin('smash', sm([0, 0, 0, 0, 0, 0, 0], true), sm([1, 0, 0, 0, 0, 0, 0, 0], true)) === 'on the margin' && X.margin('smash', sm([0], true), sm([1], false)) === '', 'Smash margins: on the margin; none when one won and one lost');
    ok(X.line({ outcome: 'win', from: 'Ace', margin: 'by 3 runs' }) === 'You beat Ace by 3 runs' && X.line({ outcome: 'loss', from: 'Ace', margin: '' }) === 'Ace wins this one' && X.line({ outcome: 'tie', from: 'Ace' }) === 'Level with Ace'
      && X.line({ outcome: 'review', from: 'Ace' }) === 'Your reply is under review', 'head-to-head lines: win, loss, tie, under review');
    const all = cases.concat(sc).map(([r], i) => X.moment(i < cases.length ? 'sixes' : 'smash', r)).join(' ');
    ok(!M.share.check(all).length, 'the key moments pass the copy check');
    // Scout Swing: the best hole in golf words, the margin in strokes, then putts
    const gr = (strokes, pars, putts) => ({ strokes, pars, puttsTotal: putts, total: strokes.reduce((x, y) => x + y, 0) });
    const gc = [[gr([1, 4, 5], [3, 4, 5], 2), 'A hole in one on hole 1'], [gr([3, 2, 5], [3, 4, 5], 4), 'An eagle on hole 2'], [gr([2, 3, 5], [3, 4, 5], 4), '2 birdies'],
      [gr([3, 4, 4], [3, 4, 5], 5), 'A birdie on hole 3'], [gr([3, 4, 5], [3, 4, 5], 6), 'No dropped shots in 3 holes'], [gr([4, 5, 6], [3, 4, 5], 7), '7 putts in 3 holes']];
    const bad3 = gc.filter(([r, want]) => X.moment('swing', r) !== want);
    ok(!bad3.length, 'Swing key moments: ' + gc.map(([r]) => X.moment('swing', r)).join(' | ') + (bad3.length ? ' | WRONG: ' + bad3.map(([r, w]) => `${X.moment('swing', r)} (want ${w})`).join(', ') : ''));
    ok(X.margin('swing', gr([3, 4, 5], [3, 4, 5], 5), gr([4, 5, 5], [3, 4, 5], 5)) === 'by 2 strokes' && X.margin('swing', gr([3, 4, 5], [3, 4, 5], 5), gr([3, 4, 5], [3, 4, 5], 6)) === 'on putts'
      && X.margin('swing', gr([3, 4, 5], [3, 4, 5], 5), gr([3, 4, 5], [3, 4, 5], 5)) === '' && !M.share.check(gc.map(([r]) => X.moment('swing', r)).join(' ')).length, 'Swing margins: by 2 strokes, on putts, level; the moments pass the copy check');
    const conn = M.connect({ base: false, backend: mem() }), S = M.serverStore({ game: 'smash', conn });
    ok(conn.social.activeChallenge('smash') === null && (await S.reply({ key: '2026-10-21' }, { inputs: [] })) === null, 'with no challenge taken, a practice round sends nothing');
    conn.social.keepChallenge({ code: 'ABC2345', game: 'smash', day: '2026-10-20', no: 1, from: { name: 'Ace', me: false }, target: { summary: 'Won 7-2', headline: 'Won 7-2' } });
    ok(conn.social.activeChallenge('smash').code === 'ABC2345' && conn.social.activeChallenge('sixes') === null && (await S.reply({ key: '2026-10-21' }, { inputs: [] })) === null, 'a challenge is kept per game; a round of another day is not its reply');
    conn.social.dropChallenge(); ok(conn.social.activeChallenge() === null, 'a challenge can be dropped');
    // one challenge for each game and day (social review 2026-11-17): a challenge taken in a second game keeps the first game's
    const take = (code, game, day, from) => conn.social.keepChallenge({ code, game, day, no: 1, from: { name: from, me: false }, target: { summary: 'x', headline: 'x' } });
    take('SMASH01', 'smash', '2026-10-21', 'Ace'); take('SWING01', 'swing', '2026-10-21', 'Bo'); take('SIXES01', 'sixes', '2026-10-20', 'Cy');
    ok(conn.social.activeChallenge('smash').code === 'SMASH01' && conn.social.activeChallenge('swing', '2026-10-21').code === 'SWING01' && conn.social.activeChallenge('sixes').code === 'SIXES01',
      'a challenge in a second and a third game keeps the first game\'s');
    ok(conn.social.activeChallenge('smash', '2026-10-21').from === 'Ace' && conn.social.activeChallenge('smash', '2026-10-20') === null && conn.social.activeChallenge().code === 'SIXES01', 'a challenge is found by game and day; no game is the newest of all');
    take('SMASH02', 'smash', '2026-10-20', 'Di');
    ok(conn.social.activeChallenge('smash').code === 'SMASH02' && conn.social.activeChallenge('smash', '2026-10-21').code === 'SMASH01', 'two days of one game: the newest for the game, and each by its day');
    take('SMASH03', 'smash', '2026-10-21', 'Ed'); ok(conn.social.activeChallenge('smash', '2026-10-21').code === 'SMASH03', 'a new challenge for the same game and day takes the place of the old one');
    { let sentTo = null; const S3 = M.serverStore({ game: 'smash', conn: Object.assign({}, conn, { local: false, social: Object.assign({}, conn.social, { replyChallenge: async c => { sentTo = c; return { outcome: 'win' }; } }) }) });
      await S3.reply({ key: '2026-10-21' }, { inputs: [{ t: 1 }] }); ok(sentTo === 'SMASH03', 'a practice round replies to the challenge of its own game and day (' + sentTo + ')'); }
    conn.social.dropChallenge('smash'); ok(conn.social.activeChallenge('smash') === null && conn.social.activeChallenge('swing').code === 'SWING01', 'dropping one game\'s challenges keeps the other games\'');
    conn.social.dropChallenge('swing', '2026-10-21'); ok(conn.social.activeChallenge('swing') === null && conn.social.activeChallenge('sixes').code === 'SIXES01', 'a challenge can be dropped by game and day');
    for (let i = 0; i < 20; i++) take('MANY' + i, 'smash', addDays('2026-01-01', i), 'F'); ok(JSON.parse(conn.backend('mms.challenges')).length === 12 && conn.social.activeChallenge('smash').code === 'MANY19', 'the device keeps the 12 newest challenges');
    // a player who has the old one-challenge key keeps that challenge: it is read once and moved into the list
    const be2 = mem(); be2('mms.challenge', JSON.stringify({ code: 'OLD1234', game: 'sixes', day: '2026-10-19', no: 3, from: 'Gus', target: '30/1', headline: '30/1' }));
    const c2 = M.connect({ base: false, backend: be2 });
    ok(c2.social.activeChallenge('sixes').code === 'OLD1234' && c2.social.activeChallenge('sixes', '2026-10-19').from === 'Gus' && c2.social.activeChallenge('smash') === null, 'the old one-challenge key is still read');
    ok(be2('mms.challenge') === 'null' || be2('mms.challenge') === null, 'the old key is read once and cleared');
    c2.social.keepChallenge({ code: 'NEW1234', game: 'smash', day: '2026-10-21', no: 2, from: { name: 'Hal', me: false }, target: { summary: 'x', headline: 'x' } });
    ok(c2.social.activeChallenge('sixes').code === 'OLD1234' && c2.social.activeChallenge('smash').code === 'NEW1234', 'the moved challenge stays when a challenge in another game is taken'); }
  // ---- rivals (SOCIAL.md "Rivals"): the rematch state and the round kept for a challenge, on the device ----
  { const conn = M.connect({ base: false, backend: mem() }), S = M.serverStore({ game: 'smash', conn }), rec = { key: '2026-10-20', won: true, score: [7, 2], log: [0] };
    await S.reply(rec, { inputs: [{ tick: 1, point: 1 }] });
    ok(S.lastRound('2026-10-20').inputs.length === 1 && S.lastRound('2026-10-21') === null, 'a practice round with its input log stays in the page, so it can be a challenge');
    await S.reply({ key: '2026-10-22' }, { inputs: [] }); ok(S.lastRound('2026-10-22') === null, 'a round with no input log cannot be a challenge');
    conn.social.startRematch({ code: 'ABC2345', game: 'smash', day: '2026-10-20', no: 1, from: { name: 'Ace', me: false, code: 'ACECODE1' }, target: { summary: 'Won 7-2', headline: 'Won 7-2' } });
    const rm = conn.social.rematchFor('smash', '2026-10-20');
    ok(rm && rm.to === 'ACECODE1' && rm.parent === 'ABC2345' && rm.toName === 'Ace' && conn.social.activeChallenge('smash').code === 'ABC2345', 'Rematch keeps the rival, the challenge and its day');
    ok(conn.social.rematchFor('smash', '2026-10-21') === null && conn.social.rematchFor('sixes', '2026-10-20') === null, 'a rematch is for its own game and day only');
    ok((await S.reply(rec, { inputs: [{ tick: 1 }] })) === null, 'with no API, a rematch round sends nothing (it waits for a connection)');
    conn.social.dropRematch(); ok(conn.social.rematchFor('smash', '2026-10-20') === null, 'a rematch can be dropped');
    ok(conn.social.rivalsSeen() === null, 'no rival counts before the first look'); }
  // ---- copy rules in share text ----
  ok(M.share.check('Scout Sixes #12 \u00B7 Daily Field\n\u25A0\u25A1\u25A0').length === 0, 'the point strip squares and the middle dot pass the copy check');
  const bad = [['Won \u{1F3BE}', 'emoji'], ['7\u20135', 'en dash'], ['Won \u2014 again', 'em dash'], ['by Magic Markets', 'brand must be one word: MagicMarkets']];
  ok(bad.every(([s, why]) => M.share.check(s).includes(why)), 'the copy check catches emoji, en dash, em dash and the two-word brand');
  let threw = false; try { M.share.text({ title: 'Scout Sixes', no: 1, mode: 'Field', result: 'Won \u{1F525}' }); } catch (e) { threw = true; }
  ok(threw, 'share text refuses to build when it breaks a copy rule');

  console.log(`\n${pass} passed, ${fail} failed (mm-studios-core ${M.VERSION})`);
  process.exitCode = fail ? 1 : 0;
})();
