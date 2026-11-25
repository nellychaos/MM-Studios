// Scout Kick movement v2: one body and one ball, stepped forward at a fixed 60 Hz tick, never replayed from t = 0 each frame.
// Tactics only write a target and a speed tier. The integrator (KickPhys.step) applies top speed, accel, braking and turn rate.
// A re-plan only swaps the target, so a body cannot teleport. The ball is KickSim (gravity, bounce, roll). A pass or shot is an
// initial velocity. A player takes the ball when it is within reach and slow enough. A dribble is a small touch ahead, not glued.
// On by default. The old model is the fallback (?move=v1, or the layers panel, or KICK_MOVE=v1). Deterministic: only + - * / and sqrt, same as the rest of the stack.
(function (root) {
  const PH = typeof module !== 'undefined' ? require('./physics.js') : root.KickPhys;
  const SIM = typeof module !== 'undefined' ? require('./sim.js') : root.KickSim;
  const LY = typeof module !== 'undefined' ? require('./layers.js') : (root.KickLayers || { F: {} });
  const DT = 1 / 60, BALL_SUB = 2, REACH = 0.95, CATCH = 8.5, HOLD0 = 0.45, HOLD_S = 0.25;
  function HOLD() { return (LY.F && LY.F.strike) ? HOLD_S : HOLD0; }
  function tTune(s) { return (LY.F && LY.F.clocktune && LY.F.clock) ? s * RX() : s; }
  const TIER = { jog: 4.2, run: 6.4, sprint: 0 };
  const hyp = (x, z) => Math.sqrt(x * x + z * z), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const cm = v => Math.round(v * 100) / 100;
  const envOf = M => (M && M.wet ? PH.SURF.wet : PH.SURF.dry);

  function on() { return !!(LY.F && LY.F.move); }
  /* layer 'phys': live play resolves through bodies and the ball, not radius tests and coins. Four parts, each its own switch for the
     Node tools (PHX), all on with the layer: contact (opponents cannot pass through each other), receive (the receiver keeps his run and
     cushions the ball, no pull to the feet), runs (the receiver attacks the ball, the passer moves on), defend (a defender on the path
     with the ball in reach and time to react controls it or deflects it, by the ball's speed against his). Off: the model as before */
  const PHX = { contact: true, receive: true, runs: true, defend: true };
  /* layer 'clock': card reaction times were measured against the old clock, which ran 1.2x the physics; keep their real length */
  function RX() { return LY.F && LY.F.clock ? 1 / 1.2 : 1; }
  function ph(k) { return !!(LY.F && LY.F.phys && PHX[k]); }

  function agentFrom(x, z, prof, look) {
    const A = PH.agent(x, z, prof || PH.AVG, { h: look || [0, 1] });
    A.role = null; A.i = -1; A.side = 'A';
    return A;
  }

  function boot(M) {
    const lookUp = [0, 1];
    const A = M.A.map((a, i) => {
      const Ag = agentFrom(a.x, a.z, (M.AP && M.AP[i]) || PH.AVG, lookUp);
      Ag.role = a.role; Ag.i = i; Ag.side = 'A';
      const r = a.run;
      if (r && r.type && r.type !== 'hold' && r.dur > 0) {
        const tx = a.x + (r.vx || 0) * r.dur, tz = a.z + (r.vz || 0) * r.dur;
        PH.setGoal(Ag, [tx, tz], { speed: TIER.run, look: [a.x, a.z + 8], arrive: false, now: true });
      }
      return Ag;
    });
    const D = M.D.map((d, j) => {
      const Ag = agentFrom(d.x, d.z, (M.DP && M.DP[j]) || PH.AVG, [0, -1]);
      Ag.role = d.role || (d.row === 0 ? 'CB' : 'CM'); Ag.i = j; Ag.side = 'D'; Ag.row = d.row; Ag.ox = d.ox; Ag.oz = d.oz; Ag.recover = d.recover;
      return Ag;
    });
    const h = M.carrier, H = A[h], bx = H.p[0], bz = H.p[1] + HOLD();
    const ball = SIM.launch([bx, bz], 0, 0, 0, 0, 0, !!M.wet); ball.v = [0, 0, 0]; ball.w = [0, 0, 0]; ball.rest = true;
    const K = PH.agent(0, 0, (M.KP && (M.KP.prof || M.KP)) || PH.AVG, { h: [0, -1] });
    if (M.K) { K.p = [M.K.x || 0, M.K.z || 0]; } else { K.p = [0, -2]; }
    const log = [{ t: 0, kind: 'hold', i: h, at: [cm(H.p[0]), cm(H.p[1])] }];
    const W = { t: 0, M, A, D, K, ball, h, held: true, end: null, dec: [], log, acc: 0, prev: null, event: null, carry: null, grace: 2.8 };
    log._W = W; W.state = () => stateOf(W);
    snapshotInto(W); W.hist = [stateOf(W)]; return W;
  }

  function cloneP(p) { return { x: p[0], z: p[1], vx: 0, vz: 0, hx: 0, hz: 1 }; }
  function snapBody(A) { return { x: A.p[0], z: A.p[1], vx: A.v[0], vz: A.v[1], hx: A.h[0], hz: A.h[1] }; }
  function snapshotInto(W) {
    W.prev = {
      t: W.t,
      A: W.A.map(snapBody), D: W.D.map(snapBody),
      K: snapBody(W.K),
      ball: { x: W.ball.p[0], y: W.ball.p[1], z: W.ball.p[2] }
    };
  }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function view(W, u) {
    const p = W.prev, uu = clamp(u, 0, 1);
    const lerpH = (s, A) => {
      if (!s) return { hx: A.h[0], hz: A.h[1] };
      let ax = s.hx, az = s.hz, bx = A.h[0], bz = A.h[1];
      if (ax * bx + az * bz < 0) { bx = -bx; bz = -bz; }
      const hx = ax + (bx - ax) * uu, hz = az + (bz - az) * uu, n = hyp(hx, hz) || 1;
      return { hx: hx / n, hz: hz / n };
    };
    const mix = (s, A) => {
      const H = lerpH(s, A);
      return s ? { x: lerp(s.x, A.p[0], uu), z: lerp(s.z, A.p[1], uu), vx: lerp(s.vx, A.v[0], uu), vz: lerp(s.vz, A.v[1], uu), hx: H.hx, hz: H.hz } : snapBody(A);
    };
    return {
      T: (p ? p.t : W.t) + uu * DT,
      A: W.A.map((A, i) => mix(p && p.A[i], A)),
      D: W.D.map((A, i) => mix(p && p.D[i], A)),
      K: mix(p && p.K, W.K),
      ball: p ? { x: lerp(p.ball.x, W.ball.p[0], uu), y: lerp(p.ball.y, W.ball.p[1], uu), z: lerp(p.ball.z, W.ball.p[2], uu) } : { x: W.ball.p[0], y: W.ball.p[1], z: W.ball.p[2] },
      h: W.h, held: W.held, end: W.end, t: W.t
    };
  }

  function stateOf(W) {
    const ball = [W.ball.p[0], W.ball.p[2]];
    return {
      T: W.t,
      A: W.A.map(a => [cm(a.p[0]), cm(a.p[1])]),
      D: W.D.map(d => { const p = [cm(d.p[0]), cm(d.p[1])]; return p; }),
      Av: W.A.map(a => [cm(a.v[0]), cm(a.v[1])]),
      Dv: W.D.map(d => [cm(d.v[0]), cm(d.v[1])]),
      Dh: W.D.map(d => [cm(d.h[0]), cm(d.h[1])]),
      K: [cm(W.K.p[0]), cm(W.K.p[1])],
      ball: [cm(W.ball.p[0]), cm(W.ball.p[2])],
      h: W.held ? W.h : -1
    };
  }

  function capOf(A, tier) { const top = (A.P && A.P.vmax) || 8.4; if (!tier || tier === 'sprint' || tier === 0) return top; if (typeof tier === 'number') return Math.min(top, tier); return Math.min(top, TIER[tier] || top); }

  function setTgt(A, xy, tier, look, arrive, now) {
    if (!xy) { A.goal = null; A._tgt = null; return; }
    const speed = capOf(A, tier), want = [xy[0], xy[1]], here = A._tgt;
    const jump = here ? hyp(want[0] - here[0], want[1] - here[1]) : 99;
    /* a small target wobble or a man already at his spot is left alone, so he does not orbit a twitching plan */
    if (here && jump < 0.7 && Math.abs((A.cap || 0) - speed) < 0.6 && !now) {
      if (look) A.look = look;
      return;
    }
    if (!now && A.goal && hyp(A.p[0] - A.goal[0], A.p[1] - A.goal[1]) < 1.05 && jump < 1.4) {
      if (look) A.look = look;
      return;
    }
    A._tgt = want;
    if (now) { A.pend = null; A.pendT = 0; }
    PH.setGoal(A, want, { speed, look: look || null, arrive: arrive !== false, now: !!now });
  }

  function predict(b, wind, tmax) {
    const c = { p: b.p.slice(), v: b.v.slice(), w: (b.w && b.w.slice()) || [0, 0, 0], sf: b.sf, rest: !!b.rest, roll: b.roll, bounces: b.bounces || 0 };
    const out = [], nMax = Math.max(288, Math.round((tmax || 2.4) * 120));
    for (let n = 1; n <= nMax; n++) {
      if (!c.rest) SIM.step(c, wind);
      if (n % 6 === 0) out.push([c.p[0], c.p[1], c.p[2], n * SIM.DT, Math.sqrt(c.v[0] * c.v[0] + c.v[1] * c.v[1] + c.v[2] * c.v[2])]);
    }
    return out;
  }
  function refreshPredict(W, M) {
    if (W.held) { W._PP = null; return; }
    const t = W.ft || 0;
    if (W._PP && t - (W._ppT || 0) < 0.25 && (W.ball.bounces || 0) === (W._ppB || 0)) return;
    W._PP = predict(W.ball, M.wind || [0, 0]); W._PP.t0 = t; W._ppT = t; W._ppB = W.ball.bounces || 0;
  }
  function hashStrike(S, from) {
    if (!S) return 1;
    return (Math.round((S.yaw || 0) * 1e6) * 2654435761 + Math.round((S.v || 0) * 1000) * 40503 + Math.round((S.el || 0) * 1e4)) >>> 0;
  }
  function feetOf(W, from, L) {
    const LP = L && L.pts && L.pts[L.pts.length - 1];
    if (!LP) return { at: false, short: false, passLen: 99 };
    const passLen = hyp(LP[0] - from[0], LP[1] - from[1]);
    let at = false, bi = -1, bd = 3.5;
    W.A.forEach((a, i) => { if (i === W.h || (a.role === 'GK' && !GKZ(LP[1]))) return; const e = hyp(LP[0] - a.p[0], LP[1] - a.p[1]); if (a.role === 'GK' && e > 2) return; /* the keeper only when it is played to him */ if (e < bd) { bd = e; bi = i; at = e < 3.5; } });
    return { at, short: at && passLen < 15, passLen, called: bi };
  }
  /* the earliest predicted spot under 1.9 m this body can reach before the ball */
  function interceptOf(A, PP, env, reach, tmax, tNow) {
    if (!PP) return null;
    const t0 = PP.t0 || 0;
    for (const q of PP) {
      if (q[1] > 1.9) continue;
      const ta = PH.reachTime(A.P, A.p, A.v, [q[0], q[2]], reach || 0.8, env, tmax || 4);
      if (ta <= q[3] - ((tNow || 0) - t0)) return [q[0], q[2], q[3], q[1], q[4]];
    }
    return null;
  }

  /* layer 'phys' runs: where the receiver meets the ball. The earliest spot on its path he can reach first, but not more than MEETBACK short
     of where it was aimed (he steps to it and onto its line, he does not run back to the passer); if he cannot make any of those, the earliest he can */
  const MEETBACK = 3.5;
  function meetOf(A, PP, env, tNow, land) {
    if (!PP) return null; const t0 = PP.t0 || 0; let first = null;
    for (const q of PP) {
      if (q[1] > 1.9) continue;
      const ta = PH.reachTime(A.P, A.p, A.v, [q[0], q[2]], 0.6, env, 6);
      if (ta > q[3] - ((tNow || 0) - t0)) continue;
      const hit = [q[0], q[2], q[3], q[1], q[4]]; if (!first) first = hit;
      if (!land || hyp(q[0] - land[0], q[2] - land[1]) <= MEETBACK) return hit;
    }
    return first;
  }
  function place(x, z) { return [clamp(x, -32.5, 32.5), clamp(z, -104, -2)]; }

  function lineZ(W, M) {
    const zs = W.D.map(d => d.p[1]).concat([W.K.p[1]]).sort((a, b) => b - a);
    return zs[1];
  }

  function ballXZ(W) { return [W.ball.p[0], W.ball.p[2]]; }

  /* tactics: read the world, write targets only */
  function plan(W, M) {
    const B = W.held && W.h >= 0 ? W.A[W.h].p.slice() : ballXZ(W);
    const look = B, eleven = !!M.eleven, L = lineZ(W, M);
    const gap = eleven ? 15 : 7;
    let line = Math.max(M.lineZ || -30, Math.min(-6, B[1] + gap));
    if (eleven && LY.F && LY.F.starts) line = pressState(W, M, B, line);
    planAtt(W, M, B, look, L, eleven);
    planDef(W, M, B, look, line, eleven);
    planKeeper(W, M, B);
  }

  function sideOf(M, i) { const a = M.A[i]; return (a && a.x) >= 0 ? 1 : -1; }
  const mid = r => /CM|DM|AM|LM|RM/.test(r || '');
  const fb = r => /FB|WB|LB|RB/.test(r || '');
  const cb = r => /CB|DF/.test(r || '') && !fb(r);
  const wing = r => /LW|RW|W/.test(r || '') && !fb(r);
  const st = r => /ST|CF|SS/.test(r || '');

  function planAtt(W, M, B, look, L, eleven) {
    const h = W.h, tmpl = (M && M.attF && GAtt(M)) || null;
    const top = Math.min(L - 1, B[1] + 28);
    const unitBack = Math.max(-100, B[1] - 16);
    let midJ = -1, midD = 1e9, fbJ = -1, fbD = 1e9, thirdJ = -1, thirdV = -1e9;
    const gkHas = h >= 0 && M.A[h] && M.A[h].role === 'GK';
    const wide = Math.abs(B[0]) > 20;
    const invited = eleven && W.held && !gkHas;
    if (invited && !wide) W.A.forEach((a, i) => { if (i === h || a.role === 'GK' || !mid(a.role)) return; const e = hyp(a.p[0] - B[0], a.p[1] - B[1]); if (e < midD && e > 8 && e < 26) { midD = e; midJ = i; } });
    if (invited && wide) W.A.forEach((a, i) => { if (i === h || a.role === 'GK' || !fb(a.role)) return; const sd = sideOf(M, i), same = sd === (B[0] >= 0 ? 1 : -1); if (!same) return; const e = hyp(a.p[0] - B[0], a.p[1] - B[1]); if (e < fbD) { fbD = e; fbJ = i; } });
    if (invited) W.A.forEach((a, i) => { if (i === h || i === midJ || i === fbJ || a.role === 'GK') return; if (!(mid(a.role) || wing(a.role))) return; const v = (a.p[1] - B[1]) - .15 * Math.abs(a.p[0] - B[0]); if (a.p[1] > B[1] + 8 && v > thirdV) { thirdV = v; thirdJ = i; } });
    const MIN = eleven ? 10 : 8;
    /* layer 'buildup': in our own half the pivot shows in a pocket at an angle to the ball (the keeper's too), the full back on the ball side goes
       high and wide, and the third man finds the next pocket past the first line, so a short way out exists against a press */
    const bu = eleven && LY.F && LY.F.buildup && W.held && h >= 0 && B[1] < BUX2.ZONE, pk = {};
    if (bu) { let pj = -1, pd = 1e9; const P0 = [B[0], B[1] + 14];
      W.A.forEach((a, i) => { if (i === h || a.role === 'GK' || !mid(a.role)) return; const e = hyp(a.p[0] - P0[0], a.p[1] - P0[1]); if (e < pd) { pd = e; pj = i; } });
      if (pj >= 0) { midJ = pj; pk[pj] = pocket(W, B, W.A[pj].p, BUX2.R1, BUX2.A1, h, pk); }
      if (thirdJ < 0) W.A.forEach((a, i) => { if (i === h || i === midJ || a.role === 'GK' || !(mid(a.role) || wing(a.role) || st(a.role))) return; const v = (a.p[1] - B[1]) - .15 * Math.abs(a.p[0] - B[0]); if (a.p[1] > B[1] + 8 && v > thirdV) { thirdV = v; thirdJ = i; } });
      if (thirdJ >= 0 && thirdJ !== midJ) pk[thirdJ] = pocket(W, B, W.A[thirdJ].p, BUX2.R3, BUX2.A3, h, pk);
      let fj = -1, fd = 1e9; W.A.forEach((a, i) => { if (i === h || !fb(a.role) || (sideOf(M, i) === 1) !== (B[0] >= 0) && Math.abs(B[0]) > 6) return; const e = hyp(a.p[0] - B[0], a.p[1] - B[1]); if (e < fd) { fd = e; fj = i; } });
      if (fj >= 0) { fbJ = fj; const sd = sideOf(M, fj); pk[fj] = place(sd * BUX2.FBX, Math.min(L - 1.5, B[1] + BUX2.FBZ)); } }
    W.A.forEach((a, i) => {
      if (bu && pk[i] && i !== h && (W.held || W.carry) && i !== W.called) { setTgt(a, place(pk[i][0], pk[i][1]), 'run', B, true); return; }
      if (i === h && (W.held || W.carry)) {
        if (W.carry) {
          const left = hyp(W.carry[0] - a.p[0], W.carry[1] - a.p[1]);
          /* look at the carry target, not the loose ball at his feet, or he turns and plants */
          setTgt(a, W.carry, 'sprint', W.carry, left < 2.2, true);
        } else if (ph('receive') && a._stop && hyp(a.v[0], a.v[1]) > 0.5) { /* he runs his arrival speed off over a few strides */
          if (!a._tgt || hyp(a._tgt[0] - a._stop[0], a._tgt[1] - a._stop[1]) > 0.05) { a._tgt = null; setTgt(a, place(a._stop[0], a._stop[1]), Math.max(1, hyp(a.v[0], a.v[1])), [B[0], B[1] + 8], true, true); }
        } else { a._stop = null; a.goal = null; a.pend = null; a.pendT = 0; a._tgt = null; a.v = [0, 0]; a.sp = 0; a.look = [B[0], B[1] + 8]; }
        return;
      }
      const role = a.role, sd = sideOf(M, i), p = a.p;
      const fx = M.A[i] ? M.A[i].x : p[0];
      /* once the ball is played, the called man and the chaser go to it; a leftover scripted run does not hold them back */
      if (!W.held && (i === W._chase || i === W.called)) {
        /* layer 'phys' runs: a ball played to feet (or any pass that is not a through ball) is met, not waited for: he goes to the
           earliest spot on its path he can reach before it, at pace, and takes it there */
        if (ph('runs') && i === W.called && hyp(W.ball.v[0], W.ball.v[2]) < 5 && (W.ft || 0) > 0.6) { /* a dying ball is gone for, wherever it was aimed */
          const hit = W._PP ? interceptOf(a, W._PP, envOf(M), 0.6, 6, W.ft || 0) : null, q = hit ? [hit[0], hit[1]] : ballXZ(W);
          setTgt(a, place(q[0], q[1]), 'sprint', ballXZ(W), true, true); return;
        }
        if (ph('runs') && i === W.called && W._PP && W._aimType !== 'through' && !W._deepThrough && hyp(W.ball.v[0], W.ball.v[2]) >= 5) {
          const hit = meetOf(a, W._PP, envOf(M), W.ft || 0, W._land || W._aimLand);
          if (hit && Math.abs(hit[0]) < 32.5 && hit[1] > -104 && hit[1] < -2) { setTgt(a, place(hit[0], hit[1]), 'sprint', [W.ball.p[0], W.ball.p[2]], true, true); return; }
        }
        if (i === W.called && W._land) {
          const q = ballXZ(W);
          const toL = [W._land[0] - q[0], W._land[1] - q[1]], dL = hyp(toL[0], toL[1]);
          const dying = hyp(W.ball.v[0], W.ball.v[2]) < 5;
          const landInBox = W._land[1] > -18 && Math.abs(W._land[0]) < 16;
          const inBox = Math.abs(q[0]) < 20 && q[1] > -18;
          const chaseOn = W._deepThrough || (W._aimType === 'through' && !landInBox && !inBox) || (inBox && !landInBox);
          const away = chaseOn && (W.ball.v[0] * toL[0] + W.ball.v[2] * toL[1]) < 0 && dL > 1.5;
          const hit = W._PP ? interceptOf(a, W._PP, envOf(M), 0.7, 6, W.ft || 0) : null;
          const fromZ = W.kickFrom ? W.kickFrom[1] : q[1];
          const hitOk = hit && Math.abs(hit[0]) < 32.5 && hit[1] > -104 && hit[1] < -3 && !(landInBox && (hit[1] < -18 || Math.abs(hit[0]) > 12));
          const from = W.kickFrom;
          const along = from && W._aimLand && hyp(hitOk ? hit[0] - from[0] : 0, hitOk ? hit[1] - from[1] : 0) > 1 ? ((hit[0] - from[0]) * (W._aimLand[0] - from[0]) + (hit[1] - from[1]) * (W._aimLand[1] - from[1])) / (hyp(hit[0] - from[0], hit[1] - from[1]) * hyp(W._aimLand[0] - from[0], W._aimLand[1] - from[1])) : 0;
          const useful = hitOk && from && hyp(hit[0] - from[0], hit[1] - from[1]) > 6 && along > 0.5 && hit[1] >= fromZ + 3.2;
          if (useful && !landInBox && !W._toFeet && W._aimType === 'through' && !W._deepThrough && (W.ft || 0) >= 0.1 && hyp(hit[0] - W._land[0], hit[1] - W._land[1]) > 4) {
            if (!W._lockLand || hyp(hit[0] - W._aimLand[0], hit[1] - W._aimLand[1]) < hyp(W._land[0] - W._aimLand[0], W._land[1] - W._aimLand[1]) - 1) {
              W._land = [hit[0], hit[1]]; W._lockLand = true;
            }
          }
          const arriveAt = !W._deepThrough || landInBox;
          const atLand = hyp(a.p[0] - W._land[0], a.p[1] - W._land[1]) < 1.8;
          if (atLand && W._lockLand && !away && !dying && !W._deepThrough) {
            if (ph('runs')) { setTgt(a, place(W._land[0], W._land[1]), 'run', q, true); return; } /* he arrives on his spot, no stop dead */
            a.goal = null; a.pend = null; a.pendT = 0; a._tgt = W._land.slice();
            a.v = [0, 0]; a.sp = 0; a.look = W._land; return;
          }
          if (dying && (chaseOn || dL < 4)) { setTgt(a, place(q[0], q[1]), 'sprint', q, true, true); return; }
          const miss = hit && hyp(hit[0] - W._land[0], hit[1] - W._land[1]) > 4;
          if (hitOk && (away || (W._aimType === 'through' && miss && !W._toFeet && !landInBox))) { setTgt(a, place(hit[0], hit[1]), 'sprint', hit, true, true); return; }
          if (away) { setTgt(a, place(q[0], q[1]), 'sprint', q, false, true); return; }
          setTgt(a, place(W._land[0], W._land[1]), 'sprint', W._land, arriveAt, true); return;
        }
        const hit = W._PP ? interceptOf(a, W._PP, envOf(M), 0.7, 6, W.ft || 0) : null;
        if (hit) { setTgt(a, place(hit[0], hit[1]), 'sprint', hit, false, true); return; }
        const q = ballXZ(W); setTgt(a, place(q[0], q[1]), 'sprint', q, false, true); return;
      }
      /* layer 'phys' runs: the passer moves on after a pass (a give and go), forward and away from his nearest man, while the ball travels */
      if (ph('runs') && !W.held && !W.carry && i === W.kicker && W.kickFrom && a.role !== 'GK' && W.event && W.event.kind === 'flight' && !(W.event.strike && W.event.strike.target && W.event.strike.target[1] > 0)) {
        let nd = 1e9, sx = 0; for (const d of W.D) { const e = hyp(d.p[0] - a.p[0], d.p[1] - a.p[1]); if (e < nd) { nd = e; sx = a.p[0] - d.p[0]; } }
        const tx = W.kickFrom[0] + (sx >= 0 ? 3 : -3), tz = Math.min(L - 1, W.kickFrom[1] + 7);
        setTgt(a, place(tx, tz), 'run', look, true); return;
      }
      /* authored runs and calls stay targets: the man still has to get there, a re-plan only changes the point */
      const run = M.A[i] && M.A[i].run;
      if (run && run.type && run.type !== 'hold' && (run.dur || 0) > 0) {
        const t0 = run.d0 || 0, t1 = t0 + run.dur;
        if (W.t <= t1 + 0.35) {
          const txr = (M.A[i].x || 0) + (run.vx || 0) * run.dur, tzr = (M.A[i].z || 0) + (run.vz || 0) * run.dur;
          const sprint = /behind|overlap|underlap|third/.test(run.type || '');
          setTgt(a, place(txr, tzr), sprint ? 'sprint' : 'run', [txr, tzr], false);
          return;
        }
      }
      /* unused men who have gone offside check back to the line (the checkback layer) */
      if (LY.F && LY.F.checkback && !W.held && i !== W._chase && i !== W.called && role !== 'GK') {
        if (p[1] > L - 0.3) { setTgt(a, place(p[0], Math.min(p[1], L - 2)), 'run', look, true); return; }
      }

      let tx = fx, tz = p[1], tier = 'jog';
      if (role === 'GK') { tx = clamp(B[0] * .12, -6, 6); tz = Math.min(B[1] - 8, -96); tier = 'jog'; }
      else if (cb(role)) { tx = Math.abs(fx) < 6 ? fx + B[0] * .05 : sd * Math.max(12, Math.abs(fx)); tz = gkHas ? Math.max(p[1], B[1] + 8) : Math.max(-96, clamp(p[1], B[1] - 24, B[1] - 10)); tier = 'jog'; }
      else if (fb(role)) { if (i === fbJ) { tx = sd * 30; tz = Math.min(L - 1, Math.max(p[1], B[1] + 10)); tier = 'run'; }
        else { tx = sd * Math.max(26, Math.abs(fx)); tz = eleven ? clamp(p[1], B[1] - 8, B[1] + 8) : p[1]; tier = 'jog'; } }
      else if (i === midJ) { const ux = p[0] - B[0], uz = p[1] - B[1], ul = hyp(ux, uz) || 1; tx = B[0] + ux / ul * 12; tz = B[1] + uz / ul * 12; tier = 'run'; }
      else if (i === thirdJ) { tx = sd * Math.max(12, Math.abs(p[0])); tz = Math.min(L - 1, Math.max(p[1], B[1] + 11)); tier = 'run'; }
      else if (mid(role)) { tx = fx + B[0] * .08; tz = clamp(p[1], B[1] - 10, top - 2); tier = 'jog'; }
      else if (wing(role)) { tx = sd * Math.max(28, Math.abs(fx)); tz = Math.max(p[1], top - 6); tier = 'jog'; }
      else if (st(role)) { tx = fx * .8 + B[0] * .1; tz = Math.min(top, Math.max(p[1], top - 4)); tier = 'jog'; }
      else { tx = fx; tz = p[1]; tier = 'jog'; }
      if (role !== 'GK' && i !== midJ && i !== fbJ) { const dB = hyp(tx - B[0], tz - B[1]); if (dB < MIN && dB > 1e-9) { const k = MIN / dB; tx = B[0] + (tx - B[0]) * k; tz = B[1] + (tz - B[1]) * k; } }
      if (!W.held && !W.carry) {
        /* one chaser for a loose or played ball: the nearest teammate who can get there, everyone else keeps their lane */
        const q = ballXZ(W), d = hyp(q[0] - p[0], q[1] - p[1]);
        if (W._chase === i) { tx = q[0]; tz = q[1]; tier = 'sprint'; }
      }
      setTgt(a, place(tx, tz), tier, look, tier !== 'sprint');
    });
  }

  function GAtt() { return null; }
  /* layer 'buildup': a support spot near the ball, R metres off at an angle from straight up the pitch in A (radians), as far from the nearest defender
     and from the pass lane's nearest defender as it can be, a little forward, not on top of a mate */
  const BUX2 = { ZONE: -45, R1: [10, 13, 16], A1: [-1.2, -.8, -.4, 0, .4, .8, 1.2], R3: [18, 22, 26], A3: [-.6, -.3, 0, .3, .6], FBX: 29, FBZ: 12, KEEP: 8, LANE: .7, FWD: .08, MOVE: .06, MATE: 6 };
  function pocket(W, B, at, RS, AS, h, taken) { let best = null, bs = -1e9;
    for (const r of RS) for (const an of AS) { const q = place(B[0] + r * Math.sin(an), B[1] + r * Math.cos(an)); if (q[1] > -3) continue;
      let dm = 1e9, dl = 1e9; const dx = q[0] - B[0], dz = q[1] - B[1], d2 = dx * dx + dz * dz || 1;
      for (const d of W.D) { const e = hyp(d.p[0] - q[0], d.p[1] - q[1]); if (e < dm) dm = e; const u = clamp(((d.p[0] - B[0]) * dx + (d.p[1] - B[1]) * dz) / d2, 0, 1), el = hyp(d.p[0] - B[0] - dx * u, d.p[1] - B[1] - dz * u); if (el < dl) dl = el; }
      let mate = 1e9; W.A.forEach((a, i) => { if (i === h || a.p === at) return; const e = hyp(a.p[0] - q[0], a.p[1] - q[1]); if (e < mate) mate = e; }); for (const k in taken) { const t = taken[k]; if (t) mate = Math.min(mate, hyp(t[0] - q[0], t[1] - q[1])); }
      const sc = Math.min(dm, BUX2.KEEP) + BUX2.LANE * Math.min(dl, BUX2.KEEP) + BUX2.FWD * (q[1] - B[1]) - BUX2.MOVE * hyp(q[0] - at[0], q[1] - at[1]) - (mate < BUX2.MATE ? (BUX2.MATE - mate) : 0);
      if (sc > bs) { bs = sc; best = q; } }
    return best; }

  /* layer 'starts': the Eleven press reacts to the ball instead of holding one high block. Triggers (a back or square pass, a poor touch, a receiver
     facing his own goal) send two or three men for PRX.PT seconds and step the line up PRX.UP; the line being broken or the ball being switched sends
     them back for PRX.DT seconds, the line dropping PRX.DROP. Between triggers only the nearest man presses and the rest keep compact lines. */
  const PRX = { PT: 2.4, DT: 3.0, UP: 6, DROP: 8, SW: 24, COMPACT: .8, FACE: -.35, POOR: .6 };
  function pressState(W, M, B, line) {
    const P = W._prs || (W._prs = { h: -2, press: -1, drop: -1, n: 1 });
    if (W.held && W.h >= 0 && W.h !== P.h) { P.h = W.h; const fl = lastFlight(W), H = W.A[W.h], ho = W.log[W.log.length - 1];
      let trig = false, drop = false;
      if (fl && fl.from && fl.to) { const dx = fl.to[0] - fl.from[0], dz = fl.to[1] - fl.from[1];
        if (dz < 2 && Math.abs(dx) < 20) trig = true; /* back or square */
        if (Math.abs(dx) > PRX.SW) drop = true; } /* switched */
      if (W._heavy || (ho && ho.kind === 'hold' && (ho.touch || 0) > PRX.POOR)) trig = true;
      if (H.h && H.h[1] < PRX.FACE) trig = true; /* facing his own goal */
      const mids = W.D.filter(d => d.row === 1 && !d.recover); if (mids.length && B[1] > mids.reduce((a, d) => Math.max(a, d.p[1]), -1e9) + 2) drop = true; /* past their midfield line */
      if (drop) { P.drop = W.t + PRX.DT; P.press = -1; }
      else if (trig && W.h !== M.carrier || trig && W.t > 0.5) { P.press = W.t + PRX.PT; P.n = M.block === 'high' ? 3 : 2; } }
    W._pressN = W.t < P.press ? P.n : 1; W._dropping = W.t < P.drop; W._compact = PRX.COMPACT;
    if (W.t < P.drop) return Math.min(-6, Math.max(line + PRX.DROP, Math.min(-6, B[1] + 18)));
    if (W.t < P.press) return Math.max((M.lineZ || -30) - PRX.UP, Math.min(line, Math.min(-6, B[1] + 10)));
    return line;
  }
  function planDef(W, M, B, look, line, eleven) {
    const sh = clamp(B[0] * (M.shiftK || .25), -12, 12);
    let pj = -1, best = 1e9;
    W.D.forEach((d, j) => { if (d.recover) return; const e = hyp(d.p[0] - B[0], d.p[1] - B[1]); if (e < best) { best = e; pj = j; } });
    if (eleven && B[1] < -98.2 && W.held && W.h >= 0 && M.A[W.h] && M.A[W.h].role === 'GK') pj = -1;
    const want = W.D.map((d, j) => {
      const ox = d.ox != null ? d.ox : (M.D[j] && M.D[j].ox) || d.p[0], oz = d.oz != null ? d.oz : (M.D[j] && M.D[j].oz) || 0;
      let tx = ox + sh, tz = line + oz * (eleven && W._compact ? W._compact : 1), tier = 'jog', engage = false;
      if (d.row === 0) {
        let near = null, nd = 9;
        W.A.forEach(a => { if (a.role === 'GK') return; const e = Math.abs(a.p[0] - tx); if (e < nd && a.p[1] > tz - 14) { nd = e; near = a; } });
        if (near) tx += (near.p[0] - tx) * .45;
        if (Math.abs(B[0]) > 8 && ox * B[0] < 0) tx -= ox * .22;
      }
      if (j === pj) {
        const gl = hyp(B[0], B[1]) || 1, off = 1.0;
        tx = B[0] - B[0] / gl * off; tz = B[1] - B[1] / gl * off; tier = 'run';
        /* a man who dwells past the grace gets closed: the presser steps onto him, not just to the ball */
        if (W.held && W.h >= 0 && W.t >= W.grace) { const H = W.A[W.h].p, hl = hyp(H[0], H[1]) || 1; tx = H[0] - H[0] / hl * .4; tz = H[1] - H[1] / hl * .4; engage = true; }
      }
      return { tx, tz, tier, row: d.row, press: j === pj, engage };
    });
    if (eleven && (W._pressN || 1) > 1 && W.held && W.h >= 0 && pj >= 0) { /* extra pressers: each takes the nearest free attacker to the carrier, standing in his lane */
      const H = W.A[W.h].p, used = new Set([pj]), took = new Set([W.h]);
      for (let n = 1; n < W._pressN; n++) { let bi = -1, bd = 22; W.A.forEach((a, i) => { if (took.has(i) || a.role === 'GK') return; const e = hyp(a.p[0] - H[0], a.p[1] - H[1]); if (e < bd) { bd = e; bi = i; } }); if (bi < 0) break;
        const T = W.A[bi].p; let bj = -1, dd = 1e9; W.D.forEach((d, j) => { if (used.has(j) || d.row === 0 || d.recover) return; const e = hyp(d.p[0] - T[0], d.p[1] - T[1]); if (e < dd) { dd = e; bj = j; } }); if (bj < 0) break;
        used.add(bj); took.add(bi); const w = want[bj]; w.tx = H[0] + (T[0] - H[0]) * .7; w.tz = H[1] + (T[1] - H[1]) * .7; w.tier = 'run'; w.press = true; } }
    /* gap fill: pull or push the back row, still only as targets */
    const bi = want.map((w, j) => w.row === 0 && !W.D[j].recover && !w.press ? j : -1).filter(j => j >= 0).sort((ia, ib) => want[ia].tx - want[ib].tx);
    for (let k = 1; k < bi.length; k++) {
      const ia = bi[k - 1], ib = bi[k], g = want[ib].tx - want[ia].tx;
      if (g > 11) { const pull = Math.min((g - 11) * .48, 3.0); want[ia].tx += pull / 2; want[ib].tx -= pull / 2; }
      else if (g < 7.2) { const push = Math.min((7.2 - g) * .35, 1.6); want[ia].tx -= push / 2; want[ib].tx += push / 2; }
    }
    if (LY.F && LY.F.mark) markUp(W, B, want, line);
    W.D.forEach((d, j) => {
      if (!W.held && W._PP && !(ph('defend') && (W.ft || 0) < (((d.P && d.P.react) || 0.25) + DREAD) * RX())) { /* layer 'phys': he reads the pass before he goes for it */
        const env = envOf(M), hit = interceptOf(d, W._PP, env, (d.P && d.P.inter) || 0.75, 3, W.ft || 0);
        if (hit) {
          const ox = (d.ox != null ? d.ox : (M.D[j] && M.D[j].ox) || d.p[0]), oz0 = d.p[1];
          const lx = hit[0] - ox, lz = hit[1] - oz0, ll = hyp(lx, lz);
          if (ll <= (ph('defend') ? DLANE : 8.5)) { setTgt(d, place(hit[0], hit[1]), 'run', look, false, true); return; } /* layer 'phys': a man goes further to cut a lane he can reach */
        }
      }
      const wq = place(want[j].tx, want[j].tz), eng = want[j].engage && (!d._tgt || hyp(wq[0] - d._tgt[0], wq[1] - d._tgt[1]) > .3);
      setTgt(d, wq, want[j].tier, look, true, eng);
    });
  }

  /* layer 'mark': zonal marking with a man in it. Each free defender picks up the most dangerous attacker inside MKX.R of his own slot
     (greedy by distance, one man each, never the carrier) and takes a spot goal side of where that man is going, MKX.GAP towards goal.
     A back four man keeps the line unless his man is already goal side of it, then he drops with him (a run in behind is tracked, not let go). */
  const MKX = { R: 12, GAP: 0.9, LEAD: 0.45, W: 0.9, WB: 0.8, ZONE: -48 };
  function markUp(W, B, want, line) {
    const pairs = [];
    W.A.forEach((a, i) => { if (i === W.h || a.role === 'GK' || a.p[1] < MKX.ZONE) return;
      const Lx = a.p[0] + a.v[0] * MKX.LEAD, Lz = a.p[1] + a.v[1] * MKX.LEAD;
      want.forEach((w, j) => { if (w.press || W.D[j].recover) return; const e = hyp(Lx - w.tx, Lz - w.tz); if (e < MKX.R) pairs.push({ i, j, e, Lx, Lz }); }); });
    pairs.sort((x, y) => x.e - y.e || x.i - y.i || x.j - y.j);
    const ui = new Set(), uj = new Set();
    for (const P of pairs) { if (ui.has(P.i) || uj.has(P.j)) continue; ui.add(P.i); uj.add(P.j);
      const gl = hyp(P.Lx, P.Lz) || 1, gx = P.Lx - P.Lx / gl * MKX.GAP, gz = P.Lz - P.Lz / gl * MKX.GAP, w = want[P.j];
      if (w.row === 0) { w.tx += (gx - w.tx) * MKX.WB; if (gz > w.tz) { w.tz = gz; w.tier = 'run'; } }
      else { w.tx += (gx - w.tx) * MKX.W; w.tz += (gz - w.tz) * MKX.W; if (P.e > 4) w.tier = 'run'; }
      w.mark = P.i; }
  }

  function planKeeper(W, M, B) {
    if (W.KS && W.KS.dive) return; /* a dive is an impulse already in flight; do not retarget it */
    const d = hyp(B[0], B[1]) || 1, off = clamp(.3 + 18 / (d + 6), .5, 2.5);
    const tx = clamp(B[0] / d * off, -3.3, 3.3), tz = Math.min(-0.6, Math.max(-6, B[1] / d * off));
    setTgt(W.K, [tx, tz], 'jog', B, true);
  }

  /* our keeper plays the ball at his feet in and around his own box: a pass back to him is received, not left to roll out */
  const GKZ = z => z < -95;
  function pickChaser(W) {
    if (W.held) { W._chase = -1; return; }
    const q = ballXZ(W), sp = hyp(W.ball.v[0], W.ball.v[2]);
    const ahead = [q[0] + W.ball.v[0] * 0.6, q[1] + W.ball.v[2] * 0.6];
    let bi = -1, bt = 1e9;
    W.A.forEach((a, i) => {
      if (a.role === 'GK' && !(i === W.called && GKZ(ahead[1]))) return;
      if (W.h >= 0 && i === W.h && W.event && W.event.kind === 'flight') return; /* the passer does not chase his own ball first */
      const d = hyp(a.p[0] - ahead[0], a.p[1] - ahead[1]);
      const t = d / Math.max(3, (a.P && a.P.vmax) || 8);
      if (t < bt) { bt = t; bi = i; } });
    /* layer 'phys' runs: the chaser is kept unless another man is clearly (0.25 s) quicker, so the run does not flip between two men */
    if (ph('runs') && W._chase >= 0 && W._chase !== bi && W.A[W._chase]) { const a = W.A[W._chase], t0 = hyp(a.p[0] - ahead[0], a.p[1] - ahead[1]) / Math.max(3, (a.P && a.P.vmax) || 8); if (t0 < bt + 0.25) bi = W._chase; }
    W._chase = bi;
  }

  function stepBodies(W, M) {
    const env = envOf(M);
    for (const a of W.A) PH.step(a, DT, env);
    for (const d of W.D) PH.step(d, DT, env);
    if (!W.K._locked) PH.step(W.K, DT, env);
    /* the integrator already turns while he runs; when he is still, ease his facing toward the ball so he does not snap */
    const B = ballXZ(W);
    const faceStill = (A) => {
      const sp = hyp(A.v[0], A.v[1]); if (sp > 1.2) return;
      const lx = B[0] - A.p[0], lz = B[1] - A.p[1], ll = hyp(lx, lz); if (ll < .2) return;
      const tx = lx / ll, tz = lz / ll, hx = A.h[0], hz = A.h[1], cr = hx * tz - hz * tx, dot = hx * tx + hz * tz;
      const w = 4.2, st = w * DT, c = 1 - st * st / 2, sn = st - st * st * st / 6;
      if (dot >= c) { A.h = [tx, tz]; }
      else { const sg = cr < 0 ? -1 : 1, px = -hz * sg, pz = hx * sg, nx = hx * c + px * sn, nz = hz * c + pz * sn, n = hyp(nx, nz) || 1; A.h = [nx / n, nz / n]; }
    };
    W.A.forEach(faceStill); W.D.forEach(faceStill); if (!W.K._locked) faceStill(W.K);
    if (LY.F && LY.F.space) space(W);
  }

  /* players keep their space (layer 'space'): bodies in the sim, not only in the drawing, stay apart.
     1. Separation between teammates, ported from Yuka's SeparationBehavior (MIT, (c) Mugen87, github.com/Mugen87/yuka): each mate inside
        SEP.r adds the unit vector away from him divided by the distance; the sum, weighted and capped like a Yuka vehicle's maxForce, is an
        acceleration on the velocity, so mates ease apart instead of standing on each other. Opponents are left to mark tight.
     2. A hard gap: no two mates closer than GAP and no two opponents closer than GAP_OPP (shoulder to shoulder, so a marker can stay tight),
        pushed apart along the line between them by weight.
        The man on the ball is never moved (weight 0) and an opponent may come to GAP_BALL of him, so a tackle or a close down still lands.
        A diving keeper is not moved. The called man and the chaser give way less (0.3), so a run onto the ball keeps its line.
     Fixed order, only + - * / and sqrt, so the record replays to the bit as before. */
  const SEP = { r: 1.6, w: 6, max: 4 }, GAP = 0.9, GAP_OPP = 0.6, GAP_BALL = 0.55;
  /* layer 'phys' contact: opponents keep XGAP (the carrier XGAP_BALL, so a tackle still lands), and a pushed pair loses its closing speed
     (an inelastic contact, so a runner is stopped by a body instead of sliding through it). Bodies running at pace steer round an opponent
     in their path, after Yuka's ObstacleAvoidanceBehavior (MIT, (c) Mugen87, github.com/Mugen87/yuka): a detection box ahead as long as
     AV.box plus AV.k times his speed, the nearest opponent in it pushes him sideways, harder the closer it is. A man whose target is on
     that opponent (a presser, a tackler) does not avoid him. */
  const XGAP = 0.75, XGAP_BALL = 0.6, AV = { box: 1.2, k: 0.35, w: 0.85, f: 7, min: 2 };
  function avoid(B) {
    for (let i = 0; i < B.length; i++) { const P = B[i]; if (!P.w || P.c) continue; const a = P.a, sp = Math.sqrt(a.v[0] * a.v[0] + a.v[1] * a.v[1]); if (sp < AV.min) continue;
      const hx = a.v[0] / sp, hz = a.v[1] / sp, L = AV.box + AV.k * sp; let best = null, bx = 1e9, by = 0;
      for (let j = 0; j < B.length; j++) { const Q = B[j]; if (Q.s === P.s) continue; const dx = Q.a.p[0] - a.p[0], dz = Q.a.p[1] - a.p[1];
        const ax = dx * hx + dz * hz; if (ax <= 0 || ax > L) continue; const ay = -dx * hz + dz * hx; if (ay > AV.w || ay < -AV.w) continue;
        if (a.goal) { const gx = a.goal[0] - Q.a.p[0], gz = a.goal[1] - Q.a.p[1]; if (gx * gx + gz * gz < 2.6) continue; }
        if (ax < bx) { bx = ax; by = ay; best = Q; } }
      if (!best) continue;
      const sg = by > 0 ? -1 : by < 0 ? 1 : ((i & 1) ? 1 : -1), mag = AV.f * (1 + (L - bx) / L) * (AV.w - (by > 0 ? by : -by)) / AV.w;
      a.v[0] += -hz * sg * mag * DT * P.w; a.v[1] += hx * sg * mag * DT * P.w; } }
  function space(W) {
    const B = [], ball = W.h >= 0 && (W.held || W.carry) ? W.h : -1;
    W.A.forEach((a, i) => B.push({ a, s: 0, w: i === ball ? 0 : (i === W.called || i === W._chase) ? 0.3 : 1, c: i === ball }));
    W.D.forEach(d => B.push({ a: d, s: 1, w: 1, c: false }));
    B.push({ a: W.K, s: 1, w: W.K._locked ? 0 : 1, c: false });
    const n = B.length;
    for (let i = 0; i < n; i++) { const P = B[i]; if (!P.w || P.c) continue; let fx = 0, fz = 0;
      for (let j = 0; j < n; j++) { if (j === i) continue; const Q = B[j]; if (Q.s !== P.s || Q.c) continue;
        const dx = P.a.p[0] - Q.a.p[0], dz = P.a.p[1] - Q.a.p[1]; let l = Math.sqrt(dx * dx + dz * dz); if (l >= SEP.r) continue; if (l === 0) l = 0.0001;
        fx += dx / l / l; fz += dz / l / l; }
      if (!fx && !fz) continue; fx *= SEP.w; fz *= SEP.w; const f = Math.sqrt(fx * fx + fz * fz);
      if (f > SEP.max) { fx = fx / f * SEP.max; fz = fz / f * SEP.max; }
      P.a.v[0] += fx * P.w * DT; P.a.v[1] += fz * P.w * DT; }
    const PC = ph('contact'); if (PC) avoid(B);
    for (let it = 0; it < 2; it++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const P = B[i], Q = B[j], ws = P.w + Q.w; if (!ws) continue;
      const min = P.s === Q.s ? GAP : (P.c || Q.c) ? (PC ? XGAP_BALL : GAP_BALL) : (PC ? XGAP : GAP_OPP);
      let dx = Q.a.p[0] - P.a.p[0], dz = Q.a.p[1] - P.a.p[1], d = Math.sqrt(dx * dx + dz * dz); if (d >= min) continue;
      if (d < 1e-6) { dx = (i & 1) ? 1 : -1; dz = 0; d = 1; } /* stacked exactly: split across the pitch, decided by index, not chance */
      const k = (min - d) / ws, ux = dx / d, uz = dz / d;
      P.a.p[0] -= ux * k * P.w; P.a.p[1] -= uz * k * P.w; Q.a.p[0] += ux * k * Q.w; Q.a.p[1] += uz * k * Q.w;
      if (PC && it === 0) { const rv = (Q.a.v[0] - P.a.v[0]) * ux + (Q.a.v[1] - P.a.v[1]) * uz;
        if (rv < 0) { const r = rv / ws; P.a.v[0] += ux * r * P.w; P.a.v[1] += uz * r * P.w; Q.a.v[0] -= ux * r * Q.w; Q.a.v[1] -= uz * r * Q.w; } } }
  }

  function stepBall(W, M) {
    if (W.held && W.h >= 0 && !W.carry) {
      /* in control: ease the ball toward a hold just ahead of his feet, never pop it there in one step */
      const H = W.A[W.h], hx = H.h[0], hz = H.h[1], sp = hyp(H.v[0], H.v[1]);
      const px = H.p[0] + hx * HOLD(), pz = H.p[1] + hz * HOLD();
      const k = 0.45;
      if (W._heldH !== W.h) { W._heldH = W.h; W._heldAt = W.t; }
      if (ph('receive')) { /* the ball goes where he goes; the first touch's leftover pace runs it on a little; he brings it to his feet at
           touch speed on the side it is on, turning it round to the front only as fast as TOUCHV allows, never dragged round him */
        const r = W._res || [0, 0]; W.ball.p[0] += (H.v[0] + r[0]) * DT; W.ball.p[2] += (H.v[1] + r[1]) * DT; W._res = [r[0] * RESD, r[1] * RESD];
        let ux = W.ball.p[0] - H.p[0], uz = W.ball.p[2] - H.p[1], ul = hyp(ux, uz);
        if (ul > 1e-6) { ux = ux / ul + hx * 0.35; uz = uz / ul + hz * 0.35; ul = hyp(ux, uz) || 1; ux /= ul; uz /= ul; } else { ux = hx; uz = hz; }
        const qx = H.p[0] + ux * HOLD(), qz = H.p[1] + uz * HOLD();
        const ex = qx - W.ball.p[0], ez = qz - W.ball.p[2], e = hyp(ex, ez), mv = Math.min(e * k, TOUCHV * DT), f = e > 1e-9 ? mv / e : 0;
        W.ball.p[0] += ex * f; W.ball.p[2] += ez * f; }
      else if (LY.F && LY.F.space) { /* he takes the ball in: it rolls to his feet at his own pace plus GATHER m/s, never in one jump from the edge of his reach */
        const ex = px - W.ball.p[0], ez = pz - W.ball.p[2], e = hyp(ex, ez), mv = Math.min(e * k, (sp + GATHER) * DT), f = e > 1e-9 ? mv / e : 0;
        W.ball.p[0] += ex * f; W.ball.p[2] += ez * f; }
      else { W.ball.p[0] += (px - W.ball.p[0]) * k; W.ball.p[2] += (pz - W.ball.p[2]) * k; }
      W.ball.p[1] = SIM.R;
      W.ball.v[0] = H.v[0] + (W._res && ph('receive') ? W._res[0] : 0); W.ball.v[1] = 0; W.ball.v[2] = H.v[1] + (W._res && ph('receive') ? W._res[1] : 0);
      W.ball.rest = sp < .2 && !(W._res && ph('receive') && hyp(W._res[0], W._res[1]) > .2);
      W.K._locked = false;
      return;
    }
    W._heldH = -1;
    const wind = (M.wind || [0, 0]);
    W.K._locked = false;
    for (let k = 0; k < BALL_SUB; k++) {
      const px = W.ball.p[0], pz = W.ball.p[2];
      W._bz0 = pz;
      SIM.step(W.ball, wind);
      if (LY.F && LY.F.clock) { if (W._ftc !== W.ft) W._ftx = W.ft || 0; W._ftx += SIM.DT; W.ft = W._ftc = cm(W._ftx); } /* clock: flight time counts real sub steps; cm() of each step ran it 1.2x */
      else W.ft = cm((W.ft || 0) + SIM.DT);
      W._travel = (W._travel || 0) + hyp(W.ball.p[0] - px, W.ball.p[2] - pz);
      if (W.ball.p[1] > (W._maxY || 0)) W._maxY = W.ball.p[1];
      if (!W.carry) {
        contest(W, M);
        if (W.end || W.held) return;
        stepKeeper(W, M, SIM.DT);
        if (W.end) return;
      }
      if (frameCheck(W)) return;
    }
  }

  /* v1 keeper: set on the angle, shuffle, then a dive impulse the body carries, with the same reach as fly() */
  function stepKeeper(W, M, dt) {
    const KEEP = SIM.KEEP, KP = M.KP || {}, KR = (KP.kreact || KEEP.react) * RX(), KD = KP.kspeed || KEEP.dive, KDR = KP.kdive || KEEP.diveReach;
    if (!W.KS) W.KS = { dive: 0, t0: 0, vx: 0, sv: 0, pvx: null, x0: W.K.p[0] };
    const Ks = W.KS, b = W.ball, K = W.K, bx = b.p[0], by = b.p[1], bz = b.p[2];
    const tt = b.v[2] > 1 ? (K.p[1] - bz) / b.v[2] : 9;
    const t = W.ft || 0;
    const shotLike = !W.held && b.v[2] > 1 && tt > 0 && tt < 3 && by < 4 && Math.abs(bx + b.v[0] * Math.max(0, tt)) < 9;
    if (!shotLike && !Ks.dive) { W.K._locked = false; return; }
    const axk = Ks.pvx == null ? 0 : (b.v[0] - Ks.pvx) / dt; Ks.pvx = b.v[0];
    W.K._locked = true;
    if (!Ks.dive) {
      let want;
      if (t > KR && tt < 3 && tt > 0) {
        want = bx + b.v[0] * tt + 0.5 * axk * tt * tt;
        const dx = want - K.p[0];
        if (tt < 0.7 && (dx > 1.0 || dx < -1.0)) {
          Ks.dive = dx > 0 ? 1 : -1; Ks.t0 = t;
          const KDp = KD * (1 + 0.15 * clamp((tt - 0.4) / 0.3, 0, 1));
          Ks.vx = clamp(dx / (tt > KEEP.push + 0.1 ? tt - KEEP.push : 0.1), -KDp, KDp);
          K.v[0] = Ks.vx; K.goal = [clamp(want, -3.3, 3.3), K.p[1]]; K.arrive = false; K.cap = Math.abs(Ks.vx);
        }
      } else want = Ks.x0;
      if (!Ks.dive) {
        const dx = clamp(want, -3.3, 3.3) - K.p[0], sv = Ks.sv || 0, stop = Math.sqrt(2 * KEEP.acc * Math.abs(dx));
        const tv = clamp(dx > 0 ? stop : -stop, -KEEP.set, KEEP.set), dv = clamp(tv - sv, -KEEP.acc * dt, KEEP.acc * dt);
        Ks.sv = sv + dv; K.p[0] += Ks.sv * dt; K.v[0] = Ks.sv;
      }
    } else if (t - Ks.t0 > KEEP.push) {
      K.p[0] += Ks.vx * dt; Ks.vx *= (t - Ks.t0 > KEEP.push + 0.45) ? 1 - 6 * dt : 1; K.v[0] = Ks.vx;
    } else K.p[0] += (Ks.sv || 0) * dt;
    const ex = bx - K.p[0], ez = bz - K.p[1];
    const reach = KEEP.reach * 1.00, diveReach = KDR * 1.04;
    const rr = Ks.dive ? reach + (diveReach - reach) * clamp((t - Ks.t0) / 0.25, 0, 1) : reach;
    if (ex * ex + ez * ez < rr * rr && by < KEEP.top) {
      W.end = 'saved'; W.held = false; W.event = { kind: 'saved', at: [bx, bz], dive: Ks.dive };
    }
  }

  function frameCheck(W) {
    if (W.end) return true;
    const b = W.ball, q = [b.p[0], b.p[2]], height = b.p[1];
    const inX = q[0] > -SIM.GOAL.w / 2 + SIM.R && q[0] < SIM.GOAL.w / 2 - SIM.R, inY = height < SIM.GOAL.h - SIM.R;
    const prevZ = W._bz0 != null ? W._bz0 : (W.prev && W.prev.ball ? W.prev.ball.z : q[1]);
    if (prevZ < 0 && q[1] >= 0) {
      W.end = inX && inY ? 'goal' : (height >= SIM.GOAL.h - SIM.R && inX ? 'over' : 'wide');
      W.held = false; W.event = { kind: W.end, at: q.slice() }; return true;
    }
    if (q[0] < -34 || q[0] > 34 || q[1] < -106) { W.end = q[1] < -105 || q[1] > -0.5 ? 'goalkick' : 'throw'; W.held = false; W.event = { kind: 'out', at: q.slice() }; return true; }
    return false;
  }

  function contest(W, M) {
    if (W.end || W.held) return;
    const b = W.ball, q = [b.p[0], b.p[2]], height = b.p[1], sp = Math.sqrt(b.v[0] * b.v[0] + b.v[1] * b.v[1] + b.v[2] * b.v[2]);
    const left = W.kickT != null ? (W.ft != null ? W.ft : Math.max(0, W.t - W.kickT)) : 9;
    if (left < 0.55 && ph('defend') && height0(b) < 1.6) {
      /* layer 'phys': a man standing in the lane blocks the pass or the shot at once, even before anyone else may touch it */
      let dm = 1e9; for (let i = 0; i < W.A.length; i++) { const m = W.A[i]; if (i === W.kicker || m.role === 'GK') continue; const e = hyp(b.p[0] - m.p[0], b.p[2] - m.p[1]); if (e < dm) dm = e; }
      if (defend(W, M, b, [b.p[0], b.p[2]], b.p[1], 0, left, dm, W._HS || 1, true)) return;
    }
    if (left < 0.55) return;
    if (W.kickFrom && hyp(q[0] - W.kickFrom[0], q[1] - W.kickFrom[1]) < 1.2 && left < 0.55) return;
    const HS = W._HS || 1, toFeet = !!W._toFeet, travelled = W._travel || 0, env = envOf(M);
    const from = W.kickFrom || q;
    const pshot = !!(W.event && W.event.strike && W.event.strike.target && W.event.strike.target[1] > 0);

    /* teammates: v1 first-touch quality on emergent arrival (2.1 m reach, the same as fly() with a body) */
    if (height > 2.4) return;
    const PD = ph('defend') && !pshot, PRc = ph('receive');
    if (PD) { /* a defender nearer the ball than any mate, with the ball in reach, plays it first */
      let dm = 1e9; for (let i = 0; i < W.A.length; i++) { const m = W.A[i]; if (i === W.kicker || m.role === 'GK') continue; const e = hyp(q[0] - m.p[0], q[1] - m.p[1]); if (e < dm) dm = e; }
      if (defend(W, M, b, q, height, sp, left, dm, HS)) return;
    }
    for (let i = 0; i < W.A.length; i++) {
      const m = W.A[i]; if (i === W.kicker && left < 0.55) continue; if (m.role === 'GK' && !(i === W.called && GKZ(q[1]))) continue;
      const ex = q[0] - m.p[0], ez = q[1] - m.p[1], e2 = ex * ex + ez * ez;
      const runner = i === W.called || i === W._chase;
      const scripted = !!W._aimType || (W._passLen || 0) < 15;
      /* layer 'phys' receive: he takes it with a foot (FOOT, a runner meeting it a little more), a thigh or chest (BODYR), not from 3 m */
      const reach = PRc ? (height < 0.5 ? (runner ? FOOT_RUN : FOOT) : height < 1.9 ? BODYR : 2.1) : (runner && scripted) ? 3.0 : 2.1;
      const gReach = (runner && scripted) ? 3.0 : 1.2;
      if (e2 > reach * reach) continue;

      if (!PRc && !W._toFeet && height < 1.1 && e2 > gReach * gReach) continue;
      /* a through is for the called runner, taken in the space, not cut out early by a mate */
      if (W._aimType === 'through' && i !== W.called) continue;
      if (i === W.called && W._land && (W._passLen || 0) > 8) {
        const ballToLand = hyp(q[0] - W._land[0], q[1] - W._land[1]);
        const aboutOut = q[0] < -30 || q[0] > 30 || q[1] < -104 || q[1] > -2;
        let stealClose = false;
        for (const d of W.D) if (hyp(d.p[0] - q[0], d.p[1] - q[1]) < 1.25) { stealClose = true; break; }
        if (W._deepThrough) {
          const aimZ = (W._aimLand && W._aimLand[1]) != null ? W._aimLand[1] : (W.kickFrom ? W.kickFrom[1] : q[1]);
          const behind = q[1] > aimZ + 11;
          if (!behind && !(ballToLand <= 3.2 && q[1] > aimZ + 10) && !aboutOut && !stealClose) continue;
        } else if (W._aimType === 'through') {
          const fromZ = W.kickFrom ? W.kickFrom[1] : q[1];
          const aimZ = (W._aimLand && W._aimLand[1]) != null ? W._aimLand[1] : (W._land ? W._land[1] : fromZ);
          const boxAim = aimZ > -18;
          const needZ = boxAim ? (W._land ? W._land[1] : aimZ) : (aimZ >= fromZ + 6.5 ? fromZ + 6.5 : fromZ + 3.2);
          if (boxAim) {
            if (ballToLand > 0.9 && !aboutOut && !stealClose) continue;
          } else {
            if (q[1] < fromZ + 3.2 && !aboutOut && !stealClose) continue;
            if (ballToLand > 3.2 && q[1] < needZ && !aboutOut && !stealClose) continue;
          }
        }
      }
      if (height > 1.9) {
        const ap = (m.P) || {};
        if (m.air == null) m.air = PH.aerial({ jump: ap.jump, read: ap.read, h: PH.hash(((W._HS || 1) + i * 977 + 3) >>> 0) });
        if (height > m.air.top) continue;
        /* a high ball he has jumped to: take it as a header, or lose the aerial duel */
        let dn = 9, dj = -1;
        for (let j = 0; j < W.D.length; j++) { const d = W.D[j], ee = hyp(d.p[0] - m.p[0], d.p[1] - m.p[1]); if (ee < dn) { dn = ee; dj = j; } }
        if (dj >= 0 && dn < 2.1) {
          const da = PH.aerial({ jump: (W.D[dj].P && W.D[dj].P.jump), read: (W.D[dj].P && W.D[dj].P.read), h: PH.hash(((W._HS || 1) + dj * 6151 + 9) >>> 0) });
          const off = (x, z) => hyp(x - q[0], z - q[1]);
          const pA = PH.duel({ top: m.air.top, mass: (m.P && m.P.mass) || 75, d: off(m.p[0], m.p[1]) }, { top: da.top, mass: (W.D[dj].P && W.D[dj].P.mass) || 75, d: off(W.D[dj].p[0], W.D[dj].p[1]) });
          if (PH.hash(((W._HS || 1) + i * 31 + dj * 131 + 77) >>> 0) >= pA) {
            W.end = 'lost'; W.held = false; W.h = -1; W.event = { kind: 'won', at: q.slice(), by: dj, how: 'head', duel: 1 }; return;
          }
        }
        takePass(W, M, i, q, sp, 0.8, hyp(m.v[0], m.v[1]));
        return;
      }
      let back = 0, face = 1, msp = hyp(m.v[0], m.v[1]);
      const bl = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]) || 1;
      const cb = (m.h[0] * b.v[0] + m.h[1] * b.v[2]) / bl; if (cb > back) back = cb;
      let dn = 9; for (const d of W.D) { const ee = hyp(d.p[0] - m.p[0], d.p[1] - m.p[1]); if (ee < dn) dn = ee; }
      if (i === W.called && dn >= 3) back *= 0.5;
      if (left > ((m.P && m.P.react) || 0.25) * RX() && dn >= 3) back *= 0.55;
      const SU = PH.surface({ height, speed: sp, face: -(m.h[0] * b.v[0] + m.h[1] * b.v[2]) / bl });
      const ft = (m.P && m.P.ft) || (M.AP && M.AP[i] && M.AP[i].ft) || 1;
      const rel = msp ? Math.sqrt((b.v[0] - m.v[0]) * (b.v[0] - m.v[0]) + (b.v[2] - m.v[1]) * (b.v[2] - m.v[1])) : sp;
      const tq0 = Math.round(SU.q * ft * (PH.touch({ speed: sp, height, back, pres: dn < 3 ? (3 - dn) / 3 : 0, wet: !!M.wet }) + (msp > 4 ? (msp - 4) * 0.04 : 0) + (W._dfl != null && (W.ft || W.t) - W._dfl < 0.7 ? 1 : 0) + (height < 0.5 ? 0.28 * clamp((rel - 9.5) / 6, 0, 1.6) + (dn < 5 ? 0.15 * (1 - dn / 5) : 0) : 0)) * 1000) / 1000;
      const tqG = (height < 0.5 ? tq0 * (toFeet && (W._maxY || 0) < 1.2 ? 0.50 : toFeet ? (travelled < 15 ? 0.75 : 0.90) : W._feetAt ? 0.90 : 1) : tq0) * (i === W.called && dn >= 3 ? 0.88 : 1);
      /* mid and long balls, especially under a man, are heavier first touches */
      let tq = tqG;
      if (!toFeet && (W._passLen || 0) >= 15) tq = tqG * (1.12 + ((W._passLen || 0) >= 30 ? 0.12 : 0) + (dn < 5 ? 0.16 * (1 - dn / 5) : 0) + (height > 0.8 ? 0.08 : 0));
      /* layer 'phys': a ball taken at full stretch is a worse touch; the scripted runner's clean touch guarantee is gone with the scripted reach */
      if (PRc) { const fr = Math.sqrt(e2) / reach; if (fr > 0.55) tq += PPX.STRETCHQ * (fr - 0.55) / 0.45; }
      if (tq > 1 && runner && scripted && !PRc && (sp < 8 || dn >= 3 || W._aimType === 'through')) tq = 1;
      if (tq > 1) {
        /* heavy first touch: the ball runs on, this kick is not a clean pass */
        const sl = 0.45 + 0.2 * clamp(tq - 1, 0, 1);
        b.v[0] *= sl; b.v[2] *= sl; b.v[1] = Math.abs(b.v[1]) * sl + 0.8; b.rest = false; b.roll = false;
        W.event = { kind: 'heavy', to: i, touch: tq, at: q.slice() }; W._heavy = true; W._dfl = W.ft || W.t; W._PP = null;
        const fl = lastFlight(W); if (fl && fl.t1 == null) { fl.t1 = cm(W.t); fl.to = [cm(q[0]), cm(q[1])]; }
        return;
      }
      takePass(W, M, i, q, sp, tq, msp);
      return;
    }
    /* defenders: v1 zone intercept / block / deflection, on top of emergent arrival */
    for (let j = 0; j < W.D.length; j++) {
      const d = W.D[j]; if (d.cd && (W.ft || W.t) < d.cd) continue;
      const ex = q[0] - d.p[0], ez = q[1] - d.p[1], e = hyp(ex, ez);
      const dr = (d.P && d.P.inter) || SIM.DEF.reach;
      if (PD) continue; /* layer 'phys': the defenders played the ball above, by reach, reaction and pace */
      if (pshot) {
        const block = (b.v[2] > 6 && q[1] < 0 && Math.abs(q[0] - b.v[0] * q[1] / (b.v[2] || 1)) < 7 && height < 1.3) ? SIM.DEF.block * ((W.ft || 0) < 0.6 ? 1 : 0) : 0;
        if (e < (dr + block) && height < SIM.DEF.head) { W.end = 'lost'; W.held = false; W.h = -1; W.event = { kind: 'won', at: q.slice(), by: j, how: 'block' }; return; }
        continue;
      }
      const defReach = (!W._aimType && (W._passLen || 0) >= 30) ? 3.0 : (!W._aimType && (W._passLen || 0) >= 15) ? 2.55 : 2.1;
      if (e > defReach) continue;
      if (height > 1.5 && W.A.some((m, i) => i !== W.kicker && hyp(q[0] - m.p[0], q[1] - m.p[1]) < 1.61)) continue;
      const k0 = 0.9 + 0.3 * clamp((((d.P && d.P.inter) || 0.78) - 0.66) / 0.24, 0, 1);
      const R = height < 0.5 ? k0 : height < 0.95 ? 0.7 * k0 : height < 1.5 ? 0.45 : height < 1.9 ? 0.32 : 0;
      const RS = height < 0.5 ? R + 0.35 : height < 0.95 ? R + 0.15 : R, RL = height < 0.3 && d.goal ? R + 0.8 : RS;
      if (!R || e > RL) continue;
      const zone = e <= 0.6 * R ? 0 : e <= R ? 1 : e <= RS ? 2 : 3;
      const hh = PH.hash((HS + j * 7919 + Math.round((W.ft || W.t) * 120) * 31) >>> 0);
      const h2 = PH.hash((HS + j * 104729 + Math.round((W.ft || W.t) * 120) * 17 + 5) >>> 0);
      let pc = [0.2, 0.5 * 0.25, 0.14 * 0.25, 0.3 * 0.25][zone] * (height < 0.5 ? 1 : height < 0.95 ? 0.75 : height < 1.5 ? 0.55 : 0.4) * clamp(1 - (sp - 12) / 22, 0.3, 1);
      let pm = [0, 0.1, 0.6, 0.45][zone];
      const settled = !d.goal || hyp(d.p[0] - d.goal[0], d.p[1] - d.goal[1]) < 1.8;
      const aim = d.goal && hyp(d.goal[0] - q[0], d.goal[1] - q[1]) < 1.5 && (W._aimType !== 'through' || settled);
      const ahead = b.v[0] * (d.p[0] - from[0]) + b.v[2] * (d.p[1] - from[1]) > 0;
      const blk = hyp(d.p[0] - from[0], d.p[1] - from[1]) < 2.5 && zone < 3 && ahead;
      const drivenThrough = W._aimType === 'through' && sp > 9;
      const late = !blk && ((W.ft || 0) < (d.P && d.P.react || 0.25) * RX() || (!aim && zone > 0 && sp > 9) || (drivenThrough && zone > 0 && !aim));
      if (late && zone > 0 && ((W._passLen || 0) < 15 || toFeet || W._aimType)) continue; if (late) pc *= (W._aimType || toFeet || (W._passLen || 0) < 15) ? 0.25 : 0.7; if (blk) pm = 0;
      d.cd = (W.ft || W.t) + 0.45;
      if (toFeet) pc *= 0.50;
      else if (!W._aimType) {
        if ((W._passLen || 0) >= 30) pc *= 1.8;
        else if ((W._passLen || 0) >= 15) pc *= 1.45;
      }
      if (toFeet && W.A.some((m, i) => i !== W.kicker && hyp(q[0] - m.p[0], q[1] - m.p[1]) < e)) continue;
      /* a called runner onto a dropping loft keeps first claim; a defender does not chest it away under him */
      if (!toFeet && height > 0.5 && height < 1.55 && W.called >= 0 && W.A[W.called]) {
        const cmn = W.A[W.called], cr = hyp(q[0] - cmn.p[0], q[1] - cmn.p[1]);
        const cLand = W._land ? hyp(W._land[0] - cmn.p[0], W._land[1] - cmn.p[1]) : cr;
        if (cr < 10 || cLand < 10) continue;
      }
      const how = zone === 3 ? 'slide' : zone === 2 ? 'stretch' : height > 1.5 ? 'head' : height > 0.95 ? 'chest' : height > 0.5 ? 'knee' : 'foot';
      if (hh < pc) { W.end = 'lost'; W.held = false; W.h = -1; W.event = { kind: 'won', at: q.slice(), by: j, how }; return; }
      if (hh < pc + pm * (1 - pc)) continue;
      const poor = sp > 17 && zone < 2 && h2 < 0.4, sl = poor || blk ? 0.1 + 0.12 * h2 : 0.15 + 0.3 * h2, ang = (h2 * 2 - 1) * (poor ? 2.8 : 2.2);
      const ca = Math.cos(ang), sa = Math.sin(ang), vx = b.v[0], vz = b.v[2];
      b.v[0] = (vx * ca - vz * sa) * sl; b.v[2] = (vx * sa + vz * ca) * sl; b.v[1] = Math.abs(b.v[1]) * sl + (height > 0.5 ? 0 : h2 * 1.5);
      b.rest = false; b.roll = false; W._dfl = W.ft || W.t; W._PP = null;
    }

    if (b.rest && (W.ft || W.t) - (W.kickT || 0) > 2.4) { W.end = 'stopped'; W.event = { kind: 'stopped', at: q.slice() }; }
  }

  /* layer 'phys' defend: a defender plays a ball that comes within his reach (foot, knee, chest, head by its height, longer for a good
     reader, shorter at full stretch), once he has had his reaction time since the strike; a ball that hits his body (BLOCK) counts at once.
     He controls it if it comes at him slower than his control pace (CTRL, by his reading, height and stretch, a little hashed variance),
     otherwise it comes off him: reflected off his body with energy lost and a hashed spin sideways, a loose ball for whoever is first.
     Only + - * / and sqrt, the hash for the variance, so the record replays exactly. */
  /* DLANE how far a defender goes to cut a pass he can reach; FOOT, FOOT_RUN, BODYR a receiver's reach; DREACH a defender's leg (by his reading),
     BLOCK his body; CTRL the pace he can still kill; REST, DLOSS, TWIST how a ball comes off him; POKE the share of his reach that is a sure
     touch; PSLOW a ball that slow he takes even at full stretch; DCD how soon he can play it again; HEADR his jump; STRETCHQ how much worse a
     receiver's touch is at full stretch */
  const PPX = { DLANE: 6.5, FOOT: 1.0, FOOT_RUN: 1.25, BODYR: 1.5, DREACH: 0.8, BLOCK: 0.45, CTRL: 11, REST: 0.5, DLOSS: 0.7, POKE: 0.7, PSLOW: 6, DCD: 0.35, TWIST: 0.8, HEADR: 1.0, STRETCHQ: 0.45, DREAD: 0.25 };
  const { DLANE, FOOT, FOOT_RUN, BODYR, DREACH, BLOCK, CTRL, REST, DLOSS, POKE, PSLOW, DCD, TWIST, HEADR, DREAD } = PPX;
  function height0(b) { return b.p[1]; }
  function defend(W, M, b, q, height, sp, left, dm, HS, early) {
    const now = W.ft || W.t;
    for (let j = 0; j < W.D.length; j++) {
      const d = W.D[j]; if (d.cd && now < d.cd) continue;
      const ex = q[0] - d.p[0], ez = q[1] - d.p[1], e = hyp(ex, ez); if (e >= dm) continue;
      const inter = (d.P && d.P.inter) || 0.78, k0 = 0.9 + 0.3 * clamp((inter - 0.66) / 0.24, 0, 1);
      const rd = height < 0.5 ? DREACH * k0 : height < 0.95 ? 0.8 * DREACH * k0 : height < 1.5 ? 0.6 : height < 2.4 ? HEADR : 0; /* up to 2.4 m he jumps to head it */
      if (!rd || e > rd) continue;
      const body = e < BLOCK && height < 1.6 && left >= 0.04 && (b.v[0] * ex + b.v[2] * ez) < 0, react = ((d.P && d.P.react) || 0.25) * RX();
      if (early && !body) continue;
      if (!body && left < react) continue;
      const rvx = b.v[0] - d.v[0], rvz = b.v[2] - d.v[1], rel = Math.sqrt(rvx * rvx + rvz * rvz + b.v[1] * b.v[1]);
      const hh = PH.hash((HS + j * 7919 + Math.round(now * 120) * 31) >>> 0), h2 = PH.hash((HS + j * 104729 + Math.round(now * 120) * 17 + 5) >>> 0);
      const hk = height < 0.5 ? 1 : height < 0.95 ? 0.8 : height < 1.5 ? 0.65 : 0.5, fr = e / rd;
      /* at full stretch he gets a toe to it only sometimes: sure at POKE of his reach, never at the very end of it (hashed, so it replays) */
      const rvx0 = b.v[0] - d.v[0], rvz0 = b.v[2] - d.v[1], rel0 = Math.sqrt(rvx0 * rvx0 + rvz0 * rvz0 + b.v[1] * b.v[1]);
      if (!body && fr > POKE) { const h3 = PH.hash((HS + j * 15485863 + Math.round(now * 120) * 13 + 11) >>> 0); if (h3 > (1 - fr) / (1 - POKE) * clamp((25 - rel0) / 15, 0.2, 1)) continue; } /* and less often the faster it comes */
      const C = CTRL * (inter / 0.78) * hk * (1.15 - 0.45 * fr) * (0.8 + 0.4 * hh);
      d.cd = now + tTune(DCD);
      const how = fr > 0.75 ? 'stretch' : height > 1.5 ? 'head' : height > 0.95 ? 'chest' : height > 0.5 ? 'knee' : body ? 'block' : 'foot';
      if (rel < C && (fr < POKE || body || rel < PSLOW)) { W.end = 'lost'; W.held = false; W.h = -1; W.event = { kind: 'won', at: q.slice(), by: j, how, phys: 1 }; return true; }
      /* off him: reflect the part coming at his body, lose energy, a hashed sideways spin */
      const nx = e > 1e-6 ? ex / e : 0, nz = e > 1e-6 ? ez / e : 1, vn = b.v[0] * nx + b.v[2] * nz;
      let vx = b.v[0], vz = b.v[2]; if (vn < 0) { vx -= (1 + REST) * vn * nx; vz -= (1 + REST) * vn * nz; }
      const hs = Math.sqrt(vx * vx + vz * vz), tw = (h2 - 0.5) * TWIST * hs; vx = (vx + -nz * tw) * DLOSS; vz = (vz + nx * tw) * DLOSS;
      b.v[0] = vx; b.v[2] = vz; b.v[1] = Math.abs(b.v[1]) * 0.4 + (height < 0.5 ? h2 * 1.6 : 0);
      b.rest = false; b.roll = false; W._dfl = now; W._PP = null; W._defl = (W._defl || 0) + 1;
      W.log.push({ t: cm(W.t), kind: 'deflect', j, at: [cm(q[0]), cm(q[1])], how, e: cm(e), rel: cm(rel), left: cm(left), early: !!early, body: !!body, hgt: cm(height) });
      return true;
    }
    return false;
  }

  function lastFlight(W) { for (let k = W.log.length - 1; k >= 0; k--) if (W.log[k].kind === 'flight') return W.log[k]; return null; }

  function takePass(W, M, i, q, sp, tq, msp) {
    const a = W.A[i];
    const PR = ph('receive'), av0 = a.v.slice();
    a.v = [0, 0]; a.sp = 0;
    W.held = true; W.h = i; W.carry = null;
    const kind = W._heavy ? 'loose' : 'pass';
    W.event = { kind, to: i, at: q.slice(), touch: tq };
    const fl = lastFlight(W);
    if (fl) { fl.t1 = cm(W.t); fl.recv = i; fl.to = [cm(q[0]), cm(q[1])]; fl.hs = fl.hs || (W.event && W.event.surf); }
    const keep = clamp(sp * 0.45, 0, 5);
    if (PR) { /* he keeps his own run (a touch takes the pace off the ball, not off the man), up to RUNON; the ball keeps a little of its pace
                 relative to him, more on a poor touch, and he settles it from there at touch speed (stepBall), no pull from the edge of his reach */
      const ms = hyp(av0[0], av0[1]), kk = ms > RUNON ? RUNON / ms : 1; a.v = [av0[0] * kk, av0[1] * kk];
      const ux = W.ball.v[0] / (sp || 1), uz = W.ball.v[2] / (sp || 1), res = clamp(sp * (0.05 + 0.08 * clamp(tq || 0, 0, 1)), 0, 2.2);
      W._res = sp > 0.4 ? [ux * res, uz * res] : [0, 0];
      const rs = hyp(a.v[0], a.v[1]); a._stop = rs > 0.6 ? [a.p[0] + a.v[0] * rs / (2 * STOPA), a.p[1] + a.v[1] * rs / (2 * STOPA)] : null;
    } else if (sp > 0.4) { const ux = W.ball.v[0] / (sp || 1), uz = W.ball.v[2] / (sp || 1); a.v[0] = a.v[0] * 0.4 + ux * keep; a.v[1] = a.v[1] * 0.4 + uz * keep; }
    const run = hyp(a.v[0], a.v[1]);
    W.log.push({ t: cm(W.t), kind: 'hold', i, at: [cm(q[0]), cm(q[1])], v: [cm(a.v[0]), cm(a.v[1])], touch: cm(tq || 0), run: cm(Math.max(run, msp || 0)) });
    W.ball.v[0] = a.v[0] + (PR && W._res ? W._res[0] : 0); W.ball.v[1] = 0; W.ball.v[2] = a.v[1] + (PR && W._res ? W._res[1] : 0); W.ball.rest = run < 0.3 && !PR;
    W.grace = W.t + 2.8; W.KS = null; W.K._locked = false;
  }

  function control(W, M) {
    if (W.end) return;
    if (W.held) {
      if (W.t >= W.grace && W.h >= 0) {
        const H = W.A[W.h].p;
        for (const d of W.D) if (hyp(d.p[0] - H[0], d.p[1] - H[1]) < 1.15) { W.end = 'closed'; W.event = { kind: 'closed' }; return; }
      }
      return;
    }
    if (frameCheck(W)) return;
  }

  function tick(W, M, opt) {
    if (W.end) return W;
    if (!(opt && opt.keepPrev)) snapshotInto(W);
    if (!W.held) refreshPredict(W, M);
    pickChaser(W);
    plan(W, M);
    stepBodies(W, M);
    stepBall(W, M);
    control(W, M);
    if (LY.F && LY.F.clock) { if (W._tc !== W.t) W._tx = W.t; W._tx += DT; W.t = W._tc = cm(W._tx); } /* clock: the game clock is the tick count times DT; rounding each 1/60 step to 0.02 ran it 1.2x physics */
    else W.t = cm(W.t + DT);
    record(W);
    return W;
  }

  function ticks(W, M, n) { for (let i = 0; i < n; i++) { tick(W, M); if (W.end) break; } return W; }

  function advance(W, M, seconds) { return ticks(W, M, Math.max(0, Math.round(seconds / DT))); }

  /* v1 fly() passer and finishing error, so a strike is not perfectly true */
  function applyStrikeError(S, W, M, from, typ) {
    if (!S) return S;
    const pp = (M.AP && M.AP[W.h]) || null;
    if (!pp) return S;
    const shot = !!(S.target && S.target[1] > -0.5);
    const hk = (Math.round(S.yaw * 1e6) * 2654435761 + Math.round(S.v * 1000) * 40503 + Math.round(from[0] * 100) * 69069) >>> 0;
    const hu = PH.hash(hk), hw = PH.hash((hk + 7) >>> 0);
    let dn = 9; for (const d of W.D) { const e = hyp(d.p[0] - from[0], d.p[1] - from[1]); if (e < dn) dn = e; }
    const pf = dn < 4 ? 1 + 3 * (4 - (dn < 1 ? 1 : dn)) / 3 : 1;
    const dist0 = Math.sqrt((S.target[0] - from[0]) * (S.target[0] - from[0]) + from[1] * from[1]);
    const shoterr = !!(LY.F && LY.F.shoterr);
    let er = !shot ? (pp.perr || 0) : shoterr ? (0.42 + (dist0 > 20 ? 0.60 : dist0 > 16.5 ? 0.28 : dist0 > 12 ? 0.14 : 0)) * (pp.serr || 0.03) * (1 + dist0 / 22) : 0.7 * (pp.serr || 0.03) * (1 + dist0 / 20);
    if (shot && shoterr) er *= dist0 <= 16.5 ? 4.0 : 1.35;
    const pfS = shot && shoterr && dn < 4.5 ? 1 + 1.6 * (4.5 - (dn < 1 ? 1 : dn)) / 3.5 : pf;
    const y0 = S.yaw, e0 = S.el;
    S.yaw += er * (shot ? pfS : pf) * (2 * hu - 1);
    if (shot) {
      S.el += er * pfS * (2 * PH.hash((hk + 13) >>> 0) - 1);
      if (shoterr && dist0 <= 16.5) {
        /* close shots stay placeable; from the edge of the box the cap is wider so more go off the post */
        const capY = dist0 <= 12 ? 0.26 : 0.32, capE = dist0 <= 12 ? 0.16 : 0.22;
        S.yaw = y0 + Math.max(-capY, Math.min(capY, S.yaw - y0));
        S.el = e0 + Math.max(-capE, Math.min(capE, S.el - e0));
      }
      if (shoterr && dist0 > 16.5) S.v *= 0.88; else if (shoterr) S.v *= 0.88;
      S.v *= 1 + (pp.perr || 0) * pf * (2 * PH.hash((hk + 11) >>> 0) - 1) * 4;
    } else {
      /* mid and long, and a lofted ball, leave the foot less true, so they are not always on a teammate's foot */
      const plen = S.target ? Math.sqrt((S.target[0] - from[0]) * (S.target[0] - from[0]) + (S.target[1] - from[1]) * (S.target[1] - from[1])) : 0;
      const loft = (S.el || 0) > 0.12;
      const boxAim = S.target && Math.abs(S.target[0]) < 14 && S.target[1] > -18;
      if ((plen >= 15 || loft) && !typ && !(boxAim && plen < 30)) {
        const k = (plen >= 30 ? 3.3 : 1.80) * (loft ? 1.25 : 1);
        S.yaw += (pp.perr || 0.03) * k * 1.45 * pf * (2 * PH.hash((hk + 19) >>> 0) - 1);
        if (plen < 30) S.v *= 0.94;
        if (loft) S.el += (pp.perr || 0.03) * k * 0.9 * (2 * PH.hash((hk + 23) >>> 0) - 1);
      }
    }
    return S;
  }

  /* a pass or shot is an initial velocity from KickSim.strike / launch */
  /* the pull is stored as aim {dx,dz,curve,type}, the same shape Go sends. v1 play turns that into pts before strike; do the same here or clean() has no points and the ball never leaves the foot */
  function lineOf(W, line) {
    const from = W.A[W.h].p, AL = SIM.aimOf(line && line.aim);
    if (AL) return SIM.clean({ pts: [[from[0], from[1]], [from[0] + AL.dx, from[1] + AL.dz]], ms: line.ms || 600, aim: AL });
    return SIM.clean(line);
  }
  function kick(W, M, line) {
    if (!W.held || W.h < 0) return null;
    const from = W.A[W.h].p, L = lineOf(W, line);
    const AL = SIM.aimOf(line && line.aim) || L.aim, pts = L.pts && L.pts.length ? L.pts[L.pts.length - 1] : null;
    const chord = pts ? hyp(pts[0] - from[0], pts[1] - from[1]) : 99;
    /* same rule as v1 play: a short line (or an aimed carry) is a dribble, not a strike */
    if (pts && (AL && AL.type === 'carry' ? chord <= 14 : chord <= 6.5) && pts[1] <= -0.5) {
      W.carry = [pts[0], pts[1]]; W.held = true; W.event = { kind: 'carry' }; W._beat = {}; W.carryT = W.t;
      W.log.push({ t: W.t, kind: 'carry', i: W.h, from: from.slice(), to: [cm(pts[0]), cm(pts[1])] });
      dribbleTouch(W, M); return { kind: 'carry' };
    }
    const feet = feetOf(W, from, L);
    /* layer 'phys': the ball is struck in front of him, HOLD along the line of the ball (where his foot meets it), not from the middle of his
       body; on the line itself, so the aim is the same, and the ball, already at his feet, does not jump back into him at the strike */
    let sf = from;
    if (ph('receive') && pts) { const ux = pts[0] - from[0], uz = pts[1] - from[1], ul = hyp(ux, uz); if (ul > 1) sf = [from[0] + ux / ul * HOLD(), from[1] + uz / ul * HOLD()]; }
    const S = SIM.strike([sf[0], sf[1]], L, M.wind || [0, 0], !!M.wet, feet.short);
    if (S) applyStrikeError(S, W, M, sf, AL && AL.type);
    if (!S) {
      if (pts && chord <= 14 && pts[1] <= -0.5) {
        W.carry = [pts[0], pts[1]]; W.held = true; W.event = { kind: 'carry' }; W._beat = {}; W.carryT = W.t;
        W.log.push({ t: W.t, kind: 'carry', i: W.h, from: from.slice(), to: [cm(pts[0]), cm(pts[1])] });
        dribbleTouch(W, M); return { kind: 'carry' };
      }
      return null;
    }
    /* a pass or shot is the strike's initial velocity, then the same KickSim step as every other ball */
    W.ball = SIM.launch([sf[0], sf[1]], S.yaw, S.el, S.v, S.side, S.top, !!M.wet);
    W.held = false; W.carry = null; W.kickT = W.t; W.kicker = W.h; W.kickFrom = sf.slice();
    if (LY.F && LY.F.clock) W._PP = null; /* clock: a new strike starts a new prediction; the old one (from the last loose ball, stamped on the old flight clock) misled the receiver and the defenders for up to a second */
    W.ft = 0; W._HS = hashStrike(S, from); W._travel = 0; W._maxY = SIM.R; W._heavy = false; W._dfl = null;
    W.KS = { dive: 0, t0: 0, vx: 0, sv: 0, pvx: null, x0: W.K.p[0] }; W.K._locked = false;
    const land = (L.pts && L.pts.length) ? L.pts[L.pts.length - 1] : (S.target || null);
    W._toFeet = !!feet.short; W._passLen = feet.passLen; W._feetAt = !!feet.at;
    W._land = land ? [land[0], land[1]] : null;
    W._aimType = (AL && AL.type) || (L.aim && L.aim.type) || null;
    W._aimLand = land ? [land[0], land[1]] : null;
    W._deepThrough = false; W._lockLand = false;
    let pastAim = null, pastAimT = 0;
    if (W._aimType === 'through' || W._aimType === 'lofted' || ((W._passLen || 0) > 12 && !W._toFeet)) {
      const PP = predict(W.ball, M.wind || [0, 0], W._aimType === 'through' ? 5 : 2.4);
      const aimZ = land ? land[1] : from[1];
      let ext = null, behind = null;
      for (const q of PP) {
        if (q[1] > 1.8) continue;
        if (q[0] < -32 || q[0] > 32 || q[2] < -102 || q[2] > -3) break;
        if ((q[4] || 0) < 5) { if (!ext) ext = [q[0], q[2]]; break; }
        ext = [q[0], q[2]];
        if (land && q[2] > land[1] && hyp(q[0] - land[0], q[2] - land[1]) < 6) { pastAim = [q[0], q[2]]; pastAimT = q[3]; }
        if (W._aimType === 'through' && q[2] > aimZ + 11) behind = [q[0], q[2]];
      }
      if (behind && Math.abs(behind[0]) < 31) { W._land = behind; W._deepThrough = true; }
      else if (W._aimType === 'lofted' && ext) W._land = ext;
      else if (pastAim && !(land && land[1] > -18)) W._land = pastAim;
      else if (land) W._land = [land[0], land[1]];
      else if (ext) W._land = ext;
    }
    W.called = feet.called;
    if (W.called < 0 && land) {
      let bi = -1, bd = 16;
      W.A.forEach((a, i) => { if (i === W.h || a.role === 'GK') return; const e = hyp(a.p[0] - land[0], a.p[1] - land[1]); if (e < bd) { bd = e; bi = i; } });
      W.called = bi;
    }
    if (!W._deepThrough && W._aimType === 'through') {
      const aim = W._aimLand, fromZ = (W.kickFrom && W.kickFrom[1]) || -50;
      if (aim && aim[1] >= fromZ + 3.2) {
        W._land = [aim[0], aim[1]];
        let bi = -1, bd = 1e9;
        W.A.forEach((a, i) => {
          if (i === W.h || a.role === 'GK') return;
          const e = hyp(a.p[0] - aim[0], a.p[1] - aim[1]);
          if (e < bd) { bd = e; bi = i; }
        });
        if (bi >= 0) W.called = bi;
        if (W.called >= 0) {
          const boxAim = aim[1] > -18 && Math.abs(aim[0]) < 16;
          const PP = predict(W.ball, M.wind || [0, 0], 5); PP.t0 = W.t;
          const hit = interceptOf(W.A[W.called], PP, envOf(M), 0.9, 6, W.t);
          const ok = hit && Math.abs(hit[0]) < 32 && hit[1] < -3 && hit[1] > -104;
          if (boxAim && ok && Math.abs(hit[0]) < 12 && hit[1] > -18) W._land = [hit[0], hit[1]];
          else if (!boxAim && ok && hit[1] >= fromZ + 3.2 && hyp(hit[0] - aim[0], hit[1] - aim[1]) > 4) W._land = [hit[0], hit[1]];
        }
      }
    }
    W.event = { kind: 'flight', from: from.slice(), strike: S };
    W.log.push({ t: W.t, kind: 'flight', i: W.h, from: from.slice(), aim: land ? [cm(land[0]), cm(land[1])] : null });
    return S;
  }

  function dribbleTouch(W, M) {
    if (!W.carry || W.h < 0) return;
    const H = W.A[W.h], to = W.carry, dx = to[0] - H.p[0], dz = to[1] - H.p[1], d = hyp(dx, dz) || 1;
    if (d < 0.7) { W.held = true; W.carry = null; W.event = { kind: 'carry', done: true };
      H.v = [0, 0]; H.sp = 0;
      const ev = W.log.filter(e => e.kind === 'carry' && e.i === W.h); if (ev.length) ev[ev.length - 1].t1 = cm(W.t);
      W.log.push({ t: cm(W.t), kind: 'hold', i: W.h, at: [cm(H.p[0]), cm(H.p[1])] }); W.grace = W.t + 2.8; return; }
    const step = Math.min(2.4, d);
    const ux = dx / d, uz = dz / d, v = 6 + Math.min(4, step);
    W.ball.p = [H.p[0] + ux * 0.5, SIM.R, H.p[1] + uz * 0.5];
    W.ball.v = [ux * v, 0, uz * v]; W.ball.w = [0, 0, 0]; W.ball.rest = false; W.ball.roll = true;
    W.held = false; W.kickT = W.t;
  }

  function maybeRetouch(W, M) {
    if (!W.carry || W.held || W.h < 0) return;
    const H = W.A[W.h], q = ballXZ(W), d = hyp(H.p[0] - q[0], H.p[1] - q[1]), sp = hyp(W.ball.v[0], W.ball.v[2]);
    const to = W.carry, left = hyp(to[0] - H.p[0], to[1] - H.p[1]);
    if (left < 0.8) { W.held = true; W.carry = null; W.ball.v = [0, 0, 0]; W.ball.rest = true; W.grace = W.t + 2.8;
      H.v = [0, 0]; H.sp = 0;
      const ev = W.log.filter(e => e.kind === 'carry' && e.i === W.h); if (ev.length && ev[ev.length - 1].t1 == null) ev[ev.length - 1].t1 = cm(W.t);
      W.log.push({ t: cm(W.t), kind: 'hold', i: W.h, at: [cm(H.p[0]), cm(H.p[1])] }); return; }
    if (d < REACH && sp < 10) dribbleTouch(W, M);
    /* a defender who reaches him has one go; a man beaten stays beaten for this carry */
    if ((W.t - (W.carryT || W.t)) < 0.7) return;
    if (!W._beat) W._beat = {};
    if (!W._come) W._come = {};
    const tight = ((M.AP && M.AP[W.h] && M.AP[W.h].tight) || 1);
    for (let j = 0; j < W.D.length; j++) {
      if (W._beat[j]) continue;
      const def = W.D[j], tk = (def.P && def.P.tackle) || (M.DP && M.DP[j] && M.DP[j].tackle) || 0.75;
      const e = hyp(def.p[0] - H.p[0], def.p[1] - H.p[1]);
      if (e > 3.2) { W._come[j] = true; continue; }
      if (e >= tk + 0.15) continue;
      if (left < 2.0) continue; /* he is finishing the carry, the pass is on */
      /* only a man who has come to the carrier, not one who was already on him */
      if (!W._come[j]) { W._beat[j] = true; continue; }
      const rx = def.p[0] - H.p[0], rz = def.p[1] - H.p[1], cx = to[0] - (W.kickFrom ? W.kickFrom[0] : H.p[0]), cz = to[1] - (W.kickFrom ? W.kickFrom[1] : H.p[1]);
      const sf = PH.shield({ cos: (rx * cx + rz * cz) / ((hyp(rx, rz) * hyp(cx, cz)) || 1), ma: (M.AP && M.AP[W.h] && M.AP[W.h].mass) || 75, md: (def.P && def.P.mass) || 75 });
      const pr = clamp((0.4 + (tk - 0.9) * 0.8 + 0.15 + (0.944 - tight) * 0.4) * sf, 0.12, 0.7);
      const u = PH.hash((((M.seed || 1) * 131 + j * 7919 + Math.round(((W.carryT || 0) + W.t) * 10) * 17) >>> 0));
      if (u < pr) { W.end = 'tackled'; W.event = { kind: 'tackled' }; return; }
      W._beat[j] = true;
    }
  }

  function tickWrap(W, M, opt) {
    tick(W, M, opt);
    if (W.carry) maybeRetouch(W, M);
    if (API.probe) API.probe(W, M); /* a measuring hook for Node tools; it reads, never writes */
    return W;
  }

  function moments() { return typeof module !== 'undefined' ? require('./moments.js') : root.KickMoments; }
  let hooked = false;
  function record(W) {
    if (!W.hist) W.hist = [];
    const last = W.hist[W.hist.length - 1];
    if (last && W.t - last.T < 0.05) return;
    W.hist.push(stateOf(W));
  }
  function stateAtHist(W, T) {
    const H = W.hist;
    if (!H || !H.length) return stateOf(W);
    if (T == null || T >= H[H.length - 1].T) return H[H.length - 1];
    if (T <= H[0].T) return H[0];
    let lo = 0, hi = H.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (H[mid].T < T) lo = mid + 1; else hi = mid; }
    const b = H[lo], a = H[Math.max(0, lo - 1)];
    if (!a || b.T === a.T) return b;
    const u = clamp((T - a.T) / (b.T - a.T), 0, 1);
    const mix = (p, q) => [cm(p[0] + (q[0] - p[0]) * u), cm(p[1] + (q[1] - p[1]) * u)];
    return {
      T: cm(a.T + (b.T - a.T) * u),
      A: a.A.map((p, i) => mix(p, b.A[i])),
      D: a.D.map((p, i) => mix(p, b.D[i])),
      Av: a.Av.map((p, i) => mix(p, b.Av[i])),
      Dv: a.Dv.map((p, i) => mix(p, b.Dv[i])),
      Dh: b.Dh,
      K: mix(a.K, b.K),
      ball: mix(a.ball, b.ball),
      h: u < 0.5 ? a.h : b.h
    };
  }
  function hookState() {
    if (hooked) return; hooked = true;
    const G = moments(), orig = G.stateAt, origVel = G.velAt, origPos = G.posAt;
    G.stateAt = function (M, T, ev) { if (ev && ev._W && ev._W.M === M) return stateAtHist(ev._W, T); return orig.apply(this, arguments); };
    G.velAt = function (M, ev, i, T) { if (ev && ev._W && ev._W.M === M) { const S = stateAtHist(ev._W, T); return (S.Av && S.Av[i]) || [0, 0]; } return origVel.apply(this, arguments); };
    G.posAt = function (M, ev, i, T) { if (ev && ev._W && ev._W.M === M) { const S = stateAtHist(ev._W, T); return S.A[i]; } return origPos.apply(this, arguments); };
  }
  function withState(W, fn) {
    const G = moments();
    const orig = G.stateAt;
    G.stateAt = function (M, T, ev) {
      if (M === W.M) return stateOf(W);
      return orig(M, T, ev);
    };
    try { return fn(G); } finally { G.stateAt = orig; }
  }


  function momentAt(M, W) {
    const M2 = Object.assign({}, M);
    M2.A = M.A.map((a, i) => {
      const A = W.A[i], r0 = a.run, live = r0 && r0.type && r0.type !== 'hold' && (r0.dur || 0) > 0 && W.t <= (r0.d0 || 0) + r0.dur + 0.35;
      return Object.assign({}, a, { x: A.p[0], z: A.p[1], run: live ? r0 : { type: 'hold', d0: 0, dur: 0, vx: 0, vz: 0 } });
    });
    M2.D = M.D.map((d, j) => Object.assign({}, d, { x: W.D[j].p[0], z: W.D[j].p[1] }));
    M2.carrier = W.h >= 0 ? W.h : M.carrier;
    return M2;
  }
  function optionsNow(M, W) { return moments().options(momentAt(M, W), 0); }

  /* one touch, shared by the record (play) and the live game, so both score and end a move the same way.
     start: the world as the first touch sees it. before: closed down or out of time while he waited.
     begin: the options at the strike, then the strike. settled: the ball is at someone's feet (or the carry is done, or it ran out).
     finish: what happened, scored against the best option at the strike, pushed on W.dec; returns the end if the move is over */
  function start(M) { hookState(); const W = boot(M); W.grace = 2.8; plan(W, M); return W; }
  function before(W, M, t0) {
    if (W.end === 'closed') { W.dec.push({ t: t0, w: cm(W.t - t0), chosen: null, dec: 0, exe: 0, out: 'closed', from: ballXZ(W).map(cm) }); return 'closed'; }
    if (W.t > (M.limit || 80)) { W.dec.push({ t: t0, w: cm(W.t - t0), chosen: null, dec: 0, exe: 0, out: 'time' }); W.end = W.end || 'time'; return 'time'; }
    return null;
  }
  function begin(W, M, line, t0) {
    const from = W.held && W.h >= 0 ? W.A[W.h].p.slice() : ballXZ(W), tKick = W.t;
    let E = null; try { E = optionsNow(M, W); } catch (e) { E = null; }
    const S = kick(W, M, line);
    W._pend = { line, from, tKick, E, t0: t0 == null ? tKick : t0, carry: !!(W.carry || (S && S.kind === 'carry')), struck: !!S, path: null };
    return W._pend;
  }
  /* the watchdog: a touch is over when the ball is at someone's feet, or the carry is done, or after FLIGHT (CARRY) seconds of game time
     whatever happened; finish() then reads a ball nobody has as stopped and the move ends. The live game and the record share it */
  const FLIGHT = 8, CARRY = 6;
  /* layer 'space': a received ball is settled once it is at his feet (within GATHERED of the hold point) or GATHER_T after he took it,
     so the clock never stops with the ball still at the edge of his reach. Off: settled the moment he has it, as before */
  const GATHER = 20, GATHERED = 0.6, GATHER_T = 0.25;
  /* layer 'phys' receive: RUNON the most run he keeps through a touch, STOPA how hard he brakes after it, TOUCHV the speed he moves the ball
     to his feet at, RESD the per tick decay of the touch's leftover pace; settled once the ball is in and he is under SETTLE m/s, or SETTLE_T */
  const RUNON = 6, STOPA = 7, TOUCHV = 3.5, RESD = 0.86, SETTLE = 3, SETTLE_T = 0.45;
  function gathered(W) { if (!(LY.F && LY.F.space) || W.h < 0) return true; const H = W.A[W.h], px = H.p[0] + H.h[0] * HOLD(), pz = H.p[1] + H.h[1] * HOLD();
    return hyp(W.ball.p[0] - px, W.ball.p[2] - pz) < GATHERED || W.t - (W._heldH === W.h && W._heldAt != null ? W._heldAt : W.t) >= tTune(GATHER_T); }
  function calm(W) { if (!ph('receive') || W.h < 0 || !W.held) return true; const H = W.A[W.h], px = H.p[0] + H.h[0] * HOLD(), pz = H.p[1] + H.h[1] * HOLD(), T = W.t - (W._heldH === W.h && W._heldAt != null ? W._heldAt : W.t);
    return (hyp(W.ball.p[0] - px, W.ball.p[2] - pz) < GATHERED && hyp(H.v[0], H.v[1]) < SETTLE) || T >= tTune(SETTLE_T); }
  function settled(W) { const P = W._pend; if (!P || W.end) return true; return P.carry ? !W.carry || W.t - P.tKick >= CARRY : (W.held && gathered(W) && calm(W)) || W.t - P.tKick >= FLIGHT; }
  function finish(W, M) {
    const P = W._pend; if (!P) return { end: W.end || null }; W._pend = null;
    const { line, from, tKick, E, t0 } = P, hyp2 = hyp, dur = cm(W.t - tKick); let chosen = null, out, end = null;
    if (P.carry) { chosen = 'carry'; out = W.end === 'tackled' ? 'tackled' : 'carry'; if (W.end === 'tackled') end = 'tackled'; }
    else {
      if (W.end === 'goal' || W.end === 'saved' || W.end === 'wide' || W.end === 'over') { chosen = 'shot'; out = W.end; end = W.end; }
      else if (W.end === 'lost' || (W.event && W.event.kind === 'won')) { out = 'lost'; end = 'lost'; }
      else if (W.end === 'stopped') { out = W._heavy ? 'heavy' : 'stopped'; end = 'lost'; }
      else if (W.end === 'goalkick' || W.end === 'throw') { out = W.end; end = W.end; }
      else if (W.held) {
        if (W._heavy || (W.event && W.event.kind === 'loose')) { out = 'loose'; chosen = W.h != null ? 'p' + W.h : 'pass'; }
        else { out = 'pass'; chosen = W.h != null ? 'p' + W.h : 'pass'; }
      }
      else { out = W._heavy ? 'heavy' : 'stopped'; end = 'lost'; }
    }
    const list = (E && E.list) || [];
    if (E && out === 'pass' && W.h >= 0 && E.S && E.B && moments().offside(E.S, W.h, E.B)) { out = 'offside'; end = 'offside'; const fl = lastFlight(W); if (fl) { fl.recv = null; fl.offside = true; } }
    if (chosen && chosen !== 'carry' && chosen !== 'shot' && !list.some(q => q.id === chosen)) {
      const a = line.aim, ep = a ? [from[0] + (+a.dx || 0), from[1] + (+a.dz || 0)] : (line.pts && line.pts.length ? line.pts[line.pts.length - 1] : from);
      let bd = 12, pick = null; for (const q of list) if (q.kind === 'pass' && q.target) { const e = hyp2(q.target[0] - ep[0], q.target[1] - ep[1]); if (e < bd) { bd = e; pick = q.id; } }
      chosen = pick || chosen;
    }
    const best0 = E && E.best ? E.best.value : 0, opt = list.find(q => q.id === chosen);
    const dsc = chosen && opt ? Math.round(100 * Math.pow(clamp(opt.value / Math.max(best0, 1e-6), 0, 1), 1.1)) : 0;
    const exe = out === 'pass' ? 80 : out === 'goal' ? 75 : out === 'saved' ? 45 : out === 'carry' ? 80 : out === 'tackled' ? 20 : 40;
    W.dec.push({ t: t0, w: cm(tKick - t0), from: from.map(cm), chosen, out, dec: dsc, exe, dur, path: P.path, highBall: (W._maxY || 0) > 1.6, strike: W.event && W.event.strike, recv: out === 'pass' || out === 'loose' ? W.h : null,
      opts: list.map(q => ({ id: q.id, kind: q.kind, label: q.label, value: q.value, p: q.p, target: q.target, offside: !!q.offside, to: q.to })), best: E && E.best ? E.best.id : null, best0,
      label: opt && opt.label ? opt.label : chosen === 'shot' ? 'a shot' : out === 'pass' ? 'a pass' : (out || '') });
    /* a ball played back to our keeper is a reset: he gathers it and the move starts again from him (a new possession), it does not run on */
    if (!end && out === 'pass' && W.h >= 0 && W.A[W.h].role === 'GK') end = 'keeper';
    if (W.t > (M.limit || 80) && !end) end = 'time';
    W.out = out; if (end && !W.end) W.end = end; /* the live game reads the end off W */
    return { out, end };
  }
  function play(M, lines, o = {}) {
    hookState();
    const W = start(M);
    const cap = o && o.maxDec != null ? o.maxDec : (M.daily ? 16 : M.eleven ? 16 : 8);
    const dec = W.dec;
    let end = null;
    for (let k = 0; k < cap && !end && lines && lines[k]; k++) {
      const line = lines[k];
      const w = clamp(+(line.t || 0), 0, 8);
      const t0 = W.t;
      /* wait, but never past the close window after grace */
      const nWait = Math.round(w / DT);
      for (let i = 0; i < nWait; i++) { tickWrap(W, M); if (W.end) break; }
      const pre = before(W, M, t0); if (pre) { end = pre; break; }
      const P = begin(W, M, line, t0);
      if (P.carry) { while (!settled(W, M)) tickWrap(W, M); }
      else { const path = o.path ? [] : null; P.path = path; while (!settled(W, M)) { tickWrap(W, M); if (path) path.push([W.ball.p[0], W.ball.p[1], W.ball.p[2]]); } }
      const d = finish(W, M); if (d.end) end = d.end;
      if (W.t > (M.limit || 80) && !end) end = 'time';
    }
    const sc = dec.filter(d => d.out !== 'closed' && d.out !== 'time'), n = sc.length;
    return { dec, end: end || (dec.length >= cap ? 'time' : 'open'), T: W.t, h: W.h, ev: W.log, decision: n ? Math.round(sc.reduce((a, d) => a + d.dec, 0) / n) : 0, execution: n ? Math.round(sc.reduce((a, d) => a + d.exe, 0) / n) : 0, W };
  }

  const API = { BUX2, PHX, MKX, on, DT, FLIGHT, CARRY, TIER, boot, start, before, begin, settled, finish, tick: tickWrap, ticks, advance, kick, plan, view, stateOf, play, optionsNow, momentAt, capOf, REACH, CATCH };
  root.KickMove = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
