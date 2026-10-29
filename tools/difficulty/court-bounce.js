// node tools/difficulty/court-bounce.js: each Smash court's bounce, no players (the VENUE-AUDIT.md court table's peak and pace columns).
// A rally ball (25 m/s, 1800 rpm topspin) and a slice (22 m/s, 1800 rpm backspin) from the far baseline at 1 m, landing 3.4 m inside
// the near baseline: the peak height after the bounce and the speed just after it.
const path = require('path'), ROOT = path.resolve(__dirname, '../..');
const C = require(path.join(ROOT, 'smash/config.js')), Ph = require(path.join(ROOT, 'smash/physics.js'));
const L = C.court.L, dt = 1 / C.hz, target = -(L - 3.4);
function fly(sf, elev, v, rpm) {
  const B = Ph.launch(C, { x: 0, y: L, z: 1 }, -Math.PI / 2, elev, v, rpm, 0); let land = null, peak = 0, after = null;
  for (let i = 0; i < 6 * C.hz; i++) { const ev = Ph.stepBall(C, B, dt, sf, { noNet: true }); if (ev && ev.type === 'bounce' && land == null) { land = B.y; after = Math.hypot(B.vx, B.vy, B.vz); } else if (land != null) { peak = Math.max(peak, B.z); if (B.vz < 0) break; } }
  return { land, peak, after };
}
function solve(sf, v, rpm) { let lo = -0.2, hi = 0.6; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2, r = fly(sf, m, v, rpm); if (r.land == null || r.land > target) lo = m; else hi = m; } return fly(sf, (lo + hi) / 2, v, rpm); }
console.log('| Court | Rally ball: peak, pace | Slice: peak, pace |\n|---|---|---|');
for (const k of Object.keys(C.surfaces)) { const sf = C.surfaces[k], a = solve(sf, 25, 1800), b = solve(sf, 22, -1800);
  console.log(`| ${sf.label}, ${sf.city} | ${a.peak.toFixed(2)} m, ${a.after.toFixed(1)} m/s | ${b.peak.toFixed(2)} m, ${b.after.toFixed(1)} m/s |`); }
