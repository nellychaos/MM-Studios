// Block length and width by block type at the moment start (counters excluded). node kick/tools/blocks.js
const G = require('../moments.js'), rng = (a, k) => Math.max(...a.map(p => p[k])) - Math.min(...a.map(p => p[k]));
function blocks(n = 300) { const B = {}; for (let s = 1; s <= n; s++) { const M = G.make(s); if (M.phase === 'counter') continue; const S = G.stateAt(M, 0), D = S.D.filter((p, j) => !M.D[j].recover), k = M.block || M.defF || '?', b = B[k] = B[k] || { n: 0, l: 0, w: 0 }; b.n++; b.l += rng(D, 1); b.w += rng(D, 0); }
  for (const k in B) { B[k].l = +(B[k].l / B[k].n).toFixed(1); B[k].w = +(B[k].w / B[k].n).toFixed(1); } return B; }
if (require.main === module) console.log(JSON.stringify(blocks())); module.exports = { blocks };
