// Scout Golf solver (v2): proves each hole can be played in par, and plays a decent round for tests and the demo.
// It only uses the flight engine's public API and real stroke inputs { a, p, sx, sy, ms }.
// Node: require('./solver.js')(MMFlight). Browser: window.GolfSolver = makeSolver(window.MMFlight).
(function (root) {
  function makeSolver(F) {
    const deg = (dx, dy) => { let a = Math.atan2(dx, dy) * 180 / Math.PI; if (a < 0) a += 360; return a; };
    const STRIKES = [[0, 0], [0, 10], [0, -10], [-10, 0], [10, 0], [0, 5], [0, -5], [-6, 4], [6, 4]];
    // how many more strokes from here, roughly (lower is better)
    function est(C, p, surface) {
      const d = Math.hypot(p[0] - C.cup[0], p[1] - C.cup[1]);
      if (surface === 'green') return d < 0.9 ? 1 : d < 7 ? 1.35 + d * 0.04 : 1.75 + d * 0.03;
      const lie = surface === 'sand' ? 0.45 : surface === 'rough' ? 0.25 : 0;
      return 1.9 + d / 52 + lie;
    }
    function candidates(C, ball) {
      const out = [], ac = deg(C.cup[0] - ball[0], C.cup[1] - ball[1]), d = Math.hypot(C.cup[0] - ball[0], C.cup[1] - ball[1]);
      if (F.isPutt(C, ball)) {
        for (let da = -9; da <= 9; da += 0.75) for (let p = 20; p <= 1000; p += 20) out.push({ a: Math.round(((ac + da + 360) % 360) * 100), p, sx: 0, sy: 0, ms: 420 });
        return out;
      }
      const offs = [0, -3, 3, -7, 7, -12, 12, -18, 18, -26, 26, -36, 36, -50, 50];
      for (const da of offs) for (let p = 150; p <= 1000; p += 50) for (const [sx, sy] of STRIKES) out.push({ a: Math.round(((ac + da + 360) % 360) * 100), p, sx, sy, ms: 420 });
      return out;
    }
    const seedK = (seed, k) => ((seed >>> 0) + k * 7919) >>> 0;
    // one good stroke from where the ball lies: holes out if it can, else the best estimate
    function greedy(hole, ball, o) {
      o = o || {}; const C = F.course(hole); let best = null;
      for (const c of candidates(C, ball)) { const r = F.runStroke(C, ball, c, { seed: o.seed, wind: o.wind }); if (!r.ok) continue;
        const sc = r.holed ? 0 : r.water ? 9 + est(C, ball, F.surfaceAt(C, ball)) : est(C, r.end, r.surface); if (!best || sc < best.sc) best = { sc, input: c, res: r }; }
      return best;
    }
    // beam search for the fewest strokes. o: { seed, wind, beam, maxStrokes }
    function solve(hole, o) {
      o = o || {}; const C = F.course(hole), beam = o.beam || 4, maxS = o.maxStrokes || hole.par + 1;
      let states = [{ ball: hole.tee.slice(), strokes: 0, inputs: [] }], best = null;
      for (let depth = 0; depth < maxS && states.length; depth++) {
        const next = [];
        for (const s of states) for (const c of candidates(C, s.ball)) {
          const r = F.runStroke(C, s.ball, c, { seed: seedK(o.seed, s.inputs.length), wind: o.wind }); if (!r.ok) continue;
          const strokes = s.strokes + 1 + (r.water ? F.TUNE.penalty : 0), st = { ball: r.end, strokes, inputs: s.inputs.concat([c]), shot: r.shot };
          if (r.holed) { if (!best || strokes < best.strokes) best = st; continue; }
          st.score = strokes + est(C, r.end, r.surface); next.push(st);
        }
        if (best && best.strokes <= depth + 2) break;
        next.sort((a, b) => a.score - b.score); const seen = []; states = [];
        for (const s of next) { if (seen.some(p => Math.hypot(p[0] - s.ball[0], p[1] - s.ball[1]) < 1.5)) continue; seen.push(s.ball); states.push(s); if (states.length >= beam) break; }
      }
      return best ? { strokes: best.strokes, inputs: best.inputs } : null;
    }
    // a quick golfer: greedy all the way (what the tests and the playthrough use)
    function playGreedy(hole, o) {
      o = o || {}; const C = F.course(hole), cap = o.cap || hole.par + 4; let ball = hole.tee.slice(), strokes = 0; const inputs = [];
      while (strokes < cap) { const g = greedy(C, ball, { seed: seedK(o.seed, inputs.length), wind: o.wind }); if (!g) break; inputs.push(g.input); strokes += 1 + (g.res.water ? 1 : 0); ball = g.res.end; if (g.res.holed) return { strokes, inputs, holed: true }; }
      return { strokes, inputs, holed: false };
    }
    return { solve, greedy, playGreedy, candidates, est, STRIKES };
  }
  if (typeof module !== 'undefined') module.exports = makeSolver;
  if (typeof window !== 'undefined' && window.MMFlight) window.GolfSolver = makeSolver(window.MMFlight);
})(typeof window !== 'undefined' ? window : globalThis);
