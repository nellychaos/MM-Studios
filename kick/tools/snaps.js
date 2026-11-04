// Snap finder: plays the bot's chain (up to 4 touches) and samples every player at 20 Hz of moment time through stateAt, the model the
// view renders. Flags a frame where a man moves faster than a human can (11 m/s), changes velocity faster than his grip allows
// (35 m/s2, a hard plant is about 9 to 12), or turns his body more than 20 rad/s. node kick/tools/snaps.js [seeds]
const G = require('../moments.js'), RU = require('../rules.js'), hyp = (x, z) => Math.sqrt(x * x + z * z), DT = 1 / 20; /* 20 Hz: positions are kept to the centimetre, so finer sampling reads rounding as acceleration */
function snaps(n = 60, s0 = 1) { const W = { pos: 0, acc: 0, turn: 0, frames: 0, snaps: 0, where: {} };
  for (let s = s0; s < s0 + n; s++) { const M = G.make(s, .5), { lines } = RU.bot(M), r = RU.play(M, lines.slice(0, 4)), T1 = Math.min(r.T || 0, 14);
    let pA = null, pv = null, ph = null; for (let T = 0; T <= T1; T += DT) { const S = G.stateAt(M, T, r.ev), P = S.A.concat(S.D), H = S.Dh; W.frames++;
      if (pA) P.forEach((p, i) => { const vx = (p[0] - pA[i][0]) / DT, vz = (p[1] - pA[i][1]) / DT, sp = hyp(vx, vz); if (sp > W.pos) W.pos = sp; let bad = sp > 11 ? 'speed' : null;
        if (pv) { const a = hyp(vx - pv[i][0], vz - pv[i][1]) / DT; if (a > W.acc && sp <= 11) W.acc = a; if (!bad && a > 35) bad = 'accel'; }
        if (i >= S.A.length && ph) { const j = i - S.A.length, h = H[j], q = ph[j], c = h[0] * q[0] + h[1] * q[1], w = Math.acos(Math.max(-1, Math.min(1, c / ((hyp(h[0], h[1]) * hyp(q[0], q[1])) || 1)))) / DT; if (w > W.turn) W.turn = w; if (!bad && w > 20) bad = 'turn'; }
        if (bad) { W.snaps++; const k = bad + (i < S.A.length ? ':att' : ':def') + ':' + (G.holderAt ? '' : '') + evKind(r.ev, T); W.where[k] = (W.where[k] || 0) + 1; } });
      pv = pA ? P.map((p, i) => [(p[0] - pA[i][0]) / DT, (p[1] - pA[i][1]) / DT]) : null; pA = P.map(p => p.slice()); ph = H.map(h => h.slice()); } }
  W.rate = W.snaps / W.frames; return W; }
function evKind(ev, T) { let e = ev[0], prev = null; for (const x of ev) if (x.t <= T + 1e-9) { prev = e; e = x; } return e.kind + (T - e.t < .05 ? '-start' : ''); }
if (require.main === module) console.log(JSON.stringify(snaps(+(process.argv[2] || 60))));
module.exports = { snaps };
