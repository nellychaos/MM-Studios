// v23 tutorial: noisy-human mastery rates (v26: footwork = weight + A/D shuffle per lesson). Same human model and input pipeline as qa_exec.js (pointer trace → ShotInput → hips → sim),
// bowled the tutorial's mastery balls in Nets. Per lesson: % of balls passed and % of simulated players who reach 8/10 within 30 balls.
import { LESSONS, deliveryFor, evaluateBall, masteryOf, PASS } from './ui/tutorial.js';
const Q = require('../qa_tutorial_core.js'), SI = require('../shotinput.js'), Sim = require('../sim.js');
// v26: the lesson's FOOTWORK as key presses — weight (W/S held from just before release) + the A/D shuffle: a tap = one step at the
// bowler's trigger, a hold = across / away further — then the noisy drag. hips open = A, closed = D. Lofted lessons hold Shift.
const SH = L => { const d = L.demo, k = {}; if (L.foot) k[L.foot === 'front' ? 'w' : 's'] = [-0.05, 0.2];
  if (L.hips === 'open' || L.hips === 'closed') k[L.hips === 'open' ? 'a' : 'd'] = L.move === 'hold' ? [-0.35, 0.15, 1] : [-0.2, -0.12, 1];
  return { aim: d.aim === 180 ? 170 : d.aim, px: d.px, keys: k, loft: !!L.loft }; };
const tier = process.argv[2] || 'beginner', P = +(process.argv[3] || 40), MAXB = 30, rows = [];
for (const L of LESSONS) { if (L.cell === 'leave') continue; let balls = 0, pass = 0, mastered = 0, toM = [];
  for (let p = 1; p <= P; p++) { const res = []; let got = 0;
    for (let n = 0; n < MAXB; n++) { const spec = deliveryFor(L.id, 'master', n, p), seed = p * 1000 + n;
      const S = Q.playOne(L.id, tier, seed, { sh: SH(L), spec, raw: true }); const r = evaluateBall(S, L, SI, spec, Sim); res.push(r); balls++; if (r.pass) pass++;
      if (!got && masteryOf(res).mastered) { got = n + 1; } }
    if (got) { mastered++; toM.push(got); } }
  toM.sort((a, b) => a - b); rows.push({ lesson: L.name, ballPass: Math.round(pass / balls * 100), mastered: Math.round(mastered / P * 100), medianBalls: toM.length ? toM[toM.length >> 1] : null }); }
console.log(`tutorial noisy-human @${tier}: ${P} players × ${MAXB} mastery balls (need ${PASS.need}/${PASS.of})`);
for (const r of rows) console.log(r.lesson.padEnd(18), `ball pass ${String(r.ballPass).padStart(3)}%  mastered ${String(r.mastered).padStart(3)}%  median balls ${r.medianBalls ?? '–'}`);
require('fs').writeFileSync(`shots/tutorial/noisy_${tier}.json`, JSON.stringify(rows, null, 1));
