// node tools/difficulty/ground-carry.js: what the air does at each Sixes ground, no batter. A lofted hit (33.5 m/s at 35 degrees: 80 m
// of carry in still air, config.js airDrag) struck straight, square on the off side and square on the leg side: its carry and how far
// the ground's wind moves it sideways; and a delivery's drift in the air at 33 m/s (the wind's push the bowler aims for).
const path = require('path'), ROOT = path.resolve(__dirname, '../..');
const C0 = require(path.join(ROOT, 'sixes/prototype/config.js')), Sim = require(path.join(ROOT, 'sixes/prototype/sim.js'));
const carry = (C, ang) => { const v = 33.5, e = 35 * Math.PI / 180, B = { x: 0, y: C.stumpsY - 1, z: 1, vx: v * Math.cos(e) * Math.sin(ang), vy: -v * Math.cos(e) * Math.cos(ang), vz: v * Math.sin(e), bounced: false };
  const p = Sim.ballPath({ ...C, boundaryR: 1e9 }, B, 1); const hit = p.find(q => q[4]) || p[p.length - 1], dx = hit[1], dy = hit[2] - B.y, d = Math.hypot(dx, dy);
  const side = -dx * Math.cos(ang) - dy * Math.sin(ang);   // sideways off the line of the hit (+ = to its right as the batter sees it)
  return { d, side }; };
console.log('| Ground | Straight: carry | Off side: carry | Leg side: carry | Drift off the line (straight hit) | Boundary |\n|---|---|---|---|---|---|');
for (const g of Object.keys(C0.venues).filter(v => v !== 'nets')) {
  const C = Sim.applyVenue(C0, g), s = carry(C, 0), o = carry(C, Math.PI / 2), l = carry(C, -Math.PI / 2);
  console.log(`| ${C0.venues[g].label} | ${s.d.toFixed(1)} m | ${o.d.toFixed(1)} m | ${l.d.toFixed(1)} m | ${s.side.toFixed(1)} m | ${C.boundaryR} m |`);
}
