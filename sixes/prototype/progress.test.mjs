// node progress.test.mjs: The Little Urn Series, the achievements, the unlocks and the fair daily (PROGRESSION.md sections 1 and 7)
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url), store = {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
globalThis.window = globalThis; window.MMStudiosProgress = require('../../core/mm-studios-progress.js');
const Prog = await import('./src/progress.js'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const P = Prog.openProgress(), b = (o) => Object.assign({ runs: 0, out: false, how: '', boundary: false, leave: false, short: false, fast: false, az: null }, o);
const inn = (stop, venue, balls, runs, wkts, extra) => { Prog.beginInnings({ venue, stop, mode: stop ? 'tour' : 'ranked' }); for (const x of balls) Prog.ball({ result: { runs: x.runs, out: x.out, how: x.how }, d: { variation: x.short ? 'short' : 'good', bowler: x.fast ? 'express' : 'quick' }, bat: { leave: x.leave }, launchAz: x.az }, {});
  return Prog.endInnings(Object.assign({ runs, wkts, target: stop ? Prog.targetFor(Prog.stopById(stop), P.season()) : 0, full: balls.length >= 12 }, extra || {})); };
// the series
ok(P.stopState('dawn') === 'next' && P.stopState('green') === 'locked' && P.stopState('final') === 'locked', 'a new save: fixture 1 open, the rest locked');
let r = inn('dawn', 'english', Array.from({ length: 12 }, () => b({ runs: 1 })), 12, 0);
ok(!r.won && P.stopState('dawn') === 'next', 'short of the target (12 of 15): not won, fixture 2 stays locked');
r = inn('dawn', 'english', [b({ runs: 4, az: 60 }), ...Array.from({ length: 11 }, () => b({ runs: 1 }))], 15, 0);
ok(r.won && r.stop.stars.join('') === '110' && P.stopState('green') === 'next', 'the target met with no wicket lost: two stars, fixture 2 opens');
ok(r.awards.some(a => a.id === 'title_nets'), 'winning fixture 1 unlocks the title Machine breaker');
r = inn('dawn', 'english', [b({ runs: 4 }), ...Array.from({ length: 11 }, () => b({ runs: 1 }))], 15, 0, { pro: true });
ok(r.stop.stars.join('') === '111' && r.stop.gained === 1, 'won again with a Pro helper: the third star, and stars never go down');
ok(Prog.targetFor(Prog.stopById('dawn'), 2) === 19 && Prog.targetFor(Prog.stopById('final'), 2) === 18, 'season 2 targets: +4 runs a fixture, +2 for the Super Over final');
// the achievements, from the innings facts
r = inn(null, 'aussie', [b({ runs: 3 }), ...Array.from({ length: 10 }, () => b({ runs: 1 })), b({ runs: 6, boundary: true })], 19, 0);
ok(['three', 'lastball'].every(id => P.has(id)) && r.awards.some(a => a.id === 'head_band'), 'run three and a last-ball six: two achievements and the red sweatband');
inn(null, 'bridgetown', Array.from({ length: 6 }, () => b({ runs: 6, boundary: true })), 36, 0);
ok(P.has('sixsixes') && P.has('bigrope') && P.unlocked('wrist_bands'), 'six sixes at Bridgetown: Six sixes, Over the long rope and the wristbands');
inn(null, 'aussie', [b({ runs: 0, short: true, fast: true }), b({ runs: 0, short: true, fast: true }), b({ runs: 1, short: true, fast: true }), b({ runs: 2, out: true, how: 'RUN OUT (mid-off)' })], 3, 1);
ok(P.has('storm') && P.has('runout'), 'three short balls survived, and a run-out after two: Weathered the storm and the secret one');
ok(P.has('sticky') && P.state().ach.sticky.on === 'innings', 'Sticky wicket came from the first innings: 12 singles, no boundary, no wicket');
// the looks: only an unlocked item can be worn, and none reaches the sim
ok(!P.wear('head', 'head_visor') && P.wear('head', 'head_band') && P.wearing('head') === 'head_band', 'a locked item cannot be worn; an unlocked one can');
ok(Prog.UNLOCKS.every(u => !/bat/.test(u.slot)), 'no unlock locks a bat');
// the fair daily: the server replay never reads the progress save
// no stored browser log (Nelson 2026-10-24: no old replays are kept): a fixed day's innings with no swings, so every ball is left, bowled or hits the pad
const replay = require('./replay.js'), Gm = require('../../core/games.js'), rec = { key: '2026-10-24', helper: 'Hints' }, inputs = [], day = Gm.today('sixes', rec.key);
const full = replay.replayInnings(day, rec, inputs); for (const k of Object.keys(store)) if (k.startsWith('mms.progress')) delete store[k]; const empty = replay.replayInnings(day, rec, inputs);
ok(full.log && full.log.length > 0 && JSON.stringify(full) === JSON.stringify(empty), 'a ranked daily replays the same with a full and an empty progress save');
ok(!/progress/i.test(readFileSync('./replay.js', 'utf8').replace(/\/\/.*$/gm, '')) && !/progress/i.test(readFileSync('./sim.js', 'utf8').replace(/\/\/.*$/gm, '')), 'the sim and the replay do not read progress');
// ---- depth (DEPTH.md): Sixes at the Smash level, the weekly event, the daily rules, the planned bowlers ----
{ const mem = () => { const m = new Map(); return (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; };
  const A = Prog.ACHIEVEMENTS, U = Prog.UNLOCKS;
  ok(A.length === 20 && A.filter(a => a.secret).length === 3 && new Set(A.map(a => a.name)).size === 20, 'achievements: 20, three of them secret, every name different (the Smash level)');
  ok(Prog.STOPS.every(st => U.some(u => u.from && u.from.stop === st.id) || st.final) && U.filter(u => u.slot === 'celebrate').length >= 7 && U.filter(u => u.slot === 'title').length >= 6 && Prog.SLOTS.some(([sl]) => sl === 'colours'), 'unlocks: a souvenir from every fixture, 7 six celebrations or more, 6 titles or more, item colours');
  ok(U.filter(u => u.slot === 'colours' && u.id !== 'col_own').every(u => Prog.COLOURS[u.id]) && U.filter(u => u.slot === 'head' || u.slot === 'wrists').every(u => u.item && u.item.colours), 'unlocks: every colour set recolours, every worn item has its colours');
  { const anims = JSON.parse(readFileSync('./assets/scout/scout_anims.json', 'utf8')), names = new Set(); (function f(x) { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (k === 'clips' && v && !Array.isArray(v)) Object.keys(v).forEach(n => names.add(n)); f(v); } })(anims);
    const miss = U.filter(u => u.clip && !names.has(u.clip)).map(u => u.clip); ok(!miss.length, `six celebrations: every clip is in Scout's clips (${U.filter(u => u.clip).map(u => u.clip).join(', ')})${miss.length ? ' MISSING ' + miss : ''}`); }
  const Q = Prog.openProgress({ core: window.MMStudiosProgress, backend: mem() });
  ok(Q.wearing('title') === 'title_tail' && Q.wearing('colours') === 'col_own' && Q.wearing('celebrate') === 'cel_bat', 'a new save wears Tail-ender, its own colours and the bat raise');
  const E = Gm.event('sixes', '2026-11-04'), chase = (balls, runs, wkts, won) => { Prog.beginInnings({ venue: E.ground, stop: null, mode: 'event' }); for (const x of balls) Prog.ball({ result: { runs: x, out: false, how: '' }, d: { variation: 'good', bowler: 'trundler' } }, {});
    const g = Gm.get('sixes'), er = { won, runs, wkts, balls: balls.length }; return Prog.endInnings({ runs, wkts, target: E.target, maxBalls: E.balls, helper: 'Hints', event: E, rank: g.eventRank(er, E) }); };
  let x = chase([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 12, 0, false);
  ok(x.event && x.event.best && !x.event.won && !Q.unlocked('ev_vicarage'), `event "${E.name}": 12 off 12 is short of ${E.target}; the first best of the week, no reward`);
  x = chase([6, 6, 6, 6, 6, 6], 36, 0, true); const ids = x.awards.map(a => a.id);
  ok(x.event.best && x.event.won && ids.includes('overseas') && ids.includes('ev_vicarage') && ids.includes('spare') && Q.unlocked('ev_vicarage'), 'event: chased with 6 balls to spare: Overseas pro, With balls to spare and the reward (Vicar\'s straw hat)');
  x = chase([1, 6, 6, 6, 6, 6, 6], 37, 0, true); ok(!x.event.best, 'event: a slower chase is not a new best');
  ok(Q.wear('head', 'ev_vicarage') && Prog.unlockOf('ev_vicarage').item.kind === 'bucket', 'event reward: the straw hat can be worn (a bucket item)');
  for (const v of ['subcontinent', 'english', 'aussie', 'bridgetown']) { Prog.beginInnings({ venue: v, stop: null, mode: 'ranked' }); Prog.endInnings({ runs: 0, wkts: 0 }); }
  ok(Q.has('grounds') && Q.count('playedAt') === 5, 'Grand tour: an innings at all five grounds (the event at Nether Snuffling was one)');
  Prog.beginInnings({ venue: 'aussie', stop: null, mode: 'ranked' }); Prog.ball({ result: { runs: 0, out: true, how: 'BOWLED' }, d: { variation: 'good', bowler: 'quick' } }, {}); const dk = Prog.endInnings({ runs: 0, wkts: 1 });
  ok(dk.awards.some(a => a.id === 'duck') && Q.list().find(a => a.id === 'duck').secret, 'Golden duck: out first ball (a secret one)');
  // planned bowlers: no souvenir until the type is in config.js; facing one earns it
  const C0 = require('./config.js');
  ok(Prog.defs([]).unlocks.length === U.length, 'planned bowlers: no souvenir in the locker until the type is in config.js');
  ok(Prog.PLANNED.every(pl => C0.bowlers[pl.type] && C0.cast[pl.type]) && Prog.defs(Object.keys(C0.bowlers)).unlocks.length === U.length + Prog.PLANNED.length, 'planned bowlers (sixes-cast): all three are in config.js, so their three souvenirs are in the locker');
  ok(Prog.PLANNED.every(pl => { const u = Prog.defs(Object.keys(C0.bowlers)).unlocks.find(x => x.id === pl.id); return u && u.item && u.slot === pl.slot && u.how === `Face ${pl.name} in an innings.`; }), 'planned bowlers: each souvenir has its item, its slot and how to earn it');
  const R = Prog.openProgress({ core: window.MMStudiosProgress, backend: mem(), types: ['tearaway'] }); Prog.beginInnings({ venue: 'aussie', stop: null, mode: 'ranked' });
  Prog.ball({ result: { runs: 4, out: false, how: 'FOUR' }, d: { variation: 'good', bowler: 'tearaway' } }, {}); const pr = Prog.endInnings({ runs: 4, wkts: 0 });
  ok(pr.awards.some(a => a.id === 'head_shades') && R.unlocked('head_shades'), 'planned bowlers: with the type in the game, facing Kagiso Rhubarba earns the sunglasses cap');
  { const all = Prog.defs(Object.keys(C0.bowlers)).unlocks, evs = Gm.get('sixes').events.flatMap(p => p.list), wk = Gm.events('sixes', '2027-01-04', 3);
    ok(evs.every(e => all.some(u => u.id === e.reward) && e.attack.every(t => C0.bowlers[t])), 'events: every reward in the calendar is an unlock and every attack bowler is in config.js');
    ok(wk.map(e => e.attack[0]).join() === 'swingbowler,tearaway,wristspin' && Gm.event('sixes', '2026-12-07').id === 'floodlit', 'events (sixes-cast): weeks 10 to 12 bring the three new bowlers, after the three new grounds (new-venues, weeks 7 to 9); week 6 is unchanged'); }
  // the daily rules and the event in the menu (the bundle is built from src/)
  const menu = readFileSync('./src/ui/menu.js', 'utf8');
  ok(/balls: T\.rules\.balls, wkts: T\.rules\.wickets/.test(menu) && /target: E\.target, balls: E\.balls, wkts: E\.wickets, daily: \{ key: E\.week, seed: E\.seed, practice: true \}/.test(menu), 'menu: the daily plays its rule; an event plays the week\'s seeds, never ranked');
  ok(Gm.today('sixes', '2026-11-01').rule.id === 'standard' && Gm.today('sixes', '2026-11-03').rules.wickets === 1 && Gm.today('sixes', '2026-11-07').rules.balls === 18, 'daily rules: standard to 2026-11-01, then the weekday rule');
  const words = [...A.map(a => a.name + ' ' + a.text), ...U.map(u => [u.name, u.text, u.how || ''].join(' ')), ...Prog.PLANNED.map(pl => [pl.name, pl.item, pl.text].join(' '))].join(' ');
  ok(!/[–—]|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|!|Magic Markets|\b(bets?|odds|wagers?|gambl\w*|jackpots?|punt\w*|stakes?)\b/iu.test(words), 'depth words: no dashes, emoji, exclamation marks or gambling words');
}
// ---- personal bests (core/mm-studios-bests.js, DEPTH.md section 8): the nets drills and the innings at each ground ----
{ const BB = require('../../core/mm-studios-bests.js'); globalThis.MMStudiosBests = BB;
  const N = await import('./src/bests.js'), D = { id: 'drive', name: 'Drive the half-volley', blurb: 'Full and straight.', bowler: 'machine', balls: [[7.2, 0.05], [7.6, 0.12]] }, rule = S => S.bat.hx > 0;
  const k = BB.fingerprint('drill:' + D.id, N.drillSpec(D, -1, rule));
  ok(k === BB.fingerprint('drill:' + D.id, N.drillSpec(Object.assign({}, D, { name: 'Renamed', blurb: 'new words' }), -1, rule)), 'nets drill best: a rename keeps the key');
  ok(k !== BB.fingerprint('drill:' + D.id, N.drillSpec(Object.assign({}, D, { balls: D.balls.slice(1) }), -1, rule)) && k !== BB.fingerprint('drill:' + D.id, N.drillSpec(D, 0.6, rule)) && k !== BB.fingerprint('drill:' + D.id, N.drillSpec(Object.assign({}, D, { bowler: 'quick' }), -1, rule)), 'nets drill best: another feed, bowler or assist is a new key');
  ok(k !== BB.fingerprint('drill:' + D.id, N.drillSpec(D, -1, S => S.bat.hx > 0 && !S.result.out)), 'nets drill best: a changed rule for a good ball is a new key');
  const B1 = N.bests(); ok(B1 && B1 === N.bests() && B1.record('drill:' + D.id, N.drillSpec(D, -1, rule), 6).status === 'first' && B1.record('drill:' + D.id, N.drillSpec(D, -1, rule), 8).status === 'best', 'nets: one store for the game; a better run is a new best');
  const menu = readFileSync('./src/ui/menu.js', 'utf8'), nets = readFileSync('./src/ui/nets.js', 'utf8'), html = readFileSync('./index.html', 'utf8');
  ok(/B\.record\('innings:' \+ state\.venue, spec/.test(menu) && /state\.mode !== 'nets' && state\.mode !== 'guided'/.test(menu) && /dailyCur\.practice/.test(menu) && /window\.MMStudiosBests\.chip\(state\.pb\)/.test(menu), 'menu: an innings records its best for the ground, attack, limits, target and helper (not the nets or the first match); a daily replay is a practice best; the result shows "New best"');
  ok(/B\.record\('drill:' \+ D\.id, drillSpec\(D, st\.assist, DRILL_GOOD\[D\.id\]\)/.test(nets) && html.indexOf('mm-studios-bests.js') > 0 && /mm-studios-bests\.js "\$D\/core\/"/.test(readFileSync('../tools/make_dist_share.sh', 'utf8')), 'nets: a finished drill run records its best; the page and the share build carry the module');
}
console.log(fails ? `\n${fails} FAILED` : '\nPROGRESSION ALL PASS'); process.exit(fails ? 1 : 0);
