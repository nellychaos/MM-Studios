// Crowding around the carrier during a hold, and offers into a vacated lane after a back pass.
const G = require('../moments.js'), RU = require('../rules.js'), LY = require('../layers.js'), { hyp } = G;
LY.defaults();

function mean(a) { return a.reduce((s, x) => s + x, 0) / (a.length || 1); }
function pct(a, p) { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p / 100 * (b.length - 1)))] || 0; }

function counts(M, ev, h, T) {
  const S = G.stateAt(M, T, ev), B = S.A[h]; if (!B) return null;
  let n6 = 0, n10 = 0, close = 0, toward = 0, nearest = 1e9, midD = [];
  const midish = r => /CM|DM|AM|LM|RM/.test(r || '');
  S.A.forEach((p, i) => { if (i === h || !p || M.A[i].role === 'GK') return; const d = hyp(p[0] - B[0], p[1] - B[1]); if (d < 6) n6++; if (d < 10) n10++; if (d < nearest) nearest = d;
    if (midish(M.A[i].role)) midD.push(d);
    const v = G.velAt(M, ev, i, T), sp = hyp(v[0], v[1]); if (sp > .8) { const closing = (v[0] * (B[0] - p[0]) + v[1] * (B[1] - p[1])) / (d || 1); if (closing > .5) toward++; }
    S.A.forEach((q, j) => { if (j <= i || j === h || !q || M.A[j].role === 'GK') return; if (hyp(p[0] - q[0], p[1] - q[1]) < 5) close++; }); });
  return { n6, n10, close, toward, nearest, midMean: midD.length ? midD.reduce((a, b) => a + b, 0) / midD.length : 0 };
}

function measure(n = 80) {
  const c6 = [], c10 = [], close = [], toward = [], nearest = [], midMean = [];
  let offer = [], long6 = [], long10 = [], longToward = [];
  for (let s = 1; s <= n; s++) {
    const M = G.make(s, .5), ev = G.start(M), h = M.carrier;
    for (const T of [0, 1.5, 3, 4.5, 6, 8]) {
      if (T >= (M.limit || 14)) continue;
      const c = counts(M, ev, h, T); if (!c) continue;
      c6.push(c.n6); c10.push(c.n10); close.push(c.close); toward.push(c.toward); nearest.push(c.nearest); midMean.push(c.midMean);
      if (T >= 4.5) { long6.push(c.n6); long10.push(c.n10); longToward.push(c.toward); }
    }
    const S0 = G.stateAt(M, 0, ev), B = S0.A[h];
    let bi = -1, bd = 1e9; S0.A.forEach((p, i) => { if (i === h || !p || M.A[i].role === 'GK') return; if (p[1] < B[1] - 2) { const d = hyp(p[0] - B[0], p[1] - B[1]); if (d < bd && d > 4 && d < 22) { bd = d; bi = i; } } });
    if (bi < 0) continue;
    const r = RU.play(M, [{ aim: { dx: S0.A[bi][0] - B[0], dz: S0.A[bi][1] - B[1], curve: 0, type: 'ground' }, t: .4, hold: .4 }]);
    const d = r.dec[0]; if (!d || (d.out !== 'pass' && d.out !== 'loose')) continue;
    const left = B, t1 = r.T + 1.2, S1 = G.stateAt(M, t1, r.ev), nh = r.h, passer = h;
    let best = 1e9; S1.A.forEach((p, i) => { if (i === nh || i === passer || !p || M.A[i].role === 'GK') return; const e = hyp(p[0] - left[0], p[1] - left[1]); if (e < best) best = e; });
    if (best < 1e8) offer.push(best);
  }
  return { n, mean6: +mean(c6).toFixed(2), mean10: +mean(c10).toFixed(2), max6: Math.max(0, ...c6), p90_6: +pct(c6, 90).toFixed(2),
    long6: +mean(long6).toFixed(2), long10: +mean(long10).toFixed(2), meanClose: +mean(close).toFixed(2),
    meanToward: +mean(toward).toFixed(2), longToward: +mean(longToward).toFixed(2), meanNearest: +mean(nearest).toFixed(2), meanMid: +mean(midMean).toFixed(2),
    offerN: offer.length, meanOffer: +mean(offer).toFixed(2), p50Offer: +pct(offer, 50).toFixed(2) };
}

module.exports = { measure, counts };
if (require.main === module) console.log(JSON.stringify(measure(+process.argv[2] || 80), null, 2));
