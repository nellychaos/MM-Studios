// Variety check: what each opponent sends Scout (contact height, pace at contact, spin) and how often each AI shot type misses.
// node tools/variety.js [surface=hard]
const C = require('../config.js'), Sim = require('../sim.js');
const surf = process.argv[2] || 'hard';
const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor((b.length - 1) * p)]; };
for (const opp of Object.keys(C.opponents).filter(k => !C.opponents[k].machine).sort((a, b) => Object.keys(C.tiers).indexOf(C.opponents[a].tier) - Object.keys(C.tiers).indexOf(C.opponents[b].tier))) {
  const z = [], v = [], spin = [], shots = {}, rand = Sim.rng(3);
  for (let i = 0; i < 60; i++) {
    const S = Sim.create(C, { seed: 4000 + i, opp, surface: surf, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' });
    let pendingShot = null;
    while (S.phase !== 'over' && S.tick < 150 * C.hz) {
      for (const e of Sim.bot(S, { rand, noiseMs: 25 })) Sim.input(S, e);
      const n = S.log.length, B = S.ball && { ...S.ball }; Sim.step(S);
      for (const e of S.log.slice(n)) {
        if (e.type === 'hit' && e.who === 'H' && B) { z.push(B.z); v.push(Math.hypot(B.vx, B.vy, B.vz) * 3.6); spin.push(Math.hypot(B.wx, B.wy) * 30 / Math.PI * Math.sign(B.wx * B.vy < 0 ? 1 : -1)); }
        if (e.type === 'hit' && e.who === 'O') { pendingShot = e.shot || e.kind; (shots[pendingShot] = shots[pendingShot] || { n: 0, miss: 0 }).n++; }
        if (e.type === 'point' && pendingShot && e.winner === 'H' && S.lastHitter === 'O' && (S.result.how === 'out' || S.result.how === 'net')) shots[pendingShot].miss++;
        if (e.type === 'hit' && e.who === 'H') pendingShot = null;
      }
    }
  }
  const f = (a, d = 1) => `${q(a, 0.1).toFixed(d)} / ${q(a, 0.5).toFixed(d)} / ${q(a, 0.9).toFixed(d)}`;
  console.log(`${opp.padEnd(8)} contact z p10/50/90 ${f(z, 2)} m · pace ${f(v, 0)} km/h · spin ${f(spin, 0)} rpm`);
  console.log('         AI shots: ' + Object.entries(shots).map(([k, s]) => `${k} ${s.n} (${Math.round(s.miss / s.n * 100)}% out)`).join(', '));
}
