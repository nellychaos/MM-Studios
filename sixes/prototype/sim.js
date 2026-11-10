// Deterministic fixed-timestep sim. Pure JS, no DOM. Same inputs+seed => same result.
(function (root) {
  function hash01(a, b, c) { let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x632BE5AB, 0xC2B2AE35) ^ Math.imul(c, 0x27D4EB2F); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lateK = (L, y) => { const t = clamp((y - L[0]) / (L[1] - L[0]), 0, 1); return t * t * (3 - 2 * t); }; // the late swing's share at y (smoothstep from L[0] to L[1])
  const pick = (r, mix) => { let x = r(), acc = 0; for (const k in mix) { acc += mix[k]; if (x < acc) return k; } return Object.keys(mix)[0]; };

  function makeDelivery(C, seed, bowlerId) {
    const r = rng(seed), P = C.bowlers[bowlerId];
    const d = { bowler: bowlerId, kind: P.kind, tellS: P.tellS, subtle: !!P.subtle };
    let bounceY, swing = 0, turn = 0, drift = 0, dip = 0;
    if (P.kind === 'pace') {
      d.variation = pick(r, P.mix);
      const L = d.variation === 'short' ? P.lengths.short : (r() < 0.3 && P.lengths.full ? P.lengths.full : P.lengths.good);
      bounceY = lerp(L[0], L[1], r());
      swing = d.variation === 'out' ? P.swingAccel : d.variation === 'in' ? -P.swingAccel : (r() < 0.5 ? 1 : -1) * P.swingAccel * 0.3;
      d.seamDev = (r() * 2 - 1) * P.seamDev;
      d.tell = { seamTilt: P.swingAccel ? Math.sign(swing) * 30 : 0, armHigh: d.variation === 'short' };
    } else {
      const mix = {}; for (const k in P.vars) mix[k] = P.vars[k].p; d.variation = pick(r, mix); const V = P.vars[d.variation];
      bounceY = lerp(P.lengths[0], P.lengths[1], r());
      turn = V.turn; drift = V.drift; dip = P.dip + (V.dipX ? V.dipX : 0); d.seamDev = 0;
      d.tell = { wrist: V.wrist };
    }
    const NP = C.netsPick; if (NP && (NP.bowler == null || NP.bowler === bowlerId)) { if (NP.bounceY != null) bounceY = NP.bounceY; } // v20 nets: chosen length (line/pace below); rng order unchanged
    let xT = lerp(0.12 - P.lineSpread / 2, 0.12 + P.lineSpread / 2, r()) - 0.07; // line at stumps
    let v = NP && NP.speed != null ? NP.speed : P.speed;
    // v20 deception (only bowlers that declare it; the draws come after every existing draw, so other bowlers are bit-identical):
    // slower ball / pace change, and an occasional jaffa — good length on off stump that seams/turns away hard to find the edge
    if (P.paceVar && !(NP && NP.speed != null)) { const u = r(); if (u < P.paceVar.p) { v *= 1 - P.paceVar.cut; d.slower = true; } else v *= 1 + P.paceVar.up * (u - P.paceVar.p) / (1 - P.paceVar.p); }
    if (P.jaffa && !NP) { const u = r(); if (u < P.jaffa.p) { d.jaffa = true; bounceY = lerp(P.jaffa.len[0], P.jaffa.len[1], r()); xT = P.jaffa.line;
      if (P.kind === 'pace') { d.seamDev = P.seamDev * P.jaffa.seamMul; swing = P.swingAccel * P.jaffa.swingMul; } else { turn *= P.jaffa.turnMul; drift *= P.jaffa.turnMul; } } }
    // DEPTH.md section 6 (sixes-cast): the tearaway's short ball leaves the hand higher (shortLift, his leap: the arm-high tell), and the late swing
    // bowler's swing starts part of the way to the pitch (lateSwing [from, full], shares of release to bounce; flightTick). No new draw: other bowlers are bit-identical
    const x0 = 0.6, y0 = C.releaseY, z0 = P.releaseZ + (P.shortLift && d.variation === 'short' && !d.jaffa ? P.shortLift : 0), gE = C.g + dip;
    if (P.lateSwing && d.tell) d.tell.seamTilt = clamp(30 * swing / (P.swingAccel || 1), -35, 35); // the seam shows how much it will swing: upright for the straight one
    if (P.shortLift) { d.releaseZ = z0; d.tell.armHigh = z0 > P.releaseZ; } // the tell is the leap: a jaffa pitched up from a short-ball mix shows no leap
    if (P.lateSwing) d.late = [y0 + P.lateSwing[0] * (bounceY - y0), y0 + P.lateSwing[1] * (bounceY - y0)];
    const t1 = (bounceY - y0) / v;
    const vz0 = (-z0 + 0.5 * gE * t1 * t1) / t1;
    const vy2 = v * (1 - P.bounceFric), t2 = t1 + (C.stumpsY - bounceY) / vy2;
    const lat = swing + drift;
    if (NP && NP.line != null) xT = NP.line;
    let vx0 = (xT - x0 - 0.5 * lat * t1 * t1 - lat * t1 * (t2 - t1) - turn * (t2 - t1)) / t2;
    Object.assign(d, { x0, y0, z0, vx0, vy0: v, vz0, lat, turn, gE, bounceE: P.bounceE, bounceFric: P.bounceFric, bounceY, xT, kd: C.deliveryDrag || 0 });
    if (C.wind && d.kd) d.wind = C.wind; // a ground with a wind (Wellington): the drag acts on the ball's speed through the air, and the bowler aims for the drift
    if (d.kd) aimDelivery(C, d); // X6: with air drag the closed form is off; shoot with the stepper's own tick so the ball still pitches at bounceY and reaches xT
    return d;
  }
  // the delivery's flight for one tick (the stepper, the stumps predictor and the aim share it): swing or drift before the bounce,
  // gravity (with the spinner's dip), air drag (X6: a real ball keeps about 0.78 of its release speed to the batter), and the bounce
  function flightTick(P, d, C, dt) {
    if (!P.bounced) P.vx += d.lat * (d.late ? lateK(d.late, P.y) : 1) * dt; P.vz -= (P.bounced ? C.g : d.gE) * dt;
    if (d.wind) { const W = d.wind, rx = P.vx - W.x, ry = P.vy - W.y, k = 1 - d.kd * Math.hypot(rx, ry, P.vz) * dt; P.vx = W.x + rx * k; P.vy = W.y + ry * k; P.vz *= k; }
    else if (d.kd) { const k = 1 - d.kd * Math.hypot(P.vx, P.vy, P.vz) * dt; P.vx *= k; P.vy *= k; P.vz *= k; }
    P.x += P.vx * dt; P.y += P.vy * dt; P.z += P.vz * dt;
    if (P.z <= 0 && P.vz < 0 && !P.bounced) { P.zHit = P.z; P.z = 0; P.vz = -P.vz * d.bounceE; P.vy *= 1 - d.bounceFric; P.vx += d.turn + d.seamDev; P.bounced = true; return 1; }
    if (P.z <= 0 && P.vz < 0) { P.z = 0; P.vz = -P.vz * 0.4; } return 0;
  }
  function flyTo(C, d, vx0, vz0) { // where it pitches and its line at the stumps, interpolated inside the tick (a tick is about 0.1 m of flight)
    const dt = 1 / C.hz, P = { x: d.x0, y: d.y0, z: d.z0, vx: vx0, vy: d.vy0, vz: vz0, bounced: false }; let yb = null, n = 0, px = P.x, py = P.y, pz = P.z;
    while (P.y < C.stumpsY && n++ < 6 * C.hz) { px = P.x; py = P.y; pz = P.z; if (flightTick(P, d, C, dt) && yb == null) yb = py + (P.y - py) * pz / Math.max(1e-9, pz - P.zHit); }
    const f = P.y > py ? (C.stumpsY - py) / (P.y - py) : 1; return { yb: yb ?? P.y, x: px + (P.x - px) * f }; }
  function aimDelivery(C, d0) { // the secant on vz0 for the length, then on vx0 for the line (deterministic, a few hundred ticks each).
    // The bowler aims for his swing, drift and turn, as the closed form does, but not for the seam: that moves the ball off his line
    const d = Object.assign({}, d0, { seamDev: 0 });
    let a = d.vz0, fa = flyTo(C, d, d.vx0, a).yb - d.bounceY, b = a + 0.3, fb = flyTo(C, d, d.vx0, b).yb - d.bounceY;
    for (let i = 0; i < 8 && Math.abs(fb) > 0.005 && fb !== fa; i++) { const c = b - fb * (b - a) / (fb - fa); a = b; fa = fb; b = c; fb = flyTo(C, d, d.vx0, b).yb - d.bounceY; }
    d.vz0 = b; let u = d.vx0, fu = flyTo(C, d, u, b).x - d.xT, w = u + 0.05, fw = flyTo(C, d, w, b).x - d.xT;
    for (let i = 0; i < 6 && Math.abs(fw) > 0.002 && fw !== fu; i++) { const c = w - fw * (w - u) / (fw - fu); u = w; fu = fw; w = c; fw = flyTo(C, d, w, b).x - d.xT; }
    d0.vz0 = b; d0.vx0 = w;
  }

  // ---------------- v25 field settings (config.fieldSets; FIELD_REF.md). Deterministic, pure geometry. ----------------
  // 30-yard circle: two semicircles centred on the middle stumps (y = ±stumpsY) joined by straight lines at x = ±R
  function inCircle(C, x, y, pad = 0) { const R = ((C.fieldSets && C.fieldSets.circleR) || 27.43) + pad, sy = C.stumpsY;
    return (Math.abs(y) <= sy && Math.abs(x) <= R) || Math.hypot(x, y - sy) <= R || Math.hypot(x, y + sy) <= R; }
  function fieldFormat(C) { const FS = C.fieldSets; return (FS && FS.venueFormat[C.venue || C.defaultVenue]) || 'Test'; }
  function fieldSit(C) { if (C.fieldSit) return C.fieldSit; const o = C.fieldOver; if (o != null) return o <= 6 ? 'powerplay' : o <= 15 ? 'middle' : 'death';
    return (C.fieldSets && C.fieldSets.pick.t20DefaultSit) || 'death'; }
  function fieldPresetFor(C, bowlerId) { const FS = C.fieldSets; if (!FS) return null; if (C.fieldPreset && FS.presets[C.fieldPreset]) return C.fieldPreset;
    const B = C.bowlers[bowlerId] || {}, spin = B.kind === 'spin', fmt = fieldFormat(C);
    if (fmt === 'T20') { const sit = fieldSit(C); return spin ? (sit === 'powerplay' ? 't20_spin_powerplay' : 't20_spin_middle') : 't20_pace_' + sit; }
    if (spin) return (B.vars && B.vars.leg) ? 'test_legspin' : 'test_offspin';
    const v = B.speed || 0, V = (C.venues || {})[C.venue || C.defaultVenue] || {};
    if (v < FS.keeper.upBelow) return 'test_pace_slow'; if (v < FS.pick.testAttackFrom) return 'test_pace_medium';
    return C.fieldSit === 'newball' || (V.swing || 1) >= FS.pick.attackSwing ? 'test_pace_attack' : 'test_pace_standard'; }
  function keeperSpot(C, bowlerId, P) { const K = C.fieldSets.keeper, B = C.bowlers[bowlerId] || {}, v = B.speed || 0;
    if ((P && P.keeper === 'up') || B.kind === 'spin' || v < K.upBelow) return { x: K.up.x, y: C.stumpsY + K.up.dy, up: true, depth: K.up.dy };
    let depth = K.back[0][1]; for (const [sp, dd] of K.back) if (v >= sp) depth = dd; return { x: K.backX, y: C.stumpsY + depth, up: false, depth }; }
  // returns [{ n, x, y, kind }] with the keeper first (index 0 is the keeper everywhere in the sim) + `bowler` meta on the array
  function fieldLayout(C, bowlerId) {
    const FS = C.fieldSets; if (C.nets || !FS) return (C.fielders || []).map(([n, x, y]) => ({ n, x, y, kind: n === 'keeper' ? 'keeper' : /slip/.test(n) ? 'close' : Math.hypot(x, y) > 40 ? 'deep' : 'ring' }));
    const id = fieldPresetFor(C, bowlerId), P = FS.presets[id], sx = 0, sy = C.stumpsY - (C.crease || 1.22), R = C.boundaryR, k = keeperSpot(C, bowlerId, P);
    const out = [{ n: 'keeper', x: k.x, y: k.y, kind: 'keeper', up: k.up }];
    for (const n of P.fielders) { const p = FS.spots[n]; let x, y;
      if (p.rel === 'keeper') { x = k.x + p.dx; y = k.y + p.dy; if (k.up && /slip/.test(n)) { x = k.x + Math.sign(p.dx) * Math.max(1.7, Math.abs(p.dx) * 0.9); y = k.y + 0.4; /* keeper up: slip ~1.7 m wide, a touch deeper */ } }
      else { const a = p.a * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a);
        let d = p.d; if (p.deep != null) { const r = R - p.deep, b = sx * ux + sy * uy; d = -b + Math.sqrt(b * b - (sx * sx + sy * sy - r * r)); }
        x = sx + ux * d; y = sy + uy * d; }
      out.push({ n, x: +x.toFixed(3), y: +y.toFixed(3), kind: p.kind || (p.deep != null ? 'deep' : 'ring') }); }
    const L = out; L.preset = id; L.label = P.label; L.format = P.format; L.maxOut = P.maxOut; L.keeperUp = k.up; L.keeperDepth = k.depth;
    L.bowler = { n: 'bowler', x: FS.bowler.followX, y: -C.stumpsY + FS.bowler.followDy, kind: 'bowler' };
    return L; }
  // legality / sanity report for a layout (used by the QA test and the field-map page)
  function fieldCheck(C, L, officials) { const FS = C.fieldSets, sy = C.stumpsY - (C.crease || 1.22), errs = [];
    const fs = L.slice(1), outN = fs.filter(f => !inCircle(C, f.x, f.y)).length, legBehind = fs.filter(f => f.x < 0 && f.y > sy).length, legSide = fs.filter(f => f.x < 0).length;
    const players = 1 + L.length; // bowler + keeper + fielders
    if (players !== 11 || L[0].n !== 'keeper' || !L.bowler) errs.push('count ' + players + ' (need 11: bowler + keeper + 9)');
    if (legBehind > FS.laws.legBehindMax) errs.push('Law 28.4: ' + legBehind + ' leg-side fielders behind the popping crease');
    if (L.format === 'T20' && legSide > FS.laws.legSideMaxLimited) errs.push(legSide + ' on the leg side (T20 max ' + FS.laws.legSideMaxLimited + ')');
    if (L.maxOut != null && outN > L.maxOut) errs.push(outN + ' outside the circle (max ' + L.maxOut + ')');
    const G = FS.minGap; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], d = Math.hypot(a.x - b.x, a.y - b.y), lim = a.kind === 'close' || b.kind === 'close' || a.kind === 'keeper' || b.kind === 'keeper' ? G.any : G.outfield;
      if (d < lim) errs.push('overlap ' + a.n + ' / ' + b.n + ' ' + d.toFixed(2) + ' m'); }
    for (const o of (officials || []).concat([L.bowler])) for (const f of L) if (Math.hypot(o.x - f.x, o.y - f.y) < G.official) errs.push(f.n + ' within ' + G.official + ' m of ' + o.n);
    for (const f of fs) { if (Math.hypot(f.x, f.y) > C.boundaryR - 2) errs.push(f.n + ' on/over the rope');
      if (Math.abs(f.x) < 1.52 && Math.abs(f.y) < C.stumpsY + 0.1) errs.push(f.n + ' on the pitch (Law 28.5)'); }
    if (L.keeperUp ? L[0].y - C.stumpsY > 1.5 : L[0].y - C.stumpsY < 5) errs.push('keeper depth ' + (L[0].y - C.stumpsY).toFixed(1) + ' m wrong for ' + (L.keeperUp ? 'standing up' : 'standing back'));
    return { ok: errs.length === 0, errs, players, outside: outN, inside: fs.length - outN, legBehind, legSide, offSide: fs.length - legSide }; }

  function create(C, seed, bowlerId) {
    { const t = tierOf(C, bowlerId), om = t && C.tiers[t].outfield; const fm = t && C.tiers[t].fielderSpeed; if ((om || fm) && !C.__tier) C = { ...C, rollDecel: C.rollDecel * (om || 1), fielderSpeed: C.fielderSpeed * (fm || 1), __tier: t }; } // v19: club grounds play quicker (fewer runs saved)
    const d = makeDelivery(C, seed, bowlerId);
    const crease = C.crease || 1.22;
    const S0 = { seed: seed >>> 0,
      C, d, tick: 0, phase: 'runup', releaseTick: Math.round(C.runupS * C.hz),
      ball: { x: d.x0, y: d.y0, z: d.z0, vx: 0, vy: 0, vz: 0, bounced: false },
      bat: { foot: 'front', shift: 0, guard: 0, hx: 1, hz: 0, open: 0, swing: null, leave: null, kit: batKit(C) }, // hx: weight back(-1)..forward(+1), hz: across crease (-1 leg .. +1 off)
      hit: null, fielders: fieldLayout(C, bowlerId).map(({ n, x, y, kind, up }) => ({ n, x, y, x0: x, y0: y, chase: false, role: null, bx: 0, by: 0, tx: x, ty: y, vx: 0, vy: 0, spd: 0, tried: false, kind, close: kind === 'close', sk: fieldSkill(C, n, kind), ...(kind === 'keeper' && up ? { up: true } : {}) })), // v25 preset field (fieldLayout)
      // running: sProg 0 = striker crease, 1 = bowler's end. Both orange rabbits; cast renders.
      run: newRun(C),
      creaseS: C.stumpsY - crease, creaseN: -C.stumpsY + crease,
      result: null, debug: {}, trail: []
    };
    if (isB2(C)) b2Init(S0);
    return S0;
  }

  function input(S, ev) {
    if (S.phase === 'done') return;
    // running calls are legal after contact (and ignored before)
    if (ev.type === 'run') {
      if (!S.hit || !S.run || S.phase !== 'hit' || S.C.nets) return; // v20: no running in the nets
      runCall(S, ev.call || ev.v || 'go');
      return;
    }
    if (S.hit) return;
    const b = S.bat, C = S.C;
    if (S.b2) { const B = S.b2; // v32 batting: an intent (where, and attack, block or loft) any time before the swing; the swing commits it
      if (ev.type === 'intent') { if (!B.sw && !b.leave) { B.intent = { dir: clamp(+ev.dir || 0, -180, 180), mode: ev.mode === 'block' || ev.mode === 'loft' ? ev.mode : 'attack', loft: ev.mode === 'loft' ? clamp(ev.loft ?? 0.7, 0, 1) : 0 }; B.auto = false; } return; }
      if (ev.type === 'swing') { if (B.sw || b.leave) return; const dir = Math.atan2(ev.ax, -ev.ay) * 180 / Math.PI, block = ev.block || (ev.speed != null && ev.speed < 0.3 && !(ev.loft > 0));
        if (!(ev.keep && B.intent)) B.intent = { dir: block ? 0 : dir, mode: block ? 'block' : ev.loft > 0 ? 'loft' : 'attack', loft: ev.loft > 0 ? clamp(ev.loft, 0.3, 1) : 0 };
        if (B.band === 'off' && ev.hx != null) B.foot = ev.hx >= 0 ? 'front' : 'back'; // Off: the flick's foot (up the screen front, across or down back) is the player's; the line stays the batter's
        B.auto = false; B.power = clamp(ev.speed ?? 0.85, 0.3, 1); B.stroke = b2Stroke(B.intent, B.read); if (B.time == null) B.time = 0; b2Commit(S, S.tick, false); return; }
      if ((ev.type === 'hips' || ev.type === 'foot' || ev.type === 'shift') && S.tick > S.releaseTick && !B.sw) B.manual = true; // the player's own footwork after the release overrides the helper
    }
    // v20 hip-twist grace: A/D (open) pressed just after the swing starts still counts — the twist is felt through the downswing
    // v26: footwork already under way when the swing starts finishes through the grace (the feet land, the hips finish turning); weight is locked
    if (ev.type === 'hips' && b.swing && !b.leave && ev.open != null && (S.tick - b.swing.tick) <= Math.round(((C.grammar || {}).openGraceS ?? 0.12) * C.hz)) {
      if (ev.hz != null) { b.hz = clamp(ev.hz, -1, 1); b.shift = (b.guard || 0) + b.hz * C.shiftMax; }
      b.open = clamp(Math.round(ev.open * 50) / 50, -1, 1); b.swing.open = b.open; b.swing.hz = b.hz; b.swing.gram = grammar(C, b.hx, b.open, b.swing.ax, b.swing.ay, b.swing.speed, b.swing.loft, b.hz); return; }
    if (b.swing || b.leave) return;            // committed (swing or leave)
    if (ev.type === 'leave') { b.leave = { tick: S.tick, foot: b.hx >= 0 ? 'front' : 'back', open: b.open }; S.debug.shot = 'leave'; return; }
    if (ev.type === 'foot') { b.hx = ev.v === 'front' ? 1 : -1; b.foot = ev.v; }           // legacy discrete input
    else if (ev.type === 'shift') { b.guard = clamp(ev.v, -C.shiftMax, C.shiftMax); b.shift = b.guard + (b.hz || 0) * C.shiftMax; } // legacy guard line (no footwork)
    // v26 'hips' with open = FOOTWORK (hz = shuffle across the crease, open = hip/face yaw); without open = legacy guard alignment (bots, old tests)
    else if (ev.type === 'hips') { b.hx = clamp(ev.hx, -1, 1); b.foot = b.hx >= 0 ? 'front' : 'back';
      if (ev.open != null) { b.hz = clamp(ev.hz ?? 0, -1, 1); b.open = clamp(Math.round(ev.open * 50) / 50, -1, 1); b.shift = (b.guard || 0) + b.hz * C.shiftMax; }
      else if (ev.hz != null) { b.guard = clamp(ev.hz, -1, 1) * C.shiftMax; b.shift = b.guard + (b.hz || 0) * C.shiftMax; } }
    else if (ev.type === 'guard') { b.guard = clamp(ev.v, -1.2, 1.2); b.shift = b.guard + (b.hz || 0) * C.shiftMax; }
    else if (ev.type === 'swing') {
      // v28 React: the flick carries its own footwork. A stance held against it (the pad or the keys committed to the other foot or hips)
      // is a late switch: it is allowed, at a cost in control at contact (C.react.switchScatter). A balanced stance switches free
      let switchK = 0;
      if (ev.scheme === 'react' && ev.hx != null) { const K = C.react || {}, pT = K.presetT ?? 0.3, preHx = b.hx || 0, preHips = hipsOf(C, b.open || 0);
        const footSw = Math.abs(preHx) >= pT && Math.sign(preHx) !== Math.sign(ev.hx) ? Math.min(1, Math.abs(preHx)) : 0;
        const newHips = hipsOf(C, ev.open || 0), hipSw = preHips !== 'neutral' && newHips !== 'neutral' && preHips !== newHips ? 0.5 : 0;
        // a flick that overrides a prepared (drawn) line: a big change of aim is part of the switch (more than 30 degrees; full at 120)
        let aimSw = 0; if (ev.drawDeg != null) { const aNew = Math.atan2(ev.ax, -ev.ay) * 180 / Math.PI, dA = Math.abs(((aNew - ev.drawDeg + 540) % 360) - 180); aimSw = (K.aimSwitch ?? 0.5) * clamp((dA - 30) / 90, 0, 1); }
        switchK = Math.min(1, footSw + hipSw + aimSw);
        b.hx = clamp(ev.hx, -1, 1); b.foot = b.hx >= 0 ? 'front' : 'back'; b.hz = clamp(ev.hz ?? 0, -1, 1); b.open = clamp(Math.round((ev.open || 0) * 50) / 50, -1, 1); b.shift = (b.guard || 0) + b.hz * C.shiftMax; }
      const len = Math.hypot(ev.ax, ev.ay) || 1;
      b.swing = { tick: S.tick, ax: ev.ax / len, ay: ev.ay / len, speed: clamp(ev.speed, 0, 1), loft: clamp(ev.loft || 0, 0, 1) };
      b.swing.open = b.open; b.swing.hz = b.hz; b.swing.gram = grammar(C, b.hx, b.open, b.swing.ax, b.swing.ay, b.swing.speed, b.swing.loft, b.hz);
      if (ev.adj > 0) Object.assign(b.swing, { adj: clamp(ev.adj, 0, 180), late: clamp(ev.late ?? 1, 0, 1), fx: ev.fx, fy: ev.fy, scheme: 'flick' }); // Flick scheme re-aim (logged)
      if (ev.scheme === 'react' && ev.hx != null) Object.assign(b.swing, { react: true, scheme: 'react', switchK: Math.round(switchK * 100) / 100, back: clamp(Math.round(ev.back || 0), 0, Math.round(((C.react || {}).maxBackMs ?? 60) / 1000 * C.hz)) });
    }
  }

  // v16 bats: deterministic feel modifiers. pickup scales swing duration (lighter = quicker), sweet scales sweet-spot sigma, power scales bat speed.
  function batKitBase(C) { const B = (C.bats || {})[C.batId], R = C.batRef;
    if (!B || !R) return { id: 'std', sweet: 1, pickup: 1, power: 1, cor: 1, sweetDz: 0, edgeExtra: 0, edgeV: 1, vbat: 1, M: 0.87, e: 0.51, mb: 0.16, rS: 0.62 };
    const I = B.mass * B.balance * B.balance, I0 = R.mass * R.balance * R.balance, d = R.strikeFromHands, mb = R.ballMass;
    const vbat = Math.pow(I / I0, -0.12) /* bat speed vs MOI is weak (~I^-0.1…-0.15) */, M = I / (d * d), M0 = I0 / (d * d);
    const transfer = (vbat * (1 + B.cor) * M / (M + mb)) / ((1 + R.cor) * M0 / (M0 + mb));
    return { id: C.batId, mass: B.mass, sweet: B.sweetSize, pickup: +Math.sqrt(I / I0).toFixed(4), power: +transfer.toFixed(4), cor: B.cor / R.cor,
      sweetDz: (B.sweetPos - R.sweetPos) * 0.9, edgeExtra: (B.edgeMm - R.edgeMm) * 0.0022, edgeV: B.edgeMm / R.edgeMm,
      vbat: +vbat.toFixed(4), M: +M.toFixed(4), e: B.cor, mb, rS: d, M0: +M0.toFixed(4), e0: R.cor }; }
  // equipment upgrades (core/mm-studios-rewards.js, REWARDS.md): C.batMods holds { power, sweet, pickup } as fractions (0.01 a step, 0.05 at
  // most): exit speed, a bigger middle, a quicker swing. Set by the game and the replay from the record's equip; none = the bat as before
  function batKit(C) { const k = batKitBase(C), m = C.batMods; if (!m) return k; const f = v => Math.max(0, Math.min(0.05, +v || 0)), p = f(m.power), w = f(m.sweet), u = f(m.pickup);
    if (p) { k.vbat *= 1 + p; k.power *= 1 + p; } if (w) k.sweet *= 1 + w; if (u) k.pickup /= 1 + u; return k; }
  // v19 tier assist (deterministic). level 0 = pure physics, 1 = full help. Lab/override: C.assistLevel; else tier of the bowler; else default.
  function assistOf(C, bowler) { const A = C.assist || {}; let L = C.assistLevel;
    if (L == null) { let t = null; for (const k in (C.tiers || {})) if (C.tiers[k].bowlers.includes(bowler)) t = k; const F = A.floor || A.tier; L = t && F && F[t] != null ? F[t] : (A.default ?? 0.5); }
    L = clamp(L, 0, A.levelMax ?? 1); return { level: L, face: Math.min(1, L * (A.faceMax ?? 0.6)), sweet: L * (A.sweetMax ?? 0.8), timing: L * (A.timingMax ?? 0.4) }; }
  // v19 true face azimuth at the impact point: swing face (aim + timing skew [+ across-line drag]) + dome/edge curvature at eX, then the
  // tier's face correction back toward intent. Shared by tryContact and contactGeom so the drawn bat face is the collision face.
  function impactFaceAz(C, sw, ang, faceAng, eX, horiz, A) { const K = C.collide || {};
    const intent = Math.atan2(sw.ay, sw.ax) + (ang - faceAng), dome = Math.asin(clamp(eX / (K.domeR ?? 0.3), -0.9, 0.9));
    let az = ang + dome * (horiz ? -1 : 1) * (K.domeSign ?? 1); const dAz = Math.atan2(Math.sin(intent - az), Math.cos(intent - az)); return { az: az + dAz * A.face, dome, corr: dAz * A.face }; }
  // v19 bat–ball collision (pure). All vectors sim space (x off, y toward keeper, z up). Returns exit velocity + diagnostics.
  // n = face normal at the impact point (incl. dome/edge curvature), Vb = bat velocity at that point (ω × r about the hands),
  // e = restitution at that point (falls away from the sweet spot along the blade and toward the edges), Meff = effective bat mass
  // there (rotation about the hands + roll about the long axis), carry = fraction of relative tangential speed the face doesn't grip.
  function collide(vin, n, Vb, e, Meff, mb, carry, spinKick) {
    const rel = [vin[0] - Vb[0], vin[1] - Vb[1], vin[2] - Vb[2]], un = rel[0] * n[0] + rel[1] * n[1] + rel[2] * n[2];
    if (un >= 0) return null; // separating: no impact
    const k = (1 + e) * Meff / (Meff + mb), out = [0, 0, 0];
    for (let i = 0; i < 3; i++) { const rt = rel[i] - un * n[i]; out[i] = vin[i] - k * un * n[i] - (1 - carry) * rt + (spinKick ? spinKick[i] : 0); }
    return out; }
  function swingDur(C, s, kit) { return lerp(C.swingDurSlow, C.swingDurFast, s) * (kit ? kit.pickup : 1); }
  // a placed swing's time: a React flick swings in a fixed, short time (C.react.swingDur), so the shot can be chosen late; a drag by its power
  const swingStart = sw => sw.tick - (sw.back || 0); // the tick the swing began (a React flick read late is back-dated, up to C.react.maxBackMs)
  function swingTime(C, sw, kit) { return sw && sw.react && C.react && C.react.swingDur ? C.react.swingDur * (kit ? kit.pickup : 1) : swingDur(C, sw ? sw.speed : 0.85, kit); }
  // v26 STROKE = FOOTWORK at contact (front/back weight x hips open/neutral/closed from the A/D shuffle, + crease position) + SHOT (the drag:
  // direction, power, release timing, loft). Pure; shared with shotinput/anim/tutorial. aimDeg 0 = straight back, + off, 180 = keeper.
  // Returns the stroke from the mapping table, a block, or null (no clean stroke for that footwork: legacy plane rules + mismatch penalties).
  const VERT_G = { straight: 1, ondrive: 1, flick: 1, cover: 1, bpunch: 1, glance: 1, scoop: 1, slog: 1 }, HORIZ_G = { cut: 1, latecut: 1, fcut: 1, pull: 1, hook: 1 };
  function hipsOf(C, open) { const T = (C.footwork || {}).openT ?? 0.3; return open <= -T ? 'open' : open >= T ? 'closed' : 'neutral'; }
  function grammar(C, hx, open, ax, ay, speed, loft, hz) {
    const G = C.grammar || {}, FW = C.footwork || {}, aimDeg = Math.atan2(ax, -ay) * 180 / Math.PI, a = Math.abs(aimDeg);
    const defMax = G.defSpeedMax ?? 0.3;
    { const z = hz || 0, hs = hipsOf(C, open || 0); // v26: right across with the hips closed, a soft drag fine is a glance (soft hands), not a block
      if (speed >= 0.12 && hx >= 0 && z >= (FW.farT ?? 0.8) && hs === 'closed' && (aimDeg <= -100 || aimDeg >= (FW.scoopDeg ?? 160))) return a >= (FW.scoopDeg ?? 160) ? 'scoop' : 'glance'; }
    if (speed < 0.12) return hx >= 0 ? 'fdef' : 'bdef';                    // dead bat whatever the direction
    if (speed < defMax) {
      if (hx >= -0.15 && a >= (G.fdefBackDeg ?? 110)) return 'fdef';      // front foot + small drag BACK (toward keeper) = cushion
      if (hx < 0.15 && a <= (G.bdefFwdDeg ?? 55)) return 'bdef';           // back foot + short drag toward bowler = high soft bat
      if (hx >= 0 && a <= 40) return 'fdef';
    }
    const hs = hipsOf(C, open || 0), z = hz || 0, far = z >= (FW.farT ?? 0.8), away = z <= -(FW.farT ?? 0.8), front = hx >= 0;
    if (away && loft > 0 && aimDeg >= 15 && aimDeg <= 115) return 'slog';                           // backed right away + lofted through the off side
    if (front && far && hs === 'closed' && (aimDeg <= -100 || aimDeg >= (FW.scoopDeg ?? 160))) return a >= (FW.scoopDeg ?? 160) ? 'scoop' : 'glance'; // right across, fine: glance / scoop
    if (front) {
      if (hs === 'neutral' && a <= 22) return 'straight';
      if (hs === 'closed' && aimDeg < 5 && aimDeg >= -95) return aimDeg >= -42 ? 'ondrive' : 'flick';  // closed hips turn a straight-ish drag to the on side
      if (hs === 'open' && aimDeg > -5 && aimDeg <= 75) return 'cover';                                // open hips push a straight-ish drag to the off side
      if (hs === 'open' && aimDeg > 75 && aimDeg <= 135) return 'fcut';
    } else {
      if ((hs === 'neutral' && aimDeg >= 8 && aimDeg <= 70) || (hs === 'open' && aimDeg >= 8 && aimDeg <= 55)) return 'bpunch';
      if (hs === 'open' && aimDeg > 55) return aimDeg > (G.lateCutDeg ?? 110) ? 'latecut' : 'cut';
      if (hs === 'closed' && aimDeg <= -55) return aimDeg < -(FW.hookDeg ?? 110) ? 'hook' : 'pull';
    }
    return null;
  }
  // v26 footwork fit for a swing: where the bat meets the line, how far the hands can adjust, and the penalty for hips that don't suit the drag.
  // soft = share of the penalty the tier assist removes. Pure (shared by tryContact and contactGeom so the drawn bat is the sim's).
  function needHips(aimDeg) { const a = Math.abs(aimDeg), s = aimDeg >= 0 ? -1 : 1; return a <= 15 ? [0, 0.45] : a <= 75 ? [0.6 * s, 0.3] : [s, 0.4]; }
  function footFit(C, b, sw, gram, A, horiz) {
    const FW = C.footwork || {}, open = sw.open ?? b.open ?? 0, aimDeg = Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI, bodyX = C.batX + (b.shift || 0);
    const soft = clamp((A ? Math.min(1, A.level) : 0) * (FW.softK ?? 0.75), 0, 1), off = FW.off || {};
    if (gram && off[gram] != null && gram !== 'straight') return { bodyX, line: bodyX + off[gram], track: horiz ? 0 : (FW.track ?? 0.1) * clamp(A ? A.level : 0, 0, 1), /* hands adjust more with more help */ faceDeg: 0, q: 1, soft, matched: true };
    const reach = horiz ? C.horiz.reach : C.vert.reach, [need, tol] = needHips(aimDeg), m = open - need, ex = Math.sign(m) * Math.max(0, Math.abs(m) - tol);
    const matched = gram === 'straight';
    return { bodyX, line: bodyX + sw.ax * reach, track: 0, faceDeg: -ex * (FW.faceDeg ?? 16) * (1 - soft), q: 1 - (FW.mismatchQ ?? 0.22) * Math.abs(ex) * (1 - soft), soft, matched, mis: +ex.toFixed(2) }; }
  // v18: which bat plane / height zone the sim uses for a swing (shared with anim so the drawn bat matches).
  // Front-foot cross-bat attempts (pull/cut with weight forward) are now played horizontally but CRAMPED: the bat arc is ~0.55 m
  // lower than the ball (head has gone forward, ball climbs over the arc) -> top edges, not a free vertical-bat flick.
  function batPlane(C, hx, ax, ay, gram) {
    const aimDeg = Math.abs(Math.atan2(ax, -ay) * 180 / Math.PI), cutRock = gram === 'cut' || gram === 'latecut', cutFwd = gram === 'fcut';
    const vg = !!VERT_G[gram], backHoriz = !vg && (gram === 'pull' || gram === 'hook' || (hx <= C.horizMaxHx && aimDeg >= C.horiz.minAngleDeg + Math.max(0, hx) * C.horizHxPenaltyDeg)); // v26: table strokes pick their own bat plane
    const ffCross = !vg && !cutRock && !cutFwd && !backHoriz && gram !== 'fdef' && gram !== 'bdef' && aimDeg >= (C.ffCross ? C.ffCross.minDeg : 75);
    const horiz = cutRock || cutFwd || backHoriz || ffCross;
    // v23: back/late cuts (and off-side back-foot horizontal bats) are played to balls stump-to-waist high: their sweet height sits
    // C.cutDrop lower than the pull/hook zone, so a short-and-wide ball bouncing ~0.55-1.15 m at the batter can be middled (was bottom edge < 0.85 m)
    const offCut = !cutFwd && !ffCross && (cutRock || (backHoriz && ax > 0));
    const drop = cutFwd ? (C.fcutDrop ?? 0.45) : ffCross ? (C.ffCross ? C.ffCross.drop : 0.55) : 0;
    const cd = offCut ? (C.cutDrop ?? 0) : 0; // cut: widen the zone DOWNWARD only (upper cuts still middled up to ~1.45 m)
    const Z = horiz ? (offCut ? { ...C.horiz, lo: C.horiz.lo - cd, hi: C.horiz.hi, sweet: C.horiz.sweet - cd / 2 } : { ...C.horiz, lo: C.horiz.lo - drop, hi: C.horiz.hi - drop, sweet: C.horiz.sweet - drop }) : C.vert[hx >= 0 ? 'front' : 'back'];
    return { horiz, Z, cutRock, cutFwd, ffCross, halfW: horiz ? C.horiz.halfW : C.vert.halfW, reach: horiz ? C.horiz.reach : C.vert.reach, band: ffCross ? 0 : horiz ? C.sweetBand.horiz + cd / 2 : C.sweetBand[hx >= 0 ? 'front' : 'back'] };
  }
  // contact plane distance in front of stumps from hip weight: hx=+1 full stride (contactFront), hx=-1 deep back (contactBack)
  function planeDist(C, hx, sw) { const mid = C.contactMid, base = hx >= 0 ? lerp(mid, C.contactFront, hx) : lerp(mid, C.contactBack, -hx);
    // v23: the pull/hook plane is a fixed spot in front of the body (the batter is back in the crease for these), not base + legFwd —
    // with the weight forward that put the ball ~1 m in front of the body, out of arm's reach, and the drawn arms tore off the handle
    return sw && legHoriz(C, hx, sw) ? Math.max(base, C.contactBack + (C.horiz.legFwd || 0)) : base; }
  // v22: pull/hook (leg-side horizontal bat, back-ish foot, not a cut / cramped front-foot cross-bat) meet the ball in FRONT of the body,
  // ~level with the front hip at arm's length, not beside the stumps. Only the contact plane moves (body/pads/LBW still use the base plane).
  function legHoriz(C, hx, sw) { if (!sw || !(sw.ax < 0)) return false; const gram = sw.gram !== undefined ? sw.gram : grammar(C, hx, sw.open || 0, sw.ax, sw.ay, sw.speed || 0.5, sw.loft, sw.hz);
    if (gram === 'pull' || gram === 'hook') return true; if (gram) return false; const BP = batPlane(C, hx, sw.ax, sw.ay, gram); return BP.horiz && !BP.cutRock && !BP.cutFwd && !BP.ffCross; }

  // Sim face model at contact: azimuth = aim + timing skew (early -> leg, late -> off); elevation = launch angle rule.
  // Pure; exported so the 3D bat face is drawn from exactly the same numbers.
  function faceDir(C, sw, err, horiz, c, sweetC, z) {
    const ang = Math.atan2(sw.ay, sw.ax) - (err * C.skewDegPerS) * Math.PI / 180; // v18 fix: err = tBall − tBat (+ = bat EARLY) → face closed → leg side; late → open → off/finer
    let deg = sw.loft > 0 ? lerp(C.loftMinDeg, C.loftMaxDeg, sw.loft) : C.groundDeg;
    if (horiz) deg += Math.max(0, (c - sweetC)) * C.topEdgeDegPerUnit * 1.0 + (z > 1.4 ? 10 : 0); // hook/upper-cut rise
    else if (c > 0.75) deg += 20;            // high on bat -> pop up
    else if (c < sweetC - 0.2) deg = -4;     // jammed into ground
    // face elevation (render/teaching quantity, not used by physics): launch = face angle + bat-path lift
    const L = C.faceLiftDeg || {}; const lift = sw.speed < 0.15 ? L.defence : sw.loft > 0 ? L.loft : horiz ? (z > 1.4 ? L.hook : L.horiz) : L.drive;
    return { ang, elev: deg * Math.PI / 180, faceElev: (deg - (lift || 0)) * Math.PI / 180 };
  }

  // v18: pure contact geometry for the renderer (same rules as tryContact): which plane, where on the blade, the face at contact.
  // ball = {x, z, vx, vy} at the contact plane; err = tBall − tBat (s). Returns sim-space contact point + face so anim draws the sim's bat.
  function contactGeom(C, hx, shift, sw, kit, ball, err, bowler) {
    kit = kit || batKit(C); const gram = sw.gram !== undefined ? sw.gram : grammar(C, hx, sw.open || 0, sw.ax, sw.ay, sw.speed);
    const BP = batPlane(C, hx, sw.ax, sw.ay, gram), horiz = BP.horiz, Z = horiz ? BP.Z : { ...BP.Z, sweet: BP.Z.sweet + (kit.sweetDz || 0) };
    const c = (ball.z - Z.lo) / (Z.hi - Z.lo), sweetC = (Z.sweet - Z.lo) / (Z.hi - Z.lo);
    const paceK = clamp(1 - Math.max(0, Math.hypot(ball.vx || 0, ball.vy || 30) - C.sweetBandPace.free) / C.sweetBandPace.span, 0.5, 1);
    const zErr = Math.max(0, Math.abs(ball.z - Z.sweet) - BP.band * paceK) / (Z.hi - Z.lo), cEff = sweetC + Math.sign(ball.z - Z.sweet) * zErr;
    const def = gram === 'fdef' || gram === 'bdef', face = faceDir(C, sw, err || 0, horiz, horiz ? c : cEff, sweetC, ball.z);
    let batX = def ? clamp(ball.x, C.batX + shift - 0.12, C.batX + shift + 0.12) : C.batX + shift + sw.ax * BP.reach; let FF = null;
    if (!def) { FF = footFit(C, { shift, open: sw.open, hz: sw.hz }, sw, gram, assistOf(C, bowler), horiz); batX = FF.line + (FF.track ? clamp(ball.x - FF.line, -FF.track, FF.track) : 0); face.ang += FF.faceDeg * Math.PI / 180; }
    if (!def && !BP.ffCross) { const eX = horiz ? clamp((ball.z - Z.sweet) * 0.15, -0.05, 0.05) /* v20: horizontal blade — across-face = height */ : clamp(ball.x - batX, -BP.halfW, BP.halfW), IF = impactFaceAz(C, sw, face.ang, face.ang, eX, horiz, assistOf(C, bowler)); face.ang = IF.az; face.domeDeg = IF.dome * 180 / Math.PI; }
    return { gram, horiz, Z, c, sweetC, cEff, face, plane: horiz ? (BP.ffCross ? 'cramped' : 'horizontal') : 'vertical', sim: [batX, C.stumpsY - planeDist(C, hx, { ...sw, gram }), ball.z], strikeOffset: (ball.x - batX) };
  }
  function tryContact(S, prevY) {
    const C = S.C, b = S.bat, B = S.ball, sw = b.swing;
    const planeY = C.stumpsY - planeDist(C, b.hx, sw);
    if (!(prevY < planeY && B.y >= planeY)) return;
    S.debug.planeCrossed = true;
    if (!sw) return;
    const kit = b.kit || { sweet: 1, pickup: 1, power: 1 }, gram = sw.gram;
    if (gram === 'fdef' || gram === 'bdef') return defendContact(S, sw, gram, kit);
    const dt = 1 / C.hz, tNow = S.tick * dt, tIdeal = swingStart(sw) * dt + swingTime(C, sw, kit);
    const err = tNow - tIdeal;                  // + = bat EARLY (ball arrives after the bat's ideal moment), - = bat late
    S.debug.timingErrMs = Math.round(-err * 1000); // v18: reported as + = late, - = early (HUD/audio/lab convention)
    if (Math.abs(err) > C.missWindow * (1 + Math.max(0, assistOf(C, S.d.bowler).level - 1))) { S.debug.contact = 'miss (timing)'; return; }
    S.assist = S.assist || assistOf(C, S.d.bowler);
    const sigma = (S.d.kind === 'pace' ? C.timingSigmaPace : C.timingSigmaSpin) * (1 + S.assist.timing);
    const f = Math.exp(-((err / sigma) ** 2));
    const BP = batPlane(C, b.hx, sw.ax, sw.ay, gram), horiz = BP.horiz, Z = horiz ? BP.Z : { ...BP.Z, sweet: BP.Z.sweet + (kit.sweetDz || 0) }, cutRock = BP.cutRock, cutFwd = BP.cutFwd;
    const halfW = BP.halfW, reach = BP.reach;
    let c = (B.z - Z.lo) / (Z.hi - Z.lo); const sweetC = (Z.sweet - Z.lo) / (Z.hi - Z.lo);
    // v26 footwork: the shuffle moved the body line; the stroke meets the ball where that footwork puts the bat (FF.line), hands adjust ±track
    const FW = C.footwork || {}, FF = footFit(C, b, sw, gram, S.assist || assistOf(C, S.d.bowler), horiz); let batX = FF.line; if (FF.track) batX += clamp(B.x - batX, -FF.track, FF.track);
    const room = B.x - FF.bodyX, openT = FW.openT ?? 0.3; let cramp = 0, stretch = 0;
    if ((b.hz || 0) <= -openT && sw.ax > 0.2 && room < (FW.crampRoom ?? 0.25)) cramp = clamp(((FW.crampRoom ?? 0.25) - room) / (FW.crampSpan ?? 0.25), 0, 1) * (1 - FF.soft); // backed away, ball followed you: no room
    if (!horiz && (((b.hz || 0) >= (FW.farT ?? 0.8) && sw.ax > 0.15) || Math.abs(room) > 0.8)) stretch = 1 - FF.soft;                // right across and reaching for the off side / lunging wide
    S.debug.footwork = { hips: hipsOf(C, sw.open ?? b.open ?? 0), hz: +(b.hz || 0).toFixed(2), body: +FF.bodyX.toFixed(2), room: +room.toFixed(2), matched: FF.matched, faceDeg: +FF.faceDeg.toFixed(1), q: +FF.q.toFixed(2), cramp: +cramp.toFixed(2), stretch: +stretch.toFixed(2) };
    let e = (B.x - batX) / halfW;
    // v20 horizontal bat: the blade lies ACROSS the line, so the ball's x offset is a position ALONG the blade (toe ↔ splice), not across the
    // face. The hands meet the ball within ±horizTrack along the arc; beyond that the strike slides toward toe/splice; off the blade = miss.
    // Edges on a horizontal bat come from HEIGHT (bottom edge below the comfort band; top edge above, handled below).
    let hAlong = 0; if (horiz) { const tr = C.horizTrack ?? 0.32, ax0 = B.x - batX; hAlong = Math.sign(ax0) * Math.max(0, Math.abs(ax0) - tr); e = hAlong / halfW; }
    if (sw.adj > 0) { const K = C.flickCtl, sc = Math.min(K.maxScatter, K.scatterPerDeg * sw.adj * (sw.late ?? 1) * (kit.pickup || 1)), u = hash01(S.seed, sw.tick, 1) * 2 - 1, w = hash01(S.seed, sw.tick, 2) * 2 - 1;
      e += u * sc; S.debug.lateAdjDeg = +sw.adj.toFixed(1); S.debug.scatter = +sc.toFixed(2); c += w * sc * K.heightShare; }
    if (sw.switchK > 0) { const K = C.react, sc = Math.min(C.flickCtl.maxScatter, K.switchScatter * sw.switchK * (kit.pickup || 1)), u = hash01(S.seed, sw.tick, 3) * 2 - 1, w = hash01(S.seed, sw.tick, 4) * 2 - 1;
      e += u * sc; c += w * sc * C.flickCtl.heightShare; S.debug.switchK = sw.switchK; S.debug.scatter = +((S.debug.scatter || 0) + sc).toFixed(2); } // v28 React: a late switch against the held stance
    S.debug.c = +c.toFixed(2); S.debug.e = +e.toFixed(2); S.debug.plane = horiz ? (BP.ffCross ? 'horizontal (cramped, front foot)' : 'horizontal') : 'vertical';
    if (c < -0.05 || c > 1.05 || Math.abs(e) > 1) { S.debug.contact = c > 1.05 ? 'miss (over bat)' : c < -0.05 ? 'miss (under bat)' : 'miss (line)'; return; }
    // v18 sweet spot: hands adjust height within a comfort band around the zone's natural sweet height, so a ball at a normal height for
    // the shot is middled when timed; outside the band the strike slides toward the toe / splice.
    const paceK = clamp(1 - Math.max(0, Math.hypot(B.vx, B.vy) - C.sweetBandPace.free) / C.sweetBandPace.span, 0.5, 1); // less time to adjust the hands vs real pace
    const band = BP.band * paceK, zErr = Math.max(0, Math.abs(B.z - Z.sweet) - band) / (Z.hi - Z.lo);
    // v18 across the line: vertical-bat aim far from the ball's natural direction (line -> natural aim) narrows the middle and pulls the aim back
    const aimDeg = Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI, natural = clamp((B.x - 0.0) * (C.acrossLine.degPerM), -70, 95);
    const defl = gram === 'glance' || gram === 'scoop'; // v26: glance / scoop use the ball's pace off an angled face, not a swing across the line
    const across = horiz || defl || sw.speed < 0.3 ? 0 : clamp((Math.abs(aimDeg - natural) - C.acrossLine.freeDeg) / C.acrossLine.spanDeg, 0, 1);
    const sweet = Math.max(0.15, Math.exp(-((zErr / (C.sweetSigma * kit.sweet)) ** 2)) * (1 - C.acrossLine.sweetLoss * across));
    const eAbs = Math.abs(e) * halfW;
    const edgeLimit = ((C.edgeAbs != null ? C.edgeAbs : C.edgeT * halfW) + (kit.edgeExtra || 0)) * (1 - C.acrossLine.edgeShrink * across) * (1 - (FW.stretchEdge ?? 0.5) * stretch);
    // v29 edges (Nelson 2026-10-25: "make edges off the bat ... a possibility"): the edge zone grows with a late (or early) swing, a stroke
    // played away from the body on the off side (the cover drive, the cut), and a ball that moved off the pitch (seam or turn); a well-timed stroke to a ball on the
    // line rarely finds an edge (edges.limitMul widens the middle)
    const EG = C.edges || {}, lateN = clamp(Math.max(0, -err) / (EG.lateFull ?? 0.05), 0, 1), earlyN = clamp(Math.max(0, err) / (EG.lateFull ?? 0.05), 0, 1);
    const reachN = clamp(((FF.line - FF.bodyX) - (EG.reachFree ?? 0.2)) / (EG.reachSpan ?? 0.35), 0, 1), /* the stroke's line far outside the body on the off side: the hands away from the body */ moveN = clamp((Math.abs(S.d.seamDev || 0) + Math.abs(S.d.turn || 0) * (EG.turnW ?? 0.5)) / (EG.moveFull ?? 1), 0, 1);
    const edgeZone = edgeLimit * (S.d.kind === 'spin' ? (EG.limitMulSpin ?? 1) : (EG.limitMul ?? 1)) * (1 + (EG.assistWiden ?? 0) * S.assist.level) /* the helper widens the middle */ * Math.max(EG.floor ?? 0.35, 1 - (EG.lateShrink ?? 0) * lateN - (EG.earlyShrink ?? 0) * earlyN - (EG.moveShrink ?? 0) * moveN - (e > 0 ? (EG.reachShrink ?? 0) * reachN : 0)); // the reach finds the outside edge
    let edge = horiz ? false : eAbs > edgeZone;
    if (horiz && !BP.ffCross) { const below = (Z.sweet - (BP.band * clamp(1 - Math.max(0, Math.hypot(B.vx, B.vy) - C.sweetBandPace.free) / C.sweetBandPace.span, 0.5, 1))) - B.z; if (below > edgeLimit) { edge = true; e = Math.sign(e || -1) * Math.min(1, (edgeLimit + below) / halfW); } } // bottom edge
    const vin = Math.hypot(B.vx, B.vy);
    const cEff = sweetC + Math.sign(B.z - Z.sweet) * zErr; // band-adjusted strike height for the launch rule
    const face = faceDir(C, sw, err, horiz, horiz ? c : cEff, sweetC, B.z); face.ang += FF.faceDeg * Math.PI / 180; // v26: hips that don't suit the drag open/close the face
    let ang = face.ang - Math.sign(aimDeg - natural) * across * C.acrossLine.pullBack * Math.PI / 180; // ang (math) = aimDeg - 90°, so this pulls the aim back toward the ball's natural side
    let v, elev, topEdge = false, jam = 0, faceAz = null;
    // v18 jammed: back-foot vertical bat to a ball below ~knee height at a 0.5 m contact plane (full ball) = squeezed off the bottom/inside edge
    if (!horiz && b.foot === 'back' && B.z < C.jam.z && sw.speed >= 0.3) jam = clamp((C.jam.z - B.z) / C.jam.span, 0, 1);
    if (cramp > 0.15 && !edge) { jam = Math.max(jam, cramp); S.debug.cramped = true; } // v26 cramped for room: squeezed off the inside / bottom edge
    const above = (B.z - Z.sweet - band) / (Z.hi - Z.lo); if (horiz && above > C.topEdge.cAbove && !edge) topEdge = true;
    if (edge) {
      // v29: a thin nick barely touches the bat: it keeps most of its pace, its line and its rise, and carries to the keeper and the slips;
      // a thick edge turns away (gully, third man; off the inside, fine leg) at real pace, lower. Outside edge (e > 0) to the off side
      const thin = clamp((eAbs - edgeZone) / EG.bandM, 0, 1), u1 = hash01(S.seed, sw.tick, 41), u2 = hash01(S.seed, sw.tick, 42);
      const base = Math.atan2(B.vy, B.vx), dev = (EG.devThick + (EG.devThin - EG.devThick) * thin + (u1 - 0.5) * EG.devJit + (e < 0 ? EG.insideExtra : 0)) * Math.PI / 180; // an inside edge turns more, toward fine leg and the pad
      ang = base - Math.sign(e) * dev;
      v = vin * (EG.keepThick + (EG.keepThin - EG.keepThick) * thin) * (0.92 + 0.16 * f) * (kit.edgeV || 1);
      const vz = Math.max(0, B.vz) * (EG.riseThick + (EG.riseThin - EG.riseThick) * thin) - EG.pushDown * (1 - thin) + (u2 - 0.5) * EG.vzJit;
      elev = Math.atan2(vz, Math.max(3.5, v));
      S.debug.contact = 'EDGE'; S.debug.edgeCm = +(eAbs * 100).toFixed(1); S.debug.edgeThin = +thin.toFixed(2); S.debug.edgeSide = e > 0 ? 'outside' : 'inside';
    } else if (topEdge) {
      // top edge off a horizontal bat: ball balloons off the upper edge, loses most pace, flies finer than the aim (behind square on the pull)
      const k = clamp((above - C.topEdge.cAbove) / 0.3, 0, 1);
      v = vin * 0.35 + C.batMax * sw.speed * f * 0.22;
      elev = (C.topEdge.minDeg + (C.topEdge.maxDeg - C.topEdge.minDeg) * k) * Math.PI / 180;
      ang = face.ang + Math.sign(aimDeg) * C.topEdge.finerDeg * Math.PI / 180; // finer than the aim on either side
      S.debug.contact = 'TOP EDGE';
    } else if (jam > 0) {
      // squeezed out: bottom/inside edge into the ground; heavy jam can drag it onto the stumps (played on)
      v = vin * (0.12 + 0.1 * (1 - jam)) + 2;
      ang = Math.atan2(B.vy, B.vx) + (hash01(S.seed, sw.tick, 11) - 0.65) * 0.9 * jam;
      elev = -8 * Math.PI / 180; edge = jam > 0.4;
      S.debug.contact = jam > 0.4 ? 'EDGE' : 'mistimed'; if (S.debug.cramped) S.debug.contact = jam > 0.4 ? 'EDGE' : 'CRAMPED'; S.debug.jam = +jam.toFixed(2); if (edge) S.debug.edgeCm = 'bottom';
    } else {
      const q = cutRock ? 1 - C.hipQuality * 0.3 * Math.max(0, b.hx) : cutFwd ? 1 - C.hipQuality * 0.4 * Math.max(0, -b.hx) : BP.ffCross ? 1 - C.hipQuality : horiz ? 1 - C.hipQuality * Math.max(0, b.hx) : b.foot === 'front' ? 1 - C.hipQuality * (1 - b.hx) : 1 - C.hipQuality * (1 + b.hx);
      S.debug.bodyQ = +q.toFixed(2); const qF = FF.q * (1 - (FW.stretchQ ?? 0.15) * stretch); // v26 footwork quality
      // v19: REAL COLLISION. The swing only supplies bat path (azimuth/lift), face normal, bat speed and timing; exit = impulse at the impact point.
      const K = C.collide || {}, A = S.assist || assistOf(C, S.d.bowler), zl = Z.hi - Z.lo;
      const dS = horiz ? hAlong : (cEff - sweetC) * zl, eX = horiz ? clamp((B.z - Z.sweet) * 0.15, -0.05, 0.05) : e * halfW;                                    // m from the sweet spot along the blade (+ toward handle), m across (+ off)
      const fall = (K.sweetFallM ?? 0.17) * kit.sweet * (1 + A.sweet);                       // COR falls away along the blade (vibration node)
      const eAlong = Math.exp(-((dS / fall) ** 2)), eAcross = 1 - (K.acrossLoss ?? 0.55) * (eX / halfW) ** 2;
      const eCol = Math.max(0.12, (kit.e || 0.51) * (0.35 + 0.65 * eAlong) * eAcross * (1 - C.acrossLine.sweetLoss * across * 0.6));
      const r = Math.max(0.25, (kit.rS || 0.62) - dS);                                       // impact radius from the hands (toe = longer lever)
      const Mrot = (kit.M || 0.87) * ((kit.rS || 0.62) / r) ** 2, Iroll = K.Iroll ?? 0.0016;  // effective mass: swing rotation + roll about the spine
      const Meff = 1 / (1 / Mrot + (eX * eX) / Iroll);
      // face normal: intended face (aim + timing skew + across-line drag) + dome/edge curvature, then the tier's face correction back toward intent
      const IF = impactFaceAz(C, sw, ang, face.ang, eX, horiz, A), az = defl ? (((gram === 'scoop' ? 0 : aimDeg * 0.5) - 90) * Math.PI / 180 + (face.ang - Math.atan2(sw.ay, sw.ax)) * 0.5) : IF.az, dome = IF.dome, dAz = A.face ? IF.corr / A.face : 0; faceAz = az; // assist never undoes the across-the-line drag
      const fEl = gram === 'scoop' ? 1.05 : face.faceElev, pEl = face.elev;                                            // face tilt, bat-path lift
      const n = [Math.cos(fEl) * Math.cos(az), Math.cos(fEl) * Math.sin(az), Math.sin(fEl)];
      // bat speed at the impact point: calibrated so a middled, perfectly timed full swing of the reference bat gives batMax exit off a static ball
      const kRef = (1 + (kit.e0 || 0.51)) * (kit.M0 || 0.87) / ((kit.M0 || 0.87) + (kit.mb || 0.16));
      const Vs = C.batMax * (kit.vbat || 1) * sw.speed * f * q * qF * (1 - 0.6 * e * e) * (1 - (K.acrossV ?? 1.0) * across) / kRef /* glancing: bat path crosses the ball line */ * (r / (kit.rS || 0.62)) * (defl ? 0.3 : 1);
      const pAz = Math.atan2(sw.ay, sw.ax) + (az - Math.atan2(sw.ay, sw.ax)) * (K.pathFollow ?? 1); // bat PATH: the swing line; the face can be open/closed to it
      const Vb = [Vs * Math.cos(pEl) * Math.cos(pAz), Vs * Math.cos(pEl) * Math.sin(pAz), Vs * Math.sin(pEl)];
      const sp = S.d.turn ? (K.spinKick ?? 0.12) * S.d.turn : 0, spinKick = sp ? [-sp * Math.sin(az), sp * Math.cos(az), 0] : null;
      const out = collide([B.vx, B.vy, B.vz], n, Vb, eCol, Meff, kit.mb || 0.16, defl ? 0.7 : C.tangCarry, spinKick) || [Vb[0], Vb[1], Vb[2]];
      const vh2 = Math.hypot(out[0], out[1]); v = Math.hypot(vh2, out[2]); elev = Math.atan2(out[2], vh2); ang = Math.atan2(out[1], out[0]);
      S.debug.collide = { e: +eCol.toFixed(3), Meff: +Meff.toFixed(3), batMs: +Vs.toFixed(1), domeDeg: +(dome * 180 / Math.PI).toFixed(1), assist: +A.level.toFixed(2), faceCorrDeg: +(dAz * A.face * 180 / Math.PI).toFixed(1) };
      S.debug.intentDeg = Math.round(Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI);
      S.debug.contact = eAlong * eAcross > 0.8 && f > 0.5 ? 'SWEET' : 'mistimed'; var collided = true;
    }
    if (across > 0) S.debug.acrossLine = +across.toFixed(2);
    S.debug.faceAngDeg = +(((faceAz ?? ang) * 180 / Math.PI) + 90).toFixed(2); // bat-face azimuth (cricket deg) before the incoming ball's tangential carry
    const vh = v * Math.cos(elev);
    const vinx = B.vx, viny = B.vy;
    B.vx = vh * Math.cos(ang); B.vy = vh * Math.sin(ang); B.vz = v * Math.sin(elev); B.bounced = false;
    if (!edge && !jam && !collided) { // v18: the face only reverses the normal component of the incoming ball; part of its tangential pace carries on (deflects late/fine)
      const nx = Math.cos(ang), ny = Math.sin(ang), dn = vinx * nx + viny * ny, tx = vinx - dn * nx, ty = viny - dn * ny, mu = C.tangCarry;
      B.vx += tx * mu; B.vy += ty * mu; }
    S.hit = { tick: S.tick };
    S.phase = 'hit';
    // v18 played on: an inside/bottom edge whose new path reaches the stumps breaks the wicket
    if (edge && B.vy > 0) { const P = { ...B }; for (let i = 0; i < C.hz && P.y < C.stumpsY; i++) stepBall(C, P, 1 / C.hz);
      if (P.y >= C.stumpsY && Math.abs(P.x) < C.stumpHalfW + C.ballR && P.z < C.stumpH) { if (reprieve(S, 3)) { const t = Math.max(0.05, (C.stumpsY - B.y) / Math.max(1, B.vy)), side = P.x >= 0 ? 1 : -1; B.vx += (side * (C.stumpHalfW + C.ballR + 0.04) - P.x) / t; S.debug.dodge = 'past'; S.reprieve = true; } // v26.2 beginner assist: the edge is softened so it runs just past the stumps (never 'hits but bails stay on')
        else { S.debug.shot = 'played on'; S.debug.contact = 'EDGE'; return finish(S, { runs: 0, out: true, how: 'BOWLED (played on)', playedOn: true, impact: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), vx: +P.vx.toFixed(2), vy: +P.vy.toFixed(2), vz: +P.vz.toFixed(2) } }); } } }
    const GL = { cut: 'back cut', latecut: 'late cut', fcut: 'forward cut', pull: 'pull', hook: 'hook' }, GV = { straight: 'straight drive', cover: 'cover drive', ondrive: 'on drive', flick: 'flick', bpunch: 'back-foot punch', glance: 'leg glance', scoop: 'scoop', slog: 'slog' };
    const shot = topEdge ? 'top edge' : edge ? 'edge' : S.debug.cramped ? 'cramped' : GL[gram] && horiz ? GL[gram] : GV[gram] && !horiz ? GV[gram] : sw.speed < 0.15 ? 'defence' : horiz ? (sw.ax < 0 ? (B.z > 1.4 ? 'hook' : 'pull') : (B.z > 1.3 ? 'upper cut' : 'cut')) : (b.foot === 'front' ? (sw.speed < 0.45 ? 'check drive' : 'drive') : 'back-foot punch');
    Object.assign(S.debug, { shot: shot + (sw.loft > 0 && !edge ? ' (lofted)' : ''), exitSpeed: +v.toFixed(1), exitAngleDeg: Math.round(Math.atan2(B.vx, -B.vy) * 180 / Math.PI), launchDeg: Math.round(elev * 180 / Math.PI), sweet: +sweet.toFixed(2), batSpeedF: +f.toFixed(2) });
    assignField(S);
  }

  // v16: defensive block. Forgiving by design: the bat is put in front of the pad early and held (no swing-timing gaussian),
  // widened effective face (bat + pad line), auto-lines a little toward the ball, edges only past defEdge, ball dies.
  function defendContact(S, sw, gram, kit) {
    const C = S.C, b = S.bat, B = S.ball, D = C.defence || {}, dt = 1 / C.hz;
    const ready = sw.tick * dt + (D.placeS ?? 0.16) * kit.pickup, tNow = S.tick * dt;
    S.debug.timingErrMs = Math.round((ready - tNow) * 1000); // + = late
    if (tNow < ready - (D.lateS ?? 0.06)) { S.debug.contact = 'miss (too late to defend)'; return; }
    const Z = C.vert[gram === 'fdef' ? 'front' : 'back'], hi = Z.hi + (gram === 'bdef' ? (D.bdefLift ?? 0.25) : 0);
    const c = (B.z - Z.lo) / (hi - Z.lo);
    const lineX = C.batX + b.shift, track = clamp(B.x - lineX, -(D.track ?? 0.12), D.track ?? 0.12), batX = lineX + track;
    const halfW = D.halfW ?? 0.24, e = (B.x - batX) / halfW;
    S.debug.c = +c.toFixed(2); S.debug.e = +e.toFixed(2); S.debug.plane = 'vertical'; S.debug.defence = gram;
    if (c < -0.05 || c > 1.08 || Math.abs(e) > 1) { S.debug.contact = c > 1.08 ? 'miss (over bat)' : c < -0.05 ? 'miss (under bat)' : 'miss (line)'; return; }
    const eAbs = Math.abs(e) * halfW, edge = eAbs > (D.edgeAbs ?? 0.1), vin = Math.hypot(B.vx, B.vy);
    let ang, v, elev;
    if (edge) { const base = Math.atan2(B.vy, B.vx); ang = base - Math.sign(e) * 14 * Math.PI / 180; v = vin * 0.3; elev = (0.6 + 1.2 * hash01(S.seed, sw.tick, 7)) / Math.max(4, v); S.debug.contact = 'EDGE'; S.debug.edgeCm = +(eAbs * 100).toFixed(1); }
    else { ang = -Math.PI / 2 + (hash01(S.seed, sw.tick, 5) - 0.5) * 0.9 + e * 0.5; v = (D.cor ?? 0.09) * vin + 1.2 * sw.speed; elev = (gram === 'bdef' ? -6 : -3) * Math.PI / 180; S.debug.contact = 'SWEET'; }
    const vh = v * Math.cos(elev); B.vx = vh * Math.cos(ang); B.vy = vh * Math.sin(ang); B.vz = edge ? v * Math.sin(elev) : -Math.min(5, 1 + B.z * 5); if (B.z <= 0.01 && B.vz < 0) B.vz = 0; /* dead bat: ball pushed down into the pitch */ B.bounced = false; // a defensive edge can carry to a catcher (the Grok comment had swallowed this)
    S.hit = { tick: S.tick }; S.phase = 'hit';
    Object.assign(S.debug, { shot: edge ? 'edge' : gram === 'fdef' ? 'forward defence' : 'back-foot defence', exitSpeed: +v.toFixed(1), exitAngleDeg: Math.round(Math.atan2(B.vx, -B.vy) * 180 / Math.PI), launchDeg: Math.round(elev * 180 / Math.PI), sweet: 1, batSpeedF: 1 });
    assignField(S);
  }

  // ---------------- fielding (v13: aerial catches + one primary chaser) ----------------
  // ball-only post-contact physics, shared by step() and the intercept planner so predictions match the sim exactly
  function stepBall(C, B, dt) {
    const vh = Math.hypot(B.vx, B.vy);
    if ((B.z > 0 || B.vz > 0) && C.wind) { const W = C.wind, rx = B.vx - W.x, ry = B.vy - W.y, k = 1 - C.airDrag * Math.hypot(rx, ry, B.vz) * dt; B.vx = W.x + rx * k; B.vy = W.y + ry * k; B.vz -= C.g * dt; } // the ground's wind (m/s, sim x and y): the drag is on the speed through the air
    else if (B.z > 0 || B.vz > 0) { const k = 1 - C.airDrag * Math.hypot(vh, B.vz) * dt; B.vx *= k; B.vy *= k; B.vz -= C.g * dt; }
    else if (vh > 0) { const nv = Math.max(0, vh - C.rollDecel * dt); B.vx *= nv / vh; B.vy *= nv / vh; }
    B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    if (B.z <= 0 && B.vz < 0) { B.z = 0; B.bounced = true; B.vz = -B.vz * C.groundE; if (B.vz < 0.5) B.vz = 0; }
  }
  function ballPath(C, B0, every = 2) {
    const B = { ...B0 }, dt = 1 / C.hz, out = []; let n = 0;
    while (n < 14 * C.hz) { stepBall(C, B, dt); n++; if (n % every === 0) out.push([n * dt, B.x, B.y, B.z, B.bounced]);
      if (Math.hypot(B.x, B.y) > C.boundaryR || (B.z === 0 && Math.hypot(B.vx, B.vy) < 0.05)) { out.push([n * dt, B.x, B.y, B.z, B.bounced]); break; } }
    return out;
  }
  const FC = C => C.catching;
  const isKeeper = i => i === 0;
  // v31 the fielder's body (FIELDING.md 2.2). F.wait: reaction left; F.spd, F.h: speed and heading; F.vmax: his top speed
  function bodyOf(C, S, F, i) { const K = C.body, kind = i === 0 ? 'keeper' : F.kind || 'ring';
    F.react = Math.max(0.05, (K.react[kind] ?? K.react.ring) + K.jitter * (hash01(S.seed, i, 7001) * 2 - 1));
    F.vmax = (K.vmax[kind] ?? K.vmax.ring) * C.fielderSpeed / K.refSpeed; F.wait = F.react; F.spd = 0;
    F.h = Math.atan2(C.stumpsY - (C.crease || 1.22) - F.y, -F.x); } // set, facing the striker
  // metres he can cover toward (x, y) in ta seconds from now: reaction left, a brake and plant for a big turn at speed, the turn, then
  // the exponential start toward vmax from his current speed
  function bodyReach(C, F, x, y, ta, side) { const K = C.body, want = Math.atan2(y - F.y, x - F.x), h = F.h ?? want;
    const err = Math.abs(Math.atan2(Math.sin(want - h), Math.cos(want - h))); let T = ta - Math.max(0, F.wait || 0), v = F.spd || 0;
    if (err > K.planErr && v > K.plantV) { const v1 = K.plantV * 0.8; T -= (v - v1) / K.decel; v = v1; }
    if (!(side && v < K.plantV)) T -= err / (v < K.plantV ? K.plantW : K.aLat / v); if (T <= 0) return 0; // side: a dive goes sideways from the ready stance, no turn first
    const vm = F.vmax || C.fielderSpeed; return Math.max(0, vm * T - (vm - Math.min(v, vm)) * K.tau * (1 - Math.exp(-T / K.tau))); }
  // seconds for his body to reach (x, y) from his state now (a search on bodyReach, 0.02 s steps)
  function bodyTime(C, F, x, y, maxS = 15) { const d = Math.hypot(x - F.x, y - F.y); if (d < 0.05) return 0; let t = 0; while (t < maxS && bodyReach(C, F, x, y, t) < d) t += 0.02; return t; }
  // one tick of his body toward (tx, ty), arriving at vArrive (0 = set there), top speed capped at vCap
  function bodyStep(C, F, tx, ty, vArrive, vCap, dt) {
    const K = C.body, dx = tx - F.x, dy = ty - F.y, d = Math.hypot(dx, dy), vm = Math.min(F.vmax || C.fielderSpeed, vCap ?? 1e9); let v = F.spd || 0;
    if (d < 0.01 && v < 0.05) { F.spd = 0; return; }
    const want = Math.atan2(dy, dx); let h = F.h ?? want; const err = Math.atan2(Math.sin(want - h), Math.cos(want - h));
    let vDes = Math.min(vm, Math.sqrt(vArrive * vArrive + 2 * K.decel * d)); if (Math.abs(err) > K.planErr && v > K.plantV) vDes = Math.min(vDes, K.plantV * 0.8);
    v = vDes > v ? Math.min(vDes, v + Math.max(0.5, vm - v) / K.tau * dt) : Math.max(vDes, v - K.decel * dt);
    const w = (v < K.plantV ? K.plantW : K.aLat / v) * dt; h += Math.max(-w, Math.min(w, err)); h = Math.atan2(Math.sin(h), Math.cos(h));
    const st = Math.min(v * dt, d); F.x += Math.cos(h) * st; F.y += Math.sin(h) * st; F.h = h; F.spd = st / dt; }
  // earliest time fielder F can meet the ball: airborne (catch envelope incl. dive) or on the ground; path times are from now
  function interceptFor(C, F, i, path, t0) {
    const K = FC(C), R = (x, y, t, side) => bodyReach(C, F, x, y, t - t0, side); let dive = null;
    for (const [t, x, y, z, bounced] of path) {
      if (t - t0 < (F.wait || 0) - 0.05) continue;
      const d = Math.hypot(x - F.x, y - F.y);
      if (!bounced && z > K.minZ && z < K.highZ && d - K.standR <= R(x, y, t)) {
        // settle under it: prefer the point where the ball has come down to chest height (more time, comfortable take)
        const j0 = path.findIndex(p => p[0] === t); let best = { t, x, y, z, air: true, run: Math.max(0, d - K.standR) };
        for (let j = j0 + 1; j < path.length && !path[j][4] && path[j][3] >= K.comfortZ - 0.3; j++) { const q = path[j]; if (q[3] <= K.comfortZ && Math.hypot(q[1] - F.x, q[2] - F.y) - K.standR <= R(q[1], q[2], q[0])) { best = { t: q[0], x: q[1], y: q[2], z: q[3], air: true, run: Math.hypot(q[1] - F.x, q[2] - F.y) }; break; } }
        return best;
      }
      if (!bounced && z > K.minZ && z < K.diveZ && t - t0 > (F.wait || 0) + K.diveWind && d - K.diveR <= R(x, y, t - K.diveWind, true)) return { t, x, y, z, air: true, dive: true, run: Math.max(0, d - K.diveR) };
      if (z < C.fieldZ && d - C.reach * 0.7 <= R(x, y, t)) return dive && t - dive.t <= K.footFirstS ? { t, x, y, z, air: false, run: Math.max(0, d - C.reach * 0.7) } : dive || { t, x, y, z, air: false, run: Math.max(0, d - C.reach * 0.7) };
      if (!dive && z < C.fieldZ && t - t0 > (F.wait || 0) + K.diveWind && d - K.groundDiveR <= R(x, y, t - K.diveWind, true)) dive = { t, x, y, z, air: false, dive: true, run: Math.max(0, d - K.groundDiveR) }; // v31 a dive stop, unless he can take it on his feet within footFirstS
      if (dive && t - dive.t > K.footFirstS) return dive;
    }
    return dive;
  }
  // exactly one primary chaser (best intercept time, his body: FIELDING.md 2.3); at most one cover behind him when the ball can pass him;
  // v31 roles at the hit (2.5): the keeper sprints to his stumps, the bowler (S.bowler, not a fielder index) runs to his, a backer for each
  // end runs behind the stumps on the line from the gather, fielders near the play walk a step or two, the rest stay set
  function assignField(S) {
    if (S.C.nets) { S.netProj = netsProject(S); return; } // v20 nets: no fielders — project the shot on an open field instead
    const C = S.C, B = S.ball, K = FC(C), KB = C.body, path = ballPath(C, B);
    if (!S.bodies) { S.bodies = true; S.fielders.forEach((F, i) => bodyOf(C, S, F, i));
      const BW = KB.bowler; S.bowler = { n: 'bowler', x: BW.x, y: -C.stumpsY + C.fieldErr.bowlerFollowM, react: BW.react, wait: BW.react, vmax: BW.vmax * C.fielderSpeed / KB.refSpeed, spd: 0, h: -Math.PI / 2, role: 'follow', tx: BW.x, ty: -C.stumpsY + C.fieldErr.bowlerFollowM }; }
    const last = path[path.length - 1], toRope = Math.hypot(last[1], last[2]) > C.boundaryR;
    const ints = S.fielders.map((F, i) => interceptFor(C, F, i, path, 0));
    let prim = -1, bt = 1e9; ints.forEach((r, i) => { if (r && r.t < bt) { bt = r.t; prim = i; } });
    const ropeT = i => { const F = S.fielders[i]; let t = 0; while (t < 20 && bodyReach(C, F, last[1], last[2], t) < Math.hypot(last[1] - F.x, last[2] - F.y)) t += 0.1; return t; };
    if (prim < 0) { let bd = 1e9; S.fielders.forEach((F, i) => { if (i > 0 && !F.close) { const t = ropeT(i); if (t < bd) { bd = t; prim = i; } } }); }
    for (const F of S.fielders) { F.chase = false; F.role = 'hold'; F.tx = F.x; F.ty = F.y; F.tInt = null; F.end = null; }
    const P = S.fielders[prim], I = ints[prim];
    P.chase = true; P.role = 'chase'; P.nextPlan = S.tick + Math.round(KB.replanS * C.hz);
    if (I) { P.tx = I.x; P.ty = I.y; P.tInt = I.t; P.air = !!I.air; P.diveG = !I.air && !!I.dive; } else { P.tx = last[1]; P.ty = last[2]; P.air = false; P.diveG = false; }
    // cover: behind the primary when the ball is fast past him / he must dive / it is racing to the rope
    let sec = -1;
    if (I || toRope) {
      const ix = I ? I.x : last[1], iy = I ? I.y : last[2], sp = Math.hypot(B.vx, B.vy), dl = Math.hypot(ix - B.x, iy - B.y) || 1, ux = (ix - B.x) / dl, uy = (iy - B.y) / dl;
      const useful = !I ? true : (I.dive || (!I.air && sp > K.backupSpeed && dl > 8));
      if (useful) {
        const bx = ix + ux * K.backupGap, by = iy + uy * K.backupGap; let bd = K.backupMaxRun;
        S.fielders.forEach((F, i) => { if (i === prim || i === 0) return; const d = Math.hypot(bx - F.x, by - F.y); if (d < bd) { bd = d; sec = i; } });
        if (sec >= 0) { const F = S.fielders[sec]; F.role = 'backup'; F.tx = Math.hypot(bx, by) > C.boundaryR - 1 ? bx * (C.boundaryR - 1) / Math.hypot(bx, by) : bx; F.ty = Math.hypot(bx, by) > C.boundaryR - 1 ? by * (C.boundaryR - 1) / Math.hypot(bx, by) : by; F.bx = F.tx; F.by = F.ty; }
      }
    }
    // the gather point, as far as anyone can tell at the hit: the primary's intercept, else where the ball stops or crosses the rope
    const gx = I ? I.x : last[1], gy = I ? I.y : last[2], inField = !(I && I.air) && Math.hypot(gx, gy - C.stumpsY) > 4;
    // the keeper to his stumps (a sprint), unless he is the chaser
    if (prim !== 0) { const Kp = S.fielders[0]; Kp.role = 'stumps'; Kp.tx = 0.15; Kp.ty = C.stumpsY + K.keeperStumpsGap; }
    // the bowler to his stumps when the ball goes in front of square
    if (S.bowler) { const Bw = S.bowler; if (gy < C.stumpsY - 4 && !(I && I.air && Math.hypot(gx, gy + C.stumpsY) > 25)) { Bw.role = 'stumps'; Bw.tx = (gx >= 0 ? 0.45 : -0.45); Bw.ty = -C.stumpsY - 0.35; } }
    // a backer for each end: the nearest free fielder to a point backDist behind the stumps on the line from the gather point
    if (inField) for (const end of [0, 1]) { const ey = end === 0 ? C.stumpsY : -C.stumpsY, dl = Math.hypot(0.1 - gx, ey - gy) || 1, ux = (0.1 - gx) / dl, uy = (ey - gy) / dl;
      const tx = 0.1 + ux * KB.backDist, ty = ey + uy * KB.backDist; let bi = -1, bd = KB.backerMaxRun;
      S.fielders.forEach((F, i) => { if (i === 0 || i === prim || i === sec || F.role !== 'hold') return; const d = Math.hypot(tx - F.x, ty - F.y); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) { const F = S.fielders[bi]; F.role = 'backer'; F.end = end; F.tx = tx; F.ty = ty; } }
    // everyone else: near the play, a step or two toward the ball's line at a walk; far from it, stay set
    S.fielders.forEach((F, i) => {
      if (F.role !== 'hold') return;
      let near = 1e9; for (const q of path) { near = Math.min(near, Math.hypot(q[1] - F.x0, q[2] - F.y0)); if (I && q[0] > I.t) break; }
      if (near > KB.walkNearM) { F.role = 'set'; F.tx = F.x; F.ty = F.y; return; }
      const ax = gx - F.x0, ay = gy - F.y0, l = Math.hypot(ax, ay) || 1, k = Math.min(K.holdStep, l * 0.08);
      F.role = 'adjust'; F.tx = F.x0 + ax / l * k; F.ty = F.y0 + ay / l * k;  // from the set position, so a re-plan never accumulates
    });
    S.debug.field = { primary: P.n, secondary: sec >= 0 ? S.fielders[sec].n : null, tInt: I ? +I.t.toFixed(2) : null, air: I ? !!I.air : false, dive: I ? !!I.dive : false,
      backers: S.fielders.filter(F => F.role === 'backer').map(F => F.n + '@' + (F.end === 0 ? 'keeper' : 'bowler')) };
  }
  // catch attempt at the ball's closest approach inside the fielder's envelope. Returns null (not in envelope yet) or a catch record
  function catchCheck(S, F, i, tSince) {
    const C = S.C, K = FC(C), B = S.ball, dt = 1 / C.hz;
    if (B.bounced || F.tried || B.z < K.minZ || B.z > K.highZ + 0.05) return null;
    const react = F.react ?? (isKeeper(i) || F.close ? C.keeperReact : C.fielderReact); if (tSince < react) return null;
    const KU = F.up && C.fieldSets ? C.fieldSets.keeper : null, keep = isKeeper(i) ? K.keeperReachMul * (KU ? KU.upReachMul : 1) : 1, d = Math.hypot(B.x - F.x, B.y - F.y); // v25: standing up = reflex takes, little dive
    { const nd0 = Math.hypot(B.x + B.vx * dt - F.x, B.y + B.vy * dt - F.y); if (B.vz < 0 && B.z > K.comfortZ && nd0 <= K.standR * keep * 0.95) return null; } // dropping in on top: let it come down to the hands
    const canDive = tSince > react + K.diveWind && B.z < K.diveZ, maxR = (canDive ? K.diveR : B.z > K.standZ ? K.highR : K.standR) * keep;
    if (d > maxR) return null;
    const nd = Math.hypot(B.x + B.vx * dt - F.x, B.y + B.vy * dt - F.y), nz = B.z + B.vz * dt;
    if (nd < d && nz > K.minZ) return null;  // still closing: wait for the best moment (closest approach)
    const rope = Math.hypot(F.x, F.y) > C.boundaryR - K.ropeBand;
    const type = d > K.standR * keep ? 'diving' : isKeeper(i) ? 'keeper' : rope ? 'boundary' : B.z > K.highTakeZ ? 'high' : (S.tick - (F.runTick ?? -1e9)) * dt < K.runWindow ? 'running' : 'standing';
    const vrel = Math.hypot(B.vx - (F.vx || 0), B.vy - (F.vy || 0), B.vz), reachF = d / (K.diveR * keep);
    const E = C.fieldErr, shin = B.z < E.shinZ ? E.shinAdd * (1 - B.z / E.shinZ) : 0, react0 = clamp(1 - (tSince - react) / E.rushS, 0, 1), gl = glare(S, F);
    const sitter = (type === 'standing' || type === 'running') && reachF < 0.3 && vrel < K.paceFree + 2 && B.z < 2.0 && !shin && !gl; // comfortable, at the body, not quick
    const raw = (K.base[type] + K.reachDrop * reachF * reachF + K.paceDrop * Math.max(0, vrel - K.paceFree) + (type === 'high' ? K.heightDrop * (B.z - K.highTakeZ) : 0) + shin + E.catchRushed * react0 + gl + (KU ? KU.upDropAdd : 0) + (KU && S.debug.contact === 'EDGE' ? ((C.edges || {}).upEdgeDrop ?? 0) : 0)) * errK(S) / skillOf(S, i); // v29: a nick to the keeper standing up is late to read
    const p = sitter ? Math.min(E.sitterMax, raw) : clamp(raw, K.pMin, K.pMax);
    const u = hash01(S.seed, S.tick, 977 + i);
    return { type, sitter, glare: +gl.toFixed(2), p: +p.toFixed(3), u: +u.toFixed(3), dropped: u < p, d: +d.toFixed(2), z: +B.z.toFixed(2), vrel: +vrel.toFixed(1), tick: S.tick, fielder: i, x: +B.x.toFixed(2), y: +B.y.toFixed(2) };
  }


  // ---------------- LBW / stumpings / running (v14) ----------------
  function padX(S) { return S.C.batX + S.bat.shift; }
  function pitchedOutsideLeg(S) { // RHB: −x = leg. Full toss (no bounce yet) treated as in-line for pitch.
    if (!S.bounce) return false;
    const m = (S.C.lbw && S.C.lbw.pitchMargin) || 0.06;
    return S.bounce.x < -(S.C.stumpHalfW + m);
  }
  // project ball from current state to the stumps plane; return {x,z,t} or null
  function projectToStumps(C, B) {
    const dy = C.stumpsY - B.y; if (dy <= 0 || B.vy <= 0.05) return null;
    const t = dy / B.vy; const x = B.x + B.vx * t; const z = B.z + B.vz * t - 0.5 * C.g * t * t;
    return { x, z, t };
  }
  function checkLBW(S, prevY) {
    const C = S.C, B = S.ball, L = C.lbw || {}; if (S.hit) return false;
    if (!S.bounce) return false; // no full-toss LBW in v14
    const padY = C.stumpsY - Math.min(planeDist(C, S.bat.hx), (C.crease || 1.22) + 0.08);
    if (!(prevY < padY && B.y >= padY)) return false;
    { const hw = C.padHalfW || 0.14, px = padX(S), across = Math.max(0, (S.bat.hz || 0) * C.shiftMax), lo = px - hw - ((C.footwork || {}).padTrail ?? 0.8) * across; // v26: shuffled across, the back pad trails in front of the stumps
      if (B.x < lo || B.x > px + hw) return false; if (across > 0.05) S.debug.lbwShuffle = true; }
    if (B.z < 0.05 || B.z > (C.padH || 0.52)) return false;
    if (pitchedOutsideLeg(S)) return false;
    // must pitch in line (not outside off beyond margin either for easy tiers — still allow outside-off pitching for LBW as real cricket)
    const impactM = L.impactMargin != null ? L.impactMargin : 0.1;
    if (Math.abs(B.x) > C.stumpHalfW + impactM) return false;
    const pr = projectToStumps(C, B); if (!pr || pr.z < 0.08 || pr.z > C.stumpH - 0.05) return false;
    const clip = Math.abs(pr.x) - C.stumpHalfW; const uc = L.umpireCall != null ? L.umpireCall : 0.045;
    if (clip > uc) return false;
    if (clip > -uc) { S.debug.lbw = 'umpire-call'; return false; }
    S.debug.lbw = 'out'; S.debug.lbwX = +pr.x.toFixed(3); return true;
  }
  function checkStumping(S) {
    const C = S.C, B = S.ball, K = C.stump || {}; if (S.hit || S.d.kind !== 'spin') return false;
    if (S.bat.leave) return false; // a leave keeps the back foot in the ground: never stumped (Nelson 2026-10-24: an appeal and out on a leave)
    // out of crease = contact plane / front pad beyond the popping crease (not merely "weight forward")
    const outCrease = planeDist(C, S.bat.hx) > (C.crease || 1.22) + 0.02;
    if (!outCrease) return false;
    // keeper gathers: ball near keeper and low enough to glove
    const ky = K.keeperGatherY != null ? K.keeperGatherY : 12.4, kr = K.keeperGatherR != null ? K.keeperGatherR : 1.1;
    if (Math.hypot(B.x - 0.15, B.y - ky) > kr) return false;
    if (B.z > 1.4 || B.z < 0) return false;
    // must have passed the stumps (missed / beaten)
    if (B.y < C.stumpsY) return false;
    return true;
  }
  // ---------------- v31 running between the wickets (RUNNING.md phase 2; Nelson 2026-10-30) ----------------
  // Each batter is a point on the pitch line: p = metres from the striker's popping crease (0) toward the bowler's (L). His ground at an end
  // is decided by what is grounded nearest that line (Law 30): the bat carried (carryReach), grounded in the last strides (groundReach) or in a
  // dive (diveReach). Going: a = A (1 - v / V), A = V / tau (a fast first step). Into a line where he turns or watches he brakes (brake) to
  // vIn as the bat crosses, then turns facing the ball (turnS); on the last run he runs through. The ball stays live after the gather: every
  // call counts until the ball is dead; a run counts only when both batters complete it; no call, no run.
  function RK(C) { return C.running; }
  function newRun(C) { const K = RK(C), L = 2 * C.stumpsY - 2 * (C.crease || 1.22);
    const mk = (p, end) => ({ p, v: 0, end, goal: end, start: null, state: 'set', bat: 'grounded', reach: K.groundReach, turnT: 0, plan: null, safe: end, dive: null, upT: 0, side: 1, waitT: 0, made: 0, walk: false });
    return { L, intent: 0, called: false, going: false, completed: 0, legFrom: 0, s: mk(-K.strikerStartP, 0), n: mk(L + K.backUp.startP, 1), sProg: 0, nProg: 1, gatherTick: null, throwEnd: null, throwTick: null, throwArrive: null, track: [], calls: [] }; }
  // the non-striker backs up with the bowler (Nelson 2026-10-30: "walked down the pitch with the bowler a bit"): from backUp.startS before the
  // release he walks in at backUp.v until the ball is played (at most holdS after the release), then eases to a stop; a function of the tick
  function backUpAt(S, tick) { const C = S.C, B = RK(C).backUp, L = S.run.L, t0 = S.releaseTick - Math.round(B.startS * C.hz), t1 = Math.min(S.hit ? S.hit.tick : 1e9, S.releaseTick + Math.round(B.holdS * C.hz)), dt = 1 / C.hz; // he walks until the ball is played (at most holdS after the release)
    if (tick <= t0) return { p: L + B.startP, v: 0 };
    const walk = Math.min(tick, t1) - t0, d1 = walk * dt * B.v; if (tick <= t1) return { p: L + B.startP - d1, v: -B.v };
    const te = (tick - t1) * dt, ts = B.v / B.decel, u = Math.min(te, ts), d2 = B.v * u - 0.5 * B.decel * u * u; return { p: L + B.startP - d1 - d2, v: te < ts ? -(B.v - B.decel * u) : 0 }; }
  // the striker's recovery from his stroke before his first stride (s), by the stroke (S.debug.shot, the batting interface)
  function recoverS(S) { const R = RK(S.C).recover, sh = (S.debug && S.debug.shot) || '';
    const base = /defence/.test(sh) ? R.def : /sweep|scoop/.test(sh) ? R.sweep : /slog/.test(sh) ? R.slog : /cut|pull|hook/.test(sh) ? R.cut : /edge|cramped/.test(sh) ? R.edge : R.drive;
    return base + (/lofted/.test(sh) ? R.lofted : 0); }
  const lineOf = (R, end) => end === 1 ? R.L : 0, dirTo = end => end === 1 ? 1 : -1;
  const moving = r => r.state === 'accel' || r.state === 'run' || r.state === 'brake' || r.state === 'walk';
  // metres the batter is short of his ground at `end` (+ short, - in by): the part grounded nearest that line. Law 30.1.2: once grounded
  // beyond the line while running or diving in, a bat or body that leaves the ground after does not put him out (r.safe, until he leaves)
  function shortOf(K, R, r, end) { const d = dirTo(end), toward = r.goal === end || (r.end === end && !moving(r)), m = (lineOf(R, end) - (r.p + d * (toward ? r.reach : K.footReach))) * d;
    return r.safe === end ? Math.min(-0.01, m) : m; }
  const crossed = R => (R.s.p - R.n.p) * (R.s.goal === 1 ? 1 : -1) >= 0;
  function runCall(S, call) {
    const C = S.C, R = S.run, K = RK(C); R.called = true; R.calls.push([S.tick, call]);
    if (call === 'go' || call === 'yes') {
      if (R.completed >= K.maxRuns) return; // no more runs than the game counts
      if (!R.going) { // a new run: from the stand after contact, or from a watch at the end of a run
        R.going = true; R.intent = R.completed + 1; R.legFrom = R.s.end;
        for (const r of [R.s, R.n]) { r.goal = 1 - r.end; r.plan = null; r.walk = false;
          if (r.start == null) r.start = r === R.s ? Math.max(S.tick, S.hit.tick + Math.round(recoverS(S) * C.hz)) : S.tick;
          else if (!moving(r) && r.turnT <= 0) r.waitT = K.watchReactS; } }
      else R.intent = Math.min(K.maxRuns, Math.max(R.intent, R.completed + 2)); // "again": the next run, turned at once
    } else if (call === 'no' || call === 'stop' || call === 'back') {
      if (!R.going) return;
      if (crossed(R) && [R.s, R.n].every(r => r.goal !== r.end)) R.intent = R.completed + 1; // crossed: finish this run and stop there
      else { R.intent = R.completed; for (const r of [R.s, R.n]) { r.goal = r.end; r.plan = 'home'; } } // not crossed: back to the end they left
    } // 'wait' is no call (v31)
  }
  // with no more runs called, at a line: run through when the ball is coming to that end or is back over the stumps; else ground the bat,
  // turn facing the ball and watch (a second run may be on)
  // the throw the batters read (RUNNING.md 2.7, agreed with fielding-feel 2026-10-30): fielding's S.throwPlan { end, releaseTick, arriveTick,
  // breakTick, target, from } (provisional end and release at the gather, final at the release), else the stand-in's S.field
  // breakTick: the put-down's tick once it happens, before that fielding's predicted break (S.field.breakAt, "the batters' dive reads it")
  function throwOf(S) { const P = S.throwPlan, Bk = S.field && S.field.breakAt; if (P) return { end: P.end, releaseTick: P.releaseTick, arriveTick: P.arriveTick, breakTick: P.breakTick ?? (Bk && Bk.end === P.end ? Bk.tick : null), target: P.target, from: P.from };
    const F = S.field, T = F && F.throw; return T ? { end: T.end, releaseTick: T.releaseTick, arriveTick: T.arriveTick, breakTick: F.breakAt ? F.breakAt.tick : null, target: T.target, from: T.from } : null; }
  const ballDead = S => (S.field && S.field.state === 'dead') || (S.ballDeadTick != null && S.tick >= S.ballDeadTick);
  function endPlan(S, r) { const F = S.field; if (ballDead(S) || (F && F.state === 'held' && F.atStumps != null)) return 'through';
    const T = throwOf(S); if (T && T.end === r.goal) return 'through'; return 'watch'; }
  function stepRunner(S, r, tick, dt, opt = {}) {
    const C = S.C, K = RK(C), R = S.run, V = K.vmax, A = V / K.tau;
    if (r === R.n && r.start == null) { // no call yet: backing up with the bowler; once the fielder has the ball and no run is on, back to his ground
      if ((S.field || S.throwPlan) && !R.going) { r.start = tick; r.walk = true; r.goal = r.end; r.plan = 'home'; r.state = 'walk'; }
      else { const b = backUpAt(S, tick); r.p = b.p; r.v = b.v; r.state = b.v ? 'walk' : 'set'; r.bat = 'grounded'; r.reach = K.groundReach; return; } }
    if (r.start == null || tick < r.start) { r.v = 0; return; } // the striker recovers from his stroke
    if (r.waitT > 0) { r.waitT -= dt; r.v = 0; return; }
    if (r.upT > 0) { r.upT -= dt; r.v = 0; r.state = 'up'; if (r.upT <= 0) { r.state = 'home'; r.dive = null; r.reach = K.groundReach; r.bat = 'grounded'; } return; }
    if (r.turnT > 0) { r.p += r.v * dt; r.v *= Math.max(0, 1 - dt / r.turnT); r.turnT -= dt; r.state = 'turn';
      if (r.turnT <= 0) { r.v = 0; const back = r.plan === 'home'; r.plan = back ? 'home' : null;
        if (r.walk) r.state = 'walk'; else if (R.going && R.intent > r.made) { r.goal = 1 - r.end; r.state = 'accel'; } else if (shortOf(K, R, r, r.goal) > 0) r.state = 'accel'; /* sent back: on home */ else r.state = 'watch'; } return; }
    if (r.dive) { r.reach = K.groundReach + (K.diveReach - K.groundReach) * Math.min(1, (tick - r.dive) / Math.max(1, Math.round((K.diveRampS || 0) * C.hz))); // the bat reaches out over the launch
      r.v = Math.sign(r.v) * Math.max(0, Math.abs(r.v) - K.diveSlideDecel * dt); r.p += r.v * dt; r.state = 'dive'; if (!r.v) r.upT = K.getUpS; if (r.end !== r.goal && shortOf(K, R, r, r.goal) <= 0) { r.end = r.goal; r.made++; r.safe = r.goal; } return; }
    const G = r.goal, d = dirTo(G), line = lineOf(R, G);
    if (r.end === G && !moving(r) && r.state !== 'home') { r.v = 0; return; } // grounded at his end (set, watch), facing the ball
    if (r.state === 'home') { const nv = Math.max(0, Math.abs(r.v) - K.throughDecel * dt); r.p += Math.sign(r.v) * nv * dt; r.v = Math.sign(r.v) * nv; return; } // ran through: easing to a stop
    if (r.safe != null && r.safe !== G) r.safe = null; // left his ground for another run
    // moving away from the goal (sent back, or a late call after running through): brake, then turn round facing the ball
    if (r.v * d < -1e-6) { const nv = Math.max(0, Math.abs(r.v) - K.brake * dt); r.p += Math.sign(r.v) * nv * dt; r.v = Math.sign(r.v) * nv; r.state = 'brake'; if (!nv) { r.turnT = K.turnS; r.side = turnSide(S, r, d); } return; }
    let sp = Math.abs(r.v); const rem = (line - d * K.groundReach - r.p) * d, brakeD = sp > K.vIn ? (sp * sp - K.vIn * K.vIn) / (2 * K.brake) : 0;
    if (r.plan == null && (rem <= brakeD + 2 * sp * dt || (line - r.p) * d < K.groundFromM)) r.plan = R.going && R.intent > r.made + 1 ? 'turn' : endPlan(S, r);
    if (r.plan === 'watch' && R.going && R.intent > r.made + 1) r.plan = 'turn'; // "again" while he slows in: turn at once
    const vTop = r.walk ? K.walkV : V;
    if ((r.plan === 'turn' || r.plan === 'watch') && rem <= brakeD && sp > K.vIn) { sp = Math.max(K.vIn, sp - K.brake * dt); r.state = 'brake'; }
    else { sp = Math.min(vTop, sp + A * (1 - sp / V) * dt); r.state = r.walk ? 'walk' : sp < 0.9 * V ? 'accel' : 'run'; }
    r.v = d * sp; r.p += r.v * dt;
    // the bat: carried, then grounded for the last strides into the line and over it
    const remLine = (line - r.p) * d; r.bat = remLine < K.groundFromM ? 'grounded' : 'carried'; r.reach = r.bat === 'grounded' ? (r.plan === 'through' || r.plan === 'home' ? (K.throughReach ?? K.groundReach) : K.groundReach) : K.carryReach; // a lunge into a turn reaches further than the bat slid in at speed
    const TP = throwOf(S), B = TP && TP.breakTick != null ? { end: TP.end, tick: TP.breakTick } : null; if (!opt.noDive && !r.walk && B && B.end === G && B.tick > tick) { // the dive: the wicket goes down at his end before he is in by running
      const tLeft = (B.tick - tick) * dt, win = S.assist && S.assist.level > 1 ? K.diveWindowCoach : K.diveWindowS, short = remLine - sp * tLeft;
      if (tLeft <= win && tLeft >= (K.diveRampS || 0) && short > K.groundReach && short <= K.diveReach && sp > 2) { r.dive = tick; r.bat = 'dive'; r.state = 'dive'; if (S.runPlan) (S.runPlan.dive = S.runPlan.dive || []).push(r === R.s ? 'striker' : 'non-striker'); } }
    // in his ground at the goal: the bat (or body) grounded over the line. A walk back stops with the body behind the line
    if (r.walk ? (r.p - line) * d >= K.walkInM : shortOf(K, R, r, G) <= 0) {
      if (r.end !== G) { r.end = G; r.made++; } r.safe = G;
      if (r.walk) { r.walk = false; r.v = 0; r.state = 'set'; r.plan = null; }
      else if (r.plan === 'turn' || r.plan === 'watch') { r.turnT = K.turnS; r.side = turnSide(S, r, -d); }
      else if (!r.dive) { r.state = 'home'; r.plan = null; } }
  }
  // the side he turns to: facing the ball (its sim x against his running line, for his new direction). +1 = turns to his left
  function turnSide(S, r, newDir) { const K = RK(S.C), bx = S.ball ? S.ball.x : 0, lx = r === S.run.s ? K.laneS : K.laneN; return (bx - lx) * newDir >= 0 ? 1 : -1; }
  function stepPair(S, tick, dt, opt) { const R = S.run; stepRunner(S, R.s, tick, dt, opt); stepRunner(S, R.n, tick, dt, opt);
    R.completed = Math.max(0, Math.min(R.s.made, R.n.made)); const K = RK(S.C);
    if (R.going && R.completed >= R.intent && [R.s, R.n].every(r => r.end === r.goal && shortOf(K, R, r, r.goal) <= 0)) R.going = false; R.legFrom = R.s.end; }
  function stepRunners(S, dt) {
    const C = S.C, R = S.run, prevComp = R.completed;
    stepPair(S, S.tick, dt);
    R.sProg = R.s.p / R.L; R.nProg = R.n.p / R.L;
    if (S.tick % 8 === 0 || R.completed !== prevComp) R.track.push([S.tick, +R.s.p.toFixed(3), +R.n.p.toFixed(3), R.s.state, R.n.state, R.s.bat, R.n.bat]);
    // the wicket put down this tick (fielding sets S.wicketDown): the run-out verdict, where the batters are on this tick
    const W = S.wicketDown; if (W && W.tick === S.tick && !W.judged) { W.judged = true; const g = groundCheck(S, W.end); W.verdict = g;
      if (g.out && g.short < RK(C).letOffM && reprieve(S, 6)) { const r = g.batter === 'striker' ? R.s : R.n; if (r.end !== W.end) { r.end = W.end; r.made++; } r.safe = W.end; W.reprieve = true; S.reprieve = true; g.out = false; } // Coach: a close run-out is let off (the bat just in)
      if (g.out) return finish(S, { runs: R.completed, out: true, how: 'RUN OUT (' + (W.byName || 'fielder') + ')', runOut: g.batter, shortBy: +g.short.toFixed(2), part: g.part, runPlan: S.runPlan || null, strikeRotated: (R.completed % 2) === 1 }); }
    if (ballDead(S) && S.phase !== 'done') return deadBall(S);
  }
  // Law 30.2: the ground at `end` belongs to the batter nearer it. { out, batter, short, part }
  function groundCheck(S, end) { const K = RK(S.C), R = S.run, cy = lineOf(R, end), r = Math.abs(R.s.p - cy) <= Math.abs(R.n.p - cy) ? R.s : R.n, short = shortOf(K, R, r, end);
    return { out: short > 0.005, batter: r === R.s ? 'striker' : 'non-striker', short: +short.toFixed(3), part: r.dive ? 'dive' : r.bat === 'grounded' ? 'bat' : 'body' }; }
  function groundMargin(R, end, K) { const cy = lineOf(R, end), r = Math.abs(R.s.p - cy) <= Math.abs(R.n.p - cy) ? R.s : R.n; return shortOf(K, R, r, end); }
  // fielding calls this on the tick the wicket at `end` is put down (a direct hit, the take and break, or a keeper or bowler holding the ball
  // over his stumps while a batter running to that end is out of his ground: any tick). The verdict comes after the batters step this tick
  function wicketDown(S, end, opt = {}) { S.wicketDown = { end, tick: S.tick, how: opt.how || 'take', by: opt.by ?? null, byName: opt.byName || null }; return groundCheck(S, end); }
  function groundMarginOf(S, end) { return groundMargin(S.run, end, RK(S.C)); } // metres the batter at risk at `end` is short (+) or in (-) now
  // both batters grounded and still (fielding's dead-ball test, Law 20 "finally settled")
  function runnersSettled(S) { const R = S.run, K = RK(S.C); if (R.going) return false; return [R.s, R.n].every(r => Math.abs(r.v) < 0.05 && !(r.turnT > 0) && !(r.upT > 0) && !r.walk && shortOf(K, R, r, r.end) <= 0); }
  // the batter who must reach `end`: metres short of his ground (+) `dtS` seconds ahead. plan 'asCalled' (the calls so far) or 'goNow' (Run
  // pressed now). A copy: never changes S. No dives in the projection.
  function runnerProject(S, end, dtS, plan = 'asCalled') {
    const P = { ...S, run: JSON.parse(JSON.stringify(S.run)), result: null, phase: 'hit', wicketDown: null }; if (plan === 'goNow' && S.hit) runCall(P, 'go');
    const n = Math.max(0, Math.round(dtS * S.C.hz)); for (let i = 1; i <= n; i++) { P.tick = S.tick + i; stepPair(P, P.tick, 1 / S.C.hz, { noDive: true }); }
    return groundMargin(P.run, end, RK(S.C)); }
  // the partner's read (display only; the sim never reads it): 'yes', 'wait' or 'no' for the run that Run would start or add now. For each end:
  // the tick the batter who finishes there grounds (Run pressed now), against the earliest the wicket can be put down there (the projected
  // gather or the throw in flight, plus the take). margin = metres he would be short at that tick (+ short), at running speed
  function finishTicks(S, plan, delay = 0) { const P = { ...S, run: JSON.parse(JSON.stringify(S.run)), result: null, phase: 'hit', wicketDown: null }, R = P.run, out = {}; if (plan === 'goNow' && S.hit && !delay) runCall(P, 'go');
    let goal = delay && plan === 'goNow' ? null : R.intent; // the run to finish: the one Run starts or adds (delay ticks from now)
    for (let i = 1; i <= 12 * S.C.hz && (R.going || goal == null); i++) { P.tick = S.tick + i; if (goal == null && i === delay) { runCall(P, 'go'); goal = R.intent; } stepPair(P, P.tick, 1 / S.C.hz, { noDive: true });
      if (goal != null) for (const r of [R.s, R.n]) if (r.made >= goal && out[r.end] == null) out[r.end] = P.tick; }
    for (const r of [R.s, R.n]) if (out[r.goal] == null && r.made < goal) out[r.goal] = 1e9; return out; }
  // a copy of the ball for a look ahead: everything but the config is its own, so the look ahead never changes S (the sim's result and a
  // ranked replay do not depend on whether the read was shown)
  function copyS(S) { const O = { ...S, C: null, trail: [], _gather: undefined, run: { ...S.run, track: [] } }; let T;
    try { T = structuredClone(O); } catch (e) { T = JSON.parse(JSON.stringify(O)); } T.C = S.C; return T; } // a page's own field on S that cannot be cloned falls back to JSON
  // where, when and how the ball will be gathered if Run is pressed `delay` ticks from now (v32.1): the sim run ahead on a copy to the
  // gather, so a fielder who attacks the ball or flicks it underarm because the batters are running is foreseen. With the gather comes
  // fielding's provisional plan: the earliest the ball can reach each end's stumps (a hard shy with no error, throwPlan.arriveBy).
  // Null for a catch or a boundary. Once per ball, and again when a run starts (Run pressed `delay` after the first read: a later call
  // gives the fielder less reason to hurry, so the first look ahead is the earlier gather). `budget` (2026-10-31, the phone's long tasks):
  // at most that many steps on this call; undefined while the look ahead is still on its way (the copy is taken on the first call and
  // stepped on, so the answer is the one a single call then would give)
  function gatherAhead(S, delay = 0, budget = Infinity) { let J = S._gather && S._gather.going === S.run.going ? S._gather : null; if (J && J.done) return J.g;
    if (!J) J = S._gather = gatherJob(S, delay); return gatherStep(J, budget) ? J.g : undefined; }
  // the look ahead as a job (2026-11-03): gatherJob copies S, gatherStep steps it (true when it has the gather). The renderer can begin one
  // from its own copy of the same state before the hit frame (src/fielders.js) and hand it to the read with seedRead
  function gatherJob(S, delay) { const T = copyS(S); T.wicketDown = null; T.runPlan = null; return { going: S.run.going, T, n: 0, call: !S.run.going, delay, done: false, g: null, tick: S.tick }; }
  function gatherStep(J, budget = Infinity) { if (J.done) return true; const T = J.T; let b = 0;
    while (T.phase === 'hit' && !T.field && !T.throwPlan && J.n < 25 * T.C.hz) { if (b++ >= budget) return false; J.n++; if (J.call && J.n === J.delay + 1) runCall(T, 'go'); step(T); }
    const TP = T.throwPlan, g = TP ? { tick: TP.gatherTick ?? T.tick, at: TP.from, arriveBy: TP.arriveBy || null, kind: TP.kind } : T.field ? { tick: T.field.gatherTick, at: T.field.at } : null;
    J.done = true; J.T = null; J.g = g; return true; }
  const readDelay = C => Math.round((RK(C).readReactS ?? 0) * C.hz); // the read's own delay before its Run (runRead)
  function seedRead(S, J) { if (J && J.done && J.tick === S.tick && J.going === S.run.going && !S._gather) S._gather = J; } // a finished job from the same state at this tick
  function runRead(S, budget = Infinity) { // null while the look ahead is on its way (a budget: main.js)
    const C = S.C, K = RK(C); if (!S.hit || S.phase !== 'hit' || C.nets) return null;
    if (S.run.completed >= K.maxRuns || (S.run.going && S.run.intent >= K.maxRuns)) return { call: 'no', margin: 99 };
    // v32.1 (the read's honesty, SX10): the read is for a batter who calls Run readReactS after the light changes, so his run starts that
    // late; and before the gather it is the earliest likely run-out: the look ahead with Run pressed then (a fielder attacks or flicks the
    // ball because they are running) and the fastest throw from where he gathers it (fielding's arriveBy: a hard shy at once, no error),
    // plus readBoundS: a real throw is that perfect shy on few balls (tuned so a green-only batter is run out on at most 3 percent of calls).
    // After the release it is the throw itself
    const hz = C.hz, now = S.tick, F = S.field, react = readDelay(C), fin = finishTicks(S, 'goNow', react), take = Math.round(K.readTakeS * hz), bound = Math.round((K.readBoundS ?? 0) * hz), second = Math.round((K.secondThrowRelS + 20 / C.throwSpeed) * hz); let gTick, gx, gy;
    const brk = {}, TP = throwOf(S), arr = TP && (TP.breakTick ?? TP.arriveTick ?? (TP.from ? TP.releaseTick + Math.round(Math.hypot(TP.from[0] - 0.1, TP.from[1] - (TP.end === 0 ? C.stumpsY : -C.stumpsY)) / C.throwSpeed * hz) : null)), by = S.throwPlan && S.throwPlan.provisional && S.throwPlan.arriveBy;
    if (TP && arr != null && by && TP.breakTick == null) { for (const e of [0, 1]) brk[e] = by[e] != null ? by[e] + bound : e === TP.end ? arr + take : arr + take + second; } // held: either end, a shy at once
    else if (TP && arr != null) { brk[TP.end] = arr + (TP.breakTick != null ? 0 : take); brk[1 - TP.end] = arr + take + second; }
    else if (F && F.state === 'held' && F.atStumps != null) { brk[F.atStumps] = now + take; brk[1 - F.atStumps] = now + take + second; }
    else { if (F && F.state === 'held') { gTick = now; gx = F.at[0]; gy = F.at[1]; } else { const g = gatherAhead(S, react, budget); if (g === undefined) return null; if (!g) return pack(99); // caught or a boundary: no run
        if (g.arriveBy) { for (const e of [0, 1]) brk[e] = g.arriveBy[e] != null ? g.arriveBy[e] + bound : 1e9; gTick = null; } else { gTick = g.tick; gx = g.at[0]; gy = g.at[1]; } }
      if (gTick != null) for (const e of [0, 1]) brk[e] = gTick + Math.round((C.throwReleaseS + Math.hypot(gx - 0.1, gy - (e === 0 ? C.stumpsY : -C.stumpsY)) / C.throwSpeed + K.readTakeS) * hz); }
    let worst = -1e9; for (const e of [0, 1]) if (fin[e] != null) worst = Math.max(worst, (fin[e] - brk[e]) / hz * K.vmax);
    return pack(worst === -1e9 ? -9 : worst);
    function pack(m) { const T = K.read; return { call: m <= T.yes ? 'yes' : m <= T.wait ? 'wait' : 'no', margin: +Math.min(99, m).toFixed(2) }; } }
  // ---- the ball after the gather (stand-in for fielding-feel's live ball, sim v31 step 4: same fields, S.field / S.wicketDown) ----
  // At the gather the fielder holds the ball, releases it after throwReleaseS, it flies to the end fielding chose and either breaks the wicket
  // there (a shy, or the collector's take) or is held by the collector; an overthrow runs loose, is gathered and returned. The ball is dead when
  // it is held at the stumps and both batters are grounded and still.
  function throwTo(S, holder, from, end, opt = {}) { const C = S.C, hz = C.hz, ey = end === 0 ? C.stumpsY : -C.stumpsY, dist = Math.hypot(from[0] - 0.1, from[1] - ey);
    const rel = S.tick + Math.round((opt.releaseS ?? C.throwReleaseS) * hz), arr = rel + Math.round(dist / (opt.speed || C.throwSpeed) * hz) + Math.round((opt.delayS || 0) * hz);
    S.field = { stub: true, state: 'held', holder, at: from, atStumps: null, gatherTick: S.tick, throw: { end, from, releaseTick: rel, arriveTick: arr, target: opt.target || 'return', kind: opt.kind || 'clean' }, breakAt: opt.target === 'stumps' && opt.kind !== 'overthrow' ? { end, tick: arr } : null, ot: opt.ot || null, byName: opt.byName }; }
  function stepLive(S, dt) {
    const C = S.C, F = S.field, B = S.ball, T = F.throw, hz = C.hz, K = RK(C), R = S.run;
    if (F.state === 'loose') { const u = clamp((S.tick - F.loose.t0) / Math.max(1, F.loose.t1 - F.loose.t0), 0, 1), e = 1 - (1 - u) * (1 - u); B.x = F.loose.a[0] + (F.loose.b[0] - F.loose.a[0]) * e; B.y = F.loose.a[1] + (F.loose.b[1] - F.loose.a[1]) * e; B.z = 0.04;
      if (S.tick >= F.loose.t1) { if (F.loose.rope) return finish(S, { runs: R.completed + (R.going && crossed(R) ? 1 : 0) + 4, out: false, how: 'OVERTHROW: 4 more (' + F.byName + ')', overthrow: F.ot, runPlan: S.runPlan, strikeRotated: ((R.completed + (R.going && crossed(R) ? 1 : 0)) % 2) === 1 });
        const e2 = chooseEnd(S, F.loose.b, C.throwReleaseS); S.throwsN = (S.throwsN || 0) + 1; throwTo(S, F.loose.by, F.loose.b, e2.end, { target: e2.shy ? 'stumps' : 'return', byName: F.loose.byName }); } return; }
    if (F.state === 'held' && T && S.tick >= T.releaseTick) F.state = 'throw';
    if (F.state === 'throw') { const u = clamp((S.tick - T.releaseTick) / Math.max(1, T.arriveTick - T.releaseTick), 0, 1), ey = T.end === 0 ? C.stumpsY : -C.stumpsY;
      B.x = T.from[0] + (0.1 - T.from[0]) * u; B.y = T.from[1] + (ey - T.from[1]) * u; B.z = 1.0 + 2.2 * u * (1 - u) * Math.min(1, Math.hypot(T.from[0], T.from[1] - ey) / 25);
      if (S.tick >= T.arriveTick) {
        if (T.kind === 'overthrow' && F.ot) { const O = F.ot, at = O.at || [0.1, ey + (T.end === 0 ? 12 : -12)]; F.state = 'loose'; F.loose = { t0: S.tick, t1: S.tick + Math.round((O.boundary ? 1.6 : Math.max(0.6, O.getS || 1.5)) * hz), a: [0.1, ey], b: O.boundary ? [at[0] * 1.0, at[1]] : at, rope: !!O.boundary, by: null, byName: O.by || 'fielder' }; return; }
        F.state = 'held'; F.atStumps = T.end; F.at = [0.1, ey]; F.heldTick = S.tick; F.throw = null; F.breakAt = null;
        if (T.target === 'stumps') S.wicketDown = { end: T.end, tick: S.tick, how: T.kind === 'clean' ? 'direct' : 'take', by: F.holder, byName: F.byName }; } }
    if (F.state === 'held') { if (F.atStumps == null) { B.x = F.at[0]; B.y = F.at[1]; B.z = 1.0; } else { B.x = 0.1; B.y = F.atStumps === 0 ? C.stumpsY : -C.stumpsY; B.z = 0.6; }
      if (F.atStumps != null && S.tick - F.heldTick >= Math.round(K.collectorBreakS * hz)) { // the collector over the stumps: a batter still short of this end is run out; one going to the other end draws a throw there
        const e = F.atStumps, g = groundCheck(S, e), goingHere = [R.s, R.n].some(r => r.goal === e && r.end !== e);
        if (g.out && goingHere && !(S.wicketDown && S.wicketDown.tick >= S.tick - 1)) S.wicketDown = { end: e, tick: S.tick + 1, how: 'take', by: F.holder, byName: F.byName };
        else if (R.going && (S.throwsN || 0) < 3 && [R.s, R.n].some(r => r.goal === 1 - e && r.end !== r.goal) && runnerProject(S, 1 - e, K.secondThrowRelS + 20 / C.throwSpeed) > -0.5) {
          S.throwsN = (S.throwsN || 0) + 1; throwTo(S, F.holder, [0.1, e === 0 ? C.stumpsY : -C.stumpsY], 1 - e, { releaseS: K.secondThrowRelS, target: 'stumps', byName: F.byName }); }
        else if (runnersSettled(S)) F.state = 'dead'; } }
    if (F.state === 'dead') return deadBall(S);
  }
  // the dead ball (fielding marks the S.field state 'dead' once the ball is settled and runnersSettled): the runs completed
  function deadBall(S) { const R = S.run, F = S.field || {};
    return finish(S, { runs: R.completed, out: false, how: (S.runPlan && S.runPlan.overthrow ? 'overthrow' + (R.completed ? ', ' + R.completed + ' run' + (R.completed > 1 ? 's' : '') : '') + ' (' : 'fielded by ') + (F.byName || 'fielder') + (S.runPlan && S.runPlan.overthrow ? ')' : ''), runPlan: S.runPlan || null, ...(S.runPlan && S.runPlan.overthrow ? { overthrow: S.runPlan.overthrow } : {}), ...(S.drop ? { dropped: S.fielders[S.drop.fielder].n } : {}), strikeRotated: (R.completed % 2) === 1 });
  }
  // which end, and a shy or a return: the end where the batter will be shortest of his ground when a throw there arrives (runnerProject)
  function chooseEnd(S, from, releaseS) { const C = S.C, arrive = e => releaseS + Math.hypot(from[0] - 0.1, from[1] - (e === 0 ? C.stumpsY : -C.stumpsY)) / C.throwSpeed;
    const marg = [0, 1].map(e => S.run.going ? runnerProject(S, e, arrive(e)) : -9); const toKeeper = Math.hypot(from[0], from[1] - C.stumpsY) <= Math.hypot(from[0], from[1] + C.stumpsY) + 6;
    const end = marg[0] === marg[1] ? (toKeeper ? 0 : 1) : marg[0] > marg[1] ? 0 : 1; return { end, marg: marg[end], arrive: arrive(end), shy: marg[end] > -C.fieldErr.chanceM }; }
  // v31 the gather (RUNNING.md 2.1): no auto-judge (no call, no run). The fielder holds the ball and throws to the end where a batter is
  // projected shortest of his ground when it arrives (runnerProject); a shy only on a run-out chance worth the risk (v27); the ball stays live
  function resolveFielded(S, F, tSince) {
    const C = S.C, R = S.run, K = RK(C);
    // v32 the live ball (FIELDING.md 2.6, RUNNING.md section 7): the gather does not end the ball. He holds it to his release (by the
    // gather kind), throws a real ball, and the wicket is put down by a direct hit or by the collector at the stumps (Sim.wicketDown, the
    // run-out decided on that tick). A miss is a loose ball; the ball is dead when held with no run under way and both batters in.
    const i = S.fielders.indexOf(F), relS = S.gather ? S.gather.releaseS : C.throwReleaseS;
    B0(S, F); S.field = { state: 'held', holder: i, gatherTick: S.tick, releaseTick: S.tick + Math.round(relS * C.hz), thrower: i, throws: (S.field ? S.field.throws : 0) };
    F.role = 'holder'; F.chase = false; S.gatherer = S.gatherer ?? F.n; S.field.byName = S.gatherer; S.field.at = [+F.x.toFixed(2), +F.y.toFixed(2)]; S.field.atStumps = null; S.field.breakAt = null;
    // no run yet: a call would make him flick or attack it in (a quicker release), so the plan times that, the earliest likely release
    const gk = S.gather && !R.going && (S.gather.kind === 'set' || S.gather.kind === 'barrier') ? gatherKind(S, F, i, 0, true) : null, rT = gk ? Math.min(S.field.releaseTick, S.tick + Math.round(gk.releaseS * C.hz)) : S.field.releaseTick;
    const D = decideThrow(S, F, S.field.releaseTick), arrN = provisionalArrN(S, F, D, rT - S.tick);
    S.throwPlan = { gatherTick: S.tick, releaseTick: S.field.releaseTick, end: D.end, target: D.target, arriveTick: rT + (arrN[D.end] ?? Math.round(D.flightS * C.hz)), arriveBy: arrN.map(n => n == null ? null : rT + n), breakTick: null, kind: S.gather ? S.gather.kind : 'set', from: [+F.x.toFixed(2), +F.y.toFixed(2)], collector: D.collector, provisional: true };
    R.gatherTick = S.tick; R.throwEnd = D.end; R.throwTick = S.throwPlan.arriveTick; R.throwFrom = S.throwPlan.from;
    if (!S.runPlan) S.runPlan = { throwEnd: D.end, throwT: +((S.throwPlan.arriveTick - S.tick) / C.hz).toFixed(2), gatherT: +tSince.toFixed(2), gatherTick: S.tick, fielder: F.n, gather: S.gather ? S.gather.kind : null, releaseS: relS, throwErr: D.TE.rec, backer: D.TE.backer, ...(D.TE.helper ? { helper: D.TE.helper } : {}), live: true };
    return null;
  }
  // the provisional arrival at the gather, in ticks from the release, at each end: the release's own model (aimThrow) from where the holder
  // will be at the release (he slows to a stop as in liveBall), as a hard shy with no error. A shy is the fastest throw he can make, so the
  // plan is never later than the throw that follows, at whichever end he then picks (throwPlan.arriveBy); the run read is never too hopeful
  function provisionalArrN(S, F, D, holdTicks) { const C = S.C, H = { ...F }, dt = 1 / C.hz;
    for (let k = 0; k < holdTicks; k++) { if (H.wait > 0) H.wait -= dt; else bodyStep(C, H, H.x, H.y, 0, null, dt); }
    return [0, 1].map(e => aimThrow(S, H, { ...D, end: e, target: 'stumps' }, false, H.x, H.y).arrN); }
  // a direct hit (2026-10-31): the ball's path over the tick passes through the stumps themselves (the row of three across the crease at
  // x 0, as a bowled ball), not a band across the throw's line, which gave a hit on an angled throw up to 1.8 m in front of them. On a hit
  // the ball is put where it met them
  function hitsStumps(C, p0, B, ey) { const hw = C.stumpHalfW + C.ballR, hd = C.ballR + 0.02;
    for (let k = 1; k <= 6; k++) { const u = k / 6, x = p0[0] + (B.x - p0[0]) * u, y = p0[1] + (B.y - p0[1]) * u, z = p0[2] + (B.z - p0[2]) * u;
      if (Math.abs(x) < hw && Math.abs(y - ey) < hd && z < C.stumpH) { B.x = x; B.y = y; B.z = z; return true; } } return false; }
  // the wicket is put down with the ball in the hand at the stumps: the holder within breakReachM of them (Nelson 2026-10-31: no run-out
  // from metres away). A take or a stretch stop off the line: he carries the ball to the stumps first
  function atBails(S, H, end) { const ey = end === 0 ? S.C.stumpsY : -S.C.stumpsY; return Math.hypot(H.x - 0.1, H.y - ey) <= ((S.C.throwing || {}).breakReachM ?? 1.2); }
  function toBails(S, H, end) { const ey = end === 0 ? S.C.stumpsY : -S.C.stumpsY, dx = H.x - 0.1, dy = H.y - ey, d = Math.hypot(dx, dy); if (d <= 0.6) return;
    H.role = 'stumps'; H.wait = 0; H.tx = 0.1 + dx / d * 0.6; H.ty = ey + dy / d * 0.6; }
  // the ball sits in the holder's hands (sim: at his position, 1 m up)
  function B0(S, F) { const B = S.ball; B.x = F.x; B.y = F.y; B.z = 1.0; B.vx = 0; B.vy = 0; B.vz = 0; B.bounced = true; }
  // running's API (RUNNING.md section 7)
  const projMargin = (S, end, dtS) => runnerProject(S, end, dtS, 'asCalled'); // metres the batter who must reach `end` will be short of his ground dtS seconds ahead (+ short, - in)
  const shortNow = (S, end) => groundCheck(S, end).short;
  const settledNow = S => runnersSettled(S);
  function putDown(S, end, how, by) { // the wicket at `end` is put down on this tick: running decides who is out
    const C = S.C, R = S.run, Fd = S.field || {}; S.wicketDown = { end, tick: S.tick, how, by: Fd.holder ?? Fd.thrower, byName: by }; if (S.throwPlan) S.throwPlan.breakTick = S.tick; Fd.breakAt = null; S.runPlan = runPlanOut(S);
    return { pending: true }; } // running judges it in stepRunners on this tick, after the batters step
  function runPlanOut(S) { const P = S.runPlan || {}, T = S.throwPlan || {}, R = S.run, Fd = S.field || {}, held = Fd.state === 'held' ? Fd.holder : null, dv = [R.s, R.n].filter(r => r.dive).map(r => r === R.s ? 'striker' : 'non-striker'); return { ...P, ...(dv.length ? { dive: dv } : {}), throws: Fd.throws || 0, heldBy: held, from: T.from, takeTick: T.takeTick ?? null, end: T.end, releaseTick: T.releaseTick, arriveTick: T.arriveTick, breakTick: T.breakTick ?? null, target: T.target, collector: T.collector, ...(S.wicketDown ? { wicketDown: S.wicketDown } : {}) }; }
  // who takes a throw at `end`: the keeper (keeper's end), the bowler, else the backer, if within reach of the stumps
  function collectorAt(S, end, thrower, anyDist) { const C = S.C, ey = end === 0 ? C.stumpsY : -C.stumpsY, near = G => Math.hypot(G.x - 0.1, G.y - ey);
    if (end === 0 && thrower !== 0 && near(S.fielders[0]) < 4) return 0; if (end === 1 && S.bowler && near(S.bowler) < 4) return 'bowler';
    let best = null, bd = anyDist ? 1e9 : 4; S.fielders.forEach((G, j) => { if (j !== thrower && near(G) < bd) { bd = near(G); best = j; } });
    if (anyDist && S.bowler && end === 1 && near(S.bowler) < bd) return 'bowler'; return best; }
  // the decision at the release (and a provisional one at the gather): which end, shy or to the collector or a return, the flight time
  function decideThrow(S, F, relTick) {
    const C = S.C, R = S.run, i = S.fielders.indexOf(F), dRel = Math.max(0, (relTick - S.tick) / C.hz), sp = throwSpeed(S, F, true);
    const flight = e => Math.hypot(F.x - 0.1, F.y - (e === 0 ? C.stumpsY : -C.stumpsY)) / sp, marg = [-1e9, -1e9];
    let end = Math.hypot(F.x, F.y - C.stumpsY) <= Math.hypot(F.x, F.y + C.stumpsY) + 6 ? 0 : 1;
    if (R.going) { let best = -1e9; for (const e of [0, 1]) { if (![R.s, R.n].some(r => r.goal === e && r.end !== e)) continue; // v32: only an end a batter is running to
      marg[e] = projMargin(S, e, dRel + flight(e)); if (marg[e] > best + (e === end ? -0.01 : 0.01)) { best = marg[e]; end = e; } } }
    const runningTo = [R.s, R.n].some(r => r.goal === end && r.end !== end), chance = C.fieldErr.chanceLiveM ?? C.fieldErr.chanceM;
    let atStumps = false, risk = null; const tArr = dRel + flight(end);
    if (R.going && runningTo) { risk = shyRisk(S, F, end, tArr, marg[end], chance); atStumps = risk.go = risk.rec.go = risk.go && marg[end] > -chance; } // v32: weighed at a batter still running to that end; declined when he is safely in or an overthrow is likely
    const TE = throwError(S, F, end, tArr, atStumps); if (risk) TE.rec.risk = risk.rec;
    const collector = collectorAt(S, end, i, !atStumps); // a return goes to whoever is there to take it
    return { end, target: atStumps ? 'stumps' : 'return', flightS: atStumps ? flight(end) : Math.hypot(F.x - 0.1, F.y - (end === 0 ? C.stumpsY : -C.stumpsY)) / throwSpeed(S, F, false), TE, collector }; }
  // throw speed: by the fielder (skill) and the effort (a run-out chance or a return), tier-scaled a little
  function throwSpeed(S, F, hard) { const T = S.C.throwing || {}, sk = F.sk || 1; return hard ? (T.hard ?? 27) * (0.92 + 0.08 * sk) : (T.ret ?? 17); }
  // the release: aim (with the throw's error), solve the launch for the target height, one bounce for a long throw; the flight is
  // pre-run with the same integrator to publish the arrival tick
  function releaseThrow(S) {
    const C = S.C, Fd = S.field, F = S.fielders[Fd.holder], D = decideThrow(S, F, S.tick), T = C.throwing || {}, end = D.end, ey = end === 0 ? C.stumpsY : -C.stumpsY;
    const A = aimThrow(S, F, D, true, F.x, F.y), { wild, sp, sux, suy, bounce } = A, arr = A.arrN == null ? null : S.tick + A.arrN, B = S.ball; Object.assign(B, A.ball);
    Fd.state = 'throw'; Fd.releaseTick = S.tick; Fd.end = end; Fd.target = D.target; Fd.collector = D.collector; Fd.u = [sux, suy]; Fd.throws++; F.role = 'set'; F.tx = F.x; F.ty = F.y;
    S.throwPlan = { gatherTick: Fd.gatherTick, releaseTick: S.tick, end, target: D.target, arriveTick: arr ?? S.tick + Math.round(D.flightS * C.hz), breakTick: null, kind: S.gather ? S.gather.kind : 'set', from: [+F.x.toFixed(2), +F.y.toFixed(2)], collector: D.collector, speed: +sp.toFixed(1), bounce };
    const R = S.run; R.throwEnd = end; R.throwTick = S.throwPlan.arriveTick; if (S.runsAtThrow == null) S.runsAtThrow = R.completed;
    Fd.throw = { end, from: S.throwPlan.from, releaseTick: S.tick, arriveTick: S.throwPlan.arriveTick, target: D.target, kind: S.throwPlan.kind }; // running's names (b851747)
    Fd.breakAt = D.target === 'stumps' ? { end, tick: S.throwPlan.arriveTick + (D.collector != null ? Math.round((T.takeBreakS ?? 0.15) * C.hz) : 0) } : null; // the batters' dive reads it
    S.fielders.forEach(G => { if (G.role === 'backer' && G.end === end) { G.tx = 0.1 + sux * C.body.backDist; G.ty = ey + suy * C.body.backDist; } }); // the backer onto the real line
    // the collector moves to where the throw will cross the stumps line (within collectMoveM of the stumps)
    if (D.collector != null) { const Cl = D.collector === 'bowler' ? S.bowler : S.fielders[D.collector], Q = { ...B }; let k = 0; while (k++ < 8 * C.hz && ((Q.x - 0.1) * sux + (Q.y - ey) * suy) < 0) stepThrow(C, Q, 1 / C.hz);
      const ox = Q.x - 0.1, oy = Q.y - ey, od = Math.hypot(ox, oy), mm = T.collectMoveM ?? 2.5, kk = od > mm ? mm / od : 1, bk = T.collectBehindM ?? 0.7; Cl.role = 'stumps'; Cl.tx = 0.1 + ox * kk + sux * bk; Cl.ty = ey + oy * kk + suy * bk; } // on the line, just behind the stumps (the take over the bails)
    if (Fd.throws === 1) S.runPlan = { ...(S.runPlan || {}), throwEnd: end, throwErr: D.TE.rec, backer: D.TE.backer, ...(D.TE.helper ? { helper: D.TE.helper } : {}), throwT: +((S.throwPlan.arriveTick - Fd.gatherTick) / C.hz).toFixed(2) };
    else S.runPlan.more = (S.runPlan.more || []).concat([{ end, target: D.target, by: F.n }]); } // the first throw is the record; a second throw after a miss is listed
  // the throw's model from (fx, fy): the aim (with the throw's error when err), the launch solved on the pre-run, and the ticks from the
  // release to the stumps line (arrN). The release throws it; the provisional plan at the gather times it without the error
  function aimThrow(S, F0, D, err, fx, fy) {
    const C = S.C, T = C.throwing || {}, end = D.end, ey = end === 0 ? C.stumpsY : -C.stumpsY, F = fx === F0.x && fy === F0.y ? F0 : { ...F0, x: fx, y: fy };
    const wild = err && !!(D.TE.rec && D.TE.rec.wild), sp = throwSpeed(S, F, D.target === 'stumps') * (wild ? (T.wildSpeedK ?? 0.8) : 1), off = err ? D.TE.off || 0 : 0, /* a wild shy: hurried, slower, on the bounce */ dx0 = 0.1 - F.x, dy0 = ey - F.y, Ls = Math.hypot(dx0, dy0) || 1, sux = dx0 / Ls, suy = dy0 / Ls; // the stumps line
    const Cr = D.target === 'return' && D.collector != null ? (D.collector === 'bowler' ? S.bowler : S.fielders[D.collector]) : null;
    const tx = (Cr ? (Cr.tx ?? Cr.x) : 0.1) - suy * off, ty = (Cr ? (Cr.ty ?? Cr.y) : ey) + sux * off, L = Math.hypot(tx - F.x, ty - F.y) || 1, ux = (tx - F.x) / L, uy = (ty - F.y) / L; // the aim point: the stumps or the collector, with the error across
    const tz = D.target === 'stumps' ? (T.shyZ ?? 0.45) : (T.retZ ?? 1.0), z0 = T.releaseZ ?? 1.8, bounce = L > (T.bounceM ?? 35) || wild;
    const aimD = bounce ? L - (T.bounceShortM ?? 7) : L, aimZ = bounce ? 0 : tz + (err ? D.TE.vErr || 0 : 0);
    // the elevation that carries aimD to height aimZ at speed sp (drag and gravity: a secant on the pre-run)
    const run = el => { const P = { x: F.x, y: F.y, z: z0, vx: ux * sp * Math.cos(el), vy: uy * sp * Math.cos(el), vz: sp * Math.sin(el), bounced: false }; let n = 0;
      while (n++ < 6 * C.hz) { const along = (P.x - F.x) * ux + (P.y - F.y) * uy; if (bounce) { if (P.bounced) return along - aimD; } /* on the bounce: where it first lands (monotonic in the elevation; a height at aimD has a second root on a high lob) */ else if (along >= aimD) return P.z - aimZ; if (P.z <= 0 && P.vz <= 0 && !bounce) return -9; stepThrow(C, P, 1 / C.hz); } return -9; };
    let a = -0.05, b = 0.6, fa = run(a), fb = run(b); const reach = fb > 0; if (reach) for (let k = 0; k < 24; k++) { const m = (a + b) / 2, fm = run(m); if ((fm > 0) === (fb > 0)) { b = m; fb = fm; } else { a = m; fa = fm; } }
    const el = reach ? (a + b) / 2 : b, B = {}; /* out of reach (a slow wild shy from the deep): the longest carry, not the lowest */ B.x = F.x + ux * 0.4; B.y = F.y + uy * 0.4; B.z = z0; B.vx = ux * sp * Math.cos(el); B.vy = uy * sp * Math.cos(el); B.vz = sp * Math.sin(el); B.bounced = false;
    // pre-run: the tick it reaches the stumps line
    const P = { ...B }; let n = 0, arrN = null; while (n++ < 8 * C.hz) { stepThrow(C, P, 1 / C.hz); if (((P.x - 0.1) * sux + (P.y - ey) * suy) >= 0) { arrN = n; break; } }
    return { ball: B, wild, sp, sux, suy, bounce, arrN }; }
  // a thrown ball: stepBall plus the grass's grip on the first bounce (a hit ball is unchanged)
  function stepThrow(C, P, dt) { const b0 = P.bounced; stepBall(C, P, dt); if (!b0 && P.bounced) { const k = 1 - ((C.throwing || {}).bounceFric ?? 0.35); P.vx *= k; P.vy *= k; } }
  // one tick of the live ball after the gather; returns true when it handled the tick (the normal chase does not run)
  function liveBall(S, dt) {
    const C = S.C, Fd = S.field, B = S.ball, R = S.run, T = C.throwing || {}; if (!Fd || Fd.state === 'loose') return false;
    const holderOf = h => h === 'bowler' ? S.bowler : S.fielders[h];
    for (const G of S.fielders) { if (G.wait > 0) G.wait -= dt; else if (G.role === 'stumps' || G.role === 'backer' || G.role === 'backup') bodyStep(C, G, G.tx, G.ty, 0, null, dt); else if (G.role === 'set' || G.role === 'holder' || G.role === 'adjust' || G.role === 'chase') bodyStep(C, G, G.x, G.y, 0, null, dt); }
    if (S.bowler && S.bowler.role === 'stumps') { if (S.bowler.wait > 0) S.bowler.wait -= dt; else bodyStep(C, S.bowler, S.bowler.tx, S.bowler.ty, 0, null, dt); }
    if (Fd.state === 'held') { const H = holderOf(Fd.holder); B0(S, H);
      // a collector with the ball at his stumps puts the wicket down on any tick a batter running to that end is out of his ground
      Fd.at = [+H.x.toFixed(2), +H.y.toFixed(2)];
      if (Fd.atStumps != null && S.tick >= (Fd.breakFrom || 0) && atBails(S, H, Fd.atStumps) && [R.s, R.n].some(r => r.goal === Fd.atStumps && r.end !== Fd.atStumps) && shortNow(S, Fd.atStumps) > 0 && !(S.wicketDown && S.wicketDown.tick >= S.tick - 1)) { putDown(S, Fd.atStumps, 'take', H.n); if (S.phase === 'done') return true; }
      // the dead ball (Law 20, "finally settled"): held, and running says both batters are grounded and still (runnersSettled); running
      // ends the ball on S.field.state 'dead'
      if (S.tick >= Fd.gatherTick + Math.round(0.3 * C.hz) && settledNow(S)) { Fd.state = 'dead'; S.ballDeadTick = S.tick; S.runPlan = runPlanOut(S); return true; }
      if (Fd.atStumps == null && S.tick >= Fd.releaseTick && R.going) releaseThrow(S);
      else if (Fd.atStumps == null && S.tick >= Fd.releaseTick && !R.going) { /* nobody running: he holds it; the dead ball comes on the next tick */ }
      return true; }
    if (Fd.state === 'throw') { const p0 = [B.x, B.y, B.z]; stepThrow(C, B, dt);
      const end = Fd.end, ey = end === 0 ? C.stumpsY : -C.stumpsY, [ux, uy] = Fd.u, along = (B.x - 0.1) * ux + (B.y - ey) * uy;
      // a direct hit: the ball through the stumps
      if (Fd.target === 'stumps' && hitsStumps(C, p0, B, ey)) { B.vx *= 0.2; B.vy *= 0.2; B.vz = 0.5; Fd.state = 'loose'; // off the stumps first, then the verdict
        putDown(S, end, 'direct', S.fielders[Fd.thrower].n); if (S.phase === 'done') return true; if (!S.overthrown) { S.overthrown = true; S.runsAtMiss = R.completed + (R.going && R.intent > R.completed ? 1 : 0); } assignField(S); return true; }
      // the take: the collector's hands on the ball
      const c = Fd.collector, Cl = c == null ? null : holderOf(c);
      if (Cl && Math.hypot(B.x - Cl.x, B.y - Cl.y) < (T.takeR ?? 0.9) * (Fd.target === 'return' ? 1.4 : 1) && B.z < 2.3 && (Fd.target !== 'stumps' || along >= 0)) { // a shy is taken at the stumps line, not in front of it
        if (hash01(S.seed, S.tick, 1650) < C.fieldErr.collectFumble * (1 + (errK(S) - 1) * (C.fieldErr.thrTierShare ?? 1))) { B.vx *= -0.1; B.vy *= -0.1; B.vz = 1.2; Fd.state = 'loose'; Fd.fumbled = true; assignField(S); return true; }
        Fd.state = 'held'; Fd.holder = c; Fd.gatherTick = S.tick; const dS = Math.hypot(Cl.x - 0.1, Cl.y - ey), near = dS < 2.8 || c === 'bowler'; Fd.atStumps = near ? end : null; if (near) toBails(S, Cl, end);
        Fd.breakFrom = S.tick + Math.round(((T.takeBreakS ?? 0.15) + Math.max(0, dS - 0.6) / 3.5) * C.hz); if (!near) Fd.releaseTick = S.tick + Math.round(0.6 * C.hz);
        S.throwPlan.takeTick = S.tick; S.throwPlan.takeAt = [+B.x.toFixed(3), +B.y.toFixed(3), +B.z.toFixed(3)]; Fd.throw = null; Fd.breakAt = near ? { end, tick: Fd.breakFrom } : null; S.runPlan = runPlanOut(S); B0(S, Cl); return true; }
      // a wider throw: the collector stretches or dives to stop it (no clean take: he gathers and gets up first)
      if (Cl && !Fd.stretched && Math.hypot(B.x - Cl.x, B.y - Cl.y) < (T.stretchR ?? 2.2) && B.z < 1.5 && along >= (Fd.target === 'stumps' ? 0 : -1)) { Fd.stretched = true; // at the line, out of the hands' reach
        if (hash01(S.seed, S.tick, 1651) < (T.stretchMiss ?? 0.25) * (1 + (errK(S) - 1) * (C.fieldErr.thrTierShare ?? 1))) { B.vx *= 0.35; B.vy *= 0.35; } // a fingertip: it runs on slower
        else { Fd.state = 'held'; Fd.holder = c; Fd.gatherTick = S.tick; Fd.atStumps = end; toBails(S, Cl, end); Fd.breakFrom = S.tick + Math.round(((T.stretchBreakS ?? 0.7) + Math.max(0, Math.hypot(Cl.x - 0.1, Cl.y - ey) - (T.breakReachM ?? 1.2)) / 3.5) * C.hz); S.throwPlan.takeTick = S.tick; S.throwPlan.takeAt = [+B.x.toFixed(3), +B.y.toFixed(3), +B.z.toFixed(3)]; S.throwPlan.stretch = true; Fd.throw = null; Fd.breakAt = { end, tick: Fd.breakFrom }; S.runPlan = runPlanOut(S); B0(S, Cl); return true; } }
      // past the stumps by 1.5 m, or stopped short: a loose ball
      if (along > 1.5 || (B.z <= 0 && Math.hypot(B.vx, B.vy) < 0.5)) { Fd.state = 'loose'; if (along > 1.5 && !S.overthrown) { S.overthrown = true; S.runsAtMiss = R.completed + (R.going && R.intent > R.completed ? 1 : 0); S.runPlan = { ...runPlanOut(S), overthrow: { stopped: true, boundary: false, extra: 0 } }; } Fd.breakAt = null; assignField(S); return true; }
      if (Math.hypot(B.x, B.y) > C.boundaryR) return false;
      return true; }
    return false; }
  // the ball dead after a fielded ball (stub of running's dead-ball rule): the runs completed
  function endFielded(S) { const R = S.run, F = S.field && S.field.thrower >= 0 ? S.fielders[S.field.thrower] : null, ot = S.overthrown ? { stopped: true, boundary: false, extra: Math.max(0, R.completed - (S.runsAtMiss ?? R.completed)) } : null;
    finish(S, { runs: R.completed, out: false, how: (ot ? 'overthrow' + (ot.extra ? ' +' + ot.extra : '') + ' (' : 'fielded by ') + (S.gatherer || (F ? F.n : 'the field')) + (ot ? ')' : ''), runPlan: runPlanOut(S), ...(ot ? { overthrow: ot } : {}), ...(S.drop ? { dropped: S.fielders[S.drop.fielder].n } : {}), strikeRotated: (R.completed % 2) === 1 }); }
  // v19 throw: lateral error at the stumps grows with distance, a rushed (post-misfield) gather and lower skill/tier.
  // v26.3 realism: the tier scales throwing far less than ground fielding (thrTierShare); the collector at the stumps (keeper, or the
  // bowler at his end) moves to the line while the ball is in the air; a return (no run-out chance) is aimed at the gloves and is never an overthrow.
  function throwError(S, F, end, tArr, atStumps = true) {
    const C = S.C, E = C.fieldErr, i = S.fielders.indexOf(F), endY = end === 0 ? C.stumpsY : -C.stumpsY, dist = Math.hypot(F.x - 0.1, F.y - endY);
    const thK = 1 + (errK(S) - 1) * (E.thrTierShare ?? 1);
    const base = atStumps ? E.thrBase + E.thrPerM * dist : (E.retBase ?? E.thrBase) + (E.retPerM ?? E.thrPerM) * dist;
    const wild = atStumps && hash01(S.seed, S.tick, 1603) < (E.wildP ?? 0) * thK * (F.misfielded ? E.thrRushedMul : 1); // a shy under pressure that gets away from him
    const oneBounce = dist > (E.flatThrowM ?? 1e9) || wild; // long throws and wild ones come in on the bounce, slower
    const sig = wild ? Math.min(E.wildSig, (E.wildSigPerM ?? 1e9) * dist) /* a wild shy goes wider from further: from 3 m it is not 60 degrees off */ : base * thK / skillOf(S, i) * (F.misfielded ? E.thrRushedMul : 1), off = gauss(S, S.tick, 1600) * sig, ao = Math.abs(off);
    const fumble = hash01(S.seed, S.tick, 1602) < (atStumps ? E.collectFumble : (E.retFumble ?? E.collectFumble)) * thK;
    const reach = E.stretchR + Math.min(E.collectMoveMax ?? 0, Math.max(0, tArr - C.throwReleaseS - (E.collectReactS ?? 0)) * (E.collectMoveV ?? 0));
    const kind = atStumps ? (ao > reach || fumble ? 'overthrow' : ao > E.collectR ? 'wide' : 'clean') : (ao > E.collectR || fumble ? 'wide' : 'clean');
    const delay = kind === 'clean' ? E.cleanDelayPerM * ao : kind === 'wide' ? E.wideDelay + E.wideDelayPerM * Math.max(0, ao - E.collectR) + (fumble && !atStumps ? (E.retFumbleDelay ?? 0.5) : 0) : 0;
    // backer-up: stands in line with the throw, backDist beyond the stumps, on the far side from the thrower
    const ux = (0.1 - F.x) / dist, uy = (endY - F.y) / dist, bx = 0.1 + ux * E.backDist, by = endY + uy * E.backDist;
    const FSb = C.fieldSets || E, names = end === 0 ? FSb.backersKeeperEnd : FSb.backersBowlerEnd, react = C.fielderReact; // v25: preset position names
    const tB = (G, x, y) => bodyTime(C, G, x, y); // v31 timed with his body from where he is at the gather
    const own = S.fielders.map((G, j) => ({ G, j })).filter(o => o.G.role === 'backer' && o.G.end === end && o.G !== F).map(o => ({ n: o.G.n, x: o.G.x, y: o.G.y, i: o.j, t: tB(o.G, bx, by) }));
    const cand = own.concat(names.map(n => n === 'bowler' ? { n: 'bowler', x: S.bowler ? S.bowler.x : 0.6, y: S.bowler ? S.bowler.y : -C.stumpsY + E.bowlerFollowM, i: -1 } : (() => { const j = S.fielders.findIndex(f => f.n === n), G = S.fielders[j]; return G && G !== F && G.role !== 'chase' && !own.some(o => o.i === j) ? { n, x: G.x, y: G.y, i: j } : null; })()).filter(Boolean)
      .map(c => ({ ...c, t: c.i >= 0 ? tB(S.fielders[c.i], bx, by) : react + Math.hypot(bx - c.x, by - c.y) / (C.fielderSpeed * 0.9) }))).sort((a, b) => a.t - b.t);
    // v26.3: at the bowler's end the bowler is the collector at the stumps, so the line is backed up by mid-on / mid-off when they can get there
    const lineCand = end === 1 ? cand.filter(c => c.n !== 'bowler') : cand, b = (lineCand[0] && lineCand[0].t <= tArr + E.backerSlackS + 1.5 ? lineCand[0] : cand[0]);
    const backer = b ? { ...(own.some(o => o.i === b.i) ? { assigned: true } : {}), name: b.n, i: b.i, from: [+b.x.toFixed(2), +b.y.toFixed(2)], to: [+bx.toFixed(2), +by.toFixed(2)], t: +b.t.toFixed(2), inPlace: b.t <= tArr + E.backerSlackS } : null;
    // deeper helper: a second fielder runs behind the line of the first chaser (covering the misfield/overthrow lane)
    let helper = null; { const dx = -ux, dy = -uy, hx = F.x + dx * E.helperBehindM, hy = F.y + dy * E.helperBehindM; let bt = 1e9;
      S.fielders.forEach((G, j) => { if (G === F || j === 0 || G.close || (b && j === b.i)) return; const t = Math.hypot(hx - G.x, hy - G.y); if (t < bt) { bt = t; helper = { name: G.n, i: j, to: [+hx.toFixed(2), +hy.toFixed(2)] }; } }); }
    return { delay, off, kind, backer, helper, ux, uy, endY, dist, tArr, oneBounce, reach, fumble, thrower: i, rec: { kind, target: atStumps ? 'stumps' : 'return', off: +off.toFixed(2), sigma: +sig.toFixed(2), ...(oneBounce ? { bounce: 1 } : {}), ...(wild ? { wild: true } : {}), ...(fumble ? { collectorFumble: true } : {}) } };
  }
  // v27 the fielder weighs a shy before he throws (Nelson 2026-10-24: "a fielder should decide the risk of throwing before doing so"): the
  // run-out chance (how near the batter is to his ground when the ball arrives, and a clean take at the stumps) against the overthrows a
  // miss gives away (his distance and so his accuracy, a shy that gets away, a fumbled take; a backer-up in place or not; the runs the
  // batters could steal). He shies only when the wicket is worth the risk; else a return to the gloves (never an overthrow)
  function shyRisk(S, F, end, tArr, margin, chanceM) {
    const C = S.C, E = C.fieldErr, T = throwError(S, F, end, tArr, true), thK = 1 + (errK(S) - 1) * (E.thrTierShare ?? 1);
    const sig = (E.thrBase + E.thrPerM * T.dist) * thK / skillOf(S, T.thrower) * (F.misfielded ? E.thrRushedMul : 1);
    const pBeat = 2 * (1 - normCdf(T.reach / sig)) + (E.wildP ?? 0) * thK + E.collectFumble * thK, pClean = 1 - 2 * (1 - normCdf(E.collectR / sig));
    const pOut = clamp(1 + margin / (chanceM ?? E.chanceM), 0, 1) ** 2 * pClean, backed = !!(T.backer && T.backer.inPlace), stolen = backed ? E.riskStolenBacked : E.riskStolenOpen;
    return { go: pOut * E.riskWicketRuns >= pBeat * stolen, rec: { pOut: +pOut.toFixed(3), pBeat: +pBeat.toFixed(3), backed, go: pOut * E.riskWicketRuns >= pBeat * stolen } }; }
  function normCdf(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x >= 0 ? 1 - p : p; }
  // v26.3 ball beat the collector at the stumps. Physics: a clean miss keeps the throw's arrival speed (less after a bounce), a fingertip
  // takes most of the pace off, a fumble just spills. The line backer-up gets to it if he is in place and can cover the lateral error; any
  // other fielder in the line can cut it off. It reaches the rope only if nobody can and it really rolls that far. Batters run an extra
  // only when the run is safe: it completes overSafeS before the ball can be back at the stumps.
  function overthrow(S, end, TE) {
    const C = S.C, E = C.fieldErr, b = TE.backer, thK = 1 + (errK(S) - 1) * (E.thrTierShare ?? 1), a = C.rollDecel * E.overRollMul;
    const nx = -TE.uy, ny = TE.ux, p0x = 0.1 + nx * TE.off, p0y = TE.endY + ny * TE.off; // where the ball passes the stumps
    let v = C.throwSpeed * E.passKeep * (TE.oneBounce ? (E.bounceKeep ?? 1) : 1), dx = TE.ux, dy = TE.uy, how = 'missed';
    const u1 = hash01(S.seed, S.tick, 1611), u2 = hash01(S.seed, S.tick, 1612);
    if (TE.fumble) { v = E.spillV[0] + (E.spillV[1] - E.spillV[0]) * u1; how = 'fumbled'; }
    else if (Math.abs(TE.off) < TE.reach + (E.tipR ?? 0)) { v *= E.tipKeep[0] + (E.tipKeep[1] - E.tipKeep[0]) * u1; const r = (u2 - 0.5) * 2 * (E.tipDevDeg ?? 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r); [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c]; how = 'fingertip'; }
    const D = v * v / (2 * a), tAt = s => s >= D ? 1e9 : (v - Math.sqrt(Math.max(0, v * v - 2 * a * s))) / a;
    const bd = p0x * dx + p0y * dy, rope = -bd + Math.sqrt(Math.max(0, bd * bd - (p0x * p0x + p0y * p0y - C.boundaryR * C.boundaryR)));
    let stop = null, lineBacked = false;
    // 1) the backer-up on the line, backDist beyond the stumps
    if (b) { const sB = Math.max(0.5, E.backDist), latB = Math.abs(TE.off) * (TE.dist + sB) / TE.dist * (how === 'fingertip' ? 1.4 : 1), tAvail = TE.tArr + tAt(sB) - b.t;
      const reachB = Math.min(E.backerMoveMax ?? E.backerReach, E.backerReach + tAvail * C.fielderSpeed * 0.7);
      if (sB < D && reachB >= latB) { lineBacked = b.inPlace;
        if (hash01(S.seed, S.tick, 1610) > E.backerFumble * thK) stop = { s: sB, t: tAt(sB), by: b.name, backer: true };
        else { v = Math.sqrt(Math.max(0, v * v - 2 * a * sB)) * 0.4; return finishOT(S, TE, { s0: sB, v, dx, dy, p0x, p0y, how: how + ', backer fumbled', lineBacked: false, byFumble: b.name }); } } }
    // 2) anyone else who can cut it off in the line before it stops / reaches the rope
    if (!stop) stop = cutOff(S, TE, p0x, p0y, dx, dy, Math.min(D, rope), tAt, b);
    if (stop) return otRuns(S, TE, { s: stop.s, tStop: stop.t, by: stop.by, stopped: true, how, v0: +v.toFixed(1), lineBacked, p0x, p0y, dx, dy });
    if (D >= rope) return { stopped: false, by: b ? b.name : null, boundary: true, extra: 4, rollM: +rope.toFixed(1), v0: +v.toFixed(1), how, lineBacked: false, at: [+(p0x + dx * rope).toFixed(2), +(p0y + dy * rope).toFixed(2)] };
    return otRuns(S, TE, { s: D, tStop: tAt(D * 0.999), by: null, stopped: false, how, v0: +v.toFixed(1), lineBacked, p0x, p0y, dx, dy });
  }
  function finishOT(S, TE, o) { // after a backer fumble: the ball rolls on slowly from the backer
    const C = S.C, a = C.rollDecel * C.fieldErr.overRollMul, v = o.v, D = v * v / (2 * a), tAt = s => s >= D ? 1e9 : (v - Math.sqrt(Math.max(0, v * v - 2 * a * s))) / a;
    const sx = o.p0x + o.dx * o.s0, sy = o.p0y + o.dy * o.s0, st = cutOff(S, TE, sx, sy, o.dx, o.dy, D, tAt, null), s = st ? st.s : D;
    const R = otRuns(S, TE, { s: o.s0 + s, tStop: 1.2 + (st ? st.t : tAt(D * 0.999)), by: st ? st.by : o.byFumble, stopped: !!st, how: o.how, v0: +v.toFixed(1), lineBacked: false, p0x: o.p0x, p0y: o.p0y, dx: o.dx, dy: o.dy });
    return R; }
  function cutOff(S, TE, px, py, dx, dy, smax, tAt, b) { // first point on the line a fielder (not the thrower / collector / backer) reaches before the ball
    const C = S.C, E = C.fieldErr; let best = null;
    S.fielders.forEach((G, j) => { if (j === TE.thrower || (b && j === b.i) || (TE.endY > 0 && j === 0)) return;
      const rx = G.x - px, ry = G.y - py, s = rx * dx + ry * dy; if (s < 0 || s > smax + C.reach) return; const d = Math.abs(rx * -dy + ry * dx), sC = Math.min(s, smax);
      const tF = (E.lineReactS ?? 0.3) + Math.max(0, d - C.reach) / C.fielderSpeed; if (tF <= tAt(sC * 0.999) && (!best || sC < best.s)) best = { s: sC, t: Math.max(tF, tAt(sC * 0.999)), by: G.n }; });
    return best; }
  function otRuns(S, TE, o) { // retrieve + throw back, then only the safe extra runs
    const C = S.C, E = C.fieldErr, rx = o.p0x + o.dx * o.s, ry = o.p0y + o.dy * o.s;
    let tGet = o.tStop; if (!o.by) { let near = 1e9; S.fielders.forEach((G, j) => { if (j !== TE.thrower) near = Math.min(near, Math.hypot(rx - G.x, ry - G.y)); }); tGet = Math.max(o.tStop, (E.lineReactS ?? 0.3) + near / C.fielderSpeed); }
    const back = Math.min(Math.hypot(rx - 0.1, ry - C.stumpsY), Math.hypot(rx - 0.1, ry + C.stumpsY)), tBack = tGet + C.throwReleaseS + back / C.throwSpeed;
    const extra = Math.max(0, Math.floor((tBack - (E.overSafeS ?? 0)) / E.overRunS));
    return { stopped: extra === 0, by: o.by || (TE.backer ? TE.backer.name : null), boundary: false, extra, rollM: +o.s.toFixed(1), retrieveS: +tBack.toFixed(2), v0: o.v0, how: o.how, lineBacked: o.lineBacked, at: [+rx.toFixed(2), +ry.toFixed(2)], getS: +tGet.toFixed(2) }; }
  // ---------------- v20 nets: netted lane, imaginary keeper + slip, projected open-field shot ----------------
  function netsProject(S) {
    const C = S.C, N = C.nets, B0 = S.ball, path = ballPath(C, { ...B0 }, 2), sx = C.batX + S.bat.shift, sy = C.stumpsY - 1;
    let carry = null, rope = null, catchBy = null; const keep = [['keeper', 0, N.keeperY], ['slip', N.slipX, N.slipY]];
    let landed = B0.z <= 0.02 && B0.vz <= 0; for (const [t, x, y, z] of path) { const bounced = landed || z <= 0.02; if (bounced) landed = true; // ground contact by height (the pitched delivery left B.bounced set)
      if (!bounced && carry === null) { for (const [n, kx, ky] of keep) if (!catchBy && Math.hypot(x - kx, y - ky) < N.catchR && z > 0.15 && z < N.catchZ) catchBy = n; }
      if (bounced && carry === null) carry = { x, y, t, m: Math.hypot(x - sx, y - sy) };
      if (Math.hypot(x, y) > C.boundaryR) { rope = { x, y, t, inAir: carry === null }; break; } }
    const last = path[path.length - 1], restM = Math.hypot(last[1] - sx, last[2] - sy);
    const dir = Math.round(Math.atan2(B0.vx, -B0.vy) * 180 / Math.PI), runs = rope ? (rope.inAir ? 6 : 4) : restM < N.runM[0] ? 0 : restM < N.runM[1] ? 1 : restM < N.runM[2] ? 2 : 3;
    // edges and nicks only: a clean drive "caught" by the slip is not a practice dismissal unless it came off the edge or was a gentle dolly
    const edgy = /EDGE/.test(S.debug.contact || '') || /edge/.test(S.debug.shot || '');
    // contact quality: distance from the bat's sweet spot along the blade and across the face (cm), timing, and why the shot was read as it was
    const D = S.debug, sw = S.bat.swing; let alongCm = null, acrossCm = D.edgeCm ?? null, why = '';
    if (sw && D.c != null) { const BP = batPlane(C, S.bat.hx, sw.ax, sw.ay, sw.gram), Z = BP.Z, hw = BP.horiz ? C.horiz.halfW : C.vert.halfW;
      const sw0 = Z.sweet + (BP.horiz ? 0 : (S.bat.kit.sweetDz || 0)); alongCm = +(((D.c * (Z.hi - Z.lo) + Z.lo) - sw0) * 100).toFixed(1); var bandCm = +((BP.band || 0) * 100).toFixed(1); if (acrossCm == null && D.e != null) acrossCm = +(Math.abs(D.e) * hw * 100).toFixed(1);
      const aimDeg = Math.round(Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI);
      why = (S.bat.hx >= 0 ? 'front foot' : 'back foot') + ', ' + (BP.horiz ? 'horizontal bat' : 'vertical bat') + ', aimed ' + (Math.abs(aimDeg) < 8 ? 'straight' : Math.abs(aimDeg) + '° ' + (aimDeg > 0 ? 'off side' : 'leg side')) + (sw.speed < 0.15 ? ', no swing speed (block)' : sw.loft > 0 ? ', lofted' : '') + (D.timingErrMs != null ? ', ' + (Math.abs(D.timingErrMs) <= 15 ? 'on time' : Math.abs(D.timingErrMs) + ' ms ' + (D.timingErrMs > 0 ? 'late' : 'early')) : ''); }
    const quality = { contact: D.contact || null, alongCm, bandCm: typeof bandCm === 'number' ? bandCm : null, acrossCm, timingMs: D.timingErrMs ?? null, shot: D.shot || null, why, exitSpeed: D.exitSpeed ?? null, launchDeg: D.launchDeg ?? null };
    return { quality, dir, carryM: carry ? +carry.m.toFixed(1) : rope ? +Math.hypot(rope.x - sx, rope.y - sy).toFixed(1) : null, restM: rope ? null : +restM.toFixed(1), rope: !!rope, inAir: !!(rope && rope.inAir),
      projRuns: catchBy && edgy ? 0 : runs, wouldBeCaught: catchBy && edgy ? catchBy : null,
      path: path.filter((p, i) => i % 6 === 0).slice(0, 120).map(p => [+p[1].toFixed(2), +p[2].toFixed(2), +p[3].toFixed(2)]) };
  }
  function netsStep(S) {
    const C = S.C, N = C.nets, B = S.ball, dt = 1 / C.hz;
    stepBall(C, B, dt);
    const inLane = B.y > N.laneY0 && B.y < N.backY;
    if (inLane && Math.abs(B.x) > N.halfW) { B.x = Math.sign(B.x) * N.halfW; B.vx *= -N.netE; B.vy *= N.netKeep; B.vz *= N.netKeep; S.netHit = S.netHit || S.tick; }
    if (B.y > N.roofY0 && B.y < N.backY && B.z > N.roofZ) { B.z = N.roofZ; B.vz = -Math.abs(B.vz) * N.netE; B.vx *= N.netKeep; B.vy *= N.netKeep; S.netHit = S.netHit || S.tick; }
    if (B.y >= N.backY) { B.y = N.backY; B.vy *= -N.netE; B.vx *= N.netKeep; B.vz *= N.netKeep; S.netHit = S.netHit || S.tick; }
    const tSince = (S.tick - S.hit.tick) * dt, still = Math.hypot(B.vx, B.vy, B.vz) < 0.3 && B.z < 0.05;
    if (still || tSince > N.maxS || B.y < N.endY) {
      const P = S.netProj || netsProject(S);
      if (P.wouldBeCaught) return finish(S, { runs: 0, out: true, how: 'WOULD BE CAUGHT (' + P.wouldBeCaught + ')', nets: P, practice: true });
      return finish(S, { runs: 0, out: false, how: 'NETS', nets: P, practice: true, practiceRuns: P.projRuns });
    }
  }
  function runnerAt(S, tick) { const T = S.run.track; if (!T.length) return null; let i = 0; while (i < T.length - 1 && T[i + 1][0] <= tick) i++; const a = T[i], b = T[Math.min(T.length - 1, i + 1)], u = b[0] > a[0] ? clamp((tick - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    const dtk = Math.max(1, b[0] - a[0]) / S.C.hz; return { s: lerp(a[1], b[1], u), n: lerp(a[2], b[2], u), sv: (b[1] - a[1]) / dtk, nv: (b[2] - a[2]) / dtk, sState: a[3], nState: a[4], L: S.run.L, end: tick > T[T.length - 1][0] }; }

  // ---------------- v19 fielding errors (deterministic: every roll is hash01(seed, tick, salt)) ----------------
  // v24 beginner reprieve: above assist level 1 a share of dismissals are let off (v26.2: ball nudged to just miss the stumps, LBW not out on umpire's call, a genuine drop). Deterministic.
  function reprieve(S, salt) { const A = assistOf(S.C, S.d.bowler), mx = (S.C.assist || {}).levelMax ?? 1; if (A.level <= 1 || mx <= 1 || S.bat.leave) return false; // a leave is a decision: no let-off for leaving a straight one
    return hash01(S.seed, S.tick, 2400 + salt) < ((S.C.assist || {}).reprieve ?? 0) * (A.level - 1) / (mx - 1); }
  // v26.2: replaces the old 'bails stayed on' let-off. Once the ball is past the bat's plane untouched, predict its path to the stumps; if it would hit and the
  // beginner assist rolls a let-off, nudge it (seam/carry, a few cm) so it passes just over or just past. Contact with the stumps never happens.
  function predictAtStumps(S) { const C = S.C, d = S.d, dt = 1 / C.hz, P = { x: S.ball.x, y: S.ball.y, z: S.ball.z, vx: S.ball.vx, vy: S.ball.vy, vz: S.ball.vz, bounced: S.ball.bounced }; let n = 0;
    while (P.y < C.stumpsY && n++ < 4 * C.hz) flightTick(P, d, C, dt);
    return { x: P.x, z: P.z, t: n * dt, bounced: P.bounced }; }
  function dodgeStumps(S) { S.dodgeRolled = true; const C = S.C, B = S.ball; let p = predictAtStumps(S); const hits = q => Math.abs(q.x) < C.stumpHalfW + C.ballR && q.z < C.stumpH;
    if (!hits(p) || !reprieve(S, 2)) return; S.reprieve = true;
    for (let k = 0; k < 3 && hits(p); k++) { const t = Math.max(0.04, p.t);
      if (B.bounced && p.z > C.stumpH - 0.18) { B.vz += (C.stumpH + C.ballR + 0.03 - p.z) / t; S.debug.dodge = 'over'; }
      else { const side = p.x >= 0 ? 1 : -1; B.vx += (side * (C.stumpHalfW + C.ballR + 0.04) - p.x) / t; S.debug.dodge = 'past'; }
      p = predictAtStumps(S); } }
  function lateStumps(S) { const C = S.C, B = S.ball, P = { ...B }; let n = 0; while (P.y < C.stumpsY && n++ < C.hz) stepBall(C, P, 1 / C.hz);
    if (!(P.y >= C.stumpsY && Math.abs(P.x) < C.stumpHalfW + C.ballR && P.z < C.stumpH)) return null; S.poLate = true;
    if (Math.hypot(P.vx, P.vy) >= 1.5 && !reprieve(S, 5)) { S.debug.shot = 'played on'; return { runs: 0, out: true, how: 'BOWLED (played on)', playedOn: true, impact: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), vx: +P.vx.toFixed(2), vy: +P.vy.toFixed(2), vz: +P.vz.toFixed(2) } }; }
    const t = Math.max(0.05, n / C.hz), side = P.x >= 0 ? 1 : -1; B.vx += (side * (C.stumpHalfW + C.ballR + 0.04) - P.x) / t; S.debug.dodge = 'past'; return null; }
  function tierOf(C, bowler) { for (const k in C.tiers) if (C.tiers[k].bowlers.includes(bowler)) return k; return null; }
  function errK(S) { const E = S.C.fieldErr, t = tierOf(S.C, S.d.bowler); return t && E.tierK[t] != null ? E.tierK[t] : E.tierK.default; }
  function fieldSkill(C, n, kind) { const k = C.fieldErr.skill, FS = C.fieldSets; return k[n] ?? (FS && FS.skill[n]) ?? (FS && FS.kindSkill[kind]) ?? k.default; }
  function skillOf(S, i) { return S.fielders[i].sk; } // v25: per-fielder skill resolved at create (name, then position kind)
  function glare(S, F) { // looking into the sun / floodlights: fielder→ball bearing within glare.halfDeg of the venue's glare azimuth, ball up high
    const V = S.C.venues && S.C.venues[S.C.venue], G = V && V.glare; if (!G) return 0;
    const brg = Math.atan2(S.ball.x - F.x, -(S.ball.y - F.y)) * 180 / Math.PI, d = Math.abs(((brg - G.az + 540) % 360) - 180);
    return d < G.halfDeg && S.flightMaxZ > 6 ? G.add * (1 - d / G.halfDeg) : 0; }
  function gauss(S, tick, salt) { const u = Math.max(1e-6, hash01(S.seed, tick, salt)), v = hash01(S.seed, tick, salt + 1); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  // ground-fielding error chance at the moment of the stop
  // v31 the gather (FIELDING.md 2.4), from the ball's speed, his speed and offset, where he is and whether the batters are running:
  // each kind has its own gather -> release time (config gather), misfield factor and clip
  function gatherKind(S, F, i, dd, ifGoing) { // ifGoing: the kind he would use with a run under way (the provisional plan's earliest release)
    const C = S.C, G = C.gather, B = S.ball, vb = Math.hypot(B.vx, B.vy), going = ifGoing || !!(S.run && S.run.going), near = Math.min(Math.hypot(F.x, F.y - C.stumpsY), Math.hypot(F.x, F.y + C.stumpsY));
    const away = vb > 1 && (B.vx * (B.x - F.x) + B.vy * (B.y - F.y)) > 0, toward = (F.vx || 0) * (B.x - F.x) + (F.vy || 0) * (B.y - F.y) > 0 && (F.spd || 0) > 2;
    let kind = isKeeper(i) ? 'keeper' : Math.hypot(F.x, F.y) > C.boundaryR - 9 && away ? 'slide' : vb > 9 && (F.diveG || dd > C.reach * 0.95) ? 'dive' : away && vb > 1.5 ? 'turn'
      : going && toward && vb < G.attackBallV ? (near < G.flickM ? 'flick' : 'attack') : !going && vb > G.barrierBallV && (F.spd || 0) < 1.5 ? 'barrier' : 'set';
    const thr = Math.hypot(F.x, F.y - C.stumpsY), releaseS = G[kind] + (thr > G.crowHopM && kind !== 'flick' ? G.crowHopS : 0);
    return { kind, releaseS: +releaseS.toFixed(3), ballV: +vb.toFixed(1), fielderV: +(F.spd || 0).toFixed(1) }; }
  function misfieldP(S, F, i, dd, groundR, tSince, react) {
    const C = S.C, E = C.fieldErr, B = S.ball, vh = Math.hypot(B.vx, B.vy), stretch = clamp((dd - C.reach * 0.5) / (groundR - C.reach * 0.5 + 1e-6), 0, 1);
    const rope = Math.hypot(F.x, F.y) > C.boundaryR - 9, bounce = B.z > 0.25 && B.z < C.fieldZ ? 1 : 0, rushed = clamp(1 - (tSince - react) / E.rushS, 0, 1);
    const p = (E.mfBase + E.mfSpeed * Math.max(0, vh - E.mfSpeedFree) + E.mfStretch * stretch * stretch + (rope ? E.mfSlide : 0) + E.mfBounce * bounce + E.mfRushed * rushed) * errK(S) / skillOf(S, i);
    return { p: clamp(p, E.pMin, E.mfMax), vh, stretch, rushed }; }

  // ---------------- v32 batting (BATTING.md 3b): a batter who moves all the time, and a bat that moves through time ----------------
  // At the release Scout triggers; after a read delay he reads the length and the line (exact at Coach, with an error that grows to Off);
  // his feet go to the length and, at Coach and Hints, to the line. The backlift rises to its top and waits. The swing (the player's
  // commit, pulled toward the ideal moment by the helper; at Coach it starts itself) plays the stroke clip's bat from the backlift's top
  // to its contact frame in C.batting.swingS. The sim's bat each tick is the clip's bat (batpaths.js, baked from the clips the renderer
  // draws) at the batter's root, plus the hands' adjust toward the ball (weighted as the rig's contact warp, so the drawn bat is this bat).
  // The ball meets that bat when its path crosses the blade (a swept test inside each tick). Where on the blade gives the middle, the toe,
  // the splice and the edges. The response is the v19 collision: the stroke's own face and path, turned by how the clip's bat has turned
  // between its contact frame and the moment of contact (early: closed and through, late: open and still coming), at a bat speed that
  // falls off with that timing. The clips' own faces are not used as they are: Scout's short arms hold the bat flatter than a real bat
  const BATPATHS = typeof module !== 'undefined' && typeof require === 'function' ? require('./batpaths.js') : null;
  const batPathsOf = () => BATPATHS || root.ScoutBatPaths;
  const bpClip = n => (batPathsOf().clips[n] || batPathsOf().clips.cover_drive);
  const unit = (o, k) => { const l = Math.hypot(o[k], o[k + 1], o[k + 2]) || 1; o[k] /= l; o[k + 1] /= l; o[k + 2] /= l; };
  function bpAt(name, t) { const P = batPathsOf(), c = bpClip(name), n = c.samples.length, u = clamp(t / P.step, 0, n - 1), i = Math.min(n - 2, Math.floor(u)), f = u - i, a = c.samples[i], b = c.samples[i + 1], o = new Array(12);
    for (let k = 0; k < 12; k++) o[k] = a[k] + (b[k] - a[k]) * f; unit(o, 3); unit(o, 6); unit(o, 9); return o; }
  const bandOf = S => { const L = assistOf(S.C, S.d.bowler).level, K = S.C.batting.bands; return L >= K.coach ? 'coach' : L >= K.hints ? 'hints' : L >= K.light ? 'light' : 'off'; };
  const isB2 = C => !!(C.batting && C.batting.model === 2 && batPathsOf());
  const b2Top = (C, clip) => { const c = bpClip(clip), t = (C.batting.top || {})[clip]; return Math.min(c.tc - 0.2, Math.max(c.tc - 0.4, t ?? c.tc - 0.3)); };
  const warpW = (C, tc, t) => { const W = C.batting.warp, s = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); return t <= tc ? s(1 - (tc - t) / W.pre) : s(1 - (t - tc) / W.post); }; // the rig's contactWeight (scout_rig.js)
  function b2Init(S) { const P = batPathsOf(); S.b2 = { guard: P.guard.slice(), root: P.guard.slice(), band: bandOf(S), intent: null, stroke: null, read: null, sw: null, D: [0, 0, 0], clip: null, time: 0, manual: false }; }
  // the batter's prediction of the delivery from now: [[tick, x, y, z], ...] until it is past the stumps (the sim's own flight)
  // know = how much of the movement off the pitch the batter can see coming: seam (0 or 1) and the share of the turn (the wrist's tell)
  function b2Path(S, know) { const C = S.C, P = { ...S.ball }, out = [], d = know ? { ...S.d, seamDev: S.bounce ? S.d.seamDev : S.d.seamDev * know.seam, turn: S.bounce ? S.d.turn : S.d.turn * know.turn } : S.d; let t = S.tick, bounceY = S.bounce ? S.bounce.y : null;
    while (P.y < C.stumpsY + 0.5 && t < S.tick + 3 * C.hz) { const pb = P.y; if (flightTick(P, d, C, 1 / C.hz) && bounceY == null) bounceY = pb; t++; out.push([t, P.x, P.y, P.z]); }
    out.bounceY = bounceY; return out; }
  const b2AtY = (R, y) => { if (!R) return null; for (const p of R.path) if (p[2] >= y) return [p[0], p[1] + R.ex, p[2], p[3] + R.ez]; return null; };
  const b2AtTick = (R, t) => { if (!R) return null; for (const p of R.path) if (p[0] >= t) return [p[0], p[1] + R.ex, p[2], p[3] + R.ez]; return null; };
  function b2Read(S, again) { const C = S.C, K = C.batting, B = S.b2, eS = again ? 0 : K.read[B.band][1], u = k => hash01(S.seed, 7700 + k, 3) * 2 - 1, kn = K.know[B.band], path = b2Path(S, again ? null : { seam: kn[0], turn: kn[1] });
    const lenM = C.stumpsY - (path.bounceY ?? C.stumpsY) + u(1) * K.readErr.len * eS;
    if (again && B.read) { Object.assign(B.read, { path, ex: 0, ez: 0, again: S.tick }); return; } // the second look, after the bounce: the line and the height as they are
    B.read = { tick: S.tick, path, lenM: +lenM.toFixed(2), len: lenM <= K.lenFull ? 'full' : lenM >= K.lenShort ? 'short' : 'good', spin: S.d.kind === 'spin', ex: u(2) * K.readErr.x * eS, ez: u(3) * K.readErr.z * eS };
    const at = b2AtY(B.read, B.guard[1] - 1.0); B.read.x = at ? at[1] : 0; B.read.z = at ? at[3] : 0.5; }
  // the stroke for an intent (dir: cricket degrees, 0 straight back past the bowler, + off side; mode attack, block or loft) and the read
  // length. Clips that are not made yet play the nearest one (BATTING.md section D): square drive = cover_drive, back-foot drive and square
  // punch = bpunch, sweep = glance, slog sweep = slog, dab and upper cut = latecut and cut
  function b2Stroke(I, R) { const L = R ? R.len : 'good', spin = !!(R && R.spin), d = I.dir, a = Math.abs(d), loft = I.mode === 'loft' ? (I.loft || 0.7) : 0;
    if (I.mode === 'block') return { clip: L === 'short' ? 'bdef' : 'fdef', gram: L === 'short' ? 'bdef' : 'fdef', shot: L === 'short' ? 'back-foot defence' : 'forward defence', aim: 0, block: true, loft: 0, horiz: false };
    let k;
    if (a <= 20) k = L === 'short' ? ['bpunch', 'bpunch', 'back-foot drive'] : ['straight', 'straight', 'straight drive'];
    else if (d > 20 && d <= 65) k = L === 'short' ? ['bpunch', 'bpunch', 'back-foot punch'] : ['cover_drive', 'cover', d < 35 ? 'off drive' : 'cover drive'];
    else if (d > 65 && d <= 110) k = L === 'short' ? ['cut', 'cut', loft ? 'upper cut' : 'back cut'] : L === 'full' ? ['cover_drive', 'cover', 'square drive'] : ['bpunch', 'bpunch', 'square punch'];
    else if (d > 110) k = ['latecut', 'latecut', L === 'short' && loft ? 'upper cut' : L === 'short' ? 'late cut' : 'dab'];
    else if (d < -20 && d >= -60) k = L === 'short' ? ['pull', 'pull', 'pull'] : ['ondrive', 'ondrive', 'on drive'];
    else if (d < -60 && d >= -110) k = L === 'short' ? ['pull', 'pull', 'pull'] : spin && L === 'full' ? (loft ? ['slog', 'slog', 'slog sweep'] : ['glance', 'sweep', 'sweep']) : ['flick', 'flick', 'flick'];
    else k = L === 'short' ? ['hook', 'hook', 'hook'] : spin && L === 'full' ? ['glance', 'sweep', 'fine sweep'] : ['glance', 'glance', 'leg glance'];
    return { clip: k[0], gram: k[1], shot: k[2] + (loft && !/upper cut|slog/.test(k[2]) ? ' (lofted)' : ''), aim: d, block: false, loft, horiz: /^(cut|latecut|pull|hook|sweep)$/.test(k[1]) }; }
  // Coach with no intent: the stroke a batter would play to what he read (null = leave it)
  function b2Default(R) { const x = R.x, z = R.z; if (R.len === 'short') return { dir: z > 1.05 && x < 0.3 ? (z > 1.35 ? -135 : -90) : x > 0.45 ? 90 : -90, mode: 'attack' };
    if (x > 0.6) return null; return { dir: x > 0.2 ? 40 : x < -0.2 ? -35 : 0, mode: 'attack' }; }
  // where the feet go: the root's target (sim x, y)
  function b2Feet(S) { const C = S.C, K = C.batting, B = S.b2, R = B.read, mode = B.manual ? 'player' : K.feet[B.band], g = B.guard, st = B.stroke;
    const trig = S.tick >= S.releaseTick ? K.trigger[S.d.kind === 'spin' ? 'spin' : 'pace'] : [0, 0]; let tx = g[0] + trig[0], ty = g[1] + trig[1];
    if (mode === 'player') { tx = g[0] + (S.bat.hz || 0) * C.shiftMax; ty = g[1] + ((S.bat.hx || 0) < 0 ? K.backY : K.frontY); }
    else if (R) { ty = g[1] + ((B.foot ? B.foot === 'back' : R.len === 'short') ? K.backY : K.frontY);
      if (mode === 'line' && st) { const s = bpAt(st.clip, bpClip(st.clip).tc), at = b2AtY(R, ty + s[1]); if (at) tx = clamp(at[1] - s[0], g[0] - K.lineMax, g[0] + K.lineMax); }
      else if (mode === 'length') tx = g[0] + (S.bat.hz || 0) * C.shiftMax; }
    return [tx, ty]; }
  // the downswing's clip rate, and the ideal tick to start it (the contact frame meets the ball where the batter's feet are going)
  const b2Rate = (C, st) => (bpClip(st.clip).tc - b2Top(C, st.clip)) / C.batting.swingS;
  function b2Ideal(S, st) { const C = S.C, B = S.b2, c = bpClip(st.clip), s = bpAt(st.clip, c.tc), ty = b2Feet(S)[1], at = b2AtY(B.read, ty + s[1]);
    return at ? at[0] - Math.round(((c.tc - b2Top(C, st.clip)) / b2Rate(C, st) - (C.batting.lead || 0)) * C.hz) : null; } // lead: the bat meets the ball best a little after its contact frame (the clips' follow-through stays low): the ideal swing starts that much earlier (lead < 0)
  function b2Commit(S, tick, auto) { const C = S.C, K = C.batting, B = S.b2, hz = C.hz; if (B.sw || !B.stroke) return; const st = B.stroke, c = bpClip(st.clip), r0 = b2Rate(C, st);
    const s0 = Math.min(B.time, c.tc - 0.05), ideal = B.read ? b2Ideal(S, st) : null, [pull, win] = K.pull[B.band]; let start = tick, r = r0;
    if (ideal != null && !auto && pull > 0 && Math.abs(ideal - tick) <= win * hz) {
      if (ideal >= tick) start = tick + Math.round(pull * (ideal - tick)); // early: the bat waits at the top a little longer
      else { const want = ideal + Math.round((c.tc - s0) / r0 * hz) + Math.round((1 - pull) * (tick - ideal)); r = Math.min(K.maxRate, (c.tc - s0) / Math.max(1 / hz, (want - tick) / hz)); } } // late: it swings faster
    else if (ideal != null && auto) start = Math.max(tick, ideal);
    B.sw = { tick: start, commit: tick, r: +r.toFixed(4), s0: +s0.toFixed(4), auto: !!auto, err: ideal != null && !auto ? +((tick - ideal) / hz).toFixed(4) : 0 }; // err: the player's own timing (s, + late), before the helper's pull
    S.bat.swing = { tick, ax: Math.sin(st.aim * Math.PI / 180), ay: -Math.cos(st.aim * Math.PI / 180), speed: st.block ? 0.2 : 0.85, loft: st.loft, gram: st.gram, open: 0, hz: 0, b2: true }; }
  // the clip time at a (fractional) tick, from the schedule
  function b2TimeAt(S, tk) { const C = S.C, K = C.batting, B = S.b2, hz = C.hz, st = B.stroke, clip = st ? st.clip : 'cover_drive', c = bpClip(clip), top = b2Top(C, clip);
    if (B.sw) { const el = (tk - B.sw.tick) / hz, dc = (c.tc - B.sw.s0) / B.sw.r, r = B.sw.r, FE = K.followEase; let t;
      if (el < 0) t = B.sw.s0; else if (el <= dc) t = B.sw.s0 + r * el; else { const e = el - dc; t = c.tc + (e < FE ? r * e + (1 - r) * e * e / (2 * FE) : (r + 1) * FE / 2 + (e - FE)); }
      return Math.min(t, c.len - 0.01); }
    const t0 = S.releaseTick - Math.round(0.15 * hz), ideal = st && B.read ? b2Ideal(S, st) : null, tTop = Math.max(t0 + Math.round(0.25 * hz), (ideal ?? (S.releaseTick + Math.round(0.35 * hz))) - Math.round(0.03 * hz));
    return top * clamp((tk - t0) / Math.max(1, tTop - t0), 0, 1); }
  // the stroke's own bat at its contact frame (the blade a real batter presents for that stroke): face n0 toward the aim and the launch,
  // path p0, the toe a0 (down the face for a vertical bat, across for the cut, pull, hook and sweep), width w0; and the clip's frame there
  function b2Ideal0(C, st) { if (st.F) return st.F; const aimR = st.aim * Math.PI / 180, az = Math.atan2(-Math.cos(aimR), Math.sin(aimR)), launch = st.block ? 0 : st.loft > 0 ? lerp(C.loftMinDeg, C.loftMaxDeg, st.loft) : C.groundDeg;
    const LF = C.faceLiftDeg || {}, lift = st.block ? LF.defence : st.loft > 0 ? LF.loft : st.horiz ? LF.horiz : LF.drive, fEl = (launch - (lift || 0)) * Math.PI / 180, pEl = launch * Math.PI / 180;
    const dir = (a, e) => [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)], n0 = dir(az, fEl), p0 = dir(az, pEl), cr = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    let a0; if (st.horiz) { a0 = cr(n0, [0, 0, 1]); } else { const dn = -n0[2]; a0 = [n0[0] * dn, n0[1] * dn, -1 - n0[2] * dn]; } { const l = Math.hypot(...a0) || 1; a0 = a0.map(v => v / l); }
    const w0 = cr(a0, n0), fc = bpAt(st.clip, bpClip(st.clip).tc); st.F = { a0, n0, w0, p0, az, Fc: [[fc[3], fc[4], fc[5]], [fc[6], fc[7], fc[8]], [fc[9], fc[10], fc[11]]] }; return st.F; }
  // the clip bat's turn from its contact frame to clip time t, applied to a vector: R(t) = F(t) F(tc)^T
  const b2Rot = (F, f, x) => { const k = [0, 1, 2].map(j => F.Fc[j][0] * x[0] + F.Fc[j][1] * x[1] + F.Fc[j][2] * x[2]), F1 = [[f[3], f[4], f[5]], [f[6], f[7], f[8]], [f[9], f[10], f[11]]]; return [0, 1, 2].map(i => F1[0][i] * k[0] + F1[1][i] * k[1] + F1[2][i] * k[2]); };
  // the sim's bat at a (fractional) tick: sweet spot s (the clip's, where the drawn bat is), and the stroke's blade turned as the clip's
  // bat turns: long axis a (toward the toe), face normal n, width axis w
  // the hands: they move the bat across and up or down to the line of the ball (as the batter reads it) at the bat's own distance from the
  // stumps, at most reach; never along the ball's line (the timing is the swing's). Weighted as the rig's contact warp
  // Never toward the body: the rig's body guard (scout_rig.js, strokes-2) takes out a warp's inward part, so the sim does too (the drawn bat
  // stays the sim's); the feet do the rest
  function b2Hands(S, sx, sy, sz, R) { const B = S.b2, at = b2AtY(B.read, sy); if (!at) return [0, 0, 0]; let D = [at[1] - sx, 0, at[3] - sz];
    if (R) { let rx = sx - R[0], ry = sy - R[1]; const rl = Math.hypot(rx, ry); if (rl > 1e-6) { rx /= rl; ry /= rl; const inward = D[0] * rx + D[1] * ry; if (inward < 0) D = [D[0] - rx * inward, D[1] - ry * inward, D[2]]; } }
    const l = Math.hypot(D[0], D[1], D[2]), m = S.C.batting.reach[B.band]; return l > m ? D.map(v => v * m / l) : D; }
  function b2Bat(S, tk, root) { const B = S.b2, C = S.C, st = B.stroke, clip = st ? st.clip : 'cover_drive', c = bpClip(clip), t = b2TimeAt(S, tk), f = bpAt(clip, t), w = B.sw ? warpW(C, c.tc, t) : 0, R = root || B.root;
    const s0 = [R[0] + f[0], R[1] + f[1], f[2]], D = w > 0 ? b2Hands(S, s0[0], s0[1], s0[2], R) : [0, 0, 0], s = [s0[0] + D[0] * w, s0[1] + D[1] * w, s0[2] + D[2] * w]; if (!st) return { s, D, a: [f[3], f[4], f[5]], n: [f[6], f[7], f[8]], w: [f[9], f[10], f[11]], t, clip, tc: c.tc, f };
    const F = b2Ideal0(C, st); return { s, D, a: b2Rot(F, f, F.a0), n: b2Rot(F, f, F.n0), w: b2Rot(F, f, F.w0), t, clip, tc: c.tc, f, F }; }
  // each tick: the read, the feet, the auto swing, the clock
  function b2Tick(S) { const C = S.C, K = C.batting, B = S.b2, hz = C.hz, t = S.tick; B.prevRoot = B.root.slice(); B.band = bandOf(S); // the helper's band, as the assist level is now
    if (!B.read && S.phase === 'flight' && t >= S.releaseTick + Math.round(K.read[B.band][0] * hz)) { b2Read(S); if (!B.intent && !S.bat.leave && K.defaultStroke[B.band]) { const I = b2Default(B.read); if (I) { B.intent = I; B.auto = true; } } }
    if (B.read && !B.read.again && S.bounce && S.bounceTick != null && t >= S.bounceTick + Math.round(K.reread * hz)) b2Read(S, true); // the batter sees what the pitch did, if there is time
    if (B.intent && !B.sw) B.stroke = b2Stroke(B.intent, B.read);
    if (t >= S.releaseTick) { const [tx, ty] = b2Feet(S), mv = K.footV / hz, dx = tx - B.root[0], dy = ty - B.root[1], dl = Math.hypot(dx, dy); if (dl > mv) { B.root[0] += dx / dl * mv; B.root[1] += dy / dl * mv; } else { B.root[0] = tx; B.root[1] = ty; } }
    if (!B.manual) { S.bat.shift = B.root[0] - B.guard[0]; if (B.read) { S.bat.hx = (B.foot ? B.foot === 'back' : B.read.len === 'short') ? -0.7 : 0.6; S.bat.foot = S.bat.hx >= 0 ? 'front' : 'back'; } } // the pads, LBW and stumpings read these
    if (!B.sw && B.stroke && B.read && K.autoSwing[B.band] && !S.bat.leave) { const ideal = b2Ideal(S, B.stroke); if (ideal != null && t >= ideal) b2Commit(S, t, true); }
    if (t >= S.releaseTick - Math.round(0.15 * hz) && !S.bat.leave) { B.time = b2TimeAt(S, t); B.clip = B.stroke ? B.stroke.clip : 'cover_drive'; } }
  // the swept test: the ball (P0 -> S.ball over this tick) against the moving bat. The ball meets the bat when it reaches the bat's sweet
  // spot's distance from the stumps (the bat's own plane across the ball's flight, which moves with the bat); where it passes that plane,
  // measured along the blade and across it, is where it meets the blade: inside it is a contact, beside it a miss (beaten, or under or
  // over the bat). Not a box or face-plane test: the clips' sweet spots do not always lead with the face, and those met the edge first
  function b2Contact(S, P0) { const C = S.C, K = C.batting, B = S.b2, Bl = K.blade, L = S.ball, r = C.ballR, A = assistOf(C, S.d.bowler), hw = Bl.halfW * (1 + Bl.widen * Math.min(1, A.level));
    if (!B.sw || S.hit || B.passed) return; const n = K.sub; let prev = null;
    for (let i = 0; i <= n; i++) { const u = i / n, tk = S.tick - 1 + u, R = [B.prevRoot[0] + (B.root[0] - B.prevRoot[0]) * u, B.prevRoot[1] + (B.root[1] - B.prevRoot[1]) * u], bat = b2Bat(S, tk, R);
      const p = [P0.x + (L.x - P0.x) * u, P0.y + (L.y - P0.y) * u, P0.z + (L.z - P0.z) * u], cur = { u, p, bat, dy: p[1] - bat.s[1] };
      if (prev && prev.dy < 0 && cur.dy >= 0) { const k = -prev.dy / (cur.dy - prev.dy), m = (x, y) => x + (y - x) * k, pt = [0, 1, 2].map(j => m(prev.p[j], cur.p[j])), bt = k < 0.5 ? prev.bat : cur.bat;
        const q = [pt[0] - m(prev.bat.s[0], cur.bat.s[0]), 0, pt[2] - m(prev.bat.s[2], cur.bat.s[2])], along = q[0] * bt.a[0] + q[2] * bt.a[2], across = q[0] * bt.w[0] + q[2] * bt.w[2];
        // the plane's offset is in x and z; the blade's own axes seen in that plane (a blade nearly edge-on to it is short there)
        if (along <= Bl.toe + r && along >= -Bl.shoulder - r && Math.abs(across) <= hw + r) return b2Hit(S, pt, bt, { along, across, depth: 0, hw, u: m(prev.u, cur.u), A });
        S.debug.missAt = { along: +along.toFixed(2), across: +across.toFixed(2), clipT: +bt.t.toFixed(3) }; S.debug.contact = along > Bl.toe ? 'miss (under bat)' : along < -Bl.shoulder ? 'miss (over bat)' : 'miss (line)'; B.passed = true; return; }
      prev = cur; } }
  function b2Hit(S, p, bat, g) { const C = S.C, K = C.batting, B = S.b2, Bl = K.blade, st = B.stroke, kit = S.bat.kit || { sweet: 1, pickup: 1, power: 1 }, L = S.ball, A = g.A, CK = C.collide || {}, EG = C.edges || {};
    S.assist = A; L.x = p[0]; L.y = p[1]; L.z = p[2]; const vin = [L.vx, L.vy, L.vz], vh0 = Math.hypot(L.vx, L.vy);
    const c = bpClip(st.clip), errS = (bat.t - c.tc) / (B.sw.r || 1); // + = the bat had passed its contact frame (early), - = still coming (late)
    S.debug.timingErrMs = Math.round(-errS * 1000); S.debug.planeCrossed = true;
    const dS = -g.along, eX = g.across, edgeIn = g.hw - Bl.edgeBand, onEdge = Math.abs(eX) > edgeIn, thin = clamp((Math.abs(eX) - edgeIn) / (Bl.edgeBand + C.ballR), 0, 1);
    const vertical = !st.horiz, above = (eX * bat.w[2]) > 0; // a horizontal blade: the width axis is the height
    let kind = onEdge ? (vertical ? ((eX * bat.w[0] > 0) ? 'outside edge' : 'inside edge') : above ? 'top edge' : 'bottom edge') : g.along > Bl.toe - 0.06 ? 'toe' : g.along < -0.22 ? 'splice' : 'middle', v, elev, ang, collided = false;
    if (st.block) { kind = onEdge ? kind : 'block'; ang = onEdge ? Math.atan2(L.vy, L.vx) - Math.sign(eX * (bat.w[0] || 1)) * 14 * Math.PI / 180 : -Math.PI / 2 + (hash01(S.seed, S.tick, 5) - 0.5) * 0.9 + clamp(eX / g.hw, -1, 1) * 0.5;
      v = onEdge ? vh0 * 0.3 : ((C.defence || {}).cor ?? 0.09) * vh0 + 1.2 * 0.2; elev = onEdge ? (0.6 + 1.2 * hash01(S.seed, S.tick, 7)) / Math.max(4, v) : (st.gram === 'bdef' ? -6 : -3) * Math.PI / 180;
      S.debug.contact = onEdge ? 'EDGE' : 'SWEET'; S.debug.defence = st.gram; } // defence: the block, as model 1's defendContact marks it (the audio plays it as a block, src/audio.js classifyContact)
    else {
      // the face and the bat's path: the stroke's own, turned by the clip bat's turn from its contact frame to this moment (b2Bat), and
      // the helper's face correction back toward the stroke's own face
      // the player's own timing error (B.sw.err) still shows in the shot as it would off a real bat: late opens the face (finer, the off
      // side), early closes it (squarer, the leg side), and costs pace; the helper takes some of it away (A.face, A.timing)
      const uE = B.sw.err || 0, skew = uE * C.skewDegPerS * Math.PI / 180 * (1 - A.face), Rz = v => [v[0] * Math.cos(skew) - v[1] * Math.sin(skew), v[0] * Math.sin(skew) + v[1] * Math.cos(skew), v[2]];
      const F = bat.F, az = F.az + skew, n0 = Rz(F.n0); let n = Rz(bat.n), pth = Rz(b2Rot(F, bat.f, F.p0));
      // the face stays over the ball: the clip's turn can tip the path and the face down (a bat coming down through the ball), but a stroke
      // is not hit more than minPathDeg into the pitch (a square drive left at -20 degrees, 25 m/s down, and bounced over the rope)
      const sMin = Math.sin((K.minPathDeg ?? -6) * Math.PI / 180), floorZ = v => { if (v[2] >= sMin) return v; const h = Math.hypot(v[0], v[1]) || 1, c = Math.sqrt(1 - sMin * sMin); return [v[0] / h * c, v[1] / h * c, sMin]; }; pth = floorZ(pth); n = floorZ(n); { const k = A.face; n = [0, 1, 2].map(i => n[i] + (n0[i] - n[i]) * k); const l = Math.hypot(...n) || 1; n = n.map(x => x / l); }
      const sigma = K.sigma * (1 + A.timing), f = Math.exp(-((errS / sigma) ** 2)) * Math.exp(-((uE / (K.sigmaUser * (1 + A.timing))) ** 2));
      const fall = (CK.sweetFallM ?? 0.17) * kit.sweet * (1 + A.sweet), eAlong = Math.exp(-((dS / fall) ** 2)), eAcross = 1 - (CK.acrossLoss ?? 0.55) * (eX / g.hw) ** 2;
      const eCol = Math.max(0.12, (kit.e || 0.51) * (0.35 + 0.65 * eAlong) * eAcross), rr = Math.max(0.25, (kit.rS || 0.62) - dS), Mrot = (kit.M || 0.87) * ((kit.rS || 0.62) / rr) ** 2, Meff = 1 / (1 / Mrot + (eX * eX) / (CK.Iroll ?? 0.0016));
      const kRef = (1 + (kit.e0 || 0.51)) * (kit.M0 || 0.87) / ((kit.M0 || 0.87) + (kit.mb || 0.16)), qFoot = st.horiz ? (S.bat.hx >= 0 ? 1 - C.hipQuality : 1) : (S.bat.hx < 0 && !/punch|back-foot/.test(st.shot) ? 1 - C.hipQuality : 1);
      const Vs = C.batMax * (kit.vbat || 1) * f * qFoot * (0.45 + 0.55 * (B.power ?? 0.85)) /* the power: the slide's length or the flick's speed */ * (1 - 0.6 * (eX / g.hw) ** 2) / kRef * (rr / (kit.rS || 0.62)) * (st.gram === 'glance' || st.gram === 'sweep' ? 0.55 : 1), Vb = pth.map(x => x * Vs);
      const sp = S.d.turn ? (CK.spinKick ?? 0.12) * S.d.turn : 0, kick = sp ? [-sp * Math.sin(az), sp * Math.cos(az), 0] : null;
      if (onEdge && vertical) { // an edge off a vertical blade: a nick barely turns the ball (the keeper, the slips); a thick edge turns it away, slower
        const u1 = hash01(S.seed, S.tick, 41), u2 = hash01(S.seed, S.tick, 42), base = Math.atan2(L.vy, L.vx), dev = (EG.devThick + (EG.devThin - EG.devThick) * thin + (u1 - 0.5) * EG.devJit + (kind === 'inside edge' ? EG.insideExtra : 0)) * Math.PI / 180;
        ang = base - Math.sign(eX * bat.w[0] || 1) * dev; v = vh0 * (EG.keepThick + (EG.keepThin - EG.keepThick) * thin) * (0.92 + 0.16 * f) * (kit.edgeV || 1);
        const vz = Math.max(0, L.vz) * (EG.riseThick + (EG.riseThin - EG.riseThick) * thin) - EG.pushDown * (1 - thin) + (u2 - 0.5) * EG.vzJit; elev = Math.atan2(vz, Math.max(3.5, v)); S.debug.contact = 'EDGE';
        S.debug.edgeCm = +(Math.abs(eX) * 100).toFixed(1); S.debug.edgeThin = +thin.toFixed(2); S.debug.edgeSide = kind === 'outside edge' ? 'outside' : 'inside'; }
      else if (onEdge && above) { const k = thin; v = vh0 * 0.35 + C.batMax * f * 0.22; elev = (C.topEdge.minDeg + (C.topEdge.maxDeg - C.topEdge.minDeg) * k) * Math.PI / 180; ang = az + Math.sign(st.aim || -1) * C.topEdge.finerDeg * Math.PI / 180; S.debug.contact = 'TOP EDGE'; }
      else if (onEdge) { v = vh0 * 0.2 + 2; ang = Math.atan2(L.vy, L.vx) + (hash01(S.seed, S.tick, 11) - 0.65) * 0.9; elev = -8 * Math.PI / 180; S.debug.contact = 'EDGE'; S.debug.edgeCm = 'bottom'; }
      else { const out = collide(vin, n, Vb, eCol, Meff, kit.mb || 0.16, C.tangCarry, kick) || Vb; const vh2 = Math.hypot(out[0], out[1]); v = Math.hypot(vh2, out[2]); elev = Math.atan2(out[2], vh2); ang = Math.atan2(out[1], out[0]); collided = true;
        S.debug.contact = eAlong * eAcross > 0.8 && f > 0.5 ? 'SWEET' : 'mistimed'; S.debug.collide = { e: +eCol.toFixed(3), Meff: +Meff.toFixed(3), batMs: +Vs.toFixed(1), assist: +A.level.toFixed(2) }; }
      S.debug.sweet = +(eAlong * eAcross).toFixed(2); S.debug.batSpeedF = +f.toFixed(2); }
    const vh = v * Math.cos(elev); L.vx = vh * Math.cos(ang); L.vy = vh * Math.sin(ang); L.vz = st.block && !onEdge ? -Math.min(5, 1 + L.z * 5) : v * Math.sin(elev); if (st.block && L.z <= 0.01 && L.vz < 0) L.vz = 0; L.bounced = false;
    const edge = onEdge && kind !== 'top edge';
    S.hit = { tick: S.tick, sub: +g.u.toFixed(3), point: { x: +p[0].toFixed(3), y: +p[1].toFixed(3), z: +p[2].toFixed(3) }, blade: { along: +dS.toFixed(3), across: +eX.toFixed(3) }, kind, stroke: st.gram, lofted: st.loft > 0,
      batter: { x: +B.root[0].toFixed(3), y: +B.root[1].toFixed(3), hx: S.bat.hx, foot: S.bat.foot } };
    S.phase = 'hit';
    if (edge && L.vy > 0) { const P = { ...L }; for (let i = 0; i < C.hz && P.y < C.stumpsY; i++) stepBall(C, P, 1 / C.hz); // played on
      if (P.y >= C.stumpsY && Math.abs(P.x) < C.stumpHalfW + C.ballR && P.z < C.stumpH) { if (reprieve(S, 3)) { const t = Math.max(0.05, (C.stumpsY - L.y) / Math.max(1, L.vy)), side = P.x >= 0 ? 1 : -1; L.vx += (side * (C.stumpHalfW + C.ballR + 0.04) - P.x) / t; S.debug.dodge = 'past'; S.reprieve = true; }
        else { S.debug.shot = 'played on'; return finish(S, { runs: 0, out: true, how: 'BOWLED (played on)', playedOn: true, impact: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), vx: +P.vx.toFixed(2), vy: +P.vy.toFixed(2), vz: +P.vz.toFixed(2) } }); } } }
    const shot = kind === 'top edge' ? 'top edge' : edge ? 'edge' : st.shot;
    Object.assign(S.debug, { shot, exitSpeed: +v.toFixed(1), exitAngleDeg: Math.round(Math.atan2(L.vx, -L.vy) * 180 / Math.PI), launchDeg: Math.round(elev * 180 / Math.PI), contactKind: kind, plane: vertical ? 'vertical' : 'horizontal' });
    if (!S.debug.contact) S.debug.contact = 'SWEET'; void collided;
    assignField(S); }
  // the renderer's read of the batter (app3d.js updateBatter): the clip, its time, the root, the hands' adjust and its weight now
  // after the contact the follow-through's clock is read from the tick (the sim writes nothing: fieldplan.js steps a shallow copy of S ahead)
  function batState(S) { const B = S && S.b2; if (!B || !B.clip) return null; const c = bpClip(B.clip), time = B.sw && S.phase !== 'flight' ? b2TimeAt(S, S.tick) : B.time, w = B.sw ? warpW(S.C, c.tc, time) : 0, bat = b2Bat(S, S.tick);
    return { clip: B.clip, time, tc: c.tc, root: B.root.slice(), D: bat.D, w, sweet: bat.s, swing: !!B.sw, read: B.read ? B.read.len : null, stroke: B.stroke ? B.stroke.gram : null, intent: B.intent }; }

  function finish(S, res) { if (S.misfields && S.misfields.length) res.misfield = S.misfields.map(m => m.kind + ' (' + S.fielders[m.fielder].n + ')').join(', ');
    if (S.gather && /^(fielded|RUN OUT|overthrow|OVERTHROW)/.test(res.how || '')) res.gather = { kind: S.gather.kind, releaseS: S.gather.releaseS }; S.result = res; S.phase = 'done'; }

  function step(S) {
    if (S.phase === 'done') return;
    const C = S.C, dt = 1 / C.hz, B = S.ball, d = S.d;
    S.tick++;
    if (S.run && !C.nets && S.run.n.start == null && (S.phase === 'runup' || S.phase === 'flight')) { const b = backUpAt(S, S.tick); S.run.n.p = b.p; S.run.n.v = b.v; S.run.n.state = b.v ? 'walk' : 'set'; } // v31: the non-striker backs up with the bowler
    if (S.phase === 'runup') {
      if (S.tick >= S.releaseTick) { S.phase = 'flight'; B.vx = d.vx0; B.vy = d.vy0; B.vz = d.vz0; }
      if (S.b2) b2Tick(S); // the backlift starts 0.15 s before the release
      return;
    }
    const prevY = B.y;
    if (S.phase === 'flight') {
      const P0 = S.b2 ? { x: B.x, y: B.y, z: B.z } : null;
      if (flightTick(B, d, C, dt)) { S.bounce = { x: B.x, y: B.y }; S.bounceTick = S.tick; }
      if (S.b2) { b2Tick(S); b2Contact(S, P0); if (!S.hit && !S.debug.planeCrossed) { const st = S.b2.stroke, cy = st ? S.b2.root[1] + bpAt(st.clip, bpClip(st.clip).tc)[1] : S.b2.guard[1] - 1.0; if (B.y >= cy + 0.15) S.debug.planeCrossed = true; } }
      else tryContact(S, prevY);
      if (S.phase === 'flight' && !S.dodgeRolled && S.debug.planeCrossed) dodgeStumps(S); // v26.2 beginner assist: past the bat without contact, a ball that would hit the stumps is nudged to just miss
      if (S.phase === 'flight' && checkLBW(S, prevY)) return reprieve(S, 1) ? finish(S, { runs: 0, out: false, how: "NOT OUT (umpire's call)", reprieve: true }) : finish(S, { runs: 0, out: true, how: 'LBW', ...(S.bat.leave ? { leaving: true } : {}) });
      if (S.phase === 'flight' && prevY < C.stumpsY && B.y >= C.stumpsY) {
        if (Math.abs(B.x) < C.stumpHalfW + C.ballR && B.z < C.stumpH) return finish(S, { runs: 0, out: true, how: 'BOWLED', ...(S.bat.leave ? { leaving: true } : {}), impact: { x: +B.x.toFixed(3), z: +B.z.toFixed(3), vx: +B.vx.toFixed(2), vy: +B.vy.toFixed(2), vz: +B.vz.toFixed(2) } });
      }
      if (S.phase === 'flight' && checkStumping(S)) return finish(S, { runs: 0, out: true, how: 'STUMPED' });
      if (S.phase === 'flight' && B.y > 13.5) return finish(S, { runs: 0, out: false, how: S.bat.swing ? 'beaten' : 'left', ...(S.bat.leave ? { leave: 'shouldered arms' } : {}) });
    } else if (S.phase === 'hit' && C.nets) { netsStep(S);
    } else if (S.phase === 'hit' && S.field && S.field.stub) { // v31: the ball after the gather (the stand-in for fielding's live ball)
      stepLive(S, dt); if (S.phase === 'done') return; stepRunners(S, dt); if (S.phase === 'done') return;
      if (S.tick - S.hit.tick > 30 * C.hz) return finish(S, { runs: S.run.completed, out: false, how: 'dead', runPlan: S.runPlan || null, strikeRotated: (S.run.completed % 2) === 1 });
    } else if (S.phase === 'hit') {
      if (S.field && S.field.state !== 'loose') { // v32 the live ball: held or thrown
        if (liveBall(S, dt)) { if (S.phase === 'done') return; stepRunners(S, dt); if (S.phase === 'done') return; // the run-out verdict and the dead ball (running)
          if (S.phase !== 'done' && S.tick - S.hit.tick > 20 * C.hz) return endFielded(S); return; } }
      stepBall(C, B, dt); S.flightMaxZ = Math.max(S.flightMaxZ || 0, B.z);
      if (!S.field && !S.poLate && B.vy > 0 && B.y < C.stumpsY && B.y > C.stumpsY - 1.5) { const r = lateStumps(S); if (r) return finish(S, r); } // v26.2: a ball coming back onto the stumps breaks them (or, slow / beginner let-off, runs just past)
      const tSince = (S.tick - S.hit.tick) * dt, K = FC(C), KB = C.body;
      if (S.bowler) { const Bw = S.bowler; if (Bw.wait > 0) Bw.wait -= dt; else if (Bw.role === 'stumps') bodyStep(C, Bw, Bw.tx, Bw.ty, 0, null, dt); }
      for (let i = 0; i < S.fielders.length; i++) {
        const F = S.fielders[i], px = F.x, py = F.y;
        const react = F.react ?? (isKeeper(i) || F.close ? C.keeperReact : C.fielderReact); if (F.wait > 0) F.wait -= dt;
        if (tSince >= react && !(F.stunUntil && S.tick < F.stunUntil)) {
          if (F.role === 'chase') {
            // v31 (FIELDING.md 2.3): run to the cut-off point, re-planned every replanS from the ball's own predicted path and his body;
            // never to the ball's position (the old late switch to "ball + velocity x 1.4 s" sent him along the ball's line)
            if (S.tick >= (F.nextPlan || 0)) { F.nextPlan = S.tick + Math.round(KB.replanS * C.hz); const path = ballPath(C, B), I = interceptFor(C, F, i, path, 0);
              if (I) { F.tx = I.x; F.ty = I.y; F.tInt = tSince + I.t; F.air = !!I.air; F.diveG = !I.air && !!I.dive; } else { const L = path[path.length - 1]; F.tx = L[1]; F.ty = L[2]; F.tInt = null; F.air = false; } }
            let tx = F.tx, ty = F.ty; const vb = Math.hypot(B.vx, B.vy);
            // the last metres on a ball coming to him: a step across onto its line, never along it
            if (!F.air && vb > 0.5 && Math.hypot(F.tx - F.x, F.ty - F.y) < KB.lineM) { const ux = B.vx / vb, uy = B.vy / vb, rx = F.x - B.x, ry = F.y - B.y, a = rx * ux + ry * uy;
              if (a > 0) { tx = B.x + ux * a; ty = B.y + uy * a; } }
            bodyStep(C, F, tx, ty, !F.air && S.run && S.run.going ? KB.attackV : 0, null, dt);
          } else if (F.role === 'adjust') bodyStep(C, F, F.tx, F.ty, 0, KB.walk, dt);
          else if (F.role === 'backup' || F.role === 'stumps' || F.role === 'backer') bodyStep(C, F, F.tx, F.ty, 0, null, dt);
        }
        F.vx = (F.x - px) / dt; F.vy = (F.y - py) / dt; F.spd = Math.hypot(F.vx, F.vy); if (F.spd > K.runSpeed) F.runTick = S.tick;
        // aerial catch (any fielder: the ball can come straight to a holder)
        const cc = S.field ? null : catchCheck(S, F, i, tSince); // v32: no catch off a throw
        if (cc) {
          F.tried = true; if (!cc.dropped && reprieve(S, 4)) { cc.dropped = true; cc.reprieve = true; } S.catches = (S.catches || []).concat([cc]);
          if (!cc.dropped) return finish(S, { runs: 0, out: true, how: 'CAUGHT (' + F.n + ')', catchType: cc.type, pDrop: cc.p });
          // dropped: ball spills off the hands (deterministic), dead-ish; re-plan the chase for the loose ball
          const a = hash01(S.seed, S.tick, 991) * Math.PI * 2, sp = Math.hypot(B.vx, B.vy, B.vz) * K.spill;
          B.vx = B.vx * 0.15 + Math.cos(a) * sp; B.vy = B.vy * 0.15 + Math.sin(a) * sp; B.vz = 1.2 + hash01(S.seed, S.tick, 992); B.z = Math.max(B.z, 0.3);
          S.drop = cc; S.debug.drop = cc.type + ' (' + F.n + ', p=' + cc.p + ')'; assignField(S); break;
        }
        if (F.role !== 'chase' && F.role !== 'backup' && F.role !== 'adjust' && F.role !== 'stumps' && F.role !== 'set' && F.role !== 'backer') continue;
        const dd = Math.hypot(B.x - F.x, B.y - F.y);
        // ground stop: chaser/backup gather, or dive/slide stop just past the hands; holders only field what comes straight to them
        const groundR = F.role === 'chase' && F.diveG && Math.hypot(B.vx, B.vy) > 6 ? FC(C).groundDiveR : F.role === 'chase' || F.role === 'backup' ? (B.z < C.fieldZ * 0.55 && Math.hypot(B.vx, B.vy) > 10 ? C.reach * 1.15 : C.reach * 0.7) : C.reach * 0.6;
        // v29: to the keeper and the close catchers a nick that has not bounced is a catch chance (catchCheck, at its closest approach),
        // not a gather; a nick carrying at knee height was "fielded by keeper" 1.4 m before it reached his gloves
        const airChance = (isKeeper(i) || F.close) && S.debug.contact === 'EDGE' && !B.bounced && B.z >= K.minZ && !F.tried; // a nick only
        if (!airChance && B.z < C.fieldZ && dd < groundR && tSince >= react && !(F.stunUntil && S.tick < F.stunUntil)) {
          const GK = gatherKind(S, F, i, dd); S.gather = GK;
          if (!F.misfielded && !isKeeper(i)) { const M = misfieldP(S, F, i, dd, groundR, tSince, react), u = hash01(S.seed, S.tick, 1500 + i), pM = Math.min(C.fieldErr.mfMax, M.p * (C.gather.mf[GK.kind] ?? 1));
            if (u < pM) { // misfield: physics of the deflection depends on the type
              const E = C.fieldErr, w = hash01(S.seed, S.tick, 1520 + i), dev = (hash01(S.seed, S.tick, 1540 + i) - 0.5) * 2, sp = Math.hypot(B.vx, B.vy);
              const kind = M.vh > E.throughSpeed && w < E.throughShare ? (B.z < 0.12 ? 'through the legs' : 'through the hands') : w < E.throughShare + E.fumbleShare ? 'fumble' : 'bobble';
              if (/through/.test(kind)) { const k = E.throughKeep[0] + (E.throughKeep[1] - E.throughKeep[0]) * hash01(S.seed, S.tick, 1560 + i), a = Math.atan2(B.vy, B.vx) + dev * E.throughDevDeg * Math.PI / 180; B.vx = Math.cos(a) * sp * k; B.vy = Math.sin(a) * sp * k; B.vz = Math.min(1.2, Math.abs(B.vz) * 0.3); }
              else { const a = Math.atan2(B.vy, B.vx) + Math.PI + dev * 1.6, v0 = kind === 'fumble' ? E.fumbleV[0] + (E.fumbleV[1] - E.fumbleV[0]) * w : E.bobbleV; B.vx = Math.cos(a) * v0 + B.vx * 0.05; B.vy = Math.sin(a) * v0 + B.vy * 0.05; B.vz = kind === 'fumble' ? 1.4 : 0.8; B.z = Math.max(B.z, 0.25); }
              F.misfielded = true; F.stunUntil = S.tick + Math.round((/through/.test(kind) ? E.stunThroughS : kind === 'fumble' ? E.stunFumbleS : E.stunBobbleS) * C.hz);
              const rec = { fielder: i, kind, gather: GK.kind, tick: S.tick, p: +pM.toFixed(3), u: +u.toFixed(3), v: +sp.toFixed(1), x: +B.x.toFixed(2), y: +B.y.toFixed(2) };
              S.misfields = (S.misfields || []).concat([rec]); S.debug.misfield = kind + ' (' + F.n + ')';
              const keep = F.role; assignField(S); if (!/through/.test(kind)) { for (const G of S.fielders) if (G.role === 'chase' && G !== F) { G.role = 'adjust'; G.chase = false; G.tx = G.x; G.ty = G.y; } F.role = 'chase'; F.chase = true; F.tx = B.x; F.ty = B.y; F.tInt = null; F.air = false; F.nextPlan = 0; }
              break; } }
          resolveFielded(S, F, tSince); stepRunners(S, dt); return; // v31: the ball stays live
        }
      }
      stepRunners(S, dt);
      if (S.phase === 'done') return;
      if (Math.hypot(B.x, B.y) > C.boundaryR && S.overthrown) { const R = S.run, crossed = R.going && R.intent > R.completed && [R.s, R.n].every(r => r.goal !== r.end && (r.goal === 1 ? r.p > R.L / 2 : r.p < R.L / 2)), runs = R.completed + (crossed ? 1 : 0) + 4; // Law 19.8
        return finish(S, { runs, out: false, how: 'OVERTHROW: 4 more (' + (S.gatherer || 'the field') + ')', overthrow: { boundary: true, extra: 4, stopped: false }, runPlan: runPlanOut(S), strikeRotated: (runs % 2) === 1 }); }
      if (Math.hypot(B.x, B.y) > C.boundaryR) { const runs = B.bounced ? 4 : 6; return finish(S, { runs, out: false, how: B.bounced ? 'FOUR' : 'SIX', strikeRotated: false }); }
      if (S.tick - S.hit.tick > 20 * C.hz && S.field) return endFielded(S);
      if (S.tick - S.hit.tick > 20 * C.hz) return finish(S, { runs: S.run.completed, out: false, how: 'dead', strikeRotated: (S.run.completed % 2) === 1 });
    }
  }

  // run a whole ball with an event list [{tick, ...ev}] — used by tests & server verification
  function run(C, seed, bowlerId, events) {
    const S = create(C, seed, bowlerId); const evs = [...events].sort((a, b) => a.tick - b.tick); let k = 0;
    while (S.phase !== 'done' && S.tick < 30 * C.hz) { while (k < evs.length && evs[k].tick <= S.tick) input(S, evs[k++]); step(S); }
    return S;
  }
  // tick at which ball crosses a contact plane with no batting (for tests/ghost hints)
  function crossTick(C, seed, bowlerId, foot, hx, sw) { // v22: optional planned swing {ax, ay, gram} -> that shot's contact plane (pull/hook in front)
    const S = create(C, seed, bowlerId); S.b2 = null; /* the flight alone: no batter (v32's Coach swings by itself) */ S.bat.foot = foot; S.bat.hx = hx !== undefined ? hx : foot === 'front' ? 1 : -1; const planeY = C.stumpsY - planeDist(C, S.bat.hx, sw);
    while (S.tick < 10 * C.hz) { const py = S.ball.y; step(S); if (py < planeY && S.ball.y >= planeY) return { tick: S.tick, ball: { ...S.ball } }; if (S.phase === 'done') break; }
    return null;
  }
  function predict(C, seed, bowlerId, foot, hx, sw) { // v22: optional planned swing {ax, ay, gram} -> that shot's contact plane (pull/hook in front)
    const S = create(C, seed, bowlerId); S.b2 = null; /* the flight alone: no batter (v32's Coach swings by itself) */ S.bat.foot = foot; S.bat.hx = hx !== undefined ? hx : foot === 'front' ? 1 : -1; const planeY = C.stumpsY - planeDist(C, S.bat.hx, sw);
    const path = []; let cross = null;
    while (S.tick < 10 * C.hz && S.phase !== 'done') { const py = S.ball.y; step(S); if (S.phase === 'flight' && S.tick % 6 === 0) path.push(S.ball.x, S.ball.y, S.ball.z);
      if (!cross && py < planeY && S.ball.y >= planeY) cross = { tick: S.tick, x: S.ball.x, y: S.ball.y, z: S.ball.z }; if (cross && S.ball.y > C.stumpsY + 0.5) break; }
    return { path, bounce: S.bounce || null, cross };
  }
    // venue: returns a derived config with pitch/outfield/weather multipliers applied (deterministic per venue id)
  function applyVenue(C, id) { const V = (C.venues || {})[id]; if (!V) return C; const D = JSON.parse(JSON.stringify(C)); D.venue = id;
    for (const k in D.bowlers) { const b = D.bowlers[k]; b.bounceE *= V.bounce; b.bounceFric *= V.grip; if (b.kind === 'pace') { b.swingAccel *= V.swing; b.seamDev *= V.seam; } else { for (const v in b.vars) b.vars[v].turn *= V.turn; } }
    D.rollDecel *= V.outfield; if (V.boundaryR) D.boundaryR = V.boundaryR;
    // thin air (Dharamsala: less drag after the hit, so the big hits carry; the delivery's thin air is the ground's lower swing) and a wind
    // (Wellington); unset on every other ground
    if (V.air) D.airDrag *= V.air; if (V.wind) D.wind = { x: V.wind.x, y: V.wind.y };
    if (V.nets) { D.nets = V.nets; D.fielders = []; } return D; }
  const idealCommit = S => (S.b2 && S.b2.read && S.b2.stroke ? b2Ideal(S, S.b2.stroke) : null); // the bots: the tick a swing should start (BATTING.md)
  const API = { gatherJob, gatherStep, readDelay, seedRead, batState, isB2, b2Stroke, bandOf, idealCommit, swingTime, swingStart, hipsOf, footFit, needHips, VERT_G, HORIZ_G, inCircle, fieldLayout, fieldCheck, fieldPresetFor, fieldFormat, legHoriz, netsProject, assistOf, collide, impactFaceAz, contactGeom, batPlane, runnerAt, stepRunners, newRun, grammar, batKit, defendContact, ballPath, assignField, applyVenue, planeDist, faceDir, predict, rng, makeDelivery, create, input, step, run, crossTick, swingDur, checkLBW, checkStumping, projectToStumps, resolveFielded, bodyTime, bodyReach, runnerProject, groundCheck, runnersSettled, runRead, backUpAt, wicketDown, groundMargin: groundMarginOf, throwOf };
  if (typeof module !== 'undefined') module.exports = API; else root.ScoutSim = API;
})(this);
