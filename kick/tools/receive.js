// Receive-into-run metrics: coast after a pass, and aim-steered take-on bend. node kick/tools/receive.js [seeds]
const G = require('../moments.js'), RU = require('../rules.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
function receive(n = 120) {
  let holds = 0, move = 0, sum = 0, thru = 0, thruN = 0, steerN = 0, steerLat = 0, steerFwd = 0;
  for (let s = 1; s <= n; s++) {
    const M = G.make(s, .5), { r } = RU.bot(M);
    for (let k = 0; k < r.ev.length; k++) {
      const e = r.ev[k]; if (e.kind !== 'hold' || !e.v || k < 1 || r.ev[k - 1].kind !== 'flight' || r.ev[k - 1].recv !== e.i) continue;
      const fl = r.ev[k - 1], sp = hyp(e.v[0], e.v[1]); if (sp < .5) continue; holds++;
      const S0 = G.stateAt(M, e.t, r.ev), S1 = G.stateAt(M, e.t + .7, r.ev), d = hyp(S1.A[e.i][0] - S0.A[e.i][0], S1.A[e.i][1] - S0.A[e.i][1]); sum += d; if (d > 1) move++;
      if (hyp(fl.to[0] - fl.from[0], fl.to[1] - fl.from[1]) > 22 && sp > 3.5) { thruN++; if (d > 1.8) thru++; }
      /* steer: bend 90 deg from arrival; measure lateral travel vs unsteered */
      const ux = e.v[0] / sp, uz = e.v[1] / sp, sx = -uz, sz = ux; /* left of arrival */
      const evU = r.ev.map(q => q === e ? Object.assign({}, q) : q), evS = r.ev.map(q => q === e ? Object.assign({}, q, { steer: [sx * 8, sz * 8] }) : q);
      const pu = G.posAt(M, evU, e.i, e.t + .7), ps = G.posAt(M, evS, e.i, e.t + .7);
      const lat = (ps[0] - pu[0]) * sx + (ps[1] - pu[1]) * sz, fwd = (ps[0] - pu[0]) * ux + (ps[1] - pu[1]) * uz;
      if (sp > 2.5) { steerN++; steerLat += lat; steerFwd += fwd; }
    }
  }
  const f = (a, b) => +(a / (b || 1)).toFixed(3);
  return { holds, moveRate: f(move, holds), meanMove: +(sum / (holds || 1)).toFixed(2), thruRate: f(thru, thruN), thruN,
    steer: { n: steerN, meanLat: +(steerLat / (steerN || 1)).toFixed(2), meanFwd: +(steerFwd / (steerN || 1)).toFixed(2) } };
}
function shotMix(n = 400) {
  let shots = 0, out = 0, inn = 0, first = 0, set = 0, goals = 0;
  for (let s = 1; s <= n; s++) {
    const M = G.make(s, .5), { r } = RU.bot(M);
    r.dec.forEach(d => { if (d.chosen !== 'shot') return; shots++; const dist = hyp(d.from[0], d.from[1]); if (dist > 16.5) out++; else inn++;
      if (d.skel && d.skel.ft) first++; else set++; if (d.out === 'goal') goals++; });
  }
  return { shots, outPct: +(out / (shots || 1)).toFixed(3), inPct: +(inn / (shots || 1)).toFixed(3), firstPct: +(first / (shots || 1)).toFixed(3), gps: +(goals / (shots || 1)).toFixed(3) };
}
if (require.main === module) console.log(JSON.stringify({ receive: receive(+(process.argv[2] || 120)), shots: shotMix(400) }, null, 1));
module.exports = { receive, shotMix };
