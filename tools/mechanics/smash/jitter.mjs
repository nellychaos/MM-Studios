// Smash jitter bench: how steady Scout looks while he moves. The game's own page (?demo, a match the bot plays) in a throwaway headless
// Chrome; each rendered frame, for Scout (H): his clip, the holder (his position and facing), the hips in his own frame, the racquet's
// facing in his own frame. Per locomotion clip (walk, run, sprint, the shuffles):
//   hipsFore: the hips' fore-and-aft travel against the body (the "jerks back and forth with each step"), the range per 0.4 s window
//   racquet:  the racquet's turn rate against the body, deg/s (the "racquet wags"), median and p90
//   yawJerk:  the body's facing change between frames, deg, p90 (counts a clean fast turn too, as he sets off)
//   yawAccel: the change of that turn from one frame to the next, deg/frame, p90 (a turn that starts, stops or wobbles all at once)
//   reversals: how often the ground velocity along his facing flips sign within 0.3 s (moving back and forth on the spot)
// node tools/mechanics/smash/jitter.mjs [--seconds 60] [--json out.json] [--ref <git ref>] (--ref: render3d.js from that commit)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('seconds', 60), jsonAt = opt('json', null), ref = opt('ref', null);
const over = ref ? { '/smash/render3d.js': execFileSync('git', ['show', `${ref}:smash/render3d.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) } : {};

const PAGE = `(() => { const R3 = window.SmashR3, rec = window.__jit = [], orig = R3.render;
  R3.render = st => { orig(st); const pl = R3.players.H; if (!pl || !pl.holder || rec.length > 30000) return;
    const h = pl.holder, hw = h.getWorldPosition(new h.position.constructor()), hips = pl.root.getObjectByName('hips'), hp = hips ? h.worldToLocal(hips.getWorldPosition(new h.position.constructor())) : null;
    let rq = null; if (pl.racquet) { const q = pl.racquet.getWorldQuaternion(new h.quaternion.constructor()), hq = h.getWorldQuaternion(new h.quaternion.constructor()); rq = hq.invert().multiply(q).toArray(); }
    rec.push([performance.now() / 1000, pl.cur, hw.x, hw.z, pl.mv.yaw || 0, hp ? hp.z : null, rq, st.S ? st.S.phase : null]); };
  return true; })()`;

const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3) : null; };
function analyse(F) {
  const by = {}, add = (c, k, v) => { const o = by[c] = by[c] || { hipsFore: [], racquet: [], yawJerk: [], yawAccel: [], rev: 0, frames: 0 }; if (k) o[k].push(v); return o; };
  for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i], dt = b[0] - a[0]; if (dt <= 0 || dt > 0.05 || a[1] !== b[1]) continue; const c = b[1];
    if (!/^(walk|run|run_carry|stride|sprint|sprint_carry|backpedal|shuffle_L|shuffle_R|ready|idle)$/.test(c)) continue; add(c).frames++;
    let dy = b[4] - a[4]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); add(c, 'yawJerk', Math.abs(dy) * 57.3);
    const z = F[i - 2]; if (z && z[1] === c && a[0] - z[0] > 0 && a[0] - z[0] <= 0.05) { let d0 = a[4] - z[4]; d0 = Math.atan2(Math.sin(d0), Math.cos(d0)); add(c, 'yawAccel', Math.abs(dy - d0) * 57.3); }
    if (a[6] && b[6]) { const dot = Math.abs(a[6][0] * b[6][0] + a[6][1] * b[6][1] + a[6][2] * b[6][2] + a[6][3] * b[6][3]); add(c, 'racquet', 2 * Math.acos(Math.min(1, dot)) * 57.3 / dt); } }
  // hips fore-aft range per 0.4 s window, per clip
  for (let i = 0; i < F.length; ) { const c = F[i][1], t0 = F[i][0]; let j = i, lo = 1e9, hi = -1e9; while (j < F.length && F[j][1] === c && F[j][0] - t0 < 0.4) { if (F[j][5] != null) { lo = Math.min(lo, F[j][5]); hi = Math.max(hi, F[j][5]); } j++; }
    if (j > i + 5 && F[j - 1][0] - t0 > 0.35 && hi > lo && /^(walk|run|run_carry|stride|sprint|sprint_carry|backpedal|shuffle_L|shuffle_R)$/.test(c)) add(c, 'hipsFore', hi - lo); i = Math.max(j, i + 1); }
  // ground velocity along the facing: sign flips within 0.3 s while moving
  let lastSign = 0, lastFlipT = -9; for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i], dt = b[0] - a[0]; if (dt <= 0 || dt > 0.05) continue;
    const vx = (b[2] - a[2]) / dt, vz = (b[3] - a[3]) / dt, fx = Math.sin(b[4]), fz = Math.cos(b[4]), v = vx * fx + vz * fz; if (Math.abs(v) < 0.3) continue; const sg = Math.sign(v);
    if (lastSign && sg !== lastSign) { if (b[0] - lastFlipT < 0.3) add(b[1]).rev++; lastFlipT = b[0]; } lastSign = sg; }
  return Object.fromEntries(Object.entries(by).map(([c, o]) => [c, { frames: o.frames, hipsForeM: { med: q(o.hipsFore, 0.5), p90: q(o.hipsFore, 0.9) }, racquetDegS: { med: q(o.racquet, 0.5), p90: q(o.racquet, 0.9) }, yawJerkDeg: { med: q(o.yawJerk, 0.5), p90: q(o.yawJerk, 0.9) }, yawAccelDeg: { med: q(o.yawAccel, 0.5), p90: q(o.yawAccel, 0.9), max: q(o.yawAccel, 1) }, reversals: o.rev }]));
}

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/smash/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.SmashR3 && window.SmashR3.ready && window.__smash && window.__smash.S)')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval('__smash.api.startMatch()'); await ch.page.eval(PAGE);
  await new Promise(r => setTimeout(r, secs * 1000));
  const F = JSON.parse(await ch.page.eval('JSON.stringify(window.__jit)', 120000)), res = { build: ref || 'this tree', seconds: secs, clips: analyse(F), pageErrors: ch.page.errors.slice(0, 3) };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
