// Pressing unit metrics (M5): while a man holds the ball, how the nearest defenders press him. node kick/tools/press.js [seeds]
// wide: the carrier within 12 m of a touchline. pair: a second defender inside 8 m while the first is inside 4 m. outside: the first presser
// sits on the inside of the carrier (showing him down the line). lane: an inside short option (4 to 22 m away, 3 m or more nearer the middle)
// has a defender within 1.5 m of the pass line. gap: the widest gap between neighbours in the back row (holes in the line).
// shadow1 / shadow2: midfielders within 3.5 m / a second within 5 m of the cover-shadow spot on the most dangerous forward lane.
const G = require('../moments.js'), RU = require('../rules.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
function segD(p, a, b) { const vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1, u = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / L2; if (u < .15 || u > .85) return 9; return hyp(a[0] + vx * u - p[0], a[1] + vz * u - p[1]); }
function press(n = 300, s0 = 1) { const C = { wide: [0, 0, 0, 0, 0, 0], mid: [0, 0, 0, 0, 0, 0], gap: [0, 0], lanes: [0, 0], sh: [0, 0, 0], gaps: [] }, RD = [];
  for (let s = s0; s < s0 + n; s++) { const M = G.make(s, .5), { r } = RU.bot(M); if (M.phase === 'counter') continue;
    r.ev.forEach((e, k) => { const nx = r.ev[k + 1]; if (e.kind !== 'flight' || !nx || nx.kind !== 'hold' || nx.i !== e.recv || M.phase === 'counter') return; const S = G.stateAt(M, e.t1, r.ev), q = S.A[e.recv]; RD.push(Math.min(...S.D.map(p => hyp(p[0] - q[0], p[1] - q[1])))); });
    for (let T = .2; T < Math.min(r.T, 8); T += .2) { const S = G.stateAt(M, T, r.ev); if (S.h < 0 || M.A[S.h].role === 'GK') continue; const B = S.A[S.h];
      const ds = S.D.map((p, j) => [hyp(p[0] - B[0], p[1] - B[1]), j]).sort((a, b) => a[0] - b[0]), wide = Math.abs(B[0]) > 22, c = wide ? C.wide : C.mid;
      if (ds[0][0] < 4) { c[0]++; if (ds[1][0] < 8) c[1]++; const p = S.D[ds[0][1]]; if (Math.abs(p[0]) < Math.abs(B[0]) - .3) c[2]++;
        S.A.forEach((q, i) => { if (i === S.h || M.A[i].role === 'GK') return; const d = hyp(q[0] - B[0], q[1] - B[1]); if (d < 4 || d > 22 || Math.abs(q[0]) > Math.abs(B[0]) - 3) return; c[3]++; if (S.D.some(p => segD(p, B, q) < 1.5)) c[4]++; }); }
      c[5]++; const back = M.D.map((d, j) => d.row === 0 && !d.recover ? S.D[j][0] : null).filter(x => x !== null).sort((a, b) => a - b); let g = 0; for (let k = 1; k < back.length; k++) g = Math.max(g, back[k] - back[k - 1]); C.gap[0] += g; C.gap[1]++; C.gaps.push(g);
      /* cover shadows: midfielders on the shadow spots of the two most dangerous forward lanes (distinct men) */
      const dang = []; S.A.forEach((p, i) => { if (i === S.h || M.A[i].role === 'GK') return; const ax = p[0] - B[0], az = p[1] - B[1], dd = hyp(ax, az); if (dd < 4 || dd > 28 || az < 0) return; dang.push({ p, v: az - .4 * Math.abs(ax) }); });
      dang.sort((a, b) => b.v - a.v); if (dang.length) { C.sh[0]++;
        const mids = dang.slice(0, 2).map(d => [B[0] + (d.p[0] - B[0]) * .4, B[1] + (d.p[1] - B[1]) * .4]);
        const taken = new Set(); let one = 0, two = 0;
        mids.forEach((mid, ki) => { let bj = -1, bd = ki === 0 ? 3.6 : 5.0; S.D.forEach((p, j) => { if (M.D[j].row === 0 || taken.has(j)) return; const e = hyp(p[0] - mid[0], p[1] - mid[1]); if (e < bd) { bd = e; bj = j; } }); if (bj >= 0) { taken.add(bj); if (ki === 0) one = 1; else two = 1; } });
        if (one) C.sh[1]++; if (one && two) C.sh[2]++; } } }
  const f = (a, b) => +(a / (b || 1)).toFixed(3), o = c => ({ ticks: c[5], pressed: c[0], pair: f(c[1], c[0]), outside: f(c[2], c[0]), insideLanes: c[3], laneShut: f(c[4], c[3]) });
  RD.sort((a, b) => a - b); const rq = { n: RD.length, median: +(RD[RD.length >> 1] || 0).toFixed(2), in3: f(RD.filter(x => x < 3).length, RD.length), in5: f(RD.filter(x => x < 5).length, RD.length) };
  C.gaps.sort((a, b) => a - b); const gp = p => +(C.gaps[Math.min(C.gaps.length - 1, Math.floor(C.gaps.length * p))] || 0).toFixed(2);
  return { n, recv: rq, wide: o(C.wide), central: o(C.mid), backGap: +(C.gap[0] / (C.gap[1] || 1)).toFixed(2), backGapP50: gp(.5), backGapP90: gp(.9),
    shadow: { ticks: C.sh[0], one: f(C.sh[1], C.sh[0]), two: f(C.sh[2], C.sh[0]) } }; }
if (require.main === module) console.log(JSON.stringify(press(+(process.argv[2] || 300)), null, 1)); module.exports = { press };
