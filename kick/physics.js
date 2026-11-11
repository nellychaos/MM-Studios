// Scout Kick mechanics: how a footballer moves on grass, and how fast he can get somewhere. Shared by the moment model (moments.js),
// the ball sim (sim.js), the rules and the lab page. Deterministic: only + - * / and Math.sqrt and a fixed series exp, no Math.random.
// A player: position p [x, z], velocity v [vx, vz], body heading h (a unit vector, separate from where he is moving) and a profile:
//   vmax  top sprint speed (m/s), a0 the most a start can give at v = 0 (m/s2), the force velocity line between them (Samozino, Morin),
//   react his first step delay (s), mass (kg). Accelerations are capped by the surface's friction circle (grip * C), the lateral part
//   shrinks with speed (a sprinter cannot lean far), braking has its own cap, and a sharp change of direction at pace costs a plant.
// Numbers and sources: kick/MECHANICS.md.
(function (root) {
  const G = 9.81, sq = Math.sqrt, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), hyp = (x, z) => sq(x * x + z * z);
  function mexp(x) { if (x < -60) return 0; if (x > 60) x = 60; const LN2 = 0.6931471805599453; let k = Math.round(x / LN2); const r = x - k * LN2; let t = 1, s = 1; for (let n = 1; n < 18; n++) { t *= r / n; s += t; } while (k > 0) { s *= 2; k--; } while (k < 0) { s /= 2; k++; } return s; }
  // the pitch: grip is the shoe to turf friction against dry natural grass (about 1.0 g with studs), wet grass about 0.8.
  // The ball: rolling resistance (as a fraction of g), the sliding friction at a skid or a bounce, and the bounce's restitution
  const SURF = { dry: { grip: 1.0, crr: 0.08, crrSlow: 0.095, mus: 0.40, e: 0.62 }, wet: { grip: 0.8, crr: 0.064, crrSlow: 0.076, mus: 0.28, e: 0.56 } }; /* rolling resistance from the FIFA ball roll test (1 m ramp: 4 to 10 m is an excellent natural pitch, under 3 m unacceptable). The slow ball sits at the grippy end, 4.1 m dry and 5.1 m wet, so a bounce or a heavy touch dies without the old 2.2 m treacle. Bounce e and mus are the natural values */
  const surf = w => SURF[w ? 'wet' : 'dry'];
  const C = 10.0, BRAKE = 7.5, LAT = 0.38, TURN = [11, 3.2], PLANT = [0.09, 0.08], SLIP = { t: 0.4, grip: 0.45 }, ARRIVE = 0.85;
  // a squad's profiles from a seed (each man differs; hashing, not the moment's RNG, so adding this changed no moment)
  function hash(a) { a = (a ^ 61) ^ (a >>> 16); a = Math.imul(a, 9); a ^= a >>> 4; a = Math.imul(a, 0x27d4eb2d); a ^= a >>> 15; return (a >>> 0) / 4294967296; }
  function profile(seed, i, o = {}) { const u = k => hash((seed * 7919 + i * 104729 + k * 15485863) >>> 0), q = o.q == null ? .5 : o.q;
    return { vmax: Math.round((8.3 + 1.3 * u(1) + .3 * (q - .5)) * 100) / 100, a0: Math.round((9.4 + 1.6 * u(2)) * 100) / 100, react: Math.round((.30 - .1 * q + .06 * u(3)) * 100) / 100, mass: Math.round(68 + 16 * u(4)) }; }
  const AVG = { vmax: 8.95, a0: 10.2, react: .25, mass: 76 };
  function agent(x, z, prof, o = {}) { const P = prof || AVG, vx = o.v ? o.v[0] : 0, vz = o.v ? o.v[1] : 0, sp = hyp(vx, vz), h = o.h || (sp > .1 ? [vx / sp, vz / sp] : [0, 1]);
    return { p: [x, z], v: [vx, vz], h: h.slice(), P, goal: null, look: null, pend: null, pendT: 0, plant: 0, plantCd: 0, slip: 0, a: [0, 0], cap: 0, t: 0, stride: 0, slips: 0 }; }
  // a new goal: small changes are tracked at once (he is already reading the play), a jump of more than 2 m waits his reaction time
  function setGoal(A, g, opt = {}) { A.cap = opt.speed || 0; A.look = opt.look || null; A.arrive = opt.arrive == null ? true : opt.arrive;
    if (!A.goal) { A.goal = g.slice(); return; } const jump = hyp(g[0] - A.goal[0], g[1] - A.goal[1]);
    if (A.pend) { A.pend = g.slice(); return; } if (jump > 2 && !opt.now) { A.pend = g.slice(); A.pendT = A.P.react; return; } A.goal = g.slice(); }
  // the most speed he has in a direction relative to his body: full forward, about 60 percent side on, half going backwards
  const dirCap = (P, c) => P.vmax * (c >= 0 ? .6 + .4 * c : .6 + .1 * c);
  function step(A, dt, env) { const S = env && env.grip != null ? env : surf(env && env.wet), P = A.P; A.t += dt;
    if (A.pend) { A.pendT -= dt; if (A.pendT <= 0) { A.goal = A.pend; A.pend = null; } }
    let grip = S.grip; if (A.slip > 0) { A.slip -= dt; grip *= SLIP.grip; } const Cg = C * grip;
    const v = A.v, sp = hyp(v[0], v[1]); let dvx = -v[0], dvz = -v[1], dist = 0, ex = 0, ez = 0;
    if (A.goal) { const dx = A.goal[0] - A.p[0], dz = A.goal[1] - A.p[1]; dist = hyp(dx, dz);
      if (dist > .05) { ex = dx / dist; ez = dz / dist; const vc = dirCap(P, ex * A.h[0] + ez * A.h[1]); let want = A.cap > 0 && A.cap < vc ? A.cap : vc;
        // arrival: the speed from which he can still stop at the spot with a margin on his braking, so he never overshoots and comes back
        if (A.arrive) { const stopV = sq(2 * BRAKE * grip * ARRIVE * (dist > .3 ? dist - .3 : 0)); if (stopV < want) want = stopV; }
        // a turn onto the spot: the circle through it tangent to his motion has radius d / (2 sin a); he can hold it at sqrt(lateral grip * r)
        if (sp > 1) { const sn = Math.abs(-ex * v[1] + ez * v[0]) / sp, cs = (ex * v[0] + ez * v[1]) / sp; if (cs < .98) { const r = sn > .02 ? dist / (2 * sn) : dist, vt = sq(C * grip * (1 - LAT * .5) * r); if (vt < want) want = vt > 1.5 ? vt : 1.5; } }
        dvx = ex * want - v[0]; dvz = ez * want - v[1]; } }
    // the body turns toward where he wants to run (or toward what he is watching when he is shuffling close to his spot), faster when slow
    { let hx = A.h[0], hz = A.h[1], tx = ex, tz = ez; if (A.look && (A.face || dist < 5 || sp < 3)) { const lx = A.look[0] - A.p[0], lz = A.look[1] - A.p[1], ll = hyp(lx, lz); if (ll > .2) { tx = lx / ll; tz = lz / ll; } }
      if (tx || tz) { const w = TURN[0] - (TURN[0] - TURN[1]) * clamp(sp / P.vmax, 0, 1), st = w * dt, cr = hx * tz - hz * tx, dot = hx * tx + hz * tz;
        // turn by at most st this step: a rotation by a fixed small angle (short series, exact arithmetic), or straight onto the target when it is closer
        const c = 1 - st * st / 2 + st * st * st * st / 24, sn = st - st * st * st / 6 + st * st * st * st * st / 120;
        if (dot >= c) { hx = tx; hz = tz; } else { const sg = cr < 0 ? -1 : 1, px = -hz * sg, pz = hx * sg; const nx = hx * c + px * sn, nz = hz * c + pz * sn; hx = nx; hz = nz; }
        const hl = hyp(hx, hz) || 1; A.h = [hx / hl, hz / hl]; } }
    // split the wanted change into along and across his current motion
    const ux = sp > .1 ? v[0] / sp : A.h[0], uz = sp > .1 ? v[1] / sp : A.h[1];
    const dl = dvx * ux + dvz * uz, dp = -dvx * uz + dvz * ux;
    // a cut: a big change of direction at pace means planting a foot (no drive for a moment); on a soft surface at speed he can slip
    if (A.plantCd > 0) A.plantCd -= dt;
    if (sp > 3 && (ex || ez) && A.plant <= 0 && A.plantCd <= 0) { const c = ex * ux + ez * uz; if (c < .5) { A.plant = PLANT[0] + PLANT[1] * sp / P.vmax; A.plantCd = .5; const need = sp * sp * (1 - c * c); if (A.slip <= 0 && c > -.5 && need > 60 * grip * grip) { A.slip = SLIP.t; A.slips++; } } }
    if (A.plant > 0) A.plant -= dt;
    // force velocity: the drive left at this speed, against the friction circle; braking and the lateral pull have their own caps
    const along = sp > .1 ? sp : 0, drive = A.plant > 0 ? 0 : (P.a0 * (1 - along / P.vmax) > 0 ? P.a0 * (1 - along / P.vmax) : 0), aP = drive < Cg ? drive : Cg, aB = BRAKE * grip < Cg ? BRAKE * grip : Cg;
    const aL = Cg * (1 - LAT * clamp(sp / P.vmax, 0, 1));
    let al = clamp(dl / dt, -aB, aP), ap = clamp(dp / dt, -aL, aL); const am = hyp(al, ap); if (am > Cg) { al *= Cg / am; ap *= Cg / am; }
    const ax = al * ux - ap * uz, az = al * uz + ap * ux; A.a = [ax, az];
    v[0] += ax * dt; v[1] += az * dt; A.p[0] += v[0] * dt; A.p[1] += v[1] * dt;
    const s2 = hyp(v[0], v[1]); A.stride += s2 * dt; return A; }
  // ---- how long to reach a spot ----
  // the closed form: a reaction (still moving as he was), the sideways speed to kill first, any backward speed to brake off, then the
  // force velocity sprint from his speed toward the spot: v(t) = vmax + (v0 - vmax) e^(-t/tau), tau = vmax / a0
  function reachDist(P, v, e, t, env) { const g = env && env.grip != null ? env.grip : surf(env && env.wet).grip; let v0 = v[0] * e[0] + v[1] * e[1]; const vp = Math.abs(-v[0] * e[1] + v[1] * e[0]);
    let s = v0 * (t < P.react ? t : P.react); t -= P.react; if (t <= 0) return s; const a0 = P.a0 < C * g ? P.a0 : C * g;
    /* a cut sharp enough at pace to slip (the stepped rule: sp^2 sin^2 > 60 grip^2) loses drive while the grip is down: count the slip time times the grip it loses */
    const sp = hyp(v[0], v[1]); if (sp > 3) { const c = v0 / sp; if (c < .5 && c > -.5 && sp * sp * (1 - c * c) > 60 * g * g) { const ts = SLIP.t * (1 - SLIP.grip); s += v0 * (t < ts ? t : ts); t -= ts; if (t <= 0) return s; } }
    const tt = vp / (C * g * (1 - LAT * clamp(vp / P.vmax, 0, 1))) * .5; t -= tt; if (t <= 0) return s;
    if (v0 < 0) { const tb = -v0 / (BRAKE * g); if (tb > t) return s + v0 * t + .5 * BRAKE * g * t * t; s -= v0 * v0 / (2 * BRAKE * g); t -= tb; v0 = 0; }
    const vm = P.vmax, tau = vm / a0; return s + vm * t + (v0 - vm) * tau * (1 - mexp(-t / tau)); }
  /* during his reaction he drifts on at his old velocity, so the direction he finally runs is from where the reaction leaves him */
  const NR = new WeakMap(), noReact = P => { let Q = NR.get(P); if (!Q) { Q = Object.assign({}, P, { react: 0 }); NR.set(P, Q); } return Q; };
  function reachTime(P, p, v, q, r = .8, env, tmax = 8) { if (P.react > 0) { const d0 = hyp(q[0] - p[0], q[1] - p[1]) - r; if (d0 <= 0) return 0; const pr = [p[0] + v[0] * P.react, p[1] + v[1] * P.react];
      if (hyp(q[0] - pr[0], q[1] - pr[1]) - r <= 0) return reachTimeRaw(P, p, v, q, r, env, tmax); return P.react + reachTime(noReact(P), pr, v, q, r, env, tmax - P.react); } return reachTimeRaw(P, p, v, q, r, env, tmax); }
  function reachTimeRaw(P, p, v, q, r = .8, env, tmax = 8) { const dx = q[0] - p[0], dz = q[1] - p[1], d = hyp(dx, dz) - r; if (d <= 0) return 0; const e = [dx / (d + r), dz / (d + r)];
    let lo = 0, hi = tmax; if (reachDist(P, v, e, hi, env) < d) return tmax; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (reachDist(P, v, e, m, env) >= d) hi = m; else lo = m; } return hi; }
  // the same race stepped through the agent (the honest one, for tests and the lab)
  function simReach(P, p, v, q, r = .8, env, tmax = 8, dt = 1 / 120) { const A = agent(p[0], p[1], P, { v }); A.pend = q.slice(); A.pendT = P.react; A.goal = [p[0] + v[0] * 9, p[1] + v[1] * 9]; A.arrive = false; if (P.react <= 0) { A.goal = q.slice(); A.pend = null; }
    for (let t = 0; t < tmax; t += dt) { if (hyp(A.p[0] - q[0], A.p[1] - q[1]) <= r) return t; step(A, dt, env); } return tmax; }
  // ---- the body for the renderer: cadence and stride length from speed (Weyand 2000, Mero 1992), lean from acceleration ----
  function gait(sp) { const f = sp < .7 ? 0 : clamp(1.35 + .17 * sp, 1.4, 2.4) /* strides per second (two steps each) */; return { f, len: f ? sp / f : 0 }; }
  function lean(A) { const sp = hyp(A.v[0], A.v[1]), ux = sp > .1 ? A.v[0] / sp : A.h[0], uz = sp > .1 ? A.v[1] / sp : A.h[1];
    const al = A.a[0] * ux + A.a[1] * uz, ap = -A.a[0] * uz + A.a[1] * ux; return { fwd: clamp(al / G, -.35, .5), side: clamp(ap / G, -.6, .6) }; }
  /* M3b layer 1, the functional skeleton under the render skin: hips facing (where the body points), torso lean (from the body's
     acceleration, KickPhys.lean), the plant foot beside the ball and the kicking foot on the ball's side of the hips (his strong foot
     when the ball is central), and head height (lower in a forward lean or a lateral one). The sim owns this pose; the animation follows it.
     A: agent (p, v, h, a), ball: [x, z] or null, foot: 'R' or 'L' (his strong foot), aim: [dx, dz] the strike direction (optional) */
  function skel(A, ball, foot = 'R', aim) { const sp = hyp(A.v[0], A.v[1]), hx = sp > .5 ? A.v[0] / sp : A.h[0], hz = sp > .5 ? A.v[1] / sp : A.h[1];
    /* the hips turn toward the strike when there is one, at most 70 degrees off his run (he opens his body) */ let fx = hx, fz = hz;
    if (aim) { const al = hyp(aim[0], aim[1]) || 1, ax = aim[0] / al, az = aim[1] / al, c = clamp(hx * ax + hz * az, -1, 1), th = Math.acos(c), sg = hx * az - hz * ax >= 0 ? 1 : -1, t = Math.min(th, 1.22) * sg, ct = Math.cos(t), st = Math.sin(t); fx = hx * ct - hz * st; fz = hx * st + hz * ct; }
    const rx = -fz, rz = fx /* his right, facing +z with y up right is -x */, L = lean(A), hips = Math.atan2(fx, fz);
    let kick = foot, lat = 0, fwd = 0; if (ball) { const bx = ball[0] - A.p[0], bz = ball[1] - A.p[1]; lat = bx * rx + bz * rz; fwd = bx * fx + bz * fz; if (Math.abs(lat) > .12) kick = lat > 0 ? 'R' : 'L'; }
    const sg = kick === 'R' ? 1 : -1, bx0 = ball ? ball[0] : A.p[0] + fx * .3, bz0 = ball ? ball[1] : A.p[1] + fz * .3;
    const plant = [bx0 - rx * sg * .28 - fx * .08, bz0 - rz * sg * .28 - fz * .08], kf = [bx0 - fx * .05, bz0 - fz * .05];
    const head = 1.75 - .3 * Math.max(0, L.fwd) - .18 * Math.abs(L.side);
    return { hips, face: [fx, fz], torso: { fwd: L.fwd, side: L.side }, plant, kick, kf, strong: kick === foot, head, ball: ball ? { lat, fwd } : null }; }
  /* M3b layer 2, contact surfaces: which part of the body meets the ball, from its height, its speed, where it comes from against his
     facing (face: cosine, 1 straight at his front) and whether his strong foot is the one on it. q scales the error of the touch or strike
     (1 is a clean inside foot). Receiving: sole for a slow ground ball in front, inside foot, instep cushion, thigh, chest, head; a ground
     ball across his body from behind is taken with the outside. Striking: inside for ground passes, instep for driven, lofted and shots,
     the outside of his strong foot when the ball sits on his weak side */
  const SQ = { sole: .9, inside: 1, outside: 1.1, instep: 1, thigh: 1, chest: 1.04, head: 1.15 };
  function surface(o) { const y = o.height || 0, sp = o.speed || 0, f = o.face == null ? 1 : o.face; let s;
    if (o.use === 'strike') { const t = o.tech || 'ground'; s = !o.strong && o.outside ? 'outside' : t === 'pass' || t === 'ground' || t === 'through' ? 'inside' : 'instep'; return { s, q: s === 'inside' ? .92 : s === 'outside' ? 1.2 : t === 'chip' ? 1.05 : 1 }; }
    s = y < .25 ? (sp < 9 && f > .3 ? 'sole' : f < -.3 ? 'outside' : 'inside') : y < .6 ? 'instep' : y < 1.05 ? 'thigh' : y < 1.6 ? 'chest' : 'head'; return { s, q: SQ[s] }; }
  // ---- dribbling: a touch every few strides, pushed further ahead the faster he goes (Carling, Bloomfield): touch length and the time to it ----
  function dribble(sp) { const strides = sp < 3 ? 1 : sp < 6 ? 2 : 3, g = gait(sp), dt = g.f ? strides / g.f : .6; return { strides, dt, len: Math.round((.6 + sp * dt * .9) * 100) / 100 }; }
  // ---- the first touch: how hard a ball is to kill, from its pace, its height, the angle against his body and the pressure on him (0 easy, 1 the limit) ----
  function touch(o) { const sp = o.speed || 0, y = o.height || 0, back = o.back || 0, pres = o.pres || 0;
    const h = y < .5 ? 0 : y < 1.2 ? (y - .5) * .25 : .175 + (y - 1.2) * .36; return Math.round((sp / 22 + h + back * .18 + pres * .12 + (o.wet ? .04 : 0)) * 1000) / 1000; }
  // ---- the dribble: a carry is a run with the ball, touched every few strides. Dribbling top speed is about 80 percent of the sprint
  // (Carling 2010 reports carries mostly at 5 to 7 m/s); under pressure the touches come closer and the ball stays tighter; a hard carry
  // under pressure or on a wet pitch risks a heavy touch (the ball runs further ahead). Between touches the ball is loose and can be nicked.
  /* a bent carry: a quadratic curve from the ball through a control point, sampled by arc length so the body and ball move along it at the plan's speed */
  function carryPoly(to, c) { const P = [[0, 0]]; let L = 0; const Ls = [0]; for (let k = 1; k <= 24; k++) { const u = k / 24, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), cc = u * u, p = [b * c[0] + cc * to[0], b * c[1] + cc * to[1]]; L += hyp(p[0] - P[k - 1][0], p[1] - P[k - 1][1]); P.push([Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]); Ls.push(Math.round(L * 1000) / 1000); } return { P, Ls, L: Math.round(L * 1000) / 1000 }; }
  function carryPt(D, s) { if (!D.poly) return [D.e[0] * s, D.e[1] * s]; const { P, Ls } = D.poly, n = P.length - 1; if (s >= Ls[n]) { const ex = P[n][0] - P[n - 1][0], ez = P[n][1] - P[n - 1][1], el = hyp(ex, ez) || 1, k = s - Ls[n]; return [P[n][0] + ex / el * k, P[n][1] + ez / el * k]; }
    let k = 1; while (k < n && Ls[k] < s) k++; const u = (s - Ls[k - 1]) / ((Ls[k] - Ls[k - 1]) || 1); return [P[k - 1][0] + (P[k][0] - P[k - 1][0]) * u, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * u]; }
  function dribblePlan(from, to, P, pres = 0, wet = false, o = {}) { P = P || AVG; const poly = o.ctrl ? carryPoly([to[0] - from[0], to[1] - from[1]], o.ctrl) : null, dx = to[0] - from[0], dz = to[1] - from[1], d = poly ? poly.L : hyp(dx, dz), turn = clamp((+o.turn || 0) + (poly ? clamp(+o.bend || 0, 0, 1) * .25 : 0), 0, 1), weak = o.weak ? 1 : 0, vm = (P.vmax * .8 < 7.2 ? P.vmax * .8 : 7.2) * (1 - .3 * turn - .08 * weak * turn), tau = vm / P.a0; /* turning with the ball costs pace, worse on the weak side */
    const sAt = t => vm * (t - tau * (1 - mexp(-t / tau))); let lo = 0, hi = 6; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (sAt(m) >= d) hi = m; else lo = m; } const T = d > .05 ? hi : 0, sp = T ? d / T : 0;
    const g = dribble(sp < 1 ? 1 : sp), q = Math.round(clamp(sp / 9 * .55 + pres * .35 + (wet ? .05 : 0) + turn * sp / 7 * .2 + weak * turn * .1, 0, 1.2) * 1000) / 1000, heavy = q > .7, dt = Math.round(g.dt * (1 - .35 * pres) * 1000) / 1000;
    const touches = []; for (let t = 0; t < T - .05; t += dt) touches.push(Math.round(t * 1000) / 1000);
    return { T: Math.round(T * 1000) / 1000, vm, tau, d, e: d > 0 ? (poly ? (() => { const q = poly.P[1], l = hyp(q[0], q[1]) || 1; return [q[0] / l, q[1] / l]; })() : [dx / d, dz / d]) : [0, 1], poly, touches, dt, turn, weak, ahead: Math.round(clamp(.3 + .06 * sp * sp, .3, 3) * /* close at a walk, knocked on at a sprint (Carling 2010: touches every 2 to 4 m at speed) */ (1 - .45 * pres) * (heavy ? 1.7 : 1) * (P.tight || 1) * 100) / 100, heavy, q }; }
  // where the body is u seconds into the carry (the same force velocity start), and how far the ball is ahead of him
  function dribbleAt(D, u) { if (u <= 0) return { s: 0, ahead: .3 }; if (u >= D.T) return { s: D.d, ahead: .3 }; const s = D.vm * (u - D.tau * (1 - mexp(-u / D.tau)));
    let k = 0; while (k + 1 < D.touches.length && D.touches[k + 1] <= u) k++; const t0 = D.touches[k], t1 = k + 1 < D.touches.length ? D.touches[k + 1] : D.T, ph = clamp((u - t0) / ((t1 - t0) || 1), 0, 1);
    return { s: s < D.d ? s : D.d, ahead: .3 + (D.ahead - .3) * 4 * ph * (1 - ph) }; }
  /* aerial reading (M3b layer 5): a man reads the flight and times his jump. jump is his jump height (m, about .35 to .7), read 0 to 1 his
     reading of the flight; h a hash in 0..1 for this flight. A timing error off the apex costs height as a parabola: e of .22 s leaves nothing.
     Standing, his forehead meets a ball to 1.85 m */
  function aerial(o) { const J = o.jump == null ? .5 : o.jump, rd = o.read == null ? .5 : o.read, e = (.05 + .15 * (1 - rd)) * (2 * (o.h == null ? .5 : o.h) - 1), jh = J * Math.max(0, 1 - (e / .22) * (e / .22));
    return { e, jh, top: 1.85 + jh }; }
  /* the header type from intent and the ball: a shot near goal is placed, farther out it is powered; a pass on a slow ball is cushioned to
     feet, a quick one flicked on; a defender clears. HQ: the spread factor on the header against a foot strike, and the pace cap (m/s) */
  const HQ = { power: { e: 5, v: 19 }, placed: { e: 4, v: 13.5 }, flick: { e: 1.6, v: 15 }, cushion: { e: 1.2, v: 7 }, clear: { e: 2.4, v: 22 } };
  function headType(o) { if (o.def) return 'clear'; if (o.shot) return o.dist < 9 ? 'placed' : 'power'; return (o.speed || 0) < 13 ? 'cushion' : 'flick'; }
  /* an aerial duel (M3b layer 6): two men under one ball. Each brings the height he reached (jump and timing, aerial above), his mass for
     the shoulder and the better position (how much nearer the ball he is, m). The chance the first wins, a logistic on the gap */
  const DU = { top: 2.4, mass: .018, pos: 1.2 };
  function duel(a, b) { const z = DU.top * (a.top - b.top) + DU.mass * (a.mass - b.mass) + DU.pos * (b.d - a.d); return 1 / (1 + Math.exp(-z)); }
  /* shielding and contact (M3b layer 7): a tackle from behind has his body between it and the ball; a heavier man holds the shoulder.
     cos is the defender's bearing against the carrier's run (1 straight ahead, -1 behind); ma, md the masses. A factor on the tackle chance */
  const SH = { base: .86, ang: .28, mass: .012 };
  function shield(o) { const c = o.cos == null ? 0 : o.cos, f = SH.base + SH.ang * c, m = Math.max(.75, Math.min(1.25, 1 - SH.mass * ((o.ma || 75) - (o.md || 75)))); return f * m; }
  const API = { shield, SH, duel, DU, aerial, headType, HQ, skel, surface, SQ, hash, G, C, BRAKE, LAT, SURF, surf, AVG, profile, agent, setGoal, step, reachDist, reachTime, simReach, gait, lean, dribble, dribblePlan, dribbleAt, carryPt, touch, dirCap, mexp, hyp };
  root.KickPhys = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
