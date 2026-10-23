// Sixes actors bench: the batters' running, the bowler and the fielders, in the game's own page and renderer (a throwaway headless
// Chrome), read each frame through window.__actorsDbg() (app3d.js). A driver sends run calls in the demo innings, cycling four scenarios
// per ball: two runs, "go" then "no", no run, and greedy runs (close run-outs). Flags, per actor and clip:
//   jumps:    a visible actor moves more than 0.35 m (or 12 m/s) between two frames
//   blinks:   an actor turns invisible and visible again within 1 s while the ball is live
//   snaps:    the facing turns more than 1 rad between two frames
//   flicker:  the clip goes A > B > A within 0.25 s
//   statues:  the body moves over 1 m/s on a clip that does not move the feet (idle, ready, stance, signals); between two visible
//             frames (a fielder shown again after the hit was not placed while hidden: that move is not seen)
//   treadmill: a run or walk cycle plays while the body stands still (under 0.2 m/s)
//   slip:     a planted toe's speed over the body's speed, per clip (the toe within 1 cm, model, of the actor's lowest toe while moving)
//   runner:   the batters' sim state against the clip on screen (turn > run_turn, dive > run_dive, hold > a no-run call)
// node tools/mechanics/sixes/actors.mjs [--seconds 150] [--json out.json] [--bundle <git ref>] [--check]   (--bundle: serve app3d.bundle.js from a commit;
//   --check: exit 1 when a locked rule breaks)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 150), jsonAt = opt('json'), bundleRef = opt('bundle');
const over = bundleRef ? { '/sixes/prototype/app3d.bundle.js': execFileSync('git', ['show', `${bundleRef}:sixes/prototype/app3d.bundle.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) } : {};

const DRIVER = `(() => {
  const SC = ['run2', 'goNo', 'noRun', 'greedy']; let ballN = -1, sc = null, tHit = null, lastGo = 0;
  const rec = window.__actRec = { frames: [] };
  const tick = now => { const G = window.__G, S = G && G.S;
    if (S && S !== rec.S) { rec.S = S; ballN++; sc = SC[ballN % SC.length]; tHit = null; }
    if (S && S.hit && S.phase !== 'done' && window.__sixesSend) { if (tHit == null) tHit = now; const e = (now - tHit) / 1000, go = () => window.__sixesSend({ type: 'run', call: 'go' }), no = () => window.__sixesSend({ type: 'run', call: 'no' });
      if (sc === 'run2' && e > 0.1 && now - lastGo > 300) { go(); lastGo = now; }
      if (sc === 'goNo') { if (e > 0.1 && e < 0.2) go(); if (e > 0.75 && e < 0.85) no(); }
      if (sc === 'noRun' && e > 0.05 && e < 0.15) no();
      if (sc === 'greedy' && e > 0.1 && now - lastGo > 150) { go(); lastGo = now; } }
    const D = window.__actorsDbg && window.__actorsDbg();
    if (D && rec.frames.length < 30000) rec.frames.push({ t: +(now / 1000).toFixed(4), ball: ballN, sc, phase: S ? S.phase : null, hit: !!(S && S.hit), run: D.run, how: S && S.result ? S.result.how : null, a: D.actors });
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })()`;

const STILL = /^(idle|field_ready|bat_stance|ump_stand|keeper_crouch|keeper_up|signal_|celebrate|dejected|groan)/;
function analyse(frames) {
  const by = new Map();
  for (const f of frames) for (const a of f.a) { if (!by.has(a.who)) by.set(a.who, []); by.get(a.who).push({ ...a, t: f.t, ball: f.ball, sc: f.sc, phase: f.phase, hit: f.hit, run: f.run, how: f.how }); }
  const out = { frames: frames.length, balls: frames.length ? frames[frames.length - 1].ball + 1 : 0, actors: {}, examples: [] };
  const ex = (kind, a, msg) => { if (out.examples.filter(e => e.kind === kind).length < 12) out.examples.push({ kind, who: a.who, ball: a.ball, phase: a.phase, clip: a.clip, msg }); };
  const role = w => w.startsWith('f:') ? 'fielders' : w;
  for (const [who, L] of by) {
    const R = out.actors[role(who)] = out.actors[role(who)] || { jumps: 0, blinks: 0, snaps: 0, flicker: 0, statues: 0, treadmill: 0, slip: {}, clips: {} };
    let minToe = 1e9; const slips = {};
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i], dt = b.t - a.t; R.clips[b.clip] = (R.clips[b.clip] || 0) + 1;
      if (dt <= 0 || dt > 0.05 || a.ball !== b.ball) continue;
      const d = Math.hypot(b.x - a.x, b.y - a.y), sp = d / dt;
      if (a.vis && b.vis && d > Math.max(0.35, 12 * dt)) { R.jumps++; ex('jump', b, `${d.toFixed(2)} m in one frame (${a.clip} > ${b.clip})`); }
      if (a.vis && !b.vis && b.hit) { const back = L.slice(i, i + 70).findIndex(c => c.vis && c.ball === b.ball); if (back >= 0) { R.blinks++; ex('blink', b, `hidden for ${back} frames while the ball is live`); } }
      if (a.vis && b.vis) { let dy = b.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (Math.abs(dy) > 1.0) { R.snaps++; ex('snap', b, `turned ${(dy * 57.3).toFixed(0)} deg in one frame (${a.clip} > ${b.clip})`); } }
      const c = L[i + 1]; if (c && c.ball === b.ball && c.t - a.t < 0.25 && a.clip === c.clip && b.clip !== a.clip) { R.flicker++; ex('flicker', b, `${a.clip} > ${b.clip} > ${c.clip}`); }
      if (a.vis && b.vis && sp > 1.0 && STILL.test(b.clip) && b.w > 0.9) { R.statues++; ex('statue', b, `moving ${sp.toFixed(1)} m/s on ${b.clip}`); }
      if (a.vis && b.vis && sp < 0.2 && /^(run|sprint|walk|run_bat|walk_bat)$/.test(b.clip) && b.w > 0.9) { R.treadmill++; ex('treadmill', b, `${b.clip} with the body at ${sp.toFixed(2)} m/s`); }
      if (b.toeL && b.toeR && b.vis && sp > 0.3) {
        minToe = Math.min(minToe, b.toeL[2], b.toeR[2]);
        if (minToe < 1e8) for (const k of ['toeL', 'toeR']) if (a[k] && a[k][2] < minToe + 0.0145 && b[k][2] < minToe + 0.0145) (slips[b.clip] = slips[b.clip] || []).push(Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]) / dt / sp);
      }
    }
    for (const [k, v] of Object.entries(slips)) { const s = [...v].sort((x, y) => x - y); (R.slip[k] = R.slip[k] || []).push(...s); }
  }
  for (const R of Object.values(out.actors)) { for (const k of Object.keys(R.slip)) { const s = R.slip[k].sort((x, y) => x - y); R.slip[k] = s.length >= 20 ? { n: s.length, med: +s[s.length >> 1].toFixed(2) } : undefined; if (!R.slip[k]) delete R.slip[k]; } }
  // the batters: the sim state against the clip on screen
  const rs = {}, live = {}; for (const who of ['striker', 'nonstriker']) for (const a of by.get(who) || []) { if (!a.run) continue; const st = who === 'striker' ? a.run.sState : a.run.nState, k = `${who} ${st} > ${a.clip}`; rs[k] = (rs[k] || 0) + 1; if (a.phase !== 'done') live[k] = (live[k] || 0) + 1; }
  out.runner = Object.fromEntries(Object.entries(rs).sort((x, y) => y[1] - x[1])); out.runnerLive = Object.fromEntries(Object.entries(live).sort((x, y) => y[1] - x[1])); // live: the ball still in play (after it, the track's last state can be stale)
  return out;
}

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__actorsDbg && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  if (!(await ch.page.eval('!!window.__actorsDbg'))) throw new Error('no window.__actorsDbg in this build');
  await ch.page.eval(DRIVER);
  await new Promise(r => setTimeout(r, secs * 1000));
  const frames = await ch.page.eval('window.__actRec.frames');
  const res = analyse(frames); res.build = bundleRef || 'this tree'; res.pageErrors = ch.page.errors.slice(0, 5);
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  if (opt('frames')) fs.writeFileSync(opt('frames'), JSON.stringify(frames));
  console.log(JSON.stringify(res, null, 1));
  // --check: the locked rules (MECHANICS.md, Sixes animation). Per 150 s of the demo with the four run scenarios
  if (argv.includes('--check')) {
    const A = res.actors, per = secs / 150, fails = [];
    const rule = (ok, msg) => { if (!ok) fails.push(msg); };
    for (const who of ['striker', 'nonstriker', 'bowler', 'fielders', 'umpireB', 'umpireS']) { const a = A[who]; if (!a) continue;
      rule(a.jumps <= 2 * per, `${who}: ${a.jumps} jumps (a visible actor moving over 0.35 m in a frame)`);
      rule(a.statues <= 5 * per, `${who}: ${a.statues} frames moving on a standing clip`);
      if (who !== 'fielders') rule(a.snaps <= 2 * per, `${who}: ${a.snaps} facing snaps`); }
    const tm = { striker: 120, nonstriker: 180, bowler: 10, fielders: 250 };
    for (const [who, lim] of Object.entries(tm)) if (A[who]) rule(A[who].treadmill <= lim * per, `${who}: ${A[who].treadmill} frames running on the spot (limit ${Math.round(lim * per)})`);
    for (const [k, n] of Object.entries(res.runnerLive)) if (/dive > idle|accel > idle|run > idle/.test(k) && n > 30 * per) fails.push(`runner: ${k} ${n} frames`);
    if (res.pageErrors.length) fails.push('page errors: ' + res.pageErrors.join(' | '));
    console.log(fails.length ? 'FAIL Sixes animation:\n  ' + fails.join('\n  ') : 'PASS Sixes animation: no jumps, snaps or statues; running on the spot within limits');
    process.exitCode = fails.length ? 1 : 0;
  }
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
