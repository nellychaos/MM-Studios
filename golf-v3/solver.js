// Scout Golf v3 solver: plays a hole stroke by stroke with a search over club, aim, power and strike point.
// mode 'stock' = centre strikes only (a player who does not shape), 'full' = the whole strike pad (a player who shapes).
// Each pick is checked again with small aim and power errors, so the solver plays like a good human, not a perfect robot.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, SIM = node ? require('./sim.js') : root.GolfSim, HO = node ? require('./holes.js') : root.GolfHoles, RU = node ? require('./rules.js') : root.GolfRules;
  const LIEPEN = { tee: 0, fairway: 0, fringe: 0, green: 0, semi: .08, rough: .22, fescue: .65, bunker: .25, pot: .55, waste: .12, path: .05 };
  // expected strokes to hole out from distance d on a lie (a rough tour baseline)
  function expect(H, x, y) { const d = Math.hypot(H.cup[0] - x, H.cup[1] - y), s = H.surf(x, y);
    if (s === 'green') return d < .6 ? 1 : d < 2 ? 1.2 + d * .1 : d < 6 ? 1.45 + (d - 2) * .08 : d < 15 ? 1.77 + (d - 6) * .025 : 2 + Math.min(.5, (d - 15) * .02);
    const b = d < 20 ? 2.2 + d * .02 : d < 100 ? 2.6 + (d - 20) * .004 : d < 200 ? 2.92 + (d - 100) * .0028 : d < 300 ? 3.2 + (d - 200) * .007 : 3.9 + (d - 300) * .004;
    return b + (LIEPEN[s] || 0) + (s === 'fringe' && d < 15 ? -.3 : 0); }
  function value(H, r) { if (r.holed) return 0; if (r.water || r.ob) return 1 + expect(H, ...(r.water ? r.drop : r.from)); return expect(H, r.end[0], r.end[1]); }
  // putt aims: a coarse fan for breaking putts plus a fine one round the pin, since the cup is only 108 mm wide
  const PUTT_AIMS = []; for (let a = -12; a <= 12; a += .75) PUTT_AIMS.push(a); for (let a = -2.5; a <= 2.5; a += .25) if (Math.abs(a / .75 - Math.round(a / .75)) > 1e-6) PUTT_AIMS.push(a);
  function candidates(H, ball, lie, mode) {
    const d = Math.hypot(H.cup[0] - ball[0], H.cup[1] - ball[1]), pin = Math.atan2(H.cup[0] - ball[0], H.cup[1] - ball[1]) * 180 / Math.PI, C = [];
    if (lie === 'green' || (lie === 'fringe' && d < 14)) { const pm = RU.puttMax(d);
      for (const a of PUTT_AIMS) for (const k of [.92, 1, 1.08, 1.18, 1.3, 1.45, 1.65, 1.9, 2.2, 2.6]) C.push({ club: 'P', a: pin + a, p: Math.min(1, Math.sqrt((d * k + .3) / pm)), sx: 0, sy: 0 }); return C; }
    const S = mode === 'stock' ? [[0, 0]] : [[0, 0], [-6, 0], [6, 0], [0, 6], [0, -6], [-6, 6], [6, 6], [-6, -5], [6, -5]];
    for (const c of SIM.CLUBS) { if (!c.carry || !SIM.allowed(c.id, lie)) continue; if (c.carry > d * 1.6 + 40 && c.id !== 'SW') continue; if (c.id === 'D' && lie !== 'tee') continue;
      const P = c.carry < d * .8 ? [1] : c.id === 'SW' || c.id === 'PW' || c.id === 'GW' || c.id === 'LW' ? [1, .85, .7, .55, .42, .3, .2, .13] : [1, .9, .8];
      for (let a = -28; a <= 28; a += 4) for (const p of P) for (const [sx, sy] of S) C.push({ club: c.id, a: pin + a, p, sx, sy }); }
    return C; }
  function playStroke(R, id, st, mode, v2) {
    const H = HO.hole(id), lie = H.surf(...st.ball), w = RU.windFor(R, id, st.strokes), d = Math.hypot(H.cup[0] - st.ball[0], H.cup[1] - st.ball[1]), pm = RU.puttMax(d);
    const SW = node ? require('./swing.js') : root.GolfSwing;
    // v2 = the new skill controls: the solver swings square and smooth (path 0, wob 4), and the lie bends it like it bends a player's
    const GOOD = { q: .93, path: 0, fight: 0 }, lv = RU.liesV ? RU.liesV(R) : 1, bv = RU.ballV ? RU.ballV(R) : 1, cv = RU.clubsV ? RU.clubsV(R) : 1; // lv: the lie version of the round (LIES.md) // a good amateur: mostly centred, the odd thin or fat one
    const run = c => { let r; if (v2) { const e = { a: Math.round(((c.a % 360) + 360) % 360 * 100), p: Math.max(1, Math.round(c.p * 1000)), sx: c.sx, sy: c.sy, club: c.club, ms: 900, c: SW.kindFor(c.club), path: 0, wob: 16 }, k = SW.resolve(e, RU.slopeAt(H, st.ball, e.a / 100, lv));
        r = SIM.shoot(H, st.ball, e.a / 100, c.club, k.p, c.club === 'P' ? 0 : k.sx, c.club === 'P' ? 0 : k.sy, w.v, { puttMax: pm, ms: 900, lie, acc: k.acc, strike: k, noPin: RU.flagOut(d, c.club), lieV: lv, ballV: bv, clubV: cv }); }
      else r = SIM.shoot(H, st.ball, c.a, c.club, c.p, c.sx, c.sy, w.v, { puttMax: pm, ms: 400, lie, strike: c.club === 'P' ? null : GOOD, noPin: RU.flagOut(d, c.club), lieV: lv, ballV: bv, clubV: cv }); r.from = st.ball; return value(H, r); };
    const pin = Math.atan2(H.cup[0] - st.ball[0], H.cup[1] - st.ball[1]) * 180 / Math.PI, off = c => Math.abs((((c.a - pin) % 360) + 540) % 360 - 180); // ties go to the straighter line
    const C = candidates(H, st.ball, lie, mode).map(c => (c.v = run(c), c)).sort((a, b) => a.v - b.v || off(a) - off(b)).slice(0, 24);
    // a good human: aim and power errors (a normal spread), stronger on full shots. Rank the top picks over the same error samples.
    const putt = C[0].club === 'P', sa = putt ? 1.1 : 3, sp = putt ? .07 : .06, NS = 10, ER = [];
    for (let i = 0; i < NS; i++) { const u = R.rng(st.strokes * 7919 + i), g = () => { let t = 0; for (let k = 0; k < 4; k++) t += u(); return (t - 2) * 1.73; }; ER.push([g() * sa, g() * sp]); }
    for (const c of C) { let t = 0; for (const [ea, ep] of ER) t += run({ ...c, a: c.a + ea, p: Math.max(.02, Math.min(1, c.p * (1 + ep))) }); c.r = t / NS; }
    C.sort((a, b) => a.r - b.r || off(a) - off(b)); const b = C[0], ex = R.err ? R.err() : [0, 0];
    const o = { hole: 0, a: Math.round((((b.a + ex[0] * sa) % 360) + 360) % 360 * 100), p: Math.max(1, Math.min(1000, Math.round(b.p * (1 + ex[1] * sp) * 1000))), sx: b.sx, sy: b.sy, club: b.club, ms: 400, plan: b.r };
    if (v2) Object.assign(o, { ms: 900, c: SW.kindFor(b.club), path: 0, wob: 16 }); return o; }
  // seed: the solver's own hand errors when it plays (another seed is another day of form). seed 0 = no errors.
  function playHole(R0, id, mode, k = 1, seed = 1, v2 = false) { const u = RU.rng(RU.hash('hand:' + seed + id)), g = () => { let t = 0; for (let i = 0; i < 4; i++) t += u(); return (t - 2) * 1.73; };
    const R = { ...R0, rng: s => RU.rng(RU.hash('plan:' + s)), err: seed ? () => [g(), g()] : null }; let st = RU.start(id); const log = [];
    while (!st.done) { const e = playStroke(R, id, st, mode, v2); e.hole = k; log.push(e); st = RU.stroke(R, id, st, e); }
    return { strokes: st.strokes, log }; }
  const API = { playHole, playStroke, expect };
  if (node) module.exports = API; else root.GolfSolver = API;
})(typeof window !== 'undefined' ? window : globalThis);
