// Free eleven: a possession from a goal kick, no 4-touch cap, off-ball offers and a shifting block.
// node kick/tools/eleven.js [seeds]
const G = require('../moments.js'), RU = require('../rules.js');
const hyp = (x, z) => Math.sqrt(x * x + z * z), VMAX = 10.5, WARP = .6, SNAP = .25, Q = .015;

function pick(M, r, pred) {
  const E = G.options(M, r.T, r.ev, r.h), B = E.B; let best = null;
  for (const q of E.list) {
    if (q.kind !== 'pass' || q.offside || q.p < .5) continue;
    if (pred && !pred(q, B, M, E)) continue;
    const d = hyp(q.target[0] - B[0], q.target[1] - B[1]); if (d < 4) continue;
    const s = q.p * 2 + (q.target[1] - B[1]) * .02 - d * .01;
    if (!best || s > best.s) best = { s, q, E }; }
  if (!best && !pred) { for (const q of E.list) if (q.kind === 'pass' && !q.offside && (!best || q.p > best.q.p)) best = { s: q.p, q, E }; }
  if (!best) return null; const l = RU.lineFor(best.E.B, best.q); l.t = .25; return l;
}

function isKick(M) {
  const a = M.A[M.carrier];
  return !!(M.eleven && M.phase === 'goalkick' && a && a.role === 'GK' && a.z < -96 && a.z > -105 && Math.abs(a.x) < 10 && M.limit > 30 && M.name === 'Goal kick');
}

function chain(M, max) {
  const lines = []; let r = RU.play(M, lines);
  for (let k = 0; k < max && r.end === 'open'; k++) { const l = pick(M, r); if (!l) break; lines.push(l); r = RU.play(M, lines); }
  return { lines, r };
}

function warpsOf(M, ev, t0, t1) {
  let prev = null, frames = 0, warps = 0, snaps = 0, vmax = 0;
  for (let T = t0; T <= t1 + 1e-9; T += 1 / 60) {
    const S = G.stateAt(M, T, ev), P = S.A.concat(S.D); frames++;
    if (prev) P.forEach((p, i) => { const d = hyp(p[0] - prev[i][0], p[1] - prev[i][1]), sp = Math.max(0, d - Q) * 60;
      if (sp > vmax) vmax = sp; if (sp > VMAX || d > WARP) warps++; if (d > SNAP) snaps++; });
    prev = P; }
  return { frames, warps, snaps, vmax };
}

function eleven(n) {
  n = n || 16;
  const C = { n, kicks: 0, real: 0, past4: 0, timedOut: 0, maxTouches: 0, ends: {}, restart: 0,
    pressN: 0, pressClose: 0, press0: 0, press1: 0, offerN: 0, offerHit: 0, offerD: 0,
    wideN: 0, shiftHit: 0, shift: 0, backN: 0, frames: 0, warps: 0, snaps: 0, vmax: 0, freezeJump: 0,
    crowdN: 0, crowd8: 0, crowdTight: 0, width0: 0, width1: 0, widthThin: 0 };
  for (let s = 1; s <= n; s++) {
    const M = G.eleven(s), M2 = G.eleven(s); if (JSON.stringify(M) === JSON.stringify(M2)) C.real++;
    if (isKick(M) && M.real.ok) C.kicks++;
    const ch = chain(M, 6); C.maxTouches = Math.max(C.maxTouches, ch.r.dec.length);
    C.ends[ch.r.end] = (C.ends[ch.r.end] || 0) + 1;
    if (ch.r.end === 'time') C.timedOut++;
    if (ch.r.dec.length > 4 && ch.r.end !== 'time') C.past4++;
    /* a new possession after a goal or a loss (or a fresh seed) is a goal kick again */
    const Nxt = G.eleven(s + 7919); if (isKick(Nxt) && Nxt.real.ok) C.restart++;

    /* after the first completed pass, a 1.8 s hold: the press closes and a teammate offers into space */
    const l1 = pick(M, RU.play(M, []), (q, B, Mm) => Mm.A[q.to] && (/CB$/.test(Mm.A[q.to].role) || Mm.A[q.to].role === 'CB')) || pick(M, RU.play(M, []));
    if (l1) {
      const r = RU.play(M, [l1]);
      if (r.end === 'open') {
        const S0 = G.stateAt(M, r.T, r.ev), S1 = G.stateAt(M, r.T + 1.8, r.ev), b0 = S0.A[r.h], b1 = S1.A[r.h];
        let d0 = 9, d1 = 9; S0.D.forEach(d => { const e = hyp(d[0] - b0[0], d[1] - b0[1]); if (e < d0) d0 = e; });
        S1.D.forEach(d => { const e = hyp(d[0] - b1[0], d[1] - b1[1]); if (e < d1) d1 = e; });
        C.pressN++; C.press0 += d0; C.press1 += d1; if (d1 < d0 - .8) C.pressClose++;
        let best = 0; M.A.forEach((a, i) => { if (i === r.h || a.role === 'GK') return; const e = hyp(S1.A[i][0] - S0.A[i][0], S1.A[i][1] - S0.A[i][1]); if (e > best) best = e; });
        C.offerN++; C.offerD += best; if (best >= 3) C.offerHit++;
        /* keep width, do not crowd the carrier: at most one mate inside 8 m, the team stays wide */
        const outA = i => i !== r.h && M.A[i].role !== 'GK';
        const xs0 = M.A.map((a, i) => outA(i) ? S0.A[i][0] : null).filter(x => x != null);
        const xs1 = M.A.map((a, i) => outA(i) ? S1.A[i][0] : null).filter(x => x != null);
        const w0 = Math.max(...xs0) - Math.min(...xs0), w1 = Math.max(...xs1) - Math.min(...xs1);
        let near = 0; M.A.forEach((a, i) => { if (outA(i) && hyp(S1.A[i][0] - b1[0], S1.A[i][1] - b1[1]) < 8) near++; });
        C.crowdN++; C.crowd8 += near; if (near > 1) C.crowdTight++; C.width0 += w0; C.width1 += w1; if (w1 < 45) C.widthThin++;
        /* freeze / unfreeze: the same instant is stable, and the hold has no warps */
        const P0 = G.stateAt(M, r.T, r.ev), P1 = G.stateAt(M, r.T, r.ev);
        P0.A.concat(P0.D).forEach((p, i) => { const q = P1.A.concat(P1.D)[i], e = hyp(p[0] - q[0], p[1] - q[1]); if (e > C.freezeJump) C.freezeJump = e; });
        const W = warpsOf(M, r.ev, 0, r.T + 1.2); C.frames += W.frames; C.warps += W.warps; C.snaps += W.snaps; if (W.vmax > C.vmax) C.vmax = W.vmax;

        const lb = pick(M, r, (q, B) => q.target[1] < B[1] - 3);
        if (lb) { const r2 = RU.play(M, [l1, lb]); if (r2.end === 'open') {
          C.backN++; const U0 = G.stateAt(M, r2.T, r2.ev), U1 = G.stateAt(M, r2.T + 1.8, r2.ev);
          let e0 = 9, e1 = 9; U0.D.forEach(d => { const e = hyp(d[0] - U0.A[r2.h][0], d[1] - U0.A[r2.h][1]); if (e < e0) e0 = e; });
          U1.D.forEach(d => { const e = hyp(d[0] - U1.A[r2.h][0], d[1] - U1.A[r2.h][1]); if (e < e1) e1 = e; });
          if (e1 < e0 - .8) C.pressClose++; } }
      }
    }
    /* the block's midline shifts toward a wide ball */
    const lw = pick(M, RU.play(M, []), (q, B) => Math.abs(q.target[0]) > 16 || Math.abs(q.target[0] - B[0]) > 14);
    if (lw) {
      const rw = RU.play(M, [lw]);
      if (rw.end === 'open' || rw.T > 0) {
        const evW = rw.ev, tW = Math.max(0.8, rw.T);
        const W0 = G.stateAt(M, 0, evW), W1 = G.stateAt(M, tW + (rw.end === 'open' ? 1.4 : 0), evW);
        const mid0 = W0.D.reduce((a, d) => a + d[0], 0) / W0.D.length, mid1 = W1.D.reduce((a, d) => a + d[0], 0) / W1.D.length;
        const ballX = W1.ball[0], moved = mid1 - mid0; C.wideN++; C.shift += Math.abs(moved);
        if (Math.abs(ballX) > 8 && Math.sign(ballX || 1) === Math.sign(moved || 1) && Math.abs(moved) >= 2) C.shiftHit++;
      }
    }
  }
  const f = x => +x.toFixed(3);
  return { n: C.n, kicks: C.kicks, det: C.real, past4: C.past4, timedOut: C.timedOut, maxTouches: C.maxTouches, ends: C.ends, restart: C.restart,
    press: { n: C.pressN, close: C.pressClose, mean0: f(C.press0 / (C.pressN || 1)), mean1: f(C.press1 / (C.pressN || 1)) },
    offer: { n: C.offerN, hit: C.offerHit, mean: f(C.offerD / (C.offerN || 1)) },
    shift: { n: C.wideN, hit: C.shiftHit, mean: f(C.shift / (C.wideN || 1)) }, back: C.backN,
    crowd: { n: C.crowdN, mean8: f(C.crowd8 / (C.crowdN || 1)), tight: C.crowdTight, width0: f(C.width0 / (C.crowdN || 1)), width1: f(C.width1 / (C.crowdN || 1)), thin: C.widthThin },
    warps: { frames: C.frames, n: C.warps, snaps: C.snaps, per1k: f(C.warps / (C.frames || 1) * 1000), vmax: f(C.vmax), freezeJump: f(C.freezeJump) } };
}

function snapCrowd(M, ev, T, h) {
  const S = G.stateAt(M, T, ev); h = h == null ? S.h : h; const B = S.A[h]; if (!B) return null;
  let n8 = 0, n10 = 0, n12 = 0; const xs = [];
  M.A.forEach((a, i) => { if (i === h || a.role === 'GK') return; const p = S.A[i], d = hyp(p[0] - B[0], p[1] - B[1]); xs.push(p[0]);
    if (d < 8) n8++; if (d < 10) n10++; if (d < 12) n12++; });
  const width = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  return { n8, n10, n12, width };
}

function addSnap(C, c) {
  if (!c) return;
  C.n++; C.s8 += c.n8; C.s10 += c.n10; C.s12 += c.n12; C.sW += c.width;
  if (c.n8 > C.max8) C.max8 = c.n8; if (c.n10 > C.max10) C.max10 = c.n10; if (c.n12 > C.max12) C.max12 = c.n12;
  if (c.width < C.minW) C.minW = c.width; if (c.n10 > 1) C.tight10++;
}

function sampleLive(M, ev, h, t0, t1, step, C) {
  for (let T = t0; T <= t1 + 1e-9; T = +(T + step).toFixed(3)) addSnap(C, snapCrowd(M, ev, T, h == null ? undefined : h));
}

/* live / freeze path: crowding across a possession, not only a 1.8 s hold after a pass.
   Samples the opening wait, the flight and the next hold, a held aim, a carry, and a second pass. */
function liveCrowd(n) {
  n = n || 16;
  const SIM = require('../sim.js');
  const C = { n: 0, s8: 0, s10: 0, s12: 0, sW: 0, minW: 99, max8: 0, max10: 0, max12: 0, tight10: 0 };
  for (let s = 1; s <= n; s++) {
    const M = G.eleven(s), r0 = RU.play(M, []);
    sampleLive(M, r0.ev, M.carrier, 0, 2.4, .3, C);
    const l1 = pick(M, r0, (q, B, Mm) => Mm.A[q.to] && (/CB$/.test(Mm.A[q.to].role) || Mm.A[q.to].role === 'CB')) || pick(M, r0);
    if (!l1) continue;
    const r1 = RU.play(M, [l1]);
    sampleLive(M, r1.ev, null, 0, r1.T, .25, C);
    if (r1.end === 'open') {
      sampleLive(M, r1.ev, r1.h, r1.T, r1.T + 2.4, .2, C);
      const E = G.options(M, r1.T, r1.ev, r1.h);
      const fwd = E.list.find(o => o.kind === 'pass' && !o.offside && o.target[1] > E.B[1] + 6) || E.list.find(o => o.kind === 'pass' && !o.offside);
      if (fwd) {
        const line = RU.lineFor(E.B, fwd), aim = line.aim || (SIM.aimOf && SIM.aimOf(line));
        if (aim) { const pv = RU.LIVE.build(M, r1.ev, r1.h, r1.T + .8, aim, r1.T, {}); sampleLive(M, pv, r1.h, r1.T, r1.T + 1.4, .2, C); }
      }
      const Ec = G.options(M, r1.T, r1.ev, r1.h), car = Ec.list.find(o => o.kind === 'carry');
      if (car) {
        const lc = RU.lineFor(Ec.B, car); lc.t = .2;
        const rC = RU.play(M, [l1, lc]);
        const d = rC.dec && rC.dec[rC.dec.length - 1];
        if (d && (d.out === 'carry' || d.chosen === 'carry')) sampleLive(M, rC.ev, rC.h, Math.max(r1.T, rC.T - (d.dur || 1)), rC.T, .15, C);
      }
      const l2 = pick(M, r1);
      if (l2) {
        const r2 = RU.play(M, [l1, l2]);
        sampleLive(M, r2.ev, null, r1.T, r2.T + (r2.end === 'open' ? 1.6 : 0), .25, C);
      }
      /* a long ball played forward: only the receiver, or the one nearest a loose landing, may go to it */
      const Bl = G.stateAt(M, r1.T, r1.ev).ball, long = { aim: { dx: +(0 - Bl[0] * .3).toFixed(2), dz: 28, curve: 0, type: 'through' }, t: .25 };
      const rL = RU.play(M, [l1, long]);
      sampleLive(M, rL.ev, null, r1.T, rL.T + (rL.end === 'open' ? 1.8 : 0), .2, C);
    }
  }
  const f = x => +x.toFixed(3), N = C.n || 1;
  return { n: C.n, mean8: f(C.s8 / N), mean10: f(C.s10 / N), mean12: f(C.s12 / N),
    max8: C.max8, max10: C.max10, max12: C.max12, tight10: C.tight10, tight10rate: f(C.tight10 / N),
    meanW: f(C.sW / N), minW: f(C.minW === 99 ? 0 : C.minW) };
}

if (require.main === module) {
  const n = +(process.argv[2] || 16);
  const E = eleven(n), L = liveCrowd(n);
  console.log(JSON.stringify({ eleven: E, live: L }, null, 2));
}
module.exports = { eleven, liveCrowd, isKick, chain, pick };
