// realistic noisy touch streams for the flick and push gestures: a seeded simulator of how a phone delivers a gesture to the page.
// sim(kind, s, hz, seed, mode) -> pts [[x, y, t], ...] relative to the first point, as game.js would hand them to features().
//   s     the intended pace, as a fraction of the full-shot finger speed (vFull)
//   hz    the touch digitiser rate (60 or 120)
//   mode  'raw'   = what the page used to see: one pointermove per display frame (60 Hz) with the latest position, stamped with
//                   performance.now() in the handler (so batched events share a time and the frame phase adds jitter), plus the
//                   pointerup point stamped at handler time
//         'fixed' = what the page sees now: every digitiser sample (getCoalescedEvents) with its own event timeStamp
// the hand: a quick ramp up, a roughly steady stroke with a little speed wobble, then one of three human endings (lift while
// still moving, ease off over 20-60 ms, or stop and hold 20-90 ms before lifting); position noise ~0.7 px; and now and then a
// predicted / spurious sample that overshoots along the stroke (the spikes iOS can deliver).
(function (root) {
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
  function sim(kind, s, hz, seed, mode, vFull) {
    const r = rng(seed * 7919 + hz), v = s * vFull * (1 + gauss(r) * .04);          // the player's own repeatability: about 4 %
    const T = kind === 'push' ? 260 + r() * 160 : 110 + r() * 80, ramp = kind === 'push' ? 70 : 35, endK = r(), endT = 20 + r() * 50;
    const speed = t => { if (t < ramp) return v * (.25 + .75 * t / ramp); if (t <= T) return v * (1 + .05 * Math.sin(t / 23 + seed)); 
      if (endK < .4) return -1; if (endK < .75) return t - T < endT ? v * (1 - (t - T) / endT) : -1; return t - T < endT ? (t - T < 12 ? v * (1 - (t - T) / 12) : 0) : -1; };
    const step = 1000 / hz, true_ = []; let t = 0, y = 0, x = 0, dx = (r() - .5) * .08;
    for (;;) { const sp = speed(t); if (sp < 0) break; true_.push([x, -y, t]); y += sp * step; x += dx * sp * step; t += step + (r() - .5) * .6; if (t > 900) break; }
    const lift = true_[true_.length - 1][2] + step * .5;
    const obs = true_.map(p => [p[0] + gauss(r) * .7, p[1] + gauss(r) * .7, p[2]]);
    for (let i = 3; i < obs.length - 1; i++) if (r() < .04) { const a = obs[i - 1], b = obs[i - 2]; obs[i] = [obs[i][0], obs[i][1] + (a[1] - b[1]) * (2 + r() * 3), obs[i][2]]; } // a spike
    if (mode === 'fixed') { const t0 = obs[0][2]; return obs.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round((p[2] - t0) * 10) / 10]); }
    // raw: one event per 60 Hz frame (the latest sample), stamped when the handler runs
    const F = 1000 / 60, ph = r() * F, out = [[obs[0][0], obs[0][1], ph + 1 + r() * 3]]; let lastF = -1;
    for (let i = 1; i < obs.length; i++) { const f = Math.ceil((obs[i][2] - ph) / F); const hs = ph + f * F + 1 + r() * 3;
      if (f === lastF) out[out.length - 1] = [obs[i][0], obs[i][1], out[out.length - 1][2]]; else { out.push([obs[i][0], obs[i][1], hs]); lastF = f; } }
    const L = out[out.length - 1], up = ph + Math.ceil((lift - ph) / F) * F + 1 + r() * 3; out.push([L[0], L[1], Math.max(up, L[2] + .1)]);
    const t0 = out[0][2]; return out.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round((p[2] - t0) * 10) / 10]); }
  const API = { sim, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TouchSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
