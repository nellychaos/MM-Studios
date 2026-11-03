// Scout Smash point sim. Deterministic fixed timestep, pure JS, no DOM. Same setup + seed + inputs => same point.
// One sim = one point (faults and lets are handled inside). The match score lives in scoring.js.
(function (root) {
  const isNode = typeof module !== 'undefined';
  const Ph = isNode ? require('./physics.js') : root.SmashPhysics;
  const Rk = isNode ? require('./racquet.js') : root.SmashRacquet;
  const { DEG, clamp } = Ph;
  const lerp = (a, b, t) => a + (b - a) * t;
  // an opponent's comfort on a court (config.js opponents comfort, by court id); a court with a base (Monte Carlo: clay) takes the base's when it has none of its own
  const comfortOn = (C, st, k) => { const cm = st.comfort || {}, sf = C.surfaces[k]; return cm[k] ?? (sf && sf.base ? cm[sf.base] : 0) ?? 0; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const pick = (r, mix) => { let tot = 0; for (const k in mix) tot += mix[k]; let x = r() * tot; for (const k in mix) { x -= mix[k]; if (x < 0) return k; } return Object.keys(mix)[0]; };
  const other = w => (w === 'H' ? 'O' : 'H');
  // presentation events for sound and effects (output only: nothing in the sim reads them back)
  function fx(S, e) { S.fx.push({ ...e, tick: S.tick, id: S.fxN = (S.fxN || 0) + 1 }); if (S.fx.length > 64) S.fx.shift(); }
  function ballFx(S, e) {
    if (e.type === 'bounce') fx(S, { t: 'bounce', x: e.x, y: e.y, v: e.vin, grip: e.grip });
    else if (e.type === 'net' || e.type === 'cord') fx(S, { t: e.type, x: e.x, z: e.z, v: e.v || 0 });
    else if (e.type === 'fence') fx(S, { t: 'fence', x: e.x, y: e.y, v: e.v });
  }
  function stepLoose(S, dt) { // the ball carries on by itself (after a point, a fault or a let)
    if (!S.ball) return; const ev = Ph.stepBall(S.C, S.ball, dt, S.sf);
    if (ev) { if (ev.also) ballFx(S, ev.also); ballFx(S, ev); }
  }

  // ---- racquet: the physical kit from the spec sheet and string setup (racquet.js) ----
  function racquetKit(C, id, strings, tension) { return Rk.kitFrom(C, id, strings, tension); }
  // equipment upgrades (core/mm-studios-rewards.js, REWARDS.md): small, capped steps on the player's own racquet. mods = { power, control,
  // sweet } as fractions (0.01 a step, 0.05 at most): head speed, less scatter, a cleaner contact. No mods = the kit exactly as before
  function upgradeKit(kit, mods) {
    if (!mods) return kit; const k = v => Math.max(0, Math.min(0.05, +v || 0)), p = k(mods.power), c = k(mods.control), w = k(mods.sweet);
    if (p) kit.vSwing *= 1 + p; if (c) kit.scatter /= 1 + c; if (w) kit.sweetMul = 1 + w;
    return kit;
  }

  function moveDist(speed, accel, t) { const ta = speed / accel; return t <= ta ? 0.5 * accel * t * t : speed * t - 0.5 * speed * ta; }

  // ---- create ----
  function create(C, setup) {
    const sf = C.surfaces[setup.surface] || C.surfaces[C.defaultSurface];
    const oppId = setup.opp || C.defaultOpponent, style = C.opponents[oppId];
    const tier = C.tiers[style.tier] || C.tiers.beginner;
    const guides = C.guides[setup.guides || tier.guides] || C.guides.beginner;
    const S = {
      C, setup, seed: setup.seed >>> 0, r: rng(setup.seed), tick: 0, sf, style, oppId, guides,
      kit: upgradeKit(racquetKit(C, setup.racquet || C.defaultRacquet, setup.strings, setup.tension), setup.mods), oppKit: racquetKit(C, style.racquet || C.defaultRacquet, style.strings, style.tension),
      phase: 'ready', server: setup.server || 'H', side: setup.side || 'deuce', serveNo: setup.serveNo || 1,
      ball: null, lastHitter: null, lastHitTick: 0, bounces: 0, serving: false, cord: false, netHit: false, touched: false,
      shots: 0, result: null, deadUntil: 0, pauseUntil: 0, fb: null, lastShot: null, log: [], practice: !!style.machine, fx: []
    };
    const mk = (who, f, hand, speed, accel, react) => ({ who, f, hand, x: 0, y: f * -(C.court.L + 0.8), vx: 0, vy: 0, speed: speed * sf.move, accel, react,
      plan: null, swing: null, anim: null, keys: { w: 0, a: 0, s: 0, d: 0 }, atNet: false, passed: false, home: null,
      fwd: 'neutral', shuffle: 0, keyT: { a: 0, d: 0 }, posHeld: false, reactBall: react, diveUntil: -1, downUntil: -1 });
    S.pl = { H: mk('H', 1, C.player.handed, C.player.speed, C.player.accel, C.player.assistReact),
             O: style.machine ? mk('O', -1, 1, 0, 1, 0) : mk('O', -1, style.hand, style.speed, 16, style.react) };
    S.drill = S.practice && setup.drill ? C.drills[setup.drill] || null : null;
    if (S.drill && S.drill.start) { S.pl.H.x = S.drill.start[0]; S.pl.H.y = S.drill.start[1]; S.pl.H.atNet = !!S.drill.atNet; }
    if (S.drill && S.drill.serve) { S.server = 'H'; setupServe(S); } else if (S.practice) startFeed(S, 0.7); else setupServe(S);
    return S;
  }

  function setupServe(S) {
    const C = S.C, L = C.court.L, sv = S.pl[S.server], rc = S.pl[other(S.server)];
    const right = s => (S.side === 'deuce' ? 1 : -1) * s.f; // x sign of this player's deuce/ad half
    sv.x = right(sv) * 0.7; sv.y = sv.f * -(L + 0.15); rc.x = right(rc) * 2.6; rc.y = rc.f * -(L + 0.9);
    for (const p of [sv, rc]) { p.vx = p.vy = 0; p.plan = null; p.swing = null; p.atNet = false; p.passed = false; newBall(p); p.posHeld = false; p.serveFoot = null; }
    S.phase = 'ready'; S.ball = handBall(S, sv); S.lastHitter = null; S.bounces = 0; S.serving = false; S.cord = false; S.netHit = false; S.touched = false;
    if (S.server === 'O') S.aiTossTick = S.tick + Math.round((0.9 + 0.4 * S.r()) * C.hz);
  }
  // where the AI returner stands against Scout's serve: his usual spot, moved by as much as the middle of the serve's angle moves when Scout
  // walks along the baseline (the angle from the server to the T and to the wide corner of the box, at the returner's depth). Moving off
  // line opened an angle the returner did not cover (a hard wide serve from 3 m wide aced Bjorn Boing 3 times in 4)
  function returnSpot(S, rc) {
    const K = S.C.court, sv = S.pl[S.server], side = (S.side === 'deuce' ? 1 : -1) * rc.f, yb = -rc.f * K.svc, sy = sv.f * -(K.L + 0.15);
    const mid = sx => { const at = px => sx + (px - sx) * (rc.y - sy) / (yb - sy); return (at(0) + at(side * K.W)) / 2; };
    return side * 2.6 + mid(sv.x) - mid((S.side === 'deuce' ? 1 : -1) * sv.f * 0.7);
  }
  function handBall(S, P) { return { x: P.x + P.f * P.hand * 0.3, y: P.y + P.f * 0.25, z: 1.0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }; }

  // ---- practice: ball machine feeds ----
  function startFeed(S, delayS) { S.phase = 'feedwait'; S.feedTick = S.tick + Math.round(delayS * S.C.hz); S.ball = null; }
  function feed(S) {
    const C = S.C, M = C.machine, feeds = (S.drill && S.drill.feeds) || M.feeds, key = pick(S.r, Object.fromEntries(Object.entries(feeds).map(([k, v]) => [k, v.p]))), F = feeds[key];
    const P0 = { x: M.from[0], y: M.from[1], z: M.from[2] }, tx = lerp(F.x[0], F.x[1], S.r()), ty = -lerp(F.depth[0], F.depth[1], S.r()), sp = lerp(F.speed[0], F.speed[1], S.r());
    const a = F.elev != null ? Ph.aimShot(C, P0, { x: tx, y: ty }, sp, F.top, 0, { elev: F.elev }) : Ph.aimShot(C, P0, { x: tx, y: ty }, sp, F.top, 0);
    S.ball = Ph.launch(C, P0, a.az, a.elev, a.speed, F.top, 0); S.feedKind = key;
    S.phase = 'play'; S.lastHitter = 'O'; S.lastHitTick = S.tick; S.bounces = 0; S.serving = false; S.cord = S.netHit = false;
    for (const p of Object.values(S.pl)) { p.plan = null; p.passed = false; newBall(p); }
    S.log.push({ tick: S.tick, type: 'feed', kind: key });
  }

  // ---- inputs (stamped with S.tick by the caller) ----
  // { type:'keys', w,a,s,d } | { type:'dive', dir } | { type:'toss' }
  // { type:'swing', ax:-1..1, power:0..1, spin:0..1, kind:'drive'|'flat'|'slice'|'lob'|'drop' (serve: 'flat'|'slice'|'kick') }
  // WASD means POSITION while the ball goes away and FOOTWORK while it comes to Scout (the assist does the running).
  function footworkPhase(S, P) { return S.phase === 'play' && S.lastHitter && S.lastHitter !== P.who && !P.passed; }
  function newBall(P) { P.fwd = 'neutral'; P.shuffle = 0; P.stanceDir = 0; P.reactBall = P.react; }
  // before the commit window, footwork can still change where Scout meets the ball; after it, the feet are set
  function earlyFoot(S, P) { return !P.plan || P.plan.tick - S.tick > S.C.foot.commitS * S.C.hz; }
  function setFwd(S, P, pref) { if (P.fwd === pref) return; P.fwd = pref; if (P.plan && earlyFoot(S, P)) P.plan = computePlan(S, P) || P.plan; }
  function input(S, ev) {
    const H = S.pl.H, C = S.C, F = C.foot;
    if (ev.type === 'keys') {
      const prev = H.keys, k = { w: +!!ev.w, a: +!!ev.a, s: +!!ev.s, d: +!!ev.d }; H.keys = k;
      if (S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss')) { // serving: before the toss A/D walk the baseline; W / S pick flat / kick; A/D during the toss = slice
        const pickK = k.w && !prev.w ? 'flat' : k.s && !prev.s ? 'kick' : S.phase === 'toss' && ((k.a && !prev.a) || (k.d && !prev.d)) ? 'slice' : null;
        if (pickK) H.serveFoot = pickK;
        return;
      }
      if (footworkPhase(S, H)) { // feet stay where you put them until the next ball
        if (k.w && !prev.w) setFwd(S, H, 'in'); if (k.s && !prev.s) setFwd(S, H, 'back');
        for (const key of ['a', 'd']) if (k[key] && !prev[key]) { H.stanceDir = (key === 'd' ? 1 : -1) * H.f; H.keyT[key] = S.tick; } // a tap sets the stance; it does not move Scout
      } else if (k.w || k.a || k.s || k.d) H.posHeld = true;
      return;
    }
    if (ev.type === 'dive') { tryDive(S, H, ev.dir); return; }
    if (ev.type === 'toss') { if (S.phase === 'ready' && S.server === 'H') toss(S, H); return; }
    if (ev.type === 'swing') {
      if (H.swing) return; // one swing at a time
      const power = clamp(ev.power ?? 0.7, 0, 1), spin = ev.spin == null ? null : clamp(ev.spin, 0, 1);
      if (S.phase === 'ready' && S.server === 'H') { toss(S, H); return; }
      if (S.phase === 'toss' && S.server === 'H') { H.swing = { tick: S.tick, dur: C.serve.swingDur * S.kit.pickup, ax: clamp(ev.ax || 0, -1, 1), power, kind: H.serveFoot || ev.kind || 'flat', foot: H.serveFoot, serve: true }; return; }
      if (S.phase === 'play' || S.phase === 'dead' || S.phase === 'feedwait') H.swing = { tick: S.tick, dur: swingDur(S, H, power), ax: clamp(ev.ax || 0, -1, 1), power, spin, kind: ev.kind || 'drive' };
    }
  }
  // dive / lunge: only when the assist says the ball is out of reach. More speed and reach, a weak block, then Scout is on the floor.
  function tryDive(S, P, dir) {
    const D = S.C.foot.dive, hz = S.C.hz;
    if (!footworkPhase(S, P) || !P.plan || P.plan.ok || S.tick < P.downUntil || S.tick <= P.diveUntil) return;
    P.diveUntil = S.tick + Math.round(D.dur * hz); P.downUntil = P.diveUntil + Math.round(D.down * hz); P.diveDir = dir;
    if (P.who === 'H') S.fb = { tick: S.tick, text: 'DIVE', sub: 'full stretch' };
    S.log.push({ tick: S.tick, type: 'dive', who: P.who }); fx(S, { t: 'dive', who: P.who, dir });
  }
  // the opponent just hit: were you balanced (split step) or still moving?
  function splitStep(S, P) {
    const F = S.C.foot, v = Math.hypot(P.vx, P.vy);
    newBall(P);
    if (P.who === 'H') { const moving = (P.keys.w || P.keys.a || P.keys.s || P.keys.d) && v > F.splitV; if (moving) { P.reactBall = P.react + F.wrongFoot * S.guides.wrongFoot; S.fb = { tick: S.tick, text: 'WRONG-FOOTED', sub: 'still moving when they hit' }; } }
    else if (v > F.aiWrongFootV) P.reactBall = P.react + F.aiWrongFoot;
  }
  function swingDur(S, P, power) {
    const C = S.C, kit = P.who === 'H' ? S.kit : S.oppKit, pl = P.plan;
    let d = C.hit.swingDur * kit.pickup * (0.85 + 0.3 * power);
    if (pl && pl.volley) d *= C.hit.volleyDur; else if (pl && pl.cz >= C.hit.smashZ) d *= C.hit.smashDur;
    return d;
  }

  function toss(S, P) {
    const C = S.C, s = C.serve;
    const tf = P.serveFoot ? s.foot[P.serveFoot].toss : [0, 0];
    S.ball = { x: P.x + P.f * P.hand * (0.22 + tf[0]), y: P.y + P.f * (0.35 + tf[1]), z: s.tossZ0, vx: 0, vy: 0, vz: Math.sqrt(2 * C.g * (s.tossPeak - s.tossZ0)), wx: 0, wy: 0, wz: 0 };
    S.phase = 'toss'; S.tossTick = S.tick; fx(S, { t: 'toss', who: P.who });
    if (P.who === 'O') { // AI: choose the serve now and time the swing (with its own timing noise)
      const st = S.style, first = S.serveNo === 1, r = S.r;
      const t = s.tossPeak - s.contactZ, tx = S.tick + Math.round((S.ball.vz / C.g + Math.sqrt(2 * t / C.g)) * C.hz);
      const dur = s.swingDur * S.oppKit.pickup, err = gauss(r) * st.timingSd * 0.4 / 1000;
      const zone = pick(r, { wide: 0.4, body: 0.2, T: 0.4 }), kind = first ? (r() < 0.25 ? 'slice' : 'flat') : 'kick';
      P.swing = { tick: tx - Math.round(dur * C.hz) + Math.round(err * C.hz), dur, kind, serve: true, ai: { zone, speed: first ? st.serve1 : st.serve2 } };
    }
  }

  // ---- geometry helpers ----
  function inServiceBox(S, x, y, recv) {
    const K = S.C.court, t = S.C.ball.r + K.lineTol, R = S.pl[recv], sgn = (S.side === 'deuce' ? 1 : -1) * R.f;
    const yy = y * R.f, xx = x * sgn; // receiver frame: box is yy in [-svc, 0], xx in [0, W]
    return yy <= t && yy >= -K.svc - t && xx >= -t && xx <= K.W + t;
  }
  function courtCall(S, x, y, recv) {
    const K = S.C.court, t = S.C.ball.r + K.lineTol, R = S.pl[recv];
    if (y * R.f > 0) return 'net';
    const long = Math.abs(y) > K.L + t, wide = Math.abs(x) > K.W + t;
    return long && wide ? 'out' : long ? 'long' : wide ? 'wide' : 'in';
  }

  // ---- plan: where to meet the incoming ball (shared by Scout's movement assist and the AI) ----
  function computePlan(S, P) {
    const C = S.C, A = C.ai, H = C.hit, f = P.f, fl = Ph.flight(C, S.ball, S.sf, { maxBounces: 2, maxT: 4 });
    const pref = P.who === 'H' ? P.fwd : 'neutral';
    // W (in) asks for the ball early: on the full wherever he stands when he can get there (it was only inside 8.5 m, so holding W from
    // mid-court planned a bounce behind him and the assist ran him back: Nelson, "it stops and runs back towards the bounce")
    const nearNet = Math.abs(P.y) < A.volleyZoneY || P.atNet, canVolley = !S.serving && (nearNet || pref === 'in');
    const cands = [];
    for (const p of fl.pts) {
      const [t, x, y, z, vx, vy, vz, b] = p;
      if (y * f > -0.3 || vy * f > 0) continue; // must be on my side and coming to me
      const v = Math.hypot(vx, vy, vz);
      if (b === 0 && canVolley && z >= 0.35 && z <= 2.4) cands.push({ t, x, y, z, vz, v, volley: true });
      if (b === 1 && z >= A.zLo && z <= 2.6) cands.push({ t, x, y, z, vz, v, volley: false });
    }
    if (!cands.length) return null;
    const place = c => {
      const dxNow = (c.x - P.x) * f * P.hand, fore = dxNow >= -0.2;
      const px = fore ? c.x - H.d0Fore * f * P.hand : c.x + H.d0Back * f * P.hand, py = c.y - f * H.ahead;
      const dist = Math.hypot(px - P.x, py - P.y), can = moveDist(P.speed, P.accel, c.t) + A.slack;
      return { ...c, fore, px, py: clamp(py * f, -(C.court.L + 6), -0.25) * f, dist, can, ok: dist <= can };
    };
    let choice = null;
    const vol = cands.filter(c => c.volley).map(place);
    if (vol.length) choice = vol.find(c => c.ok) || null;
    if (!choice) {
      const gs = cands.filter(c => !c.volley);
      // ideal: first point after the apex at comfortable height, or the point where it goes far behind the baseline
      // W: take it on the rise; S: let it fall and go deeper
      let iIdeal = -1;
      if (pref === 'in' && Math.abs(P.y) < 8) iIdeal = gs.findIndex(c => c.z >= A.zLo); // in, already near the net: a half-volley, just after the bounce (not back to the top of it)
      else if (pref === 'in') { const apex = gs.reduce((m, c) => Math.max(m, c.z), 0); iIdeal = gs.findIndex(c => c.vz > 0 && c.z >= Math.max(0.7, Math.min(1.0, 0.85 * apex))); } // near the top of the bounce, or waist height on a high kicker
      if (iIdeal < 0) {
        iIdeal = gs.findIndex(c => c.vz < 0 && c.z <= (pref === 'back' ? 0.8 : A.idealZ));
        const deep = gs.findIndex(c => c.y * f < -(C.court.L + (S.sf.deep ?? 3.5) + (pref === 'back' ? (S.sf.backExtra ?? 1.5) : 0))); // clay courts have room (and time) to let it drop; on grass you stay close
        if (iIdeal < 0 || (deep >= 0 && deep < iIdeal)) iIdeal = deep >= 0 ? deep : gs.length - 1;
      }
      const order = []; for (let i = Math.max(0, iIdeal); i < gs.length; i += 3) order.push(i); for (let i = iIdeal - 3; i >= 0; i -= 3) order.push(i);
      for (const i of order) { const c = place(gs[i]); if (c.z < A.zLo || c.z > 2.4) continue; if (c.ok) { choice = c; break; } }
      if (!choice) { let best = null; for (const c of gs.map(place).concat(vol)) if (!best || c.dist - c.can < best.dist - best.can) best = c; choice = best; } // nothing reachable: the least-bad option, volleys included
    }
    if (!choice) return null;
    const b1 = fl.events.find(e => e.type === 'bounce' && e.y * f < 0); // where it bounces on my side (how short the ball is)
    return { ...choice, tick: S.tick + Math.round(choice.t * C.hz), cz: choice.z, cx: choice.x, cy: choice.y, by: b1 ? b1.y : null };
  }

  // ---- AI shot choice (made when the AI plans its intercept) ----
  function aiIntent(S, O, plan) {
    const C = S.C, st = S.style, r = S.r, H = S.pl.H, K = C.court, f = O.f;
    const stretch = plan.ok ? clamp(plan.dist / Math.max(0.5, plan.can) - 0.55, 0, 0.45) / 0.45 * 0.6 : 1;
    const vin = plan.v; // pace at the contact point: a skidding grass ball rushes you, a clay ball sits up
    const diff = clamp(stretch + Math.max(0, vin - 13) / 16 * clamp(st.timingSd / 14, 0.5, 1.6) + (plan.cz < 0.45 ? 0.25 : plan.cz > 1.8 ? 0.15 : 0) + Math.max(0, 1.15 - plan.t) * 1.0 + comfortOn(S.C, st, S.setup.surface), 0, 1.3); // better players absorb pace; time pressure rushes them on fast courts; every legend has a favourite surface
    const humanNet = Math.abs(H.y) < 6.5, open = -Math.sign(H.x || 1), aimW = K.W - C.ai.aimMargin;
    const width = aimW * (0.45 + 0.4 * st.aggr * (1 - Math.min(1, diff)));
    let kind = 'drive', tx = 0, ty = f * (K.L - st.depth), pace = st.pace * (1 - 0.3 * Math.min(1, diff)), top = st.top, approach = false, shot = 'situational', elev = null;
    if (plan.cz >= C.hit.smashZ && plan.volley !== false) { kind = 'smash'; tx = open * width; ty = f * (K.L - 2.5); }
    else if (humanNet && r() < st.lob * 1.6) { kind = 'lob'; tx = (r() - 0.5) * 2; ty = f * (K.L - 1.6); }
    else if (humanNet) { kind = 'drive'; tx = (r() < 0.55 ? open : -open) * aimW; pace *= 1.05; ty = f * (K.L - 3.5); }
    else if (H.y * H.f < -(K.L + 1.5) && Math.abs(plan.cy) < C.ai.dropMaxY && r() < st.drop * 4 && diff < 0.5) { kind = 'drop'; tx = (r() - 0.5) * 3; ty = f * C.hit.dropDepth; }
    else if (diff > 0.95) { kind = r() < 0.5 ? 'lob' : 'slice'; tx = (r() - 0.5) * 2; ty = f * (K.L - 2.2); pace *= 0.8; }
    else {
      // neutral ball: the opponent's own shot mix (Phase B) gives Scout different problems to read
      const zone = pick(r, { cross: 0.5, line: 0.2 + 0.2 * st.aggr, away: 0.3 });
      const sx = Math.sign(O.x || 1), short = Math.abs(plan.cy) < 7.5 && diff < 0.5;
      tx = (zone === 'cross' ? -sx : zone === 'line' ? sx : open) * width;
      shot = pick(r, st.mix || { rally: 1 });
      if (!plan.fore && r() < st.sliceBH) shot = 'slice';
      if (short) shot = r() < 0.55 ? 'flat' : 'angle';
      switch (shot) {
        case 'heavy': top = Math.max(st.top * 1.4, 3000); pace *= 0.88; ty = f * (K.L - st.depth * 0.8); break;
        case 'flat': kind = 'flat'; pace *= 1.12; ty = f * (K.L - st.depth - 0.3); break;
        case 'slice': kind = 'slice'; top = -2000; pace *= 0.85; ty = f * (K.L - st.depth - 0.4); break;
        case 'angle': top = Math.max(st.top * 1.5, 2600); pace *= 0.78; ty = f * (K.L - 5.0); tx = -sx * (K.W - 1.0); break;
        case 'deep': kind = 'lob'; elev = 0.36; top = 2400; ty = f * (K.L - 1.3); tx *= 0.5; break;
      }
      if (short) { pace *= 1.08; if (shot === 'flat') tx = open * aimW * (0.7 + 0.3 * st.aggr); if (r() < st.netRush) approach = true; }
    }
    // patience: a moonball exchange with both players camped well back (the fuzz found a 222-shot lob rally on clay that never ended,
    // tools/regress/fuzz.mjs smash:chomp:clay:3226443707): after a few high balls in a row a real player steps in, drives the next one
    // and follows it to the net, where a volley, a smash or a pass ends the point. Measured on the court's own terms, not in m/s (clay
    // balls are slow and its players stand 2.5 m back in every rally): an incoming ball that climbs over ai.moonZ (a lob or a moonball;
    // a heavy topspin drive stays under it), both players over 1 m behind this court's own stance (standBack). S.moonRun counts such
    // balls in a row; from ai.moonRun of them the chance starts at 25 percent and grows 15 a ball (at most 85)
    { const B = S.ball, apex = B.z + Math.max(0, B.vz) ** 2 / (2 * C.g), back = K.L + (S.sf.standBack ?? C.ai.recoverBehind) + 1;
      S.moonRun = apex > C.ai.moonZ && Math.abs(O.y) > back && Math.abs(H.y) > back ? (S.moonRun || 0) + 1 : 0;
      // and any rally far past a normal one (ai.grindShots, three times a clay point's average) gets forced the same way: from it the
      // chance starts at 15 percent and grows 5 a shot (the fuzz's 300-shot slice and flat rally on carpet)
      const grind = C.ai.grindShots && S.shots >= C.ai.grindShots && r() < Math.min(0.8, 0.15 + 0.05 * (S.shots - C.ai.grindShots));
      if (!plan.volley && kind !== 'smash' && (grind || (C.ai.moonRun && S.moonRun >= C.ai.moonRun && r() < Math.min(0.85, 0.25 + 0.15 * (S.moonRun - C.ai.moonRun))))) {
        kind = 'flat'; shot = 'attack'; pace = st.pace * 1.1; top = st.top; tx = open * width; ty = f * (K.L - 2.5); elev = null; approach = true; } }
    if (plan.volley && kind !== 'smash') { kind = 'volley'; tx = open * width; ty = f * (K.L - 2.4); pace = 0.6 * st.pace; top = -600; }
    const err = gauss(r) * st.timingSd * (1 + 1.5 * diff) / 1000;
    return { kind, tx, ty, pace, top, approach, diff, err, shot, elev };
  }

  // contact plane (y) for P: the AI and Scout's movement assist commit to the planned contact point
  function contactPlane(S, P) {
    const y = P.plan && !P.passed ? P.plan.cy : P.y + P.f * S.C.hit.ahead;
    return P.f * Math.min(-0.05, y * P.f);
  }

  // tick at which the live ball crosses P's contact plane from where P stands now (players track the ball and re-time)
  function crossTick(S, P) {
    const C = S.C, B = { ...S.ball }, dt = 1 / C.hz, ycp = contactPlane(S, P);
    let bounced = S.bounces;
    for (let n = 1; n < 3 * C.hz; n++) {
      const py = B.y, ev = Ph.stepBall(C, B, dt, S.sf);
      if (ev && ev.type === 'bounce' && ++bounced > 1) return null;
      if ((py - ycp) * P.f > 0 && (B.y - ycp) * P.f <= 0 && !(S.serving && bounced === 0)) return S.tick + n;
    }
    return null;
  }

  function aiThink(S) {
    const C = S.C, O = S.pl.O, H = S.pl.H;
    if (S.practice) return;
    if (S.phase === 'play' && O.plan && O.swing && O.swing.ai && S.tick < O.swing.tick && S.tick % 4 === 0) {
      const ct = crossTick(S, O); if (ct) O.swing.tick = ct - Math.round(O.swing.dur * C.hz) + Math.round(O.swing.ai.err * C.hz);
    }
    if (S.phase === 'ready' && S.server === 'O' && S.tick >= S.aiTossTick) { toss(S, O); return; }
    if (S.phase === 'play' && S.lastHitter === 'H' && !O.plan && !O.passed && S.tick >= S.lastHitTick + Math.round(O.reactBall * C.hz)) {
      const plan = computePlan(S, O); if (!plan) { O.passed = true; return; }
      O.plan = plan; const intent = aiIntent(S, O, plan);
      const dur = swingDur(S, O, 0.7);
      O.swing = { tick: plan.tick - Math.round(dur * C.hz) + Math.round(intent.err * C.hz), dur, ai: intent, kind: intent.kind };
    }
  }
  // read the incoming ball the way a good player does: the coach shows it, the reading bot plays it
  function readBall(S, P) {
    const pl = P.plan; if (!pl) return null;
    const K = S.C.court, short = pl.by != null ? Math.abs(pl.by) < K.svc + 0.8 : Math.abs(pl.cy) < 9.5, wide = Math.abs(pl.cx) > 3.2;
    if (pl.volley) return { key: 'volley', label: 'VOLLEY', how: 'punch it: a short drag, no whip', fwd: null, kind: 'drive', spin: 0.2, power: 0.55 };
    if (pl.cz > (S.sf.highRead ?? 1.45)) return { key: 'high', label: 'HIGH BALL', how: 'press S to drop back and let it fall, then whip up', fwd: 'back', kind: 'drive', spin: 0.7, power: 0.65 };
    if (pl.cz < 0.6) return { key: 'low', label: 'LOW BALL', how: 'lift it: whip up hard, or hook a slice. Not flat', fwd: null, kind: 'drive', spin: 0.85, power: 0.55 };
    if (short) return { key: 'short', label: 'SHORT BALL', how: 'press W to step in and drive through it. Flatten it only if it sits up above the net', fwd: 'in', kind: 'drive', spin: 0.35, power: 0.8 };
    if (wide) return { key: 'wide', label: 'WIDE BALL', how: 'tap A/D away from the ball for an open stance, go cross-court', fwd: null, stance: 'open', aim: 'cross', kind: 'drive', spin: 0.6, power: 0.6 };
    return { key: 'rally', label: 'RALLY BALL', how: 'topspin, deep. Cross-court is the safe target', fwd: null, kind: 'drive', spin: 0.45, power: 0.65 };
  }
  // after Scout's shot: what the coach would have done differently (empty when the read was right)
  function coachReview(S, P, m, z, moving) {
    const rec = P.rec; if (!rec) return '';
    if (rec.fwd === 'back' && m.fwd !== 'back' && z > 1.55) return 'High ball taken high. Press S to drop back and let it fall.';
    if (rec.fwd === 'in' && m.fwd !== 'in') return 'Short ball. Press W to step in and take it early.';
    if (z < 0.6 && m.kind === 'flat') return 'Low ball hit flat. Whip up for topspin, or hook a slice.';
    if (rec.stance === 'open' && m.stance === 'closed') return 'Wide ball with a closed stance. Shuffle away from it and go cross-court.';
    if (moving > S.C.foot.movingV + 0.5) return 'Still running at contact. Dropping back (S) buys time to get set.';
    return S.guides.coach === 'full' ? 'Good read.' : '';
  }

  function humanThink(S) {
    const C = S.C, H = S.pl.H, F = C.foot;
    if (S.phase === 'play' && S.lastHitter === 'O' && !H.plan && !H.passed && S.tick >= S.lastHitTick + Math.round(H.reactBall * C.hz)) { if (H.keys.w !== H.keys.s) H.fwd = H.keys.w ? 'in' : 'back'; H.plan = computePlan(S, H) || null; H.rec = readBall(S, H); } // W or S already held (walking in, or back) counts as the footwork: only a new press did, so a W held from walking in planned the bounce behind him
    if (S.phase === 'play' && H.plan && !H.passed && S.tick % 4 === 0) { const ct = crossTick(S, H); if (ct) H.plan.tick = ct; }
    // holding A/D early runs Scout round the ball (inside the commit window the feet are set)
    if (footworkPhase(S, H) && H.keys.a !== H.keys.d && earlyFoot(S, H)) { const key = H.keys.a ? 'a' : 'd'; if (S.tick - H.keyT[key] > F.holdRunS * C.hz) H.shuffle = clamp(H.shuffle + (key === 'd' ? 1 : -1) * H.f * F.shuffleRate / C.hz, -F.shuffleMax, F.shuffleMax); }
  }

  // ---- movement ----
  function movePlayer(S, P, dt) {
    const C = S.C, K = C.court, F = C.foot, isH = P.who === 'H';
    if (P.speed === 0) return;
    if (S.tick < P.downUntil && S.tick > P.diveUntil) { P.vx *= 0.85; P.vy *= 0.85; P.x += P.vx * dt; P.y += P.vy * dt; return; } // on the floor after a dive
    // serving: walk along the baseline with A/D before the toss, anywhere between the centre mark and the sideline of your half
    if (isH && S.server === 'H' && S.phase === 'ready') {
      const side = (S.side === 'deuce' ? 1 : -1) * P.f, dir = P.keys.d - P.keys.a;
      P.vx = dir * F.serveWalk; P.vy = 0; P.x = side * clamp((P.x + P.vx * dt) * side, 0.15, K.W - 0.1); return;
    }
    if (!isH && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss')) { const dx = returnSpot(S, P) - P.x, st = Math.min(Math.abs(dx), 2.0 * dt); P.vx = Math.sign(dx) * st / dt; P.vy = 0; P.x += Math.sign(dx) * st; return; } // he moves with the server
    const frozen = S.phase === 'between' || (S.phase === 'feedwait' && !isH) || ((S.phase === 'ready' || S.phase === 'toss') && (!isH || S.server === 'H'));
    if (frozen) { P.vx = P.vy = 0; return; }
    const boost = S.tick <= P.diveUntil ? F.dive.boost : 1, k = P.keys, mx = k.d - k.a, my = k.w - k.s;
    let tx = null, ty = null, vxDes = null, vyDes = null;
    if (footworkPhase(S, P) && P.plan) { tx = P.plan.px + (isH ? P.shuffle : 0); ty = P.plan.py; }   // FOOTWORK: the assist runs you there
    else if (isH && (mx || my)) { const n = Math.hypot(mx, my); vxDes = mx / n * P.speed * F.posSpeed; vyDes = my / n * P.speed * F.posSpeed; } // POSITION: you choose
    else if (isH && (P.posHeld || S.phase === 'ready' || S.phase === 'toss')) { tx = P.x; ty = P.y; } // hold the spot you chose (or your return position)
    else {
      const homeY = P.atNet ? P.f * -C.ai.netY : P.f * -(K.L + (S.sf.standBack ?? C.ai.recoverBehind)); // grass: hug the baseline; clay: play from well back
      if (isH && Math.abs(P.y) < 7) { tx = P.x; ty = P.y; }
      else if (S.serving && S.lastHitter !== P.who) { tx = P.x; ty = P.y; } // the returner holds his spot until he reads the serve (he ran toward the centre for his reaction time, the wrong way for a wide serve: every hard wide serve was an ace)
      else { tx = clamp(P.x, -1.2, 1.2) * 0.5; ty = homeY; }
    }
    const top = P.speed * boost, acc = P.accel * boost;
    if (vxDes == null) { const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy); const sp = Math.min(top, Math.sqrt(2 * acc * d)); vxDes = d > 1e-4 ? dx / d * sp : 0; vyDes = d > 1e-4 ? dy / d * sp : 0; }
    let dvx = vxDes - P.vx, dvy = vyDes - P.vy; const dv = Math.hypot(dvx, dvy), lim = acc * dt;
    if (dv > lim) { dvx *= lim / dv; dvy *= lim / dv; }
    P.vx += dvx; P.vy += dvy; P.x += P.vx * dt; P.y += P.vy * dt;
    P.x = clamp(P.x, -9, 9); P.y = P.f * clamp(P.y * P.f, -(K.L + 6), -0.25);
  }

  // ---- contact ----
  function tryServe(S, prevZ) {
    const C = S.C, s = C.serve, B = S.ball, P = S.pl[S.server];
    if (!(prevZ > s.contactZ && B.z <= s.contactZ && B.vz < 0)) { if (B.z < 1.1 && B.vz < 0) { if (P.swing) fault(S, 'missed the ball'); else { S.phase = 'ready'; S.ball = handBall(S, P); if (S.server === 'O') S.aiTossTick = S.tick + 30; } } return; }
    if (!P.swing) return;
    const arrive = P.swing.tick + Math.round(P.swing.dur * C.hz), err = (arrive - S.tick) / C.hz;
    const fw = (s.foot[P.swing.kind] || {}).window || 1, win = s.window * (P.who === 'H' ? S.guides.window * (1 + (fw - 1) * S.guides.strokeSpread) : 1);
    if (Math.abs(err) > win) { S.fb = { tick: S.tick, text: err < 0 ? 'EARLY' : 'LATE', sub: 'missed the toss · ' + Math.round(err * 1000) + ' ms' }; P.swing = null; fault(S, 'missed the ball'); return; }
    doServe(S, P, err);
  }

  // pure serve model (shared with the Rally Lab): intent + timing -> target, pace, spin, quality, scatter sigma
  function serveModel(C, o) {
    const s = C.serve, K = C.court, kit = o.kit;
    let tx = o.tx, ty = o.ty, speed = o.speed, top = s.flatRpm, side = 0;
    // where the ball meets the strings: a late swing meets the ball lower on the racquet
    const u = (kit.bestU + 0.04) + o.err * s.impactU, frameHit = (u / kit.a) ** 2 > 1;
    const best = Rk.strike(C, kit, { V: 30, beta: 6 * DEG, vin: 0, u: kit.bestU + 0.04, v: 0 }), hitQ = Rk.strike(C, kit, { V: 30, beta: 6 * DEG, vin: 0, u, v: 0 });
    let q = clamp(hitQ.vOut / best.vOut, 0.3, 1) * clamp(1 - Math.max(0, Math.abs(o.err) - 0.02) / (s.window * 1.4), 0.6, 1);
    if (o.isH) {
      tx = o.boxCx + o.ax * (K.W / 2 - 0.35); ty = o.rf * -(K.svc - lerp(s.depthMargin[0], s.depthMargin[1], o.p));
      const V = lerp(s.vHead[0], s.vHead[1], o.p) * Math.pow(C.racquet.swRef / kit.spec.sw, C.racquet.swExp) * (o.foot === 'flat' ? s.foot.flat.pace : 1);
      const beta = (s.betaDeg[o.kind] || s.betaDeg.flat) * DEG, h = Rk.strike(C, kit, { V, beta, vin: 0, u, v: 0 });
      speed = h.vOut; const w = h.rpm;
      if (o.kind === 'kick') { top = w * 0.88; side = -w * 0.35 * o.hand; } else if (o.kind === 'slice') { top = w * 0.28; side = w * 0.9 * o.hand; } else top = w;
    } else {
      if (o.kind === 'kick') { top = s.kickRpm * kit.spin; side = -s.kickSide * o.hand; }
      else if (o.kind === 'slice') { top = s.sliceTop; side = s.sliceSide * o.hand * kit.spin; speed *= 0.95; }
      speed *= q;
    }
    if (frameHit) { speed *= 0.4; q = 0.3; }
    const sigE = (o.isH ? s.baseScatterDeg * kit.scatter * (1 + 2.5 * (1 - q)) : o.serveErr * (o.second ? 0.3 : 0.62)) * Math.pow(speed / 40, 2) * DEG;
    return { tx, ty, speed, top, side, q, sigE, sigAz: sigE * 2.5, elevDet: -s.kElev * o.err + (o.isH ? kit.launchBias : 0), u };
  }

  function doServe(S, P, err) {
    const C = S.C, s = C.serve, K = C.court, r = S.r, sw = P.swing, isH = P.who === 'H', R = S.pl[other(P.who)];
    const kit = isH ? S.kit : S.oppKit, sgn = (S.side === 'deuce' ? 1 : -1) * R.f, boxCx = sgn * K.W / 2;
    const o = { kit, isH, hand: P.hand, kind: sw.kind, foot: sw.foot, p: sw.power ?? 0.8, ax: sw.ax || 0, err, boxCx, rf: R.f, serveErr: S.style.serveErr, second: S.serveNo === 2 };
    if (!isH) { const z = sw.ai.zone; o.tx = z === 'T' ? sgn * 0.35 : z === 'wide' ? sgn * (K.W - 0.45) : clamp(R.x, -K.W, K.W); o.ty = R.f * -(K.svc - 0.6 - r() * 0.4); o.speed = sw.ai.speed; }
    const m = serveModel(C, o), q = m.q;
    const P0 = { x: S.ball.x, y: S.ball.y, z: S.ball.z };
    const a = Ph.aimShot(C, P0, { x: m.tx, y: m.ty }, m.speed, m.top, m.side);
    const elev = a.elev + gauss(r) * m.sigE + m.elevDet, az = a.az + gauss(r) * m.sigAz;
    S.ball = Ph.launch(C, P0, az, elev, a.speed, m.top, m.side);
    S.lastShot = { who: P.who, kind: 'serve ' + sw.kind, speed: a.speed, rpm: Math.round(Math.hypot(m.top, m.side)), err, q, sweet: q > 0.95 };
    if (isH) S.fb = { tick: S.tick, text: Math.abs(err) <= 0.02 ? 'PERFECT' : err < 0 ? 'EARLY' : 'LATE', sub: (err >= 0 ? '+' : '') + Math.round(err * 1000) + ' ms · ' + Math.round(a.speed * 3.6) + ' km/h ' + sw.kind + (sw.foot ? ' · toss ' + { flat: 'in front', kick: 'behind the head', slice: 'to the side' }[sw.foot] : '') };
    P.anim = { tick: sw.tick, dur: sw.dur, serve: true }; P.swing = null;
    S.phase = 'play'; S.serving = true; S.lastHitter = P.who; S.lastHitTick = S.tick; S.bounces = 0; S.cord = S.netHit = false; S.shots = 1; S.touched = false;
    if (!isH && S.r() < S.style.serveVolley) P.atNet = true;
    R.plan = null; R.passed = false; splitStep(S, R); if (isH) P.posHeld = false;
    S.log.push({ tick: S.tick, type: 'serve', who: P.who, n: S.serveNo, speed: a.speed });
    fx(S, { t: 'strike', who: P.who, v: a.speed, sweet: q > 0.9, frame: false, kind: 'serve', serve: true });
  }

  // which stroke this contact is (for its timing window)
  function strokeOf(C, kind, z, volley, halfVolley) {
    if (z >= C.hit.smashZ && (volley || z >= 2.3) && kind !== 'lob' && kind !== 'drop') return 'smash'; // a high bouncing ball is a high groundstroke, not a smash
    if (volley && kind !== 'drop' && kind !== 'lob') return 'volley';
    if (halfVolley && kind !== 'lob' && kind !== 'drop') return 'half-volley';
    return kind;
  }
  function tryHit(S, prev) {
    const C = S.C, H = C.hit, F = C.foot, B = S.ball, P = S.pl[other(S.lastHitter)], isH = P.who === 'H';
    if (P.passed || P.speed === 0) return;
    if (S.serving && S.bounces === 0) return; // the serve must bounce
    const ycp = contactPlane(S, P);
    if (!((prev.y - ycp) * P.f > 0 && (B.y - ycp) * P.f <= 0)) return;
    P.passed = true;
    const diving = S.tick <= P.diveUntil + Math.round(0.15 * C.hz) && P.diveUntil >= 0 && S.tick >= P.diveUntil - Math.round(F.dive.dur * C.hz);
    let sw = P.swing; const dx = (B.x - P.x) * P.f * P.hand, adx = Math.abs(dx), z = B.z;
    if (!sw && diving) sw = P.swing = { tick: S.tick - Math.round(0.2 * C.hz), dur: 0.2, ax: 0, power: F.dive.power, kind: 'block', block: true }; // the dive plays the ball for you
    if (!sw) return;
    const arrive = sw.tick + Math.round(sw.dur * C.hz), err = sw.block ? 0 : (arrive - S.tick) / C.hz;
    const halfVolley = S.bounces === 1 && S.tick - S.lastBounceTick <= C.strokes.halfVolleyS * C.hz && z < 0.5;
    const stroke = strokeOf(C, sw.block ? 'block' : isH ? sw.kind : sw.ai.kind, z, S.bounces === 0, halfVolley);
    const spread = isH ? S.guides.strokeSpread : 1, sp = m => 1 + (m - 1) * spread; // easier tiers keep every stroke but narrow the gaps between their windows
    const win = H.window * (isH ? S.guides.window : 1) * sp(C.strokes.window[stroke] || 1) * (isH ? sp(P.fwd === 'in' ? F.inWindow : P.fwd === 'back' ? F.backWindow : 1) : 1);
    const reach = H.reach + (diving ? F.dive.reach : 0);
    const say = (text, sub) => { if (isH) S.fb = { tick: S.tick, text, sub }; };
    if (sw.tick > S.tick) { P.swing = null; say('TOO LATE', 'swing started after the ball arrived'); return; }
    if (adx < H.reachMin || adx > reach || z < H.zMin || z > H.zMax) { P.anim = { tick: sw.tick, dur: sw.dur, fore: dx >= 0 }; P.swing = null; say('MISSED', adx > reach ? 'out of reach' : z > H.zMax ? 'too high' : z < H.zMin ? 'too low' : 'too close to the body'); return; }
    if (Math.abs(err) > win) { P.anim = { tick: sw.tick, dur: sw.dur, fore: dx >= 0 }; P.swing = null; say(err < 0 ? 'EARLY' : 'LATE', 'missed · ' + (err > 0 ? '+' : '') + Math.round(err * 1000) + ' ms · ' + stroke + ' window ' + Math.round(win * 1000) + ' ms'); return; }
    doHit(S, P, err, dx, prev, { halfVolley, diving });
  }

  // pure groundstroke/volley model (shared with the Rally Lab): contact geometry + timing + intent -> target, pace, spin, deterministic
  // direction error, and the 1-sigma random scatter terms.
  // o = { kit, isH, hand, f, fore, adx, z, err, vin, volley, halfVolley, kind, p, ax, spin, ai, kTimingMul, cx, foot: { fwd, stance, moving }, qCap }
  function shotModel(C, o) {
    const H = C.hit, K = C.court, Fo = C.foot, St = C.strokes, kit = o.kit, f = o.f, AI = o.ai, p = o.isH ? o.p : 0.7, foot = o.foot || {}, as = o.assist || {};
    let kind = o.kind === 'block' ? 'block' : strokeOf(C, o.kind, o.z, o.volley, o.halfVolley);
    const zIdeal = kind === 'smash' ? 2.3 : o.volley ? 1.1 : H.zIdeal;
    // where the ball meets the strings (u along the axis, + toward the tip; v across, + toward the top edge). The helper pulls it toward the middle.
    const fz = 1 / ((as.sweet || 1) * (kit.sweetMul || 1)); // the sweet spot upgrade (upgradeKit) narrows the spread the same way
    const sk = o.skill ?? 1, u = kit.bestU + ((o.adx - (o.fore ? H.d0Fore : H.d0Back)) * H.impact.u + o.err * H.impact.ut) * fz * sk, v = (o.z - zIdeal) * H.impact.v * fz * sk;
    const frame = (u / kit.a) ** 2 + (v / kit.b) ** 2 > 1;
    const mv = Math.max(0, (foot.moving || 0) - Fo.movingV) * (as.moving ?? 1); // still running at contact
    // the swing: head speed and path angle against the face (brushing up = topspin, down = backspin)
    const sp = o.spin == null ? 0.45 : o.spin, B = H.beta;
    let V = o.isH ? kit.vSwing * lerp(H.vHead[0], H.vHead[1], p) : 0, beta = lerp(B.drive[0], B.drive[1], sp), side = 0, elev = null, tx, ty;
    switch (kind) {
      case 'flat': beta = B.flat; break;
      case 'slice': beta = -lerp(B.slice[0], B.slice[1], o.spin == null ? 0.5 : o.spin); V *= 0.85; side = 300 * o.hand * (o.fore ? 1 : -1); break;
      case 'lob': beta = B.lob; V *= 0.6; elev = AI && AI.elev != null ? AI.elev : lerp(H.lobElev[0], H.lobElev[1], o.isH ? p : 0.5); break;
      case 'drop': beta = B.drop; V *= 0.35; elev = H.dropElev; break;
      case 'half-volley': beta = B.halfVolley; V *= 0.55; break;
      case 'block': beta = B.block; V *= 0.25; break;
      case 'volley': beta = B.volley; V *= lerp(0.35, 0.6, p); break;
      case 'smash': beta = B.smash; V = kit.vSwing * H.smashHead * (o.isH ? lerp(0.75, 1, p) : 0.9); break;
    }
    beta *= DEG;
    // footwork: W steps in (more head speed), S drops back (a steeper brush), open stance brushes more, closed drives through
    if (foot.fwd === 'in') V *= Fo.inPace; else if (foot.fwd === 'back') { V *= Fo.backPace; if (beta > 0) beta += 4 * DEG; }
    if (foot.stance === 'open' && beta > 0) beta += 4 * DEG; else if (foot.stance === 'closed') V *= Fo.closedPace;
    // racquet physics at the real impact point and at the best spot for the same swing: quality = the share of power kept
    const sw = { V: o.isH ? V : 17, beta: o.isH ? beta : 0.35, vin: o.vin, spinIn: o.spinIn || 0 };
    const hit = Rk.strike(C, kit, { ...sw, u, v }), best = Rk.strike(C, kit, { ...sw, u: kit.bestU, v: 0 });
    let q = clamp(hit.vOut / best.vOut, 0.3, 1);
    const sweet = q >= 0.96 && !frame;
    q *= Math.max(0.7, 1 - 0.05 * mv); if (o.qCap != null) q = Math.min(q, o.qCap);
    let speed, top;
    if (o.isH) {
      tx = o.ax * (K.W - C.ai.aimMargin); ty = f * (K.L - lerp(H.depthMargin[0], H.depthMargin[1], p));
      speed = hit.vOut * (q / Math.max(0.3, hit.vOut / best.vOut)); top = hit.rpm; // (q differs from the raw ratio only by the running and dive caps)
      if (kind === 'lob') ty = f * (K.L - 1.6); else if (kind === 'drop') ty = f * H.dropDepth;
      else if (kind === 'half-volley') ty = f * (K.L - 2.5); else if (kind === 'block') ty = f * (K.L - 3); else if (kind === 'volley') ty = f * (K.L - lerp(3.5, 1.8, p)); else if (kind === 'smash') ty = f * (K.L - 2.5);
    } else { // the AI chooses pace and spin; the racquet decides how much of it survives the impact
      tx = AI.tx; ty = AI.ty; top = (AI.top || H.topRpm) * kit.spin; speed = AI.pace + H.rebound * o.vin * 0.5;
      switch (kind) {
        case 'flat': top = H.flatRpm; speed *= 1.06; break;
        case 'slice': top = (AI.top < 0 ? AI.top : -H.sliceRpm) * kit.spin; speed *= 0.85; break;
        case 'lob': top = H.lobRpm * kit.spin; break;
        case 'drop': top = -H.dropRpm * kit.spin; break;
        case 'half-volley': top = 400; speed = 0.45 * AI.pace + 0.4 * o.vin; ty = f * (K.L - 2.5); break;
        case 'block': top = -800; speed = 0.35 * AI.pace + 0.3 * o.vin; ty = f * (K.L - 3); break;
        case 'volley': top = -600; speed = 0.55 * AI.pace + 0.35 * o.vin; ty = f * (K.L - 2.4); break;
        case 'smash': top = 300; speed = H.vSmash * 0.9; ty = f * (K.L - 2.5); break;
      }
      speed *= q;
    }
    if (!o.volley && kind !== 'smash') { if (o.z < 0.45) speed *= 0.7 + 0.3 * o.z / 0.45; else if (o.z > 1.8) speed *= 0.9; }
    const cx = o.cx || 0, cross = Math.abs(cx) > 0.4 && tx * cx < 0, line = Math.abs(cx) > 0.4 && tx * cx > 0;
    const stanceMul = foot.stance === 'open' ? (cross ? Fo.stanceGood : line ? Fo.stanceBad : 1) : foot.stance === 'closed' ? (line ? Fo.stanceGood : cross ? 1.05 : 1) : 1;
    const moveMul = 1 + Fo.movingScatter * mv;
    // face errors: timing turns the face (early pulls across the body, late pushes); the impact point twists it (off-axis: high or low)
    // and pushes or pulls it (toward the tip or the throat); looser strings launch a little higher
    const azDet = (o.fore ? 1 : -1) * o.hand * H.kTiming * (o.kTimingMul ?? 1) * -o.err + hit.dAz * (o.fore ? 1 : -1) * o.hand;
    const elevDet = hit.dElev + (o.isH ? kit.launchBias : 0);
    // the random part of where it meets the strings across the face: twist turns that spread into height scatter
    const awk = Math.min(1, Math.abs(o.z - zIdeal) / 0.8 + Math.max(0, o.vin - 25) / 20), vSd = (H.impact.vSd + H.impact.vSdAwk * awk) * fz * (o.skill ?? 1); // better players meet it more cleanly
    const sigTw = C.racquet.twistK * C.ball.m * (1 + hit.eA) * (o.vin + V * Math.cos(beta)) * vSd / kit.Ip;
    const sc = (o.isH ? kit.scatter : 1) * H.scatterDeg * DEG;
    if (kind !== 'smash') speed = Math.min(speed, St.vCap);
    // a low ball has to be lifted: flat and lightly spun shots from below lowZ get extra height scatter (more pace, more risk)
    const lift = top > 0 ? clamp(top / 3000, 0, 1) : top < 0 ? 0.6 : 0;
    const lowRisk = !o.volley && kind !== 'lob' && kind !== 'drop' ? Math.max(0, St.lowZ - o.z) * (1 - lift) * St.lowDeg * DEG * Math.pow(speed / 30, 2) * (as.lowRisk ?? 1) : 0;
    if (frame) { speed *= 0.35; top = 0; side = 0; }
    const off = Math.hypot(u - kit.bestU, v);
    return { kind, tx, ty, speed, top, side, elev, azDet, elevDet, off, u, v, eA: hit.eA, head: V, beta, q, frame, sweet, stance: foot.stance || 'neutral', fwd: foot.fwd || 'neutral',
      sigAzQ: (1 - q) * sc * stanceMul * moveMul, sigTwist: (off / kit.headR) * (o.vin / 30) * 1.2 * DEG / kit.stability, sigElevQ: Math.hypot((1 - q) * sc * 0.35 * moveMul, lowRisk, sigTw),
      sigAzBase: o.isH ? 0.6 * DEG * kit.scatter * stanceMul : 0, sigElevBase: o.isH ? 0.25 * DEG * kit.scatter : 0, sigMove: mv * Fo.movingDeg * DEG };
  }

  // where on the strings, in words (for feedback)
  function impactWord(kit, u, v) { const du = u - kit.bestU; return Math.abs(du) >= Math.abs(v) ? (du > 0 ? 'toward the tip' : 'near the throat') : (v > 0 ? 'high on the strings' : 'low on the strings'); }
  // stance: a tap of A/D toward the ball's side = closed (step into it), away = open; a run round the ball counts the same way
  function stanceOf(P, B) { const d = P.stanceDir || (Math.abs(P.shuffle) >= 0.05 ? Math.sign(P.shuffle) : 0); if (!d) return 'neutral'; return d === (Math.sign(B.x - P.x) || 1) ? 'closed' : 'open'; }
  function doHit(S, P, err, dx, prev, ex) {
    ex = ex || {};
    const C = S.C, B = S.ball, r = S.r, sw = P.swing, isH = P.who === 'H', kit = isH ? S.kit : S.oppKit, f = P.f;
    const fore = dx >= 0, vin = Math.hypot(B.vx, B.vy, B.vz), volley = S.bounces === 0, AI = isH ? null : sw.ai;
    const foot = isH ? { fwd: P.fwd, stance: stanceOf(P, B), moving: Math.hypot(P.vx, P.vy) } : null;
    const vh = Math.hypot(B.vx, B.vy) || 1, spinIn = (B.wx * -B.vy / vh + B.wy * B.vx / vh) / Ph.RPM; // the incoming ball's topspin (rpm) about its own path
    const m = shotModel(C, { kit, isH, hand: P.hand, f, fore, adx: Math.abs(dx), z: B.z, err, vin, spinIn, volley, halfVolley: ex.halfVolley, kind: sw.block ? 'block' : isH ? sw.kind : AI.kind,
      p: sw.power, ax: sw.ax, spin: sw.spin, ai: AI, kTimingMul: isH ? S.guides.kTiming : 1, cx: B.x, foot, qCap: sw.block ? C.foot.dive.qCap : null, assist: isH ? S.guides : null, skill: isH ? 1 : S.style.timingSd / 15 });
    const kind = m.kind;
    let ty = m.ty; if (!isH && kind !== 'lob' && kind !== 'drop') ty += f * -gauss(r) * S.style.depthErr * (0.5 + AI.diff) * 0.5;
    let azErr = m.azDet + gauss(r) * m.sigAzQ + gauss(r) * m.sigTwist, elevErr = m.elevDet + gauss(r) * m.sigElevQ;
    if (!isH) { azErr += gauss(r) * S.style.err * DEG * (0.5 + 1.5 * AI.diff); elevErr += gauss(r) * S.style.err * 0.25 * DEG * (0.5 + AI.diff); }
    else { azErr += gauss(r) * m.sigAzBase + gauss(r) * m.sigMove; elevErr += gauss(r) * m.sigElevBase; }
    if (m.frame) { azErr += gauss(r) * 30 * DEG; elevErr += (gauss(r) * 15 + 6) * DEG; }
    const P0 = { x: B.x, y: B.y, z: B.z };
    const a = Ph.aimShot(C, P0, { x: m.tx, y: ty }, m.speed, m.top, m.side, m.elev != null ? { elev: m.elev } : null);
    S.ball = Ph.launch(C, P0, a.az + azErr, a.elev + elevErr, a.speed, m.top, m.side);
    S.lastShot = { who: P.who, kind, fore, volley, cx: B.x, z: B.z, u: m.u, v: m.v, eA: m.eA, head: m.head, speed: a.speed, rpm: Math.round(Math.abs(m.top)), spin: m.top >= 0 ? 'topspin' : 'backspin', err, q: m.q, frame: m.frame, sweet: m.sweet, off: m.off, fwd: m.fwd, stance: m.stance, shot: AI && AI.shot };
    if (isH) { const ft = [m.fwd === 'in' ? 'stepped in' : m.fwd === 'back' ? 'dropped back' : '', m.stance !== 'neutral' ? m.stance + ' stance' : ''].filter(Boolean).join(', ');
      S.fb = { tick: S.tick, text: m.frame ? 'FRAME' : Math.abs(err) <= 0.02 ? 'PERFECT' : err < 0 ? 'EARLY' : 'LATE',
        sub: (err >= 0 ? '+' : '') + Math.round(err * 1000) + ' ms · ' + (m.frame ? 'frame' : m.sweet ? 'sweet spot' : impactWord(kit, m.u, m.v)) + ' · ' + Math.round(a.speed * 3.6) + ' km/h · ' + Math.round(Math.abs(m.top)).toLocaleString('en') + ' rpm ' + (fore ? 'forehand ' : 'backhand ') + kind + (ft ? ' · ' + ft : '') }; }
    if (isH && S.guides.coach !== 'none' && S.guides.coach !== 'hints') { const note = coachReview(S, P, m, B.z, foot.moving); if (note) S.coach = { tick: S.tick, text: note }; }
    P.anim = { tick: sw.tick, dur: sw.dur, fore, kind }; P.swing = null; P.plan = null; if (isH) P.rec = null;
    if (!isH && AI.approach) P.atNet = true;
    if (isH && Math.abs(P.y) < 7) P.atNet = true;
    S.lastHitter = P.who; S.lastHitTick = S.tick; S.bounces = 0; S.serving = false; S.cord = S.netHit = false; S.shots++; S.touched = true;
    const R = S.pl[other(P.who)]; R.plan = null; R.passed = false; splitStep(S, R);
    if (isH) { P.posHeld = false; newBall(P); }
    S.log.push({ tick: S.tick, type: 'hit', who: P.who, kind, speed: a.speed, err, q: m.q, fwd: m.fwd, stance: m.stance, shot: AI && AI.shot, z: B.z });
    fx(S, { t: 'strike', who: P.who, v: a.speed, sweet: m.sweet, frame: m.frame, kind, x: B.x, y: B.y, z: B.z });
  }

  // ---- rules ----
  function fault(S, why) {
    S.log.push({ tick: S.tick, type: 'fault', n: S.serveNo, why });
    if (S.practice) { endPoint(S, 'O', 'fault', why); return; } // drills: every serve is a first serve
    fx(S, { t: 'fault', n: S.serveNo, why });
    if (S.serveNo === 1) { S.serveNo = 2; S.call = { tick: S.tick, text: 'FAULT', sub: why }; S.phase = 'between'; S.pauseUntil = S.tick + Math.round(S.C.betweenS * S.C.hz); }
    else endPoint(S, other(S.server), 'double fault', why);
  }
  // did this ball do what the drill teaches? (only called for balls that landed in)
  function drillCheck(S, ev) {
    const D = S.drill, L = S.lastShot || {}, K = S.C.court, fromNet = Math.abs(ev.y), kmh = Math.round((L.speed || 0) * 3.6);
    const yes = why => ({ ok: true, why }), no = why => ({ ok: false, why });
    if (!D) return yes('good depth ' + (K.L - fromNet).toFixed(1) + ' m from the baseline');
    switch (D.check) {
      case 'deep': return fromNet > K.svc ? yes('deep: ' + (K.L - fromNet).toFixed(1) + ' m from the baseline') : no('short of the service line: more pace, and whip up to keep it in');
      case 'dropback': return L.fwd === 'back' || L.z <= 1.5 ? yes('let it fall: contact at ' + L.z.toFixed(1) + ' m') : no('taken at ' + L.z.toFixed(1) + ' m: press S to drop back');
      case 'attack': return L.fwd === 'in' && (L.kind === 'flat' || L.speed >= 30) ? yes('attacked at ' + kmh + ' km/h') : no(L.fwd !== 'in' ? 'press W to step in' : 'more pace: stop the drag before release for a flat shot');
      case 'lift': return L.kind !== 'flat' ? yes('lifted with ' + (L.rpm || 0).toLocaleString('en') + ' rpm ' + (L.spin || '')) : no('flat from a low ball is a gamble: whip up or slice');
      case 'cross': return Math.abs(L.cx) > 0.4 && ev.x * L.cx < 0 ? yes('cross-court' + (L.stance === 'open' ? ' from an open stance' : '')) : no('go cross-court: aim away from the side you hit from');
      case 'volley': return L.volley ? yes('volley at ' + kmh + ' km/h') : no('it bounced first: take it in the air');
      case 'drop': return fromNet <= 4.5 ? yes('drop landed ' + fromNet.toFixed(1) + ' m from the net') : no('too deep for a drop: a shorter drag, hook at the end');
    }
    return yes('');
  }
  function endPoint(S, winner, how, detail) {
    S.result = { winner, how, detail, shots: S.shots, tick: S.tick };
    S.call = { tick: S.tick, text: how.toUpperCase(), sub: detail || '' };
    S.phase = 'dead'; S.deadUntil = S.tick + Math.round(S.C.deadS * S.C.hz);
    fx(S, { t: 'point', winner, how, shots: S.shots });
    S.log.push({ tick: S.tick, type: 'point', winner, how });
  }
  function onBounce(S, ev) {
    const hitter = S.lastHitter, recv = other(hitter);
    if (S.practice && S.serving && S.bounces === 0) { // serve drill
      if (inServiceBox(S, ev.x, ev.y, recv) && !S.cord && S.drill && S.drill.check === 'kick' && S.lastShot.kind !== 'serve kick') endPoint(S, 'O', 'in, but', 'not a kick: press S before the toss');
      else if (inServiceBox(S, ev.x, ev.y, recv) && !S.cord) endPoint(S, 'H', 'good', Math.round(S.lastShot.speed * 3.6) + ' km/h ' + S.lastShot.kind.replace('serve ', '') + ' serve in');
      else endPoint(S, 'O', S.cord ? 'let' : 'fault', S.cord ? 'net cord: not counted' : S.netHit || courtCall(S, ev.x, ev.y, recv) === 'net' ? 'into the net' : 'out of the box'); return;
    }
    if (S.practice && hitter === 'H' && S.bounces === 0) {
      const c = courtCall(S, ev.x, ev.y, 'O');
      if (c !== 'in') { endPoint(S, 'O', c === 'net' ? 'net' : 'out', c === 'net' ? '' : c); return; }
      const d = drillCheck(S, ev); endPoint(S, d.ok ? 'H' : 'O', d.ok ? 'good' : 'in, but', d.why); return;
    }
    if (S.serving && S.bounces === 0) {
      if (inServiceBox(S, ev.x, ev.y, recv)) { if (S.cord) { S.call = { tick: S.tick, text: 'LET', sub: 'replay the serve' }; S.log.push({ tick: S.tick, type: 'let' }); fx(S, { t: 'let' }); S.phase = 'between'; S.pauseUntil = S.tick + Math.round(S.C.betweenS * S.C.hz); return; } S.bounces = 1; return; }
      fault(S, S.netHit ? 'net' : courtCall(S, ev.x, ev.y, recv) === 'net' ? 'net' : 'out'); return;
    }
    if (S.bounces === 0) {
      const c = courtCall(S, ev.x, ev.y, recv);
      if (c === 'in') { S.bounces = 1; return; }
      endPoint(S, recv, c === 'net' ? 'net' : 'out', c === 'net' ? '' : c); return;
    }
    // second bounce on the receiver's side: the hitter wins the point
    const how = S.serving ? (S.touched ? 'service winner' : 'ace') : (S.pl[recv].swing || S.pl[recv].anim && S.pl[recv].anim.tick > S.lastHitTick ? 'winner' : 'winner');
    endPoint(S, hitter, how);
  }

  // the ball reached a fence: out if it had not bounced yet, otherwise the receiver never got to it
  function onFence(S) {
    if (S.serving && S.bounces === 0) fault(S, 'out');
    else if (S.bounces === 0) endPoint(S, other(S.lastHitter), 'out', 'hit the fence on the full');
    else endPoint(S, S.lastHitter, S.serving ? (S.touched ? 'service winner' : 'ace') : 'winner');
  }

  // ---- step ----
  function step(S) {
    const C = S.C, dt = 1 / C.hz;
    for (const P of Object.values(S.pl)) if (P.swing && !P.swing.serve && S.tick > P.swing.tick + Math.round((P.swing.dur + 0.35) * C.hz)) { P.anim = { tick: P.swing.tick, dur: P.swing.dur, fore: true }; P.swing = null; }
    aiThink(S); humanThink(S);
    movePlayer(S, S.pl.H, dt); movePlayer(S, S.pl.O, dt);
    switch (S.phase) {
      case 'ready': S.ball = handBall(S, S.pl[S.server]); break;
      case 'toss': { const z0 = S.ball.z; Ph.integrate(C, S.ball, dt); tryServe(S, z0); break; }
      case 'between': stepLoose(S, dt); if (S.tick >= S.pauseUntil) setupServe(S); break; // the faulted ball carries on meanwhile
      case 'feedwait': if (S.tick >= S.feedTick) feed(S); break;
      case 'play': {
        const prev = { ...S.ball }, ev = Ph.stepBall(C, S.ball, dt, S.sf);
        if (ev) { const evs = ev.also ? [ev.also, ev] : [ev];
          for (const e of evs) { ballFx(S, e); if (e.type === 'fence') { onFence(S); if (S.phase !== 'play') break; } else if (e.type === 'cord') S.cord = true; else if (e.type === 'net') S.netHit = true; else if (e.type === 'bounce') { S.lastBounceTick = S.tick; S.log.push({ tick: S.tick, type: 'bounce', x: e.x, y: e.y }); onBounce(S, e); if (S.phase !== 'play') break; } } }
        if (S.phase === 'play' && ev && ev.type === 'cord') { for (const P of Object.values(S.pl)) if (P.plan) P.plan = computePlan(S, P) || P.plan; }
        if (S.phase === 'play') tryHit(S, prev);
        if (S.phase === 'play') { const B = S.ball; // ball dies: rolled out, or left the area
          if ((B.z <= C.ball.r && B.vz === 0) || Math.abs(B.x) > 30 || Math.abs(B.y) > 40) { if (S.serving && S.bounces === 0) fault(S, 'out'); else if (S.bounces === 0) endPoint(S, other(S.lastHitter), S.netHit ? 'net' : 'out'); else endPoint(S, S.lastHitter, S.serving ? (S.touched ? 'service winner' : 'ace') : 'winner'); } }
        break;
      }
      case 'dead': stepLoose(S, dt); if (S.tick >= S.deadUntil) S.phase = 'over'; break;
    }
    S.tick++;
  }

  // ---- demo bot: perfect-timing Scout (tests and ?demo) ----
  function bot(S, opt) {
    opt = opt || {}; const C = S.C, H = S.pl.H, evs = [];
    const serveFoot = opt.serveFoot || (opt.read && (S.serveNo === 2 || (S.drill && S.drill.check === 'kick')) ? 'kick' : null); // the coach's advice: kick the second serve
    if (S.server === 'H' && serveFoot && !H.serveFoot && (serveFoot === 'slice' ? S.phase === 'toss' : S.phase === 'ready')) { const key = { flat: 'w', kick: 's', slice: 'd' }[serveFoot]; evs.push({ type: 'keys', [key]: 1 }); evs.push({ type: 'keys' }); }
    if (S.phase === 'ready' && S.server === 'H' && S.tick >= (S.botReady || (S.botReady = S.tick + Math.round(0.4 * C.hz)))) evs.push({ type: 'toss' });
    if (S.phase === 'toss' && S.server === 'H' && !H.swing) {
      const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g;
      const tx = S.tick + Math.round(t * C.hz), dur = s.swingDur * S.kit.pickup;
      if (S.tick >= tx - Math.round(dur * C.hz) + Math.round((opt.errMs || 0) * C.hz / 1000)) evs.push({ type: 'swing', ax: S.side === 'deuce' ? 0.6 : -0.6, power: opt.servePower ?? 0.6, kind: S.serveNo === 1 ? 'flat' : 'kick' });
    }
    // opt.read: play the coach's read (footwork and swing shape from the incoming ball)
    if (opt.read && footworkPhase(S, H) && H.plan && H.botRead !== S.lastHitTick) {
      H.botRead = S.lastHitTick; const rec = readBall(S, H);
      if (rec && rec.fwd) { const key = rec.fwd === 'back' ? 's' : 'w'; evs.push({ type: 'keys', [key]: 1 }); evs.push({ type: 'keys' }); }
      if (rec && rec.stance === 'open') { const away = -(Math.sign(H.plan.cx - H.x) || 1); const key = away * H.f > 0 ? 'd' : 'a'; evs.push({ type: 'keys', [key]: 1 }); evs.push({ type: 'keys' }); }
    }
    if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing && !H.passed) {
      let power = opt.power ?? 0.65, kind = opt.kind || 'drive', spin = opt.spin ?? 0.45;
      let ax = ((S.shots * 7) % 5 - 2) / 2.5;
      if (opt.read) { const rec = readBall(S, H); if (rec) { power = opt.power ?? rec.power; kind = opt.kind || rec.kind; spin = rec.spin; if (rec.aim === 'cross') ax = -(Math.sign(H.plan.cx) || 1) * 0.55; } }
      const dur = swingDur(S, H, power);
      if (H.botFor !== S.lastHitTick) { H.botFor = S.lastHitTick; H.botErr = opt.rand ? gauss(opt.rand) * (opt.noiseMs || 0) : 0; } // the bot's own rng: never touches the sim's
      if (S.tick >= H.plan.tick - Math.round(dur * C.hz) + Math.round(((opt.errMs || 0) + H.botErr) * C.hz / 1000)) evs.push({ type: 'swing', ax, power, spin, kind });
    }
    return evs;
  }

  // run a whole point: evs = [{tick, ...}] and/or a per-tick driver(S) => events
  function run(C, setup, evs, driver, maxS) {
    const S = create(C, setup), q = (evs || []).slice().sort((a, b) => a.tick - b.tick); let i = 0;
    const max = (maxS || 40) * C.hz;
    while (S.phase !== 'over' && S.tick < max) {
      while (i < q.length && q[i].tick <= S.tick) input(S, q[i++]);
      if (driver) for (const e of driver(S)) input(S, e);
      step(S);
    }
    return S;
  }

  const API = { rng, gauss, racquetKit, upgradeKit, create, input, step, run, bot, computePlan, crossTick, shotModel, serveModel, strokeOf, footworkPhase, splitStep, readBall, drillCheck, impactWord, earlyFoot, swingDur, inServiceBox, courtCall, other };
  if (isNode) module.exports = API; else root.SmashSim = API;
})(this);
