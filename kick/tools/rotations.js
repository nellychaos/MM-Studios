// Linked rotations: of the men who leave their zone forward, how often a team mate is within 8 m of the spot he left 3 s later. node kick/tools/rotations.js
const G = require('../moments.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
function rot(n = 300) { let left = 0, cov = 0; for (let s = 1; s <= n; s++) { const M = G.make(s), S0 = G.stateAt(M, 0), S = G.stateAt(M, 3);
  M.A.forEach((a, i) => { const r = a.run; if (!['overlap', 'underlap', 'thirdman'].includes(r.type) && !(r.type === 'behind' && /M/.test(a.role))) return; if (hyp(S.A[i][0] - S0.A[i][0], S.A[i][1] - S0.A[i][1]) < 8) return; left++;
    if (S.A.some((p, j) => j !== i && M.A[j].role !== 'GK' && hyp(p[0] - S0.A[i][0], p[1] - S0.A[i][1]) < 8)) cov++; }); }
  return { left, covered: cov, rate: +(cov / (left || 1)).toFixed(3) }; }
if (require.main === module) console.log(JSON.stringify(rot())); module.exports = { rot };
