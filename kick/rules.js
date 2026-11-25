// Scout Kick rules: a moment is played as a chain of decisions. Each line carries t, how long the player waited before striking
// (the play is live, so waiting changes everything). The sim plays the strike; the evaluator judges it like a coach: a decision
// score (the value of what he chose against the best on offer, and against what was on before he waited) and an execution score
// (weight and accuracy of the pass, placement of the shot). The chain runs until a shot, a turnover or the time limit.
// The daily is one seeded possession from the date, the same for everyone. Plain JS. Browser: window.KickRules.
(function (root) {
  const N = typeof module !== 'undefined';
  const SIM = N ? require('./sim.js') : root.KickSim, PH = N ? require('./physics.js') : root.KickPhys, G = N ? require('./moments.js') : root.KickMoments, LY = (N ? require('./layers.js') : (root.KickLayers || { F: {} })).F, { hyp, clamp, cm } = G;
  const LAUNCH = Date.UTC(2026, 10, 2), MAXDEC = 4, ELEVEN_DEC = 40, DAILY_DEC = 16, DAILY_LIMIT = 80;
  /* free moments stay at 4 touches; a daily moment runs as a possession that can reach a shot (10 touch safety cap, 40 s clock); Free eleven has no touch cap */
  const WORD = { goal: 'Goal', saved: 'Saved', wide: 'Wide', over: 'Over the bar', won: 'Cut out', heavy: 'Too heavy', out: 'Out of play', stopped: 'Stopped short',
    offside: 'Offside', closed: 'Closed down', throw: 'Throw to them', goalkick: 'Goal kick', keeper: 'Back to the keeper', loose: 'Loose ball, ours', lost: 'Loose ball, theirs', tackled: 'Tackled', time: 'Time is up', none: 'No pass', pass: 'Taken in stride', carry: 'Carried on' };
  const r1 = v => Math.round(v * 10) / 10;
  /* a man who gets to him jockeys before he can tackle: no touch is closed down inside its first GRACE seconds */
  const GRACE = 2.8; /* enough time after Play on to read and aim before a presser ends the touch */
  function closedAt(M, ev, h, T0, T1) { for (let k = Math.round(GRACE * 10); ; k++) { const s = Math.round((T0 + k / 10) * 1000) / 1000; if (s > T1 + 1e-9) return null;
      const S = G.stateAt(M, s, ev), b = S.A[h]; for (const d of S.D) if (hyp(d[0] - b[0], d[1] - b[1]) < .95) return s; } }
  const trim = E => E.list.map(o => ({ id: o.id, kind: o.kind, label: o.label, value: o.value, p: o.p, target: o.target, offside: !!o.offside, to: o.to }));
  function world(M, S, ts, ev, h, o = {}) { const held = new Set(ev.filter(e => e.i != null).map(e => e.i));
    return { mates: S.A.map((p, j) => { if (held.has(j)) return [p[0], p[1], 0, 0]; const q = G.runAt(M, ev, j, ts + 2); return [p[0], p[1], cm(q[0] - p[0]), cm(q[1] - p[1])]; }),
      defs: S.D.map(d => [cm(d[0]), cm(d[1])]), dv: S.Dv, dh: S.Dh, dp: M.DP, ap: M.AP, kp: M.KP, wet: !!M.wet, keeper: { x: S.K[0], z: S.K[1] }, wind: M.wind, passer: h, chase: !!o.pro, mateAt: (j, t) => held.has(j) ? S.A[j] : G.runAt(M, ev, j, ts + t) }; }
  /* M3: holding the aim for a beat (hold seconds before the release ts) lets the mates read it. If the read is clear and the ball goes in behind
     the man it is meant for, he is called on: his run is timed to hit the offside line as the ball is played. Pushes 'call' events; returns the read */
  function calls(M, ev, h, ts, AL, hold) { if (!AL || AL.type === 'carry' || !(hold >= .3) || AL.dz < 4) return null; const t0 = cm(Math.max(0, ts - hold)), S0 = G.stateAt(M, t0, ev), B0 = S0.A[h], rd = G.readAim(M, S0, B0, AL, h);
    if (rd.i < 0 || rd.conf < .5) return rd; const i = rd.i, P = (M.AP && M.AP[i]) || G.PH.AVG, from = S0.A[i].map(cm), Q = [cm(B0[0] + AL.dx), cm(B0[1] + AL.dz)]; if (Q[1] < from[1] + 2 || Q[1] > -1) return rd;
    const V = cm((P.vmax || 8.4) * .92), rc = cm(P.react || .25), mk = Lz => { const gz = Math.min(Lz - .6, Q[1]), dz = gz - from[1], sg = Math.sign(Q[0] - from[0]) || (from[0] > 0 ? -1 : 1), lat = Math.sqrt(Math.max(0, 25 - dz * dz)), gx = clamp(from[0] + (Math.abs(dz) < 5 ? sg * lat : (Q[0] - from[0]) * clamp(dz / Math.max(1, Q[1] - from[1]), 0, 1)), -32, 32); /* a run up of at least 5 m, bending along the line when he starts on it */ return { t: t0, kind: 'call', c: i, role: 'run', tr: cm(ts), rc, V, from, g: [cm(gx), cm(gz)], q: Q }; };
    let c = mk(G.lineOf(G.stateAt(M, ts, ev))); ev.push(c); for (let k = 0; k < 2; k++) { const St = G.stateAt(M, ts, ev), Lz = G.lineOf(St); if (St.A[i][1] <= Lz - .3) break; ev.pop(); c = mk(Lz - (k + 1) * .4); ev.push(c); }
    /* the others adjust: the nearest other forward drags his marker away from the runner's lane (a decoy, staying onside), and a midfielder offers the carrier a support angle */
    const Lz = G.lineOf(G.stateAt(M, ts, ev)); let dj = -1, dd = 25, sj = -1, sd = 20; S0.A.forEach((p, j) => { if (j === h || j === i || M.A[j].role === 'GK') return; const e = hyp(p[0] - from[0], p[1] - from[1]), f = hyp(p[0] - B0[0], p[1] - B0[1]);
      if (p[1] > B0[1] + 4 && e < dd) { dd = e; dj = j; } else if (p[1] <= B0[1] + 3 && f < sd && f > 3) { sd = f; sj = j; } });
    const go = (j, q, role, k) => { const Pj = (M.AP && M.AP[j]) || G.PH.AVG, f0 = S0.A[j].map(cm), qq = q.map(cm); ev.push({ t: t0, kind: 'call', c: j, role, tr: t0, rc: cm(Pj.react || .25), V: cm((Pj.vmax || 8.4) * k), from: f0, g: qq, q: qq }); };
    if (dj >= 0) { const p = S0.A[dj], sg = Math.sign(p[0] - from[0]) || 1, q = [clamp(p[0] + sg * 6, -32, 32), Math.min(Lz - .8, p[1] + 3)];
      if (!M.eleven || hyp(q[0] - B0[0], q[1] - B0[1]) >= 10) { go(dj, q, 'decoy', .85); rd.decoy = dj; } }
    /* Free eleven keeps shape: do not pull a mid to the carrier's feet (offerPlan already has at most one show into a pocket) */
    if (sj >= 0 && !M.eleven) { const sg = Math.sign(B0[0]) || 1; go(sj, [clamp(B0[0] - sg * 9, -32, 32), B0[1] - 4], 'support', .6); rd.support = sj; }
    rd.call = i; return rd; }
  /* the live aim preview the game rebuilds while he holds the aim: copies the committed events (holds cloned so the steer never leaks),
     bends his receive coast toward the pull and lets mates read the hold. game.js calls exactly this; tests run it headless */
  /* the live aim preview, shared by game.js and the headless tools: when it starts after the pull, how often it is rebuilt, and how.
     From the first frame of the pull (so the call starts where he is, no jump back), every 0.1 s; layer preview rebuilds every 0.08 s */
  const LIVE = { start: 0, get every() { return LY.preview ? .08 : .1; },
    /* mem (one per pull): calm reads the aim with a 1.5 m hold so a trembling finger cannot flip which mate reads it (a flip read as a jump) */
    build(M, ev, h, T, A, aim0, mem) { if (A && mem) { const k = mem.A; if (k && k.type === A.type && hyp(k.dx - A.dx, k.dz - A.dz) < 1.5) A = k; else mem.A = A; }
      return aimPreview(M, ev, h, T, A, aim0); },
  };
  function aimPreview(M, ev, h, T, A, aim0) { const pv = ev.map(e => (e.kind === 'hold' && e.v ? Object.assign({}, e) : e)); if (A) { G.steerHold(pv, h, [A.dx, A.dz], aim0); calls(M, pv, h, T + .3, SIM.aimOf(A), T + .3 - aim0); } return pv; }
  const weight = (pace, high) => (high ? (pace <= 18 ? 1 : .5) : 1 - clamp((Math.abs(pace - 8) - 3) / 7, 0, 1));
  // play a moment from a log of lines; returns every decision and how the move ended ('open' when it waits for the next line)
  /* how the carry starts against his run: the turn (0 straight on, 1 a full about turn, scaled by his speed) and whether it goes to his weak side */
  function carryHow(M, ev, h, ts, B, Ep) { const P0 = G.stateAt(M, Math.max(0, ts - .1), ev).A[h], vx = (B[0] - P0[0]) / .1, vz = (B[1] - P0[1]) / .1, v = hyp(vx, vz), ex = Ep[0] - B[0], ez = Ep[1] - B[1], e = hyp(ex, ez) || 1;
    const fx = v > .5 ? vx / v : 0, fz = v > .5 ? vz / v : 1, c = (fx * ex + fz * ez) / e, side = fx * ez - fz * ex, foot = (M.AP && M.AP[h] && M.AP[h].foot) || 'R';
    return { side, turn: cm((1 - c) / 2 * Math.min(1, .35 + v / 6)), weak: (1 - c) > .3 && (foot === 'R' ? side < 0 : side > 0) } /* side < 0: to his left (facing +z with y up, left is +x) */; }
  /* the striker's functional skeleton as he sets to strike (M3b layer 1): his run into the ball, where the ball sits against his body */
  const OPT = { noFirst: false, bal: null, head: false }; // tests: every strike treated as set, to pair first time against controlled
  function skelFor(M, ev, h, ts, B, L) { const P0 = G.stateAt(M, Math.max(0, ts - .1), ev).A[h], vx = (B[0] - P0[0]) / .1, vz = (B[1] - P0[1]) / .1, vl = hyp(vx, vz) || 1, ux = vl > .5 ? vx / vl : 0, uz = vl > .5 ? vz / vl : 1, off = (PH.hash((Math.round(B[0] * 100) * 73856093 ^ Math.round(B[1] * 100) * 19349663 ^ h * 83492791) >>> 0) - .5) * .7 /* where the ball sits against his body as he sets to strike */, Ag = PH.agent(B[0] - ux * .35 + uz * off, B[1] - uz * .35 - ux * off, null, { v: [vx, vz] }), pt = L.pts[L.pts.length - 1]; const sk = PH.skel(Ag, B, (M.AP && M.AP[h] && M.AP[h].foot) || 'R', [pt[0] - B[0], pt[1] - B[1]]); /* first time (M3b layer 4): struck within .3 s of the ball arriving, off the flight that brought it; the approach angle is between where it came from and where it goes */
    let ho = null; for (const e of ev) if (e.kind === 'hold' && e.i === h && e.t <= ts + 1e-6) ho = e;
    /* first time: within .3 s of arrival, or still coasting hard onto a just-arrived ball; a planted man after the take-on is set */
    const coastSp = LY.shoterr && ho && ho.v ? hyp(ho.v[0], ho.v[1]) * Math.max(0, 1 - (ts - ho.t) / 1.1) : 0;
    let fi = null; if (ho && !OPT.noFirst && (ts - ho.t < .3 || (coastSp > 3.0 && ts - ho.t < .55))) for (const e of ev) if (e.kind === 'flight' && e.recv === h && Math.abs(e.t1 - ho.t) < .05) fi = e;
    const ft = fi ? (() => { const ix = fi.to[0] - fi.from[0], iz = fi.to[1] - fi.from[1], il = hyp(ix, iz) || 1, ax = pt[0] - B[0], az = pt[1] - B[1], al = hyp(ax, az) || 1; return { ang: cm(Math.acos(Math.max(-1, Math.min(1, -(ix * ax + iz * az) / (il * al))))), vin: cm(Math.max(il / Math.max(.2, fi.t1 - fi.t), coastSp)), hd: fi.hs === 'head' || OPT.head, run: coastSp > 2.4 }; })() : null;
    /* balance: a set man strikes clean; pace, lean, a closed body vs the aim, a man on him and an unset ball all take it away */
    const Sd = G.stateAt(M, ts, ev).D; let dn = 9; for (const d of Sd) dn = Math.min(dn, hyp(d[0] - B[0], d[1] - B[1]));
    const aimL = hyp(pt[0] - B[0], pt[1] - B[1]) || 1, face = vl > .5 ? (ux * (pt[0] - B[0]) + uz * (pt[1] - B[1])) / aimL : 1, closed = Math.max(0, .35 - face);
    const bal = OPT.bal != null && pt[1] > -.5 ? OPT.bal : cm(Math.max(.3, Math.min(1, 1 - .06 * Math.max(0, vl - 3) - .6 * Math.max(0, Math.abs(sk.torso.fwd) - .25) - (LY.shoterr ? .2 * closed : 0) - (LY.shoterr ? (dn < 1.3 ? .22 * (1.3 - dn) / 1.3 : 0) : (dn < 1.2 ? .2 * (1.2 - dn) / 1.2 : 0)) - (ft ? .1 : 0))));
    return { h, hips: cm(sk.hips), kick: sk.kick, strong: sk.strong, head: cm(sk.head), lean: cm(sk.torso.fwd), lat: cm(sk.ball ? sk.ball.lat : 0), bal, ft }; }
  const decCap = (M, o) => o && o.maxDec != null ? o.maxDec : (M.daily ? DAILY_DEC : M.eleven ? ELEVEN_DEC : MAXDEC);
  function play(M, lines, o = {}) {
    const MV = typeof module !== 'undefined' ? require('./move-v2.js') : (root.KickMove || { on: () => false });
    if (MV && MV.on && MV.on() && !o.v1) return MV.play(M, lines, Object.assign({}, o, { maxDec: decCap(M, o) }));
    const ev = G.start(M); let T = 0, h = M.carrier, end = null; const dec = [], cap = decCap(M, o);
    if (M.eleven) G.refreshOffers(M, ev, h, 0);
    for (let k = 0; k < cap && !end; k++) { const line = lines[k]; if (!line) break;
      const w = clamp(r1(+line.t || 0), 0, 8), E0 = G.options(M, T, ev, h), best0 = E0.best ? E0.best.value : 0;
      const AL = SIM.aimOf(line.aim), empty = !AL && (!line.pts || line.pts.length < 2), cl = closedAt(M, ev, h, T, empty ? T + 8 : T + w), D = { t: T, w, from: E0.B.map(cm), opts: trim(E0), best0 };
      if (cl != null) { Object.assign(D, { w: cm(cl - T), chosen: null, dec: 0, exe: 0, out: 'closed' }); dec.push(D); end = 'closed'; break; }
      const ts = T + w; if (ts > M.limit) { Object.assign(D, { chosen: null, dec: 0, exe: 0, out: 'time' }); dec.push(D); end = 'time'; break; }
      /* aim-steered receive: bend the coast toward the pull so he opens / takes steps before the strike (especially after a through ball) */
      /* line.read: the aim his mates were shown while he held it (within 1.5 m of the real aim), so the run he saw is the run he gets */
      const RA = AL && line.read && line.aim && hyp((+line.read.dx || 0) - (+line.aim.dx || 0), (+line.read.dz || 0) - (+line.aim.dz || 0)) < 1.5 ? SIM.aimOf(Object.assign({}, line.aim, { dx: +line.read.dx, dz: +line.read.dz })) : AL;
      if (RA) G.steerHold(ev, h, [RA.dx, RA.dz], ts - clamp(+line.hold || 0, 0, w));
      const rd = calls(M, ev, h, ts, RA, clamp(+line.hold || 0, 0, w)); if (rd) D.read = { i: rd.i, conf: rd.conf, call: rd.call != null ? rd.call : -1, decoy: rd.decoy != null ? rd.decoy : -1, support: rd.support != null ? rd.support : -1 }; const E = G.options(M, ts, ev, h), B = E.B, bestNow = E.best ? E.best.value : 0, den = Math.max(bestNow, best0 * .85, 1e-6);
      D.from = B.map(cm); D.opts = trim(E); D.best = E.best ? E.best.id : null;
      let L; if (AL) L = SIM.clean({ pts: [[cm(B[0]), cm(B[1])], [cm(B[0] + AL.dx), cm(B[1] + AL.dz)]], ms: 600, aim: AL });
      else { const dx = B[0] - line.pts[0][0], dz = B[1] - line.pts[0][1]; L = SIM.clean({ pts: line.pts.map(p => [p[0] + dx, p[1] + dz]), ms: line.ms }); L.pts[0] = [cm(B[0]), cm(B[1])]; }
      const ev0 = ev.slice(), h0 = h, Ep = L.pts[L.pts.length - 1], chord = hyp(Ep[0] - B[0], Ep[1] - B[1]); let chosen = null, exe = 0, out;
      const valueOf = id => { const x = E.list.find(q => q.id === id); return x ? x.value : 0; };
      if ((AL && AL.type === 'carry' ? chord <= 14 : chord <= 6.5) && Ep[1] <= -0.5) { /* a dribble: touches from speed and pressure (KickPhys.dribblePlan); the man on the ball can be tackled, and between touches the loose ball can be nicked by anyone who reaches its next spot first */
        const PH = G.PH, S0 = G.stateAt(M, ts, ev), bentC = AL && AL.type === 'carry' && AL.curve ? [cm((Ep[0] - B[0]) / 2 + (Ep[1] - B[1]) * AL.curve * .35), cm((Ep[1] - B[1]) / 2 - (Ep[0] - B[0]) * AL.curve * .35)] : null; /* a bent pull steers the carry round a curve */ let dn = 9; for (const d of S0.D) dn = Math.min(dn, hyp(d[0] - B[0], d[1] - B[1]));
        const dr = PH.dribblePlan(B, Ep, (M.AP && M.AP[h]) || PH.AVG, dn < 4 ? (4 - dn) / 4 : 0, !!M.wet, Object.assign(bentC ? { ctrl: bentC, bend: Math.abs(AL.curve) } : {}, carryHow(M, ev, h, ts, B, bentC ? [B[0] + bentC[0], B[1] + bentC[1]] : Ep))), dur = cm(Math.max(.3, dr.T)), to = [cm(Ep[0]), cm(Ep[1])], cev = { t: ts, t1: ts + dur, kind: 'carry', i: h, from: B.map(cm), to, dr }; ev.push(cev);
        if (M.eleven) G.refreshOffers(M, ev, h, ts, to); /* the unit holds shape around where he is going, so a carry does not run into a packed mid */
        /* a defender who gets to him makes one tackle: he wins it on a roll from his tackling, the carrier's close control and how heavy the touch is (take ons succeed about half the time); a man beaten is out of it for the rest of the carry */
        let lost = false, tko = 0; const beat = new Set(), tight = ((M.AP && M.AP[h] && M.AP[h].tight) || 1); for (let s = 0; s <= dur + 1e-9 && !lost; s += .1) { const St = G.stateAt(M, ts + s, ev), b = St.A[h]; St.D.forEach((d, j) => { if (lost || beat.has(j)) return; const tk = (M.DP && M.DP[j] && M.DP[j].tackle) || .75; if (hyp(d[0] - b[0], d[1] - b[1]) < tk + .15) { const rx = d[0] - b[0], rz = d[1] - b[1], cx = to[0] - B[0], cz = to[1] - B[1], sf = PH.shield({ cos: (rx * cx + rz * cz) / ((hyp(rx, rz) * hyp(cx, cz)) || 1), ma: (M.AP && M.AP[h] && M.AP[h].mass) || 75, md: (M.DP && M.DP[j] && M.DP[j].mass) || 75 }), p = clamp((.4 + (tk - .9) * .8 + dr.q * .3 + (.944 - tight) * .4) * sf, .12, .85) /* better close control, fewer tackles won (the sign was the wrong way round; centred so the average man loses as often as before) */, u = hash(M.seed + ':' + j + ':' + cm(ts) + ':' + Math.round(s * 10)) / 4294967296; tko++; if (u < p) lost = true; else beat.add(j); } }); }
        for (let k = 0; k < dr.touches.length && !lost; k++) { const t0 = dr.touches[k], t1 = k + 1 < dr.touches.length ? dr.touches[k + 1] : dr.T, St = G.stateAt(M, ts + t0, ev), q = G.ballAt(M, ev, ts + (t0 + t1) / 2);
          St.D.forEach((d, j) => { if (!lost && !beat.has(j) && PH.reachTime((M.DP && M.DP[j]) || PH.AVG, d, St.Dv[j], q, .7, M.wet ? PH.SURF.wet : PH.SURF.dry) < (t1 - t0) / 2 && hyp(d[0] - q[0], d[1] - q[1]) < hyp(St.A[h][0] - q[0], St.A[h][1] - q[1])) lost = true; }); }
        D.dribble = { touches: dr.touches.length, ahead: dr.ahead, heavy: dr.heavy, takeOns: tko };
        chosen = 'carry'; out = lost ? 'tackled' : 'carry'; exe = lost ? 20 : 80; D.path = null; D.dur = dur;
        if (!lost) { ev.push({ t: ts + dur, kind: 'hold', i: h, at: to }); T = ts + dur; G.reshapeHold(M, ev, h, B, T, h); } else end = 'tackled'; }
      else { const W = world(M, E.S, ts, ev, h, o), TR = []; if (D.read && D.read.call >= 0) W.called = D.read.call; /* the man called on has read the held aim: he opens his body to it */ D.skel = skelFor(M, ev, h, ts, B, L); W.skel = D.skel; const r = SIM.fly(W, B, L, { path: o.path, track: TR }); D.strike = r.strike ? { name: r.strike.name, tech: r.strike.tech, v: cm(r.strike.v), surf: r.strike.surf } : null; D.surf = r.surf; D.duel = r.duel ? 1 : 0; D.path = o.path ? r.path : null; D.endAt = r.end; D.wonBy = r.j; D.touches = r.touches || []; D.dur = r.t; D.highBall = (r.maxY || 0) > 1.6; D.kx = r.keeperX; D.kd = r.keeperDive;
        out = r.kind; const shot = Ep[1] > -0.5 || ['goal', 'saved', 'wide', 'over'].includes(r.kind);
        if (shot) { chosen = 'shot'; const corner = r.kind === 'goal' && (Math.abs(r.gx) > 2.4 || r.gy > 1.6);
          exe = r.kind === 'goal' ? (corner ? 100 : 75) : r.kind === 'saved' ? 45 : r.kind === 'wide' || r.kind === 'over' ? Math.round(30 * (1 - clamp(Math.max(Math.abs(r.gx || 0) - 3.66, (r.gy || 0) - 2.44, 0) / 4, 0, 1))) : 15; end = r.kind === 'goal' || r.kind === 'saved' || r.kind === 'wide' || r.kind === 'over' ? r.kind : r.kind; }
        else { if (r.kind === 'pass' && E.list.some(q => q.id === 'p' + r.to)) chosen = 'p' + r.to; else { let bd = 12; for (const q of E.list) if (q.kind === 'pass') { const e = hyp(q.target[0] - Ep[0], q.target[1] - Ep[1]); if (e < bd) { bd = e; chosen = q.id; } } }
          const opt = E.list.find(q => q.id === chosen);
          if (r.kind === 'pass') { const acc = opt ? 1 - clamp((hyp(r.at[0] - opt.target[0], r.at[1] - opt.target[1]) - 1) / 7, 0, 1) : .5; exe = Math.round(100 * (.5 * weight(r.pace, r.high) + .5 * acc)); D.pace = r.pace; D.recv = r.to; /* the receiver's true run during the flight, every 0.05 s, so he never jumps at the touch */ const RT = TR.filter((q, k) => k % 6 === 0).map(q => [Math.round(q[r.to][0] * 100) / 100, Math.round(q[r.to][1] * 100) / 100]); RT.push(r.at.slice());
            if (G.offside(E.S, r.to, B)) { out = 'offside'; end = 'offside'; }
            else { ev.push({ t: ts, t1: ts + r.t, kind: 'flight', from: B.map(cm), to: r.at, recv: r.to, rt: RT, hs: r.surf });
              /* receive-into-run: seed the hold with arrival velocity so he keeps a few strides instead of planting static for the next aim */
              let vx = 0, vz = 0; if (LY.coast && RT.length >= 2) { const a = RT[RT.length - 2], b2 = RT[RT.length - 1]; vx = (b2[0] - a[0]) / .05; vz = (b2[1] - a[1]) / .05; }
              { /* blend the track with the mate's run speed; a runner always keeps enough pace for a few strides into the next phase */
                const sp = hyp(vx, vz), run = r.run || 0, gl = hyp(r.at[0], r.at[1]) || 1;
                let ux = sp > .4 ? vx / sp : -r.at[0] / gl, uz = sp > .4 ? vz / sp : -r.at[1] / gl;
                const floor = LY.coast && run > 1.6 ? Math.min(6.8, Math.max(3.1, run * .72)) : sp;
                const spd = Math.max(sp, floor); vx = ux * spd; vz = uz * spd; }
              ev.push(LY.coast ? { t: cm(ts + r.t), kind: 'hold', i: r.to, at: r.at, v: [cm(vx), cm(vz)], touch: cm(r.touch || 0), face: r.face, run: cm(r.run || 0) } : { t: cm(ts + r.t), kind: 'hold', i: r.to, at: r.at });
              /* facing away from goal he must turn or lay it off first: a quarter second more for the press */ T = cm(ts + r.t + (r.away ? .25 : 0)); D.away = !!r.away; h = r.to; G.reshapeHold(M, ev, h, B, T, h0); } }
          else { exe = r.kind === 'heavy' ? 30 : opt ? Math.round(45 * (1 - clamp(hyp(r.end[0] - opt.target[0], r.end[1] - opt.target[1]) / 15, 0, 1))) : 10;
            /* a ball nobody took: it goes dead (a throw or a goal kick to them), or it sits loose and the first man there has it */
            if (r.kind === 'out') { out = r.end[1] < -105 || r.end[1] > -0.5 ? 'goalkick' : 'throw'; end = out; }
            else if (r.kind === 'stopped' || r.kind === 'heavy') { ev.push({ t: ts, t1: ts + r.t, kind: 'flight', from: B.map(cm), to: r.end });
              const L = loose(M, ts + r.t, ev, h0, r); D.loose = L;
              if (L.mate != null) { out = 'loose'; const t0 = cm(ts + r.t), here = G.posAt(M, ev, L.mate, t0), dist = hyp(here[0] - r.end[0], here[1] - r.end[1]);
                if (dist < .35) { ev.push({ t: t0, kind: 'hold', i: L.mate, at: here.map(cm) }); T = t0; h = L.mate; G.reshapeHold(M, ev, h, B, T, h0); }
                else { const t1 = cm(t0 + Math.max(L.dt, dist / 7, .2)); ev.push({ t: t0, t1: t1, kind: 'carry', i: L.mate, from: here.map(cm), to: r.end }); ev.push({ t: t1, kind: 'hold', i: L.mate, at: r.end }); T = t1; h = L.mate; G.reshapeHold(M, ev, h, B, T, h0); } }
              else { ev.pop(); out = 'lost'; end = 'lost'; } }
            else end = r.kind; } } }
      D.chosen = chosen; D.out = out; D.exe = exe; D.dec = chosen ? Math.round(100 * Math.pow(clamp(valueOf(chosen) / den, 0, 1), 1.1)) : 0; D.label = chosen ? (E.list.find(q => q.id === chosen) || {}).label || '' : 'a ball to nobody';
      if (o.pro) { // pro: the ball is valued where it was meant to go, against the best the search could find, the player's own ball included
        const carry = chosen === 'carry', mine = carry ? G.valueAt(M, ts, ev0, h0, Ep) : chosen === 'shot' ? G.valueAt(M, ts, ev0, h0, [Ep[0], 0]) : G.valueAt(M, ts, ev0, h0, Ep, { air: !!D.highBall });
        const fb = found(M, E.S, ts, ev0, h0, E), mv = out === 'pass' && D.recv != null && mine.to !== D.recv ? Math.max(mine.value * .5, valueOf(chosen)) : Math.max(mine.value, (E.list.find(q => q.id === chosen && hyp(q.target[0] - Ep[0], q.target[1] - Ep[1]) < 3) || {}).value || 0), top = Math.max(den, fb ? fb.value : 0, mv);
        if (!chosen && out === 'pass') { chosen = 'free'; D.chosen = chosen; }
        D.touch = carry && chord < 3; D.mine = { label: mine.label, target: mine.target, value: mv, p: mine.p, to: mine.to };
        D.found = fb ? { label: fb.label, target: fb.target, value: fb.value, p: fb.p, to: fb.to, listed: !!fb.listed } : null; D.beat = mv >= top - 1e-9 && mv > bestNow;
        D.dec = Math.round(100 * Math.pow(clamp(mv / top, 0, 1), 1.1)); D.label = mine.label; }
      dec.push(D);
      if (!end && M.eleven) G.refreshOffers(M, ev, h, T);
      if (!end && T > M.limit) end = 'time'; }
    const sc = dec.filter(d => !d.touch), n = sc.length; return { dec, end: end || (dec.length >= cap ? 'time' : 'open'), T, h, ev,
      decision: n ? Math.round(sc.reduce((a, d) => a + d.dec, 0) / n) : 0, execution: n ? Math.round(sc.reduce((a, d) => a + d.exe, 0) / n) : 0 }; }
  // a loose ball: the attacker who gets to it before any defender has it, races run on the body model (KickPhys.reachTime)
  function loose(M, t, ev, passer, r) { const S = G.stateAt(M, t, ev), E = r.end; const PH = G.PH, env = M.wet ? PH.SURF.wet : PH.SURF.dry; let bm = null, bt = 1e9;
    /* the race to a loose ball: each man's reach time from the body model (his speed and heading now, his drive, his reaction) */
    S.A.forEach((p, i) => { if (i === passer || M.A[i].role === 'GK') return; const d = PH.reachTime((M.AP && M.AP[i]) || PH.AVG, p, S.Av[i], E, .6, env); if (d < bt) { bt = d; bm = i; } });
    let dt = 1e9; (r.defs || []).forEach((d, j) => { dt = Math.min(dt, PH.reachTime((M.DP && M.DP[j]) || PH.AVG, d, [0, 0], E, .6, env)); }); dt = Math.min(dt, hyp(S.K[0] - E[0], S.K[1] - E[1]) / 6 + .3);
    return (bt < 2.4 && bt <= dt + 0.05) || (bt < 2.2 && dt - bt < 0.35) ? { mate: bm, dt: cm(Math.max(.2, bt)), from: S.A[bm].map(cm) } : { mate: null, dt: cm(dt) }; }
  // pro mode: the best ball found, from the listed best and the search's top spots, each one played in the sim first so only a ball that really arrives counts
  function found(M, S, ts, ev, h, E) { let best = E.best ? Object.assign({ listed: true }, E.best) : null, n = 0; const B = E.B;
    for (const c of G.candidates(M, ts, ev, h)) { if (best && c.value <= best.value) break; if (++n > 14) break;
      const Wf = world(M, S, ts, ev, h, { pro: 1 }), Lf = SIM.clean(lineFor(B, c)); Wf.skel = skelFor(M, ev, h, ts, B, Lf); const r = SIM.fly(Wf, B, Lf);
      if (r.kind === 'pass' && r.to === c.to && !G.offside(S, r.to, B)) { best = c; break; } }
    return best; }
  // a line for an option, drawn the way a good player would: ground passes at a weight he can take, long balls lofted, shots driven to a corner
  function lineFor(B, opt) { const t = opt.kind === 'shot' ? [opt.target[0], 1] : opt.target, d = hyp(t[0] - B[0], t[1] - B[1]), n = 16, pts = [];
    for (let i = 0; i <= n; i++) pts.push([cm(B[0] + (t[0] - B[0]) * i / n), cm(B[1] + (t[1] - B[1]) * i / n)]);
    const vd = opt.kind === 'shot' ? 48 : opt.kind === 'carry' ? 10 : opt.air ? 9 : 28; return { pts, ms: Math.max(80, Math.round(d / vd * 1000)) }; }
  // the same option as an aimed ball: the vector to it and the type a good player would pick
  function aimFor(B, opt, o = {}) { const t = opt.kind === 'shot' ? [opt.target[0], 1] : opt.target; return { aim: { dx: cm(t[0] - B[0]), dz: cm(t[1] - B[1]), curve: o.curve || 0, type: o.type || (opt.kind === 'shot' ? 'shot' : opt.air ? 'lofted' : 'ground') } }; }
  // the bot: plays the best option at once, each decision (tests and the screenshot run)
  // the bot is a patient side: it will not snatch at a shot under 15 in 100 while a safe ball (70 in 100 or better) keeps the move alive
  function patient(E) { const b = E.best; if (!b) return b;
    if (!LY.shotsel) { if (b.kind !== 'shot' || b.p >= .15) return b; let alt = null; for (const q of E.list) if (q.kind !== 'shot' && q.p > .7 && !q.offside && (!alt || q.value > alt.value)) alt = q; return alt || b; }
    if (b.kind === 'shot') { const d = hyp(E.B[0], E.B[1]);
      /* layer 'shotfit': a gilt edged chance is taken; a half chance in the box can still be a pass; from the edge of the box he shoots
         unless a very sure pass is on, so the range mix keeps goals per shot and the save mix in band and shot volume near 35 */
      if (LY.shotfit) {
        if (b.p >= .30) return b;
        if (d <= 16 && b.p < .28) { let alt = null; for (const q of E.list) if (q.kind !== 'shot' && q.p > .75 && !q.offside && (!alt || q.value > alt.value)) alt = q;
          if (alt && alt.value > b.value * .25) return alt; }
        if (d > 16 && d <= 26 && b.p >= .045) { let alt = null; for (const q of E.list) if (q.kind !== 'shot' && q.p > .85 && !q.offside && (!alt || q.value > alt.value)) alt = q;
          if (!alt) return b; return alt; } }
      /* selection-only distance preference (do not change option value: make/real depends on it) */
      const distNeed = d > 24 ? .22 : d > 20 ? .16 : d > 17 ? .13 : .11;
      if (b.p < distNeed || (d > 18 && b.p < .18)) {
        let alt = null; for (const q of E.list) if (q.kind !== 'shot' && q.p > .58 && !q.offside && (!alt || q.value > alt.value)) alt = q;
        if (alt && (d > 17 || alt.value > b.value * .4)) return alt; }
      /* even a mid-quality shot from range yields to a clearly safer pass */
      if (d > 16.5) {
        let alt = null; for (const q of E.list) if (q.kind !== 'shot' && q.p > .72 && !q.offside && q.value > b.value * .55 && (!alt || q.value > alt.value)) alt = q;
        if (alt) return alt; }
      /* a tight angle (the goal mouth is a sliver) is recycled or cut back when a sound pass is on */
      const gA = Math.abs(Math.atan2(3.66 - E.B[0], -E.B[1]) - Math.atan2(-3.66 - E.B[0], -E.B[1]));
      if (gA < .24) {
        let alt = null; for (const q of E.list) if (q.kind !== 'shot' && q.p > .68 && !q.offside && (!alt || q.value > alt.value)) alt = q;
        if (alt && alt.value > b.value * .45) return alt; } }
    return b; }
  function bot(M, o = {}) { const lines = [], cap = decCap(M, o); for (let k = 0; k < cap; k++) { const r = play(M, lines, o); if (r.end !== 'open') return { lines, r };
      const MV = typeof module !== 'undefined' ? require('./move-v2.js') : (root.KickMove || { on: () => false });
      const E = (MV.on && MV.on() && r.W && MV.optionsNow) ? MV.optionsNow(M, r.W) : G.options(M, r.T + (o.wait || 0), r.ev, r.h), pick = o.pick ? o.pick(E) : patient(E), l = lineFor(E.B, pick); l.t = o.wait || 0; lines.push(l); } return { lines, r: play(M, lines, o) }; }
  // ---- the daily ----
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function dayNo(key) { const [y, m, d] = key.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - LAUNCH) / 864e5) + 1; }
  /* one possession a day, from a goal kick or a build-up start, the same seed for everyone */
  function daily(key) { const seed = hash('kick:' + key), R = G.rng(seed), pick = a => a[Math.floor(R() * a.length)];
    const kick = R() < .5, phase = R() < .6 ? 'buildout' : pick(G.PHASE_IDS);
    const M = kick ? G.eleven(seed, { difficulty: .5 }) : G.make(seed, { phase, difficulty: .5 });
    M.daily = true; M.eleven = true; /* Daily is a full 11v11 possession and must use the same chase and width rules as Free eleven */
    M.limit = Math.max(M.limit || 0, DAILY_LIMIT);
    /* a deep start steps up 25 m as a unit, so a build-out or goal kick still has time to reach a shot without becoming a different phase */
    const z0 = M.A[M.carrier].z; if (z0 < -75) { const dz = 25, bump = p => { p.z = Math.max(-104, Math.min(-2, p.z + dz)); }; M.A.forEach(bump); M.D.forEach(bump); if (M.lineZ != null) M.lineZ = Math.max(-104, Math.min(-2, M.lineZ + dz)); }
    return { key, no: dayNo(key), moments: [M] }; }
  const inBox = p => Math.abs(p[0]) <= 20.16 && p[1] >= -16.5 && p[1] <= 0;
  function chanceScore(M, r) {
    /* v2 logs a flight before its landing is known, so its start is the carrier's spot, not a read of the v1 timeline */
    const ev = r.ev || [], startZ = ((ev._W ? null : G.ballAt(M, ev, 0)) || [0, M.A[M.carrier].z])[1];
    let maxZ = startZ, broken = 0, box = 0, shot = 0;
    for (const e of ev) {
      if (e.kind === 'flight' && e.to && e.from) {
        maxZ = Math.max(maxZ, e.to[1], e.from[1]);
        if (e.recv != null) {
          const line = M.lineZ != null ? M.lineZ : -52;
          if (e.from[1] < line && e.to[1] > line) broken++;
          else if (e.to[1] > e.from[1] + 8 && e.to[1] > line - 2) broken++;
          if (inBox(e.to) && (Math.abs(e.from[0]) > 18 || e.to[1] > e.from[1] + 8)) box++;
        }
      }
      if (e.at) maxZ = Math.max(maxZ, e.at[1]);
    }
    const shotEnd = ['goal', 'saved', 'wide', 'over'].includes(r.end);
    for (const d of r.dec || []) {
      if (d.chosen === 'shot' || shotEnd && d === r.dec[r.dec.length - 1]) {
        const p = (d.mine && d.mine.p) || d.p || 0; shot += Math.round(40 * p);
      }
    }
    if (shotEnd && shot === 0) shot = 4;
    const metres = cm(Math.max(0, maxZ - startZ)), prog = Math.round(metres / 2), goal = r.end === 'goal' ? 15 : 0;
    const total = prog + broken * 8 + box * 10 + shot + goal;
    return { prog, broken, box, shot, goal, metres, total };
  }
  function headline(r) { let pick = '', weight = -1;
    for (const d of r.dec || []) { const lab = d.label || (d.mine && d.mine.label) || ''; if (!lab) continue;
      const w = d.chosen === 'shot' || ['goal', 'saved', 'wide', 'over'].includes(d.out) ? 4 : /behind|through|cross|box/.test(lab) ? 3 : d.out === 'pass' ? 2 : 1;
      if (w >= weight) { weight = w; pick = lab; } }
    return pick; }
  function recordFrom(day, logs) { const M = day.moments[0], r = play(M, (logs && logs[0]) || []), ch = chanceScore(M, r), pick = headline(r);
    return { key: day.key, no: day.no, score: ch.total, parts: ch, end: r.end, pick, picks: [pick], dec: [r.decision], exe: [r.execution] }; }
  function replay(rec, logs) { const out = { game: 'kick', matched: false, problems: [] };
    if (!rec || typeof rec.key !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(rec.key)) { out.problems.push('no day'); return out; }
    if (!Array.isArray(logs) || logs.length !== 1) { out.problems.push('a daily is one possession'); return out; }
    for (const L of logs) { if (!Array.isArray(L) || L.length > DAILY_DEC) { out.problems.push('too many lines'); continue; }
      for (const line of L) if (!line || (line.aim ? !['dx', 'dz', 'curve'].every(k => typeof line.aim[k] === 'number' && isFinite(line.aim[k]) && Math.abs(line.aim[k]) <= 120) || !SIM.TYPES.includes(line.aim.type) : !Array.isArray(line.pts) || line.pts.length > 400 || typeof line.ms !== 'number') || typeof line.t !== 'number' || !(line.t >= 0 && line.t <= 10) || (line.pts || []).some(p => !Array.isArray(p) || p.length !== 2 || p.some(v => typeof v !== 'number' || !isFinite(v) || Math.abs(v) > 110))) out.problems.push('a line has bad points'); }
    if (out.problems.length) return out; const got = recordFrom(daily(rec.key), logs);
    out.matched = got.score === rec.score && got.end === rec.end && got.pick === rec.pick; if (!out.matched) out.problems.push('the card does not match the lines'); out.record = got; return out; }
  function share(rec) { const played = rec.pick ? `I played ${rec.pick}.` : 'I played nothing.';
    return `Scout Kick Daily No. ${rec.no}\n${played}\nChances ${rec.score}.${rec.end === 'goal' ? ' Goal.' : ''}`; }
  const API = { calls, aimPreview, LIVE, carryHow, aimFor, found, WORD, MAXDEC, ELEVEN_DEC, DAILY_DEC, DAILY_LIMIT, chanceScore, closedAt, play, lineFor, bot, daily, dayNo, hash, recordFrom, replay, share, G, OPT, patient };
  root.KickRules = API; if (N) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
