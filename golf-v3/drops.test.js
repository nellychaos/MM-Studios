// Scout Swing drops: node golf-v3/drops.test.js. The penalty and relief rules (rules.js): water, out of bounds, the safety net, and the
// clean drop (from DROPS_FROM). Part 1 locks the old rule: every day before DROPS_FROM must replay exactly as it did, so the stroke
// results below (found 2026-11-13 on release-8, before the clean drops) and the frozen rounds in drops-golden.json must never change.
const RU = require('./rules.js'), HO = require('./holes.js'), REP = require('../api/_lib/replay/swing.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const OLD = '2026-11-10'; // the day whose sky the locked strokes below were found on (2026-11-13). The four v2 courses and the clean drops
// start on 2026-11-09 (Nelson, 2026-11-13: the new Daily now), so the locked strokes force the old rule with R.dropsV: 1, and the version
// checks use PRE, the day before DROPS_FROM
const PRE = new Date(Date.parse(RU.DROPS_FROM) - 864e5).toISOString().slice(0, 10);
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
{ const R = { ...RU.round(OLD, 'daily'), dropsV: 1 }; let w = 0, o = 0;
  for (const [id, a, p, club, ball] of LOCK) { const n = RU.stroke(R, id, RU.start(id), { hole: 1, type: 'stroke', a, p, sx: 0, sy: 0, club, ms: 400 });
    const same = Math.abs(n.ball[0] - ball[0]) < 1e-6 && Math.abs(n.ball[1] - ball[1]) < 1e-6 && n.strokes === 2 && !n.drop;
    if (n.pen === 'water') w++; if (n.pen === 'ob') o++; ok(same && (n.pen === 'water' || n.pen === 'ob'), `old rule: ${id} ${club} ${a} ${p} gives ${n.pen} at ${n.ball.map(v => v.toFixed(6))} (locked ${ball})`); }
  ok(w === 17 && o === 27, `old rule: 17 water and 27 out of bounds strokes keep their results (${w}, ${o})`); }
// the frozen rounds: real logs from days before DROPS_FROM, each with water penalties, replay to the same card (rules.js and the server replay)
// (the frozen logs dated from DROPS_FROM on were solver rounds of future days; since the start moved to 2026-11-09 those days play the
// new rule, so only the rounds before DROPS_FROM are old-rule rounds)
{ const G = require('./drops-golden.json').filter(g => g.key < RU.DROPS_FROM); ok(G.length >= 3, 'old rule: the frozen rounds before DROPS_FROM are there (' + G.length + ')');
  for (const g of G) { const R = Object.assign(RU.round(g.key, g.mode), { level: g.level }), r = RU.recordFrom(R, g.inputs);
    ok(JSON.stringify(r.strokes) === JSON.stringify(g.strokes) && JSON.stringify(r.putts) === JSON.stringify(g.putts) && JSON.stringify(r.holes) === JSON.stringify(g.holes), `old rule: the ${g.mode} of ${g.key} (${g.pens} penalties) keeps its card ${g.strokes.join('-')} (now ${r.strokes.join('-')})`);
    const x = REP.replay({ key: g.key, mode: g.mode, level: g.level, holes: g.holes, strokes: g.strokes, putts: g.putts, total: g.total, toPar: g.total - g.holes.reduce((a, id) => a + HO.hole(id).par, 0) }, g.inputs);
    ok(x.matched, `old rule: the server replay still verifies the ${g.mode} of ${g.key}: ${x.problems.join('; ') || 'ok'}`); } }
// ---------- 2. the clean drops ----------
const NEW = '2026-12-03', d = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
// which rule a round plays: ranked days before DROPS_FROM keep the old one; Free play and the Range always play the new one
ok(RU.DROPS_FROM === HO.SM2_FROM, `the drops change on the day the new Saltmarsh holes come in (${RU.DROPS_FROM})`);
ok(RU.dropsV(RU.round(PRE, 'daily')) === 1 && RU.dropsV(RU.round(PRE, 'weekend')) === 1, 'a Daily and a Weekend before DROPS_FROM play the old rule');
{ const D0 = RU.DROPS_FROM, prev = new Date(Date.parse(D0) - 864e5).toISOString().slice(0, 10);
  ok(RU.dropsV(RU.round(prev, 'daily')) === 1 && RU.dropsV(RU.round(D0, 'daily')) === 2 && RU.dropsV(RU.round(D0, 'weekend')) === 2, `the rule changes on ${D0}, not on ${prev}`); }
ok(RU.dropsV({ ...RU.round(OLD, 'daily'), mode: 'practice' }) === 2 && RU.dropsV({ ...RU.round(OLD, 'daily'), mode: 'course' }) === 2, 'the Range and Free play always play the new rule');
// a clean spot, by the written conditions (rules.js DROP), checked here point by point and not through dropCheck
function clean(H, p) { const [x, y] = p, D = RU.DROP, z = H.h(x, y), g = H.grad(x, y), why = [];
  if (RU.DROP_SURF[H.surf(x, y)] == null) why.push('surface ' + H.surf(x, y)); if (Math.sqrt(g[0] * g[0] + g[1] * g[1]) > D.slope) why.push('slope');
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
    if (Math.abs(H.h(x + c * D.stance, y + s * D.stance) - z) > D.rise + .05) why.push('stance'); if (H.surf(x + c * D.water, y + s * D.water) === 'water') why.push('water');
    if (Math.abs(H.h(x + c * D.lip, y + s * D.lip) - z) > D.lipRise + .2) why.push('bank'); }
  for (const t of H.trees) if (d(t, p) < D.trunk) why.push('trunk');
  if (RU.unplayable(H, p)) why.push('unplayable'); return [...new Set(why)]; }
// the same tee shots on the new rule: the water ones now drop on a clean spot; out of bounds is still stroke and distance
{ const R = { ...RU.round(OLD, 'daily'), dropsV: 2 }; let w = 0;
  for (const [id, a, p, club] of LOCK) { const H = HO.hole(id), n = RU.stroke(R, id, RU.start(id), { hole: 1, type: 'stroke', a, p, sx: 0, sy: 0, club, ms: 400 });
    if (n.pen === 'ob') { ok(n.strokes === 2 && n.ball[0] === H.tee[0] && n.ball[1] === H.tee[1] && n.drop.kind === 'back', `new rule: ${id} out of bounds plays again from the tee (stroke and distance)`); continue; }
    w++; const D = n.drop, why = D.kind === 'back' ? [] : clean(H, D.at);
    ok(n.pen === 'water' && n.strokes === 2 && why.length === 0, `new rule: ${id} ${club} ${a}: water, 1 stroke, drop ${D.kind} at ${D.at.map(v => v.toFixed(1))} is clean${why.length ? ' (' + why.join(', ') + ')' : ''}`);
    if (D.kind === 'near') ok(d(D.at, H.cup) >= d(D.from, H.cup) - 1e-9 && d(D.at, D.from) <= RU.DROP.reach, `new rule: ${id}: the drop is no nearer the hole than where the ball went in, and within ${RU.DROP.reach} m of it`);
    ok(H.surf(...D.from) !== 'water' || d(D.from, D.at) > 1, `new rule: ${id}: the entry point is on the bank`); }
  ok(w === 17, `new rule: all 17 water shots drop (${w})`); }
// an unplayable lie (found 2026-11-13): a drive that stops on a 46 % face on my2, and a 3 wood that stops at a drop-off
for (const [id, a, p, club, kind] of [['my2', 743, 850, 'D', 'face'], ['my2', 33143, 1000, '3W', 'drop-off']]) { const H = HO.hole(id), n = RU.stroke(RU.round(NEW, 'daily'), id, RU.start(id), { hole: 1, type: 'stroke', a, p, sx: 0, sy: 0, club, ms: 400 });
  ok(n.pen === 'unplayable' && n.strokes === 2 && RU.unplayable(H, n.last.end) && clean(H, n.ball).length === 0 && d(n.ball, H.cup) >= d(n.last.end, H.cup), `new rule: a ${club} that stops at a ${kind} on ${id} is unplayable: 1 stroke, a clean drop at ${n.ball.map(v => v.toFixed(1))} no nearer the hole`);
  const o = RU.stroke({ ...RU.round(OLD, 'daily'), dropsV: 1 }, id, RU.start(id), { hole: 1, type: 'stroke', a, p, sx: 0, sy: 0, club, ms: 400 }); ok(!o.pen, `old rule: the same ${club} is played where it lies`); }
// unplayable is never on the green, the fringe or in sand, and never where the ball is fine
{ let n = 0, bad = 0; for (const id of ['lakeside', 'sm5v2', 'my2', 'hp4']) { const H = HO.hole(id), [X0, X1, Y0, Y1] = H.spec.bounds;
    for (let y = Y0 + 2; y < Y1; y += 3) for (let x = X0 + 2; x < X1; x += 3) { const s = H.surf(x, y); if (!['green', 'fringe', 'bunker', 'pot', 'fairway'].includes(s)) continue; n++;
      const g = H.grad(x, y); if (RU.unplayable(H, [x, y]) && (s !== 'fairway' || Math.sqrt(g[0] ** 2 + g[1] ** 2) < .4)) bad++; } }
  ok(n > 1000 && bad === 0, `unplayable: never on the green, the fringe or in sand, and never on a fairway that is not a face (${n} spots, ${bad} wrong)`); }
// the drop zones (holes.js DROP_ZONES): every zone is a clean spot, its box takes water, and a ball in that water drops there
{ const Z = HO.SPECS.filter(s => s.drops); ok(Z.length >= 3, 'three holes name a drop zone: ' + Z.map(s => s.id).join(', '));
  for (const S of Z) { const H = HO.hole(S.id); for (const z of S.drops) { ok(clean(H, z.at).length === 0 && RU.dropCheck(H, z.at[0], z.at[1], null) >= 0, `${S.id}: the drop zone at ${z.at} is clean`);
    let wet = null; const b = z.box; for (let y = b[2]; y <= b[3] && !wet; y += 2) for (let x = b[0]; x <= b[1] && !wet; x += 2) if (H.surf(x, y) === 'water') wet = [x, y];
    ok(!!wet && RU.dropAt(H, wet, H.tee).kind === 'zone' && RU.dropAt(H, wet, H.tee).at[0] === z.at[0], `${S.id}: a ball in the water at ${wet} drops in the zone`); }
    ok(RU.dropAt(H, H.cup, H.tee).kind !== 'zone' || S.drops.some(z => z.near), `${S.id}: a reference point outside the zone's box does not use it`); }
  const H5 = HO.hole('my5@B'); ok(H5.spec.drops && H5.spec.drops[0].at[1] === 62, 'a pinned hole keeps its drop zone'); }
// determinism: the same point gives the same drop, whatever was asked before (the server replay builds the holes afresh)
{ const H = HO.hole('sm3v2'), E = [156.37, 397.21], a = RU.dropAt(H, E, H.tee); RU.dropAt(H, [100, 300], H.tee); RU.dropAt(HO.hole('my5'), [0, 100], [0, 0]); const b = RU.dropAt(H, E, H.tee);
  ok(a.at[0] === b.at[0] && a.at[1] === b.at[1] && a.kind === b.kind, `determinism: the same drop twice (${a.at})`); }
// the frozen rounds again on the new rule (same logs, the same day's holes and wind): a round with water may now score another way, and it still completes
{ const G = require('./drops-golden.json'); let changed = 0;
  for (const g of G) { const R = Object.assign(RU.round(g.key, g.mode), { level: g.level, dropsV: 2 }), r = RU.recordFrom(R, g.inputs); if (JSON.stringify(r.strokes) !== JSON.stringify(g.strokes)) changed++; }
  ok(changed > 0, `the new rule changes the play of rounds with water (${changed} of ${G.length} frozen logs play out another way), so it must be versioned by day`); }
// rounds on the new rule with penalties: the solver golfer plays real Dailies and Weekends from DROPS_FROM; each replays on the server
{ const SWB = require('../tools/difficulty/swing.js'); let n = 0, drops = 0;
  for (let k = 0; k < 14 && n < 3; k++) { const key = new Date(Date.parse(RU.DROPS_FROM) + k * 864e5).toISOString().slice(0, 10), mode = k % 3 === 2 ? 'weekend' : 'daily', R = Object.assign(RU.round(key, mode), { level: 'intermediate' }), P = SWB.golfer('novice', k + 1, 'intermediate'), inputs = []; let pd = 0;
    R.holes.forEach((id, h) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, h + 1), { hole: h + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); if (st.drop && st.pen !== 'ob') pd++; } });
    if (!pd) continue; n++; drops += pd; const r = RU.recordFrom(R, inputs), par = R.holes.reduce((a, id) => a + HO.hole(id).par, 0);
    const x = REP.replay({ key, mode, level: 'intermediate', holes: r.holes, strokes: r.strokes, putts: r.putts, total: r.total, toPar: r.total - par }, inputs);
    ok(x.matched, `new rule: the ${mode} of ${key} with ${pd} drops replays on the server (${r.strokes.join('-')}): ${x.problems.join('; ') || 'ok'}`); }
  ok(n >= 3, `new rule: three rounds with drops were found and replayed (${n}, ${drops} drops)`); }
console.log(`\n${pass} passed, ${fail} failed (Scout Swing drops)`); if (fail) process.exit(1);
