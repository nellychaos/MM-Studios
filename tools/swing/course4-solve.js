// Mount Yodelmore design loop: node tools/swing/course4-solve.js [ids] [plays per hole]. Prints solver average, birdies and the worst play per hole.
const path = require('path'), G = p => require(path.join(__dirname, '../../golf-v3', p));
const HO = G('holes.js'), RU = G('rules.js'), SO = G('solver.js');
const ids = (process.argv[2] || HO.SPECS.filter(s => s.course === 'alpine').map(s => s.id).join(',')).split(','), n = +(process.argv[3] || 8);
const keys = ['2026-10-26', '2026-10-28', '2026-10-31', '2026-11-02'];
for (const id of ids) { const s = HO.SPECS.find(q => q.id === id), f = [], t0 = Date.now(), logs = [];
  for (let i = 0; i < n; i++) { const r = SO.playHole(RU.round(keys[i % 4]), id, 'full', 1, 1 + Math.floor(i / 4)); f.push(r.strokes); logs.push(r.log.map(e => e.club).join(' ')); }
  const avg = f.reduce((a, b) => a + b, 0) / n, lo = s.par - (s.par === 3 ? .7 : .6), hi = s.par + 1.2;
  console.log(`${id} par ${s.par} avg ${avg.toFixed(2)} [${lo.toFixed(1)}..${hi.toFixed(1)}] ${avg < lo || avg > hi ? 'OUT' : 'ok'} birdies ${f.filter(v => v < s.par).length}/${n} scores ${f.join(',')} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  console.log('   clubs: ' + logs.slice(0, 4).join(' | ')); }
