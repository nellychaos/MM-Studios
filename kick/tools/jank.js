// Jank, warp and time on the ball, headless, on the game's live frame path (the same 10% time until release, and aim preview, game.js runs).
// A human-paced touch: he reads for READ s, then holds a pass aim (with a little finger wobble) for AIM s real time and lets go.
// Every frame every body (both teams) is posed from the events the game would pose from; we measure:
//   warp: a body moving faster than a human can (over VMAX m/s) or more than WARP m in one frame; snap: over SNAP m in one frame
//   reversals and heading snaps on a 0.05 s resample (direction flips over 120 deg, turns over 60 deg in 0.05 s at speed)
//   churn: how far bodies jump when the preview is rebuilt (same instant, old events against new); release: the jump when he lets go
//   pressure: first time a defender is within 2 m of the man on the ball, closed: RU.closedAt; aim2: the share of touches where the
//   pass gets away (not Closed down) with READ + AIM.
// node kick/tools/jank.js [seeds] [layers|base:<dir>]   (a root dir loads an older tree, e.g. the baseline from git archive)
const path = require('path');
const hyp = (x, z) => Math.sqrt(x * x + z * z), DT = 1 / 60;
const VMAX = 10.5, WARP = .6, SNAP = .25, Q = .015; // Q: cm rounding slack
function load(root) { root = root || path.join(__dirname, '..'); const r = p => require(path.join(root, p));
  const G = r('moments.js'), RU = r('rules.js'), SIM = r('sim.js'); let LY = null; try { LY = r('layers.js'); } catch (e) { /* baseline tree: no layers */ }
  const LIVE = RU.LIVE || (RU.aimPreview ? { start: .2, every: .08, build: RU.aimPreview } : { start: .3, every: .1, build(M, ev, h, T, A, aim0) { const pv = ev.slice(); if (A) RU.calls(M, pv, h, T + .3, SIM.aimOf(A), T + .3 - aim0); return pv; } });
  return { G, RU, SIM, LY, LIVE }; }
const pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2); };
/* the touches: the first touch of seeds 1..n, and the next touch after the bot's pass when it completes */
function touches(K, n) { const { G, RU } = K, out = [];
  for (let s = 1; s <= n; s++) { const M = G.make(s), r0 = RU.play(M, []); out.push({ M, base: [], ev: r0.ev, h: r0.h, T0: 0, kind: 'first', s });
    const E = G.options(M, 1), b = E.best; if (!b || b.kind !== 'pass') continue; const l = RU.lineFor(E.B, b); l.t = 1; const r = RU.play(M, [l]);
    if (r.end === 'open' && r.dec[0].out === 'pass') out.push({ M, base: [l], ev: r.ev, h: r.h, T0: r.T, kind: 'next', s }); }
  return out; }
function run(K, n, o = {}) { const { G, RU, LIVE } = K, READ = o.read == null ? 1.0 : o.read, AIM = o.aim == null ? 2.0 : o.aim;
  const C = { frames: 0, warps: 0, snaps: 0, rev: 0, turn: 0, churnMax: 0, churnSum: 0, churnN: 0, churnBig: 0, relMax: 0, relSum: 0, relN: 0, relBig: 0, aimWarps: 0 };
  const press = [], closed = [], tk = touches(K, n); let got = 0, tackled = 0, blocked = 0, N = 0;
  for (const tc of tk) { const { M, ev, h, T0 } = tc; N++; const closeAt = RU.closedAt(M, ev, h, T0, T0 + 8);
    { let pt = null; for (let k = 0; k <= 80 && pt == null; k++) { const T = T0 + k / 10; if (T > M.limit) break; const S = G.stateAt(M, T, ev), b = S.A[h]; if (S.D.some(d => hyp(d[0] - b[0], d[1] - b[1]) < 2)) pt = k / 10; }
      press.push(pt == null ? 8 : pt); closed.push(closeAt == null ? 8 : +(closeAt - T0).toFixed(2)); }
    let mem = {}, clock = 0, aimT = 0, aim0 = null, pvAt = -9, evP = null, prev = null, tgt = null, rs = [], line = null;
    const pose = (T, E, aiming) => { const S = G.stateAt(M, T, E), P = S.A.concat(S.D); C.frames++;
      if (prev) { const dt = T - prev.T; if (dt > 1e-6) P.forEach((p, i) => { const d = hyp(p[0] - prev.P[i][0], p[1] - prev.P[i][1]), sp = Math.max(0, d - Q) / dt;
        if ((d - Q) / Math.max(dt, 1 / 60) > VMAX || d > WARP) { C.warps++; if (aiming) C.aimWarps++; if (o.log) o.log.push({ s: tc.s, kind: tc.kind, ph: aiming ? 'aim' : aim0 == null ? 'read' : 'after', body: i < M.A.length ? 'A' + i : 'D' + (i - M.A.length), h: i === h, T: +T.toFixed(3), d: +d.toFixed(3), sp: +sp.toFixed(1) }); } if (d > SNAP) C.snaps++; }); }
      if (!rs.length || T - rs[rs.length - 1].T >= .05 - 1e-9) rs.push({ T, P }); prev = { T, P }; return S; };
    const HOLD = (K.LY && K.LY.TIME && K.LY.TIME.hold) || .1;
    let wall = 0;
    while (true) { const aiming = wall >= READ && aimT < AIM; const rate = HOLD;
      if (aiming) { if (aim0 == null) { aim0 = clock; const S = G.stateAt(M, T0 + clock, ev), E = G.options(M, T0 + clock, ev, h); let best = null;
          for (const q of E.list) if (q.kind === 'pass' && !q.offside && (!best || q.value > best.value)) best = q; tgt = best ? best.target : [S.A[h][0], S.A[h][1] + 15]; }
        aimT += DT; }
      wall += DT; clock += DT * rate; const T = T0 + clock;
      if ((closeAt != null && T >= closeAt) || T > M.limit) { tackled++; break; }
      const A = () => { const B = prev ? prev.P[h] : G.stateAt(M, T, ev).A[h]; return { dx: tgt[0] - B[0] + .5 * Math.sin(aimT * 2.1) + (o.sweep || 0) * (aimT / AIM - .5), dz: tgt[1] - B[1] + .5 * Math.cos(aimT * 1.7), curve: 0, type: 'ground' }; };
      if (aiming && clock - aim0 >= LIVE.start && clock - pvAt >= LIVE.every) { pvAt = clock; const old = evP || ev, nw = LIVE.build(M, ev, h, T, A(), T0 + aim0, mem);
        const S0 = G.stateAt(M, T, old), S1 = G.stateAt(M, T, nw), P0 = S0.A.concat(S0.D), P1 = S1.A.concat(S1.D);
        P0.forEach((p, i) => { const d = hyp(p[0] - P1[i][0], p[1] - P1[i][1]); C.churnSum += d; C.churnN++; if (d > C.churnMax) C.churnMax = d; if (d > .1) C.churnBig++; }); evP = nw; }
      pose(T, (aiming && evP) || ev, aiming);
      if (aim0 != null && aimT >= AIM) { line = { aim: A(), t: Math.round(clock * 10) / 10, hold: Math.max(0, Math.round((clock - aim0) * 10) / 10) }; if (mem.A) line.read = { dx: mem.A.dx, dz: mem.A.dz }; break; } }
    if (!line) continue; const r = RU.play(M, tc.base.concat([line]), {}), d = r.dec[r.dec.length - 1]; if (!d) continue;
    if (d.out === 'closed') { tackled++; continue; } const fr = d.from || prev.P[h], blk = (d.touches || []).some(x => x.kind !== 'miss' && x.at && hyp(x.at[0] - fr[0], x.at[2] - fr[1]) < 2.5); if (blk) blocked++; else got++;
    /* the release: the game poses from the played events at d.t + d.w; compare with what was on screen */
    const ts = d.t + d.w, tSee = Math.max(ts, prev.T), S = G.stateAt(M, tSee, r.ev), P = S.A.concat(S.D);
    P.forEach((p, i) => { const q = prev.P[i], e = hyp(p[0] - q[0], p[1] - q[1]); C.relSum += e; C.relN++; if (e > C.relMax) C.relMax = e; if (e > .3) C.relBig++; });
    prev = { T: tSee, P }; for (let k = 1; k <= 30; k++) pose(tSee + k * DT, r.ev, false);
    for (let k = 2; k < rs.length; k++) { const a = rs[k - 2], b = rs[k - 1], c = rs[k]; for (let i = 0; i < c.P.length; i++) {
        const v1x = (b.P[i][0] - a.P[i][0]) / (b.T - a.T), v1z = (b.P[i][1] - a.P[i][1]) / (b.T - a.T), v2x = (c.P[i][0] - b.P[i][0]) / (c.T - b.T), v2z = (c.P[i][1] - b.P[i][1]) / (c.T - b.T), s1 = hyp(v1x, v1z), s2 = hyp(v2x, v2z);
        if (s1 > 1.5 && s2 > 1.5) { const cs = (v1x * v2x + v1z * v2z) / (s1 * s2); if (cs < -.5) C.rev++; else if (cs < .5) C.turn++; } } } }
  const f = x => +x.toFixed(3);
  return { touches: N, frames: C.frames, warpsPer1kFrames: f(C.warps / C.frames * 1000), aimWarps: C.aimWarps, snaps: C.snaps, reversals: C.rev, headingSnaps: C.turn,
    churn: { mean: f(C.churnSum / (C.churnN || 1)), max: f(C.churnMax), over10cm: C.churnBig }, release: { mean: f(C.relSum / (C.relN || 1)), max: f(C.relMax), over30cm: C.relBig },
    pressure2m: { p10: pct(press, .1), p50: pct(press, .5), p90: pct(press, .9) }, closedDown: { p10: pct(closed, .1), p50: pct(closed, .5), p90: pct(closed, .9) },
    aim2PassAway: f(got / (N || 1)), tackledBeforeRelease: tackled, blockedAtFoot: blocked }; }
/* freeze to decide (the default game): the clock stands while he chooses, Go plays LEAD s of live lead in, then the strike or the carry.
   Measures the same warps over the lead in and the whole action, the jump from the frozen picture to the played one, and for carries
   whether the next touch freezes again where the carry ended (end 'open', the same man on the ball) */
function freeze(K, n, o = {}) { const { G, RU, LIVE } = K, LEAD = .3, C = { frames: 0, warps: 0, snaps: 0, jumpMax: 0, jumpSum: 0, jumpN: 0 }; let N = 0, away = 0, carries = 0, refreeze = 0, tackled = 0;
  for (const tc of touches(K, n)) { const { M, ev, h, T0 } = tc; N++; const S0 = G.stateAt(M, T0, ev), B = S0.A[h], E = G.options(M, T0, ev, h); let best = null;
    for (const q of E.list) if (q.kind === 'pass' && !q.offside && (!best || q.value > best.value)) best = q;
    const A = o.carry ? { dx: (B[0] > 0 ? -3 : 3), dz: 8, curve: 0, type: 'carry' } : { dx: (best ? best.target[0] : B[0]) - B[0], dz: (best ? best.target[1] : B[1] + 15) - B[1], curve: 0, type: 'ground' };
    const pv = LIVE.build(M, ev, h, T0, A, T0, null), P0 = G.stateAt(M, T0, pv), line = { aim: A, t: LEAD, hold: LEAD }, r = RU.play(M, tc.base.concat([line]), {}), d = r.dec[r.dec.length - 1]; if (!d) continue;
    if (d.out === 'closed' || d.out === 'tackled') tackled++; else away++;
    const P1 = G.stateAt(M, T0, r.ev); P0.A.concat(P0.D).forEach((p, i) => { const q = P1.A.concat(P1.D)[i], e = hyp(p[0] - q[0], p[1] - q[1]); C.jumpSum += e; C.jumpN++; if (e > C.jumpMax) C.jumpMax = e; });
    let prev = null; const end = T0 + LEAD + Math.min(4, (d.dur || 0)) + .3;
    for (let T = T0; T <= end + 1e-9; T += 1 / 60) { const S = G.stateAt(M, T, r.ev), P = S.A.concat(S.D); C.frames++;
      if (prev) P.forEach((p, i) => { const dd = hyp(p[0] - prev[i][0], p[1] - prev[i][1]); if (Math.max(0, dd - Q) * 60 > VMAX || dd > WARP) C.warps++; if (dd > SNAP) C.snaps++; }); prev = P; }
    if (o.carry && d.out === 'carry') { carries++; if (r.end === 'open' && r.h === h && Math.abs(r.T - (T0 + LEAD + d.dur)) < .11) refreeze++; } }
  const f = x => +x.toFixed(3);
  return { touches: N, frames: C.frames, warpsPer1kFrames: f(C.warps / C.frames * 1000), snaps: C.snaps, frozenToPlayed: { mean: f(C.jumpSum / (C.jumpN || 1)), max: f(C.jumpMax) }, passAway: f(away / (N || 1)), tackled, carries, refreeze }; }
if (require.main === module && process.env.FREEZE) { const n = +(process.argv[2] || 30), a = process.argv[3] || ''; const K = load(); K.LY.set(a); console.log(JSON.stringify({ profile: 'freeze ' + (a || 'calm'), pass: freeze(K, n), carry: freeze(K, n, { carry: true }) })); process.exit(0); }
if (require.main === module) { const n = +(process.argv[2] || 30), a = process.argv[3] || '';
  const K = a.startsWith('base:') ? load(a.slice(5)) : load(); if (K.LY && !a.startsWith('base:')) K.LY.set(a);
  console.log(JSON.stringify({ profile: a || 'calm', ...run(K, n, { read: process.env.READ ? +process.env.READ : undefined, aim: process.env.AIM ? +process.env.AIM : undefined, sweep: process.env.SWEEP ? +process.env.SWEEP : 0 }) })); }
module.exports = { load, run, touches, freeze };
