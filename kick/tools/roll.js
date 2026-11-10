// Ball roll-out: a 20 m ground pass and a bounced driven ball, struck with no players, until the ball is at rest.
// node kick/tools/roll.js
const SIM = require('../sim.js');
function run(from, aim, max = 16) {
  const L = SIM.clean({ pts: [from, [from[0] + aim.dx, from[1] + aim.dz]], aim });
  const S = SIM.strike(from, L, [0, 0], false), b = SIM.launch(from, S.yaw, S.el, S.v, S.side, S.top, false);
  const trace = []; let t = 0, land = null;
  for (let n = 0; n < max * 120 && !b.rest; n++) { const y0 = b.p[1]; t = (n + 1) / 120; SIM.step(b, [0, 0]);
    if (!land && y0 > .13 && b.p[1] <= .12) land = [b.p[0], b.p[2]];
    if (n % 12 === 0) trace.push([+t.toFixed(2), +Math.hypot(b.v[0], b.v[2]).toFixed(2)]); }
  const travel = Math.hypot(b.p[0] - from[0], b.p[2] - from[1]), aimL = Math.hypot(aim.dx, aim.dz);
  return { t: +t.toFixed(2), travel: +travel.toFixed(2), pastAim: +(travel - aimL).toFixed(2), afterBounce: land ? +Math.hypot(b.p[0] - land[0], b.p[2] - land[1]).toFixed(2) : null, rest: !!b.rest, el: +((S.el || 0) * 180 / Math.PI).toFixed(1), v: +S.v.toFixed(2), trace: trace.filter((_, i) => i % 2 === 0).slice(0, 16) }; }
function roll() {
  return { ground20: run([0, -80], { dx: 0, dz: 20, curve: 0, type: 'ground' }),
    drivenBounce: run([0, -80], { dx: 8, dz: 30, curve: 0, type: 'driven' }),
    lofted: run([0, -80], { dx: 0, dz: 35, curve: 0, type: 'lofted' }),
    chip: run([0, -40], { dx: 0, dz: 12, curve: 0, type: 'chip' }) }; }
if (require.main === module) console.log(JSON.stringify(roll(), null, 2));
module.exports = { roll, run };
