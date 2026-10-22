// v24 sweep: running-between-wickets fuzz. Real sim, hit balls, random call sequences (go / go-again / back) at random ticks.
// Invariants: never stuck, run count matches completed legs (+ overthrow / boundary), run-outs only while running, strike parity.
const C0 = require('./config.js'), Sim = require('./sim.js');
const C = Sim.applyVenue(C0, 'english'); const N = +(process.env.N || 1500);
function h(a, b) { let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; }
const bad = {}, stat = { hit: 0, ran: 0, outs: 0, ro: 0, runs: {}, ot: 0, stuck: 0 }; const flag = (k, s) => { (bad[k] = bad[k] || []).length < 3 && bad[k].push(s); };
for (let s = 1; s <= N; s++) { const bw = ['machine', 'trundler', 'quick', 'offspin'][s % 4];
  const S = Sim.create(C, s * 31 + 7, bw); const foot = S.d.variation === 'short' ? 'back' : 'front', hx = foot === 'front' ? 0.55 : -0.7;
  const ang = (h(s, 1) - 0.5) * 2.6, ax = Math.sin(ang), ay = -Math.cos(ang), sp = 0.5 + 0.45 * h(s, 2);
  const P = Sim.predict(C, S.seed, bw, foot, hx, { ax, ay, speed: sp }); Sim.input(S, { type: 'hips', hx, hz: 0 });
  const t = P.cross ? Math.round(P.cross.tick - Sim.swingDur(C, sp) * C.hz) : -1; const calls = []; let hitTick = -1, k = 0;
  while (S.phase !== 'done' && S.tick < 45 * C.hz) { if (S.tick === t) Sim.input(S, { type: 'swing', ax, ay, speed: sp, loft: h(s, 3) < 0.15 ? 0.6 : 0 });
    if (S.hit && hitTick < 0) hitTick = S.tick;
    if (hitTick >= 0 && S.phase === 'hit') { const dtk = S.tick - hitTick; for (const [at, c] of [[Math.round(h(s, 4) * 60), 'go'], [Math.round(60 + h(s, 5) * 200), h(s, 6) < 0.5 ? 'go' : null], [Math.round(80 + h(s, 7) * 250), h(s, 8) < 0.3 ? 'back' : null]]) if (c && dtk === at) { Sim.input(S, { type: 'run', call: c }); calls.push(c + '@' + dtk); } }
    Sim.step(S); }
  if (S.phase !== 'done') { stat.stuck++; flag('stuck (no result in 45 s)', { s, bw, calls, phase: S.phase, run: S.run && { c: S.run.completed, i: S.run.intent, g: S.run.going, sp: S.run.s.p, np: S.run.n.p } }); continue; }
  if (!S.hit) continue; stat.hit++; const R = S.result, run = S.run; if (calls.length) stat.ran++; if (R.out) stat.outs++; stat.runs[R.runs] = (stat.runs[R.runs] || 0) + 1;
  if (!Number.isInteger(R.runs) || R.runs < 0 || R.runs > 8) flag('bad run count', { s, R });
  if (R.runOut) { stat.ro++; if (!calls.some(c => c.startsWith('go'))) flag('run out without a run call', { s, calls, R }); }
  if (R.overthrow) stat.ot++;
  const boundary = R.runs === 4 || R.runs === 6 || /BOUNDARY|FOUR|SIX/i.test(R.how || '');
  if (run && !R.out && !boundary && !R.overthrow && R.runs !== run.completed && !(R.runs === run.completed + 1 && run.going && [run.s, run.n].every(r => r.goal !== r.end))) flag('runs != completed legs', { s, calls, runs: R.runs, completed: run.completed, how: R.how });
  if (run && !calls.length && !boundary && !R.overthrow && R.runs > 0 && !R.out) flag('runs scored with no call', { s, R: { runs: R.runs, how: R.how } });
  if (R.strikeRotated != null && !boundary && R.strikeRotated !== ((R.runs % 2) === 1)) flag('strike parity', { s, R: { runs: R.runs, sr: R.strikeRotated } });
  if (run && !R.out && !boundary && !run.going && !R.overthrow && !calls.length) for (const [nm, r] of [['striker', run.s], ['non-striker', run.n]]) { const inGround = r.end === 0 ? r.p <= (C.running && C.running.crease || 1.22) + 0.6 : r.p >= run.L - (C.running && C.running.crease || 1.22) - 0.6; if (!inGround && !R.overthrow) flag('runner left out of ground at the end', { s, calls, comp: run.completed, int: run.intent, nm, p: +r.p.toFixed(2), end: r.end, L: run.L, how: R.how }); }
}
const nb = Object.values(bad).reduce((a, b) => a + b.length, 0);
console.log('running fuzz', JSON.stringify(stat)); for (const [k, v] of Object.entries(bad)) console.log('ISSUE', k, JSON.stringify(v).slice(0, 600));
console.log(nb ? 'FAIL running fuzz' : `PASS running fuzz: ${stat.hit} hits, ${stat.ran} with calls, ${stat.ro} run-outs, 0 stuck`); process.exit(nb ? 1 : 0);
