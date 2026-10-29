// Scout Sixes shot input (v20): pure, deterministic, shared by main.js (browser) and the node QA harnesses.
// hipStep = the analog-hips integrator (was main.js hipTick). legacyRelease = the v19 pointer-up interpretation (kept for A/B).
// interpret = v20: time-resampled, smoothed drag; flick from a regression fit; cell hysteresis/snap; key-intent hips at release.
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // v26 FOOTWORK integrator (shared by main.js and every QA harness). W/S = weight (analog, springs back to balanced). A/D = shuffle across
  // the crease: a tap is one step (stepHz), holding moves on (holdRate after holdDelayS) up to the limit, and the feet STAY where they went
  // (no spring back). Touch: k.px = Footwork pad thumb x (-1..1) sets where the feet go; released = stay. Hips/face (open) follow the feet:
  // A side = open (-), D side = closed (+). Returns { hx, hz, open } when the quantised state changes.
  function hipStep(C, H, k, live, dt) { const P = C.hips, F = C.footwork || {};
    const ix = (k.w ? 1 : 0) - (k.s ? 1 : 0);
    if (k.py != null) H.vx = (k.py - H.x) * 10; else if (ix) H.vx += ix * P.accel * dt; else { H.vx += -H.x * P.spring * 6 * dt; H.vx *= Math.pow(P.damping, dt * 60); }
    H.vx = clamp(H.vx, -P.maxSpeed, P.maxSpeed); H.x += H.vx * dt; if (H.x > 1) { H.x = 1; H.vx = 0; } if (H.x < -1) { H.x = -1; H.vx = 0; }
    const lim = F.limit ?? 1, st = F.stepHz ?? 0.4, dir = (k.d ? 1 : 0) - (k.a ? 1 : 0); if (H.tz == null) H.tz = H.z || 0;
    if (k.px != null) { const a = Math.abs(k.px); H.tz = a < 0.15 ? H.tz : Math.sign(k.px) * clamp((a - 0.15) / 0.7, 0, 1) * lim; H.kdir = 0; H.hold = 0; }
    else { if (dir && dir !== H.kdir) { H.tz = clamp(H.tz + dir * st, -lim, lim); H.hold = 0; }
      else if (dir) { H.hold = (H.hold || 0) + dt; if (H.hold > (F.holdDelayS ?? 0.16)) H.tz = clamp(H.tz + dir * (F.holdRate ?? 2.4) * dt, -lim, lim); }
      H.kdir = dir; }
    const mv = (F.moveRate ?? 3.2) * dt, yv = (F.yawRate ?? 7) * dt; H.z += clamp(H.tz - H.z, -mv, mv); H.o = (H.o || 0) + clamp(H.tz - (H.o || 0), -yv, yv); H.vz = 0;
    const q = P.quant, hx = Math.round(H.x / q) * q, hz = Math.round(H.z / q) * q, ho = Math.round(H.o / q) * q;
    if (hx !== H.sx || hz !== H.sz || ho !== H.so) { H.sx = hx; H.sz = hz; H.so = ho; return { hx, hz, open: ho }; } return null; }
  function hipReset(H) { Object.assign(H, { z: 0, tz: 0, o: 0, vz: 0, kdir: 0, hold: 0, sz: 99, so: 99 }); return H; }
  // ---- v19 behaviour, verbatim maths (pointer-up position + last-110 ms flick) ----
  function legacyRelease(d, now, o) { const C = o.C, D2W = o.dragToWorld;
    const dx = d.cur[0] - d.start[0], dy = d.cur[1] - d.start[1], len = Math.hypot(dx, dy), v = { ax: dx, ay: dy, len, speed: Math.min(1, len / C.dragMaxPx) };
    const h = d.hist.filter(x => now - x[0] <= C.flickWindowMs); let loft = 0;
    if (h.length >= 2) { const a = h[0], b = h[h.length - 1]; const vy = -(b[2] - a[2]) / Math.max(1, b[0] - a[0]) * 1000; if (vy > C.flickPxPerS) loft = Math.min(1, (vy - C.flickPxPerS) / C.flickRangePxPerS + 0.2); }
    if (o.loftKey) loft = 1; if (v.len < 6) { v.ax = 0; v.ay = -1; v.speed = 0; }
    if (v.len >= 6) { const w = D2W(v.ax, v.ay); v.ax = w[0]; v.ay = w[1]; }
    if (o.scheme === 'flick' && v.len >= 6) { const f = legacyFlick(d, now, v, C, D2W); if (f) return { swing: { type: 'swing', ax: f.ax, ay: f.ay, speed: f.speed, loft: o.loftKey ? 1 : f.loft, adj: f.adj, late: f.late, fx: f.fx, fy: f.fy, scheme: 'flick' }, info: f }; }
    return { swing: { type: 'swing', ax: v.ax, ay: v.ay, speed: v.speed, loft } }; }
  function legacyFlick(d, now, v, C, D2W) { const K = C.flickCtl, h = d.hist; if (h.length < 2) return null; const t0 = now - K.windowMs;
    const i0 = h.findIndex(p => p[0] >= t0), pe = h[h.length - 1]; const pb = i0 < 0 ? pe : i0 > 0 ? h[i0 - 1] : [h[0][0], d.start[0], d.start[1]];
    const bx = pb[1] - d.start[0], by = pb[2] - d.start[1], blen = Math.hypot(bx, by); if (blen < 6) return null;
    const dtv = Math.max(8, Math.min(K.windowMs, pe[0] - pb[0])), fxs = (pe[1] - pb[1]) / dtv * 1000, fys = (pe[2] - pb[2]) / dtv * 1000, fl = Math.hypot(fxs, fys);
    const wb = D2W(bx, by), wf = fl > 1 ? D2W(fxs, fys) : wb, ab = Math.atan2(wb[1], wb[0]), af = Math.atan2(wf[1], wf[0]);
    let dA = Math.atan2(Math.sin(af - ab), Math.cos(af - ab)); const s = clamp((fl - K.vMin) / (K.vFull - K.vMin), 0, 1) * K.bend;
    const lim = K.maxBendDeg * Math.PI / 180; let bend = clamp(dA * s, -lim, lim);
    const mid = h.filter(p => p[0] >= now - K.windowMs / 2), pm = mid.length ? mid[0] : pe; const wm = D2W(pm[1] - d.start[0], pm[2] - d.start[1]), we = D2W(pe[1] - d.start[0], pe[2] - d.start[1]);
    const angM = Math.atan2(wm[1], wm[0]), angE = Math.atan2(we[1], we[0]), late2 = Math.abs(Math.atan2(Math.sin(angE - angM), Math.cos(angE - angM))), tot = Math.abs(Math.atan2(Math.sin(angE - ab), Math.cos(angE - ab))) + 1e-6;
    const late = Math.round((0.5 + 0.5 * Math.min(1, late2 / tot)) * 20) / 20, a = ab + bend, adj = Math.round(Math.abs(bend) * 180 / Math.PI * 2) / 2;
    const along = Math.cos(af - ab), loft = fl > C.flickPxPerS && along > 0.9 ? Math.min(1, (fl - C.flickPxPerS) / C.flickRangePxPerS + 0.2) : 0, q = x => Math.round(x * 1000) / 1000;
    return { ax: q(Math.cos(a)), ay: q(Math.sin(a)), speed: q(Math.min(1, blen / C.dragMaxPx + K.powerAdd * Math.min(1, fl / K.vFull))), loft: q(loft), adj, late, fx: q(Math.cos(af)), fy: q(Math.sin(af)), bendDeg: Math.round(bend * 180 / Math.PI) }; }

  // ---- v20 ----
  const CANON = { straight: 0, ondrive: -25, cover: 50, flick: -65, bpunch: 35, pull: -90, hook: -128, cut: 90, latecut: 130, fcut: 95, fdef: 180, bdef: 0, glance: -140, scoop: 175, slog: 55 };
  const LABEL = { fdef: 'Forward block', bdef: 'Back-foot block', straight: 'Straight drive', ondrive: 'On drive', cover: 'Cover drive', flick: 'Flick', bpunch: 'Back-foot punch', pull: 'Pull', hook: 'Hook', cut: 'Back cut', latecut: 'Late cut', fcut: 'Forward cut', glance: 'Leg glance', scoop: 'Scoop', slog: 'Off-side slog' };
  // which shot cell these inputs produce (sim grammar first, then the same plane rule the sim uses)
  function shotCell(C, hx, open, ax, ay, speed, Sim, loft, hz) { const g = Sim.grammar(C, hx, open, ax, ay, speed, loft || 0, hz || 0); if (g) return g;
    const BP = Sim.batPlane(C, hx, ax, ay, g), a = Math.atan2(ax, -ay) * 180 / Math.PI;
    if (BP.horiz && !BP.ffCross) return a < 0 ? 'pull' : (a > ((C.grammar || {}).lateCutDeg ?? 110) ? 'latecut' : 'cut'); // pull vs hook is decided by the ball's height, not the drag
    if (BP.ffCross) return a < 0 ? 'pull' : 'cut'; // cramped front-foot cross bat
    if (hx < 0) return 'bpunch'; if (a < -45) return 'flick'; if (a > 22) return 'cover'; if (a < -10) return 'ondrive'; return 'straight'; }
  // resample a pointer history on a fixed 4 ms clock (frame-rate independent)
  function resample(d, now) { const h = d.hist.length ? d.hist : [[now, d.start[0], d.start[1]]], out = [], t0 = h[0][0], dt = 4; let j = 0;
    for (let t = t0; t <= now + 1e-6; t += dt) { while (j < h.length - 2 && h[j + 1][0] < t) j++; const a = h[j], b = h[Math.min(h.length - 1, j + 1)], u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 1; out.push([t, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]); }
    if (!out.length || out[out.length - 1][0] < now) { const l = h[h.length - 1]; out.push([now, l[1], l[2]]); } return out; }
  function tierK(C, tier) { const A = C.inputAssist || {}, T = (A.tier || {})[tier]; return T || A.default || { snapDeg: 8, hxMin: 0.8, deadSpd: 0.04, hyst: 0.05 }; }
  function interpretV20(d, now, o) { const C = o.C, D2W = o.dragToWorld, K = C.flickCtl, Sim = o.Sim || (typeof require !== 'undefined' ? require('./sim.js') : root.ScoutSim), T = tierK(C, o.tier);
    const R = resample(d, now), W = K.windowMs, at = t => { let k = 0; while (k < R.length - 1 && R[k + 1][0] <= t) k++; return R[k]; };
    // base (face + power): mean position over a 40 ms span ending where the flick window starts — immune to release jitter and overshoot
    const span = R.filter(p => p[0] >= now - 24); /* v20: where the drag went, smoothed, ignoring the last 10 ms */ const base = span.length ? span.reduce((s, p) => [s[0] + p[1] / span.length, s[1] + p[2] / span.length], [0, 0]) : (R.length > 1 ? [at(now - W)[1], at(now - W)[2]] : [d.cur[0], d.cur[1]]);
    let bx = base[0] - d.start[0], by = base[1] - d.start[1], blen = Math.hypot(bx, by);
    const end = R[R.length - 1], ex = end[1] - d.start[0], ey = end[2] - d.start[1], elen = Math.hypot(ex, ey);
    if (blen < 0.6 * elen) { bx = ex; by = ey; blen = elen; } // whole drag happened inside the window: use the smoothed end, no flick bend
    // flick velocity: least-squares slope over the last window on the resampled clock (same answer at 30/60/120 fps)
    const win = R.filter(p => p[0] >= now - W); let fxs = 0, fys = 0; if (win.length >= 3) { const n = win.length, mt = win.reduce((s, p) => s + p[0], 0) / n, mx = win.reduce((s, p) => s + p[1], 0) / n, my = win.reduce((s, p) => s + p[2], 0) / n;
      let st = 0, sx = 0, sy = 0; for (const p of win) { st += (p[0] - mt) ** 2; sx += (p[0] - mt) * (p[1] - mx); sy += (p[0] - mt) * (p[2] - my); } if (st > 0) { fxs = sx / st * 1000; fys = sy / st * 1000; } }
    const fl = Math.hypot(fxs, fys); let hx = o.hx, open = o.open || 0; const keys = o.keys || {};
    // key intent at the moment of commitment: holding S/W means the weight IS back/forward (the analog ramp lags the decision)
    if (keys.s && !keys.w) hx = Math.min(hx, -T.hxMin); if (keys.w && !keys.s) hx = Math.max(hx, T.hxMin);
    const hz0 = o.hz ?? 0; // v26: A/D are footwork (the shuffle has already happened or not) — no key intent forced at release
    if (elen < 6 && blen < 6) return { swing: { type: 'swing', ax: 0, ay: -1, speed: 0, loft: o.loftKey ? 1 : 0 }, hips: { hx, hz: o.hz ?? 0, open }, cell: hx >= 0 ? 'fdef' : 'bdef' };
    const wb = D2W(bx, by), ab = Math.atan2(wb[1], wb[0]); let a = ab, adj = 0, late = 1, loft = 0;
    if (o.scheme === 'flick' && fl > 1 && blen < elen + 1e-6) { const wf = D2W(fxs, fys), af = Math.atan2(wf[1], wf[0]); const dA0 = Math.atan2(Math.sin(af - ab), Math.cos(af - ab)), dz = (T.bendDeadDeg ?? 25) * Math.PI / 180, dA = Math.abs(dA0) > 2.1 ? 0 /* pulling back at the end is not a re-aim */ : Math.sign(dA0) * Math.max(0, Math.abs(dA0) - dz) /* a naturally curved drag is not a flick */, s = clamp((fl - K.vMin) / (K.vFull - K.vMin), 0, 1) * K.bend, lim = K.maxBendDeg * Math.PI / 180;
      const bend = clamp(dA * s, -lim, lim); a = ab + bend; adj = Math.round(Math.abs(bend) * 180 / Math.PI * 2) / 2; const along = Math.cos(af - ab); if (fl > C.flickPxPerS && along > 0.9) loft = Math.min(1, (fl - C.flickPxPerS) / C.flickRangePxPerS + 0.2); }
    if (o.debug) o.debug.push({ base: Math.round(Math.atan2(Math.cos(ab), -Math.sin(ab)) * 180 / Math.PI), a: Math.round(Math.atan2(Math.cos(a), -Math.sin(a)) * 180 / Math.PI), fl: Math.round(fl) });
    let speed = Math.min(1, blen / C.dragMaxPx + (o.scheme === 'flick' ? K.powerAdd * Math.min(1, fl / K.vFull) : 0));
    // dead-zones + hysteresis at the block / attack borders: near a border, keep the side the live preview showed (or push off the border)
    const dm = (C.grammar || {}).defSpeedMax ?? 0.3; for (const B of [0.12, dm]) if (Math.abs(speed - B) < T.deadSpd) { const prevBelow = o.prevSpeed != null ? o.prevSpeed < B : speed < B; speed = prevBelow ? B - T.deadSpd : B + T.deadSpd; }
    // snap toward the nearest shot's canonical aim when close (tier-scaled: generous at Beginner, ~nil at Elite)
    let deg = Math.atan2(Math.cos(a), -Math.sin(a)) * 180 / Math.PI; // cricket deg (0 straight, + off) from world (ax, ay)
    let cell = shotCell(C, hx, open, Math.cos(a), Math.sin(a), speed, Sim, o.loftKey ? 1 : loft, hz0);
    if (o.prevCell && o.prevCell !== cell) { // hysteresis: a cell change in the last instant (within hyst of the border) reverts to the previewed cell
      for (const dd of [-T.hystDeg, T.hystDeg]) { const r = (deg + dd) * Math.PI / 180; if (shotCell(C, hx, open, Math.sin(r), -Math.cos(r), speed, Sim, o.loftKey ? 1 : loft, hz0) === o.prevCell) { deg += dd; cell = o.prevCell; break; } } }
    // v21: at the easier tiers the late cut must be meant — a square-ish cut drag that lands just past the border (perspective adds ~10°) stays a back cut
    const lcB = (C.grammar || {}).lateCutDeg ?? 110; if (cell === 'latecut' && T.lateCutBias > 0 && deg < lcB + T.lateCutBias) { const r0 = (lcB - 1.5) * Math.PI / 180; if (shotCell(C, hx, open, Math.sin(r0), -Math.cos(r0), speed, Sim, o.loftKey ? 1 : loft, hz0) === 'cut') { deg = lcB - 1.5; cell = 'cut'; } }
    // v23 flick help (Beginner 12°, Intermediate 6°): a front-foot leg-side drag just finer than the flick/pull border (~-72°) stays a flick
    const fB = T.flickBias ?? ({ beginner: 12, intermediate: 6 }[o.tier] || 0); if (cell === 'pull' && fB > 0 && hx >= 0 && deg < 0 && deg > -72 - fB - 6) { const r0 = -68 * Math.PI / 180; if (shotCell(C, hx, open, Math.sin(r0), -Math.cos(r0), speed, Sim, o.loftKey ? 1 : loft, hz0) === 'flick') { deg = -68; cell = 'flick'; } }
    const cd = CANON[cell]; if (cd != null && T.snapDeg > 0) { const diff = ((cd - deg + 540) % 360) - 180; if (Math.abs(diff) < 2.5 * T.snapDeg) deg += clamp(diff, -T.snapDeg, T.snapDeg); }
    const r = deg * Math.PI / 180, q = x => Math.round(x * 1000) / 1000; let ax = Math.sin(r), ay = -Math.cos(r); const cell2 = shotCell(C, hx, open, ax, ay, speed, Sim, o.loftKey ? 1 : loft, hz0); if (cell2 !== cell) { ax = Math.cos(a); ay = Math.sin(a); } // never snap across a border
    const sw = { type: 'swing', ax: q(ax), ay: q(ay), speed: q(speed), loft: o.loftKey ? 1 : q(loft) }; if (adj > 0) Object.assign(sw, { adj, late, scheme: 'flick' });
    return { swing: sw, hips: { hx: Math.round(hx * 50) / 50, hz: o.hz ?? 0, open: Math.round(open * 50) / 50 }, cell: shotCell(C, hx, open, ax, ay, speed, Sim, o.loftKey ? 1 : loft, hz0) }; }
  // ---- React scheme (the flick is the shot) ----
  // Touch down = ready: no shot yet, the thumb can rest while the ball is in the air. The swing starts the moment the thumb moves
  // fast (a flick). The flick's direction picks the shot AND the footwork: up the screen = front foot, across or down = back foot;
  // left = leg side, right = off side (so down-left is a hook, right a cut, up a drive). Its speed is the power; a gentle push up or
  // down is a block; a very fast flick up the line is lofted. No flick = no shot (a leave). Pure: main.js and the QA bots call it.
  // d = { start: [x, y], hist: [[t, x, y], ...] } in screen px and ms. Returns null until a flick is seen, then { at, swing, hips, cell, info }:
  // at = when the flick started (the swing's time stamp), hips = the footwork it implies (sent just before the swing).
  function reactFlick(d, now, o) { const C = o.C, K = C.react, D2W = o.dragToWorld, Sim = o.Sim || (typeof require !== 'undefined' ? require('./sim.js') : root.ScoutSim);
    // a resting thumb sends no move events: after a gap, the thumb was still until one frame (16 ms) before it moved again
    const h0 = d.hist; if (!h0 || h0.length < 2) return null; const h = [h0[0]];
    for (let i = 1; i < h0.length; i++) { const a = h0[i - 1], b = h0[i]; if (b[0] - a[0] > K.gapMs) h.push([b[0] - 16, a[1], a[2]]); h.push(b); }
    const n = h.length - 1, pn = h[n];
    // speeds between samples at least spanMs apart: with every 120 Hz sample (core/mm-studios-input.js) a pair is 8 ms apart and its
    // 0.7 px of touch noise doubles the read speed's noise; over 12 ms or more a 120 Hz stream reads like a 60 Hz one, which is unchanged
    const span = K.spanMs ?? 12, prevAt = i => { let k = i - 1; while (k > 0 && h[i][0] - h[k][0] < span) k--; return k; };
    const pairV = i => { const a = h[prevAt(i)], b = h[i]; return Math.hypot(b[1] - a[1], b[2] - a[2]) / Math.max(1, b[0] - a[0]) * 1000; };
    const back = t => { let k = n; while (k > 0 && h[k][0] > t) k--; return k; };
    const k0 = back(pn[0] - K.velMs); const dtv = Math.max(4, pn[0] - h[k0][0]), v = Math.hypot(pn[1] - h[k0][1], pn[2] - h[k0][2]) / dtv * 1000;
    if (v < K.vTrig) return null;
    // the flick's start: walk back while the thumb was moving faster than vRest
    let o0 = n; while (o0 > 0) { if (pairV(o0) < K.vRest) break; o0--; }
    const po = h[o0], dx = pn[1] - po[1], dy = pn[2] - po[2], len = Math.hypot(dx, dy); if (len < K.minPx) return null;
    // draw to prepare, flick to react: a fast move is a flick only from a thumb that rested (K.restMs) where it began. A line drawn
    // straight after touch-down, or with no pause, is a prepared shot that main.js plays on release, as the Flick scheme does
    let j = o0; while (j > 0 && Math.hypot(h[j - 1][1] - po[1], h[j - 1][2] - po[2]) <= K.restPx) j--;
    if (po[0] - h[j][0] < K.restMs) return null;
    const ddx = po[1] - d.start[0], ddy = po[2] - d.start[1], drawn = Math.hypot(ddx, ddy) >= K.drawPx; // a line drawn before the pause
    let vPeak = 0; for (let i = o0 + 1; i <= n; i++) vPeak = Math.max(vPeak, pairV(i));
    const vAvg = len / Math.max(8, pn[0] - po[0]) * 1000; vPeak = Math.min(vPeak, Math.max(v, vAvg) * 1.6); // one fast pair of samples is not the flick's speed
    // the flick's angle on the screen is the shot's angle (0 = up the screen = straight, 90 = right), turned only by where the camera
    // faces (and mirrored if it looks from the other side). Not through the ground projection: its foreshortening and skew bent a
    // down-left flick past the hook into a block. The behind-the-batter cameras give the screen angle itself
    const cdeg = v => Math.atan2(v[0], -v[1]) * 180 / Math.PI, wrap = a => ((a + 540) % 360) - 180, upDeg = cdeg(D2W(0, -1)), mir = wrap(cdeg(D2W(1, 0)) - upDeg) < 0;
    const sdeg = Math.atan2(dx, -dy) * 180 / Math.PI, aimR = wrap(upDeg + (mir ? -sdeg : sdeg)) * Math.PI / 180;
    const drawS = drawn ? Math.atan2(ddx, -ddy) * 180 / Math.PI : null, drawDeg = drawn ? Math.round(wrap(upDeg + (mir ? -drawS : drawS))) : null;
    const along = drawn && Math.abs(wrap(sdeg - drawS)) <= K.alongDeg; // a flick along the drawn line: the prepared shot, played now with more power
    const up = -dy / len, front = up > K.frontUp; let ax = Math.sin(aimR), ay = -Math.cos(aimR);
    let deg = Math.atan2(ax, -ay) * 180 / Math.PI; const A = Math.abs(deg);
    const hx = front ? K.hxFront : K.hxBack, T = tierK(C, o.tier), q = x => Math.round(x * 1000) / 1000;
    let speed, loft = o.loftKey ? 1 : 0, block = false;
    if ((front && A <= K.blockAimDeg || !front && A >= 180 - K.blockAimDeg) && vPeak < K.blockVMax) block = true; // a gentle push up (forward block) or down (back-foot block)
    if (!front && A >= 150) block = true;                                         // straight back toward the keeper: there is no attacking stroke there
    if (block) { speed = K.blockSpeed; deg = 0; ax = 0; ay = -1; loft = 0; }
    else { speed = Math.min(1, K.powerMin + (1 - K.powerMin) * clamp((vPeak - K.vTrig) / (K.vFull - K.vTrig), 0, 1));
      if (!loft && front && A <= 80 && vPeak >= K.loftV) loft = Math.min(1, (vPeak - K.loftV) / K.loftRange + 0.3); }
    // the hips the stroke wants (off side open, leg side closed), else the nearest that gives a stroke from the shot table
    const need = Sim.needHips(deg)[0], tries = [need, 0, -0.6, 0.6, -1, 1]; let open = need, cell = null;
    for (const op of tries) { const g = Sim.grammar(C, hx, op, ax, ay, speed, loft, 0); if (g && (block || (g !== 'fdef' && g !== 'bdef'))) { open = op; cell = g; break; } }
    if (!cell) cell = shotCell(C, hx, open, ax, ay, speed, Sim, loft, 0);
    // the tier's pull toward the shot's natural aim (as the drag schemes)
    const cd = CANON[cell]; if (!block && cd != null && T.snapDeg > 0) { const diff = ((cd - deg + 540) % 360) - 180; if (Math.abs(diff) < 2.5 * T.snapDeg) { const d2 = deg + clamp(diff, -T.snapDeg, T.snapDeg), r = d2 * Math.PI / 180, ax2 = Math.sin(r), ay2 = -Math.cos(r);
      if (Sim.grammar(C, hx, open, ax2, ay2, speed, loft, 0) === cell) { ax = ax2; ay = ay2; deg = d2; } } }
    const hips = { hx, hz: 0, open: Math.round(open * 50) / 50 }, sw = { type: 'swing', ax: q(ax), ay: q(ay), speed: q(speed), loft: q(loft), scheme: 'react', ...hips }; // the swing carries its footwork (sim v28)
    if (drawn) sw.drawDeg = drawDeg; // the prepared line it overrides: a big change of aim is part of the late switch (sim v28)
    cell = Sim.grammar(C, hips.hx, hips.open, sw.ax, sw.ay, sw.speed, sw.loft, 0) || shotCell(C, hips.hx, hips.open, sw.ax, sw.ay, sw.speed, Sim, sw.loft, 0); // what the sim will play (after rounding)
    return { at: po[0], swing: sw, hips, cell, label: LABEL[cell] || cell,
      along, drawDeg, info: { v: Math.round(v), vPeak: Math.round(vPeak), len: Math.round(len), up: q(up), deg: Math.round(deg), front, block, ms: Math.round(pn[0] - po[0]), restMs: Math.round(po[0] - h[j][0]), drawn } }; }
  // live preview during the drag (same maths as the release, evaluated now)
  function preview(d, now, o) { const r = interpretV20(d, now, o); return { cell: r.cell, label: LABEL[r.cell] || r.cell, speed: r.swing.speed, swing: r.swing }; }
  let interpret = interpretV20;
  const API = { hipStep, hipReset, legacyRelease, resample, shotCell, preview, reactFlick, LABEL, CANON, get interpret() { return interpret; }, set interpret(f) { interpret = f; } };
  if (typeof module !== 'undefined') module.exports = API; else root.ShotInput = API;
})(this);
