// dev-only: Scout Swing sim speed (node). Builds each hole fresh, then plays a fixed grid of shots (every club, aims, powers) from the tee
// and putts round the cup: ms per hole build, µs per shot, and a hash of every trace so a change that moves a ball shows.
//   node tools/swing/sim-bench.js [lw1v2,au3,lk5,auf2,lk2,au6] [reps]
const SIM = require('../../golf-v3/sim.js'), HO = require('../../golf-v3/holes.js');
const IDS = (process.argv[2] || 'lw1v2,au3,lk5,auf2,lk2,au6').split(','), REPS = +(process.argv[3] || 2);
let hash = 2166136261; const mix = v => { hash = Math.imul(hash ^ Math.round(v * 1e6), 16777619) >>> 0; };
let tb = 0, ts = 0, tw = 0, nShots = 0, nWarm = 0;
for (let r = 0; r < REPS; r++) for (const id of IDS) {
  const t0 = process.hrtime.bigint(); const H = HO.build(HO.SPECS.find(s => s.id === id)); H.h(H.tee[0], H.tee[1]); tb += Number(process.hrtime.bigint() - t0) / 1e6;
  const t1 = process.hrtime.bigint(); const aim0 = Math.atan2(H.cup[0] - H.tee[0], H.cup[1] - H.tee[1]) * 180 / Math.PI;
  for (const c of SIM.CLUBS) for (let a = -12; a <= 12; a += 6) for (const p of [.55, .8, 1]) { if (c.id === 'P') continue;
    const o = SIM.shoot(H, H.tee, aim0 + a, c, p, 0, 0, [2, -1], { lie: 'tee' }); nShots++; for (const q of o.trace) { mix(q[0]); mix(q[1]); mix(q[2]); } }
  for (let k = 0; k < 24; k++) { const ang = k * 15 * Math.PI / 180, b = [H.cup[0] + Math.sin(ang) * 6, H.cup[1] + Math.cos(ang) * 6]; const o = SIM.shoot(H, b, (ang * 180 / Math.PI + 180), 'P', .5 + (k % 5) * .1, 0, 0, [0, 0], { lie: 'green' }); nShots++; for (const q of o.trace) { mix(q[0]); mix(q[1]); } }
  ts += Number(process.hrtime.bigint() - t1) / 1e6;
  // the same shots again on the warm hole (its height and ground grids filled): the flight and roll cost alone
  const t2 = process.hrtime.bigint(); for (let q = 0; q < 3; q++) for (const c of SIM.CLUBS) for (let a = -12; a <= 12; a += 6) for (const p of [.55, .8, 1]) { if (c.id === 'P') continue; const o = SIM.shoot(H, H.tee, aim0 + a, c, p, 0, 0, [2, -1], { lie: 'tee' }); nWarm++; if (q === 0) mix(o.end[0]); }
  tw += Number(process.hrtime.bigint() - t2) / 1e6;
}
console.log(JSON.stringify({ holes: IDS.length * REPS, buildMsPerHole: +(tb / IDS.length / REPS).toFixed(1), shots: nShots, usPerShot: +(ts * 1000 / nShots).toFixed(1), usPerWarmShot: +(tw * 1000 / nWarm).toFixed(1), hash: hash.toString(16) }));
