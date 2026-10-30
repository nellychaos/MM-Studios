// Realistic noisy phone touch streams, seeded. From Scout Swing (golf-v3/touch-sim.js, branch swing 1838eea), shared by the games.
//
// sim(kind, s, hz, seed, mode, vFull)  Scout Swing's flick and push, unchanged: pts [[x, y, t], ...] relative to the first point.
//
// deliver(g, hz, seed, mode, o)  any gesture, as a page would receive it. g = { segs: [[dx, dy, ms, ease], ...], rest: ms } in screen
//   px and ms (the Smash coach's swipe format; ease 'in' speeds up, 'out' slows down); rest = how long the thumb sits still after touch
//   down before it moves. Returns { pts: [[t, x, y], ...], up, lift, move } with every time on the true clock (0 = the real touch down),
//   so a reader's timing error can be measured: lift = the real lift, move = when the last segment really began, up = the time the page
//   stamps the pointerup with, ev = for each pointermove (the down first), the index of the last point it carries.
//   hz    the touch digitiser rate (60 or 120). The display runs at 60 Hz.
//   mode  'old'      what the games read before 2026-10-29: one pointermove per display frame with the latest sample, stamped with
//                    performance.now() in the handler (1 to 4 ms after the frame starts), and the pointerup stamped the same way
//         'fallback' a browser without getCoalescedEvents, read through core/mm-studios-input.js: one sample per frame, with that
//                    event's own timeStamp (the time of its sample)
//         'fixed'    every digitiser sample (getCoalescedEvents) with its own timeStamp, as core/mm-studios-input.js reads it
//   o     { scale: px multiplier, rep: the player's own repeatability (size and pace, default 0.04) }
// The hand: the gesture's own path, the player's size and pace repeatability, position noise of about 0.7 px, digitiser time jitter,
// and now and then a spurious sample that overshoots along the stroke (the spikes iOS can deliver).
(function (root) {
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
  function sim(kind, s, hz, seed, mode, vFull) {
    const r = rng(seed * 7919 + hz), v = s * vFull * (1 + gauss(r) * .04);          // the player's own repeatability: about 4 %
    const T = kind === 'push' ? 260 + r() * 160 : 110 + r() * 80, ramp = kind === 'push' ? 70 : 35, endK = r(), endT = 20 + r() * 50;
    const speed = t => { if (t < ramp) return v * (.25 + .75 * t / ramp); if (t <= T) return v * (1 + .05 * Math.sin(t / 23 + seed));
      if (endK < .4) return -1; if (endK < .75) return t - T < endT ? v * (1 - (t - T) / endT) : -1; return t - T < endT ? (t - T < 12 ? v * (1 - (t - T) / 12) : 0) : -1; };
    const step = 1000 / hz, true_ = []; let t = 0, y = 0, x = 0; const dx = (r() - .5) * .08;
    for (;;) { const sp = speed(t); if (sp < 0) break; true_.push([x, -y, t]); y += sp * step; x += dx * sp * step; t += step + (r() - .5) * .6; if (t > 900) break; }
    const lift = true_[true_.length - 1][2] + step * .5;
    const obs = true_.map(p => [p[0] + gauss(r) * .7, p[1] + gauss(r) * .7, p[2]]);
    for (let i = 3; i < obs.length - 1; i++) if (r() < .04) { const a = obs[i - 1], b = obs[i - 2]; obs[i] = [obs[i][0], obs[i][1] + (a[1] - b[1]) * (2 + r() * 3), obs[i][2]]; } // a spike
    if (mode === 'fixed') { const t0 = obs[0][2]; return obs.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round((p[2] - t0) * 10) / 10]); }
    const F = 1000 / 60, ph = r() * F, out = [[obs[0][0], obs[0][1], ph + 1 + r() * 3]]; let lastF = -1;
    for (let i = 1; i < obs.length; i++) { const f = Math.ceil((obs[i][2] - ph) / F); const hs = ph + f * F + 1 + r() * 3;
      if (f === lastF) out[out.length - 1] = [obs[i][0], obs[i][1], out[out.length - 1][2]]; else { out.push([obs[i][0], obs[i][1], hs]); lastF = f; } }
    const L = out[out.length - 1], up = ph + Math.ceil((lift - ph) / F) * F + 1 + r() * 3; out.push([L[0], L[1], Math.max(up, L[2] + .1)]);
    const t0 = out[0][2]; return out.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round((p[2] - t0) * 10) / 10]); }

  const ease = (e, u) => (e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : u);
  function deliver(g, hz, seed, mode, o) {
    o = o || {}; const r = rng(seed * 7919 + hz * 31 + 7), rep = o.rep ?? 0.04, size = (o.scale || 1) * (1 + gauss(r) * rep), pace = 1 + gauss(r) * rep;
    // the true path: rest, then the segments at the player's own size and pace
    const segs = g.segs.map(([dx, dy, ms, e]) => [dx * size, dy * size, ms * pace, e]), rest = g.rest || 0;
    const T = rest + segs.reduce((s, q) => s + q[2], 0), move = T - segs[segs.length - 1][2];
    const at = t => { if (t <= rest) return [0, 0]; let u0 = rest, x = 0, y = 0; for (const [dx, dy, ms, e] of segs) { if (t <= u0 + ms) { const k = ease(e, (t - u0) / ms); return [x + dx * k, y + dy * k]; } u0 += ms; x += dx; y += dy; } return [x, y]; };
    // the digitiser: a sample every 1000 / hz ms (with a little jitter), from the touch down to the last sample before the lift
    const step = 1000 / hz, obs = []; let t = 0;
    while (t <= T) { const p = at(t); obs.push([t, p[0] + gauss(r) * 0.7, p[1] + gauss(r) * 0.7]); t += step + (r() - 0.5) * 0.6; }
    for (let i = 3; i < obs.length - 1; i++) if (obs[i][0] > rest && r() < 0.04) { const a = obs[i - 1], b = obs[i - 2], k = 2 + r() * 3; obs[i] = [obs[i][0], obs[i][1] + (a[1] - b[1]) * k, obs[i][2] + (a[2] - b[2]) * k]; } // a spike
    const lift = Math.max(T, obs[obs.length - 1][0] + step * 0.5), rnd = p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round(p[2] * 10) / 10];
    // the display: one pointermove per 60 Hz frame. ev = the index of the last point each event carries (the down is event 0)
    const F = 1000 / 60, ph = r() * F, frameOf = x => Math.ceil((x - ph) / F), hand = f => ph + f * F + 1 + r() * 3, out = [];
    if (mode === 'fixed') { const ev = [0]; for (let i = 1; i < obs.length; i++) { if (i + 1 < obs.length && frameOf(obs[i + 1][0]) === frameOf(obs[i][0])) continue; ev.push(i); }
      return { pts: obs.map(rnd), up: lift, lift, move, ev }; }
    out.push(mode === 'old' ? [hand(frameOf(0)), obs[0][1], obs[0][2]] : obs[0].slice());
    let lastF = frameOf(0);
    for (let i = 1; i < obs.length; i++) { const f = frameOf(obs[i][0]);
      if (f === lastF && out.length > 1) out[out.length - 1] = [mode === 'old' ? out[out.length - 1][0] : obs[i][0], obs[i][1], obs[i][2]];
      else { out.push([mode === 'old' ? hand(f) : obs[i][0], obs[i][1], obs[i][2]]); lastF = f; } }
    const up = mode === 'old' ? Math.max(hand(frameOf(lift)), out[out.length - 1][0] + 0.1) : lift;
    return { pts: out.map(rnd), up, lift, move, ev: out.map((_, i) => i) };
  }
  const API = { sim, deliver, rng, gauss };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TouchSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
