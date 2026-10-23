// Sixes filmstrip: a contact sheet of frames from the game's own page (a throwaway headless Chrome), for checking an animation by eye.
// node tools/mechanics/sixes/filmstrip.mjs --out sheet.png [--scenario run2|goNo|noRun|greedy|none] [--from hit|release|done] [--offset 0.1]
//   [--every 0.12] [--n 12] [--cam "eye x,y,z;target x,y,z;fov"] [--skip 0] (--skip: balls to let pass first) [--bundle <git ref>]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const O = { out: opt('out', 'sheet.png'), sc: opt('scenario', 'run2'), from: opt('from', 'hit'), offset: +opt('offset', 0.1), every: +opt('every', 0.12), n: +opt('n', 12), skip: +opt('skip', 0), cam: opt('cam', null) };
const cam = O.cam ? (([e, t, f]) => { const eye = e.split(",").map(Number); return { id: "bench", label: "bench", eye, tgt: t.split(",").map(Number), fov: +f, hitEye: eye, hitFov: +f }; })(O.cam.split(";")) : null; // every preset field (the camera code reads hitEye and hitFov)
const bundleRef = opt('bundle', null);
const over = bundleRef ? { '/sixes/prototype/app3d.bundle.js': execFileSync('git', ['show', `${bundleRef}:sixes/prototype/app3d.bundle.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) } : {};

const PAGE = `((O, cam) => new Promise(done => {
  if (cam) window.__CAM_OVERRIDE = cam;
  const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const W = 320, H = 180, cols = 4, rows = Math.ceil(O.n / cols), sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = H * rows; const g = sheet.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, sheet.width, sheet.height); g.font = '14px monospace';
  let S0 = null, balls = -1, t0 = null, k = 0, tHit = null, lastGo = 0;
  const go = c => window.__sixesSend && window.__sixesSend({ type: 'run', call: c });
  const tick = now => { try { return tick0(now); } catch (e) { done('ERROR ' + e.message); } };
  const tick0 = now => { const G = window.__G, S = G && G.S; if (S !== S0) { S0 = S; balls++; t0 = null; tHit = null; }
    if (S && S.hit && S.phase !== 'done' && balls >= O.skip) { if (tHit == null) tHit = now; const e = (now - tHit) / 1000;
      if (O.sc === 'run2' && e > 0.1 && now - lastGo > 300) { go('go'); lastGo = now; }
      if (O.sc === 'goNo') { if (e > 0.1 && e < 0.2) go('go'); if (e > 0.75 && e < 0.85) go('no'); }
      if (O.sc === 'noRun' && e > 0.05 && e < 0.15) go('no');
      if (O.sc === 'greedy' && e > 0.1 && now - lastGo > 150) { go('go'); lastGo = now; } }
    const ok = S && balls >= O.skip && (O.from === 'hit' ? !!S.hit : O.from === 'done' ? S.phase === 'done' : S.tick >= S.releaseTick);
    if (ok && t0 == null) t0 = now;
    if (t0 != null && (now - t0) / 1000 >= O.offset + k * O.every && k < O.n) { const x = (k % cols) * W, y = Math.floor(k / cols) * H; g.drawImage(cv, x, y, W, H);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, 70, 18); g.fillStyle = '#fff'; g.fillText('+' + ((now - t0) / 1000).toFixed(2) + 's', x + 4, y + 14); k++; }
    if (k >= O.n) return done(sheet.toDataURL('image/png'));
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); }))`;

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__G && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  const url = await ch.page.eval(`${PAGE}(${JSON.stringify(O)}, ${JSON.stringify(cam)})`, 120000);
  if (!url.startsWith('data:')) throw new Error(url);
  fs.writeFileSync(O.out, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', O.out, ch.page.errors.slice(0, 3));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
