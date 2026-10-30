// Sixes running probe: the batters as they are drawn, against the sim, in the game's own page (a throwaway headless Chrome).
// The demo innings with run calls, cycling per ball: one (a single called at once), two (two called at once), goNo ("yes" then "no"),
// none (no call: the sim's auto-judge). Each frame reads window.__actorsDbg (app3d.js: positions, clip, facing, the bat's toe) and the
// sim's run. It reports: the drawn body against the sim's, the bat at the moment the sim puts a batter in his ground, the turn against
// the ball's side, the bat carried, the batters left standing after the ball, and the non-striker backing up.
// node tools/mechanics/sixes/runframes.mjs [--seconds 150] [--json out.json] [--query demoloft]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 150), jsonAt = opt('json'), query = opt('query') || ''; // --query: more URL flags for the demo (demoloft: lofted drives, to the deep)

// five plans: the demo repeats every 8 balls, so each plan meets every ball
const DRIVER = `(() => {
  const SC = ['one', 'two', 'goNo', 'none', 'two']; let ballN = -1, sc = null, tHit = null, sent = {};
  const rec = window.__runRec = { frames: [] };
  const tick = now => { const G = window.__G, S = G && G.S;
    if (S && S !== rec.S) { rec.S = S; ballN++; sc = SC[ballN % SC.length]; tHit = null; sent = {}; }
    if (S && S.hit && S.phase !== 'done' && window.__sixesSend) { if (tHit == null) tHit = now; const e = (now - tHit) / 1000, once = (k, c) => { if (!sent[k]) { sent[k] = 1; window.__sixesSend({ type: 'run', call: c }); } };
      if (sc !== 'none' && e > 0.1) once('a', 'go'); if (sc === 'two' && e > 0.18) once('b', 'go'); if (sc === 'goNo' && e > 0.8) once('c', 'no'); }
    const D = window.__actorsDbg && window.__actorsDbg(), R = S && S.run;
    if (D && S && rec.frames.length < 40000) rec.frames.push({ t: +(now / 1000).toFixed(4), ball: ballN, sc, phase: S.phase, tick: S.tick, rel: S.releaseTick, hit: S.hit ? S.hit.tick : null, how: S.result ? S.result.how : null, runs: S.result ? S.result.runs : null,
      ballP: [+S.ball.x.toFixed(2), +S.ball.y.toFixed(2), +S.ball.z.toFixed(2)], run: D.run, sEnd: R ? R.s.end : null, nEnd: R ? R.n.end : null, called: R ? R.called : null, comp: R ? R.completed : null,
      a: D.actors.filter(a => a.who === 'striker' || a.who === 'nonstriker').map(a => ({ who: a.who, x: a.x, y: a.y, yaw: a.yaw, clip: a.cur || a.clip, ct: a.t, vis: a.vis, toe: a.batToe })) });
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })()`;

const srv = await serve(ROOT), ch = await launch();
let frames;
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo' + (query ? '&' + query : ''));
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__actorsDbg && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  const C = await ch.page.eval('JSON.parse(JSON.stringify({ stumpsY: window.__getC().stumpsY, crease: window.__getC().crease, reach: window.__getC().running.groundReach, L: 2 * window.__getC().stumpsY - 2 * window.__getC().crease }))');
  await ch.page.eval(DRIVER);
  await new Promise(r => setTimeout(r, secs * 1000));
  frames = await ch.page.eval('window.__runRec.frames');
  fs.writeFileSync(jsonAt || '/tmp/runframes.json', JSON.stringify({ C, frames }));
  console.log('frames', frames.length, 'errors', ch.page.errors.slice(0, 3));
} finally { ch.close(); srv.close(); }

// ---------------- analysis ----------------
const { C } = JSON.parse(fs.readFileSync(jsonAt || '/tmp/runframes.json', 'utf8')), cy = C.stumpsY - C.crease; // three y of the striker's popping crease = -cy; the bowler's = +cy
const q = (a, f) => { const s = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(2) : null; };
const A = (f, who) => f.a.find(a => a.who === who);
const simY = (who, R) => (who === 'striker' ? R.s : R.n) - cy; // the sim's runner in three y (p from the striker's crease; three y = -sim y)
const out = { frames: frames.length, balls: frames.length ? frames[frames.length - 1].ball + 1 : 0 };
// calibration: the bat's toe in the batting stance (it should rest on the ground)
out.toeInStance = q(frames.filter(f => !f.hit && A(f, 'striker') && /stance/.test(A(f, 'striker').clip || '') && A(f, 'striker').toe).map(f => A(f, 'striker').toe[2]), 0.5);
// 1. the drawn body against the sim's, while the run is live
const gap = { striker: [], nonstriker: [] };
for (const f of frames) if (f.run && f.phase === 'hit') for (const who of ['striker', 'nonstriker']) { const a = A(f, who); if (a) gap[who].push(Math.abs(a.y - simY(who, f.run))); }
out.bodyGap = Object.fromEntries(Object.entries(gap).map(([k, v]) => [k, { med: q(v, 0.5), p95: q(v, 0.95), max: q(v, 1) }]));
// 2. the moment the drawn run (the sim's track on the drawn clock) puts a batter in his ground at an end: his body crosses one bat's
// reach short of the line. There: the drawn bat toe over the line (+ over), its height
const arr = { striker: [], nonstriker: [] }, L = C.L, IN = C.reach;
for (let i = 1; i < frames.length; i++) { const f = frames[i], p = frames[i - 1]; if (f.ball !== p.ball || !f.run || !p.run) continue;
  for (const [who, k] of [['striker', 's'], ['nonstriker', 'n']]) { const a0 = p.run[k], a1 = f.run[k]; let end = null; if (a0 < L - IN && a1 >= L - IN) end = 1; else if (a0 > IN && a1 <= IN) end = 0; if (end == null) continue;
    const a = A(f, who); if (!a || !a.toe) continue; const lineY = end === 1 ? cy : -cy, dir = end === 1 ? 1 : -1;
    arr[who].push({ ball: f.ball, sc: f.sc, end, toeOver: +((a.toe[1] - lineY) * dir).toFixed(2), toeZ: +a.toe[2].toFixed(2), bodyOver: +((a.y - lineY) * dir).toFixed(2), clip: a.clip, state: who === 'striker' ? f.run.sState : f.run.nState }); } }
out.arrivals = Object.fromEntries(Object.entries(arr).map(([k, v]) => [k, { n: v.length, toeOverMed: q(v.map(x => x.toeOver), 0.5), toeOverMin: q(v.map(x => x.toeOver), 0), toeShort: v.filter(x => x.toeOver < 0).length, toeInAir: v.filter(x => x.toeZ > 0.12).length, bodyOverMed: q(v.map(x => x.bodyOver), 0.5), clips: v.reduce((o, x) => (o[x.clip] = (o[x.clip] || 0) + 1, o), {}), ex: v.slice(0, 6) }]));
// 3. the turn: at the middle of each run_turn, does he face the ball? (cos of the angle between the hips' facing and the ball, flat)
const turns = { striker: [], nonstriker: [] };
for (const who of ['striker', 'nonstriker']) { let inT = null; for (let i = 0; i < frames.length; i++) { const f = frames[i], a = A(f, who); if (!a) continue; const on = /run_turn|runTurn/.test(a.clip || '');
  if (on && !inT) inT = { i0: i }; if (!on && inT) { let sweep = 0, mid = inT.i0, best = 9; for (let j = inT.i0 + 1; j < i; j++) { let dy = A(frames[j], who).yaw - A(frames[j - 1], who).yaw; sweep += Math.atan2(Math.sin(dy), Math.cos(dy)); if (Math.abs(Math.abs(sweep) - Math.PI / 2) < best) { best = Math.abs(Math.abs(sweep) - Math.PI / 2); mid = j; } }
    const m = frames[mid], b = A(m, who), bx = m.ballP[0] - b.x, by = -m.ballP[1] - b.y, d = Math.hypot(bx, by) || 1; // facing at the quarter turn, against the ball
    turns[who].push({ ball: frames[inT.i0].ball, facesBall: +((Math.cos(b.yaw) * bx + Math.sin(b.yaw) * by) / d).toFixed(2), sweepDeg: +(sweep * 57.3).toFixed(0), ballSide: Math.sign(bx), durS: +(frames[i - 1].t - frames[inT.i0].t).toFixed(2) }); inT = null; } } }
out.turns = Object.fromEntries(Object.entries(turns).map(([k, v]) => [k, { n: v.length, facingBall: v.filter(x => x.facesBall > 0).length, awayFromBall: v.filter(x => x.facesBall <= 0).length, sweepLeft: v.filter(x => x.sweepDeg > 0).length, sweepRight: v.filter(x => x.sweepDeg < 0).length, durMed: q(v.map(x => x.durS), 0.5), ex: v.slice(0, 6) }]));
// 4. the bat carried: the toe height while running (run_bat), and the bat grounded in the last metres before an end
out.batCarried = { toeZmed: q(frames.flatMap(f => f.a.filter(a => /run_bat/.test(a.clip || '') && a.toe).map(a => a.toe[2])), 0.5) };
// 5. after the ball: a batter standing still in the middle of the pitch (more than 3 m from both creases) for over 0.5 s after the result
const mid = []; for (const who of ['striker', 'nonstriker']) { let s0 = null; for (let i = 1; i < frames.length; i++) { const f = frames[i], p = frames[i - 1], a = A(f, who), b = A(p, who); if (!a || !b || f.ball !== p.ball) { s0 = null; continue; }
  const still = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1e-3, f.t - p.t) < 0.3, inMid = Math.abs(a.y) < cy - 3; if (f.phase === 'done' && still && inMid) { if (s0 == null) s0 = f.t; if (f.t - s0 > 0.5 && !mid.find(m => m.ball === f.ball && m.who === who)) mid.push({ who, ball: f.ball, sc: f.sc, how: f.how, y: a.y, comp: f.comp }); } else s0 = null; } }
out.standingMidPitch = { n: mid.length, ex: mid.slice(0, 8) };
// 6. the non-striker backing up: his body against his crease (+ out of his ground, toward the striker) at the release and at the hit; the run start
const ns = { atRelease: [], atHit: [], startSpeed: [] };
for (let i = 1; i < frames.length; i++) { const f = frames[i], p = frames[i - 1], a = A(f, 'nonstriker'), b = A(p, 'nonstriker'); if (!a || !b || f.ball !== p.ball) continue;
  if (p.tick < f.rel && f.tick >= f.rel) ns.atRelease.push(+(cy - a.y).toFixed(2));
  if (f.hit != null && p.hit == null) ns.atHit.push(+(cy - a.y).toFixed(2));
  if (f.run && !p.run) ns.startSpeed.push(null);
  if (f.run && f.phase === 'hit') { const sp = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1e-3, f.t - p.t), lat = Math.abs(a.x - b.x) / Math.max(1e-3, f.t - p.t); if (f.t - frames.find(g => g.ball === f.ball && g.run).t < 0.35) ns.startSpeed.push(+lat.toFixed(2)); } }
out.nonStriker = { outAtReleaseMed: q(ns.atRelease, 0.5), outAtHitMed: q(ns.atHit, 0.5), lateralSlideAtStartMax: q(ns.startSpeed.filter(x => x != null), 1), lateralSlideAtStartMed: q(ns.startSpeed.filter(x => x != null), 0.5) };
// 7. the no-call balls: runs scored, and did either batter move?
const byBall = new Map(); for (const f of frames) { if (!byBall.has(f.ball)) byBall.set(f.ball, []); byBall.get(f.ball).push(f); }
const noCall = []; for (const [b, F] of byBall) { const last = F[F.length - 1]; if (F[0].sc !== 'none' || !F.some(f => f.hit != null) || !last.how) continue;   const st = A(F.find(f => f.hit != null), 'striker'), en = A(last, 'striker'); noCall.push({ ball: b, how: last.how, runs: last.runs, strikerMovedM: st && en ? +Math.abs(en.y - st.y).toFixed(1) : null, called: last.called }); }
out.noCall = noCall.slice(0, 12);
console.log(JSON.stringify(out, null, 1));
