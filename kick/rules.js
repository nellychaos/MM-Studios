// Scout Kick rules: levels (real football moments), the daily, touches and stars. Each level: the ball at Scout's feet, teammates
// with their runs, defenders (a wall stands and jumps), a keeper. Draw a line; KickSim picks the strike and plays it. A pass to a
// teammate gives the next line from where he takes it, after everyone's runs. Stars: one for the goal; one for doing it in the
// level's touches; one for precision: every pass at a weight a player can take in stride (4 to 12 m/s along the ground, or a cross
// he can attack) and a finish in the corners (outside 2.4 m of the centre, or above 1.6 m). Plain JS. Browser: window.KickRules.
(function (root) {
  const SIM = typeof module !== 'undefined' ? require('./sim.js') : root.KickSim;
  const CORE = typeof module !== 'undefined' ? require('../core/mm-studios-core.js') : root.MMStudios;
  const LAUNCH = '2026-11-02'; // Daily No. 1 until the go-live day is set (then it never changes)
  const D = CORE.daily({ game: 'kick', launch: LAUNCH });
  const KZ = -0.9; // the keeper's line
  // mates: [x, z, runX, runZ] (the run takes 2 s from the strike). defs: [x, z] or [x, z, 1] for a wall player. run: Scout's own run after he passes
  const LEVELS = [
    { id: 'l1', name: 'Edge of the box', ball: [-3, -19], mates: [], defs: [[-1, -12]], keeper: 0, par: 1, tip: 'Draw where you want it to go. Bend the line to curl it.' },
    { id: 'l2', name: 'Through ball', ball: [-2, -36], mates: [[8, -31, -3, 15]], defs: [[-5, -26], [0, -26], [5, -26.5], [3, -14]], keeper: 0, par: 2, tip: 'Play it into his run, not to his feet. Weight it by how fast you draw.' },
    { id: 'l3', name: 'One two', ball: [-6, -28], run: [4, 14], mates: [[1, -22, 0, 0]], defs: [[-4, -21], [-1, -18], [4, -16]], keeper: 0, par: 3, tip: 'Give it, go, and get it back.' },
    { id: 'l4', name: 'Switch of play', ball: [-22, -40], mates: [[20, -34, -3, 12]], defs: [[-8, -34], [-2, -31], [4, -30], [10, -18]], keeper: 0, par: 2, tip: 'Draw slowly to lift it. Find the far side.' },
    { id: 'l5', name: 'Far post', ball: [22, -13], mates: [[0, -14, -5, 9]], defs: [[4, -4.5], [1.5, -7], [8, -10]], keeper: 1.5, par: 2, tip: 'A slow line is a cross. Aim beyond the far post for his run.' },
    { id: 'l6', name: 'Over the wall', ball: [3, -22], mates: [], defs: [[2.6, -13.0, 1], [2.1, -13.05, 1], [1.6, -13.1, 1], [3.1, -12.95, 1]], keeper: -0.8, par: 1, tip: 'Up and over, and back down. Bend it.' },
  ];
  const world = (lv, st, wind) => ({ mates: st.mates, defs: lv.defs, keeper: lv.keeper == null ? null : { x: st.keeper != null ? st.keeper : lv.keeper, z: KZ }, wind: wind || lv.wind || null, passer: st.passer });
  // play a level from a log of lines; stops at a goal, a lost ball, or 5 lines
  function run(lv, lines, o = {}) {
    const st = { mates: lv.mates.map(m => m.slice()), passer: -1 }; if (lv.run) st.mates.push([lv.ball[0], lv.ball[1], lv.run[0], lv.run[1]]);
    if (lv.run) st.passer = st.mates.length - 1; let from = lv.ball.slice(), touches = 0, last = null, precise = true; const steps = [];
    for (const line of lines.slice(0, 5)) { const r = SIM.fly(world(lv, st, o.wind), from, line, o); if (r.kind === 'none') continue; touches++; steps.push(r); last = r;
      if (r.kind !== 'pass') break;
      if (!(r.pace >= 4 && r.pace <= 12 || r.high && r.pace <= 18)) precise = false;
      // everyone finishes their runs; the receiver has the ball, the passer stops; Scout (if he ran) is a teammate from here on
      st.mates = r.mates.map((p, i) => [p[0], p[1], 0, 0]); from = r.at.slice(); st.passer = r.to; }
    const goal = !!last && last.kind === 'goal', corner = goal && (Math.abs(last.gx) > 2.4 || last.gy > 1.6);
    return { goal, touches, precise: goal && precise && corner, stars: goal ? 1 + (touches <= lv.par ? 1 : 0) + (precise && corner ? 1 : 0) : 0, end: last ? last.kind : 'none', steps };
  }
  // the daily: three moments built from the date (the same for everyone), one go at each, scored by stars
  function daily(key) {
    const P = D.pick(key), Rn = CORE.rng(P.seed), j = (v, a) => Math.round((v + (Rn() - .5) * 2 * a) * 10) / 10, side = Rn() < .5 ? -1 : 1, flip = l => l.map(p => [p[0] * side, ...p.slice(1)].map((v, i) => (i === 2 ? v * side : v)));
    const wmph = Math.floor(Rn() * 12), wd = Rn() * 6.283, wind = [Math.round(wmph * .447 * SIM.DM.msin(wd) * 100) / 100, Math.round(wmph * .447 * SIM.DM.mcos(wd) * 100) / 100];
    const pick = [LEVELS[0], LEVELS[1 + Math.floor(Rn() * 3)], LEVELS[5]], names = ['Warm up', 'Build up', 'Big moment'];
    const levels = pick.map((b, i) => ({ id: 'd' + (i + 1), name: names[i] + ', ' + b.name.toLowerCase(), ball: [j(b.ball[0], 1.2) * side, j(b.ball[1], 1.2)], run: b.run ? [b.run[0] * side, b.run[1]] : undefined,
      mates: flip(b.mates.map(m => [j(m[0], 1.5), j(m[1], 1.5), m[2], m[3]])), defs: b.defs.map(d => d[2] ? [d[0] * side, d[1], 1] : [j(d[0], 1.5) * side, j(d[1], 1.5)]), keeper: b.keeper * side, par: b.par, wind }));
    // the wall is put back 9.15 m off the moved ball, on the line to the near post
    const w = levels[2], near = w.ball[0] >= 0 ? 3.0 : -3.0, dx = near - w.ball[0], dz = -w.ball[1], dl = Math.hypot(dx, dz), ux = dx / dl, uz = dz / dl;
    w.defs = w.defs.map((d, i) => [Math.round((w.ball[0] + ux * 9.15 - uz * (i - 1.5) * .5) * 100) / 100, Math.round((w.ball[1] + uz * 9.15 + ux * (i - 1.5) * .5) * 100) / 100, 1]);
    return { key, no: P.no, levels, mph: wmph, wind };
  }
  function recordFrom(day, logs) { const res = day.levels.map((lv, i) => run(lv, logs[i] || [], { wind: day.wind }));
    return { key: day.key, no: day.no, stars: res.map(x => x.stars), touches: res.map(x => x.touches), total: res.reduce((a, x) => a + x.stars, 0) }; }
  // the server replay check for a claimed daily (here until api/_lib/replay/kick.js exists, see PORT-NOTES.md)
  function replay(rec, logs) { const out = { game: 'kick', matched: false, problems: [] };
    if (!Array.isArray(logs) || logs.length !== 3) { out.problems.push('a daily has three levels'); return out; }
    for (const L of logs) for (const line of L) if (!line || !Array.isArray(line.pts) || line.pts.length > 400 || typeof line.ms !== 'number' || line.pts.some(p => !Array.isArray(p) || p.some(v => typeof v !== 'number' || !isFinite(v) || Math.abs(v) > 80))) out.problems.push('a line has bad points');
    if (out.problems.length) return out; const got = recordFrom(daily(rec.key), logs);
    out.matched = got.total === rec.total && JSON.stringify(got.stars) === JSON.stringify(rec.stars) && JSON.stringify(got.touches) === JSON.stringify(rec.touches); if (!out.matched) out.problems.push('the card does not match the lines'); out.record = got; return out; }
  const strip = rec => rec.stars.map(s => '\u2605'.repeat(s) + '\u2606'.repeat(3 - s)).join(' ');
  const API = { LAUNCH, KZ, LEVELS, world, run, daily, recordFrom, replay, strip, core: D };
  root.KickRules = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
