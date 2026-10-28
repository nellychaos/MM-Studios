// Try a proposed Smash sim change in memory (nothing on disk changes) and measure what it does to play, against the current config.
// node tools/mechanics/smash/candidate.js [name] [--json out.json]   (names: the keys of CANDIDATES below)
const fs = require('fs');
const L = require('./lib.js');
const { C, Sim, Ph, HZ, avg, r1, r2, playPoint } = L;

// each candidate edits a copy of the config values it names (config paths, then the new values)
const CANDIDATES = {
  // court pace inside the ITF bands (REFERENCES.md item 3): hard 35-44, grass and carpet 45 or more, clay 29 or less (clay unchanged)
  surfaces: { 'surfaces.hard': { e: 0.80, mu: 0.62 }, 'surfaces.nyc': { e: 0.80, mu: 0.62 }, 'surfaces.grass': { e: 0.74, mu: 0.62 }, 'surfaces.carpet': { e: 0.78, mu: 0.58 } },
  // a middle step: hard to the ITF band, grass and carpet half way
  surfacesHalf: { 'surfaces.hard': { e: 0.80, mu: 0.62 }, 'surfaces.nyc': { e: 0.80, mu: 0.62 }, 'surfaces.grass': { e: 0.69, mu: 0.46 }, 'surfaces.carpet': { e: 0.74, mu: 0.50 } },
  // Novak Jogovic between the Advanced and the Elite opponents (MECHANICS.md S10); measure it against him: node candidate.js jogovic --opp chomp
  jogovic: { 'opponents.chomp': { timingSd: 14, err: 2.3, speed: 6.4, react: 0.17 } },
  // serve spin to the TRACKMAN pro values (REFERENCES.md item 5): slice about 3100 rpm, kick about 4400 rpm at full effort
  serveSpin: { 'serve.betaDeg': { kick: 29, slice: 22 } }
};
const SURF = ['grass', 'carpet', 'hard', 'clay'], oi = process.argv.indexOf('--opp'), OPPS = oi > 0 ? [process.argv[oi + 1]] : ['borg', 'steffi'];

function apply(patch) {
  const undo = [];
  for (const [p, vals] of Object.entries(patch || {})) { const o = p.split('.').reduce((a, k) => a[k], C); for (const [k, v] of Object.entries(vals)) { undo.push([o, k, o[k]]); o[k] = v; } }
  return () => { for (const [o, k, v] of undo.reverse()) o[k] = v; };
}
function measure(N) {
  const res = { cpr: {}, play: {} };
  for (const s of SURF) {
    const sf = C.surfaces[s], a = 16 * Ph.DEG, B = { x: 0, y: 0, z: C.ball.r, vx: 0, vy: 30 * Math.cos(a), vz: -30 * Math.sin(a), wx: 0, wy: 0, wz: 0 }, vy = B.vy, vz = -B.vz;
    Ph.bounce(C, B, sf); const e = B.vz / vz, mu = (vy - B.vy) / (vz + B.vz); res.cpr[s] = r1(100 * (1 - mu) + 150 * (0.81 - e));
    const gaps = [], len = []; let won = 0, n = 0, aces = 0, serves = 0;
    for (const opp of OPPS) { const rand = Sim.rng(17);
      for (let i = 0; i < N; i++) { const { S, shots } = playPoint({ seed: 9000 + i * 7, opp, surface: s, noiseMs: 25, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }, rand);
        if (!S.result) continue; n++; if (S.result.winner === 'H') won++; len.push(S.result.shots); if (/ace/.test(S.result.how)) aces++; serves++;
        for (const x of shots) if (x.next && x.type === 'hit') gaps.push((x.next - x.tick) / HZ); } }
    res.play[s] = { gap: r2(avg(gaps)), rally: r1(avg(len)), scoutWins: r2(won / n), aceShare: r2(aces / serves) };
  }
  // the serve itself (perfect timing, full effort)
  const kit = Sim.racquetKit(C, 'carrot100'); res.serve = {};
  for (const kind of ['flat', 'slice', 'kick']) { const m = Sim.serveModel(C, { kit, isH: true, hand: 1, kind, foot: kind === 'flat' ? null : kind, p: 1, ax: 0.6, err: 0, boxCx: -C.court.W / 2, rf: -1 }); res.serve[kind] = { kmh: Math.round(m.speed * 3.6), rpm: Math.round(Math.hypot(m.top, m.side)) }; }
  return res;
}

const name = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'surfaces', N = process.argv.includes('--quick') ? 15 : 40;
const base = measure(N), undo = apply(CANDIDATES[name]), cand = measure(N); undo();
const out = { candidate: name, patch: CANDIDATES[name], base, cand };
const j = process.argv.indexOf('--json'); if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
