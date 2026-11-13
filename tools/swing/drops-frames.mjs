// Scout Swing drops, frames (swing-drops, 2026-11-13): node --experimental-websocket tools/swing/drops-frames.mjs <out dir>
// Five drops that used to leave Scout somewhere wrong (a cliff edge, the water's edge, a trunk, a steep bank, the sea), each before (the old
// rule: sim.js backOff for water, or the ball played where it stopped) and after (rules.js dropAt, with the drop marks), from Scout's address
// view and from the side. Then one real shot into the water on the Range, to show the penalty message and the marks in play.
// Takes ~/.mms-heavy.lock (one headless Chrome at a time, REGRESSION.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serve, launch } from '../mechanics/cdp.mjs';
import { heavyLock } from '../regress/lock.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = process.argv[2] || path.join(ROOT, 'shots/drops');
const require = createRequire(import.meta.url), HO = require(path.join(ROOT, 'golf-v3/holes.js')), RU = require(path.join(ROOT, 'golf-v3/rules.js'));
fs.mkdirSync(OUT, { recursive: true });
// the old water drop (sim.js backOff, copied: it is not exported)
function oldDrop(H, p, from) { let x = p[0], y = p[1]; const dx = from[0] - x, dy = from[1] - y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  const rel = !!(H.spec && H.spec.relief), bad = (x, y) => !H.inBounds(x, y) || H.surf(x, y) === 'water' || H.surf(x, y) === 'ob' || (rel && (q => q[0] * q[0] + q[1] * q[1])(H.grad(x, y)) > .2025);
  for (let i = 0; i < 400 && bad(x, y); i++) { x += dx / d; y += dy / d; }
  const q = [x + dx / d * 2, y + dy / d * 2]; return !bad(q[0], q[1]) ? q : !bad(x, y) ? [x, y] : [from[0], from[1]]; }
// the five scenes (tools/swing/drops-survey.mjs found them): [name, hole, the point where the ball went in or stopped, water or unplayable]
const SCENES = [['1-cliff-edge', 'my8', [-17, 107], 'water'], ['2-water', 'lakeside', [9, 89], 'water'], ['3-bush', 'lakeside', [43, 35], 'unplayable'],
  ['4-steep-bank', 'my2', [-3, 175], 'unplayable'], ['5-sea', 'sm8v2', [-35, 411], 'water']];
const release = await heavyLock('swing-drops frames');
const srv = await serve(ROOT), sleep = ms => new Promise(r => setTimeout(r, ms)), { page, close } = await launch(), log = [];
try {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const url = srv.url + '/golf-v3/?fast&noloader&day=2026-12-03'; await page.goto(url); await page.eval(`localStorage.setItem('ss.tut','1');localStorage.setItem('g3.guided','1')`); await page.goto(url + '&x');
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1" && V3.scout && V3.scout.root)', 10000).catch(() => false)); i++) await sleep(500);
  const settle = async () => { for (let k = 0, last = ''; k < 30; k++) { const p = await page.eval('V3.cam.position.toArray().map(v => v.toFixed(2)).join()'); if (p === last) break; last = p; await sleep(250); } await sleep(400); };
  const side = b => page.eval(`(() => { const h = V3.api.H(), b = ${JSON.stringify(b)}, c = h.cup, dx = c[0] - b[0], dy = c[1] - b[1], l = Math.hypot(dx, dy) || 1, px = -dy / l, py = dx / l, ex = b[0] + px * 13 - dx / l * 6, ey = b[1] + py * 13 - dy / l * 6, zb = h.h(b[0], b[1]);
    V3.api.free(ex, ey, zb + 6 - h.h(ex, ey), b[0], b[1], .6); })()`);
  for (const [name, id, E, kind] of SCENES) { const H = HO.hole(id), before = kind === 'water' ? oldDrop(H, E, H.tee) : E, D = RU.dropAt(H, E, H.tee);
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam') && document.getElementById('fam').classList.add('hide')`, 30000); await sleep(1500);
    await page.eval(`document.getElementById('skip') && document.getElementById('skip').click()`); await sleep(1200);
    for (const [when, at, marks] of [['before', before, null], ['after', D.at, { drop: { at: D.at, from: E, kind: D.kind } }]]) {
      await page.eval(`V3.api.dropMarks(null); V3.api.teleport(${at[0]}, ${at[1]}); V3.api.dropMarks(${JSON.stringify(marks)})`); await settle();
      await page.shot(path.join(OUT, `${name}-${when}.png`)); await side(at); await sleep(900); await page.shot(path.join(OUT, `${name}-${when}-side.png`)); }
    const g = H.grad(before[0], before[1]); log.push({ name, hole: id, kind, E, before: before.map(v => +v.toFixed(1)), beforeSlope: Math.round(Math.hypot(...g) * 100) + '%', after: D.at, how: D.kind });
    process.stderr.write('.'); }
  // a real shot into the lake on lakeside (the Range plays the new rule), at normal speed so the message and the camera turn are seen:
  // aim and power picked by the rules in the page, then played
  const slow = srv.url + '/golf-v3/?noloader&day=2026-12-03'; await page.goto(slow);
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1" && V3.scout && V3.scout.root)', 10000).catch(() => false)); i++) await sleep(500);
  await page.eval(`V3.api.startRound('practice', null, ['lakeside']); document.getElementById('fam') && document.getElementById('fam').classList.add('hide')`, 30000); await sleep(1500); await page.eval(`document.getElementById('skip') && document.getElementById('skip').click()`); await sleep(1500);
  const shot = await page.eval(`(() => { const h = V3.api.H(); for (const club of ['7i', '6i', '8i', '5i']) { V3.api.setClub(club, true); for (let off = -14; off <= 14; off += 2) for (let p = .5; p <= 1.001; p += .05) {
      const a = (((V3.aim + off) % 360) + 360) % 360, I = { hole: 1, type: 'stroke', a: Math.round(a * 100), p: Math.round(p * 1000), sx: 0, sy: 0, club, ms: 900, c: GolfSwing.kindFor(club), path: 0, wob: 0, set: V3.set };
      if (V3.tgt) { I.tx = Math.round(V3.tgt[0] * 10); I.ty = Math.round(V3.tgt[1] * 10); } const n = GolfRules.stroke(V3.R, h.id, V3.st, I); if (n.pen === 'water' && n.drop) return { club, off, p, at: n.drop.at, from: n.drop.from }; } } return null; })()`);
  if (shot) { await page.eval(`void V3.api.play(${shot.off}, ${shot.p}, { club: ${JSON.stringify(shot.club)} })`);
    let k = 0, got = false; for (; k < 200; k++) { await sleep(100); const t = await page.eval(`(document.getElementById('fb')||{}).textContent||''`); if (/Penalty/.test(t)) { got = true; break; } }
    await sleep(250); await page.shot(path.join(OUT, '6-play-1-penalty-message.png')); await sleep(1000); await page.shot(path.join(OUT, '6-play-2-turn-to-the-drop.png'));
    for (let i = 0; i < 60 && (await page.eval('V3.busy')); i++) await sleep(150); await settle(); await page.shot(path.join(OUT, '6-play-3-next-shot.png'));
    log.push({ name: '6-play', hole: 'lakeside', shot, message: got ? await page.eval(`document.getElementById('fb').textContent`) : 'no message seen' }); }
  else log.push({ name: '6-play', error: 'no shot into the water found' });
  log.push({ pageErrors: page.errors.slice(0, 5) });
} finally { await close(); srv.close(); release(); }
fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify(log, null, 1)); console.log(JSON.stringify(log, null, 1));
