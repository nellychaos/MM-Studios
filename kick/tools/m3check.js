// M3 check: called runs vs no call, and holding vs an instant pass, over seeds with a forward runner
const G = require('../moments.js'), RU = require('../rules.js'), hyp = Math.hypot;
function cases(N, filt, o = {}) { const out = []; for (let s = 1; s <= N; s++) { const M = Object.assign(G.make(s), o.trig != null ? { trig: o.trig } : {}); if (o.press) { const a = M.A[M.carrier], d = M.D[M.presser]; d.x = a.x + .5; d.z = a.z + o.press; } const h = M.carrier, S = G.stateAt(M, o.at || 0), B = S.A[h];
  let j = -1, bz = -1e9; S.A.forEach((p, i) => { if (i !== h && M.A[i].role !== 'GK' && p[1] > B[1] + 6 && p[1] > bz) { bz = p[1]; j = i; } }); if (j < 0) continue;
  let pn = 9; S.D.forEach(d => pn = Math.min(pn, hyp(d[0] - B[0], d[1] - B[1]))); const space = -3 - S.A[j][1];
  const tz = Math.min(-3, Math.max(S.A[j][1], G.lineOf(S)) + +(process.env.LEAD || 12)); const laneOf = Q => { let lane = 99; S.D.forEach(d => { const vx = Q[0] - B[0], vz = Q[1] - B[1], L2 = vx * vx + vz * vz, u = Math.max(0, Math.min(1, ((d[0] - B[0]) * vx + (d[1] - B[1]) * vz) / L2)); lane = Math.min(lane, hyp(B[0] + vx * u - d[0], B[1] + vz * u - d[1])); }); return lane; };
  let Q = [S.A[j][0], tz], lane = -1; for (let dx = -8; dx <= 8; dx++) { const q = [S.A[j][0] + dx, tz], l = laneOf(q) - Math.abs(dx) * .05; if (l > lane) { lane = l; Q = q; } }
  out.push({ s, M, h, j, pn, space, lane, aim: { dx: Q[0] - B[0], dz: Q[1] - B[1], type: process.env.TYPE || 'through' } }); } return filt ? out.filter(filt) : out; }
const good = r => ['pass', 'goal'].includes(r.dec[0].out) || r.dec.length > 1;
function sep(M, r, j) { const d = r.dec[0]; if (d.out !== 'pass' && !(r.dec.length > 1)) return null; return d; }
module.exports = { cases, good };
if (require.main === module) { const C = cases(300, null, { trig: +(process.argv[2] || 99) }); let n = 0, call = 0, on = 0, gH = 0, gI = 0, gN = 0, sH = 0, sN = 0, k = 0, pH = 0, pI = 0, np = 0;
  for (const c of C) { const H = RU.play(c.M, [{ aim: c.aim, t: 1.2, hold: 1 }]), N = RU.play(c.M, [{ aim: c.aim, t: 1.2, hold: 0 }]), I = RU.play(c.M, [{ aim: c.aim, t: .2 }]); n++;
    const d = H.dec[0]; if (d.read && d.read.call >= 0) { call++; if (d.out !== 'offside') on++; }
    const suit = c.pn > 5 && c.space > 12 && c.lane > 3; if (suit) { k++; gH += good(H); gI += good(I); gN += good(N); } else if (c.pn < 2.2) { np++; pH += good(H); pI += good(I); } }
  console.log(JSON.stringify({ n, call, onside: on / call, suitable: k, holdWin: gH / k, instWin: gI / k, holdNoCall: gN / k, pressed: np, pHold: pH / np, pInst: pI / np })); }
/* the balance: over cases with a called runner, holding (1 s) vs the instant pass, with or without a press */
function balance(N, trig, type = "lofted", lead = 6, filt = null, press = 0) { process.env.TYPE = type; process.env.LEAD = String(lead); let n = 0, h = 0, i = 0, cl = 0;
  for (const c of cases(N, filt, { trig, press })) { const H = RU.play(c.M, [{ aim: c.aim, t: 1.2, hold: 1 }]); if (!H.dec[0].read || H.dec[0].read.call < 0) continue; const I = RU.play(c.M, [{ aim: c.aim, t: .2 }]); n++; h += good(H); i += good(I); if (H.dec[0].out === 'closed') cl++; }
  delete process.env.TYPE; delete process.env.LEAD; return { n, hold: h / n, inst: i / n, closed: cl / n }; }
module.exports.balance = balance;
/* the ground ball test: each pass is aimed for the lane as it is at its own release (as a player sees it); suitable = space behind, no press, a clear lane */
function ground(N, type = 'through', lead = 6) { process.env.TYPE = type; process.env.LEAD = String(lead); const f = c => c.pn > 5 && c.space > 12 && c.lane > (+process.env.LANE || 3); const Hc = new Map(cases(N, f, { at: .2 }).map(c => [c.s, c])); let n = 0, h = 0, i = 0;
  for (const c of cases(N, f, { at: 1.2 })) { const ci = Hc.get(c.s); if (!ci) continue; const H = RU.play(c.M, [{ aim: c.aim, t: 1.2, hold: 1 }]); if (!H.dec[0].read || H.dec[0].read.call < 0) continue; const I = RU.play(ci.M, [{ aim: ci.aim, t: .2 }]); n++; h += good(H); i += good(I); }
  delete process.env.TYPE; delete process.env.LEAD; return { n, hold: h / n, inst: i / n }; }
module.exports.ground = ground;
/* lane of a ball from B to Q against the defenders in S (the closest any defender is to its path) */
function laneIn(S, B, Q) { let lane = 99; S.D.forEach(d => { const vx = Q[0] - B[0], vz = Q[1] - B[1], L2 = vx * vx + vz * vz, u = Math.max(0, Math.min(1, ((d[0] - B[0]) * vx + (d[1] - B[1]) * vz) / L2)); lane = Math.min(lane, hyp(B[0] + vx * u - d[0], B[1] + vz * u - d[1])); }); return lane; }
/* well-timed ground through balls: aimed for a lane that is clear (minL) as the ball is played, with the runner called (hold) or not (same aim, same moment) */
function timed(N, type = 'through', lead = 6, minL = 4.5) { process.env.TYPE = type; process.env.LEAD = String(lead); let n = 0, h = 0, z = 0, cut = 0, cutH = 0, tn = 0, tH = 0;
  for (const c of cases(N, c => c.pn > 5 && c.space > 12, { at: 1.2 })) { const H = RU.play(c.M, [{ aim: c.aim, t: 1.2, hold: 1 }]), d = H.dec[0]; if (!d.read || d.read.call < 0) continue;
    const S = G.stateAt(c.M, 1.2, H.ev), B = d.from, Q = [B[0] + c.aim.dx, B[1] + c.aim.dz], N0 = RU.play(c.M, [{ aim: c.aim, t: 1.2, hold: 0 }]);
    const ln = laneIn(S, B, Q); if (ln >= minL) { n++; h += good(H); z += good(N0); } else { cut++; cutH += good(H); if (ln < 2) { tn++; tH += good(H); } } }
  delete process.env.TYPE; delete process.env.LEAD; return { n, hold: h / n, noCall: z / n, bad: cut, badHold: cutH / cut, tight: tn, tightHold: tH / tn }; }
module.exports.timed = timed;
