// Smash filmstrip: a contact sheet of frames from the game's own page (a throwaway headless Chrome), for checking an animation by eye.
// The match plays itself (?demo: the bot plays Scout). Frames are drawn from the WebGL canvas right after the renderer's own render.
// node tools/mechanics/smash/filmstrip.mjs --out sheet.png [--from dead|play] [--skip 0] [--offset 0] [--every 0.25] [--n 12] [--cw 480] [--cols 4]
//   [--close H|O] --from dead: the point's end (the walk back); play: the first shot of the rally. --skip: points to let pass first;
//   --close: a camera 5 m from that player, following him (the renderer's debug hook R.camHook); --ballcrop 120: a square of that
//   many screen pixels around the ball instead of the whole frame (how the ball reads); --xray: only frames with the x-ray on;
//   --front: the close camera on the net side of the player (his face); --high: the close camera above and behind him, looking down at his
//   feet (court marks); --surface clay|grass|hard: the match's court; --phone: a 390 x 844 screen; --ref <git ref>: render3d.js and venue3d.js from that commit
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const O = { out: opt('out', 'sheet.png'), from: opt('from', 'dead'), skip: +opt('skip', 0), offset: +opt('offset', 0), every: +opt('every', 0.25), n: +opt('n', 12), cw: +opt('cw', 480), cols: +opt('cols', 4), close: opt('close', null), crop: +opt('ballcrop', 0), xray: argv.includes('--xray'), front: argv.includes('--front'), high: argv.includes('--high'), surface: opt('surface', null), phone: argv.includes('--phone') };

const PAGE = `(O => new Promise(done => {
  const R3 = window.SmashR3, gl = document.getElementById('gl'), ui = document.getElementById('cv'); // the 3D canvas and the 2D overlay (score, calls) on top
  const W = O.cw, H = Math.round(O.cw * 9 / 16), rows = Math.ceil(O.n / O.cols), sheet = document.createElement('canvas'); sheet.width = W * O.cols; sheet.height = H * rows;
  const g = sheet.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, sheet.width, sheet.height); g.font = '14px monospace';
  let seen = -1, lastPh = null, t0 = null, k = 0, label = '';
  if (O.crop && !O.close) R3.camHook = cam => { window.__smCam = cam; };
  if (O.close) R3.camHook = (cam, P) => { window.__smCam = cam; const h = P[O.close].holder.position; if (O.high) cam.position.set(h.x + 1.0, 2.6, h.z + (h.z < 0 ? -2.0 : 2.0)); else cam.position.set(h.x + 3.2, 2.2, h.z + (h.z < 0 ? -4 : 4) * (O.front ? -1 : 1)); cam.lookAt(h.x, O.high ? 0.1 : 0.8, h.z); cam.fov = 40; cam.updateProjectionMatrix(); };
  const orig = R3.render;
  R3.render = st => { orig(st); try {
    const S = st.S, ph = S && S.phase, now = performance.now();
    if (ph !== lastPh && ph === O.from) seen++; lastPh = ph;
    if (t0 == null && ph === O.from && seen === O.skip) { t0 = now; label = S.result ? S.result.how : ''; }
    if (O.xray && !R3.xrayOn) return; // --xray: only frames where the renderer shows the ball's x-ray
    if (t0 != null && (now - t0) / 1000 >= O.offset + k * O.every && k < O.n) {
      const x = (k % O.cols) * W, y = Math.floor(k / O.cols) * H;
      if (O.crop && S.ball && window.__smCam) { const v = new window.__smCam.position.constructor(S.ball.x, S.ball.z, -S.ball.y).project(window.__smCam), sx = (v.x + 1) / 2 * gl.width, sy = (1 - v.y) / 2 * gl.height, c = O.crop * (gl.width / innerWidth);
        g.drawImage(gl, sx - c / 2, sy - c / 2, c, c, x + (W - H) / 2, y, H, H); } else { g.drawImage(gl, x, y, W, H); g.drawImage(ui, x, y, W, H); }
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, 200, 18); g.fillStyle = '#fff'; g.fillText('+' + ((now - t0) / 1000).toFixed(2) + 's ' + ph + ' ' + label, x + 4, y + 14); k++;
      if (k >= O.n) { R3.render = orig; done(sheet.toDataURL('image/png')); } }
  } catch (e) { R3.render = orig; done('ERROR ' + e.message); } }; }))`;

const ref = opt('ref', null), show = f => execFileSync('git', ['show', `${ref}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); // --ref: the renderer and the venue from that commit (a before)
const srv = await serve(ROOT, ref ? { '/smash/render3d.js': show('smash/render3d.js'), '/smash/venue3d.js': show('smash/venue3d.js') } : {}), ch = await launch();
try {
  if (O.phone) await ch.page.size(390, 844); else await ch.page.size(1280, 720); // --phone: a phone's portrait screen
  await ch.page.goto(srv.url + '/smash/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.SmashR3 && window.SmashR3.ready && window.__smash && window.__smash.S)')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval(`(s => { const G = __smash; G.api.startMatch(s ? { mode: 'match', opp: G.sel.opp, surface: s, format: G.sel.format } : undefined); })(${JSON.stringify(O.surface)})`);
  const url = await ch.page.eval(`${PAGE}(${JSON.stringify(O)})`, 300000);
  if (!url.startsWith('data:')) throw new Error(url);
  fs.writeFileSync(O.out, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', O.out, ch.page.errors.slice(0, 3));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
