// Smash camera frames: for one camera and screen, the game's canvas at the first moments of each case (a serve's toss, a rally, a lob
// at its top, a short ball near the net, net play, the change of ends), in a strip, labelled. The bot's match (?demo). For the camera
// pass's before and after (camera.mjs has the numbers).
// node tools/mechanics/smash/camshots.mjs --out strip.png [--cam 0..4] [--phone] [--surface clay] [--ref <git ref>] [--seconds 120] [--w 360]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const surface = opt('surface', null), out = opt('out', 'smash_cam.png'), camI = +opt('cam', 0), phone = argv.includes('--phone'), ref = opt('ref', null), secs = +opt('seconds', 120), w = +opt('w', phone ? 200 : 360);
const over = ref ? Object.fromEntries(['smash/game.js', 'smash/render3d.js', 'smash/camera.js'].map(f => ['/' + f, execFileSync('git', ['show', `${ref}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })])) : {};
const CASES = ['serve', 'rally', 'lob', 'short ball', 'net play', 'change of ends'];

const PAGE = `(O => new Promise(done => { const G = window.__smash, R3 = window.SmashR3, orig = R3.render, got = {}, t0 = performance.now();
  const H = Math.round(O.w * innerHeight / innerWidth), c = document.createElement('canvas'); c.width = O.w; c.height = H; const g = c.getContext('2d'); g.font = 'bold 13px sans-serif';
  let lastZ = 0, rallyT = 0;
  R3.render = st => { orig(st); const S = st.S; if (!S) return; const B = S.ball, play = S.phase === 'play';
    const k = G.endsAnim && performance.now() - G.endsAnim.t0 > 1100 ? 'change of ends' : S.phase === 'toss' ? 'serve' : !play || !B ? null
      : B.z > 4 && B.vz < 0 && lastZ >= B.z ? 'lob' : Math.abs(B.y) < 4 && B.z < 1.2 && !S.serving ? 'short ball' : (Math.abs(S.pl.H.y) < 4 || Math.abs(S.pl.O.y) < 4) && !S.serving ? 'net play' : !S.serving && (rallyT += 1) > 90 ? 'rally' : null;
    if (B) lastZ = B.z;
    if (k && !got[k]) { const cvs = [...document.querySelectorAll('canvas')].filter(x => x.width > 50); for (const cv of cvs) g.drawImage(cv, 0, 0, O.w, H);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, O.w, 20); g.fillStyle = '#fff'; g.fillText(k, 5, 15); got[k] = c.toDataURL('image/jpeg', 0.85); }
    if (O.cases.every(x => got[x]) || performance.now() - t0 > O.ms) { R3.render = orig; done(got); } };
}))`;

const srv = await serve(ROOT, over), ch = await launch(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smash-cam-'));
try {
  await ch.page.size(phone ? 390 : 1280, phone ? 844 : 720);
  await ch.page.goto(srv.url + '/smash/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.SmashR3 && window.SmashR3.ready && window.__smash && window.__smash.S)')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval(`(() => { __smash.cam = ${camI}; __smash.api.startMatch(${surface ? `{ mode: 'match', opp: __smash.sel.opp, surface: '${surface}', format: __smash.sel.format }` : ''}); })()`);
  const got = await ch.page.eval(`${PAGE}(${JSON.stringify({ w, cases: CASES, ms: secs * 1000 })})`, secs * 1000 + 60000);
  const have = CASES.filter(k => got[k]); have.forEach((k, i) => fs.writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.jpg'), Buffer.from(got[k].split(',')[1], 'base64')));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(dir, '%03d.jpg'), '-vf', `tile=${have.length}x1`, '-frames:v', '1', out]);
  console.log('wrote', out, have.join(', '), 'missing:', CASES.filter(k => !got[k]).join(', ') || 'none', ch.page.errors.slice(0, 3));
} finally { ch.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 50); }
