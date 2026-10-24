// Sixes video: frames from the game's own page (a throwaway headless Chrome, ?demo with "two runs" called after each hit) from the start
// of a ball, for a before / after of pacing. Frames are drawn from the canvas at --fps in the game's own clock, then ffmpeg makes an mp4.
// node tools/mechanics/sixes/video.mjs --out after.mp4 [--ref <git ref>] [--seconds 9] [--fps 12] [--skip 2] [--w 640] [--cam "eye x,y,z;target x,y,z;fov"]
//   --ref: main.js and the bundle from that commit (the before); --skip: balls to let pass first; --cam: a fixed camera (filmstrip.mjs --cam)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const O = { out: opt('out', 'sixes.mp4'), seconds: +opt('seconds', 9), fps: +opt('fps', 12), skip: +opt('skip', 2), w: +opt('w', 640), label: opt('label', '') }, ref = opt('ref', null);
const cam = opt('cam', null) ? (([e, t, f]) => { const eye = e.split(',').map(Number); return { id: 'bench', label: 'bench', eye, tgt: t.split(',').map(Number), fov: +f, hitEye: eye, hitFov: +f }; })(opt('cam').split(';')) : null; // main.js window.__CAM_OVERRIDE
const show = f => execFileSync('git', ['show', `${ref}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const over = ref ? { '/sixes/prototype/app3d.bundle.js': show('sixes/prototype/app3d.bundle.js'), '/sixes/prototype/main.js': show('sixes/prototype/main.js') } : {};

const PAGE = `(O => new Promise(done => { if (O.cam) window.__CAM_OVERRIDE = O.cam;
  const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], H = Math.round(O.w * 9 / 16);
  const c = document.createElement('canvas'); c.width = O.w; c.height = H; const g = c.getContext('2d'); g.font = 'bold 16px sans-serif';
  const shots = []; let S0 = null, balls = -1, t0 = null, k = 0, tHit = null, lastGo = 0;
  const tick = now => { try { const G = window.__G, S = G && G.S; if (S !== S0) { S0 = S; balls++; tHit = null; }
    if (S && S.hit && S.phase !== 'done' && window.__sixesSend) { if (tHit == null) tHit = now; if ((now - tHit) / 1000 > 0.1 && now - lastGo > 300) { window.__sixesSend({ type: 'run', call: 'go' }); lastGo = now; } }
    if (balls >= O.skip && t0 == null) t0 = now;
    if (t0 != null && (now - t0) / 1000 >= k / O.fps) { g.drawImage(cv, 0, 0, O.w, H); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, 230, 24); g.fillStyle = '#fff';
      g.fillText(O.label + ' ' + ((now - t0) / 1000).toFixed(1) + ' s  ' + (S ? S.phase : ''), 6, 18); shots.push(c.toDataURL('image/jpeg', 0.85)); k++; }
    if (t0 != null && (now - t0) / 1000 > O.seconds) return done(shots);
    requestAnimationFrame(tick); } catch (e) { done('ERROR ' + e.message); } };
  requestAnimationFrame(tick); }))`;

const srv = await serve(ROOT, over), ch = await launch(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sixes-video-'));
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__G && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  const shots = await ch.page.eval(`${PAGE}(${JSON.stringify({ ...O, cam })})`, 300000);
  if (!Array.isArray(shots)) throw new Error(String(shots));
  shots.forEach((u, i) => fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64')));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(O.fps), '-i', path.join(dir, '%04d.jpg'), '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', O.out]);
  console.log('wrote', O.out, shots.length, 'frames', ch.page.errors.slice(0, 3));
} finally { ch.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 50); }
