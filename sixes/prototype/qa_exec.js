// v20 executability: end-to-end noisy-human play of hook / pull / back cut / late cut / forward cut (and drives as control) on the ideal ball.
// Human model → screen pointer trace (sampled at the frame rate) + WASD key timing → the game's own input pipeline (ShotInput, same code as
// main.js) → hips integrator (same as main.js hipTick, per sim tick) → real sim. Reports % middled in the expected direction.
// node qa_exec.js [--legacy] [--json]
const C0 = require('./config.js'), Sim = require('./sim.js'), SI = require('./shotinput.js'), Q = require('./qa_core.js');
const LEG = process.argv.includes('--legacy');
function rngOf(seed) { return Sim.rng(seed); }
function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
// default game camera (PRESETS[0]) projection, 900x900 canvas: identical maths to main.js proj()
function camera(W = 900, H = 900) { const eye = [0.6, 17.2, 4.9], tgt = [0.05, 4.5, 0.6], fov = 40, n = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = n(tgt.map((x, i) => x - eye[i])), r = n(cr([0, 0, 1], f)), u = cr(f, r), k = (H / 2) / Math.tan(fov * Math.PI / 360);
  const proj = (x, y, z) => { const d = [x - eye[0], y - eye[1], z - eye[2]], cz = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], kk = k / cz; return [W / 2 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * kk, H / 2 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * kk]; };
  return { proj, dragToWorld: (C, shift) => (dx, dy) => { const ox = C.batX + shift, oy = C.stumpsY - 1, s0 = proj(ox, oy, 0), s1 = proj(ox + 1, oy, 0), s2 = proj(ox, oy - 1, 0);
    const a = [s1[0] - s0[0], s1[1] - s0[1]], b = [s2[0] - s0[0], s2[1] - s0[1]], det = a[0] * b[1] - a[1] * b[0]; const uu = (dx * b[1] - dy * b[0]) / det, vv = (a[0] * dy - a[1] * dx) / det; return [uu, -vv]; } }; }
const CAM = camera();
// shots: ball, natural gesture (aim in cricket degrees, drag length px, keys), expected direction window (from qa_core)
// v26: every stroke in Nelson's mapping table, played start to finish: FOOTWORK as key presses (W/S weight held from just before release;
// A/D shuffle: [start, end, 1] = a timed press, tap = one step, hold = further) + SHOT (the noisy drag; loft = Shift) on the stroke's ball.
const TAP_A = [-0.2, -0.12, 1], TAP_D = [-0.2, -0.12, 1], HOLD = [-0.35, 0.15, 1];
const SHOTS = {
  straight:{ row: 'Front + neutral + straight',        line: 'middle', len: 'full',    aim: 0,    px: 130, keys: { w: [-0.05, 0.2] }, dir: [-12, 14] },
  ondrive: { row: 'Front + closed (D) + leg',          line: -0.06,    len: 'full',    aim: -25,  px: 125, keys: { w: [-0.05, 0.2], d: TAP_D }, dir: [-45, -8] },
  flick:   { row: 'Front + closed (D) + leg, squarer', line: -0.14,    len: 'full',    aim: -65,  px: 110, keys: { w: [-0.05, 0.2], d: TAP_D }, dir: [-110, -45] },
  cover:   { row: 'Front + open (A) + off',            line: 0.18,     len: 'full',    aim: 50,   px: 130, keys: { w: [-0.05, 0.2], a: TAP_A }, dir: [30, 80] },
  bpunch:  { row: 'Back + neutral + off',              line: 0.12,     len: 8.0,       aim: 35,   px: 100, keys: { s: [-0.05, 0.2] }, dir: [10, 65] },
  cut:     { row: 'Back + open (A) + square off',      line: 'wide',   len: 'short',   aim: 92,   px: 120, keys: { s: [-0.05, 0.2], a: TAP_A }, dir: [65, 118] },
  latecut: { row: 'Back + open (A) + fine off',        line: 'wide',   len: 'short',   aim: 132,  px: 90,  keys: { s: [-0.05, 0.2], a: TAP_A }, dir: [100, 165] },
  fcut:    { row: 'Front + open (A) + square off',     line: 'wide',   len: 'good',    aim: 95,   px: 120, keys: { w: [-0.05, 0.2], a: TAP_A }, dir: [55, 118] },
  pull:    { row: 'Back + closed (D) + square leg',    line: 'middle', len: 'short',   aim: -88,  px: 120, keys: { s: [-0.05, 0.2], d: TAP_D }, dir: [-135, -60] },
  hook:    { row: 'Back + closed (D) + behind square', line: 'middle', len: 'bouncer', aim: -132, px: 125, keys: { s: [-0.05, 0.2], d: TAP_D }, dir: [-170, -95] },
  glance:  { row: 'Front + far across (hold D) + fine', line: -0.10,   len: 'full',    aim: -140, px: 80,  keys: { w: [-0.05, 0.2], d: HOLD }, dir: [-175, -110] },
  slog:    { row: 'Backed away (hold A) + off + lofted', line: 0,      len: 'full',    aim: 55,   px: 150, keys: { w: [-0.05, 0.2], a: HOLD }, loft: true, dir: [15, 100], lofted: true },
};
// noisy human. tier sets only the game's help (assist, preview snap); the human noise is the same person.
function human(r, sh, fpsForce) { return { aimErr: gauss(r) * 14, pxK: Math.exp(gauss(r) * 0.3), tErr: gauss(r) * 0.03, keyLate: gauss(r) * 0.08, tremor: 1.5 + r() * 2, overshoot: r() < 0.5 ? gauss(r) * 25 : 0, durMs: 160 + r() * 220, fps: [30, 60, 120][Math.floor(r() * 3)], dpi: 0.75 + r() * 0.75 }; }
function humanFps(r, sh, f) { const h = human(r, sh); if (f) h.fps = f; return h; }
function playOne(name, tier, seed, opts = {}) {
  const sh = SHOTS[name], r = rngOf(seed * 7919 + name.length * 131), h = humanFps(r, sh, opts.fps);
  const C = JSON.parse(JSON.stringify(C0)); const L = typeof sh.len === 'number' ? sh.len : { yorker: 1, full: 3, good: 5.5, short: 8.5, bouncer: 10.5 }[sh.len], X = typeof sh.line === 'number' ? sh.line : { leg: -0.12, middle: 0, off: 0.12, wide: 0.45 }[sh.line];
  C.bowlers.lab = { name: 'Lab', kind: 'pace', speed: 135 / 3.6, releaseZ: 2.15, bounceE: 0.6, bounceFric: 0.07, swingAccel: 0, seamDev: 0, lineSpread: 0, lengths: { good: [C.stumpsY - L, C.stumpsY - L], full: [C.stumpsY - L, C.stumpsY - L], short: [C.stumpsY - L, C.stumpsY - L] }, mix: { straight: 1 }, tellS: 1 };
  C.assistLevel = C.assist.tier[tier];
  const S = Sim.create(C, 4242, 'lab'), d = S.d, P = C.bowlers.lab, t1 = (d.bounceY - d.y0) / d.vy0, t2 = t1 + (C.stumpsY - d.bounceY) / (d.vy0 * (1 - P.bounceFric)); d.vx0 = (X - d.x0) / t2; d.xT = X;
  const hz = C.hz, rel = S.releaseTick, tBallStumps = rel / hz + t2;
  // the human aims to hit the ball when it reaches them (~0.8 m in front for back foot, 1.3 m front) — they time to the ball, not to the sim's plane
  const H = { x: 0, z: 0, o: 0, vx: 0, vz: 0, sx: 0, sz: 0, so: 0 }, keys = {}, evs = [];
  for (const k in sh.keys) { const [a, b, tap] = sh.keys[k]; keys[k] = [rel / hz + a + h.keyLate, tap ? rel / hz + b + h.keyLate : rel / hz + b + 99]; } // v26: [start, end, 1] = a timed A/D press (tap / hold), else held to the end
  // the human times to when the ball reaches their bat (they see it): plane crossing for their committed weight
  const front = !!keys.w; let tHit; { const T = Sim.create(C, 4242, 'lab'); T.d = S.d; T.ball = { ...S.ball }; T.bat.hx = front ? 1 : -1; const fz = sh.keys.a ? -(sh.keys.a[1] - sh.keys.a[0] > 0.2 ? 1 : C.footwork.stepHz) : sh.keys.d ? (sh.keys.d[1] - sh.keys.d[0] > 0.2 ? 1 : C.footwork.stepHz) : 0, pa = sh.aim * Math.PI / 180, psw = { ax: Math.sin(pa), ay: -Math.cos(pa) }; psw.gram = Sim.grammar(C, T.bat.hx, fz, psw.ax, psw.ay, 0.8, sh.loft ? 1 : 0, fz); const py = C.stumpsY - Sim.planeDist(C, T.bat.hx, psw); // v26: they time to where THIS stroke meets the ball (pull/hook in front)
    while (T.tick < 10 * hz) { const y0 = T.ball.y; Sim.step(T); if (y0 < py && T.ball.y >= py) break; if (T.phase === 'done') break; } tHit = T.tick / hz; } const dur = h.durMs / 1000;
  // pointer trace (screen px): start near Scout, curve toward the aim with tremor; sampled at the frame rate
  const s0 = CAM.proj(C.batX, C.stumpsY - 1, 0), aimR = (sh.aim + h.aimErr) * Math.PI / 180, wx = Math.sin(aimR), wy = -Math.cos(aimR), p1 = CAM.proj(C.batX + wx, C.stumpsY - 1 + wy, 0);
  let sx = p1[0] - s0[0], sy = p1[1] - s0[1]; const sl = Math.hypot(sx, sy); sx /= sl; sy /= sl; const len = sh.px * h.pxK * h.dpi;
  const rel0 = []; for (let t = -dur; t <= 1e-9; t += 1 / h.fps) { const u = Math.min(1, (t + dur) / dur), e = u * u * (3 - 2 * u), curve = Math.sin(Math.PI * u) * 0.12 * len;
    const os = u > 0.85 ? h.overshoot * (u - 0.85) / 0.15 : 0, nx = gauss(r) * h.tremor, ny = gauss(r) * h.tremor;
    rel0.push([t * 1000, s0[0] + sx * (len * e + os) - sy * curve + nx, s0[1] + sy * (len * e + os) + sx * curve + ny]); }
  if (rel0[rel0.length - 1][0] < -1) rel0.push([0, rel0[rel0.length - 1][1], rel0[rel0.length - 1][2]]);
  const mk = T0 => rel0.map(p => [p[0] + T0, p[1], p[2]]), interp = opts.legacy ? SI.legacyRelease : SI.interpret;
  // the player knows their own bat: they start the swing so it arrives on time for the swing they are making (± their timing error)
  const probe = interp({ start: [s0[0], s0[1]], cur: rel0[rel0.length - 1].slice(1), hist: mk(0) }, 0, { C, dragToWorld: CAM.dragToWorld(C, 0), scheme: 'flick', tier, hx: front ? 1 : -1, open: 0, keys: {} });
  const tUp = tHit - Sim.swingDur(C, probe.swing.speed, Sim.batKit(C)) + h.tErr, trace = mk(tUp * 1000);
  let swingSent = false, k = 0;
  while (S.phase !== 'done' && S.tick < 30 * hz) { const t = S.tick / hz;
    const kd = c => keys[c] && t >= keys[c][0] && t < keys[c][1];
    const grace = S.bat.swing && (S.tick - S.bat.swing.tick) <= Math.round((C.grammar.openGraceS ?? 0.12) * hz);
    if ((!S.bat.swing && !S.bat.leave) || (!opts.legacy && grace)) { // hips (and, v20, the hip-twist grace just after the swing starts): same integrator as main.js hipTick
      const out = SI.hipStep(C, H, { w: kd('w'), s: kd('s'), a: kd('a'), d: kd('d') }, S.phase !== 'runup', 1 / hz); if (out) Sim.input(S, { type: 'hips', ...out }); }
    if (!swingSent && t >= tUp) { swingSent = true; const drag = { start: [s0[0], s0[1]], cur: trace[trace.length - 1].slice(1), hist: trace.map(p => p.slice()) };
      const pv = opts.legacy ? null : SI.preview({ ...drag, hist: drag.hist.filter(p => p[0] <= tUp * 1000 - 50), cur: drag.hist.filter(p => p[0] <= tUp * 1000 - 50).slice(-1)[0]?.slice(1) || drag.start }, tUp * 1000 - 50, { C, dragToWorld: CAM.dragToWorld(C, S.bat.shift), scheme: 'flick', tier, hx: S.bat.hx, hz: S.bat.hz, open: S.bat.open, loftKey: !!sh.loft, keys: { w: kd('w'), s: kd('s'), a: kd('a'), d: kd('d') } });
      const ev = (opts.legacy ? SI.legacyRelease : SI.interpret)(drag, tUp * 1000, { debug: opts.debug, prevCell: pv && pv.cell, prevSpeed: pv && pv.speed, C, dragToWorld: CAM.dragToWorld(C, S.bat.shift), scheme: 'flick', tier, hx: S.bat.hx, hz: S.bat.hz, open: S.bat.open, loftKey: !!sh.loft, keys: { w: kd('w'), s: kd('s'), a: kd('a'), d: kd('d') } });
      if (ev.hips) Sim.input(S, { type: 'hips', ...ev.hips }); Sim.input(S, ev.swing); }
    Sim.step(S); }
  const D = S.debug, dir = D.exitAngleDeg, ok = !!S.hit && D.contact === 'SWEET' && dir >= sh.dir[0] && dir <= sh.dir[1] && !(S.result && S.result.playedOn) && (!sh.lofted || (D.launchDeg || 0) >= 10);
  const sw2 = S.bat.swing, cell = sw2 ? SI.shotCell(C, S.bat.hx, sw2.open || 0, sw2.ax, sw2.ay, sw2.speed, Sim, sw2.loft, sw2.hz) : 'none';
  return { ok, cell, cellOk: cell === name, aimIn: Math.round(sh.aim + h.aimErr), aimOut: S.bat.swing ? Math.round(Math.atan2(S.bat.swing.ax, -S.bat.swing.ay) * 180 / Math.PI) : null, contact: D.contact || 'none', dir, gram: S.bat.swing && S.bat.swing.gram, hx: S.bat.swing ? +S.bat.hx.toFixed(2) : null, open: S.bat.swing ? S.bat.swing.open : null, plane: D.plane, shot: D.shot, timing: D.timingErrMs, how: S.result && S.result.how };
}
function run(legacy, N = 200) { const res = {};
  for (const name in SHOTS) for (const tier of ['beginner', 'intermediate', 'advanced', 'elite']) { let ok = 0, cok = 0; const why = {};
    for (let s = 1; s <= N; s++) { const r = playOne(name, tier, s, { legacy, swingDur: (C, len) => Sim.swingDur(C, Math.min(1, len / C.dragMaxPx), Sim.batKit(C)) }); if (r.cellOk) cok++; if (r.ok) ok++; else { const key = r.contact + (r.gram ? '/' + r.gram : '') + ' ' + (r.plane || ''); why[key] = (why[key] || 0) + 1; } }
    res[name + ':' + tier] = { cell: Math.round(cok / N * 100), pct: Math.round(ok / N * 100), why: Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 4) }; }
  return res; }
// same human, same gesture, sampled at 30 / 60 / 120 fps: % of plays whose committed swing (cell, aim ±3°, power ±0.03) is identical
function fpsConsistency(legacy, N = 60) { let same = 0, n = 0; for (const name in SHOTS) for (let s = 1; s <= N; s++) { const R = [30, 60, 120].map(f => { const d = []; const r = playOne(name, 'intermediate', s, { legacy, fps: f }); return r; });
    n++; if (R.every(x => x.gram === R[0].gram && x.aimOut != null && Math.abs(x.aimOut - R[0].aimOut) <= 3)) same++; } return Math.round(same / n * 100); }
module.exports = { fpsConsistency, run, playOne, SHOTS };
if (require.main === module) { if (process.argv.includes('--fps')) { console.log('fps-consistent (legacy):', fpsConsistency(true) + '%', ' (v20):', fpsConsistency(false) + '%'); process.exit(0); } const R = run(LEG); for (const k in R) console.log(k.padEnd(22), 'cell ' + String(R[k].cell).padStart(3) + '%  exec ' + String(R[k].pct).padStart(3) + '%', JSON.stringify(R[k].why));
  if (process.argv.includes('--json')) { require('fs').mkdirSync('shots/controls', { recursive: true }); require('fs').writeFileSync('shots/controls/exec_v26.json', JSON.stringify(R, null, 1)); }
  // v26 gates: every stroke in the mapping table must be executable start to finish (footwork keys + noisy drag + real sim):
  // Beginner: cell >= 80% (the Beginner late-cut bias deliberately turns borderline late cuts into the safer cut) and middled-in-the-right-direction >= 85%; Intermediate >= 65%; Advanced/Elite >= 40% (skill tiers, reported).
  const G = { beginner: 85, intermediate: 65, advanced: 40, elite: 40 }; let bad = 0;
  if (!LEG) { for (const k in R) { const [n, t] = k.split(':'); if (R[k].pct < G[t] || (t === 'beginner' && R[k].cell < 80)) { bad++; console.log('GATE FAIL', k, R[k].cell, R[k].pct); } }
    console.log(bad ? 'EXEC GATES FAIL ' + bad : 'EXEC GATES PASS (' + Object.keys(SHOTS).length + ' strokes x 4 tiers)'); process.exit(bad ? 1 : 0); } }
