// The partner's read is honest (RUNNING.md 3 and 11, the lock for sim v32.1): a batter who calls Run only on green, 0.3 s after the
// light turns green, is run out on at most 3 percent of his calls at Coach and at Hints. The shipped batting model plays real balls from
// the Daily attacks' bowlers; the read is refreshed every 0.1 s of sim time, as main.js shows it. node runread.test.js [--balls 60] (balls per bowler)
const C0 = require('./config.js'), Sim = require('./sim.js');
const HZ = C0.hz, argv = process.argv.slice(2), NB = +(argv[argv.indexOf('--balls') + 1] || 60) || 60, REACT = 0.3, MAX = 0.03;
const HELPERS = { Coach: 'beginner', Hints: 'intermediate' }, BOWLERS = ['quick', 'offspin', 'trundler', 'express', 'legspin'];
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const h01 = (a, b) => { let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; };

// one ball: an attacking stroke to a seeded direction, swung at the ideal moment plus a seeded error; Run on green after REACT
function ball(C, seed, bw, callAt) { // callAt: replay a call on this tick with no read
  const S = Sim.create(C, seed, bw), aim = -70 + 160 * h01(seed, 1), err = Math.round((h01(seed, 2) - 0.5) * 0.06 * HZ), rad = aim * Math.PI / 180, ax = Math.sin(rad), ay = -Math.cos(rad);
  const tI = S.releaseTick + Math.round(0.25 * HZ); let commit = null, read = null, next = 0, want = 0, called = false, greenAt = null;
  while (S.phase !== 'done' && S.tick < 30 * HZ) {
    if (S.tick === tI) Sim.input(S, { type: 'intent', dir: aim, mode: 'attack' });
    if (S.tick > tI && commit == null) { const ic = Sim.idealCommit(S); if (ic != null) commit = Math.max(S.tick, ic + err); }
    if (commit != null && S.tick >= commit && S.b2 && !S.b2.sw) Sim.input(S, { type: 'swing', ax, ay, speed: 0.5 + 0.35 * h01(seed, 3), loft: 0, keep: true });
    if (callAt != null) { if (S.tick === callAt) { Sim.input(S, { type: 'run', call: 'go' }); called = true; } }
    else if (S.hit && S.phase === 'hit' && !called) {
      if (S.tick >= next) { next = S.tick + 24; read = Sim.runRead(S); }
      if (read && read.call === 'yes') { if (!want) { want = S.tick + Math.round(REACT * HZ); greenAt = read.margin; } if (S.tick >= want) { Sim.input(S, { type: 'run', call: 'go' }); called = S.tick; } }
      else want = 0;
    }
    Sim.step(S);
  }
  return { called: called !== false, callTick: typeof called === 'number' ? called : null, out: !!(S.result && /RUN OUT/.test(S.result.how || '')), runs: S.result ? S.result.runs | 0 : 0, greenAt, gather: S.runPlan && S.runPlan.gather, how: S.result && S.result.how };
}

for (const helper of Object.keys(HELPERS)) {
  const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, 'aussie'))); C.assistLevel = C.assist.tier[HELPERS[helper]]; C.netsPick = null; C.fieldOver = 1;
  let calls = 0, outs = 0, runs = 0; const ex = [];
  for (const bw of BOWLERS) for (let i = 0; i < NB; i++) { const x = ball(C, (31000 + i * 7919) >>> 0, bw);
    if (!x.called) continue; calls++; runs += x.runs; if (x.out) { outs++; if (ex.length < 4) ex.push(`${bw} ${(31000 + i * 7919) >>> 0} ${x.gather} green at ${x.greenAt} m`); } }
  const share = outs / Math.max(1, calls);
  ok(calls >= NB * BOWLERS.length / 10, `${helper}: the green light is called on enough balls to judge it (${calls} calls on ${NB * BOWLERS.length} balls)`);
  ok(share <= MAX, `${helper}: a batter who runs on green ${REACT} s after it is run out on ${(100 * share).toFixed(1)}% of calls (${outs}/${calls}, at most ${100 * MAX}%), ${(runs / Math.max(1, calls)).toFixed(2)} runs a call${ex.length ? '; ' + ex.join(' | ') : ''}`);
}
{ // the read never changes the ball: the look ahead runs on a copy, so the same calls replayed with no read give the same result
  const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, 'aussie'))); C.assistLevel = C.assist.tier.intermediate; C.netsPick = null; C.fieldOver = 1;
  let same = 0, n = 0;
  for (let i = 0; i < 40 && n < 12; i++) { const seed = (52000 + i * 7919) >>> 0, a = ball(C, seed, 'trundler'); if (a.callTick == null) continue;
    const b = ball(C, seed, 'trundler', a.callTick); n++; if (a.how === b.how && a.runs === b.runs) same++; }
  ok(n >= 6 && same === n, `the read is a look ahead on a copy: a called ball replays the same with no read (${same}/${n})`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
