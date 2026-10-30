// v23 Nets tutorial headless test: every lesson ball arrives where the spec says; a scripted ideal input masters each lesson
// on the real sim (varied mastery balls); a bad input fails. `node src/tutorial.test.js` (npm test), or bundled by build.sh (esbuild):
// ES imports only, so both load it (Node and esbuild both import the CommonJS sim files)
import { LESSONS, DELIVERIES, deliveryFor, netsPickOf, evaluateBall, masteryOf, PASS, TIERS, lessonChip, nextAfterDone } from './ui/tutorial.js';
import fs from 'node:fs';
import C0 from '../config.js';
import Sim from '../sim.js';
import SI from '../shotinput.js';
C0.batting.model = 1; // v32 (BATTING.md 3b): the Nets lessons and the first match still teach the model 1 controls (footwork + drag), so they run on model 1
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
// Nelson 2026-10-23: "halfway through mastery for cover drive, finished it, then it went to 6/6 rather than allowing me to progress"
{ const pass = n => Array.from({ length: n }, () => ({ pass: true })), half = { i: 1, stage: 'master', n: 5, res: pass(5) }, done = { i: 1, stage: 'done', n: 10, res: pass(10) };
  ok(lessonChip(half, 'Cover') === 'Cover 5/' + PASS.need, 'mastery half done shows its own count (' + lessonChip(half, 'Cover') + ')');
  ok(/mastered/.test(lessonChip(done, 'Cover')) && !/6\/6/.test(lessonChip(done, 'Cover')), 'a filled mastery shows mastered, not the practice count 6/6 (' + lessonChip(done, 'Cover') + ')');
  ok(nextAfterDone(done, LESSONS.length) === 2, 'a finished lesson leads to the next lesson');
  ok(nextAfterDone({ i: LESSONS.length - 1, stage: 'done', res: [] }, LESSONS.length) === null && nextAfterDone({ i: 0, stage: 'done', res: [], order: [1, 2] }, LESSONS.length) === null, 'after the last lesson or the exam: the lesson list');
  ok(/done/.test(lessonChip({ i: 0, stage: 'done', n: 6, res: pass(6), order: [0] }, 'X')), 'a finished exam shows done, not 6/6'); }
const CN = Sim.applyVenue(C0, 'nets');
const SH = { fdef: { hx: 1, aim: 170, spd: 0.12 }, bdef: { hx: -1, aim: 0, spd: 0.2 }, straight: { hx: 1, aim: 3, spd: 0.85 }, cover: { hx: 1, aim: 50, spd: 0.85 }, ondrive: { hx: 1, aim: -25, spd: 0.8 },
  flick: { hx: 1, aim: -65, spd: 0.7 }, cut: { hx: -0.7, aim: 92, spd: 0.85 }, latecut: { hx: -0.6, aim: 132, spd: 0.65 }, fcut: { hx: 0.6, aim: 95, spd: 0.8 }, pull: { hx: -1, aim: -88, spd: 0.9 }, hook: { hx: -1, aim: -132, spd: 0.9 },
  bpunch: { hx: -0.8, aim: 35, spd: 0.65 }, glance: { hx: 1, aim: -140, spd: 0.5 }, slog: { hx: 0.8, aim: 55, spd: 1, loft: 1 } };
// v26 footwork of a lesson as the shuffle value: tap = one step (stepHz), hold = the limit; A (open) negative, D (closed) positive
const fzOf = (L, C) => { const F = C.footwork, st = L.move === 'hold' ? F.limit : F.stepHz; return L.hips === 'open' ? -st : L.hips === 'closed' ? st : 0; };
const cfg = (spec, tier) => { const C = { ...CN, netsPick: netsPickOf(CN, spec) }; C.assistLevel = C.assist.tier[tier]; return C; };
export function arrival(spec) { const C = cfg(spec, 'beginner'), S = Sim.create(C, 7, 'machine'), yb = C.stumpsY - 1.0, o = {};
  while (S.tick < 10 * C.hz && S.phase !== 'done') { const y0 = S.ball.y; Sim.step(S); if (y0 < yb && S.ball.y >= yb) o.bat = { x: S.ball.x, z: S.ball.z }; if (y0 < C.stumpsY && S.ball.y >= C.stumpsY) { o.stumps = { x: S.ball.x, z: S.ball.z }; break; } }
  if (!o.bat) { // a straight full ball hits the pad first: extrapolate the measured path to 1 m in front (ballistic, after the bounce)
    const S2 = Sim.create(C, 7, 'machine'); S2.bat.hx = -1; let last = null; while (S2.tick < 10 * C.hz && S2.phase !== 'done' && S2.ball.y < yb - 0.3) { Sim.step(S2); last = { ...S2.ball }; }
    const t = (yb - last.y) / last.vy; o.bat = { x: last.x + last.vx * t, z: last.z + last.vz * t - 0.5 * 9.81 * t * t }; o.extrap = true; }
  return { ...o, S }; }
function play(L, spec, tier, seed, bad) {
  const C = cfg(spec, tier), sh = SH[L.id], hz0 = C.hz;
  const S = Sim.create(C, seed, 'machine'); const rel = S.releaseTick || Math.round(C.runupS * hz0);
  if (L.cell === 'leave') { const evs = bad ? [{ tick: 0, type: 'hips', hx: 1, hz: 0 }] : [{ tick: rel + 10, type: 'leave' }];
    let k = 0; if (bad) { // play a drive at it on time
      const T = Sim.create(C, seed, 'machine'); T.bat.hx = 1; const py = C.stumpsY - Sim.planeDist(C, 1); let ct = null; while (T.tick < 10 * hz0 && T.phase !== 'done') { const y0 = T.ball.y; Sim.step(T); if (y0 < py && T.ball.y >= py) { ct = T.tick; break; } }
      evs.push({ tick: Math.round((ct || rel + 150) - Sim.swingDur(C, 0.85, Sim.batKit(C)) * hz0), type: 'swing', ax: Math.sin(0.5), ay: -Math.cos(0.5), speed: 0.85, loft: 0 }); }
    while (S.phase !== 'done' && S.tick < 30 * hz0) { while (k < evs.length && evs[k].tick <= S.tick) Sim.input(S, evs[k++]); Sim.step(S); } return S; }
  const B = bad === true ? 'all' : bad || '', has = k => B === 'all' || B === k; const aim = has('aim') ? (sh.aim >= 0 ? -60 : 60) : sh.aim, ax = Math.sin(aim * Math.PI / 180), ay = -Math.cos(aim * Math.PI / 180), hx = has('foot') ? -sh.hx || -1 : sh.hx, lateMs = has('late') ? 60 : 0;
  const fz0 = fzOf(L, C), fz = has('hips') ? (fz0 ? 0 : (sh.aim >= 0 ? 0.4 : -0.4)) : fz0, loft = sh.loft || 0; // 'hips' fault: no shuffle (or a shuffle the wrong way for a square-on stroke)
  const gram = Sim.grammar(C, hx, fz, ax, ay, sh.spd, loft, fz), swp = { ax, ay, gram, open: fz, hz: fz };
  const T = Sim.create(C, seed, 'machine'); T.bat.hx = hx; const py = C.stumpsY - Sim.planeDist(C, hx, swp); let ct = null; while (T.tick < 10 * hz0 && T.phase !== 'done') { const y0 = T.ball.y; Sim.step(T); if (y0 < py && T.ball.y >= py) { ct = { tick: T.tick, x: T.ball.x }; break; } }
  const dur = Sim.swingDur(C, sh.spd, Sim.batKit(C));
  const evs = [{ tick: 0, type: 'hips', hx, hz: fz, open: fz }]; // footwork from guard (no oracle line-up): the lesson ball must suit the stroke
  evs.push({ tick: Math.max(rel + 1, Math.round((ct ? ct.tick : rel + 150) - dur * hz0 + lateMs / 1000 * hz0)), type: 'swing', ax, ay, speed: sh.spd, loft });
  let k = 0; while (S.phase !== 'done' && S.tick < 30 * hz0) { while (k < evs.length && evs[k].tick <= S.tick) Sim.input(S, evs[k++]); Sim.step(S); } return S; }
export { play }; if (!process.env.PROBE) {
console.log('-- v23 tutorial: deliveries arrive where the spec says --');
for (const id in DELIVERIES) DELIVERIES[id].forEach((d, j) => { const a = arrival(d), b = a.bat, inR = (v, r) => v >= r[0] && v <= r[1];
  ok(inR(b.x, d.arrive.x) && inR(b.z, d.arrive.z) && (d.stumpsZ == null || (a.stumps && a.stumps.z >= d.stumpsZ)), `${id}#${j} ${d.label}: at the batter x ${b.x.toFixed(2)} m, height ${b.z.toFixed(2)} m${a.extrap ? ' (extrapolated past the pad)' : ''}${a.stumps ? `, at stumps ${a.stumps.z.toFixed(2)} m` : ''}`);
  const NP = a.S.d; ok(Math.abs(NP.xT - d.line) < 1e-9 && Math.abs(NP.bounceY - (CN.stumpsY - d.len)) < 1e-9 && Math.abs(NP.vy0 - d.kmh / 3.6) < 1e-9, `${id}#${j} bowled exactly (line ${d.line}, length ${d.len} m, ${d.kmh} km/h)`); });
console.log('-- v23 tutorial: mastery bar on real sim outcomes --');
const out = {};
for (const tier of ['beginner', 'elite']) for (const L of LESSONS) { const good = [], badR = [];
  for (let n = 0; n < PASS.of; n++) { const spec = deliveryFor(L.id, 'master', n, 3); good.push(evaluateBall(play(L, spec, tier, 100 + n, false), L, SI, spec, Sim)); badR.push(evaluateBall(play(L, spec, tier, 100 + n, true), L, SI, spec, Sim)); }
  const mg = masteryOf(good), mb = masteryOf(badR); out[L.id + ':' + tier] = [mg.n, mb.n];
  if (tier === 'beginner' || true) { ok(mg.mastered, `${L.id} @${tier}: ideal input masters (${mg.n}/${PASS.of}) ${mg.mastered ? '' : JSON.stringify(good.filter(r => !r.pass).slice(0, 2).map(r => [r.detected, r.contact, r.timingMs, r.dir, r.footOk, r.how]))}`);
    ok(!mb.mastered, `${L.id} @${tier}: bad input fails (${mb.n}/${PASS.of}) — e.g. "${badR[0].tip}"`); }
  if (L.cell !== 'leave') for (const f of (L.block || tier === 'beginner' /* v24: Beginner's full assist forgives 60 ms by design; timing is still graded at Elite */ ? ['aim', 'foot'] : ['late', 'aim', 'foot']).concat(L.hips ? ['hips'] : [])) { const R = []; for (let n = 0; n < PASS.of; n++) { const spec = deliveryFor(L.id, 'master', n, 3); R.push(evaluateBall(play(L, spec, tier, 100 + n, f), L, SI, spec, Sim)); }
    const m = masteryOf(R); out[L.id + ':' + tier + ':' + f] = m.n; ok(!m.mastered, `${L.id} @${tier}: single fault "${f === 'late' ? '60 ms late' : f === 'aim' ? 'wrong drag direction' : f === 'hips' ? 'wrong shuffle (hips)' : 'wrong foot'}" fails (${m.n}/${PASS.of}) — "${R[0].tip}"`); } }
if (fs.existsSync('shots/tutorial')) fs.writeFileSync('shots/tutorial/mastery_table.json', JSON.stringify(out, null, 1)); // the QA table, where the QA folder exists (not in git)
}
if (!process.env.PROBE) console.log(fails ? `\n${fails} TUTORIAL FAILED` : '\nTUTORIAL ALL PASS'); if (fails && !process.env.PROBE) process.exit(1);
