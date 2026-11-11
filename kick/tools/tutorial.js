/* Scout Kick tutorial: find a seed for each lesson that a scripted run can pass, and print the aims (node kick/tools/tutorial.js [lesson] [fromSeed] [toSeed]).
   The search plays the frozen game the way a player would, trying the balls each lesson is about (a short ball, a switch, a through
   ball, a cross, a carry to the byline, a shot), with Wait where the lesson asks him to draw the press, up to the lesson's touches. */
const G = require('../moments.js'), RU = require('../rules.js'), TU = require('../tutorial.js'), { hyp } = G;
const r2 = v => Math.round(v * 100) / 100;
function state(M, aims) { return TU.runWith ? TU.runWith(M, aims) : null; }
function opts(M, res, wait) { const T = res.T, w = (res.dec.length ? TU.waitAt(M, res.ev, res.h, T) - T : 0) + (wait || 0); return G.options(M, T + w + .3, res.ev, res.h); }
const passTo = (E, o, type, wait) => ({ dx: r2(o.target[0] - E.B[0]), dz: r2(o.target[1] - E.B[1]), type, wait });
const PLAN = {
  press: { depth: 3, tries(M, res, k) { const E = opts(M, res); return E.list.filter(o => o.kind === 'pass' && !o.offside && o.p > .4 && hyp(o.target[0] - E.B[0], o.target[1] - E.B[1]) < 34).sort((a, b) => b.target[1] - a.target[1]).slice(0, 4).flatMap(o => o.target[1] > E.B[1] + 8 ? [passTo(E, o, 'ground'), passTo(E, o, 'through')] : [passTo(E, o, 'ground')]); } },
  switch: { depth: 2, tries(M, res, k) { const out = []; for (const wait of [0, .5, 1]) { const E = opts(M, res, wait); E.list.filter(o => o.kind === 'pass' && !o.offside && Math.abs(o.target[0] - E.B[0]) > 22).sort((a, b) => b.p - a.p).slice(0, 2).forEach(o => { out.push(passTo(E, o, 'lofted', wait)); out.push(passTo(E, o, 'driven', wait)); }); }
    if (k === 0) { const E = opts(M, res); E.list.filter(o => o.kind === 'pass' && !o.offside && o.p > .6 && Math.abs(o.target[0] - E.B[0]) < 18).sort((a, b) => b.p - a.p).slice(0, 2).forEach(o => out.push(passTo(E, o, 'ground'))); } return out; } },
  thirdman: { depth: 2, tries(M, res, k) { const E = opts(M, res); if (k === 0) return E.list.filter(o => o.kind === 'pass' && !o.offside && o.p > .6 && hyp(o.target[0] - E.B[0], o.target[1] - E.B[1]) < 18).sort((a, b) => b.p - a.p).slice(0, 4).map(o => passTo(E, o, 'ground'));
    return E.list.filter(o => o.kind === 'pass' && !o.offside && o.target[1] > E.B[1] + 6).sort((a, b) => b.value - a.value).slice(0, 4).flatMap(o => [passTo(E, o, 'through'), passTo(E, o, 'ground')]); } },
  through: { depth: 1, tries(M, res, k) { const E = opts(M, res), out = []; E.list.filter(o => o.kind === 'pass' && !o.offside && o.target[1] > E.B[1] + 8).sort((a, b) => b.value - a.value).slice(0, 4).forEach(o => { out.push(passTo(E, o, 'through')); out.push(Object.assign(passTo(E, o, 'through'), { dz: r2(o.target[1] - E.B[1] + 4) })); }); return out; } },
  cross: { depth: 2, tries(M, res, k) { const E = opts(M, res), out = []; E.list.filter(o => o.kind === 'pass' && !o.offside && Math.abs(o.target[0]) < 14 && o.target[1] > -18).forEach(o => { for (const t of ['lofted', 'driven', 'chip']) out.push(passTo(E, o, t)); });
    for (const [x, z] of [[-6, -7], [0, -9], [5, -6], [-3, -12]]) for (const t of ['lofted', 'driven']) out.push({ dx: r2(x * Math.sign(-E.B[0] || 1) - E.B[0]), dz: r2(z - E.B[1]), type: t });
    if (k === 0) out.push({ dx: r2(-Math.sign(E.B[0]) * 1), dz: 9, type: 'carry' }); return out; } },
  draw: { depth: 2, tries(M, res, k) { const E = opts(M, res), B = E.B; if (k === 0) return [[0, 10], [-.3, 12], [.3, 8], [0, 6]].map(([u, d]) => ({ dx: r2(-B[0] * u * .3 + u * 4), dz: d, type: 'carry' }));
    return E.list.filter(o => o.kind === 'pass' && !o.offside && o.target[1] > B[1] + 3).sort((a, b) => b.value - a.value).slice(0, 3).flatMap(o => [passTo(E, o, 'through'), passTo(E, o, 'ground')]); } },
  shot: { depth: 3, tries(M, res, k) { const E = opts(M, res), B = E.B, out = []; if (hyp(B[0], B[1]) < 18) for (const x of [2.7, -2.7, 1.8, -1.8]) out.push({ dx: r2(x - B[0]), dz: r2(1 - B[1]), type: 'shot' });
    E.list.filter(o => o.kind === 'pass' && !o.offside && hyp(o.target[0], o.target[1]) < 17).sort((a, b) => b.value - a.value).slice(0, 3).forEach(o => out.push(passTo(E, o, 'ground'), passTo(E, o, 'through')));
    out.push({ dx: r2(-B[0] * .3), dz: 8, type: 'carry' }); return out; } } };
function runWith(M, sc, aims) { const lines = []; let res = RU.play(M, []), J = TU.judge(sc, M, res);
  for (const a of aims) { if (J.state !== 'open') break; const w = lines.length ? TU.waitAt(M, res.ev, res.h, res.T) - res.T : 0;
    lines.push({ aim: { dx: a.dx, dz: a.dz, curve: 0, type: a.type }, t: Math.round((w + (a.wait || 0) + .3) * 10) / 10, hold: .3 }); res = RU.play(M, lines); J = TU.judge(sc, M, res); } return { res, J }; }
function solve(i, seed, cap) { const sc = TU.LESSONS[i], P = PLAN[sc.id], M = G.make(seed, { phase: sc.phase, difficulty: sc.diff }); let n = 0;
  const go = (aims, r) => { if (r.J.state === 'pass') return aims; if (r.J.state !== 'open' || aims.length >= P.depth || n > cap) return null;
    for (const a of P.tries(M, r.res, aims.length)) { n++; const nx = aims.concat([a]), r2 = runWith(M, sc, nx), s = go(nx, r2); if (s) return s; } return null; };
  return go([], runWith(M, sc, [])); }
if (require.main === module) { const only = process.argv[2], a = +(process.argv[3] || 1), b = +(process.argv[4] || 20), cap = +(process.env.CAP || 60);
  TU.LESSONS.forEach((sc, i) => { if (only && only !== sc.id) return; for (let s = a; s <= b; s++) { const t0 = Date.now(), sol = solve(i, s, cap); console.log(sc.id, 'seed', s, sol ? JSON.stringify(sol) : 'none', (Date.now() - t0) + 'ms'); if (sol && !process.env.ALL) break; } }); }
module.exports = { solve, PLAN, runWith };
