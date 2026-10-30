// Scout Sixes fielding lab (FIELDING.md phase 1). Read only: it plays many real hit balls through the sim (sim.js, the same
// integrator the server replays) on every ground, records every fielder tick by tick, plans each ball the way the renderer does
// (src/fieldplan.js planBall) and measures what the fielding side does: who goes, the path against the best interception path,
// reaction, speed, acceleration and turn rate, the gather, gather to release, the throw (target, reason, speed, accuracy, arc),
// backing up, and what every other fielder does meanwhile. Nothing in the game changes.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON sixes/prototype/tools/fielding_lab.mjs [--seeds 14] [--json out.json] [--balls]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { planBall, cloneS } from '../src/fieldplan.js';
const require = createRequire(import.meta.url), C0 = require('../config.js'), Sim = require('../sim.js');
const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEEDS = +arg('--seeds', 14), OUT = arg('--json', null), SHOW = args.includes('--balls');
const DEG = 180 / Math.PI, ang = (a, b) => { let d = a - b; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) * DEG; };
const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const med = a => pct(a, 0.5), r2 = v => v == null ? null : Math.round(v * 100) / 100;
const GROUNDS = Object.keys(C0.venues).filter(v => v !== 'nets'), BOWLERS = ['trundler', 'quick', 'express', 'offspin', 'legspin'];
// strokes (foot, ax, ay, bat speed, loft) and timing offsets (ms): along the ground, lofted, skied (late or early lofted) and edges (mistimed, wide line)
const SHOTS = [['front', 0.1, -1, 0.9, 0], ['front', 0.6, -0.8, 0.85, 0], ['front', -0.7, -0.6, 0.9, 0], ['back', -1, -0.2, 0.95, 0], ['back', 1, -0.1, 0.9, 0],
  ['front', 0.3, -1, 0.6, 0], ['front', 0.55, -0.85, 0.6, 0], ['front', -0.5, -0.85, 0.6, 0], ['front', 0.05, -1, 1, 1], ['front', -0.7, -0.6, 0.9, 0.6],
  ['back', 1, -0.1, 0.9, 0.3], ['front', 0.4, -0.9, 0.75, 0.5], ['back', -0.9, 0.2, 0.9, 0.3]];
const OFFS = [0, 0, -35, 30];

function ideal(C, seed, bw, foot, ax, ay, sp, loft, offMs) { const ct = Sim.crossTick(C, seed, bw, foot); if (!ct) return null;
  const rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz + offMs / 1000 * C.hz);
  return [{ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - C.batX - ax * (foot === 'back' ? C.horiz.reach : C.vert.reach) }, { tick: rel, type: 'swing', ax, ay, speed: sp, loft }]; }

// one ball, tick by tick: the events, plus a run call 0.25 s after the hit when `call`; records every 2 ticks after the hit
function play(C, seed, bw, evs, call) {
  const S = Sim.create(C, seed, bw), E = [...evs].sort((a, b) => a.tick - b.tick), rec = []; let k = 0, plan = null, called = false, rolesAtHit = null;
  while (S.phase !== 'done' && S.tick < 30 * C.hz) {
    while (k < E.length && E[k].tick <= S.tick) Sim.input(S, E[k++]);
    if (S.hit && !rolesAtHit) rolesAtHit = S.fielders.map(f => f.role);
    if (S.hit && call && !called && S.phase === 'hit' && S.tick >= S.hit.tick + Math.round(0.25 * C.hz)) { called = true; Sim.input(S, { type: 'run', call: 'go' }); }
    if (S.hit && !plan && S.phase === 'hit' && (!call || called)) plan = planBall(Sim, cloneS(S)); // the renderer's plan (it plans again after a call)
    Sim.step(S);
    if (S.hit && (S.tick - S.hit.tick) % 2 === 0) rec.push({ t: (S.tick - S.hit.tick) / C.hz, b: [S.ball.x, S.ball.y, S.ball.z, Math.hypot(S.ball.vx, S.ball.vy)], f: S.fielders.map(f => [f.x, f.y]), r: S.fielders.map(f => f.role) });
  }
  return { S, rec, plan, rolesAtHit };
}

// best interception for fielder F of the ball path from the hit: kinematics = reaction, then accel to vmax (accel Infinity = the sim's own)
function bestIntercept(C, F, path, react, vmax, accel, reach) {
  const runD = t => { const tt = t - react; if (tt <= 0) return 0; if (!isFinite(accel)) return vmax * tt; const ta = vmax / accel; return tt < ta ? 0.5 * accel * tt * tt : 0.5 * vmax * ta + vmax * (tt - ta); };
  for (const [t, x, y, z] of path) if (z < C.fieldZ && Math.hypot(x - F[0], y - F[1]) - reach <= runD(t)) return { t, x, y };
  return null; }

const balls = []; let tried = 0;
for (const g of GROUNDS) for (const bw of BOWLERS) { const C = Sim.applyVenue(C0, g);
  for (let s = 1; s <= SEEDS; s++) for (let j = 0; j < SHOTS.length; j++) { const [foot, ax, ay, sp, loft] = SHOTS[j], off = OFFS[(s + j) % OFFS.length], seed = s * 97 + j;
    const evs = ideal(C, seed, bw, foot, ax, ay, sp, loft, off); if (!evs) continue; tried++;
    const call = (s + j) % 2 === 0, P = play(C, seed, bw, evs, call), S = P.S; if (!S.hit || !P.rec.length) continue;
    balls.push(analyse(C, g, bw, seed, S, P, call)); } }

function analyse(C, g, bw, seed, S, P, call) {
  const D = S.debug, rec = P.rec, R = S.result, maxZ = Math.max(...rec.map(q => q.b[2])), how = R.how;
  const cat = D.contact === 'EDGE' ? 'edge' : maxZ > 12 ? 'skied' : maxZ > 2.5 ? 'lofted' : 'ground';
  const hz = C.hz, nF = S.fielders.length, prim = P.rolesAtHit ? P.rolesAtHit.indexOf('chase') : -1;
  const m = /CAUGHT \((.+)\)|fielded by (.+)|overthrow.*\((.+)\)|RUN OUT \((.+)\)/i.exec(how), actorName = m && (m[1] || m[2] || m[3] || m[4]);
  const actor = actorName ? S.fielders.findIndex(f => f.n === actorName) : -1;
  const out = { g, bw, seed, cat, shot: D.shot, exit: D.exitSpeed, launch: D.launchDeg, maxZ: r2(maxZ), how, runs: R.runs, call,
    prim: prim >= 0 ? S.fielders[prim].n : null, primKind: prim >= 0 ? S.fielders[prim].kind : null, actor: actorName, sameActor: prim === actor };
  // the primary chaser's run
  if (prim >= 0) { const i = prim, F0 = rec[0].f[i]; let t0 = null, vmax = 0, turnMax = 0, len = 0, pursuitN = 0, movN = 0, prevH = null, accel01 = null, waitS = 0; const turns = [];
    const end = rec[rec.length - 1].f[i];
    for (let k = 1; k < rec.length; k++) { const a = rec[k - 1].f[i], b = rec[k].f[i], dt = rec[k].t - rec[k - 1].t, d = Math.hypot(b[0] - a[0], b[1] - a[1]), v = d / dt; len += d;
      if (v > 0.3 && t0 === null) t0 = rec[k - 1].t; vmax = Math.max(vmax, v);
      if (t0 !== null && accel01 === null && rec[k].t >= t0 + 0.1) accel01 = v / 0.1;
      if (v > 1) { const h = Math.atan2(b[1] - a[1], b[0] - a[0]); movN++;
        if (prevH !== null) { const tr = ang(h, prevH) / dt; turns.push(tr); turnMax = Math.max(turnMax, tr); } prevH = h;
        const ballNow = Math.atan2(rec[k].b[1] - b[1], rec[k].b[0] - b[0]), toEnd = Math.atan2(end[1] - b[1], end[0] - b[0]), distEnd = Math.hypot(end[0] - b[0], end[1] - b[1]);
        if (distEnd > 3 && ang(h, ballNow) + 10 < ang(h, toEnd)) pursuitN++; }
      else if (t0 !== null && k < rec.length - 1) { prevH = null; if (Math.hypot(rec[k].b[0] - b[0], rec[k].b[1] - b[1]) > 1.5) waitS += dt; } }
    const straight = Math.hypot(end[0] - F0[0], end[1] - F0[1]);
    const path = rec.map(q => [q.t, q.b[0], q.b[1], q.b[2]]), F = S.fielders[i], react = F.close ? C.keeperReact : C.fielderReact;
    const simBest = bestIntercept(C, F0, path, react, C.fielderSpeed, Infinity, C.reach * 0.7), realBest = bestIntercept(C, F0, path, 0.3, 7.5, 5.0, 0.6);
    const lastT = rec[rec.length - 1].t, hAt = t => { const k = rec.findIndex(q => q.t >= t); if (k < 2) return null; const a = rec[k - 2].f[i], b = rec[k].f[i]; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : null; };
    const hMid = t0 != null ? hAt(t0 + 0.5 * (lastT - t0)) : null, hEnd = hAt(lastT - 0.08), reversal = hMid != null && hEnd != null ? Math.round(ang(hEnd, hMid)) : null;
    out.run = { react: r2(t0), vmax: r2(vmax), accel01: r2(accel01), turnMaxDegS: Math.round(turnMax), turnP95DegS: Math.round(pct(turns, 0.95) || 0), pathM: r2(len), straightM: r2(straight), tort: r2(straight > 1 ? len / straight : null),
      reversalDeg: reversal, pursuitShare: r2(movN ? pursuitN / movN : null), waitS: r2(waitS), endT: r2(lastT), simBestT: simBest ? r2(simBest.t) : null, realBestT: realBest ? r2(realBest.t) : null,
      startHeadErrDeg: (() => { const k = rec.findIndex(q => q.t >= (t0 ?? 0) + 0.15); if (k < 1 || !simBest) return null; const a = rec[k - 1].f[i], b = rec[k].f[i]; const h = Math.atan2(b[1] - a[1], b[0] - a[0]);
        return Math.round(ang(h, Math.atan2(simBest.y - F0[1], simBest.x - F0[0]))); })(),
      startToBallNowDeg: (() => { const k = rec.findIndex(q => q.t >= (t0 ?? 0) + 0.15); if (k < 1) return null; const a = rec[k - 1].f[i], b = rec[k].f[i]; const h = Math.atan2(b[1] - a[1], b[0] - a[0]);
        return Math.round(ang(h, Math.atan2(rec[k].b[1] - b[1], rec[k].b[0] - b[0]))); })() }; }
  // the gather and the throw (the renderer's plan, made after the call)
  const pl = P.plan, rp = R.runPlan;
  if (pl) { const relVis = { pickup: pl.releaseS || 0.1 + 0.74 - 0.22, diveStop: 1.85 + 0.44 - 0.40, slideStop: 1.85 + 0.44 - 0.48 }[pl.kind]; // fielders.js: the pickup clip runs at the sim's release time (v31)
    const ballSp = rec[rec.length - 1].b[3], fin = rec[rec.length - 1];
    const aF = actor >= 0 ? fin.f[actor] : null, aPrev = actor >= 0 && rec.length > 3 ? rec[rec.length - 4].f[actor] : null, aSp = aF && aPrev ? Math.hypot(aF[0] - aPrev[0], aF[1] - aPrev[1]) / (fin.t - rec[rec.length - 4].t) : null;
    out.gather = { kind: pl.kind, catchType: R.catchType || null, ballSpeed: r2(ballSp), ballZ: r2(fin.b[2]), fielderSpeed: r2(aSp), drop: !!S.drop, misfield: (S.misfields || []).map(q => q.kind) };
    if (pl.throwTo && !/CAUGHT/.test(how) && actor >= 0) { const thrD = Math.hypot(pl.ball[0] - pl.throwTo[0], pl.ball[1] - pl.throwTo[1]), vis = pl.throwSpeed || C.throwSpeed, tFl = thrD / vis;
      out.thr = { dist: r2(thrD), simRelS: rp ? (rp.releaseS ?? C.throwReleaseS) : null, gatherKind: R.gather ? R.gather.kind : null, visRelS: relVis != null ? r2(relVis) : null, relGapS: rp && relVis != null ? r2(relVis - (rp.releaseS ?? C.throwReleaseS)) : null,
        simSpeed: C.throwSpeed, visSpeed: r2(vis), shy: !!pl.shy, end: rp ? (rp.throwEnd === 0 ? 'keeper' : 'bowler') : (pl.throwTo[1] > 0 ? 'keeper' : 'bowler'),
        nearestEnd: Math.hypot(pl.ball[0], pl.ball[1] - C.stumpsY) <= Math.hypot(pl.ball[0], pl.ball[1] + C.stumpsY) ? 'keeper' : 'bowler', reason: rp ? (rp.throwErr && rp.throwErr.target) : 'no call (auto-judged)',
        risk: rp && rp.throwErr && rp.throwErr.risk || null, kindErr: rp && rp.throwErr ? rp.throwErr.kind : null, sigma: rp && rp.throwErr ? rp.throwErr.sigma : null, off: rp && rp.throwErr ? rp.throwErr.off : null,
        flightS: r2(tFl), visArcM: r2(pl.shy ? Math.min(4, thrD * 0.06) : Math.min(6, thrD * 0.1)), physArcM: r2(9.81 * tFl * tFl / 8),
        backer: rp && rp.backer ? { n: rp.backer.name, dist: r2(Math.hypot(rp.backer.to[0] - rp.backer.from[0], rp.backer.to[1] - rp.backer.from[1])), t: rp.backer.t, inPlace: rp.backer.inPlace } : null,
        helper: rp && rp.helper ? rp.helper.name : null, keeperIn: rp && rp.live ? (rp.end === 0 && rp.throws > 0 && rp.arriveTick ? (q => q ? Math.hypot(q.f[0][0] - 0.15, q.f[0][1] - C.stumpsY - 0.5) < 2.6 : null)(rec.find(q => q.t >= (rp.arriveTick - S.hit.tick) / C.hz)) : null)
          : rp && rp.throwEnd === 0 && Sim.bodyTime ? Sim.bodyTime(C, S.fielders[0], S.fielders[0].tx, S.fielders[0].ty) <= rp.throwT : null,
        live: !!(rp && rp.live), throws: rp ? rp.throws : null, target: rp ? rp.target : null, wicketHow: rp && rp.wicketDown ? rp.wicketDown.how : null, shortBy: R.shortBy ?? null, liveFlightS: rp && rp.live && rp.throws > 0 && rp.arriveTick ? r2((rp.arriveTick - rp.releaseTick) / C.hz) : null, overthrow: R.overthrow ? (R.overthrow.boundary ? 4 : R.overthrow.extra) : null, runOut: !!R.runOut }; } }
  // everyone else: how far from his mark, what role, and how far toward the ball
  const fin = rec[rec.length - 1], others = [];
  for (let i = 0; i < nF; i++) { if (i === prim || i === actor) continue; const F = S.fielders[i], d = Math.hypot(fin.f[i][0] - F.x0, fin.f[i][1] - F.y0); others.push({ n: F.n, role: fin.r[i], moved: r2(d) }); }
  out.others = { movedOver1: others.filter(o => o.moved > 1).length, movedOver3: others.filter(o => o.moved > 3).length, maxMoved: r2(Math.max(0, ...others.map(o => o.moved))), roles: others.reduce((a, o) => (a[o.role] = (a[o.role] || 0) + 1, a), {}) };
  out.frames = rec.length; out._rec = SHOW ? rec : undefined;
  return out;
}

// ---- summary ----
const by = (f) => balls.reduce((a, b) => { const k = f(b); (a[k] = a[k] || []).push(b); return a; }, {});
const line = (...c) => console.log(c.join(' | '));
console.log(`fielding lab: ${balls.length} hit balls (${tried} played), grounds ${GROUNDS.join(', ')}, bowlers ${BOWLERS.join(', ')}`);
console.log('\n## By category');
line('cat', 'n', 'how (top)', 'end t med', 'turned >90 deg late share', 'react s med', 'vmax med', 'accel 0.1s med', 'turn max deg/s p50/p95', 'tortuosity med', 'pursuit share med');
for (const [cat, L] of Object.entries(by(b => b.cat))) { const R = L.filter(b => b.run).map(b => b.run), hows = by.call(null, b => b.how.split(' (')[0]);
  const hc = L.reduce((a, b) => { const k = b.how.split(' (')[0]; a[k] = (a[k] || 0) + 1; return a; }, {}), top = Object.entries(hc).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + ' ' + v).join(', ');
  line(cat, L.length, top, med(R.map(r => r.endT)), r2(R.filter(r => r.reversalDeg > 90).length / Math.max(1, R.filter(r => r.reversalDeg != null).length)), med(R.map(r => r.react).filter(x => x != null)), med(R.map(r => r.vmax)), med(R.map(r => r.accel01).filter(x => x != null)), med(R.map(r => r.turnMaxDegS)) + '/' + pct(R.map(r => r.turnMaxDegS), 0.95),
    med(R.map(r => r.tort).filter(x => x != null)), med(R.map(r => r.pursuitShare).filter(x => x != null))); }
console.log('\n## Gather kinds (renderer plan)');
const gk = balls.filter(b => b.gather).reduce((a, b) => { const k = b.gather.kind + (b.gather.catchType ? ':' + b.gather.catchType : ''); a[k] = (a[k] || 0) + 1; return a; }, {}); console.log(JSON.stringify(gk));
{ const G = balls.filter(b => b.gather && /pickup|diveStop|slideStop|keeperTake/.test(b.gather.kind)); line('ground gathers', G.length, 'ball speed at gather med', med(G.map(b => b.gather.ballSpeed)), 'fielder speed at gather med', med(G.map(b => b.gather.fielderSpeed).filter(x => x != null)),
  'fielder stood (< 0.5 m/s) share', r2(G.filter(b => b.gather.fielderSpeed != null && b.gather.fielderSpeed < 0.5).length / Math.max(1, G.length))); }
console.log('\n## Throws');
const T = balls.filter(b => b.thr).map(b => b.thr); line('throws', T.length, 'shy', T.filter(t => t.shy).length, 'called', T.filter(t => t.simRelS != null).length);
line('distance m p50/p90', med(T.map(t => t.dist)) + '/' + pct(T.map(t => t.dist), 0.9), 'sim speed', C0.throwSpeed, 'visual speed values', JSON.stringify([...new Set(T.map(t => t.visSpeed))]));
line('gather kinds (sim)', JSON.stringify(T.reduce((a, t) => { if (t.gatherKind) a[t.gatherKind] = (a[t.gatherKind] || 0) + 1; return a; }, {})), 'gather->release sim p50', med(T.map(t => t.simRelS).filter(x => x != null)), 'visual by kind', JSON.stringify(by.call(null, () => 0) && T.reduce((a, t) => { a[t.visRelS] = (a[t.visRelS] || 0) + 1; return a; }, {})), 'gap > 0.5 s on called throws', T.filter(t => t.relGapS != null && t.relGapS > 0.5).length);
line('end: keeper/bowler', T.filter(t => t.end === 'keeper').length + '/' + T.filter(t => t.end === 'bowler').length, 'not the nearest end', T.filter(t => t.end !== t.nearestEnd).length, 'reasons', JSON.stringify(T.reduce((a, t) => { a[t.reason] = (a[t.reason] || 0) + 1; return a; }, {})));
line('accuracy sigma m p50/p90', med(T.map(t => t.sigma).filter(x => x != null)) + '/' + pct(T.map(t => t.sigma).filter(x => x != null), 0.9), 'kinds', JSON.stringify(T.reduce((a, t) => { if (t.kindErr) a[t.kindErr] = (a[t.kindErr] || 0) + 1; return a; }, {})));
line('flight s p50', med(T.map(t => t.flightS)), 'drawn arc m p50', med(T.map(t => t.visArcM)), 'ballistic apex for that flight m p50', med(T.map(t => t.physArcM)), 'drawn/ballistic p50', med(T.map(t => t.visArcM / Math.max(0.01, t.physArcM))));
{ const L = T.filter(t => t.live), RO = balls.filter(b => b.thr && b.thr.runOut);
  line('live throws: balls held to the dead ball with no throw', L.filter(t => !t.throws).length, 'one throw', L.filter(t => t.throws === 1).length, 'two or more', L.filter(t => t.throws > 1).length, 'targets', JSON.stringify(L.reduce((a, t) => { if (t.throws) a[t.target] = (a[t.target] || 0) + 1; return a; }, {})), 'wicket put down by', JSON.stringify(L.reduce((a, t) => { if (t.wicketHow) a[t.wicketHow] = (a[t.wicketHow] || 0) + 1; return a; }, {})));
  line('live flight s p50/p90', med(L.map(t => t.liveFlightS).filter(x => x != null)) + '/' + pct(L.map(t => t.liveFlightS).filter(x => x != null), 0.9), 'run-outs', RO.length, 'short by m p50', med(RO.map(b => b.thr.shortBy).filter(x => x != null)), 'within 0.3 m', RO.filter(b => b.thr.shortBy != null && b.thr.shortBy <= 0.3).length); }
const KI = T.filter(t => t.keeperIn != null); line('keeper at his stumps before a throw to his end arrives', KI.filter(t => t.keeperIn).length + '/' + KI.length);
const B20 = T.filter(t => t.backer && t.dist > 20); line('backer in place, throws over 20 m', B20.filter(t => t.backer.inPlace).length + '/' + B20.length);
const BK = T.filter(t => t.backer).map(t => t.backer); line('backer', BK.length, 'in place', BK.filter(b => b.inPlace).length, 'run m p50', med(BK.map(b => b.dist)), 'names', JSON.stringify(BK.reduce((a, b) => { a[b.n] = (a[b.n] || 0) + 1; return a; }, {})));
console.log('\n## Everyone else (not the chaser or the gatherer)');
const O = balls.map(b => b.others); line('moved > 1 m med/p90', med(O.map(o => o.movedOver1)) + '/' + pct(O.map(o => o.movedOver1), 0.9), 'moved > 3 m med/p90', med(O.map(o => o.movedOver3)) + '/' + pct(O.map(o => o.movedOver3), 0.9), 'max move m p50/p90', med(O.map(o => o.maxMoved)) + '/' + pct(O.map(o => o.maxMoved), 0.9));
console.log('roles at the end:', JSON.stringify(O.reduce((a, o) => { for (const k in o.roles) a[k] = (a[k] || 0) + o.roles[k]; return a; }, {})));
console.log('\n## Who goes: primary is the gatherer', balls.filter(b => b.prim && b.actor).filter(b => b.sameActor).length, 'of', balls.filter(b => b.prim && b.actor).length, '; primary kinds', JSON.stringify(balls.reduce((a, b) => { a[b.primKind] = (a[b.primKind] || 0) + 1; return a; }, {})));
if (OUT) { writeFileSync(OUT, JSON.stringify(balls, null, 0)); console.log('\nwrote', OUT); }
