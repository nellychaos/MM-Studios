// Scout Swing lies, frames (swing-lie, 2026-11-16): node tools/swing/lie-frames.mjs <out dir> [--root <checkout>] [--tag after] [--only phone|desktop] [--close]
// Five lies (fairway clean, rough sitting down, a fried egg in sand, the ball above the feet, a divot) plus a putt and an approach, each from
// Scout's address view (the game's own camera) and from close by, on a phone (375 x 812, the phone tier) and a desktop (1280 x 800).
// The spots are found with this checkout's sim (lie version 2); --root serves another checkout (main, for the "before" frames) at the same
// spots. Takes ~/.mms-heavy.lock (one headless Chrome at a time, REGRESSION.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serve, launch } from '../mechanics/cdp.mjs';
import { heavyLock } from '../regress/lock.mjs';
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : path.join(HERE, 'shots/lies')), ROOT = path.resolve(opt('root', HERE)), TAG = opt('tag', 'after'), ONLY = opt('only', null), CLOSE = !argv.includes('--no-close');
const require = createRequire(import.meta.url), HO = require(path.join(HERE, 'golf-v3/holes.js')), SIM = require(path.join(HERE, 'golf-v3/sim.js')), RU = require(path.join(HERE, 'golf-v3/rules.js'));
fs.mkdirSync(OUT, { recursive: true });
// a spot on hole id: surface s, lie kind k (version 2), the land round it the same surface; slope: [min side, max |up|] along the line to the cup
function find(id, s, k, o = {}) { const H = HO.hole(id), [X0, X1, Y0, Y1] = H.bounds;
  for (let y = Y0 + 8; y < Y1 - 8; y += .37) for (let x = X0 + 8; x < X1 - 8; x += .41) { if (H.surf(x, y) !== s || (SIM.lieKind(s, [x, y], 2) || '') !== k) continue;
    if (![[2, 0], [-2, 0], [0, 2], [0, -2], [1.4, 1.4], [-1.4, -1.4]].every(([a, b]) => H.surf(x + a, y + b) === s)) continue;
    const d = Math.hypot(H.cup[0] - x, H.cup[1] - y); if (o.dmin && d < o.dmin) continue; if (o.dmax && d > o.dmax) continue; if (d > Math.hypot(H.cup[0] - H.tee[0], H.cup[1] - H.tee[1]) - 15) continue;   // between the tee and the green
    const aim = Math.atan2(H.cup[0] - x, H.cup[1] - y) * 180 / Math.PI, sl = RU.slopeAt(H, [x, y], aim, 2);
    if (o.side != null && sl.side < o.side) continue; if (o.flat && (Math.abs(sl.side) > .035 || Math.abs(sl.up) > .035)) continue;
    if (H.trees.some(t => Math.hypot(t[0] - x, t[1] - y) < 6)) continue;
    return { id, at: [+x.toFixed(2), +y.toFixed(2)], surf: s, kind: k, slope: { up: +sl.up.toFixed(3), side: +sl.side.toFixed(3) }, words: RU.lieInfo(H, [x, y], aim, { mode: 'practice' }) }; }
  return null; }
const SCENES = [['1-fairway-clean', 'lw1v2', 'fairway', '', { flat: true, dmin: 110, dmax: 150 }], ['2-rough-sitting-down', 'lw1v2', 'rough', '', { flat: true, dmin: 70, dmax: 130 }], ['3-fried-egg', 'hp4v2', 'bunker', 'egg', { flat: true }],
  ['4-above-the-feet', 'my7v2', 'fairway', '', { side: .045, dmax: 160 }], ['5-divot', 'lw1v2', 'fairway', 'divot', { dmin: 90, dmax: 150 }], ['6-putt', 'lw1v2', 'green', '', { dmin: 5, dmax: 9 }], ['7-approach', 'hp2v2', 'fairway', '', { dmax: 70, dmin: 40 }]];
// --set ball (Nelson 2026-11-19, the blades removed): the ground at the ball on the tee, the fairway, the rough and the sand
const BALL = [['1-tee', 'lw1v2', 'tee', '', {}], ['2-fairway', 'lw1v2', 'fairway', '', { flat: true, dmin: 110, dmax: 150 }], ['3-rough', 'lw1v2', 'rough', '', { flat: true, dmin: 70, dmax: 130 }], ['4-sand', 'lw1v2', 'bunker', '', { flat: true }]];
const teeSpot = id => { const H = HO.hole(id); return { id, at: H.tee.slice(), surf: 'tee', kind: '', slope: null, words: null }; };
const spots = (opt('set', '') === 'ball' ? BALL : SCENES).map(([name, id, s, k, o]) => { if (s === 'tee') return Object.assign({ name }, teeSpot(id)); let f = find(id, s, k, o); if (!f) for (const h of HO.poolFor('2026-11-30').ids) if ((f = find(h, s, k, o))) break; return Object.assign({ name }, f || { error: 'no spot' }); });
const release = await heavyLock('swing-lie frames');
const srv = await serve(ROOT), sleep = ms => new Promise(r => setTimeout(r, ms)), log = [];
try {
  for (const dev of ['phone', 'desktop']) { if (ONLY && ONLY !== dev) continue; const { page, close } = await launch();
    try {
      if (dev === 'phone') { await page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }); await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
      else await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      const url = srv.url + `/golf-v3/?fast&noloader&q=${dev === 'phone' ? 'phone' : 'desktop'}&day=2026-12-03`; await page.goto(url); await page.eval(`localStorage.setItem('ss.tut','1');localStorage.setItem('g3.guided','1')`); await page.goto(url + '&x');
      for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1" && V3.scout && V3.scout.root)', 10000).catch(() => false)); i++) await sleep(500);
      const settle = async () => { for (let k = 0, last = ''; k < 30; k++) { const p = await page.eval('V3.cam.position.toArray().map(v => v.toFixed(2)).join()'); if (p === last) break; last = p; await sleep(250); } await sleep(500); };
      let cur = null;
      for (const S of spots) { if (S.error) continue;
        if (cur !== S.id) { await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(S.id)}]); document.getElementById('fam') && document.getElementById('fam').classList.add('hide')`, 30000); await sleep(1500);
          await page.eval(`document.getElementById('skip') && document.getElementById('skip').click()`); await sleep(1200); cur = S.id; }
        await page.eval(`V3.api.teleport(${S.at[0]}, ${S.at[1]})`); await settle();
        await page.shot(path.join(OUT, `${S.name}-${dev}-${TAG}.png`));
        if (CLOSE) { await page.eval(`(() => { const h = V3.api.H(), b = ${JSON.stringify(S.at)}, c = h.cup, dx = c[0] - b[0], dy = c[1] - b[1], l = Math.hypot(dx, dy) || 1;
            if (V3.ring) V3.ring.visible = false; V3.api.free(b[0] + dx / l * .5 + dy / l * .12, b[1] + dy / l * .5 - dx / l * .12, .22, b[0], b[1], .0); })()`); await sleep(900);
          await page.shot(path.join(OUT, `${S.name}-${dev}-${TAG}-close.png`)); }
        const hud = await page.eval(`[document.getElementById('lieName') && document.getElementById('lieName').textContent, document.getElementById('lieTip') && document.getElementById('lieTip').textContent, document.getElementById('lieFx') ? document.getElementById('lieFx').textContent : '']`).catch(() => null);
        log.push({ dev, name: S.name, hud }); process.stderr.write('.'); }
      log.push({ dev, pageErrors: page.errors.slice(0, 5) });
    } finally { await close(); } }
} finally { srv.close(); release(); }
fs.writeFileSync(path.join(OUT, `frames-${TAG}.json`), JSON.stringify({ spots, log }, null, 1)); console.log(JSON.stringify({ spots, log }, null, 1));
