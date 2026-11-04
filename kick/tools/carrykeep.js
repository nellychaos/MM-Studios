// Carry keep rate across seeds, by pressure (nearest defender at the start). node tools/carrykeep.js [seeds]
const G = require('../moments.js'), R = require('../rules.js'), N = +process.argv[2] || 300, B = {};
const add = (k, kept) => { const b = B[k] = B[k] || [0, 0]; b[1]++; if (kept) b[0]++; };
for (let s = 1; s <= N; s++) { const M = G.make(s);
  for (const t of [0, .8, 1.5]) for (const ang of [-.5, 0, .5]) { const r0 = R.play(M, []), S = G.stateAt(M, t), b = S.A[M.carrier]; let dn = 99; for (const d of S.D) dn = Math.min(dn, Math.hypot(d[0] - b[0], d[1] - b[1]));
    const r = R.play(M, [{ t, aim: { dx: 8 * Math.sin(ang), dz: 8 * Math.cos(ang), curve: 0, type: 'carry' } }]), d = r.dec[0]; if (!d || d.chosen !== 'carry') continue;
    const k = dn < 2.5 ? 'tight <2.5' : dn < 5 ? 'close 2.5-5' : dn < 8 ? 'near 5-8' : 'free 8+'; add(k, d.out === 'carry'); add('all', d.out === 'carry'); add('t' + t, d.out === 'carry'); } }
for (const k in B) console.log(k.padEnd(12), (100 * B[k][0] / B[k][1]).toFixed(1) + '%', B[k][1]);
