// Sixes stroke bench: the batter from the swing to after contact, in the game's own page (a throwaway headless Chrome, ?demo). Nelson
// 2026-10-24 on live sixes: "the warp means that if you move across your wicket left to right then play a shot scout jumps over to the
// area of contact?" and "hitting a shot seems to slow down, then play really late? It seems a bit glitchy?". Each frame: the batter's
// root (the holder, window.__actorsDbg), the stroke clip and its time (window.__batterDbg), the sim tick and the sim's rate (window.__G.lastRate: slow motion,
// the hit-stop). Per stroke (the swing to 0.4 s after contact):
//   root:     the largest root move in one frame (m) and its speed (m/s), and the whole move over the stroke; the feet carry a real step
//   clipRate: the stroke clip's seconds per sim second, before the contact (the downswing) and after (the follow-through); 1.0 = as drawn
//   jumpT:    the largest jump of the clip time in one frame against its rate (s): a re-timing when the contact tick changes
//   hitStop:  wall seconds with the sim at under 0.1x after the contact; hitch: the longest frame (ms) in the stroke
// --across: after each release Scout shuffles across his crease at the real input's rate (footwork 'hips' hz toward +1, then -1 the
// next ball, 3.2 a second as shotinput.js hipStep moves it), as a player who moves across and then plays. slide: the share of
// frames before the swing where the root moves over 0.3 m/s and both toes are on the ground and moving over half the root's speed
// --noise <s>: the demo bot's swing early or late by up to that much (uniform, seeded), as a player's timing; the bench serves main.js
// with that one line changed (the game's own main.js is not changed)
// node tools/mechanics/sixes/stroke.mjs [--seconds 120] [--across] [--noise 0.08] [--bundle <git ref>] [--json out.json] [--rows rows.json]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 120), bundleRef = opt('bundle'), jsonAt = opt('json'), across = argv.includes('--across');
const over = bundleRef ? { '/sixes/prototype/app3d.bundle.js': execFileSync('git', ['show', `${bundleRef}:sixes/prototype/app3d.bundle.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) } : {};
const noise = +(opt('noise') || 0);
if (noise) { const BOT = 'plan = { tick: Math.round(P.cross.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz), ax, ay, sp };', m = fs.readFileSync(path.join(ROOT, 'sixes/prototype/main.js'), 'utf8');
  if (!m.includes(BOT)) throw new Error('the demo bot line moved: update stroke.mjs --noise');
  over['/sixes/prototype/main.js'] = m.replace(BOT, `plan = { tick: Math.round(P.cross.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz + ((window.__nz = ((window.__nz || 7) * 16807) % 2147483647) / 2147483647 * 2 - 1) * ${noise} * C.hz), ax, ay, sp };`); }

const REC = `(A => { const rec = window.__strokeRec = []; let ballN = -1, lastS = null, rel = null;
  const tick = now => { const G = window.__G, S = G && G.S, D = window.__batterDbg, B = window.__castDir && null;
    if (S && S !== lastS) { lastS = S; ballN++; rel = null; }
    if (A && S && S.phase === 'flight' && !S.hit && !S.bat.swing && window.__sixesSend) { if (rel == null) { rel = now; window.__acrossTo = (window.__acrossTo || -1) * -1; } const hz0 = S.bat.hz || 0, step = 3.2 * 1 / 60, hz = Math.max(-1, Math.min(1, hz0 + Math.sign(window.__acrossTo - hz0) * Math.min(step, Math.abs(window.__acrossTo - hz0)))); if (hz !== hz0) window.__sixesSend({ type: 'hips', hx: S.bat.hx, hz, open: 0 }); } // the real input's rate (shotinput hipStep moveRate 3.2 a second), to +1 and -1 by turns
    const st = S && D && window.__actorsDbg && window.__actorsDbg().actors.find(a => a.who === 'striker');
    if (st && rec.length < 400000) { const p = st, sw = S.bat.swing;
      rec.push([+(now / 1000).toFixed(4), ballN, S.tick, S.phase, sw ? sw.tick : null, S.hit ? S.hit.tick : null, D.clip, D.time == null ? null : +D.time.toFixed(4), +p.x.toFixed(4), +p.y.toFixed(4), +(G.lastRate ?? 1).toFixed(3), window.__batGap ? window.__batGap() : null, st.toeL, st.toeR]); }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })`;

const q = (a, p) => { const s = [...a].filter(v => v != null && isFinite(v)).sort((x, y) => x - y); return s.length ? +s[Math.floor(p * (s.length - 1))].toFixed(3) : null; };
function analyse(rows, hz) {
  const balls = new Map(); for (const r of rows) { if (!balls.has(r[1])) balls.set(r[1], []); balls.get(r[1]).push(r); }
  const per = [], slide = { frames: 0, slid: 0 };
  for (const L of balls.values()) {
    const i0 = L.findIndex(r => r[4] != null); if (i0 < 1) continue; const swT = L[i0][4], hitT = L.findLast(r => r[5] != null)?.[5] ?? null;
    const end = hitT != null ? hitT + 0.4 * hz : swT + 1.2 * hz, W = L.slice(i0 - 1).filter(r => r[2] <= end);
    for (let i = 1; i < i0; i++) { const a = L[i - 1], b = L[i], dt = b[0] - a[0]; if (dt <= 0 || dt > 0.05 || !a[12] || !b[12]) continue; const v = Math.hypot(b[8] - a[8], b[9] - a[9]) / dt; if (v < 0.3) continue;
      const tv = k => Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]) / dt, g = Math.min(b[12][2], b[13][2]), down = k => b[k][2] < g + 0.01; slide.frames++;
      if (tv(12) > 0.5 * v && tv(13) > 0.5 * v && down(12) && down(13)) slide.slid++; } // sliding: both toes on the ground and moving with the body (a foot in the air is a step)
    let maxStep = 0, maxV = 0, maxJump = 0, hitch = 0, stop = 0; const pre = [], post = [];
    for (let i = 1; i < W.length; i++) { const a = W[i - 1], b = W[i], dt = b[0] - a[0]; if (dt <= 0) continue; hitch = Math.max(hitch, dt * 1000);
      const d = Math.hypot(b[8] - a[8], b[9] - a[9]); if (dt <= 0.05) { maxStep = Math.max(maxStep, d); maxV = Math.max(maxV, d / dt); } // a long frame (a hitch) is counted as a hitch, not a jump
      if (hitT != null && b[2] >= hitT && b[10] < 0.1) stop += dt;
      const dTick = b[2] - a[2]; if (a[6] === b[6] && a[7] != null && b[7] != null && dTick > 0) { const r = (b[7] - a[7]) / (dTick / hz); (hitT == null || b[2] <= hitT ? pre : post).push(r); }
      if (a[6] === b[6] && a[7] != null && b[7] != null) { const want = (b[2] - a[2]) / hz; maxJump = Math.max(maxJump, Math.abs((b[7] - a[7]) - want) - 0); } }
    const first = W[0], last = W[W.length - 1];
    per.push({ ball: L[0][1], clip: L[i0][6], hit: hitT != null, swingToHitS: hitT != null ? +((hitT - swT) / hz).toFixed(3) : null, maxStepM: +maxStep.toFixed(3), maxStepMs: +maxV.toFixed(2),
      totalMoveM: +Math.hypot(last[8] - first[8], last[9] - first[9]).toFixed(3), clipRatePre: { min: q(pre, 0), med: q(pre, 0.5) }, clipRatePost: q(post, 0.5), jumpT: +maxJump.toFixed(3), hitStopS: +stop.toFixed(3), hitchMs: +hitch.toFixed(0) });
  }
  const col = k => per.map(p => p[k]);
  return { slide: { movingFrames: slide.frames, sliding: slide.frames ? +(slide.slid / slide.frames).toFixed(3) : null }, strokes: per.length, hits: per.filter(p => p.hit).length,
    rootStepM: { med: q(col('maxStepM'), 0.5), p90: q(col('maxStepM'), 0.9), max: q(col('maxStepM'), 1) }, rootStepMs: { med: q(col('maxStepMs'), 0.5), p90: q(col('maxStepMs'), 0.9), max: q(col('maxStepMs'), 1) },
    totalMoveM: { med: q(col('totalMoveM'), 0.5), max: q(col('totalMoveM'), 1) }, swingToHitS: { med: q(col('swingToHitS'), 0.5), min: q(col('swingToHitS'), 0), max: q(col('swingToHitS'), 1) },
    clipRatePre: { min: q(per.map(p => p.clipRatePre.min), 0), med: q(per.map(p => p.clipRatePre.med), 0.5), p10: q(per.map(p => p.clipRatePre.med), 0.1) }, clipRatePost: q(col('clipRatePost'), 0.5),
    jumpT: { med: q(col('jumpT'), 0.5), p90: q(col('jumpT'), 0.9), max: q(col('jumpT'), 1) }, hitStopS: { med: q(col('hitStopS'), 0.5), max: q(col('hitStopS'), 1) }, hitchMs: { med: q(col('hitchMs'), 0.5), max: q(col('hitchMs'), 1) },
    worst: [...per].sort((a, b) => b.maxStepM - a.maxStepM).slice(0, 5) };
}

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__G && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  if (!(await ch.page.eval('!!window.__actorsDbg'))) throw new Error('no window.__actorsDbg in this build');
  await ch.page.eval(`${REC}(${across})`);
  await new Promise(r => setTimeout(r, secs * 1000));
  const rows = await ch.page.eval('window.__strokeRec', 300000), hz = await ch.page.eval('__getC().hz');
  const res = { build: bundleRef || 'this tree', across, noise, seconds: secs, ...analyse(rows, hz), pageErrors: ch.page.errors.slice(0, 5) };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  if (opt('rows')) fs.writeFileSync(opt('rows'), JSON.stringify(rows));
  console.log(JSON.stringify(res, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
