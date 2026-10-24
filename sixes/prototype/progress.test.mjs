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
console.log(fails ? `\n${fails} FAILED` : '\nPROGRESSION ALL PASS'); process.exit(fails ? 1 : 0);
