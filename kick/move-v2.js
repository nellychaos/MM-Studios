// Scout Kick movement v2: one body and one ball, stepped forward at a fixed 60 Hz tick, never replayed from t = 0 each frame.
// Tactics only write a target and a speed tier. The integrator (KickPhys.step) applies top speed, accel, braking and turn rate.
// A re-plan only swaps the target, so a body cannot teleport. The ball is KickSim (gravity, bounce, roll). A pass or shot is an
// initial velocity. A player takes the ball when it is within reach and slow enough. A dribble is a small touch ahead, not glued.
// Off by default (?move=v2 or the layers panel, or KICK_MOVE=v2). Deterministic: only + - * / and sqrt, same as the rest of the stack.
(function (root) {
  const PH = typeof module !== 'undefined' ? require('./physics.js') : root.KickPhys;
  const SIM = typeof module !== 'undefined' ? require('./sim.js') : root.KickSim;
  const LY = typeof module !== 'undefined' ? require('./layers.js') : (root.KickLayers || { F: {} });
  const DT = 1 / 60, BALL_SUB = 2, REACH = 0.95, CATCH = 8.5, HOLD = 0.45;
  const TIER = { jog: 4.2, run: 6.4, sprint: 0 };
  const hyp = (x, z) => Math.sqrt(x * x + z * z), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const cm = v => Math.round(v * 100) / 100;
  const envOf = M => (M && M.wet ? PH.SURF.wet : PH.SURF.dry);

  function on() { return !!(LY.F && LY.F.move); }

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
    const h = M.carrier, H = A[h], bx = H.p[0], bz = H.p[1] + HOLD;
    const ball = SIM.launch([bx, bz], 0, 0, 0, 0, 0, !!M.wet); ball.v = [0, 0, 0]; ball.w = [0, 0, 0]; ball.rest = true;
    const K = PH.agent(0, 0, (M.KP && (M.KP.prof || M.KP)) || PH.AVG, { h: [0, -1] });
    if (M.K) { K.p = [M.K.x || 0, M.K.z || 0]; } else { K.p = [0, -2]; }
    const log = [{ t: 0, kind: 'hold', i: h, at: [cm(H.p[0]), cm(H.p[1])] }];
    const W = { t: 0, M, A, D, K, ball, h, held: true, end: null, dec: [], log, acc: 0, prev: null, event: null, carry: null, grace: 2.8 };
    log._W = W; W.state = () => stateOf(W);
    snapshotInto(W); return W;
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
    const mix = (s, A) => s ? { x: lerp(s.x, A.p[0], uu), z: lerp(s.z, A.p[1], uu), vx: lerp(s.vx, A.v[0], uu), vz: lerp(s.vz, A.v[1], uu), hx: A.h[0], hz: A.h[1] } : snapBody(A);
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

  function setTgt(A, xy, tier, look, arrive) {
    if (!xy) { A.goal = null; return; }
    PH.setGoal(A, [xy[0], xy[1]], { speed: capOf(A, tier), look: look || null, arrive: arrive !== false });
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
    const line = Math.max(M.lineZ || -30, Math.min(-6, B[1] + gap));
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
    W.A.forEach((a, i) => {
      if (i === h && W.held) {
        if (W.carry) setTgt(a, W.carry, 'run', look, true);
        else { a.goal = null; a.look = [B[0], B[1] + 8]; }
        return;
      }
      const role = a.role, sd = sideOf(M, i), p = a.p;
      const fx = M.A[i] ? M.A[i].x : p[0];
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

  function planDef(W, M, B, look, line, eleven) {
    const sh = clamp(B[0] * (M.shiftK || .25), -12, 12);
    let pj = -1, best = 1e9;
    W.D.forEach((d, j) => { if (d.recover) return; const e = hyp(d.p[0] - B[0], d.p[1] - B[1]); if (e < best) { best = e; pj = j; } });
    if (eleven && B[1] < -98.2 && W.held && W.h >= 0 && M.A[W.h] && M.A[W.h].role === 'GK') pj = -1;
    const want = W.D.map((d, j) => {
      const ox = d.ox != null ? d.ox : (M.D[j] && M.D[j].ox) || d.p[0], oz = d.oz != null ? d.oz : (M.D[j] && M.D[j].oz) || 0;
      let tx = ox + sh, tz = line + oz, tier = 'jog';
      if (d.row === 0) {
        let near = null, nd = 9;
        W.A.forEach(a => { if (a.role === 'GK') return; const e = Math.abs(a.p[0] - tx); if (e < nd && a.p[1] > tz - 14) { nd = e; near = a; } });
        if (near) tx += (near.p[0] - tx) * .45;
        if (Math.abs(B[0]) > 8 && ox * B[0] < 0) tx -= ox * .22;
      }
      if (j === pj) {
        const gl = hyp(B[0], B[1]) || 1, off = 1.0;
        tx = B[0] - B[0] / gl * off; tz = B[1] - B[1] / gl * off; tier = 'run';
      }
      return { tx, tz, tier, row: d.row, press: j === pj };
    });
    /* gap fill: pull or push the back row, still only as targets */
    const bi = want.map((w, j) => w.row === 0 && !W.D[j].recover && !w.press ? j : -1).filter(j => j >= 0).sort((ia, ib) => want[ia].tx - want[ib].tx);
    for (let k = 1; k < bi.length; k++) {
      const ia = bi[k - 1], ib = bi[k], g = want[ib].tx - want[ia].tx;
      if (g > 11) { const pull = Math.min((g - 11) * .48, 3.0); want[ia].tx += pull / 2; want[ib].tx -= pull / 2; }
      else if (g < 7.2) { const push = Math.min((7.2 - g) * .35, 1.6); want[ia].tx -= push / 2; want[ib].tx += push / 2; }
    }
    W.D.forEach((d, j) => setTgt(d, place(want[j].tx, want[j].tz), want[j].tier, look, true));
  }

  function planKeeper(W, M, B) {
    const tx = clamp(B[0] * .2, -3.2, 3.2), tz = Math.min(-1.2, Math.max(-6, B[1] > -30 ? -1.5 : -4));
    setTgt(W.K, [tx, tz], 'jog', B, true);
  }

  function pickChaser(W) {
    if (W.held) { W._chase = -1; return; }
    const q = ballXZ(W), sp = hyp(W.ball.v[0], W.ball.v[2]);
    const ahead = [q[0] + W.ball.v[0] * 0.6, q[1] + W.ball.v[2] * 0.6];
    let bi = -1, bt = 1e9;
    W.A.forEach((a, i) => {
      if (a.role === 'GK') return;
      if (W.h >= 0 && i === W.h && W.event && W.event.kind === 'flight') return; /* the passer does not chase his own ball first */
      const d = hyp(a.p[0] - ahead[0], a.p[1] - ahead[1]);
      const t = d / Math.max(3, (a.P && a.P.vmax) || 8);
      if (t < bt) { bt = t; bi = i; } });
    W._chase = bi;
  }

  function stepBodies(W, M) {
    const env = envOf(M);
    for (const a of W.A) PH.step(a, DT, env);
    for (const d of W.D) PH.step(d, DT, env);
    PH.step(W.K, DT, env);
    /* facing: velocity when moving, the ball when still (the integrator already turns; this only finishes the last bit) */
    const B = ballXZ(W);
    const face = (A) => {
      const sp = hyp(A.v[0], A.v[1]);
      let tx, tz;
      if (sp > 1.2) { tx = A.v[0] / sp; tz = A.v[1] / sp; }
      else { const lx = B[0] - A.p[0], lz = B[1] - A.p[1], ll = hyp(lx, lz); if (ll < .2) return; tx = lx / ll; tz = lz / ll; }
      const hx = A.h[0], hz = A.h[1], cr = hx * tz - hz * tx, dot = hx * tx + hz * tz;
      const w = 10 - 6 * clamp(sp / ((A.P && A.P.vmax) || 8.4), 0, 1), st = w * DT;
      const c = 1 - st * st / 2, sn = st - st * st * st / 6;
      if (dot >= c) { const n = hyp(tx, tz) || 1; A.h = [tx / n, tz / n]; }
      else { const sg = cr < 0 ? -1 : 1, px = -hz * sg, pz = hx * sg, nx = hx * c + px * sn, nz = hz * c + pz * sn, n = hyp(nx, nz) || 1; A.h = [nx / n, nz / n]; }
    };
    W.A.forEach(face); W.D.forEach(face); face(W.K);
  }

  function stepBall(W, M) {
    if (W.held && W.h >= 0 && !W.carry) {
      /* in control, at rest: the ball sits just ahead of the man, but it is not welded while he is moving a touch */
      const H = W.A[W.h], hx = H.h[0], hz = H.h[1], sp = hyp(H.v[0], H.v[1]);
      const px = H.p[0] + hx * HOLD, pz = H.p[1] + hz * HOLD;
      W.ball.p[0] = px; W.ball.p[1] = SIM.R; W.ball.p[2] = pz;
      W.ball.v[0] = H.v[0]; W.ball.v[1] = 0; W.ball.v[2] = H.v[1];
      W.ball.rest = sp < .2;
      return;
    }
    const wind = (M.wind || [0, 0]);
    for (let k = 0; k < BALL_SUB; k++) SIM.step(W.ball, wind);
  }

  function control(W, M) {
    if (W.end) return;
    const b = W.ball, q = [b.p[0], b.p[2]], sp = hyp(b.v[0], b.v[2]), height = b.p[1];
    const inX = q[0] > -SIM.GOAL.w / 2 + SIM.R && q[0] < SIM.GOAL.w / 2 - SIM.R, inY = height < SIM.GOAL.h - SIM.R;
    if (W.prev && W.prev.ball && W.prev.ball.z < 0 && q[1] >= 0) {
      W.end = inX && inY ? 'goal' : (height >= SIM.GOAL.h - SIM.R && inX ? 'over' : 'wide');
      W.held = false; W.event = { kind: W.end, at: q.slice() }; return;
    }
    if (q[0] < -34 || q[0] > 34 || q[1] < -106) { W.end = q[1] < -105 || q[1] > -0.5 ? 'goalkick' : 'throw'; W.held = false; W.event = { kind: 'out', at: q.slice() }; return; }
    /* keeper save: in reach of the keeper and coming at goal */
    if (q[1] > -8 && b.v[2] > 2) {
      const dx = q[0] - W.K.p[0], dz = q[1] - W.K.p[1], rr = 1.1 + (height > 1.2 ? 0.4 : 0);
      if (dx * dx + dz * dz < rr * rr && height < 2.6) { W.end = 'saved'; W.held = false; W.event = { kind: 'saved', at: q.slice() }; return; }
    }
    if (W.held) {
      /* pressed: after the grace, a defender within 1.15 m closes the holder down */
      if (W.t >= W.grace && W.h >= 0) {
        const H = W.A[W.h].p;
        for (const d of W.D) if (hyp(d.p[0] - H[0], d.p[1] - H[1]) < 1.15) { W.end = 'closed'; W.event = { kind: 'closed' }; return; }
      }
      return;
    }
    if (height > 1.7) return;
    const left = W.kickT != null ? W.t - W.kickT : 9;
    if (left < 0.28) return;
    if (W.kickFrom && hyp(q[0] - W.kickFrom[0], q[1] - W.kickFrom[1]) < 1.2 && left < 0.7) return;
    const slow = sp <= CATCH || (height < 0.4 && sp <= CATCH + 3);
    if (!slow && sp > 16) return;
    let best = null, bd = REACH + (slow ? 0.25 : 0);
    const consider = (who, i, side) => {
      if (side === 'A' && i === W.kicker && left < 0.55) return;
      const p = who.p, d = hyp(p[0] - q[0], p[1] - q[1]);
      if (d < bd) { bd = d; best = { who, i, side }; }
    };
    W.A.forEach((a, i) => consider(a, i, 'A'));
    W.D.forEach((d, i) => consider(d, i, 'D'));
    if (!best) {
      if (b.rest && W.t - (W.kickT || 0) > 2.4) { W.end = 'stopped'; W.event = { kind: 'stopped', at: q.slice() }; }
      return;
    }
    /* a defender only takes a ball that has really arrived (slow and close). A hard ball is the runner's to meet */
    if (best.side === 'D') {
      if (sp > 6.2 || height > 1.15 || bd > 0.8) return;
      W.end = 'lost'; W.held = false; W.h = -1; W.event = { kind: 'lost', at: q.slice(), by: best.i }; return;
    }
    /* teammate takes it */
    W.held = true; W.h = best.i; W.carry = null; W.event = { kind: 'pass', to: best.i, at: q.slice() };
    W.log.push({ t: cm(W.t), kind: 'hold', i: best.i, at: [cm(q[0]), cm(q[1])] });
    const a = best.who;
    /* keep a little of the arrival speed, do not plant him */
    const keep = clamp(sp * 0.45, 0, 5);
    if (sp > .4) { const ux = b.v[0] / sp, uz = b.v[2] / sp; a.v[0] = a.v[0] * .4 + ux * keep; a.v[1] = a.v[1] * .4 + uz * keep; }
    W.ball.v[0] = a.v[0]; W.ball.v[1] = 0; W.ball.v[2] = a.v[1]; W.ball.rest = hyp(a.v[0], a.v[1]) < .3;
    W.grace = W.t + 2.8;
  }

  function tick(W, M) {
    if (W.end) return W;
    snapshotInto(W);
    pickChaser(W);
    plan(W, M);
    stepBodies(W, M);
    stepBall(W, M);
    control(W, M);
    W.t = cm(W.t + DT);
    return W;
  }

  function ticks(W, M, n) { for (let i = 0; i < n; i++) { tick(W, M); if (W.end) break; } return W; }

  function advance(W, M, seconds) { return ticks(W, M, Math.max(0, Math.round(seconds / DT))); }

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
    const feet = false;
    const S = SIM.strike([from[0], from[1]], L, M.wind || [0, 0], !!M.wet, feet);
    if (!S) {
      /* a short carry: mark a dribble target instead of a strike */
      const pts = L.pts && L.pts.length ? L.pts[L.pts.length - 1] : null;
      if (pts && hyp(pts[0] - from[0], pts[1] - from[1]) <= 14) {
        W.carry = [pts[0], pts[1]]; W.held = true; W.event = { kind: 'carry' };
        dribbleTouch(W, M); return { kind: 'carry' };
      }
      return null;
    }
    /* a pass or shot is the strike's initial velocity, then the same KickSim step as every other ball */
    W.ball = SIM.launch([from[0], from[1]], S.yaw, S.el, S.v, S.side, S.top, !!M.wet);
    W.held = false; W.carry = null; W.kickT = W.t; W.kicker = W.h; W.kickFrom = from.slice(); W.event = { kind: 'flight', from: from.slice(), strike: S };
    W.log.push({ t: W.t, kind: 'flight', i: W.h, from: from.slice() });
    return S;
  }

  function dribbleTouch(W, M) {
    if (!W.carry || W.h < 0) return;
    const H = W.A[W.h], to = W.carry, dx = to[0] - H.p[0], dz = to[1] - H.p[1], d = hyp(dx, dz) || 1;
    if (d < 0.7) { W.held = true; W.carry = null; W.event = { kind: 'carry', done: true }; return; }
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
    if (left < 0.8) { W.held = true; W.carry = null; W.ball.v = [0, 0, 0]; W.ball.rest = true; return; }
    if (d < REACH && sp < 10) dribbleTouch(W, M);
    /* a defender nicks the dribble */
    for (const def of W.D) if (hyp(def.p[0] - q[0], def.p[1] - q[1]) < 0.85) { W.end = 'tackled'; W.event = { kind: 'tackled' }; }
  }

  function tickWrap(W, M) {
    tick(W, M);
    if (W.carry) maybeRetouch(W, M);
    return W;
  }

  function moments() { return typeof module !== 'undefined' ? require('./moments.js') : root.KickMoments; }
  let hooked = false;
  function hookState() {
    if (hooked) return; hooked = true;
    const G = moments(), orig = G.stateAt;
    G.stateAt = function (M, T, ev) { if (ev && ev._W && ev._W.M === M) return stateOf(ev._W); return orig.apply(this, arguments); };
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
    M2.A = M.A.map((a, i) => Object.assign({}, a, { x: W.A[i].p[0], z: W.A[i].p[1], run: { type: 'hold', d0: 0, dur: 0, vx: 0, vz: 0 } }));
    M2.D = M.D.map((d, j) => Object.assign({}, d, { x: W.D[j].p[0], z: W.D[j].p[1] }));
    M2.carrier = W.h >= 0 ? W.h : M.carrier;
    return M2;
  }
  function optionsNow(M, W) { return moments().options(momentAt(M, W), 0); }

  function play(M, lines, o = {}) {
    hookState();
    const W = boot(M);
    const cap = o && o.maxDec != null ? o.maxDec : (M.daily ? 16 : M.eleven ? 16 : 8);
    const dec = [], hyp2 = hyp;
    let end = null;
    W.grace = 2.8;
    plan(W, M);
    for (let k = 0; k < cap && !end && lines && lines[k]; k++) {
      const line = lines[k];
      const w = clamp(+(line.t || 0), 0, 8);
      const t0 = W.t;
      /* wait, but never past the close window after grace */
      const nWait = Math.round(w / DT);
      for (let i = 0; i < nWait; i++) { tickWrap(W, M); if (W.end) break; }
      if (W.end === 'closed') { dec.push({ t: t0, w: cm(W.t - t0), chosen: null, dec: 0, exe: 0, out: 'closed', from: ballXZ(W).map(cm) }); end = 'closed'; break; }
      if (W.t > (M.limit || 80)) { dec.push({ t: t0, w: cm(W.t - t0), chosen: null, dec: 0, exe: 0, out: 'time' }); end = 'time'; break; }
      const from = W.held && W.h >= 0 ? W.A[W.h].p.slice() : ballXZ(W);
      let chosen = null, out, path = null, dur = 0;
      const tKick = W.t;
      const S = kick(W, M, line);
      if (W.carry || (S && S.kind === 'carry')) {
        chosen = 'carry';
        const tC = W.t;
        while (!W.end && W.carry && W.t - tC < 6) tickWrap(W, M);
        out = W.end === 'tackled' ? 'tackled' : 'carry';
        if (W.end === 'tackled') end = 'tackled';
        dur = cm(W.t - tKick);
      } else {
        const tC = W.t;
        if (o.path) path = [];
        while (!W.end && !W.held && W.t - tC < 8) {
          tickWrap(W, M);
          if (path) path.push([W.ball.p[0], W.ball.p[1], W.ball.p[2]]);
        }
        dur = cm(W.t - tKick);
        if (W.end === 'goal' || W.end === 'saved' || W.end === 'wide' || W.end === 'over') { chosen = 'shot'; out = W.end; end = W.end; }
        else if (W.end === 'lost' || W.end === 'stopped') { out = W.end; end = W.end === 'lost' ? 'lost' : 'lost'; }
        else if (W.end === 'goalkick' || W.end === 'throw') { out = W.end; end = W.end; }
        else if (W.held) { out = 'pass'; chosen = W.h != null ? 'p' + W.h : 'pass'; }
        else { out = 'stopped'; end = 'lost'; }
      }
      dec.push({ t: t0, w: cm(tKick - t0), from: from.map(cm), chosen, out, dec: 0, exe: out === 'pass' ? 80 : out === 'goal' ? 75 : 40, dur, path, label: chosen === 'shot' ? 'a shot' : out === 'pass' ? 'a pass' : (out || '') });
      if (W.t > (M.limit || 80) && !end) end = 'time';
    }
    W.dec = dec;
    return { dec, end: end || (dec.length >= cap ? 'time' : 'open'), T: W.t, h: W.h, ev: W.log, decision: 0, execution: 0, W };
  }

  const API = { on, DT, TIER, boot, tick: tickWrap, ticks, advance, kick, plan, view, stateOf, play, optionsNow, momentAt, capOf, REACH, CATCH };
  root.KickMove = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
