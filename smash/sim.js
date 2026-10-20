// Scout Smash point sim. Deterministic fixed timestep, pure JS, no DOM. Same setup + seed + inputs => same point.
// One sim = one point (faults and lets are handled inside). The match score lives in scoring.js.
(function (root) {
  const isNode = typeof module !== 'undefined';
  const Ph = isNode ? require('./physics.js') : root.SmashPhysics;
  const { DEG, clamp } = Ph;
  const lerp = (a, b, t) => a + (b - a) * t;
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const pick = (r, mix) => { let tot = 0; for (const k in mix) tot += mix[k]; let x = r() * tot; for (const k in mix) { x -= mix[k]; if (x < 0) return k; } return Object.keys(mix)[0]; };
  const other = w => (w === 'H' ? 'O' : 'H');

  // ---- racquet physics from the spec sheet (Hopaburra Pure Carrot 100 = 1.0 on every axis) ----
  function racquetKit(C, id) {
    const R = C.racquets[id] || C.racquets[C.defaultRacquet];
    const Req = Math.sqrt(R.head * 6.4516e-4 / Math.PI);              // equivalent head radius (m)
    const power = Math.pow(R.head / 100, 0.4) * Math.pow(R.mass / 300, 0.3) * Math.pow(R.ra / 71, 0.3) * Math.pow(R.balance / 320, 0.5);
    const pickup = Math.pow(R.mass / 300, 1.0) * Math.pow(R.balance / 320, 1.2); // swing time multiplier (swingweight proxy)
    const spin = (1 + 0.12 * (19 - R.crosses) - 0.06 * (R.mains - 16)) * Math.pow(R.head / 100, 0.3);
    const stability = Math.pow(R.mass / 300, 1.2) * Math.pow(R.head / 100, 0.3);
    return { id, name: R.name, sweetR: 0.28 * Req, headR: 0.9 * Req, power, pickup, spin, stability, scatter: power * power / Math.sqrt(stability) };
  }

  function moveDist(speed, accel, t) { const ta = speed / accel; return t <= ta ? 0.5 * accel * t * t : speed * t - 0.5 * speed * ta; }

  // ---- create ----
  function create(C, setup) {
    const sf = C.surfaces[setup.surface] || C.surfaces[C.defaultSurface];
    const oppId = setup.opp || C.defaultOpponent, style = C.opponents[oppId];
    const tier = C.tiers[style.tier] || C.tiers.beginner;
    const guides = C.guides[setup.guides || tier.guides] || C.guides.full;
    const S = {
      C, setup, seed: setup.seed >>> 0, r: rng(setup.seed), tick: 0, sf, style, oppId, guides,
      kit: racquetKit(C, setup.racquet || C.defaultRacquet), oppKit: racquetKit(C, C.defaultRacquet),
      phase: 'ready', server: setup.server || 'H', side: setup.side || 'deuce', serveNo: setup.serveNo || 1,
      ball: null, lastHitter: null, lastHitTick: 0, bounces: 0, serving: false, cord: false, netHit: false, touched: false,
      shots: 0, result: null, deadUntil: 0, pauseUntil: 0, fb: null, lastShot: null, log: [], practice: !!style.machine
    };
    const mk = (who, f, hand, speed, accel, react) => ({ who, f, hand, x: 0, y: f * -(C.court.L + 0.8), vx: 0, vy: 0, speed: speed * sf.move, accel, react,
      plan: null, swing: null, anim: null, keys: { w: 0, a: 0, s: 0, d: 0 }, atNet: false, passed: false, home: null });
    S.pl = { H: mk('H', 1, C.player.handed, C.player.speed, C.player.accel, C.player.assistReact),
             O: style.machine ? mk('O', -1, 1, 0, 1, 0) : mk('O', -1, style.hand, style.speed, 16, style.react) };
    if (S.practice) startFeed(S, 0.7); else setupServe(S);
    return S;
  }

  function setupServe(S) {
    const C = S.C, L = C.court.L, sv = S.pl[S.server], rc = S.pl[other(S.server)];
    const right = s => (S.side === 'deuce' ? 1 : -1) * s.f; // x sign of this player's deuce/ad half
    sv.x = right(sv) * 0.7; sv.y = sv.f * -(L + 0.15); rc.x = right(rc) * 2.6; rc.y = rc.f * -(L + 0.9);
    for (const p of [sv, rc]) { p.vx = p.vy = 0; p.plan = null; p.swing = null; p.atNet = false; p.passed = false; }
    S.phase = 'ready'; S.ball = handBall(S, sv); S.lastHitter = null; S.bounces = 0; S.serving = false; S.cord = false; S.netHit = false; S.touched = false;
    if (S.server === 'O') S.aiTossTick = S.tick + Math.round((0.9 + 0.4 * S.r()) * C.hz);
  }
  function handBall(S, P) { return { x: P.x + P.f * P.hand * 0.3, y: P.y + P.f * 0.25, z: 1.0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }; }

  // ---- practice: ball machine feeds ----
  function startFeed(S, delayS) { S.phase = 'feedwait'; S.feedTick = S.tick + Math.round(delayS * S.C.hz); S.ball = null; }
  function feed(S) {
    const C = S.C, M = C.machine, key = pick(S.r, Object.fromEntries(Object.entries(M.feeds).map(([k, v]) => [k, v.p]))), F = M.feeds[key];
    const P0 = { x: M.from[0], y: M.from[1], z: M.from[2] }, tx = lerp(F.x[0], F.x[1], S.r()), ty = -lerp(F.depth[0], F.depth[1], S.r()), sp = lerp(F.speed[0], F.speed[1], S.r());
    const a = F.elev != null ? Ph.aimShot(C, P0, { x: tx, y: ty }, sp, F.top, 0, { elev: F.elev }) : Ph.aimShot(C, P0, { x: tx, y: ty }, sp, F.top, 0);
    S.ball = Ph.launch(C, P0, a.az, a.elev, a.speed, F.top, 0); S.feedKind = key;
    S.phase = 'play'; S.lastHitter = 'O'; S.lastHitTick = S.tick; S.bounces = 0; S.serving = false; S.cord = S.netHit = false;
    for (const p of Object.values(S.pl)) { p.plan = null; p.passed = false; }
    S.log.push({ tick: S.tick, type: 'feed', kind: key });
  }

  // ---- inputs (stamped with S.tick by the caller) ----
  // { type:'keys', w,a,s,d } | { type:'toss' } | { type:'swing', ax:-1..1, power:0..1, kind:'drive'|'slice'|'lob'|'drop'|'flat' (serve: 'flat'|'slice'|'kick') }
  function input(S, ev) {
    const H = S.pl.H, C = S.C;
    if (ev.type === 'keys') { H.keys = { w: +!!ev.w, a: +!!ev.a, s: +!!ev.s, d: +!!ev.d }; return; }
    if (ev.type === 'toss') { if (S.phase === 'ready' && S.server === 'H') toss(S, H); return; }
    if (ev.type === 'swing') {
      if (H.swing) return; // one swing at a time
      const power = clamp(ev.power ?? 0.7, 0, 1);
      if (S.phase === 'ready' && S.server === 'H') { toss(S, H); return; }
      if (S.phase === 'toss' && S.server === 'H') { H.swing = { tick: S.tick, dur: C.serve.swingDur * S.kit.pickup, ax: clamp(ev.ax || 0, -1, 1), power, kind: ev.kind || 'flat', serve: true }; return; }
      if (S.phase === 'play' || S.phase === 'dead' || S.phase === 'feedwait') H.swing = { tick: S.tick, dur: swingDur(S, H, power), ax: clamp(ev.ax || 0, -1, 1), power, kind: ev.kind || 'drive' };
    }
  }
  function swingDur(S, P, power) {
    const C = S.C, kit = P.who === 'H' ? S.kit : S.oppKit, pl = P.plan;
    let d = C.hit.swingDur * kit.pickup * (0.85 + 0.3 * power);
    if (pl && pl.volley) d *= C.hit.volleyDur; else if (pl && pl.cz >= C.hit.smashZ) d *= C.hit.smashDur;
    return d;
  }

  function toss(S, P) {
    const C = S.C, s = C.serve;
    S.ball = { x: P.x + P.f * P.hand * 0.22, y: P.y + P.f * 0.35, z: s.tossZ0, vx: 0, vy: 0, vz: Math.sqrt(2 * C.g * (s.tossPeak - s.tossZ0)), wx: 0, wy: 0, wz: 0 };
    S.phase = 'toss'; S.tossTick = S.tick;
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
    const nearNet = Math.abs(P.y) < A.volleyZoneY || P.atNet, canVolley = !S.serving && nearNet;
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
      let iIdeal = gs.findIndex(c => c.vz < 0 && c.z <= A.idealZ);
      const deep = gs.findIndex(c => c.y * f < -(C.court.L + 3.5));
      if (iIdeal < 0 || (deep >= 0 && deep < iIdeal)) iIdeal = deep >= 0 ? deep : gs.length - 1;
      const order = []; for (let i = iIdeal; i < gs.length; i += 3) order.push(i); for (let i = iIdeal - 3; i >= 0; i -= 3) order.push(i);
      for (const i of order) { const c = place(gs[i]); if (c.z < A.zLo || c.z > 2.4) continue; if (c.ok) { choice = c; break; } }
      if (!choice) { let best = null; for (const g of gs) { const c = place(g); if (!best || c.dist - c.can < best.dist - best.can) best = c; } choice = best; }
    }
    if (!choice) return null;
    return { ...choice, tick: S.tick + Math.round(choice.t * C.hz), cz: choice.z, cx: choice.x, cy: choice.y };
  }

  // ---- AI shot choice (made when the AI plans its intercept) ----
  function aiIntent(S, O, plan) {
    const C = S.C, st = S.style, r = S.r, H = S.pl.H, K = C.court, f = O.f;
    const stretch = plan.ok ? clamp(plan.dist / Math.max(0.5, plan.can) - 0.55, 0, 0.45) / 0.45 * 0.6 : 1;
    const vin = plan.v; // pace at the contact point: a skidding grass ball rushes you, a clay ball sits up
    const diff = clamp(stretch + Math.max(0, vin - 13) / 16 + (plan.cz < 0.45 ? 0.25 : plan.cz > 1.8 ? 0.15 : 0) + Math.max(0, 1.0 - plan.t) * 0.8, 0, 1.3);
    const humanNet = Math.abs(H.y) < 6.5, open = -Math.sign(H.x || 1), aimW = K.W - C.ai.aimMargin;
    const width = aimW * (0.45 + 0.4 * st.aggr * (1 - Math.min(1, diff)));
    let kind = 'drive', tx = 0, ty = f * (K.L - st.depth), pace = st.pace * (1 - 0.3 * Math.min(1, diff)), top = st.top, approach = false;
    if (plan.cz >= C.hit.smashZ && plan.volley !== false) { kind = 'smash'; tx = open * width; ty = f * (K.L - 2.5); }
    else if (humanNet && r() < st.lob * 1.6) { kind = 'lob'; tx = (r() - 0.5) * 2; ty = f * (K.L - 1.6); }
    else if (humanNet) { kind = 'drive'; tx = (r() < 0.55 ? open : -open) * aimW; pace *= 1.05; ty = f * (K.L - 3.5); }
    else if (H.y * H.f < -(K.L + 1.5) && Math.abs(plan.cy) < C.ai.dropMaxY && r() < st.drop * 4 && diff < 0.5) { kind = 'drop'; tx = (r() - 0.5) * 3; ty = f * C.hit.dropDepth; }
    else if (diff > 0.95) { kind = r() < 0.5 ? 'lob' : 'slice'; tx = (r() - 0.5) * 2; ty = f * (K.L - 2.2); pace *= 0.8; }
    else {
      const zone = pick(r, { cross: 0.5, line: 0.2 + 0.2 * st.aggr, away: 0.3 });
      const sx = Math.sign(O.x || 1);
      tx = (zone === 'cross' ? -sx : zone === 'line' ? sx : open) * width;
      if (!plan.fore && r() < st.sliceBH) { kind = 'slice'; top = -1500; pace *= 0.85; }
      if (Math.abs(plan.cy) < 7.5 && diff < 0.5) { pace *= 1.08; tx = open * aimW * (0.7 + 0.3 * st.aggr); if (r() < st.netRush) approach = true; }
    }
    if (plan.volley && kind !== 'smash') { kind = 'volley'; tx = open * width; ty = f * (K.L - 2.4); pace = 0.6 * st.pace; top = -600; }
    const err = gauss(r) * st.timingSd * (1 + 1.5 * diff) / 1000;
    return { kind, tx, ty, pace, top, approach, diff, err };
  }

  // contact plane (y) for P: the AI and Scout's movement assist commit to the planned contact point; manual movement uses the body
  function contactPlane(S, P) {
    const H = S.C.hit, live = P.plan && !P.passed && (P.who === 'O' || S.setup.assist !== false);
    const y = live ? P.plan.cy + (P.who === 'H' ? (P.keys.w - P.keys.s) * 1.2 : 0) : P.y + P.f * H.ahead;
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
    if (S.phase === 'play' && S.lastHitter === 'H' && !O.plan && !O.passed && S.tick >= S.lastHitTick + Math.round(O.react * C.hz)) {
      const plan = computePlan(S, O); if (!plan) { O.passed = true; return; }
      O.plan = plan; const intent = aiIntent(S, O, plan);
      const dur = swingDur(S, O, 0.7);
      O.swing = { tick: plan.tick - Math.round(dur * C.hz) + Math.round(intent.err * C.hz), dur, ai: intent, kind: intent.kind };
    }
  }
  function humanThink(S) {
    const C = S.C, H = S.pl.H;
    if (S.phase === 'play' && S.lastHitter === 'O' && !H.plan && !H.passed && S.tick >= S.lastHitTick + Math.round(H.react * C.hz)) H.plan = computePlan(S, H) || null;
    if (S.phase === 'play' && H.plan && !H.passed && S.tick % 4 === 0) { const ct = crossTick(S, H); if (ct) H.plan.tick = ct; }
  }

  // ---- movement ----
  function movePlayer(S, P, dt) {
    const C = S.C, K = C.court;
    if (P.speed === 0) return;
    if (S.phase === 'ready' || S.phase === 'toss' || S.phase === 'between' || S.phase === 'feedwait' && P.who === 'O') { P.vx = P.vy = 0; return; }
    let tx = null, ty = null, vxDes = null, vyDes = null;
    const k = P.keys, mx = k.d - k.a, my = k.w - k.s, assist = P.who === 'O' || S.setup.assist !== false;
    const live = S.phase === 'play' && P.plan && !P.passed;
    if (P.who === 'H' && (!assist || (!live && (mx || my)))) { const n = Math.hypot(mx, my) || 1; vxDes = mx / n * P.speed * (mx || my ? 1 : 0); vyDes = my / n * P.speed * (mx || my ? 1 : 0); }
    else if (live) { tx = P.plan.px + (P.who === 'H' ? mx * 0.7 : 0); ty = P.plan.py + (P.who === 'H' ? my * 1.2 : 0); }
    else {
      const homeY = P.atNet ? P.f * -C.ai.netY : P.f * -(K.L + C.ai.recoverBehind);
      if (P.who === 'H' && Math.abs(P.y) < 7) { tx = P.x; ty = P.y; } else { tx = clamp(P.x, -1.2, 1.2) * 0.5; ty = homeY; }
    }
    if (vxDes == null) { const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy); const sp = Math.min(P.speed, Math.sqrt(2 * P.accel * d)); vxDes = d > 1e-4 ? dx / d * sp : 0; vyDes = d > 1e-4 ? dy / d * sp : 0; }
    let dvx = vxDes - P.vx, dvy = vyDes - P.vy; const dv = Math.hypot(dvx, dvy), lim = P.accel * dt;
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
    const win = s.window * (P.who === 'H' ? S.guides.window : 1);
    if (Math.abs(err) > win) { S.fb = { tick: S.tick, text: err < 0 ? 'EARLY' : 'LATE', sub: 'missed the toss · ' + Math.round(err * 1000) + ' ms' }; P.swing = null; fault(S, 'missed the ball'); return; }
    doServe(S, P, err);
  }

  // pure serve model (shared with the Rally Lab): intent + timing -> target, pace, spin, quality, scatter sigma
  function serveModel(C, o) {
    const s = C.serve, K = C.court, kit = o.kit;
    let tx = o.tx, ty = o.ty, speed = o.speed;
    if (o.isH) { tx = o.boxCx + o.ax * (K.W / 2 - 0.35); ty = o.rf * -(K.svc - lerp(s.depthMargin[0], s.depthMargin[1], o.p)); speed = kit.power * lerp(s.vMin, s.vMax, o.p); }
    let top = s.flatRpm, side = 0;
    if (o.kind === 'kick') { top = s.kickRpm * kit.spin; side = -s.kickSide * o.hand; speed *= o.isH ? 0.8 : 1; }
    else if (o.kind === 'slice') { top = s.sliceTop; side = s.sliceSide * o.hand * kit.spin; speed *= o.isH ? 0.9 : 0.95; }
    const q = clamp(1 - Math.max(0, Math.abs(o.err) - 0.02) / (s.window * 0.9), 0.3, 1);
    speed *= 0.75 + 0.25 * q;
    const sigE = (o.isH ? s.baseScatterDeg * kit.scatter * (1 + 2.5 * (1 - q)) : o.serveErr * (o.second ? 0.3 : 0.62)) * Math.pow(speed / 40, 2) * DEG;
    return { tx, ty, speed, top, side, q, sigE, sigAz: sigE * 2.5, elevDet: -s.kElev * o.err };
  }

  function doServe(S, P, err) {
    const C = S.C, s = C.serve, K = C.court, r = S.r, sw = P.swing, isH = P.who === 'H', R = S.pl[other(P.who)];
    const kit = isH ? S.kit : S.oppKit, sgn = (S.side === 'deuce' ? 1 : -1) * R.f, boxCx = sgn * K.W / 2;
    const o = { kit, isH, hand: P.hand, kind: sw.kind, p: sw.power ?? 0.8, ax: sw.ax || 0, err, boxCx, rf: R.f, serveErr: S.style.serveErr, second: S.serveNo === 2 };
    if (!isH) { const z = sw.ai.zone; o.tx = z === 'T' ? sgn * 0.35 : z === 'wide' ? sgn * (K.W - 0.45) : clamp(R.x, -K.W, K.W); o.ty = R.f * -(K.svc - 0.6 - r() * 0.4); o.speed = sw.ai.speed; }
    const m = serveModel(C, o), q = m.q;
    const P0 = { x: S.ball.x, y: S.ball.y, z: S.ball.z };
    const a = Ph.aimShot(C, P0, { x: m.tx, y: m.ty }, m.speed, m.top, m.side);
    const elev = a.elev + gauss(r) * m.sigE + m.elevDet, az = a.az + gauss(r) * m.sigAz;
    S.ball = Ph.launch(C, P0, az, elev, a.speed, m.top, m.side);
    S.lastShot = { who: P.who, kind: 'serve ' + sw.kind, speed: a.speed, rpm: Math.round(Math.hypot(m.top, m.side)), err, q, sweet: q > 0.95 };
    if (isH) S.fb = { tick: S.tick, text: Math.abs(err) <= 0.02 ? 'PERFECT' : err < 0 ? 'EARLY' : 'LATE', sub: (err >= 0 ? '+' : '') + Math.round(err * 1000) + ' ms · ' + Math.round(a.speed * 3.6) + ' km/h ' + sw.kind };
    P.anim = { tick: sw.tick, dur: sw.dur, serve: true }; P.swing = null;
    S.phase = 'play'; S.serving = true; S.lastHitter = P.who; S.lastHitTick = S.tick; S.bounces = 0; S.cord = S.netHit = false; S.shots = 1; S.touched = false;
    if (!isH && S.r() < S.style.serveVolley) P.atNet = true;
    R.plan = null; R.passed = false;
    S.log.push({ tick: S.tick, type: 'serve', who: P.who, n: S.serveNo, speed: a.speed });
  }

  function tryHit(S, prev) {
    const C = S.C, H = C.hit, B = S.ball, P = S.pl[other(S.lastHitter)];
    if (P.passed || P.speed === 0) return;
    if (S.serving && S.bounces === 0) return; // the serve must bounce
    const ycp = contactPlane(S, P);
    if (!((prev.y - ycp) * P.f > 0 && (B.y - ycp) * P.f <= 0)) return;
    P.passed = true;
    const sw = P.swing, dx = (B.x - P.x) * P.f * P.hand, adx = Math.abs(dx), z = B.z;
    if (!sw) return;
    const arrive = sw.tick + Math.round(sw.dur * C.hz), err = (arrive - S.tick) / C.hz;
    const win = H.window * (P.who === 'H' ? S.guides.window : 1);
    const say = (text, sub) => { if (P.who === 'H') S.fb = { tick: S.tick, text, sub }; };
    if (sw.tick > S.tick) { P.swing = null; say('TOO LATE', 'swing started after the ball arrived'); return; }
    if (adx < H.reachMin || adx > H.reach || z < H.zMin || z > H.zMax) { P.anim = { tick: sw.tick, dur: sw.dur, fore: dx >= 0 }; P.swing = null; say('MISSED', adx > H.reach ? 'out of reach' : z > H.zMax ? 'too high' : z < H.zMin ? 'too low' : 'too close to the body'); return; }
    if (Math.abs(err) > win) { P.anim = { tick: sw.tick, dur: sw.dur, fore: dx >= 0 }; P.swing = null; say(err < 0 ? 'EARLY' : 'LATE', 'missed · ' + (err > 0 ? '+' : '') + Math.round(err * 1000) + ' ms'); return; }
    doHit(S, P, err, dx, prev);
  }

  // pure groundstroke/volley model (shared with the Rally Lab): contact geometry + timing + intent -> target, pace, spin, deterministic
  // direction error, and the 1-sigma random scatter terms. o = { kit, isH, hand, f, fore, adx, z, err, vin, volley, kind, p, ax, ai, kTimingMul }
  function shotModel(C, o) {
    const H = C.hit, K = C.court, kit = o.kit, f = o.f, AI = o.ai, p = o.isH ? o.p : 0.7;
    let kind = o.kind;
    if (o.z >= H.smashZ && kind !== 'lob' && kind !== 'drop') kind = 'smash';
    else if (o.volley && kind !== 'drop' && kind !== 'lob') kind = 'volley';
    const zIdeal = kind === 'smash' ? 2.3 : o.volley ? 1.1 : H.zIdeal;
    const off = Math.hypot((o.adx - (o.fore ? H.d0Fore : H.d0Back)) * H.offScale.x, (o.z - zIdeal) * H.offScale.z, o.err * H.offScale.t);
    const frame = off > kit.headR, sweet = off <= kit.sweetR, q = sweet ? 1 : clamp(1 - 0.45 * (off - kit.sweetR) / (kit.headR - kit.sweetR), 0.3, 1);
    let tx, ty, speed, top, side = 0, elev = null;
    if (o.isH) { tx = o.ax * (K.W - C.ai.aimMargin); ty = f * (K.L - lerp(H.depthMargin[0], H.depthMargin[1], p)); speed = kit.power * lerp(H.vMin, H.vMax, p) + H.rebound * o.vin; }
    else { tx = AI.tx; ty = AI.ty; speed = AI.pace + H.rebound * o.vin * 0.5; }
    top = (o.isH ? H.topRpm * (0.6 + 0.6 * p) : (AI.top || H.topRpm)) * kit.spin;
    switch (kind) {
      case 'flat': top = H.flatRpm; speed *= 1.06; break;
      case 'slice': top = -H.sliceRpm * kit.spin; speed *= 0.85; side = 300 * o.hand * (o.fore ? 1 : -1); break;
      case 'lob': top = H.lobRpm * kit.spin; elev = lerp(H.lobElev[0], H.lobElev[1], o.isH ? p : 0.5); ty = f * (K.L - 1.6); break;
      case 'drop': top = -H.dropRpm * kit.spin; elev = H.dropElev; ty = f * H.dropDepth; break;
      case 'volley': top = -600; speed = 0.55 * (o.isH ? kit.power * lerp(H.vMin, H.vMax, p) : AI.pace) + 0.35 * o.vin; ty = f * (K.L - (o.isH ? lerp(3.5, 1.8, p) : 2.4)); break;
      case 'smash': top = 300; speed = H.vSmash * kit.power * (o.isH ? 0.75 + 0.25 * p : 0.9); ty = f * (K.L - 2.5); break;
    }
    if (!o.volley && kind !== 'smash') { if (o.z < 0.45) speed *= 0.7 + 0.3 * o.z / 0.45; else if (o.z > 1.8) speed *= 0.9; }
    // timing rotates the shot: early pulls across the body, late pushes (CCW = toward the hitter's left)
    const azDet = (o.fore ? 1 : -1) * o.hand * H.kTiming * (o.kTimingMul ?? 1) * -o.err;
    const sc = (o.isH ? kit.scatter : 1) * H.scatterDeg * DEG;
    speed *= 0.62 + 0.38 * q;
    if (frame) { speed *= 0.4; top = 0; side = 0; }
    return { kind, tx, ty, speed, top, side, elev, azDet, off, q, frame, sweet,
      sigAzQ: (1 - q) * sc, sigTwist: (off / kit.headR) * (o.vin / 30) * 3 * DEG / kit.stability, sigElevQ: (1 - q) * sc * 0.35,
      sigAzBase: o.isH ? 0.6 * DEG * kit.scatter : 0, sigElevBase: o.isH ? 0.25 * DEG * kit.scatter : 0 };
  }

  function doHit(S, P, err, dx, prev) {
    const C = S.C, B = S.ball, r = S.r, sw = P.swing, isH = P.who === 'H', kit = isH ? S.kit : S.oppKit, f = P.f;
    const fore = dx >= 0, vin = Math.hypot(B.vx, B.vy, B.vz), volley = S.bounces === 0, AI = isH ? null : sw.ai;
    const m = shotModel(C, { kit, isH, hand: P.hand, f, fore, adx: Math.abs(dx), z: B.z, err, vin, volley, kind: isH ? sw.kind : AI.kind, p: sw.power, ax: sw.ax, ai: AI, kTimingMul: isH ? S.guides.kTiming : 1 });
    const kind = m.kind;
    let ty = m.ty; if (!isH && kind !== 'lob' && kind !== 'drop') ty += f * -gauss(r) * S.style.depthErr * (0.5 + AI.diff) * 0.5;
    let azErr = m.azDet + gauss(r) * m.sigAzQ + gauss(r) * m.sigTwist, elevErr = gauss(r) * m.sigElevQ;
    if (!isH) { azErr += gauss(r) * S.style.err * DEG * (0.5 + 1.5 * AI.diff); elevErr += gauss(r) * S.style.err * 0.25 * DEG * (0.5 + AI.diff); }
    else { azErr += gauss(r) * m.sigAzBase; elevErr += gauss(r) * m.sigElevBase; }
    if (m.frame) { azErr += gauss(r) * 30 * DEG; elevErr += (gauss(r) * 15 + 6) * DEG; }
    const P0 = { x: B.x, y: B.y, z: B.z };
    const a = Ph.aimShot(C, P0, { x: m.tx, y: ty }, m.speed, m.top, m.side, m.elev != null ? { elev: m.elev } : null);
    S.ball = Ph.launch(C, P0, a.az + azErr, a.elev + elevErr, a.speed, m.top, m.side);
    S.lastShot = { who: P.who, kind, fore, volley, speed: a.speed, rpm: Math.round(Math.abs(m.top)), spin: m.top >= 0 ? 'topspin' : 'backspin', err, q: m.q, frame: m.frame, sweet: m.sweet, off: m.off };
    if (isH) S.fb = { tick: S.tick, text: m.frame ? 'FRAME' : Math.abs(err) <= 0.02 ? 'PERFECT' : err < 0 ? 'EARLY' : 'LATE',
      sub: (err >= 0 ? '+' : '') + Math.round(err * 1000) + ' ms · ' + (m.frame ? 'frame' : m.sweet ? 'sweet' : 'off-centre') + ' · ' + Math.round(a.speed * 3.6) + ' km/h · ' + Math.round(Math.abs(m.top)).toLocaleString('en') + ' rpm ' + (fore ? 'forehand ' : 'backhand ') + kind };
    P.anim = { tick: sw.tick, dur: sw.dur, fore, kind }; P.swing = null; P.plan = null;
    if (!isH && AI.approach) P.atNet = true;
    if (isH && Math.abs(P.y) < 7) P.atNet = true;
    S.lastHitter = P.who; S.lastHitTick = S.tick; S.bounces = 0; S.serving = false; S.cord = S.netHit = false; S.shots++; S.touched = true;
    const R = S.pl[other(P.who)]; R.plan = null; R.passed = false;
    S.log.push({ tick: S.tick, type: 'hit', who: P.who, kind, speed: a.speed, err, q: m.q });
  }

  // ---- rules ----
  function fault(S, why) {
    S.log.push({ tick: S.tick, type: 'fault', n: S.serveNo, why });
    if (S.serveNo === 1) { S.serveNo = 2; S.call = { tick: S.tick, text: 'FAULT', sub: why }; S.phase = 'between'; S.pauseUntil = S.tick + Math.round(0.9 * S.C.hz); }
    else endPoint(S, other(S.server), 'double fault', why);
  }
  function endPoint(S, winner, how, detail) {
    S.result = { winner, how, detail, shots: S.shots, tick: S.tick };
    S.call = { tick: S.tick, text: how.toUpperCase(), sub: detail || '' };
    S.phase = 'dead'; S.deadUntil = S.tick + Math.round(S.C.deadS * S.C.hz);
    S.log.push({ tick: S.tick, type: 'point', winner, how });
  }
  function onBounce(S, ev) {
    const hitter = S.lastHitter, recv = other(hitter);
    if (S.practice && hitter === 'H' && S.bounces === 0) { const c = courtCall(S, ev.x, ev.y, 'O'); if (c === 'in') endPoint(S, 'H', 'in', 'good depth ' + (S.C.court.L - Math.abs(ev.y)).toFixed(1) + ' m from the baseline'); else endPoint(S, 'O', c === 'net' ? 'net' : 'out', c); return; }
    if (S.serving && S.bounces === 0) {
      if (inServiceBox(S, ev.x, ev.y, recv)) { if (S.cord) { S.call = { tick: S.tick, text: 'LET', sub: 'replay the serve' }; S.log.push({ tick: S.tick, type: 'let' }); S.phase = 'between'; S.pauseUntil = S.tick + Math.round(0.9 * S.C.hz); return; } S.bounces = 1; return; }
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

  // ---- step ----
  function step(S) {
    const C = S.C, dt = 1 / C.hz;
    for (const P of Object.values(S.pl)) if (P.swing && !P.swing.serve && S.tick > P.swing.tick + Math.round((P.swing.dur + 0.35) * C.hz)) { P.anim = { tick: P.swing.tick, dur: P.swing.dur, fore: true }; P.swing = null; }
    aiThink(S); humanThink(S);
    movePlayer(S, S.pl.H, dt); movePlayer(S, S.pl.O, dt);
    switch (S.phase) {
      case 'ready': S.ball = handBall(S, S.pl[S.server]); break;
      case 'toss': { const z0 = S.ball.z; Ph.integrate(C, S.ball, dt); tryServe(S, z0); break; }
      case 'between': if (S.tick >= S.pauseUntil) setupServe(S); break;
      case 'feedwait': if (S.tick >= S.feedTick) feed(S); break;
      case 'play': {
        const prev = { ...S.ball }, ev = Ph.stepBall(C, S.ball, dt, S.sf);
        if (ev) { const evs = ev.also ? [ev.also, ev] : [ev];
          for (const e of evs) { if (e.type === 'cord') S.cord = true; else if (e.type === 'net') S.netHit = true; else if (e.type === 'bounce') { S.log.push({ tick: S.tick, type: 'bounce', x: e.x, y: e.y }); onBounce(S, e); if (S.phase !== 'play') break; } } }
        if (S.phase === 'play' && ev && ev.type === 'cord') { for (const P of Object.values(S.pl)) if (P.plan) P.plan = computePlan(S, P) || P.plan; }
        if (S.phase === 'play') tryHit(S, prev);
        if (S.phase === 'play') { const B = S.ball; // ball dies: rolled out, or left the area
          if ((B.z <= C.ball.r && B.vz === 0) || Math.abs(B.x) > 30 || Math.abs(B.y) > 40) { if (S.serving && S.bounces === 0) fault(S, 'out'); else if (S.bounces === 0) endPoint(S, other(S.lastHitter), S.netHit ? 'net' : 'out'); else endPoint(S, S.lastHitter, S.serving ? (S.touched ? 'service winner' : 'ace') : 'winner'); } }
        break;
      }
      case 'dead': if (S.ball) Ph.stepBall(C, S.ball, dt, S.sf); if (S.tick >= S.deadUntil) S.phase = 'over'; break;
    }
    S.tick++;
  }

  // ---- demo bot: perfect-timing Scout (tests and ?demo) ----
  function bot(S, opt) {
    opt = opt || {}; const C = S.C, H = S.pl.H, evs = [];
    if (S.phase === 'ready' && S.server === 'H' && S.tick >= (S.botReady || (S.botReady = S.tick + Math.round(0.4 * C.hz)))) evs.push({ type: 'toss' });
    if (S.phase === 'toss' && S.server === 'H' && !H.swing) {
      const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g;
      const tx = S.tick + Math.round(t * C.hz), dur = s.swingDur * S.kit.pickup;
      if (S.tick >= tx - Math.round(dur * C.hz) + Math.round((opt.errMs || 0) * C.hz / 1000)) evs.push({ type: 'swing', ax: S.side === 'deuce' ? 0.6 : -0.6, power: opt.servePower ?? 0.6, kind: S.serveNo === 1 ? 'flat' : 'kick' });
    }
    if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing && !H.passed) {
      const power = opt.power ?? 0.65, dur = swingDur(S, H, power);
      if (H.botFor !== S.lastHitTick) { H.botFor = S.lastHitTick; H.botErr = opt.rand ? gauss(opt.rand) * (opt.noiseMs || 0) : 0; } // the bot's own rng: never touches the sim's
      if (S.tick >= H.plan.tick - Math.round(dur * C.hz) + Math.round(((opt.errMs || 0) + H.botErr) * C.hz / 1000)) evs.push({ type: 'swing', ax: ((S.shots * 7) % 5 - 2) / 2.5, power, kind: opt.kind || 'drive' });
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

  const API = { rng, gauss, racquetKit, create, input, step, run, bot, computePlan, crossTick, shotModel, serveModel, swingDur, inServiceBox, courtCall, other };
  if (isNode) module.exports = API; else root.SmashSim = API;
})(this);
