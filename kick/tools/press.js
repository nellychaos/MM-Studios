// Pressing unit metrics (M5): while a man holds the ball, how the nearest defenders press him. node kick/tools/press.js [seeds]
// wide: the carrier within 12 m of a touchline. pair: a second defender inside 8 m while the first is inside 4 m. outside: the first presser
// sits on the inside of the carrier (showing him down the line). lane: an inside short option (4 to 22 m away, 3 m or more nearer the middle)
// has a defender within 1.5 m of the pass line. gap: the widest gap between neighbours in the back row (holes in the line).
const G = require('../moments.js'), RU = require('../rules.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
function segD(p, a, b) { const vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1, u = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / L2; if (u < .15 || u > .85) return 9; return hyp(a[0] + vx * u - p[0], a[1] + vz * u - p[1]); }
function press(n = 300, s0 = 1) { const C = { wide: [0, 0, 0, 0, 0, 0], mid: [0, 0, 0, 0, 0, 0], gap: [0, 0], lanes: [0, 0] }, RD = [];
  for (let s = s0; s < s0 + n; s++) { const M = G.make(s, .5), { r } = RU.bot(M); if (M.phase === 'counter') continue;
    r.ev.forEach((e, k) => { const nx = r.ev[k + 1]; if (e.kind !== 'flight' || !nx || nx.kind !== 'hold' || nx.i !== e.recv || M.phase === 'counter') return; const S = G.stateAt(M, e.t1, r.ev), q = S.A[e.recv]; RD.push(Math.min(...S.D.map(p => hyp(p[0] - q[0], p[1] - q[1])))); });
    for (let T = .2; T < Math.min(r.T, 8); T += .2) { const S = G.stateAt(M, T, r.ev); if (S.h < 0 || M.A[S.h].role === 'GK') continue; const B = S.A[S.h];
      const ds = S.D.map((p, j) => [hyp(p[0] - B[0], p[1] - B[1]), j]).sort((a, b) => a[0] - b[0]), wide = Math.abs(B[0]) > 22, c = wide ? C.wide : C.mid;
      if (ds[0][0] < 4) { c[0]++; if (ds[1][0] < 8) c[1]++; const p = S.D[ds[0][1]]; if (Math.abs(p[0]) < Math.abs(B[0]) - .3) c[2]++;
        S.A.forEach((q, i) => { if (i === S.h || M.A[i].role === 'GK') return; const d = hyp(q[0] - B[0], q[1] - B[1]); if (d < 4 || d > 22 || Math.abs(q[0]) > Math.abs(B[0]) - 3) return; c[3]++; if (S.D.some(p => segD(p, B, q) < 1.5)) c[4]++; }); }
      c[5]++; const back = M.D.map((d, j) => d.row === 0 && !d.recover ? S.D[j][0] : null).filter(x => x !== null).sort((a, b) => a - b); let g = 0; for (let k = 1; k < back.length; k++) g = Math.max(g, back[k] - back[k - 1]); C.gap[0] += g; C.gap[1]++; } }
  const f = (a, b) => +(a / (b || 1)).toFixed(3), o = c => ({ ticks: c[5], pressed: c[0], pair: f(c[1], c[0]), outside: f(c[2], c[0]), insideLanes: c[3], laneShut: f(c[4], c[3]) });
  RD.sort((a, b) => a - b); const rq = { n: RD.length, median: +(RD[RD.length >> 1] || 0).toFixed(2), in3: f(RD.filter(x => x < 3).length, RD.length), in5: f(RD.filter(x => x < 5).length, RD.length) };
  return { n, recv: rq, wide: o(C.wide), central: o(C.mid), backGap: +(C.gap[0] / (C.gap[1] || 1)).toFixed(2) }; }
if (require.main === module) console.log(JSON.stringify(press(+(process.argv[2] || 300)), null, 1)); module.exports = { press };
