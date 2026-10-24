// React scheme: the flick is the shot (shotinput.js reactFlick). Each case is a thumb path in screen px over time; the test checks
// that the flick is seen (or not), the stroke it picks, the footwork it sets and when the swing is stamped.
// node react.test.js
const C = require('./config.js'), Sim = require('./sim.js'), SI = require('./shotinput.js');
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
{ const r = read(path(0, 800, 120)); check(r && r.cell === 'fdef', `a gentle push up is a forward block: got ${r && r.cell}`); }
{ const r = read(path(180, 800, 120)); check(r && r.cell === 'bdef', `a gentle push down is a back-foot block: got ${r && r.cell}`); }
{ const r = read(path(0, 400, 300)); check(r === null, 'a slow slide is not a flick (no swing)'); }
{ const r = read(path(20, 3600, 100)); check(r && r.swing.loft > 0 && r.hips.hx > 0, `a very fast flick up the line is lofted: loft ${r && r.swing.loft}`); }
{ const r = read(path(-90, 2600, 120)); check(r && r.swing.speed > read(path(-90, 1200, 120)).swing.speed, 'a faster flick is a harder shot'); }
{ const r = read(path(-135, 1800, 120)); check(r && r.at >= 292 && r.at <= 310, `the swing is stamped when the flick began (300 ms): ${r && r.at}`); check(r && r.info.ms <= 40, `the shot is read within 40 ms of the flick: ${r && r.info.ms} ms`); }
{ const r = read(path(-135, 1800, 120)); check(r.hips.open > 0, `a hook closes the hips (open ${r.hips.open})`); const c = read(path(90, 1800, 120)); check(c.hips.open < 0, `a cut opens them (open ${c.hips.open})`); }
// every stroke the flick picks is one the sim's shot table plays with that footwork
for (let dir = -170; dir <= 180; dir += 10) for (const v of [900, 1500, 2400]) { const r = read(path(dir, v, 120)); if (!r) { check(false, `flick ${dir} deg ${v} px/s is seen`); continue; }
  const g = Sim.grammar(C, r.hips.hx, r.hips.open, r.swing.ax, r.swing.ay, r.swing.speed, r.swing.loft, 0) || SI.shotCell(C, r.hips.hx, r.hips.open, r.swing.ax, r.swing.ay, r.swing.speed, Sim, r.swing.loft, 0); if (g !== r.cell) check(false, `flick ${dir} deg ${v}: the sim's table gives ${g}, the scheme said ${r.cell}`); }
console.log(fails ? `FAILED: ${fails}` : 'REACT ALL PASS'); process.exit(fails ? 1 : 0);
