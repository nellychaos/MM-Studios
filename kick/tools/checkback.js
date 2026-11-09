// Check-back metrics: unused deep runners should ease onside during Free play aim/grace (~2 to 2.8 s), not only after Closed down.
// node kick/tools/checkback.js [seeds]
const G = require('../moments.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
function checkback(n = 150) {
  let behind = 0, past2 = 0, rec2 = 0, past28 = 0, rec28 = 0, drop2 = 0, drop28 = 0, stuck = 0;
  for (let s = 1; s <= n; s++) {
    const M = G.make(s), ev = G.start(M);
    M.A.forEach((a, i) => {
      if (i === M.carrier || (a.run.type !== 'behind' && a.run.type !== 'thirdman')) return;
      behind++;
      for (const T of [2.0, 2.8]) {
        const raw = G.runPos(M, i, T), p = G.runAt(M, ev, i, T), b = G.ballAt(M, ev, T);
        const L = Math.max(M.lineZ, Math.min(-6, b[1] + 7)), past = raw[1] > L - .5 && raw[1] > b[1] + .4;
        const rec = G.checkingBack(M, ev, i, T), drop = past ? raw[1] - p[1] : 0;
        if (T === 2) { if (past) past2++; if (rec) rec2++; drop2 += drop; }
        else { if (past) past28++; if (rec) rec28++; drop28 += drop; if (past && p[1] > L - .4 && !rec) stuck++; }
      }
    });
  }
  const f = (a, b) => +(a / (b || 1)).toFixed(3);
  return { behind, pastAt2: past2, recoveringAt2: rec2, rateAt2: f(rec2, past2), meanDropAt2: +(drop2 / (past2 || 1)).toFixed(2),
    pastAt28: past28, recoveringAt28: rec28, rateAt28: f(rec28, past28), meanDropAt28: +(drop28 / (past28 || 1)).toFixed(2), stuckAt28: stuck };
}
if (require.main === module) console.log(JSON.stringify(checkback(+(process.argv[2] || 150)), null, 1));
module.exports = { checkback };
