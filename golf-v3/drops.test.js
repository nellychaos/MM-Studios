// Scout Swing drops: node golf-v3/drops.test.js. The penalty and relief rules (rules.js): water, out of bounds, the safety net, and the
// v9 clean drop (from DROPS_FROM). Part 1 locks the old rule: every day before DROPS_FROM must replay exactly as it did, so the stroke
// results below (found 2026-11-13 on release-8, before the v9 drops) and the frozen rounds in drops-golden.json must never change.
const RU = require('./rules.js'), HO = require('./holes.js'), REP = require('../api/_lib/replay/swing.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const OLD = '2026-11-10'; // a day on the old rule
// ---------- 1. the old rule, locked ----------
// [hole, aim (centidegrees), power, club, the ball after the stroke] from the tee: the water ones drop by sim.js backOff (stroke + 1), the out of
// bounds ones play again from the tee (stroke and distance)
const LOCK = [
  ["lakeside", 34330, 500, "D", [-21.810065,95.838921]],
  ["lakeside", 34830, 500, "D", [-19.763311,92.450921]],
  ["hp2", 34091, 500, "D", [-24.970252,78.899548]],
  ["hp2", 34591, 500, "D", [-20.988005,76.955439]],
  ["sm3v2", 5595, 1000, "D", [151.846838,121.491365]],
  ["sm6v2", 35743, 500, "D", [-1.646014,61.861565]],
  ["sm6v2", 243, 750, "D", [2.724671,50.893245]],
  ["my5", 32500, 500, "D", [-43.862548,63.115865]],
  ["my5", 33000, 500, "D", [-31.056394,64.687726]],
  ["my8", 31915, 500, "D", [-32.143066,39.432215]],
  ["my8", 32415, 500, "D", [-31.162132,41.28684]],
  ["my9", 2889, 500, "D", [48.230039,84.49843]],
  ["my9", 3389, 500, "D", [60.267268,86.161112]],
  ["my1", 1398, 750, "D", [36.638905,170.600299]],
  ["my1", 1898, 500, "D", [40.987619,139.460662]],
  ["sm3", 1844, 1000, "D", [48.461947,212.078519]],
  ["sm3", 2344, 1000, "D", [42.655063,138.111245]],
  ["lakeside", 32330, 1000, "D", [0,0]],
  ["lakeside", 32330, 750, "D", [0,0]],
  ["longwater", 31735, 1000, "D", [0,0]],
  ["longwater", 31735, 750, "D", [0,0]],
  ["creek", 32307, 1000, "D", [0,0]],
  ["creek", 32307, 750, "D", [0,0]],
  ["dogleg", 32968, 1000, "D", [0,0]],
  ["dogleg", 33468, 1000, "D", [0,0]],
  ["hp2", 31591, 1000, "D", [0,0]],
  ["hp2", 31591, 750, "D", [0,0]],
  ["hp6", 31796, 1000, "D", [0,0]],
  ["hp6", 31796, 750, "D", [0,0]],
  ["sm3v2", 33595, 1000, "D", [0,0]],
  ["sm6v2", 32743, 1000, "D", [0,0]],
  ["sm6v2", 32743, 750, "D", [0,0]],
  ["sm4v2", 32165, 1000, "D", [0,0]],
  ["sm4v2", 32165, 750, "D", [0,0]],
  ["my5", 32000, 1000, "D", [0,0]],
  ["my5", 32500, 1000, "D", [0,0]],
  ["my8", 31915, 1000, "D", [0,0]],
  ["my8", 31915, 750, "D", [0,0]],
  ["my9", 31889, 1000, "D", [0,0]],
  ["my9", 31889, 750, "D", [0,0]],
  ["my1", 31898, 1000, "D", [0,0]],
  ["my1", 31898, 750, "D", [0,0]],
  ["sm3", 32344, 1000, "D", [0,37]],
  ["sm3", 32344, 750, "D", [0,37]],
];
{ const R = RU.round(OLD, 'daily'); let w = 0, o = 0;
  for (const [id, a, p, club, ball] of LOCK) { const n = RU.stroke(R, id, RU.start(id), { hole: 1, type: 'stroke', a, p, sx: 0, sy: 0, club, ms: 400 });
    const same = Math.abs(n.ball[0] - ball[0]) < 1e-6 && Math.abs(n.ball[1] - ball[1]) < 1e-6 && n.strokes === 2 && !n.drop;
    if (n.pen === 'water') w++; if (n.pen === 'ob') o++; ok(same && (n.pen === 'water' || n.pen === 'ob'), `old rule: ${id} ${club} ${a} ${p} gives ${n.pen} at ${n.ball.map(v => v.toFixed(6))} (locked ${ball})`); }
  ok(w === 17 && o === 27, `old rule: 17 water and 27 out of bounds strokes keep their results (${w}, ${o})`); }
// the frozen rounds: real logs from days before DROPS_FROM, each with water penalties, replay to the same card (rules.js and the server replay)
{ const G = require('./drops-golden.json'); ok(G.length >= 9, 'old rule: the frozen rounds are there (' + G.length + ')');
  for (const g of G) { const R = Object.assign(RU.round(g.key, g.mode), { level: g.level }), r = RU.recordFrom(R, g.inputs);
    ok(JSON.stringify(r.strokes) === JSON.stringify(g.strokes) && JSON.stringify(r.putts) === JSON.stringify(g.putts) && JSON.stringify(r.holes) === JSON.stringify(g.holes), `old rule: the ${g.mode} of ${g.key} (${g.pens} penalties) keeps its card ${g.strokes.join('-')} (now ${r.strokes.join('-')})`);
    const x = REP.replay({ key: g.key, mode: g.mode, level: g.level, holes: g.holes, strokes: g.strokes, putts: g.putts, total: g.total, toPar: g.total - g.holes.reduce((a, id) => a + HO.hole(id).par, 0) }, g.inputs);
    ok(x.matched, `old rule: the server replay still verifies the ${g.mode} of ${g.key}: ${x.problems.join('; ') || 'ok'}`); } }
console.log(`\n${pass} passed, ${fail} failed (Scout Swing drops)`); if (fail) process.exit(1);
