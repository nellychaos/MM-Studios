// Sixes camera bench (Nelson 2026-10-25: "fix the camera work across all elements of play, especially seeing the whole field in cricket,
// and knowing whether to run or not after making a shot"). The demo innings in the game's own page (a throwaway headless Chrome); each
// frame: the camera (window.__CAM: eye, target, fov), the screen size, the ball, the fielders and the sim phase. The frame is projected
// here with the game's own rule (main.js proj). Per ball after contact:
//   read:     seconds from the contact until the ball, its chaser (the fielder who fields it, else the nearest) and the striker's crease
//             are all in frame (8 percent margin) and stay so for 0.25 s: the "is there a run?" view. Split by where the ball goes:
//             in front of square, square, or behind the wicket (fine leg, third man, the keeper, the slips)
//   ballOff:  the share of the first 2 s after contact with the ball out of frame
// The camera's motion, per phase: the eye's speed (m/s), the aim's turn (deg/s) and the fov's change (deg/s), median, p90 and max, and
// the jerk (the change of those per frame, per second); cuts: frames where the eye moves over 2 m (a cut is fine, few are better).
// Field: at each release, the share of the fielders in frame, and the most of the field seen during the run-up (the field setting reads).
// --shots: the demo bot plays round the wicket (aim 0, 40, 90, 135, -45, -90, -135, 165 deg from straight, + = off side), not only
// the drive; the bench serves main.js with that one line changed. --phone: 390 x 844. --reduce: the Reduce motion setting (data-mms-motion).
// node tools/mechanics/sixes/camera.mjs [--seconds 120] [--shots] [--phone] [--cam behind|high|side|broadcast|top] [--ref <git ref>] [--json out.json]
//   --ref: main.js and app3d.bundle.js from that commit (the before)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 120), ref = opt('ref'), jsonAt = opt('json'), shots = argv.includes('--shots'), phone = argv.includes('--phone'), reduce = argv.includes('--reduce'), camId = opt('cam');
const show = f => execFileSync('git', ['show', `${ref}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const over = {}; let mainJs = ref ? show('sixes/prototype/main.js') : fs.readFileSync(path.join(ROOT, 'sixes/prototype/main.js'), 'utf8');
if (ref) over['/sixes/prototype/app3d.bundle.js'] = show('sixes/prototype/app3d.bundle.js');
if (shots) { const AIM = "ax = foot === 'back' ? -1 : 0.35, ay = foot === 'back' ? -0.2 : -1,";
  if (!mainJs.includes(AIM)) throw new Error('the demo bot aim line moved: update camera.mjs --shots');
  mainJs = mainJs.replace(AIM, "A = [0, 40, 90, 135, -45, -90, -135, 165][(window.__shotN = (window.__shotN || 0) + 1) % 8] * Math.PI / 180, ax = Math.sin(A), ay = -Math.cos(A),"); }
if (ref || shots) over['/sixes/prototype/main.js'] = mainJs;

const REC = `(() => { const rec = window.__camRec = []; let ballN = -1, S0 = null;
  const tick = () => { const G = window.__G, S = G && G.S, cam = window.__CAM, D = window.__fieldDir;
    if (S && S !== S0) { S0 = S; ballN++; }
    if (S && cam && rec.length < 60000) { const p = D && D.plan;
      rec.push({ t: performance.now() / 1000, ball: ballN, phase: S.phase, tick: S.tick, hit: S.hit ? S.hit.tick : null, rel: S.releaseTick, W: innerWidth, H: innerHeight,
        eye: cam.eye.slice(), tgt: cam.tgt.slice(), fov: cam.fov, keeper: !!cam.keeper, view: cam.view || null, kick: !!G.camKick, B: [S.ball.x, S.ball.y, S.ball.z],
        F: S.fielders.map(f => [f.x, f.y]), actor: p && p.actor != null ? p.actor : -1, end: p && p.ball ? [p.ball[0], p.ball[1]] : null }); }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })()`;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function inFrame(r, p, m = 0.08) { const f = norm(sub(r.tgt, r.eye)), rr = cross([0, 0, 1], f), R = Math.hypot(rr[0], rr[1]) < 1e-4 ? [1, 0, 0] : norm(rr), U = cross(f, R), k = (r.H / 2) / Math.tan(r.fov * Math.PI / 360);
  const d = sub(p, r.eye), cz = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (cz < 0.2) return false;
  const sx = r.W / 2 + (d[0] * R[0] + d[1] * R[1] + d[2] * R[2]) * k / cz, sy = r.H / 2 - (d[0] * U[0] + d[1] * U[1] + d[2] * U[2]) * k / cz;
  return sx > r.W * m && sx < r.W * (1 - m) && sy > r.H * m && sy < r.H * (1 - m); }
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; };
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 57.3;

function analyse(R, stumpsY) {
  const ph = {}, add = (k, n, v) => { const o = ph[k] = ph[k] || { eye: [], aim: [], fov: [], eyeJerk: [], aimJerk: [], cuts: 0 }; if (n) o[n].push(v); return o; };
  for (let i = 2; i < R.length; i++) { const z = R[i - 2], a = R[i - 1], b = R[i], dt = b.t - a.t, dt0 = a.t - z.t; if (!(dt > 0 && dt < 0.05 && dt0 > 0 && dt0 < 0.05) || a.ball !== b.ball || z.ball !== a.ball) continue;
    const k = b.hit != null ? (b.phase === 'done' ? 'after the ball' : 'after contact') : b.phase === 'runup' ? 'run-up' : 'delivery', de = Math.hypot(...sub(b.eye, a.eye));
    if (de > 2) { add(k).cuts++; continue; } if (Math.hypot(...sub(a.eye, z.eye)) > 2) continue;
    const ve = de / dt, ve0 = Math.hypot(...sub(a.eye, z.eye)) / dt0, fa = norm(sub(a.tgt, a.eye)), fb = norm(sub(b.tgt, b.eye)), fz = norm(sub(z.tgt, z.eye)), va = ang(fa, fb) / dt, va0 = ang(fz, fa) / dt0;
    add(k, 'eye', ve); add(k, 'aim', va); add(k, 'fov', Math.abs(b.fov - a.fov) / dt); add(k, 'eyeJerk', Math.abs(ve - ve0) / dt); add(k, 'aimJerk', Math.abs(va - va0) / dt); }
  const motion = Object.fromEntries(Object.entries(ph).map(([k, o]) => [k, { eyeMs: { med: q(o.eye, 0.5), p90: q(o.eye, 0.9), max: q(o.eye, 1) }, aimDegS: { med: q(o.aim, 0.5), p90: q(o.aim, 0.9), max: q(o.aim, 1) },
    fovDegS: { p90: q(o.fov, 0.9), max: q(o.fov, 1) }, eyeJerk: { p90: q(o.eyeJerk, 0.9), max: q(o.eyeJerk, 1) }, aimJerk: { p90: q(o.aimJerk, 0.9), max: q(o.aimJerk, 1) }, cuts: o.cuts }]));
  // per ball: the read time and the ball out of frame
  const balls = new Map(); for (const r of R) { if (!balls.has(r.ball)) balls.set(r.ball, []); balls.get(r.ball).push(r); }
  const reads = { front: [], square: [], behind: [] }, never = { front: 0, square: 0, behind: 0 }, off = [], field = [], fieldRun = [], per = [];
  for (const L of balls.values()) {
    const relF = L.find(r => r.tick >= r.rel && r.phase !== 'runup'); if (relF) field.push(relF.F.filter(([x, y]) => inFrame(relF, [x, y, 0.8], 0.02)).length / relF.F.length);
    const ru = L.filter(r => r.phase === 'runup'); if (ru.length) fieldRun.push(Math.max(...ru.map(r => r.F.filter(([x, y]) => inFrame(r, [x, y, 0.8], 0.02)).length / r.F.length))); // the most of the field seen before the release
    const i0 = L.findIndex(r => r.hit != null); if (i0 < 0) continue; const t0 = L[i0].t, end = L.findLast(r => r.end) ?.end, dir = end ? Math.atan2(end[0], -(end[1] - stumpsY)) * 57.3 : null;
    const zone = dir == null ? 'front' : Math.abs(dir) < 60 ? 'front' : Math.abs(dir) < 120 ? 'square' : 'behind';
    if (L.length - i0 < 10) continue; // the ball was dead at once (a dab the keeper takes at the crease): nothing to read
    let ok0 = null, read = null, offT = 0, allT = 0;
    for (let i = i0; i < L.length && L[i].t - t0 < 4; i++) { const r = L[i], dt = i > i0 ? r.t - L[i - 1].t : 0, B = r.B;
      if (r.t - t0 < 2) { allT += dt; if (!inFrame(r, B, 0.02)) offT += dt; }
      const a = r.actor >= 0 ? r.F[r.actor] : r.F.reduce((m, f) => (Math.hypot(f[0] - B[0], f[1] - B[1]) < Math.hypot(m[0] - B[0], m[1] - B[1]) ? f : m), r.F[1] || r.F[0]);
      const ok = inFrame(r, B) && inFrame(r, [a[0], a[1], 0.8]) && inFrame(r, [0, stumpsY, 0.5]);
      if (ok && ok0 == null) ok0 = r.t; if (!ok) ok0 = null; if (ok0 != null && r.t - ok0 >= 0.25) { read = ok0 - t0; break; } }
    if (read == null) never[zone]++; else reads[zone].push(read); if (allT > 0) off.push(offT / allT);
    per.push({ ball: L[0].ball, zone, dir: dir == null ? null : Math.round(dir), end: end && end.map(v => Math.round(v)), actor: L[i0].actor, read, views: [...new Set(L.slice(i0).map(r => r.view))].join('>') }); }
  const rs = Object.fromEntries(Object.entries(reads).map(([k, v]) => [k, { n: v.length + never[k], med: q(v, 0.5), p90: q(v, 0.9), never: never[k] }]));
  return { motion, readS: rs, perBall: per, ballOffShare: { med: q(off, 0.5), p90: q(off, 0.9) }, fieldInFrameAtRelease: { med: q(field, 0.5), min: q(field, 0) }, fieldSeenInRunUp: { med: q(fieldRun, 0.5), min: q(fieldRun, 0), max: q(fieldRun, 1) } };
}

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(phone ? 390 : 1280, phone ? 844 : 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo' + (camId ? '&cam=' + camId : ''));
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__G && window.__sceneReady && window.__sceneReady() && window.__CAM)')); i++) await new Promise(r => setTimeout(r, 300));
  if (reduce) await ch.page.eval("document.documentElement.setAttribute('data-mms-motion', 'reduce')");
  await ch.page.eval(REC);
  await new Promise(r => setTimeout(r, secs * 1000));
  const R = await ch.page.eval('window.__camRec', 300000), stumpsY = await ch.page.eval('__getC().stumpsY');
  const res = { build: ref || 'this tree', shots, phone, reduce, cam: camId || 'default', seconds: secs, balls: R.length ? R[R.length - 1].ball + 1 : 0, ...analyse(R, stumpsY), pageErrors: ch.page.errors.slice(0, 5) };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  if (opt('rows')) fs.writeFileSync(opt('rows'), JSON.stringify(R));
  console.log(JSON.stringify(res, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
