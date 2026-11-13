// Scout Swing drops survey (swing-drops, 2026-11-13): node tools/swing/drops-survey.mjs [--holes id,id] [--json out.json] [--md out.md]
// For every hole (all courses, retired ones too), the old drop (sim.js backOff, the rule before rules.js DROPS_FROM) and the new clean drop
// (rules.js dropAt) from many reference points within 45 m of the line of play: every water edge (the ball crossed into the water there) and every unplayable spot (a
// face over 45 %, a drop-off, a trunk). Each drop is graded with the clean-spot test (rules.js dropCheck) and the reasons it fails.
// A hole is listed as poor when a new drop falls back to the line or to stroke and distance, or (not in a drop zone) lands more than 25 m
// from where the ball went in.
// Takes ~/.mms-heavy.lock (one heavy job at a time, REGRESSION.md).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { heavyLock } from '../regress/lock.mjs';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HO = require(path.join(ROOT, 'golf-v3/holes.js')), RU = require(path.join(ROOT, 'golf-v3/rules.js'));
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('--holes') ? arg('--holes').split(',') : null, FAR = 25, MAXW = 80, MAXU = 40;
const release = await heavyLock('swing-drops survey');
const t0 = Date.now(), D = RU.DROP;
// the old water drop (sim.js backOff, copied: it is not exported): walk from E toward where the stroke came from to dry ground, then 2 m more
function oldDrop(H, p, from) { let x = p[0], y = p[1]; const dx = from[0] - x, dy = from[1] - y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  const rel = !!(H.spec && H.spec.relief), bad = (x, y) => !H.inBounds(x, y) || H.surf(x, y) === 'water' || H.surf(x, y) === 'ob' || (rel && (q => q[0] * q[0] + q[1] * q[1])(H.grad(x, y)) > .2025);
  for (let i = 0; i < 400 && bad(x, y); i++) { x += dx / d; y += dy / d; }
  const q = [x + dx / d * 2, y + dy / d * 2]; return !bad(q[0], q[1]) ? q : !bad(x, y) ? [x, y] : [from[0], from[1]]; }
// why a spot is not clean (the rules.js dropCheck tests, named)
const RING = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]);
function why(H, x, y) { const out = [], s = H.surf(x, y), g = H.grad(x, y), z = H.h(x, y), sl = Math.sqrt(g[0] * g[0] + g[1] * g[1]);
  if (!(H.inBounds(x - D.edge, y - D.edge) && H.inBounds(x + D.edge, y + D.edge))) out.push('edge');
  if (RU.DROP_SURF[s] == null) out.push(s);
  if (sl > D.slope) out.push(`slope ${Math.round(sl * 100)}%`);
  let wet = false, stance = 0, lip = 0;
  for (const [ux, uy] of RING) { const sx = x + ux * D.stance, sy = y + uy * D.stance, ss = H.surf(sx, sy); stance = Math.max(stance, Math.abs(H.h(sx, sy) - z)); if (ss === 'water' || ss === 'bunker' || ss === 'pot') wet = true;
    if (H.surf(x + ux * D.water, y + uy * D.water) === 'water' || H.surf(x + ux * D.water / 2, y + uy * D.water / 2) === 'water') wet = true;
    lip = Math.max(lip, Math.abs(H.h(x + ux * D.lip, y + uy * D.lip) - z)); }
  if (wet) out.push('water or sand by the feet'); if (stance > D.rise) out.push(`stance ${stance.toFixed(1)} m`); if (lip > D.lipRise) out.push(`bank ${lip.toFixed(1)} m`);
  for (const dx of [-5, 0, 5]) for (const dy of [-5, 0, 5]) for (const t of H.treesNear(x + dx, y + dy)) { const r = D.trunk + D.crown * t[2]; if ((t[0] - x) ** 2 + (t[1] - y) ** 2 < r * r && !out.includes('tree')) out.push('tree'); }
  return out; }
const holes = HO.SPECS.filter(s => !only || only.includes(s.id)), rows = [];
// in play: within PLAY m of the line of play (the tee, every fairway line, the cup) and not behind the tee; a beach far down the coast or the
// woods behind the tee is never where a ball goes in
const PLAY = 45, segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const inPlay = (S, p) => { const L = [S.tee, ...S.fair.flatMap(f => f.pts), S.cup]; let d = Infinity; for (let i = 1; i < L.length; i++) d = Math.min(d, segD(p, L[i - 1], L[i])); const v = [S.cup[0] - S.tee[0], S.cup[1] - S.tee[1]], vl = Math.hypot(...v); return d <= PLAY && ((p[0] - S.tee[0]) * v[0] + (p[1] - S.tee[1]) * v[1]) / vl > 10; };
for (const S of holes) { const H = HO.hole(S.id), [X0, X1, Y0, Y1] = S.bounds, W = [], U = [];
  for (let y = Y0 + 1; y < Y1; y += 2) for (let x = X0 + 1; x < X1; x += 2) { const s = H.surf(x, y); if (s === 'water' || s === 'ob' || !inPlay(S, [x, y])) continue;
    if ([[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dy]) => H.surf(x + dx, y + dy) === 'water')) W.push([x, y]); else if (RU.unplayable(H, [x, y])) U.push([x, y]); }
  const pick = (L, n) => L.length <= n ? L : Array.from({ length: n }, (_, i) => L[Math.floor(i * L.length / n)]);
  const row = { id: S.id, course: S.course, par: S.par, retired: !!S.retired, relief: !!S.relief, water: W.length, unplay: U.length, cases: [] };
  for (const [kind, L] of [['water', pick(W, MAXW)], ['unplayable', pick(U, MAXU)]]) for (const E of L) {
    const nd = RU.dropAt(H, E, H.tee), od = kind === 'water' ? oldDrop(H, E, H.tee) : E, dist = Math.sqrt((nd.at[0] - E[0]) ** 2 + (nd.at[1] - E[1]) ** 2);
    row.cases.push({ kind, E, old: od.map(v => +v.toFixed(2)), oldWhy: why(H, od[0], od[1]), now: nd.at.map(v => +v.toFixed(2)), how: nd.kind, dist: +dist.toFixed(1), nowWhy: nd.kind === 'back' ? [] : why(H, nd.at[0], nd.at[1]) }); }
  const C = row.cases; row.oldBad = C.filter(c => c.oldWhy.length).length; row.newBad = C.filter(c => c.nowWhy.length).length;
  row.kinds = C.reduce((a, c) => (a[c.how] = (a[c.how] || 0) + 1, a), {}); row.far = C.filter(c => c.how === 'near' && c.dist > FAR).length; row.maxDist = C.reduce((m, c) => c.how === 'near' ? Math.max(m, c.dist) : m, 0);
  row.poor = C.filter(c => c.how === 'line' || c.how === 'back' || (c.how === 'near' && c.dist > FAR)).length; // a drop zone is chosen by hand, so it is never poor
  rows.push(row); console.log(`${S.id.padEnd(9)} ${S.course.padEnd(9)} water edge ${String(W.length).padStart(4)} unplayable ${String(U.length).padStart(4)} | tested ${String(C.length).padStart(3)} | old drop not clean ${String(row.oldBad).padStart(3)} | new: ${JSON.stringify(row.kinds)} not clean ${row.newBad}, over ${FAR} m ${row.far}, max ${row.maxDist} m${row.poor ? '  POOR ' + row.poor : ''}`); }
release();
const sum = k => rows.reduce((a, r) => a + r[k], 0), N = rows.reduce((a, r) => a + r.cases.length, 0);
console.log(`\n${rows.length} holes, ${N} drops tested in ${((Date.now() - t0) / 1000).toFixed(0)} s. Old drop not clean: ${sum('oldBad')}. New drop not clean: ${sum('newBad')}. Poor (line, stroke and distance or over ${FAR} m): ${sum('poor')}`);
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(rows));
if (arg('--md')) { const reasons = (L, k) => { const m = {}; for (const c of L) for (const w of c[k]) { const key = w.replace(/[\d.]+ ?(%|m)/, 'X$1'); m[key] = (m[key] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w} ${n}`).join(', '); };
  fs.writeFileSync(arg('--md'), `# Scout Swing drops survey\n\n${rows.length} holes, ${N} drops tested (every water edge and unplayable spot, up to ${MAXW} and ${MAXU} a hole). Old = sim.js backOff (before ${RU.DROPS_FROM}), new = rules.js dropAt.\n\n| Hole | Course | Water edge | Unplayable | Tested | Old not clean | New not clean | New kinds | Over ${FAR} m | Max m | Poor |\n|---|---|---|---|---|---|---|---|---|---|---|\n` +
    rows.map(r => `| ${r.id}${r.retired ? ' (retired)' : ''} | ${r.course} | ${r.water} | ${r.unplay} | ${r.cases.length} | ${r.oldBad} | ${r.newBad} | ${Object.entries(r.kinds).map(([k, v]) => k + ' ' + v).join(', ')} | ${r.far} | ${r.maxDist} | ${r.poor} |`).join('\n') +
    `\n\nWhy the old drops are not clean: ${reasons(rows.flatMap(r => r.cases), 'oldWhy')}.\n\nWhy the new drops are not clean: ${reasons(rows.flatMap(r => r.cases), 'nowWhy') || 'none'}.\n`); }
