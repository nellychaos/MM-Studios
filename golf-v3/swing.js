// Scout Golf v3 skill controls ("new" controls). Two halves:
//  - features(): turns a raw gesture (screen points) into a few small integers for the stroke log. Browser only.
//  - resolve(): turns those logged integers plus the lie into the numbers the ball physics takes. Shared with the server,
//    so the replay sees exactly what the player's device saw (integers in, the same plain arithmetic out).
// Log fields added to a stroke: c ('swing' | 'flick' | 'push'), path (degrees, + = in-to-out), wob (0..100, 0 = silky), tx, ty (landing target, decimetres).
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), qi = (v, a, b) => clamp(Math.round(v), a, b);
  const KINDS = ['swing', 'flick', 'push'];
  const kindFor = club => club === 'P' ? 'push' : (club === 'PW' || club === 'GW' || club === 'SW' || club === 'LW') ? 'flick' : 'swing';
  const fam = club => club === 'D' || club === '3W' || club === '5W' ? 'wood' : club && club[club.length - 1] === 'i' ? 'iron' : '';
  const FULLK = { wood: 1.15, iron: .85 }; // woods want a long slow pullback, irons a medium controlled one
  const sgn = v => v > 0 ? 1 : v < 0 ? -1 : 0;
  // slope = { up: rise per metre along the aim (+ = uphill), side: rise per metre to the right (+ = ball above the feet, right-hander), v }
  // v: the lie version (rules.js liesV). 1 (or none) = the old lie: the slope bends the swing path and the strike height. 2 = the lie at
  // the ball (LIES.md): the sim reads the slope on its own (sim.js slopeFx: pull, push, launch), so here it only makes clean contact harder
  function resolve(e, slope) {
    const up = slope ? slope.up : 0, side = slope ? slope.side : 0, v2 = !!(slope && slope.v === 2), ps = v2 ? 0 : side, pu = v2 ? 0 : up;
    if (e.c === 'push') { const ov = Math.max(0, (e.wob || 0) - 12); return { p: clamp(e.p / 1000, 0, 1), sx: 0, sy: 0, acc: 0, q: 1 - Math.min(1, ov / 70), path: clamp(e.path || 0, -30, 30), shape: 0, fight: 0, pmul: 1, putt: 1 }; } // putter: the stroke's line and smoothness feed the face and the strike
    const fl = e.c === 'flick', fm = fam(e.club), path = (e.path + ps * 60) * (fm === 'iron' ? 1.35 : 1); // irons: the path is everything                         // the lie bends the swing: above the feet pulls it in-to-out (draw)
    const wob = e.wob * (fl ? .5 : 1) * (fm === 'wood' ? 1.15 : fm === 'iron' ? .7 : 1) * (1 + (Math.abs(up) + Math.abs(side)) * 5);  // and a sloping stance makes clean contact harder
    const pathSx = -path / 3 * (fl ? .5 : 1), pad = e.sx;                          // path +9 deg = a 3-point draw on the pad scale (sx < 0 = draw)
    let sx, acc = 0, pmul = 1, sy = e.sy + pu * 40, fight = 0;                      // uphill adds loft, downhill takes it off
    if (Math.abs(pad) < 1) { sx = pathSx * .8; acc += Math.abs(pathSx) * .15; }    // no intent: the path shapes it on its own, a bit wild
    else if (Math.abs(pathSx) < 1 || sgn(pad) === sgn(pathSx)) sx = pad + pathSx * .6; // the swing agrees with the strike: more shape, under control
    else { fight = Math.min(Math.abs(pad), Math.abs(pathSx)) / 10; sx = (pad + pathSx) * .4; pmul *= 1 - .15 * fight; acc += fight * 4; sy -= fight * 3; } // fighting: weak and squirty
    const over = Math.max(0, wob - 10); pmul *= 1 - Math.min(.3, over * .005); acc += Math.min(8, over * .08);
    const q = 1 - Math.min(1, over / 60);
    return { p: clamp(e.p / 1000 * pmul, .02, 1), sx: clamp(sx, -10, 10), sy: clamp(sy, -10, 10), acc, q, path, shape: clamp(sx, -10, 10), fight, pmul, up, side };
  }
  function words(r, c) {
    if (c === 'push') return 'Putt';
    const pa = Math.round(r.path), pw = Math.abs(pa) < 2 ? 'Square path' : pa > 0 ? `In-to-out ${pa}°` : `Out-to-in ${-pa}°`;
    const st = r.q >= .97 ? 'Flush' : r.q >= .75 ? 'Solid' : r.q >= .45 ? 'Thin' : 'Mishit';
    return `${pw} · ${st}${r.fight > .15 ? ' · fought the strike' : ''}`; }
  function short(r, c) { if (c === 'push') return ''; const pa = Math.round(r.path), sh = Math.abs(pa) < 2 ? 'Straight' : pa > 0 ? 'Draw' : 'Fade';
    return `${r.fight > .15 ? 'Squirt' : sh} · ${r.q >= .97 ? 'Flush' : r.q >= .75 ? 'Solid' : r.q >= .45 ? 'Thin' : 'Mishit'}`; }
  // ---- gesture -> integers (browser). pts: [[x, y, ms], ...] in screen px. full: px for a full backswing. ----
  function fitResidual(P) { // rms distance of points from a quadratic x(y) fit, a smoothness read
    const n = P.length; if (n < 4) return 0; let S = [0, 0, 0, 0, 0], T = [0, 0, 0]; const y0 = P[0][1];
    for (const [x, yy] of P) { const y = (yy - y0) / 100; let k = 1; for (let i = 0; i < 5; i++) { S[i] += k; k *= y; } T[0] += x; T[1] += x * y; T[2] += x * y * y; }
    const M = [[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]], det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(M); if (Math.abs(D) < 1e-9) return 0; const co = [0, 1, 2].map(j => det(M.map((r, i) => r.map((v, k) => k === j ? T[i] : v))) / D);
    let s = 0; for (const [x, yy] of P) { const y = (yy - y0) / 100, f = co[0] + co[1] * y + co[2] * y * y; s += (x - f) ** 2; } return Math.sqrt(s / n); }
  const ang = (dx, dy) => Math.atan2(dx, -dy) * 180 / Math.PI; // 0 = straight up the screen, + = to the right
  // robust stroke speed (px/ms) for the flick and the push. The old read took the speed over the last ~70 ms before release, so how a
  // player happened to end the stroke (lift while moving, ease off, or stop and lift) swung it between full and a tap, and a single
  // spurious sample or two events sharing a timestamp could spike it. Now: drop out-of-order / duplicate-time samples and spikes
  // (a sample that jumps far off the line of its neighbours), then take the best time-weighted average over any WIN-ms window of
  // the stroke (displacement / elapsed time, so many or few samples, 60 or 120 Hz, give the same answer), blended with the stroke's
  // average speed over its moving part so one fast window can't run away with it.
  function clean(P) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const q = Q[Q.length - 1]; if (P[i][2] > q[2] + .5) Q.push(P[i]); else if (P[i][2] >= q[2]) Q[Q.length - 1] = P[i]; }
    if (Q.length < 5) return Q; const st = []; for (let i = 1; i < Q.length; i++) st.push(Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const med = st.slice().sort((x, y) => x - y)[st.length >> 1], O = [Q[0]];
    for (let i = 1; i < Q.length - 1; i++) { const a = O[O.length - 1], c = Q[i + 1], f = (Q[i][2] - a[2]) / Math.max(.5, c[2] - a[2]);
      const ex = a[0] + (c[0] - a[0]) * f, ey = a[1] + (c[1] - a[1]) * f; if (Math.hypot(Q[i][0] - ex, Q[i][1] - ey) <= med + 3) O.push(Q[i]); }
    const z = Q[Q.length - 1], a = O[O.length - 1], b = O[O.length - 2]; // the last sample: keep it unless it leaps well past the pace of the samples before it
    if (!b || Math.hypot(z[0] - a[0], z[1] - a[1]) / Math.max(.5, z[2] - a[2]) <= 2 * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(.5, a[2] - b[2]) + .3) O.push(z); return O; }
  function moving(P) { let j = P.length - 1; while (j > 1 && Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]) < 1.5) j--; return P.slice(0, j + 1); } // drop a hold before release
  function strokeSpeed(pts, win) { const P = moving(clean(pts)); if (P.length < 2) return { v: 0, end: 0 };
    let best = 0, end = 0, i = 0; const E = P[P.length - 1], dur = Math.max(8, E[2] - P[0][2]);
    for (let j = 1; j < P.length; j++) { while (i < j - 1 && P[j][2] - P[i + 1][2] >= win) i++; const dt = P[j][2] - P[i][2]; if (dt < Math.min(win, dur) * .75) continue;
      const v = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) / dt; best = Math.max(best, v); if (j === P.length - 1) end = v; }
    if (!best) best = end = Math.hypot(E[0] - P[0][0], E[1] - P[0][1]) / dur;
    const avg = Math.hypot(E[0] - P[0][0], E[1] - P[0][1]) / dur;
    return { v: .8 * best + .2 * Math.min(best, avg * 1.25), end: end || best }; }
  function features(pts, kind, full, club) {
    if (kind === 'swing' && FULLK[fam(club)]) full *= FULLK[fam(club)];
    if (!pts || pts.length < 3) return { err: 'short' };
    const S = pts[0], E = pts[pts.length - 1], ms = Math.max(1, Math.round(E[2] - S[2]));
    if (kind === 'swing') {
      let ib = 0; for (let i = 1; i < pts.length; i++) if (pts[i][1] > pts[ib][1]) ib = i;
      const B = pts[ib], back = B[1] - S[1]; if (back < full * .06) return { err: 'back' };
      if (E[1] > S[1] - full * .12) return { err: 'through' };                   // the swing has to go back through the ball and on
      const D = pts.slice(ib), aim = clamp(ang(E[0] - B[0], E[1] - B[1]), -30, 30);
      let i0 = D.findIndex(p => p[1] <= S[1] + full * .12); if (i0 < 0) i0 = 0; let i1 = D.findIndex(p => p[1] <= S[1] - full * .12); if (i1 <= i0) i1 = D.length - 1;
      const imp = ang(D[i1][0] - D[i0][0], D[i1][1] - D[i0][1]), path = qi((imp - aim) * 2, -30, 30);
      // smoothness: wobble off a smooth curve, plus tempo (rushing from the top, slowing through the ball)
      const L = Math.max(30, Math.hypot(E[0] - B[0], E[1] - B[1])), res = fitResidual(D) / L * 600;
      const tb = Math.max(1, B[2] - S[2]), td = Math.max(1, E[2] - B[2]), third = Math.max(2, Math.floor(D.length / 3));
      const sp = (a, b) => Math.hypot(D[b][0] - D[a][0], D[b][1] - D[a][1]) / Math.max(4, D[b][2] - D[a][2]);
      const vMid = sp(third, Math.min(D.length - 1, 2 * third)), vEnd = sp(Math.min(D.length - 2, 2 * third), D.length - 1);
      const decel = vMid > 0 && vEnd < vMid * .7 ? (1 - vEnd / vMid) * 40 : 0, rush = (tb / td < 1 ? (1 - tb / td) * 30 : 0) * (fam(club) === 'iron' ? .5 : 1)
        + (fam(club) === 'wood' ? (tb < 420 ? (420 - tb) / 420 * 30 : tb >= 500 ? -4 : 0) : 0); // woods: a rushed takeaway costs, a patient one is rewarded
      // club character: woods want a steady pullback (no jerks in the takeaway), irons a finesse tempo (about 3:1 back to down)
      let steady = 0, tempo = 0;
      if (fam(club) === 'wood' && ib >= 4) { const sv = []; for (let i = 1; i <= ib; i++) sv.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / Math.max(4, pts[i][2] - pts[i - 1][2]));
        const m = sv.reduce((a, b) => a + b, 0) / sv.length; if (m > 0) { const cv = Math.sqrt(sv.reduce((a, b) => a + (b - m) ** 2, 0) / sv.length) / m; steady = clamp((cv - .6) * 20, 0, 12); } }
      if (fam(club) === 'iron') { const r = tb / td; tempo = r >= 2 && r <= 4.5 ? -4 : r < 1.2 ? 6 : 0; }
      const wob = qi(res + decel + rush + steady + tempo, 0, 100), p = qi(back / full * 1000, 0, 1000);
      return { c: 'swing', p, aim, path, wob, ms, parts: { back, res, decel, rush, tb, td, ib, steady, tempo } };
    }
    const dx = E[0] - S[0], dy = E[1] - S[1], L = Math.hypot(dx, dy), aim = clamp(ang(dx, dy), kind === 'push' ? -40 : -30, 30);
    if (dy > -8 || L < 10) return { err: 'short' };
    const ss = strokeSpeed(pts, kind === 'push' ? 160 : 70), v = ss.v, vFull = vFullFor(kind, full, club);  // px per ms for a full putt / a full wedge (putts read a longer, steadier window)
    const p = qi(Math.pow(v / vFull, FEXP[kind]) * 1000, 0, 1000);                 // a gentle curve: more room for touch at the short end
    if (kind === 'push') { const k = Math.max(0, pts.length - 4), tail = ang(E[0] - pts[k][0], E[1] - pts[k][1]);   // putter: a stroke that wanders off its line opens or shuts the face
      return { c: 'push', p, aim: Math.round(aim * 5) / 10, path: qi((tail - aim) * .5, -30, 30), wob: qi(fitResidual(pts) / Math.max(30, L) * 300, 0, 100), ms }; }
    const k = Math.max(0, pts.length - 4), tail = ang(E[0] - pts[k][0], E[1] - pts[k][1]), path = qi((tail - aim) * .8, -30, 30);
    // wedges: a crisp flick accelerates through the end; one that dies out (end speed well under the stroke's peak) is a chunky, decelerating hit
    const die = v > 0 && ss.end < v * .6 ? (1 - ss.end / v) * 25 : 0;               // judged on the robust windows, so a spike can't fake it
    return { c: 'flick', p, aim, path, wob: qi(fitResidual(pts) / Math.max(30, L) * 300 + die, 0, 100), ms };
  }
  // flick/push speed scale: a casual phone flick runs ~1.5-2.5 px/ms, so a full wedge needs a genuinely fast flick; the lob wedge most of all
  const FEXP = { flick: 1.2, push: .75 }, VK = { PW: .016, GW: .017, SW: .018, LW: .021 };
  const vFullFor = (kind, full, club) => full * (kind === 'push' ? .010 : VK[club] || .016);   // v5b: putts .008 -> .010, so 0.3-2 m putts on the slower v5 greens want a natural stroke (0.3 m ~0.19 px/ms at phone size, was 0.15); the curve, and so repeatability, unchanged; input side only (the replay stores p)
  const speedFor = (kind, full, club, p) => vFullFor(kind, full, club) * Math.pow(Math.max(0, p), 1 / FEXP[kind]);  // inverse, for the sweet-spot tick  // inverse, for the sweet-spot tick
  const fullFor = (kind, full, club) => kind === 'swing' && FULLK[fam(club)] ? full * FULLK[fam(club)] : full;
  const API = { strokeSpeed, KINDS, kindFor, fam, fullFor, speedFor, resolve, features, words, short };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfSwing = API;
})(typeof window !== 'undefined' ? window : globalThis);
