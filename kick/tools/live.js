// The game's live path, headless: the same calls game.js makes each frame (RU.play for the moment, RU.closedAt, the aim slow-mo curve,
// RU.LIVE.build on the LIVE cadence while he aims, bodies posed from the preview, labels from G.runLabel on those same events).
// node kick/tools/live.js [seeds]
const G = require('../moments.js'), RU = require('../rules.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
const AIMW = 2.4, RAMP = .6, AIMRATE = .35, DT = 1 / 60; // game.js live(): slow while he aims, ramp back to full speed
/* hold an aim from aimAfter (live seconds into the touch) until Closed down; aimAt(S, h) gives the pull */
function holdAim(M, res, T0, aimAfter, aimAt, onFrame) { const ev = res.ev, h = res.h, closeAt = RU.closedAt(M, ev, h, T0, T0 + 8); let clock = 0, aimT = 0, pvAt = -9, evP = null, aim0 = null; const mem = {};
  while (true) { const aiming = clock >= aimAfter; let rate = 1; if (aiming) { if (aim0 == null) aim0 = clock; aimT += DT; rate = aimT < AIMW ? AIMRATE : aimT < AIMW + RAMP ? AIMRATE + (1 - AIMRATE) * (aimT - AIMW) / RAMP : 1; }
    clock += DT * rate; const T = T0 + clock; if ((closeAt != null && T >= closeAt) || T > M.limit) return { closeAt, T };
    if (aiming && clock - aim0 >= RU.LIVE.start && clock - pvAt >= RU.LIVE.every) { pvAt = clock; const S = G.stateAt(M, T, ev); evP = RU.LIVE.build(M, ev, h, T, aimAt(S, h), T0 + aim0, mem); }
    const evL = (aiming && evP) || ev; onFrame(T, evL, G.stateAt(M, T, evL), h, aiming); } }
/* check-back as the player sees it: aim a through ball at a deep runner and hold to Closed down */
function checking(n = 60) { let moments = 0, shown = 0, frames = 0, chk = 0, agree = 0, agreeN = 0, aimedChk = 0;
  for (let s = 1; s <= n; s++) { const M = G.make(s), res = RU.play(M, []), h = res.h, j = M.A.findIndex((a, i) => i !== h && (a.run.type === 'behind' || a.run.type === 'thirdman')); if (j < 0) continue; moments++;
    const a = M.A[j], E = [a.x + a.run.vx * a.run.dur, a.z + a.run.vz * a.run.dur]; let seen = false;
    holdAim(M, res, 0, .3, (S, hh) => ({ dx: E[0] - S.A[hh][0], dz: E[1] - S.A[hh][1], curve: 0, type: 'through' }), (T, evL, S, hh) => { frames++;
      M.A.forEach((q, i) => { if (i === hh || q.run.type === 'hold' || !q.run.dur) return; const lb = G.runLabel(M, evL, i, T); if (lb.text !== 'checking') return; chk++; seen = true; if (i === j) aimedChk++;
        /* the label must match the body: a man labelled checking stands goal side of his raw script */
        agreeN++; const raw = G.callAt(evL, i, T) ? G.callPos(G.callAt(evL, i, T), T) : G.runPos(M, i, T); if (S.A[i][1] < raw[1] - .2) agree++; }); });
    if (seen) shown++; }
  const f = (x, y) => +(x / (y || 1)).toFixed(3); return { moments, shownRate: f(shown, moments), checkingFrames: chk, labelMatchesBody: f(agree, agreeN), aimedRunnerChecking: aimedChk }; }
/* the next touch as the game plays it: after a completed pass, the receiver's coast from r.T, with no aim and with an aim pulled square */
function nextTouch(n = 80) { let N = 0, moved = 0, sum = 0, bendN = 0, bend = 0;
  for (let s = 1; s <= n; s++) { const M = G.make(s, .5), E0 = G.options(M, 0), l = RU.lineFor(E0.B, E0.best); l.t = 0; const r = RU.play(M, [l]); if (r.end !== 'open' || r.dec[0].out !== 'pass') continue;
    const ho = r.ev.find(e => e.kind === 'hold' && e.i === r.h && Math.abs(e.t - r.T) < .06); if (!ho || !ho.v || hyp(ho.v[0], ho.v[1]) < .5) continue; N++;
    const p0 = G.stateAt(M, r.T, r.ev).A[r.h], p1 = G.stateAt(M, r.T + .7, r.ev).A[r.h], d = hyp(p1[0] - p0[0], p1[1] - p0[1]); sum += d; if (d > 1) moved++;
    const sp = hyp(ho.v[0], ho.v[1]); if (sp < 2.5) continue; const sx = -ho.v[1] / sp, sz = ho.v[0] / sp; let last = null;
    holdAim(M, r, r.T, 0, () => ({ dx: sx * 12, dz: sz * 12 - 6, curve: 0, type: 'ground' }), (T, evL, S, hh, aiming) => { if (aiming && T <= r.T + .75) last = [T, S.A[hh]]; });
    if (last) { const u = G.stateAt(M, last[0], r.ev).A[r.h]; bendN++; bend += (last[1][0] - u[0]) * sx + (last[1][1] - u[1]) * sz; } }
  return { receives: N, movedRate: +(moved / (N || 1)).toFixed(3), meanMove: +(sum / (N || 1)).toFixed(2), steered: bendN, meanBend: +(bend / (bendN || 1)).toFixed(2) }; }
if (require.main === module) { const n = +(process.argv[2] || 60); console.log(JSON.stringify({ checking: checking(n), nextTouch: nextTouch(n + 20) }, null, 1)); }
module.exports = { holdAim, checking, nextTouch };
