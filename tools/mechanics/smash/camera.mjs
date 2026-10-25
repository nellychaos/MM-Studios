// Smash camera bench (Nelson 2026-10-25, the camera pass: "the ball and both players must stay readable, especially a lob and a short
// ball near the net"). A match the bot plays (?demo) in the game's own page (a throwaway headless Chrome); each frame, through the game's
// own projection (G.api.proj): is the ball in frame, and each player (feet to 2.2 m up, 0.5 m either side). Per phase: the serve (the
// toss and the serve's flight), the rally, a lob (the ball above 4 m), a short ball (within 5 m of the net, below 1.5 m), net play (a
// player within 5 m of the net), the change of ends. And the camera's motion: the eye's speed (m/s) and the aim's turn (deg/s).
// node tools/mechanics/smash/camera.mjs [--seconds 60] [--cam 0..4] [--phone] [--json out.json] [--ref <git ref>] (--ref: game.js and render3d.js from that commit)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('seconds', 60), camI = +opt('cam', 0), phone = argv.includes('--phone'), ref = opt('ref', null), jsonAt = opt('json', null);
const over = ref ? Object.fromEntries(['smash/game.js', 'smash/render3d.js', 'smash/camera.js'].map(f => ['/' + f, execFileSync('git', ['show', `${ref}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })])) : {};

const REC = `(() => { const G = window.__smash, R3 = window.SmashR3, rec = window.__camRec = [], orig = R3.render;
  R3.render = st => { orig(st); const S = st.S; if (!S || rec.length > 40000) return; const W = innerWidth, H = innerHeight, m = 0.03;
    const inF = (x, y, z) => { const p = G.api.proj(x, y, z); return !!p && p[0] > W * m && p[0] < W * (1 - m) && p[1] > H * m && p[1] < H * (1 - m); };
    const pl = w => { const P = S.pl[w]; return inF(P.x - 0.5, P.y, 0) && inF(P.x + 0.5, P.y, 0) && inF(P.x, P.y, 2.2); };
    const B = S.ball, play = S.phase === 'play' || S.phase === 'toss';
    let k = G.endsAnim ? 'change of ends' : !play || !B ? null : S.phase === 'toss' || S.serving ? 'serve' : B.z > 4 ? 'lob' : Math.abs(B.y) < 5 && B.z < 1.5 ? 'short ball' : Math.abs(S.pl.H.y) < 5 || Math.abs(S.pl.O.y) < 5 ? 'net play' : 'rally';
    const c = st.cam; rec.push([performance.now() / 1000, k, B && play ? inF(B.x, B.y, B.z) : null, pl('H'), pl('O'), c.p.slice(), c.t.slice()]); };
  return true; })()`;

const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; };
const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(phone ? 390 : 1280, phone ? 844 : 720);
  await ch.page.goto(srv.url + '/smash/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.SmashR3 && window.SmashR3.ready && window.__smash && window.__smash.S)')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval(`(() => { __smash.cam = ${camI}; __smash.api.startMatch(); })()`); await ch.page.eval(REC);
  await new Promise(r => setTimeout(r, secs * 1000));
  const R = await ch.page.eval('window.__camRec', 120000), by = {}, mv = { eye: [], aim: [] };
  for (let i = 0; i < R.length; i++) { const [t, k, b, h, o] = R[i]; if (k) { const s = by[k] = by[k] || { frames: 0, ballOff: 0, scoutOff: 0, oppOff: 0, bothPlayers: 0 }; s.frames++; if (b === false) s.ballOff++; if (!h) s.scoutOff++; if (!o) s.oppOff++; }
    if (i) { const a = R[i - 1], dt = t - a[0]; if (dt > 0 && dt < 0.05) { mv.eye.push(Math.hypot(...R[i][5].map((v, j) => v - a[5][j])) / dt);
      const f0 = a[6].map((v, j) => v - a[5][j]), f1 = R[i][6].map((v, j) => v - R[i][5][j]), l0 = Math.hypot(...f0), l1 = Math.hypot(...f1); mv.aim.push(Math.acos(Math.min(1, f0.reduce((s, v, j) => s + v * f1[j], 0) / l0 / l1)) * 57.3 / dt); } } }
  const share = (n, d) => +(n / Math.max(1, d)).toFixed(3);
  const res = { build: ref || 'this tree', cam: camI, phone, seconds: secs, phases: Object.fromEntries(Object.entries(by).map(([k, s]) => [k, { frames: s.frames, ballOut: share(s.ballOff, s.frames), scoutOut: share(s.scoutOff, s.frames), oppOut: share(s.oppOff, s.frames) }])),
    motion: { eyeMs: { med: q(mv.eye, 0.5), p90: q(mv.eye, 0.9), max: q(mv.eye, 1) }, aimDegS: { med: q(mv.aim, 0.5), p90: q(mv.aim, 0.9), max: q(mv.aim, 1) } }, pageErrors: ch.page.errors.slice(0, 3) };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
