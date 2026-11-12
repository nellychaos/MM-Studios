(function () { const HK = window.__ssHooks ? window.__ssHooks() : {}; if (HK !== window) { delete window.__ssHooks; Object.freeze(window.ScoutSim); } // the shared handles (src/hooks.js): window on a dev host, private on the live site
  const C0 = window.SCOUT_CFG, Sim = window.ScoutSim; const THREE_MODE = !!window.SCOUT_3D;
  const url0 = new URLSearchParams(location.search);
  let venue = url0.get('venue') || (function () { try { return localStorage.getItem('ss_venue'); } catch (e) { return null; } })() || C0.defaultVenue; if (!C0.venues[venue]) venue = C0.defaultVenue;
  { const b = url0.get('bat') || (function () { try { return localStorage.getItem('ss_bat'); } catch (e) { return null; } })(); if (b && C0.bats && C0.bats[b]) C0.batId = b; }
  let C = Sim.applyVenue(C0, venue);
  const cv = document.getElementById('c'), ctx = cv.getContext('2d', { alpha: THREE_MODE });
  const url = new URLSearchParams(location.search);
  let W, H, DPR;
  const bg = document.createElement('canvas'), bctx = bg.getContext('2d'); let bgKey = '';
  function resize() { W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; /* the canvas's own box (CSS 100%): an iOS home-screen app lays out short of the screen by the status bar, and Safari's 100vh is taller than the view */ DPR = Math.min(2, devicePixelRatio || 1); if (W * H * DPR * DPR > 2.0e6) DPR = Math.max(1, Math.sqrt(2.0e6 / (W * H)));
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); bg.width = cv.width; bg.height = cv.height; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); bgKey = ''; }
  addEventListener('resize', () => { resize(); if (typeof camBasis === 'function') camBasis(); }); resize();
  if (window.ResizeObserver) new ResizeObserver(() => { if (cv.clientWidth !== W || cv.clientHeight !== H) { resize(); if (typeof camBasis === 'function') camBasis(); } }).observe(cv); // the box can change with no resize event (an iOS home-screen app grows to the full screen after boot)
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  // share: keep the thumb pad clear of the home bar / rounded corners (safe-area insets read from CSS env())
  const SAFE = { b: 0, l: 0, t: 0, r: 0 }; { const pr = document.createElement('div'); pr.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right)'; document.body.appendChild(pr);
    const rd = () => { const cs = getComputedStyle(pr); SAFE.b = parseFloat(cs.paddingBottom) || 0; SAFE.l = parseFloat(cs.paddingLeft) || 0; SAFE.t = parseFloat(cs.paddingTop) || 0; SAFE.r = parseFloat(cs.paddingRight) || 0; }; rd(); addEventListener('resize', rd); }
  const tierIds = Object.keys(C.tiers);
  const G = { ball: 0, runs: 0, wkts: 0, log: '', onStrike: 0, S: null, foot: 'front', shift: 0, ballTrail: [], hip: { x: 0, z: 0, vx: 0, vz: 0, o: 0, sx: 99, sz: 99, so: 99 }, timeK: 1, keys: {}, pad: null, padId: null, touchUI: url0.has('touch') || ('ontouchstart' in window) || navigator.maxTouchPoints > 0, cam: { x: 0, y: 0, scale: 1 },
    tier: url.get('tier') || store('ss_tier') || C.defaultTier, assist: url.has('assist'), debug: url.has('debug'), help: url.has('nomenu') && !url.has('nohelp') && store('ss_help') !== 'seen',
    slow: false, stalk: !url.has('nostalk'), drag: null, fb: null, pred: null, swingRT: 0, perfSteps: 0 };
  { const t0 = G.touchUI; Object.defineProperty(G, 'touchUI', { get: () => HK.__ctl ? HK.__ctl.isTouch() : t0, configurable: true }); } // v24: follows the live input type (controls.js)
  if (!C.tiers[G.tier]) G.tier = C.defaultTier;
  // ---- dynamic audio (observer only; never writes to sim) ----
  const AudioAPI = (window.ScoutAudio && (window.ScoutAudio.createAudio || window.ScoutAudio.default)) || window.createScoutAudio;
  const audio = AudioAPI ? AudioAPI({ baseUrl: 'assets/audio/' }) : null;
  HK.__scoutAudio = audio;
  if (url0.has('mute') || store('ss_sound') === '0') audio && audio.setEnabled(false);
  // the daily: today's seed and attack, the same for every batter. A free innings: a fresh seed and the chosen attack. G.tier is the helper's tier.
  const seedFor = n => G.dailyCur ? (G.dailyCur.seed + n * 7919) >>> 0 : (G.seedBase ?? C.seed) + n * 7919 + tierIds.indexOf(G.tier) * 104729;
  // the bowlers change ends each over (Nelson, 2026-10-22); a Daily Field before 2026-10-23 keeps the old every-ball change, as replay.js does
  const bowlerFor = n => { const L = G.attack || C.tiers[G.tier].bowlers, k = G.dailyCur && G.dailyCur.key; const off = G.dailyCur ? 0 : ((G.seedBase ?? 0) >>> 0) % L.length; return L[(off + (!k || k >= '2026-10-23' ? Math.floor(n / 6) : n)) % L.length]; }; // free play: each innings opens with a different bowler, so a three-bowler attack all bowl across innings
  // the innings is over: its balls or wickets are used up, or a chase (the Super Over) has reached its target
  function innOver() { return G.ball >= C.ballsPerInnings || G.wkts >= C.wickets || (G.target > 0 && G.runs >= G.target); }
  // v27.3 the Super Over (Nelson: a new format): 6 balls, 2 wickets, chase a target of 13-20 set by the bowling side; C is rebuilt when the
  // ground changes, so the limits are applied again after every applyVenue
  function applyFormat() { const L = G.limits || (G.mode === 'superover' ? { balls: 6, wkts: 2 } : null); C.ballsPerInnings = L ? L.balls : C0.ballsPerInnings; C.wickets = L ? L.wkts : C0.wickets; } // a series fixture brings its own limits
  /* a new game or innings from a menu: the field is already set (it never walks in from the title's demo innings) */ function fieldHome() { HK.__fieldHome = G.S; if (G.preRoll) G.preRoll.hold = 0; } function newBall() { /* one line each: the regression clock keys Math.random by its line (tools/regress/clock.mjs), so main.js keeps its line count above the innings seed */
    if (G.ranked && G.rankedBalls > 0 && !C.nets && (innOver())) { G.rankedDone = true; return; } // this ranked innings is over: no new innings, and the log stops (replay.js); the daily's own start (G.rankedBalls 0) still resets
    if (!C.nets && (innOver())) { G.ball = 0; G.runs = 0; G.wkts = 0; G.log = ''; G.ballLog = []; G.onStrike = 0; }
    G.ballTrail = [];
    const seed = seedFor(G.ball); let bw = bowlerFor(G.ball);
    // v27.2 timing help: the daily uses the helper's level (its boards are split by helper); free innings and the nets use the higher of the
    // helper's level and the bowler's own tier level, so the Beginner bowlers stay as easy as in the Grok build (the sim's default)
    const tierAssist = b => { const F = C.assist.floor || C.assist.tier; for (const k in C.tiers) if (C.tiers[k].bowlers.includes(b)) return F[k] ?? null; return null; }; // the bowler's own tier floor (config assist.floor)
    const helpOrTier = b => (G.assistLevel == null ? null : Math.max(G.assistLevel, tierAssist(b) ?? 0));
    if ((G.mode === 'guided' && HK.__firstMatch)) { bw = 'machine'; C.netsPick = HK.__firstMatch.netsPick(C); C.assistLevel = C.assist.tier.beginner; } // v27.3 the first match (src/ui/firstmatch.js)
    else if (C.nets && G.netsUI) { bw = G.netsUI.prepare(C, G.ball, bw); G.netsUI.newBall(); if (C.assistLevel == null) C.assistLevel = helpOrTier(bw); } // v20 nets: chosen / drill delivery + assist slider (the slider wins when set)
    else { C.netsPick = null; C.assistLevel = G.dailyCur ? (G.assistLevel ?? null) : helpOrTier(bw); }
    if (!C.nets) C.fieldOver = Math.floor(G.ball / 6) + 1 + ((C.fieldSets && C.fieldSets.pick.t20OverOffset) || 0); // v25: current over -> T20 field (1-6 powerplay, 7-15 middle, 16-20 death)
    if (C.batting) C.batting.model = G.mode === 'guided' || (HK.__tutorial && HK.__tutorial.active && HK.__tutorial.active()) ? 1 : 2; // v32 batting (BATTING.md 3b); the first match and the Nets lessons still teach the model 1 controls
    G.S = Sim.create(C, seed, bw); G.predCache = {}; G.seedNow = seed; G.bwNow = bw;
    G.preRoll = HK.__preRoll = url.has('nopre') ? null : (P => ({ S: G.S, dur: P, left: P }))(runOf(bw) ?? PRE_ROLL[G.S.d && G.S.d.kind === 'spin' ? 'spin' : 'pace']); // pacing: see PRE_ROLL
    // pacing: a new ball after a shot (the camera out wide, or on the keeper) cuts back to the batter's end, as television cuts there. On that
    // frame the bowler stands at the top of his longer mark and far fielders stand nearer their marks (bowler.js, fielders.js read
    // HK.__cutS): what would take a real field 30 s happens in the cut, and the rest is walked and run where you can see it
    { const sig = G.S.fielders.map(f => f.n + ':' + Math.round(f.x0 ?? f.x) + ',' + Math.round(f.y0 ?? f.y)).join(' '); if ((sig !== G.fieldSig || G.ball % 6 === 0) && !C.nets) G.overviewS = G.S; G.fieldSig = sig; } // a new over or a new field: the ball opens on the overview
    /* (Nelson 2026-11-01, "slow down the pacing a bit so fielders can naturally get back to position, especially between overs") a hold before the run-up starts, as long as the field needs to walk back at a calm pace (fielders.js SETTLE_PACE), up to HOLD_BALL, or HOLD_OVER on a new over or a new field (the overview shows it) */ if (G.preRoll && HK.__fieldDir && HK.__fieldDir.settleNeed && !C.nets) { const d = HK.__fieldDir.settleNeed(G.S), avail = 0.84 * (G.S.releaseTick / C.hz + G.preRoll.dur); G.preRoll.hold = +Math.min(G.overviewS === G.S ? HOLD_OVER : HOLD_BALL, Math.max(0, d / SETTLE_PACE - avail)).toFixed(2); /* a new over (not an innings' first ball, the first match or the title's demo): the batters' word in the middle (src/overchat.js; chatCam) */ if (G.ball > 0 && G.ball % 6 === 0 && G.mode !== 'guided' && G.mode !== 'attract') { G.preRoll.chat = CHAT_S; G.preRoll.hold = Math.max(G.preRoll.hold, CHAT_S + CHAT_OVERVIEW); } } if (G.preRoll) G.preRoll.holdTotal = G.preRoll.hold || 0; HK.__cutS = null; if (!url.has('nopre')) { const t = camWant(), d = Math.hypot(cam.eye[0] - t.eye[0], cam.eye[1] - t.eye[1], cam.eye[2] - t.eye[2]);
      // HK.__CUT_ALWAYS: the mechanics filmstrip's fixed camera never moves, so it never cuts
      if (cam.keeper || d > 2 || HK.__CUT_ALWAYS) { cam.keeper = false; cam.eye = t.eye.slice(); cam.tgt = t.tgt.slice(); cam.fov = t.fov; cam.v = null; camBasis(); HK.__cutS = G.S; } }
    G.fb = null; if (HK.__ssCard) HK.__ssCard.shrink(); /* v26.2: the next run-up starts: card shrinks to a pill, gone at release */ if (window.ShotInput && window.ShotInput.hipReset) window.ShotInput.hipReset(G.hip); G.hip.sx = 99; if (!demo) sendHips(true); // v26: every ball starts from guard
  }
  // every input goes through here; in a ranked daily it is logged with its sim tick for a later server replay (core/CORE.md)
  function apply(ev) { if (G.S) G.S.__inN = (G.S.__inN | 0) + 1; /* the input count (fielders.js: the look ahead from the swing is used only if none came after it) */ if (((G.ranked && !G.rankedDone) || (G.dailyCur && !G.ranked && !innOver())) && G.S.phase !== 'done') G.inputs.push({ tick: G.S.tick, ball: G.ball, ms: Math.round(performance.now()), ...ev }); Sim.input(G.S, ev); }
  // X5 (mechanics, the Smash S6 proposal): a swing from the player applies at the tick of its event, less a 12 ms allowance, not at the
  // last tick already run (that put it on average 10 ms early at 60 fps and 19 ms at 30). The step loop applies it (frame()); the log
  // keeps the tick it was applied at, so replay.js replays it unchanged. Footwork and running apply at once (callers read the bat after).
  const pend = []; let inStep = false;
  function send(ev, at) { if (!G.S) return; if (ev.type !== 'swing' || inStep || !C.timeScale) return apply(ev); pend.push({ S: G.S, at: at ?? performance.now(), tick: null, ev }); }
  // the React scheme (shotinput.js reactFlick): the flick is the shot. The first match and the tutorial's lessons teach the drag, so they keep the Flick scheme
  const schemeNow = () => G.scheme === 'react' && G.mode !== 'guided' && !(HK.__tutorial && HK.__tutorial.active && HK.__tutorial.active()) ? 'react' : G.scheme === 'react' ? 'flick' : G.scheme; // the first match and the Nets lessons teach the drag
  function reactCommit(d, r) { d.react = r; G.reactLock = G.S; // the flick's swing carries the footwork (sim v28); the keys and the pad no longer move it for this ball
    if (G.hip) Object.assign(G.hip, { x: r.hips.hx, o: r.hips.open, sx: r.hips.hx, so: r.hips.open });
    G.aimAtSwing = Math.atan2(r.swing.ax, -r.swing.ay) * 180 / Math.PI; G.lastFlick = null; G.lastCell = r.cell; G.reactShow = { label: G.S && G.S.b2 && Sim.b2Stroke ? Sim.b2Stroke({ dir: Math.atan2(r.swing.ax, -r.swing.ay) * 180 / Math.PI, mode: r.info && r.info.block ? 'block' : r.swing.loft > 0 ? 'loft' : 'attack', loft: r.swing.loft }, G.S.b2.read).shot.replace(/^./, c => c.toUpperCase()) : r.label, t: performance.now(), at: d.start.slice() }; /* v32: the label is the stroke the batter will play */ G.reactInfo = r.info;
    send(r.swing, r.at); }
  HK.__sixesSend = send; // tests drive a ranked innings through the same path (replay.js checks it on the server either way)
  function predFor(hx, sw) { const q = Math.round(hx * 10) / 10, lh = !!(sw && Sim.legHoriz(C, q, sw)); const k = String(q) + (lh ? 'L' : ''); if (!G.predCache[k]) G.predCache[k] = Sim.predict(C, G.seedNow, G.bwNow, q >= 0 ? 'front' : 'back', q, lh ? sw : undefined); return G.predCache[k]; } // v22: pull/hook use their forward contact plane
  G.predFor = predFor;
  // ---- analog hips: integrated per sim tick (deterministic given recorded events) ----
  function sendHips(force) { const H = G.hip, q = C.hips.quant; const hx = Math.round(H.x / q) * q, hz = Math.round(H.z / q) * q, ho = Math.round(H.o / q) * q; if (force || hx !== H.sx || hz !== H.sz || ho !== H.so) { H.sx = hx; H.sz = hz; H.so = ho; send({ type: 'hips', hx, hz, open: ho }); G.shift = G.S ? G.S.bat.shift : hz * C.shiftMax; G.foot = hx >= 0 ? 'front' : 'back'; } }
  // v26 FOOTWORK: W/S weight + A/D shuffle (tap = one step, hold = further, feet stay), touch = Footwork pad (y weight, x shuffle).
  // Same integrator as every QA harness (ShotInput.hipStep); the hips/face follow the shuffle (A open, D closed). Locked once you swing.
  function hipTick(dt) { const k = G.keys, SIx = window.ShotInput; if (!SIx || !SIx.hipStep) return;
    const out = SIx.hipStep(C, G.hip, { w: !!(k.w || k.arrowup), s: !!(k.s || k.arrowdown), a: !!(k.a || k.arrowleft), d: !!(k.d || k.arrowright), px: G.pad ? G.pad[0] : null, py: G.pad ? -G.pad[1] : null }, G.S && G.S.phase !== 'runup', dt);
    if (out) { send({ type: 'hips', ...out }); G.shift = G.S ? G.S.bat.shift : out.hz * C.shiftMax; G.foot = out.hx >= 0 ? 'front' : 'back'; } }
  const guides = () => G.assist ? 'full' : C.tiers[G.tier].guides;
  let demo = url.has('demo');

  // ---------- 3D camera (perspective projection on 2D canvas) ----------
  // world: x = off side (+), y = along pitch (- toward bowler), z = up. Camera presets cycle with C.
  const PRESETS = [
    // v14 default: lower & tighter 3/4 so ball height reads before bounce; power-based pull-out unchanged
    { id: 'behind', label: '3/4', eye: [0.6, 17.2, 4.9], tgt: [0.05, 4.5, 0.6], fov: 40, hitEye: [0, 48, 38], hitFov: 52 },
    { id: 'high',   label: 'high 3/4',   eye: [0, 24, 15],    tgt: [0, 1, 0],   fov: 45, hitEye: [0, 45, 60], hitFov: 55 },
    { id: 'side',   label: 'square leg', eye: [-14, 8, 4.5],  tgt: [0, 4, 0.5], fov: 42, hitEye: [-55, 30, 45], hitFov: 55 },
    { id: 'broadcast', label: 'broadcast front-on', eye: [1.2, -44, 6.5], tgt: [0, 9.3, 0.9], fov: 7.5, hitEye: [0.9, -40, 34], hitFov: 50 },
    { id: 'top',    label: 'top-down',   eye: [0, 0.81, 42],  tgt: [0, 0.8, 0], fov: 40, hitEye: [0, 0.01, 150], hitFov: 50, top: true } ];
  if (url.has('camv14')) Object.assign(PRESETS[0], { eye: [0.55, 15.5, 4.6], tgt: [0.1, 6.5, 0.55], fov: 36 }); // before/after comparison
  G.camIdx = Math.max(0, PRESETS.findIndex(p => p.id === (url.get('cam') || store('ss_cam') || 'behind')));
  const cam = { eye: PRESETS[G.camIdx].eye.slice(), tgt: PRESETS[G.camIdx].tgt.slice(), fov: PRESETS[G.camIdx].fov, r: [1, 0, 0], u: [0, 0, 1], f: [0, -1, 0], k: 1 };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function camBasis() { cam.f = norm(sub(cam.tgt, cam.eye)); const rr = cross([0, 0, 1], cam.f); cam.r = Math.hypot(rr[0], rr[1]) < 1e-4 ? [1, 0, 0] : norm(rr); // +x on screen right looking toward bowler
    cam.u = cross(cam.f, cam.r); cam.k = (H / 2) / Math.tan(cam.fov * Math.PI / 360); }
  const P3 = [0, 0, 0];
  function proj(x, y, z) { const dx = x - cam.eye[0], dy = y - cam.eye[1], dz = z - cam.eye[2]; const cz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
    if (cz < 0.2) { P3[2] = -1; return P3; } const k = cam.k / cz; P3[0] = W / 2 + (dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2]) * k; P3[1] = H / 2 - (dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2]) * k; P3[2] = cz; return P3; }
  const pxPerM = cz => cam.k / cz; // screen pixels per metre at depth cz
  // 0 = soft block (stay tight on Scout), 1 = boundary power / long carry. Scales zoom-out stop distance.
  function shotCamPower(S) {
    if (C.nets) return 0.12; // v20 nets: the ball stops in the net: stay tight on the batter
    const d = S.debug || {}, v = d.exitSpeed || 0, loft = Math.abs(d.launchDeg || 0);
    const speedP = Math.max(0, Math.min(1, (v - 5) / 26));
    const loftBoost = Math.max(0, Math.min(0.25, (loft - 8) / 32));
    const dist = Math.hypot(S.ball.x, S.ball.y);
    const rangeP = Math.max(0, Math.min(1, (dist - 4) / Math.max(20, C.boundaryR - 8)));
    return Math.max(0, Math.min(1, Math.max(speedP + loftBoost * 0.5, rangeP * 0.9)));
  }
  // a ball through to the keeper (left, beaten, a miss): the camera behind the batter stands about where the keeper does, so the ball
  // went off screen and the take was never seen. Cut to a view of the take, from the stumps' line on only (the sim decides bowled at
  // that line, so a bowled ball never starts it); the two presets behind the batter only (the others already see the keeper). A cut in
  // and a cut back (frame()), as television does: a smooth pull would pass through the keeper and slips, and they would pop in at the
  // edge of the frame. Kept apart from targetCam, which stays the Grok rule (placement.test.mjs)
  function keeperCam() { const p = PRESETS[G.camIdx], S = G.S; if (HK.__CAM_OVERRIDE) return null;
    if (S && !S.hit && (p.id === 'behind' || p.id === 'high') && S.phase !== 'runup' && S.ball.y > C.stumpsY + 0.05 && !(S.result && /BOWLED/.test(S.result.how || ''))) {
      const K = S.fielders && S.fielders[0], ky = K ? K.y : C.stumpsY + 8;
      return { eye: [7, ky + 5, 3.5], tgt: [0, ky - 3, 0.8], fov: p.fov + 6, _keeper: true }; } // from the off side behind the keeper: the ball's path, the take and the batter in one frame
    return null; }
  function targetCam() { const p = PRESETS[G.camIdx], S = G.S; if (HK.__CAM_OVERRIDE) return HK.__CAM_OVERRIDE;
    if (S && S.hit) {
      const u = shotCamPower(S), B = S.ball;
      // mild pull even on blocks so soft contact reads; full hitEye only on powered shots
      const near = [p.eye[0] + (p.hitEye[0] - p.eye[0]) * 0.08, p.eye[1] + (p.hitEye[1] - p.eye[1]) * 0.1, p.eye[2] + (p.hitEye[2] - p.eye[2]) * 0.1];
      // Lateral follow tracks the ball; along-pitch follow is weak so it doesn't cancel the zoom-out.
      const followLat = 0.1 + 0.32 * u, followAlong = 0.04 + 0.12 * u;
      const cx = p.top ? 0 : B.x * followLat, cy = p.top ? 0 : B.y * followAlong;
      const eye = [near[0] + (p.hitEye[0] - near[0]) * u + cx, near[1] + (p.hitEye[1] - near[1]) * u + cy, near[2] + (p.hitEye[2] - near[2]) * u];
      const fov = p.fov + (p.hitFov - p.fov) * (0.12 + 0.88 * u);
      const tgt = [cx * 0.85, (p.top ? 0 : B.y * (0.08 + 0.2 * u)) - (p.top ? 0 : 2 + 5 * u), p.top ? 0 : 0.5 * (1 - u)];
      return { eye, tgt, fov, _pwr: u };
    }
    if (W < H && !p.top) return { eye: [p.eye[0], p.eye[1] + (p.id === 'side' ? -4 : 9), p.eye[2] + 3.5], tgt: p.tgt.slice(), fov: p.fov + 6 }; // portrait: pull back so Scout isn't huge
    return { eye: p.eye.slice(), tgt: p.tgt.slice(), fov: p.fov }; }
  // ---- the camera pass (Nelson 2026-10-25: "fix the camera work across all elements of play, especially seeing the whole field in cricket,
  // and knowing whether to run or not after making a shot"). Two layers ahead of the Grok rule (targetCam stays the rule and the fallback):
  // readCam after contact frames the question "is there a run?": the ball now, where it will be fielded, the fielder who fields it and both
  // creases, from the preset's own direction, looking down more for a ball behind the wicket (a hook, a glance, an edge to fine leg or third
  // man) so the area behind the batter is in frame. The distance is solved so every point sits inside the frame with a margin, on any screen
  // shape. overviewCam opens the first ball of each over and a ball whose field has changed (and holds while F is held before the release): the whole field from above,
  // then a cut back to the batting view for the run-up. The camera moves on a critically damped spring (frame()): it starts and stops at rest
  const CAM_W = { base: 6, read: 7.5 }, CAM_MAX = { eye: 45, eyeK: 1.2, tgt: 60, aim: 0.8, fov: 60 }; // the camera spring (rad/s): the batting views, the read view after contact; the top speeds (eye m/s, or eyeK x its distance to the target per s when high and far; target m/s; the aim's turn rad/s; fov deg/s)
  const READ = { behindDeg: 115, behindDegTall: 75, front: 34, behind: 70, tallUp: 8, fov: 50, margin: 0.12, dMin: 18, dMax: 150 }; // pitch below level (deg) in front of square and behind it, the fov, the frame margin, the distance limits (m)
  function frameOn(pts, az, pitch, fov) { // the eye, target and fov that put every point in frame, looking along azimuth az (a unit [x, y]) and down by pitch
    const cp = Math.cos(pitch), f = [az[0] * cp, az[1] * cp, -Math.sin(pitch)], r = norm(cross([0, 0, 1], f)), u = cross(f, r);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, 0], tv = Math.tan(fov * Math.PI / 360) * (1 - 2 * READ.margin), th = tv * (W / H); let d = READ.dMin;
    for (const q of pts) { const v = sub(q, c), x = Math.abs(dot(v, r)), y = Math.abs(dot(v, u)), z = dot(v, f); d = Math.max(d, x / th - z, y / tv - z); }
    d = Math.min(READ.dMax, d); return { eye: [c[0] - f[0] * d, c[1] - f[1] * d, Math.max(2, c[2] - f[2] * d)], tgt: c, fov }; }
  const presetAz = p => norm([p.tgt[0] - p.eye[0], p.tgt[1] - p.eye[1], 0]);
  const tallUp = () => (W < H ? READ.tallUp : 0); // a tall screen's read views look down more: its wide fov reached the stands and the sky
  const readFov = () => (W < H ? Math.max(READ.fov, 2 * Math.atan(Math.tan(22.5 * Math.PI / 180) * H / W) * 180 / Math.PI) : READ.fov); // a tall screen: at least 45 deg across (50 deg up gave 24 across, and a far crane)
  function viewHas(t, q, m) { const f = norm(sub(t.tgt, t.eye)), rr = cross([0, 0, 1], f), r = Math.hypot(rr[0], rr[1]) < 1e-4 ? [1, 0, 0] : norm(rr), u = cross(f, r), d = sub(q, t.eye), cz = dot(d, f);
    if (cz < 0.5) return false; const tv = Math.tan(t.fov * Math.PI / 360) * (1 - 2 * m), th = tv * (W / H); return Math.abs(dot(d, r)) / cz <= th && Math.abs(dot(d, u)) / cz <= tv; } // q inside view t with margin m
  function readCam() { const p = PRESETS[G.camIdx], S = G.S; if (HK.__CAM_OVERRIDE || !S || !S.hit || p.top || C.nets) return null;
    const plan = HK.__fieldDir && HK.__fieldDir.plan, B = S.ball, end = plan && plan.ball ? plan.ball : [B.x, B.y];
    const F = S.fielders || [], near = q => F.reduce((m, f, i) => (i && (!m || Math.hypot(f.x - q[0], f.y - q[1]) < Math.hypot(m.x - q[0], m.y - q[1])) ? f : m), null);
    const a = plan && plan.actor >= 0 && F[plan.actor] ? F[plan.actor] : near(end);
    const dir = plan && plan.ball ? Math.atan2(end[0], -(end[1] - C.stumpsY)) : Math.atan2(B.vx, -B.vy), behind = Math.abs(dir) > (W < H ? READ.behindDegTall : READ.behindDeg) * Math.PI / 180; // from straight: past this, the far-end view (a tall screen takes square too: a crane to frame point and the crease was long and fast)
    const pts = [[B.x, B.y, Math.min(12, Math.max(0.3, B.z))], [end[0], end[1], 0.3], [0, C.stumpsY, 0.6]]; if (a) pts.push([a.x, a.y, 1.2]);
    if (plan && plan.throwTo) pts.push([plan.throwTo[0], plan.throwTo[1], 0.5]); // the stumps the throw goes to (camera QA: a throw to the batter's end left the frame on a phone)
    if (!(G.camReadS === S ? G.camBehind : behind)) pts.push([0, -C.stumpsY, 0.6]); // the far crease too, in front of square (behind the wicket it would put the camera 20 m higher)
    if (G.camReadS !== S && (plan && plan.ball || S.tick - S.hit.tick > 0.05 * C.hz)) { G.camReadS = S; G.camBehind = behind; G.camSolved = false; } else if (G.camReadS !== S) return null; // the side of the wicket is chosen once, at contact: the view does not swap mid-play
    if (!G.camSolved && !G.camBehind) { const g = targetCam(); if (pts.every(q => viewHas(g, q, 0.1))) return null; G.camSolved = true; } // the batting view's own pull-out already shows it all: no move (most drives); once it does not, the read view holds
    // behind the wicket: a cut (frame()) to a high view along the batting view's own direction, looking down at the batter's end, so the
    // bowler stays up the screen and the keeper down it (Nelson 2026-10-26: the far-end view "reverses 180 degrees, which is a bit
    // disorienting"; a crane from behind the batter took 1.5 s)
    const az = presetAz(p), t = frameOn(pts, az, Math.min(80, (G.camBehind ? READ.behind : READ.front) + tallUp()) * Math.PI / 180, readFov());
    t._read = true; t._behind = G.camBehind; t._pwr = shotCamPower(S); return t; }
  /* between overs (src/overchat.js): side on to the two batters in the middle, the field crossing behind them */ function chatCam() { const p = PRESETS[G.camIdx], S = G.S, pr = HK.__preRoll; if (HK.__CAM_OVERRIDE || !S || S.hit || p.top || C.nets || S.phase !== 'runup' || !pr || pr.S !== S || !pr.chat || !(pr.hold > 0) || pr.holdTotal - pr.hold >= pr.chat) return null; const a = presetAz(p), t = frameOn([[0.35, -3.0, 0.1], [0.35, 3.0, 0.1], [0.35, 0, 2.0]], [a[1], -a[0]], 20 * Math.PI / 180, readFov()); t._chat = true; return t; } function overviewCam() { const p = PRESETS[G.camIdx], S = G.S; if (HK.__CAM_OVERRIDE || !S || S.hit || p.top || C.nets || S.phase !== 'runup') return null;
    const pr = HK.__preRoll, inPre = pr && pr.S === S && pr.left > 0, opened = G.overviewS === S && inPre && pr.dur - pr.left < 1.2; // the opening view: the first 1.2 s of the pre-roll
    if (!opened && !G.fieldKey) return null;
    const pts = (S.fielders || []).map(f => [f.x0 ?? f.x, f.y0 ?? f.y, 1]).concat([[0, C.stumpsY, 0.6], [0, -C.stumpsY, 0.6]]);
    const t = frameOn(pts, presetAz(p), 58 * Math.PI / 180, readFov()); t._overview = true; return t; }
  // settleCam: once a ball has been dead for SETTLE_S, back to the batting view (Nelson 2026-10-26: "the camera got stuck in overhead after
  // a four": the read view stayed up until the next ball was asked for). The Grok rule's pull-out after a hit stays its own; this is the
  // batting view as targetCam gives it before a hit
  const SETTLE_S = 1.6;
  function settleCam() { const p = PRESETS[G.camIdx], S = G.S; if (HK.__CAM_OVERRIDE || !S || !S.hit || S.phase !== 'done' || C.nets) return null;
    if (G.camDoneS !== S) { G.camDoneS = S; G.camDoneT = performance.now(); } if (performance.now() - G.camDoneT < SETTLE_S * 1000) return null;
    const t = W < H && !p.top ? { eye: [p.eye[0], p.eye[1] + (p.id === 'side' ? -4 : 9), p.eye[2] + 3.5], tgt: p.tgt.slice(), fov: p.fov + 6 } : { eye: p.eye.slice(), tgt: p.tgt.slice(), fov: p.fov }; t._settle = true; return t; }
  const camWant = () => keeperCam() || settleCam() || readCam() || chatCam() || overviewCam() || targetCam(); // the view the camera goes to
  function snapCam() { const t = camWant(); cam.eye = t.eye.slice(); cam.tgt = t.tgt.slice(); cam.fov = t.fov; cam.v = null; camBasis(); }
  // map a screen drag to a world ground direction around the batter (camera-relative, works for every preset)
  function dragToWorld(dx, dy) { const ox = C.batX + G.shift, oy = C.stumpsY - 1; const s0 = proj(ox, oy, 0).slice(), s1 = proj(ox + 1, oy, 0).slice(), s2 = proj(ox, oy - 1, 0).slice();
    const a = [s1[0] - s0[0], s1[1] - s0[1]], b = [s2[0] - s0[0], s2[1] - s0[1]], det = a[0] * b[1] - a[1] * b[0]; if (Math.abs(det) < 1e-6) return [dx, dy];
    const u = (dx * b[1] - dy * b[0]) / det, v = (a[0] * dy - a[1] * dx) / det; return [u, -v]; }
  // ---------- buttons ----------
  // dev toolbar (bowler/guides/cam/venue/swing/?/dbg) only with ?debug; players keep NEXT only (menus own the rest)
  function runBtns() { const S = G.S; if (!G.touchUI || !S || C.nets || !(S.hit && S.phase === 'hit' && S.run)) return []; const P = padGeom(), x0 = Math.max(W / 2 - 116, P.x + P.r + 12), w = Math.min(110, (W - x0 - 18) / 2), y = H - 52 - SAFE.b - 58; // v24: touch run calling (was keyboard-only for BACK); clear of the Footwork pad
    return [{ id: 'run', x: x0, y, w, h: 48, label: S.run.going ? 'Again' : 'Run' }, { id: 'runback', x: x0 + w + 6, y, w, h: 48, label: 'No' }]; }
  // v31 the partner's read (RUNNING.md 2.3, Sim.runRead): green "yes", amber "wait", red "no" for the run Run would start or add now. By helper:
  // Coach and Hints from contact (Coach: the Run button glows on green), Light once the fielder has the ball, Off never (shouts only)
  const READ_STEPS = 600; const READ_COL = { yes: '#3FBF6A', wait: '#F2B233', no: '#E5484D' }, READ_WORD = { yes: 'Yes', wait: 'Wait', no: 'No' };
  function runRead() { const S = G.S; if (!S || !S.hit || S.phase !== 'hit' || C.nets || !Sim.runRead) return null; const h = G.helper || 'Hints';
    if (h === 'Off' || (h === 'Light' && !S.field)) return null;
    if (G.read && G.read.S === S && S.tick - G.read.tick < 24) return G.read.r; // refreshed every 0.1 s of sim time
    /* (2026-10-31, the phone's long tasks) a read the field began at the swing is ready on the hit frame (fielders.js); else not in the contact frame, at most READ_STEPS sim steps a frame, once a frame (it is asked twice), none while the field's look ahead runs, the light off until it is ready. One line: the regression clock keys Math.random by its line (tools/regress/clock.mjs), so main.js keeps its line count above the innings seed */ if (!G.readHit || G.readHit.S !== S) G.readHit = { S, tick: S.tick }; if (!(S._gather && S._gather.done) && (S.tick === G.readHit.tick || G.readWait === S.tick || HK.__planBusy)) return null; const r = Sim.runRead(S, READ_STEPS); if (r) G.read = { S, tick: S.tick, r }; else G.readWait = S.tick; return r; }
  function buttons() { const all = buttonsAll().concat(runBtns()); if (url.has('debug')) return all; const M = HK.__scoutMenu; if (G.paused || (M && M.isBlocking && M.isBlocking())) return []; return all.filter(b => b.id === 'next' || b.id === 'run' || b.id === 'runback'); } // share: no NEXT under the menus
  function buttonsAll() { const y = H - 52 - SAFE.b, w = Math.min(86, (W - 40) / 5); const t = 58, sw = Math.min(96, (W - 20) / 4);
    const nw = Math.min(118, W * 0.32); // v27.1 a pill wide enough for 'Next ball'
    return [ { id: 'next', x: W - nw - 8, y, w: nw, h: 46, label: 'Next ball' }, { id: 'scheme', x: 6, y: t + 72, w: sw * 1.5, h: 28, label: 'Swing: ' + (G.scheme === 'flick' ? 'Flick' : 'React') + ' (K)' }, { id: 'venue', x: 12 + sw * 1.5, y: t + 36, w: sw * 1.9, h: 28, label: 'Venue: ' + C0.venues[venue].label.split(' (')[0] + ' (V)' },
      { id: 'tier', x: 6, y: t, w: sw * 1.5, h: 30, label: 'Bowler: ' + C.tiers[G.tier].label + ' ▾' }, { id: 'assist', x: 12 + sw * 1.5, y: t, w: sw * 0.9, h: 30, label: 'Guides ' + (G.assist ? 'ON' : 'auto') },
      { id: 'help', x: 18 + sw * 2.4, y: t, w: 34, h: 30, label: '?' }, { id: 'debug', x: 58 + sw * 2.4, y: t, w: 50, h: 30, label: 'dbg' }, { id: 'cam', x: 6, y: t + 36, w: sw * 1.5, h: 28, label: 'Cam: ' + PRESETS[G.camIdx].label + ' (C)' } ]; }
  function hitBtn(p) { return buttons().find(b => p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h); }
  function press(id) { if (audio) audio.ui('tap');
    if (id === 'front' || id === 'back') { G.foot = id; send({ type: 'foot', v: id }); }
    if (id === 'shiftL' || id === 'shiftR') { G.shift = Math.max(-C.shiftMax, Math.min(C.shiftMax, +(G.shift + (id === 'shiftL' ? -1 : 1) * C.shiftStep).toFixed(2))); send({ type: 'shift', v: G.shift }); }
    if (id === 'next' && G.S.phase === 'done') newBall();
    if (id === 'run' && G.S.hit) send({ type: 'run', call: 'go' }); if (id === 'runback' && G.S.hit) send({ type: 'run', call: 'back' });
    if (id === 'scheme') { G.scheme = G.scheme === 'flick' ? 'react' : 'flick'; store('ss_scheme', G.scheme); return; }
    if (id === 'venue') { const ids = Object.keys(C0.venues); venue = ids[(ids.indexOf(venue) + 1) % ids.length]; store('ss_venue', venue); const ts = C.timeScale; C = Sim.applyVenue(C0, venue); if (ts === 0) C.timeScale = 0; G.venue = venue; bgKey = ''; G.ball = C.ballsPerInnings; newBall(); }
    if (id === 'tier') { G.tier = tierIds[(tierIds.indexOf(G.tier) + 1) % tierIds.length]; store('ss_tier', G.tier); G.ball = C.ballsPerInnings; newBall(); }
    if (id === 'cam') { G.camIdx = (G.camIdx + 1) % PRESETS.length; store('ss_cam', PRESETS[G.camIdx].id); bgKey = ''; }
    if (id === 'assist') G.assist = !G.assist; if (id === 'debug') G.debug = !G.debug; if (id === 'help') G.help = !G.help;
  }
  const ptr = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // the touch stream (core/mm-studios-input.js); without it, one point per event on the handler's clock as before
  const MI = window.MMStudiosInput || { evTime: () => performance.now(), upTime: () => performance.now(), append: (pts, e, map) => { const t = performance.now(); pts.push(map(e, t)); if (pts.length > 48) pts.shift(); return t; } };
  const padGeom = () => ({ x: 74 + SAFE.l, y: H - 128 - SAFE.b, r: 52 });
  // v16 LEAVE: own gesture, never a drag. Mouse: right-click (or Space). Touch: two-finger tap. Commits: no swing afterwards.
  function canLeave() { const S = G.S; return S && !S.hit && !S.bat.swing && !S.bat.leave && (S.phase === 'runup' || S.phase === 'flight'); }
  function doLeave() { if (!canLeave()) return false; G.drag = null; send({ type: 'leave' }); G.leaveAt = performance.now(); return true; }
  cv.addEventListener('contextmenu', e => e.preventDefault());
  const touchPts = new Set();
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchPts.add(e.pointerId); if (e.button === 2) { doLeave(); e.preventDefault(); return; }
    if (e.pointerType === 'touch' && e.pointerId !== G.padId && [...touchPts].filter(id => id !== G.padId).length >= 2 && doLeave()) return; }, true);
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, e => touchPts.delete(e.pointerId), true);
  cv.addEventListener('pointerdown', e => { if (e.button === 2) return; if (HK.__scoutMenu && HK.__scoutMenu.isBlocking && HK.__scoutMenu.isBlocking()) return; const p = ptr(e); if (G.help) { G.help = false; store('ss_help', 'seen'); return; } const b = hitBtn(p); if (b) return press(b.id);
    if (G.touchUI) { const P = padGeom(); if (Math.hypot(p[0] - P.x, p[1] - P.y) < P.r * 1.4) { G.padId = e.pointerId; G.pad = [Math.max(-1, Math.min(1, (p[0] - P.x) / P.r)), Math.max(-1, Math.min(1, (p[1] - P.y) / P.r))]; cv.setPointerCapture(e.pointerId); return; } }
    if (G.S.phase === 'done') return newBall(); if (G.S.hit && G.S.phase === 'hit') { send({ type: 'run', call: 'go' }); return; } if (G.S.bat.swing || (G.drag && G.drag.id !== e.pointerId)) return; /* v24: a second finger never hijacks the shot drag */ G.drag = { id: e.pointerId, start: p, cur: p, hist: [[MI.evTime(e), p[0], p[1]]] }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (e.pointerId === G.padId) { const p = ptr(e), P = padGeom(); G.pad = [Math.max(-1, Math.min(1, (p[0] - P.x) / P.r)), Math.max(-1, Math.min(1, (p[1] - P.y) / P.r))]; return; } if (!G.drag || (G.drag.id !== undefined && G.drag.id !== e.pointerId)) return;
    // every touch sample between frames, each with its own time (core/mm-studios-input.js; phones deliver touch in bursts), kept for 0.8 s
    const h = G.drag.hist, rc = cv.getBoundingClientRect(), now = MI.append(h, e, (c, t) => [t, c.clientX - rc.left, c.clientY - rc.top], { keepMs: 800 }); G.drag.cur = [h[h.length - 1][1], h[h.length - 1][2]]; G.drag.now = now;
    if (G.S && G.S.b2 && !G.drag.react) b2Intent(G.drag); // v32: the slide is the plan; the batter shapes for it at once (sim intent)
    if (schemeNow() === 'react' && !G.drag.react && G.S && !G.S.bat.swing && !G.S.bat.leave && !G.S.hit && G.S.phase !== 'done' && SI && SI.reactFlick) { const r = SI.reactFlick(G.drag, now, siOpts()); if (r) { if (r.along) { G.drag.react = 'prepared'; release(G.drag); } else reactCommit(G.drag, r); } } }); // a flick along a drawn line plays the prepared shot now (with the flick's punch)
  cv.addEventListener('pointerup', e => { if (e.pointerId === G.padId) { G.padId = null; G.pad = null; return; } if (G.drag && G.drag.id === e.pointerId) { const d = G.drag; d.now = MI.upTime(d.hist, e); if (schemeNow() !== 'react' || (!d.react && dragVec(d).len >= 6)) release(d); else if (!d.react && G.S && G.S.b2 && !G.S.b2.sw && !G.S.hit && G.S.phase === 'flight') { send({ type: 'intent', dir: 0, mode: 'block' }); send({ type: 'swing', ax: 0, ay: -1, speed: 0.2, loft: 0, block: true, keep: true }, d.now); } G.drag = null; } }); // v32: a lift with no slide is a block // React: a drawn line plays on release (prepared); no line and no flick = no shot
  cv.addEventListener('pointercancel', e => { if (e.pointerId === G.padId) { G.padId = null; G.pad = null; } if (G.drag && G.drag.id === e.pointerId) G.drag = null; }); // v24: a cancelled pad touch no longer sticks the weight
  // v32 batting (BATTING.md 3b, input C1): touch = ready, slide = aim (short = block, past the ring = lofted), lift = swing; a flick still
  // commits at once. The slide's direction is read as reactFlick reads a flick's (the screen angle, turned to where the camera faces)
  function b2Intent(d) { const S = G.S, K = (C.batting || {}).input || {}; if (!S || !S.b2 || S.b2.sw || S.hit || S.bat.leave || S.phase === 'done') return; const v = dragVec(d); if (v.len < (K.blockPx ?? 40)) return; /* a short slide becomes a block only on the lift (release): every flick starts short */
    const cdeg = w => Math.atan2(w[0], -w[1]) * 180 / Math.PI, wrap = a => ((a + 540) % 360) - 180, upDeg = cdeg(dragToWorld(0, -1)), mir = wrap(cdeg(dragToWorld(1, 0)) - upDeg) < 0, sdeg = Math.atan2(v.ax, -v.ay) * 180 / Math.PI;
    const dir = Math.round(wrap(upDeg + (mir ? -sdeg : sdeg))), mode = v.len > (K.loftPx ?? 150) ? 'loft' : 'attack', loft = mode === 'loft' ? Math.min(1, Math.max(0.3, (v.len - (K.loftPx ?? 150)) / 80 + 0.3)) : 0, L = G.b2Last;
    if (L && L.S === S && L.mode === mode && Math.abs(L.dir - dir) < 4 && Math.abs((L.loft || 0) - loft) < 0.1) return; G.b2Last = { S, dir, mode, loft }; send({ type: 'intent', dir, mode, loft }); }
  function dragVec(d) { const dx = d.cur[0] - d.start[0], dy = d.cur[1] - d.start[1], len = Math.hypot(dx, dy); return { ax: dx, ay: dy, len, speed: Math.min(1, len / C.dragMaxPx) }; }
  // Flick scheme: the drag (start -> position ~windowMs before release) sets the base face direction + power; the flick velocity
  // in the final window steers it (up to bend * angle difference, capped). The re-aim angle and its lateness go in the swing event,
  // and the sim turns them into deterministic contact scatter (late, big changes = less control).
  function flickSteer(d, now, v) {
    const K = C.flickCtl, h = d.hist; if (h.length < 2) return null; const t0 = now - K.windowMs;
    const i0 = h.findIndex(p => p[0] >= t0), pe = h[h.length - 1]; const pb = i0 < 0 ? pe : i0 > 0 ? h[i0 - 1] : [h[0][0], d.start[0], d.start[1]]; // position at window start
    const bx = pb[1] - d.start[0], by = pb[2] - d.start[1], blen = Math.hypot(bx, by); if (blen < 6) return null;
    const dtv = Math.max(8, Math.min(K.windowMs, pe[0] - pb[0])), fxs = (pe[1] - pb[1]) / dtv * 1000, fys = (pe[2] - pb[2]) / dtv * 1000, fl = Math.hypot(fxs, fys);
    const wb = dragToWorld(bx, by), wf = fl > 1 ? dragToWorld(fxs, fys) : wb, ab = Math.atan2(wb[1], wb[0]), af = Math.atan2(wf[1], wf[0]);
    let dA = Math.atan2(Math.sin(af - ab), Math.cos(af - ab)); const s = Math.max(0, Math.min(1, (fl - K.vMin) / (K.vFull - K.vMin))) * K.bend;
    const lim = K.maxBendDeg * Math.PI / 180; let bend = Math.max(-lim, Math.min(lim, dA * s));
    // lateness: share of the direction change that happened in the last half of the window
    const mid = h.filter(p => p[0] >= now - K.windowMs / 2), pm = mid.length ? mid[0] : pe; const wm = dragToWorld(pm[1] - d.start[0], pm[2] - d.start[1]), we = dragToWorld(pe[1] - d.start[0], pe[2] - d.start[1]);
    const angM = Math.atan2(wm[1], wm[0]), angE = Math.atan2(we[1], we[0]), late2 = Math.abs(Math.atan2(Math.sin(angE - angM), Math.cos(angE - angM))), tot = Math.abs(Math.atan2(Math.sin(angE - ab), Math.cos(angE - ab))) + 1e-6;
    const late = Math.round((0.5 + 0.5 * Math.min(1, late2 / tot)) * 20) / 20;
    const a = ab + bend, adj = Math.round(Math.abs(bend) * 180 / Math.PI * 2) / 2;
    // loft in flick mode: Shift, or a fast flick straight along the aim ("punch through")
    const along = Math.cos(af - ab), loft = fl > C.flickPxPerS && along > 0.9 ? Math.min(1, (fl - C.flickPxPerS) / C.flickRangePxPerS + 0.2) : 0;
    const q = x => Math.round(x * 1000) / 1000;
    return { ax: q(Math.cos(a)), ay: q(Math.sin(a)), speed: q(Math.min(1, blen / C.dragMaxPx + K.powerAdd * Math.min(1, fl / K.vFull))), loft: q(loft), adj, late, fx: q(Math.cos(af)), fy: q(Math.sin(af)), bendDeg: Math.round(bend * 180 / Math.PI) };
  }
  // v20 shot input: shared, frame-rate-independent interpretation (shotinput.js): same code the executability QA drives
  const SI = window.ShotInput || null;
  function siOpts(extra) { const k = G.keys; return Object.assign({ C, Sim, dragToWorld, scheme: schemeNow() === 'react' ? 'flick' : schemeNow(), tier: G.tier, hx: G.S.bat.hx, hz: G.S.bat.hz, open: G.S.bat.open, loftKey: !!G.loftKey,
    keys: { w: !!(k.w || k.arrowup), s: !!(k.s || k.arrowdown), a: !!(k.a || k.arrowleft), d: !!(k.d || k.arrowright) } }, extra || {}); }
  const previewOn = () => store('ss_preview') !== '0' && ((C.inputAssist || {}).previewTiers || []).includes(G.tier);
  // the release: read at the touch's own time (d.now: the pointerup's, or the last sample's for a flick along a drawn line), and the
  // swing is stamped with it, so main.js gives it the tick of that moment (send at)
  function release(d) {
    if (SI && SI.interpret) { const now = d.now ?? performance.now(), pv = G.preview; const r = SI.interpret(d, now, siOpts({ prevCell: pv && pv.cell, prevSpeed: pv && pv.speed })); G.preview = null;
      if (r.hips && G.S.phase !== 'runup' && !G.S.b2) { send({ type: 'hips', ...r.hips }); if (G.hip) { G.hip.x = r.hips.hx; G.hip.o = r.hips.open; } } // v32: the feet are the batter's (sim.js), the slide's intent is already sent
      if (G.S.b2 && dragVec(d).len < (((C.batting || {}).input || {}).blockPx ?? 40)) send({ type: 'intent', dir: 0, mode: 'block' }); // v32: a short slide is a block
      const sw = G.S.b2 && G.S.b2.intent ? { ...r.swing, keep: true } : r.swing; G.aimAtSwing = Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI; G.lastFlick = sw.adj ? { adj: sw.adj } : null; G.lastCell = r.cell; send(sw, d.now); return; }
    const v = dragVec(d), now = d.now ?? performance.now(), h = d.hist.filter(x => now - x[0] <= C.flickWindowMs); let loft = 0;
    if (h.length >= 2) { const a = h[0], b = h[h.length - 1]; const vy = -(b[2] - a[2]) / Math.max(1, b[0] - a[0]) * 1000; if (vy > C.flickPxPerS) loft = Math.min(1, (vy - C.flickPxPerS) / C.flickRangePxPerS + 0.2); }
    if (G.loftKey) loft = 1; if (v.len < 6) { v.ax = 0; v.ay = -1; v.speed = 0; }
    if (v.len >= 6) { const w = dragToWorld(v.ax, v.ay); v.ax = w[0]; v.ay = w[1]; }
    if (G.scheme === 'flick' && v.len >= 6) { const f = flickSteer(d, now, v); if (f) { G.aimAtSwing = Math.atan2(f.ax, -f.ay) * 180 / Math.PI; G.lastFlick = f;
      send({ type: 'swing', ax: f.ax, ay: f.ay, speed: f.speed, loft: G.loftKey ? 1 : f.loft, adj: f.adj, late: f.late, fx: f.fx, fy: f.fy, scheme: 'flick' }, d.now); return; } }
    G.aimAtSwing = Math.atan2(v.ax, -v.ay) * 180 / Math.PI; G.lastFlick = null;
    send({ type: 'swing', ax: v.ax, ay: v.ay, speed: v.speed, loft }, d.now);
  }
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (k === 'f' && !e.repeat) G.fieldKey = true; // hold F before the release: the whole field (overviewCam)
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { G.keys[k] = true; e.preventDefault(); } const DEV = url.has('debug'); if (DEV && k === 'v') press('venue'); if (DEV && k === 'k') press('scheme');
    if (k === 'shift') G.loftKey = true; if (k === 'r' || (k === ' ' && G.S && G.S.hit && G.S.phase !== 'done')) { send({ type: 'run', call: 'go' }); e.preventDefault(); return; } if (k === 'b' || k === 'x') { if (G.S && G.S.hit) { send({ type: 'run', call: 'back' }); e.preventDefault(); return; } } if (k === ' ' && canLeave()) { doLeave(); e.preventDefault(); return; } if (k === ' ' || k === 'enter') press('next'); if (DEV && k === 'g') G.debug = !G.debug; if (DEV && k === 'z') G.slow = !G.slow; if (k === 'h' || k === '?') G.help = !G.help; if (DEV && k === 'u') G.assist = !G.assist; if (k === 'c') press('cam'); if (DEV && k === 'l') G.stalk = !G.stalk;
    if (DEV && k >= '1' && k <= '4') { G.tier = tierIds[+k - 1]; store('ss_tier', G.tier); G.ball = C.ballsPerInnings; newBall(); } });
  addEventListener('keyup', e => { if (e.key === 'Shift') G.loftKey = false; if (e.key.toLowerCase() === 'f') G.fieldKey = false; G.keys[e.key.toLowerCase()] = false; });
  addEventListener('blur', () => { G.keys = {}; });

  // ---------- feedback ----------
  // v19 contact feel, scaled by the collision's quality: middled = short freeze + firm camera kick; edge = tiny tick + handset buzz.
  function contactFeel(S) { const D = S.debug || {}, col = D.collide, now = performance.now(); const edge = /EDGE/.test(D.contact || ''), def = /defence/.test(D.shot || '');
    const q = def ? 0.15 : edge ? 0.25 : col ? Math.max(0, Math.min(1, (col.e / 0.5) * (D.batSpeedF || 0) * Math.min(1, (D.exitSpeed || 0) / 34))) : 0.3;
    G.hitstopUntil = now + (def ? 0 : edge ? 22 : 12 + 28 * q * q); /* a middled shot: 12 to 40 ms (was up to 70: with the sim at 0.06x the ball and the bat stopped for four frames, "slow down, then play really late", Nelson 2026-10-24) */ G.camKick = { t0: now, amp: def ? 0.004 : edge ? 0.01 : 0.006 + 0.03 * q * q, edge };
    if (navigator.vibrate && !G.attract && (!navigator.userActivation || navigator.userActivation.hasBeenActive) && (edge || q > 0.8)) try { navigator.vibrate(edge ? [14, 22, 10, 18, 6] : 18); /* QA X1: never in the demo innings behind the title, no vibrate(0) */ } catch (e) {} G.contactQ = q; }
  function makeFeedback(S) {
    const d = S.debug, sw = S.bat.swing, lines = []; let col = '#fff';
    if (!sw) lines.push(S.result && S.result.how === 'BOWLED' ? 'NO SWING' : 'LEFT');
    else if (d.timingErrMs === undefined) lines.push(sw.tick > S.releaseTick + 2 * C.hz ? 'TOO LATE' : 'SWUNG: MISSED PLANE');
    else { const e = d.timingErrMs; const t = Math.abs(e) <= 15 ? 'PERFECT' : Math.abs(e) <= 40 ? (e < 0 ? 'SLIGHTLY EARLY' : 'SLIGHTLY LATE') : (e < 0 ? 'EARLY' : 'LATE');
      lines.push(`${t}${Math.abs(e) > 15 ? ' by ' + Math.abs(e) + 'ms' : ''}`); col = Math.abs(e) <= 15 ? '#7dff8a' : Math.abs(e) <= 40 ? '#ffe066' : '#ff8a5c';
      if (d.contact) lines.push(d.contact.startsWith('miss') ? d.contact.toUpperCase() + (d.contact.includes('over') ? ': ball too high: ' + (schemeNow() === 'react' ? 'Back foot (flick across or down)' : G.touchUI ? 'Back foot (pad down)' : 'Back foot (S)') : d.contact.includes('under') ? ': ball too low: ' + (G.touchUI ? 'Front foot (pad up)' : 'Front foot (W)') : ': footwork put you off the line') : d.contact === 'SWEET' ? 'SWEET SPOT' : d.contact === 'CRAMPED' ? 'CRAMPED: no room: it followed you' : d.contact === 'EDGE' ? (d.cramped ? 'EDGE: cramped for room' : d.footwork && d.footwork.stretch > 0.3 ? 'EDGE: stretching, too far across' : 'EDGE: off the line') : `OFF THE MIDDLE (${Math.round(d.sweet * 100)}% sweet)`);
      if (d.footwork && !d.footwork.matched && Math.abs(d.footwork.faceDeg) >= 3) lines.push(`hips ${d.footwork.hips === 'neutral' ? 'square on' : d.footwork.hips} for that shot: face ${d.footwork.faceDeg < 0 ? 'closed' : 'open'} ${Math.abs(Math.round(d.footwork.faceDeg))}°`);
      if (S.hit && d.exitAngleDeg !== undefined && G.aimAtSwing !== undefined) { const off = Math.round(d.exitAngleDeg - G.aimAtSwing); if (Math.abs(off) >= 3) lines.push(`face ${Math.abs(off)}° ${off > 0 ? 'open (to off)' : 'closed (to leg)'}`); } }
    if (sw && sw.adj > 1) lines.push(`late adjust ${sw.adj >= 0 ? '+' : ''}${Math.round(sw.adj)}°${d.scatter !== undefined ? ` · control −${Math.round(d.scatter / C.flickCtl.maxScatter * 100)}%` : ''}`);
    if (S.result && /LBW/.test(S.result.how) && d.lbwShuffle) lines.push('shuffled across: pads in line');
    if (S.result && S.result.how !== 'NETS') lines.push(S.result.how + (S.result.runs ? ` +${S.result.runs}` : ''));
    G.fb = { lines, col, t: performance.now(), out: S.result && S.result.out };
  }
  function score(S) { const prac = !!C.nets; G.ball++; if (G.ranked) G.rankedBalls = (G.rankedBalls || 0) + 1; G.runs += S.result.runs; if (S.result.out && !prac) G.wkts++; G.log += S.result.out && !prac ? 'W' : S.result.runs === 0 ? '·' : String(S.result.runs); (G.ballLog = G.ballLog || []).push({ runs: S.result.runs | 0, out: !!(S.result.out && !prac) }); if (S.result.strikeRotated) G.onStrike ^= 1; makeFeedback(S); G.ballTrail = []; if (HK.__ssCard && !(HK.__tutorial && HK.__tutorial.active())) HK.__ssCard.fromBall(S, C); /* v26.2: the one per-ball card (the tutorial fills it with its own verdict) */ if (C.nets && G.netsUI) G.netsUI.afterBall(S, C); if (G.mode === 'guided' && HK.__firstMatch) HK.__firstMatch.onResult(S); if (HK.__sixesProg && !G.attract && G.mode !== 'guided') HK.__sixesProg.ball(S, G); progress(); announce(S); }
  // the live region (index.html #ss-sr): one sentence after each ball, for screen readers
  function announce(S) { const el = document.getElementById('ss-sr'); if (!el || G.attract || !S.result) return; const r = S.result, how = String(r.how || '').toLowerCase().replace(/\s*\(.*\)/, '');
    const call = r.out ? 'Out, ' + how + '.' : r.runs === 6 ? 'Six.' : r.runs === 4 ? 'Four.' : r.runs > 0 ? r.runs + (r.runs === 1 ? ' run.' : ' runs.') : (S.bat && S.bat.leave ? 'Left alone.' : 'No run.');
    const left = C.nets ? '' : ` ${Math.max(0, C.ballsPerInnings - G.ball)} balls left.`; el.textContent = `${call} Scout ${G.runs} for ${G.wkts}.${left}`; }
  // the daily record so far: if the batter leaves, the innings counts as it stands
  G.dailyRecord = res => { const T = G.dailyCur, at = G.attack || [], nm = id => (HK.__bowlerPun ? HK.__bowlerPun(id, venue) : C.bowlers[id].name), ground = { subcontinent: 'kolkata', english: 'nw8', aussie: 'mcg' }[venue] || venue, lab = { kolkata: 'Kolkata', nw8: 'London NW8', mcg: 'Melbourne' }[ground] || venue; // registry ground keys (venue3d) vs the config's ground keys
    // one entry per ball from G.ballLog (the display string cannot hold a 10 or the runs of a run-out): runs, 'W', or 'W<n>' for a wicket after n completed runs
    const log = G.ballLog && G.ballLog.length === G.ball ? G.ballLog.map(b => (b.out ? (b.runs ? 'W' + b.runs : 'W') : b.runs)) : String(res.log).split('').map(b => (b === 'W' ? 'W' : b === '\u00B7' ? 0 : +b));
    return { key: T.key, no: T.no, runs: res.runs, wkts: res.wkts, balls: log.length, ground, venueLabel: lab, bowlerName: at.map(nm).join(' and '), bat: C.batId, helper: G.helper, log, ...(res.abandoned ? { abandoned: true } : {}), ...(G.load ? { equip: G.load.equip } : {}) }; };
  function progress() { if (G.ranked && !G.attract && HK.__scoutMenu && HK.__scoutMenu.store) HK.__scoutMenu.store.progress(G.dailyRecord({ runs: G.runs, wkts: G.wkts, log: G.log })); }

  // ---------- demo bot ----------
  let plan = null;
  function demoBot(S) { if (S.tick !== 0) { if (plan && S.tick === plan.tick) send({ type: 'swing', ax: plan.ax, ay: plan.ay, speed: plan.sp, loft: url.has('demoloft') ? 1 : 0 }); return; }
    const foot = S.d.variation === 'short' ? 'back' : 'front', sp = 0.9, ax = foot === 'back' ? -1 : 0.35, ay = foot === 'back' ? -0.2 : -1, P = predFor(foot === 'front' ? 1 : -1, { ax, ay, speed: sp }), reach = foot === 'back' ? C.horiz.reach : C.vert.reach;
    plan = { tick: Math.round(P.cross.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz), ax, ay, sp }; G.foot = foot; G.shift = P.cross.x - C.batX - ax * reach; G.hip.x = foot === 'front' ? 1 : -1; G.hip.z = G.shift / C.shiftMax; send({ type: 'foot', v: foot }); send({ type: 'shift', v: G.shift }); G.aimAtSwing = Math.atan2(ax, -ay) * 180 / Math.PI; }
  if (demo) setInterval(() => { if (G.S.phase === 'done') newBall(); }, 1500);

  // v16 bowled slow-mo (presentation only: sim steps are identical, they just run slower in real time). When the ball is
  // about to hit the stumps the sim clock eases to 0.2x; after the clatter, app3d's stump physics owns the pause + ramp.
  // Only once the ball has beaten the bat (past the contact plane, S.debug.planeCrossed), never before it (BATTING.md 3a: it started 3.2 m
  // out, in front of the bat, and slowed 34 percent of balls to 0.2x while the player was timing the shot)
  function bowledSlow(S, k) { if (G.ranked) return 1; /* a ranked daily has no slow motion: a replay cannot see it */ if (!S || S.hit || S.phase !== 'flight' || !(S.debug && S.debug.planeCrossed)) return 1; const B = S.ball, dy = C.stumpsY - B.y; if (dy < 0 || dy > 3.2 || B.vy <= 0) return 1;
    const pr = Sim.projectToStumps(C, B); if (!pr || Math.abs(pr.x) > C.stumpHalfW + C.ballR || pr.z > C.stumpH + 0.02) return 1;
    if (S.bat.swing && !S.bat.swing.gram && dy > 1.4) return 1; return Math.max(0.2, k - 0.12); }
  // ---------- loop: fixed timestep with catch-up cap ----------
  let acc = 0, lastT = performance.now(); const STOP_AT = +url.get('stopat') || 0;
  // pacing (presentation only: the sim's ticks and the ranked replay are unchanged): the sim's run-up is 1.3 s, too short for a bowler's
  // run-in, the fielders' walk-in and their return to their marks, so all of it ran at fast-forward. Each new ball holds the sim at tick 0
  // for this long (sim seconds: slow motion slows it, a menu stops it) while the bowler runs in from a longer mark (bowler.js) and the
  // field walks in (fielders.js); HK.__preRoll { S, dur, left } tells the renderer. ?nopre turns it off
  const PRE_ROLL = { pace: 1.4, spin: 0.7 }, HOLD_BALL = 2.0, HOLD_OVER = 5.0, SETTLE_PACE = 3.0, CHAT_S = 3.7, CHAT_OVERVIEW = 1.3; // the hold: newBall; the batters' word: the walk-in and talk, then the overview
  const runOf = b => { const a = C.cast && C.cast[b] && C.cast[b].action; return a && a.run != null ? a.run : null; }; // a bowler's own run-in (config cast[id].action.run, DEPTH.md section 6)
  function frame(t) {
    requestAnimationFrame(frame); // the next frame is asked for first (QA): an error anywhere below costs one frame, never the game
    G.timeK = bowledSlow(G.S, G.timeK); G.lastRate = C.timeScale * (G.slow ? 0.25 : 1) * G.timeK * (t < (G.hitstopUntil || 0) ? 0.06 : 1); /* sim seconds per wall second (X5) */ const fdt = Math.min(0.1, (t - lastT) / 1000); acc += fdt * G.lastRate; lastT = t; // v19 hitstop: presentation only, sim ticks unchanged
    const S = G.S, dt = 1 / C.hz; let n = 0;
    if (G.viewer) acc = 0;
    const menuUp = G.paused || (HK.__scoutMenu && HK.__scoutMenu.isBlocking && HK.__scoutMenu.isBlocking()), menuBlock = menuUp && !G.attract; // the demo innings plays on behind the title
    if (menuBlock) acc = 0;
    { const rate = G.lastRate || 0, end = S.tick + Math.min(C.maxStepsPerFrame, Math.floor(acc / dt)), lag = Math.round(0.012 * C.hz); // X5: each queued swing gets its tick
      for (let i = pend.length - 1; i >= 0; i--) { const p = pend[i]; if (p.S !== S || S.phase === 'done') { pend.splice(i, 1); continue; }
        if (p.tick == null) { const ideal = end - Math.round(Math.max(0, t - p.at) / 1000 * rate * C.hz) - lag; p.tick = Math.max(S.tick, Math.min(end, ideal));
          if (p.ev.scheme === 'react') p.ev.back = Math.max(0, S.tick - ideal); } } // React: the flick began before the game could read it; the sim times the swing from then (sim v28, capped)
      if (menuBlock) { while (pend.length) apply(pend.shift().ev); } } // a paused game applies it now (nothing steps)
    const holdScene = !menuBlock && window.__sceneReady && !window.__sceneReady() && !url.has('nohold'); if (holdScene) { acc = 0; if (HK.__veil) HK.__veil(true); } else if (HK.__veil) HK.__veil(false); // v24: no ball is bowled until the ground is built and warm (no pop-in); the veil goes in the frame the ground is ready (its 100 ms timer in app3d.js left it over the run-up)
    { const pre = G.preRoll; if (!menuBlock && !holdScene && pre && pre.S === S && pre.left > 0 && S.phase === 'runup') { if (pre.hold > 0) pre.hold = Math.max(0, pre.hold - acc); else pre.left = Math.max(0, pre.left - acc); acc = 0; } } /* the hold first (newBall), then the run-up */ { const pre = G.preRoll, on = !!(pre && pre.S === S && pre.chat && pre.hold > 0 && pre.holdTotal - pre.hold < pre.chat); if (G.chatOn === S && !on) { G.chatOn = null; snapCam(); } else if (on) G.chatOn = S; } // the talk ends: a cut to the overview; the run-up pre-roll (PRE_ROLL)
    inStep = true; // the demo bot and the footwork tick send inside the loop: they apply at once
    while (!menuBlock && !holdScene && acc >= dt && n < C.maxStepsPerFrame) { acc -= dt; n++; if (S.phase !== 'done') { if (demo || G.attract) demoBot(S); else if (G.reactLock !== S && (!S.bat.swing || (!S.hit && S.tick - S.bat.swing.tick <= Math.round(((C.grammar || {}).openGraceS ?? 0.12) * C.hz)))) hipTick(dt); /* v20: hip-twist grace just after the swing starts */ const hadHit = !!S.hit; while (pend.length && pend[0].tick <= S.tick) apply(pend.shift().ev); Sim.step(S); if (STOP_AT && S.tick === STOP_AT) { C.timeScale = 0; acc = 0; } /* ?stopat=N: freeze on tick N (QA screenshots) */ if (S.phase === 'done') score(S); else if (!hadHit && S.hit && !G.fb) makeFeedback(S); if (!hadHit && S.hit) { S.hitAt = { x: S.ball.x, y: S.ball.y, z: S.ball.z }; S.launchAz = Math.atan2(S.ball.vx, -S.ball.vy) * 180 / Math.PI; /* the shot's direction, for the series goals (never read by the sim) */ contactFeel(S); acc = 0; break; } } }
    inStep = false;
    if (G.mode === 'guided' && HK.__firstMatch) HK.__firstMatch.tick(S);
    if (G.mode === 'guided' && !menuUp && S.phase === 'done') { if (G.guideDoneS !== S) { G.guideDoneS = S; G.guideDoneAt = performance.now(); } else if (performance.now() - G.guideDoneAt > 2200) { G.guideDoneS = null; newBall(); } } // the first match rolls on by itself (the sim tick stops when a ball is done)
    if (G.attract && S.phase === 'done' && (S.tick - (G.attractDone ?? (G.attractDone = S.tick))) > 1.6 * C.hz) { G.attractDone = null; if (innOver()) G.ball = C.ballsPerInnings; newBall(); }
    if (!menuUp && !C.nets && G.mode !== 'guided' && S.phase === 'done' && (innOver()) && HK.__scoutMenu) endOfInningsCard();
    if (n >= C.maxStepsPerFrame) acc = 0; else if (!menuBlock && !holdScene) acc += (0.5 * dt - acc) * 0.2; G.perfSteps = n; // steady steps: the remainder eases to the middle of a tick, so frame-clock noise no longer gives 3, 5, 3, 5 ticks a frame at 60 Hz (the ball and runners moved unevenly). Same ticks at the same pace (never more than half a tick from the clock)
    const tc = camWant(), view = tc._keeper ? 'keeper' : tc._settle ? 'settle' : tc._behind ? 'behind' : tc._read ? 'read' : tc._overview ? 'overview' : 'base', reduce = document.documentElement.getAttribute('data-mms-motion') === 'reduce';
    const cut = t => { cam.eye = t.eye.slice(); cam.tgt = t.tgt.slice(); cam.fov = t.fov; cam.v = null; };
    if (!!tc._keeper !== !!cam.keeper) { cam.keeper = !!tc._keeper; cut(tc); } // the keeper view: a cut in and out (app3d shows the fielders behind the stumps while cam.keeper)
    if (view === 'behind' && cam.view !== 'behind') cut(tc); // behind the wicket: a cut to the far end (readCam); the new ball cuts back
    if ((view === 'overview') !== (cam.view === 'overview')) cut(tc); // the field overview: a cut in and a cut back to the batting view (a crane back down took 2 s and was still moving at the release)
    if (view === 'settle' && cam.view !== 'settle' && Math.hypot(tc.eye[0] - cam.eye[0], tc.eye[1] - cam.eye[1], tc.eye[2] - cam.eye[2]) > 12) cut(tc); // back to the batting view: a cut from a far view, an ease from a near one
    // Reduce motion (MMStudios.access): cuts, not moves. A change of view is a cut, and the read view and the overview hold where they cut to
    const rv = view === 'base' && G.S.hit ? 'pull' : view; // the batting view's own pull-out after contact counts as a view of its own here
    if (reduce) { if (rv !== cam.rv) { cam.hold = rv !== 'base' && rv !== 'keeper' ? { eye: tc.eye.slice(), tgt: tc.tgt.slice(), fov: tc.fov } : null; cut(cam.hold || tc); } }
    else cam.hold = null;
    cam.view = view; cam.rv = rv; const want = cam.hold || tc;
    const pwr = (G.S.hit && tc._pwr !== undefined) ? tc._pwr : (G.S.hit ? shotCamPower(G.S) : 0);
    // the move: a critically damped spring on the eye, the target and the fov (it was an exponential ease, which starts at its top speed:
    // up to 3 m in the first frame of the pull-out after a shot, 221 m/s). CAM_W: rad/s, about 0.8 s to settle (the read view about 0.6 s)
    const w = view === 'read' || view === 'behind' ? CAM_W.read : CAM_W.base, X = [...cam.eye, ...cam.tgt, cam.fov], T = [...want.eye, ...want.tgt, want.fov], V = cam.v || (cam.v = [0, 0, 0, 0, 0, 0, 0]);
    let mv = 0; for (let i = 0; i < 7; i++) mv = Math.max(mv, Math.abs(T[i] - X[i]), Math.abs(V[i]) * 0.1);
    if (mv < 0.005) { for (let i = 0; i < 7; i++) { X[i] = T[i]; V[i] = 0; } }
    else { const n = Math.max(1, Math.ceil(fdt / (1 / 120))), h = fdt / n, cap = (i0, mx) => { const l = Math.hypot(V[i0], V[i0 + 1], V[i0 + 2]); if (l > mx) for (let i = i0; i < i0 + 3; i++) V[i] *= mx / l; };
      for (let j = 0; j < n; j++) { for (let i = 0; i < 7; i++) V[i] += (w * w * (T[i] - X[i]) - 2 * w * V[i]) * h; cap(0, w === CAM_W.read ? Math.max(CAM_MAX.eye, CAM_MAX.eyeK * Math.hypot(X[3] - X[0], X[4] - X[1], X[5] - X[2])) : CAM_MAX.eye); cap(3, Math.min(CAM_MAX.tgt, CAM_MAX.aim * Math.hypot(X[3] - X[0], X[4] - X[1], X[5] - X[2]))); V[6] = Math.max(-CAM_MAX.fov, Math.min(CAM_MAX.fov, V[6])); for (let i = 0; i < 7; i++) X[i] += V[i] * h; } }
    cam.eye = X.slice(0, 3); cam.tgt = X.slice(3, 6); cam.fov = X[6]; camBasis(); G.camMoving = mv >= 0.005; G.camPwr = pwr;
    draw(); fitOverlays(); placeCard(); if (audio) { try { audio.tick(S, G, C); } catch (e) { if (!G.audioErr) { G.audioErr = true; console.warn('audio tick failed (the game goes on):', e); } } }
  }

  // ---------- draw (3D) ----------
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); }
  function groundPoly(c, pts) { c.beginPath(); let started = false; for (let i = 0; i < pts.length; i += 2) { const p = proj(pts[i], pts[i + 1], 0); if (p[2] < 0) { started = false; continue; } if (!started) { c.moveTo(p[0], p[1]); started = true; } else c.lineTo(p[0], p[1]); } }
  const ring = R => { const a = []; for (let i = 0; i <= 72; i++) { const t = i / 72 * 6.2832; a.push(Math.cos(t) * R, Math.sin(t) * R); } return a; };
  const BOUND = ring(C.boundaryR), INNER = ring(27), OUTER = ring(C.boundaryR + 400), PITCH = [-1.5, -10.06, 1.5, -10.06, 1.5, 10.06, -1.5, 10.06, -1.5, -10.06];
  function seg3(c, x1, y1, z1, x2, y2, z2) { const a = proj(x1, y1, z1); if (a[2] < 0) return false; const ax = a[0], ay = a[1]; const b = proj(x2, y2, z2); if (b[2] < 0) return false; c.beginPath(); c.moveTo(ax, ay); c.lineTo(b[0], b[1]); return true; }
  function drawStatic() { // ground layer: cached when the camera is still, drawn direct (no extra copy) while it moves
    if (G.camMoving) { bgKey = ''; paintGround(ctx, true); return; }
    const key = cam.eye.join() + cam.tgt.join() + cam.fov + W + 'x' + H; if (key !== bgKey) { bgKey = key; bctx.setTransform(DPR, 0, 0, DPR, 0, 0); paintGround(bctx, false); } ctx.drawImage(bg, 0, 0, W, H);
  }
  function paintGround(c, cheap) { c.fillStyle = '#2f8a3f'; c.fillRect(0, 0, W, H); const hz = proj(cam.eye[0] + cam.f[0] * 1e5, cam.eye[1] + cam.f[1] * 1e5, 0); // horizon
    if (hz[2] > 0 && hz[1] > 0) { const sky = c.createLinearGradient(0, 0, 0, hz[1]); sky.addColorStop(0, '#8fc3e6'); sky.addColorStop(1, '#d6ecf7'); c.fillStyle = sky; c.fillRect(0, 0, W, hz[1]); }
    groundPoly(c, OUTER); c.fillStyle = '#1f6630'; c.fill(); groundPoly(c, BOUND); c.fillStyle = '#2f8a3f'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke();
    // mower stripes (cheap depth cue)
    if (!cheap) { c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1; } if (!cheap) for (let x = -55; x <= 55; x += 10) { if (seg3(c, x, -Math.sqrt(3600 - x * x), 0, x, Math.sqrt(3600 - x * x), 0)) c.stroke(); }
    groundPoly(c, INNER); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1; c.stroke();
    groundPoly(c, PITCH); c.fillStyle = '#c9b27a'; c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; for (const y of [C.stumpsY - 1.22, -C.stumpsY + 1.22]) if (seg3(c, -1.5, y, 0, 1.5, y, 0)) c.stroke();
    for (const y of [C.stumpsY, -C.stumpsY]) for (const sxw of [-1.32, 1.32]) if (seg3(c, sxw, y - 1.22, 0, sxw, y + 1.0, 0)) c.stroke();
  }
  function capsule(x, y, h, r, col, label) { // upright low-poly capsule billboard
    const b = proj(x, y, 0); if (b[2] < 0) return; const bx = b[0], by = b[1], cz = b[2]; const t = proj(x, y, h); const w = Math.max(3, r * 2 * pxPerM(cz));
    ctx.beginPath(); ctx.ellipse(bx, by, w * 0.7, w * 0.25, 0, 0, 6.2832); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
    ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(bx, by - w / 2); ctx.lineTo(t[0], t[1] + w / 2); ctx.stroke(); ctx.lineCap = 'butt';
    if (label) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, t[0], t[1] - w / 2 - 3); }
  }
  // ---- Scout: upright rabbit per official silhouette (art/refs/scout-official-silhouette.png) ----
  // built from camera-facing primitives: feet, pear body (belly + chest), short arms, narrow neck, round head, two tall floppy ears
  const SC = { col: '#FF5607', dark: '#C73F00', cream: '#F2EBE8', H: 1.45 };
  function drawScout(x, y, S) {
    let lx = cam.r[0], ly = cam.r[1]; const ll = Math.hypot(lx, ly) || 1; lx /= ll; ly /= ll; // lateral axis facing camera
    const P = (u, z) => { const p = proj(x + lx * u, y + ly * u, z); return [p[0], p[1], p[2]]; };
    const ell = (cu, cz, ru, rz, n = 18) => { ctx.beginPath(); for (let i = 0; i <= n; i++) { const t = i / n * 6.2832, p = P(cu + Math.cos(t) * ru, cz + Math.sin(t) * rz); if (p[2] < 0) return false; i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.closePath(); return true; };
    const k = pxPerM(P(0, 0.7)[2]), lw = Math.max(1, 0.015 * k), t = G.tSec || 0, swingP = S.bat.swing ? Math.min(1, (S.tick - Sim.swingStart(S.bat.swing)) / (Sim.swingTime(C, S.bat.swing, S.bat.kit) * C.hz)) : 0;
    const bob = Math.sin(t * 2.2) * 0.025 + (S.bat.swing ? Math.sin(swingP * 3.14) * 0.06 : 0);
    ctx.strokeStyle = SC.dark; ctx.lineWidth = lw; ctx.lineJoin = 'round';
    // ground shadow
    const g = P(0, 0); ctx.beginPath(); ctx.ellipse(g[0], g[1], 0.32 * k, 0.1 * k, 0, 0, 6.2832); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fill();
    // ears (behind head): tall leaf shapes, straight-ish then flopping outward near the tip (left more upright, right leans out); bob slightly
    for (const side of [-1, 1]) {
      const lean = side < 0 ? 0.55 : 1.0, flop = 0.1 * lean + bob * side;
      const cl = tt => { const bend = Math.max(0, tt - 0.6) / 0.4; return [side * (0.05 + 0.07 * lean * tt + flop * bend * bend * 1.6), 1.17 + 0.62 * tt - 0.1 * lean * bend * bend]; };
      const outer = [], inner = [];
      for (let i = 0; i <= 10; i++) { const tt = i / 10, c0 = cl(tt), c1 = cl(Math.min(1, tt + 0.05)), du = c1[0] - c0[0], dz = c1[1] - c0[1], dl = Math.hypot(du, dz) || 1, w = 0.012 + 0.055 * Math.pow(Math.sin(Math.PI * Math.min(1, tt * 1.05)), 0.8);
        outer.push([c0[0] - dz / dl * w, c0[1] + du / dl * w]); inner.push([c0[0] + dz / dl * w, c0[1] - du / dl * w]); }
      const poly = (arr, sc) => { ctx.beginPath(); arr.forEach((q, i) => { const p = P(q[0], q[1]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); };
      poly(outer.concat(inner.reverse())); ctx.fillStyle = SC.col; ctx.fill(); ctx.strokeStyle = SC.dark; ctx.lineWidth = lw; ctx.stroke();
      const cream = []; for (let i = 1; i <= 8; i++) { const tt = i / 10, c0 = cl(tt), w = 0.022 * Math.sin(Math.PI * tt); cream.push([c0[0] - w, c0[1]]); } for (let i = 8; i >= 1; i--) { const tt = i / 10, c0 = cl(tt), w = 0.022 * Math.sin(Math.PI * tt); cream.push([c0[0] + w, c0[1]]); }
      poly(cream); ctx.fillStyle = SC.cream; ctx.fill(); }
    ctx.lineCap = 'butt'; ctx.lineWidth = lw; ctx.strokeStyle = SC.dark;
    // feet
    for (const side of [-1, 1]) { if (ell(side * 0.12, 0.035, 0.1, 0.04)) { ctx.fillStyle = SC.col; ctx.fill(); ctx.stroke(); } }
    // pear body: wide round belly + narrower chest, narrow neck
    if (ell(0, 0.36, 0.25, 0.32)) { ctx.fillStyle = SC.col; ctx.fill(); ctx.stroke(); }
    if (ell(0, 0.74, 0.17, 0.2)) { ctx.fillStyle = SC.col; ctx.fill(); }
    if (ell(0, 0.34, 0.15, 0.2)) { ctx.fillStyle = 'rgba(255,214,180,.45)'; ctx.fill(); } // belly highlight
    if (ell(0, 0.93, 0.08, 0.06)) { ctx.fillStyle = SC.col; ctx.fill(); }
    // short arms at sides, reaching toward the bat handle while batting
    for (const side of [-1, 1]) { const a0 = P(side * 0.17, 0.78), a1 = P(side * 0.24 + (side > 0 ? 0.08 : 0), 0.58); ctx.lineCap = 'round'; ctx.strokeStyle = SC.dark; ctx.lineWidth = 0.075 * k + lw * 2; ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.stroke(); ctx.strokeStyle = SC.col; ctx.lineWidth = 0.075 * k; ctx.stroke(); }
    ctx.lineCap = 'butt';
    // head
    if (ell(0, 1.07, 0.16, 0.155)) { ctx.fillStyle = SC.col; ctx.fill(); ctx.strokeStyle = SC.dark; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function draw() {
    const S = G.S, gm = guides(); let kick = null;
    if (G.camKick && document.documentElement.getAttribute('data-mms-motion') === 'reduce') G.camKick = null; // Reduce motion: no camera kick (MMStudios.access)
    if (G.camKick) { const a = (performance.now() - G.camKick.t0) / 1000, K = G.camKick, d = Math.exp(-a * (K.edge ? 26 : 14)) * K.amp; if (a > 0.5) G.camKick = null; else { const w = K.edge ? 70 : 34; kick = [Math.sin(a * w) * d, 0, Math.cos(a * w * 1.3) * d * 0.7]; for (let i = 0; i < 3; i++) { cam.eye[i] += kick[i]; cam.tgt[i] += kick[i] * 0.4; } } }
    if (HK.__render3d) HK.__render3d(G, cam, C);
    if (kick) for (let i = 0; i < 3; i++) { cam.eye[i] -= kick[i]; cam.tgt[i] -= kick[i] * 0.4; }
    if (G.viewer) { ctx.clearRect(0, 0, W, H); drawHUD(S); return; }
    if (THREE_MODE) ctx.clearRect(0, 0, W, H); else drawStatic();
    // v22: the guide previews the shot being dragged. A pull/hook meets the ball C.horiz.legFwd further forward, so while the drag points
    // at one the contact box / timing ring / plane line glide (~90 ms time constant) to that forward contact point; exact once swung.
    let intent = S.bat.swing; { const a0 = !intent && G.drag ? dragVec(G.drag) : null; if (a0 && a0.len > 4) { const w = dragToWorld(a0.ax, a0.ay), l = Math.hypot(w[0], w[1]) || 1; intent = { ax: w[0] / l, ay: w[1] / l, speed: a0.speed, open: (G.hip && G.hip.o) || 0 }; } }
    const hxQ = Math.round(S.bat.hx * 10) / 10, lhT = intent && Sim.legHoriz(C, hxQ, intent) ? 1 : 0, tMs = performance.now();
    G.lhB = S.bat.swing ? lhT : (G.lhB ?? 0) + (lhT - (G.lhB ?? 0)) * (1 - Math.exp(-Math.min(200, tMs - (G.lhT0 ?? tMs)) / 90)); G.lhT0 = tMs; if (Math.abs(G.lhB - lhT) < 0.002) G.lhB = lhT;
    const P0 = predFor(S.bat.hx), lhB = G.lhB, plane0 = C.stumpsY - Sim.planeDist(C, S.bat.hx);
    let P = P0, planeY = plane0; if (lhB > 0) { const P1 = predFor(S.bat.hx, lhT ? intent : { ax: -1, ay: -0.2, speed: 0.9, gram: null }), plane1 = plane0 - (C.horiz.legFwd || 0);
      planeY = plane0 + (plane1 - plane0) * lhB; const c0 = P0.cross, c1 = P1.cross; if (lhB >= 1) P = P1; else if (c0 && c1) { const m = (a, b) => a + (b - a) * lhB; P = { ...P0, cross: { tick: m(c0.tick, c1.tick), x: m(c0.x, c1.x), y: m(c0.y, c1.y), z: m(c0.z, c1.z) } }; } }
    const now = S.tick, B = S.ball;
    // contact plane on the ground
    ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,165,0,.8)'; ctx.lineWidth = 1.5; if (seg3(ctx, -1.3, planeY, 0, 1.3, planeY, 0)) ctx.stroke(); ctx.setLineDash([]);
    // predicted path in 3D + bounce marker (full guides)
    if (gm === 'full' && !S.hit && S.tick >= S.releaseTick) { const pa = P.path; ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < pa.length; i += 6) { if (pa[i + 1] > planeY) break; const p = proj(pa[i], pa[i + 1], pa[i + 2]); if (p[2] > 0) ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3); }
      if (P.bounce) { const p = proj(P.bounce.x, P.bounce.y, 0); if (p[2] > 0) { const w = 0.3 * pxPerM(p[2]); ctx.beginPath(); ctx.ellipse(p[0], p[1], w, w * 0.35 + 1, 0, 0, 6.2832); ctx.strokeStyle = 'rgba(255,240,180,.95)'; ctx.lineWidth = 2; ctx.stroke(); } } } // a bounce behind the camera is not drawn
    if (S.bounce) { const p = proj(S.bounce.x, S.bounce.y, 0); if (p[2] > 0) { const w = 0.12 * pxPerM(p[2]) + 2; ctx.beginPath(); ctx.ellipse(p[0], p[1], w, w * 0.4, 0, 0, 6.2832); ctx.strokeStyle = 'rgba(110,55,20,.9)'; ctx.lineWidth = 1.5; ctx.stroke(); } } // behind the camera: no mark
    // aim arrow on the ground (camera-relative drag -> world direction)
    const drawing = !!G.drag && !G.drag.react && dragVec(G.drag).len > 10; // React: a line being drawn is a prepared shot (arrow and preview as Flick)
    const aim = G.drag && !G.drag.react && (schemeNow() !== 'react' || drawing) ? dragVec(G.drag) : null, sw = S.bat.swing, bcx = C.batX + G.shift; G.aimW = null;
    let aimW = null; if (aim && aim.len > 4 && !sw) { const w = dragToWorld(aim.ax, aim.ay), l = Math.hypot(w[0], w[1]) || 1; aimW = [w[0] / l, w[1] / l]; G.aimW = aimW;
      const L = 3 + aim.speed * 9; ctx.strokeStyle = `hsl(${120 - aim.speed * 120},90%,55%)`; ctx.lineWidth = 4; if (seg3(ctx, bcx, planeY, 0.02, bcx + aimW[0] * L, planeY + aimW[1] * L, 0.02)) ctx.stroke();
      const e = proj(bcx + aimW[0] * L, planeY + aimW[1] * L, 0.02); const horiz = S.bat.hx <= C.horizMaxHx && Math.abs(Math.atan2(aimW[0], -aimW[1]) * 180 / Math.PI) >= C.horiz.minAngleDeg + Math.max(0, S.bat.hx) * C.horizHxPenaltyDeg;
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(`${Math.round(aim.speed * 100)}% · ${horiz ? 'horizontal bat' : 'straight bat'}`, e[0], e[1] - 10);
      // v20 live shot preview: the shot you'd play if you let go now (same maths as release). Off at Elite or with ss_preview=0.
      if (SI && SI.preview) { G.preview = SI.preview(G.drag, performance.now(), siOpts({ prevCell: G.preview && G.preview.cell })); if (previewOn()) { ctx.font = '600 15px system-ui'; ctx.fillStyle = 'rgba(0,0,0,.45)'; const pv = G.preview, I = G.S.b2 && G.S.b2.intent, t = G.S.b2 && Sim.b2Stroke ? (I ? Sim.b2Stroke(I, G.S.b2.read).shot : dragVec(G.drag).len < ((C.batting.input || {}).blockPx ?? 40) ? 'block' : Sim.b2Stroke({ dir: Math.atan2(pv.swing.ax, -pv.swing.ay) * 180 / Math.PI, mode: 'attack' }, G.S.b2.read).shot).replace(/^./, c => c.toUpperCase()) : pv.label /* v32: the stroke the batter will play */, tw = ctx.measureText(t).width; ctx.fillRect(e[0] - tw / 2 - 8, e[1] - 46, tw + 16, 22); ctx.fillStyle = '#FFD25A'; ctx.fillText(t, e[0], e[1] - 30); } } }
    // --- depth-sorted actors ---
    const actors = [];
    const hideBehind = !S.hit && !PRESETS[G.camIdx].top && PRESETS[G.camIdx].id !== 'side';
    for (const F of S.fielders) if (!(hideBehind && F.y > C.stumpsY + 1)) actors.push({ y: F.y, x: F.x, fn: () => capsule(F.x, F.y, 1.75, 0.32, F.chase ? '#4a7cff' : '#2d4fa8', S.hit && PRESETS[G.camIdx].id !== 'behind' ? F.n : null) });
    G.tSec = performance.now() / 1000;
    const runP = Math.min(1, S.tick / S.releaseTick), byw = -C.stumpsY - 1.5 - 14 * (1 - runP); const tall = S.d.tell.armHigh && S.tick > S.releaseTick - S.d.tellS * C.hz ? (S.d.subtle ? 1.1 : 1.25) : 1;
    actors.push({ x: 0.6, y: byw, fn: () => { capsule(0.6, byw, 1.85 * tall, 0.33, S.d.kind === 'pace' ? '#b33' : '#2aa'); if (S.tick < S.releaseTick + 30) { ctx.strokeStyle = '#eee'; ctx.lineWidth = 3; if (seg3(ctx, 0.6, byw, 1.6, 0.6, byw + 0.2, 1.6 + 0.6 * tall)) ctx.stroke(); } } });
    for (const sy0 of [C.stumpsY, -C.stumpsY]) actors.push({ x: 0, y: sy0, fn: () => { ctx.strokeStyle = '#f2ead0'; ctx.lineWidth = 2; for (const dx of [-0.1, 0, 0.1]) if (seg3(ctx, dx, sy0, 0, dx, sy0, C.stumpH)) ctx.stroke(); } });
    // Scout: orange capsule with ears, stands leg side of the bat
    const scX = bcx - 0.42, scY = planeY + (S.bat.foot === 'front' ? 0.5 : 0.35);
    actors.push({ always: true, x: scX, y: scY, fn: () => { drawScout(scX, scY, S);
      // bat: blade in the swing plane, perpendicular to aim; animates from back-lift to face on release
      let fa = null; if (sw) { const p = Math.min(1, (S.tick - Sim.swingStart(sw)) / (Sim.swingTime(C, sw) * C.hz)); fa = Math.atan2(sw.ay, sw.ax) - (1 - p) * 2.2; } else if (aimW) fa = Math.atan2(aimW[1], aimW[0]);
      const horizBat = S.bat.foot === 'back' && fa !== null && Math.abs(Math.atan2(Math.cos(fa), -Math.sin(fa)) * 180 / Math.PI) >= C.horiz.minAngleDeg;
      const bz = horizBat ? C.horiz.sweet : 0.45, ang = fa === null ? -Math.PI / 2 : fa, px = -Math.sin(ang) * 0.42, py = Math.cos(ang) * 0.42;
      ctx.strokeStyle = sw ? '#fff' : '#e8d9b0'; ctx.lineWidth = Math.max(3, 0.1 * pxPerM(proj(bcx, planeY, bz)[2]));
      if (horizBat) { if (seg3(ctx, bcx - px, planeY - py, bz, bcx + px, planeY + py, bz)) ctx.stroke(); } else { if (seg3(ctx, bcx + px * 0.3, planeY + py * 0.3, 0.9, bcx - px * 0.15, planeY - py * 0.15, 0.08)) ctx.stroke(); } } });
    // ball trail (faint) + stronger contact shadow + height stalk
    const showBall = S.phase !== 'runup' || S.tick >= S.releaseTick;
    if (showBall && (S.phase === 'flight' || S.phase === 'hit')) {
      const tr = G.ballTrail; tr.push([B.x, B.y, B.z]); if (tr.length > 28) tr.shift();
      for (let i = 1; i < tr.length; i++) { const a = i / tr.length; if (seg3(ctx, tr[i - 1][0], tr[i - 1][1], tr[i - 1][2], tr[i][0], tr[i][1], tr[i][2])) { ctx.strokeStyle = `rgba(255,220,180,${(0.08 + 0.35 * a).toFixed(2)})`; ctx.lineWidth = 1 + 1.5 * a; ctx.stroke(); } }
    } else if (S.phase === 'runup') G.ballTrail = [];
    actors.push({ always: true, x: B.x, y: B.y, fn: () => { if (!showBall) return; const sh = proj(B.x, B.y, 0); if (sh[2] < 0) return; const shx = sh[0], shy = sh[1], k = pxPerM(sh[2]);
      // stronger, tighter contact shadow: darker when low so height reads
      const sw2 = Math.max(3.2, 0.13 * k * (1 + B.z * 0.18)); ctx.beginPath(); ctx.ellipse(shx, shy, sw2, sw2 * 0.42, 0, 0, 6.2832); ctx.fillStyle = `rgba(0,0,0,${Math.max(0.22, 0.72 - B.z * 0.11)})`; ctx.fill();
      const bp = proj(B.x, B.y, B.z); if (bp[2] < 0) return; if ((G.stalk || true) && B.z > 0.12) { ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.55, 0.2 + B.z * 0.12)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(bp[0], bp[1]); ctx.stroke(); }
      const r = Math.max(3, C.ballR * 2.4 * pxPerM(bp[2])); circ(ctx, bp[0], bp[1], r); ctx.fillStyle = '#d22'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1;
      if (S.phase === 'flight') { const a2 = S.d.kind === 'pace' ? S.d.tell.seamTilt * Math.PI / 180 : S.tick * 0.5 * Math.sign(S.d.tell.wrist || 0); ctx.beginPath(); ctx.moveTo(bp[0] - Math.sin(a2) * r, bp[1] - Math.cos(a2) * r); ctx.lineTo(bp[0] + Math.sin(a2) * r, bp[1] + Math.cos(a2) * r); ctx.stroke(); } } });
    for (const A of actors) { const p = proj(A.x, A.y, 0); A.d = p[2]; } actors.sort((a, b) => b.d - a.d); if (!THREE_MODE) for (const A of actors) if (A.d > 4 || A.always) A.fn(); // skip actors right under the lens (keeper/slip behind camera)
    // contact box at the correct height + timing ring (screen space)
    const menuUp = G.paused || !!(HK.__scoutMenu && HK.__scoutMenu.isBlocking && HK.__scoutMenu.isBlocking()) || !!(HK.__tutorial && HK.__tutorial.blocking && HK.__tutorial.blocking()); // v26.1: the tutorial lesson menu / learn card are modal too // v26: no gameplay HUD behind the title / pause / any menu
    const showZone = !menuUp && !S.hit && P.cross && (gm === 'full' ? S.tick >= S.releaseTick - 0.4 * C.hz : gm === 'zone' ? B.bounced : false);
    if (showZone) { const c0 = proj(P.cross.x, planeY, P.cross.z); if (c0[2] > 0) { const zx = c0[0], zy = c0[1], hs = Math.max(8, 0.16 * pxPerM(c0[2]));
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2; ctx.strokeRect(zx - hs, zy - hs, hs * 2, hs * 2); ctx.setLineDash([2, 3]); const g0 = proj(P.cross.x, planeY, 0); ctx.beginPath(); ctx.moveTo(zx, zy + hs); ctx.lineTo(g0[0], g0[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd34d'; ctx.font = '11px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`contact ${P.cross.z.toFixed(1)}m high`, zx + hs + 6, zy - 4);
      if (!sw) { const spd = aim ? aim.speed : 0.7, ic = S.b2 && Sim.idealCommit ? Sim.idealCommit(S) : null, tRem = ic != null ? (ic - now) / C.hz /* v32: the tick the swing should start (sim.js) */ : (P.cross.tick - now) / C.hz - (schemeNow() === 'react' && !drawing ? Sim.swingTime(C, { react: true }, S.bat.kit) : Sim.swingDur(C, spd, S.bat.kit)); // the bat's own swing time (mechanics X1)
        if (tRem > -0.15) { const r = hs + 4 + Math.max(0, tRem) * 160, good = Math.abs(tRem) < (S.d.kind === 'pace' ? C.timingSigmaPace : C.timingSigmaSpin) * (1 + Sim.assistOf(C, S.d.bowler).timing) * 0.6; // green = 0.6 x the helper's assisted spread, as the sim judges it
          ctx.strokeStyle = good ? '#7dff8a' : 'rgba(255,255,255,.9)'; ctx.lineWidth = good ? 4 : 2; circ(ctx, zx, zy, r); ctx.stroke(); if (good) { ctx.fillStyle = '#7dff8a'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText('RELEASE!', zx, zy - r - 6); } } } } }
    if (!menuUp && (G.scheme === 'flick' || drawing) && G.drag && G.drag.hist.length > 1 && !sw) { const now = performance.now(), h = G.drag.hist.filter(p => now - p[0] <= C.flickCtl.windowMs * 1.6); // subtle flick trail (last ~window)
      for (let i = 1; i < h.length; i++) { const a = 1 - (now - h[i][0]) / (C.flickCtl.windowMs * 1.6); ctx.strokeStyle = `rgba(255,214,90,${(0.15 + 0.6 * a).toFixed(2)})`; ctx.lineWidth = 1 + 3 * a; ctx.beginPath(); ctx.moveTo(h[i - 1][1], h[i - 1][2]); ctx.lineTo(h[i][1], h[i][2]); ctx.stroke(); } }
    // React: a ready ring under the thumb (with the shot map on the helped tiers), then the shot the flick chose
    if (!menuUp && schemeNow() === 'react') { const now = performance.now(), d = G.drag;
      if (d && !d.react && !drawing && !sw && !S.bat.leave && !S.hit) { const [x, y] = d.start, pulse = 0.5 + 0.5 * Math.sin(now / 160);
        ctx.strokeStyle = `rgba(255,255,255,${(0.55 + 0.35 * pulse).toFixed(2)})`; ctx.lineWidth = 2; circ(ctx, x, y, 16 + 3 * pulse); ctx.stroke();
        if (previewOn()) { ctx.font = '600 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          for (const [deg, t] of [[0, 'Drive'], [40, 'Cover'], [-40, 'On side'], [90, 'Cut'], [-90, 'Pull'], [-140, 'Hook'], [140, 'Late cut']]) { const r = deg * Math.PI / 180, R = 62, lx = x + Math.sin(r) * R, ly = y - Math.cos(r) * R;
            const tw = ctx.measureText(t).width; ctx.fillStyle = 'rgba(10,8,5,.55)'; ctx.fillRect(lx - tw / 2 - 5, ly - 9, tw + 10, 18); ctx.fillStyle = '#F2EBE8'; ctx.fillText(t, lx, ly); }
          ctx.textBaseline = 'alphabetic'; } }
      const rs = G.reactShow; if (rs && now - rs.t < 900) { const a = 1 - (now - rs.t) / 900; ctx.font = '800 17px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = `rgba(255,214,90,${a.toFixed(2)})`; ctx.fillText(rs.label, rs.at[0], rs.at[1] - 28); } }
    if (!menuUp && aim && aim.len > 4 && !sw) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; circ(ctx, G.drag.start[0], G.drag.start[1], 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(G.drag.start[0], G.drag.start[1]); ctx.lineTo(G.drag.cur[0], G.drag.cur[1]); ctx.stroke(); }
    HK.__ssHudShown = !menuUp; if (menuUp) { drawHUD(S); return; } // the DOM scorebug hides itself under menus; nothing else is drawn over the menu backdrop
    drawTell(S); drawCoach(S); drawHUD(S); drawFeedback(); drawHips(S); if (G.mode === 'guided' && HK.__firstMatch) HK.__firstMatch.draw(ctx, S, performance.now() / 1000, W, H); if (G.debug) drawDebug(S);
    const rd = runRead(); ctx.textAlign = 'center'; for (const b of buttons()) { const on = (b.id === 'next' && S.phase === 'done') || (b.id === 'assist' && G.assist) || (b.id === 'debug' && G.debug) || (b.id === 'run' && rd && rd.call === 'yes' && G.helper === 'Coach'); // v27.1 the MM Studios pill: orange with Easter Brown text when it is the action, else a dark plate with a cream line
      const r = b.h / 2; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(b.x, b.y, b.w, b.h, r); else ctx.rect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = on ? '#FF5408' : 'rgba(10,8,5,.78)'; ctx.fill(); if (!on) { ctx.strokeStyle = 'rgba(242,235,232,.22)'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = on ? '#0A0805' : '#F2EBE8'; ctx.font = (b.h > 40 ? '800 15px' : '600 12px') + " 'MMS Inter', Inter, system-ui, sans-serif"; ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + (b.h > 40 ? 5 : 4));
      if (b.id === 'run' && rd) { ctx.beginPath(); ctx.arc(b.x + 16, b.y + b.h / 2, 6, 0, Math.PI * 2); ctx.fillStyle = READ_COL[rd.call]; ctx.fill(); } } // the partner's light
    if (G.help) drawHelp();
  }
  // v26.1 LAYOUT: commentary / result / coach-tip boxes get a reserved slot that never overlaps a control. Controls = the Footwork pad
  // (with its labels + state chip), the NEXT / RUN / BACK buttons and the drag area round Scout. Each box keeps its CSS anchor when it
  // fits; otherwise it moves to the free vertical slot in its column (then sideways), with max-height + scrolling, so long text wraps and
  // scrolls instead of growing over the controls. Safe areas are part of the free space. HK.__ssControlRects / __ssOverlayRects for QA.
  function controlRects() { const S = G.S, out = []; if (!S) return out; const M = HK.__scoutMenu;
    if (G.paused || (M && M.isBlocking && M.isBlocking()) || (HK.__tutorial && HK.__tutorial.blocking && HK.__tutorial.blocking())) return out;
    const touch = G.touchUI, P = touch ? padGeom() : { x: 66 + SAFE.l, y: H - 100 - SAFE.b, r: 44 };
    out.push({ id: 'pad', x0: Math.max(0, Math.min(4, P.x - P.r - 44)), y0: P.y - P.r - 46, x1: Math.max(P.x + P.r + 48, 184), y1: Math.min(H, P.y + P.r + 46) }); // QA X7: the labels above and below the pad ('FOOTWORK · locked') are part of it
    for (const b of buttons()) out.push({ id: b.id, x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h });
    for (const [id, sel] of [['pause', '#ss-pause-fab']]) { const e = document.querySelector(sel); if (e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') { const r = e.getBoundingClientRect(); if (r.width) out.push({ id, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }); } }
    { const sh = S.bat.shift || 0, f = proj(C.batX + sh, C.stumpsY, 0), h = proj(C.batX + sh, C.stumpsY, 1.75);
      if (f[2] > 0 && h[2] > 0) { const cx = (f[0] + h[0]) / 2, hw = Math.max(60, Math.abs(f[1] - h[1]) * 0.45); out.push({ id: 'drag', x0: cx - hw, y0: Math.min(f[1], h[1]) - 20, x1: cx + hw, y1: Math.max(f[1], h[1]) + 24 }); } }
    return out; }
  HK.__ssControlRects = () => controlRects();
  // v26.2 PROTECTED CORRIDOR: the screen rect of the pitch from the batter's crease to the bowler's stumps plus the bowler's run-up, sliced
  // along the pitch (x ±1.5 m, 0 .. ball-flight height) so a perspective view is covered tightly. No overlay may sit on it.
  function corridorRects() { const S = G.S; if (!S || !window.SixesPlacement) return []; const M = HK.__scoutMenu; if (G.paused || (M && M.isBlocking && M.isBlocking())) return [];
    return window.SixesPlacement.corridor(proj, C, W, H); } // the corridor's slices live in src/ui/placement.js (one copy, under test)
  HK.__ssCorridorRects = () => corridorRects();
  const protectedRects = () => controlRects().concat(corridorRects());
  // the broadcast HUD (scorebug rows, speed panel) is also off-limits for the small chips (tally / nets options / lesson chip)
  function hudRects() { const out = []; for (const sel of ['#ss-hud .hud-bug', '#ss-hud .hud-line2', '#ss-bc .bc-speed']) for (const e of document.querySelectorAll(sel)) { if (getComputedStyle(e).display === 'none') continue; const q = e.getBoundingClientRect(); if (q.width > 0 && q.height > 0) out.push({ id: 'hud', x0: q.left, y0: q.top, x1: q.right, y1: q.bottom }); } return out; }
  HK.__ssProtectedRects = protectedRects;
  // v26.2 the ONE per-ball card, bottom-right: lowest free slot of the right-hand column below the corridor, above NEXT / RUN / BACK and the
  // safe area, clear of the pad and drag area. Never in the top band or centre. Drops rows (tip, then icons) rather than grow; fixed width.
  let cardKey = '';
  function placeCard() { const K = HK.__ssCard; if (!K) return; const el = K.el, S = G.S, M = HK.__scoutMenu;
    const blocked = G.paused || (M && M.isBlocking && M.isBlocking()) || (HK.__tutorial && HK.__tutorial.blocking && HK.__tutorial.blocking());
    if (S && K.state() !== 'hidden' && (S.phase === 'flight' || S.phase === 'hit')) K.hide(); // released: the ball and bowler own the view
    el.style.visibility = blocked ? 'hidden' : '';
    if (K.state() === 'hidden' || blocked) { cardKey = ''; return; }
    const z = parseFloat(getComputedStyle(el).zoom) || 1; // Larger text zooms the card to 1.25: its own left, top and width scale too, so they are written as screen px / z
    const prot = protectedRects(), key = W + 'x' + H + 'z' + z + K.state() + el.innerHTML.length + prot.map(c => Math.round(c.x0) + ',' + Math.round(c.y0) + ',' + Math.round(c.x1) + ',' + Math.round(c.y1)).join(';');
    if (key === cardKey) return; cardKey = key; const m = 8, right = W - SAFE.r - m;
    const topMin = Math.max(fitTopMin || 0, SAFE.t + 6, H * (W > H ? 0.34 : 0.42));
    el.classList.remove('tight', 'tighter'); el.style.width = ''; el.style.maxHeight = '';
    const padR = (prot.find(c => c.id === 'pad') || { x1: 0 }).x1, natW = parseFloat(getComputedStyle(el).width) * z, fitW = right - padR - m; // prefer a width that clears the pad's column, so the card can sit low (above NEXT)
    for (const wcap of [...new Set([fitW >= 160 ? Math.min(natW, fitW) : natW, Math.min(natW, 172), Math.min(natW, 150)])]) { el.style.width = (wcap / z) + 'px';
      const cw = Math.min(el.offsetWidth * z, right - SAFE.l - m), x0 = right - cw, slots = freeSlots(prot, x0, right, topMin).sort((a, b) => b[1] - a[1]);
      for (const cls of ['', 'tight', 'tighter']) { el.classList.remove('tight', 'tighter'); if (cls) el.classList.add(cls); if (cls === 'tighter') el.classList.add('tight'); const h = el.offsetHeight * z;
        const s = slots.find(q => q[1] - q[0] >= h); if (s) { el.style.left = (x0 / z) + 'px'; el.style.top = ((s[1] - h) / z) + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.width = (cw / z) + 'px'; return; } } }
    // nothing free (tiny window): smallest form, bottom-right above the safe area, height-clamped
    el.classList.add('tight', 'tighter'); el.style.top = 'auto'; el.style.left = 'auto'; el.style.right = ((SAFE.r + m) / z) + 'px'; el.style.bottom = ((SAFE.b + 60) / z) + 'px'; }
  // free vertical intervals in the column [x0, x1]: from the top inset (below the scorebug) to the bottom safe edge, minus blocking controls
  function freeSlots(ctl, x0, x1, topMin) { const m = 8, lo = topMin, hi = H - SAFE.b - 6, blk = ctl.filter(c => c.x1 > x0 - m && c.x0 < x1 + m).map(c => [c.y0 - m, c.y1 + m]).sort((a, b) => a[0] - b[0]);
    const out = []; let y = lo; for (const [a, b] of blk) { if (a > y) out.push([y, Math.min(a, hi)]); y = Math.max(y, b); } if (y < hi) out.push([y, hi]); return out.filter(s => s[1] - s[0] > 0); }
  function pickSlot(slots, pref, need) { let best = null; for (const s of slots) { if (pref >= s[0] && pref <= s[1] && s[1] - pref >= Math.min(need, 90)) return [pref, s[1]]; }
    for (const s of slots) { const st = Math.max(s[0], Math.min(pref, s[1] - need)); if (s[1] - st >= need) return [st, s[1]]; if (!best || s[1] - s[0] > best[1] - best[0]) best = s; } return best; }
  const FIT_SEL = '#ss-tut .bar, #ss-nets .tally, #ss-nets .ctl:not(.open)', fitKey = new WeakMap(); let fitTopMin = 0;
  function fitOverlays() { const ctl = protectedRects().concat(hudRects()), ck = W + 'x' + H + ':' + ctl.map(c => c.id + Math.round(c.x0) + ',' + Math.round(c.y0) + ',' + Math.round(c.x1) + ',' + Math.round(c.y1)).join(';');
    const hud = document.getElementById('ss-hud'), hr = hud && getComputedStyle(hud).display !== 'none' ? hud.getBoundingClientRect() : null; fitTopMin = Math.max(SAFE.t + 6, hr && hr.height ? Math.min(hr.bottom, H * 0.3) : 0);
    for (const el of document.querySelectorAll(FIT_SEL)) { if (getComputedStyle(el).display === 'none') continue; const key = ck + '|' + el.innerHTML.length + '|' + el.className; if (fitKey.get(el) === key) continue; fitKey.set(el, key); fitOne(el, ctl); } }
  function fitOne(el, ctl) { const st = el.style; for (const k of ['top', 'bottom', 'left', 'right', 'width', 'maxHeight', 'transform', 'overflowY']) st[k] = '';
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el), bottomAnch = cs.top === 'auto' || (cs.bottom !== 'auto' && parseFloat(cs.bottom) < parseFloat(cs.top)), z = parseFloat(cs.zoom) || 1, need = Math.min(el.scrollHeight * z, H), m = 8; // z: Larger text zooms some panels; positions are written as screen px / z
    const clash = (x0, y0, x1, y1) => ctl.some(c => c.x1 > x0 && c.x0 < x1 && c.y1 > y0 && c.y0 < y1);
    if (!clash(b.left, b.top, b.right, b.bottom) && b.top >= SAFE.t && b.bottom <= H - SAFE.b && b.left >= SAFE.l && b.right <= W - SAFE.r) return;
    const topMin = Math.min(Math.max(fitTopMin, SAFE.t + 6), !bottomAnch && b.top < fitTopMin ? Math.max(SAFE.t + 4, b.top) : fitTopMin); // boxes designed to sit on the top band (tutorial bar) may stay there
    const place = (x0, x1) => { const slots = freeSlots(ctl, x0, x1, topMin), pref = bottomAnch ? b.bottom - need : b.top, s = pickSlot(slots, Math.max(topMin, pref), need); return s; };
    let x0 = Math.max(b.left, SAFE.l + m), x1 = Math.min(b.right, W - SAFE.r - m), s = place(x0, x1);
    if (!s || s[1] - s[0] < Math.min(need, 70)) { // sideways: the widest column clear of the blocking controls
      const cols = []; const xs = [SAFE.l + m, ...ctl.flatMap(c => [c.x0 - m, c.x1 + m]), W - SAFE.r - m].filter(x => x >= SAFE.l + m && x <= W - SAFE.r - m).sort((a, c) => a - c);
      for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { const w = Math.min(xs[j] - xs[i], b.width); if (w < Math.min(220, b.width)) continue; const cx0 = xs[i], ss = place(cx0, cx0 + w); if (ss) cols.push({ x0: cx0, w, s: ss, h: ss[1] - ss[0] }); }
      cols.sort((a, c) => Math.min(c.h, need) - Math.min(a.h, need) || c.w - a.w); if (cols[0] && (!s || cols[0].h > s[1] - s[0])) { s = cols[0].s; x0 = cols[0].x0; x1 = x0 + cols[0].w; st.left = (x0 / z) + 'px'; st.right = 'auto'; st.width = ((x1 - x0) / z) + 'px'; st.transform = 'none'; } }
    if (!s) return;
    if (x0 !== b.left && !st.left) { st.left = (x0 / z) + 'px'; st.right = 'auto'; st.width = ((x1 - x0) / z) + 'px'; st.transform = 'none'; }
    const top = bottomAnch ? Math.max(s[0], Math.min(b.bottom, s[1]) - need) : s[0]; st.top = (top / z) + 'px'; st.bottom = 'auto'; st.maxHeight = (Math.max(40, s[1] - top) / z) + 'px'; st.overflowY = 'auto';
    if (cs.transform && cs.transform !== 'none' && !st.transform) { /* keep translateX centring, drop any vertical translate */ const mtx = new DOMMatrix(cs.transform); st.transform = `translateX(${mtx.e}px)`; } }
  HK.__ssOverlayRects = () => [...document.querySelectorAll(FIT_SEL + ', #ss-card.on')].filter(e => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0).map(e => { const r = e.getBoundingClientRect(); return { id: e.id ? '#' + e.id : (e.parentNode.id || '') + ' .' + e.className.split(' ').filter(c => c !== 'card').join('.'), x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, scroll: e.scrollHeight > e.clientHeight + 1 }; }).concat(HK.__ssFbRect && G.fb && HK.__ssFbRect.t === G.fb.t ? [{ id: 'canvas feedback', ...HK.__ssFbRect }] : []);
  // v26 RABBIT PAW footwork indicator: two hind-paw prints seen from behind the batter (toes to the off side, front paw toward the bowler).
  // Weight moves the paws (front paw strides up = front foot; back paw sinks = back foot), the shuffle slides both across the crease
  // past the stumps (right = across toward off, left = away to leg) and the hip angle turns them (open = toes toward the bowler).
  function drawPaws(c, cx, cy, R, hx, hz, open, opt) { opt = opt || {}; const lit = '#ff8a1e', dim = 'rgba(242,235,232,.75)';
    c.save(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - R, cy + R * 0.18); c.lineTo(cx + R, cy + R * 0.18); c.stroke(); // popping crease
    c.fillStyle = 'rgba(255,255,255,.45)'; for (const sx of [-0.09, 0, 0.09]) { c.beginPath(); c.arc(cx + sx * R, cy + R * 0.62, Math.max(1.5, R * 0.035), 0, 6.2832); c.fill(); } // stumps
    const sh = hz * R * 0.42, rot = (open < 0 ? -0.6 : 0.35) * Math.abs(open);
    const paw = (x, y, on) => { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = on ? lit : dim;
      c.beginPath(); c.ellipse(-R * 0.05, 0, R * 0.2, R * 0.095, 0, 0, 6.2832); c.fill(); // long hind-paw pad, heel to the left
      for (const [tx, ty] of [[0.2, -0.095], [0.235, -0.03], [0.235, 0.035], [0.2, 0.1]]) { c.beginPath(); c.ellipse(tx * R, ty * R, R * 0.045, R * 0.035, 0, 0, 6.2832); c.fill(); } // toe beans
      c.restore(); };
    const fy = cy - R * 0.32 - Math.max(0, hx) * R * 0.32 + Math.max(0, -hx) * R * 0.12, by = cy + R * 0.32 + Math.max(0, -hx) * R * 0.2;
    paw(cx + sh - R * 0.04, by, hx < -0.35); paw(cx + sh + R * 0.04, fy, hx > 0.35); c.restore(); }
  HK.__drawPaws = drawPaws;
  function footState(hx, hz, open) { const T = (C.footwork || {}).openT ?? 0.3, F = (C.footwork || {}).farT ?? 0.8, w = hx > 0.35 ? 'FRONT' : hx < -0.35 ? 'BACK' : 'BALANCED';
    const h = open <= -T ? (hz <= -F ? 'WELL AWAY · OPEN' : 'OPEN') : open >= T ? (hz >= F ? 'RIGHT ACROSS · CLOSED' : 'CLOSED') : 'SQUARE'; return { w, h }; }
  function drawHips(S) { // v26: rabbit-paw footwork indicator (desktop) / Footwork pad with the paws in it (touch)
    const touch = G.touchUI, P = touch ? padGeom() : { x: 66 + SAFE.l, y: H - 100 - SAFE.b, r: 44 }, b = S.bat, lock = !!(b.swing || b.leave);
    const hx = lock ? b.hx : G.hip.x, hz = lock ? b.hz : (G.hip.z || 0), op = lock ? b.open : (G.hip.o || 0);
    circ(ctx, P.x, P.y, P.r); ctx.fillStyle = touch ? 'rgba(0,0,0,.4)' : 'rgba(0,0,0,.32)'; ctx.fill(); ctx.strokeStyle = lock ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
    drawPaws(ctx, P.x, P.y, P.r * 0.92, hx, hz, op);
    const fs = footState(hx, hz, op); ctx.textAlign = 'center'; ctx.font = 'bold 9px system-ui';
    const lab = (t, x, y, on) => { ctx.fillStyle = on ? '#ff8a1e' : 'rgba(255,255,255,.55)'; ctx.fillText(t, x, y); };
    lab(touch ? 'FRONT' : 'W FRONT', P.x, P.y - P.r - 3, fs.w === 'FRONT'); lab(touch ? 'BACK' : 'S BACK', P.x, P.y + P.r + 10, fs.w === 'BACK');
    { const lo = touch ? 'OPEN' : 'A', lc = touch ? 'CLOSED' : 'D', side = P.x - P.r - 3 - ctx.measureText(lo).width >= 2; // v26: no room left of the pad (phone edge): put OPEN / CLOSED under its left / right edge
      if (side) { ctx.textAlign = 'right'; lab(lo, P.x - P.r - 3, P.y + 3, op <= -0.3); ctx.textAlign = 'left'; lab(lc, P.x + P.r + 3, P.y + 3, op >= 0.3); }
      else { ctx.textAlign = 'center'; lab(lo, P.x - P.r * 0.72, P.y + P.r + 10, op <= -0.3); lab(lc, P.x + P.r * 0.78, P.y + P.r + 10, op >= 0.3); } }
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 10px system-ui'; ctx.fillText('FOOTWORK' + (lock ? ' · locked' : ''), P.x, P.y + P.r + 22);
    const t = `${fs.w === 'BALANCED' ? 'BALANCED' : fs.w + ' FOOT'} · ${fs.h}`, tw = ctx.measureText(t).width + 14, cx = Math.max(tw / 2 + 4, P.x), y = P.y - P.r - 30;
    ctx.fillStyle = fs.w !== 'BALANCED' || fs.h !== 'SQUARE' ? 'rgba(255,138,30,.92)' : 'rgba(0,0,0,.5)'; ctx.fillRect(cx - tw / 2, y, tw, 16); ctx.fillStyle = fs.w !== 'BALANCED' || fs.h !== 'SQUARE' ? '#0A0805' : '#fff'; ctx.font = 'bold 10px system-ui'; ctx.fillText(t, cx, y + 12); }
  // the coach (Smash's helper table): Coach reads each ball from the release and says the shot; Hints only names the ball; Light and Off say nothing
  function drawCoach(S) { if ((G.mode === 'guided' && HK.__firstMatch) && !HK.__firstMatch.coach()) return; const lvl = G.tier === 'beginner' ? 2 : G.tier === 'intermediate' ? 1 : 0, U = window.SixesCoach;
    if (!lvl || !U || !U.readBall || G.attract || (HK.__tutorial && HK.__tutorial.active()) || S.hit || S.tick < S.releaseTick || S.phase === 'done') return;
    if (S.coachRead === undefined) { const P = predFor(1); S.coachRead = P && P.cross ? U.readBall(C, S, P.cross.x, G.touchUI) : null; } const R0 = S.coachRead; if (!R0) return;
    // the ball's name and the shot: never cut (Nelson 2026-10-23); each line wraps inside the screen, and Larger text makes it bigger
    const y = Math.max(64, SAFE.t + 64), big = document.documentElement.getAttribute('data-mms-text') === 'large' ? 1.2 : 1, f1 = `bold ${Math.round(15 * big)}px Inter, system-ui`, f2 = `${Math.round(13 * big)}px Inter, system-ui`;
    const maxW = W - SAFE.l - SAFE.r - 16 - 28, wrap = (t, f) => { ctx.font = f; const out = []; let line = ''; for (const wd of String(t).split(' ')) { const tryL = line ? line + ' ' + wd : wd; if (line && ctx.measureText(tryL).width > maxW) { out.push(line); line = wd; } else line = tryL; } if (line) out.push(line); return out; };
    const L1 = wrap(R0.name, f1), L2 = lvl === 2 && R0.tip ? wrap(R0.tip, f2) : [], h1 = Math.round(19 * big), h2 = Math.round(17 * big);
    let w = 0; ctx.font = f1; for (const l of L1) w = Math.max(w, ctx.measureText(l).width); ctx.font = f2; for (const l of L2) w = Math.max(w, ctx.measureText(l).width); w += 28;
    const hBox = 8 + L1.length * h1 + L2.length * h2 + (L2.length ? 2 : 0); ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,8,5,.78)'; ctx.fillRect(W / 2 - w / 2, y, w, hBox); ctx.fillStyle = '#FF5408'; ctx.fillRect(W / 2 - w / 2, y, 3, hBox);
    ctx.fillStyle = '#F2EBE8'; ctx.font = f1; L1.forEach((l, i) => ctx.fillText(l, W / 2, y + 4 + (i + 0.75) * h1));
    ctx.font = f2; ctx.fillStyle = '#d6cfca'; L2.forEach((l, i) => ctx.fillText(l, W / 2, y + 6 + L1.length * h1 + (i + 0.75) * h2)); HK.__coachBox = { w, h: hBox, lines: L1.length + L2.length, fits: w <= W - SAFE.l - SAFE.r }; }
  function drawTell(S) { const d = S.d; if (!(S.tick > S.releaseTick - d.tellS * C.hz && S.tick < S.releaseTick + 0.2 * C.hz)) return;
    const x = W - 56, y = W < 600 && H > W ? 300 : 140, r = 42; /* v24: below the nets chip / speed panel on portrait phones */ circ(ctx, x, y, r); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('RELEASE CAM', x, y - r - 5); ctx.fillStyle = '#e8c39e'; ctx.fillRect(x - 10, y + 6, 20, 24); circ(ctx, x, y, 15); ctx.fillStyle = '#c22'; ctx.fill();
    const al = d.subtle ? 0.55 : 1; ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = d.subtle ? 1.5 : 3;
    if (d.kind === 'pace') { const a = d.tell.seamTilt * Math.PI / 180; ctx.beginPath(); ctx.moveTo(x - Math.sin(a) * 15, y - Math.cos(a) * 15); ctx.lineTo(x + Math.sin(a) * 15, y + Math.cos(a) * 15); ctx.stroke(); if (d.tell.armHigh && !d.subtle) { ctx.fillStyle = '#ffd34d'; ctx.fillText('arm high', x, y + r - 3); } }
    else { const w = d.tell.wrist; if (w === 0) { ctx.beginPath(); ctx.moveTo(x, y - 15); ctx.lineTo(x, y + 15); ctx.stroke(); } else { const dir = w === -1 || w === 2 ? -1 : 1; ctx.beginPath(); ctx.arc(x, y, 21, dir > 0 ? -2.6 : -0.5, dir > 0 ? 0.3 : 2.6, dir < 0); ctx.stroke(); if (w === 2) { ctx.fillStyle = `rgba(255,255,255,${al})`; ctx.fillRect(x - 3, y - 3, 6, 6); } } }
    ctx.fillStyle = '#ccc'; ctx.font = '10px system-ui'; ctx.fillText(HK.__bowlerPun ? HK.__bowlerPun(d.bowler, venue) : C.bowlers[d.bowler].name, x, y + r + 12); }
  function drawHUD(S) { if (!(HK.__scoutHUD && HK.__scoutHUD.update(G, S, C, venue))) { /* broadcast DOM scorebug (src/ui/hud.js); canvas bar is the fallback */ ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, W, 52); ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui';
    const _F = HK.__getFormat && HK.__getFormat(venue); ctx.fillText(`Scout Sixes  ${_F && _F.scoreStyle === 'wickets-first' ? G.wkts + '/' + G.runs : G.runs + '/' + G.wkts}  (${G.ball}/${C.ballsPerInnings})`, 10, 21); ctx.font = '12px system-ui'; ctx.fillText(`${HK.__bowlerPun ? HK.__bowlerPun(S.d.bowler, venue) + ' (' + C.bowlers[S.d.bowler].name + ')' : C.bowlers[S.d.bowler].name} · ${C0.venues[venue].label.split(' (')[0]}${_F ? ' · ' + _F.fmtLabel : ''} · weight ${(S.bat.hx >= 0 ? '+' : '') + S.bat.hx.toFixed(2)} · line ${S.bat.shift.toFixed(2)}m · ${G.scheme === 'flick' ? 'Flick' : 'Classic'} · ⚔${G.onStrike + 1} · ${G.log}`, 10, 40); }
    if (S.hit && S.phase === 'hit' && S.run && !C.nets && !G.touchUI) { /* touch: the RUN / BACK buttons carry it */ const R = S.run; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(W / 2 - 120, H - 78, 240, 36); ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
      const rd = runRead(); ctx.fillText(R.going ? `RUNNING ${R.completed + 1}  ·  R again  ·  B no` : 'R  RUN  ·  B  NO', W / 2 - (rd ? 30 : 0), H - 54);
      if (rd) { ctx.fillStyle = READ_COL[rd.call]; ctx.fillText(READ_WORD[rd.call], W / 2 + 90, H - 54); } } } // the partner's call
  function drawFeedback() { const f = G.fb; if (!f || HK.__ssCard) return; /* v26.2: the bottom-right card carries all per-ball feedback */ if (HK.__tutorial && HK.__tutorial.active()) return; /* v23: the tutorial card replaces it */ if (HK.__netsGhostOn) return; /* share: the nets result card replaces it (no faded duplicate behind) */ const age = (performance.now() - f.t) / 1000; const done = G.S.phase === 'done'; if (age > C.feedbackS && !done) return;
    // v26.1: the commentary box wraps to its width and lives in a free slot clear of the pad / NEXT / RUN / drag area; lines that don't fit are dropped (last line = result kept)
    const a = done ? 1 : Math.min(1, (C.feedbackS - age) * 3); ctx.globalAlpha = a; ctx.textAlign = 'center'; const y0 = W < 600 && H > W ? 250 : 150;
    const bw = Math.min(W - 16 - SAFE.l - SAFE.r, 400), bx = Math.max(SAFE.l + 8, W / 2 - bw / 2), wrap = (t, font, max) => { ctx.font = font; const out = []; let line = ''; for (const w of String(t).split(' ')) { const tr = line ? line + ' ' + w : w; if (ctx.measureText(tr).width > max && line) { out.push(line); line = w; } else line = tr; } if (line) out.push(line); return out; };
    const rows = []; wrap(f.lines[0], 'bold 26px system-ui', bw - 16).forEach(t => rows.push({ t, font: 'bold 26px system-ui', h: 28, col: f.col }));
    for (let i = 1; i < f.lines.length; i++) { const col = i === f.lines.length - 1 && G.S.result ? (f.out ? '#ff6b6b' : '#ffd34d') : '#fff'; wrap(f.lines[i], 'bold 15px system-ui', bw - 16).forEach(t => rows.push({ t, font: 'bold 15px system-ui', h: 21, col, last: i === f.lines.length - 1 })); }
    if (done) wrap(innOver() ? `Innings over ${G.runs}/${G.wkts}: tap for new innings` : (G.touchUI ? 'tap for next ball' : 'click / Space for next ball'), '12px system-ui', bw - 16).forEach(t => rows.push({ t, font: '12px system-ui', h: 18, col: '#ddd', last: true }));
    const needH = 14 + rows.reduce((s, r) => s + r.h, 0), slot = pickSlot(freeSlots(controlRects(), bx, bx + bw, fitTopMin || SAFE.t + 6), y0 - 34, needH) || [y0 - 34, H - SAFE.b];
    let avail = slot[1] - slot[0] - 14 - rows.filter(r => r.last).reduce((s, r) => s + r.h, 0); const keep = []; for (const r of rows) { if (r.last) { keep.push(r); continue; } if (avail - r.h < 0) continue; keep.push(r); avail -= r.h; } // the result line(s) always stay
    const top = slot[0], hh = 14 + keep.reduce((s, r) => s + r.h, 0); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(bx, top, bw, hh); HK.__ssFbRect = { t: f.t, x0: bx, y0: top, x1: bx + bw, y1: top + hh };
    let y = top + 6; for (const r of keep) { ctx.font = r.font; ctx.fillStyle = r.col; y += r.h; ctx.fillText(r.t, bx + bw / 2, y - (r.h > 24 ? 4 : 5)); }
    ctx.globalAlpha = 1; }
  function drawHelp() { const T = G.touchUI, lines = T ? ['HOW TO BAT: Footwork + Shot', '', '1. FOOTWORK pad (bottom left), while the ball comes down:', '   UP = Front foot (step in), DOWN = Back foot (rock back).', '   RIGHT = shuffle across: hips closed, leg-side shots.', '   LEFT = back away: hips open, off-side shots.', '   Slide further to go further. The paws show your feet.', '2. SHOT: drag anywhere with one finger. Direction = where', '   it goes, length = power, let go = timing,', '   flick up at the end = lofted. Tiny drag = block.', '3. Front + open + off = cover drive. Back + open = cut.', '   Back + closed + square leg = pull. Front + closed = flick.', '   Right across + fine = glance. Well away + loft = slog.', 'LEAVE: two-finger tap.', 'RUN: tap RUN, tap BACK to send your partner back.', '', '(tap to close)'] : ['HOW TO BAT: Footwork + Shot', '', '1. FOOTWORK, while the ball comes down:', '   W = Front foot (step in), S = Back foot (rock back).', '   D = shuffle across: hips closed, leg-side shots.', '   A = back away: hips open, off-side shots.', '   Tap = one step, hold = further. The paws show your feet.', '2. SHOT: drag with the mouse. Direction = where it goes,', '   length = power, let go = timing, flick up at the end', '   (or hold Shift) = lofted. Tiny drag = block.', '3. Front + open + off = cover drive. Back + open = cut.', '   Back + closed + square leg = pull. Front + closed = flick.', '   Right across + fine = glance. Well away + loft = slog.', 'LEAVE: right-click or Space.', 'RUN: R or click, B sends your partner back.', 'Keys: W/S weight · A/D shuffle · R run · B back · C camera · H help', '', '(click to close)'];
    const w = Math.min(W - 20, 420), h = lines.length * 18 + 20, x = (W - w) / 2, y = Math.max(60, (H - h) / 2); ctx.fillStyle = 'rgba(10,20,10,.93)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = '#ff8a1e'; ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'left'; lines.forEach((l, i) => { ctx.fillStyle = i === 0 ? '#ff8a1e' : '#fff'; ctx.font = i === 0 ? 'bold 16px system-ui' : (W < 400 ? '11.5px' : '13px') + ' system-ui'; ctx.fillText(l, x + 12, y + 24 + i * 18); }); }
  function drawDebug(S) { const D = S.d, d = S.debug; const lines = [`${D.bowler}/${D.variation} bounceY ${D.bounceY.toFixed(1)} line ${D.xT.toFixed(2)}`, `ball z ${S.ball.z.toFixed(2)} v ${Math.hypot(S.ball.vx, S.ball.vy).toFixed(1)}`, `timing ${d.timingErrMs ?? '-'}ms contact ${d.contact ?? '-'} ${d.plane ?? ''}`, `c ${d.c ?? '-'} e ${d.e ?? '-'} sweet ${d.sweet ?? '-'} batSpd ${d.batSpeedF ?? '-'}`, `exit ${d.exitSpeed ?? '-'}m/s dir ${d.exitAngleDeg ?? '-'}° launch ${d.launchDeg ?? '-'}° ${d.shot ?? ''}`, `steps/frame ${G.perfSteps} dpr ${DPR.toFixed(2)}`];
    const w = Math.min(W - 12, 340), top = H - 120 - lines.length * 14; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(6, top, w, lines.length * 14 + 8); ctx.fillStyle = '#9f9'; ctx.font = '10.5px monospace'; ctx.textAlign = 'left'; lines.forEach((l, i) => ctx.fillText(l, 10, top + 14 + i * 14)); }

  newBall();
  if (url.has('ball')) { const n = +url.get('ball'); for (let i = 0; i < n; i++) { const S = G.S; while (S.phase !== 'done') { demoBot(S); Sim.step(S); } score(S); newBall(); } }
  if (url.has('ff')) { const n = +url.get('ff'); for (let i = 0; i < n && G.S.phase !== 'done'; i++) { if (demo) demoBot(G.S); const h = !!G.S.hit; Sim.step(G.S); if (G.S.phase === 'done') score(G.S); else if (!h && G.S.hit) makeFeedback(G.S); } snapCam(); if (G.fb) G.fb.t = performance.now() + 1e6; }
  snapCam(); if (url.has('freeze')) C.timeScale = 0;
  if (url.has('dragdemo')) { const [dx, dy] = url.get('dragdemo').split(',').map(Number); const p0 = [W / 2, H * 0.75]; G.drag = { start: p0, cur: [p0[0] + dx, p0[1] + dy], hist: [] }; }

  // ---------- menus / stadium quality (DOM UI from app3d bundle) ----------
  G.paused = false; G.menuReady = false; G._inningsShown = false;
  G.quality = (function () { try { return localStorage.getItem('ss_quality') || 'med'; } catch (e) { return 'med'; } })();
  function applyMenuStart(payload) {
    if (!payload) return;
    tmStart(payload);
    if (payload.tier && C.tiers[payload.tier]) G.tier = payload.tier; // the helper's tier: input help, guides and assists
    if (payload.venue && C0.venues[payload.venue]) {
      venue = payload.venue; if (payload.mode !== 'guided') store('ss_venue', venue); /* the first match keeps the player's ground */ const ts = C.timeScale; C = Sim.applyVenue(C0, venue); if (ts === 0) C.timeScale = 0; G.venue = venue; bgKey = '';
      if (HK.__rebuildStadium) HK.__rebuildStadium(C, venue);
    }
    if (payload.bat && C0.bats[payload.bat]) { C0.batId = payload.bat; C.batId = payload.bat; store('ss_bat', payload.bat); }
    if (payload.scheme) { G.scheme = payload.scheme; store('ss_scheme', G.scheme); }
    if (payload.sound != null && audio) { audio.setEnabled(!!payload.sound); store('ss_sound', payload.sound ? '1' : '0'); }
    if (audio && (payload.volMaster != null || payload.volSfx != null || payload.volCrowd != null || payload.volCalls != null)) {
      audio.setVolumes({ master: payload.volMaster, sfx: payload.volSfx, crowd: payload.volCrowd, calls: payload.volCalls });
    }
    if (payload.quality) { G.quality = payload.quality; if (HK.__setStadiumQuality) HK.__setStadiumQuality(payload.quality); }
    if (payload.camera) { const i = PRESETS.findIndex(p => p.id === payload.camera); if (i >= 0) { G.camIdx = i; store('ss_cam', PRESETS[i].id); } }
    G.mode = payload.mode || 'innings'; G.target = payload.target || (G.mode === 'superover' ? 13 + Math.floor(Math.random() * 8) : 0); G.limits = payload.balls ? { balls: payload.balls, wkts: payload.wkts } : null;
    if (HK.__sixesProg && G.mode !== 'guided') HK.__sixesProg.begin({ venue: payload.venue || venue, stop: payload.stop || null, mode: G.mode }); /* the progression tracker (src/progress.js): facts after each ball, checks at the end */ G.attack = payload.attack || null; G.helper = payload.helper || 'Hints'; G.dailyCur = payload.daily || null; G.ranked = !!(G.dailyCur && !G.dailyCur.practice);
    G.rankedDone = false; G.rankedBalls = 0; G.assistLevel = C.assist.tier[G.tier] ?? null; G.seedBase = G.dailyCur ? 0 : (Math.random() * 2147483647) | 0; G.inputs = []; G.inProgress = true; G.attract = false;
    if (G.ranked) { G.slow = false; G.assist = false; G.debug = false; demo = false; } // a ranked daily: no slow motion, no demo bot, no debug panel
    // the bat's upgrades (core/mm-studios-rewards.js, REWARDS.md): in practice, the series and events always; in a ranked daily once the server keeps the
    // inventory (else the base bat). sim.js batKit reads C.batMods; the record carries them as equip, and the server replay plays the same mods
    { const RW = window.MMStudiosRewards, R = RW && RW.shared(), it = RW && RW.equipOf('sixes', 'bat', C.batId); G.load = R && it && G.mode !== 'guided' ? R.loadout('sixes', 'bat', { id: it.id, ranked: !!G.ranked }) : null;
      C.batMods = G.load && Object.keys(G.load.mods).length ? G.load.mods : null; }
    G.paused = false; G._inningsShown = false; G.help = false; store('ss_help', 'seen');
    if (G.netsUI && C.nets && payload.drill !== undefined) { const ns = G.netsUI.state; if (payload.drill) { ns.mode = 'drill'; ns.drill = payload.drill; } else ns.mode = 'random'; } // the practice menu picks the drill
    if (G.netsUI) G.netsUI.show(!!C.nets && G.mode !== 'guided');
    applyFormat(); G.ball = C.nets ? 0 : C.ballsPerInnings; if (C.nets) { G.runs = 0; G.wkts = 0; G.log = ''; G.ballLog = []; } newBall(); fieldHome(); snapCam();
  }
  function applyMenuSettings(s) {
    if (!s) return;
    if (s.scheme) { G.scheme = s.scheme; store('ss_scheme', G.scheme); }
    if (s.quality) { G.quality = s.quality; if (HK.__setStadiumQuality) HK.__setStadiumQuality(s.quality); if (HK.__rebuildStadium) HK.__rebuildStadium(C, venue); }
    if (s.camera) { const i = PRESETS.findIndex(p => p.id === s.camera); if (i >= 0) { G.camIdx = i; store('ss_cam', PRESETS[i].id); bgKey = ''; } }
    store('ss_sens', String(s.sensitivity || 1)); store('ss_sound', s.sound ? '1' : '0');
    if (audio) {
      audio.setEnabled(!!s.sound);
      const vols = {};
      if (s.volMaster != null) vols.master = +s.volMaster;
      if (s.volSfx != null) vols.sfx = +s.volSfx;
      if (s.volCrowd != null) vols.crowd = +s.volCrowd;
      if (s.volCalls != null) vols.calls = +s.volCalls;
      if (Object.keys(vols).length) audio.setVolumes(vols);
    }
  }
  function endOfInningsCard() {
    if (G._inningsShown) return; G._inningsShown = true; G.inProgress = false;
    const balls = G.log.length;
    if (TM) TM.playEnd(G.target > 0 ? (G.runs >= G.target ? 'won' : 'lost') : 'done', { runs: G.runs, wkts: G.wkts, balls });
    if (HK.__scoutMenu) HK.__scoutMenu.showResult({ runs: G.runs, wkts: G.wkts, balls, log: G.log, practice: false });
    G.paused = true;
  }
  // play events, error reports and feedback (core/TELEMETRY.md); nothing goes to analytics without a PostHog key, and nothing reaches the sim
  const TM = window.MMStudiosTelemetry || null;
  function tmStart(p) { if (!TM || (p.mode === 'guided' && TM.playing() === 'guided')) return; // the first match restarts each step: one play
    TM.playStart(p.mode === 'ranked' ? 'best_innings' : p.mode, { ranked: !!(p.daily && !p.daily.practice), replay: p.daily ? !!p.daily.practice : undefined, ground: p.venue, attack: (p.attack || []).join('+'),
      helper: p.helper, scheme: p.scheme, quality: p.quality, progress: () => ({ runs: G.runs, wkts: G.wkts, balls: G.log ? G.log.length : 0 }) }); }
  function bootMenu() {
    if (window.createNetsUI && !G.netsUI) { G.netsUI = window.createNetsUI({ getC: () => C, getG: () => G }); G.netsUI.show(!!C.nets); }
    if (!window.createScoutMenu) { G.menuReady = true; return; }
    HK.__scoutMenu = window.createScoutMenu({
      getC: () => C, getG: () => G, store,
      onStart: (payload) => { applyMenuStart(payload); },
      onResume: () => { G.paused = false; },
      onSettings: (s) => applyMenuSettings(s),
      onVenuePreview: (vid) => { if (C0.venues[vid]) { venue = vid; const ts = C.timeScale; C = Sim.applyVenue(C0, venue); if (ts === 0) C.timeScale = 0; G.venue = venue; if (HK.__rebuildStadium) HK.__rebuildStadium(C, venue); } }
    });
    G.menuReady = true;
    if (TM && window.MMStudios) TM.init({ game: 'sixes', conn: window.MMStudios.connect({ base: window.SIXES_API === undefined ? false : window.SIXES_API }), version: 'sixes-' + (window.SS_VERSION || 'dev'),
      store: HK.__scoutMenu && HK.__scoutMenu.store, screen: () => (HK.__scoutMenu && HK.__scoutMenu.state.screen) || '',
      settings: { ss_scheme: ['swing', 'react'], ss_sens: ['sensitivity', '1'], ss_cam: ['camera', 'behind'], ss_quality: ['detail'], ss_helper: ['helper', 'Hints'], ss_tier: ['bowling', 'beginner'] } });
    if (HK.__scoutMenu && HK.__scoutMenu.isBlocking && HK.__scoutMenu.isBlocking()) G.paused = true;
  }
  // share build: pause + silence when the tab is hidden; tester feedback info (clipboard only, never posted)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { G.keys = {}; G.drag = null; if (audio && audio.suspendAll) audio.suspendAll();
      const M = HK.__scoutMenu; if (M && M.state && M.state.screen === 'play' && M.pause) { M.pause(); G.paused = true; } }
    else { if (audio && audio.resumeAll) audio.resumeAll(); lastT = performance.now(); }
  });
  HK.__ssFeedbackInfo = () => { const S = G.S || {}, d = S.d || {}, D = S.debug || {}, M = HK.__scoutMenu, ms = (M && M.state) || {};
    return ['Scout Sixes feedback', 'build: ' + (window.SS_VERSION || 'dev'), 'seed: ' + G.seedNow + ' ball: ' + G.ball + ' (bowler ' + (G.bwNow ?? '-') + ')',
      'mode: ' + (ms.mode || '-') + ' venue: ' + venue + ' tier: ' + G.tier + ' scheme: ' + (G.scheme || '-') + ' quality: ' + (G.quality || '-'),
      'score: ' + G.runs + '/' + G.wkts, 'last ball: ' + [d.bowler, d.variation, D.shot, D.contact, D.timingErrMs != null ? D.timingErrMs + 'ms' : ''].filter(Boolean).join(' · '),
      'screen: ' + innerWidth + 'x' + innerHeight + ' @' + (devicePixelRatio || 1), 'device: ' + navigator.userAgent, 'What happened: '].join('\n'); };
  // the demo innings behind the title (as Smash's demo rally): today's ground and attack, the demo bot batting, nothing saved.
  // It runs only when no innings of the player's is open; menu.js turns it on for the menus and off for play and pause.
  function setVenue(v) { if (!C0.venues[v] || v === venue) return; venue = v; const ts = C.timeScale; C = Sim.applyVenue(C0, venue); applyFormat(); if (ts === 0) C.timeScale = 0; G.venue = venue; bgKey = ''; if (HK.__rebuildStadium) HK.__rebuildStadium(C, venue); }
  HK.__sixesAttract = on => { if (!HK.__scoutMenu) { setTimeout(() => HK.__sixesAttract(on), 0); return; } const want = !!on && !G.inProgress && !url.has('noattract'); if (want === !!G.attract) return; G.attract = want; if (!want) return;
    const T = HK.__scoutMenu && HK.__scoutMenu.today ? HK.__scoutMenu.today() : null; if (T) setVenue(T.venue);
    G.attack = T ? T.attack : null; G.dailyCur = null; G.ranked = false; G.assistLevel = null; G.mode = 'attract'; G.ball = C.ballsPerInnings; newBall(); fieldHome(); snapCam(); };
  // v27.3 the first match's view of the game (src/ui/firstmatch.js): restart a step on its ground, read the screen helpers
  // the first match's step card: a spot clear of the corridor (the bowler and the pitch), the HUD and the controls, or null (placement.js)
  const spotCache = new Map(); let spotSig = '';
  function cardSpot(el) { const P = window.SixesPlacement; if (!P || !el) return null;
    const prot = corridorRects().concat(hudRects(), controlRects()), sig = W + 'x' + H + ':' + prot.map(c => [c.x0, c.y0, c.x1, c.y1].map(v => Math.round(v / 4)).join(',')).join(';');
    if (sig !== spotSig) { spotSig = sig; spotCache.clear(); } const key = el.innerHTML.length; if (spotCache.has(key)) return spotCache.get(key);
    const hid = el.hidden, vis = el.style.visibility, w0 = el.style.width; el.hidden = false; el.style.visibility = 'hidden';
    const spot = P.cardSpot({ W, H, safe: SAFE, prot, measure: w => { el.style.width = w + 'px'; return el.offsetHeight; } });
    el.hidden = hid; el.style.visibility = vis; el.style.width = w0; spotCache.set(key, spot); return spot; }
  HK.__sixesEnv = { G, C: () => C, touch: () => G.touchUI, proj, dragToWorld /* the batting lab (tools/batting) flicks for the camera on show */, padGeom, runRect: () => runBtns()[0] || null, cardTop: () => SAFE.t + 66, cardSpot,
    restart(step) { setVenue(step.ground); G.mode = 'guided'; G.attack = ['machine']; G.tier = 'beginner'; G.helper = 'Coach'; G.assistLevel = C.assist.tier.beginner;
      G.dailyCur = null; G.ranked = false; G.inProgress = true; G.attract = false; G.inputs = []; G.runs = 0; G.wkts = 0; G.log = ''; G.ballLog = []; G._inningsShown = false;
      G.ball = C.nets ? 0 : C.ballsPerInnings; if (G.netsUI) G.netsUI.show(false); newBall(); fieldHome(); snapCam(); } };
  HK.__sixesQuit = () => { if (TM) TM.playQuit('menu'); G.inProgress = false; if (HK.__firstMatch) HK.__firstMatch.stop(); };
  setTimeout(bootMenu, 0);


  G.scheme = url0.get('scheme') || (function () { try { return localStorage.getItem('ss_scheme'); } catch (e) { return null; } })() || 'react'; if (G.scheme === 'classic') G.scheme = 'react'; // Classic is gone: React took its place (2026-10-25)
  HK.__flickSteer = flickSteer;
  G.venue = venue; HK.__G = G; HK.__newBall = () => { if (G.S && G.S.phase === 'done') newBall(); }; HK.__CAM = cam; HK.__PRESETS = PRESETS; HK.__getC = () => C; requestAnimationFrame(frame);
})();
