// Scout Kick solver: searches drawn lines (straight and bent, drawn fast or slow) to the goal and into each teammate's run.
// The tests use it to prove every level and every daily can be scored. Node only.
const SIM = require('./sim.js'), RU = require('./rules.js');
function bez(a, c, b, n = 20) { const o = []; for (let i = 0; i <= n; i++) { const u = i / n; o.push([(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * c[1] + u * u * b[1]]); } return o; }
function lines(from, to, speeds) { const out = [], dx = to[0] - from[0], dz = to[1] - from[1], d = Math.hypot(dx, dz), nx = -dz / d, nz = dx / d;
  for (const b of [0, -.15, .15, -.3, .3]) { const c = [(from[0] + to[0]) / 2 + nx * b * d, (from[1] + to[1]) / 2 + nz * b * d], pts = bez(from, c, to); let arc = 0; for (let i = 1; i < pts.length; i++) arc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    for (const vd of speeds) out.push({ pts: pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]), ms: Math.round(arc / vd * 1000) }); } return out; }
const GOALS = [-3.2, -2.6, 2.6, 3.2, -1.5, 1.5, 0].map(x => [x, 1]);
function solve(lv, wind, o = {}) { let best = null, tries = 0; const budget = o.budget || 4000;
  const consider = (ls) => { const r = RU.run(lv, ls, { wind }); if (r.goal && (!best || r.stars > best.r.stars || r.stars === best.r.stars && r.touches < best.r.touches)) best = { lines: ls, r }; return r; };
  function go(ls, depth) { if (best && best.r.stars === 3 || tries > budget) return; const st = RU.run(lv, ls, { wind }), last = st.steps[st.steps.length - 1]; if (ls.length && (!last || last.kind !== 'pass')) return;
    const from = last ? last.at : lv.ball, mates = last ? last.mates : [...lv.mates.map(m => [m[0] + m[2], m[1] + m[3]]), ...(lv.run ? [[lv.ball[0] + lv.run[0], lv.ball[1] + lv.run[1]]] : [])];
    for (const g of GOALS) for (const l of lines(from, g, [45, 30, 20, 6])) { tries++; consider([...ls, l]); if (best && best.r.stars === 3) return; }
    if (depth <= 1) return;
    mates.forEach((m, i) => { if (last && i === last.to) return; for (const l of lines(from, m, [24, 16, 9, 5])) { tries++; const r = RU.run(lv, [...ls, l], { wind }), s = r.steps[r.steps.length - 1]; if (s && s.kind === 'pass') { go([...ls, l], depth - 1); if (best && best.r.stars === 3) return; } } }); }
  go([], (lv.par || 1) + 1); return best; }
module.exports = { solve, bez, lines };
