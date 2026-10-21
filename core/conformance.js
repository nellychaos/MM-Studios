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
  const D = M.daily({ game: 'smash', launch: Smash.LAUNCH, seedSalt: 'seed-' }), pool = SmashC.daily.pool, surfs = SmashC.daily.surfaces;
  let eq = 0; for (let i = 0; i < 400; i++) { const key = addDays('2026-10-20', i), a = Smash.pick(SmashC, key), P = D.pick(key);
    const b = { key, no: P.no, opp: pool[P.h % pool.length], surface: surfs[(P.h >>> 8) % surfs.length], seed: P.seed, firstServer: (P.h >>> 16) & 1 };
    if (JSON.stringify(a) === JSON.stringify(b)) eq++; }
  ok(eq === 400, `daily pick (number, opponent, surface, seed, first server) matches Smash for 400 days (${eq}/400)`);
  const r1 = M.rng(20261020), r2 = SmashSim.rng(20261020); let rs = 0; for (let i = 0; i < 1000; i++) if (r1() === r2()) rs++;
  ok(rs === 1000, `rng matches the Smash sim (${rs}/1000)`);
  // storage: records and streaks written by today's Smash read back through the core, and the other way
  const be = mem(), rec = k => ({ key: k, no: Smash.pick(SmashC, k).no, won: true, score: [7, 4], log: [0, 0, 1, 0], oppName: 'Steffi Grass', surfaceLabel: 'Grass', helper: 'Off' });
  Smash.save(be, rec('2026-10-20')); Smash.save(be, rec('2026-10-21'));
  const L = M.localStore({ prefix: 'sm', backend: be });
  ok(L.record('2026-10-21') && L.record('2026-10-21').score[0] === 7 && L.streak('2026-10-21') === 2, 'core reads Smash device records and streak (sm_* keys)');
  L.save(rec('2026-10-22')).then(() => ok(Smash.streak(be, '2026-10-22') === 3 && Smash.record(be, '2026-10-22'), 'Smash reads a record and streak the core wrote'));
  const r = rec('2026-10-21'), text = M.share.text({ title: 'Scout Smash', no: r.no, mode: 'Tiebreak', context: `${r.oppName} \u00B7 ${r.surfaceLabel}`, result: `Won ${r.score[0]}-${r.score[1]} \u00B7 helper ${r.helper}`, strip: M.share.strip(r.log) });
  ok(text === Smash.shareText(SmashC, r), 'share text has the same shape as Smash today');
}

// ---- one ranked attempt: first-started (decided 2026-10-21) ----
(async () => {
  let t = Date.parse('2026-10-21T10:00:00Z'); const now = () => t;
  { const S = M.localStore({ prefix: 't1', backend: mem(), now });
    const a = await S.start('2026-10-21'), b = await S.start('2026-10-21');
    ok(a.ranked && !b.ranked && S.state('2026-10-21') === 'live', 'first-started: the first start is ranked, a second start is practice');
    await S.save({ key: '2026-10-21', won: false, score: [3, 7] }); await S.save({ key: '2026-10-21', won: true, score: [7, 0] });
    ok(S.record('2026-10-21').score[0] === 3 && S.state('2026-10-21') === 'done', 'a practice result never replaces the ranked one'); }
  { const S = M.localStore({ prefix: 't2', backend: mem(), now });
    await S.start('2026-10-21'); S.progress({ key: '2026-10-21', won: false, score: [2, 5] });
    t += 29 * 6e4; ok(S.state('2026-10-21') === 'live', 'an open attempt is still live after 29 minutes');
    t += 2 * 6e4; ok(S.state('2026-10-21') === 'done' && S.record('2026-10-21').abandoned && S.record('2026-10-21').score[1] === 5, 'after 30 minutes an abandoned attempt closes as it stood');
    ok(S.streak('2026-10-21') === 1, 'an abandoned daily still counts as a day played for the streak'); }
  { const S = M.localStore({ prefix: 't3', backend: mem(), now });
    await S.start('2026-10-21'); t += 31 * 6e4; ok(S.record('2026-10-21') && S.record('2026-10-21').abandoned, 'an attempt quit before any point closes as abandoned'); }
  // ---- first-completed (the old rule, still available) ----
  { const S = M.localStore({ prefix: 't4', backend: mem(), rule: 'first-completed', now });
    const a = await S.start('2026-10-21'), b = await S.start('2026-10-21');
    ok(a.ranked && b.ranked, 'first-completed: restarts stay ranked until one finishes');
    await S.save({ key: '2026-10-21', score: [7, 1] }); ok(!(await S.start('2026-10-21')).ranked, 'first-completed: after a finish, starts are practice'); }
  // ---- streaks ----
  { const S = M.localStore({ prefix: 't5', backend: mem(), now }), d0 = '2026-10-01';
    for (let i = 0; i < 5; i++) await S.save({ key: addDays(d0, i) });
    ok(S.streak(addDays(d0, 4)) === 5 && S.streak(addDays(d0, 5)) === 5, 'five days in a row: streak 5, still shown the next day');
    ok(S.streak(addDays(d0, 6)) === 0, 'a missed day shows streak 0');
    await S.save({ key: addDays(d0, 7) }); ok(S.streak(addDays(d0, 7)) === 1, 'playing after a gap starts again at 1');
    ok(S.history(3).map(r => r.key).join() === [addDays(d0, 7), addDays(d0, 4), addDays(d0, 3)].join(), 'history lists the newest day first'); }
  // ---- copy rules in share text ----
  ok(M.share.check('Scout Sixes #12 \u00B7 Daily Field\n\u25A0\u25A1\u25A0').length === 0, 'the point strip squares and the middle dot pass the copy check');
  const bad = [['Won \u{1F3BE}', 'emoji'], ['7\u20135', 'en dash'], ['Won \u2014 again', 'em dash'], ['by Magic Markets', 'brand must be one word: MagicMarkets']];
  ok(bad.every(([s, why]) => M.share.check(s).includes(why)), 'the copy check catches emoji, en dash, em dash and the two-word brand');
  let threw = false; try { M.share.text({ title: 'Scout Sixes', no: 1, mode: 'Field', result: 'Won \u{1F525}' }); } catch (e) { threw = true; }
  ok(threw, 'share text refuses to build when it breaks a copy rule');

  console.log(`\n${pass} passed, ${fail} failed (mm-studios-core ${M.VERSION})`);
  process.exitCode = fail ? 1 : 0;
})();
