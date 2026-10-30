// Sixes running lab: running between the wickets, measured in the real sim (sixes/prototype/sim.js) on real hit balls. No browser.
// Each hit ball is played again with a set of call plans on the same seed and swing (the ball and the field do not depend on the
// calls until the throw), and both batters are read every tick: the call, start, speed, the turn, the grounding, the throw, the result.
// node tools/mechanics/sixes/running.mjs [--balls 1200] [--json out.json] [--venue english]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), require = createRequire(import.meta.url);
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const C0 = require(ROOT + '/sixes/prototype/config.js'), Sim = require(ROOT + '/sixes/prototype/sim.js');
const C = Sim.applyVenue(C0, opt('venue') || 'english'); if (opt('read-yes') != null) C.running = { ...C.running, read: { ...C.running.read, yes: +opt('read-yes') } }; const HZ = C.hz, K = C.running, NB = +(opt('balls') || 1200), jsonAt = opt('json');
const h = (a, b) => { let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; };
const BOWLERS = ['machine', 'trundler', 'clubspin', 'quick', 'offspin', 'express', 'legspin'];

// one ball: a swing like a player's (qa_running.cjs), then the plan's calls (seconds after contact). Returns the per-tick record.
function play(seed, bw, sw, plan) {
  const S = Sim.create(C, seed, bw), foot = S.d.variation === 'short' ? 'back' : 'front', hx = foot === 'front' ? 0.55 : -0.7;
  const P = Sim.predict(C, S.seed, bw, foot, hx, sw); Sim.input(S, { type: 'hips', hx, hz: 0 });
  const fn = typeof plan === 'function' ? plan : null, t0 = P.cross ? Math.round(P.cross.tick - Sim.swingDur(C, sw.speed) * HZ) : -1, calls = fn ? [] : [...(plan || [])].sort((a, b) => a[0] - b[0]), done = [], ticks = [];
  let hit = -1, k = 0;
  while (S.phase !== 'done' && S.tick < 45 * HZ) {
    if (S.tick === t0) Sim.input(S, { type: 'swing', ...sw });
    if (S.hit && hit < 0) hit = S.tick;
    if (hit >= 0 && S.phase === 'hit') { const e = (S.tick - hit) / HZ; while (k < calls.length && calls[k][0] <= e + 1e-9) { Sim.input(S, { type: 'run', call: calls[k][1] }); done.push([+e.toFixed(3), calls[k][1]]); k++; }
      if (fn && (S.tick - hit) % 24 === 0) { const c = fn(S, e); if (c) { Sim.input(S, { type: 'run', call: c }); done.push([+e.toFixed(3), c]); } } }
    Sim.step(S);
    if (hit >= 0 && S.run && S.run.s.start != null && S.phase === 'hit') { const R = S.run; ticks.push([S.tick, R.s.p, R.s.v, R.s.state, R.n.p, R.n.v, R.n.state, R.completed]); }
  }
  if (hit < 0 || !S.hit) return null;
  const B0 = S.hitV || null;
  return { S, hit, ticks, calls: done };
}
// the launch direction from the first ball positions after contact (0 = straight back past the bowler, +90 = square on the off side, 180 = fine)
function launchAz(seed, bw, sw) { const S = Sim.create(C, seed, bw), foot = S.d.variation === 'short' ? 'back' : 'front', hx = foot === 'front' ? 0.55 : -0.7;
  const P = Sim.predict(C, S.seed, bw, foot, hx, sw); Sim.input(S, { type: 'hips', hx, hz: 0 }); const t0 = P.cross ? Math.round(P.cross.tick - Sim.swingDur(C, sw.speed) * HZ) : -1; let p0 = null;
  while (S.phase !== 'done' && S.tick < 12 * HZ) { if (S.tick === t0) Sim.input(S, { type: 'swing', ...sw }); Sim.step(S); if (S.hit && !p0) p0 = { x: S.ball.x, y: S.ball.y, t: S.tick };
    if (p0 && S.tick - p0.t >= 24) { const dx = S.ball.x - p0.x, dy = S.ball.y - p0.y; return { az: Math.atan2(dx, -dy) * 180 / Math.PI, v: Math.hypot(dx, dy) / (24 / HZ) }; } }
  return null; }

// the full runner track: the live ticks, then the sim's own track past the gather (it runs on to the throw's arrival, 30 per second)
function track(r) { const out = r.ticks.map(t => ({ tick: t[0], s: t[1], sv: t[2], ss: t[3], n: t[4], nv: t[5], ns: t[6], c: t[7] })); const last = out.length ? out[out.length - 1].tick : -1;
  const T = r.S.run.track; for (let i = 0; i < T.length; i++) { if (T[i][0] <= last) continue; const prev = i ? T[i - 1] : null, dt = prev ? (T[i][0] - prev[0]) / HZ : 1;
    out.push({ tick: T[i][0], s: T[i][1], sv: prev ? (T[i][1] - prev[1]) / dt : 0, ss: T[i][3], n: T[i][2], nv: prev ? (T[i][2] - prev[2]) / dt : 0, ns: T[i][4], ff: true }); }
  return out; }
const L = Sim.newRun(C).L, IN = K.groundReach;

// kinematics of one batter in a clean run of k runs, from the striker's or the non-striker's track
function kin(tr, who, hit, call) {
  const p = who === 's' ? 's' : 'n', v = who === 's' ? 'sv' : 'nv', st = who === 's' ? 'ss' : 'ns', T = tr; // the live ticks and the sim's run-on past the gather
  if (!T.length) return null;
  const start = T.find(x => Math.abs(x[v]) > 0.01), top = Math.max(...T.map(x => Math.abs(x[v]))), t90 = T.find(x => Math.abs(x[v]) >= 0.9 * K.vmax);
  // arrivals: the body crossing the in-ground line (bat grounded one reach ahead) at the far end, then back
  const ends = [], turns = []; let goal = who === 's' ? 1 : 0, prevP = T[0][p];
  for (const x of T) { const line = goal === 1 ? L - IN : IN; if ((goal === 1 && prevP < line && x[p] >= line) || (goal === 0 && prevP > line && x[p] <= line)) { ends.push(x.tick); goal = 1 - goal; } prevP = x[p]; }
  // a turn: from the moment the speed falls under 90 percent of the top (the brake) to back over 90 percent the other way
  for (let i = 1; i < T.length; i++) if (T[i][st] === 'turn' && T[i - 1][st] !== 'turn') { const at = i; let a = at, b = at; while (a > 0 && Math.abs(T[a][v]) < 0.9 * K.vmax) a--; while (b < T.length - 1 && Math.abs(T[b][v]) < 0.9 * K.vmax) b++;
    const stopP = T[at][p], lineD = (T[at][p] > L / 2 ? L - T[at][p] : T[at][p]); turns.push({ brakeFrom: +(Math.abs(T[a][p] - stopP)).toFixed(2), stopFromCrease: +lineD.toFixed(2), slowS: +((T[b].tick - T[a].tick) / HZ).toFixed(2), stillS: +(T.filter((x, j) => j >= at && x[st] === 'turn').length / HZ).toFixed(2), vAtLine: null }); }
  return { startS: start ? +((start.tick - hit) / HZ).toFixed(2) : null, afterCallS: start && call != null ? +((start.tick - hit) / HZ - call).toFixed(2) : null, top: +top.toFixed(2), to90S: t90 && start ? +((t90.tick - start.tick) / HZ).toFixed(2) : null,
    ends: ends.map(e => +((e - hit) / HZ).toFixed(2)), firstFromStart: ends.length && start ? +((ends[0] - start.tick) / HZ).toFixed(2) : null, turns, finalP: T[T.length - 1][p] };
}

const q = (a, f) => { const s = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(2) : null; };
const med = a => q(a, 0.5), pct = (n, d) => d ? +(100 * n / d).toFixed(1) : 0;

// ---------------- pure kinematics: the run model alone, no ball and no throw ----------------
// k runs called at once ('go' then 'go' for a two, and 'go' again after each completed run). test: the striker starts at the line with no
// recovery from a stroke, as in the Run-2 and Run-a-Three fitness tests (timed when the bat crosses the line)
function pure(k, test) {
  const CC = test ? { ...C, running: { ...K, strikerRecoverS: 0, recover: { def: 0, drive: 0, cut: 0, sweep: 0, slog: 0, edge: 0, lofted: 0 } } } : C, S = Sim.create(CC, 1, 'machine'); S.phase = 'hit'; S.hit = { tick: S.tick }; const t0 = S.tick;
  Sim.input(S, { type: 'run', call: 'go' }); if (k >= 2) Sim.input(S, { type: 'run', call: 'go' });
  const T = [], lines = []; let done = 0, g = 1, prev = S.run.s.p;
  while (S.tick - t0 < 20 * HZ) { S.tick++; Sim.stepRunners(S, 1 / HZ); const R = S.run;
    if (R.completed > done) { done = R.completed; if (done < k && done >= 1 && R.intent < k) Sim.input(S, { type: 'run', call: 'go' }); }
    const line = g === 1 ? L - IN : IN; if ((g === 1 && prev < line && R.s.p >= line) || (g === 0 && prev > line && R.s.p <= line)) { lines.push((S.tick - t0) / HZ); g = 1 - g; } prev = R.s.p;
    T.push({ t: (S.tick - t0) / HZ, p: R.s.p, v: R.s.v, st: R.s.state }); if (!R.going && R.completed >= k) break; }
  // the turns: from the last moment over 90 percent of top speed before the reverse to the first over it after
  const turns = []; for (let i = 1; i < T.length; i++) if (Math.sign(T[i].v) !== Math.sign(T[i - 1].v) && Math.abs(T[i - 1].v) > 0.01) { let a = i, b = i; while (a > 0 && Math.abs(T[a].v) < 0.9 * K.vmax) a--; while (b < T.length - 1 && Math.abs(T[b].v) < 0.9 * K.vmax) b++;
    const still = T.filter(x => x.st === 'turn' && x.t > T[a].t && x.t < T[b].t).length / HZ; turns.push({ slowS: +(T[b].t - T[a].t).toFixed(2), brakeM: +Math.abs(T[a].p - T[i].p).toFixed(2), bodyFromCreaseM: +Math.min(T[i].p, L - T[i].p).toFixed(2), stillS: +still.toFixed(2) }); }
  const split = d => { const x = T.find(q => q.p >= d); return x ? +x.t.toFixed(2) : null; }, last = T[T.length - 1];
  return { lines: lines.map(x => +x.toFixed(2)), total: lines.length ? +lines[lines.length - 1].toFixed(2) : null, split5: split(5), split10: split(10), top: +Math.max(...T.map(x => Math.abs(x.v))).toFixed(2), turns,
    stopBodyFromCreaseM: +Math.min(last.p, L - last.p).toFixed(2), stopS: +last.t.toFixed(2) }; }
const PURE = { test: { one: pure(1, true), two: pure(2, true), three: pure(3, true) }, game: { one: pure(1, false), two: pure(2, false), three: pure(3, false) } };

// ---------------- the balls ----------------
const balls = [];
for (let s = 1; balls.length < NB && s < NB * 6; s++) {
  const bw = BOWLERS[s % BOWLERS.length], ang = (h(s, 1) - 0.5) * 2.9, sw = { ax: Math.sin(ang), ay: -Math.cos(ang), speed: 0.35 + 0.6 * h(s, 2), loft: h(s, 3) < 0.15 ? 0.6 : 0 };
  const seed = s * 31 + 7, base = play(seed, bw, sw, []); if (!base || !base.S.hit) continue;
  const R0 = base.S.result; if (R0.out && !/RUN OUT/.test(R0.how)) { balls.push({ seed, bw, sw, base: R0, skip: 'out' }); continue; } // caught / played on: no running
  const L0 = launchAz(seed, bw, sw); balls.push({ seed, bw, sw, base: R0, az: L0 ? +L0.az.toFixed(0) : null, exitV: L0 ? +L0.v.toFixed(1) : null });
}
const live = balls.filter(b => !b.skip), bnd = live.filter(b => /FOUR|SIX/.test(b.base.how)), field = live.filter(b => !/FOUR|SIX/.test(b.base.how));

// plans: seconds after contact
const PLANS = {
  none: [],
  one_0: [[0.0, 'go']], one_02: [[0.2, 'go']], one_05: [[0.5, 'go']], one_10: [[1.0, 'go']], one_15: [[1.5, 'go']],
  two: [[0.2, 'go'], [0.25, 'go']], three: [[0.2, 'go'], [0.25, 'go'], [3.6, 'go']],
  two_at_turn: [[0.2, 'go'], [2.9, 'go']], // the second run called as the first nears its end (where a real batter calls it)
  go_back: [[0.2, 'go'], [0.9, 'back']],
  // a player who runs on the partner's green light (Sim.runRead), and another run when it is green again; "No" when it turns red before crossing
  read: (S, e) => { const r = Sim.runRead && Sim.runRead(S); if (!r) return null; const R = S.run; if (r.call === 'yes' && (!R.going || R.intent <= R.completed + 1)) return 'go'; return null; },
  // a bolder player: runs on amber too
  readAmber: (S, e) => { const r = Sim.runRead && Sim.runRead(S); if (!r) return null; const R = S.run; if (r.call !== 'no' && (!R.going || R.intent <= R.completed + 1)) return 'go'; return null; }
};
const res = {}; for (const k of Object.keys(PLANS)) res[k] = [];
for (const b of field) for (const [k, plan] of Object.entries(PLANS)) {
  const r = play(b.seed, b.bw, b.sw, plan), S = r.S, R = S.result, rp = R.runPlan || {}, tr = track(r);
  const gT = S.run.gatherTick != null ? (S.run.gatherTick - r.hit) / HZ : null, thT = S.run.throwTick != null ? (S.run.throwTick - r.hit) / HZ : null;
  // at the throw's arrival: how far the batter in danger is from his ground (+ short, - in by)
  let margin = null; if (S.run.throwEnd != null && S.run.going !== undefined) { const end = S.run.throwEnd, cy = end === 1 ? L : 0, RR = S.run, rr = Math.abs(RR.s.p - cy) <= Math.abs(RR.n.p - cy) ? RR.s : RR.n; margin = +(((end === 1 ? L - rr.reach : rr.reach) - rr.p) * (end === 1 ? 1 : -1)).toFixed(2); }
  res[k].push({ seed: b.seed, az: b.az, how: R.how, runs: R.runs, out: !!R.out, runOut: R.runOut || null, shortBy: R.shortBy ?? null, auto: !!R.autoRun, dive: rp.dive || null, ot: !!R.overthrow,
    gatherS: gT != null ? +gT.toFixed(2) : null, throwS: thT != null ? +thT.toFixed(2) : null, throwEnd: rp.throwEnd ?? null, throwT: rp.throwT ?? null, fielder: rp.fielder || (R.how.match(/\(([^)]+)\)|by (.+)$/) || [])[1] || null,
    target: rp.throwErr ? rp.throwErr.target : null, thKind: rp.throwErr ? rp.throwErr.kind : null, from: S.run.throwFrom ? +Math.hypot(S.run.throwFrom[0], S.run.throwFrom[1] - (rp.throwEnd === 1 ? -C.stumpsY : C.stumpsY)).toFixed(1) : null, margin, completed: S.run.completed, intent: S.run.intent,
    ks: kin(tr, 's', r.hit, Array.isArray(plan) && plan.length ? plan[0][0] : null), kn: kin(tr, 'n', r.hit, Array.isArray(plan) && plan.length ? plan[0][0] : null), calls: r.calls, nStart: tr.length ? +tr[0].n.toFixed(2) : null });
}

// ---------------- the numbers ----------------
const out = { venue: C.venue, balls: balls.length, hits: live.length, outNoRun: balls.length - live.length, boundaries: bnd.length, fielded: field.length, config: { running: K, throwSpeed: C.throwSpeed, throwReleaseS: C.throwReleaseS, runTime: C.runTime, L: +L.toFixed(2) } };
const sum = k => { const A = res[k], n = A.length, ro = A.filter(a => a.runOut), mk = A.filter(a => !a.out && a.margin != null && a.margin <= 0);
  const runs = {}; for (const a of A) runs[a.runs] = (runs[a.runs] || 0) + 1;
  return { n, runsPerBall: +(A.reduce((s, a) => s + (a.out ? 0 : a.runs), 0) / n).toFixed(3), runs, runOuts: ro.length, runOutPct: pct(ro.length, n), shortBy: { p10: q(ro.map(a => a.shortBy), 0.1), med: med(ro.map(a => a.shortBy)), p90: q(ro.map(a => a.shortBy), 0.9) },
    madeBy: { p10: q(mk.map(a => -a.margin), 0.1), med: med(mk.map(a => -a.margin)), p90: q(mk.map(a => -a.margin), 0.9) }, close30: A.filter(a => a.margin != null && Math.abs(a.margin) < 0.3).length,
    dives: A.filter(a => a.dive).length, overthrows: A.filter(a => a.ot).length, shyAtStumps: A.filter(a => a.target === 'stumps').length,
    runOutByWho: { striker: ro.filter(a => a.runOut === 'striker').length, nonStriker: ro.filter(a => a.runOut === 'non-striker').length } }; };
out.outcomes = Object.fromEntries(Object.keys(PLANS).map(k => [k, sum(k)]));
// kinematics on the clean single (called 0.2 s after contact, not run out)
const one = res.one_02.filter(a => !a.out && a.ks && a.kn), two = res.two.filter(a => !a.out && a.ks && a.ks.turns.length), three = res.three.filter(a => !a.out && a.completed === 3);
out.kinematics = {
  strikerStartAfterContactS: med(one.map(a => a.ks.startS)), strikerStartAfterCallS: med(one.map(a => a.ks.afterCallS)), nonStrikerStartAfterCallS: med(one.map(a => a.kn.afterCallS)),
  topSpeed: med(one.map(a => a.ks.top)), to90pctS: med(one.map(a => a.ks.to90S)),
  singleStrikerFromStartS: med(one.map(a => a.ks.firstFromStart)), singleNonStrikerFromStartS: med(one.map(a => a.kn.firstFromStart)), singleFromContactS: med(one.map(a => Math.max(a.ks.ends[0] ?? 0, a.kn.ends[0] ?? 0))),
  nonStrikerStartP: med(one.map(a => a.nStart)), nonStrikerBackedUpM: typeof K.backUp === "number" ? K.backUp : null,
  twoFromContactS: med(two.map(a => Math.max(a.ks.ends[1] ?? 0, a.kn.ends[1] ?? 0))), threeFromContactS: med(three.map(a => Math.max(a.ks.ends[2] ?? 0, a.kn.ends[2] ?? 0))),
  turn: { brakeFromM: med(two.map(a => a.ks.turns[0].brakeFrom)), bodyStopsFromCreaseM: med(two.map(a => a.ks.turns[0].stopFromCrease)), slowS: med(two.map(a => a.ks.turns[0].slowS)), stillS: med(two.map(a => a.ks.turns[0].stillS)) },
  turnCostS: (() => { const a = med(two.map(x => Math.max(x.ks.ends[1] ?? 0, x.kn.ends[1] ?? 0))), b = med(one.map(x => Math.max(x.ks.ends[0] ?? 0, x.kn.ends[0] ?? 0))), c = med(one.map(x => x.ks.firstFromStart)); return a && b && c ? +(a - b - c).toFixed(2) : null; })(),
  finalBodyFromCreaseM: med(one.map(a => +(a.ks.finalP > L / 2 ? L - a.ks.finalP : a.ks.finalP).toFixed(2))) // where the body stops on the last run (+ short of the line)
};
// the decision against the field: when is the outcome fixed (the gather) against when a real batter decides the second run (the turn)
const twoT = res.two.filter(a => a.ks && a.ks.ends.length >= 1 && a.gatherS != null);
out.decision = { gatherS: { p10: q(field.map((b, i) => res.none[i].gatherS), 0.1), med: med(res.one_02.map(a => a.gatherS)), p90: q(res.one_02.map(a => a.gatherS), 0.9) },
  throwArriveS: { med: med(res.one_02.map(a => a.throwS)), p90: q(res.one_02.map(a => a.throwS), 0.9) },
  throwFlightS: med(res.one_02.map(a => a.throwT)),
  firstRunEndS: med(twoT.map(a => a.ks.ends[0])), gatherBeforeFirstRunEnd: pct(twoT.filter(a => a.gatherS < a.ks.ends[0]).length, twoT.length),
  noteGather: 'the sim ends the ball at the gather: no call after it counts; the runners are run on to the throw with the plan they had' };
// the auto-judge (no call) against what a called run gives (the most runs called at 0.2 s that do not end in a run-out)
const best = field.map((b, i) => { let r = 0; if (!res.one_02[i].out) r = Math.max(r, res.one_02[i].runs); if (!res.two[i].out) r = Math.max(r, res.two[i].runs); if (!res.three[i].out) r = Math.max(r, res.three[i].runs); return r; });
const auto = res.none.map(a => a.runs), diff = auto.map((a, i) => a - best[i]);
out.autoJudge = { runsPerBall: +(auto.reduce((s, a) => s + a, 0) / auto.length).toFixed(3), bestCalledPerBall: +(best.reduce((s, a) => s + a, 0) / best.length).toFixed(3),
  same: pct(diff.filter(d => d === 0).length, diff.length), autoMore: pct(diff.filter(d => d > 0).length, diff.length), autoLess: pct(diff.filter(d => d < 0).length, diff.length),
  autoRunsNoBatterMoves: res.none.filter(a => a.runs > 0 && !/FOUR|SIX|overthrow/i.test(a.how)).length };
// who should call: behind square the non-striker has the view
const az = field.map(b => b.az).filter(a => a != null); out.callers = { inFront: pct(az.filter(a => Math.abs(a) < 90).length, az.length), behindSquare: pct(az.filter(a => Math.abs(a) >= 90).length, az.length) };
// the fielder who gathers: how far from the stumps, and the throw end
out.field = { gatherDistM: { med: med(res.one_02.map((a, i) => null)), }, throwToStrikerEnd: pct(res.one_02.filter(a => a.throwEnd === 0).length, res.one_02.filter(a => a.throwEnd != null).length) };
delete out.field.gatherDistM;

out.pure = PURE;
console.log(JSON.stringify(out, null, 1));
if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify({ ...out, balls: balls.map(b => ({ seed: b.seed, bw: b.bw, az: b.az, how: b.base.how })), res }, null, 0));
