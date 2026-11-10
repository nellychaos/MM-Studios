// Live duration after a through ball is released, and whether the targeted runner is still moving toward the ball at first contact
// (or the chance is clearly dead). node kick/tools/playlen.js [seeds]
const G = require('../moments.js'), RU = require('../rules.js');
const hyp = (x, z) => Math.sqrt(x * x + z * z), pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
function playlen(n = 200) {
  const durs = [], kinds = {}; let N = 0, moving = 0;
  for (let s = 1; s <= n; s++) {
    const M = G.make(s), S0 = G.stateAt(M, 0), h = M.carrier, B = S0.A[h];
    let bi = -1, bz = -99; S0.A.forEach((p, i) => { if (i !== h && M.A[i].role !== 'GK' && (M.A[i].run.type === 'behind' || M.A[i].run.type === 'thirdman') && p[1] > bz) { bz = p[1]; bi = i; } });
    if (bi < 0) S0.A.forEach((p, i) => { if (i !== h && M.A[i].role !== 'GK' && p[1] > bz) { bz = p[1]; bi = i; } });
    if (bi < 0) continue;
    const r = RU.play(M, [{ aim: { dx: S0.A[bi][0] - B[0], dz: Math.max(16, S0.A[bi][1] - B[1] + 8), curve: 0, type: 'through' }, t: .4, hold: .4 }], { path: true }), d = r.dec[0];
    if (!d || !['pass', 'offside', 'loose', 'lost', 'heavy', 'won'].includes(d.out) || !(d.dur > .4)) continue;
    N++; kinds[d.out] = (kinds[d.out] || 0) + 1; durs.push(d.dur);
    const recv = d.recv != null ? d.recv : bi, ts = d.t + d.w, tC = ts + d.dur, p0 = G.runAt(M, r.ev, recv, Math.max(ts, tC - .08)), p1 = G.runAt(M, r.ev, recv, tC);
    const ball = d.endAt || G.stateAt(M, tC, r.ev).ball, v = [p1[0] - p0[0], p1[1] - p0[1]], to = [ball[0] - p1[0], ball[1] - p1[1]];
    const dead = ['offside', 'lost', 'won', 'throw', 'goalkick', 'wide', 'over', 'goal', 'saved'].includes(d.out);
    const arrived = hyp(to[0], to[1]) < 3.5; /* already at the ball counts: he kept going until first contact */
    if (dead || arrived || (hyp(v[0], v[1]) / .08 > 1.2 && v[0] * to[0] + v[1] * to[1] > 0)) moving++; }
  return { N, mean: +(durs.reduce((a, b) => a + b, 0) / (durs.length || 1)).toFixed(3), p10: pct(durs, .1), p50: pct(durs, .5), p90: pct(durs, .9), stillMoving: +(moving / (N || 1)).toFixed(3), kinds }; }
if (require.main === module) console.log(JSON.stringify(playlen(+(process.argv[2] || 200)), null, 2));
module.exports = { playlen };
