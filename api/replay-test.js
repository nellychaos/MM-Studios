// node api/replay-test.js: the Smash, Sixes and Scout Swing replay checks; first the Smash replay check (api/_lib/replay/smash.js) against real Daily Tiebreaks.
// Each match is played the way smash/game.js plays one: the same seeds, kit, helper, server and side per point, with the game's
// own bot as the player, and every input logged as { tick, point, ...ev } at the tick the sim got it.
const C = require('../smash/config.js'), Sim = require('../smash/sim.js'), Sc = require('../smash/scoring.js');
const Games = require('../core/games.js'), { replay, challengeOf } = require('./_lib/replay/smash.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const clone = x => JSON.parse(JSON.stringify(x));

function playDaily(key, o) {
  o = Object.assign({ racquet: 'carrot100', strings: 'poly', tension: 55, guides: 'intermediate', noiseMs: 25, botSeed: 7, msScale: 0 }, o);
  // the daily of the day with its rule, or (o.event = a week) that week's event: the game plays both the same way
  const day = Object.assign(Games.today('smash', key), challengeOf(o.event ? { event: o.event } : { key })), fmt = C.formats[day.format];
  const M = Sc.newMatch(fmt, day.firstServer), rand = Sim.rng(o.botSeed); if (day.start) M.points = [...day.start];
  const st = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 } }, inputs = [];
  let wall = 1000, simTicks = 0;
  for (let p = 1; M.winner == null && p <= (fmt.tiebreakOnly ? 80 : 240); p++) {
    const S = Sim.create(C, { seed: (day.seed + (p - 1) * 7919) >>> 0, opp: day.opp, surface: day.surface, racquet: o.racquet, strings: o.strings, tension: o.tension, guides: o.guides,
      server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M), ...(o.mods ? { mods: o.mods } : {}) }); // o.mods: equipment upgrades (REWARDS.md)
    const push = e => { inputs.push(Object.assign({ tick: S.tick, point: p }, e, o.msScale ? { ms: Math.round(wall + S.tick / 240 * 1000 * o.msScale) } : {})); Sim.input(S, e); };
    push({ type: 'keys', w: 0, a: 0, s: 0, d: 0 }); // game.js sends the held keys at the start of every point
    while (S.phase !== 'over' && S.tick < 300 * 240) { for (const e of Sim.bot(S, { rand, noiseMs: o.noiseMs })) push(e); Sim.step(S); }
    simTicks += S.tick; wall += S.tick / 240 * 1000 * (o.msScale || 1) + 900;
    const w = S.result.winner, l = w === 'H' ? 'O' : 'H', how = S.result.how;
    if (how === 'ace') st[w].aces++; else if (how === 'double fault') st[l].df++; else if (how === 'winner' || how === 'service winner') st[w].winners++; else st[l].errors++;
    Sc.point(M, w === 'H' ? 0 : 1);
  }
  const kit = Sim.racquetKit(C, o.racquet, o.strings, o.tension);
  const rec = { key, no: day.no, opp: day.opp, oppName: C.opponents[day.opp].name, surface: day.surface, surfaceLabel: C.surfaces[day.surface].label, won: M.winner === 0, score: fmt.tiebreakOnly ? [...M.points] : [...M.setsWon], log: [...M.log], ...(o.event ? { event: o.event } : {}),
    helper: C.guides[o.guides].label, racquet: kit.name, strings: `${kit.stringsName} ${kit.tension} lb`, stats: { winners: st.H.winners, errors: st.H.errors, aces: st.H.aces, df: st.H.df } };
  return { rec, inputs, simSeconds: simTicks / 240 };
}

// a Scout Swing round played the way golf-v3/game.js logs one: the solver golfer with the skill controls, every stroke
// { tick, hole, type: 'stroke', ... }, and the record in the registry's shape (core/games.js swing)
function playRound(key, mode, sd) {
  const RU = require('../golf-v3/rules.js'), HO = require('../golf-v3/holes.js'), SO = require('../golf-v3/solver.js'), R = RU.round(key, mode), inputs = [];
  R.holes.forEach((id, k) => { for (const e of SO.playHole(R, id, 'full', 1, sd || 1, true).log) inputs.push(Object.assign({}, e, { tick: inputs.length, hole: k + 1, type: 'stroke' })); });
  const r = RU.recordFrom(R, inputs), pars = R.holes.map(id => HO.hole(id).par), par = pars.reduce((a, b) => a + b, 0);
  const rec = { key, no: Games.today('swing', key).no, mode, holes: R.holes, pars, strokes: r.strokes, putts: r.putts, total: r.total, par, toPar: r.toPar, puttsTotal: r.putts.reduce((a, b) => a + b, 0), skyLabel: R.sky.mph + ' mph wind' };
  return { rec, inputs };
}

module.exports = { playDaily, playRound };
if (require.main === module) main();
function main() {
const KEY = '2026-10-22';
const t0 = Date.now(), A = playDaily(KEY), r = replay(A.rec, A.inputs);
ok(r.matched, `an honest log replays to the same result: ${A.rec.won ? 'won' : 'lost'} ${A.rec.score.join('-')} in ${r.points} points, ${A.inputs.length} inputs (${JSON.stringify(A.inputs).length} bytes)`);
console.log(`     cost: ${r.cpuMs} ms of CPU for ${r.simSeconds} s of play (${(r.cpuMs / r.simSeconds).toFixed(1)} ms per second of play) on this machine`);

// an edited score: the record claims the other result
{ const rec = clone(A.rec); rec.score = rec.score.slice().reverse(); rec.won = !rec.won; rec.log = rec.log.map(x => 1 - x);
  const x = replay(rec, A.inputs); ok(!x.matched && x.problems.some(p => /score does not match/.test(p)), 'an edited score is caught: ' + x.problems[0]); }
// an edited error count (it changes the rank)
{ const rec = clone(A.rec); rec.stats.errors = Math.max(0, rec.stats.errors - 2) === rec.stats.errors ? rec.stats.errors + 1 : rec.stats.errors - 2;
  const x = replay(rec, A.inputs); ok(!x.matched && x.problems.some(p => /unforced errors/.test(p)), 'an edited error count is caught: ' + x.problems[0]); }
// an edited input: the swings of a point Scout won are removed, so the replay plays that point without them
{ const won = A.rec.log.indexOf(0) + 1, inputs = clone(A.inputs).filter(e => !(e.point === won && e.type !== 'keys'));
  const x = replay(A.rec, inputs); ok(!x.matched && x.problems.length > 0, `an edited input log is caught (point ${won} without its swings): ${x.problems[0]}`); }
// a truncated log: the last point's inputs are missing
{ const last = Math.max(...A.inputs.map(e => e.point)), inputs = A.inputs.filter(e => e.point !== last);
  const x = replay(A.rec, inputs); ok(!x.matched && x.problems.some(p => /ends before the match/.test(p)), 'a truncated log is caught: ' + x.problems.find(p => /ends before/.test(p))); }
// slow motion: wall-clock stamps show the real time ran 4x slower than the game
{ const S4 = playDaily(KEY, { msScale: 4 }), x = replay(S4.rec, S4.inputs);
  ok(!x.matched && x.pace.checked && x.pace.median > 3, `a slow-motion log is caught: real time ${x.pace.median}x game time over ${x.pace.samples} gaps`);
  const S1 = playDaily(KEY, { msScale: 1 }), y = replay(S1.rec, S1.inputs);
  ok(y.matched && y.pace.checked && y.pace.ok, `the same log at normal speed passes: ${y.pace.median}x`); }
// broken logs and an unknown kit
{ const inputs = clone(A.inputs); inputs[3].tick = -5; ok(/not \{ tick, point, type \}/.test(replay(A.rec, inputs).problems[0]), 'a malformed entry is caught'); }
{ const inputs = clone(A.inputs); const i = inputs.findIndex((e, k) => k > 0 && e.point === inputs[k - 1].point && inputs[k - 1].tick > 10 && e.tick > inputs[k - 1].tick); inputs[i].tick = inputs[i - 1].tick - 1;
  ok(/ticks run backwards/.test(replay(A.rec, inputs).problems[0]), 'ticks that run backwards are caught'); }
{ const rec = clone(A.rec); rec.racquet = 'Golden Wand 200'; ok(/unknown kit: racquet/.test(replay(rec, A.inputs).problems[0]), 'an unknown racquet is caught'); }
{ const rec = clone(A.rec); rec.kit = { racquet: 'prohop97', strings: 'gut', tension: 58, guides: 'elite' }; const B = playDaily(KEY, rec.kit);
  ok(replay(Object.assign(B.rec, { kit: rec.kit }), B.inputs).matched, 'kit ids sent with the record (rec.kit) replay too'); }
// another day, another opponent and helper
{ const D = playDaily('2026-10-24', { guides: 'beginner', racquet: 'ears110', strings: 'multi', tension: 50, botSeed: 3 }), x = replay(D.rec, D.inputs);
  ok(x.matched, `a second day (${D.rec.oppName}, ${D.rec.surfaceLabel}, Coach helper) replays: ${D.rec.score.join('-')}`); }
// a new player's first daily (game.js dailyHelper, Nelson 2026-10-30): Coach because the guided match is not done, with firstDaily on the
// record and the kit's guides id. It replays, the registry accepts it, and it sits on the Assisted board under the helper it used
{ const D = playDaily('2026-11-04', { guides: 'beginner', botSeed: 11 }), rec = Object.assign(clone(D.rec), { firstDaily: true, kit: { racquet: 'carrot100', strings: 'poly', tension: 55, guides: 'beginner' } }), x = replay(rec, D.inputs), G = Games.get('smash');
  ok(x.matched && rec.helper === 'Coach' && G.division(rec) === 'assisted' && !G.check(rec).length, `a first daily at Coach (firstDaily) replays and stays on the Assisted board as Coach: ${rec.score.join('-')}`); }

// the daily rules from 2026-11-02 (core/games.js ruleOf, DEPTH.md): each rule replays, and the registry accepts the result
for (const [k, id] of [['2026-11-03', 'sprint'], ['2026-11-05', 'comeback'], ['2026-11-07', 'super']]) {
  const D = playDaily(k, { botSeed: 11 }), x = replay(D.rec, D.inputs), why = Games.get('smash').check(D.rec), R = Games.today('smash', k).rule;
  ok(R.id === id && x.matched && !why.length, `Smash daily rule "${R.name}" (${R.text}, ${k}) replays and passes the check: ${D.rec.score.join('-')} in ${D.rec.log.length} points${why.length ? ' ' + why : ''}`);
  if (id === 'comeback') { const rec = clone(D.rec); rec.log = [0, 0].concat(rec.log); ok(Games.get('smash').check(rec).some(w => /log does not match/.test(w)), 'Smash comeback: the start score is not in the log; a log with it does not match'); }
}
ok(Games.today('smash', '2026-11-01').rule.id === 'standard' && Games.today('smash', '2026-10-31').rule.id === 'standard', 'Smash: every day before 2026-11-02 keeps the standard rule (no past daily changes)');
// a weekly event attempt (rec.event = the week): a short set at New York, replayed from its own seeds
{ const E = playDaily('2026-11-04', { event: '2026-11-02', botSeed: 5 }), x = replay(E.rec, E.inputs);
  ok(x.matched, `Smash event "${Games.event('smash', '2026-11-04').name}" replays: ${E.rec.won ? 'won' : 'lost'} ${E.rec.score.join('-')} in sets, ${E.rec.log.length} points`);
  const y = replay(Object.assign(clone(E.rec), { event: '2026-11-09' }), E.inputs); ok(!y.matched, 'Smash event: the same log sent as another week does not match: ' + y.problems[0]);
  ok(/no event/.test(replay(Object.assign(clone(E.rec), { event: '2026-11-03' }), E.inputs).problems[0]), 'Smash event: a week that is not a Monday is refused'); }

// No old logs are kept: a change to the Smash sim drops the replays of the sim before it (Nelson, 2026-10-23). The bot
// matches above play the live sim, so they always test it.
// ---- Scout Sixes (api/_lib/replay/sixes.js on sixes/prototype/replay.js) ----
{ const SX = require('./_lib/replay/sixes.js'), { replayInnings } = require('../sixes/prototype/replay.js');
  // an innings where the batter never swings: one harmless input per ball, the result as the game would save it
  const KEYX = '2026-10-22', day = Object.assign({}, Games.today('sixes', KEYX), { rules: Games.get('sixes').rules });
  const quiet = (ms) => { const inputs = []; for (let b = 0; b < 12; b++) inputs.push(Object.assign({ tick: 0, ball: b, type: 'foot', v: 'front' }, ms ? { ms: 1000 + b * 9000 } : {}));
    const r = replayInnings(day, { bat: 'hopaburra', helper: 'Hints' }, inputs);
    const used = inputs.filter(e => e.ball < r.balls);
    return { rec: { key: KEYX, no: day.no, runs: r.runs, wkts: r.wkts, balls: r.balls, log: r.log, bat: 'hopaburra', helper: 'Hints', ground: day.ground }, inputs: used }; };
  const Q = quiet(), x = SX.replay(Q.rec, Q.inputs);
  ok(x.matched, `Sixes: an innings replays to the same result (${Q.rec.runs}/${Q.rec.wkts} off ${Q.rec.balls}, ${day.context}), ${x.cpuMs} ms of CPU for ${x.simSeconds} s of play`);
  { const rec = clone(Q.rec); rec.runs += 6; const y = SX.replay(rec, Q.inputs); ok(!y.matched && y.problems.some(p => /score does not match/.test(p)), 'Sixes: an edited score is caught: ' + y.problems.find(p => /score/.test(p))); }
  { const rec = clone(Q.rec); rec.log = rec.log.slice(); rec.log[0] = 6; rec.runs += 6; const y = SX.replay(rec, Q.inputs); ok(!y.matched && y.problems.some(p => /ball log does not match/.test(p)), 'Sixes: an edited ball log is caught'); }
  { const inputs = clone(Q.inputs); inputs[2].ball = 0; ok(/balls run backwards/.test(SX.replay(Q.rec, inputs).problems[0]), 'Sixes: balls out of order are caught'); }
  { const inputs = clone(Q.inputs).concat([{ tick: 5, ball: Q.rec.balls, type: 'foot', v: 'back' }]); const y = SX.replay(Q.rec, inputs);
    ok(Q.rec.balls === 12 || y.problems.some(p => /after the innings ended/.test(p)), 'Sixes: inputs after the innings ended are caught'); }
  { const inputs = []; for (let b = 0; b < Q.rec.balls; b++) for (let k = 0; k < 4; k++) inputs.push({ tick: k * 240, ball: b, type: 'foot', v: k % 2 ? 'back' : 'front', ms: b * 20000 + k * 240 / 240 * 1000 * 4 });
    const y = SX.replay(Q.rec, inputs); ok(y.pace.checked && y.pace.median > 3 && y.problems.some(p => /slow motion/.test(p)), `Sixes: a slow-motion log is caught (${y.pace.median}x)`); }
  // the bowler rule by date (sixes replay.js): from 2026-10-23 the bowlers change each over, before that each ball
  { const R = require('../sixes/prototype/replay.js'), at = ['quick', 'legspin'], seq = k => [...Array(12).keys()].map(n => R.bowlerAt(at, n, k)[0]).join('');
    ok(seq('2026-10-22') === 'qlqlqlqlqlql' && seq('2026-10-23') === 'qqqqqqllllll' && R.OVER_BY_OVER_FROM === '2026-10-23', 'Sixes bowlers: each ball until 2026-10-22, each over from 2026-10-23');
    const K2 = '2026-10-24', d2 = Object.assign({}, Games.today('sixes', K2), { rules: Games.get('sixes').rules }), inputs = [];
    for (let b = 0; b < 12; b++) inputs.push({ tick: 0, ball: b, type: 'foot', v: 'front' });
    const r = R.replayInnings(d2, { key: K2, bat: 'hopaburra', helper: 'Hints' }, inputs), used = inputs.filter(e => e.ball < r.balls);
    const rec = { key: K2, no: d2.no, runs: r.runs, wkts: r.wkts, balls: r.balls, log: r.log, bat: 'hopaburra', helper: 'Hints', ground: d2.ground };
    const y = SX.replay(rec, used); ok(y.matched, `Sixes: a day under the over-by-over rule replays (${K2}, ${d2.context}, ${d2.bowlers}: ${rec.runs}/${rec.wkts} off ${rec.balls})`);
    const old = R.replayInnings(Object.assign({}, d2, { key: '2026-10-22' }), { key: '2026-10-22', bat: 'hopaburra', helper: 'Hints' }, used);
    ok(SX.replay(Object.assign({}, rec, { log: old.log, runs: old.runs, wkts: old.wkts, balls: old.balls }), used).matched === (old.log.join() === r.log.join()), 'Sixes: the server uses the rule of the record’s own day'); }
  // the Sixes daily rules from 2026-11-02 and a weekly event chase
  for (const [k, id, balls, w] of [['2026-11-03', 'lastpair', 12, 1], ['2026-11-05', 'blitz', 6, 2], ['2026-11-07', 'long', 18, 3]]) {
    const d = Games.today('sixes', k), inputs = []; for (let b = 0; b < balls; b++) inputs.push({ tick: 0, ball: b, type: 'foot', v: 'front' });
    const r = replayInnings(d, { key: k, bat: 'hopaburra', helper: 'Hints' }, inputs), used = inputs.filter(e => e.ball < r.balls);
    const rec = { key: k, no: d.no, runs: r.runs, wkts: r.wkts, balls: r.balls, log: r.log, bat: 'hopaburra', helper: 'Hints', ground: d.ground }, y = SX.replay(rec, used), why = Games.get('sixes').check(rec);
    ok(d.rule.id === id && d.rules.balls === balls && d.rules.wickets === w && y.matched && !why.length && (r.balls === balls || r.wkts === w), `Sixes daily rule "${d.rule.name}" (${d.headline}, ${k}) replays and passes the check: ${rec.runs}/${rec.wkts} off ${rec.balls}${why.length ? ' ' + why : ''}`); }
  { const k = '2026-11-04', e = Games.event('sixes', k), day = SX.dayOf({ event: e.week }), inputs = []; for (let b = 0; b < e.balls; b++) inputs.push({ tick: 0, ball: b, type: 'foot', v: 'front' });
    const r = replayInnings(day, { bat: 'hopaburra', helper: 'Hints' }, inputs), used = inputs.filter(x => x.ball < r.balls);
    const rec = { key: k, event: e.week, runs: r.runs, wkts: r.wkts, balls: r.balls, log: r.log, bat: 'hopaburra', helper: 'Hints' };
    ok(SX.replay(rec, used).matched && day.target === e.target, `Sixes event "${e.name}" (${e.text}) replays: ${rec.runs}/${rec.wkts} off ${rec.balls}`);
    const low = replayInnings(Object.assign({}, day, { target: 1 }), { bat: 'hopaburra', helper: 'Hints' }, inputs);
    ok(r.runs < 1 || (low.runs >= 1 && low.balls <= r.balls), 'Sixes event: a chase ends when its target is reached'); }
  // No old logs are kept for Sixes either: a sim change drops the replays of the sim before it (Nelson, 2026-10-24). The
  // played innings above use the live replay pack, so they always test it.
}

// ---- Scout Swing (api/_lib/replay/swing.js on golf-v3/rules.js, sim.js, holes.js) ----
{ const G3 = require('./_lib/replay/swing.js');
  const KG = '2026-10-27', A3 = playRound(KG, 'daily'), x = G3.replay(A3.rec, A3.inputs);
  ok(x.matched, `Scout Swing: a Daily Round replays to the same scorecard (${A3.rec.holes.join(', ')}: ${A3.rec.strokes.join('-')}, ${A3.inputs.length} strokes, ${JSON.stringify(A3.inputs).length} bytes), ${x.cpuMs} ms of CPU`);
  ok(Games.get('swing').check(A3.rec).length === 0, 'Scout Swing: the record passes the registry check: ' + (Games.get('swing').check(A3.rec).join('; ') || 'ok'));
  { const rec = clone(A3.rec); rec.strokes[1] -= 1; rec.total -= 1; rec.toPar -= 1; const y = G3.replay(rec, A3.inputs); ok(!y.matched && y.problems.some(p => /strokes do not match/.test(p)), 'Scout Swing: an edited hole score is caught: ' + y.problems[0]); }
  { const rec = clone(A3.rec); rec.putts[2] = Math.max(0, rec.putts[2] - 1) === rec.putts[2] ? rec.putts[2] + 1 : rec.putts[2] - 1; const y = G3.replay(rec, A3.inputs); ok(!y.matched && y.problems.some(p => /putts do not match/.test(p)), 'Scout Swing: edited putts are caught'); }
  { const inputs = clone(A3.inputs); const i = inputs.findIndex(e => e.club !== 'P'); inputs[i].p = 60; /* a topped tee shot: the rest of the log no longer fits */ const y = G3.replay(A3.rec, inputs); ok(!y.matched, 'Scout Swing: an edited stroke is caught: ' + y.problems[0]); }
  { const inputs = A3.inputs.filter(e => e.hole !== 3); const y = G3.replay(A3.rec, inputs); ok(!y.matched && y.problems.some(p => /ends before the round/.test(p)), 'Scout Swing: a truncated log is caught'); }
  { const inputs = clone(A3.inputs); inputs[0].club = 'X9'; ok(/unknown club/.test(G3.replay(A3.rec, inputs).problems[0]), 'Scout Swing: an unknown club is caught'); }
  { const inputs = clone(A3.inputs); inputs[1].wob = 400; ok(/bad gesture numbers/.test(G3.replay(A3.rec, inputs).problems[0]), 'Scout Swing: gesture numbers out of range are caught'); }
  { const inputs = clone(A3.inputs); inputs[3].hole = 1; inputs[3].tick = 0; ok(!G3.replay(A3.rec, inputs).matched, 'Scout Swing: holes out of order are caught'); }
  { const rec = clone(A3.rec); rec.holes = rec.holes.slice().reverse(); ok(G3.replay(rec, A3.inputs).problems.some(p => /holes do not match/.test(p)), 'Scout Swing: another day\'s holes are caught'); }
  // the hole pools by date (golf-v3/holes.js POOLS): a second day on the 27-hole pool replays too
  { const B = playRound('2026-10-30', 'daily', 2), y = G3.replay(B.rec, B.inputs); ok(y.matched, `Scout Swing: a day on the 27-hole pool replays (2026-10-30, ${B.rec.holes.join(', ')}: ${B.rec.strokes.join('-')})`); }
  // v8 Saltmarsh v2 (golf-v3/holes.js SM2_FROM, 2026-11-30): the new holes have new ids, so the days before keep the old Saltmarsh holes and
  // their replays; the days from it draw the new ones
  // (Nelson, 2026-11-13: all four v2 courses start on 2026-11-09, so the days are found from SM2_FROM: the day before, and the first days
  // from it whose Daily has two Saltmarsh v2 holes and whose Weekend has five)
  { const HO = require('../golf-v3/holes.js'), RUs = require('../golf-v3/rules.js'), dayAt = k => new Date(Date.parse(HO.SM2_FROM + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
    const smv2 = (k, m) => RUs.round(dayAt(k), m).holes.filter(id => /^sm\dv2@/.test(id)).length, firstDay = (m, n) => { for (let k = 0; k < 400; k++) if (smv2(k, m) >= n) return dayAt(k); return null; };
    const PRE = dayAt(-1), DN = firstDay('daily', 2), DW = firstDay('weekend', 5), OLD = playRound(PRE, 'daily', 1), y = G3.replay(OLD.rec, OLD.inputs);
    ok(HO.SM2_FROM === '2026-11-09' && OLD.rec.holes.some(id => /^sm\d@/.test(id)) && y.matched, `Scout Swing: the last day on the old Saltmarsh holes replays (${PRE}, ${OLD.rec.holes.join(', ')}: ${OLD.rec.strokes.join('-')})`);
    const N = playRound(DN, 'daily', 1), z = G3.replay(N.rec, N.inputs);
    ok(N.rec.holes.filter(id => /^sm\dv2@/.test(id)).length >= 2 && z.matched, `Scout Swing: a Daily on the Saltmarsh v2 holes replays (${DN}, ${N.rec.holes.join(', ')}: ${N.rec.strokes.join('-')}), ${z.cpuMs} ms of CPU`);
    ok(Games.get('swing').check(N.rec).length === 0, 'Scout Swing: a Saltmarsh v2 record passes the registry check: ' + (Games.get('swing').check(N.rec).join('; ') || 'ok'));
    const W = playRound(DW, 'weekend', 2), wz = G3.replay(W.rec, W.inputs);
    ok(W.rec.holes.filter(id => /^sm\dv2@/.test(id)).length >= 5 && wz.matched, `Scout Swing: a Weekend on the Saltmarsh v2 holes replays (${W.rec.holes.join(', ')}: ${W.rec.strokes.join('-')})`);
    { const rec = clone(N.rec); rec.holes = rec.holes.map(id => id.replace(/^(sm\d)v2@/, '$1@')); ok(G3.replay(rec, N.inputs).problems.some(p => /holes do not match/.test(p)), 'Scout Swing: an old Saltmarsh hole claimed on a new day is caught'); }
    { const rec = clone(OLD.rec); rec.holes = rec.holes.map(id => id.replace(/^(sm\d)@/, '$1v2@')); ok(G3.replay(rec, OLD.inputs).problems.some(p => /holes do not match/.test(p)), 'Scout Swing: a new Saltmarsh hole claimed on an old day is caught'); } }
  // v9 courses v2 (golf-v3/holes.js LW2_FROM and the later dates): for each course, the last Daily with an old hole replays, and a Daily and a
  // Weekend on the new holes replay; an old hole claimed on a new day, and a new hole on an old day, are caught
  { const HO = require('../golf-v3/holes.js'), RU = require('../golf-v3/rules.js'), V9 = [['Longwater', 'lw', HO.LW2_FROM], ['Heron Pines', 'hp', HO.HP2_FROM], ['Arvenwald', 'my', HO.MY2_FROM]];
    for (const [name, p, from] of V9) { const re = new RegExp('^' + p + '\\dv2$'), base = id => id.split('@')[0], isNew = id => re.test(base(id)), oldOf = {}, newOf = {};
      for (const s of HO.SPECS) if (s.retired && re.test(s.retired)) { oldOf[s.retired] = s.id; newOf[s.id] = s.retired; }
      const isOld = id => !!newOf[base(id)], day = d => new Date(Date.parse(from + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10), swap = (id, M) => M[base(id)] + id.slice(base(id).length);
      const joins = !HO.POOLS.some(q => q.ids.some(id => newOf[id])); let b = -1, a = 0, w = 0; while (!joins && !RU.round(day(b), 'daily').holes.some(isOld)) b--; while (RU.round(day(a), 'daily').holes.filter(isNew).length < 2) a++; while (RU.round(day(w), 'weekend').holes.filter(isNew).length < 5) w++; // joins: the course was never in the ranked pools (Arvenwald)
      const OLD = playRound(day(b), 'daily', 1), y = G3.replay(OLD.rec, OLD.inputs);
      ok(y.matched && (!joins || !OLD.rec.holes.some(id => /^my/.test(id))), `Scout Swing: a Daily ${joins ? 'before the ' + name + ' holes join' : 'on the old ' + name + ' holes'} replays (${day(b)}, ${OLD.rec.holes.join(', ')}: ${OLD.rec.strokes.join('-')})`);
      const N = playRound(day(a), 'daily', 1), z = G3.replay(N.rec, N.inputs);
      ok(z.matched, `Scout Swing: a Daily on the ${name} v2 holes replays (${day(a)}, ${N.rec.holes.join(', ')}: ${N.rec.strokes.join('-')}), ${z.cpuMs} ms of CPU`);
      ok(Games.get('swing').check(N.rec).length === 0, `Scout Swing: a ${name} v2 record passes the registry check: ` + (Games.get('swing').check(N.rec).join('; ') || 'ok'));
      const W = playRound(day(w), 'weekend', 2), wz = G3.replay(W.rec, W.inputs);
      ok(wz.matched, `Scout Swing: a Weekend on the ${name} v2 holes replays (${day(w)}, ${W.rec.holes.join(', ')}: ${W.rec.strokes.join('-')})`);
      { const rec = clone(N.rec); rec.holes = rec.holes.map(id => isNew(id) ? swap(id, oldOf) : id); ok(G3.replay(rec, N.inputs).problems.some(q => /holes do not match/.test(q)), `Scout Swing: an old ${name} hole claimed on a new day is caught`); }
      { const rec = clone(OLD.rec), sub = id => { const P = HO.hole(id).par, q = HO.SPECS.find(s => re.test(s.id) && s.par === P); return q.id + id.slice(base(id).length); }; rec.holes = rec.holes.map(id => isOld(id) ? swap(id, newOf) : joins ? sub(id) : id); ok(G3.replay(rec, OLD.inputs).problems.some(q => /holes do not match/.test(q)), `Scout Swing: a new ${name} hole claimed on an old day is caught`); } } }
  // v9c Granite Knoll redesigned (golf-v3/holes.js MY3_FROM): the last days with my2v2 replay, a Daily with my2v3 replays, and either id
  // claimed on the other's day is caught
  { const HO = require('../golf-v3/holes.js'), RU = require('../golf-v3/rules.js'), day = d => new Date(Date.parse(HO.MY3_FROM + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10), has = (k, id) => RU.round(k, 'daily').holes.some(h => h.split('@')[0] === id);
    let b = -1, a = 0; while (!has(day(b), 'my2v2')) b--; while (!has(day(a), 'my2v3')) a++;
    const O = playRound(day(b), 'daily', 1), N = playRound(day(a), 'daily', 1), y = G3.replay(O.rec, O.inputs), z = G3.replay(N.rec, N.inputs);
    ok(y.matched, `Scout Swing: a Daily with the old Granite Knoll (my2v2) replays (${day(b)}, ${O.rec.holes.join(', ')}: ${O.rec.strokes.join('-')})`);
    ok(z.matched && Games.get('swing').check(N.rec).length === 0, `Scout Swing: a Daily with the new Granite Knoll (my2v3) replays (${day(a)}, ${N.rec.holes.join(', ')}: ${N.rec.strokes.join('-')})`);
    { const rec = clone(N.rec); rec.holes = rec.holes.map(id => id.replace(/^my2v3@/, 'my2v2@')); ok(G3.replay(rec, N.inputs).problems.some(q => /holes do not match/.test(q)), 'Scout Swing: my2v2 claimed on a my2v3 day is caught'); }
    { const rec = clone(O.rec); rec.holes = rec.holes.map(id => id.replace(/^my2v2@/, 'my2v3@')); ok(G3.replay(rec, O.inputs).problems.some(q => /holes do not match/.test(q)), 'Scout Swing: my2v3 claimed on a my2v2 day is caught'); } }
  // the assist levels (golf-v3/rules.js LEVELS): Beginner and Amateur help the strike in the sim, so a record replays at its own level.
  // The rounds are played by the difficulty harness's median golfer (tools/difficulty/swing.js), which logs a target ring as the game does
  { const SWB = require('../tools/difficulty/swing.js'), RU = require('../golf-v3/rules.js'), HO = require('../golf-v3/holes.js');
    const at = (key, level, seed) => { const R = Object.assign(RU.round(key, 'daily'), { level }), P = SWB.golfer('median', seed, level), inputs = [];
      R.holes.forEach((id, k) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, k + 1), { hole: k + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); } });
      const r = RU.recordFrom(R, inputs), pars = R.holes.map(id => HO.hole(id).par), par = pars.reduce((x, y) => x + y, 0);
      return { rec: { key, no: Games.today('swing', key).no, mode: 'daily', holes: R.holes, pars, strokes: r.strokes, putts: r.putts, total: r.total, par, toPar: r.toPar, puttsTotal: r.putts.reduce((x, y) => x + y, 0), skyLabel: R.sky.mph + ' mph wind', level }, inputs }; };
    let C = null, tries = 0; for (let sd = 1; sd <= 12 && !C; sd++) { const B = at('2026-11-04', 'beginner', sd); tries = sd; if (!G3.replay(Object.assign(clone(B.rec), { level: 'elite' }), B.inputs).matched) C = B; }
    ok(!!C, `Scout Swing: a Beginner round whose help changed the card is found (${tries} rounds)`);
    if (C) { const y = G3.replay(C.rec, C.inputs); ok(y.matched, `Scout Swing: a Beginner round replays at its own level (${C.rec.strokes.join('-')}): ${y.problems.join('; ') || 'ok'}`);
      ok(Games.get('swing').check(C.rec).length === 0, 'Scout Swing: a record with a level passes the registry check: ' + (Games.get('swing').check(C.rec).join('; ') || 'ok'));
      ok(!G3.replay(Object.assign(clone(C.rec), { level: 'elite' }), C.inputs).matched, 'Scout Swing: the same log claimed at Elite (no help) is caught');
      ok(/unknown assist level/.test(G3.replay(Object.assign(clone(C.rec), { level: 'coach' }), C.inputs).problems[0] || ''), 'Scout Swing: an unknown level is caught by the replay');
      ok(Games.get('swing').check(Object.assign(clone(C.rec), { level: 'coach' })).some(w => /assist setting/.test(w)), 'Scout Swing: an unknown level is caught by the registry check'); }
    { const B = at('2026-11-05', 'elite', 3), y = G3.replay(B.rec, B.inputs); ok(y.matched, `Scout Swing: an Elite round replays (${B.rec.strokes.join('-')})`); } }
  // clean drops (golf-v3/rules.js dropAt, DROPS.md): from DROPS_FROM a ball in water or an unplayable lie drops on a clean spot. A day before
  // it keeps the old drop, so its ranked replays still verify (golf-v3/drops-golden.json: real logs with water, frozen before the change)
  { const RU = require('../golf-v3/rules.js'), HO = require('../golf-v3/holes.js'), SWB = require('../tools/difficulty/swing.js'), G = require('../golf-v3/drops-golden.json');
    const recOf = (R, inputs, level) => { const r = RU.recordFrom(R, inputs), pars = R.holes.map(id => HO.hole(id).par), par = pars.reduce((x, y) => x + y, 0);
      return { key: R.key, no: Games.today('swing', R.key).no, mode: R.mode, holes: R.holes, pars, strokes: r.strokes, putts: r.putts, total: r.total, par, toPar: r.toPar, puttsTotal: r.putts.reduce((x, y) => x + y, 0), skyLabel: R.sky.mph + ' mph wind', level }; };
    const GB = G.filter(x => x.key < RU.DROPS_FROM); // the frozen rounds before the clean drops (the later solver logs now play the new rule)
    ok(GB.length >= 1, 'Scout Swing: a frozen round from before the clean drops is there');
    for (const g of [GB.find(x => x.mode === 'daily') || GB[0], GB.find(x => x.mode === 'weekend')].filter(Boolean)) { const R = Object.assign(RU.round(g.key, g.mode), { level: g.level }), rec = recOf(R, g.inputs, g.level), y = G3.replay(rec, g.inputs);
      ok(y.matched && rec.strokes.join() === g.strokes.join(), `Scout Swing: a frozen ${g.mode} with water from before the clean drops still replays to its card (${g.key}: ${g.strokes.join('-')})`); }
    let N = null; for (let k = 0; k < 20 && !N; k++) { const key = new Date(Date.parse(RU.DROPS_FROM) + k * 864e5).toISOString().slice(0, 10), R = Object.assign(RU.round(key, 'daily'), { level: 'intermediate' }), P = SWB.golfer('novice', k + 1, 'intermediate'), inputs = []; let dr = 0;
      R.holes.forEach((id, h) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, h + 1), { hole: h + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); if (st.drop && st.pen !== 'ob') dr++; } });
      if (dr) N = { rec: recOf(R, inputs, 'intermediate'), inputs, dr }; }
    ok(!!N, 'Scout Swing: a Daily with a clean drop is found from ' + RU.DROPS_FROM);
    if (N) { const y = G3.replay(N.rec, N.inputs); ok(y.matched, `Scout Swing: a Daily with ${N.dr} clean drop(s) replays (${N.rec.key}: ${N.rec.strokes.join('-')}): ${y.problems.join('; ') || 'ok'}`);
      ok(Games.get('swing').check(N.rec).length === 0, 'Scout Swing: a record with drops passes the registry check');
      const R1 = Object.assign(RU.round(N.rec.key, 'daily'), { level: 'intermediate', dropsV: 1 }), old = RU.recordFrom(R1, N.inputs);
      if (old.strokes.join() !== N.rec.strokes.join()) { const rec = Object.assign(clone(N.rec), { strokes: old.strokes, putts: old.putts, total: old.total, toPar: old.toPar });
        ok(!G3.replay(rec, N.inputs).matched, 'Scout Swing: a card worked out with the old drops on a new day is caught'); } } }
  // the lie at the ball (golf-v3/rules.js LIES_FROM, LIES.md): from LIES_FROM the lie kinds and the slope at the ball change the strike. A day
  // before it keeps the old lie, so its ranked replays still verify (golf-v3/lies-golden.json: solver rounds frozen before the change)
  { const RU = require('../golf-v3/rules.js'), HO = require('../golf-v3/holes.js'), SWB = require('../tools/difficulty/swing.js'), G = require('../golf-v3/lies-golden.json').rounds.filter(x => x.key < RU.LIES_FROM);
    const recOf = (R, inputs, level) => { const r = RU.recordFrom(R, inputs), pars = R.holes.map(id => HO.hole(id).par), par = pars.reduce((x, y) => x + y, 0);
      return { key: R.key, no: Games.today('swing', R.key).no, mode: R.mode, holes: R.holes, pars, strokes: r.strokes, putts: r.putts, total: r.total, par, toPar: r.toPar, puttsTotal: r.putts.reduce((x, y) => x + y, 0), skyLabel: R.sky.mph + ' mph wind', level }; };
    for (const g of [G.find(x => x.mode === 'daily'), G.find(x => x.mode === 'weekend')].filter(Boolean)) { const R = Object.assign(RU.round(g.key, g.mode), { level: g.level }), rec = recOf(R, g.inputs, g.level), y = G3.replay(rec, g.inputs);
      ok(y.matched && rec.strokes.join() === g.strokes.join(), `Scout Swing: a frozen ${g.mode} from before the new lie still replays to its card (${g.key}: ${g.strokes.join('-')})`); }
    let N = null; for (let k = 0; k < 10 && !N; k++) { const key = new Date(Date.parse(RU.LIES_FROM) + k * 864e5).toISOString().slice(0, 10), R = Object.assign(RU.round(key, 'daily'), { level: 'intermediate' }), P = SWB.golfer('novice', k + 21, 'intermediate'), inputs = []; let lk = 0;
      R.holes.forEach((id, h) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, h + 1), { hole: h + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); if (st.last.lieKind) lk++; } });
      const old = RU.recordFrom(Object.assign(RU.round(key, 'daily'), { level: 'intermediate', liesV: 1 }), inputs), rec = recOf(R, inputs, 'intermediate');
      if (lk && old.strokes.join() !== rec.strokes.join()) N = { rec, inputs, lk, old }; }
    ok(!!N, 'Scout Swing: a Daily whose card the new lie changed is found from ' + RU.LIES_FROM);
    if (N) { const y = G3.replay(N.rec, N.inputs); ok(y.matched, `Scout Swing: a Daily on the new lie (${N.lk} strokes from a lie kind) replays (${N.rec.key}: ${N.rec.strokes.join('-')}): ${y.problems.join('; ') || 'ok'}`);
      ok(Games.get('swing').check(N.rec).length === 0, 'Scout Swing: a record on the new lie passes the registry check');
      const rec = Object.assign(clone(N.rec), { strokes: N.old.strokes, putts: N.old.putts, total: N.old.total, toPar: N.old.toPar });
      ok(!G3.replay(rec, N.inputs).matched, 'Scout Swing: a card worked out with the old lie on a new day is caught'); } }
  // the record the game sends while it plays (one hole done) passes the registry check as it stands
  { const rec = Object.assign(clone(A3.rec), { holes: A3.rec.holes.slice(0, 1), pars: A3.rec.pars.slice(0, 1), strokes: A3.rec.strokes.slice(0, 1), putts: A3.rec.putts.slice(0, 1), abandoned: true });
    rec.total = rec.strokes[0]; rec.puttsTotal = rec.putts[0]; ok(Games.get('swing').check(rec).length === 0, 'Scout Swing: a progress record (one hole) passes the registry check'); }
}

console.log(`\n${pass} passed, ${fail} failed (Smash, Sixes and Scout Swing replay checks, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exitCode = fail ? 1 : 0;
}
