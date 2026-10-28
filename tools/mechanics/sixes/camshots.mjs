// Sixes camera frames: per ball, the game's canvas at the run-up's start, at the contact and 0.3, 0.6 and 1.2 s after it, labelled with
// where the ball went (the angle from straight, + = off side), in a contact sheet (one row per ball). For the camera pass's before and
// after. The demo innings with the bot playing round the wicket (camera.mjs --shots).
// node tools/mechanics/sixes/camshots.mjs --out sheet.png [--balls 8] [--phone] [--cam behind] [--ref <git ref>] [--reduce] [--w 360]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const out = opt('out', 'camshots.png'), nBalls = +opt('balls', 8), phone = argv.includes('--phone'), ref = opt('ref', null), camId = opt('cam', null), w = +opt('w', phone ? 200 : 360);
const show = f => execFileSync('git', ['show', `${ref}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
let mainJs = ref ? show('sixes/prototype/main.js') : fs.readFileSync(path.join(ROOT, 'sixes/prototype/main.js'), 'utf8');
const AIM = "ax = foot === 'back' ? -1 : 0.35, ay = foot === 'back' ? -0.2 : -1,";
if (!mainJs.includes(AIM)) throw new Error('the demo bot aim line moved: update camshots.mjs');
mainJs = mainJs.replace(AIM, "A = [0, 40, 90, 135, -45, -90, -135, 165][(window.__shotN = (window.__shotN || 0) + 1) % 8] * Math.PI / 180, ax = Math.sin(A), ay = -Math.cos(A),");
const over = { '/sixes/prototype/main.js': mainJs }; if (ref) over['/sixes/prototype/app3d.bundle.js'] = show('sixes/prototype/app3d.bundle.js');

const PAGE = `(O => new Promise(done => {
  const cvs = [...document.querySelectorAll('canvas')].filter(c => c.width > 50), H = Math.round(O.w * innerHeight / innerWidth);
  const c = document.createElement('canvas'); c.width = O.w; c.height = H; const g = c.getContext('2d'); g.font = 'bold 13px sans-serif';
  const rows = []; let S0 = null, row = null, tHit = null, k = 0, n = -1;
  const snap = (label) => { for (const cv of cvs) g.drawImage(cv, 0, 0, O.w, H); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, O.w, 20); g.fillStyle = '#fff'; g.fillText(label, 5, 15); row.push(c.toDataURL('image/jpeg', 0.8)); };
  const OFF = [0, 0.3, 0.6, 1.2];
  const tick = now => { try { const G = window.__G, S = G && G.S;
    if (S && S !== S0) { S0 = S; n++; if (row && row.length) rows.push(row); if (rows.length >= O.balls) return done(rows); row = []; tHit = null; k = 0; if (n >= 1) snap('ball ' + n + ' run-up'); }
    if (row && S && S.hit && n >= 1) { if (tHit == null) tHit = now; const e = (now - tHit) / 1000;
      if (k < OFF.length && e >= OFF[k]) { const p = window.__fieldDir && window.__fieldDir.plan, end = p && p.ball, dir = end ? Math.round(Math.atan2(end[0], -(end[1] - window.__getC().stumpsY)) * 57.3) : null;
        snap('+' + OFF[k].toFixed(1) + ' s  ' + (dir == null ? '' : dir + ' deg') + '  ' + (window.__CAM.view || '')); k++; } }
    requestAnimationFrame(tick); } catch (e) { done('ERROR ' + e.message); } };
  requestAnimationFrame(tick); }))`;

const srv = await serve(ROOT, over), ch = await launch(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sixes-cam-'));
try {
  await ch.page.size(phone ? 390 : 1280, phone ? 844 : 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo' + (camId ? '&cam=' + camId : ''));
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__G && window.__sceneReady && window.__sceneReady() && window.__CAM)')); i++) await new Promise(r => setTimeout(r, 300));
  if (argv.includes('--reduce')) await ch.page.eval("document.documentElement.setAttribute('data-mms-motion', 'reduce')");
  const rows = await ch.page.eval(`${PAGE}(${JSON.stringify({ w, balls: nBalls })})`, 600000);
  if (!Array.isArray(rows)) throw new Error(String(rows));
  const cols = Math.max(...rows.map(r => r.length)); let i = 0;
  for (const r of rows) for (let j = 0; j < cols; j++) { const u = r[j] || r[r.length - 1]; fs.writeFileSync(path.join(dir, String(i++).padStart(4, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64')); }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(dir, '%04d.jpg'), '-vf', `tile=${cols}x${rows.length}`, '-frames:v', '1', out]);
  console.log('wrote', out, rows.length, 'balls x', cols, ch.page.errors.slice(0, 3));
} finally { ch.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 50); }
