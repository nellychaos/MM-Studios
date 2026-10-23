// Scout Smash footsteps: when a player's foot lands, and when a player slides to a stop. Presentation only (it reads the
// players' speed; it never touches the sim). One state per player, so two players never share a timer.
//
// Steps follow the stride: the smoothed speed moves a stride phase, and each full phase is one footfall (about 2.5 steps a
// second at a jog, 4.5 at a sprint), never closer than 0.22 s. A slide is a real stop: the speed falls by 2.5 m/s or more from
// a run of 3.5 m/s or more within 0.35 s, at most once every 0.8 s. The old rule (a per-frame acceleration over 14 m/s2 with
// one shared 0.18 s gate) fired on frame-time jitter, so on clay it played a scrape about five times a second.
(function (root) {
  const STEP_GAP = 0.22, SLIDE_GAP = 0.8, SLIDE_FROM = 3.5, SLIDE_DROP = 2.5, PEAK_WINDOW = 0.35, SMOOTH = 0.08;
  function create() { return {}; }
  // P: the player ({ vx, vy } in m/s), dt: seconds since the last frame, t: seconds (any clock). Returns [{ k: 'step' | 'slide', speed }].
  function update(st, who, P, dt, t) {
    const s = st[who] || (st[who] = { v: 0, ph: 0.6, lastStep: -9, lastSlide: -9, peaks: [] }), out = [];
    const sp = Math.hypot(P.vx || 0, P.vy || 0);
    s.v += (sp - s.v) * Math.min(1, dt / SMOOTH);
    // footfalls
    if (s.v > 1.0) {
      s.ph += s.v * dt / (0.6 + 0.12 * s.v); // a longer step at speed
      if (s.ph >= 1) { s.ph -= Math.floor(s.ph); if (t - s.lastStep >= STEP_GAP) { s.lastStep = t; out.push({ k: 'step', speed: s.v }); } }
    } else s.ph = 0.6; // standing: the first step comes soon after the next start
    // a slide to a stop
    s.peaks.push([t, s.v]); while (s.peaks.length && t - s.peaks[0][0] > PEAK_WINDOW) s.peaks.shift();
    const peak = Math.max(...s.peaks.map(p => p[1]));
    // never on top of a footfall: a slide also waits for the step gap
    if (peak >= SLIDE_FROM && peak - s.v >= SLIDE_DROP && t - s.lastSlide >= SLIDE_GAP && t - s.lastStep >= STEP_GAP) { s.lastSlide = t; s.lastStep = t; s.peaks = []; out.push({ k: 'slide', speed: peak }); }
    return out;
  }
  const API = { create, update };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SmashSteps = API;
})(this);
