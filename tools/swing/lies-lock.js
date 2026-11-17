// Scout Swing lies, the lock (swing-lie, 2026-11-16): node tools/swing/lies-lock.js
// Writes golf-v3/lies-golden.json from the code as it is: strokes from every kind of lie on every hole of the live pool (the gesture
// controls, so the slope at the ball counts, and the classic controls) and whole rounds by the solver golfers. Run it once, before the
// lie change (it was run on main 4dfd69f). golf-v3/lies.test.js then checks that every ranked day before LIES_FROM still plays exactly so.
// Do not run it again after the change: the file is the old behaviour, frozen.
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../..');
const RU = require(path.join(ROOT, 'golf-v3/rules.js')), HO = require(path.join(ROOT, 'golf-v3/holes.js')), SIM = require(path.join(ROOT, 'golf-v3/sim.js')), SWG = require(path.join(ROOT, 'golf-v3/swing.js'));
const SWB = require(path.join(ROOT, 'tools/difficulty/swing.js'));
const KEY = '2026-11-10', SURFS = ['tee', 'fairway', 'semi', 'rough', 'fescue', 'bunker', 'pot', 'waste', 'path', 'fringe'];
const r6 = v => Math.round(v * 1e6) / 1e6, out = { made: new Date().toISOString().slice(0, 10), key: KEY, strokes: [], rounds: [] };
const R = RU.round(KEY, 'daily'), ids = HO.poolFor(KEY).ids;
for (const id of ids) { const H = HO.hole(id), [X0, X1, Y0, Y1] = H.bounds, by = {};
  for (let y = Y0 + 4; y < Y1 - 4; y += 3.1) for (let x = X0 + 4; x < X1 - 4; x += 3.1) { const s = H.surf(x, y); if (SURFS.includes(s)) (by[s] = by[s] || []).push([r6(x), r6(y)]); }
  for (const s of SURFS) { const L = by[s]; if (!L) continue; const k = RU.hash(id + ':' + s);
    for (const b of [L[k % L.length], L[(k >>> 8) % L.length]]) { const d = Math.hypot(H.cup[0] - b[0], H.cup[1] - b[1]); if (d < 4) continue;
      const club = SIM.suggest(d, s), a = Math.round(((Math.atan2(H.cup[0] - b[0], H.cup[1] - b[1]) * 180 / Math.PI) % 360 + 360) % 360 * 100);
      for (const e of [{ a, p: 850, sx: 0, sy: 0, club, ms: 900, c: SWG.kindFor(club), path: 6, wob: 20, set: 'starter' }, { a: (a + 150) % 36000, p: 700, sx: 2, sy: -1, club, ms: 400 }]) {
        const n = RU.stroke(R, id, { ball: b, strokes: 1, putts: 0, done: false }, { hole: 1, type: 'stroke', ...e });
        out.strokes.push({ id, b, e, ball: n.ball.map(r6), strokes: n.strokes, pen: n.pen || '', lk: n.last.lieKind || '', carry: r6(n.last.carry || 0) }); } } } }
// whole rounds: the median and the novice golfer, Dailies and Weekends on days before the change
for (const [key, mode, skill, seed] of [['2026-11-10', 'daily', 'median', 1], ['2026-11-11', 'daily', 'novice', 2], ['2026-11-12', 'daily', 'median', 3], ['2026-11-13', 'daily', 'novice', 4],
  ['2026-11-14', 'weekend', 'median', 5], ['2026-11-15', 'weekend', 'novice', 6], ['2026-11-16', 'daily', 'median', 7], ['2026-11-17', 'daily', 'novice', 8]]) {
  const R = Object.assign(RU.round(key, mode), { level: 'intermediate' }), P = SWB.golfer(skill, seed, 'intermediate'), inputs = [];
  R.holes.forEach((id, h) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, h + 1), { hole: h + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); } });
  const r = RU.recordFrom(R, inputs); out.rounds.push({ key, mode, skill, level: 'intermediate', holes: r.holes, strokes: r.strokes, putts: r.putts, total: r.total, inputs }); }
fs.writeFileSync(path.join(ROOT, 'golf-v3/lies-golden.json'), JSON.stringify(out));
const lk = {}; for (const s of out.strokes) lk[s.lk || 'clean'] = (lk[s.lk || 'clean'] || 0) + 1;
console.log(`${out.strokes.length} strokes on ${ids.length} holes (lie kinds ${JSON.stringify(lk)}), ${out.rounds.length} rounds: ${out.rounds.map(g => g.key + ' ' + g.mode + ' ' + g.strokes.join('-')).join('; ')}`);
