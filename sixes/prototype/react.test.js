// React scheme: the flick is the shot (shotinput.js reactFlick). Each case is a thumb path in screen px over time; the test checks
// that the flick is seen (or not), the stroke it picks, the footwork it sets and when the swing is stamped.
// node react.test.js
const C = require('./config.js'), Sim = require('./sim.js'), SI = require('./shotinput.js'); C.batting.model = 1; // v32: the v28 React sim checks run on model 1 (batting.test.js checks model 2)
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };
const D2W = (dx, dy) => [dx, dy]; // camera behind the batter: screen right = off side (+x), screen up = toward the bowler (-y)
// a thumb that rests at (200, 500) for 300 ms, then moves dir (unit) at v px/s for ms, sampled every 8 ms (a 120 Hz touch screen)
function path(dirDeg, v, ms, restMs = 300) { const r = dirDeg * Math.PI / 180, ux = Math.sin(r), uy = -Math.cos(r), h = [];
  for (let t = 0; t <= restMs; t += 8) h.push([t, 200, 500]);
  for (let t = 8; t <= ms; t += 8) h.push([restMs + t, 200 + ux * v * t / 1000, 500 + uy * v * t / 1000]); return { start: [200, 500], hist: h }; }
// feed the samples one by one (as pointermove does) and return the first read
function read(d, tier = 'advanced') { const live = { start: d.start, hist: [] }; for (const p of d.hist) { live.hist.push(p); const r = SI.reactFlick(live, p[0], { C, Sim, dragToWorld: D2W, tier }); if (r) return r; } return null; }
const cases = [ // [screen direction deg: 0 = up, 90 = right, -90 = left, 180 = down], speed px/s, expected stroke, front foot?
  [0, 1800, 'straight', true], [35, 1800, 'cover', true], [-30, 1800, 'ondrive', true], [-60, 1800, 'flick', true],
  [90, 1800, 'cut', false], [125, 1800, 'latecut', false], [-90, 1800, 'pull', false], [-135, 1800, 'hook', false]];
for (const [dir, v, want, front] of cases) { const r = read(path(dir, v, 120));
  check(!!r && r.cell === want && (r.hips.hx > 0) === front, `flick ${dir} deg at ${v} px/s plays ${want} (${front ? 'front' : 'back'} foot): got ${r && r.cell} hx ${r && r.hips.hx}`); }
{ const r = read(path(0, 600, 120)); check(r && r.cell === 'fdef', `a gentle push up is a forward block: got ${r && r.cell}`); }
{ const r = read(path(180, 600, 120)); check(r && r.cell === 'bdef', `a gentle push down is a back-foot block: got ${r && r.cell}`); }
{ const r = read(path(0, 300, 300)); check(r === null, 'a slow slide is not a flick (no swing)'); }
{ const r = read(path(20, 3600, 100)); check(r && r.swing.loft > 0 && r.hips.hx > 0, `a very fast flick up the line is lofted: loft ${r && r.swing.loft}`); }
{ const r = read(path(-90, 2600, 120)); check(r && r.swing.speed > read(path(-90, 1200, 120)).swing.speed, 'a faster flick is a harder shot'); }
{ const r = read(path(-135, 1800, 120)); check(r && r.at >= 292 && r.at <= 310, `the swing is stamped when the flick began (300 ms): ${r && r.at}`); check(r && r.info.ms <= 40, `the shot is read within 40 ms of the flick: ${r && r.info.ms} ms`); }
{ const r = read(path(-135, 1800, 120)); check(r.hips.open > 0, `a hook closes the hips (open ${r.hips.open})`); const c = read(path(90, 1800, 120)); check(c.hips.open < 0, `a cut opens them (open ${c.hips.open})`); }
// the behind camera foreshortens and skews the ground (a screen pixel up the pitch is metres, across it centimetres): the shot still follows the screen angle
{ const skew = (dx, dy) => [dx * 0.8 + dy * 0.15, dy * 3.2], rd = (dir, v) => { const d = path(dir, v, 120), live = { start: d.start, hist: [] }; for (const p of d.hist) { live.hist.push(p); const r = SI.reactFlick(live, p[0], { C, Sim, dragToWorld: skew, tier: 'advanced' }); if (r) return r; } return null; };
  for (const [dir, want] of [[-135, 'hook'], [-90, 'pull'], [90, 'cut'], [40, 'cover'], [0, 'straight']]) { const r = rd(dir, 1800); check(r && r.cell === want, `skewed camera: a ${dir} deg flick is still a ${want} (${r && r.cell})`); } }
// a resting thumb sends no moves: the touch, then nothing for a second, then the flick's moves. It must read as fast as a dense path
{ const d = path(-135, 1800, 120, 1000); d.hist = d.hist.filter((p, i) => i === 0 || p[0] > 1000); const r = read(d);
  check(r && r.cell === 'hook' && r.info.ms <= 40 && r.at >= 980, `a flick after a still thumb is read at once (${r && r.cell}, read after ${r && r.info.ms} ms, stamped ${r && r.at})`);
  check(r && r.swing.speed > 0.6, `and at its real speed (${r && r.swing.speed})`); }
// draw to prepare, flick to react: segments of [ms, screen direction deg or null (still), px/s] from a touch at (200, 500), 8 ms samples
function gesture(segs) { const h = [[0, 200, 500]]; let t = 0, x = 200, y = 500;
  for (const [ms, dir, v] of segs) for (let k = 8; k <= ms; k += 8) { t += 8; if (dir != null) { const r = dir * Math.PI / 180; x += Math.sin(r) * v * 0.008; y -= Math.cos(r) * v * 0.008; } h.push([t, x, y]); }
  return { start: [200, 500], hist: h }; }
{ const r = read(gesture([[200, 0, 900]])); check(r === null, 'touch and draw at once (no pause) is a prepared line, not a flick'); }
{ const r = read(gesture([[100, null], [120, -135, 1800]])); check(r === null, 'a pause under 150 ms then a fast move is still drawing'); }
{ const r = read(gesture([[300, null], [120, -135, 1800]])); check(r && r.cell === 'hook' && !r.drawDeg, `touch, rest, flick down-left: a reactive hook (${r && r.cell})`); }
{ const r = read(gesture([[150, 0, 600], [300, null], [120, -135, 1800]])); check(r && r.cell === 'hook' && r.drawDeg === 0 && !r.along && r.swing.drawDeg === 0, `draw up (a drive), hold, flick down-left: the hook overrides the drawn drive (drawn ${r && r.drawDeg})`); }
{ const r = read(gesture([[150, 0, 600], [300, null], [120, 10, 1800]])); check(r && r.along, 'draw up, hold, flick up: along the line (the prepared drive, played now)'); }
{ const r = read(gesture([[150, 40, 600], [300, null], [120, 90, 1800]])); check(r && !r.along && r.cell === 'cut', `draw to cover, hold, flick right: a cut (${r && r.cell})`); }
// every stroke the flick picks is one the sim's shot table plays with that footwork
for (let dir = -170; dir <= 180; dir += 10) for (const v of [900, 1500, 2400]) { const r = read(path(dir, v, 120)); if (!r) { check(false, `flick ${dir} deg ${v} px/s is seen`); continue; }
  const g = Sim.grammar(C, r.hips.hx, r.hips.open, r.swing.ax, r.swing.ay, r.swing.speed, r.swing.loft, 0) || SI.shotCell(C, r.hips.hx, r.hips.open, r.swing.ax, r.swing.ay, r.swing.speed, Sim, r.swing.loft, 0); if (g !== r.cell) check(false, `flick ${dir} deg ${v}: the sim's table gives ${g}, the scheme said ${r.cell}`); }
// sim v28: a React swing carries its footwork, swings in C.react.swingDur, and a stance held against it is a late switch (a cost at contact)
{ const kit = Sim.batKit(C); check(Math.abs(Sim.swingTime(C, { react: true, speed: 0.3 }, kit) - C.react.swingDur * kit.pickup) < 1e-9, `a React swing takes ${C.react.swingDur} s whatever its power`);
  check(Sim.swingTime(C, { speed: 0.6 }, kit) === Sim.swingDur(C, 0.6, kit), 'a drag swing keeps its time by power'); }
const swingOn = (pre, ev) => { const S = Sim.create(C, 4242, 'express'); if (pre) Sim.input(S, { type: 'hips', ...pre }); while (S.tick < S.releaseTick + 40) Sim.step(S); Sim.input(S, ev); return S; };
const hook = { type: 'swing', ax: -0.707, ay: 0.707, speed: 0.8, loft: 0, scheme: 'react', hx: -0.7, hz: 0, open: 1 };
{ const S = swingOn({ hx: 0, hz: 0, open: 0 }, hook); check(S.bat.hx === -0.7 && S.bat.open === 1 && S.bat.swing.react && S.bat.swing.switchK === 0, `balanced stance, hook: the swing sets the footwork, no switch (hx ${S.bat.hx}, switch ${S.bat.swing.switchK})`); check(S.bat.swing.gram === 'hook', `it is a hook (${S.bat.swing.gram})`); }
{ const S = swingOn({ hx: 0.9, hz: 0, open: 0 }, hook); check(S.bat.swing.switchK >= 0.8, `forward press held, hook: a late switch (${S.bat.swing.switchK})`); }
{ const S = swingOn({ hx: 0.9, hz: 0, open: -1 }, hook); check(S.bat.swing.switchK === 1, `forward press with open hips, hook: the full switch (${S.bat.swing.switchK})`); }
{ const S = swingOn({ hx: 0.2, hz: 0, open: 0 }, hook); check(S.bat.swing.switchK === 0, `a slight lean is not a committed stance (${S.bat.swing.switchK})`); }
{ const S = swingOn({ hx: 0.9, hz: 0, open: 0 }, { ...hook, scheme: undefined, hx: undefined, open: undefined, hz: undefined }); check(!S.bat.swing.react && S.bat.hx === 0.9, 'a drag swing keeps the held stance (no React rule)'); }
// the cost is real and deterministic: the same ball and swing give the same result; a switched swing scatters at contact
{ const run = pre => { const S = Sim.create(C, 77, 'express'), P = Sim.predict(C, 77, 'express', 'back', -0.7, { ax: hook.ax, ay: hook.ay, gram: 'hook' }); if (pre) Sim.input(S, { type: 'hips', ...pre });
    const t = Math.round(P.cross.tick - Sim.swingTime(C, { react: true }, Sim.batKit(C)) * C.hz); while (S.phase !== 'done' && S.tick < 30 * C.hz) { if (S.tick === t) Sim.input(S, hook); Sim.step(S); } return S; };
  const a = run({ hx: 0, hz: 0, open: 0 }), b = run({ hx: 0, hz: 0, open: 0 }), c = run({ hx: 0.9, hz: 0, open: -1 }); check(JSON.stringify(a.result) === JSON.stringify(b.result), 'the same React swing replays the same');
  check(!a.debug.switchK && c.debug.switchK === 1 && c.debug.scatter > 0, `the switched swing scatters at contact (${c.debug.scatter})`); }
// a flick read late is timed from its start: a swing back-dated by 10 ticks meets the ball as one sent 10 ticks earlier; the back-date is capped
{ const at = (t, back) => { const S = Sim.create(C, 77, 'express'); Sim.input(S, { type: 'hips', hx: 0, hz: 0, open: 0 }); while (S.phase !== 'done' && S.tick < 30 * C.hz) { if (S.tick === t) Sim.input(S, { ...hook, back }); Sim.step(S); } return S; };
  const P = Sim.predict(C, 77, 'express', 'back', -0.7, { ax: hook.ax, ay: hook.ay, gram: 'hook' }), t0 = Math.round(P.cross.tick - Sim.swingTime(C, { react: true }, Sim.batKit(C)) * C.hz);
  const a = at(t0, 0), b = at(t0 + 10, 10); check(a.debug.timingErrMs === b.debug.timingErrMs && b.bat.swing.back === 10, `back-dated by 10 ticks: the same timing (${a.debug.timingErrMs} vs ${b.debug.timingErrMs} ms)`);
  const c = at(t0, 500); check(c.bat.swing.back === Math.round(C.react.maxBackMs / 1000 * C.hz), `the back-date is capped at ${C.react.maxBackMs} ms (${c.bat.swing.back} ticks)`); }
// a slow touch screen (or a busy phone) sends the moves of one flick 33-50 ms apart: still a flick, not a pause
{ const d = path(0, 750, 200, 600); d.hist = d.hist.filter((p, i) => i === 0 || p[0] <= 600 || (p[0] - 600) % 48 === 0); const r = read(d); check(r && r.cell === 'straight', `moves 48 ms apart are one flick (${r && r.cell})`); }
// the sim: overriding a drawn line by a big change of aim is part of the late switch; a small change is free
{ const S1 = swingOn({ hx: 0, hz: 0, open: 0 }, { ...hook, drawDeg: 0 }), S2 = swingOn({ hx: 0, hz: 0, open: 0 }, { ...hook, drawDeg: -110 });
  check(S1.bat.swing.switchK >= 0.4, `a hook over a drawn straight drive is a switch (${S1.bat.swing.switchK})`); check(S2.bat.swing.switchK === 0, `a hook over a drawn pull is not (${S2.bat.swing.switchK})`); }
console.log(fails ? `FAILED: ${fails}` : 'REACT ALL PASS'); process.exit(fails ? 1 : 0);
