// Scout Smash drill coach (Practice drills only). Before each drill, and on "Show me", it plays a ghost of the exact swipe for that
// drill (or the keys on a desktop), with the timing ring turning green at the release. After every ball it draws what the player did
// over the target: the swipe against the ideal one, the release against the timing window, and where the ball landed against the
// drill's zone, with spin and pace, and names the one thing to change. It reads the sim and never feeds it, so ranked play is untouched.
// shape() is the swipe grammar itself, moved here from game.js unchanged so the tests can check it; game.js calls it for every swing.
// Browser global: window.SmashCoach. Node: require('./coach.js') (the drawing and the button need a canvas and a DOM; the rest does not).
(function (root) {
  const isNode = typeof module !== 'undefined';
  const Sim = isNode ? require('./sim.js') : root.SmashSim;
  const DOT = ' · ', DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- the swipe grammar (px at a 700 px short side; sc scales it to the screen) ----------
  // tap = shorter than this is a tap (a drop shot); drop = a hooked swipe shorter than this is a drop, longer is a slice; hook = how far the
  // end must come back down in the last endMs; lob = pulling down this far (toward yourself) is a lob; full = the length for full pace;
  // whip / stop = the end speed against the average speed: above whip = topspin whip, below stop = flat
  const GR = { tap: 12, drop: 120, hook: 5, lob: 18, full: 230, endMs: 70, whip: 1.3, stop: 0.35 };
  // swing shape from the drag: whip the end up = topspin (harder whip, more spin), stop before release = flat,
  // hook back down at the end = slice (short + hook = drop shot), drag toward yourself = lob. Shift forces slice, Alt flat.
  // D = { x0, y0, x, y, pts: [[ms, x, y], ...] }. m = the measures behind the call (for the coach; the swing never reads them)
  function shape(D, sc, shift, alt) {
    const P = D.pts, end = P[P.length - 1], dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy);
    const T = Math.max(0.05, (end[0] - P[0][0]) / 1000), k = P.findIndex(p => p[0] >= end[0] - GR.endMs), q = P[Math.max(0, Math.min(k, P.length - 2))];
    const eT = Math.max(0.016, (end[0] - q[0]) / 1000), ey = end[2] - q[2];
    const power = Math.max(0.15, Math.min(1, len / (GR.full * sc)));
    const upAvg = -dy / T, upEnd = -ey / eT, ratio = upEnd / Math.max(1, upAvg), m = { len: len / sc, dx: dx / sc, dy: dy / sc, ey: ey / sc, ratio };
    const out = o => Object.assign(o, { m });
    if (len < GR.tap * sc) return out({ kind: 'drop', ax: 0, power: 0.3, spin: 0.6, label: 'tap: drop shot' });
    if (dy > GR.lob * sc && dy > Math.abs(dx) * 0.6) return out({ kind: 'lob', ax: Math.max(-1, Math.min(1, dx / (120 * sc))), power, spin: 0.5, label: 'lob' });
    const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180)));
    if (shift) return out({ kind: 'slice', ax, power, spin: 0.6, label: 'slice (Shift)' });
    if (alt) return out({ kind: 'flat', ax, power, spin: 0, label: 'flat (Alt)' });
    if (ey > GR.hook * sc) { const amt = Math.max(0.2, Math.min(1, ey / (30 * sc))); return out(len < GR.drop * sc ? { kind: 'drop', ax, power: Math.min(power, 0.4), spin: amt, label: 'drop shot' } : { kind: 'slice', ax, power, spin: amt, label: `slice ${Math.round(amt * 100)}%` }); }
    if (ratio > GR.whip) { const sp = Math.max(0.45, Math.min(1, 0.45 + (ratio - GR.whip) * 0.45)); return out({ kind: 'drive', ax, power, spin: sp, label: `topspin whip ${Math.round(sp * 100)}%` }); }
    if (ratio < GR.stop) return out({ kind: 'flat', ax, power, spin: 0, label: 'flat (stopped before release)' });
    return out({ kind: 'drive', ax, power, spin: 0.45, label: 'topspin' });
  }
  // the serve swipe: a flick up at the end (the last 80 ms) = kick, else flat; Shift = slice. A tap = a soft flat serve
  function serveShape(D, sc, shift) {
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy), m = { len: len / sc, dx: dx / sc, dy: dy / sc, ey: 0, ratio: 1 };
    if (len < GR.tap * sc) return { kind: 'flat', ax: 0, power: 0.3, label: 'tap: soft flat serve', m };
    const end = D.pts[D.pts.length - 1][0], recent = D.pts.filter(p => p[0] >= end - 80), flick = recent.length > 1 && recent[0][2] - recent[recent.length - 1][2] > 22 * sc && dy < 0;
    const kind = shift ? 'slice' : flick ? 'kick' : 'flat';
    return { kind, ax: Math.max(-1, Math.min(1, Math.atan2(dx, -dy) / (45 * DEG))), power: Math.max(0.15, Math.min(1, len / (GR.full * sc))), label: kind + ' serve', m };
  }

  // ---------- the ideal swipe for each drill ----------
  // segs: [dx, dy, ms, ease] in grammar px (up is -y), ease 'in' speeds up (a whip), 'out' slows down. end: the shape of the end.
  // cue / keyCue: the drill's reminder as each ball comes (it stands in for the Coach helper's read, which can name another shot).
  // want: the swing kinds the drill asks for. foot: the footwork before the swing ('s' drop back, 'w' step in, 'side' open stance).
  // keys: the desktop keys in order, [label, when]: 'pre' before the swing (footwork, toss), 'swing' held to the release, 'tap' a quick press at the release
  const GEST = {
    rally: { cue: 'Swipe up long, whip at the end', keyCue: 'Hold O, let go on green', want: ['drive'], end: 'whip', segs: [[0, -95, 210, ''], [0, -60, 56, 'in']],
      touch: 'Swipe up, then speed up at the very end: a whip up for topspin. A long swipe sends it deep.', keys: [['O', 'swing']], keyText: 'Hold O for heavy topspin. Let go when the ring turns green.' },
    high: { cue: 'Pad down to drop back, then whip up', keyCue: 'Tap S, then hold O', want: ['drive'], end: 'whip', foot: 's', segs: [[0, -95, 210, ''], [0, -60, 56, 'in']],
      touch: 'Pull the pad down as the ball comes to drop back. Let it fall, then swipe up with a whip at the end.', keys: [['S', 'pre'], ['O', 'swing']], keyText: 'Tap S as the ball comes to drop back. Then hold O and let go when the ring turns green.' },
    short: { cue: 'Pad up to step in, swipe up and stop', keyCue: 'Tap W, then hold I', want: ['flat'], end: 'stop', foot: 'w', segs: [[0, -170, 170, 'out'], [0, 0, 110, '']],
      touch: 'Push the pad up to step in. Swipe up hard, then stop dead before you let go: a flat shot.', keys: [['W', 'pre'], ['I', 'swing']], keyText: 'Tap W to step in. Then hold I for a flat shot and let go when the ring turns green.' },
    low: { cue: 'Whip up hard to lift it', keyCue: 'Hold O, let go on green', want: ['drive', 'slice'], end: 'whip', segs: [[0, -80, 200, ''], [0, -80, 60, 'in']],
      touch: 'The slice stays low. Swipe up and whip hard at the end to lift it. Do not stop flat.', keys: [['O', 'swing']], keyText: 'Hold O for heavy topspin to lift the low ball. Let go when the ring turns green.' },
    wide: { cue: 'Pad away from the ball, swipe across', keyCue: 'Tap A or D away, hold J and the arrow', want: ['drive', 'flat', 'slice'], end: 'whip', foot: 'side', segs: [[-55, -90, 200, ''], [-30, -45, 56, 'in']],
      touch: 'Flick the pad away from the ball for an open stance. Then swipe up and across, toward the far corner.', keys: [['A/D', 'pre'], ['Arrow', 'swing'], ['J', 'swing']], keyText: 'Tap A or D away from the ball. Then hold J with the arrow key toward the open side.' },
    net: { cue: 'A short, steady swipe before the bounce', keyCue: 'Tap J before the bounce', want: ['drive', 'flat', 'slice'], end: 'steady', segs: [[0, -90, 180, '']],
      touch: 'Take it before the bounce. A short, steady swipe up: no whip and no hook.', keys: [['J', 'tap']], keyText: 'Tap J as the ball comes, before it bounces. A short press is a short punch.' },
    drop: { cue: 'Short swipe up, curl down at the end', keyCue: 'Tap U as the ring turns green', want: ['drop'], end: 'hook', segs: [[-8, -60, 160, 'out'], [9, -5, 40, ''], [5, 9, 30, ''], [0, 10, 40, 'in']], // up, then a hook over and down (a candy cane)
      touch: 'A short swipe up, then curl back down at the very end. Keep the whole swipe inside the ring.', keys: [['U', 'tap']], keyText: 'Tap U for a drop shot (or tap K for less than 0.12 s). Let go when the ring turns green.' },
    serve: { cue: 'Tap to toss, swipe at the top', keyCue: 'Space, then hold J', want: ['flat', 'kick', 'slice'], end: 'steady', serve: true, segs: [[0, -130, 240, 'out'], [0, -8, 130, '']],
      touch: 'Tap to toss. Swipe up and let go as the ball reaches the top. Ease off at the end for a flat serve.', keys: [['Space', 'pre'], ['J', 'swing']], keyText: 'Press Space to toss. Hold J and let go as the ball reaches the top.' },
    kick: { cue: 'Pad down, toss, swipe and flick at the top', keyCue: 'Tap S, Space, then hold J', want: ['kick'], end: 'whip', serve: true, foot: 's', segs: [[0, -90, 220, ''], [0, -60, 60, 'in']],
      touch: 'Pull the pad down before you toss for a kick serve. Tap to toss, then swipe up near the top and flick hard at the end.', keys: [['S', 'pre'], ['Space', 'pre'], ['J', 'swing']], keyText: 'Tap S before you toss: a kick serve. Press Space to toss, then hold J and let go near the top.' }
  };
  const END_WORD = { whip: 'Whip up', stop: 'Stop', hook: 'Curl down', steady: 'No whip' };
  // the timed points of an ideal swipe: [[ms, x, y], ...] in grammar px from the start, a sample every 16 ms
  function idealPts(id) {
    const g = GEST[id]; if (!g) return null;
    const out = [[0, 0, 0]]; let t = 0, x = 0, y = 0;
    for (const [dx, dy, ms, e] of g.segs) { const n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { const u = i / n, k = e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : u; out.push([t + ms * u, x + dx * k, y + dy * k]); } t += ms; x += dx; y += dy; }
    return out;
  }
  // a drag object (what game.js records) from grammar points at a screen scale sc, starting at (x0, y0)
  function dragFrom(pts, sc, x0, y0) { const P = pts.map(p => [p[0], x0 + p[1] * sc, y0 + p[2] * sc]), e = P[P.length - 1]; return { x0, y0, x: e[1], y: e[2], pts: P }; }

  // ---------- the drill zones (where a good ball lands, in the far half: x across, y metres past the net) ----------
  const DROP_M = 4.5; // sim.drillCheck: a drop lands within 4.5 m of the net (test.js keeps the two the same)
  function zoneOf(S, check, cx) {
    const K = S.C.court;
    if (check === 'deep') return { x0: -K.W, x1: K.W, y0: K.svc, y1: K.L, text: 'past the service line' };
    if (check === 'drop') return { x0: -K.W, x1: K.W, y0: 0, y1: DROP_M, text: 'within ' + DROP_M + ' m of the net' };
    if (check === 'cross' && Math.abs(cx || 0) > 0.4) return cx > 0 ? { x0: -K.W, x1: 0, y0: 0, y1: K.L, text: 'cross-court' } : { x0: 0, x1: K.W, y0: 0, y1: K.L, text: 'cross-court' };
    if (check === 'serve' || check === 'kick') { const left = Sim.inServiceBox(S, -1, 3, 'O'); return { x0: left ? -K.W : 0, x1: left ? 0 : K.W, y0: 0, y1: K.svc, text: 'in the service box' }; }
    return { x0: -K.W, x1: K.W, y0: 0, y1: K.L, text: 'in the court' };
  }

  // ---------- timing: the same windows the sim uses (sim.js tryHit and tryServe) ----------
  function windowOf(S, sw, stroke, fwd) {
    const C = S.C, g = S.guides, sp = m => 1 + (m - 1) * g.strokeSpread, F = C.foot;
    if (sw.serve) { const fw = (C.serve.foot[sw.kind] || {}).window || 1; return C.serve.window * g.window * (1 + (fw - 1) * g.strokeSpread); }
    return C.hit.window * g.window * sp(C.strokes.window[stroke] || 1) * sp(fwd === 'in' ? F.inWindow : fwd === 'back' ? F.backWindow : 1);
  }
  const CONTACT = ['PERFECT', 'EARLY', 'LATE', 'FRAME', 'MISSED', 'TOO LATE'];

  // ---------- the coach (one per game) ----------
  function create() {
    const st = { id: null, hold: false, holdT: 0, input: null, sw: null, fb: null, contact: null, review: null, ball: 0 };
    const A = {
      GR, GEST, END_WORD, DROP_M, shape, serveShape, idealPts, dragFrom, zoneOf, windowOf,
      // a drill starts (intro: hold the first feed and show the swipe) or the game leaves the drills (id null)
      begin(id, intro, now) { st.id = id && GEST[id] ? id : null; st.review = null; st.ball = 0; A.newBall(); st.hold = !!(st.id && intro); st.holdT = now || 0; },
      end() { st.id = null; st.hold = false; st.review = null; },
      active: () => !!st.id,
      id: () => st.id,
      holding: () => st.hold,
      holdT: () => st.holdT,
      show(now) { if (st.id) { st.hold = true; st.holdT = now || 0; } },
      dismiss() { st.hold = false; },
      newBall() { st.input = null; st.sw = null; st.fb = null; st.contact = null; },
      // what the player did: a swipe or drag (D, the shape it was read as, the screen scale) or a key (held seconds)
      noteSwipe(D, sh, sc, serve) { if (!st.id) return; const x0 = D.x0, y0 = D.y0; st.input = { type: 'swipe', serve: !!serve, sh, pts: D.pts.map(p => [p[0] - D.pts[0][0], (p[1] - x0) / sc, (p[2] - y0) / sc]) }; },
      noteKey(key, held, kind) { if (!st.id) return; st.input = { type: 'key', key: key.toUpperCase(), held, kind }; },
      // after every sim step: keep Scout's swing, and read the contact when the sim gives its word on it
      watch(S) {
        if (!st.id || !S) return; const H = S.pl.H;
        if (H.swing) st.sw = H.swing;
        if (!S.fb || S.fb === st.fb) return; st.fb = S.fb; if (!CONTACT.includes(S.fb.text)) return;
        const sw = st.sw, L = S.lastShot && S.lastShot.who === 'H' && S.lastHitTick === S.fb.tick ? S.lastShot : null;
        let err = null, win = null;
        if (sw && S.fb.text !== 'TOO LATE') {
          err = L ? L.err : (sw.tick + Math.round(sw.dur * S.C.hz) - S.fb.tick) / S.C.hz;
          const B = S.ball, hv = S.bounces === 1 && S.fb.tick - S.lastBounceTick <= S.C.strokes.halfVolleyS * S.C.hz && B && B.z < 0.5;
          const stroke = sw.serve ? null : L ? L.kind : Sim.strokeOf(S.C, sw.kind, B ? B.z : 1, S.bounces === 0, hv);
          win = windowOf(S, sw, stroke, L ? L.fwd : H.fwd);
        }
        st.contact = { text: S.fb.text, sub: S.fb.sub, err, win, kind: sw ? sw.kind : null, hit: !!L };
      },
      // the point is over: build the comparison for this ball
      review(S, ball, tw) {
        if (!st.id || !S || !S.result) return null;
        const g = GEST[st.id], D = S.drill || {}, R = S.result, L = S.lastShot && S.lastShot.who === 'H' && st.contact && st.contact.hit ? S.lastShot : null;
        let land = null, net = null;
        for (const e of S.fx) if (e.tick >= S.lastHitTick && S.lastHitter === 'H') { if (e.t === 'bounce' && !land) land = { x: e.x, y: e.y }; if ((e.t === 'net' || e.t === 'cord') && !net) net = { x: e.x }; }
        if (R.how === 'net' && !net && L) net = { x: L.cx || 0 };
        const rv = { id: st.id, ball, good: R.winner === 'H', how: R.how, detail: R.detail || '', input: st.input, contact: st.contact, want: g.want, end: g.end,
          land: S.lastHitter === 'H' ? land : null, net: S.lastHitter === 'H' ? net : null, zone: zoneOf(S, D.check, L ? L.cx : 0), shot: L ? { kmh: Math.round(L.speed * 3.6), rpm: L.rpm, spin: L.spin, kind: L.kind } : null, S };
        rv.fix = fixFor(rv, tw || (t => t));
        st.review = rv; return rv;
      },
      last: () => st.review,
      // full card from the end of the ball until the next feed is on its way; then one line until the player's next contact
      mode(S) { const r = st.review; if (!r || !st.id || !S) return null; if (r.S === S || S.phase === 'feedwait' || (S.phase === 'ready' && S.server === 'H' && r.S !== S && !st.input)) return 'full'; if (!st.contact) return 'line'; return null; }
    };
    return A;
  }

  // ---------- the one thing to change ----------
  const ms = s => Math.round(Math.abs(s) * 1000);
  function fixFor(r, tw) {
    const c = r.contact, inp = r.input, sh = inp && inp.type === 'swipe' ? inp.sh : null, keys = inp && inp.type === 'key', serve = GEST[r.id].serve;
    const kind = (serve && c && c.kind) || (sh ? sh.kind : keys ? inp.kind : c && c.kind); // a serve's kind is the swing's (the S key before the toss makes a kick)
    if (r.good) return c && c.err != null && Math.abs(c.err) > 0.02 ? `Good. Let go ${ms(c.err)} ms ${c.err < 0 ? 'later' : 'earlier'} for a perfect hit.` : 'Good. Do it the same way again.';
    if (!inp && !c) return tw(serve ? 'Toss, then drag up and let go as the ball reaches the top.' : 'Drag as the ball comes, and let go when the ring turns green.');
    if (!c) return serve ? 'Swing sooner: let go as the ball reaches the top.' : 'Swing sooner: let go when the ring turns green.'; // the ball went by with no contact
    if (c && c.text === 'TOO LATE') return 'Start sooner: let go when the ring turns green.';
    if (c && c.text === 'MISSED') return /reach/.test(c.sub || '') ? tw('Move to the ball first (WASD), then swing.') : /high/.test(c.sub || '') ? tw('Too high to reach: press S to drop back and let it fall.') : 'Give the ball more room: let it come to your side.';
    // no contact (outside the timing window): the timing is the one thing, whatever the shape
    if (c && (c.text === 'EARLY' || c.text === 'LATE') && !c.hit && c.err != null) return `Let go ${ms(c.err)} ms ${c.err < 0 ? 'later' : 'earlier'}: ${serve ? 'as the ball reaches the top' : 'when the ring turns green'}.`;
    // the swing read as the wrong shot: name the change to the shape
    if (kind && !r.want.includes(kind) && !(serve && !GEST[r.id].foot)) {
      if (keys) return r.id === 'drop' ? 'Tap U, or tap K for less than 0.12 s.' : r.id === 'kick' ? 'Tap S before you toss for a kick serve.' : `Use ${GEST[r.id].keys[GEST[r.id].keys.length - 1][0]} for this shot.`;
      if (r.id === 'kick') return tw('Press S before you toss, or flick up hard at the end of the drag.');
      if (r.id === 'drop') {
        if (kind === 'slice') return tw(`Shorter. Your drag was ${(sh.m.len / GR.drop).toFixed(1)} times the ring. Keep it inside, then curl down.`);
        if (kind === 'lob') return 'A smaller curl: finish above the point where you started.';
        if (kind === 'flat') return 'Do not stop at the end: curl back down.';
        return 'Curl back down at the very end. That makes it a drop.';
      }
      if (r.want.includes('drive') && (kind === 'slice' || kind === 'drop')) return 'No curl at the end: whip up instead.';
      if (kind === 'flat' && r.want.includes('drive')) return 'Do not stop at the end: speed up.';
      if (kind === 'lob') return tw('Drag up, away from you. Pulling down is a lob.');
      if (r.want.includes('flat')) return 'Stop the drag dead before you let go.';
      if (kind === 'drop' || kind === 'slice') return 'A plain drag up: no curl at the end.';
    }
    if (r.how === 'net' || r.how === 'fault' && /net/.test(r.detail)) return c && c.err != null && Math.abs(c.err) > 0.04 ? `Into the net. Let go ${ms(c.err)} ms ${c.err < 0 ? 'later' : 'earlier'}.` : serve ? 'Into the net: let go nearer the top.' : 'Into the net: a slightly longer drag.';
    if (r.how === 'out' || r.how === 'fault') {
      if (/wide/.test(r.detail) || (r.land && Math.abs(r.land.x) > r.S.C.court.W)) return c && c.err != null && Math.abs(c.err) > 0.04 ? `Out wide: the ${c.err < 0 ? 'early' : 'late'} hit turned it. Let go ${ms(c.err)} ms ${c.err < 0 ? 'later' : 'earlier'}.` : tw('Out wide: drag straighter up.');
      return tw(serve ? 'Long: a shorter drag for less pace.' : 'Long: a shorter drag for less pace.');
    }
    if (r.how === 'let') return 'A let: it does not count. Go again.';
    return tw(r.detail ? r.detail.charAt(0).toUpperCase() + r.detail.slice(1) + '.' : 'Watch the ghost again: tap Show me.');
  }

  // ---------- drawing (canvas 2D, HUD units) ----------
  const COL = { orange: '#FF5408', cream: '#F2EBE8', ink2: '#C2BAB8', ink3: '#877A78', good: '#6CBFA0', bad: '#E65C3B', gold: '#F5C563', ball: '#e2f55a', go: '#3BE37A', plate: 'rgba(10,8,5,0.86)', halo: '#0A0805' };
  const UIF = '"MMS Inter", Inter, system-ui, sans-serif';
  const font = (ctx, w, px) => { ctx.font = `${w} ${px}px ${UIF}`; };
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function wrap(ctx, t, maxW) { const out = []; let cur = ''; for (const w of t.split(' ')) { const s = cur ? cur + ' ' + w : w; if (ctx.measureText(s).width > maxW && cur) { out.push(cur); cur = w; } else cur = s; } if (cur) out.push(cur); return out; }
  function halo(ctx, t, x, y, col) { ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = COL.halo; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }
  function arrowHead(ctx, x, y, ang, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * s, y + Math.sin(ang) * s); ctx.lineTo(x + Math.cos(ang + 2.5) * s, y + Math.sin(ang + 2.5) * s); ctx.lineTo(x + Math.cos(ang - 2.5) * s, y + Math.sin(ang - 2.5) * s); ctx.closePath(); ctx.fill(); }
  // a stroke along points p (screen), from index a to b
  function line(ctx, p, a, b, col, w, dash) { if (b - a < 1) return; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash); ctx.strokeStyle = COL.halo; ctx.lineWidth = w + 3; ctx.globalAlpha = 0.55; ctx.beginPath(); for (let i = a; i <= b; i++) i === a ? ctx.moveTo(p[i][0], p[i][1]) : ctx.lineTo(p[i][0], p[i][1]); ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.restore(); }
  const endIdx = pts => { const e = pts[pts.length - 1][0]; const k = pts.findIndex(p => p[0] >= e - GR.endMs); return Math.max(0, k - 1); };
  // the timing ring on a ball, as game.js draws it: shrinks onto the ball, a thick double green ring at "let go now"
  function ring(ctx, x, y, left) { // left = seconds to the release
    const tl = left * 240, near = Math.abs(tl) <= 6 || (left <= 0 && left > -0.6), r = Math.max(6, Math.min(44, 6 + tl * 0.45));
    ctx.save(); ctx.fillStyle = COL.ball; ctx.strokeStyle = '#6f7a20'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.stroke();
    const w = near ? 3.5 : 2, c = rad => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); };
    c(near ? 10 : r); ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = near ? COL.go : COL.cream; ctx.lineWidth = w; ctx.stroke();
    if (near) { c(16); ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = w + 1; ctx.stroke(); ctx.strokeStyle = COL.go; ctx.lineWidth = w - 1; ctx.stroke(); }
    ctx.restore(); return near;
  }
  function pill(ctx, x, y, text, col, align) { font(ctx, 700, 13); const w = ctx.measureText(text).width + 18, x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2; ctx.fillStyle = 'rgba(10,8,5,0.82)'; rr(ctx, x0, y - 12, w, 22, 11); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(text, x0 + w / 2, y + 4); ctx.textAlign = 'left'; }
  function keyCap(ctx, x, y, label, on) { font(ctx, 700, 15); const w = Math.max(34, ctx.measureText(label).width + 18), h = 34; rr(ctx, x - w / 2, y - h / 2, w, h, 7); ctx.fillStyle = on ? COL.orange : 'rgba(10,8,5,0.62)'; ctx.fill(); ctx.strokeStyle = on ? COL.orange : 'rgba(242,235,232,0.5)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = on ? COL.halo : COL.cream; ctx.textAlign = 'center'; ctx.fillText(label, x, y + 5); ctx.textAlign = 'left'; return w; }

  // the ghost: the ideal swipe at its real size (sc), played in time, with the ring on a ball going green at the release.
  // o = { id, touch, sc, W, H, t (s, loops), pad: [x, y, R] (the thumb pad home on touch), reduce }
  // the loop: 0.3 s footwork or toss cue, the ring shrinks, the swipe plays at full speed and lets go as the ring turns green,
  // then the picture holds 0.9 s on the release with the end of the swipe named
  function demoTimes(id) { const P = idealPts(id), dur = P[P.length - 1][0] / 1000, rel = 1.25 + dur; return { P, dur, s0: 1.25, rel, loop: rel + 1.5 }; }
  function drawDemo(ctx, o) {
    const g = GEST[o.id]; if (!g) return;
    const W = o.W, H = o.H, narrow = W < 600, T = demoTimes(o.id), t = o.t % T.loop, sc = o.sc;
    // the plate behind the words, top of the swipe side
    ctx.save(); ctx.fillStyle = 'rgba(10,8,5,0.45)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const sx = narrow ? W * 0.68 : W * 0.66, sy = narrow ? H * 0.66 : H * 0.64, bx = sx - (narrow ? 70 : 120), by = sy - (narrow ? 150 : 190);
    // words: what to do, in a card across the top
    const cw = o.cardW || Math.min(W - 24, 520), cx = o.cardX != null ? o.cardX : W / 2 - cw / 2, words = o.touch ? g.touch : g.keyText; font(ctx, 400, 15); const lines = wrap(ctx, words, cw - 28);
    const mouse = !o.touch ? 'Or with the mouse: ' + g.touch.replace(/Swipe/g, 'Drag').replace(/swipe/g, 'drag').replace(/Pull the pad down/g, 'Press S').replace(/Push the pad up/g, 'Press W').replace(/Flick the pad/g, 'Tap A or D').replace(/Tap to toss/g, 'Click to toss') : '';
    font(ctx, 400, 13); const mLines = mouse ? wrap(ctx, mouse, cw - 28) : [];
    const ch = 44 + lines.length * 20 + (mLines.length ? 6 + mLines.length * 17 : 0) + 10, cy = o.top || 12;
    ctx.fillStyle = 'rgba(10,8,5,0.97)'; rr(ctx, cx, cy, cw, ch, 12); ctx.fill(); ctx.strokeStyle = COL.orange; ctx.lineWidth = 1.5; ctx.stroke();
    font(ctx, 600, 11); ctx.fillStyle = COL.orange; ctx.fillText(('SHOW ME' + DOT + o.label).toUpperCase(), cx + 14, cy + 20);
    font(ctx, 400, 15); ctx.fillStyle = COL.cream; lines.forEach((l, k) => ctx.fillText(l, cx + 14, cy + 42 + k * 20));
    font(ctx, 400, 13); ctx.fillStyle = COL.ink2; mLines.forEach((l, k) => ctx.fillText(l, cx + 14, cy + 42 + lines.length * 20 + 4 + k * 17));
    // the footwork or the toss, before the swing
    const cue = t > 0.25 && t < 1.0;
    if (o.touch && g.foot && o.pad) { const d = g.foot === 's' ? 'down' : g.foot === 'w' ? 'up' : 'right', R0 = root.MMStudiosGuide; if (R0 && cue) R0.ghost.pad(ctx, o.pad[0], o.pad[1], o.pad[2], d, (t - 0.25) * 1.6); if (o.pad) pill(ctx, o.pad[0], o.pad[1] - o.pad[2] - 30, g.foot === 's' ? (g.serve ? 'Pad down: kick serve' : 'Pad down: drop back') : g.foot === 'w' ? 'Pad up: step in' : 'Pad away from the ball', cue ? COL.orange : COL.ink2); }
    if (o.touch && g.serve && cue && root.MMStudiosGuide) root.MMStudiosGuide.ghost.tap(ctx, sx, sy, (t - 0.25), 1);
    // the ball and its ring: shrinking from 0.6 s before the release
    const left = T.rel - t, near = ring(ctx, bx, by, t < T.rel - 0.6 ? 0.6 : left);
    if (near) { font(ctx, 700, 13); halo(ctx, 'Let go now', bx + 22, by + 5, COL.go); }
    // the swipe: the whole path dashed, the travelled part orange, the end of it gold and named. A small swipe (the drop) is shown
    // magnified (and says so), so its shape reads on a phone; the ring is the drop's length limit at the same scale
    const ext = Math.max(...T.P.map(p => Math.hypot(p[1], p[2])), o.id === 'drop' ? GR.drop : 0), zoom = Math.max(1, Math.round(90 / (ext * sc) * 2) / 2), zs = sc * zoom;
    const P = T.P.map(p => [sx + p[1] * zs, sy + p[2] * zs, p[0]]), ei = endIdx(T.P);
    const tm = (t - T.s0) * 1000; let j = 0; while (j < P.length - 1 && P[j + 1][2] <= tm) j++;
    if (o.id === 'drop') { ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(242,235,232,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, GR.drop * zs, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); font(ctx, 600, 12); halo(ctx, 'Stay inside the ring', sx - GR.drop * zs, sy + GR.drop * zs + 18, COL.cream); }
    // the thumb (or the mouse) under the line: down at the start, along the path, up at the release
    const fin = P[P.length - 1][2], on = tm >= -150 && tm <= fin, f = tm < 0 ? P[0] : P[j];
    ctx.save(); ctx.globalAlpha = on ? 0.8 : 0.3; ctx.fillStyle = 'rgba(242,235,232,0.3)'; ctx.strokeStyle = COL.orange; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f[0], f[1], on ? 9 : 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    const e = P[P.length - 1], pe = P[Math.max(0, P.length - 3)];
    if (tm > fin && root.MMStudiosGuide) root.MMStudiosGuide.ghost.release(ctx, e[0], e[1], t - T.rel); // the let-go ripple, under the line
    line(ctx, P, 0, P.length - 1, 'rgba(242,235,232,0.55)', 2, [4, 5]);
    if (tm > 0) { line(ctx, P, 0, Math.min(j, ei), COL.orange, 5); if (j > ei) line(ctx, P, ei, j, COL.gold, 6); }
    arrowHead(ctx, e[0], e[1], Math.atan2(e[1] - pe[1], e[0] - pe[0]), 9, tm >= fin ? COL.gold : 'rgba(242,235,232,0.55)');
    // the name of the end, beside it, once the swipe gets there
    if (j >= ei && tm > 0) { const right = e[0] + 210 > W; pill(ctx, right ? Math.max(12, e[0] - 18) : e[0] + 18, e[1] - 2, END_WORD[g.end] + (g.end === 'stop' ? ' before you let go' : g.end === 'steady' ? '' : ' at the end'), COL.gold, right ? 'right' : 'left'); }
    const below = sy + (o.id === 'drop' ? GR.drop * zs + 38 : 26);
    if (zoom > 1) { font(ctx, 600, 12); halo(ctx, zoom === 2 ? 'Shown twice the real size' : `Shown ${zoom} times the real size`, sx - GR.drop * zs, below, COL.ink2);
    } else { font(ctx, 600, 12); halo(ctx, 'Actual size', sx - 30, below, COL.ink2); }
    // desktop: the keys, lit in order (the hold key lights from the press to the release)
    if (!o.touch) {
      const kx = narrow ? W * 0.28 : W * 0.3, ky = sy - 40; font(ctx, 600, 12); halo(ctx, 'Keys', kx - 16, ky - 30, COL.ink2);
      const pre = g.keys.filter(k => k[1] === 'pre').length; let x = kx - 60, n = 0;
      g.keys.forEach(([lab, when]) => { const i = when === 'pre' ? n++ : 0, a = 0.25 + i * 0.75 / Math.max(1, pre), press = when === 'pre' ? t > a && t < a + 0.75 / Math.max(1, pre) - 0.05 : when === 'tap' ? t > T.rel - 0.1 && t < T.rel : t > T.rel - 0.45 && t < T.rel;
        const w = keyCap(ctx, x + 20, ky, lab, press); x += w + 10; });
      font(ctx, 600, 12); halo(ctx, 'Mouse', sx - 20, below + 18, COL.ink2);
    }
    // how to go on
    const go = o.touch ? 'Tap to start' : 'Press Space or click to start';
    font(ctx, 600, 14); const gw = ctx.measureText(go).width + 28, gy = H - (o.bottom || 24) - 24; ctx.fillStyle = COL.orange; rr(ctx, W / 2 - gw / 2, gy, gw, 32, 16); ctx.fill(); ctx.fillStyle = COL.halo; ctx.textAlign = 'center'; ctx.fillText(go, W / 2, gy + 21); ctx.textAlign = 'left';
  }

  // the review card: the swipe (yours over the ideal), the court (where it landed over the zone), the timing bar and the one change.
  // Returns the card's height. ui = { plate(x, y, w, h, r, a) }
  function drawCard(ctx, r, x, y, w, o) {
    const narrow = w < 380, pad = 12, ph = narrow ? 76 : 92, inner = w - pad * 2;
    font(ctx, 400, 14); const fix = wrap(ctx, r.fix, inner).slice(0, 3), h = 26 + ph + 14 + 34 + fix.length * 18 + 8;
    o.plate(x, y, w, h, 10);
    const top = y + 18, verdict = r.good ? 'GOOD' : r.how === 'in, but' ? 'IN, BUT' : r.how === 'fault' ? 'FAULT' : r.how === 'let' ? 'LET' : (r.how || '').toUpperCase();
    font(ctx, 600, 11); ctx.fillStyle = COL.ink2; ctx.fillText(`BALL ${r.ball}`, x + pad, top); const bw = ctx.measureText(`BALL ${r.ball}  `).width;
    ctx.fillStyle = r.good ? COL.good : r.how === 'in, but' ? COL.gold : COL.bad; ctx.fillText(verdict, x + pad + bw, top);
    // panel 1: the swipe
    const p1 = { x: x + pad, y: y + 26, w: ph, h: ph };
    ctx.fillStyle = 'rgba(242,235,232,0.06)'; rr(ctx, p1.x, p1.y, p1.w, p1.h, 8); ctx.fill();
    const inp = r.input, ideal = idealPts(r.id);
    if (inp && inp.type === 'swipe') {
      // fit both swipes (and the drop's ring) into the panel, same scale for both, so a swipe twice too long looks twice as long
      const all = ideal.concat(inp.pts), rg = r.id === 'drop' ? GR.drop : 0, xs = all.map(p => p[1]).concat([-rg, rg]), ys = all.map(p => p[2]).concat([-rg, rg]);
      const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys), k = Math.min((p1.w - 16) / Math.max(20, bx1 - bx0), (p1.h - 16) / Math.max(20, by1 - by0));
      const ox = p1.x + p1.w / 2 - (bx0 + bx1) / 2 * k, oy = p1.y + p1.h / 2 - (by0 + by1) / 2 * k, S = pts => pts.map(p => [ox + p[1] * k, oy + p[2] * k]);
      if (r.id === 'drop') { ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(242,235,232,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(ox, oy, GR.drop * k, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      const ip = S(ideal), yp = S(inp.pts), ye = endIdx(inp.pts);
      line(ctx, ip, 0, ip.length - 1, 'rgba(242,235,232,0.8)', 2, [3, 4]);
      line(ctx, yp, 0, ye, COL.orange, 3); line(ctx, yp, ye, yp.length - 1, COL.gold, 4);
      ctx.fillStyle = COL.orange; ctx.beginPath(); ctx.arc(ox, oy, 3, 0, 7); ctx.fill();
    } else if (inp && inp.type === 'key') {
      const want = GEST[r.id].keys.map(k => k[0]).join(' + '); font(ctx, 700, 13); ctx.fillStyle = COL.orange; ctx.textAlign = 'center'; ctx.fillText(`${inp.key} ${inp.held.toFixed(2)} s`, p1.x + p1.w / 2, p1.y + p1.h / 2 - 4); font(ctx, 400, 11); ctx.fillStyle = COL.ink2; ctx.fillText('target ' + want, p1.x + p1.w / 2, p1.y + p1.h / 2 + 14); ctx.textAlign = 'left';
    } else { font(ctx, 400, 11); ctx.fillStyle = COL.ink3; ctx.textAlign = 'center'; ctx.fillText('no swing', p1.x + p1.w / 2, p1.y + p1.h / 2 + 4); ctx.textAlign = 'left'; }
    // panel 2: the far half from above (the net at the bottom), the zone and the bounce
    const K = r.S.C.court, cwid = ph * 0.74, p2 = { x: p1.x + p1.w + 8, y: p1.y, w: cwid, h: ph }, mx = (p2.w - 8) / (2 * K.W), my = (p2.h - 8) / (K.L + 0.6), m = Math.min(mx, my);
    const cx0 = p2.x + p2.w / 2, cy0 = p2.y + p2.h - 4, X = v => cx0 + v * m, Y = v => cy0 - v * m;
    ctx.fillStyle = 'rgba(242,235,232,0.06)'; rr(ctx, p2.x, p2.y, p2.w, p2.h, 8); ctx.fill();
    const z = r.zone; ctx.fillStyle = 'rgba(59,227,122,0.22)'; ctx.fillRect(X(z.x0), Y(z.y1), (z.x1 - z.x0) * m, (z.y1 - z.y0) * m);
    ctx.strokeStyle = 'rgba(242,235,232,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(X(-K.W), Y(K.L), 2 * K.W * m, K.L * m); ctx.beginPath(); ctx.moveTo(X(-K.W), Y(K.svc)); ctx.lineTo(X(K.W), Y(K.svc)); ctx.moveTo(X(0), Y(K.svc)); ctx.lineTo(X(0), Y(0)); ctx.stroke();
    ctx.strokeStyle = COL.cream; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(-K.W) - 3, Y(0)); ctx.lineTo(X(K.W) + 3, Y(0)); ctx.stroke(); // the net
    const mark = r.land ? { x: r.land.x, y: r.land.y } : r.net ? { x: r.net.x, y: 0.2 } : null;
    if (mark) { const px = clamp(X(mark.x), p2.x + 4, p2.x + p2.w - 4), py = clamp(Y(mark.y), p2.y + 4, p2.y + p2.h - 4), col = r.good ? COL.good : r.how === 'in, but' ? COL.gold : COL.bad;
      if (r.net && !r.land) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px - 4, py - 4); ctx.lineTo(px + 4, py + 4); ctx.moveTo(px + 4, py - 4); ctx.lineTo(px - 4, py + 4); ctx.stroke(); }
      else { ctx.fillStyle = col; ctx.strokeStyle = COL.halo; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill(); ctx.stroke(); } }
    // the words beside the panels: what the swing was read as, against the target; where it landed; pace and spin
    const tx = p2.x + p2.w + 10, tW = x + w - pad - tx, wantWord = { drive: 'topspin', flat: 'flat', slice: 'slice', drop: 'drop shot', kick: 'kick serve', lob: 'lob' };
    const read = inp && inp.type === 'swipe' ? inp.sh.kind + (inp.serve ? ' serve' : '') : inp ? inp.kind : r.contact && r.contact.kind;
    const t1 = [['You ', read ? (wantWord[read] || read) : 'no swing', read && r.want.includes(read) ? COL.good : COL.orange], ['Target ', wantWord[r.want[0]] || r.want[0], COL.cream]];
    let ly = p1.y + 14; t1.forEach(([a, b, c]) => { font(ctx, 400, 12); ctx.fillStyle = COL.ink3; ctx.fillText(a, tx, ly); const aw = ctx.measureText(a).width; font(ctx, 700, 13); ctx.fillStyle = c; ctx.fillText(fitW(ctx, b, tW - aw), tx + aw, ly); ly += 19; });
    ly += 6; font(ctx, 400, 11); ctx.fillStyle = COL.ink2;
    const where = r.land ? (r.id === 'drop' || GEST[r.id].serve ? r.land.y.toFixed(1) + ' m from the net' : (K.L - r.land.y).toFixed(1) + ' m from the baseline') : r.net ? 'into the net' : 'no bounce';
    [where, r.shot ? `${r.shot.kmh} km/h` + DOT + `${(r.shot.rpm || 0).toLocaleString('en')} rpm` : ''].filter(Boolean).forEach((s, i) => ctx.fillText(fitW(ctx, s, tW), tx, ly + 2 + i * 14));
    // the timing bar: the hit window (light), the perfect band (green, 20 ms either side) and the release
    const c = r.contact, by = p1.y + ph + 28, bx0 = x + pad + 34, bx1 = x + w - pad - 34, bmid = (bx0 + bx1) / 2;
    font(ctx, 400, 11); ctx.fillStyle = COL.ink3; ctx.fillText('early', x + pad, by + 4); ctx.textAlign = 'right'; ctx.fillText('late', x + w - pad, by + 4); ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,235,232,0.12)'; rr(ctx, bx0, by - 4, bx1 - bx0, 8, 4); ctx.fill();
    if (c && c.err != null) {
      const span = Math.max(c.win * 1.35, Math.abs(c.err) * 1.15, 0.06), px = v => bmid + clamp(v / span, -1, 1) * (bx1 - bmid);
      ctx.fillStyle = 'rgba(242,235,232,0.28)'; ctx.fillRect(px(-c.win), by - 4, px(c.win) - px(-c.win), 8);
      ctx.fillStyle = COL.go; ctx.fillRect(px(-0.02), by - 5, px(0.02) - px(-0.02), 10);
      const ex = px(c.err), inWin = Math.abs(c.err) <= c.win, col = Math.abs(c.err) <= 0.02 ? COL.go : inWin ? COL.orange : COL.bad;
      ctx.fillStyle = col; ctx.strokeStyle = COL.halo; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex, by + 6); ctx.lineTo(ex - 6, by + 14); ctx.lineTo(ex + 6, by + 14); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillRect(ex - 1.5, by - 7, 3, 14);
      const word = Math.abs(c.err) <= 0.02 ? `perfect (${c.err >= 0 ? '+' : '-'}${ms(c.err)} ms)` : `${ms(c.err)} ms ${c.err < 0 ? 'early' : 'late'}${inWin ? '' : ': missed'}`;
      font(ctx, 600, 12); ctx.textAlign = ex < bmid ? 'left' : 'right'; halo(ctx, word, ex < bmid ? Math.max(bx0, ex - 6) : Math.min(bx1, ex + 6), by - 10, col); ctx.textAlign = 'left';
    } else { font(ctx, 400, 11); ctx.fillStyle = COL.ink3; ctx.textAlign = 'center'; ctx.fillText(c && c.text === 'TOO LATE' ? 'swing started too late' : 'no contact', bmid, by - 9); ctx.textAlign = 'left'; }
    // the one change
    font(ctx, 600, 14); ctx.fillStyle = r.good ? COL.good : COL.gold; fix.forEach((l, i) => ctx.fillText(l, x + pad, by + 34 + i * 18));
    return h;
  }
  function fitW(ctx, t, maxW) { if (ctx.measureText(t).width <= maxW) return t; let s = t; while (s.length > 2 && ctx.measureText(s + '.').width > maxW) s = s.slice(0, -1); return s + '.'; }
  // one line after the next feed starts: the change to keep in mind
  function drawLine(ctx, r, x, y, w, o) { font(ctx, 600, 13); const ls = wrap(ctx, 'Last ball: ' + r.fix, w - 24).slice(0, 2), h = 10 + ls.length * 17; o.plate(x, y, Math.min(w, Math.max(...ls.map(l => ctx.measureText(l).width)) + 24), h, 10); font(ctx, 600, 13); ctx.fillStyle = r.good ? COL.good : COL.gold; ls.forEach((l, i) => ctx.fillText(l, x + 12, y + 18 + i * 17)); return h; }

  // the Show me button (DOM, so it takes focus and a screen reader names it); the game places it on its drill box
  function button(onClick) {
    if (typeof document === 'undefined') return null;
    const b = document.createElement('button'); b.className = 'mms-btn mms-btn--sm'; b.id = 'coachShow'; b.type = 'button'; b.textContent = 'Show me'; b.title = 'Show the swipe for this drill (H)';
    b.style.cssText = 'position:fixed;z-index:6;display:none;touch-action:manipulation;min-height:30px;height:30px;padding:0 12px;font-size:13px'; b.addEventListener('pointerdown', e => e.stopPropagation());
    b.onclick = e => { e.stopPropagation(); onClick(); b.blur(); }; document.body.appendChild(b);
    let last = '';
    return { el: b, place(show, x, y) { const sig = show ? Math.round(x) + ',' + Math.round(y) : 'off'; if (sig === last) return; last = sig; b.style.display = show ? '' : 'none'; if (show) { b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px'; } }, width: () => b.offsetWidth || 84 };
  }

  const API = { create, shape, serveShape, idealPts, dragFrom, zoneOf, windowOf, fixFor, drawDemo, drawCard, drawLine, demoTimes, button, GR, GEST, END_WORD, DROP_M };
  if (isNode) module.exports = API; else root.SmashCoach = API;
})(this);
