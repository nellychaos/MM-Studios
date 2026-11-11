// Scout Kick sim: the line the player draws is an intent, not a rail. strike() reads the line (its start, end, bend and how fast it
// was drawn) and picks the technique and the strike a real player would make: instep curl, outside of the boot, driven, a ground
// pass, a lofted ball or a chip. fly() then plays that strike with real ball physics (drag with the drag crisis, Magnus lift from
// spin, wind, bounce, grass roll) against players who move: defenders react, close and intercept, teammates make their runs, the
// keeper sets and dives. A line no real strike can follow is not followed: the spin and pace stop at what a foot can give.
// A fixed 120 Hz step, only + - * / and Math.sqrt (exact in IEEE 754) and a fixed Taylor series for trig, so the browser and the
// server replay agree to the last bit. Plain JS, no DOM. Browser global: window.KickSim. Node: require('./sim.js').
// Frame: x across the pitch (0 = the goal's centre), y up, z toward the goal; the goal line is z = 0.
// A line: { pts: [[x, z], ...] metres, ms: how long it took to draw }.
(function (root) {
  const PH = typeof module !== 'undefined' ? require('./physics.js') : root.KickPhys, LY = (typeof module !== 'undefined' ? require('./layers.js') : (root.KickLayers || { F: {} })).F;
  const DT = 1 / 120, G = 9.81, R = 0.11, M = 0.43, A = Math.PI * R * R, RHO = 1.2, KA = 0.5 * RHO * A / M;
  const GOAL = { w: 7.32, h: 2.44, post: 0.06 }, MAXLEN = 60, MAXPTS = 120;
  // what a foot can do: the most spin (rad/s) and pace (m/s) for each technique, and the launch angle (rad)
  const TECH = {
    pass:    { name: 'Side foot',  el: 0.02, spin: 14, vmax: 24, top: 4.5 },
    driven:  { name: 'Driven',     el: 0.10, spin: 12, vmax: 33, top: 0.5 },
    instep:  { name: 'Curled',     el: 0.24, spin: 70, vmax: 28, top: 0.15 },
    outside: { name: 'Outside of the boot', el: 0.15, spin: 42, vmax: 27, top: 0.1 },
    lofted:  { name: 'Lofted',     el: 0.42, spin: 45, vmax: 30, top: -0.2 },
    chip:    { name: 'Chipped',    el: 0.62, spin: 25, vmax: 20, top: -0.9 },
  };
  const PI = 3.141592653589793;
  function msin(x) { x = x - 2 * PI * Math.floor(x / (2 * PI) + 0.5); let t = x, s = x; for (let n = 1; n < 14; n++) { t = -t * x * x / ((2 * n) * (2 * n + 1)); s += t; } return s; }
  const mcos = x => msin(x + PI / 2);
  function matan(y, x) { // atan2 by series on a reduced argument
    if (x === 0 && y === 0) return 0; const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y, sw = ay > ax, t0 = sw ? ax / ay : ay / ax;
    const red = t0 > 0.4142135623730951, t = red ? (t0 - 1) / (t0 + 1) : t0; let s = 0, p = t; for (let n = 0; n < 40; n++) { s += p / (2 * n + 1) * (n % 2 ? -1 : 1); p *= t * t; }
    let a = (red ? PI / 4 : 0) + s; if (sw) a = PI / 2 - a; if (x < 0) a = PI - a; return y < 0 ? -a : a; }
  const cm = v => Math.round(v * 100) / 100, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // the drag crisis: Cd 0.45 slow, 0.22 fast (wind-tunnel data for a panelled ball); Magnus lift saturates near 0.32
  // the crisis sits at Re about 2.2e5 to 3.5e5 for a modern 32 to 20 panel ball (Asai 2007, Goff and Carre 2009): 10 to 16 m/s at D = 0.22 m
  function cd(v) { if (v < 10) return 0.47; if (v > 16) return 0.2; const u = (v - 10) / 6; return 0.47 - 0.27 * u * u * (3 - 2 * u); }
  const cl = S => (S > 0.4 ? 0.32 : 0.8 * S);
  function clean(line) { const out = []; let len = 0;
    for (const p of (line && line.pts) || []) { const q = [cm(+p[0] || 0), cm(+p[1] || 0)], l = out[out.length - 1];
      if (l) { const d = Math.sqrt((q[0] - l[0]) * (q[0] - l[0]) + (q[1] - l[1]) * (q[1] - l[1])); if (d < 0.25) continue; if (len + d > MAXLEN) break; len += d; }
      out.push(q); if (out.length >= MAXPTS) break; }
    return { pts: out, len, ms: clamp(Math.round(+(line && line.ms) || 600), 80, 4000), aim: aimOf(line && line.aim) }; }
  // the aimed ball (the pull back control): a vector from the ball, a curve from -1 (curls left to right... the sign of the bend) to 1, and a type
  const TYPES = ['auto', 'ground', 'through', 'driven', 'lofted', 'chip', 'carry', 'shot'];
  function aimOf(A) { if (!A || typeof A !== 'object') return null; let dx = +A.dx || 0, dz = +A.dz || 0; const L = Math.sqrt(dx * dx + dz * dz), cap = MAXLEN - 0.1;
    if (L > cap) { dx *= cap / L; dz *= cap / L; } return { dx: cm(dx), dz: cm(dz), curve: cm(clamp(+A.curve || 0, -1, 1)), type: TYPES.includes(A.type) ? A.type : 'auto' }; }
  // ---- the ball in flight with no one in the way: used by strike() to fit the strike, and by fly() step by step ----
  // the ball: in the air drag, Magnus and wind, and the spin decays with airspeed (air torque); at a bounce an impulse with restitution and
  // Coulomb friction on the contact point (a hollow sphere, I = 2/3 m R2: a skid kills 40 percent of the contact slip at most); on the
  // ground it skids (sliding friction) until the contact point stops slipping, then rolls against grass rolling resistance. b.sf: the pitch
  const KI = 1.5; // m R2 / I for a thin shell
  function contact(b, sf, J) { // J: the most friction impulse per unit mass available; returns true once rolling
    const cx = b.v[0] + R * b.w[2], cz = b.v[2] - R * b.w[0], cs = Math.sqrt(cx * cx + cz * cz); if (cs < 1e-6) return true;
    const full = cs / (1 + KI), j = J < full ? J : full, dx = -cx / cs * j, dz = -cz / cs * j;
    b.v[0] += dx; b.v[2] += dz; b.w[0] += -KI * dz / R; b.w[2] += KI * dx / R; return j >= full; }
  function step(b, wind) { const sf = b.sf || PH.SURF.dry;
    if (b.p[1] > R + 1e-6 || b.v[1] > 0) {
      const rx = b.v[0] - wind[0], ry = b.v[1], rz = b.v[2] - wind[1], sp = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1e-9, fd = KA * cd(sp) * sp;
      const W = b.w, wm = Math.sqrt(W[0] * W[0] + W[1] * W[1] + W[2] * W[2]); let mx = 0, my = 0, mz = 0;
      if (wm > 1e-6) { const cx = W[1] * rz - W[2] * ry, cy = W[2] * rx - W[0] * rz, cz = W[0] * ry - W[1] * rx, c = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1e-9, f = KA * cl(R * wm / sp) * sp * sp / c; mx = cx * f; my = cy * f; mz = cz * f; }
      b.v[0] += (-fd * rx + mx) * DT; b.v[1] += (-fd * ry + my - G) * DT; b.v[2] += (-fd * rz + mz) * DT;
      const dk = 1 - (0.01 + 0.0035 * sp) * DT; for (let i = 0; i < 3; i++) b.w[i] *= dk;
    } else {
      const sp = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]); if (sp < 0.05) { b.v[0] = b.v[2] = 0; b.rest = true; return; }
      if (!b.roll) b.roll = contact(b, sf, sf.mus * G * DT);
      if (b.roll) { // rolling: grass resistance plus air drag; the contact point stays locked (the spin follows the speed); side spin bites a little into a swerve
        const crr = sf.crrSlow != null ? sf.crr + (sf.crrSlow - sf.crr) * Math.max(0, Math.min(1, (8 - sp) / 5)) : sf.crr; /* full grip under 3 m/s, the pass-speed crr above 8 m/s */
        const dec = (crr * G + KA * cd(sp) * sp * sp) * DT, k = sp > dec ? (sp - dec) / sp : 0, sw = b.w[1] * 0.0009 * DT;
        const vx = b.v[0] * k, vz = b.v[2] * k; b.v[0] = vx - vz * sw; b.v[2] = vz + vx * sw; b.w[0] = b.v[2] / R; b.w[2] = -b.v[0] / R; b.w[1] *= 1 - 1.5 * DT; }
      else { const d = KA * cd(sp) * sp * DT, k = sp > d ? (sp - d) / sp : 0; b.v[0] *= k; b.v[2] *= k; }
      b.v[1] = 0;
    }
    b.p[0] += b.v[0] * DT; b.p[1] += b.v[1] * DT; b.p[2] += b.v[2] * DT;
    if (b.p[1] < R) { b.p[1] = R; if (b.v[1] < 0) { const vy = -b.v[1], e = sf.e * (1 - 0.12 * (vy > 8 ? 1 : vy / 8)); b.v[1] = vy > 1.0 ? vy * e : 0; b.roll = false;
        contact(b, sf, sf.mus * (1 + e) * vy); b.w[1] *= 0.85; b.bounces = (b.bounces || 0) + 1; } }
  }
  function launch(from, yaw, el, v, side, top, wet) { const ce = mcos(el), se = msin(el), ca = mcos(yaw), sa = msin(yaw);
    return { p: [from[0], R, from[1]], v: [v * ce * sa, v * se, v * ce * ca], w: [top * ca, side, -top * sa], bounces: 0, sf: wet ? PH.SURF.wet : PH.SURF.dry }; }
  // ---- the strike: what the line asks for ----
  /* a ball to a teammate's feet, as opposed to a ball into a run or into space. timed() plays a ground through after a called run
     (its type is ground, the lead is 6 m), so the intended landing sits ahead of the runner, not at anyone's feet. ty === 'through' would miss that. */
  function feetOf(W, from, line) {
    const LP = line && line.pts && line.pts[line.pts.length - 1], none = { at: false, short: false };
    if (!LP) return none;
    const passLen = Math.sqrt((LP[0] - from[0]) * (LP[0] - from[0]) + (LP[1] - from[1]) * (LP[1] - from[1]));
    const mates = (W && W.mates) || []; let at = false;
    for (let i = 0; i < mates.length; i++) {
      if (i === (W && W.passer)) continue;
      const m = mates[i], mx = m[0] != null ? m[0] : m.x, mz = m[1] != null ? m[1] : m.z;
      if ((LP[0] - mx) * (LP[0] - mx) + (LP[1] - mz) * (LP[1] - mz) < 3.5 * 3.5) { at = true; break; }
    }
    return { at, short: at && passLen < 15 };
  }
  function strike(from, line, wind = [0, 0], wet = false, toFeet = false) {

    const L = clean(line), P = [from.slice(), ...L.pts.slice(1)]; if (P.length < 2) return null;
    const T = P[P.length - 1], cx = T[0] - from[0], cz = T[1] - from[1], chord = Math.sqrt(cx * cx + cz * cz); if (chord < 1.5) return null;
    let arc = 0; for (let i = 1; i < P.length; i++) arc += Math.sqrt((P[i][0] - P[i - 1][0]) ** 2 + (P[i][1] - P[i - 1][1]) ** 2);
    // the start of the line (its first 3 m) against the chord: half the bend of a curled ball
    let k = 1, acc = 0; while (k < P.length - 1 && acc < 3) { acc += Math.sqrt((P[k][0] - P[k - 1][0]) ** 2 + (P[k][1] - P[k - 1][1]) ** 2); if (acc < 3) k++; }
    const AIM = L.aim, yawC = matan(cx, cz); let yawS = matan(P[k][0] - from[0], P[k][1] - from[1]); if (AIM) yawS = yawC + AIM.curve * 0.32; let bend = yawS - yawC; if (bend > PI) bend -= 2 * PI; if (bend < -PI) bend += 2 * PI;
    const vd = AIM ? 0 : arc / (L.ms / 1000);  // how fast it was drawn, metres of pitch a second
    const shot = T[1] > -0.5 || !!(AIM && AIM.type === 'shot'), curl = bend > 0.06 || bend < -0.06;
    // technique: a slow line goes in the air (short and slow is a chip); a bend is curled, with the inside of the right foot for a ball
    // that curls left (bend > 0 starts right of the chord) and the outside for one that curls right; a fast straight shot is driven
    // Shot is the explicit strike at goal: same weight and contact as a driven ball, still curled when the pull bends
    const tyIn = AIM && AIM.type === 'shot' ? 'driven' : (AIM && AIM.type), ty = AIM ? (tyIn === 'auto' ? (shot ? 'driven' : chord > 32 ? 'lofted' : 'ground') : tyIn) : null;
    const air = AIM ? ty === 'lofted' || ty === 'chip' : vd < 11, id = AIM ? (air ? ty : ty === 'driven' ? 'driven' : curl ? (bend > 0 ? 'instep' : 'outside') : 'pass')
      : air ? (chord < 24 && vd < 7 ? 'chip' : 'lofted') : curl ? (bend > 0 ? 'instep' : 'outside') : shot || vd > 34 ? 'driven' : 'pass', tech = TECH[id];
    // the weight asked for: arrival pace from the draw speed (a ground pass), or the carry to the end of the line (in the air)
    let arrive = AIM ? (ty === 'through' ? 11 : ty === 'driven' ? 15 : 9) : clamp((vd - 8) * 0.45, 2.5, 22); if (!shot && toFeet) arrive = Math.min(arrive, 6.0); /* a short ground ball to a teammate's feet is weighted so he can take it; a ball into a run or into space keeps its ordinary weight */
    let yaw = curl ? yawS : yawC, side = 0, v = clamp(chord * 0.9 + 4, 6, tech.vmax), el = id === 'lofted' ? clamp(tech.el + (chord - 25) * .012, tech.el, .6) : tech.el, /* a long lofted ball goes up more (about 30 deg at 33 m) so it clears a man in line */ best = null;
    const spinOf = s => clamp(s, -tech.spin, tech.spin);
    for (let it = 0; it < 14; it++) {
      const b = launch(from, yaw, el, v, side, tech.top * v, wet), wn = wind; let n = 0, reached = false, arr = 0, lat = 0, land = -1;
      for (; n < 120 * 8; n++) { step(b, wn); const dx = b.p[0] - from[0], dz = b.p[2] - from[1], along = (dx * cx + dz * cz) / chord;
        if (land < 0 && b.bounces) land = along;
        if (air ? b.bounces : along >= chord) { reached = true; lat = (-dx * cz + dz * cx) / chord; arr = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]); break; } if (b.rest) break; }
      if (!reached) { v = clamp(v * 1.12, 4, tech.vmax); continue; }
      best = { yaw, side, v, el, lat, arr };
      // lateral miss: a curled ball changes its spin, a straight one its aim; then pace (or carry for a ball in the air)
      if (curl) { const ns = side + lat * 3.2 * (v > 10 ? 25 / v : 2.5); side = spinOf(ns);
        // past the most spin the foot can give, the player opens up his aim, but only so far: a line bent beyond that is not met
        if (ns !== side) { let y2 = yaw + lat / chord * 0.5; const lo = yawS < yawC ? yawS : yawC + (yawS - yawC) * 0.6, hi = yawS < yawC ? yawC + (yawS - yawC) * 0.6 : yawS; yaw = clamp(y2, lo, hi); } }
      else yaw = yaw + lat / chord;
      if (air) { if (land > 0) v = clamp(v * Math.sqrt(chord / land) , 4, tech.vmax); } else if (!shot) v = clamp(v + (arrive - arr) * 0.7, 4, tech.vmax); else v = clamp(v + (arrive + 4 - arr) * 0.6, 4, tech.vmax);
    }
    if (!best) best = { yaw, side, v, el };
    return { tech: id, name: tech.name, yaw: best.yaw, side: best.side, v: best.v, el: best.el, top: tech.top * best.v, bend: cm(bend), vd: cm(vd), arrive: cm(arrive), target: T, clamped: (best.side === tech.spin || best.side === -tech.spin || best.v === tech.vmax) };
  }
  // ---- the ball played against the players. W: { mates: [{ x, z, run: [dx, dz] }], defs: [[x, z]], keeper: { x, z }, wind } ----
  const DEF = { react: 0.25, speed: 6.5, leash: 7, reach: 0.75, head: 2.0, block: 1.3 }, KEEP = { react: 0.22, set: 3.2, acc: 9, push: 0.1, dive: 4.2, reach: 0.8, diveReach: 1.2, top: 2.35 };
  /* the keeper on a body model: he shuffles with a side step (accelerates at 9 m/s2 to 3.2 m/s, the side shuffle cap), and a dive is a
     push off (0.12 s planted) then a launch at up to 4.2 m/s that the fall bleeds away; his hands reach out from 0.9 m to 1.4 m over the
     first quarter second. Lateral COM speed in elite dives is about 3 to 4.5 m/s and the push off 0.1 to 0.2 s (Spratford 2009, Ibrahim 2019) */
  /* the ball's path from now: a copy stepped for 2.4 s, kept every 0.05 s as [x, y, z, t] */
  function predict(b, wind) { const c = Object.assign({}, b, { p: b.p.slice(), v: b.v.slice(), w: b.w.slice() }), out = []; for (let n = 1; n <= 288; n++) { if (!c.rest) step(c, wind); if (n % 6 === 0) out.push([c.p[0], c.p[1], c.p[2], n * DT, Math.sqrt(c.v[0] * c.v[0] + c.v[1] * c.v[1] + c.v[2] * c.v[2])]); } return out; }
  /* one receiver's plan: the earliest predicted spot (ball under 1.9 m) he can reach before it with his body model; he runs there and
     arrives slowed (the agent's braking), so a ball behind him means brake, plant, turn and collect, a ball ahead means he meets it
     in stride, an underhit ball brings him short. An overhit ball he chases to where it will stop if he can get there in time, else he
     pulls up. He only commits while the plan is worth it: if the ball's spot is more than 14 m off his line he keeps his run */
  function receive(m, i, t, W, PP, SF, travelled) {
    if (!m.A) { const q0 = W.mateAt(i, t - DT), q1 = W.mateAt(i, t); m.A = PH.agent(q1[0], q1[1], Object.assign({}, (W.ap && W.ap[i]) || PH.AVG, { react: 0 }), { v: [(q1[0] - q0[0]) / DT, (q1[1] - q0[1]) / DT] }); m.A.goal = q1.slice(); m.A.arrive = true;
      let dmin = 1e9; for (const q of PP) { const e = (q[0] - q1[0]) * (q[0] - q1[0]) + (q[2] - q1[1]) * (q[2] - q1[1]); if (e < dmin) dmin = e; } const fwd = PP.length > 1 && PP[PP.length - 1][2] > PP[0][2] + 8; m.inv = dmin < (fwd ? 900 : 196); m.fwd = fwd; m.plan = null; }
    if (!m.inv) { const q = W.mateAt(i, t), q0 = W.mateAt(i, t - DT); m.A.p = q.slice(); m.A.v = [(q[0] - q0[0]) / DT, (q[1] - q0[1]) / DT]; m.x = q[0]; m.z = q[1]; return; }
    /* of the spots he can reach, the earliest, unless one in the next 0.6 s is a much easier touch (a dropping ball let down to the
       chest or foot, or taken after its bounce; a ball on the ground he takes at once): he picks the easiest of those, earlier ones winning ties */
    if (!m.plan || m.planT !== PP) { m.planT = PP; let best = null, bt = 1e9, t1 = 1e9; for (const q of PP) { if (q[3] > t1) break; if (q[1] > 1.9) continue; const ta = PH.reachTime(m.A.P, m.A.p, m.A.v, [q[0], q[2]], .5, SF, 4); if (ta <= q[3] - (t - (PP.t0 || t))) { if (t1 > 1e8) { t1 = q[3] + .6; if (q[1] < .5) { best = q; break; } } const e = PH.touch({ speed: q[4], height: q[1] }) + .05 * (q[3] - (t1 - .6)); if (e < bt - 1e-9) { bt = e; best = q; } } }
      if (!best) { const L = PP[PP.length - 1], ta = PH.reachTime(m.A.P, m.A.p, m.A.v, [L[0], L[2]], .5, SF, 6); best = ta < (m.fwd ? 5.5 : 3.5) ? L : null; }
      m.plan = best ? [best[0], best[2]] : [m.A.p[0] + m.A.v[0] * .4, m.A.p[1] + m.A.v[1] * .4]; m.give = !best; }
    PH.setGoal(m.A, m.plan, { now: true, arrive: true }); PH.step(m.A, DT, SF); m.x = m.A.p[0]; m.z = m.A.p[1]; }
  /* a ball behind him: a defender facing the other way (his own goal, or caught flat facing up the pitch as a runner goes past) must turn before
     he can run onto it. The body turns at about 7 rad/s standing, slower at speed; a ball within 60 degrees of where he faces costs nothing */
  function turnCost(A, x, z) { const dx = x - A.p[0], dz = z - A.p[1], dl = Math.sqrt(dx * dx + dz * dz); if (dl < 1.2) return 0; const sp0 = Math.sqrt(A.v[0] * A.v[0] + A.v[1] * A.v[1]), F = sp0 > 1.5 ? [A.v[0] / sp0, A.v[1] / sp0] : A.f0; if (!F) return 0; const c = (F[0] * dx + F[1] * dz) / dl, a = matan(Math.sqrt(Math.max(0, 1 - c * c)), c) - TC.a; if (a <= 0) return 0;
    const sp = Math.sqrt(A.v[0] * A.v[0] + A.v[1] * A.v[1]), w = TC.w - 2 * Math.min(1, sp / (A.P.vmax || 8.6)); return a / w; }
  /* shot shaping under the shoterr layer: ang is the extra spray at the tightest angle (the goal mouth under a0 radians), ftv the pace a first time
     strike loses met fully across the body, ftw on the weak foot, pv the pace a set strike loses with a man inside 2 m.
     A set strike also loses a little pace with range (closer shots keep more), so the keeper's dive is unchanged but mid and long set shots are more saveable. */
  const CALLB = .5; /* a called runner who has read the held aim arrives side on, not with his back to the ball */
  const SH = { ang: .7, a0: .42, ftv: .20, ftw: .05, pv: .06 };
  const SPREAD = [{ BA: .4, FA: .7, FV: .03, FW: .15, CS: .2, FM: .15 }, { BA: .6, FA: .85, FV: .038, FW: .15, CS: .21, FM: .17 }]; // balance and first time strike spread: calm, and the shoterr layer (box shots stay close; range and pressure still open them up)
  const KPS = .15; // the keeper's power step into a dive on a long flight
  const TC = { a: .8, w: 5.5 }, PE = 1, TA = .28, TP = .15, TH = 0, PCW = .25;
  function fly(W, from, line, o = {}) {
    const feet = feetOf(W, from, line), toFeet = feet.short; const S = strike(from, line, W.wind || [0, 0], !!W.wet, toFeet); if (!S) return { kind: 'none', path: [] }; let dfl = null; const DFL = 1; const touches = [], HS = (Math.round(S.yaw * 1e6) * 2654435761 + Math.round(S.v * 1000) * 40503 + Math.round((S.el || 0) * 1e4)) >>> 0;
    /* the passer's card: execution error on the line (a hash of the strike, so the same pass always errs the same way), more when it
       falls to his weaker foot, and how much bend he can put on it */
    const pp = W.ap && W.passer != null && W.ap[W.passer]; if (pp && pp.perr) { const hk = (Math.round(S.yaw * 1e6) * 2654435761 + Math.round(S.v * 1000) * 40503 + Math.round(from[0] * 100) * 69069) >>> 0, hu = PH.hash ? PH.hash(hk) : .5, hw = PH.hash ? PH.hash((hk + 7) >>> 0) : 1;
      const { BA, FA, FV, FW, CS, FM } = SPREAD[LY.shoterr ? 1 : 0], K = W.skel, SS = PH.surface({ use: 'strike', tech: S.tech, strong: K ? K.strong : hw >= .3, outside: K ? Math.abs(K.lat) < .3 : false }), wf0 = (K ? !K.strong : hw < .3) ? 1 + (5 - (pp.weak || 3)) * .15 : 1, wf = (SS.s === 'outside' ? Math.min(wf0, SS.q) : wf0) * (SS.s === 'inside' ? SS.q : 1); S.surf = SS.s; /* balance and the first time strike (M3b layers 3, 4): an unset body and a ball taken on the turn, hard, on the weak foot, spread the strike */ const BF = K && K.bal != null ? 1 + BA * (1 - K.bal) : 1, FT = K && K.ft ? 1 + FA * K.ft.ang / Math.PI + FV * Math.max(0, K.ft.vin - 12) + (K.strong ? 0 : FW) : K && K.bal != null && S.target && S.target[1] > 0 ? 1 - CS * K.bal : 1, wfb = wf * BF * FT; S.bal = K ? K.bal : 1; S.first = !!(K && K.ft); let dn = 9; for (const d of (W.defs || [])) { const e = Math.sqrt((d[0] - from[0]) * (d[0] - from[0]) + (d[1] - from[1]) * (d[1] - from[1])); if (e < dn) dn = e; }
      /* a man closing him down: up to four times the error inside 1 m, none beyond 4 m; shots feel pressure a touch earlier */
      const pf = dn < 4 ? 1 + 3 * (4 - (dn < 1 ? 1 : dn)) / 3 : 1; const shot = S.target && S.target[1] > 0, pfS = LY.shoterr && shot && dn < 4.5 ? 1 + 1.6 * (4.5 - (dn < 1 ? 1 : dn)) / 3.5 : pf;
      const dist0 = Math.sqrt((S.target[0] - from[0]) * (S.target[0] - from[0]) + from[1] * from[1]); let er = !shot ? pp.perr : LY.shoterr ? (.42 + (dist0 > 20 ? .5 : dist0 > 16.5 ? .28 : dist0 > 12 ? .14 : 0)) * (pp.serr || .03) * (1 + dist0 / 22) : .7 * (pp.serr || .03) * (1 + dist0 / 20); if (shot && LY.shoterr && !(K && K.ft)) er *= 1.35; /* a set strike still sprays; the old cap kept too many of them on target */ const hd = !!(shot && K && K.ft && K.ft.hd), erH = (LY.shoterr ? .58 : .7) * (pp.serr || .03) * (1 + dist0 / 20), erS = hd ? erH : er, pfH = hd ? pf : pfS; /* headers keep the old spread; the range tilt and early pressure are for foot strikes */
      /* a shot: the striker's finishing error grows with distance; it can go wide or over */ const BFh = hd ? 1 + .4 * (1 - K.bal) : BF, FTh = hd ? 1 + .7 * K.ft.ang / Math.PI + .03 * Math.max(0, K.ft.vin - 12) + (K.strong ? 0 : .15) : FT; /* headers: the pre-slice body spread */ const y0 = S.yaw, e0 = S.el; /* the angle he sees: from a tight angle the goal mouth is a sliver and the strike opens up; a shot across the face from wide sprays more */ const foot = shot && !hd && LY.shoterr, gA = foot ? Math.abs(matan(GOAL.w / 2 - from[0], -from[1]) - matan(-GOAL.w / 2 - from[0], -from[1])) : 1, aF = foot ? 1 + SH.ang * clamp((SH.a0 - gA) / (SH.a0 - .1), 0, 1) : 1; S.gA = cm(gA); S.yaw += erS * (hd ? wf * BFh * FTh : wfb) * (shot ? pfH : pf) * aF * (2 * hu - 1); if (shot) S.el += erS * pfH * Math.sqrt(BFh * FTh) * Math.sqrt(aF) * (2 * PH.hash((hk + 13) >>> 0) - 1); /* first time: a ball met across the body, or on the weak foot, comes off with less pace; aligned and on the strong foot it keeps its pace. A man on him takes a little off a set strike too */ if (foot && K && K.ft) S.v *= 1 - SH.ftv * clamp(K.ft.ang / (PI / 2), 0, 1) - (K.strong ? 0 : SH.ftw); else if (foot && dn < 2) S.v *= 1 - SH.pv * (2 - (dn < .5 ? .5 : dn)) / 1.5; if (foot && !(K && K.ft) && dist0 > 16.5) S.v *= .75; else if (foot && dist0 <= 16.5) S.v *= .88; /* a set strike from outside the box is slower; any foot strike from inside is a touch slower, so more are saved without a spray change */ /* a first time ball taken across the body, hard, or on the weak foot is mis hit more often: a scuffed strike, off pace (M3b layer 4) */ if (shot && K && K.ft && !K.ft.hd && PH.hash((hk + 29) >>> 0) < FM * (.35 + K.ft.ang / Math.PI) * Math.max(.6, K.ft.vin / 12) * (K.strong ? 1 : 1.4) * (2 - (K.bal || 1))) { S.v *= .75; S.el *= .6; S.yaw += (PH.hash((hk + 31) >>> 0) - .5) * .22; S.mis = true; } /* a committed, on balance foot shot from inside or near the box stays on target or close; long shots and first time balls can still miss */ if (shot && !hd && LY.shoterr && !(K && K.ft) && (K && K.bal != null ? K.bal : 1) > .7 && dist0 <= 16.5) { const capY = (dist0 <= 12 ? .12 : .16) * aF, capE = (dist0 <= 12 ? .08 : .10) * Math.sqrt(aF); S.yaw = y0 + Math.max(-capY, Math.min(capY, S.yaw - y0)); S.el = e0 + Math.max(-capE, Math.min(capE, S.el - e0)); } /* a headed shot (M3b layer 5): placed near goal, powered farther out; off the head it is slower and wider than off the foot */ if (shot && K && K.ft && K.ft.hd) { const ht = PH.headType({ shot: 1, dist: Math.sqrt(from[0] * from[0] + from[1] * from[1]) }), q = PH.HQ[ht]; S.yaw += erH * (q.e - 1) * pf * (2 * hu - 1); S.el = Math.min(S.el, .12) + erH * q.e * (2 * PH.hash((hk + 37) >>> 0) - 1); S.v = Math.min(S.v, q.v); S.surf = 'head'; S.head = ht; } S.v *= 1 + pp.perr * pf * (2 * PH.hash((hk + 11) >>> 0) - 1) * 4; if (pp.curve) S.side *= pp.curve; }
    const b = launch(from, S.yaw, S.el, S.v, S.side, S.top, !!W.wet), wind = W.wind || [0, 0], path = o.path ? [b.p.slice()] : null;
    const SF = W.wet ? PH.SURF.wet : PH.SURF.dry, defs = (W.defs || []).map((d, j) => { const A = PH.agent(d[0], d[1], (W.dp && W.dp[j]) || { vmax: 8.6, a0: 9.8, react: DEF.react }, { v: W.dv && W.dv[j] ? W.dv[j] : [0, 0], }); A.goal = [d[0], d[1]]; A.f0 = W.dh && W.dh[j]; return { x: d[0], z: d[1], x0: d[0], z0: d[1], wall: !!d[2], A }; }), mates = (W.mates || []).map(m => ({ x: m[0], z: m[1], run: m[2] ? [m[2], m[3]] : [0, 0] }));
    const KP = W.kp || {}, KR = KP.kreact || KEEP.react, KD = KP.kspeed || KEEP.dive, KDR = KP.kdive || KEEP.diveReach, K = W.keeper ? { x: W.keeper.x, x0: W.keeper.x, z: W.keeper.z, dive: 0, vx: 0 } : null; let out = null, t = 0, pz = b.p[2], maxY = R, travelled = 0; const LP = line && line.pts && line.pts[line.pts.length - 1], passLen = LP ? Math.sqrt((LP[0] - from[0]) * (LP[0] - from[0]) + (LP[1] - from[1]) * (LP[1] - from[1])) : 99; /* intended pass length, not how far the ball has already rolled */
    // pro mode (W.chase): the mate best placed for a ball into space reads it and goes to meet it
    let PP = null, ppT = -1, ppB = 0;
    for (let n = 0; n < 120 * 8 && !out; n++) { t = (n + 1) * DT; const px = b.p[0]; pz = b.p[2]; step(b, wind); if (b.p[1] > maxY) maxY = b.p[1];
      travelled += Math.sqrt((b.p[0] - px) * (b.p[0] - px) + (b.p[2] - pz) * (b.p[2] - pz)); if (path) path.push(b.p.slice()); if (o.track) o.track.push(mates.map(m => [m.x, m.z]));
      const bx = b.p[0], by = b.p[1], bz = b.p[2];
      // teammates make their runs (a set run over 2 s from the strike), and take a ball that reaches them at a weight they can control
      /* receiving is reactive: once a mate has seen the ball go (his reaction), he drops his scripted run and becomes a body chasing the
         best intercept on the ball's predicted path, re-planned as it slows and bounces (see receive below) */
      if ((W.mateAt || defs.length) && (!PP || t - ppT >= .25 || b.bounces !== ppB)) { PP = predict(b, wind); PP.t0 = t; ppT = t; ppB = b.bounces; }
      for (let i = 0; i < mates.length; i++) { const m = mates[i]; if (W.mateAt) { if (i !== W.passer && (m.A || t >= ((W.ap && W.ap[i] && W.ap[i].react) || .25))) receive(m, i, t, W, PP, SF, travelled); else { const q = W.mateAt(i, t); m.x = q[0]; m.z = q[1]; } if (i === W.passer) continue; } else if (i === W.passer) { if (t < 2) { m.x += m.run[0] / 2 * DT; m.z += m.run[1] / 2 * DT; } continue; } else if (t < 2) { m.x += m.run[0] / 2 * DT; m.z += m.run[1] / 2 * DT; }
        if (travelled > 2) { const ex = bx - m.x, ez = bz - m.z, sp = Math.sqrt(b.v[0] * b.v[0] + b.v[1] * b.v[1] + b.v[2] * b.v[2]);
          if (by > 1.9 && m.air == null) { const ap = (W.ap && W.ap[i]) || {}; m.air = PH.aerial({ jump: ap.jump, read: ap.read, h: PH.hash((HS + i * 977 + 3) >>> 0) }); } /* a ball above his head: he reads it and jumps (M3b layer 5) */
          if (ex * ex + ez * ez < (W.mateAt ? 2.1 : 1.1) && by < (by > 1.9 ? m.air.top : 1.9)) {
            /* the first touch: pace, height, a ball from behind him on the run, a man on him (KickPhys.touch); past 1 it bounces off him */
            let back = 0; if (W.mateAt) { const q = W.mateAt(i, t + .1), rx = q[0] - m.x, rz = q[1] - m.z, rl = Math.sqrt(rx * rx + rz * rz), bl = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]) || 1; if (rl > .05) { const c = (rx * b.v[0] + rz * b.v[2]) / (rl * bl); back = c > 0 ? c : 0; } }
            let dn = 9; for (const d of defs) { const e = Math.sqrt((d.x - m.x) * (d.x - m.x) + (d.z - m.z) * (d.z - m.z)); if (e < dn) dn = e; }
            let face = 1, msp = 0; if (m.A) { const gl = Math.sqrt(m.x * m.x + m.z * m.z) || 1, bl = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]) || 1; face = -(m.A.h[0] * m.x + m.A.h[1] * m.z) / gl; msp = Math.sqrt(m.A.v[0] * m.A.v[0] + m.A.v[1] * m.A.v[1]);
              /* a ball from behind his body: he takes it across himself */ const cb = (m.A.h[0] * b.v[0] + m.A.h[1] * b.v[2]) / bl; if (cb > back) back = cb; } if (i === W.called && dn >= 3) back *= CALLB; /* he called for it and timed his run to it, so he arrives side on, not with his back to the pass; a man on him keeps the ordinary body */ if (t > ((W.ap && W.ap[i] && W.ap[i].react) || .25) && dn >= 3) back *= .55; /* once he has seen the ball, and no one is tight on him, he opens his body to it */
            const SU = PH.surface({ height: by, speed: sp, face: m.A ? -(m.A.h[0] * b.v[0] + m.A.h[1] * b.v[2]) / (Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]) || 1) : 1 }), ft = (m.A && m.A.P.ft) || (W.ap && W.ap[i] && W.ap[i].ft) || 1, tq0 = Math.round(SU.q * ft * (PH.touch({ speed: sp, height: by, back, pres: dn < 3 ? (3 - dn) / 3 : 0, wet: !!W.wet }) + (msp > 4 ? (msp - 4) * .04 : 0) + (dfl != null && t - dfl < .7 ? DFL : 0) + (by < .5 ? TA * clamp(((m.A ? Math.sqrt((b.v[0] - m.A.v[0]) * (b.v[0] - m.A.v[0]) + (b.v[2] - m.A.v[1]) * (b.v[2] - m.A.v[1])) : sp) - 9.5) / 6, 0, 1.6) + (dn < 5 ? TP * (1 - dn / 5) : 0) : TH)) * 1000) / 1000;
            const HT = SU.s === 'head' ? PH.headType({ speed: sp }) : null; let DW = 0; /* a man on him for a ball in the air: an aerial duel (M3b layer 6) */ if (by > 1.5) { const ap = (W.ap && W.ap[i]) || {}, me = m.air || (m.air = PH.aerial({ jump: ap.jump, read: ap.read, h: PH.hash((HS + i * 977 + 3) >>> 0) })); let dj = -1, de = 1.3; defs.forEach((d, j) => { const e = Math.sqrt((d.x - m.x) * (d.x - m.x) + (d.z - m.z) * (d.z - m.z)); if (e < de && t >= d.A.P.react) { de = e; dj = j; } });
              if (dj >= 0) { /* position: how far each man is off the ball's line, across it */ const hl = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]) || 1, off = (px, pz) => Math.abs(((px - bx) * b.v[2] - (pz - bz) * b.v[0]) / hl), d = defs[dj], da = d.air || (d.air = PH.aerial({ jump: d.A.P.jump, read: d.A.P.read, h: PH.hash((HS + dj * 6151 + 9) >>> 0) })), pA = PH.duel({ top: me.top, mass: (m.A && m.A.P.mass) || ap.mass || 75, d: off(m.x, m.z) }, { top: da.top, mass: d.A.P.mass || 75, d: off(d.x, d.z) });
                if (PH.hash((HS + i * 31 + dj * 131 + 77) >>> 0) >= pA) { touches.push({ t: cm(t), j: dj, kind: 'won', how: 'head', duel: 1, at: [cm(bx), cm(by), cm(bz)] }); out = { kind: 'won', by: [cm(d.x), cm(d.z)], j: dj, how: 'head', duel: 1 }; break; } DW = .15; } } const tqG = (by < .5 ? tq0 * (toFeet && maxY < 1.2 ? .50 : toFeet ? (travelled < 15 ? .75 : .90) : feet.at ? .90 : 1) : tq0) * (i === W.called && dn >= 3 ? .88 : 1); /* a short ground ball to a teammate's feet (it stays low, even after a small hop) is taken cleaner; a ball into a run or into space, and a take with a man on him, keep the ordinary first touch */ const tq = DW + (HT ? cm(tqG * (HT === 'cushion' ? 1 : 1.12) + (by > 1.9 && m.air ? 2.5 * Math.abs(m.air.e) : 0)) : tqG); out = tq > 1 ? { kind: 'heavy', to: i, touch: cm(tq), surf: SU.s, head: HT, duel: DW ? 1 : 0 } : { kind: 'pass', to: i, surf: SU.s, head: HT, duel: DW ? 1 : 0, at: [cm(m.x), cm(m.z)], pace: cm(sp), high: by > 1.1, touch: cm(tq), face: cm(face), run: cm(msp), away: face < -.3 }; break; } } }
      if (out) break;
      // defenders: hold shape until they read the pass, then close on where the ball will be in 0.35 s, never more than their leash from their spot
      /* defenders: bodies with their own reactions. The goal is where the ball will be in 0.35 s, never more than their leash from their spot;
         the jump from holding shape to that goal waits each man's reaction, then he accelerates, turns and brakes within his grip */
      /* each defender reads the same predicted path: the earliest spot inside his leash he can reach before the ball (re-planned as the
         prediction is), else the old shadow of where the ball will be in 0.35 s */
      for (let j = 0; j < defs.length; j++) { const d = defs[j]; if (!d.wall) { let gx = bx + b.v[0] * 0.35, gz = bz + b.v[2] * 0.35; const lx = gx - d.x0, lz = gz - d.z0, ll = Math.sqrt(lx * lx + lz * lz); if (ll > DEF.leash) { gx = d.x0 + lx / ll * DEF.leash; gz = d.z0 + lz / ll * DEF.leash; }
          if (PP && d.planT !== PP) { d.planT = PP; d.plan = null; for (const q of PP) { if (q[1] > DEF.head) continue; const ox = q[0] - d.x0, oz = q[2] - d.z0; if (ox * ox + oz * oz > DEF.leash * DEF.leash) continue; if (PH.reachTime(t < d.A.P.react ? Object.assign({}, d.A.P, { react: d.A.P.react - t }) : Object.assign({}, d.A.P, { react: 0 }), d.A.p, d.A.v, [q[0], q[2]], d.A.P.inter || DEF.reach, SF, 3) + (line.pts && line.pts[line.pts.length - 1][1] > -.5 || (S.target && S.target[1] > 0) ? 0 : turnCost(d.A, q[0], q[2])) <= q[3] - (t - PP.t0) - .15) { d.plan = [q[0], q[2]]; break; } } }
          /* he reads the ball once it is played: the earliest spot on its path he can reach; if there is none he recovers his shape, goal side of it */
          if (d.plan) { gx = d.plan[0]; gz = d.plan[1]; } else if (PP && t > d.A.P.react && !(S.target && S.target[1] > 0)) { const bd = Math.sqrt((bx - d.x) * (bx - d.x) + (bz - d.z) * (bz - d.z)); if (bd > 4) { gx = d.x0; gz = d.z0; } }
          PH.setGoal(d.A, [gx, gz], { look: [bx, bz], arrive: false }); PH.step(d.A, DT, SF); d.x = d.A.p[0]; d.z = d.A.p[1]; }
        const ex = bx - d.x, ez = bz - d.z; const jump = d.wall && t > 0.28 && t < 0.8 ? 0.35 : 0; const dr = (d.A.P.inter || DEF.reach) + (b.v[2] > 6 && bz < 0 && Math.abs(bx - b.v[0] * bz / b.v[2]) < 7 && !d.wall && by < 1.3 ? DEF.block * (t < .6 ? 1 : 0) : 0); /* a shot: a defender in its line throws his body or leg at it, a block lunge on top of his reach */ const pshot = S.target && S.target[1] > 0;
        if (pshot || d.wall) { if (ex * ex + ez * ez < dr * dr && by < DEF.head + jump) { out = { kind: 'won', by: [cm(d.x), cm(d.z)], j }; break; } continue; }
        /* a pass: his body must get to the ball. Leg reach by height (foot, knee, chest, head), a stretch past it and a slide on the ground;
           a fast ball or one at the edge of his reach is a deflection or a poor touch more often than a clean steal */
        const e = Math.sqrt(ex * ex + ez * ez); if (e > 2.1 || (d.cd && t < d.cd)) continue; /* a ball in the air with a mate under it too is a duel, settled at his touch (M3b layer 6) */ if (by > 1.5 && mates.some((m, i) => i !== W.passer && (bx - m.x) * (bx - m.x) + (bz - m.z) * (bz - m.z) < 2.6)) continue; const k0 = .9 + .3 * clamp(((d.A.P.inter || .78) - .66) / .24, 0, 1);
        const R = by < .5 ? k0 : by < .95 ? .7 * k0 : by < 1.5 ? .45 : by < (d.plan ? (d.air || (d.air = PH.aerial({ jump: d.A.P.jump, read: d.A.P.read, h: PH.hash((HS + j * 6151 + 9) >>> 0) }))).top : 1.9) ? .32 : 0, /* above 1.9 m only a man who read it and jumped (M3b layer 5) */ RS = by < .5 ? R + .35 : by < .95 ? R + .15 : R, RL = by < .3 && d.plan ? R + .8 : RS; if (!R || e > RL) continue;
        const sp = Math.sqrt(b.v[0] * b.v[0] + b.v[1] * b.v[1] + b.v[2] * b.v[2]), zone = e <= .6 * R ? 0 : e <= R ? 1 : e <= RS ? 2 : 3, hh = PH.hash((HS + j * 7919 + Math.round(t * 120) * 31) >>> 0), h2 = PH.hash((HS + j * 104729 + Math.round(t * 120) * 17 + 5) >>> 0);
        let pc = [.2, .5 * PCW, .14 * PCW, .3 * PCW][zone] * (by < .5 ? 1 : by < .95 ? .75 : by < 1.5 ? .55 : .4) * clamp(1 - (sp - 12) / 22, .3, 1), pm = [0, .1, .6, .45][zone]; const aim = d.plan && (d.plan[0] - bx) * (d.plan[0] - bx) + (d.plan[1] - bz) * (d.plan[1] - bz) < 2.25, ahead = b.v[0] * (d.x - from[0]) + b.v[2] * (d.z - from[1]) > 0, blk = (d.x - from[0]) * (d.x - from[0]) + (d.z - from[1]) * (d.z - from[1]) < 6.25 && zone < 3 && ahead, late = !blk && (t < d.A.P.react || (!aim && zone > 0 && sp > 9)); if (late && zone > 0) continue; if (late) pc *= .25; if (blk) pm = 0;
        d.cd = t + .45; const at = [cm(bx), cm(by), cm(bz)], how = zone === 3 ? 'slide' : zone === 2 ? 'stretch' : by > 1.5 ? 'head' : by > .95 ? 'chest' : by > .5 ? 'knee' : 'foot';
        if (toFeet) pc *= .50; /* a short ball to a teammate's feet is already there more often than it is a steal; a ball into a run keeps its ordinary intercept chance */ if (toFeet && mates.some((m, i) => i !== W.passer && (bx - m.x) * (bx - m.x) + (bz - m.z) * (bz - m.z) < e * e)) continue; /* a mate closer than the defender only shields a short ball to feet */ if (hh < pc) { touches.push({ t: cm(t), j, kind: 'won', how, at }); out = { kind: 'won', by: [cm(d.x), cm(d.z)], j, how }; break; }
        if (hh < pc + pm * (1 - pc)) { touches.push({ t: cm(t), j, kind: 'miss', how, at }); continue; }
        /* a deflection or a poor touch: the ball carries on, slower and off line */ const poor = sp > 17 && zone < 2 && h2 < .4, sl = poor || blk ? .1 + .12 * h2 : .15 + .3 * h2, ang = (h2 * 2 - 1) * (poor ? 2.8 : 2.2), ca = Math.cos(ang), sa = Math.sin(ang), vx = b.v[0], vz = b.v[2];
        b.v[0] = (vx * ca - vz * sa) * sl; b.v[2] = (vx * sa + vz * ca) * sl; b.v[1] = Math.abs(b.v[1]) * sl + (by > .5 ? 0 : h2 * 1.5); touches.push({ t: cm(t), j, kind: poor ? 'poor' : 'deflect', how, at }); PP = null; dfl = t; }
      if (out) break;
      // the keeper: sets on the line between the ball and the goal's centre, then reads the shot and dives at its crossing point
      if (K) { const tt = b.v[2] > 1 ? (K.z - bz) / b.v[2] : 9;
        const axk = K.pvx == null ? 0 : (b.v[0] - K.pvx) / DT; K.pvx = b.v[0];
        if (!K.dive) { let want; if (t > KR && tt < 3 && tt > 0) { want = bx + b.v[0] * tt + 0.5 * axk * tt * tt; const dx = want - K.x;
            // he shuffles across while he can, and goes down only when it is close and out of reach
            if (tt < 0.7 && (dx > 0.9 || dx < -0.9)) { K.dive = dx > 0 ? 1 : -1; K.t0 = t; /* with time on the flight he is set and takes a power step into the dive: up to KPS more dive speed as the flight left grows past .4 s */ const KDp = KD * (1 + KPS * clamp((tt - .4) / .3, 0, 1)); K.vx = clamp(dx / (tt > KEEP.push + .1 ? tt - KEEP.push : .1), -KDp, KDp); } }
          else want = K.x0;
          if (!K.dive) { const dx = clamp(want, -3.3, 3.3) - K.x, sv = K.sv || 0, stop = Math.sqrt(2 * KEEP.acc * (dx > 0 ? dx : -dx)), tv = clamp(dx > 0 ? stop : -stop, -KEEP.set, KEEP.set), dv = clamp(tv - sv, -KEEP.acc * DT, KEEP.acc * DT); K.sv = sv + dv; K.x += K.sv * DT; } }
        else if (t - K.t0 > KEEP.push) { K.x += K.vx * DT; K.vx *= t - K.t0 > KEEP.push + .45 ? 1 - 6 * DT : 1; /* airborne, his lateral speed holds until he lands */ } else K.x += (K.sv || 0) * DT;
        const ex = bx - K.x, ez = bz - K.z, rr = K.dive ? KEEP.reach + (KDR - KEEP.reach) * clamp((t - K.t0) / .25, 0, 1) : KEEP.reach; if (ex * ex + ez * ez < rr * rr && by < KEEP.top) { out = { kind: 'saved', dive: K.dive }; break; } }
      // the frame and the goal line
      if (pz < 0 && bz >= 0) { const inX = bx > -GOAL.w / 2 + R && bx < GOAL.w / 2 - R, inY = by < GOAL.h - R; out = { kind: inX && inY ? 'goal' : by >= GOAL.h - R && inX ? 'over' : 'wide', gx: cm(bx), gy: cm(by) }; break; }
      if (bx < -34 || bx > 34 || bz < -106) { out = { kind: 'out' }; break; }
      if (b.rest) { const shot = S.target && S.target[1] > 0; let closing = false; if (!shot && W.mateAt) for (let i = 0; i < mates.length; i++) { if (i === W.passer) continue; const m = mates[i]; if (!m.A) continue; const ta = PH.reachTime(m.A.P, m.A.p, m.A.v, [bx, bz], .6, SF, 3); if (ta < 2.4) { closing = true; break; } } if (shot || !closing) { out = { kind: 'stopped' }; break; } }
    }
    if (!out) out = { kind: 'stopped' };
    return Object.assign(out, { touches, strike: S, end: [cm(b.p[0]), cm(b.p[2])], maxY: cm(maxY), t: cm(t), path, keeperX: K ? cm(K.x) : null, keeperDive: K ? K.dive : 0, mates: mates.map(m => [cm(m.x), cm(m.z)]), defs: defs.map(d => [cm(d.x), cm(d.z)]) });
  }
  const API = { contact, step, launch, TYPES, aimOf, DT, R, GOAL, TECH, DEF, KEEP, MAXLEN, DM: { msin, mcos, matan }, cd, clean, strike, fly };
  root.KickSim = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
