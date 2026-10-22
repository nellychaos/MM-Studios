// Tempo check: how fast rallies play on each surface (time between shots, pace at contact, contact height, rally length).
// node tools/tempo.js [opp=borg]
const C = require('../config.js'), Sim = require('../sim.js');
const opp = process.argv[2] || 'borg';
for (const surf of ['grass', 'carpet', 'hard', 'clay']) {
  const gaps = [], v = [], z = [], shots = []; let wins = 0, n = 0; const rand = Sim.rng(5);
  for (let i = 0; i < 60; i++) {
    const S = Sim.create(C, { seed: 2000 + i, opp, surface: surf, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }); let last = null;
    while (S.phase !== 'over' && S.tick < 150 * C.hz) {
      for (const e of Sim.bot(S, { rand, noiseMs: 25, read: true })) Sim.input(S, e);
      const k = S.log.length, B = S.ball && { ...S.ball }; Sim.step(S);
      for (const e of S.log.slice(k)) if (e.type === 'hit') { if (last != null) gaps.push((e.tick - last) / C.hz); last = e.tick; if (B) { v.push(Math.hypot(B.vx, B.vy, B.vz) * 3.6); z.push(B.z); } }
    }
    if (S.result) { n++; shots.push(S.result.shots); if (S.result.winner === 'H') wins++; }
  }
  const avg = a => a.reduce((p, c) => p + c, 0) / a.length;
  console.log(`${surf.padEnd(6)} time between shots ${avg(gaps).toFixed(2)} s · pace at contact ${avg(v).toFixed(0)} km/h · contact height ${avg(z).toFixed(2)} m · rally ${avg(shots).toFixed(1)} shots · Scout won ${Math.round(wins / n * 100)}%`);
}
