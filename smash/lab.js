// Rally Lab: drives the real shot model (sim.shotModel / sim.serveModel) and physics (physics.js). No game state.
(function () {
  const C = window.SMASH_CFG, Ph = window.SmashPhysics, Sim = window.SmashSim, K = C.court, DEG = Ph.DEG;
  const $ = id => document.getElementById(id);
  const kinds = { ground: ['drive', 'flat', 'slice', 'lob', 'drop'], serve: ['flat', 'slice', 'kick'] };
  const fill = (el, list, cur) => { el.innerHTML = list.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join(''); };
  fill($('racquet'), Object.entries(C.racquets).map(([k, r]) => [k, r.name]), C.defaultRacquet);
  fill($('surface'), Object.entries(C.surfaces).map(([k, s]) => [k, `${s.label}, ${s.city}`]), C.defaultSurface);
  fill($('strings'), Object.entries(C.strings).map(([k, s]) => [k, s.name]), C.defaultStrings);

  const PRESETS = {
    'Rally forehand': { mode: 'ground', kind: 'drive', side: 'fore', ax: 0.3, p: 0.65, err: 0, adx: 0.8, z: 0.95, cy: -12.6, cx: 1.5, vin: 22, volley: '0', spin: 0.45, fwd: 'neutral', stance: 'neutral', moving: 0 },
    'Whip topspin': { mode: 'ground', kind: 'drive', side: 'fore', ax: -0.4, p: 0.9, err: 0, adx: 0.8, z: 0.8, cy: -13, cx: 2, vin: 24, volley: '0', spin: 1, fwd: 'neutral', stance: 'open', moving: 0 },
    'On the rise (W)': { mode: 'ground', kind: 'flat', side: 'fore', ax: 0.6, p: 0.8, err: 0, adx: 0.8, z: 1.0, cy: -11.2, cx: 1.2, vin: 26, volley: '0', spin: 0, fwd: 'in', stance: 'closed', moving: 0 },
    'Drop back vs heavy ball (S)': { mode: 'ground', kind: 'drive', side: 'fore', ax: 0, p: 0.6, err: 0, adx: 0.8, z: 1.0, cy: -15.5, cx: 1, vin: 18, volley: '0', spin: 0.6, fwd: 'back', stance: 'neutral', moving: 0 },
    'Inside-out forehand': { mode: 'ground', kind: 'drive', side: 'fore', ax: 0.75, p: 0.8, err: 0, adx: 0.8, z: 1.0, cy: -12.5, cx: -2.2, vin: 24, volley: '0', spin: 0.55, fwd: 'neutral', stance: 'open', moving: 0 },
    'x Flat from a low slice': { mode: 'ground', kind: 'flat', side: 'fore', ax: 0, p: 0.9, err: 0, adx: 0.8, z: 0.3, cy: -12.4, cx: 1, vin: 22, volley: '0', spin: 0, fwd: 'neutral', stance: 'neutral', moving: 0 },
    'x Running forehand': { mode: 'ground', kind: 'drive', side: 'fore', ax: -0.6, p: 0.8, err: 0, adx: 0.8, z: 0.9, cy: -12.6, cx: 3.6, vin: 25, volley: '0', spin: 0.45, fwd: 'neutral', stance: 'neutral', moving: 5 },
    'Heavy topspin': { mode: 'ground', kind: 'drive', side: 'fore', ax: -0.4, p: 0.95, err: 0, adx: 0.8, z: 1.1, cy: -13, cx: 2, vin: 25, volley: '0' },
    'Flat winner': { mode: 'ground', kind: 'flat', side: 'fore', ax: 0.8, p: 0.95, err: 0, adx: 0.8, z: 1.0, cy: -8, cx: 1, vin: 18, volley: '0' },
    'Slice backhand': { mode: 'ground', kind: 'slice', side: 'back', ax: 0.2, p: 0.6, err: 0, adx: 0.7, z: 0.8, cy: -12.5, cx: -2, vin: 24, volley: '0' },
    'Defensive lob': { mode: 'ground', kind: 'lob', side: 'fore', ax: 0, p: 0.5, err: 0, adx: 0.9, z: 0.7, cy: -14, cx: 2.5, vin: 26, volley: '0' },
    'Drop shot': { mode: 'ground', kind: 'drop', side: 'fore', ax: -0.3, p: 0.3, err: 0, adx: 0.8, z: 0.9, cy: -9, cx: 0.5, vin: 18, volley: '0' },
    'Punch volley': { mode: 'ground', kind: 'drive', side: 'fore', ax: 0.6, p: 0.6, err: 0, adx: 0.75, z: 1.1, cy: -2.8, cx: 0.8, vin: 28, volley: '1' },
    'Flat serve': { mode: 'serve', kind: 'flat', ax: 0.4, p: 0.9, err: 0 },
    'Kick serve': { mode: 'serve', kind: 'kick', ax: -0.6, p: 0.7, err: 0 },
    'Slice serve wide': { mode: 'serve', kind: 'slice', ax: -0.8, p: 0.8, err: 0 },
    'x Late 45 ms': { mode: 'ground', kind: 'drive', side: 'fore', ax: 0.3, p: 0.65, err: 45, adx: 0.8, z: 0.95, cy: -12.6, cx: 1.5, vin: 22, volley: '0' },
    'x Cramped (frame)': { mode: 'ground', kind: 'drive', side: 'fore', ax: 0.3, p: 0.7, err: 10, adx: 0.2, z: 1.0, cy: -12.6, cx: 1.5, vin: 30, volley: '0' },
    'x Hard and flat, short target': { mode: 'ground', kind: 'flat', side: 'fore', ax: 0, p: 1, err: 0, adx: 0.8, z: 0.6, cy: -12.6, cx: 0, vin: 25, volley: '0' }
  };
  $('presets').innerHTML = Object.keys(PRESETS).map(k => `<button data-p="${k}">${k.replace(/^x /, 'Mistake: ')}</button>`).join('');
  $('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) apply(PRESETS[b.dataset.p]); });

  function apply(P) {
    $('mode').value = P.mode; fill($('kind'), kinds[P.mode].map(k => [k, k]), P.kind);
    const D = { spin: 0.45, fwd: 'neutral', stance: 'neutral', moving: 0 };
    for (const k of ['side', 'ax', 'p', 'err', 'adx', 'z', 'cy', 'cx', 'vin', 'volley', 'spin', 'fwd', 'stance', 'moving']) if (P[k] != null || D[k] != null) $(k).value = P[k] ?? D[k];
    render();
  }
  $('mode').addEventListener('change', () => { fill($('kind'), kinds[$('mode').value].map(k => [k, k]), kinds[$('mode').value][0]); render(); });
  document.querySelectorAll('input, select').forEach(el => el.addEventListener('input', render));

  // ---- compute one shot ----
  function shoot(over) {
    const v = id => (over && over[id] != null ? over[id] : $(id).value);
    const mode = v('mode'), kind = v('kind'), kit = Sim.racquetKit(C, v('racquet'), v('strings'), +v('tension')), sf = C.surfaces[v('surface')], err = +v('err') / 1000;
    const g = C.guides[v('guides')];
    if (mode === 'serve') {
      const s = C.serve, rf = -1, sgn = 1 * rf, boxCx = sgn * K.W / 2, P0 = { x: 0.7 + 0.22, y: -(K.L + 0.15) + 0.35, z: s.contactZ };
      const m = Sim.serveModel(C, { kit, isH: true, hand: 1, kind, p: +v('p'), ax: +v('ax'), err, boxCx, rf });
      const missed = Math.abs(err) > s.window * g.window;
      const a = Ph.aimShot(C, P0, { x: m.tx, y: m.ty }, m.speed, m.top, m.side);
      const mk = (dA, dE) => Ph.launch(C, P0, a.az + dA, a.elev + m.elevDet + dE, a.speed, m.top, m.side);
      const ball = mk(0, 0), fl = Ph.flight(C, ball, sf, { maxBounces: 2 });
      const b = fl.events.find(e => e.type === 'bounce'), net = fl.events.some(e => e.type === 'net');
      let verdict = missed ? 'miss' : net ? 'net' : 'out';
      if (!missed && !net && b) { const xx = b.x * sgn, t = C.ball.r + K.lineTol; if (b.y >= -t && b.y <= K.svc + t && xx >= -t && xx <= K.W + t) verdict = 'in'; }
      return { mode, m, a, P0, ball, fl, verdict, kit, sf, target: { x: m.tx, y: m.ty }, sig: { az: m.sigAz, el: m.sigE }, mk, speed: a.speed, rpm: Math.hypot(m.top, m.side), q: m.q, sweet: m.q > 0.95 };
    }
    const fore = v('side') === 'fore', volley = v('volley') === '1';
    const P0 = { x: +v('cx'), y: +v('cy'), z: +v('z') };
    const foot = { fwd: v('fwd'), stance: v('stance'), moving: +v('moving') };
    const m = Sim.shotModel(C, { kit, isH: true, hand: 1, f: 1, fore, adx: +v('adx'), z: +v('z'), err, vin: +v('vin'), spinIn: +v('spinIn'), volley, kind, p: +v('p'), ax: +v('ax'), spin: +v('spin'), kTimingMul: g.kTiming, cx: +v('cx'), foot, assist: g });
    const stroke = Sim.strokeOf(C, kind, +v('z'), volley, false), F = C.foot, sp = x => 1 + (x - 1) * g.strokeSpread;
    const win = C.hit.window * g.window * sp(C.strokes.window[stroke] || 1) * sp(foot.fwd === 'in' ? F.inWindow : foot.fwd === 'back' ? F.backWindow : 1);
    const missed = Math.abs(err) > win || +v('adx') > C.hit.reach || +v('adx') < C.hit.reachMin;
    const a = Ph.aimShot(C, P0, { x: m.tx, y: m.ty }, m.speed, m.top, m.side, m.elev != null ? { elev: m.elev } : null);
    const mk = (dA, dE) => Ph.launch(C, P0, a.az + m.azDet + dA, a.elev + m.elevDet + dE, a.speed, m.top, m.side);
    const ball = mk(0, 0), fl = Ph.flight(C, ball, sf, { maxBounces: 2 });
    const b = fl.events.find(e => e.type === 'bounce'), net = fl.events.some(e => e.type === 'net');
    let verdict = missed ? 'miss' : 'out';
    if (!missed && b) { const call = Sim.courtCall({ C, pl: { O: { f: -1 } } }, b.x, b.y, 'O'); verdict = net || call === 'net' ? 'net' : call === 'in' ? 'in' : 'out'; }
    return { mode, m, a, P0, ball, fl, verdict, kit, sf, win, target: { x: m.tx, y: m.ty }, sig: { az: Math.hypot(m.sigAzQ, m.sigTwist, m.sigAzBase, m.sigMove), el: Math.hypot(m.sigElevQ, m.sigElevBase) }, mk, speed: a.speed, rpm: Math.abs(m.top), q: m.q, sweet: m.sweet, frame: m.frame };
  }

  // make rate: sample the 1-sigma scatter (seeded, so it is stable) and count how often the ball lands in
  function makeRate(R) {
    if (R.verdict === 'miss') return 0;
    const r = Sim.rng(12345); let ins = 0; const N = 120;
    for (let i = 0; i < N; i++) {
      const b = R.mk(Sim.gauss(r) * R.sig.az, Sim.gauss(r) * R.sig.el);
      if (Ph.netClear(C, b) < 0) continue;
      const L = Ph.landNoNet(C, b), t = C.ball.r + K.lineTol;
      if (R.mode === 'serve') { const xx = -L.x; if (L.y >= -t && L.y <= K.svc + t && xx >= -t && xx <= K.W + t) ins++; }
      else if (L.y > 0 && L.y <= K.L + t && Math.abs(L.x) <= K.W + t) ins++;
    }
    return ins / N;
  }
  function afterBounce(fl) {
    const bs = fl.events.filter(e => e.type === 'bounce'), b = bs[0]; if (!b) return null;
    let apex = 0, atBase = null, tBase = null;
    for (const p of fl.pts) { if (p[0] <= b.t) continue; if (bs[1] && p[0] > bs[1].t) break; apex = Math.max(apex, p[3]); if (atBase == null && Math.abs(p[2]) >= K.L) { atBase = p[3]; tBase = p[0] - b.t; } }
    return { b, apex, atBase, tBase };
  }

  // ---- draw ----
  function sideView(R) {
    const cv = $('sideCv'), c = cv.getContext('2d'), W = cv.width, H = cv.height, X = y => (y + 17) / 34 * W, Y = z => H - 24 - z * (H - 40) / 4.2;
    c.clearRect(0, 0, W, H);
    c.fillStyle = R.sf.court; c.globalAlpha = 0.35; c.fillRect(X(-K.L), Y(0), X(K.L) - X(-K.L), 6); c.globalAlpha = 1;
    c.strokeStyle = '#999'; c.beginPath(); c.moveTo(0, Y(0)); c.lineTo(W, Y(0)); c.stroke();
    c.fillStyle = '#6f6660'; c.font = '11px system-ui';
    for (const [y, t] of [[-K.L, 'baseline'], [-K.svc, 'service'], [K.svc, 'service'], [K.L, 'baseline']]) { c.fillRect(X(y) - 1, Y(0) - 4, 2, 8); c.fillText(t, X(y) - 18, Y(0) + 18); }
    c.strokeStyle = '#333'; c.lineWidth = 3; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(0), Y(K.netH)); c.stroke(); c.lineWidth = 1;
    for (let z = 1; z <= 4; z++) { c.strokeStyle = '#e4dcd6'; c.beginPath(); c.moveTo(0, Y(z)); c.lineTo(W, Y(z)); c.stroke(); c.fillStyle = '#aaa'; c.fillText(z + ' m', 4, Y(z) - 2); }
    const path = (fl, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); fl.pts.forEach((p, i) => (i ? c.lineTo(X(p[2]), Y(p[3])) : c.moveTo(X(p[2]), Y(p[3])))); c.stroke(); };
    for (const s of [-1, 1]) path(Ph.flight(C, R.mk(0, s * R.sig.el), R.sf, { maxBounces: 2, every: 4 }), 'rgba(120,110,100,0.35)', 2);
    path(R.fl, '#FF5408', 2.5);
    for (const e of R.fl.events) if (e.type === 'bounce') { c.fillStyle = '#FF5408'; c.beginPath(); c.arc(X(e.y), Y(0), 4, 0, 7); c.fill(); }
    c.fillStyle = '#1b1714'; c.beginPath(); c.arc(X(R.P0.y), Y(R.P0.z), 4, 0, 7); c.fill();
  }
  function topView(R) {
    const cv = $('topCv'), c = cv.getContext('2d'), W = cv.width, H = cv.height, s = Math.min(W / 40, H / 15);
    const X = y => W / 2 + y * s, Y = x => H / 2 + x * s; // court drawn sideways: y along the canvas width
    c.clearRect(0, 0, W, H);
    c.fillStyle = R.sf.surround; c.fillRect(0, 0, W, H); c.fillStyle = R.sf.court; c.fillRect(X(-K.L), Y(-K.WD), 2 * K.L * s, 2 * K.WD * s);
    c.strokeStyle = '#f4f1e8'; c.lineWidth = 2; c.strokeRect(X(-K.L), Y(-K.WD), 2 * K.L * s, 2 * K.WD * s); c.strokeRect(X(-K.L), Y(-K.W), 2 * K.L * s, 2 * K.W * s);
    c.beginPath(); for (const y of [-K.svc, K.svc]) { c.moveTo(X(y), Y(-K.W)); c.lineTo(X(y), Y(K.W)); } c.moveTo(X(-K.svc), Y(0)); c.lineTo(X(K.svc), Y(0)); c.stroke();
    c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.moveTo(X(0), Y(-6.4)); c.lineTo(X(0), Y(6.4)); c.stroke();
    // target and scatter ellipse
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(X(R.target.y), Y(-R.target.x), 9, 0, 7); c.stroke();
    const land = (dA, dE) => { const L = Ph.landNoNet(C, R.mk(dA, dE)); return [X(L.y), Y(-L.x)]; };
    const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(land(Math.cos(a) * R.sig.az, Math.sin(a) * R.sig.el)); }
    c.fillStyle = 'rgba(255,84,8,0.18)'; c.strokeStyle = 'rgba(255,84,8,0.7)'; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#FF5408'; c.lineWidth = 2.5; c.beginPath(); R.fl.pts.forEach((p, i) => (i ? c.lineTo(X(p[2]), Y(-p[1])) : c.moveTo(X(p[2]), Y(-p[1])))); c.stroke();
    for (const e of R.fl.events) if (e.type === 'bounce') { c.fillStyle = '#fff'; c.beginPath(); c.arc(X(e.y), Y(-e.x), 4.5, 0, 7); c.fill(); }
    c.fillStyle = '#1b1714'; c.beginPath(); c.arc(X(R.P0.y), Y(-R.P0.x), 5, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = '12px system-ui'; c.fillText('Scout', X(R.P0.y) - 16, Y(-R.P0.x) - 10);
  }
  function sweep(R) {
    const cv = $('sweepCv'), c = cv.getContext('2d'), W = cv.width, H = cv.height, n = 51, bw = (W - 80) / n;
    c.clearRect(0, 0, W, H);
    const col = { in: '#3a9d5d', out: '#d9534f', net: '#8b1e1e', miss: '#a07cc5' };
    const rows = []; for (let i = 0; i < n; i++) { const ms = -100 + i * 4; const r = shoot({ err: ms }); const b = r.fl.events.find(e => e.type === 'bounce'); rows.push({ ms, v: r.speed, verdict: r.verdict, x: b ? b.x : 0 }); }
    const vmax = Math.max(...rows.map(r => r.v), 1);
    rows.forEach((r, i) => { const h = (H - 40) * r.v / vmax; c.fillStyle = col[r.verdict]; c.fillRect(40 + i * bw + 1, H - 20 - h, bw - 2, h); });
    c.strokeStyle = '#2a5db0'; c.lineWidth = 2; c.beginPath(); rows.forEach((r, i) => { const y = H / 2 - r.x / 7 * (H / 2 - 20); i ? c.lineTo(40 + i * bw + bw / 2, y) : c.moveTo(40 + i * bw + bw / 2, y); }); c.stroke();
    c.fillStyle = '#6f6660'; c.font = '11px system-ui'; for (const ms of [-100, -50, 0, 50, 100]) c.fillText(ms + ' ms', 40 + (ms + 100) / 4 * bw - 10, H - 4);
    c.fillText('early', 40, 12); c.fillText('late', W - 70, 12); c.fillText('x +7 m', W - 38, 24); c.fillText('x -7 m', W - 38, H - 24);
    const cur = +$('err').value; c.strokeStyle = '#FF5408'; c.lineWidth = 2; c.beginPath(); c.moveTo(40 + (cur + 100) / 4 * bw + bw / 2, 16); c.lineTo(40 + (cur + 100) / 4 * bw + bw / 2, H - 18); c.stroke();
  }

  // map of the string bed: the share of the best pace kept at each impact point for this swing
  function faceMap(R) {
    const cv = $('faceCv'), c = cv.getContext('2d'), W = cv.width, H = cv.height, kit = R.kit, Rk = window.SmashRacquet; if (!R.m || R.m.u == null) { c.clearRect(0, 0, W, H); return; }
    c.clearRect(0, 0, W, H); const sc = Math.min(W / (2.6 * kit.a), H / (2.6 * kit.b)), X = u => W / 2 + u * sc, Y = v => H / 2 - v * sc;
    const sw = { V: R.m.head, beta: R.m.beta, vin: +$('vin').value, spinIn: +$('spinIn').value }, best = Rk.strike(C, kit, { ...sw, u: kit.bestU, v: 0 }).vOut;
    for (let px = 0; px < W; px += 6) for (let py = 0; py < H; py += 6) { const u = (px - W / 2) / sc, v = (H / 2 - py) / sc; if ((u / kit.a) ** 2 + (v / kit.b) ** 2 > 1) continue;
      const q = Rk.strike(C, kit, { ...sw, u, v }).vOut / best, g = Math.round(255 * Math.max(0, Math.min(1, (q - 0.7) / 0.3))); c.fillStyle = `rgb(${g},${Math.round(g * 0.85 + 30)},${Math.round(g * 0.7 + 40)})`; c.fillRect(px, py, 6, 6); }
    c.strokeStyle = '#1b1714'; c.lineWidth = 3; c.beginPath(); c.ellipse(W / 2, H / 2, kit.a * sc, kit.b * sc, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(W / 2 - kit.a * sc - 60, H / 2); c.lineTo(W / 2 - kit.a * sc, H / 2); c.lineWidth = 8; c.stroke(); c.fillStyle = '#6f6660'; c.font = '12px system-ui'; c.fillText('throat / handle', 8, H / 2 - 10); c.fillText('tip', W - 30, H / 2 - 10);
    c.strokeStyle = '#FF5408'; c.lineWidth = 2; const bx = X(kit.bestU), by = Y(0); c.beginPath(); c.moveTo(bx - 7, by); c.lineTo(bx + 7, by); c.moveTo(bx, by - 7); c.lineTo(bx, by + 7); c.stroke();
    c.fillStyle = R.m.frame ? '#c0392b' : '#FF5408'; c.beginPath(); c.arc(X(R.m.u), Y(R.m.v), 7, 0, Math.PI * 2); c.fill();
  }
  function render() {
    for (const [id, f] of [['ax', v => (+v).toFixed(2)], ['p', v => Math.round(v * 100) + '%'], ['err', v => (v > 0 ? '+' : '') + v + ' ms'], ['adx', v => (+v).toFixed(2) + ' m'], ['z', v => (+v).toFixed(2) + ' m'], ['cy', v => (+v).toFixed(1)], ['cx', v => (+v).toFixed(1)], ['vin', v => Math.round(v * 3.6) + ' km/h'], ['spin', v => Math.round(v * 100) + '% whip'], ['moving', v => (+v).toFixed(1) + ' m/s'], ['tension', v => v + ' lb'], ['spinIn', v => (+v).toLocaleString('en') + ' rpm']]) $(id + 'O').textContent = f($(id).value);
    const R = shoot(), ab = afterBounce(R.fl), b = ab && ab.b;
    const net = Ph.netClear(C, R.ball);
    $('verdict').className = 'verdict ' + R.verdict;
    $('verdict').textContent = { in: 'IN', out: 'OUT', net: 'NET', miss: 'MISSED' }[R.verdict] + (b && R.verdict !== 'miss' ? ` · ${R.mode === 'serve' ? 'service box' : (K.L - Math.abs(b.y)).toFixed(1) + ' m inside the baseline'}` : '');
    const mr = makeRate(R);
    $('verdict').textContent += ` · lands in ${Math.round(mr * 100)}% of the time`;
    $('verdictSub').textContent = R.mode === 'serve' ? `${R.m.q > 0.95 ? 'clean' : 'mistimed'} ${$('kind').value} serve` : `${R.m.kind} · ${R.frame ? 'FRAME' : R.sweet ? 'sweet spot' : 'off-centre ' + (R.m.off * 100).toFixed(1) + ' cm'} · ${R.a.forced ? 'net forced a higher launch' : R.a.short ? 'too slow to reach the target' : 'on target'}`;
    const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    $('stats').innerHTML = [
      row('Exit speed', `${(R.speed * 3.6).toFixed(0)} km/h (${R.speed.toFixed(1)} m/s)`), row('Spin', `${Math.round(R.rpm).toLocaleString('en')} rpm ${R.mode === 'serve' ? '' : R.m.top >= 0 ? 'topspin' : 'backspin'}`),
      row('Launch', `${((R.a.elev + (R.m.elevDet || 0)) / DEG).toFixed(1)} deg`), row('Timing turn', R.m.azDet != null ? `${(R.m.azDet / DEG).toFixed(1)} deg ${R.m.azDet > 0 ? '(pulled)' : R.m.azDet < 0 ? '(pushed)' : ''}` : '-'),
      row('Timing window', R.win ? `±${Math.round(R.win * 1000)} ms (${R.m.kind}${R.m.fwd !== 'neutral' ? ', ' + R.m.fwd : ''})` : '-'),
      row('Net clearance', isFinite(net) ? `${(net * 100).toFixed(0)} cm` : '-'), row('Quality', `${(R.q * 100).toFixed(0)}%`),
      row('Scatter (1 sigma)', `${(R.sig.az / DEG).toFixed(1)} deg wide · ${(R.sig.el / DEG).toFixed(2)} deg high`),
      row('First bounce', b ? `x ${b.x.toFixed(2)} · y ${b.y.toFixed(2)} at ${b.t.toFixed(2)} s` : '-'),
      row('Into / out of bounce', b ? `${(b.vin * 3.6).toFixed(0)} → ${(b.vout * 3.6).toFixed(0)} km/h · ${(b.angOut / DEG).toFixed(0)} deg ${b.grip ? '(grips)' : '(skids)'}` : '-'),
      row('Apex after bounce', ab ? `${ab.apex.toFixed(2)} m` : '-'), row('At far baseline', ab && ab.atBase != null ? `${ab.atBase.toFixed(2)} m high, ${ab.tBase.toFixed(2)} s after the bounce` : 'bounces twice first'),
      row('Impact on the strings', R.m.u != null ? `${(R.m.u * 100).toFixed(1)} cm along, ${(R.m.v * 100).toFixed(1)} cm across · e_A ${R.m.eA.toFixed(3)} · head ${R.m.head.toFixed(1)} m/s · path ${(R.m.beta / DEG).toFixed(0)} deg` : '-'),
      row('Face from impact', R.m.elevDet != null ? `${(R.m.elevDet / DEG).toFixed(1)} deg higher (twist + string tension)` : '-'),
      row('Racquet', `${R.kit.name}, ${R.kit.stringsName} ${R.kit.tension} lb: power point ${(R.kit.bestU * 100).toFixed(1)} cm · sweet zone ±${(R.kit.sweetR * 100).toFixed(1)} cm · swing ${R.kit.vSwing.toFixed(1)} m/s · grip ${R.kit.spin.toFixed(2)} · control ${R.kit.control.toFixed(2)}`)
    ].join('');
    $('surfs').innerHTML = '<tr><td><b>Surface</b></td><td><b>out of bounce · apex · at baseline</b></td></tr>' + Object.entries(C.surfaces).map(([k, s]) => { const f = afterBounce(Ph.flight(C, R.ball, s, { maxBounces: 2 })); return row(s.label, f ? `${(f.b.vout * 3.6).toFixed(0)} km/h · ${f.apex.toFixed(2)} m · ${f.atBase != null ? f.atBase.toFixed(2) + ' m' : 'double bounce'}` : '-'); }).join('');
    $('racs').innerHTML = Object.keys(C.racquets).map(k => { const r = shoot({ racquet: k }); return row(C.racquets[k].name, `${(r.speed * 3.6).toFixed(0)} km/h · ${Math.round(r.rpm).toLocaleString('en')} rpm · ${r.sweet ? 'sweet' : (r.q * 100).toFixed(0) + '%'} · ${r.verdict.toUpperCase()}`); }).join('');
    sideView(R); topView(R); sweep(R); faceMap(R);
  }
  apply(PRESETS['Rally forehand']);
})();
