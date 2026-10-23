// Sixes pacing bench: how long each part of a ball takes on screen, and whether the fielders and the bowler move at a believable pace.
// The game's own page in a throwaway headless Chrome (?demo), the demo innings driven with run calls (the actors bench's four scenarios),
// read every frame through window.__actorsDbg() (app3d.js) and the sim state. Per ball: new ball > release > hit (or the ball through) >
// dead ball > next ball, in real seconds. Per fielder: how far from his mark at the release, and how long after the dead ball he is back
// on it. Legs: the drawn ground speed over the clip's own speed at 1.45x (1.0 = the clip plays as authored; 2.0 = the legs cycle twice
// as fast, the fast-forward look). The bowler: the run-up's time and length.
// node tools/mechanics/sixes/pacing.mjs [--seconds 120] [--json out.json] [--url "index.html?demo"]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('seconds', 120), jsonAt = opt('json', null), page = opt('url', 'index.html?demo');

const DRIVER = `(() => {
  const SC = ['run2', 'goNo', 'noRun', 'greedy']; let ballN = -1, sc = null, tHit = null, lastGo = 0;
  const rec = window.__pace = { frames: [], marks: {} };
  const tick = now => { const G = window.__G, S = G && G.S;
    if (S && S !== rec.S) { rec.S = S; ballN++; sc = SC[ballN % SC.length]; tHit = null; rec.marks[ballN] = S.fielders.map(F => ({ n: F.n, x: F.x0, y: -F.y0 })); }
    if (S && S.hit && S.phase !== 'done' && window.__sixesSend) { if (tHit == null) tHit = now; const e = (now - tHit) / 1000, go = () => window.__sixesSend({ type: 'run', call: 'go' }), no = () => window.__sixesSend({ type: 'run', call: 'no' });
      if (sc === 'run2' && e > 0.1 && now - lastGo > 300) { go(); lastGo = now; }
      if (sc === 'goNo') { if (e > 0.1 && e < 0.2) go(); if (e > 0.75 && e < 0.85) no(); }
      if (sc === 'noRun' && e > 0.05 && e < 0.15) no();
      if (sc === 'greedy' && e > 0.1 && now - lastGo > 150) { go(); lastGo = now; } }
    const D = window.__actorsDbg && window.__actorsDbg();
    if (S && D && rec.frames.length < 40000) rec.frames.push({ t: +(now / 1000).toFixed(4), ball: ballN, phase: S.phase, rel: S.tick >= S.releaseTick, hit: !!S.hit, how: S.result ? S.result.how : null,
      a: D.actors.filter(a => a.who.startsWith('f:') || a.who === 'bowler').map(a => [a.who, a.x, a.y, a.clip, a.w, a.vis ? 1 : 0]) });
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })()`;

const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; };
function analyse(frames, marks, clipSpeed) {
  const balls = new Map(); for (const f of frames) { if (!balls.has(f.ball)) balls.set(f.ball, []); balls.get(f.ball).push(f); }
  const timeline = { runup: [], toHitOrThrough: [], deadAfter: [], doneToNext: [], cycle: [] }, offMark = [], backOnMark = [], bowler = { runupM: [], runupS: [] }, legs = {};
  const ids = [...balls.keys()].sort((a, b) => a - b);
  for (const b of ids) { const F = balls.get(b), next = balls.get(b + 1); if (!next || b === ids[0]) continue; // whole balls only
    const t0 = F[0].t, tRel = (F.find(f => f.rel) || {}).t, tHit = (F.find(f => f.hit) || {}).t, tDone = (F.find(f => f.phase === 'done') || {}).t, tNext = next[0].t;
    if (tRel == null || tDone == null) continue;
    timeline.runup.push(tRel - t0); timeline.toHitOrThrough.push((tHit ?? tDone) - tRel); timeline.deadAfter.push(tDone - (tHit ?? tDone)); timeline.doneToNext.push(tNext - tDone); timeline.cycle.push(tNext - t0);
    // at the release: how far each fielder is from his mark for this ball
    // (by index: the drawn rigs keep the names of the default field, the sim's fielder i is drawn by rig i whatever the preset)
    // visible fielders only (one hidden behind the camera is not placed, so his position is stale); his speed over the frame before
    const M = marks[b], ri = F.findIndex(f => f.rel), fr = F[ri], fp = F[ri - 1]; if (M && fr && fp) { const P = fp.a.filter(z => z[0].startsWith('f:')), dt = fr.t - fp.t;
      fr.a.filter(z => z[0].startsWith('f:')).forEach(([, x, y, , , vis], i) => { const m = M[i], p = P[i]; if (m && vis) offMark.push({ ball: b, who: m.n, d: Math.hypot(x - m.x, y - m.y), sp: p && dt > 0 ? Math.hypot(x - p[1], y - p[2]) / dt : 0 }); }); }
    // after the dead ball: how long until each fielder is within 0.3 m of his next mark (the next ball's marks)
    const M2 = marks[b + 1]; if (M2) { const after = F.filter(f => f.t >= tDone).concat(next); M2.forEach((k, i) => { const on = after.find(f => { const a = f.a.filter(z => z[0].startsWith('f:'))[i]; return a && Math.hypot(a[1] - k.x, a[2] - k.y) < 0.3; }); backOnMark.push(on ? on.t - tDone : Infinity); }); }
    // the bowler's run-up: path length from the ball's first frame to the release
    let L = 0; for (let i = 1; i < F.length && !F[i - 1].rel; i++) { const a = F[i - 1].a.find(z => z[0] === 'bowler'), c = F[i].a.find(z => z[0] === 'bowler'); if (a && c) L += Math.hypot(c[1] - a[1], c[2] - a[2]); }
    bowler.runupM.push(L); bowler.runupS.push(tRel - t0);
  }
  // legs: drawn speed over the clip's own speed, per clip, for visible steady gait frames
  for (let i = 1; i < frames.length; i++) { const A = frames[i - 1], B = frames[i], dt = B.t - A.t; if (dt <= 0 || dt > 0.05 || A.ball !== B.ball) continue;
    for (const b of B.a) { const a = A.a.find(z => z[0] === b[0]); if (!a || !b[5] || b[4] < 0.9 || !/^(walk|run|sprint)$/.test(b[3]) || !clipSpeed[b[3]]) continue;
      const sp = Math.hypot(b[1] - a[1], b[2] - a[2]) / dt; if (sp < 0.3) continue; (legs[b[3]] = legs[b[3]] || { sp: [], rate: [] }).sp.push(sp); legs[b[3]].rate.push(sp / (clipSpeed[b[3]] * 1.45)); } }
  const sum = a => ({ n: a.length, med: q(a, 0.5), p90: q(a, 0.9), max: a.length ? +Math.max(...a.filter(Number.isFinite)).toFixed(2) : null });
  return {
    balls: timeline.cycle.length,
    timeline: Object.fromEntries(Object.entries(timeline).map(([k, v]) => [k, sum(v)])),
    fieldersAtRelease: { far: offMark.filter(o => o.d > 0.5).length, moving: offMark.filter(o => o.sp > 1).length, running: offMark.filter(o => o.sp > 2.5).length, of: offMark.length, med: q(offMark.map(o => o.d), 0.5), p90: q(offMark.map(o => o.d), 0.9), max: offMark.length ? +Math.max(...offMark.map(o => o.d)).toFixed(2) : null, worst: offMark.sort((a, b) => b.d - a.d).slice(0, 5).map(o => `${o.who} ${o.d.toFixed(1)} m (ball ${o.ball})`) },
    backOnMark: { n: backOnMark.length, med: q(backOnMark.filter(Number.isFinite), 0.5), p90: q(backOnMark.filter(Number.isFinite), 0.9), never: backOnMark.filter(v => !Number.isFinite(v)).length },
    bowler: { runupS: sum(bowler.runupS), runupM: sum(bowler.runupM), speed: sum(bowler.runupM.map((m, i) => m / bowler.runupS[i])) },
    legs: Object.fromEntries(Object.entries(legs).map(([k, v]) => [k, { clipSpeed: +(clipSpeed[k] * 1.45).toFixed(2), speed: sum(v.sp), rate: sum(v.rate) }]))
  };
}

const srv = await serve(ROOT, {}), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/' + page);
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__actorsDbg && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  const clipSpeed = await ch.page.eval(`fetch('assets/scout/scout_anims.json').then(r => r.json()).then(m => Object.fromEntries(Object.entries(m.clips).filter(([, c]) => c.speed).map(([k, c]) => [k, c.speed])))`);
  await ch.page.eval(DRIVER);
  await new Promise(r => setTimeout(r, secs * 1000));
  const frames = JSON.parse(await ch.page.eval('JSON.stringify(window.__pace.frames)', 120000)), marks = await ch.page.eval('window.__pace.marks'); // one string: a plain value transfer of the frames timed out
  const res = analyse(frames, marks, clipSpeed); res.seconds = secs; res.page = page; res.pageErrors = ch.page.errors.slice(0, 3);
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
