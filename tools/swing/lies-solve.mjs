// Scout Swing lies, the effect on play (swing-lie, 2026-11-16): node tools/swing/lies-solve.mjs [--n 4] [--skills median,novice]
// The difficulty harness's golfers (tools/difficulty/swing.js) play every hole of the live pool at Amateur, once with the old lie (lie
// version 1) and once with the lie at the ball (version 2), on the same day, with the same golfer seeds. Prints strokes to par per hole
// (mean), by course, and how often each lie kind and slope effect came up. Takes ~/.mms-heavy.lock (a solver run, REGRESSION.md).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { heavyLock } from '../regress/lock.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), require = createRequire(import.meta.url);
const RU = require(path.join(ROOT, 'golf-v3/rules.js')), HO = require(path.join(ROOT, 'golf-v3/holes.js')), SWB = require(path.join(ROOT, 'tools/difficulty/swing.js'));
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const N = +opt('n', 4), SKILLS = opt('skills', 'median,novice').split(','), KEY = opt('day', '2026-11-30'), ids = HO.poolFor(KEY).ids;
const release = await heavyLock('swing-lie solver');
const t0 = Date.now(), res = {};
try {
  for (const skill of SKILLS) for (const v of [1, 2]) { const R0 = Object.assign(RU.round(KEY, 'daily'), { level: 'intermediate', liesV: v }), T = { n: 0, sum: 0, picked: 0, course: {}, kinds: {}, shots: 0, slope: 0 };
    for (const id of ids) { const H = HO.hole(id), c = H.spec.course;
      for (let s = 1; s <= N; s++) { const P = SWB.golfer(skill, s * 101 + RU.hash(id) % 997, 'intermediate'); let st = RU.start(id);
        while (!st.done) { const e = Object.assign(SWB.shot(R0, id, st, P, 1), { hole: 1, tick: 0, type: 'stroke' }); st = RU.stroke(R0, id, st, e);
          if (e.club !== 'P') { T.shots++; const k = st.last.lieKind || 'clean'; T.kinds[k] = (T.kinds[k] || 0) + 1; const sl = st.last.launch && st.last.launch.slope; if (sl && (Math.abs(sl.up) > .03 || Math.abs(sl.side) > .03)) T.slope++; } }
        const d = st.strokes - H.par; T.n++; T.sum += d; if (st.picked) T.picked++; const C = T.course[c] = T.course[c] || { n: 0, sum: 0 }; C.n++; C.sum += d; } }
    res[skill + v] = T; process.stderr.write(`${skill} v${v} ${((Date.now() - t0) / 1000).toFixed(0)} s\n`); }
} finally { release(); }
const f = x => (x >= 0 ? '+' : '') + x.toFixed(3);
console.log(`\n${ids.length} holes x ${N} golfers per skill at Amateur, day ${KEY} (the same seeds on both lies)\n`);
console.log('| Golfer | Old lie (to par per hole) | New lie | Change | Picked up (old, new) |'); console.log('|---|---|---|---|---|');
for (const sk of SKILLS) { const a = res[sk + 1], b = res[sk + 2]; console.log(`| ${sk} | ${f(a.sum / a.n)} | ${f(b.sum / b.n)} | ${f(b.sum / b.n - a.sum / a.n)} | ${a.picked}, ${b.picked} |`); }
console.log('\n| Golfer | Course | Old | New | Change |'); console.log('|---|---|---|---|---|');
for (const sk of SKILLS) for (const c of Object.keys(res[sk + 1].course)) { const a = res[sk + 1].course[c], b = res[sk + 2].course[c]; console.log(`| ${sk} | ${c} | ${f(a.sum / a.n)} | ${f(b.sum / b.n)} | ${f(b.sum / b.n - a.sum / a.n)} |`); }
console.log('\nLie kinds of the full shots (old lie; new lie), and new-lie shots with a slope over 3 % at the ball:');
for (const sk of SKILLS) { const a = res[sk + 1], b = res[sk + 2], p = (T, k) => (100 * (T.kinds[k] || 0) / T.shots).toFixed(1) + '%';
  console.log(`  ${sk}: ${Object.keys(a.kinds).map(k => k + ' ' + p(a, k)).join(', ')}; ${Object.keys(b.kinds).map(k => k + ' ' + p(b, k)).join(', ')}; slope ${(100 * b.slope / b.shots).toFixed(1)}% of ${b.shots} shots`); }
