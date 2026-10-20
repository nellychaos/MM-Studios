// Scout Smash greybox: renderer, input and match flow. The sim (sim.js) owns all rules and physics.
(function () {
  const C = window.SMASH_CFG, Ph = window.SmashPhysics, Sim = window.SmashSim, Sc = window.SmashScore;
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const url = new URLSearchParams(location.search), $ = id => document.getElementById(id);
  const K = C.court, HZ = C.hz;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  const G = {
    sel: { opp: store('sm_opp') || C.defaultOpponent, surface: store('sm_surface') || C.defaultSurface, racquet: store('sm_racquet') || C.defaultRacquet,
      format: store('sm_format') || C.defaultFormat, guides: store('sm_guides') || '', drill: store('sm_drill') || '' },
    match: null, S: null, pointNo: 0, acc: 0, last: 0, slow: false, debug: url.has('debug'), paused: true, cam: +(store('sm_cam') || 0),
    keys: { w: 0, a: 0, s: 0, d: 0, left: 0, right: 0 }, charge: null, drag: null, shift: false, trail: [], path: null, pathKey: null,
    queue: [], demo: url.has('demo'), botRand: Sim.rng(7), scored: false, nextAt: 0, stats: null, marks: []
  };
  const oppName = () => (G.practice ? C.opponents.machine.name : C.opponents[G.sel.opp].name);

  // ---------- menu ----------
  function fill(sel, entries, cur) { sel.innerHTML = entries.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join(''); }
  function bar(label, v, max) { return `<span>${label}</span><span class="bar"><i style="width:${Math.round(Math.min(1, v / max) * 100)}%"></i></span>`; }
  function drillBest() { try { return JSON.parse(store('sm_drill_best') || '{}'); } catch (e) { return {}; } }
  const starsFor = n => C.drillStars.filter(t => n >= t).length;
  function menuNotes() {
    const d = $('drill').value, D = C.drills[d], best = drillBest()[d];
    $('drillNote').textContent = d === '' ? 'Play a match against the opponent above.' : d === 'free' ? 'The ball machine mixes every feed. No scoring.' : `${D.teach} ${C.drillBalls} balls.` + (best != null ? ` Best ${best}/${C.drillBalls} (${starsFor(best)} of 3 stars).` : '');
    const o = C.opponents[$('opp').value], s = C.surfaces[$('surface').value], R = C.racquets[$('racquet').value], kit = Sim.racquetKit(C, $('racquet').value);
    $('oppNote').textContent = o.machine ? 'Practice: the machine feeds rally balls, short balls, wide balls, loopers and slice. No scoring.' : `${C.tiers[o.tier].label} · ${o.style} · ${o.hand < 0 ? 'left-handed' : 'right-handed'} · first serve ${Math.round(o.serve1 * 3.6)} km/h`;
    $('surfNote').textContent = `${s.city} · ${s.blurb}`;
    $('racNote').innerHTML = `${R.blurb}<div class="specs">${R.head} sq in · ${R.mass} g · balance ${R.balance} mm · ${R.mains}x${R.crosses} · RA ${R.ra}</div>
      <div class="bars">${bar('Sweet spot', kit.sweetR, 0.045)}${bar('Power', kit.power - 0.8, 0.3)}${bar('Spin', kit.spin - 0.8, 0.4)}${bar('Stability', kit.stability - 0.7, 0.45)}${bar('Pick-up', 1.15 - kit.pickup, 0.25)}</div>`;
  }
  function buildMenu() {
    const tiers = ['practice', 'beginner', 'intermediate', 'advanced', 'elite'];
    fill($('opp'), Object.entries(C.opponents).sort((a, b) => tiers.indexOf(a[1].tier) - tiers.indexOf(b[1].tier)).map(([k, o]) => [k, `${o.name} (${C.tiers[o.tier].label})`]), G.sel.opp);
    fill($('surface'), Object.entries(C.surfaces).map(([k, s]) => [k, `${s.label}, ${s.city}`]), G.sel.surface);
    fill($('racquet'), Object.entries(C.racquets).map(([k, r]) => [k, r.name]), G.sel.racquet);
    fill($('format'), Object.entries(C.formats).map(([k, f]) => [k, f.label]), G.sel.format);
    fill($('drill'), [['', 'None: play a match'], ['free', 'Free practice (mixed feeds)'], ...Object.entries(C.drills).map(([k, d]) => [k, d.label])], G.sel.drill);
    $('guides').value = G.sel.guides;
    for (const id of ['opp', 'surface', 'racquet', 'drill']) $(id).addEventListener('change', menuNotes);
    menuNotes();
    $('start').onclick = () => { for (const k of ['opp', 'surface', 'racquet', 'format', 'guides', 'drill']) { G.sel[k] = $(k).value; store('sm_' + k, G.sel[k]); } startMatch(); };
    $('resume').onclick = () => { $('menu').classList.add('hide'); G.paused = false; };
  }
  function openMenu() { G.paused = true; $('resume').style.display = G.S ? '' : 'none'; $('menu').classList.remove('hide'); }

  // ---------- match flow ----------
  function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function startMatch() {
    G.practice = !!C.opponents[G.sel.opp].machine || G.sel.drill !== '';
    G.drillId = C.drills[G.sel.drill] ? G.sel.drill : null; G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false;
    G.baseSeed = (C.seed + hashStr(G.sel.opp + G.sel.surface)) >>> 0;
    G.match = G.practice ? null : Sc.newMatch(C.formats[G.sel.format], G.baseSeed & 1);
    G.pointNo = 0; G.stats = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 }, practice: { n: 0, good: 0, streak: 0, best: 0 } };
    G.marks = []; G.over = false;
    newPoint(); $('menu').classList.add('hide'); G.paused = false;
  }
  function newPoint() {
    const M = G.match;
    const setup = { seed: (G.baseSeed + G.pointNo * 7919) >>> 0, opp: G.practice ? 'machine' : G.sel.opp, surface: G.sel.surface, racquet: G.sel.racquet, drill: G.drillId || undefined,
      guides: G.sel.guides || undefined,
      server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : G.drill.n % 2 ? 'ad' : 'deuce' };
    G.S = Sim.create(C, setup); G.trail = []; G.path = null; G.pathKey = null; G.scored = false; G.nextAt = 0; G.queue = [];
    G.queue.push({ type: 'keys', ...G.keys });
    G.pointNo++;
  }
  function onResult() {
    const S = G.S, R = S.result; G.scored = true;
    if (G.practice && G.drillId) {
      const D = G.drill, good = R.winner === 'H'; D.n++; if (good) D.ok++; D.results.push(good);
      if (D.n >= C.drillBalls) { G.drillDone = true; const b = drillBest(); if (b[G.drillId] == null || D.ok > b[G.drillId]) { b[G.drillId] = D.ok; store('sm_drill_best', JSON.stringify(b)); } }
      return;
    }
    if (G.practice) { const P = G.stats.practice; P.n++; if (R.winner === 'H') { P.good++; P.streak++; P.best = Math.max(P.best, P.streak); } else P.streak = 0; return; }
    const st = G.stats, w = R.winner, l = w === 'H' ? 'O' : 'H';
    if (R.how === 'ace') st[w].aces++; else if (R.how === 'double fault') st[l].df++; else if (R.how === 'winner' || R.how === 'service winner') st[w].winners++; else st[l].errors++;
    const res = Sc.point(G.match, w === 'H' ? 0 : 1);
    if (res === 'match') G.over = true;
    G.banner = { t: performance.now(), text: res === 'match' ? (G.match.winner === 0 ? 'Game, set and match Scout' : 'Game, set and match ' + oppName()) : res === 'set' ? 'Set' : res === 'game' ? 'Game' : '' };
  }

  // ---------- input ----------
  const push = ev => G.queue.push(ev);
  const kindKey = { j: 'drive', o: 'drive', k: 'slice', l: 'lob', u: 'drop', i: 'flat' }, keySpin = { j: 0.45, o: 0.95, k: 0.6 };
  const serveKind = { j: 'flat', o: 'kick', k: 'slice', l: 'kick', u: 'flat', i: 'flat' }, lastDown = {};
  function serving() { const S = G.S; return S && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'); }
  function aimKeys() { return (G.keys.right - G.keys.left) * 0.7; }
  function sendKeys() { push({ type: 'keys', w: G.keys.w, a: G.keys.a, s: G.keys.s, d: G.keys.d }); }
  addEventListener('keydown', e => {
    if (e.repeat) return; const k = e.key.toLowerCase();
    if (k === 'shift') G.shift = true;
    if (k === 'escape') { if ($('menu').classList.contains('hide')) openMenu(); else if (G.S) { $('menu').classList.add('hide'); G.paused = false; } return; }
    if (G.paused) return;
    if ('wasd'.includes(k) && k.length === 1) { // double-tap = dive (the sim only allows it when the ball is out of reach)
      const now = performance.now(); if (now - (lastDown[k] || 0) < C.foot.dive.window * 1000) push({ type: 'dive', dir: k }); lastDown[k] = now;
      G.keys[k] = 1; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 1; if (k === 'arrowright') G.keys.right = 1;
    if (k === 'c') { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); }
    if (k === 'g') G.debug = !G.debug;
    if (k === 'z') G.slow = !G.slow;
    if (k === ' ') { e.preventDefault(); if (G.over) { openMenu(); return; } if (G.drillDone) { restartDrill(); return; } if (G.S && G.S.phase === 'over') { advance(); return; } if (serving() && G.S.phase === 'ready') push({ type: 'toss' }); return; }
    if (kindKey[k] && !G.charge) G.charge = { key: k, t: performance.now() };
  });
  addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === 'shift') G.shift = false;
    if ('wasd'.includes(k) && k.length === 1) { G.keys[k] = 0; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 0; if (k === 'arrowright') G.keys.right = 0;
    if (G.charge && G.charge.key === k) {
      const held = (performance.now() - G.charge.t) / 1000, power = Math.min(1, 0.2 + held / 0.6);
      const isServe = serving();
      if (isServe && G.S.phase === 'ready') push({ type: 'toss' });
      else push({ type: 'swing', ax: aimKeys(), power, spin: keySpin[k], kind: isServe ? serveKind[k] : (k === 'k' && held < 0.12 ? 'drop' : kindKey[k]) });
      G.charge = null;
    }
  });
  cv.addEventListener('pointerdown', e => { if (G.paused) return; cv.setPointerCapture(e.pointerId); G.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, pts: [[performance.now(), e.clientX, e.clientY]] }; });
  cv.addEventListener('pointermove', e => { if (!G.drag) return; G.drag.x = e.clientX; G.drag.y = e.clientY; G.drag.pts.push([performance.now(), e.clientX, e.clientY]); if (G.drag.pts.length > 60) G.drag.pts.shift(); });
  // swing shape from the drag: whip the end up = topspin (harder whip, more spin), stop before release = flat,
  // hook back down at the end = slice (short + hook = drop shot), drag toward yourself = lob. Shift forces slice, Alt flat.
  function dragShape(D, shift, alt) {
    const sc = Math.min(innerWidth, innerHeight) / 700, P = D.pts, end = P[P.length - 1], dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy);
    const T = Math.max(0.05, (end[0] - P[0][0]) / 1000), k = P.findIndex(p => p[0] >= end[0] - 70), q = P[Math.max(0, Math.min(k, P.length - 2))];
    const eT = Math.max(0.016, (end[0] - q[0]) / 1000), ey = end[2] - q[2];
    const power = Math.max(0.15, Math.min(1, len / (230 * sc)));
    if (len < 12 * sc) return { kind: 'drop', ax: 0, power: 0.3, spin: 0.6, label: 'tap: drop shot' };
    if (dy > 18 * sc && dy > Math.abs(dx) * 0.6) return { kind: 'lob', ax: Math.max(-1, Math.min(1, dx / (120 * sc))), power, spin: 0.5, label: 'lob' };
    const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180)));
    if (shift) return { kind: 'slice', ax, power, spin: 0.6, label: 'slice (Shift)' };
    if (alt) return { kind: 'flat', ax, power, spin: 0, label: 'flat (Alt)' };
    if (ey > 5 * sc) { const amt = Math.max(0.2, Math.min(1, ey / (30 * sc))); return len < 85 * sc ? { kind: 'drop', ax, power: Math.min(power, 0.4), spin: amt, label: 'drop shot' } : { kind: 'slice', ax, power, spin: amt, label: `slice ${Math.round(amt * 100)}%` }; }
    const upAvg = -dy / T, upEnd = -ey / eT, ratio = upEnd / Math.max(1, upAvg);
    if (ratio > 1.3) { const sp = Math.max(0.45, Math.min(1, 0.45 + (ratio - 1.3) * 0.45)); return { kind: 'drive', ax, power, spin: sp, label: `topspin whip ${Math.round(sp * 100)}%` }; }
    if (ratio < 0.35) return { kind: 'flat', ax, power, spin: 0, label: 'flat (stopped before release)' };
    return { kind: 'drive', ax, power, spin: 0.45, label: 'topspin' };
  }
  cv.addEventListener('pointerup', e => {
    const D = G.drag; G.drag = null; if (!D || G.paused) return;
    if (G.over) return;
    if (G.drillDone) { restartDrill(); return; }
    if (G.S && G.S.phase === 'over') { advance(); return; }
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy), isServe = serving();
    if (isServe && G.S.phase === 'ready') { push({ type: 'toss' }); return; }
    const sc = Math.min(innerWidth, innerHeight) / 700;
    if (isServe) {
      if (len < 12 * sc) { push({ type: 'swing', ax: 0, power: 0.3, kind: 'flat' }); return; }
      const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180))), power = Math.max(0.15, Math.min(1, len / (230 * sc)));
      const now = performance.now(), recent = D.pts.filter(p => p[0] >= now - 80), flick = recent.length > 1 && recent[0][2] - recent[recent.length - 1][2] > 22 * sc && dy < 0;
      push({ type: 'swing', ax, power, kind: G.shift ? 'slice' : flick ? 'kick' : 'flat' }); return;
    }
    const sh = dragShape(D, G.shift, e.altKey);
    push({ type: 'swing', ax: sh.ax, power: sh.power, spin: sh.spin, kind: sh.kind });
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  function advance() { if (G.over || G.drillDone) return; newPoint(); }
  function restartDrill() { G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false; G.pointNo = 0; newPoint(); }

  // ---------- camera ----------
  const CAMS = [
    { name: 'Broadcast', pos: () => [0, -K.L - 16, 10.5], tgt: () => [0, -2, 0], fov: 44 },
    { name: 'Follow', pos: () => { const H = G.S.pl.H; return [H.x * 0.55, H.y - 6.5, 3.4]; }, tgt: () => { const H = G.S.pl.H; return [H.x * 0.25, H.y + 15, 0.4]; }, fov: 58 },
    { name: 'Low', pos: () => [0, -K.L - 5.5, 2.3], tgt: () => [0, 5, 0.9], fov: 58 },
    { name: 'Side', pos: () => [25, 0, 6.5], tgt: () => [0, 0, 0.6], fov: 44 },
    { name: 'Top', pos: () => [0, -0.01, 44], tgt: () => [0, 0, 0], fov: 42, up: [0, 1, 0] }
  ];
  let V = null;
  function setCam(W, H) {
    const c = CAMS[G.cam], p = c.pos(), t = c.tgt(), up = c.up || [0, 0, 1];
    let f = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    V = { p, f, r, u, cx: W / 2, cy: H / 2, focal: (H / 2) / Math.tan(c.fov * Math.PI / 360) };
  }
  function proj(x, y, z) {
    const dx = x - V.p[0], dy = y - V.p[1], dz = z - V.p[2];
    const zc = dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; if (zc < 0.2) return null;
    return [V.cx + V.focal * (dx * V.r[0] + dy * V.r[1] + dz * V.r[2]) / zc, V.cy - V.focal * (dx * V.u[0] + dy * V.u[1] + dz * V.u[2]) / zc, zc];
  }
  const scale = (zc, m) => V.focal * m / zc;

  // ---------- drawing helpers ----------
  function poly(pts, fill, stroke, lw) {
    const P = pts.map(p => proj(p[0], p[1], p[2] || 0)); if (P.some(p => !p)) return;
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function line(x0, y0, x1, y1, w, col) { // ground line as a thin quad
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * w / 2, ny = dx / l * w / 2;
    poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], col);
  }
  function ellipseG(x, y, rx, col, z) { // ellipse lying on the ground
    const P = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; P.push([x + Math.cos(a) * rx, y + Math.sin(a) * rx, z || 0.001]); } poly(P, col);
  }
  function ringG(x, y, rad, col, lw) {
    const P = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; const p = proj(x + Math.cos(a) * rad, y + Math.sin(a) * rad, 0.01); if (!p) return; P.push(p); }
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = col; ctx.lineWidth = lw || 2; ctx.stroke();
  }

  function drawCourt(sf) {
    poly([[-22, -32], [22, -32], [22, 32], [-22, 32]], sf.surround);
    poly([[-K.WD - 0.05, -K.L - 0.05], [K.WD + 0.05, -K.L - 0.05], [K.WD + 0.05, K.L + 0.05], [-K.WD - 0.05, K.L + 0.05]], sf.court);
    const lc = sf.line, w = 0.05, L = K.L, W = K.W, WD = K.WD, sv = K.svc;
    for (const s of [-1, 1]) { line(-WD, s * L, WD, s * L, w * 2, lc); line(s * WD, -L, s * WD, L, w, lc); line(s * W, -L, s * W, L, w, lc); line(-W, s * sv, W, s * sv, w, lc); line(0, s * L, 0, s * (L - 0.1), w, lc); }
    line(0, -sv, 0, sv, w, lc);
  }
  function drawNet() {
    const P = 6.4, h = Ph.netH, pts = [];
    for (let i = 0; i <= 20; i++) { const x = -P + i / 20 * 2 * P; pts.push([x, 0, Math.abs(x) > K.stickX ? K.postH : h(C, x)]); }
    poly([[-P, 0, 0], [P, 0, 0], ...pts.slice().reverse()], 'rgba(20,18,16,0.55)');
    const T = pts.map(p => proj(...p)); if (T.every(Boolean)) { ctx.beginPath(); T.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = '#f4f1e8'; ctx.lineWidth = Math.max(1.5, scale(T[10][2], 0.05)); ctx.stroke(); }
    for (const x of [-P, P, -K.stickX, K.stickX]) { const a = proj(x, 0, 0), b = proj(x, 0, x === P || x === -P ? K.postH : K.postH); if (a && b) { ctx.strokeStyle = '#d8d2c8'; ctx.lineWidth = Math.max(1, scale(a[2], 0.06)); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
  }

  function racquetPose(P, S) {
    const A = P.anim, sw = P.swing; let u = null, serve = false, fore = true;
    if (sw && S.tick >= sw.tick) { u = (S.tick - sw.tick) / (sw.dur * HZ); serve = !!sw.serve; fore = P.plan ? P.plan.fore : true; }
    else if (A && S.tick - A.tick < (A.dur + 0.5) * HZ) { u = (S.tick - A.tick) / (A.dur * HZ); serve = !!A.serve; fore = A.fore !== false; }
    return { u, serve, fore };
  }
  function drawPlayer(P, S, col, dark, sel) {
    const base = proj(P.x, P.y, 0); if (!base) return;
    ellipseG(P.x, P.y, 0.42, 'rgba(0,0,0,0.25)');
    if (P.who === 'H') { // phase ring: blue = POSITION (WASD moves you), orange = FOOTWORK (WASD sets the stroke)
      const srv = S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'), fw = Sim.footworkPhase(S, P) || srv;
      ringG(P.x, P.y, 0.55, fw ? 'rgba(255,84,8,0.9)' : 'rgba(108,196,255,0.85)', 2.5);
      if (S.guides.path || srv) { const tag = srv ? 'SERVE · ' + (P.serveFoot ? P.serveFoot.toUpperCase() : 'W flat · S kick · A/D slice') : fw ? ['FOOTWORK', P.fwd === 'in' ? 'IN' : P.fwd === 'back' ? 'BACK' : '', Math.abs(P.shuffle) > 0.05 ? (P.shuffle > 0 ? 'shuffle R' : 'shuffle L') : ''].filter(Boolean).join(' · ') : (S.phase === 'play' || S.phase === 'ready' || S.phase === 'toss') ? 'POSITION' : '';
        if (tag) { ctx.fillStyle = fw ? '#FF5408' : '#6cc4ff'; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(tag, base[0], base[1] + 22); ctx.textAlign = 'left'; } }
    }
    if (S.tick < P.downUntil && S.tick > P.diveUntil && P.diveUntil >= 0) { // on the floor after a dive
      const sgn = P.diveDir === 'a' ? -1 : P.diveDir === 'd' ? 1 : 0, a = proj(P.x, P.y, 0.15), b = proj(P.x + sgn * 1.3 * P.f, P.y + (sgn ? 0 : P.f * 1.3), 0.2);
      if (a && b) { ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = scale(a[2], 0.46); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      return;
    }
    const right = [P.f, 0], fwd = [0, P.f];
    const pz = (z, dxl, dyl) => proj(P.x + right[0] * dxl + fwd[0] * dyl, P.y + right[1] * dxl + fwd[1] * dyl, z);
    // body capsule and head, with rabbit ears (it is Scout, after all)
    const b0 = pz(0.15, 0, 0), b1 = pz(1.2, 0, 0), hd = pz(1.45, 0, 0); if (!b0 || !b1 || !hd) return;
    const bw = scale(b1[2], 0.46);
    ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = bw; ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke();
    for (const s of [-1, 1]) { const e0 = pz(1.6, s * 0.08, 0), e1 = pz(2.0, s * 0.16, -0.05); if (e0 && e1) { ctx.lineWidth = scale(e1[2], 0.09); ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.stroke(); } }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(hd[0], hd[1], scale(hd[2], 0.2), 0, Math.PI * 2); ctx.fill();
    // racquet
    const R = racquetPose(P, S), side = (R.fore ? 1 : -1) * P.hand;
    let hand, head;
    if (R.serve && R.u != null) { const u = Math.min(1.4, Math.max(0, R.u)); const zh = 1.0 + 1.75 * Math.sin(Math.min(1, u) * Math.PI / 2); hand = [P.hand * 0.25, 0.15, 1.5 + 0.6 * Math.min(1, u)]; head = [P.hand * 0.25, 0.35 + 0.4 * (u > 1 ? u - 1 : 0), zh]; }
    else {
      let a; if (R.u == null) a = -0.35; else { const u = Math.max(0, R.u); a = u <= 1 ? -1.9 + 2.0 * u : Math.min(1.9, 0.1 + 1.8 * (u - 1) / 0.4); }
      hand = [side * 0.3, 0.1, 1.0]; head = [side * 0.3 + side * 0.62 * Math.cos(a), 0.1 + 0.62 * Math.sin(a), 1.0 + (R.u == null ? 0.1 : 0)];
    }
    const h0 = pz(hand[2], hand[0], hand[1]), h1 = pz(head[2], head[0], head[1]);
    if (h0 && h1) { ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.5, scale(h1[2], 0.035)); ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.lineTo(h1[0], h1[1]); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(h1[0], h1[1], scale(h1[2], 0.15), scale(h1[2], 0.12), 0, 0, Math.PI * 2); ctx.stroke(); }
    if (sel) { ctx.fillStyle = col; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(sel, hd[0], hd[1] - scale(hd[2], 0.8)); ctx.textAlign = 'left'; }
  }
  function drawBall(B) {
    ellipseG(B.x, B.y, 0.05 + Math.min(0.08, B.z * 0.02), 'rgba(0,0,0,' + Math.max(0.12, 0.42 - B.z * 0.08).toFixed(2) + ')');
    for (let i = 0; i < G.trail.length; i++) { const t = G.trail[i], p = proj(t[0], t[1], t[2]); if (!p) continue; ctx.fillStyle = `rgba(222,245,90,${(i / G.trail.length * 0.35).toFixed(2)})`; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, scale(p[2], 0.03)), 0, Math.PI * 2); ctx.fill(); }
    const p = proj(B.x, B.y, B.z); if (!p) return;
    ctx.fillStyle = '#e2f55a'; ctx.strokeStyle = '#6f7a20'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(2.5, scale(p[2], 0.07)), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // ---------- guides ----------
  function updatePath(S) {
    const key = S.lastHitTick + ':' + S.cord + ':' + S.phase;
    if (S.phase !== 'play' || S.lastHitter !== 'O') { G.path = null; G.pathKey = key; return; }
    if (key === G.pathKey) return;
    G.pathKey = key; G.path = Ph.flight(C, S.ball, S.sf, { maxBounces: 2, maxT: 4, every: 4 });
  }
  function drawGuides(S) {
    const g = S.guides, H = S.pl.H;
    if (G.path && (g.path || g.bounce)) {
      if (g.path) { ctx.setLineDash([3, 6]); ctx.strokeStyle = 'rgba(226,245,90,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); let first = true; for (const q of G.path.pts) { const p = proj(q[1], q[2], q[3]); if (!p) continue; if (first) { ctx.moveTo(p[0], p[1]); first = false; } else ctx.lineTo(p[0], p[1]); } ctx.stroke(); ctx.setLineDash([]); }
      const b = G.path.events.find(e => e.type === 'bounce'); if (b) ringG(b.x, b.y, 0.22, 'rgba(226,245,90,0.85)', 2);
    }
    if (H.plan && S.phase === 'play' && S.lastHitter === 'O' && g.path) {
      const pl = H.plan; ringG(pl.cx, pl.cy, 0.3, 'rgba(255,84,8,0.9)', 2);
      const a = proj(pl.cx, pl.cy, 0.01), b = proj(pl.cx, pl.cy, pl.cz); if (a && b) { ctx.strokeStyle = 'rgba(255,84,8,0.6)'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,84,8,0.95)'; ctx.font = '11px system-ui'; ctx.fillText('contact ' + pl.cz.toFixed(1) + ' m', b[0] + 8, b[1]); }
    }
    // timing ring: shrinks onto the ball; release when it turns green
    if (g.ring && S.ball) {
      let ticksLeft = null; const power = currentPower();
      if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing) ticksLeft = H.plan.tick - Math.round(Sim.swingDur(S, H, power) * HZ) - S.tick;
      if (S.phase === 'toss' && S.server === 'H' && !H.swing) { const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g; ticksLeft = Math.round(t * HZ) - Math.round(s.swingDur * S.kit.pickup * HZ); }
      if (ticksLeft != null && ticksLeft > -40) {
        const p = proj(S.ball.x, S.ball.y, S.ball.z); if (p) { const near = Math.abs(ticksLeft) <= 6, r = Math.max(6, Math.min(44, 6 + ticksLeft * 0.45));
          ctx.strokeStyle = near ? '#3be37a' : ticksLeft < 0 ? 'rgba(255,90,90,0.8)' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = near ? 3 : 2; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
  }
  function currentPower() {
    if (G.charge) return Math.min(1, 0.2 + (performance.now() - G.charge.t) / 600);
    if (G.drag) { const sc = Math.min(innerWidth, innerHeight) / 700; return Math.max(0.15, Math.min(1, Math.hypot(G.drag.x - G.drag.x0, G.drag.y - G.drag.y0) / (230 * sc))); }
    return 0.7;
  }
  function drawAim(S) {
    const D = G.drag; if (!D || !S) return;
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy); if (len < 6) return;
    ctx.strokeStyle = 'rgba(255,84,8,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(D.x0, D.y0); ctx.lineTo(D.x, D.y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,84,8,0.85)'; ctx.beginPath(); ctx.arc(D.x0, D.y0, 4, 0, Math.PI * 2); ctx.fill();
    const sc = Math.min(innerWidth, innerHeight) / 700, ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180))), p = Math.max(0.15, Math.min(1, len / (230 * sc)));
    let tx, ty;
    if (serving()) { const sgn = (S.side === 'deuce' ? 1 : -1) * S.pl.O.f; tx = sgn * K.W / 2 + ax * (K.W / 2 - 0.35); ty = K.svc - 0.9; }
    else { tx = ax * (K.W - C.ai.aimMargin); ty = K.L - (C.hit.depthMargin[0] + (C.hit.depthMargin[1] - C.hit.depthMargin[0]) * p); }
    ringG(tx, ty, 0.35, 'rgba(255,84,8,0.9)', 2);
    const label = serving() ? (G.shift ? 'slice serve' : 'flat serve (flick up = kick)') : dragShape(D, G.shift, false).label;
    ctx.fillStyle = '#F2EBE8'; ctx.font = '12px system-ui'; ctx.fillText(Math.round(p * 100) + '% pace · ' + label, D.x + 10, D.y - 8);
  }

  // ---------- HUD ----------
  function hud(S, W, H) {
    const pad = 14; ctx.textBaseline = 'alphabetic';
    if (G.match) {
      const M = G.match, lab = Sc.label(M, ['Scout', oppName()]), srv = Sc.serverOf(M), rows = [['SCOUT', 0], [oppName().toUpperCase(), 1]];
      const setCols = M.sets.length, w = 210 + setCols * 26;
      ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.fillRect(pad, pad, w, 58);
      rows.forEach(([name, i], r) => {
        const y = pad + 22 + r * 24;
        ctx.fillStyle = i === 0 ? '#FF5408' : '#F2EBE8'; ctx.font = '600 13px system-ui'; ctx.fillText(name.slice(0, 18), pad + 18, y);
        if (srv === i && !M.winner) { ctx.fillStyle = '#e2f55a'; ctx.beginPath(); ctx.arc(pad + 8, y - 4, 3.5, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#b9b1ab'; ctx.font = '13px system-ui';
        M.sets.forEach((s, k) => ctx.fillText(String(s[i]), pad + 150 + k * 26, y));
        ctx.fillStyle = '#F2EBE8'; ctx.fillText(String(lab.games[i]), pad + 150 + setCols * 26, y);
        ctx.fillStyle = '#FF5408'; ctx.font = '600 14px system-ui'; ctx.fillText(lab.pts[i], pad + 180 + setCols * 26, y);
      });
      if (lab.call) { ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.font = '600 12px system-ui'; const tw = ctx.measureText(lab.call).width; ctx.fillRect(pad, pad + 60, tw + 16, 20); ctx.fillStyle = '#e2f55a'; ctx.fillText(lab.call, pad + 8, pad + 74); }
    } else if (G.drillId) {
      const D = C.drills[G.drillId], dr = G.drill, best = drillBest()[G.drillId];
      ctx.font = '12px system-ui'; const tw = Math.max(260, ctx.measureText(D.teach).width + 20);
      ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.fillRect(pad, pad, tw, 64); ctx.fillStyle = '#FF5408'; ctx.font = '600 13px system-ui';
      ctx.fillText(`DRILL · ${D.label}`, pad + 10, pad + 19); ctx.fillStyle = '#F2EBE8'; ctx.font = '12px system-ui'; ctx.fillText(D.teach, pad + 10, pad + 37);
      ctx.fillStyle = '#b9b1ab'; ctx.fillText(`Ball ${Math.min(dr.n + 1, C.drillBalls)} of ${C.drillBalls} · ${dr.ok} good${best != null ? ` · best ${best}` : ''}`, pad + 10, pad + 55);
      dr.results.forEach((g, i) => { ctx.fillStyle = g ? '#3be37a' : '#ff6b5a'; ctx.beginPath(); ctx.arc(pad + tw - 14 - (C.drillBalls - 1 - i) * 11, pad + 51, 4, 0, Math.PI * 2); ctx.fill(); });
    } else if (G.stats) {
      const P = G.stats.practice; ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.fillRect(pad, pad, 250, 46); ctx.fillStyle = '#F2EBE8'; ctx.font = '600 13px system-ui';
      ctx.fillText(`PRACTICE · ${P.good}/${P.n} in · streak ${P.streak} (best ${P.best})`, pad + 10, pad + 19); ctx.fillStyle = '#b9b1ab'; ctx.font = '12px system-ui'; ctx.fillText('Feed: ' + (S.feedKind || '-'), pad + 10, pad + 37);
    }
    // context, top right
    const sf = S.sf; ctx.font = '12px system-ui'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,235,232,0.8)';
    ctx.fillText(`${sf.label}, ${sf.city} · ${oppName()} · ${S.kit.name}`, W - pad, pad + 12);
    ctx.fillText(`Cam: ${CAMS[G.cam].name} (C) · helper ${S.guides.label}${G.slow ? ' · SLOW-MO' : ''}`, W - pad, pad + 28);
    ctx.textAlign = 'left';
    // feedback (Scout's last swing) and calls (FAULT / OUT / ACE)
    const now = S.tick;
    if (S.fb && now - S.fb.tick < 1.8 * HZ) { const t = S.fb.text, col = t === 'PERFECT' ? '#3be37a' : t === 'FRAME' || t === 'MISSED' || t === 'TOO LATE' ? '#ff6b5a' : '#ffd166';
      ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.font = '700 22px system-ui'; ctx.fillText(t, W / 2, pad + 30); ctx.fillStyle = '#F2EBE8'; ctx.font = '13px system-ui'; ctx.fillText(S.fb.sub, W / 2, pad + 50); ctx.textAlign = 'left'; }
    if (S.call && now - S.call.tick < 1.6 * HZ && !G.drillDone) { ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,8,5,0.75)'; ctx.fillRect(W / 2 - 150, H * 0.36 - 34, 300, 58); ctx.fillStyle = S.result && S.result.winner === 'H' ? '#3be37a' : '#F2EBE8';
      ctx.font = '700 26px system-ui'; ctx.fillText(S.call.text, W / 2, H * 0.36); ctx.font = '12px system-ui'; ctx.fillStyle = '#b9b1ab'; ctx.fillText(S.call.sub || '', W / 2, H * 0.36 + 17); ctx.textAlign = 'left'; }
    if (G.banner && G.banner.text && performance.now() - G.banner.t < 1800) { ctx.textAlign = 'center'; ctx.fillStyle = '#FF5408'; ctx.font = '700 30px system-ui'; ctx.fillText(G.banner.text, W / 2, H * 0.27); ctx.textAlign = 'left'; }
    // coach: the read before contact, then the review of Scout's shot
    const Hh = S.pl.H, cmode = S.guides.coach;
    if ((cmode === 'full' || cmode === 'hints') && Hh.rec && Sim.footworkPhase(S, Hh)) {
      const t1 = Hh.rec.label, t2 = cmode === 'full' ? Hh.rec.how : '';
      ctx.font = '600 14px system-ui'; const w1 = ctx.measureText(t1).width; ctx.font = '13px system-ui'; const w2 = t2 ? ctx.measureText(t2).width : 0, bw = Math.max(w1, w2) + 28;
      ctx.fillStyle = 'rgba(10,8,5,0.78)'; ctx.fillRect(W / 2 - bw / 2, H - 92, bw, t2 ? 46 : 28);
      ctx.textAlign = 'center'; ctx.fillStyle = '#FF5408'; ctx.font = '600 14px system-ui'; ctx.fillText(t1, W / 2, H - 73); if (t2) { ctx.fillStyle = '#F2EBE8'; ctx.font = '13px system-ui'; ctx.fillText(t2, W / 2, H - 55); } ctx.textAlign = 'left';
    } else if ((cmode === 'full' || cmode === 'hints') && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss')) {
      const second = S.serveNo === 2 || (S.drill && S.drill.check === 'kick'), t1 = second ? 'SECOND SERVE' : 'FIRST SERVE';
      const t2 = cmode !== 'full' ? '' : second ? 'Press S for a kick serve: it clears the net high and has the biggest timing window' : 'Tap W for flat (pace), A/D for slice (curves wide) or S for kick (safe), then toss';
      ctx.font = '600 14px system-ui'; const w1 = ctx.measureText(t1).width; ctx.font = '13px system-ui'; const w2 = t2 ? ctx.measureText(t2).width : 0, bw = Math.max(w1, w2) + 28;
      ctx.fillStyle = 'rgba(10,8,5,0.78)'; ctx.fillRect(W / 2 - bw / 2, H - 92, bw, t2 ? 46 : 28);
      ctx.textAlign = 'center'; ctx.fillStyle = '#FF5408'; ctx.font = '600 14px system-ui'; ctx.fillText(t1, W / 2, H - 73); if (t2) { ctx.fillStyle = '#F2EBE8'; ctx.font = '13px system-ui'; ctx.fillText(t2, W / 2, H - 55); } ctx.textAlign = 'left';
    } else if (S.coach && now - S.coach.tick < 2.2 * HZ) {
      ctx.font = '13px system-ui'; const t = 'Coach: ' + S.coach.text, bw = ctx.measureText(t).width + 24;
      ctx.fillStyle = 'rgba(10,8,5,0.78)'; ctx.fillRect(W / 2 - bw / 2, H - 82, bw, 26); ctx.textAlign = 'center'; ctx.fillStyle = S.coach.text === 'Good read.' ? '#3be37a' : '#ffd166'; ctx.fillText(t, W / 2, H - 64); ctx.textAlign = 'left';
    }
    // prompts
    ctx.textAlign = 'center'; ctx.font = '13px system-ui'; ctx.fillStyle = 'rgba(242,235,232,0.85)';
    let prompt = '';
    if (G.over) prompt = 'Match over · Space for the menu';
    else if (S.phase === 'ready' && S.server === 'H') prompt = (S.serveNo === 2 ? 'Second serve · ' : '') + 'Space or click to toss';
    else if (S.phase === 'toss' && S.server === 'H') prompt = 'Drag and release near the top' + (S.pl.H.serveFoot ? '' : ' (or tap W / S / A/D for flat, kick or slice)');
    else if (G.drillDone) prompt = '';
    else if (S.phase === 'over' || S.phase === 'dead') prompt = G.practice ? '' : 'Space or click for the next point';
    if (prompt) ctx.fillText(prompt, W / 2, H - 22);
    ctx.textAlign = 'left';
    // last shot readout
    if (S.lastShot) { const L = S.lastShot; ctx.font = '12px system-ui'; ctx.fillStyle = 'rgba(242,235,232,0.75)'; ctx.fillText(`${L.who === 'H' ? 'Scout' : oppName()}: ${Math.round(L.speed * 3.6)} km/h · ${L.rpm.toLocaleString('en')} rpm ${L.spin || ''} · ${L.kind}`, pad, H - 22); }
    if (G.over && G.match) { const st = G.stats; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,8,5,0.85)'; ctx.fillRect(W / 2 - 190, H * 0.42, 380, 92); ctx.fillStyle = '#F2EBE8'; ctx.font = '600 15px system-ui';
      ctx.fillText(G.match.sets.map(s => s.join('-')).join('  '), W / 2, H * 0.42 + 28); ctx.font = '12px system-ui'; ctx.fillStyle = '#b9b1ab';
      ctx.fillText(`Scout: ${st.H.winners} winners, ${st.H.errors} errors, ${st.H.aces} aces, ${st.H.df} double faults`, W / 2, H * 0.42 + 52);
      ctx.fillText(`${oppName()}: ${st.O.winners} winners, ${st.O.errors} errors, ${st.O.aces} aces, ${st.O.df} double faults`, W / 2, H * 0.42 + 70); ctx.textAlign = 'left'; }
    if (G.drillDone) {
      const dr = G.drill, st = starsFor(dr.ok), best = drillBest()[G.drillId];
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,8,5,0.9)'; ctx.fillRect(W / 2 - 200, H * 0.36, 400, 120);
      ctx.fillStyle = '#FF5408'; ctx.font = '700 22px system-ui'; ctx.fillText(`${dr.ok} of ${C.drillBalls} good`, W / 2, H * 0.36 + 34);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(W / 2 - 28 + i * 28, H * 0.36 + 58, 9, 0, Math.PI * 2); if (i < st) { ctx.fillStyle = '#ffd166'; ctx.fill(); } else { ctx.strokeStyle = '#6f6660'; ctx.lineWidth = 2; ctx.stroke(); } }
      ctx.fillStyle = '#b9b1ab'; ctx.font = '12px system-ui'; ctx.fillText(`${st} of 3 stars (5, 7 and 9 good) · best ${best}/${C.drillBalls}`, W / 2, H * 0.36 + 88);
      ctx.fillStyle = '#F2EBE8'; ctx.fillText('Space or click: go again · Esc: menu', W / 2, H * 0.36 + 108); ctx.textAlign = 'left';
    }
    if (G.debug) debugPanel(S, W, H);
  }
  function debugPanel(S, W, H) {
    const B = S.ball, Hh = S.pl.H, O = S.pl.O, lines = [
      `tick ${S.tick} · phase ${S.phase} · serve ${S.serveNo} ${S.side} · last ${S.lastHitter} · bounces ${S.bounces}`,
      B ? `ball x ${B.x.toFixed(2)} y ${B.y.toFixed(2)} z ${B.z.toFixed(2)} · v ${(Math.hypot(B.vx, B.vy, B.vz) * 3.6).toFixed(0)} km/h · spin ${Math.round(Math.hypot(B.wx, B.wy, B.wz) / Ph.RPM)} rpm` : 'ball -',
      `Scout x ${Hh.x.toFixed(2)} y ${Hh.y.toFixed(2)} · plan ${Hh.plan ? `t+${Hh.plan.tick - S.tick} z ${Hh.plan.cz.toFixed(2)} ${Hh.plan.fore ? 'FH' : 'BH'}${Hh.plan.volley ? ' volley' : ''} ${Hh.plan.ok ? '' : 'STRETCH'}` : '-'}`,
      `Opp x ${O.x.toFixed(2)} y ${O.y.toFixed(2)} · plan ${O.plan ? `t+${O.plan.tick - S.tick} ${O.swing && O.swing.ai ? O.swing.ai.kind + ' diff ' + O.swing.ai.diff.toFixed(2) : ''}` : '-'}`,
      `kit ${S.kit.name}: sweet ${(S.kit.sweetR * 100).toFixed(1)} cm · power ${S.kit.power.toFixed(2)} · pickup ${S.kit.pickup.toFixed(2)} · spin ${S.kit.spin.toFixed(2)} · seed ${S.seed}`
    ];
    ctx.fillStyle = 'rgba(10,8,5,0.8)'; ctx.fillRect(14, H - 130, 560, 96); ctx.fillStyle = '#cfe'; ctx.font = '11px ui-monospace, Menlo, monospace';
    lines.forEach((l, i) => ctx.fillText(l, 22, H - 112 + i * 17));
  }

  // ---------- frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
    const S = G.S;
    if (S && !G.paused) {
      G.acc += dt * (G.slow ? 0.25 : 1); let n = 0;
      while (G.acc >= 1 / HZ && n < 48) {
        while (G.queue.length) Sim.input(S, G.queue.shift());
        if (G.demo) for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 12 })) Sim.input(S, e);
        Sim.step(S); G.acc -= 1 / HZ; n++;
        if (S.ball && S.tick % 3 === 0 && (S.phase === 'play' || S.phase === 'dead')) { G.trail.push([S.ball.x, S.ball.y, S.ball.z]); if (G.trail.length > 26) G.trail.shift(); }
        if (S.result && !G.scored) onResult();
      }
      if (S.phase === 'over' && !G.over && !G.drillDone) { if (!G.nextAt) G.nextAt = now + (G.practice || G.demo ? 300 : 900); else if (now >= G.nextAt) advance(); }
    }
    ctx.fillStyle = '#23201e'; ctx.fillRect(0, 0, W, H);
    if (!S) return;
    setCam(W, H); updatePath(S);
    drawCourt(S.sf);
    // Hawk-Eye style marks of recent bounces
    for (const e of S.log.filter(e => e.type === 'bounce').slice(-3)) ellipseG(e.x, e.y, 0.06, 'rgba(255,255,255,0.35)');
    drawGuides(S);
    // painter's order by camera depth (far first)
    const items = [{ p: [0, 0, 0.5], d: () => drawNet() }, { p: [S.pl.O.x, S.pl.O.y, 1], d: () => drawPlayer(S.pl.O, S, '#d9d0c7', '#3a322c', '') }, { p: [S.pl.H.x, S.pl.H.y, 1], d: () => drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '') }];
    if (S.ball) items.push({ p: [S.ball.x, S.ball.y, S.ball.z], d: () => drawBall(S.ball) });
    const depth = it => { const q = it.p, dx = q[0] - V.p[0], dy = q[1] - V.p[1], dz = q[2] - V.p[2]; return dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; };
    if (G.cam === 3) items.sort((a, b) => depth(b) - depth(a));
    else items.sort((a, b) => Math.abs(b.p[1] - V.p[1]) - Math.abs(a.p[1] - V.p[1]));
    for (const it of items) it.d();
    drawAim(S);
    hud(S, W, H);
  }

  buildMenu();
  if (url.has('play')) startMatch(); else openMenu();
  requestAnimationFrame(frame);
  window.__smash = G; G.api = { newPoint, onResult, restartDrill, startMatch }; // debug hooks for scripted checks
})();
